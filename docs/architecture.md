## HLD: system architecture

The write path (phones sending GPS) and the read path (phones watching buses) are separated by a stream, so a burst of riders never slows down people looking at the map.

*Diagram: Every GPS point flows through one stream before it reaches waiting phones (DevBus high-level architecture · write path left, read path right)*

The API only validates and enqueues; the location worker does the heavy geo work, and the ETA worker turns positions into arrival times that the realtime gateway pushes to subscribed phones. Hosting for the pilot: one Docker host (API, gateway and workers as separate containers) with managed PostgreSQL and Redis.

## Location pipeline
 
A rider’s GPS point reaches every waiting phone in about 2–5 seconds on a good network, through six steps:

1. **Capture (phone).** A foreground service asks for a position every 20 seconds and keeps it as a point when the bus has moved about 50 m, or every 40 seconds while it stands still, with accuracy, speed, heading and battery level. Points with accuracy worse than 50 m are dropped on the phone.
2. **Queue (phone).** Points go into a local SQLite queue. A sender uploads them in batches of up to 20 every 15 seconds. Without a network (airplane mode, no signal) it keeps trying every 15 seconds, so queued points arrive within seconds of the network coming back; when the API itself fails it waits longer after each try, up to 5 minutes. It tries at once when the app is opened. Points older than a day are dropped.
3. **Ingest (API).** `POST /v1/trips/{tripId}/points` checks the rider’s token and the trip (which need not be live yet: its first point makes it so), rejects duplicates by `(rider, recordedAt)`, and publishes each point to a Redis Stream `points`. The API stays thin and fast.
4. **Process (worker).** The location worker reads the stream, map-matches each point to the route’s shape, filters outliers, merges riders on the same bus into one position, and updates the live state in Redis (`bus:{tripId}`) and the hot index (`GEOADD live:{routeId}`).
5. **Predict (worker).** With every merged position the location worker predicts the arrival at each stop ahead (see ETA prediction below), stores it in `eta:{tripId}` and says how late the bus is. Doing it in the same step adds no delay on the way to the phones. The ETA worker learns from the finished trips each night.
6. **Broadcast (realtime).** Updates go out on a WebSocket channel per route (`route:{routeId}`) at most once every 3 seconds per bus: the first at once, then the newest when the 3 seconds are over. The worker publishes them with the Socket.IO Redis emitter, and the Redis adapter of every API server passes them on to its own phones. Waiting phones glide the bus marker to each new place in 3 seconds, then drive it on along the road at the bus’s own speed until the next update is due (at most 25 seconds), so it is never a whole update behind. It never drives backwards: when the bus turns out to be slower, the marker waits for it. After 60 seconds without one the marker fades and says when the bus was last seen.

Raw points are also written to PostgreSQL in batches for ETA learning, then deleted after 30 days. Points that are off the road are not saved at all, so nobody’s walk home is kept; only anonymous segment timings are kept.

## LLD: data, APIs and events

PostgreSQL with PostGIS holds routes, trips and history; Redis holds everything live. Geometry columns use SRID 4326.

**Tables (PostgreSQL)**

