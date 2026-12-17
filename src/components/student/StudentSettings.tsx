import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Save, User } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import type { StudentUser } from '../../types';

export function StudentSettings({
  onProfileUpdated,
  onNotify,
}: {
  onProfileUpdated: (user: StudentUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [profile, setProfile] = useState<StudentUser | null>(null);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    apiFetch<StudentUser>('/api/student/profile').then((res) => {
      setProfile(res);
      setEmail(res.email);
      setPhone(res.phone);
    });
  }, []);

  const handleSaveContact = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ email, phone }),
      });
      if (profile) {
        const updated = { ...profile, email, phone };
        setProfile(updated);
        onProfileUpdated(updated);
      }
      onNotify('success', 'Updated your contact information.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update contact details.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      onNotify('error', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('error', 'New passwords do not match.');
      return;
    }
    try {
      await apiFetch('/api/student/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify('success', 'Password changed successfully.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to change password.');
    }
  };

  if (!profile) {
    return <div className="p-8 text-sm text-slate-500">Loading profile...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          My Profile & Settings
        </h1>
        <p className="text-sm text-slate-600">
          View institutional enrollment records, update permitted contact details, and manage your password.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveContact} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <User className="h-4 w-4 text-blue-700" />
            <span>Student Profile Details</span>
          </h2>

          <div className="grid grid-cols-2 gap-3 text-sm rounded-lg border border-slate-100 bg-slate-50 p-3.5">
            <div>
              <div className="text-xs text-slate-500">Full Name</div>
              <div className="font-semibold text-slate-900">{profile.name}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">USN</div>
              <div className="font-mono font-semibold text-blue-700">{profile.usn}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Department</div>
              <div className="font-medium text-slate-800">{profile.department}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Semester & Section</div>
              <div className="font-medium text-slate-800">
                {profile.semester_name} · Section {profile.section}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email Address (Editable)
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Phone Number (Editable)
            </label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <Save className="h-4 w-4" />
            <span>Save Contact Details</span>
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-700" />
            <span>Change Password</span>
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
              New Password (min 6 characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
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
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
