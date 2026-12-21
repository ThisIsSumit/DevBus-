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
5. **Predict (worker).** The ETA worker recomputes arrival times for the stops ahead of that bus and stores them in `eta:{tripId}`. Until it is built, the location worker does this with one usual speed for hill roads, 35 km/h, as the timetable does.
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
| scheduled\_trips | id, route\_id, direction (outbound, inbound), depart\_time, days\_of\_week, operator\_note | From the published timetable; a route is used both ways |
| trips | id, scheduled\_trip\_id, service\_date, status (scheduled, live, completed, cancelled), started\_at, ended\_at, end\_reason (last\_stop, silence) | One row per actual run of a bus |
| trip\_riders | trip\_id, user\_id, mode (rider, conductor), joined\_at, left\_at, trust\_score | Who shared on this trip |
| location\_points | trip\_id, user\_id, recorded\_at, location (Point), accuracy\_m, speed, heading | Partitioned by day; deleted after 30 days |
| segment\_times | route\_id, from\_stop, to\_stop, hour\_of\_week, p50\_s, p90\_s, samples | Learned travel times; anonymous, kept |
| stop\_alerts | id, user\_id, trip\_id or scheduled\_trip\_id, stop\_id, minutes\_before, fired\_at | Alerts set by waiters |
| devices | user\_id, push\_token, platform, updated\_at | Expo push tokens |
| reports | id, trip\_id, user\_id, type (crowded, breakdown, cancelled, wrong\_bus), created\_at | Rider reports |

**Live state (Redis)**

- `bus:{tripId}`: hash with route\_id, direction, lat, lng, distance\_along\_m, speed, heading, updated\_at, sharers, confidence.
- `riders:{tripId}`: where each rider last was. Deleted with the trip.
- `live:{routeId}`: GEO set of live buses for map queries.
- `eta:{tripId}`: hash of stop\_id → predicted arrival time, for the stops ahead.
- `passed:{tripId}`: hash of stop\_id → when the bus went by, for the stops behind it.
- `points`: Redis Stream feeding the location worker, which deletes each point once it is handled.

**REST API (v1)**

| Method and path | Purpose |
| --- | --- |
| POST /auth/otp, POST /auth/verify | Phone OTP sign-in, returns JWT + refresh token |
| POST /auth/refresh | New JWT and new refresh token for the old one |
| DELETE /me | Delete the account and all its location points |
| GET /routes, GET /routes/{id} | Routes with shape and stops |
| GET /stops/nearby?lat&lng | Stops within 2 km |
| GET /routes/{id}/live | Live buses + ETAs on a route |
| GET /stops/{id}/arrivals | Next buses at a stop, live or scheduled |
| POST /trips/join | Join a trip as rider or conductor (route, departure, or auto-detect) |
| POST /trips/{id}/points | Batch upload of location points |
| POST /trips/{id}/leave | End sharing |
| POST /alerts, DELETE /alerts/{id} | Stop alerts |
| POST /reports | Crowded, breakdown, cancelled, wrong bus |
| GET /me/impact | Trips shared, people helped, streak |

**Real-time events (WebSocket, Socket.IO)**

- Client sends `subscribe` and `unsubscribe` with `route:{routeId}` or `stop:{stopId}`. No sign-in is needed, as for GET /routes/{id}/live. WebSocket only, so servers behind a load balancer need no sticky sessions.
- After every (re)connect a phone joins its rooms again and asks GET /routes/{id}/live for what it missed. It disconnects in the background.
- A stop hears of a bus until the bus has gone past it, and of every change of status on its routes.
- `bus.position` — tripId, lat, lng, heading, distanceAlong, confidence, updatedAt.
- `bus.eta` — tripId, stop ETAs.
- `trip.status` — tripId, routeId, status (live, delayed, completed, cancelled). Sent when a bus appears on the map or leaves it.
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

- Pilot version: remaining distance to each stop ÷ a blend of the bus’s speed over the last 5 minutes and the historical segment speed (`segment_times`, by hour of week). Add an average dwell time per stop.
- No live sharer: ETA = scheduled time + the median delay of that scheduled trip over the last 4 weeks, labelled “scheduled”.
- Later: a gradient-boosted model (LightGBM) on features like segment, hour, day, weather and recent delays, trained weekly from `segment_times` and served by the ETA worker.
- Track accuracy from day one: when a bus passes a stop, store predicted vs actual for each earlier prediction.

**6. Trip lifecycle**

- A trip goes live with its first point that is accepted and less than 10 minutes old.
- It completes within 150 m of the last stop, where the app stops sharing, if the bus has been more than 300 m away from it before. Or when no point was accepted for 10 minutes; a new point then makes it live again, because the bus may only have been without signal.
- A rider’s sharing stops automatically within 150 m of their chosen drop stop, or when the bus has not moved for 10 minutes.