import { readFileSync, writeFileSync } from 'node:fs';

/*
 * Writes una-trip.json: one bus from Hamirpur to Una with two phones on board, as a recording would
 * look. Made up, until there is a real one. Run it again after the road in apps/api/seed changes:
 *   npx tsx src/location/fixtures/simulate.ts
 */

type Expected = 'ok' | 'offRoad' | 'backwards' | 'tooFast';
export type Sample = {
  rider: 'anil' | 'meera';
  /** Seconds since the bus set off: when the phone was there, and when the API heard of it. */
  at: number;
  sentAt: number;
  lat: number;
  lng: number;
  accuracyM: number;
  speed: number;
  /** Where the bus really was, in metres along the road. */
  along: number;
  expect: Expected;
};

const SPEED = 10;
const FIX_EVERY_S = 20;
const SEND_EVERY_S = 15;
/** The bus waits here for 3 minutes. */
const JAM = { at: 12_000, seconds: 180 };
/** Anil's phone finds no network between these. */
const DEAD_ZONE = { from: 1600, to: 2400 };
/** Meera gets on here, and her phone sometimes thinks it is on another road. */
const MEERA_FROM_M = 8000;
const LOST_FROM_S = 2000;
const LOST_FIXES = 3;
/** Anil's phone once puts him far ahead. */
const JUMP_AT_S = 900;
const JUMP_M = 3000;

const random = seeded(7);
const road = readRoad();
const total = road.at(-1)!.along;

const samples: Sample[] = [];
// The app stops with the first point within 150 m of the last stop.
for (let at = 0; alongAt(at - FIX_EVERY_S) < total - 150; at += FIX_EVERY_S) {
  samples.push(sample('anil', at, 8));
  const later = at + 7;
  if (alongAt(later) > MEERA_FROM_M && alongAt(later) < total)
    samples.push(sample('meera', later, 25));
}
samples.sort((a, b) => a.sentAt - b.sentAt || a.at - b.at);
const file = new URL('una-trip.json', import.meta.url);
writeFileSync(file, `[\n${samples.map((each) => `  ${JSON.stringify(each)}`).join(',\n')}\n]\n`);

function sample(rider: Sample['rider'], at: number, accuracyM: number): Sample {
  const along = alongAt(at);
  const jump = rider === 'anil' && at === JUMP_AT_S;
  const lost =
    rider === 'meera' && at >= LOST_FROM_S && at < LOST_FROM_S + LOST_FIXES * FIX_EVERY_S;
  const { lat, lng, perLat, perLng } = placeAt(jump ? along + JUMP_M : along);
  const noise = () => (random() + random() + random() - 1.5) * accuracyM * 0.7;
  const noNetwork = rider === 'anil' && at >= DEAD_ZONE.from && at < DEAD_ZONE.to;
  const ready = noNetwork ? DEAD_ZONE.to : at;
  return {
    rider,
    at,
    sentAt: Math.ceil((ready + 1) / SEND_EVERY_S) * SEND_EVERY_S,
    lat: round(lat + (noise() + (lost ? 400 : 0)) / perLat, 6),
    lng: round(lng + (noise() + (lost ? 400 : 0)) / perLng, 6),
    accuracyM,
    speed: alongAt(at + 1) > along ? SPEED : 0,
    along: round(along, 0),
    expect: jump ? 'tooFast' : lost ? 'offRoad' : 'ok',
  };
}

function alongAt(seconds: number) {
  const jamStart = JAM.at / SPEED;
  if (seconds <= jamStart) return seconds * SPEED;
  return Math.max(JAM.at, (seconds - JAM.seconds) * SPEED);
}

function placeAt(along: number) {
  const end = Math.max(
    road.findIndex((point) => point.along >= along),
    1,
  );
  const [a, b] = [road[end - 1]!, road[end]!];
  const part = (along - a.along) / (b.along - a.along);
  const lat = a.lat + (b.lat - a.lat) * part;
  return { lat, lng: a.lng + (b.lng - a.lng) * part, ...metresPerDegree(lat) };
}

function readRoad() {
  const url = new URL('../../../../api/seed/hamirpur-una.geojson', import.meta.url);
  const { features } = JSON.parse(readFileSync(url, 'utf8')) as {
    features: { geometry: { type: string; coordinates: [number, number][] } }[];
  };
  const line = features.find(({ geometry }) => geometry.type === 'LineString')!;
  let along = 0;
  return line.geometry.coordinates.map(([lng, lat], index, all) => {
    const before = all[index - 1];
    if (before) {
      const { perLat, perLng } = metresPerDegree((lat + before[1]) / 2);
      along += Math.hypot((lat - before[1]) * perLat, (lng - before[0]) * perLng);
    }
    return { lat, lng, along };
  });
}

/** On the ellipsoid of the GPS, as PostGIS measures too. On a round earth the trip is 100 m off. */
function metresPerDegree(lat: number) {
  const phi = (lat * Math.PI) / 180;
  return {
    perLat: 111_132.954 - 559.822 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi),
    perLng: 111_412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi),
  };
}

/** The same noise on every run (mulberry32). */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function round(value: number, digits: number) {
  return Number(value.toFixed(digits));
}
