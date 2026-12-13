import type { INestApplication, Provider, Type } from '@nestjs/common';
import { Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Response } from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { PasswordService } from '../src/auth/crypto/password.service.js';
import { generateToken, hashToken } from '../src/auth/crypto/tokens.js';
import { normalizeEmail } from '../src/auth/email.js';
import { MailService } from '../src/auth/services/mail.service.js';
import { CoreModule } from '../src/core/core.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { FakePrisma, type Row } from './fake-prisma.js';

export const ORIGIN = 'http://localhost:3000';
export const EVIL_ORIGIN = 'https://evil.example';
export const COOKIE_NAME = 'nuvora_session';
export const STRONG = 'rT7#kq9Lw2!xZ';
export const OTHER_STRONG = 'Zq8!mN3#vB6$tY';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Not decorated with `@Public()`, so it proves the global deny-by-default guard. */
@Controller('test-protected')
class ProtectedController {
  @Get()
  read(): { ok: true } {
    return { ok: true };
  }

  @Post()
  write(): { ok: true } {
    return { ok: true };
  }
}

export interface HarnessExtras {
  controllers?: Type<unknown>[];
  providers?: Provider[];
}

export interface SentToken {
  to: string;
  locale: string;
  token: string;
}

export interface SentNotice {
  to: string;
  locale: string;
}

/** Replaces `MailService`: no email is ever sent, and tokens can be read like a user reading their inbox. */
export class MailRecorder {
  readonly verifications: SentToken[] = [];
  readonly resets: SentToken[] = [];
  readonly alreadyRegistered: SentNotice[] = [];
  readonly passwordChanged: SentNotice[] = [];
  readonly emailChanges: SentToken[] = [];
  readonly emailChanged: SentNotice[] = [];
  readonly accountDeleted: SentNotice[] = [];

  sendVerification(to: string, locale: string, input: { token: string }): Promise<void> {
    this.verifications.push({ to, locale, token: input.token });
    return Promise.resolve();
  }

  sendPasswordReset(to: string, locale: string, input: { token: string }): Promise<void> {
    this.resets.push({ to, locale, token: input.token });
    return Promise.resolve();
  }

  sendAlreadyRegistered(to: string, locale: string): Promise<void> {
    this.alreadyRegistered.push({ to, locale });
    return Promise.resolve();
  }

  sendPasswordChanged(to: string, locale: string): Promise<void> {
    this.passwordChanged.push({ to, locale });
    return Promise.resolve();
  }

  sendEmailChangeConfirmation(
    to: string,
    locale: string,
    input: { token: string },
  ): Promise<void> {
    this.emailChanges.push({ to, locale, token: input.token });
    return Promise.resolve();
  }

  sendEmailChanged(to: string, locale: string): Promise<void> {
    this.emailChanged.push({ to, locale });
    return Promise.resolve();
  }

  sendAccountDeleted(to: string, locale: string): Promise<void> {
    this.accountDeleted.push({ to, locale });
    return Promise.resolve();
  }

  verificationToken(): string {
    const last = this.verifications.at(-1);
    if (!last) throw new Error('No verification email was sent');
    return last.token;
  }

  resetToken(): string {
    const last = this.resets.at(-1);
    if (!last) throw new Error('No password reset email was sent');
    return last.token;
  }

  emailChangeToken(): string {
    const last = this.emailChanges.at(-1);
    if (!last) throw new Error('No email change email was sent');
    return last.token;
  }
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface CallOptions {
  body?: object;
  cookie?: string | null;
  /** Default true: sends the CSRF header. */
  csrf?: boolean;
  /** Default: the trusted origin. `null` sends no Origin header. */
  origin?: string | null;
  referer?: string;
  lang?: string;
  headers?: Record<string, string>;
}

export interface Harness {
  app: INestApplication;
  db: FakePrisma;
  mail: MailRecorder;
  raw: () => ReturnType<typeof request>;
  get: (path: string, options?: CallOptions) => request.Test;
  post: (path: string, options?: CallOptions) => request.Test;
  put: (path: string, options?: CallOptions) => request.Test;
  patch: (path: string, options?: CallOptions) => request.Test;
  del: (path: string, options?: CallOptions) => request.Test;
  userByEmail: (email: string) => Row;
  close: () => Promise<void>;
}

export async function createAuthHarness(extras: HarnessExtras = {}): Promise<Harness> {
  const db = new FakePrisma();
  const mail = new MailRecorder();

  const moduleRef = await Test.createTestingModule({
    imports: [CoreModule, PrismaModule, AuthModule],
    controllers: [ProtectedController, ...(extras.controllers ?? [])],
    providers: extras.providers ?? [],
  })
    .overrideProvider(PrismaService)
    .useValue(db)
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();

  // The same setup `main.ts` uses: Helmet, cookies, CORS, body limit, global prefix and pipe.
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, { CORS_ORIGINS: [ORIGIN], TRUST_PROXY: 0 });
  await app.init();

