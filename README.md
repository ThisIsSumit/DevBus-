# DevBus

Live buses for hill routes, powered by the people riding them.

A rider or conductor shares their location, and everyone waiting further up the road sees the bus
move, gets an arrival time, and can be alerted before it reaches their stop.

> Early development. Sign-in, routes, stops, timetables and live buses come from the API. "I'm on this
> bus" sends real GPS points to it, a worker turns them into one position for each bus, and every
> waiting phone sees that bus move. Arrival times are a first estimate from the distance left. Bus
> alerts ring as local notifications.

<!-- TODO: demo GIF of the live map. -->

## Architecture

```mermaid
flowchart LR
  rider[Rider's phone] -- GPS batches --> api[API]
  api -- points stream --> redis[(Redis)]
  redis --> location[Location worker]
  location -- live position --> redis
  location -- raw points, 30 days --> db[(PostgreSQL + PostGIS)]
  redis --> eta[ETA worker]
  eta -- arrival times --> redis
  redis --> realtime[Realtime gateway]
  realtime -- Socket.IO --> waiting[Waiting phone]
  redis --> alerts[Alerts worker]
  alerts -- push alert --> waiting
```

The API only checks and queues points, so a burst of riders never slows down people looking at the
map. Details are in [docs/architecture.md](docs/architecture.md).

## Layout

| Folder            | What it holds                                                   |
| ----------------- | --------------------------------------------------------------- |
| `apps/mobile`     | Expo app: `app/` is routes only, `src/features/` holds the code |
| `apps/api`        | Fastify REST API and the Socket.IO gateway                      |
| `apps/workers`    | Location, ETA, alerts and cleanup jobs                          |
| `packages/shared` | Zod schemas, types and event names used by the app and the API  |
| `packages/db`     | Drizzle schema and migrations                                   |
| `packages/config` | ESLint, TypeScript and Prettier settings                        |
| `infra`           | Docker Compose, and the one image for the API and the workers   |

## Setup

You need Node 22, pnpm 10, Docker, and Android Studio with an Android SDK.

```sh
pnpm install

# Settings. Then set JWT_SECRET and PHONE_SALT in apps/api/.env.
cp apps/api/.env.example apps/api/.env
cp apps/workers/.env.example apps/workers/.env

# PostgreSQL 16 with PostGIS on port 5433, Redis 7 on port 6380
pnpm db:up
pnpm db:migrate
pnpm db:seed   # sample roads and timetables

# API and workers
pnpm dev

# App. In apps/mobile/.env set EXPO_PUBLIC_API_URL to your computer's address on the Wi-Fi network,
# and GOOGLE_MAPS_API_KEY for the map. A new key needs a new build.
cp apps/mobile/.env.example apps/mobile/.env
pnpm android   # builds and installs the development app, once
pnpm mobile    # starts the dev server on later runs
```

DevBus uses native modules, so it needs its own development build and does not run in Expo Go.

The app needs the API: without it there are no routes to show, apart from those it has saved earlier.
With the phone on a USB cable, `adb reverse tcp:3000 tcp:3000` and
`EXPO_PUBLIC_API_URL=http://localhost:3000` work on any network.

No SMS is sent yet. The API writes each login code in its own log (`SMS_PROVIDER=console`). A real
provider goes into `apps/api/src/sms`.

To run the API and the workers in Docker as well, use `pnpm stack:up` instead of `pnpm dev`, and
`pnpm stack:down` to stop it all. `GET /health` tells whether the database and Redis answer.

### Trying out sharing

Sharing needs a signed-in rider. Open a live bus and tap "I'm on this bus", or, when nobody shares a
bus yet, tap it in the list of next buses on the map (within an hour of its departure) and answer
"Yes, share it". The phone's GPS runs in a foreground service, with a notification, and never asks
for location "all the time". Points wait in a SQLite file until the API has them.

Without a bus, replay a trip. In a development build, open the developer menu (shake the phone) and
choose "Replay a trip", or run:

```sh
adb shell am start -a android.intent.action.VIEW -d devbus://dev/replay
```

It plays a GPX file, or a sample trip to Una, through the same filter, queue and upload, and can
pretend there is no network. At 1× the bus shows on the map of every phone within about 15 seconds. The
higher speeds only try out the upload: their points have times from the past, so no bus shows.

Points have to be on the road of the trip, so sharing from your desk never puts a bus on the map either.
To see what the worker knows about a bus:

```sh
docker exec devbus-redis-1 redis-cli --scan --pattern 'bus:*'
docker exec devbus-redis-1 redis-cli hgetall bus:<id from above>
```

After new code with a migration, run `pnpm db:migrate` again.

### Push notifications for alerts

Alerts work without any of this: the phone rings by itself while it follows the bus. With pushes,
the alerts worker tells a signed-in rider's phone when the app is closed too, and the phone's own
alarms stand aside. To turn pushes on:

1. `npx eas init` in `apps/mobile` (a free Expo account), and put the project id in
   `apps/mobile/.env` as `EAS_PROJECT_ID`.
2. In a Firebase project, add the Android app `com.devbus.app`, download `google-services.json`,
   and set `GOOGLE_SERVICES_JSON` in `apps/mobile/.env` to its path. Git ignores the file.
3. On expo.dev, under the project's credentials, upload the Firebase service account key (FCM V1).
4. Build the app again: `npx expo prebuild` and `npx expo run:android`.

The worker sends through Expo's push service, which needs no key unless the project asks for an
access token: then set `EXPO_ACCESS_TOKEN` in `apps/workers/.env`. To try one, set an alert on a live
bus, close the app, and replay a trip.

### Trying out conductor mode

A conductor verifies with a 4-digit PIN from their depot, which an admin makes. Sign in once with
the phone number that should be the admin, then:

```sh
pnpm --filter @devbus/api make-admin 9876543210
```

Its next access token says "admin" (sign in again, or wait 15 minutes). With that token:

```sh
curl -X POST http://localhost:3000/v1/admin/conductor-pins -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" -d '{"depot":"Hamirpur depot"}'
```

The answer has the PIN, shown only this once. In the app, open Me → Conductor mode, enter it and pick the
route. On duty, the phone shares each departure of that route from its first stop to its last; it has
to be at the first stop when the bus leaves.

### Flagged riders

Riders who send points from a mock-location app, or whose phone stays far from the bus they share,
are flagged and trusted less. An admin (see above) sees them at http://localhost:3000/admin: sign in
with the admin's phone number and the code, as in the app.

### Your own road

Every `apps/api/seed/<name>.geojson` is a road, with its timetable in `<name>.timetable.json`. The five
that are there are made up. To use a real one, replace `hamirpur-una.geojson` with a recorded trip and
run `pnpm db:seed` again:

- One `LineString`, from Hamirpur to Una.
- A `Point` for each stop, with `id`, `nameEn` and `nameHi`. Keep the `id` of a stop that moves or
  gets a new name. Stops may be in any order, at most 100 m from the road.

Distances along the road are worked out by PostGIS. Buses use the road both ways, so one file is
enough for both directions.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm format:check
```

`pnpm test` skips the tests that need PostgreSQL and Redis unless it is told where they are. Give them
a database of their own:

```sh
docker exec devbus-postgres-1 createdb -U devbus devbus_test
export TEST_DATABASE_URL=postgres://devbus:devbus@localhost:5433/devbus_test
export TEST_REDIS_URL=redis://localhost:6380/1
```

The workers' tests make a second database next to it, `devbus_test_workers`, and use Redis database 2.

CI runs all checks, with both databases, on every pull request.
