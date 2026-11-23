
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { checkPasswordStrength } from '../src/auth/password-policy.js';
import { ARGON2_OPTIONS } from '../src/auth/crypto/password.service.js';
import { normalizeEmail } from '../src/auth/email.js';

const MIN_ADMIN_PASSWORD_LENGTH = 14;

const connectionString =
  process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DIRECT_URL or DATABASE_URL must be set');
}

const emailInput = process.env.ADMIN_EMAIL;
const passwordInput = process.env.ADMIN_PASSWORD;

if (!emailInput?.trim() || !passwordInput) {
  throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set');
}

const email = emailInput.trim();
const password = passwordInput;

const normalizedEmailResult = normalizeEmail(email);

if (normalizedEmailResult === null) {
  throw new Error('ADMIN_EMAIL is not a valid email address');
}

const emailNormalized: string = normalizedEmailResult;

if (
  password.length < MIN_ADMIN_PASSWORD_LENGTH ||
  checkPasswordStrength(password, emailNormalized) !== null
) {
  throw new Error(
    `ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters and not a common password`,
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Admins are created only here, never through the public API.
 * An existing account keeps its password.
 */
async function main(): Promise<void> {
  const now = new Date();

  const existing = await prisma.user.findUnique({
    where: {
      emailNormalized,
    },
    select: {
      id: true,
    },
  });

  if (existing) {
    await prisma.user.update({
      where: {
        id: existing.id,
      },
      data: {
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: now,
      },
    });
  } else {
    const passwordHash = await hash(password, ARGON2_OPTIONS);

    await prisma.user.create({
      data: {
        email,
        emailNormalized,
        passwordHash,
        role: 'ADMIN',
        emailVerifiedAt: now,
        passwordChangedAt: now,
      },
    });
  }

  console.log(`Admin ready: ${emailNormalized}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
