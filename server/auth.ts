import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type Database from 'better-sqlite3';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(
  db: Database.Database,
  role: 'admin' | 'student',
  userId: number
): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString();

  db.prepare(
    `DELETE FROM sessions WHERE expires_at < datetime('now')`
  ).run();

  db.prepare(
    `INSERT INTO sessions (token_hash, role, user_id, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, role, userId, expiresAt);

  return rawToken;
}

export function revokeSession(db: Database.Database, rawToken: string): void {
  const tokenHash = hashSessionToken(rawToken);
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function revokeAllUserSessions(
  db: Database.Database,
  role: 'admin' | 'student',
  userId: number
): void {
  db.prepare(`DELETE FROM sessions WHERE role = ? AND user_id = ?`).run(role, userId);
}

export interface AuthenticatedUser {
  role: 'admin' | 'student';
  userId: number;
  token: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedUser;
}

export function buildAuthMiddleware(db: Database.Database) {
  function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }

    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) {
      res.status(401).json({ error: 'Invalid session token.' });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = db
      .prepare(
        `SELECT role, user_id, expires_at FROM sessions WHERE token_hash = ?`
      )
      .get(tokenHash) as { role: string; user_id: number; expires_at: string } | undefined;

    if (!session) {
      res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
      return;
    }

    if (new Date(session.expires_at).getTime() < Date.now()) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
      res.status(401).json({ error: 'Session expired. Please log in again.' });
      return;
    }

    if (session.role === 'student') {
      const student = db
        .prepare(`SELECT is_active FROM students WHERE id = ?`)
        .get(session.user_id) as { is_active: number } | undefined;
      if (!student || student.is_active !== 1) {
        res.status(403).json({ error: 'Student account is inactive or removed.' });
        return;
      }
    }

    req.auth = {
      role: session.role === 'admin' ? 'admin' : 'student',
      userId: session.user_id,
      token: rawToken,
    };
    next();
  }

  function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    requireAuth(req, res, () => {
      if (req.auth?.role !== 'admin') {
        res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
        return;
      }
      next();
    });
  }

  function requireStudent(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    requireAuth(req, res, () => {
      if (req.auth?.role !== 'student') {
        res.status(403).json({ error: 'Access denied. Student account required.' });
        return;
      }
      next();
    });
  }

  return { requireAuth, requireAdmin, requireStudent };
}
