
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Locale } from '../../shop/shop.constants.js';
import { DUPLICATE_NOTICE_COOLDOWN_MS, TX_OPTIONS } from '../auth.constants.js';
import type { ClientInfo, SessionUser } from '../auth.types.js';
import { forbidden, invalidCredentials, invalidEmail, isUniqueViolation } from '../auth.errors.js';
import { PasswordService } from '../crypto/password.service.js';
import type { ChangePasswordDto, LoginDto, RegisterDto } from '../dto/auth.dto.js';
import { normalizeEmail } from '../email.js';
import { LoginAttemptsService, type LoginUser } from './login-attempts.service.js';
import { MailService } from './mail.service.js';
import { PasswordConfirmationService } from './password-confirmation.service.js';
import { PasswordPolicyService } from './password-policy.service.js';
import { SecurityEventsService } from './security-events.service.js';
import { SessionService, type CreatedSession } from './session.service.js';
import { VerificationService } from './verification.service.js';

export interface LoginResult {
  user: SessionUser;
  session: CreatedSession;
}

interface DuplicateInput {
  emailNormalized: string;
  passwordHash: string;
  name: string | null;
  locale: Locale;
  client: ClientInfo;
  now: Date;
}

const toSessionUser = (
  user: Pick<LoginUser, 'id' | 'email' | 'name' | 'role'>,
): SessionUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly policy: PasswordPolicyService,
    private readonly sessions: SessionService,
    private readonly attempts: LoginAttemptsService,
    private readonly verification: VerificationService,
    private readonly events: SecurityEventsService,
    private readonly mail: MailService,
    private readonly confirmation: PasswordConfirmationService,
  ) {}

  /**
   * The outcome is identical whether or not the email is already registered.
   * Role, status and verification are never taken from the client: they are
   * defaults of the model (USER, ACTIVE, unverified).
   */
  async register(
    dto: RegisterDto,
    locale: Locale,
    client: ClientInfo,
  ): Promise<void> {
    const emailNormalized = normalizeEmail(dto.email);
    if (!emailNormalized) throw invalidEmail();

    await this.policy.assert(dto.password, emailNormalized);
    const passwordHash = await this.passwords.hash(dto.password);
    const name = dto.name ? dto.name : null;
    const now = new Date();

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email,
            emailNormalized,
            passwordHash,
            name,
            firstName: name,
            passwordChangedAt: now,
          },
          select: { id: true, email: true, name: true },
        });

        const token = await this.verification.issue(tx, user.id, now);
        return { user, token };
      }, TX_OPTIONS);

      await this.events.record('REGISTERED', {
        userId: created.user.id,
        client,
      });

      void this.mail.sendVerification(created.user.email, locale, {
        name: created.user.name,
        token: created.token,
      });
    } catch (error) {
      // The unique index on emailNormalized decides races between concurrent registrations.
      if (!isUniqueViolation(error)) throw error;

      await this.handleDuplicate({
        emailNormalized,
        passwordHash,
        name,
        locale,
        client,
        now,
      });
    }
  }

  async login(
    dto: LoginDto,
    client: ClientInfo,
  ): Promise<LoginResult> {
    const now = new Date();
    const emailNormalized = normalizeEmail(dto.email);
    const user = emailNormalized
      ? await this.attempts.findForLogin(emailNormalized, now)
      : null;

    if (!user) {
      // Same work as a real attempt, so response time does not reveal whether the account exists.
      await this.passwords.verifyDummy(dto.password);
      await this.events.record('LOGIN_FAILED', { client });
      throw invalidCredentials();
    }

    if (this.attempts.isLocked(user, now)) {
      // A locked account answers exactly like a wrong password and never checks the password.
      await this.passwords.verifyDummy(dto.password);
      await this.events.record('LOGIN_LOCKED', {
        userId: user.id,
        client,
      });
      throw invalidCredentials();
    }

    if (!(await this.passwords.verify(user.passwordHash, dto.password))) {
      const { locked } = await this.attempts.recordFailure(user.id, now);

      await this.events.record(
        locked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        { userId: user.id, client },
      );

      throw invalidCredentials();
    }

    // Only someone who knows the password learns these states.
    if (user.status !== 'ACTIVE') {
      throw forbidden(
        'ACCOUNT_SUSPENDED',
        'This account has been suspended.',
      );
    }

    if (user.emailVerifiedAt === null) {
      throw forbidden(
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before signing in.',
      );
    }

    await this.attempts.recordSuccess(user.id);

    if (this.passwords.needsRehash(user.passwordHash)) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await this.passwords.hash(dto.password),
        },
      });
    }

    // A fresh random token on every login prevents session fixation.
    const session = await this.sessions.create(
      this.prisma,
      user.id,
      client,
      now,
    );

    await this.events.record('LOGIN_SUCCEEDED', {
      userId: user.id,
      client,
    });

    return {
      user: toSessionUser(user),
      session,
    };
  }

  /**
   * Always succeeds, even for an unknown or expired cookie,
   * so the client can always clear its state.
   */
  async logout(
    token: string | null,
    client: ClientInfo,
  ): Promise<void> {
    if (!token) return;

    const userId = await this.sessions.revokeByToken(token);

    if (userId) {
      await this.events.record('LOGOUT', { userId, client });
    }
  }

  async logoutAll(
    userId: string,
    client: ClientInfo,
  ): Promise<void> {
    await this.prisma.$transaction(
      (tx) => this.sessions.revokeAllForUser(tx, userId, new Date()),
      TX_OPTIONS,
    );

    await this.events.record('SESSIONS_REVOKED', {
      userId,
      client,
    });
  }

  /**
   * Revokes every session and starts a new one,
   * so a stolen session cannot outlive a password change.
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    locale: Locale,
    client: ClientInfo,
  ): Promise<LoginResult> {
    const now = new Date();
    const user = await this.confirmation.confirm(
      userId,
      dto.currentPassword,
      now,
    );

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException({
        code: 'PASSWORD_UNCHANGED',
        message: 'Choose a different password.',
      });
    }

    await this.policy.assert(dto.newPassword, user.emailNormalized);

    const passwordHash = await this.passwords.hash(dto.newPassword);

    const session = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordChangedAt: now,
          failedLoginCount: 0,
          lockedUntil: null,
          lastFailedLoginAt: null,
        },
      });

      await this.sessions.revokeAllForUser(tx, user.id, now);

      return this.sessions.create(tx, user.id, client, now);
    }, TX_OPTIONS);

    await this.events.record('PASSWORD_CHANGED', {
      userId: user.id,
      client,
    });

    await this.events.record('SESSIONS_REVOKED', {
      userId: user.id,
      client,
    });

    void this.mail.sendPasswordChanged(user.email, locale, {
      name: user.name,
    });

    return {
      user: toSessionUser(user),
      session,
    };
  }

  private async handleDuplicate({
                                  emailNormalized,
                                  passwordHash,
                                  name,
                                  locale,
                                  client,
                                  now,
                                }: DuplicateInput): Promise<void> {
    const existing = await this.prisma.user.findUnique({
      where: { emailNormalized },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        emailVerifiedAt: true,
      },
    });

    if (!existing || existing.status !== 'ACTIVE') return;

    if (existing.emailVerifiedAt === null) {
      const token = await this.verification.issueIfAllowed(
        existing.id,
        now,
        { passwordHash, name },
      );

      if (token) {
        await this.events.record('VERIFICATION_SENT', {
          userId: existing.id,
          client,
        });

        void this.mail.sendVerification(existing.email, locale, {
          name: existing.name,
          token,
        });
      }

      return;
    }

    const since = new Date(
      now.getTime() - DUPLICATE_NOTICE_COOLDOWN_MS,
    );

    const recent = await this.events.countSince(
      existing.id,
      'REGISTRATION_DUPLICATE',
      since,
    );

    await this.events.record('REGISTRATION_DUPLICATE', {
      userId: existing.id,
      client,
    });

    // At most one notice per hour, so the endpoint cannot be used to flood someone's inbox.
    if (recent === 0) {
      void this.mail.sendAlreadyRegistered(existing.email, locale, {
        name: existing.name,
      });
    }
  }
}
