import { openDatabaseSync } from 'expo-sqlite';

import { createTransitStore, type TransitStore } from './transitStore';

let opened: TransitStore | undefined;
/** Opened on first use. */
export const transitStore = () => (opened ??= createTransitStore(openDatabaseSync('transit.db')));
