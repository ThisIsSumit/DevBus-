import type { LocationObject } from 'expo-location';
import { defineTask } from 'expo-task-manager';

import { GPS_TASK, toFix } from './gps';
import { takeFixes } from './sharing';

/**
 * Where the phone brings its GPS fixes. Imported by the app's entry file, because Android may start the
 * app just for this, without any screen.
 */
defineTask<{ locations?: LocationObject[] }>(GPS_TASK, async ({ data, error }) => {
  if (error) console.warn('The GPS stopped', error.message);
  else if (data.locations?.length) await takeFixes(data.locations.map(toFix), 'gps');
});
