
import { Prisma } from '../src/generated/prisma/client.js';

export type Row = Record<string, unknown>;

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !(value instanceof Date) && !Array.isArray(value);

function cmp(a: unknown, b: unknown): number | null {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (typeof x === 'number' && typeof y === 'number') return x - y;
  if (typeof x === 'string' && typeof y === 'string') return x < y ? -1 : x > y ? 1 : 0;
  return null;
}

function same(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) return cmp(a, b) === 0;
  return a === b;
}

/** SQL semantics: comparing with NULL is never true (NaN comparisons are false). */
function matchesValue(actual: unknown, condition: unknown): boolean {
  if (!isPlain(condition)) {
    return condition === null ? actual === null || actual === undefined : same(actual, condition);
  }
  return Object.entries(condition).every(([operator, expected]) => {
    switch (operator) {
      case 'equals':
        return same(actual, expected);
      case 'not':
        return expected === null ? actual !== null && actual !== undefined : !same(actual, expected);
      case 'in':
        return Array.isArray(expected) && expected.some((item) => same(actual, item));
      case 'gt':
        return (cmp(actual, expected) ?? Number.NaN) > 0;
      case 'gte':
        return (cmp(actual, expected) ?? Number.NaN) >= 0;
      case 'lt':
        return (cmp(actual, expected) ?? Number.NaN) < 0;
      case 'lte':
        return (cmp(actual, expected) ?? Number.NaN) <= 0;
      default:
        throw new Error(`FakePrisma: unsupported operator "${operator}"`);
    }
  });
}

function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'OR') return Array.isArray(condition) && condition.some((part) => matches(row, part as Row));
    if (key === 'AND') return Array.isArray(condition) && condition.every((part) => matches(row, part as Row));
    return matchesValue(row[key], condition);
  });
}

function projectRow(row: Row, select: Row): Row {
  const projected: Row = {};
  for (const [key, value] of Object.entries(select)) {
    if (value === true) projected[key] = structuredClone(row[key]);
  }
  return projected;
}

const definedOnly = (data: Row): Row =>
  Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));

const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(`fake prisma ${code}`, { code, clientVersion: 'fake' });

interface TableOptions {
  uniques?: string[];
  defaults: () => Row;
  relations?: Record<string, (row: Row) => Row | undefined>;
}

class Table {
  readonly rows: Row[] = [];

  constructor(
    private readonly options: TableOptions,
    private readonly nextId: () => string,
  ) {}

  private matching(where: Row | undefined): Row[] {
    return this.rows.filter((row) => !where || matches(row, where));
  }

  private read(row: Row, select: Row | undefined): Row {
    if (!select) return structuredClone(row);

    const projected = projectRow(row, select);
    for (const [key, value] of Object.entries(select)) {
      if (!isPlain(value)) continue;
      const related = this.options.relations?.[key]?.(row);
      const inner = isPlain(value.select) ? value.select : undefined;
      projected[key] = related
        ? (inner ? projectRow(related, inner) : structuredClone(related))
        : null;
    }
    return projected;
  }

  private apply(row: Row, data: Row): void {
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      if (isPlain(value) && typeof value.increment === 'number') {
        row[key] = Number(row[key] ?? 0) + value.increment;
      } else {
        row[key] = value;
      }
    }
  }

  async create(args: { data: Row; select?: Row }): Promise<Row> {
    const row: Row = { ...this.options.defaults(), ...definedOnly(args.data) };
    row.id ??= this.nextId();

    for (const key of this.options.uniques ?? []) {
      if (this.rows.some((existing) => existing[key] === row[key])) throw knownError('P2002');
    }
    this.rows.push(row);
    return this.read(row, args.select);
  }

  async findUnique(args: { where: Row; select?: Row }): Promise<Row | null> {
    const row = this.matching(args.where)[0];
    return row ? this.read(row, args.select) : null;
  }

  async findUniqueOrThrow(args: { where: Row; select?: Row }): Promise<Row> {
    const found = await this.findUnique(args);
    if (!found) throw knownError('P2025');
    return found;
  }

  async findMany(
    args: { where?: Row; orderBy?: Row | Row[]; skip?: number; take?: number; select?: Row } = {},
  ): Promise<Row[]> {
    const orders = args.orderBy === undefined
      ? []
      : Array.isArray(args.orderBy)
        ? args.orderBy
        : [args.orderBy];

    const found = [...this.matching(args.where)].sort((a, b) => {
      for (const order of orders) {
        const [entry] = Object.entries(order);
        if (!entry) continue;
        const [key, direction] = entry;
        const result = cmp(a[key], b[key]) ?? 0;
        if (result !== 0) return direction === 'desc' ? -result : result;
      }
      return 0;
    });

    const start = args.skip ?? 0;
    const end = args.take === undefined ? undefined : start + args.take;
    return found.slice(start, end).map((row) => this.read(row, args.select));
  }

  async update(args: { where: Row; data: Row; select?: Row }): Promise<Row> {
    const row = this.matching(args.where)[0];
    if (!row) throw knownError('P2025');
    this.apply(row, args.data);
    return this.read(row, args.select);
  }

  async updateMany(args: { where?: Row; data: Row }): Promise<{ count: number }> {
    const found = this.matching(args.where);
    for (const row of found) this.apply(row, args.data);
    return { count: found.length };
  }

  async deleteMany(args: { where?: Row } = {}): Promise<{ count: number }> {
    const doomed = new Set(this.matching(args.where));
    let removed = 0;
    for (let index = this.rows.length - 1; index >= 0; index -= 1) {
      if (doomed.has(this.rows[index] as Row)) {
        this.rows.splice(index, 1);
        removed += 1;
      }
    }
    return { count: removed };
  }

  async count(args: { where?: Row } = {}): Promise<number> {
    return this.matching(args.where).length;
  }
}

