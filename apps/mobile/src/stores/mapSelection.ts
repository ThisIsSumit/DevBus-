import { create } from 'zustand';

/**
 * Hamirpur Bus Stand, whose id `pnpm db:seed` never changes. Later: the stop nearest to the phone, or
 * the one the rider picked.
 */
export const YOUR_STOP_ID = 'c1f9c8f4-aad5-8c96-81bc-b2ffd3e0fa98';

type MapSelection = {
  /** The stop in the middle of the map, whose next buses are listed. */
  stopId: string;
  /** Only this route. */
  routeId?: string;
};

/** What the Map tab shows. Other screens set it before opening the tab. */
export const useMapSelection = create<MapSelection>(() => ({ stopId: YOUR_STOP_ID }));

/** Always a new object, so choosing the same stop again moves the map back to it. */
export function showOnMap({ stopId = YOUR_STOP_ID, routeId }: Partial<MapSelection>) {
  useMapSelection.setState({ stopId, routeId }, true);
}
