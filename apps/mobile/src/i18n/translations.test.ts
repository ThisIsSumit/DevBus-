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

const texts = (value: unknown, path = ''): [string, string][] =>
  typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, child]) => texts(child, path ? `${path}.${key}` : key))
    : [[path, String(value)]];

const english = new Map(texts(en));

it('has Hindi words in every Hindi text that has words', () => {
  const words = (text: string) => text.replace(/\{\{\w+\}\}|<\/?b>/g, '');
  const left = texts(hi).filter(
    ([key, text]) =>
      /[A-Za-z]{2,}/.test(words(text)) &&
      !/[\u0900-\u097F]/.test(text) &&
      text === english.get(key),
  );
  expect(left).toEqual([]);
});

it('fills the same blanks and bold parts in both languages', () => {
  const parts = (text: string) =>
    [...text.matchAll(/\{\{\w+\}\}|<\/?b>/g)].map(([part]) => part).sort();
  const different = texts(hi).filter(([key, text]) => {
    const theirs = english.get(key) ?? '';
    return parts(text).join() !== parts(theirs).join();
  });
  expect(different).toEqual([]);
});

it('gives Hindi lines room for the marks above and below', () => {
  for (const token of Object.values(type)) {
    const hindi = typeFor(token, 'मात्रा');
    expect(hindi.lineHeight).toBeGreaterThanOrEqual(Math.round(hindi.fontSize * 1.45));
  }
});
