import type { PlaceName, Route, RouteStop } from '@devbus/shared';

import { measure } from '../src/lib/geo';
import { YOUR_STOP_ID } from '../src/stores/mapSelection';

import { UNA_BUS_STAND_ID, UNA_ROUTE_ID } from './ids';

/*
 * For the tests. The app gets the same roads from the API: see apps/api/seed.
 *
 * The towns are roughly in the right place. The roads between them are made up, and so are the
 * stops in [brackets], which wait for their real names and positions.
 */

/** Points in the smoothed shape for each point of the road. */
const STEPS = 8;

type RoadPoint = { lat: number; lng: number; stop?: Pick<RouteStop, 'id' | 'nameEn' | 'nameHi'> };
type Road = RoadPoint[];

const HAMIRPUR = {
  id: YOUR_STOP_ID,
  nameEn: 'Hamirpur Bus Stand',
  nameHi: 'हमीरपुर बस स्टैंड',
};

const unaRoad: Road = [
  { lat: 31.6862, lng: 76.5213, stop: HAMIRPUR },
  { lat: 31.679, lng: 76.5037 },
  { lat: 31.6579, lng: 76.4978 },
  { lat: 31.655, lng: 76.4766 },
  { lat: 31.6324, lng: 76.4719 },
  {
    lat: 31.628,
    lng: 76.452,
    stop: { id: 'una-road-1', nameEn: '[Una road, stop 1]', nameHi: '[ऊना मार्ग, स्टॉप 1]' },
  },
  { lat: 31.612, lng: 76.4464 },
  { lat: 31.6067, lng: 76.4273 },
  { lat: 31.5874, lng: 76.4259 },
  {
    lat: 31.5839,
    lng: 76.4046,
    stop: { id: 'una-road-2', nameEn: '[Una road, stop 2]', nameHi: '[ऊना मार्ग, स्टॉप 2]' },
  },
  { lat: 31.571, lng: 76.3951 },
  { lat: 31.553, lng: 76.392 },
  { lat: 31.5386, lng: 76.3804 },
  {
    lat: 31.5418,
    lng: 76.3579,
    stop: { id: 'una-road-3', nameEn: '[Una road, stop 3]', nameHi: '[ऊना मार्ग, स्टॉप 3]' },
  },
  { lat: 31.5333, lng: 76.3427 },
  { lat: 31.5096, lng: 76.3369 },
  {
    lat: 31.507,
    lng: 76.318,
    stop: { id: 'una-road-4', nameEn: '[Una road, stop 4]', nameHi: '[ऊना मार्ग, स्टॉप 4]' },
  },
  { lat: 31.4932, lng: 76.3096 },
  { lat: 31.4916, lng: 76.2913 },
  { lat: 31.4852, lng: 76.2768 },
  {
    lat: 31.4685,
    lng: 76.2708,
    stop: { id: UNA_BUS_STAND_ID, nameEn: 'Una Bus Stand', nameHi: 'ऊना बस स्टैंड' },
  },
];

const chandigarhRoad: Road = [
  { lat: 31.6862, lng: 76.5213, stop: HAMIRPUR },
  { lat: 31.642, lng: 76.5308 },
  { lat: 31.6119, lng: 76.5683 },
  { lat: 31.5724, lng: 76.5869 },
  {
    lat: 31.53,
    lng: 76.6,
    stop: {
      id: 'chandigarh-road-1',
      nameEn: '[Chandigarh road, stop 1]',
      nameHi: '[चंडीगढ़ मार्ग, स्टॉप 1]',
    },
  },
  { lat: 31.4872, lng: 76.6215 },
  { lat: 31.4616, lng: 76.6663 },
  { lat: 31.4097, lng: 76.6754 },
  { lat: 31.3847, lng: 76.7211 },
  {
    lat: 31.34,
    lng: 76.74,
    stop: {
      id: 'chandigarh-road-2',
      nameEn: '[Chandigarh road, stop 2]',
      nameHi: '[चंडीगढ़ मार्ग, स्टॉप 2]',
    },
  },
  { lat: 31.2915, lng: 76.7243 },
  { lat: 31.2577, lng: 76.6816 },
  { lat: 31.214, lng: 76.657 },
  { lat: 31.1691, lng: 76.6346 },
  {
    lat: 31.12,
    lng: 76.62,
    stop: {
      id: 'chandigarh-road-3',
      nameEn: '[Chandigarh road, stop 3]',
      nameHi: '[चंडीगढ़ मार्ग, स्टॉप 3]',
    },
  },
  { lat: 31.0876, lng: 76.589 },
  { lat: 31.0379, lng: 76.5868 },
  { lat: 31.0117, lng: 76.5456 },
  {
    lat: 30.97,
    lng: 76.53,
    stop: {
      id: 'chandigarh-road-4',
      nameEn: '[Chandigarh road, stop 4]',
      nameHi: '[चंडीगढ़ मार्ग, स्टॉप 4]',
    },
  },
  { lat: 30.9295, lng: 76.5526 },
  { lat: 30.896, lng: 76.5832 },
  { lat: 30.858, lng: 76.6086 },
  { lat: 30.8411, lng: 76.658 },
  {
    lat: 30.8,
    lng: 76.68,
    stop: {
      id: 'chandigarh-road-5',
      nameEn: '[Chandigarh road, stop 5]',
      nameHi: '[चंडीगढ़ मार्ग, स्टॉप 5]',
    },
  },
  { lat: 30.7759, lng: 76.7359 },
  {
    lat: 30.7333,
    lng: 76.7794,
    stop: { id: 'chandigarh-bus-stand', nameEn: 'Chandigarh Bus Stand', nameHi: 'चंडीगढ़ बस स्टैंड' },
  },
];

