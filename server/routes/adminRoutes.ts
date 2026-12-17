import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  buildAuthMiddleware,
  hashPassword,
  revokeAllUserSessions,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth.ts';
import {
  calculateAttendanceMetrics,
  calculateMarksMetrics,
  getStudentAcademicSummary,
} from '../calculations.ts';

export function createAdminRouter(db: Database.Database): Router {
  const router = Router();
  const { requireAdmin } = buildAuthMiddleware(db);

  router.use(requireAdmin);

  router.get('/semesters', (_req, res) => {
    const semesters = db
      .prepare('SELECT * FROM semesters ORDER BY semester_number ASC')
      .all();
    res.json(semesters);
  });

  router.get('/overview', (_req, res) => {
    const totalStudents = (
      db.prepare('SELECT COUNT(*) AS cnt FROM students WHERE is_active = 1').get() as { cnt: number }
    ).cnt;
    const totalSubjects = (
      db.prepare('SELECT COUNT(*) AS cnt FROM subjects').get() as { cnt: number }
    ).cnt;
    const totalAssignments = (
      db.prepare('SELECT COUNT(*) AS cnt FROM assignments').get() as { cnt: number }
    ).cnt;

    const avgPerfRow = db
      .prepare('SELECT AVG(percentage) AS avg_pct FROM marks')
      .get() as { avg_pct: number | null };
    const averagePerformance = avgPerfRow.avg_pct
      ? Math.round(avgPerfRow.avg_pct * 100) / 100
      : 0;

    const attTotals = db
      .prepare(
        'SELECT SUM(total_classes) AS conducted, SUM(classes_attended) AS attended FROM attendance'
      )
      .get() as { conducted: number | null; attended: number | null };
    const averageAttendance =
      attTotals.conducted && attTotals.conducted > 0
        ? Math.round(((attTotals.attended ?? 0) / attTotals.conducted) * 10000) / 100
        : 0;

    const activeStudents = db
      .prepare(
        `SELECT s.id, s.usn, s.name, s.department, s.section, sem.semester_number, sem.name AS semester_name, s.created_at
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE s.is_active = 1
         ORDER BY s.id DESC`
      )
      .all() as Array<{
        id: number;
        usn: string;
        name: string;
        department: string;
        section: string;
        semester_number: number;
        semester_name: string;
        created_at: string;
      }>;

    const supportStudents: Array<{
      id: number;
      usn: string;
      name: string;
      department: string;
      semester_name: string;
      overallPercentage: number;
      averageAttendance: number;
      failedSubjects: number;
      reasons: string[];
    }> = [];

    for (const st of activeStudents) {
      const summary = getStudentAcademicSummary(db, st.id);
      if (summary.requiresSupport) {
        const reasons: string[] = [];
        if (summary.overallPercentage > 0 && summary.overallPercentage < 55) {
          reasons.push(`Low avg (${summary.overallPercentage}%)`);
        }
        if (summary.failedSubjects > 0) {
          reasons.push(`${summary.failedSubjects} failed subject${summary.failedSubjects > 1 ? 's' : ''}`);
        }
        if (summary.averageAttendance > 0 && summary.averageAttendance < 75) {
          reasons.push(`Low attendance (${summary.averageAttendance}%)`);
        }
        supportStudents.push({
          id: st.id,
          usn: st.usn,
          name: st.name,
          department: st.department,
          semester_name: st.semester_name,
          overallPercentage: summary.overallPercentage,
          averageAttendance: summary.averageAttendance,
          failedSubjects: summary.failedSubjects,
          reasons,
        });
      }
    }

    const subjectPerformance = db
      .prepare(
        `SELECT sub.code, sub.name, sem.semester_number,
                ROUND(AVG(m.percentage), 2) AS avg_percentage,
                COUNT(m.id) AS student_count
         FROM subjects sub
         JOIN semesters sem ON sem.id = sub.semester_id
         JOIN marks m ON m.subject_id = sub.id
         GROUP BY sub.id
         ORDER BY sem.semester_number ASC, sub.code ASC`
      )
      .all();

    const semesterTrend = db
      .prepare(
        `SELECT sem.semester_number, sem.name AS semester_name,
                ROUND(AVG(m.percentage), 2) AS avg_percentage,
                COUNT(DISTINCT m.student_id) AS students_evaluated
         FROM semesters sem
         JOIN marks m ON m.semester_id = sem.id
         GROUP BY sem.id
         ORDER BY sem.semester_number ASC`
      )
      .all();

    const passFailCounts = db
      .prepare(
        `SELECT
           SUM(CASE WHEN result_status = 'Pass' THEN 1 ELSE 0 END) AS pass_count,
           SUM(CASE WHEN result_status = 'Fail' THEN 1 ELSE 0 END) AS fail_count
         FROM marks`
      )
      .get() as { pass_count: number | null; fail_count: number | null };

    const attendanceBuckets = db
      .prepare(
        `SELECT
           SUM(CASE WHEN percentage >= 85 THEN 1 ELSE 0 END) AS good_count,
           SUM(CASE WHEN percentage >= 75 AND percentage < 85 THEN 1 ELSE 0 END) AS satisfactory_count,
           SUM(CASE WHEN percentage < 75 THEN 1 ELSE 0 END) AS low_count
         FROM attendance`
      )
      .get() as {
        good_count: number | null;
        satisfactory_count: number | null;
        low_count: number | null;
      };

    const recentlyAddedStudents = activeStudents.slice(0, 5);

    res.json({
      summary: {
        totalStudents,
        totalSubjects,
        totalAssignments,
        averagePerformance,
        averageAttendance,
        studentsRequiringSupport: supportStudents.length,
      },
      subjectPerformance,
      semesterTrend,
      passFailStats: {
        pass: passFailCounts.pass_count ?? 0,
        fail: passFailCounts.fail_count ?? 0,
      },
      attendanceAnalysis: {
        good: attendanceBuckets.good_count ?? 0,
        satisfactory: attendanceBuckets.satisfactory_count ?? 0,
        low: attendanceBuckets.low_count ?? 0,
      },
      recentlyAddedStudents,
      supportStudents,
    });
  });

  // STUDENT MANAGEMENT
  router.get('/students', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const semesterId = req.query.semester_id ? Number(req.query.semester_id) : null;
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';

    let sql = `
      SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id,
             s.section, s.is_active, s.created_at,
             CASE WHEN s.password_hash IS NOT NULL THEN 1 ELSE 0 END AS is_activated,
             sem.semester_number, sem.name AS semester_name
      FROM students s
      JOIN semesters sem ON sem.id = s.semester_id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [];

    if (search) {
      sql += ` AND (LOWER(s.name) LIKE LOWER(?) OR LOWER(s.usn) LIKE LOWER(?) OR LOWER(s.email) LIKE LOWER(?))`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (semesterId && !Number.isNaN(semesterId)) {
      sql += ` AND s.semester_id = ?`;
      params.push(semesterId);
    }
    if (department) {
      sql += ` AND s.department = ?`;
      params.push(department);
    }

    sql += ` ORDER BY s.usn ASC`;

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    const enriched = rows.map((row) => {
      const summary = getStudentAcademicSummary(db, Number(row.id));
      return {
        ...row,
        overallPercentage: summary.overallPercentage,
        averageAttendance: summary.averageAttendance,
        academicStatus: summary.academicStatus,
        requiresSupport: summary.requiresSupport,
      };
    });

    res.json(enriched);
  });

  router.get('/students/:id', (req, res) => {
    const studentId = Number(req.params.id);
    if (Number.isNaN(studentId)) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }

    const student = db
      .prepare(
        `SELECT s.id, s.usn, s.name, s.email, s.phone, s.department, s.semester_id,
                s.section, s.is_active, s.created_at,
                CASE WHEN s.password_hash IS NOT NULL THEN 1 ELSE 0 END AS is_activated,
                sem.semester_number, sem.name AS semester_name
         FROM students s
         JOIN semesters sem ON sem.id = s.semester_id
         WHERE s.id = ?`
      )
      .get(studentId);

    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const marks = db
      .prepare(
        `SELECT m.*, sub.code AS subject_code, sub.name AS subject_name, sub.max_marks, sub.credits,
                sem.semester_number, sem.name AS semester_name
         FROM marks m
         JOIN subjects sub ON sub.id = m.subject_id
         JOIN semesters sem ON sem.id = m.semester_id
         WHERE m.student_id = ?
         ORDER BY sem.semester_number ASC, sub.code ASC`
      )
      .all(studentId);

    const attendance = db
      .prepare(
        `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name, sem.name AS semester_name
         FROM attendance a
         JOIN subjects sub ON sub.id = a.subject_id
         JOIN semesters sem ON sem.id = a.semester_id
         WHERE a.student_id = ?
         ORDER BY sub.code ASC`
      )
      .all(studentId);

    const summary = getStudentAcademicSummary(db, studentId);
    res.json({ student, marks, attendance, summary });
  });

  router.post('/students', (req, res) => {
    const { usn, name, email, phone, department, semester_id, section, password, is_active } =
      req.body as {
        usn?: string;
        name?: string;
        email?: string;
        phone?: string;
        department?: string;
        semester_id?: number;
        section?: string;
        password?: string;
        is_active?: number;
      };

    if (!usn?.trim() || !name?.trim() || !email?.trim() || !phone?.trim() || !department?.trim() || !semester_id) {
      res.status(400).json({ error: 'USN, name, email, phone, department, and semester are required.' });
      return;
    }

    if (password && password.length < 6) {
      res.status(400).json({ error: 'Initial password must be at least 6 characters.' });
      return;
    }

    const cleanUsn = usn.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    const dup = db
      .prepare('SELECT id FROM students WHERE LOWER(usn) = LOWER(?) OR LOWER(email) = LOWER(?)')
      .get(cleanUsn, cleanEmail);
    if (dup) {
      res.status(409).json({ error: 'A student with this USN or email already exists.' });
      return;
    }

    const pwdHash = password ? hashPassword(password) : null;

    const info = db
      .prepare(
        `INSERT INTO students (usn, name, email, phone, department, semester_id, section, password_hash, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanUsn,
        name.trim(),
        cleanEmail,
        phone.trim(),
        department.trim().toUpperCase(),
        Number(semester_id),
        (section || 'A').trim().toUpperCase(),
        pwdHash,
        is_active === 0 ? 0 : 1
      );

    res.status(201).json({ id: info.lastInsertRowid, usn: cleanUsn });
  });

  router.put('/students/:id', (req, res) => {
    const studentId = Number(req.params.id);
    if (Number.isNaN(studentId)) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId);
    if (!existing) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const { usn, name, email, phone, department, semester_id, section, is_active, password } =
      req.body as {
        usn?: string;
        name?: string;
        email?: string;
        phone?: string;
        department?: string;
        semester_id?: number;
        section?: string;
        is_active?: number;
        password?: string;
      };

    if (!usn?.trim() || !name?.trim() || !email?.trim() || !phone?.trim() || !department?.trim() || !semester_id) {
      res.status(400).json({ error: 'All student details are required.' });
      return;
    }

    const cleanUsn = usn.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    const conflict = db
      .prepare(
        'SELECT id FROM students WHERE (LOWER(usn) = LOWER(?) OR LOWER(email) = LOWER(?)) AND id != ?'
      )
      .get(cleanUsn, cleanEmail, studentId);
    if (conflict) {
      res.status(409).json({ error: 'Another student already uses this USN or email.' });
      return;
    }

    if (password && password.trim()) {
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      const pwdHash = hashPassword(password);
      db.prepare(
        `UPDATE students
         SET usn = ?, name = ?, email = ?, phone = ?, department = ?, semester_id = ?,
             section = ?, is_active = ?, password_hash = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        cleanUsn,
        name.trim(),
        cleanEmail,
        phone.trim(),
        department.trim().toUpperCase(),
        Number(semester_id),
        (section || 'A').trim().toUpperCase(),
        is_active === 0 ? 0 : 1,
        pwdHash,
        studentId
      );
      revokeAllUserSessions(db, 'student', studentId);
    } else {
      db.prepare(
        `UPDATE students
         SET usn = ?, name = ?, email = ?, phone = ?, department = ?, semester_id = ?,
             section = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        cleanUsn,
        name.trim(),
        cleanEmail,
        phone.trim(),
        department.trim().toUpperCase(),
        Number(semester_id),
        (section || 'A').trim().toUpperCase(),
        is_active === 0 ? 0 : 1,
        studentId
      );
      if (is_active === 0) {
        revokeAllUserSessions(db, 'student', studentId);
      }
    }

    res.json({ ok: true });
  });

  router.post('/students/:id/reset-password', (req, res) => {
    const studentId = Number(req.params.id);
    const { newPassword } = req.body as { newPassword?: string };
    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const student = db
      .prepare('SELECT id, usn FROM students WHERE id = ?')
      .get(studentId) as { id: number; usn: string } | undefined;
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const hashed = hashPassword(newPassword);
    db.prepare(
      `UPDATE students SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(hashed, studentId);
    db.prepare(
      `UPDATE password_reset_requests SET status = 'Resolved', resolved_at = datetime('now')
       WHERE LOWER(usn) = LOWER(?) AND status = 'Pending'`
    ).run(student.usn);
    revokeAllUserSessions(db, 'student', studentId);

    res.json({ ok: true });
  });

  router.delete('/students/:id', (req, res) => {
    const studentId = Number(req.params.id);
    if (Number.isNaN(studentId)) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }

    const result = db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    revokeAllUserSessions(db, 'student', studentId);
    res.json({ ok: true });
  });

  // SUBJECT MANAGEMENT
  router.get('/subjects', (req, res) => {
    const semesterId = req.query.semester_id ? Number(req.query.semester_id) : null;
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';

    let sql = `
      SELECT sub.*, sem.semester_number, sem.name AS semester_name
      FROM subjects sub
      JOIN semesters sem ON sem.id = sub.semester_id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [];

    if (semesterId && !Number.isNaN(semesterId)) {
      sql += ` AND sub.semester_id = ?`;
      params.push(semesterId);
    }
    if (department) {
      sql += ` AND sub.department = ?`;
      params.push(department);
    }

    sql += ` ORDER BY sem.semester_number ASC, sub.code ASC`;
    const subjects = db.prepare(sql).all(...params);
    res.json(subjects);
  });

  router.post('/subjects', (req, res) => {
    const {
      code,
      name,
      semester_id,
      department,
      internal_max,
      exam_max,
      assignment_max,
      max_marks,
      credits,
    } = req.body as {
      code?: string;
      name?: string;
      semester_id?: number;
      department?: string;
      internal_max?: number;
      exam_max?: number;
      assignment_max?: number;
      max_marks?: number;
      credits?: number;
    };

    if (!code?.trim() || !name?.trim() || !semester_id) {
      res.status(400).json({ error: 'Subject code, name, and semester are required.' });
      return;
    }

    const cleanCode = code.trim().toUpperCase();
    const dup = db.prepare('SELECT id FROM subjects WHERE LOWER(code) = LOWER(?)').get(cleanCode);
    if (dup) {
      res.status(409).json({ error: 'A subject with this code already exists.' });
      return;
    }

    const iMax = Number(internal_max ?? 30);
    const eMax = Number(exam_max ?? 50);
    const aMax = Number(assignment_max ?? 20);
    const totalMax = Number(max_marks ?? iMax + eMax + aMax);

    const info = db
      .prepare(
        `INSERT INTO subjects (code, name, semester_id, department, internal_max, exam_max, assignment_max, max_marks, credits)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanCode,
        name.trim(),
        Number(semester_id),
        (department || 'CSE').trim().toUpperCase(),
        iMax,
        eMax,
        aMax,
        totalMax,
        Number(credits ?? 4)
      );

    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/subjects/:id', (req, res) => {
    const subjectId = Number(req.params.id);
    const {
      code,
      name,
      semester_id,
      department,
      internal_max,
      exam_max,
      assignment_max,
      max_marks,
      credits,
    } = req.body as {
      code?: string;
      name?: string;
      semester_id?: number;
      department?: string;
      internal_max?: number;
      exam_max?: number;
      assignment_max?: number;
      max_marks?: number;
      credits?: number;
    };

    if (!code?.trim() || !name?.trim() || !semester_id) {
      res.status(400).json({ error: 'Subject code, name, and semester are required.' });
      return;
    }

    const cleanCode = code.trim().toUpperCase();
    const conflict = db
      .prepare('SELECT id FROM subjects WHERE LOWER(code) = LOWER(?) AND id != ?')
      .get(cleanCode, subjectId);
    if (conflict) {
      res.status(409).json({ error: 'Another subject uses this subject code.' });
      return;
    }

    const iMax = Number(internal_max ?? 30);
    const eMax = Number(exam_max ?? 50);
    const aMax = Number(assignment_max ?? 20);
    const totalMax = Number(max_marks ?? iMax + eMax + aMax);

    const resUpdate = db
      .prepare(
        `UPDATE subjects
         SET code = ?, name = ?, semester_id = ?, department = ?, internal_max = ?, exam_max = ?, assignment_max = ?, max_marks = ?, credits = ?
         WHERE id = ?`
      )
      .run(
        cleanCode,
        name.trim(),
        Number(semester_id),
        (department || 'CSE').trim().toUpperCase(),
        iMax,
        eMax,
        aMax,
        totalMax,
        Number(credits ?? 4),
        subjectId
      );

    if (resUpdate.changes === 0) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    res.json({ ok: true });
  });

  router.delete('/subjects/:id', (req, res) => {
    const subjectId = Number(req.params.id);
    const result = db.prepare('DELETE FROM subjects WHERE id = ?').run(subjectId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // MARKS MANAGEMENT
  router.get('/marks', (req, res) => {
    const semesterId = req.query.semester_id ? Number(req.query.semester_id) : null;
    const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null;
    const studentId = req.query.student_id ? Number(req.query.student_id) : null;

    let sql = `
      SELECT m.*, st.usn, st.name AS student_name, st.department, st.section,
             sub.code AS subject_code, sub.name AS subject_name, sub.max_marks,
             sub.internal_max, sub.exam_max, sub.assignment_max,
             sem.semester_number, sem.name AS semester_name
      FROM marks m
      JOIN students st ON st.id = m.student_id
      JOIN subjects sub ON sub.id = m.subject_id
      JOIN semesters sem ON sem.id = m.semester_id
      WHERE 1 = 1
    `;
    const params: number[] = [];
    if (semesterId && !Number.isNaN(semesterId)) {
      sql += ` AND m.semester_id = ?`;
      params.push(semesterId);
    }
    if (subjectId && !Number.isNaN(subjectId)) {
      sql += ` AND m.subject_id = ?`;
      params.push(subjectId);
    }
    if (studentId && !Number.isNaN(studentId)) {
      sql += ` AND m.student_id = ?`;
      params.push(studentId);
    }

    sql += ` ORDER BY sem.semester_number ASC, sub.code ASC, st.usn ASC`;
    const rows = db.prepare(sql).all(...params);
    res.json(rows);
  });

  router.post('/marks', (req, res) => {
    const { student_id, subject_id, internal_marks, exam_marks, assignment_marks } =
      req.body as {
        student_id?: number;
        subject_id?: number;
        internal_marks?: number;
        exam_marks?: number;
        assignment_marks?: number;
      };

    if (!student_id || !subject_id) {
      res.status(400).json({ error: 'Student and subject are required.' });
      return;
    }

    const subject = db
      .prepare(
        'SELECT id, semester_id, internal_max, exam_max, assignment_max, max_marks FROM subjects WHERE id = ?'
      )
      .get(Number(subject_id)) as
      | {
          id: number;
          semester_id: number;
          internal_max: number;
          exam_max: number;
          assignment_max: number;
          max_marks: number;
        }
      | undefined;

    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    const iMarks = Number(internal_marks ?? 0);
    const eMarks = Number(exam_marks ?? 0);
    const aMarks = Number(assignment_marks ?? 0);

    if (
      iMarks < 0 ||
      iMarks > subject.internal_max ||
      eMarks < 0 ||
      eMarks > subject.exam_max ||
      aMarks < 0 ||
      aMarks > subject.assignment_max
    ) {
      res.status(400).json({
        error: `Marks out of range. Allowed: Internal (0–${subject.internal_max}), Exam (0–${subject.exam_max}), Assignment (0–${subject.assignment_max}).`,
      });
      return;
    }

    const calc = calculateMarksMetrics(iMarks, eMarks, aMarks, subject.max_marks);

    db.prepare(
      `INSERT INTO marks (student_id, subject_id, semester_id, internal_marks, exam_marks, assignment_marks, total_marks, percentage, grade, result_status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(student_id, subject_id) DO UPDATE SET
         semester_id = excluded.semester_id,
         internal_marks = excluded.internal_marks,
         exam_marks = excluded.exam_marks,
         assignment_marks = excluded.assignment_marks,
         total_marks = excluded.total_marks,
         percentage = excluded.percentage,
         grade = excluded.grade,
         result_status = excluded.result_status,
         updated_at = datetime('now')`
    ).run(
      Number(student_id),
      subject.id,
      subject.semester_id,
      iMarks,
      eMarks,
      aMarks,
      calc.total_marks,
      calc.percentage,
      calc.grade,
      calc.result_status
    );

    res.json({ ok: true, ...calc });
  });

  router.post('/marks/bulk', (req, res) => {
    const { rows } = req.body as {
      rows?: Array<{
        usn?: string;
        subject_code?: string;
        internal_marks?: number;
        exam_marks?: number;
        assignment_marks?: number;
      }>;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'No mark rows provided for import.' });
      return;
    }

    const findStudent = db.prepare('SELECT id FROM students WHERE LOWER(usn) = LOWER(?)');
    const findSubject = db.prepare(
      'SELECT id, semester_id, internal_max, exam_max, assignment_max, max_marks FROM subjects WHERE LOWER(code) = LOWER(?)'
    );
    const upsertMark = db.prepare(
      `INSERT INTO marks (student_id, subject_id, semester_id, internal_marks, exam_marks, assignment_marks, total_marks, percentage, grade, result_status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(student_id, subject_id) DO UPDATE SET
         semester_id = excluded.semester_id,
         internal_marks = excluded.internal_marks,
         exam_marks = excluded.exam_marks,
         assignment_marks = excluded.assignment_marks,
         total_marks = excluded.total_marks,
         percentage = excluded.percentage,
         grade = excluded.grade,
         result_status = excluded.result_status,
         updated_at = datetime('now')`
    );

    let imported = 0;
    const errors: string[] = [];

    const tx = db.transaction(() => {
      rows.forEach((row, idx) => {
        const lineNum = idx + 1;
        const usn = String(row.usn || '').trim();
        const code = String(row.subject_code || '').trim();
        if (!usn || !code) {
          errors.push(`Row ${lineNum}: Missing USN or Subject Code.`);
          return;
        }
        const st = findStudent.get(usn) as { id: number } | undefined;
        if (!st) {
          errors.push(`Row ${lineNum}: Student USN "${usn}" not found.`);
          return;
        }
        const sub = findSubject.get(code) as
          | {
              id: number;
              semester_id: number;
              internal_max: number;
              exam_max: number;
              assignment_max: number;
              max_marks: number;
            }
          | undefined;
        if (!sub) {
          errors.push(`Row ${lineNum}: Subject code "${code}" not found.`);
          return;
        }
        const iM = Number(row.internal_marks ?? 0);
        const eM = Number(row.exam_marks ?? 0);
        const aM = Number(row.assignment_marks ?? 0);
        if (
          Number.isNaN(iM) ||
          Number.isNaN(eM) ||
          Number.isNaN(aM) ||
          iM < 0 ||
          iM > sub.internal_max ||
          eM < 0 ||
          eM > sub.exam_max ||
          aM < 0 ||
          aM > sub.assignment_max
        ) {
          errors.push(`Row ${lineNum} (${usn} / ${code}): Marks out of subject limits.`);
          return;
        }
        const calc = calculateMarksMetrics(iM, eM, aM, sub.max_marks);
        upsertMark.run(
          st.id,
          sub.id,
          sub.semester_id,
          iM,
          eM,
          aM,
          calc.total_marks,
          calc.percentage,
          calc.grade,
          calc.result_status
        );
        imported++;
      });
    });

    tx();
    res.json({ imported, errors });
  });

  // ATTENDANCE MANAGEMENT
  router.get('/attendance', (req, res) => {
    const semesterId = req.query.semester_id ? Number(req.query.semester_id) : null;
    const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null;
    const lowOnly = req.query.low_only === 'true';

    let sql = `
      SELECT a.*, st.usn, st.name AS student_name, st.department, st.section,
             sub.code AS subject_code, sub.name AS subject_name,
             sem.semester_number, sem.name AS semester_name
      FROM attendance a
      JOIN students st ON st.id = a.student_id
      JOIN subjects sub ON sub.id = a.subject_id
      JOIN semesters sem ON sem.id = a.semester_id
      WHERE 1 = 1
    `;
    const params: number[] = [];

    if (semesterId && !Number.isNaN(semesterId)) {
      sql += ` AND a.semester_id = ?`;
      params.push(semesterId);
    }
    if (subjectId && !Number.isNaN(subjectId)) {
      sql += ` AND a.subject_id = ?`;
      params.push(subjectId);
    }
    if (lowOnly) {
      sql += ` AND a.percentage < 75`;
    }

    sql += ` ORDER BY a.percentage ASC, st.usn ASC`;
    res.json(db.prepare(sql).all(...params));
  });

  router.post('/attendance', (req, res) => {
    const { student_id, subject_id, total_classes, classes_attended } = req.body as {
      student_id?: number;
      subject_id?: number;
      total_classes?: number;
      classes_attended?: number;
    };

    if (!student_id || !subject_id || total_classes === undefined || classes_attended === undefined) {
      res.status(400).json({ error: 'Student, subject, total classes, and classes attended are required.' });
      return;
    }

    const total = Number(total_classes);
    const attended = Number(classes_attended);
    if (total <= 0 || attended < 0 || attended > total) {
      res.status(400).json({
        error: 'Total classes must be positive and classes attended cannot exceed total classes.',
      });
      return;
    }

    const subject = db
      .prepare('SELECT id, semester_id FROM subjects WHERE id = ?')
      .get(Number(subject_id)) as { id: number; semester_id: number } | undefined;
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    const calc = calculateAttendanceMetrics(total, attended);

    db.prepare(
      `INSERT INTO attendance (student_id, subject_id, semester_id, total_classes, classes_attended, percentage, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(student_id, subject_id) DO UPDATE SET
         semester_id = excluded.semester_id,
         total_classes = excluded.total_classes,
         classes_attended = excluded.classes_attended,
         percentage = excluded.percentage,
         status = excluded.status,
         updated_at = datetime('now')`
    ).run(Number(student_id), subject.id, subject.semester_id, total, attended, calc.percentage, calc.status);

    res.json({ ok: true, ...calc });
  });

  // ASSIGNMENT MANAGEMENT
  router.get('/assignments', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name, sub.department,
                sem.semester_number, sem.name AS semester_name,
                (SELECT COUNT(*) FROM students st WHERE st.semester_id = a.semester_id AND st.department = sub.department AND st.is_active = 1) AS eligible_students,
                (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.status IN ('Submitted', 'Evaluated')) AS submitted_count,
                (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.status = 'Evaluated') AS evaluated_count
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         JOIN semesters sem ON sem.id = a.semester_id
         ORDER BY a.deadline ASC`
      )
      .all();
    res.json(rows);
  });

  router.post('/assignments', (req, res) => {
    const { title, description, subject_id, max_score, deadline, allow_submission } =
      req.body as {
        title?: string;
        description?: string;
        subject_id?: number;
        max_score?: number;
        deadline?: string;
        allow_submission?: boolean;
      };

    if (!title?.trim() || !description?.trim() || !subject_id || !deadline) {
      res.status(400).json({ error: 'Title, description, subject, and deadline are required.' });
      return;
    }

    const subject = db
      .prepare('SELECT id, semester_id FROM subjects WHERE id = ?')
      .get(Number(subject_id)) as { id: number; semester_id: number } | undefined;
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO assignments (title, description, subject_id, semester_id, max_score, deadline, allow_submission)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title.trim(),
        description.trim(),
        subject.id,
        subject.semester_id,
        Number(max_score ?? 20),
        deadline,
        allow_submission === false ? 0 : 1
      );

    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/assignments/:id', (req, res) => {
    const id = Number(req.params.id);
    const { title, description, subject_id, max_score, deadline, allow_submission } =
      req.body as {
        title?: string;
        description?: string;
        subject_id?: number;
        max_score?: number;
        deadline?: string;
        allow_submission?: boolean;
      };

    if (!title?.trim() || !description?.trim() || !subject_id || !deadline) {
      res.status(400).json({ error: 'Title, description, subject, and deadline are required.' });
      return;
    }

    const subject = db
      .prepare('SELECT id, semester_id FROM subjects WHERE id = ?')
      .get(Number(subject_id)) as { id: number; semester_id: number } | undefined;
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    const resUpdate = db
      .prepare(
        `UPDATE assignments
         SET title = ?, description = ?, subject_id = ?, semester_id = ?, max_score = ?, deadline = ?, allow_submission = ?
         WHERE id = ?`
      )
      .run(
        title.trim(),
        description.trim(),
        subject.id,
        subject.semester_id,
        Number(max_score ?? 20),
        deadline,
        allow_submission === false ? 0 : 1,
        id
      );

    if (resUpdate.changes === 0) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/assignments/:id', (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM assignments WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/assignments/:id/submissions', (req, res) => {
    const assignmentId = Number(req.params.id);
    const assignment = db
      .prepare(
        `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name, sub.department
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         WHERE a.id = ?`
      )
      .get(assignmentId) as
      | { id: number; semester_id: number; department: string; max_score: number }
      | undefined;

    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    const submissions = db
      .prepare(
        `SELECT st.id AS student_id, st.usn, st.name AS student_name, st.section,
                subm.id AS submission_id, subm.submission_text, subm.file_name,
                COALESCE(subm.status, 'Pending') AS status,
                subm.score, subm.feedback, subm.submitted_at, subm.graded_at
         FROM students st
         LEFT JOIN assignment_submissions subm
           ON subm.student_id = st.id AND subm.assignment_id = ?
         WHERE st.semester_id = ? AND st.department = ? AND st.is_active = 1
         ORDER BY st.usn ASC`
      )
      .all(assignmentId, assignment.semester_id, assignment.department);

    res.json({ assignment, submissions });
  });

  router.post('/assignments/:id/grade', (req, res) => {
    const assignmentId = Number(req.params.id);
    const { student_id, score, feedback } = req.body as {
      student_id?: number;
      score?: number;
      feedback?: string;
    };

    if (!student_id || score === undefined) {
      res.status(400).json({ error: 'Student ID and score are required.' });
      return;
    }

    const assignment = db
      .prepare('SELECT id, max_score FROM assignments WHERE id = ?')
      .get(assignmentId) as { id: number; max_score: number } | undefined;
    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }

    const numericScore = Number(score);
    if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > assignment.max_score) {
      res.status(400).json({
        error: `Score must be between 0 and ${assignment.max_score}.`,
      });
      return;
    }

    db.prepare(
      `INSERT INTO assignment_submissions (assignment_id, student_id, status, score, feedback, graded_at)
       VALUES (?, ?, 'Evaluated', ?, ?, datetime('now'))
       ON CONFLICT(assignment_id, student_id) DO UPDATE SET
         status = 'Evaluated',
         score = excluded.score,
         feedback = excluded.feedback,
         graded_at = datetime('now')`
    ).run(assignmentId, Number(student_id), numericScore, feedback?.trim() || null);

    res.json({ ok: true });
  });

  // PERFORMANCE ANALYSIS
  router.get('/analytics', (req, res) => {
    const semesterId = req.query.semester_id ? Number(req.query.semester_id) : null;
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';

    let markFilter = 'WHERE 1 = 1';
    const params: Array<string | number> = [];
    if (semesterId && !Number.isNaN(semesterId)) {
      markFilter += ' AND m.semester_id = ?';
      params.push(semesterId);
    }
    if (department) {
      markFilter += ' AND st.department = ?';
      params.push(department);
    }

    const aggregateStats = db
      .prepare(
        `SELECT COUNT(m.id) AS total_records,
                ROUND(AVG(m.percentage), 2) AS avg_percentage,
                MAX(m.percentage) AS highest_percentage,
                MIN(m.percentage) AS lowest_percentage,
                ROUND(100.0 * SUM(CASE WHEN m.result_status = 'Pass' THEN 1 ELSE 0 END) / NULLIF(COUNT(m.id), 0), 2) AS pass_percentage
         FROM marks m
         JOIN students st ON st.id = m.student_id
         ${markFilter}`
      )
      .get(...params);

    const subjectBreakdown = db
      .prepare(
        `SELECT sub.id, sub.code, sub.name, sem.semester_number,
                ROUND(AVG(m.percentage), 2) AS avg_percentage,
                MAX(m.percentage) AS highest_percentage,
                MIN(m.percentage) AS lowest_percentage,
                ROUND(100.0 * SUM(CASE WHEN m.result_status = 'Pass' THEN 1 ELSE 0 END) / NULLIF(COUNT(m.id), 0), 2) AS pass_percentage,
                COUNT(m.id) AS evaluated_count
         FROM marks m
         JOIN subjects sub ON sub.id = m.subject_id
         JOIN semesters sem ON sem.id = m.semester_id
         JOIN students st ON st.id = m.student_id
         ${markFilter}
         GROUP BY sub.id
         ORDER BY sem.semester_number ASC, sub.code ASC`
      )
      .all(...params);

    const semesterBreakdown = db
      .prepare(
        `SELECT sem.id, sem.semester_number, sem.name AS semester_name,
                ROUND(AVG(m.percentage), 2) AS avg_percentage,
                MAX(m.percentage) AS highest_percentage,
                MIN(m.percentage) AS lowest_percentage,
                ROUND(100.0 * SUM(CASE WHEN m.result_status = 'Pass' THEN 1 ELSE 0 END) / NULLIF(COUNT(m.id), 0), 2) AS pass_percentage
         FROM marks m
         JOIN semesters sem ON sem.id = m.semester_id
         JOIN students st ON st.id = m.student_id
         ${department ? 'WHERE st.department = ?' : ''}
         GROUP BY sem.id
         ORDER BY sem.semester_number ASC`
      )
      .all(...(department ? [department] : []));

    const studentRankings = db
      .prepare(
        `SELECT st.id, st.usn, st.name, st.department, st.section, sem.name AS semester_name,
                ROUND(AVG(m.percentage), 2) AS avg_percentage,
                SUM(CASE WHEN m.result_status = 'Fail' THEN 1 ELSE 0 END) AS failed_count
         FROM students st
         JOIN semesters sem ON sem.id = st.semester_id
         JOIN marks m ON m.student_id = st.id AND m.semester_id = st.semester_id
         WHERE st.is_active = 1
         ${semesterId && !Number.isNaN(semesterId) ? 'AND st.semester_id = ?' : ''}
         ${department ? 'AND st.department = ?' : ''}
         GROUP BY st.id
         ORDER BY avg_percentage DESC`
      )
      .all(
        ...[
          ...(semesterId && !Number.isNaN(semesterId) ? [semesterId] : []),
          ...(department ? [department] : []),
        ]
      );

    res.json({
      aggregateStats,
      subjectBreakdown,
      semesterBreakdown,
      studentRankings,
    });
  });

  // REPORTS
  router.get('/reports/history', (_req, res) => {
    const history = db
      .prepare(
        `SELECT pr.*, st.usn, st.name AS student_name, sem.name AS semester_name, sub.code AS subject_code
         FROM performance_reports pr
         LEFT JOIN students st ON st.id = pr.student_id
         LEFT JOIN semesters sem ON sem.id = pr.semester_id
         LEFT JOIN subjects sub ON sub.id = pr.subject_id
         ORDER BY pr.created_at DESC
         LIMIT 25`
      )
      .all();
    res.json(history);
  });

  router.post('/reports/log', (req: AuthenticatedRequest, res) => {
    const { report_type, student_id, semester_id, subject_id, title, summary } =
      req.body as {
        report_type?: string;
        student_id?: number;
        semester_id?: number;
        subject_id?: number;
        title?: string;
        summary?: Record<string, unknown>;
      };

    if (!report_type || !title) {
      res.status(400).json({ error: 'Report type and title are required.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO performance_reports (report_type, student_id, semester_id, subject_id, generated_by_role, generated_by_id, title, summary_json)
         VALUES (?, ?, ?, ?, 'admin', ?, ?, ?)`
      )
      .run(
        report_type,
        student_id ? Number(student_id) : null,
        semester_id ? Number(semester_id) : null,
        subject_id ? Number(subject_id) : null,
        req.auth!.userId,
        title,
        JSON.stringify(summary || {})
      );

    res.status(201).json({ id: info.lastInsertRowid });
  });

  // ADMIN PROFILE & SETTINGS
  router.get('/profile', (req: AuthenticatedRequest, res) => {
    const admin = db
      .prepare(
        `SELECT id, name, username, email, department, designation, phone, created_at, updated_at
         FROM admin WHERE id = ?`
      )
      .get(req.auth!.userId);
    res.json(admin);
  });

  router.put('/profile', (req: AuthenticatedRequest, res) => {
    const { name, email, department, designation, phone } = req.body as {
      name?: string;
      email?: string;
      department?: string;
      designation?: string;
      phone?: string;
    };

    if (!name?.trim() || !email?.trim()) {
      res.status(400).json({ error: 'Name and email are required.' });
      return;
    }

    db.prepare(
      `UPDATE admin
       SET name = ?, email = ?, department = ?, designation = ?, phone = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      name.trim(),
      email.trim().toLowerCase(),
      department?.trim() || 'Academic Administration',
      designation?.trim() || 'Controller of Examinations',
      phone?.trim() || '',
      req.auth!.userId
    );

    res.json({ ok: true });
  });

  router.post('/change-password', (req: AuthenticatedRequest, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      res.status(400).json({
        error:
          'Admin passcode is currently overridden by the ADMIN_PASSCODE environment variable. Update it in Secrets settings.',
      });
      return;
    }

    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!currentPassword || !newPassword || newPassword.length < 8) {
      res.status(400).json({
        error: 'Current password and a new password (min 8 characters) are required.',
      });
      return;
    }

    const admin = db
      .prepare('SELECT id, password_hash FROM admin WHERE id = ?')
      .get(req.auth!.userId) as { id: number; password_hash: string | null } | undefined;

    if (!admin || !admin.password_hash || !verifyPassword(currentPassword, admin.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    db.prepare(`UPDATE admin SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      newHash,
      admin.id
    );
    res.json({ ok: true });
  });

  router.get('/reset-requests', (_req, res) => {
    const requests = db
      .prepare(
        `SELECT prr.*, s.id AS student_id, s.name AS student_name
         FROM password_reset_requests prr
         LEFT JOIN students s ON LOWER(s.usn) = LOWER(prr.usn)
         ORDER BY prr.requested_at DESC
         LIMIT 20`
      )
      .all();
    res.json(requests);
  });

  return router;
}
