import type { Direction, PlaceName, Route, RouteStop } from '@devbus/shared';

/** More stops than this would push the routes under the keyboard. Typing more narrows them. */
const MAX_STOPS = 4;

export type Trip = { route: Route; direction: Direction };

// Not \p{L}: Hermes may not know it, and it would cut Hindi words at their vowel signs.
const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s,.()[\]·-]+/)
    .filter(Boolean);

/** Every word typed must begin a word of the name, in either language. */
function matches(query: string[], name: PlaceName) {
  const fits = (text: string) => {
    const parts = words(text);
    return query.every((typed) => parts.some((part) => part.startsWith(typed)));
  };
  return fits(name.en) || fits(name.hi);
}

const nameOf = (stop: RouteStop): PlaceName => ({ en: stop.nameEn, hi: stop.nameHi });

/** The two towns, in the order this direction drives them. */
export const townsOf = ({ route, direction }: Trip) =>
  direction === 'outbound' ? [route.start, route.end] : [route.end, route.start];

/** Each stop once, the stops where a route ends first: those are the bus stands. */
export function uniqueStops(routes: Route[]) {
  const ends = routes.flatMap(({ stops }) => [stops[0], stops.at(-1)]);
  const all = [...ends, ...routes.flatMap(({ stops }) => stops)];
  return [...new Map(all.flatMap((stop) => (stop ? [[stop.id, stop]] : []))).values()];
}

/** Trips from the town come first, then trips to it. */
export function search(text: string, routes: Route[]): { stops: RouteStop[]; trips: Trip[] } {
  const query = words(text);
  if (query.length === 0) return { stops: [], trips: [] };

  const trips = routes.flatMap((route): Trip[] => [
    { route, direction: 'outbound' },
    { route, direction: 'inbound' },
  ]);
  const matching = (end: 0 | 1) =>
    trips.filter((trip) => {
      const town = townsOf(trip)[end];
      return town !== undefined && matches(query, town);
    });
  return {
    stops: uniqueStops(routes)
      .filter((stop) => matches(query, nameOf(stop)))
      .slice(0, MAX_STOPS),
    trips: [...new Set([...matching(0), ...matching(1)])],
  };
}

/** The town of this trip that was searched for, to remember it. */
export function searchedTown(text: string, { route }: Trip) {
  return matches(words(text), route.end) ? route.end : route.start;
}
