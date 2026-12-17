import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import type { Semester, SubjectRecord } from '../../types';
import { ConfirmModal } from '../CommonUI';

export function AdminSubjects({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);
  const [semesterFilter, setSemesterFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectRecord | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [semesterId, setSemesterId] = useState<number>(5);
  const [department, setDepartment] = useState('CSE');
  const [internalMax, setInternalMax] = useState(30);
  const [examMax, setExamMax] = useState(50);
  const [assignmentMax, setAssignmentMax] = useState(20);
  const [credits, setCredits] = useState(4);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SubjectRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSubjects = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (semesterFilter) params.set('semester_id', semesterFilter);
      if (deptFilter) params.set('department', deptFilter);
      const [subRows, semRows] = await Promise.all([
        apiFetch<SubjectRecord[]>(`/api/admin/subjects?${params.toString()}`),
        apiFetch<Semester[]>('/api/admin/semesters'),
      ]);
      setSubjects(subRows);
      setSemesters(semRows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load subjects.');
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, deptFilter, onNotify]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    const sem5 = semesters.find((s) => s.semester_number === 5) || semesters[0];
    setSemesterId(sem5 ? sem5.id : 1);
    setDepartment('CSE');
    setInternalMax(30);
    setExamMax(50);
    setAssignmentMax(20);
    setCredits(4);
    setModalOpen(true);
  };

  const openEdit = (sub: SubjectRecord) => {
    setEditing(sub);
    setCode(sub.code);
    setName(sub.name);
    setSemesterId(sub.semester_id);
    setDepartment(sub.department);
    setInternalMax(sub.internal_max);
    setExamMax(sub.exam_max);
    setAssignmentMax(sub.assignment_max);
    setCredits(sub.credits);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        semester_id: Number(semesterId),
        department,
        internal_max: Number(internalMax),
        exam_max: Number(examMax),
        assignment_max: Number(assignmentMax),
        max_marks: Number(internalMax) + Number(examMax) + Number(assignmentMax),
        credits: Number(credits),
      };

      if (editing) {
        await apiFetch(`/api/admin/subjects/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('success', `Updated subject ${code.toUpperCase()}.`);
      } else {
        await apiFetch('/api/admin/subjects', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('success', `Added subject ${code.toUpperCase()}.`);
      }
      setModalOpen(false);
      await loadSubjects();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save subject.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/subjects/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Deleted subject ${deleteTarget.code}.`);
      setDeleteTarget(null);
      await loadSubjects();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete subject.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Subject Management</h1>
          <p className="text-sm text-slate-600">
            Configure curriculum subjects, semester assignments, mark allocations, and academic credits.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add Subject</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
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

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading subjects...</div>
        ) : subjects.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No subjects found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Subject Code</th>
                  <th className="px-4 py-3">Subject Name</th>
                  <th className="px-4 py-3">Department / Semester</th>
                  <th className="px-4 py-3 text-right">Max Marks (Int / Exam / Asg)</th>
                  <th className="px-4 py-3 text-right">Credits</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {sub.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{sub.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {sub.department} · {sub.semester_name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {sub.max_marks} ({sub.internal_max} / {sub.exam_max} / {sub.assignment_max})
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {sub.credits}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(sub)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                          title="Edit Subject"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sub)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                          title="Delete Subject"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editing ? 'Edit Subject' : 'Add Subject'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject Code</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="BCS505"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Credits</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    required
                    value={credits}
                    onChange={(e) => setCredits(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Distributed Systems"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="CSE">CSE</option>
                    <option value="ISE">ISE</option>
                    <option value="ECE">ECE</option>
                    <option value="AIML">AIML</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
                  <select
                    value={semesterId}
                    onChange={(e) => setSemesterId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Internal Max</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={internalMax}
                    onChange={(e) => setInternalMax(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Exam Max</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={examMax}
                    onChange={(e) => setExamMax(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assign Max</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={assignmentMax}
                    onChange={(e) => setAssignmentMax(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="text-xs text-slate-500">
                Total Maximum Marks:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {Number(internalMax) + Number(examMax) + Number(assignmentMax)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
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
                  {saving ? 'Saving...' : editing ? 'Save Subject' : 'Create Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Subject"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.code} (${deleteTarget.name})? Associated marks, attendance, and assignment records for this subject will also be removed.`
            : ''
        }
        confirmLabel="Delete Subject"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </div>
  );
}
