import {
  AndroidImportance,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';

import { i18n } from '../../i18n';
import { colors } from '../../theme/tokens';

import type { EndReason } from './fixes';

const CHANNEL = 'sharing';

/** Tells a rider whose phone is in their pocket that sharing has stopped by itself. */
export function tellEnded(reason: EndReason, stop: string) {
  show(reason === 'drop' ? 'share.endedDrop' : 'share.endedStill', stop).catch(() => undefined);
}

async function show(title: 'share.endedDrop' | 'share.endedStill', stop: string) {
  await setNotificationChannelAsync(CHANNEL, {
    name: i18n.t('share.channel'),
    importance: AndroidImportance.HIGH,
  });
  await scheduleNotificationAsync({
    identifier: 'sharing:ended',
    content: {
      title: i18n.t(title),
      body: i18n.t(`${title}Detail`, { stop }),
      color: colors.pine,
      sound: 'default',
    },
    trigger: { channelId: CHANNEL },
  });
}