| Table | Key columns | Notes |
| --- | --- | --- |
| users | id, phone\_hash, name, role (rider, conductor, admin), lang, trust\_score, created\_at | Phone OTP login; phone stored hashed. Trust 0 to 1, from 0.5 |
| sessions | id, user\_id, token\_hash, previous\_hash, expires\_at, created\_at | One per signed-in phone; refresh tokens stored hashed |
| routes | id, code, name\_en, name\_hi, shape (LineString), length\_m, active | Shape drawn once from a real trip |
| stops | id, name\_en, name\_hi, location (Point) | Shared across routes |
| route\_stops | route\_id, stop\_id, seq, distance\_along\_m | Distance along the shape drives progress and ETA |
| scheduled\_trips | id, route\_id, direction (outbound, inbound), depart\_time, days\_of\_week, operator\_note, typical\_delay\_s, delay\_samples | From the published timetable; a route is used both ways. The usual delay is learned each night |
| trips | id, scheduled\_trip\_id, service\_date, status (scheduled, live, completed, cancelled), started\_at, ended\_at, end\_reason (last\_stop, silence) | One row per actual run of a bus |
| trip\_riders | trip\_id, user\_id, mode (rider, conductor), joined\_at, left\_at, trust\_score, people\_helped | Who shared on this trip; the trust of the ride, from the user's when they joined; the people it helped, counted once it ended |
| trip\_views | trip\_id, user\_id, viewed\_at | Signed-in people with the live bus open in the app, by the minute; deleted after a day |
| location\_points | trip\_id, user\_id, recorded\_at, location (Point), accuracy\_m, speed, heading | Partitioned by day; deleted after 30 days |
| segment\_times | route\_id, from\_stop, to\_stop, hour\_of\_week, p50\_s, p90\_s, samples | Learned travel times, stop passing to stop passing, India time; anonymous, kept |
| stop\_passes | trip\_id, stop\_id, scheduled\_trip\_id, route\_id, passed\_at, timetable\_at | When a bus went by a stop; deleted after 30 days, as it leads to riders |
| eta\_predictions | trip\_id, stop\_id, made\_at, predicted\_at, confidence | One ETA a minute for each stop ahead, until the bus goes by; deleted after a day |
| eta\_accuracy | route\_id, stop\_id, confidence (high, low, scheduled), made\_at, horizon\_s, error\_s, hour\_of\_week | How far off each ETA was; anonymous, kept |
| stop\_alerts | id, user\_id, trip\_id or scheduled\_trip\_id, stop\_id, minutes\_before, tell\_if\_late, days\_of\_week, label, enabled, fired\_at, snoozed\_until | Alerts set by waiters: for one bus, or for a departure on chosen days |
| devices | user\_id, push\_token, platform, lang, updated\_at | Expo push tokens; a token belongs to whoever signed in on that phone last |
| conductor\_pins | id, pin\_hash, depot, created\_by, expires\_at, revoked\_at | Depot PINs, made by an admin; hashed with the server's secret |
| conductors | user\_id, route\_id, pin\_id, verified\_at | Riders who verified with a PIN, and their usual route |
| reports | id, trip\_id, user\_id, type (crowded, breakdown, cancelled, wrong\_bus), fullness (seatsFree, standing, packed; crowded only), created\_at | Rider reports |
| rider\_flags | id, trip\_id, user\_id, reason (mock\_location, off\_bus), created\_at, said\_on\_bus, answered\_at | Riders the location worker doubted, once per trip and reason |

**Live state (Redis)**

- `bus:{tripId}`: hash with route\_id, direction, lat, lng, distance\_along\_m, speed, heading, updated\_at, sharers, trusted, confidence, status (live, delayed), delay\_s.
- `riders:{tripId}`: where each rider last was. Deleted with the trip.
- `live:{routeId}`: GEO set of live buses for map queries.
- `eta:{tripId}`: hash of stop\_id → predicted arrival time, for the stops ahead.
- `passed:{tripId}`: hash of stop\_id → when the bus went by, for the stops behind it.
- `points`: Redis Stream feeding the location worker, which deletes each point once it is handled.
- `eta:updates`: pub/sub channel with each bus.eta, its route and trusted riders, for the alerts worker.
- `riders:offBus`: pub/sub channel with each rider the location worker flagged as not on their bus, for the alerts worker to ask them.
- `alert:fired:{alertId}:{scheduledTripId}:{serviceDate}` and `alert:late:…`: an alert went off for that run of the bus. Kept 36 hours.

**REST API (v1)**

