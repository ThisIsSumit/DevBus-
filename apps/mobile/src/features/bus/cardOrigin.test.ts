import { describe, expect, it } from 'vitest';

import { setCardOrigin, takeCardOrigin } from './cardOrigin';

const row = { x: 16, y: 520, width: 328, height: 64 };

describe('card origin', () => {
  it('is taken once', () => {
    setCardOrigin(row, 1000);
    expect(takeCardOrigin(1200)).toEqual(row);
    expect(takeCardOrigin(1300)).toBeUndefined();
  });

  it('is forgotten when the screen opens much later', () => {
    setCardOrigin(row, 1000);
    expect(takeCardOrigin(5000)).toBeUndefined();
  });
});
