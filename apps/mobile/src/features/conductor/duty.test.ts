import { expect, it } from 'vitest';

import { parseDuty } from './duty';

it('reads back a verified conductor', () => {
  expect(parseDuty('{"routeId":"una","onDuty":true}')).toEqual({ routeId: 'una', onDuty: true });
});

it.each([undefined, '', 'nonsense', '{}', '{"routeId":"","onDuty":true}', '{"routeId":"una"}'])(
  'asks for the PIN again after %j',
  (saved) => {
    expect(parseDuty(saved)).toBeUndefined();
  },
);
