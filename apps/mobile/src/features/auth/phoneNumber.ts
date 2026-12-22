const LENGTH = 10;

/** Digits of an Indian mobile number from typed, pasted or autofilled text. */
export function toDigits(text: string) {
  let digits = text.replace(/\D/g, '');
  if (digits.length === LENGTH + 2 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === LENGTH + 1 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, LENGTH);
}

/** "98765 43210", also while only part of it is typed. */
export function formatPhone(digits: string) {
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

export type PhoneProblem = 'empty' | 'prefix' | 'length';

/** What is wrong with the number, as a key under auth.problem, or null when it can receive a code. */
export function phoneProblem(digits: string): PhoneProblem | null {
  if (digits.length === 0) return 'empty';
  if (!/^[6-9]/.test(digits)) return 'prefix';
  if (!/^\d{10}$/.test(digits)) return 'length';
  return null;
}
