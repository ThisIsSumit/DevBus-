import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { time } from './columns';
import { routes } from './routes';
import { users } from './users';

/**
 * PINs a depot coordinator hands to conductors. Hashed with a secret that is not in the database:
 * four digits are quickly tried otherwise.
 */
export const conductorPins = pgTable(
  'conductor_pins',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pinHash: text('pin_hash').notNull(),
    depot: text('depot').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: time('created_at').notNull().defaultNow(),
    expiresAt: time('expires_at').notNull(),
    revokedAt: time('revoked_at'),
  },
  (table) => [index('conductor_pins_hash_idx').on(table.pinHash)],
);

/** Riders who verified as conductors, with the route they usually work on. */
export const conductors = pgTable('conductors', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  routeId: uuid('route_id')
    .notNull()
    .references(() => routes.id, { onDelete: 'cascade' }),
  /** The PIN they used. */
  pinId: uuid('pin_id').references(() => conductorPins.id, { onDelete: 'set null' }),
  verifiedAt: time('verified_at').notNull().defaultNow(),
});
