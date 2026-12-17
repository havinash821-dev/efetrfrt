import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { apiFetch } from '../../utils/api';
import { baseBarOptions, CHART_COLORS } from '../../utils/chartSetup';
import type { AttendanceRecord } from '../../types';

export function StudentAttendance() {
  const [rows, setRows] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<AttendanceRecord[]>('/api/student/attendance')
      .then((res) => setRows(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Loading attendance records...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">My Attendance</h1>
        <p className="text-sm text-slate-600">
          Subject-wise attendance tracking with minimum 75% institutional eligibility status.
        </p>
      </div>

      {/* Attendance Chart */}
      {rows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
            Subject-Wise Attendance Percentage
          </h2>
          <div className="h-64">
            <Bar
              options={baseBarOptions}
              data={{
                labels: rows.map((r) => r.subject_code),
                datasets: [
                  {
                    label: 'Attendance %',
                    data: rows.map((r) => r.percentage),
                    backgroundColor: rows.map((r) =>
                      r.percentage >= 85
                        ? CHART_COLORS.emerald
                        : r.percentage >= 75
                        ? CHART_COLORS.primaryBlue
                        : CHART_COLORS.crimson
                    ),
                    borderRadius: 6,
                  },
                ],
              }}
            />
          </div>
        </div>
      )}

      {/* Progress Bars & Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No attendance records available.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3 text-right">Conducted</th>
                  <th className="px-4 py-3 text-right">Attended</th>
                  <th className="px-4 py-3 w-56">Progress</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-blue-700">{r.subject_code}</div>
                      <div className="font-medium text-slate-900">{r.subject_name}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.total_classes}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.classes_attended}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              r.percentage >= 85
                                ? 'bg-emerald-600'
                                : r.percentage >= 75
                                ? 'bg-blue-600'
                                : 'bg-rose-600'
                            }`}
                            style={{ width: `${Math.min(100, r.percentage)}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums w-12 text-right">
                          {r.percentage}%
                        </span>
                      </div>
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