const dharamshalaRoad: Road = [
  { lat: 31.6862, lng: 76.5213, stop: HAMIRPUR },
  { lat: 31.7136, lng: 76.5232 },
  { lat: 31.7362, lng: 76.5014 },
  { lat: 31.7658, lng: 76.5139 },
  {
    lat: 31.79,
    lng: 76.5,
    stop: {
      id: 'dharamshala-road-1',
      nameEn: '[Dharamshala road, stop 1]',
      nameHi: '[धर्मशाला मार्ग, स्टॉप 1]',
    },
  },
  { lat: 31.8166, lng: 76.4932 },
  { lat: 31.8297, lng: 76.4652 },
  { lat: 31.8591, lng: 76.4629 },
  { lat: 31.8723, lng: 76.4351 },
  {
    lat: 31.9,
    lng: 76.43,
    stop: {
      id: 'dharamshala-road-2',
      nameEn: '[Dharamshala road, stop 2]',
      nameHi: '[धर्मशाला मार्ग, स्टॉप 2]',
    },
  },
  { lat: 31.9215, lng: 76.4114 },
  { lat: 31.9467, lng: 76.4017 },
  { lat: 31.9793, lng: 76.4107 },
  { lat: 31.996, lng: 76.38 },
  { lat: 32.0273, lng: 76.3858 },
  {
    lat: 32.05,
    lng: 76.37,
    stop: {
      id: 'dharamshala-road-3',
      nameEn: '[Dharamshala road, stop 3]',
      nameHi: '[धर्मशाला मार्ग, स्टॉप 3]',
    },
  },
  { lat: 32.078, lng: 76.3771 },
  { lat: 32.1022, lng: 76.3544 },
  {
    lat: 32.13,
    lng: 76.36,
    stop: {
      id: 'dharamshala-road-4',
      nameEn: '[Dharamshala road, stop 4]',
      nameHi: '[धर्मशाला मार्ग, स्टॉप 4]',
    },
  },
  { lat: 32.1563, lng: 76.3397 },
  { lat: 32.1915, lng: 76.3408 },
  {
    lat: 32.219,
    lng: 76.3234,
    stop: {
      id: 'dharamshala-bus-stand',
      nameEn: 'Dharamshala Bus Stand',
      nameHi: 'धर्मशाला बस स्टैंड',
    },
  },
];

const mandiRoad: Road = [
  { lat: 31.6862, lng: 76.5213, stop: HAMIRPUR },
  { lat: 31.6724, lng: 76.5433 },
  { lat: 31.673, lng: 76.5679 },
  { lat: 31.6824, lng: 76.5941 },
  { lat: 31.6613, lng: 76.6148 },
  {
    lat: 31.665,
    lng: 76.64,
    stop: { id: 'mandi-road-1', nameEn: '[Mandi road, stop 1]', nameHi: '[मंडी मार्ग, स्टॉप 1]' },
  },
  { lat: 31.6624, lng: 76.6656 },
  { lat: 31.6802, lng: 76.6869 },
  { lat: 31.6735, lng: 76.7133 },
  { lat: 31.6947, lng: 76.734 },
  {
    lat: 31.69,
    lng: 76.76,
    stop: { id: 'mandi-road-2', nameEn: '[Mandi road, stop 2]', nameHi: '[मंडी मार्ग, स्टॉप 2]' },
  },
  { lat: 31.6759, lng: 76.783 },
  { lat: 31.6795, lng: 76.8113 },
  { lat: 31.6608, lng: 76.833 },
  {
    lat: 31.66,
    lng: 76.86,
    stop: { id: 'mandi-road-3', nameEn: '[Mandi road, stop 3]', nameHi: '[मंडी मार्ग, स्टॉप 3]' },
  },
  { lat: 31.6642, lng: 76.8832 },
  { lat: 31.6903, lng: 76.8918 },
  { lat: 31.6922, lng: 76.9165 },
  {
    lat: 31.708,
    lng: 76.932,
    stop: { id: 'mandi-bus-stand', nameEn: 'Mandi Bus Stand', nameHi: 'मंडी बस स्टैंड' },
  },
];

