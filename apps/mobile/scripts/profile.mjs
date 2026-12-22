#!/usr/bin/env node
/*
 * Measures DevBus on a phone over adb. See docs/performance.md for when to run each step.
 *
 *   node scripts/profile.mjs start <apk> <label> [runs]   install, then cold start `runs` times (10)
 *   node scripts/profile.mjs map <label> [seconds]        map frame rate while panning (60 s)
 *   node scripts/profile.mjs battery-start <label>        before 30 minutes of sharing
 *   node scripts/profile.mjs battery-stop <label>         after them
 *
 * The APK must be a profiling build (EXPO_PUBLIC_PROFILE=1), which logs "DevBusPerf" lines and shows
 * ten simulated buses. Results go to apps/mobile/.perf/<label>-<step>.json, raw dumps beside them.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = 'com.devbus.app';
const ACTIVITY = `${APP}/.MainActivity`;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '.perf');
mkdirSync(OUT, { recursive: true });

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const shell = (command) => adb('shell', command);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round = (value, places = 1) => Number(value.toFixed(places));

function save(label, step, result, raw) {
  const file = join(OUT, `${label}-${step}.json`);
  writeFileSync(file, JSON.stringify(result, null, 2));
  if (raw) writeFileSync(join(OUT, `${label}-${step}.txt`), raw);
  console.log(JSON.stringify(result, null, 2));
  console.log(`Saved ${file}`);
}

function phone() {
  const prop = (name) => shell(`getprop ${name}`).trim();
  return {
    model: `${prop('ro.product.manufacturer')} ${prop('ro.product.model')}`,
    android: prop('ro.build.version.release'),
    soc: prop('ro.soc.model') || prop('ro.board.platform'),
    ramMb: Math.round(Number(/MemTotal:\s+(\d+)/.exec(shell('cat /proc/meminfo'))?.[1] ?? 0) / 1024),
    app: /versionName=(\S+)/.exec(shell(`dumpsys package ${APP}`))?.[1],
  };
}

/** Logcat times as epoch milliseconds. */
const logTime = (line) => Math.round(Number(line.trim().split(/\s+/)[0]) * 1000);

async function coldStart(apk, label, runs = 10) {
  if (!apk || !label) throw new Error('Usage: start <apk> <label> [runs]');
  console.log(`Installing ${apk}`);
  adb('install', '-r', apk);
  const results = [];
  // The first start after installing also compiles the app, so it is measured but not counted.
  for (let run = 0; run <= runs; run += 1) {
    shell(`am force-stop ${APP}`);
    await sleep(3000);
    adb('logcat', '-c');
    const launch = shell(`am start-activity -W -n ${ACTIVITY}`);
    const firstFrame = Number(/TotalTime:\s*(\d+)/.exec(launch)?.[1]);
    let mapReady;
    for (let waited = 0; waited < 40_000 && mapReady === undefined; waited += 500) {
      await sleep(500);
      const log = adb('logcat', '-d', '-v', 'epoch');
      const started = log.split('\n').find((line) => /Start proc \d+:com\.devbus\.app\//.test(line));
      const ready = log.split('\n').find((line) => line.includes('DevBusPerf mapReady'));
      if (started && ready) mapReady = logTime(ready) - logTime(started);
    }
    console.log(`run ${run}: first frame ${firstFrame} ms, map ready ${mapReady ?? 'never'} ms`);
    results.push({ run, firstFrame, mapReady });
  }
  const counted = results.slice(1);
  const ready = counted.map(({ mapReady }) => mapReady).filter((value) => value !== undefined);
  save(label, 'start', {
    phone: phone(),
    runs: counted.length,
    firstFrameMedianMs: median(counted.map(({ firstFrame }) => firstFrame)),
    mapReadyMedianMs: ready.length ? median(ready) : null,
    mapReadyMissed: counted.length - ready.length,
    all: results,
  });
}

/** Frame times of one surface, from SurfaceFlinger: the last 127 frames it showed. */
function presented(layer) {
  const lines = shell(`dumpsys SurfaceFlinger --latency "${layer}"`).trim().split('\n');
  const period = Number(lines[0]);
  const times = lines
    .slice(1)
    .map((line) => Number(line.trim().split(/\s+/)[1]))
    .filter((time) => time > 0 && time < Number.MAX_SAFE_INTEGER);
  return { period, times };
}

async function mapFps(label, seconds = 60) {
  if (!label) throw new Error('Usage: map <label> [seconds]');
  const [width, height] = /(\d+)x(\d+)/.exec(shell('wm size')).slice(1).map(Number);
  const layers = shell('dumpsys SurfaceFlinger --list')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.includes(APP));
  if (layers.length === 0) throw new Error('Open DevBus on the Home map first.');
  const frames = new Map(layers.map((layer) => [layer, new Set()]));
  let period = 0;

  adb('logcat', '-c');
  shell(`dumpsys gfxinfo ${APP} reset`);
  const end = Date.now() + seconds * 1000;
  const y = Math.round(height * 0.3);
  let left = true;
  while (Date.now() < end) {
    // Pans the map above the sheet, from side to side.
    const [from, to] = left ? [0.75, 0.25] : [0.25, 0.75];
    shell(`input swipe ${Math.round(width * from)} ${y} ${Math.round(width * to)} ${y} 600`);
    left = !left;
    for (const layer of layers) {
      const sample = presented(layer);
      period = sample.period || period;
      sample.times.forEach((time) => frames.get(layer).add(time));
    }
  }

  const surfaces = [...frames].map(([layer, set]) => {
    const times = [...set].sort((a, b) => a - b);
    const span = (times.at(-1) - times[0]) / 1e9;
    const gaps = times.slice(1).map((time, index) => time - times[index]);
    const long = gaps.filter((gap) => gap > period * 1.5).length;
    return {
      layer,
      frames: times.length,
      fps: span > 0 ? round((times.length - 1) / span) : 0,
      framesLate: gaps.length ? round((100 * long) / gaps.length) : 0,
    };
  });
  const gfx = shell(`dumpsys gfxinfo ${APP}`);
  const log = adb('logcat', '-d', '-s', 'ReactNativeJS:I');
  const meter = (thread) =>
    [...log.matchAll(new RegExp(`DevBusPerf fps ${thread}=([\\d.]+)`, 'g'))].map((m) => Number(m[1]));
  const ui = meter('ui');
  const js = meter('js');
  save(
    label,
    'map',
    {
      phone: phone(),
      seconds,
      refreshHz: period ? round(1e9 / period) : null,
      surfaces: surfaces.filter(({ frames: count }) => count > 1),
      uiThreadFpsMedian: ui.length ? median(ui) : null,
      jsThreadFpsMedian: js.length ? median(js) : null,
      hwuiJankyPercent: Number(/Janky frames: \d+ \(([\d.]+)%\)/.exec(gfx)?.[1] ?? NaN),
      hwuiP90Ms: Number(/90th percentile: (\d+)ms/.exec(gfx)?.[1] ?? NaN),
      hwuiP99Ms: Number(/99th percentile: (\d+)ms/.exec(gfx)?.[1] ?? NaN),
    },
    gfx,
  );
}

