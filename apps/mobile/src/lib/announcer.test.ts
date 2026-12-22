import { expect, it } from 'vitest';

import { ANNOUNCE_EVERY_MS, createAnnouncer } from './announcer';

function setUp() {
  let time = 0;
  let timers: { at: number; run: () => void }[] = [];
  const said: string[] = [];
  const announcer = createAnnouncer((text) => said.push(text), {
    now: () => time,
    later: (run, ms) => {
      const timer = { at: time + ms, run };
      timers.push(timer);
      return timer;
    },
    cancel: (timer) => {
      timers = timers.filter((other) => other !== timer);
    },
  });
  const advance = (ms: number) => {
    time += ms;
    for (const timer of timers.filter(({ at }) => at <= time)) {
      timers = timers.filter((other) => other !== timer);
      timer.run();
    }
  };
  return { announcer, said, advance };
}

it('says the first change at once', () => {
  const { announcer, said } = setUp();
  announcer.update('6 min');
  expect(said).toEqual(['6 min']);
});

it('says at most one time a minute, and then only the newest', () => {
  const { announcer, said, advance } = setUp();
  announcer.update('6 min');
  advance(10_000);
  announcer.update('5 min');
  advance(10_000);
  announcer.update('4 min');
  expect(said).toEqual(['6 min']);
  advance(ANNOUNCE_EVERY_MS - 20_000);
  expect(said).toEqual(['6 min', '4 min']);
  advance(ANNOUNCE_EVERY_MS);
  expect(said).toEqual(['6 min', '4 min']);
});

it('says nothing when the time went back to what was said', () => {
  const { announcer, said, advance } = setUp();
  announcer.update('6 min');
  advance(5000);
  announcer.update('7 min');
  announcer.update('6 min');
  advance(ANNOUNCE_EVERY_MS);
  expect(said).toEqual(['6 min']);
});

it('forgets what was waiting when its screen closes', () => {
  const { announcer, said, advance } = setUp();
  announcer.update('6 min');
  advance(5000);
  announcer.update('5 min');
  announcer.drop();
  advance(ANNOUNCE_EVERY_MS);
  expect(said).toEqual(['6 min']);
});
