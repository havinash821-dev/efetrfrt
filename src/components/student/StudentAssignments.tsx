import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, Clock, FileUp, Upload } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import type { AssignmentRecord } from '../../types';

export function StudentAssignments({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSubmit, setActiveSubmit] = useState<AssignmentRecord | null>(null);
  const [subText, setSubText] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileData, setFileData] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiFetch<AssignmentRecord[]>('/api/student/assignments');
      setAssignments(rows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      onNotify('error', 'Please choose a file smaller than 2 MB.');
      return;
    }
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setFileData(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSubmit) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/student/assignments/${activeSubmit.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          submission_text: subText.trim(),
          file_name: fileName || undefined,
          file_data: fileData || undefined,
        }),
      });
      onNotify('success', `Submitted "${activeSubmit.title}".`);
      setActiveSubmit(null);
      setSubText('');
      setFileName('');
      setFileData('');
      await loadAssignments();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">My Assignments</h1>
        <p className="text-sm text-slate-600">
          View assigned subject tasks, deadlines, evaluation scores, and upload submissions.
        </p>
      </div>

      {loading ? (
        <div className="p-8 text-sm text-slate-500">Loading your assignments...</div>
      ) : assignments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No assignments assigned to your semester and department yet.
        </div>
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => {
            const evaluated = a.submission_status === 'Evaluated';
            const submitted = a.submission_status === 'Submitted' || a.submission_status === 'Late';
            return (
              <div
                key={a.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-blue-700">{a.subject_code}</span>
                    <span>·</span>
                    <span>{a.subject_name}</span>
                    <span>·</span>
                    <span className="font-mono">Due {a.deadline}</span>
                  </div>
                  <h2 className="font-display text-base font-semibold text-slate-900">{a.title}</h2>
                  <p className="text-sm text-slate-600">{a.description}</p>
                  {a.feedback && (
                    <p className="text-xs text-slate-700 pt-1">
                      <span className="font-semibold">Faculty Remarks:</span> {a.feedback}
                    </p>
                  )}
                  {a.file_name && (
                    <p className="text-xs font-mono text-blue-700 pt-0.5">
                      Uploaded: {a.file_name}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap lg:flex-col items-start lg:items-end gap-2 shrink-0">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {evaluated ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Evaluated: {a.score}/{a.max_score}
                      </span>
                    ) : submitted ? (
                      <span className="inline-flex items-center gap-1 text-blue-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {a.submission_status}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Clock className="h-3.5 w-3.5" />
                        Pending Submission
                      </span>
                    )}
                  </div>

                  {!evaluated && a.allow_submission === 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubmit(a);
                        setSubText(a.submission_text || '');
                        setFileName(a.file_name || '');
                        setFileData('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{submitted ? 'Update Submission' : 'Upload Assignment'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Submit Assignment
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {activeSubmit.subject_code} — {activeSubmit.title}
            </p>
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Submission Summary / Notes
                </label>
                <textarea
                  rows={3}
                  value={subText}
                  onChange={(e) => setSubText(e.target.value)}
                  placeholder="Describe your work, repository notes, or methodology..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Attach Document (PDF, DOC, ZIP, TXT — max 2 MB)
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3.5 py-3 text-xs text-slate-600 hover:border-blue-400 cursor-pointer">
                  <FileUp className="h-4 w-4 text-blue-700" />
                  <span>{fileName ? `Selected: ${fileName}` : 'Choose a file to attach'}</span>
                  <input type="file" onChange={handleFileChange} className="hidden" />
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveSubmit(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
