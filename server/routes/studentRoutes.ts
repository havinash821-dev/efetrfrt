import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  buildAuthMiddleware,
  hashPassword,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth.ts';
import { getStudentAcademicSummary } from '../calculations.ts';

export function createStudentRouter(db: Database.Database): Router {
  const router = Router();
  const { requireStudent } = buildAuthMiddleware(db);

  router.use(requireStudent);

  router.get('/overview', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const student = db
      .prepare(
        `SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id, s.section,
                sem.semester_number, sem.name AS semester_name
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE s.id = ?`
      )
      .get(studentId);

    if (!student) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }

    const summary = getStudentAcademicSummary(db, studentId);

    const subjectMarks = db
      .prepare(
        `SELECT m.*, sub.code AS subject_code, sub.name AS subject_name, sub.max_marks
         FROM marks m
         JOIN subjects sub ON sub.id = m.subject_id
         WHERE m.student_id = ? AND m.semester_id = (SELECT semester_id FROM students WHERE id = ?)
         ORDER BY sub.code ASC`
      )
      .all(studentId, studentId);

    const semesterTrends = db
      .prepare(
        `SELECT sem.semester_number, sem.name AS semester_name,
                ROUND(AVG(m.percentage), 2) AS avg_percentage
         FROM marks m
         JOIN semesters sem ON sem.id = m.semester_id
         WHERE m.student_id = ?
         GROUP BY sem.id
         ORDER BY sem.semester_number ASC`
      )
      .all(studentId);

    const subjectAttendance = db
      .prepare(
        `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name
         FROM attendance a
         JOIN subjects sub ON sub.id = a.subject_id
         WHERE a.student_id = ? AND a.semester_id = (SELECT semester_id FROM students WHERE id = ?)
         ORDER BY sub.code ASC`
      )
      .all(studentId, studentId);

    res.json({
      student,
      summary,
      subjectMarks,
      semesterTrends,
      subjectAttendance,
    });
  });

  router.get('/profile', (req: AuthenticatedRequest, res) => {
    const student = db
      .prepare(
        `SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id, s.section,
                s.created_at, sem.semester_number, sem.name AS semester_name
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE s.id = ?`
      )
      .get(req.auth!.userId);
    res.json(student);
  });

  router.put('/profile', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const { email, phone } = req.body as { email?: string; phone?: string };

    if (!email?.trim() || !phone?.trim()) {
      res.status(400).json({ error: 'Email and phone number are required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const conflict = db
      .prepare('SELECT id FROM students WHERE LOWER(email) = LOWER(?) AND id != ?')
      .get(cleanEmail, studentId);
    if (conflict) {
      res.status(409).json({ error: 'That email address is already associated with another account.' });
      return;
    }

    db.prepare(
      `UPDATE students SET email = ?, phone = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(cleanEmail, phone.trim(), studentId);

    res.json({ ok: true });
  });

  router.post('/change-password', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!currentPassword || !newPassword || newPassword.length < 6) {
      res.status(400).json({
        error: 'Current password and a new password (min 6 characters) are required.',
      });
      return;
    }

    const student = db
      .prepare('SELECT id, password_hash FROM students WHERE id = ?')
      .get(studentId) as { id: number; password_hash: string | null } | undefined;

    if (!student || !student.password_hash || !verifyPassword(currentPassword, student.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const hashed = hashPassword(newPassword);
    db.prepare(
      `UPDATE students SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(hashed, studentId);

    res.json({ ok: true });
  });

  router.get('/marks', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const semesterId = req.query.semester_id ? Number(req.query.semester_id) : null;

    let sql = `
      SELECT m.*, sub.code AS subject_code, sub.name AS subject_name, sub.max_marks,
             sub.internal_max, sub.exam_max, sub.assignment_max, sub.credits,
             sem.semester_number, sem.name AS semester_name
      FROM marks m
      JOIN subjects sub ON sub.id = m.subject_id
      JOIN semesters sem ON sem.id = m.semester_id
      WHERE m.student_id = ?
    `;
    const params: number[] = [studentId];
    if (semesterId && !Number.isNaN(semesterId)) {
      sql += ` AND m.semester_id = ?`;
      params.push(semesterId);
    }
    sql += ` ORDER BY sem.semester_number DESC, sub.code ASC`;

    const marks = db.prepare(sql).all(...params);
    const semesters = db
      .prepare(
        `SELECT DISTINCT sem.id, sem.semester_number, sem.name
         FROM marks m
         JOIN semesters sem ON sem.id = m.semester_id
         WHERE m.student_id = ?
         ORDER BY sem.semester_number ASC`
      )
      .all(studentId);

    res.json({ marks, semesters });
  });

  router.get('/attendance', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const rows = db
      .prepare(
        `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name, sem.name AS semester_name
         FROM attendance a
         JOIN subjects sub ON sub.id = a.subject_id
         JOIN semesters sem ON sem.id = a.semester_id
         WHERE a.student_id = ?
         ORDER BY sub.code ASC`
      )
      .all(studentId);

    res.json(rows);
  });

  router.get('/assignments', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const student = db
      .prepare('SELECT semester_id, department FROM students WHERE id = ?')
      .get(studentId) as { semester_id: number; department: string } | undefined;

    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT a.id, a.title, a.description, a.max_score, a.deadline, a.allow_submission, a.created_at,
                sub.code AS subject_code, sub.name AS subject_name,
                COALESCE(subm.status, 'Pending') AS submission_status,
                subm.submission_text, subm.file_name, subm.score, subm.feedback,
                subm.submitted_at, subm.graded_at
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         LEFT JOIN assignment_submissions subm
           ON subm.assignment_id = a.id AND subm.student_id = ?
         WHERE a.semester_id = ? AND sub.department = ?
         ORDER BY a.deadline ASC`
      )
      .all(studentId, student.semester_id, student.department);

    res.json(rows);
  });

  router.post('/assignments/:id/submit', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const assignmentId = Number(req.params.id);
    const { submission_text, file_name, file_data } = req.body as {
      submission_text?: string;
      file_name?: string;
      file_data?: string;
    };

    const student = db
      .prepare('SELECT semester_id, department FROM students WHERE id = ?')
      .get(studentId) as { semester_id: number; department: string } | undefined;

    const assignment = db
      .prepare(
        `SELECT a.id, a.semester_id, a.deadline, a.allow_submission, sub.department
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         WHERE a.id = ?`
      )
      .get(assignmentId) as
      | {
          id: number;
          semester_id: number;
          deadline: string;
          allow_submission: number;
          department: string;
        }
      | undefined;

    if (!assignment || !student || assignment.semester_id !== student.semester_id || assignment.department !== student.department) {
      res.status(404).json({ error: 'Assignment not found for your semester and department.' });
      return;
    }

    if (assignment.allow_submission !== 1) {
      res.status(403).json({ error: 'Online submissions are disabled for this assignment.' });
      return;
    }

    if (!submission_text?.trim() && !file_name?.trim()) {
      res.status(400).json({ error: 'Please include submission notes or attach a file.' });
      return;
    }

    if (file_data && file_data.length > 3_500_000) {
      res.status(400).json({ error: 'Attached file exceeds 2.5 MB size limit.' });
      return;
    }

    const existing = db
      .prepare('SELECT status FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?')
      .get(assignmentId, studentId) as { status: string } | undefined;

    if (existing?.status === 'Evaluated') {
      res.status(409).json({ error: 'This assignment has already been evaluated and locked.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const submitStatus = today > assignment.deadline ? 'Late' : 'Submitted';

    db.prepare(
      `INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, file_name, file_data, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(assignment_id, student_id) DO UPDATE SET
         submission_text = excluded.submission_text,
         file_name = excluded.file_name,
         file_data = excluded.file_data,
         status = excluded.status,
         submitted_at = datetime('now')`
    ).run(
      assignmentId,
      studentId,
      submission_text?.trim() || '',
      file_name?.trim() || null,
      file_data || null,
      submitStatus
    );

    res.json({ ok: true, status: submitStatus });
  });

  router.get('/analytics', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const summary = getStudentAcademicSummary(db, studentId);

    const subjectComparison = db
      .prepare(
        `SELECT sub.code, sub.name, m.internal_marks, m.exam_marks, m.assignment_marks,
                m.total_marks, m.percentage, m.grade, m.result_status,
                COALESCE(a.percentage, 0) AS attendance_percentage
         FROM marks m
         JOIN subjects sub ON sub.id = m.subject_id
         LEFT JOIN attendance a ON a.subject_id = m.subject_id AND a.student_id = m.student_id
         WHERE m.student_id = ? AND m.semester_id = (SELECT semester_id FROM students WHERE id = ?)
         ORDER BY sub.code ASC`
      )
      .all(studentId, studentId);

    const semesterTrend = db
      .prepare(
        `SELECT sem.semester_number, sem.name AS semester_name,
                ROUND(AVG(m.percentage), 2) AS avg_percentage
         FROM marks m
         JOIN semesters sem ON sem.id = m.semester_id
         WHERE m.student_id = ?
         GROUP BY sem.id
         ORDER BY sem.semester_number ASC`
      )
      .all(studentId);

    res.json({
      summary,
      subjectComparison,
      semesterTrend,
    });
  });

  router.get('/reports', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const reports = db
      .prepare(
        `SELECT * FROM performance_reports
         WHERE student_id = ?
         ORDER BY created_at DESC
         LIMIT 15`
      )
      .all(studentId);
    res.json(reports);
  });

  router.post('/reports/log', (req: AuthenticatedRequest, res) => {
    const studentId = req.auth!.userId;
    const { title, summary } = req.body as { title?: string; summary?: Record<string, unknown> };
    const info = db
      .prepare(
        `INSERT INTO performance_reports (report_type, student_id, semester_id, generated_by_role, generated_by_id, title, summary_json)
         VALUES ('individual', ?, (SELECT semester_id FROM students WHERE id = ?), 'student', ?, ?, ?)`
      )
      .run(
        studentId,
        studentId,
        studentId,
        title || 'Personal Academic Performance Report',
        JSON.stringify(summary || {})
      );
    res.status(201).json({ id: info.lastInsertRowid });
  });

  return router;
}
