import {
  impactAsync,
  ImpactFeedbackStyle,
  notificationAsync,
  NotificationFeedbackType,
  selectionAsync,
} from 'expo-haptics';

// Haptics are missing on some devices, and the action must still work there.
const ignore = () => undefined;

export const haptics = {
  /** Toggles. */
  selection: () => void selectionAsync().catch(ignore),
  /** An alert was set, a report sent, a shared trip finished. */
  success: () => void notificationAsync(NotificationFeedbackType.Success).catch(ignore),
  /** You are the bus now. */
  shareStart: () => void impactAsync(ImpactFeedbackStyle.Medium).catch(ignore),
  /** Your bus is near: strong enough to feel in a pocket. */
  arrival: () => void impactAsync(ImpactFeedbackStyle.Heavy).catch(ignore),
  /** Something was rejected. */
  error: () => void notificationAsync(NotificationFeedbackType.Error).catch(ignore),
};
