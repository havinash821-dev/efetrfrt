import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Save, UserCog } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import type { AdminUser } from '../../types';

interface ResetRequestRow {
  id: number;
  usn: string;
  email: string;
  status: string;
  requested_at: string;
  student_id: number | null;
  student_name: string | null;
}

export function AdminSettings({
  onProfileUpdated,
  onNotify,
  onOpenStudents,
}: {
  onProfileUpdated: (name: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onOpenStudents: () => void;
}) {
  const [profile, setProfile] = useState<AdminUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [phone, setPhone] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [resetRequests, setResetRequests] = useState<ResetRequestRow[]>([]);

  const loadSettings = useCallback(async () => {
    try {
      const [prof, reqs] = await Promise.all([
        apiFetch<AdminUser>('/api/admin/profile'),
        apiFetch<ResetRequestRow[]>('/api/admin/reset-requests'),
      ]);
      setProfile(prof);
      setName(prof.name);
      setEmail(prof.email);
      setDepartment(prof.department);
      setDesignation(prof.designation);
      setPhone(prof.phone || '');
      setResetRequests(reqs);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load admin settings.');
    }
  }, [onNotify]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, email, department, designation, phone }),
      });
      onProfileUpdated(name);
      onNotify('success', 'Administrator profile updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      onNotify('error', 'New administrator password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('error', 'Passwords do not match.');
      return;
    }
    try {
      await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify('success', 'Administrator password changed successfully.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to change password.');
    }
  };

  if (!profile) {
    return <div className="p-8 text-sm text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Admin Profile & Settings
        </h1>
        <p className="text-sm text-slate-600">
          Update administrator details, rotate credentials, and review student password reset requests.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <UserCog className="h-4 w-4 text-blue-700" />
            <span>Administrator Profile</span>
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Save className="h-4 w-4" />
              <span>Save Profile</span>
            </button>
          </div>
        </form>

        <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-700" />
            <span>Change Administrator Password</span>
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              New Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="pt-2">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>

      {/* Student Password Reset Requests */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Student Password Reset Requests
          </h2>
          <button
            type="button"
            onClick={onOpenStudents}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Manage Student Accounts
          </button>
        </div>
        {resetRequests.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No password reset requests logged.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">USN</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Requested At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resetRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">{r.usn}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.student_name || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.email}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{r.status}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                      {r.requested_at}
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
