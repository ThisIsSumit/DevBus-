import { expect, it } from 'vitest';

import { typeFor } from '../theme/hindi';
import { fonts, type } from '../theme/tokens';
import en from './en.json';
import hi from './hi.json';

const shape = (value: unknown): unknown =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, shape(child)]))
    : 'text';

it('has every text in both languages', () => {
  expect(shape(hi)).toEqual(shape(en));
});

it('switches to the Hindi font only for Hindi text', () => {
  expect(typeFor(type.item, 'From Una')).toBe(type.item);
  expect(typeFor(type.item, 'ऊना से').fontFamily).toBe(fonts.hindiBold);
});
