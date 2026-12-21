import type { PushData } from '@devbus/shared';
import { Expo, type ExpoPushMessage } from 'expo-server-sdk';
import type { Logger } from 'pino';

/** One notification for one phone. `channelId` names an Android channel the app makes. */
export type Push = {
  to: string;
  title: string;
  body: string;
  data: PushData;
  channelId: 'arrivals' | 'late' | 'sharing';
};

/** Sends pushes, and answers with the tokens of phones that no longer have the app. */
export type Sender = (pushes: Push[]) => Promise<string[]>;

/** A push about a bus is useless once the bus has gone, so Expo drops what it cannot deliver soon. */
const TTL_S = 10 * 60;

/** Through Expo's push service. The access token is needed only if the project asks for one. */
export function expoSender(log: Logger, accessToken?: string): Sender {
  const expo = new Expo(accessToken ? { accessToken } : {});
  return async (pushes) => {
    const messages: ExpoPushMessage[] = pushes.map((push) => ({
      ...push,
      priority: 'high',
      sound: 'default',
      ttl: TTL_S,
    }));
    const gone: string[] = [];
    for (const chunk of expo.chunkPushNotifications(messages)) {
      try {
        const tickets = await expo.sendPushNotificationsAsync(chunk);
        tickets.forEach((ticket, index) => {
          if (ticket.status === 'ok') return;
          if (ticket.details?.error === 'DeviceNotRegistered') {
            gone.push(ticket.details.expoPushToken ?? String(chunk[index]!.to));
          } else log.warn({ error: ticket.details?.error }, ticket.message);
        });
      } catch (error) {
        log.error(error, 'Could not send pushes');
      }
    }
    return gone;
  };
}
