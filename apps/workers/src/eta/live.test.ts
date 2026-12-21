import { describe, expect, it } from 'vitest';

import type { Trip } from '../location/match';

import { forecast } from './live';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
// 08:30 India time on that day.
const DEPARTS = Date.parse('2026-01-17T03:00:00Z');
const stops = [0, 3500, 7000].map((along, n) => ({ stopId: `s${n}`, along }));
const trip: Trip = {
  id: 'trip-1',
  status: 'live',
  over: false,
  routeId: 'r1',
  direction: 'outbound',
  lengthM: 7000,
  firstStopM: 0,
  lastStopM: 7000,
  scheduledTripId: 'st-1',
  serviceDate: '2026-01-17',
  departTime: '08:30:00',
  typicalDelayS: null,
  delaySamples: 0,
};

/** The bus at the first stop, `minutes` after the timetable has it leave. */
const at = (minutes: number, along = 0) => ({ at: DEPARTS + minutes * MINUTE, along });
const run = (bus: ReturnType<typeof at>, more: Partial<Parameters<typeof forecast>[0]> = {}) =>
  forecast({
    trip,
    stops,
    bus,
    track: [bus],
    history: () => undefined,
    wasLate: false,
    arrived: false,
    ...more,
  });

describe('how late a live bus is', () => {
  it('compares its ETA at the next stop with the timetable there', () => {
    // At 35 km/h with halts, the timetable has it at s1 6 minutes after it leaves; the ETA is 5.5.
    expect(run(at(0)).delayS).toBe(-30);
    expect(run(at(10)).delayS).toBe(10 * 60 - 30);
  });

  it('is late from 5 minutes, and on time again only once it has caught up a minute more', () => {
    expect(run(at(5)).late).toBe(false);
    expect(run(at(5.6)).late).toBe(true);
    expect(run(at(4.8), { wasLate: true }).late).toBe(true);
    expect(run(at(4.4), { wasLate: true }).late).toBe(false);
  });

  it('knows nothing past its last stop, and stays as it was', () => {
    const end = at(30, 7000);
    expect(run(end, { arrived: true, wasLate: true })).toMatchObject({ delayS: null, late: true });
  });
});

describe('the stops it went by', () => {
  it('tells each with its time in the timetable', () => {
    const { passes } = run(at(8, 4000), { before: at(4, 3000) });
    expect(passes).toEqual([
      { stopId: 's1', passedAt: DEPARTS + 6 * MINUTE, timetableAt: DEPARTS + 6 * MINUTE },
    ]);
  });

  it('counts arriving at the last stop as passing it', () => {
    const { passes, times } = run(at(20, 6900), { before: at(19, 6500), arrived: true });
    expect(times).toEqual([]);
    expect(passes).toEqual([
      { stopId: 's2', passedAt: DEPARTS + 20 * MINUTE, timetableAt: DEPARTS + 12 * MINUTE },
    ]);
  });
});
