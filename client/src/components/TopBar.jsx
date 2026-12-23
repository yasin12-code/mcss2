import { ArrowLeft, Bell, BookOpenCheck, Settings, X } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import PageHeading from './PageHeading';
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function TopBar({ backTo, titleOverride, subtitleOverride }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const data = await apiFetch('/api/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore polling errors
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, [user?.userId]);

  const markRead = async (id) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      loadNotifications();
    } catch {
      // ignore
    }
  };

  const getNotificationTarget = (n) => {
    if (n.type === 'signup_pending') return '/admin-users.html';
    if (n.type === 'teacher_request') return '/cr-my-bookings.html';
    if (n.type === 'timetable_changed') {
      return user?.role === 'admin' ? '/admin-timetable.html' : user?.role === 'teacher' ? '/teacher-dashboard.html' : '/timetable.html';
    }
    if (n.type === 'confirmed' || n.type === 'revoked') {
      if (user?.role === 'cr') return '/cr-my-bookings.html';
      if (user?.role === 'teacher') return '/teacher-dashboard.html';
      return '/makeups.html';
    }
    return user?.dashboardRoute || '/login.html';
  };

  const handleNotificationClick = async (n) => {
    if (!n.read) {
      await markRead(n._id);
    }
    setShowNotifs(false);
    navigate(getNotificationTarget(n));
  };

  const isAdmin = user?.role === 'admin';
  const isCr = user?.role === 'cr';
  const isTeacher = user?.role === 'teacher';
  const homeRoute = user?.dashboardRoute || '/login.html';

  const navItems = isAdmin
    ? [
        { to: '/admin-dashboard.html', label: 'Dashboard' },
        { to: '/admin-users.html', label: 'Accounts' },
        { to: '/admin-bookings.html', label: 'Bookings' },
        { to: '/admin-timetable.html', label: 'Timetable' },
        { to: '/schedules.html', label: 'Schedules' },
        { to: '/admin-audit.html', label: 'Audit' },
      ]
    : isCr
      ? [
          { to: '/cr-my-bookings.html', label: 'My Bookings' },
          { to: '/cr-request.html', label: 'Book Makeup' },
          { to: '/timetable.html', label: 'My Schedule' },
          { to: '/makeups.html', label: 'Makeups' },
        ]
      : isTeacher
        ? [
            { to: '/teacher-dashboard.html', label: 'My Classes' },
            { to: '/schedules.html', label: 'All Schedules' },
          ]
        : [
            { to: '/student-dashboard.html', label: 'Dashboard' },
            { to: '/timetable.html', label: 'My Schedule' },
            { to: '/makeups.html', label: 'Makeups' },
          ];

  return (
    <>
      <header className="campus-nav no-print">
        <Link to={homeRoute} className="campus-brand"><BookOpenCheck size={30} />MCSS</Link>
        {user && <nav aria-label="Primary navigation">
          {navItems.map(item => (
            <Link key={item.to} to={item.to} aria-current={location.pathname === item.to ? 'page' : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>}
        <div className="campus-tools">
          <ThemeToggle />
          {user && <>
            <button type="button" className="campus-tool" onClick={() => setShowNotifs(v => !v)}
              aria-expanded={showNotifs} aria-label="Notifications">
              <Bell size={19} />
              {unreadCount > 0 && <span className="unread">{unreadCount}</span>}
            </button>
            <Link to="/settings.html" className="campus-tool" aria-label="Settings"
              aria-current={location.pathname === '/settings.html' ? 'page' : undefined}><Settings size={19} /></Link>
          </>}
        </div>

        {showNotifs && (
        <div
          className="mcss-card position-absolute end-0"
          style={{ top: 'calc(100% - 4px)', width: 'min(360px, 100%)', zIndex: 50, padding: '16px' }}
        >
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-bold">Notifications</span>
            <button
              type="button"
              className="btn btn-sm btn-link text-decoration-none p-0"
              onClick={() => setShowNotifs(false)}
            >
              <X size={18} aria-label="Close notifications" />
            </button>
          </div>
          {notifications.length === 0 ? (
            <div className="small text-secondary py-2">No notifications yet.</div>
          ) : (
            <div className="d-flex flex-column gap-2" style={{ maxHeight: '280px', overflowY: 'auto' }}>
              {notifications.map((n) => (
                <div
                  key={n._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNotificationClick(n)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleNotificationClick(n);
                  }}
                  className="p-2 rounded-3"
                  style={{
                    background: n.read ? 'var(--mcss-surface-soft)' : 'var(--mcss-green-soft)',
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div className="fw-semibold">{n.title}</div>
                    {!n.read && (
                      <button
                        type="button"
                        className="btn btn-sm btn-link p-0 text-decoration-none"
                        style={{ fontSize: '0.75rem' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          markRead(n._id);
                        }}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                  <div className="text-secondary mt-1">{n.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </header>
    {backTo && (
      <PageHeading title={titleOverride} subtitle={subtitleOverride}>
        <button className="mcss-btn-soft no-print" onClick={() => navigate(backTo)}>
          <ArrowLeft size={17} /> Back
        </button>
      </PageHeading>
    )}
    </>
  );
}
