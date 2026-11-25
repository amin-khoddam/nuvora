
import { Controller, Delete, Get, HttpCode, NotFoundException, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Lang } from '../shop/locale.js';
import type { Locale } from '../shop/shop.constants.js';
import { ZodApiBody } from '../common/swagger/zod-doc.js';
import { ZodBody, ZodParam } from '../common/pipes/validation.pipe.js';
import {
  changePasswordSchema,
  emailSchema,
  idParamSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  type ChangePasswordDto,
  type EmailDto,
  type IdParamDto,
  type LoginDto,
  type RegisterDto,
  type ResetPasswordDto,
  type TokenDto,
} from './dto/auth.dto.js';
import { AUTH_THROTTLE } from './auth.constants.js';
import type { AuthContext, ClientInfo, SessionUser } from './auth.types.js';
import { Client, CurrentAuth, Public } from './decorators.js';
import { AuthService } from './services/auth.service.js';
import { PasswordResetService } from './services/password-reset.service.js';
import { SessionCookieService } from './services/session-cookie.service.js';
import { SessionService, type SessionSummary } from './services/session.service.js';
import { VerificationService } from './services/verification.service.js';

/** Identical for every outcome of the enumeration-sensitive endpoints. */
const ACCEPTED = { data: { status: 'accepted' } } as const;

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly verification: VerificationService,
    private readonly reset: PasswordResetService,
    private readonly sessions: SessionService,
    private readonly cookies: SessionCookieService,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(202)
  @Throttle({ default: AUTH_THROTTLE.register })
  @ZodApiBody(registerSchema)
  @ApiOperation({
    summary: 'Create an account',
    description:
      'Always answers 202, whether or not the email is already registered. A verification email is sent. The account cannot sign in until it is verified.',
  })
  async register(
    @ZodBody(registerSchema) dto: RegisterDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
  ) {
    await this.auth.register(dto, locale, client);
    return ACCEPTED;
  }

  @Public()
  @Post('verify-email')
  @HttpCode(204)
  @Throttle({ default: AUTH_THROTTLE.verify })
  @ZodApiBody(tokenSchema)
  @ApiOperation({ summary: 'Verify an email address with the token from the emailed link' })
  async verifyEmail(
    @ZodBody(tokenSchema) dto: TokenDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.verification.verify(dto.token, client);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(202)
  @Throttle({ default: AUTH_THROTTLE.resend })
  @ZodApiBody(emailSchema)
  @ApiOperation({ summary: 'Send a new verification email', description: 'Always answers 202.' })
  async resendVerification(
    @ZodBody(emailSchema) dto: EmailDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
  ) {
    await this.verification.resend(dto.email, locale, client);
    return ACCEPTED;
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: AUTH_THROTTLE.login })
  @ZodApiBody(loginSchema)
  @ApiOperation({
    summary: 'Sign in',
    description:
      'Sets an HttpOnly session cookie. Wrong password, unknown account and a temporarily locked account all return the same 401. 403 is returned only when the password is correct but the email is unverified or the account is suspended.',
  })
  async login(
    @ZodBody(loginSchema) dto: LoginDto,
    @Client() client: ClientInfo,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: SessionUser }> {
    const previousToken = this.cookies.read(request);
    const { user, session } = await this.auth.login(dto, client);

    if (previousToken) await this.sessions.revokeByToken(previousToken);
    this.cookies.set(response, session.token, session.expiresAt);
    return { data: user };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Sign out the current session', description: 'Always answers 204 and clears the cookie.' })
  async logout(
    @Client() client: ClientInfo,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(this.cookies.read(request), client);
    this.cookies.clear(response);
  }

  @Post('logout-all')
  @HttpCode(204)
  @ApiOperation({ summary: 'Sign out of every device' })
  async logoutAll(
    @CurrentAuth() auth: AuthContext,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logoutAll(auth.user.id, client);
    this.cookies.clear(response);
  }

  @Get('me')
  @ApiOperation({ summary: 'The signed-in user', description: '401 when there is no valid session.' })
  me(@CurrentAuth() auth: AuthContext): { data: SessionUser } {
    return { data: auth.user };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(202)
  @Throttle({ default: AUTH_THROTTLE.forgot })
  @ZodApiBody(emailSchema)
  @ApiOperation({ summary: 'Request a password reset email', description: 'Always answers 202.' })
  async forgotPassword(
    @ZodBody(emailSchema) dto: EmailDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
  ) {
    await this.reset.request(dto.email, locale, client);
    return ACCEPTED;
  }

  @Public()
  @Post('reset-password')
  @HttpCode(204)
  @Throttle({ default: AUTH_THROTTLE.reset })
  @ZodApiBody(resetPasswordSchema)
  @ApiOperation({
    summary: 'Choose a new password with the emailed token',
    description: 'The token works once. All sessions are revoked.',
  })
  async resetPassword(
    @ZodBody(resetPasswordSchema) dto: ResetPasswordDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.reset.reset(dto.token, dto.password, locale, client);
  }

  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: AUTH_THROTTLE.changePassword })
  @ZodApiBody(changePasswordSchema)
  @ApiOperation({
    summary: 'Change the password',
    description: 'Revokes every session and issues a new one for this device.',
  })
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @ZodBody(changePasswordSchema) dto: ChangePasswordDto,
    @Lang() locale: Locale,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: SessionUser }> {
    const { user, session } = await this.auth.changePassword(auth.user.id, dto, locale, client);
    this.cookies.set(response, session.token, session.expiresAt);
    return { data: user };
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Your active sessions' })
  async listSessions(
    @CurrentAuth() auth: AuthContext,
  ): Promise<{ data: (SessionSummary & { current: boolean })[] }> {
    const rows = await this.sessions.listActive(auth.user.id);
    return { data: rows.map((row) => ({ ...row, current: row.id === auth.sessionId })) };
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke one of your sessions', description: '404 for sessions that are not yours.' })
  async revokeSession(
    @CurrentAuth() auth: AuthContext,
    @ZodParam(idParamSchema) params: IdParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    // Ownership is part of the query, so another user's id is indistinguishable from a missing one.
    if (!(await this.sessions.revokeOwned(params.id, auth.user.id))) {
      throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'Session not found' });
    }
    if (params.id === auth.sessionId) this.cookies.clear(response);
  }
}
