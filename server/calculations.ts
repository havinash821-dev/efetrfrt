import type Database from 'better-sqlite3';

export interface MarksCalculation {
  total_marks: number;
  percentage: number;
  grade: string;
  result_status: 'Pass' | 'Fail';
}

export function calculateMarksMetrics(
  internalMarks: number,
  examMarks: number,
  assignmentMarks: number,
  maxMarks: number
): MarksCalculation {
  const safeMax = maxMarks > 0 ? maxMarks : 100;
  const total = Math.round((internalMarks + examMarks + assignmentMarks) * 100) / 100;
  const percentage = Math.min(100, Math.max(0, Math.round((total / safeMax) * 10000) / 100));

  let grade = 'F';
  if (percentage >= 90) grade = 'O';
  else if (percentage >= 80) grade = 'A+';
  else if (percentage >= 70) grade = 'A';
  else if (percentage >= 60) grade = 'B+';
  else if (percentage >= 50) grade = 'B';
  else if (percentage >= 40) grade = 'C';

  const result_status: 'Pass' | 'Fail' = percentage >= 40 ? 'Pass' : 'Fail';

  return {
    total_marks: total,
    percentage,
    grade,
    result_status,
  };
}

export interface AttendanceCalculation {
  percentage: number;
  status: 'Good' | 'Satisfactory' | 'Low';
}

export function calculateAttendanceMetrics(
  totalClasses: number,
  classesAttended: number
): AttendanceCalculation {
  if (totalClasses <= 0) {
    return { percentage: 0, status: 'Low' };
  }
  const boundedAttended = Math.min(totalClasses, Math.max(0, classesAttended));
  const percentage = Math.round((boundedAttended / totalClasses) * 10000) / 100;
  let status: 'Good' | 'Satisfactory' | 'Low' = 'Good';
  if (percentage < 75) status = 'Low';
  else if (percentage < 85) status = 'Satisfactory';

  return { percentage, status };
}

export interface StudentAcademicSummary {
  studentId: number;
  overallPercentage: number;
  averageAttendance: number;
  assignmentAveragePercentage: number;
  assignmentsCompleted: number;
  totalAssignments: number;
  passedSubjects: number;
  failedSubjects: number;
  academicStatus: 'Excellent' | 'Good' | 'Satisfactory' | 'Requires Support';
  requiresSupport: boolean;
  strengths: string[];
  improvementAreas: string[];
  suggestions: string[];
}

