# DevBus

Live buses for hill routes, powered by the people riding them.

A rider or conductor shares their location, and everyone waiting further up the road sees the bus
move, gets an arrival time, and can be alerted before it reaches their stop.

> Early development. Every screen of the mobile app works on mock data, and bus alerts ring as local
> notifications. The API endpoints and the workers are scaffolded but not built yet.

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
  redis --> notify[Notify worker]
  notify -- push alert --> waiting
```

The API only checks and queues points, so a burst of riders never slows down people looking at the
map. Details are in [docs/architecture.md](docs/architecture.md).

## Layout

| Folder            | What it holds                                                   |
| ----------------- | --------------------------------------------------------------- |
| `apps/mobile`     | Expo app: `app/` is routes only, `src/features/` holds the code |
| `apps/api`        | Fastify REST API and the Socket.IO gateway                      |
| `apps/workers`    | Location, ETA, notify and cleanup jobs                          |
| `packages/shared` | Zod schemas, types and event names used by the app and the API  |
| `packages/db`     | Drizzle schema, migrations and seed                             |
| `packages/config` | ESLint, TypeScript and Prettier settings                        |
| `infra`           | Docker Compose for local databases, and the production images   |

## Setup

You need Node 22, pnpm 10, Docker, and Android Studio with an Android SDK.

```sh
pnpm install

# Databases, on ports 5433 and 6380
pnpm db:up
pnpm db:migrate

# API and workers. Set JWT_SECRET in apps/api/.env first.
cp apps/api/.env.example apps/api/.env
cp apps/workers/.env.example apps/workers/.env
pnpm dev

# App. In apps/mobile/.env set EXPO_PUBLIC_API_URL to your computer's address on the Wi-Fi network,
# and GOOGLE_MAPS_API_KEY for the map. A new key needs a new build.
cp apps/mobile/.env.example apps/mobile/.env
pnpm android   # builds and installs the development app, once
pnpm mobile    # starts the dev server on later runs
```

DevBus uses native modules, so it needs its own development build and does not run in Expo Go.
Until the real API is connected, the login code is `123456`.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm format:check
```

CI runs the same checks on every pull request.
