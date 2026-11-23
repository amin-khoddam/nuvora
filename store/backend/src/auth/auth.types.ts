import type { Request } from 'express';
import type { UserRole } from './auth.constants.js';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
}

export interface AuthContext {
  user: SessionUser;
  sessionId: string;
}

export type RequestWithAuth = Request & { auth?: AuthContext };

export interface ClientInfo {
  ip: string | undefined;
  userAgent: string | undefined;
}