| Method and path | Purpose |
| --- | --- |
| POST /auth/otp, POST /auth/verify | Phone OTP sign-in, returns JWT + refresh token |
| POST /auth/refresh | New JWT and new refresh token for the old one |
| DELETE /me | Delete the account and all its location points |
| GET /me/export | Everything kept about the rider, as a JSON file: account, phones (no push tokens), sign-ins (no token hashes), rides, buses watched, alerts, reports, flags, conductor verification and location points. 5 an hour |
| GET /routes, GET /routes/{id} | Routes with shape and stops |
| GET /stops/nearby?lat&lng | Stops within 2 km |
| GET /timetable | Every departure of the active routes with its usual delay, for the phone to keep |
| GET /routes/{id}/live | Live buses and the timetable's runs nobody shares, in the order they leave, each with a time at every stop and its confidence |
| GET /stops/{id}/arrivals | Next buses at a stop in 24 hours, live and scheduled together, soonest first |
| POST /trips/join | Join a trip as rider or conductor (route, departure, or auto-detect) |
| POST /trips/{id}/points | Batch upload of location points |
| POST /trips/{id}/leave | End sharing |
| POST /trips/{id}/views | The live bus is open in the app: once a minute, while the trip is live. 10 per person a minute |
| POST /trips/{id}/on-bus | The answer to “Are you on this bus?”. No also leaves the trip |
| GET /admin/flags | Admins only: the latest 100 flagged trips and riders. The page `/admin` (outside /v1) shows them, after signing in with the phone |
| GET /alerts, POST /alerts, DELETE /alerts/{id} | The rider's stop alerts: for a bus (trip), or repeating (scheduled trip and days) |
| PATCH /alerts/{id} | Turn a repeating alert on or off |
| POST /alerts/{id}/snooze | Go off again for that bus in a few minutes |
| POST /devices | Register the phone's Expo push token and language |
| POST /admin/conductor-pins | Admins only: a new 4-digit depot PIN, shown once, valid 30 days unless told otherwise |
| POST /conductor/verify | PIN and usual route: the rider becomes a conductor and gets an access token that says so. 5 wrong PINs per 15 minutes |
| GET /conductor/today | Today's departures of the conductor's route, each done, live or next |
| POST /reports | Crowded (with how full), breakdown, cancelled, wrong bus. 10 per rider per 10 minutes. Answers how many people waiting ahead it reaches, and whether the trip is now cancelled |
| GET /me/impact | People helped, trips shared, streak, the dates shared in the last 2 weeks, badges, and the last trip with the badges it earned |

**Real-time events (WebSocket, Socket.IO)**

- Client sends `subscribe` and `unsubscribe` with `route:{routeId}` or `stop:{stopId}`. No sign-in is needed, as for GET /routes/{id}/live. WebSocket only, so servers behind a load balancer need no sticky sessions.
- After every (re)connect a phone joins its rooms again and asks GET /routes/{id}/live for what it missed. It disconnects in the background.
- A stop hears of a bus until the bus has gone past it, and of every change of status on its routes.
- `bus.position` — tripId, lat, lng, heading, distanceAlong, speed, sharers, trusted, confidence, updatedAt.
- `bus.eta` — tripId, stop ETAs, delayS (behind the timetable at the next stop).
- `trip.status` — tripId, routeId, status (live, delayed, completed, cancelled). Sent when a bus appears on the map or leaves it, and when it turns late or catches up.
- `trip.report` — tripId, type (crowded, breakdown), fullness. Sent by the API to the route and every stop of it when a rider reports. A cancelled trip comes as `trip.status`.

## LLD: core algorithms

Four algorithms make the app trustworthy; each starts simple for the pilot and has a clear upgrade path.

**1. Trip matching (which bus is this rider on?)**

- The rider picks a route and departure; that’s the MVP.
- Auto-detect (later): match the first 2–3 minutes of the rider’s points against active and scheduled trips on routes whose shape is within 60 m, scoring by distance to the shape, direction and expected position at that time. Ask the rider to confirm the top match.

**2. Map matching and progress**

- Snap each point to the route shape with PostGIS (`ST_LineLocatePoint`) to get `distance_along_m`.
- Reject a point that is more than 80 m off the shape, or that moves backwards along the route by more than 150 m from the furthest place so far.
- Three rejected points in a row that agree with each other and move forward are believed: the place before was the wrong one.

**3. Merging riders on the same bus**

