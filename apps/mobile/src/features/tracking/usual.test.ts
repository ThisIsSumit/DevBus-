import type { TFunction } from 'i18next';
import { expect, it } from 'vitest';

import { usualNote } from './usual';

const t = ((key: string, { n }: { n: number }) => `${key} ${n}`) as unknown as TFunction;

it('tells a usual delay or lead of 2 minutes and more, in whole minutes', () => {
  expect(usualNote(t, 360)).toBe('usual.late 6');
  expect(usualNote(t, -150)).toBe('usual.early 3');
  expect(usualNote(t, 119)).toBeUndefined();
  expect(usualNote(t, null)).toBeUndefined();
});
