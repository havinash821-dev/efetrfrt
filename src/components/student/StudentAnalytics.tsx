import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { CheckCircle2, Lightbulb, TrendingUp } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { baseBarOptions, baseLineOptions, CHART_COLORS } from '../../utils/chartSetup';
import type { StudentAcademicSummary } from '../../types';

interface StudentAnalyticsPayload {
  summary: StudentAcademicSummary;
  subjectComparison: Array<{
    code: string;
    name: string;
    percentage: number;
    attendance_percentage: number;
    grade: string;
  }>;
  semesterTrend: Array<{
    semester_number: number;
    semester_name: string;
    avg_percentage: number;
  }>;
}

export function StudentAnalytics() {
  const [data, setData] = useState<StudentAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<StudentAnalyticsPayload>('/api/student/analytics')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">Analyzing your academic trends...</div>;
  }

  const { summary, subjectComparison, semesterTrend } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          My Performance Analysis
        </h1>
        <p className="text-sm text-slate-600">
          Subject comparison, semester progression, attendance correlation, and improvement guidance.
        </p>
      </div>

      {/* Attendance vs Marks Comparison + Semester Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
            Attendance vs Academic Performance by Subject
          </h2>
          <div className="h-72">
            <Bar
              options={{
                ...baseBarOptions,
                plugins: { ...baseBarOptions.plugins, legend: { display: true } },
              }}
              data={{
                labels: subjectComparison.map((s) => s.code),
                datasets: [
                  {
                    label: 'Marks %',
                    data: subjectComparison.map((s) => s.percentage),
                    backgroundColor: CHART_COLORS.primaryBlue,
                    borderRadius: 5,
                  },
                  {
                    label: 'Attendance %',
                    data: subjectComparison.map((s) => s.attendance_percentage),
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
            Semester-Wise Performance Trend
          </h2>
          <div className="h-72">
            <Line
              options={baseLineOptions}
              data={{
                labels: semesterTrend.map((t) => t.semester_name),
                datasets: [
                  {
                    label: 'Average %',
                    data: semesterTrend.map((t) => t.avg_percentage),
                    borderColor: CHART_COLORS.primaryBlue,
                    backgroundColor: 'rgba(29, 78, 216, 0.1)',
                    fill: true,
                    tension: 0.3,
                  },
                ],
              }}
            />
          </div>
        </div>
      </div>

      {/* Strengths, Improvement Areas, and Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Academic Strengths (&ge;75%)</span>
          </h2>
          {summary.strengths.length === 0 ? (
            <p className="text-xs text-slate-500">Aim for 75%+ in upcoming assessments to build core strengths.</p>
          ) : (
            <ul className="space-y-1.5 text-sm text-slate-700">
              {summary.strengths.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-amber-600" />
            <span>Areas for Improvement (&lt;55%)</span>
          </h2>
          {summary.improvementAreas.length === 0 ? (
            <p className="text-xs text-emerald-700 font-medium">
              No subjects currently below 55%. Keep up the momentum.
            </p>
          ) : (
            <ul className="space-y-1.5 text-sm text-amber-800">
              {summary.improvementAreas.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-blue-700" />
            <span>Actionable Suggestions</span>
          </h2>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 leading-relaxed">
            {summary.suggestions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
