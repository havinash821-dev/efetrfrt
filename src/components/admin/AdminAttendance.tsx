import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CalendarCheck, Download, FileSpreadsheet, Save } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { exportToExcel, exportToPdf } from '../../utils/exportReports';
import type { AttendanceRecord, Semester, StudentRecord, SubjectRecord } from '../../types';

export function AdminAttendance({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);

  const [semesterFilter, setSemesterFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [lowOnly, setLowOnly] = useState(false);

  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
  const [totalClasses, setTotalClasses] = useState('');
  const [classesAttended, setClassesAttended] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (semesterFilter) params.set('semester_id', semesterFilter);
      if (subjectFilter) params.set('subject_id', subjectFilter);
      if (lowOnly) params.set('low_only', 'true');

      const [attRows, stRows, subRows, semRows] = await Promise.all([
        apiFetch<AttendanceRecord[]>(`/api/admin/attendance?${params.toString()}`),
        apiFetch<StudentRecord[]>('/api/admin/students'),
        apiFetch<SubjectRecord[]>('/api/admin/subjects'),
        apiFetch<Semester[]>('/api/admin/semesters'),
      ]);
      setRecords(attRows);
      setStudents(stRows);
      setSubjects(subRows);
      setSemesters(semRows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load attendance.');
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, subjectFilter, lowOnly, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const previewPct =
    Number(totalClasses) > 0
      ? Math.min(100, Math.round((Number(classesAttended || 0) / Number(totalClasses)) * 10000) / 100)
      : 0;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedSubjectId) {
      onNotify('error', 'Select both a student and a subject.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ percentage: number; status: string }>('/api/admin/attendance', {
        method: 'POST',
        body: JSON.stringify({
          student_id: Number(selectedStudentId),
          subject_id: Number(selectedSubjectId),
          total_classes: Number(totalClasses),
          classes_attended: Number(classesAttended),
        }),
      });
      onNotify('success', `Attendance updated: ${res.percentage}% (${res.status}).`);
      setTotalClasses('');
      setClassesAttended('');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update attendance.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    exportToPdf(
      'Institutional Attendance Report',
      lowOnly ? 'Filtered: Low Attendance (<75%)' : 'All Recorded Attendance Entries',
      ['USN', 'Student Name', 'Subject Code', 'Subject Name', 'Conducted', 'Attended', 'Percentage', 'Status'],
      records.map((r) => [
        r.usn || '',
        r.student_name || '',
        r.subject_code,
        r.subject_name,
        r.total_classes,
        r.classes_attended,
        `${r.percentage}%`,
        r.status,
      ]),
      [
        { label: 'Records Included', value: String(records.length) },
        {
          label: 'Low Attendance (<75%)',
          value: String(records.filter((r) => r.percentage < 75).length),
        },
      ],
      'SPAS_Attendance_Report.pdf'
    );
    await apiFetch('/api/admin/reports/log', {
      method: 'POST',
      body: JSON.stringify({
        report_type: 'attendance',
        semester_id: semesterFilter ? Number(semesterFilter) : undefined,
        subject_id: subjectFilter ? Number(subjectFilter) : undefined,
        title: lowOnly ? 'Low Attendance Alert Report (PDF)' : 'Attendance Report (PDF)',
        summary: { recordCount: records.length },
      }),
    }).catch(() => {});
    onNotify('success', 'Downloaded attendance PDF report.');
  };

  const handleExportExcel = () => {
    exportToExcel(
      'Attendance',
      records.map((r) => ({
        USN: r.usn || '',
        Student: r.student_name || '',
        Department: r.department || '',
        Semester: r.semester_name,
        Subject_Code: r.subject_code,
        Subject_Name: r.subject_name,
        Classes_Conducted: r.total_classes,
        Classes_Attended: r.classes_attended,
        Attendance_Percentage: r.percentage,
        Status: r.status,
      })),
      'SPAS_Attendance_Report.xlsx'
    );
    onNotify('success', 'Downloaded attendance Excel report.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Attendance Management</h1>
          <p className="text-sm text-slate-600">
            Record classes conducted and attended, monitor low-attendance thresholds (&lt;75%), and export reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Record Attendance Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-blue-700" />
            <span>Enter or Update Subject Attendance</span>
          </h2>
          {totalClasses && (
            <div className="text-xs font-mono text-slate-600">
              Calculated Rate:{' '}
              <span className={`font-semibold ${previewPct < 75 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {previewPct}%
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Student</label>
            <select
              required
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value ? Number(e.target.value) : '')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Select Student</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.usn} — {st.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
            <select
              required
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value ? Number(e.target.value) : '')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Select Subject</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Total Classes Conducted</label>
            <input
              type="number"
              min={1}
              required
              value={totalClasses}
              onChange={(e) => setTotalClasses(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Classes Attended</label>
            <input
              type="number"
              min={0}
              max={totalClasses ? Number(totalClasses) : undefined}
              required
              value={classesAttended}
              onChange={(e) => setClassesAttended(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Attendance'}</span>
          </button>
        </div>
      </form>

      {/* Filters & Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLowOnly(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                !lowOnly ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Records
            </button>
            <button
              type="button"
              onClick={() => setLowOnly(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                lowOnly ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Low Attendance (&lt;75%)</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
            >
              <option value="">All Semesters</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
            >
              <option value="">All Subjects</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading attendance records...</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No attendance entries match the selected criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3 text-right">Conducted</th>
                  <th className="px-4 py-3 text-right">Attended</th>
                  <th className="px-4 py-3 text-right">Percentage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{r.student_name}</div>
                      <div className="font-mono text-xs text-slate-500">{r.usn}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-blue-700">{r.subject_code}</div>
                      <div className="text-xs text-slate-600">{r.subject_name}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.total_classes}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.classes_attended}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {r.percentage}%
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          r.status === 'Good'
                            ? 'text-emerald-700'
                            : r.status === 'Satisfactory'
                            ? 'text-blue-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentId(r.student_id);
                          setSelectedSubjectId(r.subject_id);
                          setTotalClasses(String(r.total_classes));
                          setClassesAttended(String(r.classes_attended));
                        }}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
