import { useEffect, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import {
  baseBarOptions,
  baseDoughnutOptions,
  baseLineOptions,
  CHART_COLORS,
} from '../../utils/chartSetup';

interface OverviewResponse {
  summary: {
    totalStudents: number;
    totalSubjects: number;
    totalAssignments: number;
    averagePerformance: number;
    averageAttendance: number;
    studentsRequiringSupport: number;
  };
  subjectPerformance: Array<{
    code: string;
    name: string;
    avg_percentage: number;
    student_count: number;
  }>;
  semesterTrend: Array<{
    semester_number: number;
    semester_name: string;
    avg_percentage: number;
  }>;
  passFailStats: { pass: number; fail: number };
  attendanceAnalysis: { good: number; satisfactory: number; low: number };
  recentlyAddedStudents: Array<{
    id: number;
    usn: string;
    name: string;
    department: string;
    section: string;
    semester_name: string;
  }>;
  supportStudents: Array<{
    id: number;
    usn: string;
    name: string;
    department: string;
    semester_name: string;
    overallPercentage: number;
    averageAttendance: number;
    reasons: string[];
  }>;
}

export function AdminOverview({
  onInspectStudent,
  onNavigate,
}: {
  onInspectStudent: (studentId: number) => void;
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<OverviewResponse>('/api/admin/overview')
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load overview.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'Unable to load dashboard data.'}
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total Students',
      value: String(data.summary.totalStudents),
      sub: 'Active enrolled students',
      icon: Users,
      tone: 'text-blue-700 bg-blue-50',
      action: () => onNavigate('students'),
    },
    {
      label: 'Total Subjects',
      value: String(data.summary.totalSubjects),
      sub: 'Across configured semesters',
      icon: BookOpen,
      tone: 'text-blue-700 bg-blue-50',
      action: () => onNavigate('subjects'),
    },
    {
      label: 'Total Assignments',
      value: String(data.summary.totalAssignments),
      sub: 'Published academic tasks',
      icon: ClipboardList,
      tone: 'text-blue-700 bg-blue-50',
      action: () => onNavigate('assignments'),
    },
    {
      label: 'Average Student Performance',
      value: `${data.summary.averagePerformance}%`,
      sub: 'Mean mark percentage',
      icon: TrendingUp,
      tone: 'text-emerald-700 bg-emerald-50',
      action: () => onNavigate('analytics'),
    },
    {
      label: 'Average Attendance',
      value: `${data.summary.averageAttendance}%`,
      sub: 'Institution-wide rate',
      icon: CalendarCheck,
      tone: 'text-sky-700 bg-sky-50',
      action: () => onNavigate('attendance'),
    },
    {
      label: 'Students Requiring Support',
      value: String(data.summary.studentsRequiringSupport),
      sub: 'Low marks, fails, or <75% attendance',
      icon: AlertTriangle,
      tone:
        data.summary.studentsRequiringSupport > 0
          ? 'text-amber-700 bg-amber-50'
          : 'text-emerald-700 bg-emerald-50',
      action: () => onNavigate('analytics'),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Academic Dashboard Overview
          </h1>
          <p className="text-sm text-slate-600">
            Real-time metrics computed from student marks, attendance logs, and assignment evaluations.
          </p>
        </div>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.action}
              className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {kpi.value}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${kpi.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Overall Semester-Wise Performance Trend
            </h2>
            <p className="text-xs text-slate-500">Average student score percentage across semesters</p>
          </div>
          <div className="h-64">
            <Line
              options={baseLineOptions}
              data={{
                labels: data.semesterTrend.map((s) => s.semester_name),
                datasets: [
                  {
                    label: 'Average Score (%)',
                    data: data.semesterTrend.map((s) => s.avg_percentage),
                    borderColor: CHART_COLORS.primaryBlue,
                    backgroundColor: 'rgba(29, 78, 216, 0.12)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: 4,
                  },
                ],
              }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Subject-Wise Performance
            </h2>
            <p className="text-xs text-slate-500">Average percentage per subject code</p>
          </div>
          <div className="h-64">
            <Bar
              options={baseBarOptions}
              data={{
                labels: data.subjectPerformance.map((s) => s.code),
                datasets: [
                  {
                    label: 'Average %',
                    data: data.subjectPerformance.map((s) => s.avg_percentage),
                    backgroundColor: CHART_COLORS.royalBlue,
                    borderRadius: 6,
                  },
                ],
              }}
            />
          </div>
        </div>
      </div>

      {/* Distribution Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Attendance Analysis
            </h2>
            <p className="text-xs text-slate-500">
              Subject enrollment distribution across attendance bands
            </p>
          </div>
          <div className="h-60">
            <Doughnut
              options={baseDoughnutOptions}
              data={{
                labels: [
                  'Good (>= 85%)',
                  'Satisfactory (75% - 84%)',
                  'Low (< 75%)',
                ],
                datasets: [
                  {
                    data: [
                      data.attendanceAnalysis.good,
                      data.attendanceAnalysis.satisfactory,
                      data.attendanceAnalysis.low,
                    ],
                    backgroundColor: [
                      CHART_COLORS.emerald,
                      CHART_COLORS.royalBlue,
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

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Pass & Fail Statistics
            </h2>
            <p className="text-xs text-slate-500">
              Subject assessment outcomes (Pass threshold: 40%)
            </p>
          </div>
          <div className="h-60">
            <Doughnut
              options={baseDoughnutOptions}
              data={{
                labels: ['Pass', 'Fail'],
                datasets: [
                  {
                    data: [data.passFailStats.pass, data.passFailStats.fail],
                    backgroundColor: [CHART_COLORS.primaryBlue, CHART_COLORS.crimson],
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
                  },
                ],
              }}
            />
          </div>
        </div>
      </div>

      {/* Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Students Requiring Academic Support
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Full Analysis
            </button>
          </div>
          {data.supportStudents.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              All enrolled students currently meet academic and attendance benchmarks.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-medium text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3 text-right">Avg %</th>
                    <th className="px-4 py-3 text-right">Att %</th>
                    <th className="px-4 py-3">Attention Factor</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.supportStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{st.name}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {st.usn} · {st.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                        {st.overallPercentage}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                        {st.averageAttendance}%
                      </td>
                      <td className="px-4 py-3 text-xs text-amber-800">
                        {st.reasons.join(' · ')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectStudent(st.id)}
                          className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                        >
                          View Profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recently Added Students
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Manage All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">USN</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Dept / Sem</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentlyAddedStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700">
                      {st.usn}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{st.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {st.department} · {st.semester_name} · Sec {st.section}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectStudent(st.id)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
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
