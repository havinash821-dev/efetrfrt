import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { exportToExcel, exportToPdf } from '../../utils/exportReports';
import type {
  AttendanceRecord,
  MarksRecord,
  Semester,
  StudentRecord,
  SubjectRecord,
} from '../../types';

interface ReportHistoryRow {
  id: number;
  report_type: string;
  title: string;
  generated_by_role: string;
  created_at: string;
  usn?: string;
  student_name?: string;
  semester_name?: string;
  subject_code?: string;
}

export function AdminReports({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [history, setHistory] = useState<ReportHistoryRow[]>([]);

  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
  const [selectedSemesterId, setSelectedSemesterId] = useState<number | ''>('');

  const loadMeta = useCallback(async () => {
    try {
      const [stRows, subRows, semRows, histRows] = await Promise.all([
        apiFetch<StudentRecord[]>('/api/admin/students'),
        apiFetch<SubjectRecord[]>('/api/admin/subjects'),
        apiFetch<Semester[]>('/api/admin/semesters'),
        apiFetch<ReportHistoryRow[]>('/api/admin/reports/history'),
      ]);
      setStudents(stRows);
      setSubjects(subRows);
      setSemesters(semRows);
      setHistory(histRows);
      if (stRows[0] && !selectedStudentId) setSelectedStudentId(stRows[0].id);
      if (subRows[0] && !selectedSubjectId) setSelectedSubjectId(subRows[0].id);
      const sem5 = semRows.find((s) => s.semester_number === 5) || semRows[0];
      if (sem5 && !selectedSemesterId) setSelectedSemesterId(sem5.id);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load reporting options.');
    }
  }, [onNotify, selectedStudentId, selectedSubjectId, selectedSemesterId]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const logReport = async (
    report_type: string,
    title: string,
    extra?: { student_id?: number; semester_id?: number; subject_id?: number }
  ) => {
    await apiFetch('/api/admin/reports/log', {
      method: 'POST',
      body: JSON.stringify({
        report_type,
        title,
        ...extra,
        summary: { exportedAt: new Date().toISOString() },
      }),
    }).catch(() => {});
    const histRows = await apiFetch<ReportHistoryRow[]>('/api/admin/reports/history');
    setHistory(histRows);
  };

  const generateIndividualReport = async (format: 'pdf' | 'excel') => {
    if (!selectedStudentId) return;
    const detail = await apiFetch<{
      student: StudentRecord;
      marks: MarksRecord[];
      summary: { overallPercentage: number; averageAttendance: number; academicStatus: string };
    }>(`/api/admin/students/${selectedStudentId}`);

    const title = `Individual Student Performance Report — ${detail.student.usn}`;
    if (format === 'pdf') {
      exportToPdf(
        title,
        `${detail.student.name} · ${detail.student.department} · ${detail.student.semester_name}`,
        ['Semester', 'Subject Code', 'Subject Name', 'Internal', 'Exam', 'Assign', 'Total', '%', 'Grade'],
        detail.marks.map((m) => [
          m.semester_name,
          m.subject_code,
          m.subject_name,
          m.internal_marks,
          m.exam_marks,
          m.assignment_marks,
          `${m.total_marks}/${m.max_marks}`,
          `${m.percentage}%`,
          `${m.grade} (${m.result_status})`,
        ]),
        [
          { label: 'Overall %', value: `${detail.summary.overallPercentage}%` },
          { label: 'Attendance', value: `${detail.summary.averageAttendance}%` },
          { label: 'Status', value: detail.summary.academicStatus },
        ],
        `${detail.student.usn}_Performance_Report.pdf`
      );
    } else {
      exportToExcel(
        detail.student.usn,
        detail.marks.map((m) => ({
          USN: detail.student.usn,
          Student: detail.student.name,
          Semester: m.semester_name,
          Subject_Code: m.subject_code,
          Subject_Name: m.subject_name,
          Internal: m.internal_marks,
          Exam: m.exam_marks,
          Assignment: m.assignment_marks,
          Total: m.total_marks,
          Max_Marks: m.max_marks,
          Percentage: m.percentage,
          Grade: m.grade,
          Result: m.result_status,
        })),
        `${detail.student.usn}_Performance_Report.xlsx`
      );
    }
    await logReport('individual', `${title} (${format.toUpperCase()})`, {
      student_id: detail.student.id,
    });
    onNotify('success', `Generated ${format.toUpperCase()} report for ${detail.student.name}.`);
  };

  const generateAttendanceReport = async (format: 'pdf' | 'excel') => {
    const rows = await apiFetch<AttendanceRecord[]>('/api/admin/attendance');
    const title = 'Overall Student Attendance Report';
    if (format === 'pdf') {
      exportToPdf(
        title,
        'All Recorded Subject Attendance',
        ['USN', 'Student', 'Semester', 'Subject Code', 'Subject', 'Conducted', 'Attended', '%', 'Status'],
        rows.map((r) => [
          r.usn || '',
          r.student_name || '',
          r.semester_name,
          r.subject_code,
          r.subject_name,
          r.total_classes,
          r.classes_attended,
          `${r.percentage}%`,
          r.status,
        ]),
        [{ label: 'Entries', value: String(rows.length) }],
        'SPAS_Attendance_Report.pdf'
      );
    } else {
      exportToExcel(
        'Attendance',
        rows.map((r) => ({
          USN: r.usn || '',
          Student: r.student_name || '',
          Semester: r.semester_name,
          Subject_Code: r.subject_code,
          Subject_Name: r.subject_name,
          Conducted: r.total_classes,
          Attended: r.classes_attended,
          Percentage: r.percentage,
          Status: r.status,
        })),
        'SPAS_Attendance_Report.xlsx'
      );
    }
    await logReport('attendance', `${title} (${format.toUpperCase()})`);
    onNotify('success', `Exported Attendance ${format.toUpperCase()} report.`);
  };

  const generateSubjectReport = async (format: 'pdf' | 'excel') => {
    if (!selectedSubjectId) return;
    const sub = subjects.find((s) => s.id === Number(selectedSubjectId));
    const rows = await apiFetch<MarksRecord[]>(`/api/admin/marks?subject_id=${selectedSubjectId}`);
    const title = `Subject-Wise Performance Report — ${sub?.code || ''}`;
    if (format === 'pdf') {
      exportToPdf(
        title,
        sub ? `${sub.name} (${sub.department} · ${sub.semester_name})` : '',
        ['USN', 'Student Name', 'Internal', 'Exam', 'Assign', 'Total', '%', 'Grade', 'Result'],
        rows.map((r) => [
          r.usn || '',
          r.student_name || '',
          r.internal_marks,
          r.exam_marks,
          r.assignment_marks,
          `${r.total_marks}/${r.max_marks}`,
          `${r.percentage}%`,
          r.grade,
          r.result_status,
        ]),
        [{ label: 'Students Evaluated', value: String(rows.length) }],
        `${sub?.code || 'Subject'}_Report.pdf`
      );
    } else {
      exportToExcel(
        sub?.code || 'Subject',
        rows.map((r) => ({
          USN: r.usn || '',
          Student: r.student_name || '',
          Subject_Code: r.subject_code,
          Internal: r.internal_marks,
          Exam: r.exam_marks,
          Assignment: r.assignment_marks,
          Total: r.total_marks,
          Percentage: r.percentage,
          Grade: r.grade,
          Result: r.result_status,
        })),
        `${sub?.code || 'Subject'}_Report.xlsx`
      );
    }
    await logReport('subject', `${title} (${format.toUpperCase()})`, {
      subject_id: Number(selectedSubjectId),
    });
    onNotify('success', `Exported Subject ${format.toUpperCase()} report.`);
  };

  const generateSemesterReport = async (format: 'pdf' | 'excel') => {
    if (!selectedSemesterId) return;
    const sem = semesters.find((s) => s.id === Number(selectedSemesterId));
    const rows = await apiFetch<MarksRecord[]>(`/api/admin/marks?semester_id=${selectedSemesterId}`);
    const title = `Semester-Wise Academic Report — ${sem?.name || ''}`;
    if (format === 'pdf') {
      exportToPdf(
        title,
        sem ? `Academic Year ${sem.academic_year}` : '',
        ['USN', 'Student', 'Subject Code', 'Subject', 'Total', '%', 'Grade', 'Result'],
        rows.map((r) => [
          r.usn || '',
          r.student_name || '',
          r.subject_code,
          r.subject_name,
          `${r.total_marks}/${r.max_marks}`,
          `${r.percentage}%`,
          r.grade,
          r.result_status,
        ]),
        [{ label: 'Total Mark Records', value: String(rows.length) }],
        `Semester_${sem?.semester_number || ''}_Report.pdf`
      );
    } else {
      exportToExcel(
        sem?.name || 'Semester',
        rows.map((r) => ({
          USN: r.usn || '',
          Student: r.student_name || '',
          Department: r.department || '',
          Subject_Code: r.subject_code,
          Subject_Name: r.subject_name,
          Internal: r.internal_marks,
          Exam: r.exam_marks,
          Assignment: r.assignment_marks,
          Total: r.total_marks,
          Percentage: r.percentage,
          Grade: r.grade,
          Result: r.result_status,
        })),
        `Semester_${sem?.semester_number || ''}_Report.xlsx`
      );
    }
    await logReport('semester', `${title} (${format.toUpperCase()})`, {
      semester_id: Number(selectedSemesterId),
    });
    onNotify('success', `Exported Semester ${format.toUpperCase()} report.`);
  };

  const generateOverallReport = async (format: 'pdf' | 'excel') => {
    const allStudents = await apiFetch<StudentRecord[]>('/api/admin/students');
    const title = 'Overall Institutional Academic Report';
    if (format === 'pdf') {
      exportToPdf(
        title,
        'Comprehensive Student Standing Summary',
        ['USN', 'Student Name', 'Department', 'Semester', 'Section', 'Overall %', 'Attendance %', 'Status'],
        allStudents.map((s) => [
          s.usn,
          s.name,
          s.department,
          s.semester_name,
          s.section,
          `${s.overallPercentage ?? 0}%`,
          `${s.averageAttendance ?? 0}%`,
          s.academicStatus || 'Good',
        ]),
        [{ label: 'Total Students', value: String(allStudents.length) }],
        'SPAS_Overall_Academic_Report.pdf'
      );
    } else {
      exportToExcel(
        'OverallAcademicSummary',
        allStudents.map((s) => ({
          USN: s.usn,
          Name: s.name,
          Email: s.email,
          Department: s.department,
          Semester: s.semester_name,
          Section: s.section,
          Overall_Percentage: s.overallPercentage ?? 0,
          Average_Attendance: s.averageAttendance ?? 0,
          Academic_Status: s.academicStatus || 'Good',
        })),
        'SPAS_Overall_Academic_Report.xlsx'
      );
    }
    await logReport('overall', `${title} (${format.toUpperCase()})`);
    onNotify('success', `Exported Overall Academic ${format.toUpperCase()} report.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Reports & Exports</h1>
        <p className="text-sm text-slate-600">
          Generate official PDF and Excel academic reports from live database records.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Individual Student Report */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Individual Student Performance Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete transcript of marks, grades, and attendance for one student.
            </p>
          </div>
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.usn} — {s.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => generateIndividualReport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => generateIndividualReport('excel')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Subject-wise Report */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Subject-Wise Performance Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Marks and pass/fail distribution across all students for a selected subject.
            </p>
          </div>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => generateSubjectReport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => generateSubjectReport('excel')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Semester-wise Report */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Semester-Wise Academic Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Consolidated examination results for all subjects within a semester.
            </p>
          </div>
          <select
            value={selectedSemesterId}
            onChange={(e) => setSelectedSemesterId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.academic_year})
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => generateSemesterReport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => generateSemesterReport('excel')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Attendance & Overall Reports */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Attendance & Overall Cohort Reports
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Institution-wide attendance register and overall student academic standings.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">Attendance Report</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => generateAttendanceReport('pdf')}
                  className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => generateAttendanceReport('excel')}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Excel
                </button>
              </div>
            </div>
            <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">Overall Academic Report</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => generateOverallReport('pdf')}
                  className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => generateOverallReport('excel')}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Excel
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Report Generation History */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <FileText className="h-4 w-4 text-blue-700" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Generated Report History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Report Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Generated By</th>
                <th className="px-4 py-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{h.title}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600">{h.report_type}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600">{h.generated_by_role}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                    {h.created_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
