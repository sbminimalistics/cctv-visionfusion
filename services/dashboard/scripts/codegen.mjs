import { execFileSync } from 'node:child_process';

const schema = process.env.DASHBOARD_DB_SCHEMA;
if (!schema) {
  console.error('Error: DASHBOARD_DB_SCHEMA environment variable is not set');
  process.exit(1);
}

execFileSync(
  'npx',
  [
    '--no-install',
    'kysely-codegen',
    '--dialect', 'postgres',
    '--default-schema', schema,
    '--include-pattern', `${schema}.*`,
    '--exclude-pattern', '*.schema_migrations',
    '--out-file', 'src/db/types.ts',
  ],
  { stdio: 'inherit', shell: process.platform === 'win32' }
);