/**
 * In-memory stand-in for the Prisma models the auth module uses. Each call is
 * atomic (no awaits between check and write), like a single SQL statement.
 * Transactions run their callback on the same store and do not roll back.
 */
export class FakePrisma {
  private counter = 0;
  private readonly nextId = (): string => `c${(++this.counter).toString(36).padStart(24, '0')}`;
  private readonly userOf = (row: Row): Row | undefined =>
    this.user.rows.find((user) => user.id === row.userId);

  readonly user = new Table(
    {
      uniques: ['emailNormalized'],
      defaults: () => ({
        name: null,
        firstName: null,
        lastName: null,
        nationality: null,
        birthDate: null,
        phone: null,
        deletedAt: null,
        role: 'USER',
        status: 'ACTIVE',
        emailVerifiedAt: null,
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lastFailedLoginAt: null,
        lockedUntil: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    },
    this.nextId,
  );

  readonly session = new Table(
    {
      uniques: ['tokenHash'],
      defaults: () => ({
        createdAt: new Date(),
        lastUsedAt: new Date(),
        revokedAt: null,
        userAgent: null,
        browser: null,
        os: null,
        deviceType: null,
        ipMasked: null,
      }),
      relations: { user: this.userOf },
    },
    this.nextId,
  );

  readonly emailVerificationToken = new Table(
    {
      uniques: ['tokenHash'],
      defaults: () => ({ consumedAt: null, createdAt: new Date() }),
      relations: { user: this.userOf },
    },
    this.nextId,
  );

  readonly passwordResetToken = new Table(
    {
      uniques: ['tokenHash'],
      defaults: () => ({ consumedAt: null, createdAt: new Date() }),
      relations: { user: this.userOf },
    },
    this.nextId,
  );

  readonly securityEvent = new Table(
    {
      defaults: () => ({
        userId: null,
        ipHash: null,
        userAgent: null,
        createdAt: new Date(),
      }),
    },
    this.nextId,
  );

  readonly emailChangeToken = new Table(
    {
      uniques: ['tokenHash'],
      defaults: () => ({ consumedAt: null, createdAt: new Date() }),
      relations: { user: this.userOf },
    },
    this.nextId,
  );

  readonly address = new Table({ defaults: () => ({}) }, this.nextId);

  readonly cartItem = new Table({ defaults: () => ({}) }, this.nextId);

  readonly wishlistItem = new Table({ defaults: () => ({}) }, this.nextId);

  $transaction<T>(
    operation: ((tx: FakePrisma) => Promise<T>) | Promise<unknown>[],
    _options?: unknown,
  ): Promise<unknown> {
    return typeof operation === 'function' ? operation(this) : Promise.all(operation);
  }

  /** Everything stored, as one string, for "this secret is nowhere in the database" assertions. */
  dump(): string {
    return JSON.stringify({
      user: this.user.rows,
      session: this.session.rows,
      emailVerificationToken: this.emailVerificationToken.rows,
      passwordResetToken: this.passwordResetToken.rows,
      securityEvent: this.securityEvent.rows,
      emailChangeToken: this.emailChangeToken.rows,
      address: this.address.rows,
      cartItem: this.cartItem.rows,
      wishlistItem: this.wishlistItem.rows,
    });
  }
}