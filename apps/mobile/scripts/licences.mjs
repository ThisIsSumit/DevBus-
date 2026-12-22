// Writes the open-source licences shown in Settings: run `pnpm licences` after changing dependencies.
// Only names, versions, licences, authors and homepages: never the paths, which name this machine.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const report = JSON.parse(
  execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  }),
);

const author = (value) => {
  const name = (typeof value === 'string' ? value : value?.name)
    ?.replace(/\s*<[^>]*>|\s*\([^)]*\)/g, '')
    .trim();
  // A bare email address is not a name to show.
  return name && !name.includes('@') ? name : undefined;
};
const packages = Object.values(report)
  .flat()
  .flatMap(({ name, versions, license, author: by, homepage }) =>
    versions.map((version) => ({
      name,
      version,
      license,
      ...(author(by) && { author: author(by) }),
      ...(homepage && { homepage }),
    })),
  )
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const out = fileURLToPath(new URL('../src/features/settings/licences.json', import.meta.url));
writeFileSync(out, `${JSON.stringify(packages, null, 2)}\n`);
console.log(`${packages.length} packages`);
