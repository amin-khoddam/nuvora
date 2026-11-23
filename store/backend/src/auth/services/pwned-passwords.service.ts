import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.config.js';

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const TIMEOUT_MS = 2_000;

/**
 * Have I Been Pwned range API. Only the first 5 characters of the password's
 * SHA-1 leave the server (k-anonymity); the password itself never does. SHA-1
 * is the API's mandated format here, not a security mechanism. Fails open:
 * an unreachable service must not block registration.
 */
@Injectable()
export class PwnedPasswordsService {
  private readonly logger = new Logger(PwnedPasswordsService.name);
  private readonly enabled: boolean;

  constructor(config: ConfigService<AppEnv, true>) {
    this.enabled = config.get('PWNED_PASSWORDS_ENABLED', { infer: true });
  }

  async isPwned(password: string): Promise<boolean> {
    if (!this.enabled) return false;

    const digest = createHash('sha1').update(password).digest('hex').toUpperCase();
    const prefix = digest.slice(0, 5);
    const suffix = digest.slice(5);

    try {
      const response = await fetch(`${RANGE_URL}${prefix}`, {
        // Padding hides how many real matches the range has.
        headers: { 'Add-Padding': 'true', 'User-Agent': 'nuvora-auth' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return false;

      for (const line of (await response.text()).split('\n')) {
        const [candidate, count] = line.trim().split(':');
        if (candidate === suffix && Number(count) > 0) return true;
      }
      return false;
    } catch (error) {
      this.logger.warn(`Breached-password check skipped: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}