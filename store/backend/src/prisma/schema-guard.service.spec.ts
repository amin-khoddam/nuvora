import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from './prisma.service.js';
import { findMissingMigrations, REQUIRED_MIGRATIONS, SchemaGuardService } from './schema-guard.service.js';

const guardWith = (query: ReturnType<typeof vi.fn>) => new SchemaGuardService({ $queryRaw: query } as unknown as PrismaService);
const rows = (names: readonly string[]) => names.map((migration_name) => ({ migration_name }));

afterEach(() => vi.unstubAllEnvs());

describe('findMissingMigrations', () => {
  it('lists only what has not been applied', () => {
    expect(findMissingMigrations(['a', 'b', 'z'], ['a', 'b'])).toEqual([]);
    expect(findMissingMigrations(['a'], ['a', 'b', 'c'])).toEqual(['b', 'c']);
    expect(findMissingMigrations([], ['a'])).toEqual(['a']);
  });
});

describe('SchemaGuardService', () => {
  it('passes when every required migration is there', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    await expect(guardWith(vi.fn().mockResolvedValue(rows(REQUIRED_MIGRATIONS))).onModuleInit()).resolves.toBeUndefined();
  });

  it('refuses to start in production when one is missing, naming it', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const query = vi.fn().mockResolvedValue(rows(['20261204144604_checkout_core']));

    await expect(guardWith(query).onModuleInit()).rejects.toThrow('20261208120000_fix_reservation_guards');
  });

  it('only logs elsewhere', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    await expect(guardWith(vi.fn().mockResolvedValue([])).onModuleInit()).resolves.toBeUndefined();
  });

  it('does not stop the app when the history cannot be read', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    await expect(guardWith(vi.fn().mockRejectedValue(new Error('no table'))).onModuleInit()).resolves.toBeUndefined();
  });
});