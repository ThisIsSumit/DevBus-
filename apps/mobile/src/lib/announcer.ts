/** Screen readers hear a changed arrival time at most this often. */
export const ANNOUNCE_EVERY_MS = 60_000;

type Clock = {
  now: () => number;
  later: (run: () => void, ms: number) => unknown;
  cancel: (timer: unknown) => void;
};

const realClock: Clock = {
  now: Date.now,
  later: (run, ms) => setTimeout(run, ms),
  cancel: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

/**
 * Says the newest of the texts it is given, at most once a minute: one that comes sooner waits for
 * the minute to pass, and only the latest one is said then.
 */
export function createAnnouncer(say: (text: string) => void, clock: Clock = realClock) {
  let lastAt = -Infinity;
  let said: string | undefined;
  let waiting: string | undefined;
  let timer: unknown;

  const flush = () => {
    timer = undefined;
    if (waiting !== undefined && waiting !== said) {
      say(waiting);
      said = waiting;
      lastAt = clock.now();
    }
    waiting = undefined;
  };

  return {
    update(text: string) {
      waiting = text;
      const wait = lastAt + ANNOUNCE_EVERY_MS - clock.now();
      if (wait <= 0) {
        if (timer !== undefined) clock.cancel(timer);
        flush();
      } else if (timer === undefined) {
        timer = clock.later(flush, wait);
      }
    },
    /** Forgets a text still waiting, when the screen that gave it closes. */
    drop() {
      if (timer !== undefined) clock.cancel(timer);
      timer = undefined;
      waiting = undefined;
    },
  };
}
