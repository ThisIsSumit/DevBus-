import type { PlaceName } from '@devbus/shared';

const MAX_RECENT = 6;

const isPlaceName = (value: unknown): value is PlaceName =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as PlaceName).en === 'string' &&
  typeof (value as PlaceName).hi === 'string';

/** Reads what was saved. Anything unexpected is left out. */
export function parseRecent(saved: string | undefined): PlaceName[] {
  try {
    const value: unknown = JSON.parse(saved ?? '[]');
    return Array.isArray(value) ? value.filter(isPlaceName) : [];
  } catch {
    return [];
  }
}

/** Newest first, each place once. */
export const withRecent = (recent: PlaceName[], { en, hi }: PlaceName) =>
  [{ en, hi }, ...recent.filter((place) => place.en !== en)].slice(0, MAX_RECENT);