- A phone always joins a trip, never a route: one already live is joined by its trip id, so a second rider on that bus becomes a second sharer of the same trip. The first rider taps the bus in the list of next buses (“Are you on this bus?”), which joins its scheduled departure; every later rider joins that same trip.
- All riders of a trip are combined into one position: the median of their `distance_along_m` from the last 30 seconds, weighted by GPS accuracy and each rider’s trust score.
- The 30 seconds count back from the newest point, as phones upload late. Each rider has one vote, their last place, driven on to the same moment at their speed.
- A rider whose position stays more than 300 m from the median for over a minute is flagged as “not on this bus” and asked to check.

**4. Anti-spoofing and trust**

- Reject impossible movement: a point whose own GPS speed is above 90 km/h, or a jump larger than the elapsed time allows at that speed (with both points' accuracy as slack). Three such points in a row that agree with each other and move forward are believed (see 2).
- Android’s mock-location flag (`mocked` of expo-location, sent with each point) rejects the rider for the rest of the trip: none of their points is kept, moves the bus or puts it on the map, though later ones no longer say so. Their ride's trust becomes 0. The flag `mock_location` is saved once per trip, and the user's trust falls 0.3.
- Off the bus (see 3): a rider whose last place (from the last 2 minutes, driven on at their speed) is more than 300 m from the merged position for over a minute is flagged `off_bus` once per trip, and the user's trust falls 0.1. The location worker names them on `riders:offBus`; the alerts worker pushes “Are you on this bus?” on the Android channel `sharing`. The app asks in a dialog over any screen; no ends sharing and leaves the trip, yes keeps it. A rider alone is the bus, so is never flagged.
- Trust score per user (`users.trust_score`), from 0.5: each ride starts with it. It rises 0.05 when the trip reaches its last stop with the rider never flagged and within 300 m of another rider for at least 5 minutes. It is kept between 0 and 1. Conductors start at 0.8 when they verify; a conductor who lost trust does not get it back by verifying again.
- Confidence counts only trusted riders (trust of at least 0.5): a bus shown from one rider, or from riders of whom fewer than 2 are trusted, uses the low-confidence style (“1 rider · low confidence”).
- Admins see flagged trips and riders, with each rider's trust and answers, on `/admin`.

**5. ETA prediction**

- Live (`apps/workers/src/eta/predict.ts`), with every merged position: each stretch of road to a stop ahead takes its length at a blend of two speeds, plus a halt of 30 s at each stop on the way. Dwell is not learned yet: phones save a point only every 20–40 s.
  - The bus's own speed over the last 5 minutes, once a minute of it is known, kept between 10 and 60 km/h so a bus at a light does not predict hours. It counts 70 % right where the bus is, less further on (falling off over about 5 km).
  - The usual speed of that stretch: `segment_times.p50_s` for the hour of the week when the bus gets there, with the halt taken out. An hour with fewer than 3 runs uses all hours of that stretch, and a stretch with none 35 km/h, as the timetable does.
- No live sharer: ETA = timetable time + the usual delay of that departure, the median over the last 4 weeks, once 3 runs have shown it. Labelled “scheduled”; the app shows the usual time with “Scheduled 09:50 · usually 6 min late”.
- Confidence: high with 2 or more trusted riders (trust score of at least 0.5), low with one rider or less trust, scheduled with none.
- Late: from 5 minutes behind the timetable at the next stop; on time again only from 4, so it does not flicker.
- Accuracy from day one: one ETA a minute per stop is kept in `eta_predictions`. When the bus passes the stop, each of them, and the scheduled time it would have had, goes into `eta_accuracy` with its error and how far ahead it was made.
- Nightly at 02:30 India time (the ETA worker, behind a Redis lock, and again after a restart if it was missed): `segment_times` from the last 4 weeks of `stop_passes` between neighbouring stops, and each departure's usual delay. An hour with no new runs keeps what was learned before.
- Later: a gradient-boosted model (LightGBM) on features like segment, hour, day, weather and recent delays, trained weekly from `segment_times` and served by the ETA worker.

**6. Trip lifecycle**

- A trip goes live with its first point that is accepted and less than 10 minutes old.
- It completes within 150 m of the last stop, where the app stops sharing, if the bus has been more than 300 m away from it before. Or when no point was accepted for 10 minutes; a new point then makes it live again, because the bus may only have been without signal.
- A rider’s sharing stops automatically within 150 m of their chosen drop stop, or when the bus has not moved for 10 minutes.
- A conductor on duty shares every trip of their route by themselves. Between trips the phone's GPS stays on and nothing is sent. When a departure is due (from 2 minutes before to 20 minutes after its time) and the phone is within 500 m of its first stop, the app joins it as conductor (trust 0.8) and shares it to its last stop, also through long waits on the way. Each departure is shared once a day. Off duty ends the trip being shared and turns the GPS off.
- A trip is cancelled once 2 trusted people report it cancelled: conductors, admins, and riders whose last ride left them with a trust score of at least 0.5. Its riders leave it, the API takes it off the map in Redis at once and sends `trip.status` cancelled, and no point of it is taken any more.

**Reports**

- A crowded report says how full the bus is for 45 minutes, a breakdown shows for an hour, in GET /routes/{id}/live and as `trip.report`. The app shows "Crowded · Standing" or "Packed" and "Breakdown reported" on the live bus and on the rows of a stop; a bus with seats free is no warning, so the rows leave it out.
- "Wrong bus" takes the rider off the trip, and their phone stops sharing it.
- The thank-you counts the other people with an alert for that bus at a stop it has not passed yet (every stop, before the bus is on the map).

**Impact**

- People helped by a ride: the other users who had its bus open in the app (`trip_views`) or an alert for it (for that bus, or repeating for its departure that weekday, switched on) between joining and leaving. Counted once, into `trip_riders.people_helped`, as the ride ends: at the last stop (the location worker), or when the rider leaves, joins another trip or reports the wrong bus, or the trip is cancelled (the API). Anything left over is counted at the next GET /me/impact. A ride flagged `mock_location` helped nobody.
- A trip shared counts once, however often the rider joined it, if they shared it for 2 minutes or more and it was not flagged `mock_location`.
- Streak: days in a row, India time, with a trip shared, up to today; a day without one yet keeps the streak of yesterday until it ends.
- Badges: First ride (1 trip), Monsoon rider (a trip in July to September), Hill climber (10 trips), 50 trips. They stay once earned.
- The app celebrates on the Me tab only once the server has counted the trip that just ended: the hero card pops in, the numbers count up, today's dot pops, and each badge the trip earned pops in with a buzz.

**Offline**

- The phone keeps routes, their stops and the timetable (GET /timetable) in SQLite (`transit.db`), each replaced whole by the next answer. Routes show from that copy at once when the app opens.
- Offline means the server did not answer at all: a request that fails with no response, or a socket that cannot connect. Any answer, even an error, is online. While offline the app asks `/health` every 10 seconds, and TanStack Query pauses its queries and asks again once the server is back.
- Without the server, a stop's scheduled buses come from the timetable on the phone, worked out as the server does (`timetableAtStop` in `packages/shared`), once a minute. They are labelled scheduled. The phone cannot tell which of them someone shares or which were cancelled, so it lists them all.
- A banner slides down below the status bar while offline (“No signal · times from the timetable”). Every screen places its content below it, through the safe-area inset, so it covers nothing.
- Reports made offline wait in SQLite (`reports.db`) and go out, oldest first, once the server answers; one that waited over 20 minutes is dropped, and one the server turns down is not sent again. Trip alerts are saved on the phone first, as before; those set or removed offline reach the server once it is back.
- Back online, each route's live buses are asked for again before the updates heard meanwhile are shown, and a bus whose last update is more than a minute old is put at its new place instead of gliding there.

**Languages**

- Every text the app shows is in `apps/mobile/src/i18n/en.json` and `hi.json`. A test fails if the two files differ in shape, blanks or bold parts, if a Hindi text is left in English, or if a screen shows a string that is not in them (dev-only screens aside).
- The EN / हिंदी toggle on the consent screen and in settings changes every text at once and is kept in MMKV (`language`); the server gets it with the push token, so pushes and Android channel names follow it.
- In Hindi, stops and towns show `name_hi`. Text is set with `typeFor`, which puts Devanagari in Noto Sans Devanagari with lines at least 1.45 times the font size, so marks above and below are not cut off. Digits and the DevBus name stay in their Latin fonts.
- The splash and onboarding show both languages by design: the second line is the other language.

**Accessibility**

- Every icon-only button needs an `accessibilityLabel` (IconButton does not type-check without one). Tabs, segments, filter chips and the language toggle are read as tabs, radio buttons or switches with their state.
- Arrival times are spoken by one announcer for the app (`lib/announcer.ts`): at most once a minute, and only the newest text. The live bus countdown and the arrival alert use it; the first time on screen is left to the screen reader, which reads it as the view comes into focus.
- Text grows with the phone's font size up to 1.3 times (`components/ui/Text.tsx`, which every screen imports instead of React Native's). A test fails if a screen imports `Text` from react-native. The 64 pt countdown and the ring on the alert stay at their size, as larger they would no longer fit.
- An open sheet hides the screen behind it from screen readers, and a sheet or dialog moves focus to its title when it opens.
- A test checks every text colour against the backgrounds it is used on: 4.5:1 for text, 3:1 for marks. `skyText` is the darker blue for text; icons and pins stay `sky`.

