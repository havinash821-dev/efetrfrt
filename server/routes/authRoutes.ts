import crypto from 'node:crypto';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  buildAuthMiddleware,
  createSession,
  hashPassword,
  revokeAllUserSessions,
  revokeSession,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth.ts';

function timingSafeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createAuthRouter(db: Database.Database): Router {
  const router = Router();
  const { requireAuth } = buildAuthMiddleware(db);

  router.get('/status', (_req, res) => {
    const admin = db
      .prepare('SELECT id, username, email, password_hash FROM admin LIMIT 1')
      .get() as { id: number; username: string; email: string; password_hash: string | null } | undefined;

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const adminNeedsSetup = !envPasscode && (!admin || !admin.password_hash);

    const sampleStudents = db
      .prepare(
        `SELECT s.usn, s.name, s.email, s.department, sem.semester_number,
                CASE WHEN s.password_hash IS NOT NULL THEN 1 ELSE 0 END AS is_activated
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE s.is_active = 1
         ORDER BY s.usn ASC
         LIMIT 6`
      )
      .all();

    res.json({
      adminNeedsSetup,
      adminIdentifierHint: admin ? admin.email : 'admin@spas.edu',
      sampleStudents,
    });
  });

  router.post('/admin-setup', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      res.status(403).json({
        error: 'Admin passcode is managed via server environment configuration.',
      });
      return;
    }

    const { password, name, email } = req.body as {
      password?: string;
      name?: string;
      email?: string;
    };

    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
      return;
    }

    const admin = db
      .prepare('SELECT id, name, username, email, department, designation, phone, password_hash FROM admin LIMIT 1')
      .get() as
      | {
          id: number;
          name: string;
          username: string;
          email: string;
          department: string;
          designation: string;
          phone: string;
          password_hash: string | null;
        }
      | undefined;

    if (!admin) {
      res.status(404).json({ error: 'Admin record not initialized.' });
      return;
    }

    if (admin.password_hash) {
      res.status(409).json({
        error: 'Admin account has already been claimed. Please sign in with your password.',
      });
      return;
    }

    const newHash = hashPassword(password);
    const updatedName = name && name.trim() ? name.trim() : admin.name;
    const updatedEmail = email && email.trim() ? email.trim().toLowerCase() : admin.email;

    const result = db
      .prepare(
        `UPDATE admin
         SET password_hash = ?, name = ?, email = ?, updated_at = datetime('now')
         WHERE id = ? AND password_hash IS NULL`
      )
      .run(newHash, updatedName, updatedEmail, admin.id);

    if (result.changes === 0) {
      res.status(409).json({ error: 'Admin account has already been claimed.' });
      return;
    }

    const token = createSession(db, 'admin', admin.id);
    res.status(201).json({
      token,
      role: 'admin',
      user: {
        id: admin.id,
        name: updatedName,
        username: admin.username,
        email: updatedEmail,
        department: admin.department,
        designation: admin.designation,
        phone: admin.phone,
      },
    });
  });

  router.post('/login', (req, res) => {
    const { identifier, password, role } = req.body as {
      identifier?: string;
      password?: string;
      role?: string;
    };

    if (!identifier || !password || !role) {
      res.status(400).json({ error: 'Please provide identifier, password, and role.' });
      return;
    }

    const cleanIdentifier = identifier.trim();

    if (role === 'admin') {
      const admin = db
        .prepare(
          `SELECT id, name, username, email, department, designation, phone, password_hash
           FROM admin
           WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`
        )
        .get(cleanIdentifier, cleanIdentifier) as
        | {
            id: number;
            name: string;
            username: string;
            email: string;
            department: string;
            designation: string;
            phone: string;
            password_hash: string | null;
          }
        | undefined;

      if (!admin) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      let authenticated = false;

      if (envPasscode) {
        authenticated = timingSafeStringMatch(password, envPasscode);
      } else if (admin.password_hash) {
        authenticated = verifyPassword(password, admin.password_hash);
      } else {
        res.status(403).json({
          error: 'Administrator password is not set yet. Complete First-Run Admin Setup first.',
          code: 'ADMIN_NEEDS_SETUP',
        });
        return;
      }

      if (!authenticated) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const token = createSession(db, 'admin', admin.id);
      res.json({
        token,
        role: 'admin',
        user: {
          id: admin.id,
          name: admin.name,
          username: admin.username,
          email: admin.email,
          department: admin.department,
          designation: admin.designation,
          phone: admin.phone,
        },
      });
      return;
    }

    if (role === 'student') {
      const student = db
        .prepare(
          `SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id,
                  s.section, s.password_hash, s.is_active, sem.semester_number, sem.name AS semester_name
           FROM students s
           JOIN semesters sem ON sem.id = s.semester_id
           WHERE LOWER(s.usn) = LOWER(?) OR LOWER(s.email) = LOWER(?)`
        )
        .get(cleanIdentifier, cleanIdentifier) as
        | {
            id: number;
            usn: string;
            name: string;
            email: string;
            phone: string;
            department: string;
            semester_id: number;
            section: string;
            password_hash: string | null;
            is_active: number;
            semester_number: number;
            semester_name: string;
          }
        | undefined;

      if (!student) {
        res.status(401).json({ error: 'Invalid student USN/email or password.' });
        return;
      }

      if (student.is_active !== 1) {
        res.status(403).json({ error: 'Your student account is currently deactivated. Contact Admin.' });
        return;
      }

      if (!student.password_hash) {
        res.status(403).json({
          error: 'Account awaiting activation. Activate your student account using your USN and registered email.',
          code: 'NEEDS_ACTIVATION',
          usn: student.usn,
        });
        return;
      }

      if (!verifyPassword(password, student.password_hash)) {
        res.status(401).json({ error: 'Invalid student USN/email or password.' });
        return;
      }

      const token = createSession(db, 'student', student.id);
      res.json({
        token,
        role: 'student',
        user: {
          id: student.id,
          usn: student.usn,
          name: student.name,
          email: student.email,
          phone: student.phone,
          department: student.department,
          semester_id: student.semester_id,
          semester_number: student.semester_number,
          semester_name: student.semester_name,
          section: student.section,
        },
      });
      return;
    }

    res.status(400).json({ error: 'Invalid role selected.' });
  });

  router.post('/student-activate', (req, res) => {
    const { usn, email, password } = req.body as {
      usn?: string;
      email?: string;
      password?: string;
    };

    if (!usn || !email || !password) {
      res.status(400).json({ error: 'USN, registered email, and new password are required.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const student = db
      .prepare(
        `SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id,
                s.section, s.password_hash, s.is_active, sem.semester_number, sem.name AS semester_name
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE LOWER(s.usn) = LOWER(?) AND LOWER(s.email) = LOWER(?)`
      )
      .get(usn.trim(), email.trim()) as
      | {
          id: number;
          usn: string;
          name: string;
          email: string;
          phone: string;
          department: string;
          semester_id: number;
          section: string;
          password_hash: string | null;
          is_active: number;
          semester_number: number;
          semester_name: string;
        }
      | undefined;

    if (!student) {
      res.status(404).json({ error: 'No matching student record found for that USN and email.' });
      return;
    }

    if (student.is_active !== 1) {
      res.status(403).json({ error: 'This student account is inactive. Contact Admin.' });
      return;
    }

    if (student.password_hash) {
      res.status(409).json({
        error: 'This student account is already activated. Please sign in or use Forgot Password.',
      });
      return;
    }

    const hashed = hashPassword(password);
    db.prepare(
      `UPDATE students SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(hashed, student.id);

    const token = createSession(db, 'student', student.id);
    res.json({
      token,
      role: 'student',
      user: {
        id: student.id,
        usn: student.usn,
        name: student.name,
        email: student.email,
        phone: student.phone,
        department: student.department,
        semester_id: student.semester_id,
        semester_number: student.semester_number,
        semester_name: student.semester_name,
        section: student.section,
      },
    });
  });

  router.post('/forgot-password', (req, res) => {
    const { role, usn, email, phone, newPassword } = req.body as {
      role?: string;
      usn?: string;
      email?: string;
      phone?: string;
      newPassword?: string;
    };

    if (role === 'admin') {
      res.json({
        message:
          'For security, administrator passwords can only be changed while signed in under Admin Settings, or by updating the ADMIN_PASSCODE environment secret.',
      });
      return;
    }

    if (!usn || !email) {
      res.status(400).json({ error: 'Please provide both USN and registered email address.' });
      return;
    }

    const student = db
      .prepare(
        `SELECT id, usn, email, phone, is_active
         FROM students
         WHERE LOWER(usn) = LOWER(?) AND LOWER(email) = LOWER(?)`
      )
      .get(usn.trim(), email.trim()) as
      | { id: number; usn: string; email: string; phone: string; is_active: number }
      | undefined;

    if (!student || student.is_active !== 1) {
      res.status(404).json({ error: 'No active student account matches that USN and email.' });
      return;
    }

    // Direct self-service reset when registered phone also matches
    if (phone && newPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      const cleanInputPhone = phone.replace(/\D/g, '');
      const cleanStoredPhone = student.phone.replace(/\D/g, '');
      if (!cleanInputPhone || cleanInputPhone !== cleanStoredPhone) {
        res.status(401).json({
          error: 'Registered phone number verification did not match. Submit a request to Admin instead.',
        });
        return;
      }

      const hashed = hashPassword(newPassword);
      db.prepare(
        `UPDATE students SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(hashed, student.id);
      revokeAllUserSessions(db, 'student', student.id);

      res.json({
        resetCompleted: true,
        message: 'Password updated successfully. You may now log in with your new password.',
      });
      return;
    }

    db.prepare(
      `INSERT INTO password_reset_requests (usn, email, status) VALUES (?, ?, 'Pending')`
    ).run(student.usn, student.email);

    res.json({
      resetCompleted: false,
      message:
        'Password reset request logged for Administrator review. Alternatively, verify your registered phone number below for instant reset.',
    });
  });

  router.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth?.token) {
      revokeSession(db, req.auth.token);
    }
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    if (req.auth.role === 'admin') {
      const admin = db
        .prepare(
          `SELECT id, name, username, email, department, designation, phone FROM admin WHERE id = ?`
        )
        .get(req.auth.userId);
      if (!admin) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      res.json({ role: 'admin', user: admin });
      return;
    }

    const student = db
      .prepare(
        `SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id,
                s.section, sem.semester_number, sem.name AS semester_name
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE s.id = ? AND s.is_active = 1`
      )
      .get(req.auth.userId);

    if (!student) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    res.json({ role: 'student', user: student });
  });

  return router;
}
