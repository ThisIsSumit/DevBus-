import { expect, it } from 'vitest';

import { serviceDateOf } from './serviceDate';

const everyDay = [1, 2, 3, 4, 5, 6, 7];
/** Saturday 17 January in India at that time. */
const at = (clock: string) => Date.parse(`2026-01-17T${clock}:00+05:30`);

it('picks the run that sets off closest to now', () => {
  expect(serviceDateOf({ departTime: '08:30:00', daysOfWeek: everyDay }, at('09:35'))).toBe(
    '2026-01-17',
  );
  // Late on Saturday the early bus is Sunday's, and after midnight the late bus is last night's.
  expect(serviceDateOf({ departTime: '00:30:00', daysOfWeek: everyDay }, at('23:50'))).toBe(
    '2026-01-18',
  );
  expect(serviceDateOf({ departTime: '23:30:00', daysOfWeek: everyDay }, at('00:20'))).toBe(
    '2026-01-16',
  );
});

it('only uses days the bus runs', () => {
  expect(serviceDateOf({ departTime: '08:30:00', daysOfWeek: [7] }, at('09:35'))).toBe(
    '2026-01-18',
  );
  expect(serviceDateOf({ departTime: '08:30:00', daysOfWeek: [3] }, at('09:35'))).toBeUndefined();
});
