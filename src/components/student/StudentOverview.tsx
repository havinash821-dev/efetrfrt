import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import {
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { baseBarOptions, baseLineOptions, CHART_COLORS } from '../../utils/chartSetup';
import type {
  AttendanceRecord,
  MarksRecord,
  StudentAcademicSummary,
  StudentUser,
} from '../../types';

interface StudentOverviewPayload {
  student: StudentUser;
  summary: StudentAcademicSummary;
  subjectMarks: MarksRecord[];
  semesterTrends: Array<{ semester_number: number; semester_name: string; avg_percentage: number }>;
  subjectAttendance: AttendanceRecord[];
}

export function StudentOverview({
  onNavigate,
}: {
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<StudentOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<StudentOverviewPayload>('/api/student/overview')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">Loading your academic overview...</div>;
  }

  const { student, summary } = data;

  return (
    <div className="space-y-6">
      {/* Student Identity Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{student.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="font-mono font-semibold text-blue-700">{student.usn}</span>
            <span aria-hidden="true">·</span>
            <span>{student.department}</span>
            <span aria-hidden="true">·</span>
            <span>{student.semester_name}</span>
            <span aria-hidden="true">·</span>
            <span>Section {student.section}</span>
          </div>
        </div>
        <div className="text-left md:text-right">
          <div className="text-xs text-slate-500">Academic Performance Status</div>
          <div
            className={`mt-0.5 text-base font-bold ${
              summary.requiresSupport ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {summary.academicStatus}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('marks')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Overall Percentage</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {summary.overallPercentage}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.passedSubjects} passed · {summary.failedSubjects} failed
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Average Attendance</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  summary.averageAttendance < 75 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {summary.averageAttendance}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.averageAttendance >= 75 ? 'Meets 75% threshold' : 'Below 75% threshold'}
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <CalendarCheck className="h-5 w-5" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('assignments')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Assignment Performance</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {summary.assignmentAveragePercentage}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {summary.assignmentsCompleted}/{summary.totalAssignments} completed
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ClipboardCheck className="h-5 w-5" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analysis')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">Subjects Evaluated</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.subjectMarks.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">{student.semester_name}</div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Award className="h-5 w-5" />
            </div>
          </div>
        </button>
      </div>

      {/* Graphical Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Subject-Wise Score Summary
              </h2>
              <p className="text-xs text-slate-500">Current semester percentage per subject</p>
            </div>
            <BookOpen className="h-4 w-4 text-blue-700" />
          </div>
          <div className="h-64">
            <Bar
              options={baseBarOptions}
              data={{
                labels: data.subjectMarks.map((m) => m.subject_code),
                datasets: [
                  {
                    label: 'Score %',
                    data: data.subjectMarks.map((m) => m.percentage),
                    backgroundColor: data.subjectMarks.map((m) =>
                      m.percentage >= 40 ? CHART_COLORS.primaryBlue : CHART_COLORS.crimson
                    ),
                    borderRadius: 6,
                  },
                ],
              }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Semester-Wise Progress Trend
            </h2>
            <p className="text-xs text-slate-500">Average percentage across completed semesters</p>
          </div>
          <div className="h-64">
            <Line
              options={baseLineOptions}
              data={{
                labels: data.semesterTrends.map((t) => t.semester_name),
                datasets: [
                  {
                    label: 'Semester Average %',
                    data: data.semesterTrends.map((t) => t.avg_percentage),
                    borderColor: CHART_COLORS.primaryBlue,
                    backgroundColor: 'rgba(29, 78, 216, 0.12)',
                    fill: true,
                    tension: 0.3,
                  },
                ],
              }}
            />
          </div>
        </div>
      </div>

      {/* Recommendations Strip */}
      {summary.suggestions.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Academic Improvement Notes
          </h2>
          <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
            {summary.suggestions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
