import React from 'react';
import { BadgeCheck, CalendarDays } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const portals = { admin: 'Administration', cr: 'Class representative', teacher: 'Faculty', student: 'Student' };

export default function PageHeading({ title, subtitle, children, calendar = false }) {
  const { user } = useAuth();
  const today = new Date();
  return (
    <section className="page-heading">
      <div className="page-copy">
        <span className="page-label"><BadgeCheck size={16} /> {portals[user?.role] || 'Account security'}</span>
        <h1>{title}<span aria-hidden="true">.</span></h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {calendar && <div className="date-stack" aria-label={today.toDateString()}>
        <div><CalendarDays size={16} /> {today.toLocaleDateString('en-GB', { month: 'short' })}</div>
        <strong>{today.getDate()}</strong>
        <small>{today.toLocaleDateString('en-GB', { weekday: 'long' })}</small>
      </div>}
      {children && <div className="page-actions">{children}</div>}
    </section>
  );
}
