import { useEffect, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { exportToPdf } from '../../utils/exportReports';
import type {
  AttendanceRecord,
  MarksRecord,
  StudentAcademicSummary,
  StudentUser,
} from '../../types';

interface ReportHistory {
  id: number;
  title: string;
  created_at: string;
}

export function StudentReports({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [student, setStudent] = useState<StudentUser | null>(null);
  const [summary, setSummary] = useState<StudentAcademicSummary | null>(null);
  const [marks, setMarks] = useState<MarksRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [history, setHistory] = useState<ReportHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch<{
        student: StudentUser;
        summary: StudentAcademicSummary;
        subjectMarks: MarksRecord[];
        subjectAttendance: AttendanceRecord[];
      }>('/api/student/overview'),
      apiFetch<{ marks: MarksRecord[] }>('/api/student/marks'),
      apiFetch<ReportHistory[]>('/api/student/reports'),
    ])
      .then(([ov, mk, hist]) => {
        setStudent(ov.student);
        setSummary(ov.summary);
        setMarks(mk.marks);
        setAttendance(ov.subjectAttendance);
        setHistory(hist);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleDownloadPdf = async () => {
    if (!student || !summary) return;
    exportToPdf(
      `Personal Academic Performance Report — ${student.usn}`,
      `${student.name} · ${student.department} · ${student.semester_name} · Section ${student.section}`,
      ['Semester', 'Subject Code', 'Subject Name', 'Internal', 'Exam', 'Assign', 'Total', '%', 'Grade'],
      marks.map((m) => [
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
        { label: 'Overall %', value: `${summary.overallPercentage}%` },
        { label: 'Average Attendance', value: `${summary.averageAttendance}%` },
        { label: 'Assignments', value: `${summary.assignmentsCompleted}/${summary.totalAssignments}` },
        { label: 'Academic Status', value: summary.academicStatus },
      ],
      `${student.usn}_Academic_Report.pdf`
    );

    await apiFetch('/api/student/reports/log', {
      method: 'POST',
      body: JSON.stringify({
        title: `Personal Academic Performance Report (${student.semester_name})`,
        summary: {
          overallPercentage: summary.overallPercentage,
          averageAttendance: summary.averageAttendance,
        },
      }),
    }).catch(() => {});

    const updatedHist = await apiFetch<ReportHistory[]>('/api/student/reports');
    setHistory(updatedHist);
    onNotify('success', 'Downloaded your personal academic PDF report.');
  };

  if (loading || !student || !summary) {
    return <div className="p-8 text-sm text-slate-500">Preparing your academic report...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">My Academic Reports</h1>
          <p className="text-sm text-slate-600">
            Review your consolidated academic transcript and download an official PDF copy.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>Download Personal PDF</span>
        </button>
      </div>

      {/* Report Preview Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">{student.name}</h2>
            <p className="text-xs text-slate-600">
              <span className="font-mono font-semibold text-blue-700">{student.usn}</span> ·{' '}
              {student.department} · {student.semester_name} · Section {student.section}
            </p>
          </div>
          <div className="text-xs font-mono text-slate-500">
            Overall: <span className="font-semibold text-slate-900">{summary.overallPercentage}%</span> ·
            Attendance: <span className="font-semibold text-slate-900">{summary.averageAttendance}%</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">Semester</th>
                <th className="px-3 py-2.5">Subject</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">%</th>
                <th className="px-3 py-2.5">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {marks.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2.5 text-slate-600">{m.semester_name}</td>
                  <td className="px-3 py-2.5">
                    <span className="font-mono font-semibold text-blue-700">{m.subject_code}</span> ·{' '}
                    {m.subject_name}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {m.total_marks}/{m.max_marks}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{m.percentage}%</td>
                  <td
                    className={`px-3 py-2.5 font-semibold ${
                      m.result_status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {m.grade} · {m.result_status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {attendance.length > 0 && (
          <div className="border-t border-slate-100 pt-4 text-xs text-slate-600">
            Current Semester Attendance Summary:{' '}
            {attendance.map((a) => `${a.subject_code} (${a.percentage}%)`).join(' · ')}
          </div>
        )}
      </div>

      {/* Download History */}
      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-700" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Recent Report Downloads
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {history.map((h) => (
              <div key={h.id} className="px-5 py-3 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">{h.title}</span>
                <span className="font-mono text-slate-500">{h.created_at}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
