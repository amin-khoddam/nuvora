import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/**
 * Migrations the money and stock code cannot work without. Add a name here whenever code starts to depend on a
 * new migration (the order is only for reading).
 */
export const REQUIRED_MIGRATIONS = ['20261204144604_checkout_core', '20261208120000_fix_reservation_guards'] as const;

/** The required migrations that have not finished on this database. */
export function findMissingMigrations(applied: readonly string[], required: readonly string[] = REQUIRED_MIGRATIONS): string[] {
  const done = new Set(applied);
  return required.filter((name) => !done.has(name));
}

/**
 * Checks at startup that the database has every migration the code needs. A database that is behind makes
 * checkout, payments and stock fail one request at a time, which is easy to miss. In production the app refuses
 * to start; elsewhere it logs a clear error. If the history cannot be read, it only warns.
 */
@Injectable()
export class SchemaGuardService implements OnModuleInit {
  private readonly logger = new Logger(SchemaGuardService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    let applied: string[];
    try {
      const rows = await this.prisma.$queryRaw<{ migration_name: string }[]>`
        SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
      applied = rows.map((row) => row.migration_name);
    } catch (error) {
      this.logger.warn(`Could not read the migration history: ${error instanceof Error ? error.message : 'unknown error'}`);
      return;
    }

    const missing = findMissingMigrations(applied);
    if (missing.length === 0) return;

    const message = `This database is missing migrations the code needs: ${missing.join(', ')}. Run "npx prisma migrate deploy" against it.`;
    if (process.env.NODE_ENV === 'production') throw new Error(message);
    this.logger.error(message);
  }
}