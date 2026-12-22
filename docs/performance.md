# Performance

Only measured numbers go in this file. A cell with no measurement says so. Each number comes with
how and when it was measured, so it can be measured again the same way.

## Results

| What | Before | After | How |
| --- | --- | --- | --- |
| JS bundle, Hermes bytecode (normal build) | 6,703,954 bytes | 6,482,309 bytes | [Bundle size](#bundle-size) |
| JS bundle, minified JavaScript (normal build) | 4,610,896 bytes | 4,334,754 bytes | [Bundle size](#bundle-size) |
| zod in the bundle | 537,561 bytes | 243,050 bytes | [Bundle size](#bundle-size) |
| JS bundle inside the profiling APK | 5,490,036 bytes | 5,304,460 bytes | [Phone](#on-the-phone) |
| Profiling APK, arm64 only | 38,988,722 bytes | 38,803,146 bytes | [Phone](#on-the-phone) |
| Cold start to first frame, median of 10 | not measured | not measured | `profile start` |
| Cold start to map ready, median of 10 | not measured | not measured | `profile start` |
| Map frames a second, 10 buses, panning | not measured | not measured | `profile map` |
| Battery, 30 minutes of sharing | not measured | not measured | `profile battery-*` |

Before is the app as of 22 December 2026, with the accessibility and Settings work and the
profiling hooks (which a normal build leaves out) but none of the changes below. After has all of them. The "after" bundle also carries what this round added: the
skeletons, the empty and error states and the card transition.

The phone numbers need a mid-range Android phone on USB, and none was connected when this was
written. Both profiling APKs are kept in `apps/mobile/.perf/` (`devbus-before.apk`,
`devbus-after.apk`; not in git), so before and after can be measured on the same phone.

## What changed

- **zod's languages left out.** zod re-exports all of its error-message languages as `z.locales`,
  and Metro keeps every module that is exported, used or not. `metro.config.js` points that one
  import at `metro/zodLocales.js`, which keeps English, zod's default. DevBus shows its own messages,
  so nothing the rider sees changes.
- **Lazy routes.** Expo Router loads every route file as the app starts. Each route file except
  Splash and Home now holds only `lazyScreen(() => require(...))` (`src/lib/lazyScreen.tsx`), so a
  screen's module, and what only it imports, is loaded the first time the screen opens. The
  licence list (87 KB of JSON) is one of those.
- **Memoised markers.** A bus on the map (`GlidingBus`) is drawn again only when its own position,
  direction, route or label changes. Before, every update of any bus and the screen's 5-second
  clock drew all of them again. Stops and route lines are memoised the same way, so a route's whole
  shape is not sent to the map again on each redraw.
- **Hermes** was already on (`hermesEnabled=true`), as was the React Compiler, which memoises
  inside components. Nothing to change there.

## Bundle size

From the repo, `apps/mobile`:

```sh
npx expo export --platform android --output-dir <dir>              # Hermes bytecode: the .hbc file
npx expo export --platform android --no-bytecode --source-maps --output-dir <dir>
```

The second gives the minified JavaScript and its source map, which says how many bytes each
package takes. The numbers above were measured on 22 December 2026, before and after the changes,
with the same dependencies.

## On the phone

The phone numbers come from a profiling build: the same app, built with `EXPO_PUBLIC_PROFILE=1`.
It writes `DevBusPerf` lines to logcat (the map is ready, frames a second on the UI and JS threads)
and drives ten simulated buses near your stop instead of the server's, so every run has the same
load. A normal build leaves all of that out: the bundle has no trace of it.

Build it, from `apps/mobile/android`:

```sh
EXPO_PUBLIC_PROFILE=1 ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. Then, with the phone on USB and
USB debugging on, from `apps/mobile` (results go to `apps/mobile/.perf`):

1. **Cold start.** `pnpm profile start <apk> before` installs the APK and starts the app 11 times
   from a stopped process. The first start compiles the app, so it is not counted. It reports the
   median time to Android's first frame (`am start -W`), and to the moment the Home map is ready
   (the `DevBusPerf mapReady` line, timed from Android's `Start proc` line). The API must answer, or
   the routes must already be saved on the phone, for the map to show.
2. **Map with ten buses.** Open Home on Hamirpur Bus Stand and wait until the ten buses are on the
   map. `pnpm profile map before` pans the map from side to side for 60 seconds. It reports frames a
   second of each surface of the app (the map is its own surface) from SurfaceFlinger, the UI and
   JS thread frame rates from the app, and the janky frames Android counted.
3. **Battery.** With a charged phone, `pnpm profile battery-start before`, then unplug it and share
   a real trip for 30 minutes. Plug it back in and run `pnpm profile battery-stop before`. It
   reports the battery level drop and Android's own estimate (batterystats) of what DevBus used.
   Keep the screen on, or check first that the phone does not stop DevBus in the background.

Run the same steps with the after APK and the label `after`, on the same phone, at about the same
battery level and temperature.
