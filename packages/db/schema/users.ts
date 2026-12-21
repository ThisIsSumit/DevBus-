import { FIRST_TRUST, USER_ROLES } from '@devbus/shared';
import { index, pgEnum, pgTable, primaryKey, real, text, uuid } from 'drizzle-orm/pg-core';

import { time } from './columns';

export const userRoleEnum = pgEnum('user_role', USER_ROLES);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Salted: see apps/api/src/modules/auth/codes.ts. The number itself is never stored. */
  phoneHash: text('phone_hash').notNull().unique(),
  name: text('name'),
  role: userRoleEnum('role').notNull().default('rider'),
  lang: text('lang').notNull().default('en'),
  /**
   * 0 to 1. Rises with trips that agree with others, falls with flagged ones. Each ride starts
   * with it: see trip_riders.trust_score.
   */
  trustScore: real('trust_score').notNull().default(FIRST_TRUST),
  createdAt: time('created_at').notNull().defaultNow(),
});

/** One row for each phone that is signed in. Only hashes, so a copy of the table opens nothing. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    /** Still good once: the phone may never have received the newer token. */
    previousHash: text('previous_hash'),
    expiresAt: time('expires_at').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [index('sessions_user_idx').on(table.userId)],
);

export const devices = pgTable(
  'devices',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pushToken: text('push_token').notNull(),
    platform: text('platform').notNull(),
    /** The language of the app on that phone, for the text of its notifications. */
    lang: text('lang').notNull().default('en'),
    updatedAt: time('updated_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.pushToken] })],
);
