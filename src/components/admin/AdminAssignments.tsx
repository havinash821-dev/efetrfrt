import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardCheck, Edit3, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import type { AssignmentRecord, SubjectRecord } from '../../types';
import { ConfirmModal } from '../CommonUI';

interface SubmissionRow {
  student_id: number;
  usn: string;
  student_name: string;
  section: string;
  submission_id: number | null;
  submission_text: string | null;
  file_name: string | null;
  status: string;
  score: number | null;
  feedback: string | null;
  submitted_at: string | null;
}

export function AdminAssignments({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Create / Edit assignment modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentRecord | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState<number | ''>('');
  const [maxScore, setMaxScore] = useState(20);
  const [deadline, setDeadline] = useState('2026-12-30');
  const [allowSubmission, setAllowSubmission] = useState(true);
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AssignmentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Submissions Drawer
  const [activeAssignment, setActiveAssignment] = useState<AssignmentRecord | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [scoreDrafts, setScoreDrafts] = useState<Record<number, string>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<number, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [asgRows, subRows] = await Promise.all([
        apiFetch<AssignmentRecord[]>('/api/admin/assignments'),
        apiFetch<SubjectRecord[]>('/api/admin/subjects'),
      ]);
      setAssignments(asgRows);
      setSubjects(subRows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setSubjectId(subjects[0]?.id ?? '');
    setMaxScore(20);
    setDeadline('2026-12-30');
    setAllowSubmission(true);
    setModalOpen(true);
  };

  const openEdit = (a: AssignmentRecord) => {
    setEditing(a);
    setTitle(a.title);
    setDescription(a.description);
    setSubjectId(a.subject_id);
    setMaxScore(a.max_score);
    setDeadline(a.deadline);
    setAllowSubmission(a.allow_submission === 1);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!subjectId) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        subject_id: Number(subjectId),
        max_score: Number(maxScore),
        deadline,
        allow_submission: allowSubmission,
      };
      if (editing) {
        await apiFetch(`/api/admin/assignments/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('success', 'Updated assignment.');
      } else {
        await apiFetch('/api/admin/assignments', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('success', 'Created new assignment.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/assignments/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', 'Deleted assignment.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete assignment.');
    } finally {
      setDeleting(false);
    }
  };

  const openSubmissions = async (a: AssignmentRecord) => {
    setActiveAssignment(a);
    setSubLoading(true);
    try {
      const res = await apiFetch<{ submissions: SubmissionRow[] }>(
        `/api/admin/assignments/${a.id}/submissions`
      );
      setSubmissions(res.submissions);
      const scores: Record<number, string> = {};
      const feeds: Record<number, string> = {};
      res.submissions.forEach((s) => {
        scores[s.student_id] = s.score !== null ? String(s.score) : '';
        feeds[s.student_id] = s.feedback ?? '';
      });
      setScoreDrafts(scores);
      setFeedbackDrafts(feeds);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load submissions.');
    } finally {
      setSubLoading(false);
    }
  };

  const gradeSubmission = async (studentId: number) => {
    if (!activeAssignment) return;
    const rawScore = scoreDrafts[studentId];
    if (rawScore === undefined || rawScore === '') {
      onNotify('error', 'Enter a numeric score before grading.');
      return;
    }

    try {
      await apiFetch(`/api/admin/assignments/${activeAssignment.id}/grade`, {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId,
          score: Number(rawScore),
          feedback: feedbackDrafts[studentId] || '',
        }),
      });
      onNotify('success', 'Saved assignment score.');
      await openSubmissions(activeAssignment);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save grade.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Assignment Management</h1>
          <p className="text-sm text-slate-600">
            Create subject assignments, set submission deadlines, track completion, and evaluate student work.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Create Assignment</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading assignments...</div>
        ) : assignments.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No assignments created yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Assignment</th>
                  <th className="px-4 py-3">Subject / Sem</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3 text-right">Max Score</th>
                  <th className="px-4 py-3 text-right">Completion</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{a.title}</div>
                      <div className="text-xs text-slate-500 line-clamp-1 max-w-md">{a.description}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <span className="font-mono font-semibold text-blue-700">{a.subject_code}</span> ·{' '}
                      {a.semester_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{a.deadline}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{a.max_score}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {a.submitted_count ?? 0}/{a.eligible_students ?? 0} submitted ·{' '}
                      {a.evaluated_count ?? 0} graded
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSubmissions(a)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          <span>Grade</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit Assignment"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(a)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                          title="Delete Assignment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Assignment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editing ? 'Edit Assignment' : 'Create Assignment'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Assignment Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Task Instructions</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <select
                    required
                    value={subjectId}
                    onChange={(e) => setSubjectId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Max Score</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={maxScore}
                    onChange={(e) => setMaxScore(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Deadline</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSubmission}
                  onChange={(e) => setAllowSubmission(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>Allow online student file/text submission</span>
              </label>
              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submissions & Grading Modal */}
      {activeAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {activeAssignment.title}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {activeAssignment.subject_code} · Max Score: {activeAssignment.max_score} · Deadline:{' '}
                  {activeAssignment.deadline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAssignment(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {subLoading ? (
              <div className="py-8 text-center text-sm text-slate-500">Loading submissions...</div>
            ) : submissions.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No eligible students found in this subject&apos;s semester and department.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5">Student</th>
                      <th className="px-3 py-2.5">Submission</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 w-24">Score</th>
                      <th className="px-3 py-2.5">Feedback</th>
                      <th className="px-3 py-2.5 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {submissions.map((s) => (
                      <tr key={s.student_id}>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900">{s.student_name}</div>
                          <div className="font-mono text-slate-500">{s.usn}</div>
                        </td>
                        <td className="px-3 py-2.5 max-w-xs">
                          {s.submission_text || s.file_name ? (
                            <div className="space-y-0.5">
                              {s.file_name && (
                                <div className="font-mono text-[11px] text-blue-700">{s.file_name}</div>
                              )}
                              {s.submission_text && (
                                <div className="text-slate-600 line-clamp-2">{s.submission_text}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">No submission uploaded</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`font-semibold ${
                              s.status === 'Evaluated'
                                ? 'text-emerald-700'
                                : s.status === 'Submitted'
                                ? 'text-blue-700'
                                : s.status === 'Late'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={0}
                            max={activeAssignment.max_score}
                            step="0.5"
                            value={scoreDrafts[s.student_id] ?? ''}
                            onChange={(e) =>
                              setScoreDrafts((prev) => ({ ...prev, [s.student_id]: e.target.value }))
                            }
                            placeholder={`/${activeAssignment.max_score}`}
                            className="w-20 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={feedbackDrafts[s.student_id] ?? ''}
                            onChange={(e) =>
                              setFeedbackDrafts((prev) => ({ ...prev, [s.student_id]: e.target.value }))
                            }
                            placeholder="Optional remarks"
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => gradeSubmission(s.student_id)}
                            className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Save</span>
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
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Assignment"
        message={deleteTarget ? `Delete "${deleteTarget.title}" and all student submission records for it?` : ''}
        confirmLabel="Delete Assignment"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </div>
  );
}
