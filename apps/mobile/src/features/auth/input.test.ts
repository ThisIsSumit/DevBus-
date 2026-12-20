import { expect, it } from 'vitest';

import { nextCode } from './otpCode';
import { formatPhone, phoneProblem, toDigits } from './phoneNumber';

it.each([
  ['+91 98765 43210', '9876543210'],
  ['09876543210', '9876543210'],
  ['9123456789', '9123456789'],
  ['98765432109', '9876543210'],
])('reads the number in %s', (text, digits) => {
  expect(toDigits(text)).toBe(digits);
});

it('adds the space after five digits only when more follow', () => {
  expect(formatPhone('98765')).toBe('98765');
  expect(formatPhone('987654')).toBe('98765 4');
});

it('explains what is wrong with a number', () => {
  expect(phoneProblem('5')).toMatch(/start with/);
  expect(phoneProblem('98765')).toMatch(/10 digits/);
  expect(phoneProblem('9876543210')).toBeNull();
});

it('takes a pasted code out of a message, replacing what was typed', () => {
  expect(nextCode('48', '48Your code is 123456. Valid for 10 minutes')).toBe('123456');
  expect(nextCode('48', '482')).toBe('482');
  expect(nextCode('482', '48')).toBe('48');
});

it('reads a PIN of another length', () => {
  expect(nextCode('', '1234', 4)).toBe('1234');
  expect(nextCode('123', '12345', 4)).toBe('1234');
});
