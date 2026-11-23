import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '../auth.constants.js';
import type { RequestWithAuth } from '../auth.types.js';
import { forbidden } from '../auth.errors.js';
import { ROLES_KEY } from '../decorators.js';

/** The role comes from the database through the validated session, never from the request. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { auth } = context.switchToHttp().getRequest<RequestWithAuth>();
    if (!auth || !required.includes(auth.user.role)) {
      throw forbidden('FORBIDDEN', 'You do not have permission to perform this action.');
    }
    return true;
  }
}