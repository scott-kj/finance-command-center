import type { Config } from 'drizzle-kit';
import { dbUrl } from './src/server/paths';

export default {
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'sqlite',
  dbCredentials: {
    url: dbUrl(),
  },
} satisfies Config;
