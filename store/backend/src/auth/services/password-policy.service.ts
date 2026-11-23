import { Injectable } from '@nestjs/common';
import { weakPassword } from '../auth.errors.js';
import { checkPasswordStrength } from '../password-policy.js';
import { PwnedPasswordsService } from './pwned-passwords.service.js';

@Injectable()
export class PasswordPolicyService {
  constructor(private readonly pwned: PwnedPasswordsService) {}

  /** Throws a 400 `WEAK_PASSWORD` with the reason code. The result never depends on whether an account exists. */
  async assert(password: string, emailNormalized: string): Promise<void> {
    const issue = checkPasswordStrength(password, emailNormalized);
    if (issue) throw weakPassword(issue);
    if (await this.pwned.isPwned(password)) throw weakPassword('BREACHED');
  }
}