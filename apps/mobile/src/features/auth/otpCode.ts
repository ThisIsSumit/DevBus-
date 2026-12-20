export const CODE_LENGTH = 6;

/**
 * The code after an edit. A pasted or autofilled code replaces what was there, even when it
 * comes inside a whole message.
 */
export function nextCode(previous: string, text: string, length = CODE_LENGTH) {
  const added = text.startsWith(previous) ? text.slice(previous.length) : text;
  const runs = added.match(/\d+/g) ?? [];
  const whole = runs.find((run) => run.length === length);
  return whole ?? text.replace(/\D/g, '').slice(0, length);
}
