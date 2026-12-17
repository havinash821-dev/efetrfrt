export type UserRole = 'admin' | 'student';

export interface AdminUser {
  id: number;
  name: string;
  username: string;
  email: string;
  department: string;
  designation: string;
  phone: string;
}

export interface StudentUser {
  id: number;
  usn: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  semester_id: number;
  semester_number: number;
  semester_name: string;
  section: string;
}

export interface AuthSession {
  token: string;
  role: UserRole;
  user: AdminUser | StudentUser;
}

export interface Semester {
  id: number;
  semester_number: number;
  name: string;
  academic_year: string;
  is_active: number;
}

export interface StudentRecord {
  id: number;
  usn: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  semester_id: number;
  semester_number: number;
  semester_name: string;
  section: string;
  is_active: number;
  is_activated: number;
  created_at: string;
  overallPercentage?: number;
  averageAttendance?: number;
  academicStatus?: string;
  requiresSupport?: boolean;
}

export interface SubjectRecord {
  id: number;
  code: string;
  name: string;
  semester_id: number;
  semester_number: number;
  semester_name: string;
  department: string;
  internal_max: number;
  exam_max: number;
  assignment_max: number;
  max_marks: number;
  credits: number;
}

export interface MarksRecord {
  id: number;
  student_id: number;
  subject_id: number;
  semester_id: number;
  usn?: string;
  student_name?: string;
  department?: string;
  section?: string;
  subject_code: string;
  subject_name: string;
  max_marks: number;
  internal_max: number;
  exam_max: number;
  assignment_max: number;
  credits?: number;
  semester_number: number;
  semester_name: string;
  internal_marks: number;
  exam_marks: number;
  assignment_marks: number;
  total_marks: number;
  percentage: number;
  grade: string;
  result_status: 'Pass' | 'Fail';
  updated_at: string;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  subject_id: number;
  semester_id: number;
  usn?: string;
  student_name?: string;
  department?: string;
  section?: string;
  subject_code: string;
  subject_name: string;
  semester_number?: number;
  semester_name: string;
  total_classes: number;
  classes_attended: number;
  percentage: number;
  status: 'Good' | 'Satisfactory' | 'Low';
  updated_at: string;
}

export interface AssignmentRecord {
  id: number;
  title: string;
  description: string;
  subject_id: number;
  semester_id: number;
  subject_code: string;
  subject_name: string;
  department?: string;
  semester_number?: number;
  semester_name?: string;
  max_score: number;
  deadline: string;
  allow_submission: number;
  eligible_students?: number;
  submitted_count?: number;
  evaluated_count?: number;
  submission_status?: string;
  submission_text?: string | null;
  file_name?: string | null;
  score?: number | null;
  feedback?: string | null;
  submitted_at?: string | null;
  graded_at?: string | null;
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

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}
