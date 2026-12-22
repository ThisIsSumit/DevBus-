import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { expect, it } from 'vitest';

const root = join(__dirname, '..', '..', '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sources(path);
    return name.endsWith('.tsx') ? [path] : [];
  });
}

it('caps how far every text grows with the phone font size', () => {
  const native = /import \{[^}]*\b(Text|TextInput)\b[^}]*\} from 'react-native'/;
  const offenders = [...sources(join(root, 'app')), ...sources(join(root, 'src'))]
    .filter((file) => !file.endsWith(join('components', 'ui', 'Text.tsx')))
    .filter((file) => {
      const source = readFileSync(file, 'utf8');
      return native.test(source) || /<Animated\.Text(?![^>]*maxFontSizeMultiplier)/.test(source);
    })
    .map((file) => relative(root, file));
  expect(offenders).toEqual([]);
});
