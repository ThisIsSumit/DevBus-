import type { Position } from '@devbus/shared';
import {
  Accuracy,
  getCurrentPositionAsync,
  getForegroundPermissionsAsync,
  getLastKnownPositionAsync,
  requestForegroundPermissionsAsync,
} from 'expo-location';

/** Recent and close enough to find the nearest stops without waiting for the GPS. */
const KNOWN = { maxAge: 2 * 60_000, requiredAccuracy: 500 };
/** Indoors the GPS may never answer. */
const GIVE_UP_MS = 15_000;

/** Only ever asks for location while the app is in use, never in the background. */
export async function requestLocation() {
  return (await requestForegroundPermissionsAsync()).granted;
}

export async function isLocationAllowed() {
  return (await getForegroundPermissionsAsync()).granted;
}

/** Where the phone is, to within a few hundred metres. Needs permission first. */
export async function getPosition(): Promise<Position> {
  const known = await getLastKnownPositionAsync(KNOWN);
  if (known) return toPosition(known);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No position in time')), GIVE_UP_MS);
  });
  try {
    const current = getCurrentPositionAsync({ accuracy: Accuracy.Balanced });
    return toPosition(await Promise.race([current, timeout]));
  } finally {
    clearTimeout(timer);
  }
}

const toPosition = ({ coords }: { coords: { latitude: number; longitude: number } }) => ({
  lat: coords.latitude,
  lng: coords.longitude,
});
