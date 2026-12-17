import { useCallback, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Settings,
  User,
  Users,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './utils/api';
import type { AdminUser, AuthSession, StudentUser, ToastMessage } from './types';
import { ToastContainer } from './components/CommonUI';
import { LoginPage } from './components/LoginPage';
import { DashboardShell, type NavItem } from './components/DashboardShell';

import { AdminOverview } from './components/admin/AdminOverview';
import { AdminStudents } from './components/admin/AdminStudents';
import { AdminSubjects } from './components/admin/AdminSubjects';
import { AdminMarks } from './components/admin/AdminMarks';
import { AdminAttendance } from './components/admin/AdminAttendance';
import { AdminAssignments } from './components/admin/AdminAssignments';
import { AdminAnalytics } from './components/admin/AdminAnalytics';
import { AdminReports } from './components/admin/AdminReports';
import { AdminSettings } from './components/admin/AdminSettings';

import { StudentOverview } from './components/student/StudentOverview';
import { StudentMarks } from './components/student/StudentMarks';
import { StudentAttendance } from './components/student/StudentAttendance';
import { StudentAssignments } from './components/student/StudentAssignments';
import { StudentAnalytics } from './components/student/StudentAnalytics';
import { StudentReports } from './components/student/StudentReports';
import { StudentSettings } from './components/student/StudentSettings';

const ADMIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Student Management', icon: Users },
  { id: 'subjects', label: 'Subject Management', icon: BookOpen },
  { id: 'marks', label: 'Marks Management', icon: FileSpreadsheet },
  { id: 'attendance', label: 'Attendance Management', icon: CalendarCheck },
  { id: 'assignments', label: 'Assignment Management', icon: ClipboardList },
  { id: 'analytics', label: 'Performance Analysis', icon: BarChart3 },
  { id: 'reports', label: 'Reports & Exports', icon: FileText },
  { id: 'settings', label: 'Profile & Settings', icon: Settings },
];

const STUDENT_NAV: NavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'marks', label: 'My Marks', icon: Award },
  { id: 'attendance', label: 'My Attendance', icon: CalendarCheck },
  { id: 'assignments', label: 'My Assignments', icon: ClipboardList },
  { id: 'analysis', label: 'Performance Analysis', icon: BarChart3 },
  { id: 'reports', label: 'My Reports', icon: FileText },
  { id: 'profile', label: 'Profile & Settings', icon: User },
];

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [inspectStudentId, setInspectStudentId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLoginSuccess = (nextSession: AuthSession) => {
    setSession(nextSession);
    setActiveTab('overview');
    setInspectStudentId(null);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setSession(null);
    setActiveTab('overview');
    setInspectStudentId(null);
  };

  const handleInspectStudent = (studentId: number) => {
    setInspectStudentId(studentId);
    setActiveTab('students');
  };

  if (!session) {
    return (
      <>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (session.role === 'admin') {
    const adminUser = session.user as AdminUser;
    return (
      <>
        <DashboardShell
          role="admin"
          userName={adminUser.name}
          userSubtitle={adminUser.designation || 'Administrator'}
          navItems={ADMIN_NAV}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onLogout={handleLogout}
        >
          {activeTab === 'overview' && (
            <AdminOverview
              onInspectStudent={handleInspectStudent}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'students' && (
            <AdminStudents
              initialInspectStudentId={inspectStudentId}
              onClearInspect={() => setInspectStudentId(null)}
              onNotify={notify}
            />
          )}
          {activeTab === 'subjects' && <AdminSubjects onNotify={notify} />}
          {activeTab === 'marks' && <AdminMarks onNotify={notify} />}
          {activeTab === 'attendance' && <AdminAttendance onNotify={notify} />}
          {activeTab === 'assignments' && <AdminAssignments onNotify={notify} />}
          {activeTab === 'analytics' && (
            <AdminAnalytics onInspectStudent={handleInspectStudent} />
          )}
          {activeTab === 'reports' && <AdminReports onNotify={notify} />}
          {activeTab === 'settings' && (
            <AdminSettings
              onProfileUpdated={(updatedName) =>
                setSession((prev) =>
                  prev
                    ? { ...prev, user: { ...(prev.user as AdminUser), name: updatedName } }
                    : prev
                )
              }
              onNotify={notify}
              onOpenStudents={() => setActiveTab('students')}
            />
          )}
        </DashboardShell>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const studentUser = session.user as StudentUser;
  return (
    <>
      <DashboardShell
        role="student"
        userName={studentUser.name}
        userSubtitle={`${studentUser.usn} · ${studentUser.department}`}
        navItems={STUDENT_NAV}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
      >
        {activeTab === 'overview' && <StudentOverview onNavigate={setActiveTab} />}
        {activeTab === 'marks' && <StudentMarks />}
        {activeTab === 'attendance' && <StudentAttendance />}
        {activeTab === 'assignments' && <StudentAssignments onNotify={notify} />}
        {activeTab === 'analysis' && <StudentAnalytics />}
        {activeTab === 'reports' && <StudentReports onNotify={notify} />}
        {activeTab === 'profile' && (
          <StudentSettings
            onProfileUpdated={(updated) =>
              setSession((prev) => (prev ? { ...prev, user: updated } : prev))
            }
            onNotify={notify}
          />
        )}
      </DashboardShell>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
