import type { LiveBus } from '@devbus/shared';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';

import { applyReport, applyStatus } from '../tracking/liveUpdates';

import { reportBadges } from './badges';
import { thanksMessage } from './thanks';

// Shows the key and what goes into it, so the tests read without the texts.
const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${Object.values(values).join(' ')}` : key) as unknown as TFunction;

describe('report badges', () => {
  const badges = (bus: Pick<LiveBus, 'fullness' | 'breakdown'>) =>
    reportBadges(t, bus).map(({ kind, label }) => `${kind}: ${label}`);

  it('tells a crowded bus with its level, and a breakdown', () => {
    expect(badges({ fullness: 'standing', breakdown: false })).toEqual([
      'crowded: report.type.crowded · report.fullness.standing',
    ]);
    expect(badges({ fullness: 'packed', breakdown: true })).toEqual([
      'crowded: report.type.crowded · report.fullness.packed',
      'breakdown: report.badge.breakdown',
    ]);
  });

  it('has nothing to warn of for a bus with seats free, or nothing reported', () => {
    expect(badges({ fullness: 'seatsFree', breakdown: false })).toEqual([]);
    expect(badges({ fullness: null, breakdown: false })).toEqual([]);
  });
});

describe('the thank-you', () => {
  const label = 'Crowded · Standing';
  const said = (waitingAhead: number, cancelled = false) => ({ waitingAhead, cancelled });

  it('says how many people waiting ahead the report reaches', () => {
    expect(thanksMessage(t, 'crowded', label, said(4))).toBe(`report.thanksWaiting 4 ${label}`);
    expect(thanksMessage(t, 'breakdown', label, said(1))).toBe(`report.thanksWaitingOne ${label}`);
    expect(thanksMessage(t, 'crowded', label, said(0))).toBe(`report.thanksDetail ${label}`);
  });

  it('says a cancelled bus waits for another rider, until it is off the map', () => {
    expect(thanksMessage(t, 'cancelled', label, said(3))).toBe('report.thanksCancelledPending');
    expect(thanksMessage(t, 'cancelled', label, said(3, true))).toBe(
      'report.thanksCancelledWaiting 3',
    );
    expect(thanksMessage(t, 'cancelled', label, said(0, true))).toBe('report.thanksCancelled');
  });

  it('only thanks a rider on the wrong bus', () => {
    expect(thanksMessage(t, 'wrong_bus', label, said(5))).toBe('report.thanksWrongBus');
  });
});

describe('reports that arrive live', () => {
  const bus = (tripId: string) =>
    ({ position: { tripId }, fullness: null, breakdown: false }) as unknown as LiveBus;
  const buses = [bus('a'), bus('b')];

  it('changes only the bus it is about', () => {
    const crowded = applyReport(buses, { tripId: 'a', type: 'crowded', fullness: 'packed' });
    expect(crowded.map(({ fullness }) => fullness)).toEqual(['packed', null]);
    const broken = applyReport(crowded, { tripId: 'b', type: 'breakdown', fullness: null });
    expect(broken.map(({ fullness, breakdown }) => [fullness, breakdown])).toEqual([
      ['packed', false],
      [null, true],
    ]);
  });

  it('takes a cancelled bus off the list', () => {
    const left = applyStatus(buses, { tripId: 'a', routeId: 'r', status: 'cancelled' });
    expect(left.map(({ position }) => position.tripId)).toEqual(['b']);
  });
});