  const call = (method: Method, path: string, options: CallOptions = {}): request.Test => {
    let test = request(app.getHttpServer())[method](`/api${path}`);
    if (options.csrf !== false) test = test.set('X-CSRF-Protection', '1');

    const origin = options.origin === undefined ? ORIGIN : options.origin;
    if (origin !== null) test = test.set('Origin', origin);
    if (options.referer) test = test.set('Referer', options.referer);
    if (options.cookie) test = test.set('Cookie', options.cookie);
    if (options.lang) test = test.set('Accept-Language', options.lang);
    for (const [name, value] of Object.entries(options.headers ?? {})) test = test.set(name, value);
    return options.body ? test.send(options.body) : test;
  };

  return {
    app,
    db,
    mail,
    raw: () => request(app.getHttpServer()),
    get: (path, options) => call('get', path, options),
    post: (path, options) => call('post', path, options),
    put: (path, options) => call('put', path, options),
    patch: (path, options) => call('patch', path, options),
    del: (path, options) => call('delete', path, options),
    userByEmail: (email) => {
      const normalized = normalizeEmail(email);
      const row = db.user.rows.find((user) => user.emailNormalized === normalized);
      if (!row) throw new Error(`No user with email ${email}`);
      return row;
    },
    close: () => app.close(),
  };
}

/* ------------------------------ Data helpers ------------------------------ */

const passwordService = new PasswordService();
const hashCache = new Map<string, Promise<string>>();

/** Argon2 is deliberately slow, so each distinct password is hashed once per test run. */
function hashOnce(password: string): Promise<string> {
  let hash = hashCache.get(password);
  if (!hash) {
    hash = passwordService.hash(password);
    hashCache.set(password, hash);
  }
  return hash;
}

export interface SeedOptions {
  email: string;
  password?: string;
  role?: 'USER' | 'ADMIN';
  status?: 'ACTIVE' | 'SUSPENDED';
  verified?: boolean;
  name?: string | null;
}

export interface SeededUser {
  id: string;
  email: string;
  password: string;
}

/** Inserts a user directly, bypassing the public API (admins can only be created like this). */
export async function seedUser(db: FakePrisma, options: SeedOptions): Promise<SeededUser> {
  const emailNormalized = normalizeEmail(options.email);
  if (!emailNormalized) throw new Error(`Invalid test email ${options.email}`);
  const password = options.password ?? STRONG;
  const now = new Date();

  const row = await db.user.create({
    data: {
      email: options.email,
      emailNormalized,
      passwordHash: await hashOnce(password),
      name: options.name ?? null,
      role: options.role ?? 'USER',
      status: options.status ?? 'ACTIVE',
      emailVerifiedAt: options.verified === false ? null : now,
      passwordChangedAt: now,
    },
  });
  return { id: String(row.id), email: options.email, password };
}

export interface SessionOverrides {
  createdAt?: Date;
  lastUsedAt?: Date;
  idleExpiresAt?: Date;
  expiresAt?: Date;
}

/** Inserts a session with a known token, to test expiry and state checks without waiting. */
export async function createSession(
  db: FakePrisma,
  userId: string,
  overrides: SessionOverrides = {},
): Promise<{ cookie: string; token: string; id: string }> {
  const token = generateToken();
  const now = new Date();
  const row = await db.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      createdAt: overrides.createdAt ?? now,
      lastUsedAt: overrides.lastUsedAt ?? now,
      idleExpiresAt: overrides.idleExpiresAt ?? new Date(now.getTime() + 7 * DAY),
      expiresAt: overrides.expiresAt ?? new Date(now.getTime() + 30 * DAY),
    },
  });
  return { cookie: `${COOKIE_NAME}=${token}`, token, id: String(row.id) };
}

export function findRow(rows: Row[], id: string): Row {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`Row ${id} not found`);
  return row;
}

/** Moves a date column of every row into the past, e.g. to pass a resend cooldown. */
export function shiftBack(rows: Row[], key: string, ms: number): void {
  for (const row of rows) {
    const value = row[key];
    if (value instanceof Date) row[key] = new Date(value.getTime() - ms);
  }
}

export const minutesAgo = (minutes: number): Date => new Date(Date.now() - minutes * MINUTE);
export const hoursAgo = (hours: number): Date => minutesAgo(hours * 60);
export const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY);

/* ----------------------------- Response helpers ---------------------------- */

export function setCookies(res: Response): string[] {
  const header: unknown = res.headers['set-cookie'];
  return Array.isArray(header) ? header.map(String) : typeof header === 'string' ? [header] : [];
}

/** `name=value` of a freshly issued session cookie; null when absent or when it only clears the cookie. */
export function sessionCookie(res: Response): string | null {
  const entry = setCookies(res).find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));
  const pair = entry?.split(';')[0];
  return pair && pair !== `${COOKIE_NAME}=` ? pair : null;
}

export function clearsSessionCookie(res: Response): boolean {
  return setCookies(res).some((cookie) => cookie.startsWith(`${COOKIE_NAME}=;`));
}

export async function loginAs(h: Harness, email: string, password: string = STRONG) {
  const res = await h.post('/auth/login', { body: { email, password } });
  return { res, cookie: sessionCookie(res) };
}

/** Signs in and returns the cookie, failing loudly if sign-in did not work. */
export async function signIn(
  h: Harness,
  email: string,
  password: string = STRONG,
): Promise<string> {
  const { res, cookie } = await loginAs(h, email, password);
  if (res.status !== 200 || !cookie) throw new Error(`Sign-in failed with ${res.status}`);
  return cookie;
}