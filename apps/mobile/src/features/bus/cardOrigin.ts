/** Where on the screen the row was that opened the live bus, so its card can grow out of it. */
export type CardOrigin = { x: number; y: number; width: number; height: number };

/** Older than this, the row has long gone: the card rises as usual. */
const FRESH_MS = 1500;

let saved: { origin: CardOrigin; at: number } | undefined;

export function setCardOrigin(origin: CardOrigin, now = Date.now()) {
  saved = { origin, at: now };
}

/** Once: a second visit to the same bus rises from below. */
export function takeCardOrigin(now = Date.now()) {
  const taken = saved;
  saved = undefined;
  return taken && now - taken.at <= FRESH_MS ? taken.origin : undefined;
}
