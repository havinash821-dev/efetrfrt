import { useEffect, useState } from 'react';
import { apiFetch } from '../../utils/api';
import type { MarksRecord } from '../../types';

interface SemesterOption {
  id: number;
  semester_number: number;
  name: string;
}

export function StudentMarks() {
  const [marks, setMarks] = useState<MarksRecord[]>([]);
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [semesterFilter, setSemesterFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const query = semesterFilter ? `?semester_id=${semesterFilter}` : '';
    apiFetch<{ marks: MarksRecord[]; semesters: SemesterOption[] }>(`/api/student/marks${query}`)
      .then((res) => {
        setMarks(res.marks);
        setSemesters(res.semesters);
      })
      .finally(() => setLoading(false));
  }, [semesterFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">My Marks & Grades</h1>
          <p className="text-sm text-slate-600">
            Detailed subject-wise internal, examination, and assignment marks with institutional grading.
          </p>
        </div>
        <select
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Semesters</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Institutional Grading Reference */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-semibold text-slate-900">Institutional Grading Rules:</span>
        <span>O: ≥90%</span>
        <span>A+: 80–89%</span>
        <span>A: 70–79%</span>
        <span>B+: 60–69%</span>
        <span>B: 50–59%</span>
        <span>C: 40–49%</span>
        <span className="text-rose-700 font-medium">F (Fail): &lt;40%</span>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading your marks...</div>
        ) : marks.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No marks recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Semester</th>
                  <th className="px-4 py-3 text-right">Internal</th>
                  <th className="px-4 py-3 text-right">Exam</th>
                  <th className="px-4 py-3 text-right">Assignment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">%</th>
                  <th className="px-4 py-3">Grade / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {marks.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-blue-700">
                        {m.subject_code}
                      </div>
                      <div className="font-medium text-slate-900">{m.subject_name}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{m.semester_name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {m.internal_marks}/{m.internal_max}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {m.exam_marks}/{m.exam_max}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {m.assignment_marks}/{m.assignment_max}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {m.total_marks}/{m.max_marks}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {m.percentage}%
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          m.result_status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {m.grade} · {m.result_status}
                      </span>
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
