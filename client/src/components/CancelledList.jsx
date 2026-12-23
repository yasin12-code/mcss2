import React from 'react';
import { formatShortDate, formatTime12h } from '../api';
import StatusPill from './StatusPill';

export default function CancelledList({ bookings = [], showSection = false }) {
  if (bookings.length === 0) return null;
  return (
    <section className="mt-4">
      <h2 className="section-title">Cancelled classes</h2>
      {bookings.map((b) => (
        <div key={b.bookingId} className="mcss-card cancelled-card">
          <div className="d-flex justify-content-between align-items-start gap-2">
            <div>
              <div className="fw-bold cancelled-title">{b.courseTitle || b.courseCode}</div>
              <div className="text-secondary small mt-1">
                {showSection && `${b.sectionId} · `}
                {formatShortDate(b.date)} · {formatTime12h(b.startTime)} – {formatTime12h(b.endTime)} · Room {b.roomId}
              </div>
            </div>
            <StatusPill booking={b} />
          </div>
          {b.reason && <div className="small mt-2">Reason: {b.reason}</div>}
        </div>
      ))}
    </section>
  );
}
