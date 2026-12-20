import { describe, expect, it } from 'vitest';

import { measure, sliceAlong } from './geo';

describe('sliceAlong', () => {
  const shape = [0, 0.01, 0.02, 0.03].map((lng) => ({ lat: 31, lng }));
  const distances = measure(shape);
  const length = distances.at(-1)!;

  it('cuts a shape in two that meet at the same place', () => {
    const before = sliceAlong(shape, distances, 0, length / 2);
    const after = sliceAlong(shape, distances, length / 2, length);
    expect(before.map(({ lng }) => lng)).toEqual([0, 0.01, expect.closeTo(0.015)]);
    expect(after.map(({ lng }) => lng)).toEqual([expect.closeTo(0.015), 0.02, 0.03]);
    expect(before.at(-1)).toEqual(after[0]);
  });
});
