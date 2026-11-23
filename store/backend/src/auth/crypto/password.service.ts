
import { Injectable } from '@nestjs/common';
import {
  argon2id,
  hash,
  needsRehash,
  verify,
  type HashOptions,
} from 'argon2';

/**
 * OWASP Password Storage Cheat Sheet:
 * Argon2id, m=19 MiB, t=2, p=1.
 */
export const ARGON2_OPTIONS = {
  type: argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} satisfies HashOptions;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

@Injectable()
export class PasswordService {
  /**
   * Resolved once; used to spend approximately the same time
   * on unknown accounts as on real ones.
   */
  private dummyHash: Promise<string> | null = null;

  /**
   * Hashes a password using Argon2id.
   */
  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  /**
   * Verifies a password against its stored hash.
   * Malformed hashes simply fail.
   */
  async verify(
    passwordHash: string,
    password: string,
  ): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Performs a dummy verification for non-existent accounts
   * to reduce timing differences during login.
   */
  async verifyDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash(
      'dummy-password-for-timing-equalization',
    );

    await this.verify(await this.dummyHash, password);

    return false;
  }

  /**
   * Checks whether a stored hash needs upgrading.
   */
  needsRehash(passwordHash: string): boolean {
    return needsRehash(passwordHash, ARGON2_OPTIONS);
  }
}
