import { migrateDb } from '@devbus/db';
import { z } from 'zod';

// For the Docker image, which has no drizzle-kit: node dist/migrate.js <folder>
const url = z.url('Set DATABASE_URL').parse(process.env.DATABASE_URL);
const folder = z.string('Name the folder with the migrations').parse(process.argv[2]);

await migrateDb(url, folder);
console.log('The database is up to date.');
