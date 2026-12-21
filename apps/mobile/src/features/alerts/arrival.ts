import { create } from 'zustand';

import type { WantedAlert } from './tripAlerts';

/** An alert that has gone off. */
export type Arrival = WantedAlert & {
  /** When the bus arrives, in milliseconds since 1970. */
  time: number;
  /** From the dev button: keeps its own time instead of the real bus's. */
  demo?: boolean;
  /** Its id on the server, when a push brought it. */
  alertId?: string;
  /** For that departure every week: only the server keeps it. */
  repeating?: boolean;
};

const useArrival = create<{ arrival: Arrival | undefined }>(() => ({ arrival: undefined }));

/** The alert on screen now. */
export const useCurrentArrival = () => useArrival(({ arrival }) => arrival);

export const getCurrentArrival = () => useArrival.getState().arrival;

/** Shows the arrival alert over whatever screen is open. */
export const showArrival = (arrival: Arrival) => useArrival.setState({ arrival });

export const hideArrival = () => useArrival.setState({ arrival: undefined });
