import { describe, expect, it } from 'vitest';

import { UNA_ROUTE_ID } from '../../../../mocks/ids';
import { routes } from '../../../../mocks/routes';
import { advance, roadTo, type Progress } from '../fixes';

import { atUsualSpeed, readGpx } from './gpx';
import { fixesOf, matchRoute } from './track';

const gpx = (points: string) =>
  `<?xml version="1.0"?><gpx><trk><name>Una</name><trkseg>${points}</trkseg></trk></gpx>`;
const START = Date.parse('2026-01-17T03:00:00Z');

describe('readGpx', () => {
  it('reads points with their times, however they are written', () => {
    const text = gpx(`
      <trkpt lat="31.60" lon="76.50"><ele>780</ele><time>2026-01-17T03:00:00Z</time></trkpt>
      <trkpt lon='76.51' lat='31.61'>
        <time> 2026-01-17T03:00:10.500Z </time>
      </trkpt>`);
    expect(readGpx(text)).toEqual([
      { lat: 31.6, lng: 76.5, at: START },
      { lat: 31.61, lng: 76.51, at: START + 10_500 },
    ]);
  });

  it('leaves out points that go back in time', () => {
    const text = gpx(
      ['03:00:00', '03:00:20', '03:00:10', '03:00:30']
        .map((t) => `<trkpt lat="31" lon="76"><time>2026-01-17T${t}Z</time></trkpt>`)
        .join(''),
    );
    expect(readGpx(text).map(({ at }) => (at - START) / 1000)).toEqual([0, 20, 30]);
  });

  it('drives at 35 km/h when there are no times', () => {
    const [, end] = readGpx(gpx('<trkpt lat="31" lon="76"/><trkpt lat="31.1" lon="76"/>'));
    expect((end?.at ?? 0) / 60_000).toBeCloseTo((11.12 / 35) * 60, 1);
  });

  it('refuses a file without a track', () => {
    expect(() => readGpx('<gpx></gpx>')).toThrow();
    expect(() => readGpx('not a gpx file')).toThrow();
  });
});

describe('a replay', () => {
  const una = routes.find(({ id }) => id === UNA_ROUTE_ID)!;
  const there = atUsualSpeed(una.shape);
  const back = atUsualSpeed([...una.shape].reverse());

  it('finds the road and the direction', () => {
    expect(matchRoute(there, routes)).toMatchObject({ route: una, direction: 'outbound' });
    expect(matchRoute(back, routes)).toMatchObject({ route: una, direction: 'inbound' });
    expect(matchRoute(there, routes)?.off).toBeLessThan(1);
  });

  it.each([1, 10, 60])('played %d times as fast, never has a fix from the future', (speed) => {
    const now = Date.parse('2026-01-17T06:00:00Z');
    fixesOf(there, speed, now).forEach((fix, n) => {
      expect(fix.at).toBeLessThanOrEqual(now + (n * 20_000) / speed + 1);
    });
  });

  it('ends at the drop stop, or 10 minutes after the bus stopped for good', () => {
    const play = (dropStopId: string, track = there) => {
      const road = roadTo(dropStopId, una, 'outbound');
      let progress: Progress = {};
      for (const fix of fixesOf(track, 1, START)) {
        const step = advance(progress, fix, road);
        progress = step.progress;
        if (step.end) return step.end;
      }
      return undefined;
    };
    for (const stop of una.stops.slice(1)) expect(play(stop.id)).toBe('drop');
    expect(play(una.stops.at(-1)!.id, there.slice(0, there.length / 2))).toBe('still');
  });
});
