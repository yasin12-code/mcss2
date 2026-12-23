import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import PageMotion from './components/PageMotion';
import ChatbotWidget from './components/ChatbotWidget';

const LoginPage = React.lazy(() => import('./pages/LoginPage'));
const MfaPage = React.lazy(() => import('./pages/MfaPage'));
const StudentDashboardPage = React.lazy(() => import('./pages/StudentDashboardPage'));
const TimetablePage = React.lazy(() => import('./pages/TimetablePage'));
const MakeupsPage = React.lazy(() => import('./pages/MakeupsPage'));
const CrMyBookingsPage = React.lazy(() => import('./pages/CrMyBookingsPage'));
const CrRequestPage = React.lazy(() => import('./pages/CrRequestPage'));
const CrBookingConfirmPage = React.lazy(() => import('./pages/CrBookingConfirmPage'));
const AdminDashboardPage = React.lazy(() => import('./pages/AdminDashboardPage'));
const AdminTimetablePage = React.lazy(() => import('./pages/AdminTimetablePage'));
const AdminBookingsPage = React.lazy(() => import('./pages/AdminBookingsPage'));
const AdminAuditPage = React.lazy(() => import('./pages/AdminAuditPage'));
const AdminUsersPage = React.lazy(() => import('./pages/AdminUsersPage'));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage'));
const SchedulesPage = React.lazy(() => import('./pages/SchedulesPage'));
const TeacherDashboardPage = React.lazy(() => import('./pages/TeacherDashboardPage'));

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mcss-shell d-flex align-items-center justify-content-center">
        <div className="text-secondary">Loading MCSS...</div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login.html" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={user.dashboardRoute || '/login.html'} replace />;
  }
  return children;
}

export default function App() {
  return (
    <SettingsProvider>
      <AuthProvider>
        <BrowserRouter>
          <PageMotion />
          <React.Suspense fallback={<div className="mcss-shell py-5" role="status">Loading MCSS...</div>}>
          <Routes>
            <Route path="/" element={<Navigate to="/login.html" replace />} />
            <Route path="/login.html" element={<LoginPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/mfa.html" element={<MfaPage />} />

            <Route
              path="/student-dashboard.html"
              element={
                <ProtectedRoute roles={['student', 'cr']}>
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/timetable.html"
              element={
                <ProtectedRoute roles={['student', 'cr']}>
                  <TimetablePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/schedules.html"
              element={
                <ProtectedRoute roles={['teacher', 'admin']}>
                  <SchedulesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher-dashboard.html"
              element={
                <ProtectedRoute roles={['teacher']}>
                  <TeacherDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makeups.html"
              element={
                <ProtectedRoute roles={['student', 'cr']}>
                  <MakeupsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/cr-my-bookings.html"
              element={
                <ProtectedRoute roles={['cr']}>
                  <CrMyBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cr-request.html"
              element={
                <ProtectedRoute roles={['cr']}>
                  <CrRequestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cr-booking-confirm.html"
              element={
                <ProtectedRoute roles={['cr']}>
                  <CrBookingConfirmPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin-dashboard.html"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-timetable.html"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminTimetablePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-bookings.html"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-audit.html"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminAuditPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-users.html"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/settings.html"
              element={
                <ProtectedRoute roles={['student', 'cr', 'teacher', 'admin']}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/login.html" replace />} />
          </Routes>
          </React.Suspense>
          <ChatbotWidget />
        </BrowserRouter>
      </AuthProvider>
    </SettingsProvider>
  );
}
