/** Reads the saved route ids. Anything unexpected is left out. */
export function parseSaved(saved: string | undefined): string[] {
  try {
    const value: unknown = JSON.parse(saved ?? '[]');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export const toggled = (saved: string[], id: string) =>
  saved.includes(id) ? saved.filter((other) => other !== id) : [...saved, id];
