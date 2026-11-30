import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

export const invalidCredentials = (): UnauthorizedException =>
  new UnauthorizedException({
    code: 'INVALID_CREDENTIALS',
    message: 'Invalid email or password. After several failed attempts, sign-in is temporarily paused.',
  });

export const forbidden = (code: string, message: string): ForbiddenException =>
  new ForbiddenException({ code, message });

export type PasswordIssueCode = 'TOO_SHORT' | 'TOO_LONG' | 'COMMON' | 'CONTAINS_EMAIL' | 'REPETITIVE' | 'BREACHED';

/** `details[].messages` carries the reason code; the frontend translates it. */
export const weakPassword = (reason: PasswordIssueCode): BadRequestException =>
  new BadRequestException({
    code: 'WEAK_PASSWORD',
    message: 'Password does not meet the requirements',
    details: [{ field: 'password', messages: [reason] }],
  });

export const invalidEmail = (): BadRequestException =>
  new BadRequestException({
    code: 'VALIDATION_ERROR',
    message: 'Validation failed',
    details: [{ field: 'email', messages: ['email must be a valid email address'] }],
  });

export type TokenFailure = 'TOKEN_INVALID' | 'TOKEN_EXPIRED' | 'TOKEN_ALREADY_USED';

export function classifyTokenFailure(
  record: { expiresAt: Date; consumedAt: Date | null } | null,
  now: Date,
): TokenFailure {
  if (!record) return 'TOKEN_INVALID';
  if (record.consumedAt !== null) return 'TOKEN_ALREADY_USED';
  if (record.expiresAt <= now) return 'TOKEN_EXPIRED';
  return 'TOKEN_INVALID';
}

export const tokenError = (code: TokenFailure): BadRequestException =>
  new BadRequestException({ code, message: 'This link is invalid, expired or has already been used.' });

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export const invalidCurrentPassword = (): BadRequestException =>
  new BadRequestException({ code: 'INVALID_CURRENT_PASSWORD', message: 'The current password is incorrect.' });