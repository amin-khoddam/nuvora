import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { AppEnv } from '../../config/env.config.js';
import { CSRF_HEADER } from '../auth.constants.js';
import { forbidden } from '../auth.errors.js';
import { Reflector } from '@nestjs/core';
import { SKIP_CSRF_KEY } from '../decorators.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestOrigin(request: Request): string | null {
  const { origin, referer } = request.headers;
  if (typeof origin === 'string') return origin;
  if (typeof referer === 'string') {
    try {
      return new URL(referer).origin;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * CSRF defence for cookie authentication, in layers: SameSite=Lax cookie,
 * a custom header that cross-site requests cannot set without a CORS
 * preflight (which only trusted origins pass), and an Origin/Referer check
 * against the explicit allow-list. Applies to every state-changing request.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigins: ReadonlySet<string>;

  constructor(
    config: ConfigService<AppEnv, true>,
    private readonly reflector: Reflector,
  ) {
    this.allowedOrigins = new Set([...config.get('CORS_ORIGINS', { infer: true }), config.get('APP_URL', { infer: true })]);
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    const skip = this.reflector.getAllAndOverride<boolean | undefined>(SKIP_CSRF_KEY, [context.getHandler(), context.getClass()]);
    if (skip) return true;

    if (request.headers[CSRF_HEADER] !== '1') {
      throw forbidden('CSRF_HEADER_MISSING', 'Missing required request header.');
    }
    const origin = requestOrigin(request);
    if (origin === null || !this.allowedOrigins.has(origin)) {
      throw forbidden('CSRF_ORIGIN_REJECTED', 'Request origin is not allowed.');
    }
    return true;
  }
}