import { expect, it } from 'vitest';

import { drivenOn } from './mapMotion';

it('drives a bus on at its own speed for up to 25 s, and never off the route', () => {
  const bus = { distanceAlong: 1000, speed: 10 };
  const outbound = [-5, 0, 10, 25, 60].map((seconds) => drivenOn(bus, 'outbound', seconds, 5000));
  expect(outbound).toEqual([1000, 1000, 1100, 1250, 1250]);
  expect(drivenOn(bus, 'inbound', 10, 5000)).toBe(900);
  expect(drivenOn(bus, 'outbound', 25, 1100)).toBe(1100);
  expect(drivenOn({ distanceAlong: 50, speed: 10 }, 'inbound', 25, 5000)).toBe(0);
});