export function getStudentAcademicSummary(
  db: Database.Database,
  studentId: number
): StudentAcademicSummary {
  const student = db
    .prepare('SELECT id, semester_id, department FROM students WHERE id = ?')
    .get(studentId) as { id: number; semester_id: number; department: string } | undefined;

  if (!student) {
    return {
      studentId,
      overallPercentage: 0,
      averageAttendance: 0,
      assignmentAveragePercentage: 0,
      assignmentsCompleted: 0,
      totalAssignments: 0,
      passedSubjects: 0,
      failedSubjects: 0,
      academicStatus: 'Requires Support',
      requiresSupport: true,
      strengths: [],
      improvementAreas: [],
      suggestions: ['No academic records found for this student yet.'],
    };
  }

  const currentMarks = db
    .prepare(
      `SELECT m.*, s.name AS subject_name, s.code AS subject_code
       FROM marks m
       JOIN subjects s ON s.id = m.subject_id
       WHERE m.student_id = ? AND m.semester_id = ?`
    )
    .all(studentId, student.semester_id) as Array<{
      percentage: number;
      result_status: string;
      subject_name: string;
      subject_code: string;
    }>;

  const marksToUse =
    currentMarks.length > 0
      ? currentMarks
      : (db
          .prepare(
            `SELECT m.*, s.name AS subject_name, s.code AS subject_code
             FROM marks m
             JOIN subjects s ON s.id = m.subject_id
             WHERE m.student_id = ?`
          )
          .all(studentId) as Array<{
            percentage: number;
            result_status: string;
            subject_name: string;
            subject_code: string;
          }>);

  const overallPercentage =
    marksToUse.length > 0
      ? Math.round(
          (marksToUse.reduce((sum, r) => sum + Number(r.percentage), 0) / marksToUse.length) * 100
        ) / 100
      : 0;

  const passedSubjects = marksToUse.filter((r) => r.result_status === 'Pass').length;
  const failedSubjects = marksToUse.filter((r) => r.result_status === 'Fail').length;

  const attendanceRows = db
    .prepare(
      `SELECT a.*, s.name AS subject_name
       FROM attendance a
       JOIN subjects s ON s.id = a.subject_id
       WHERE a.student_id = ? AND a.semester_id = ?`
    )
    .all(studentId, student.semester_id) as Array<{
      total_classes: number;
      classes_attended: number;
      percentage: number;
      subject_name: string;
    }>;

  let averageAttendance = 0;
  if (attendanceRows.length > 0) {
    const totalConducted = attendanceRows.reduce((acc, r) => acc + r.total_classes, 0);
    const totalAttended = attendanceRows.reduce((acc, r) => acc + r.classes_attended, 0);
    averageAttendance =
      totalConducted > 0 ? Math.round((totalAttended / totalConducted) * 10000) / 100 : 0;
  }

  const semesterAssignments = db
    .prepare(
      `SELECT a.id, a.max_score, sub.status, sub.score
       FROM assignments a
       LEFT JOIN assignment_submissions sub
         ON sub.assignment_id = a.id AND sub.student_id = ?
       WHERE a.semester_id = ?`
    )
    .all(studentId, student.semester_id) as Array<{
      id: number;
      max_score: number;
      status: string | null;
      score: number | null;
    }>;

  const totalAssignments = semesterAssignments.length;
  const assignmentsCompleted = semesterAssignments.filter(
    (a) => a.status === 'Submitted' || a.status === 'Evaluated'
  ).length;
  const evaluatedAssignments = semesterAssignments.filter(
    (a) => a.status === 'Evaluated' && a.score !== null && a.max_score > 0
  );
  const assignmentAveragePercentage =
    evaluatedAssignments.length > 0
      ? Math.round(
          (evaluatedAssignments.reduce(
            (sum, a) => sum + ((a.score ?? 0) / a.max_score) * 100,
            0
          ) /
            evaluatedAssignments.length) *
            100
        ) / 100
      : 0;

  const requiresSupport =
    (marksToUse.length > 0 && (overallPercentage < 55 || failedSubjects > 0)) ||
    (attendanceRows.length > 0 && averageAttendance < 75);

  let academicStatus: 'Excellent' | 'Good' | 'Satisfactory' | 'Requires Support' = 'Good';
  if (requiresSupport) academicStatus = 'Requires Support';
  else if (overallPercentage >= 80 && averageAttendance >= 85) academicStatus = 'Excellent';
  else if (overallPercentage >= 65) academicStatus = 'Good';
  else academicStatus = 'Satisfactory';

  const strengths: string[] = [];
  const improvementAreas: string[] = [];
  const suggestions: string[] = [];

  for (const row of marksToUse) {
    if (row.percentage >= 75) {
      strengths.push(`${row.subject_name} (${row.percentage}%)`);
    } else if (row.percentage < 55) {
      improvementAreas.push(`${row.subject_name} (${row.percentage}%)`);
    }
  }

  const lowAttendanceSubjects = attendanceRows.filter((a) => a.percentage < 75);
  if (lowAttendanceSubjects.length > 0) {
    suggestions.push(
      `Attendance is below 75% in ${lowAttendanceSubjects.map((a) => a.subject_name).join(', ')}. Prioritize attending upcoming lectures to meet institutional eligibility.`
    );
  }
  if (failedSubjects > 0) {
    suggestions.push(
      `Schedule remedial review sessions for ${failedSubjects} subject${failedSubjects > 1 ? 's' : ''} below the 40% pass threshold.`
    );
  }
  if (totalAssignments > assignmentsCompleted) {
    suggestions.push(
      `Complete ${totalAssignments - assignmentsCompleted} pending assignment${totalAssignments - assignmentsCompleted > 1 ? 's' : ''} before the deadline to strengthen internal assessment scores.`
    );
  }
  if (suggestions.length === 0 && marksToUse.length > 0) {
    suggestions.push(
      'Consistent academic performance across marks, attendance, and assignments. Maintain study cadence and target distinction grades.'
    );
  }

  return {
    studentId,
    overallPercentage,
    averageAttendance,
    assignmentAveragePercentage,
    assignmentsCompleted,
    totalAssignments,
    passedSubjects,
    failedSubjects,
    academicStatus,
    requiresSupport,
    strengths,
    improvementAreas,
    suggestions,
  };
}
