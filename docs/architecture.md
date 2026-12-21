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
| users | id, phone\_hash, name, role (rider, conductor, admin), lang, created\_at | Phone OTP login; phone stored hashed |
| sessions | id, user\_id, token\_hash, previous\_hash, expires\_at, created\_at | One per signed-in phone; refresh tokens stored hashed |
| routes | id, code, name\_en, name\_hi, shape (LineString), length\_m, active | Shape drawn once from a real trip |
| stops | id, name\_en, name\_hi, location (Point) | Shared across routes |
| route\_stops | route\_id, stop\_id, seq, distance\_along\_m | Distance along the shape drives progress and ETA |
| scheduled\_trips | id, route\_id, direction (outbound, inbound), depart\_time, days\_of\_week, operator\_note, typical\_delay\_s, delay\_samples | From the published timetable; a route is used both ways. The usual delay is learned each night |
| trips | id, scheduled\_trip\_id, service\_date, status (scheduled, live, completed, cancelled), started\_at, ended\_at, end\_reason (last\_stop, silence) | One row per actual run of a bus |
| trip\_riders | trip\_id, user\_id, mode (rider, conductor), joined\_at, left\_at, trust\_score | Who shared on this trip |
| location\_points | trip\_id, user\_id, recorded\_at, location (Point), accuracy\_m, speed, heading | Partitioned by day; deleted after 30 days |
| segment\_times | route\_id, from\_stop, to\_stop, hour\_of\_week, p50\_s, p90\_s, samples | Learned travel times, stop passing to stop passing, India time; anonymous, kept |
| stop\_passes | trip\_id, stop\_id, scheduled\_trip\_id, route\_id, passed\_at, timetable\_at | When a bus went by a stop; deleted after 30 days, as it leads to riders |
| eta\_predictions | trip\_id, stop\_id, made\_at, predicted\_at, confidence | One ETA a minute for each stop ahead, until the bus goes by; deleted after a day |
| eta\_accuracy | route\_id, stop\_id, confidence (high, low, scheduled), made\_at, horizon\_s, error\_s, hour\_of\_week | How far off each ETA was; anonymous, kept |
| stop\_alerts | id, user\_id, trip\_id or scheduled\_trip\_id, stop\_id, minutes\_before, tell\_if\_late, days\_of\_week, label, enabled, fired\_at, snoozed\_until | Alerts set by waiters: for one bus, or for a departure on chosen days |
| devices | user\_id, push\_token, platform, lang, updated\_at | Expo push tokens; a token belongs to whoever signed in on that phone last |
| reports | id, trip\_id, user\_id, type (crowded, breakdown, cancelled, wrong\_bus), created\_at | Rider reports |

**Live state (Redis)**

- `bus:{tripId}`: hash with route\_id, direction, lat, lng, distance\_along\_m, speed, heading, updated\_at, sharers, trusted, confidence, status (live, delayed), delay\_s.
- `riders:{tripId}`: where each rider last was. Deleted with the trip.
- `live:{routeId}`: GEO set of live buses for map queries.
- `eta:{tripId}`: hash of stop\_id → predicted arrival time, for the stops ahead.
- `passed:{tripId}`: hash of stop\_id → when the bus went by, for the stops behind it.
- `points`: Redis Stream feeding the location worker, which deletes each point once it is handled.
- `eta:updates`: pub/sub channel with each bus.eta, its route and trusted riders, for the alerts worker.
- `alert:fired:{alertId}:{scheduledTripId}:{serviceDate}` and `alert:late:…`: an alert went off for that run of the bus. Kept 36 hours.

**REST API (v1)**

| Method and path | Purpose |
| --- | --- |
| POST /auth/otp, POST /auth/verify | Phone OTP sign-in, returns JWT + refresh token |
| POST /auth/refresh | New JWT and new refresh token for the old one |
| DELETE /me | Delete the account and all its location points |
| GET /routes, GET /routes/{id} | Routes with shape and stops |
| GET /stops/nearby?lat&lng | Stops within 2 km |
| GET /routes/{id}/live | Live buses and the timetable's runs nobody shares, in the order they leave, each with a time at every stop and its confidence |
| GET /stops/{id}/arrivals | Next buses at a stop in 24 hours, live and scheduled together, soonest first |
| POST /trips/join | Join a trip as rider or conductor (route, departure, or auto-detect) |
| POST /trips/{id}/points | Batch upload of location points |
| POST /trips/{id}/leave | End sharing |
| GET /alerts, POST /alerts, DELETE /alerts/{id} | The rider's stop alerts: for a bus (trip), or repeating (scheduled trip and days) |
| PATCH /alerts/{id} | Turn a repeating alert on or off |
| POST /alerts/{id}/snooze | Go off again for that bus in a few minutes |
| POST /devices | Register the phone's Expo push token and language |
| POST /reports | Crowded, breakdown, cancelled, wrong bus |
| GET /me/impact | Trips shared, people helped, streak |

**Real-time events (WebSocket, Socket.IO)**

- Client sends `subscribe` and `unsubscribe` with `route:{routeId}` or `stop:{stopId}`. No sign-in is needed, as for GET /routes/{id}/live. WebSocket only, so servers behind a load balancer need no sticky sessions.
- After every (re)connect a phone joins its rooms again and asks GET /routes/{id}/live for what it missed. It disconnects in the background.
- A stop hears of a bus until the bus has gone past it, and of every change of status on its routes.
- `bus.position` — tripId, lat, lng, heading, distanceAlong, speed, sharers, trusted, confidence, updatedAt.
- `bus.eta` — tripId, stop ETAs, delayS (behind the timetable at the next stop).
- `trip.status` — tripId, routeId, status (live, delayed, completed, cancelled). Sent when a bus appears on the map or leaves it, and when it turns late or catches up.
- `trip.report` — crowded or breakdown flags from riders.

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

- Reject impossible movement: speed above 90 km/h on a hill route, or jumps larger than the elapsed time allows.
- Android’s mock-location flag marks a point as untrusted.
- Trust score per user rises with trips that agree with others and falls with flagged trips; conductors start higher.
- A bus shown from a single low-trust rider is labelled “1 rider · low confidence” in the UI.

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

**7. Alerts**

- The alerts worker (`apps/workers/src/alerts`) hears every bus.eta on `eta:updates`. For that bus it loads the alerts set for it and the repeating alerts of its departure for that weekday, switched on.
- An alert goes off once per run when the ETA at its stop is at most `minutes_before` away and it is not snoozed: `SET alert:fired:… NX` in Redis, so several workers never send it twice. A trip alert also gets `fired_at`.
- Once per run, when the alert says so and the bus is 10 or more minutes behind the timetable, it also sends “running late”.
- Each minute, repeating alerts whose bus is not live go off by the timetable plus the departure's usual delay. A run that is live, cancelled or completed is left alone.
- Pushes go out through Expo (`expo-server-sdk`) to every phone of the rider, in the phone's language, on the Android channel `arrivals` or `late`, and expire after 10 minutes. They carry the alert, trip and stop, so a tap opens the live bus. A phone Expo reports as `DeviceNotRegistered` is forgotten.
- With the app open, an arrival push shows the app's own alert instead of a notification. Snooze asks `POST /alerts/{id}/snooze`, which clears the Redis key so the alert goes off again after 2 minutes.
- Without a push token (a guest, or notifications off) the app keeps its own local alarms.