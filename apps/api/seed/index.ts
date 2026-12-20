import { readdir, readFile } from 'node:fs/promises';

import { createDb } from '@devbus/db';
import { z } from 'zod';

import { roadFile, timetableFile } from './files';
import { seedRoute } from './seedRoute';

/** A file next to this one. */
async function read<Schema extends z.ZodType>(file: string, schema: Schema) {
  const text = await readFile(new URL(file, import.meta.url), 'utf8');
  const result = schema.safeParse(JSON.parse(text));
  if (!result.success) throw new Error(`${file}:\n${z.prettifyError(result.error)}`);
  return result.data;
}

const url = z.url('Set DATABASE_URL in apps/api/.env').parse(process.env.DATABASE_URL);
// Each road has a <name>.geojson and a <name>.timetable.json.
const names = (await readdir(new URL('.', import.meta.url)))
  .filter((file) => file.endsWith('.geojson'))
  .map((file) => file.replace('.geojson', ''));

const { db, close } = createDb(url);
try {
  for (const name of names) {
    const road = await read(`${name}.geojson`, roadFile);
    const timetable = await read(`${name}.timetable.json`, timetableFile);
    const route = await seedRoute(db, road, timetable);
    const km = (route.lengthM / 1000).toFixed(1);
    console.log(`\n${route.code}: ${km} km, ${route.departures} departures`);
    console.table(
      route.stops.map(({ nameEn, distanceAlongM, offRoadM }) => ({
        stop: nameEn,
        'metres along': distanceAlongM,
        'metres off the road': offRoadM,
      })),
    );
  }
} finally {
  await close();
}