function battery() {
  const dump = shell('dumpsys battery');
  return {
    level: Number(/level: (\d+)/.exec(dump)?.[1]),
    plugged: /(AC|USB|Wireless) powered: true/.test(dump),
  };
}

function batteryStart(label) {
  if (!label) throw new Error('Usage: battery-start <label>');
  shell('dumpsys batterystats --reset');
  const state = { ...battery(), at: new Date().toISOString() };
  writeFileSync(join(OUT, `${label}-battery-start.json`), JSON.stringify(state, null, 2));
  console.log(state);
  console.log('Unplug the phone now, share a trip for 30 minutes, then plug it in and run battery-stop.');
}

async function batteryStop(label) {
  if (!label) throw new Error('Usage: battery-stop <label>');
  const { readFileSync } = await import('node:fs');
  const start = JSON.parse(readFileSync(join(OUT, `${label}-battery-start.json`), 'utf8'));
  const now = battery();
  const uid = /userId=(\d+)/.exec(shell(`dumpsys package ${APP}`))?.[1];
  const appUid = uid ? `u0a${Number(uid) - 10000}` : undefined;
  const stats = shell(`dumpsys batterystats ${APP}`);
  const estimate = appUid
    ? Number(new RegExp(`UID ${appUid}: ([\\d.]+)`).exec(stats)?.[1] ?? NaN)
    : NaN;
  const minutes = (Date.now() - Date.parse(start.at)) / 60_000;
  save(
    label,
    'battery',
    {
      phone: phone(),
      minutes: round(minutes),
      levelStart: start.level,
      levelEnd: now.level,
      levelDrop: start.level - now.level,
      appEstimateMah: estimate,
      note: 'appEstimateMah is Android’s own estimate (batterystats) for DevBus since the reset.',
    },
    stats,
  );
}

const [step, ...args] = process.argv.slice(2);
const steps = {
  start: () => coldStart(args[0], args[1], args[2] ? Number(args[2]) : undefined),
  map: () => mapFps(args[0], args[1] ? Number(args[1]) : undefined),
  'battery-start': () => batteryStart(args[0]),
  'battery-stop': () => batteryStop(args[0]),
};
if (!steps[step]) {
  console.log('Steps: start <apk> <label> [runs] | map <label> [seconds] | battery-start <label> | battery-stop <label>');
  process.exit(1);
}
await steps[step]();
