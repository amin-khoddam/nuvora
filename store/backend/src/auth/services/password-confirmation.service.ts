import { Injectable, UnauthorizedException } from '@nestjs/common';
import { invalidCurrentPassword } from '../auth.errors.js';
import { PasswordService } from '../crypto/password.service.js';
import { LoginAttemptsService, type LoginUser } from './login-attempts.service.js';

/**
 * Re-asks for the password before a sensitive change (password, email,
 * account deletion). Guesses count towards the same temporary lock as
 * sign-in, so this cannot be used to brute-force a stolen session's password.
 */
@Injectable()
export class PasswordConfirmationService {
  constructor(
    private readonly attempts: LoginAttemptsService,
    private readonly passwords: PasswordService,
  ) {}

  async confirm(userId: string, password: string, now: Date): Promise<LoginUser> {
    const user = await this.attempts.findById(userId);
    if (!user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });

    if (this.attempts.isLocked(user, now)) {
      // A locked account never checks the password and answers like a wrong one.
      await this.passwords.verifyDummy(password);
      throw invalidCurrentPassword();
    }
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      await this.attempts.recordFailure(user.id, now);
      throw invalidCurrentPassword();
    }
    return user;
  }
}