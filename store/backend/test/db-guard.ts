import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

/** Written once into the test database (`COMMENT ON DATABASE`). Production never has it. */
export const TEST_DB_MARKER = 'nuvora-test-only';

/** `host/database`, with Neon's `-pooler` suffix removed so the pooled and direct URLs of one database compare equal. */
export function endpointOf(url: string): string {
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/-pooler(?=\.)/, '');
  return `${host}${parsed.pathname}`.toLowerCase();
}

/** Refuses a test URL that points at any protected database. Pure, so it is tested without a database. */
export function assertDistinctDatabases(testUrl: string | undefined, protectedUrls: readonly (string | undefined)[]): string {
  if (!testUrl) throw new Error('DATABASE_URL_TEST is not set. Destructive tests only run against the test branch.');

  let target: string;
  try {
    target = endpointOf(testUrl);
  } catch {
    throw new Error('DATABASE_URL_TEST is not a valid URL.');
  }

  for (const url of protectedUrls) {
    if (!url) continue;
    let protectedEndpoint: string;
    try {
      protectedEndpoint = endpointOf(url);
    } catch {
      continue;
    }
    if (protectedEndpoint === target) {
      throw new Error('DATABASE_URL_TEST points at the same database as DATABASE_URL or DIRECT_URL. Refusing to run destructive tests.');
    }
  }
  return testUrl;
}

const verified = new WeakSet<PrismaClient>();

/**
 * The only way tests get a client. It refuses to connect unless the URL differs
 * from the protected ones AND the database itself carries the test marker.
 */
export async function connectTestDatabase(maxConnections = 20): Promise<PrismaClient> {
  const url = assertDistinctDatabases(process.env.DATABASE_URL_TEST, [process.env.DATABASE_URL, process.env.DIRECT_URL]);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: maxConnections }) });
  try {
    const rows = await prisma.$queryRaw<{ comment: string | null }[]>`
      SELECT shobj_description(d.oid, 'pg_database') AS comment FROM pg_database d WHERE d.datname = current_database()`;
    if (rows[0]?.comment !== TEST_DB_MARKER) {
      throw new Error(`This database is not marked as a test database. Run: COMMENT ON DATABASE <name> IS '${TEST_DB_MARKER}'; on the test branch only.`);
    }
  } catch (error) {
    await prisma.$disconnect();
    throw error;
  }

  verified.add(prisma);
  return prisma;
}

/**
 * Empties every table of the test database (except Prisma's own migration history), including tables that
 * no foreign key links to a user, such as delivery capacity or the catalog. Only clients created by
 * `connectTestDatabase` are accepted. `TRUNCATE` does not fire row triggers.
 */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  if (!verified.has(prisma)) throw new Error('resetDatabase only accepts a client from connectTestDatabase()');

  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;

  const list = tables.map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}