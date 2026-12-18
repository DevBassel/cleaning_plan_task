import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface LoadedMigration {
  readonly filename: string;
  readonly filePath: string;
  readonly sql: string;
}

const DEFAULT_MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../migrations',
);

/**
 * Reads all `.sql` migration files in deterministic ascending filename order.
 */
export async function loadOrderedMigrations(
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<LoadedMigration[]> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const sqlFilenames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en'));

  const migrations: LoadedMigration[] = [];
  for (const filename of sqlFilenames) {
    const filePath = path.join(migrationsDir, filename);
    const sql = await readFile(filePath, 'utf8');
    migrations.push({ filename, filePath, sql });
  }

  return migrations;
}
