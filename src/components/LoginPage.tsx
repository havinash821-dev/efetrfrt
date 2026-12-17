import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiFetch, ApiError, setAuthToken } from '../utils/api';
import type { AuthSession, UserRole } from '../types';
import { BrandLogo } from './CommonUI';

interface AuthStatusResponse {
  adminNeedsSetup: boolean;
  adminIdentifierHint: string;
  sampleStudents: Array<{
    usn: string;
    name: string;
    email: string;
    department: string;
    semester_number: number;
    is_activated: number;
  }>;
}

type AuthPanelMode = 'login' | 'activate-student' | 'forgot-password';

export function LoginPage({
  onLoginSuccess,
}: {
  onLoginSuccess: (session: AuthSession) => void;
}) {
  const [role, setRole] = useState<UserRole>('admin');
  const [panelMode, setPanelMode] = useState<AuthPanelMode>('login');
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [imageError, setImageError] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run admin setup
  const [setupName, setSetupName] = useState('Dr. Rajesh Nair');
  const [setupEmail, setSetupEmail] = useState('admin@spas.edu');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // Student activation
  const [actUsn, setActUsn] = useState('');
  const [actEmail, setActEmail] = useState('');
  const [actPassword, setActPassword] = useState('');
  const [actConfirm, setActConfirm] = useState('');

  // Forgot password
  const [fpUsn, setFpUsn] = useState('');
  const [fpEmail, setFpEmail] = useState('');
  const [fpPhone, setFpPhone] = useState('');
  const [fpNewPassword, setFpNewPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<AuthStatusResponse>('/api/auth/status')
      .then((res) => {
        setStatus(res);
        setIdentifier(res.adminIdentifierHint || 'admin@spas.edu');
      })
      .catch(() => {
        // Silent fallback if backend warming
      });
  }, []);

  const switchRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setPanelMode('login');
    setError(null);
    setInfoMessage(null);
    setPassword('');
    if (nextRole === 'admin') {
      setIdentifier(status?.adminIdentifierHint || 'admin@spas.edu');
    } else {
      setIdentifier('');
    }
  };

  const handleAdminSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword.length < 8) {
      setError('Administrator password must be at least 8 characters long.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<AuthSession>('/api/auth/admin-setup', {
        method: 'POST',
        body: JSON.stringify({
          name: setupName,
          email: setupEmail,
          password: setupPassword,
        }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete admin setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!identifier.trim() || !password) {
      setError('Please enter both your identifier and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          role,
        }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NEEDS_ACTIVATION') {
        const matched = status?.sampleStudents.find(
          (s) => s.usn.toLowerCase() === String(err.data?.usn || '').toLowerCase()
        );
        setActUsn(String(err.data?.usn || identifier));
        if (matched) setActEmail(matched.email);
        setPanelMode('activate-student');
        setInfoMessage('This student account is awaiting initial password activation.');
      } else {
        setError(err instanceof Error ? err.message : 'Invalid credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStudentActivate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!actUsn.trim() || !actEmail.trim() || actPassword.length < 6) {
      setError('USN, registered email, and a password of at least 6 characters are required.');
      return;
    }
    if (actPassword !== actConfirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<AuthSession>('/api/auth/student-activate', {
        method: 'POST',
        body: JSON.stringify({
          usn: actUsn.trim(),
          email: actEmail.trim(),
          password: actPassword,
        }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate student account.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    setLoading(true);
    try {
      const res = await apiFetch<{ resetCompleted?: boolean; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({
            role,
            usn: fpUsn.trim(),
            email: fpEmail.trim(),
            phone: fpPhone.trim() || undefined,
            newPassword: fpNewPassword || undefined,
          }),
        }
      );
      setInfoMessage(res.message);
      if (res.resetCompleted) {
        setPanelMode('login');
        setIdentifier(fpUsn.trim());
        setFpPhone('');
        setFpNewPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password recovery request failed.');
    } finally {
      setLoading(false);
    }
  };

  const prefillSampleStudent = (s: AuthStatusResponse['sampleStudents'][number]) => {
    setRole('student');
    setError(null);
    setInfoMessage(null);
    if (s.is_activated === 1) {
      setPanelMode('login');
      setIdentifier(s.usn);
    } else {
      setPanelMode('activate-student');
      setActUsn(s.usn);
      setActEmail(s.email);
      setInfoMessage(`Selected ${s.name} (${s.usn}). Choose a password below to activate and sign in.`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12 items-stretch">
      {/* Left Architectural Hero Column */}
      <div className="relative lg:col-span-5 bg-blue-950 text-white flex flex-col justify-between overflow-hidden min-h-[280px] lg:min-h-screen">
        {!imageError && (
          <img
            src="/src/assets/images/spas_login_campus_1797503836476.jpg"
            alt="University engineering library and academic analytics center"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-blue-950 via-blue-950/80 to-blue-900/55"
          aria-hidden="true"
        />

        <div className="relative z-10 p-8 lg:p-10">
          <BrandLogo light />
        </div>

        <div className="relative z-10 p-8 lg:p-10 space-y-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-blue-200">
              Institutional Academic Analytics
            </p>
            <h1 className="mt-2 font-display text-2xl lg:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Student Performance Analysis System
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-blue-100/90 max-w-md">
              Unified academic record management, continuous assessment tracking, attendance monitoring, and exportable performance reports for faculty administrators and students.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-5">
            <div>
              <div className="font-mono text-lg font-semibold text-white tabular-nums">9</div>
              <div className="text-xs text-blue-200">Relational Tables</div>
            </div>
            <div>
              <div className="font-mono text-lg font-semibold text-white tabular-nums">RBAC</div>
              <div className="text-xs text-blue-200">Role-Isolated</div>
            </div>
            <div>
              <div className="font-mono text-lg font-semibold text-white tabular-nums">PDF/XLSX</div>
              <div className="text-xs text-blue-200">Live Reports</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Workspace */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-white">
        <div className="w-full max-w-md space-y-7">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Sign in to Academic Portal
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Select your institutional role to access your workspace.
            </p>
          </div>

          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchRole('admin')}
              className={`flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                role === 'admin'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Admin Panel</span>
            </button>
            <button
              type="button"
              onClick={() => switchRole('student')}
              className={`flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                role === 'student'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span>Student Panel</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-blue-700" />
              <span>{infoMessage}</span>
            </div>
          )}

          {/* First-run Admin Setup */}
          {role === 'admin' && status?.adminNeedsSetup && panelMode === 'login' ? (
            <form onSubmit={handleAdminSetup} className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Initial Administrator Account Setup
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Set the administrator password to claim the database admin account and open the dashboard.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Create Password (min 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Choose administrator password"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                {loading ? 'Creating Admin Session...' : 'Save Admin Password & Sign In'}
              </button>
            </form>
          ) : panelMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {role === 'admin' ? 'Username or Email' : 'USN or Registered Email'}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === 'admin' ? 'admin@spas.edu or admin' : 'e.g. 1MS24CS001'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPanelMode('forgot-password');
                      setError(null);
                      setInfoMessage(null);
                    }}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                <Lock className="h-4 w-4" />
                <span>{loading ? 'Signing in...' : `Sign In as ${role === 'admin' ? 'Administrator' : 'Student'}`}</span>
              </button>

              {role === 'student' && (
                <div className="flex items-center justify-between pt-1 text-xs text-slate-600">
                  <span>First time logging in?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPanelMode('activate-student');
                      setError(null);
                      setInfoMessage(null);
                    }}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Activate Student Account
                  </button>
                </div>
              )}
            </form>
          ) : panelMode === 'activate-student' ? (
            <form onSubmit={handleStudentActivate} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-blue-700" />
                  <span>Activate Student Account</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setPanelMode('login');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Login</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  University Seat Number (USN)
                </label>
                <input
                  type="text"
                  required
                  value={actUsn}
                  onChange={(e) => setActUsn(e.target.value)}
                  placeholder="e.g. 1MS24CS001"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Registered Institutional Email
                </label>
                <input
                  type="email"
                  required
                  value={actEmail}
                  onChange={(e) => setActEmail(e.target.value)}
                  placeholder="student@spas.edu"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Set Password (min 6 chars)
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={actPassword}
                    onChange={(e) => setActPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={actConfirm}
                    onChange={(e) => setActConfirm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                {loading ? 'Activating Account...' : 'Activate & Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Password Recovery
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setPanelMode('login');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Login</span>
                </button>
              </div>

              {role === 'admin' ? (
                <p className="text-sm text-slate-600 leading-relaxed">
                  Administrator password changes are restricted to authenticated Admin Settings sessions or server environment secret configuration (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">ADMIN_PASSCODE</code>).
                </p>
              ) : (
                <>
                  <p className="text-xs text-slate-600">
                    Enter your USN and email to log a reset request with the Admin, or include your registered phone number to reset immediately.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">USN</label>
                      <input
                        type="text"
                        required
                        value={fpUsn}
                        onChange={(e) => setFpUsn(e.target.value)}
                        placeholder="1MS24CS001"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Registered Email</label>
                      <input
                        type="email"
                        required
                        value={fpEmail}
                        onChange={(e) => setFpEmail(e.target.value)}
                        placeholder="student@spas.edu"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Registered Phone (optional)
                      </label>
                      <input
                        type="text"
                        value={fpPhone}
                        onChange={(e) => setFpPhone(e.target.value)}
                        placeholder="For instant verification"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        New Password (if phone entered)
                      </label>
                      <input
                        type="password"
                        value={fpNewPassword}
                        onChange={(e) => setFpNewPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                  >
                    {loading ? 'Submitting...' : fpPhone ? 'Verify & Reset Password' : 'Submit Reset Request'}
                  </button>
                </>
              )}
            </form>
          )}

          {/* Sample Student Directory for Initial Testing */}
          {role === 'student' && status && status.sampleStudents.length > 0 && (
            <div className="border-t border-slate-200 pt-5">
              <div className="text-xs font-semibold text-slate-700 mb-2.5">
                Sample Student Records (Click to prefill)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {status.sampleStudents.slice(0, 4).map((s) => (
                  <button
                    key={s.usn}
                    type="button"
                    onClick={() => prefillSampleStudent(s)}
                    className="text-left rounded-lg border border-slate-200 px-3 py-2 hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {s.usn}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {s.department} · Sem {s.semester_number}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-slate-800 truncate">
                      {s.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{s.email}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
