import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { calculateAttendanceMetrics, calculateMarksMetrics } from './calculations.ts';

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;

  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'spas.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schemaPath = path.resolve(process.cwd(), 'database', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);

  seedDatabaseIfEmpty(db);

  dbInstance = db;
  return db;
}

function seedDatabaseIfEmpty(db: Database.Database): void {
  const semCount = (db.prepare('SELECT COUNT(*) AS cnt FROM semesters').get() as { cnt: number }).cnt;
  if (semCount > 0) return;

  const seedTx = db.transaction(() => {
    const insertSem = db.prepare(
      `INSERT INTO semesters (semester_number, name, academic_year, is_active) VALUES (?, ?, ?, 1)`
    );
    for (let s = 1; s <= 8; s++) {
      insertSem.run(s, `Semester ${s}`, '2025-2026');
    }

    const semRows = db.prepare('SELECT id, semester_number FROM semesters').all() as Array<{
      id: number;
      semester_number: number;
    }>;
    const semByNum = new Map<number, number>(semRows.map((r) => [r.semester_number, r.id]));

    db.prepare(
      `INSERT INTO admin (name, username, email, department, designation, phone, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, NULL)`
    ).run(
      'Dr. Rajesh Nair',
      'admin',
      'admin@spas.edu',
      'Computer Science & Engineering',
      'Academic Controller',
      '+91 98450 11220'
    );

    const subjectDefs = [
      // Sem 3
      { code: 'BCS301', name: 'Data Structures & Applications', sem: 3, dept: 'CSE', credits: 4 },
      { code: 'BCS302', name: 'Digital Design & Computer Organization', sem: 3, dept: 'CSE', credits: 4 },
      { code: 'BCS303', name: 'Operating Systems', sem: 3, dept: 'CSE', credits: 3 },
      // Sem 4
      { code: 'BCS401', name: 'Analysis & Design of Algorithms', sem: 4, dept: 'CSE', credits: 4 },
      { code: 'BCS402', name: 'Microcontrollers & Embedded Systems', sem: 4, dept: 'CSE', credits: 3 },
      { code: 'BCS403', name: 'Database Management Systems', sem: 4, dept: 'CSE', credits: 4 },
      // Sem 5 CSE
      { code: 'BCS501', name: 'Software Engineering & Project Mgmt', sem: 5, dept: 'CSE', credits: 4 },
      { code: 'BCS502', name: 'Computer Networks', sem: 5, dept: 'CSE', credits: 4 },
      { code: 'BCS503', name: 'Theory of Computation', sem: 5, dept: 'CSE', credits: 3 },
      { code: 'BCS504', name: 'Web Technology & Applications', sem: 5, dept: 'CSE', credits: 3 },
      // Sem 5 ISE
      { code: 'BIS501', name: 'Information Systems Architecture', sem: 5, dept: 'ISE', credits: 4 },
      { code: 'BIS502', name: 'Cloud Computing Fundamentals', sem: 5, dept: 'ISE', credits: 3 },
      // Sem 6 CSE
      { code: 'BCS601', name: 'Machine Learning Foundations', sem: 6, dept: 'CSE', credits: 4 },
      { code: 'BCS602', name: 'Compiler Design', sem: 6, dept: 'CSE', credits: 4 },
      { code: 'BCS603', name: 'Cryptography & Network Security', sem: 6, dept: 'CSE', credits: 3 },
    ];

    const insertSub = db.prepare(
      `INSERT INTO subjects (code, name, semester_id, department, internal_max, exam_max, assignment_max, max_marks, credits)
       VALUES (?, ?, ?, ?, 30, 50, 20, 100, ?)`
    );
    const subByCode = new Map<string, { id: number; semId: number }>();
    for (const sub of subjectDefs) {
      const semId = semByNum.get(sub.sem)!;
      const res = insertSub.run(sub.code, sub.name, semId, sub.dept, sub.credits);
      subByCode.set(sub.code, { id: Number(res.lastInsertRowid), semId });
    }

    const studentDefs = [
      { usn: '1MS24CS001', name: 'Aarav Sharma', email: 'aarav.sharma@spas.edu', phone: '9845100101', dept: 'CSE', sem: 5, section: 'A' },
      { usn: '1MS24CS002', name: 'Diya Patel', email: 'diya.patel@spas.edu', phone: '9845100102', dept: 'CSE', sem: 5, section: 'A' },
      { usn: '1MS24CS003', name: 'Rohan Kulkarni', email: 'rohan.kulkarni@spas.edu', phone: '9845100103', dept: 'CSE', sem: 5, section: 'B' },
      { usn: '1MS24CS004', name: 'Sneha Reddy', email: 'sneha.reddy@spas.edu', phone: '9845100104', dept: 'CSE', sem: 5, section: 'A' },
      { usn: '1MS24CS005', name: 'Vikram Nair', email: 'vikram.nair@spas.edu', phone: '9845100105', dept: 'CSE', sem: 5, section: 'B' },
      { usn: '1MS24CS006', name: 'Ananya Iyer', email: 'ananya.iyer@spas.edu', phone: '9845100106', dept: 'CSE', sem: 6, section: 'A' },
      { usn: '1MS24CS007', name: 'Karthik Gowda', email: 'karthik.gowda@spas.edu', phone: '9845100107', dept: 'CSE', sem: 6, section: 'B' },
      { usn: '1MS24CS008', name: 'Meera Joshi', email: 'meera.joshi@spas.edu', phone: '9845100108', dept: 'CSE', sem: 4, section: 'A' },
      { usn: '1MS24IS009', name: 'Siddharth Verma', email: 'siddharth.verma@spas.edu', phone: '9845100109', dept: 'ISE', sem: 5, section: 'A' },
      { usn: '1MS24CS010', name: 'Priya Menon', email: 'priya.menon@spas.edu', phone: '9845100110', dept: 'CSE', sem: 3, section: 'A' },
    ];

    const insertStudent = db.prepare(
      `INSERT INTO students (usn, name, email, phone, department, semester_id, section, password_hash, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1)`
    );
    const studentByUsn = new Map<string, number>();
    for (const st of studentDefs) {
      const res = insertStudent.run(
        st.usn,
        st.name,
        st.email,
        st.phone,
        st.dept,
        semByNum.get(st.sem)!,
        st.section
      );
      studentByUsn.set(st.usn, Number(res.lastInsertRowid));
    }

    const insertMark = db.prepare(
      `INSERT INTO marks (student_id, subject_id, semester_id, internal_marks, exam_marks, assignment_marks, total_marks, percentage, grade, result_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const addMark = (usn: string, code: string, internal: number, exam: number, assign: number) => {
      const stId = studentByUsn.get(usn)!;
      const sub = subByCode.get(code)!;
      const calc = calculateMarksMetrics(internal, exam, assign, 100);
      insertMark.run(stId, sub.id, sub.semId, internal, exam, assign, calc.total_marks, calc.percentage, calc.grade, calc.result_status);
    };

    // Sem 5 CSE students (current sem) + historical Sem 3 & Sem 4 for Aarav & Diya
    addMark('1MS24CS001', 'BCS301', 25, 41, 17);
    addMark('1MS24CS001', 'BCS302', 24, 39, 16);
    addMark('1MS24CS001', 'BCS303', 26, 42, 18);
    addMark('1MS24CS001', 'BCS401', 27, 43, 18);
    addMark('1MS24CS001', 'BCS402', 25, 40, 17);
    addMark('1MS24CS001', 'BCS403', 28, 44, 19);
    addMark('1MS24CS001', 'BCS501', 27, 43, 18);
    addMark('1MS24CS001', 'BCS502', 26, 42, 19);
    addMark('1MS24CS001', 'BCS503', 25, 40, 17);
    addMark('1MS24CS001', 'BCS504', 28, 45, 19);

    addMark('1MS24CS002', 'BCS401', 24, 38, 17);
    addMark('1MS24CS002', 'BCS403', 25, 40, 18);
    addMark('1MS24CS002', 'BCS501', 25, 39, 17);
    addMark('1MS24CS002', 'BCS502', 24, 38, 18);
    addMark('1MS24CS002', 'BCS503', 23, 37, 16);
    addMark('1MS24CS002', 'BCS504', 27, 42, 18);

    addMark('1MS24CS003', 'BCS501', 15, 22, 11);
    addMark('1MS24CS003', 'BCS502', 14, 19, 10);
    addMark('1MS24CS003', 'BCS503', 10, 16, 8);
    addMark('1MS24CS003', 'BCS504', 17, 25, 12);

    addMark('1MS24CS004', 'BCS501', 23, 36, 16);
    addMark('1MS24CS004', 'BCS502', 22, 35, 15);
    addMark('1MS24CS004', 'BCS503', 21, 34, 16);
    addMark('1MS24CS004', 'BCS504', 24, 38, 17);

    addMark('1MS24CS005', 'BCS501', 19, 30, 14);
    addMark('1MS24CS005', 'BCS502', 18, 28, 13);
    addMark('1MS24CS005', 'BCS503', 17, 27, 12);
    addMark('1MS24CS005', 'BCS504', 21, 32, 15);

    // Sem 6 CSE students (with Sem 5 history)
    addMark('1MS24CS006', 'BCS501', 28, 45, 19);
    addMark('1MS24CS006', 'BCS502', 27, 44, 18);
    addMark('1MS24CS006', 'BCS601', 29, 46, 19);
    addMark('1MS24CS006', 'BCS602', 27, 44, 18);
    addMark('1MS24CS006', 'BCS603', 28, 45, 19);

    addMark('1MS24CS007', 'BCS601', 21, 33, 15);
    addMark('1MS24CS007', 'BCS602', 19, 30, 14);
    addMark('1MS24CS007', 'BCS603', 20, 32, 15);

    // Sem 4, Sem 5 ISE, Sem 3
    addMark('1MS24CS008', 'BCS401', 26, 41, 18);
    addMark('1MS24CS008', 'BCS402', 25, 39, 17);
    addMark('1MS24CS008', 'BCS403', 27, 43, 18);

    addMark('1MS24IS009', 'BIS501', 11, 16, 9);
    addMark('1MS24IS009', 'BIS502', 12, 18, 9);

    addMark('1MS24CS010', 'BCS301', 24, 38, 17);
    addMark('1MS24CS010', 'BCS302', 23, 37, 16);
    addMark('1MS24CS010', 'BCS303', 25, 39, 17);

    // Attendance records
    const insertAtt = db.prepare(
      `INSERT INTO attendance (student_id, subject_id, semester_id, total_classes, classes_attended, percentage, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const addAtt = (usn: string, code: string, total: number, attended: number) => {
      const stId = studentByUsn.get(usn)!;
      const sub = subByCode.get(code)!;
      const calc = calculateAttendanceMetrics(total, attended);
      insertAtt.run(stId, sub.id, sub.semId, total, attended, calc.percentage, calc.status);
    };

    addAtt('1MS24CS001', 'BCS501', 42, 39);
    addAtt('1MS24CS001', 'BCS502', 40, 37);
    addAtt('1MS24CS001', 'BCS503', 36, 33);
    addAtt('1MS24CS001', 'BCS504', 38, 36);

    addAtt('1MS24CS002', 'BCS501', 42, 36);
    addAtt('1MS24CS002', 'BCS502', 40, 35);
    addAtt('1MS24CS002', 'BCS503', 36, 31);
    addAtt('1MS24CS002', 'BCS504', 38, 33);

    addAtt('1MS24CS003', 'BCS501', 42, 28);
    addAtt('1MS24CS003', 'BCS502', 40, 27);
    addAtt('1MS24CS003', 'BCS503', 36, 24);
    addAtt('1MS24CS003', 'BCS504', 38, 28);

    addAtt('1MS24CS004', 'BCS501', 42, 34);
    addAtt('1MS24CS004', 'BCS502', 40, 32);
    addAtt('1MS24CS004', 'BCS503', 36, 30);
    addAtt('1MS24CS004', 'BCS504', 38, 31);

    addAtt('1MS24CS005', 'BCS501', 42, 26);
    addAtt('1MS24CS005', 'BCS502', 40, 25);
    addAtt('1MS24CS005', 'BCS503', 36, 23);
    addAtt('1MS24CS005', 'BCS504', 38, 26);

    addAtt('1MS24CS006', 'BCS601', 40, 38);
    addAtt('1MS24CS006', 'BCS602', 38, 36);
    addAtt('1MS24CS006', 'BCS603', 36, 35);

    addAtt('1MS24CS007', 'BCS601', 40, 31);
    addAtt('1MS24CS007', 'BCS602', 38, 29);
    addAtt('1MS24CS007', 'BCS603', 36, 28);

    addAtt('1MS24CS008', 'BCS401', 44, 40);
    addAtt('1MS24CS008', 'BCS402', 36, 32);
    addAtt('1MS24CS008', 'BCS403', 42, 37);

    addAtt('1MS24IS009', 'BIS501', 40, 28);
    addAtt('1MS24IS009', 'BIS502', 36, 26);

    addAtt('1MS24CS010', 'BCS301', 44, 39);
    addAtt('1MS24CS010', 'BCS302', 40, 35);
    addAtt('1MS24CS010', 'BCS303', 36, 32);

    // Assignments
    const insertAsg = db.prepare(
      `INSERT INTO assignments (title, description, subject_id, semester_id, max_score, deadline, allow_submission)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );

    const asgDefs = [
      { title: 'Agile SRS & System Architecture Document', desc: 'Prepare an IEEE-compliant Software Requirements Specification and component diagram for a campus portal.', code: 'BCS501', max: 20, deadline: '2026-12-28' },
      { title: 'TCP Congestion Control Simulation', desc: 'Analyze Reno and Cubic congestion window curves using packet trace logs.', code: 'BCS502', max: 20, deadline: '2026-12-24' },
      { title: 'DFA Minimization & Regular Expressions', desc: 'Convert given NFA diagrams into minimal DFAs with formal state transition tables.', code: 'BCS503', max: 20, deadline: '2026-12-20' },
      { title: 'RESTful API & Responsive Dashboard Module', desc: 'Design an accessible CRUD module with client-side validation and clean responsive layout.', code: 'BCS504', max: 20, deadline: '2027-01-05' },
      { title: 'Supervised Learning Model Comparison', desc: 'Compare Logistic Regression, Random Forest, and SVM accuracy across normalized tabular features.', code: 'BCS601', max: 20, deadline: '2026-12-29' },
      { title: 'LL(1) Predictive Parser Implementation', desc: 'Compute FIRST and FOLLOW sets and construct a non-recursive predictive parsing table.', code: 'BCS602', max: 20, deadline: '2026-12-26' },
      { title: 'Cloud IAM & Multi-Tier Architecture Brief', desc: 'Evaluate least-privilege IAM policies and VPC subnet isolation for a web service.', code: 'BIS502', max: 20, deadline: '2026-12-30' },
      { title: 'Dynamic Programming Optimization Lab', desc: 'Implement matrix chain multiplication and edit distance with complexity proofs.', code: 'BCS401', max: 20, deadline: '2026-12-22' },
    ];

    const asgIds: Array<{ id: number; code: string; semId: number }> = [];
    for (const a of asgDefs) {
      const sub = subByCode.get(a.code)!;
      const res = insertAsg.run(a.title, a.desc, sub.id, sub.semId, a.max, a.deadline);
      asgIds.push({ id: Number(res.lastInsertRowid), code: a.code, semId: sub.semId });
    }

    const insertSubm = db.prepare(
      `INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, file_name, status, score, feedback, submitted_at, graded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Populate submissions for Sem 5 CSE assignments
    const sem5CseAsgs = asgIds.filter((a) => ['BCS501', 'BCS502', 'BCS503', 'BCS504'].includes(a.code));
    const sem5Students = ['1MS24CS001', '1MS24CS002', '1MS24CS003', '1MS24CS004', '1MS24CS005'];

    for (const asg of sem5CseAsgs) {
      for (const usn of sem5Students) {
        const stId = studentByUsn.get(usn)!;
        if (asg.code === 'BCS501') {
          const scoreMap: Record<string, number> = {
            '1MS24CS001': 18,
            '1MS24CS002': 17,
            '1MS24CS003': 11,
            '1MS24CS004': 16,
            '1MS24CS005': 14,
          };
          insertSubm.run(
            asg.id,
            stId,
            'Submitted complete IEEE SRS document with UML sequence and ER diagrams.',
            `${usn}_SRS_Document.pdf`,
            'Evaluated',
            scoreMap[usn],
            scoreMap[usn] >= 16 ? 'Well-structured requirements and clear architecture.' : 'Expand non-functional requirements and testing plan.',
            '2026-12-10 14:20:00',
            '2026-12-12 10:00:00'
          );
        } else if (asg.code === 'BCS502') {
          if (usn === '1MS24CS001' || usn === '1MS24CS002') {
            insertSubm.run(
              asg.id,
              stId,
              'Attached ns-3 packet trace graphs comparing Reno vs Cubic.',
              `${usn}_TCP_Analysis.pdf`,
              'Evaluated',
              usn === '1MS24CS001' ? 19 : 18,
              'Thorough congestion window plot analysis.',
              '2026-12-11 16:45:00',
              '2026-12-13 09:30:00'
            );
          } else if (usn === '1MS24CS004') {
            insertSubm.run(
              asg.id,
              stId,
              'Uploaded simulation output and packet loss comparison table.',
              `${usn}_TCP_Report.pdf`,
              'Submitted',
              null,
              null,
              '2026-12-15 11:10:00',
              null
            );
          }
        } else if (asg.code === 'BCS503' && usn === '1MS24CS001') {
          insertSubm.run(
            asg.id,
            stId,
            'State minimization proofs and equivalence partition tables included.',
            `${usn}_DFA_Minimization.pdf`,
            'Evaluated',
            17,
            'Accurate partition steps.',
            '2026-12-12 18:05:00',
            '2026-12-14 15:00:00'
          );
        }
      }
    }

    // Sem 6 sample submissions
    const mlAsg = asgIds.find((a) => a.code === 'BCS601');
    if (mlAsg) {
      insertSubm.run(
        mlAsg.id,
        studentByUsn.get('1MS24CS006')!,
        'Cross-validated precision/recall metrics attached.',
        '1MS24CS006_ML_Benchmark.pdf',
        'Evaluated',
        19,
        'Excellent cross-validation methodology.',
        '2026-12-13 10:00:00',
        '2026-12-14 12:00:00'
      );
    }

    // Initial Performance Report audit log
    db.prepare(
      `INSERT INTO performance_reports (report_type, student_id, semester_id, subject_id, generated_by_role, generated_by_id, title, summary_json)
       VALUES (?, NULL, ?, NULL, 'admin', 1, ?, ?)`
    ).run(
      'overall',
      semByNum.get(5)!,
      'Semester 5 Overall Academic Performance Summary',
      JSON.stringify({ cohort: 'Semester 5 CSE & ISE', generatedNote: 'Baseline Term Audit' })
    );
  });

  seedTx();
}
