import type { RepeatingAlert } from '@devbus/shared';

/**
 * The repeating alerts of 19-alerts.png. Alerts for a single bus are not made up here: they are
 * the ones set in the app, see features/alerts/tripAlerts.
 */
export const repeatingAlerts: RepeatingAlert[] = [
  {
    kind: 'repeating',
    id: 'alert-1',
    label: 'To Una, morning',
    scheduledTripId: 'una-outbound-0830',
    time: '08:30',
    daysOfWeek: [1, 2, 3, 4, 5],
    stopId: 'hamirpur-bus-stand',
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
    stopId: 'hamirpur-bus-stand',
    minutesBefore: 15,
    tellIfLate: true,
    enabled: true,
  },
  {
    kind: 'repeating',
    id: 'alert-3',
    label: 'Back from Una',
    scheduledTripId: 'una-inbound-1910',
    time: '19:10',
    daysOfWeek: [7],
    stopId: 'una-bus-stand',
    minutesBefore: 5,
    tellIfLate: false,
    enabled: false,
  },
];