/** Leaves town on the Chandigarh road. */
const shimlaRoad: Road = [
  ...chandigarhRoad.slice(0, 4),
  { lat: 31.5478, lng: 76.6247 },
  stopAt(31.52, 76.66, 1),
  { lat: 31.4826, lng: 76.6812 },
  { lat: 31.4539, lng: 76.7238 },
  { lat: 31.4127, lng: 76.7315 },
  stopAt(31.38, 76.77, 2),
  { lat: 31.3382, lng: 76.7804 },
  { lat: 31.3114, lng: 76.8263 },
  { lat: 31.2657, lng: 76.8391 },
  stopAt(31.24, 76.89, 3),
  { lat: 31.2018, lng: 76.9064 },
  { lat: 31.1903, lng: 76.9627 },
  { lat: 31.1474, lng: 76.9851 },
  stopAt(31.14, 77.04, 4),
  { lat: 31.1135, lng: 77.0712 },
  { lat: 31.1263, lng: 77.1204 },
  {
    lat: 31.1048,
    lng: 77.1734,
    stop: { id: 'shimla-bus-stand', nameEn: 'Shimla Bus Stand', nameHi: 'शिमला बस स्टैंड' },
  },
];

function stopAt(lat: number, lng: number, n: number): RoadPoint {
  return {
    lat,
    lng,
    stop: {
      id: `shimla-road-${n}`,
      nameEn: `[Shimla road, stop ${n}]`,
      nameHi: `[शिमला मार्ग, स्टॉप ${n}]`,
    },
  };
}

export const routes: Route[] = [
  buildRoute(UNA_ROUTE_ID, 'HMR-UNA', { en: 'Una', hi: 'ऊना' }, unaRoad),
  buildRoute('chandigarh', 'HMR-CHD', { en: 'Chandigarh', hi: 'चंडीगढ़' }, chandigarhRoad),
  buildRoute('dharamshala', 'HMR-DSL', { en: 'Dharamshala', hi: 'धर्मशाला' }, dharamshalaRoad),
  buildRoute('mandi', 'HMR-MND', { en: 'Mandi', hi: 'मंडी' }, mandiRoad),
  buildRoute('shimla', 'HMR-SML', { en: 'Shimla', hi: 'शिमला' }, shimlaRoad),
];

function buildRoute(id: string, code: string, end: PlaceName, road: Road): Route {
  const start = { en: 'Hamirpur', hi: 'हमीरपुर' };
  const shape = smooth(road);
  const distances = measure(shape);
  const stops = road.flatMap(({ lat, lng, stop }, index) =>
    stop ? [{ ...stop, lat, lng, distanceAlongM: distances[index * STEPS] ?? 0 }] : [],
  );
  return {
    id,
    code,
    nameEn: `${start.en} ↔ ${end.en}`,
    nameHi: `${start.hi} ↔ ${end.hi}`,
    start,
    end,
    shape,
    lengthM: distances.at(-1) ?? 0,
    stops,
  };
}

/** Rounds the corners with a Catmull-Rom curve, which still passes through every point. */
function smooth(road: Road) {
  const at = (index: number) => {
    const point = road[Math.min(Math.max(index, 0), road.length - 1)];
    if (!point) throw new Error('Empty road');
    return point;
  };
  const curve = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 *
    (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * (b - c) + d - a) * t ** 3);

  return Array.from({ length: (road.length - 1) * STEPS + 1 }, (_, step) => {
    const index = Math.floor(step / STEPS);
    const t = (step % STEPS) / STEPS;
    const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    return { lat: curve(a.lat, b.lat, c.lat, d.lat, t), lng: curve(a.lng, b.lng, c.lng, d.lng, t) };
  });
}
