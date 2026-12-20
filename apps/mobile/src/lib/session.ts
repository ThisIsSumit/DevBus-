import { session, type Session } from '@devbus/shared';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

const KEY = 'session';

/** Read once, because secure storage is slow. */
let current: Promise<Session | undefined> | undefined;

/** The signed-in rider's tokens, encrypted by the phone. Missing for a guest. */
export const getSession = () => (current ??= read());

export async function saveSession(next: Session) {
  current = Promise.resolve(next);
  await setItemAsync(KEY, JSON.stringify(next));
}

export async function clearSession() {
  current = Promise.resolve(undefined);
  await deleteItemAsync(KEY);
}

async function read() {
  try {
    return session.safeParse(JSON.parse((await getItemAsync(KEY)) ?? 'null')).data;
  } catch {
    // Android cannot decrypt it any more, as after a restore on a new phone.
    return undefined;
  }
}
