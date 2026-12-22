import { create } from 'zustand';

import { storage } from '../../lib/mmkv';

const KEY = 'batterySaver';

/** How often the GPS reports while a bus is shared. */
export const FIX_EVERY_MS = 20_000;
/** With the battery saver: half as often. Buses still glide between, only less exactly. */
export const SAVER_FIX_EVERY_MS = 40_000;

export const useBatterySaver = create<{ on: boolean }>(() => ({
  on: storage.getBoolean(KEY) ?? false,
}));

/** Kept for later launches. A GPS running now is started again with it: see refreshGps. */
export function setBatterySaver(on: boolean) {
  storage.set(KEY, on);
  useBatterySaver.setState({ on });
}

/** The phone's own battery saver turns it on too, as the rider has already chosen to save. */
export const fixEveryMs = (saver: boolean, phoneSaving: boolean) =>
  saver || phoneSaving ? SAVER_FIX_EVERY_MS : FIX_EVERY_MS;
