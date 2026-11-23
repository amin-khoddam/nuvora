import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import type { RequestWithAuth } from '../auth.types.js';
import { IS_PUBLIC_KEY } from '../decorators.js';
import { SessionCookieService } from '../services/session-cookie.service.js';
import { SessionService } from '../services/session.service.js';

/** Global guard: every route needs a valid session unless it is marked `@Public()` (deny by default). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly cookies: SessionCookieService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithAuth>();
    const token = this.cookies.read(request);
    const auth = token ? await this.sessions.validate(token) : null;

    if (!auth) {
      // Drop a stale cookie so the browser stops sending it.
      if (token) this.cookies.clear(http.getResponse<Response>());
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
    }

    request.auth = auth;
    return true;
  }
}