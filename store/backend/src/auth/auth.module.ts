
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AdminUsersController } from './admin-users.controller.js';
import { AuthController } from './auth.controller.js';

import { PasswordService } from './crypto/password.service.js';

import { AuthGuard } from './guards/auth.guard.js';
import { CsrfGuard } from './guards/csrf.guard.js';
import { RolesGuard } from './guards/roles.guard.js';

import { AdminUsersService } from './services/admin-users.service.js';
import { AuthCleanupService } from './services/auth-cleanup.service.js';
import { AuthService } from './services/auth.service.js';
import { LoginAttemptsService } from './services/login-attempts.service.js';
import { MailService } from './services/mail.service.js';
import { PasswordPolicyService } from './services/password-policy.service.js';
import { PasswordResetService } from './services/password-reset.service.js';
import { PwnedPasswordsService } from './services/pwned-passwords.service.js';
import { SecurityEventsService } from './services/security-events.service.js';
import { SessionCookieService } from './services/session-cookie.service.js';
import { SessionService } from './services/session.service.js';
import { VerificationService } from './services/verification.service.js';
import { PasswordConfirmationService } from './services/password-confirmation.service.js';

@Module({
  controllers: [AuthController, AdminUsersController],

  providers: [
    PasswordService,
    PwnedPasswordsService,
    PasswordPolicyService,
    SecurityEventsService,
    SessionCookieService,
    SessionService,
    MailService,
    LoginAttemptsService,
    VerificationService,
    PasswordResetService,
    AuthService,
    AdminUsersService,
    AuthCleanupService,
    PasswordConfirmationService,

    // Order matters: CSRF first, then authentication, then role authorization.
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],

  exports: [SecurityEventsService, SessionService, SessionCookieService, MailService, PasswordConfirmationService],
})
export class AuthModule {}