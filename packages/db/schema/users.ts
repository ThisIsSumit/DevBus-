import { USER_ROLES } from '@devbus/shared';
import { pgEnum, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';

import { time } from './columns';

export const userRoleEnum = pgEnum('user_role', USER_ROLES);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The number itself is never stored. */
  phoneHash: text('phone_hash').notNull().unique(),
  name: text('name'),
  role: userRoleEnum('role').notNull().default('rider'),
  lang: text('lang').notNull().default('en'),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const devices = pgTable(
  'devices',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pushToken: text('push_token').notNull(),
    platform: text('platform').notNull(),
    updatedAt: time('updated_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.pushToken] })],
);
