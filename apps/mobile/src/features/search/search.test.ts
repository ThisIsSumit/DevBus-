import { expect, it } from 'vitest';

import { UNA_BUS_STAND_ID } from '../../../mocks/ids';
import { routes } from '../../../mocks/routes';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { search, searchedTown, townsOf } from './match';
import { parseRecent, withRecent } from './recent';

const find = (text: string) => {
  const { stops, trips } = search(text, routes);
  return {
    stops: stops.map((stop) => stop.id),
    trips: trips.map((trip) =>
      townsOf(trip)
        .map((town) => town?.en)
        .join(' → '),
    ),
  };
};

it('finds the stops and routes of the Search design, bus stand first', () => {
  const { stops, trips } = find('Una');
  expect(stops[0]).toBe(UNA_BUS_STAND_ID);
  expect(stops).toHaveLength(4);
  expect(trips).toEqual(['Una → Hamirpur', 'Hamirpur → Una']);
});

it('matches beginnings of words, in any order, in both languages', () => {
  expect(find('ch').trips).toEqual(['Chandigarh → Hamirpur', 'Hamirpur → Chandigarh']);
  expect(find('stand mandi').stops).toEqual(['mandi-bus-stand']);
  expect(find('ऊना')).toEqual(find('una'));
  expect(find('andi').trips).toEqual([]);
});

it('lists a shared stop once, and nothing for an empty search', () => {
  expect(find('hamirpur').stops).toEqual([YOUR_STOP_ID]);
  expect(find('hamirpur').trips).toHaveLength(10);
  expect(find('  ')).toEqual({ stops: [], trips: [] });
  expect(find('(.*')).toEqual({ stops: [], trips: [] });
});

it('remembers the town that was searched for', () => {
  const town = (text: string) => searchedTown(text, search(text, routes).trips[0]!).en;
  expect(town('una')).toBe('Una');
  expect(town('hamir')).toBe('Hamirpur');
});

it('keeps the newest searches, each once', () => {
  const place = (en: string) => ({ en, hi: en });
  const recent = ['a', 'b', 'c', 'd', 'e', 'f'].map(place);
  expect(
    withRecent(recent, place('c'))
      .map(({ en }) => en)
      .join(''),
  ).toBe('cabdef');
  expect(
    withRecent(recent, place('z'))
      .map(({ en }) => en)
      .join(''),
  ).toBe('zabcde');
});

it('survives damaged saved searches', () => {
  expect(parseRecent(undefined)).toEqual([]);
  expect(parseRecent('{oops')).toEqual([]);
  expect(parseRecent('[null, 3, {"en":"Una","hi":"ऊना"}]')).toEqual([{ en: 'Una', hi: 'ऊना' }]);
});
