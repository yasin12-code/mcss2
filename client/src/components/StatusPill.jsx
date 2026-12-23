import React from 'react';
import { bookingStatus } from '../lib/schedule';

export default function StatusPill({ booking }) {
  const { label, tone, icon } = bookingStatus(booking);
  return (
    <span key={label} className={`mcss-pill mcss-pill-${tone} status-pill`}>
      <i className={`bi ${icon}`} /> {label}
    </span>
  );
}
