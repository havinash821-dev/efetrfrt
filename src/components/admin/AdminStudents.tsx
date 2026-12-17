import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eye,
  KeyRound,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import type {
  AttendanceRecord,
  MarksRecord,
  Semester,
  StudentAcademicSummary,
  StudentRecord,
} from '../../types';
import { ConfirmModal } from '../CommonUI';

interface StudentProfileDetail {
  student: StudentRecord;
  marks: MarksRecord[];
  attendance: AttendanceRecord[];
  summary: StudentAcademicSummary;
}

export function AdminStudents({
  initialInspectStudentId,
  onClearInspect,
  onNotify,
}: {
  initialInspectStudentId: number | null;
  onClearInspect: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  // Add / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [formUsn, setFormUsn] = useState('');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formDept, setFormDept] = useState('CSE');
  const [formSemId, setFormSemId] = useState<number>(5);
  const [formSection, setFormSection] = useState('A');
  const [formPassword, setFormPassword] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Password Reset Modal
  const [resetTarget, setResetTarget] = useState<StudentRecord | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  // Profile View Modal
  const [profileDetail, setProfileDetail] = useState<StudentProfileDetail | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (semesterFilter) params.set('semester_id', semesterFilter);
      if (deptFilter) params.set('department', deptFilter);

      const [stRows, semRows] = await Promise.all([
        apiFetch<StudentRecord[]>(`/api/admin/students?${params.toString()}`),
        apiFetch<Semester[]>('/api/admin/semesters'),
      ]);
      setStudents(stRows);
      setSemesters(semRows);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }, [search, semesterFilter, deptFilter, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const inspectStudent = useCallback(
    async (id: number) => {
      setProfileLoading(true);
      try {
        const detail = await apiFetch<StudentProfileDetail>(`/api/admin/students/${id}`);
        setProfileDetail(detail);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Failed to load student profile.');
      } finally {
        setProfileLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (initialInspectStudentId) {
      inspectStudent(initialInspectStudentId);
      onClearInspect();
    }
  }, [initialInspectStudentId, inspectStudent, onClearInspect]);

  const openAddModal = () => {
    setEditingStudent(null);
    setFormUsn('');
    setFormName('');
    setFormEmail('');
    setFormPhone('');
    setFormDept('CSE');
    const sem5 = semesters.find((s) => s.semester_number === 5) || semesters[0];
    setFormSemId(sem5 ? sem5.id : 1);
    setFormSection('A');
    setFormPassword('');
    setFormActive(true);
    setFormOpen(true);
  };

  const openEditModal = (st: StudentRecord) => {
    setEditingStudent(st);
    setFormUsn(st.usn);
    setFormName(st.name);
    setFormEmail(st.email);
    setFormPhone(st.phone);
    setFormDept(st.department);
    setFormSemId(st.semester_id);
    setFormSection(st.section);
    setFormPassword('');
    setFormActive(st.is_active === 1);
    setFormOpen(true);
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        usn: formUsn.trim(),
        name: formName.trim(),
        email: formEmail.trim(),
        phone: formPhone.trim(),
        department: formDept.trim(),
        semester_id: Number(formSemId),
        section: formSection.trim(),
        is_active: formActive ? 1 : 0,
        password: formPassword.trim() || undefined,
      };

      if (editingStudent) {
        await apiFetch(`/api/admin/students/${editingStudent.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('success', `Updated student record for ${formName}.`);
      } else {
        await apiFetch('/api/admin/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('success', `Added student ${formName} (${formUsn.toUpperCase()}).`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save student.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/students/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify('success', `Deleted student ${deleteTarget.name} (${deleteTarget.usn}).`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete student.');
    } finally {
      setDeleting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiFetch(`/api/admin/students/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPwd }),
      });
      onNotify('success', `Password updated for ${resetTarget.usn}.`);
      setResetTarget(null);
      setResetPwd('');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to reset password.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Student Management</h1>
          <p className="text-sm text-slate-600">
            Register students, filter cohorts, manage account activation, and inspect individual academic profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add Student</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, USN, or email..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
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
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Semesters</option>
          {semesters.map((sem) => (
            <option key={sem.id} value={sem.id}>
              {sem.name}
            </option>
          ))}
        </select>
      </div>

      {/* Students Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading student records...</div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">No students match your current search or filter criteria.</p>
            <button
              type="button"
              onClick={openAddModal}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              Add First Student
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">USN</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Dept / Sem</th>
                  <th className="px-4 py-3 text-right">Overall %</th>
                  <th className="px-4 py-3 text-right">Attendance</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">
                      {st.usn}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{st.name}</div>
                      <div className="text-xs text-slate-500">
                        {st.email} · {st.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {st.department} · {st.semester_name} · Sec {st.section}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {st.overallPercentage ?? 0}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {st.averageAttendance ?? 0}%
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {st.is_active === 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Deactivated
                        </span>
                      ) : st.is_activated === 1 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Activated
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-amber-700">
                          Pending activation
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => inspectStudent(st.id)}
                          title="View Profile"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(st)}
                          title="Edit Student"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(st);
                            setResetPwd('');
                          }}
                          title="Set / Reset Password"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(st)}
                          title="Delete Student"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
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

      {/* Add / Edit Student Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editingStudent ? 'Edit Student Details' : 'Register New Student'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">USN</label>
                  <input
                    type="text"
                    required
                    value={formUsn}
                    onChange={(e) => setFormUsn(e.target.value)}
                    placeholder="1MS24CS011"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Student Name</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="student@spas.edu"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="9845100199"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={formDept}
                    onChange={(e) => setFormDept(e.target.value)}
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
                    value={formSemId}
                    onChange={(e) => setFormSemId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Section</label>
                  <select
                    value={formSection}
                    onChange={(e) => setFormSection(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {editingStudent
                    ? 'Set New Password (leave blank to keep unchanged)'
                    : 'Initial Password (optional — leave blank for student self-activation)'}
                </label>
                <input
                  type="password"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  minLength={6}
                  placeholder="Min 6 characters"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Account active (can sign in to Student Panel)</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editingStudent ? 'Save Changes' : 'Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Reset Password for {resetTarget.name}
            </h3>
            <p className="mt-1 text-xs font-mono text-slate-500">{resetTarget.usn}</p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetPwd}
                  onChange={(e) => setResetPwd(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Individual Student Profile Drawer/Modal */}
      {(profileDetail || profileLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            {profileLoading || !profileDetail ? (
              <div className="py-10 text-center text-sm text-slate-500">Loading student profile...</div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      {profileDetail.student.name}
                    </h2>
                    <div className="mt-1 text-xs text-slate-600 flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-blue-700">
                        {profileDetail.student.usn}
                      </span>
                      <span>·</span>
                      <span>{profileDetail.student.department}</span>
                      <span>·</span>
                      <span>{profileDetail.student.semester_name}</span>
                      <span>·</span>
                      <span>Section {profileDetail.student.section}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileDetail(null)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Overall %</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {profileDetail.summary.overallPercentage}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Attendance</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {profileDetail.summary.averageAttendance}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Assignments</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {profileDetail.summary.assignmentsCompleted}/{profileDetail.summary.totalAssignments}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Status</div>
                    <div
                      className={`mt-1 text-sm font-semibold ${
                        profileDetail.summary.requiresSupport ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {profileDetail.summary.academicStatus}
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-2">
                    Subject Marks Breakdown
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">Subject</th>
                          <th className="px-3 py-2 text-right">Internal</th>
                          <th className="px-3 py-2 text-right">Exam</th>
                          <th className="px-3 py-2 text-right">Assign</th>
                          <th className="px-3 py-2 text-right">Total</th>
                          <th className="px-3 py-2 text-right">%</th>
                          <th className="px-3 py-2">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {profileDetail.marks.map((m) => (
                          <tr key={m.id}>
                            <td className="px-3 py-2">
                              <span className="font-mono font-medium text-slate-700">{m.subject_code}</span>{' '}
                              · {m.subject_name}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{m.internal_marks}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{m.exam_marks}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{m.assignment_marks}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                              {m.total_marks}/{m.max_marks}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{m.percentage}%</td>
                            <td
                              className={`px-3 py-2 font-semibold ${
                                m.result_status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {m.grade} · {m.result_status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {profileDetail.summary.suggestions.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-800">Academic Notes</div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                      {profileDetail.summary.suggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Student Record"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name} (${deleteTarget.usn}) along with all associated marks, attendance, and assignment submissions?`
            : ''
        }
        confirmLabel="Delete Student"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </div>
  );
}
