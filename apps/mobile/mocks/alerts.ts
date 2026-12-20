import type { RepeatingAlert } from '@devbus/shared';

import { YOUR_STOP_ID } from '../src/stores/mapSelection';

import { UNA_BUS_STAND_ID, UNA_ROUTE_ID } from './ids';

/**
 * The repeating alerts of 19-alerts.png. Alerts for a single bus are not made up here: they are
 * the ones set in the app, see features/alerts/tripAlerts.
 */
export const repeatingAlerts: RepeatingAlert[] = [
  {
    kind: 'repeating',
    id: 'alert-1',
    label: 'To Una, morning',
    scheduledTripId: `${UNA_ROUTE_ID}-outbound-0830`,
    time: '08:30',
    daysOfWeek: [1, 2, 3, 4, 5],
    stopId: YOUR_STOP_ID,
    minutesBefore: 10,
    tellIfLate: true,
    enabled: true,
  },
  {
    kind: 'repeating',
    id: 'alert-2',
    label: 'Home to Chandigarh',
    scheduledTripId: 'chandigarh-outbound-1745',
    time: '17:45',
    daysOfWeek: [5],
    stopId: YOUR_STOP_ID,
    minutesBefore: 15,
    tellIfLate: true,
    enabled: true,
  },
  {
    kind: 'repeating',
    id: 'alert-3',
    label: 'Back from Una',
    scheduledTripId: `${UNA_ROUTE_ID}-inbound-1910`,
    time: '19:10',
    daysOfWeek: [7],
    stopId: UNA_BUS_STAND_ID,
    minutesBefore: 5,
    tellIfLate: false,
    enabled: false,
  },
];
