import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, FileSpreadsheet, Plus, Save, Upload } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { exportToExcel, parseMarksSpreadsheet } from '../../utils/exportReports';
import type { MarksRecord, Semester, StudentRecord, SubjectRecord } from '../../types';

export function AdminMarks({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [marks, setMarks] = useState<MarksRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);

  const [semesterFilter, setSemesterFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');

  // Entry form
  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
  const [internalMarks, setInternalMarks] = useState('');
  const [examMarks, setExamMarks] = useState('');
  const [assignmentMarks, setAssignmentMarks] = useState('');
  const [saving, setSaving] = useState(false);

  // Bulk import
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (semesterFilter) params.set('semester_id', semesterFilter);
      if (subjectFilter) params.set('subject_id', subjectFilter);

      const [mRows, stRows, subRows, semRows] = await Promise.all([
        apiFetch<MarksRecord[]>(`/api/admin/marks?${params.toString()}`),
        apiFetch<StudentRecord[]>('/api/admin/students'),
        apiFetch<SubjectRecord[]>('/api/admin/subjects'),
        apiFetch<Semester[]>('/api/admin/semesters'),
      ]);
      setMarks(mRows);
      setStudents(stRows);
      setSubjects(subRows);
      setSemesters(semRows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load marks.');
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, subjectFilter, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeSubject = subjects.find((s) => s.id === Number(selectedSubjectId));

  const previewTotal =
    (Number(internalMarks) || 0) + (Number(examMarks) || 0) + (Number(assignmentMarks) || 0);
  const previewMax = activeSubject?.max_marks || 100;
  const previewPct =
    previewMax > 0 ? Math.min(100, Math.round((previewTotal / previewMax) * 10000) / 100) : 0;

  const handleSaveMark = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedSubjectId) {
      onNotify('error', 'Select both a student and a subject.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ total_marks: number; percentage: number; grade: string }>(
        '/api/admin/marks',
        {
          method: 'POST',
          body: JSON.stringify({
            student_id: Number(selectedStudentId),
            subject_id: Number(selectedSubjectId),
            internal_marks: Number(internalMarks || 0),
            exam_marks: Number(examMarks || 0),
            assignment_marks: Number(assignmentMarks || 0),
          }),
        }
      );
      onNotify(
        'success',
        `Saved marks: ${res.total_marks} (${res.percentage}%, Grade ${res.grade}).`
      );
      setInternalMarks('');
      setExamMarks('');
      setAssignmentMarks('');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save marks.');
    } finally {
      setSaving(false);
    }
  };

  const prefillRowForEdit = (row: MarksRecord) => {
    setSelectedStudentId(row.student_id);
    setSelectedSubjectId(row.subject_id);
    setInternalMarks(String(row.internal_marks));
    setExamMarks(String(row.exam_marks));
    setAssignmentMarks(String(row.assignment_marks));
  };

  const handleDownloadTemplate = () => {
    exportToExcel(
      'MarksTemplate',
      [
        {
          usn: '1MS24CS001',
          subject_code: 'BCS501',
          internal_marks: 27,
          exam_marks: 43,
          assignment_marks: 18,
        },
      ],
      'SPAS_Marks_Import_Template.xlsx'
    );
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportErrors([]);
    try {
      const parsed = await parseMarksSpreadsheet(file);
      if (parsed.length === 0) {
        onNotify('error', 'The uploaded spreadsheet contained no valid rows.');
        return;
      }
      const res = await apiFetch<{ imported: number; errors: string[] }>('/api/admin/marks/bulk', {
        method: 'POST',
        body: JSON.stringify({ rows: parsed }),
      });
      if (res.errors.length > 0) {
        setImportErrors(res.errors);
      }
      onNotify(
        res.imported > 0 ? 'success' : 'error',
        `Imported ${res.imported} mark record${res.imported === 1 ? '' : 's'}${
          res.errors.length > 0 ? ` (${res.errors.length} row errors)` : ''
        }.`
      );
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to process spreadsheet.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Marks Management</h1>
          <p className="text-sm text-slate-600">
            Enter or update internal, examination, and assignment marks, or bulk import via Excel/CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Excel Template</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{importing ? 'Importing...' : 'Upload Excel / CSV'}</span>
          </button>
        </div>
      </div>

      {importErrors.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1.5">
          <div className="text-xs font-semibold text-amber-900">
            Bulk Import Row Notices ({importErrors.length})
          </div>
          <ul className="list-disc pl-4 text-xs text-amber-800 space-y-0.5 max-h-32 overflow-y-auto">
            {importErrors.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Enter / Update Marks Card */}
      <form onSubmit={handleSaveMark} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-700" />
            <span>Enter or Update Subject Marks</span>
          </h2>
          {activeSubject && (
            <div className="text-xs text-slate-600 font-mono">
              Auto Total: <span className="font-semibold text-slate-900">{previewTotal}/{previewMax}</span> ({previewPct}%)
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-1">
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
          <div className="lg:col-span-1">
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Internal (0–{activeSubject?.internal_max ?? 30})
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={activeSubject?.internal_max ?? 30}
              required
              value={internalMarks}
              onChange={(e) => setInternalMarks(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Exam (0–{activeSubject?.exam_max ?? 50})
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={activeSubject?.exam_max ?? 50}
              required
              value={examMarks}
              onChange={(e) => setExamMarks(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assignment (0–{activeSubject?.assignment_max ?? 20})
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={activeSubject?.assignment_max ?? 20}
              required
              value={assignmentMarks}
              onChange={(e) => setAssignmentMarks(e.target.value)}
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
            <span>{saving ? 'Saving...' : 'Save & Calculate Marks'}</span>
          </button>
        </div>
      </form>

      {/* Filter & Marks Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-blue-700" />
            <span>Recorded Subject Marks ({marks.length})</span>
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
          <div className="p-8 text-sm text-slate-500">Loading marks...</div>
        ) : marks.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No marks recorded for the selected filters yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3 text-right">Internal</th>
                  <th className="px-4 py-3 text-right">Exam</th>
                  <th className="px-4 py-3 text-right">Assign</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">%</th>
                  <th className="px-4 py-3">Grade / Result</th>
                  <th className="px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {marks.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{row.student_name}</div>
                      <div className="font-mono text-xs text-slate-500">{row.usn}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-blue-700">{row.subject_code}</div>
                      <div className="text-xs text-slate-600">{row.subject_name}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.internal_marks}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.exam_marks}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.assignment_marks}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {row.total_marks}/{row.max_marks}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.percentage}%</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          row.result_status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {row.grade} · {row.result_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => prefillRowForEdit(row)}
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
