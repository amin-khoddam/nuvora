import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import type { AppEnv } from '../../config/env.config.js';
import { isWellFormedToken } from '../crypto/tokens.js';

/**
 * HttpOnly, SameSite=Lax cookie. In production it is also `Secure` and uses the
 * `__Host-` prefix, which forces Secure, Path=/ and no Domain (host-only).
 */
@Injectable()
export class SessionCookieService {
  readonly name: string;
  private readonly options: CookieOptions;

  constructor(config: ConfigService<AppEnv, true>) {
    const secure = config.get('NODE_ENV', { infer: true }) === 'production';
    this.name = secure ? '__Host-nuvora_session' : 'nuvora_session';
    this.options = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
  }

  /** The raw session token from the request, or null when absent or malformed. */
  read(request: Request): string | null {
    const value: unknown = request.cookies?.[this.name];
    return isWellFormedToken(value) ? value : null;
  }

  set(response: Response, token: string, expiresAt: Date): void {
    response.cookie(this.name, token, { ...this.options, expires: expiresAt });
  }

  clear(response: Response): void {
    response.clearCookie(this.name, this.options);
  }
}