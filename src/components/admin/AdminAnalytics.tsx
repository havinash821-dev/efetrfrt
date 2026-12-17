import { useCallback, useEffect, useState } from 'react';
import { Bar, Line, Pie } from 'react-chartjs-2';
import { apiFetch } from '../../utils/api';
import { baseBarOptions, baseLineOptions, CHART_COLORS } from '../../utils/chartSetup';
import type { Semester } from '../../types';

interface AnalyticsPayload {
  aggregateStats: {
    total_records: number;
    avg_percentage: number | null;
    highest_percentage: number | null;
    lowest_percentage: number | null;
    pass_percentage: number | null;
  };
  subjectBreakdown: Array<{
    id: number;
    code: string;
    name: string;
    avg_percentage: number;
    highest_percentage: number;
    lowest_percentage: number;
    pass_percentage: number;
    evaluated_count: number;
  }>;
  semesterBreakdown: Array<{
    id: number;
    semester_name: string;
    avg_percentage: number;
    pass_percentage: number;
  }>;
  studentRankings: Array<{
    id: number;
    usn: string;
    name: string;
    department: string;
    section: string;
    semester_name: string;
    avg_percentage: number;
    failed_count: number;
  }>;
}

export function AdminAnalytics({
  onInspectStudent,
}: {
  onInspectStudent: (studentId: number) => void;
}) {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [semesterFilter, setSemesterFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (semesterFilter) params.set('semester_id', semesterFilter);
      if (deptFilter) params.set('department', deptFilter);
      const [analytics, sems] = await Promise.all([
        apiFetch<AnalyticsPayload>(`/api/admin/analytics?${params.toString()}`),
        apiFetch<Semester[]>('/api/admin/semesters'),
      ]);
      setData(analytics);
      setSemesters(sems);
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, deptFilter]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">Computing institutional performance analytics...</div>;
  }

  const stats = data.aggregateStats;
  const distBuckets = {
    distinction: data.studentRankings.filter((s) => s.avg_percentage >= 75).length,
    firstClass: data.studentRankings.filter((s) => s.avg_percentage >= 60 && s.avg_percentage < 75).length,
    secondClass: data.studentRankings.filter((s) => s.avg_percentage >= 40 && s.avg_percentage < 60).length,
    support: data.studentRankings.filter((s) => s.avg_percentage < 40 || s.failed_count > 0).length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Performance Analysis</h1>
          <p className="text-sm text-slate-600">
            Subject-wise, semester-wise, and individual student performance benchmarks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="">All Departments</option>
            <option value="CSE">CSE</option>
            <option value="ISE">ISE</option>
            <option value="ECE">ECE</option>
            <option value="AIML">AIML</option>
          </select>
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="">All Semesters</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Statistical Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Average Marks</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.avg_percentage ?? 0}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Highest Marks</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {stats.highest_percentage ?? 0}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Lowest Marks</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-rose-700 tabular-nums">
            {stats.lowest_percentage ?? 0}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Overall Pass Percentage</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {stats.pass_percentage ?? 0}%
          </div>
        </div>
      </div>

      {/* Interactive Bar, Line, and Pie Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
            Subject-Wise Average & Pass Rate
          </h2>
          <div className="h-72">
            <Bar
              options={{
                ...baseBarOptions,
                plugins: { ...baseBarOptions.plugins, legend: { display: true } },
              }}
              data={{
                labels: data.subjectBreakdown.map((s) => s.code),
                datasets: [
                  {
                    label: 'Average %',
                    data: data.subjectBreakdown.map((s) => s.avg_percentage),
                    backgroundColor: CHART_COLORS.primaryBlue,
                    borderRadius: 5,
                  },
                  {
                    label: 'Pass Rate %',
                    data: data.subjectBreakdown.map((s) => s.pass_percentage),
                    backgroundColor: CHART_COLORS.softBlue,
                    borderRadius: 5,
                  },
                ],
              }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
            Class Performance Tiers
          </h2>
          <div className="h-72">
            <Pie
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
              }}
              data={{
                labels: [
                  'Distinction (>=75%)',
                  'First Class (60-74%)',
                  'Pass (40-59%)',
                  'Academic Support Needed',
                ],
                datasets: [
                  {
                    data: [
                      distBuckets.distinction,
                      distBuckets.firstClass,
                      distBuckets.secondClass,
                      distBuckets.support,
                    ],
                    backgroundColor: [
                      CHART_COLORS.emerald,
                      CHART_COLORS.primaryBlue,
                      CHART_COLORS.amber,
                      CHART_COLORS.crimson,
                    ],
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
                  },
                ],
              }}
            />
          </div>
        </div>
      </div>

      {/* Semester Trend Line Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
          Semester-Wise Performance Progression
        </h2>
        <div className="h-64">
          <Line
            options={baseLineOptions}
            data={{
              labels: data.semesterBreakdown.map((s) => s.semester_name),
              datasets: [
                {
                  label: 'Average Marks %',
                  data: data.semesterBreakdown.map((s) => s.avg_percentage),
                  borderColor: CHART_COLORS.primaryBlue,
                  backgroundColor: 'rgba(29, 78, 216, 0.1)',
                  fill: true,
                  tension: 0.25,
                },
                {
                  label: 'Pass Percentage %',
                  data: data.semesterBreakdown.map((s) => s.pass_percentage),
                  borderColor: CHART_COLORS.emerald,
                  borderDash: [5, 4],
                  tension: 0.25,
                },
              ],
            }}
          />
        </div>
      </div>

      {/* Individual Student Performance & Subject Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Individual Student Performance
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Cohort</th>
                  <th className="px-4 py-3 text-right">Avg %</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.studentRankings.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{st.name}</div>
                      <div className="font-mono text-xs text-slate-500">{st.usn}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {st.department} · {st.semester_name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      <span className={st.avg_percentage < 55 || st.failed_count > 0 ? 'text-rose-700' : 'text-slate-900'}>
                        {st.avg_percentage}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectStudent(st.id)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Subject High / Low / Average Statistics
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3 text-right">Avg</th>
                  <th className="px-4 py-3 text-right">High</th>
                  <th className="px-4 py-3 text-right">Low</th>
                  <th className="px-4 py-3 text-right">Pass %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.subjectBreakdown.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-blue-700">{sub.code}</div>
                      <div className="text-xs text-slate-700">{sub.name}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{sub.avg_percentage}%</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                      {sub.highest_percentage}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-700">
                      {sub.lowest_percentage}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{sub.pass_percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
