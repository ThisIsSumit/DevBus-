import { expect, it, vi } from 'vitest';

import { glideFor } from './mapMotion';

vi.mock('react-native-reanimated', () => ({
  Easing: {
    linear: 0,
    cubic: 0,
    quad: 0,
    bounce: 0,
    out: () => 0,
    inOut: () => 0,
    bezier: () => 0,
  },
  ReduceMotion: { System: 'system' },
}));

it('glides for as long as the bus drove, and catches up quickly after a silence', () => {
  const seconds = [0, 3, 8, 20, 61].map((drove) => glideFor(drove * 1000) / 1000);
  expect(seconds).toEqual([3, 3, 8, 15, 3]);
});
