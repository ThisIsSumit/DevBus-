import { create } from 'zustand';

/** Later: the stop nearest to the phone, or the one the rider picked. */
export const YOUR_STOP_ID = 'hamirpur-bus-stand';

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