**Settings** (`features/settings`)

- Opened from the sun button on the Me tab. Language; notifications and, on Android, alarms on the minute, each with a button to allow them when off; battery saver; download my data; consent history; delete my account (signed in only); version and open-source licences.
- Battery saver: while sharing, the GPS reports every 40 s instead of 20 s. It is on too when the phone saves battery. Changing it restarts a running GPS.
- Download my data saves one JSON file, in a folder the rider picks: GET /me/export if signed in, and what only the phone keeps (language, battery saver, consent history, trip alerts, saved routes, recent searches).
- Delete my account needs the network. Sharing and duty end first, then DELETE /me, then the session, trip alerts, waiting reports and points, and the rider's own MMKV keys go. The language and other settings stay.
- Each time the rider agrees to the consent screen it is added to `consentHistory` in MMKV, on the phone only.
- `pnpm --filter @devbus/mobile licences` rebuilds `licences.json` from the packages the app ships with, without local paths or e-mail addresses.

**Loading, empty and errors**

- While a screen's data loads it shows a skeleton of its own layout (`components/ui/Skeleton.tsx`): Home, Routes, Me, the live bus card and the conductor's day. It breathes slowly, stays still with Reduce Motion on, and is read out once as "Loading".
- An empty list or a failed load shows `StateMessage`: what happened and one button to do something about it, such as Try again. A failed load is read out at once.
- Routes, Alerts and Me refresh when pulled down: their queries are fetched again, with a tick of the phone.
- Screens slide in; with Reduce Motion on they fade. Tapping a bus at your stop on Home grows the live bus card out of its row (`cardOrigin.ts`, `RisingCard`), with the sheet spring; the screen itself only fades in.
- Every route file but Splash and Home loads its screen the first time it opens (`lazyScreen`). Measurements and how to take them: [performance.md](performance.md).

**7. Alerts**

- The alerts worker (`apps/workers/src/alerts`) hears every bus.eta on `eta:updates`. For that bus it loads the alerts set for it and the repeating alerts of its departure for that weekday, switched on.
- An alert goes off once per run when the ETA at its stop is at most `minutes_before` away and it is not snoozed: `SET alert:fired:… NX` in Redis, so several workers never send it twice. A trip alert also gets `fired_at`.
- Once per run, when the alert says so and the bus is 10 or more minutes behind the timetable, it also sends “running late”.
- Each minute, repeating alerts whose bus is not live go off by the timetable plus the departure's usual delay. A run that is live, cancelled or completed is left alone.
- Pushes go out through Expo (`expo-server-sdk`) to every phone of the rider, in the phone's language, on the Android channel `arrivals` or `late`, and expire after 10 minutes. They carry the alert, trip and stop, so a tap opens the live bus. A phone Expo reports as `DeviceNotRegistered` is forgotten.
- With the app open, an arrival push shows the app's own alert instead of a notification. Snooze asks `POST /alerts/{id}/snooze`, which clears the Redis key so the alert goes off again after 2 minutes.
- Without a push token (a guest, or notifications off) the app keeps its own local alarms.