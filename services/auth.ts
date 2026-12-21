/**
 * Silent MultiProfile - Authentication, Session & Audit Service
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../database/index';

export interface UserSessionData {
  userId: number;
  uuid: string;
  email: string;
  fullName: string;
  roleId: number;
  roleName: string;
  status: string;
  sessionId: string;
}

export interface AuthenticatedRequest extends Request {
  user?: UserSessionData;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateOtp(length = 6): string {
  const digits = '0123456789';
  let otp = '';
  for (let i = 0; i < length; i++) {
    otp += digits[crypto.randomInt(0, 10)];
  }
  return otp;
}

export async function createSession(userId: number, req: Request): Promise<{ sessionToken: string; expiresAt: Date }> {
  const db = await getDb();
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const sessionId = crypto.randomUUID();

  // Expiration: 7 days or configurable
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.ip || '127.0.0.1';
  const ua = req.headers['user-agent'] || 'Unknown';

  await db.run(
    `INSERT INTO sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at, last_activity)
     VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [sessionId, userId, tokenHash, ip, ua, expiresAt]
  );

  await db.run(`UPDATE users SET last_login_at = NOW(), last_login_ip = ? WHERE id = ?`, [ip, userId]);

  return { sessionToken: `${sessionId}:${rawToken}`, expiresAt };
}

export async function validateSession(tokenStr: string): Promise<UserSessionData | null> {
  if (!tokenStr || !tokenStr.includes(':')) return null;
  const [sessionId, rawToken] = tokenStr.split(':');
  if (!sessionId || !rawToken) return null;

  const db = await getDb();
  const tokenHash = hashToken(rawToken);

  const row = await db.get<{
    session_id: string;
    user_id: number;
    expires_at: string;
    uuid: string;
    email: string;
    full_name: string;
    role_id: number;
    status: string;
    role_name: string;
  }>(
    `SELECT s.id AS session_id, s.user_id, s.expires_at,
            u.uuid, u.email, u.full_name, u.role_id, u.status,
            r.name AS role_name
     FROM sessions s
     JOIN users u ON s.user_id = u.id
     JOIN roles r ON u.role_id = r.id
     WHERE s.id = ? AND s.token_hash = ? AND s.expires_at > NOW() AND u.status != 'suspended'`,
    [sessionId, tokenHash]
  );

  if (!row) return null;

  // Touch session
  await db.run(`UPDATE sessions SET last_activity = NOW() WHERE id = ?`, [sessionId]);

  return {
    userId: row.user_id,
    uuid: row.uuid,
    email: row.email,
    fullName: row.full_name,
    roleId: row.role_id,
    roleName: row.role_name,
    status: row.status,
    sessionId: row.session_id,
  };
}

export async function destroySession(sessionId: string): Promise<void> {
  const db = await getDb();
  await db.run(`DELETE FROM sessions WHERE id = ?`, [sessionId]);
}

export async function destroyAllUserSessions(userId: number): Promise<void> {
  const db = await getDb();
  await db.run(`DELETE FROM sessions WHERE user_id = ?`, [userId]);
}

export async function logAudit({
  userId,
  event,
  action,
  ip,
  userAgent,
  oldValues,
  newValues,
}: {
  userId?: number | null;
  event: string;
  action: string;
  ip?: string;
  userAgent?: string;
  oldValues?: unknown;
  newValues?: unknown;
}) {
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO audit_logs (user_id, event, action, ip_address, user_agent, old_values, new_values, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        userId || null,
        event,
        action,
        ip || null,
        userAgent || null,
        oldValues ? JSON.stringify(oldValues) : null,
        newValues ? JSON.stringify(newValues) : null,
      ]
    );
  } catch (err) {
    console.error('[AuditLog] Error logging audit event:');
  }
}

// Authentication Middlewares
export async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const cookieHeader = req.headers.cookie;

  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (cookieHeader) {
    const match = cookieHeader.match(/silent_session=([^;]+)/);
    if (match) {
      token = decodeURIComponent(match[1]);
    }
  }

  if (!token) {
    return next();
  }

  try {
    const user = await validateSession(token);
    if (user) {
      req.user = user;
    }
  } catch (err) {
    console.error('[AuthMiddleware] Error validating session:');
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.roleName !== 'super_admin' && req.user.roleName !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
  }
  next();
}

export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.roleName !== 'super_admin') {
    return res.status(403).json({ error: 'Access denied. Super Administrator privileges required.' });
  }
  next();
}
