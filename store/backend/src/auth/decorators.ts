import { createParamDecorator, SetMetadata, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from './auth.constants.js';
import type { AuthContext, ClientInfo, RequestWithAuth } from './auth.types.js';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ROLES_KEY = 'auth:roles';

/** Opts a route out of the global session requirement. Everything else is protected by default. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const SKIP_CSRF_KEY = 'auth:skipCsrf';

/**
 * For machine-to-machine callbacks that cannot carry a browser's CSRF header. The route must prove
 * its caller another way (a signature); never use this on a route that relies on the session cookie.
 */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);

/** Requires one of these roles. Enforced by `RolesGuard` on the server for every request. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentAuth = createParamDecorator((_data: unknown, context: ExecutionContext): AuthContext => {
  const { auth } = context.switchToHttp().getRequest<RequestWithAuth>();
  if (!auth) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
  return auth;
});

export const Client = createParamDecorator((_data: unknown, context: ExecutionContext): ClientInfo => {
  const request = context.switchToHttp().getRequest<Request>();
  return { ip: request.ip, userAgent: request.headers['user-agent']?.slice(0, 255) };
});