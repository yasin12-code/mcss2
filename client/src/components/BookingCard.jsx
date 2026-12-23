import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ticket, X } from 'lucide-react';
import TearTicket from './ui/TearTicket';
import library from './ui/campus.jpg';
import { useAuth } from '../context/AuthContext';
import { formatDatePretty, formatTime12h } from '../api';

function ClassTicket({ booking: b, close }) {
  const { user } = useAuth();
  const dialog = useRef(null);
  const key = ['mcss-ticket', user.userId, b.bookingId || b.courseCode, b.date, b.startTime].join(':');
  const [used, setUsed] = useState(() => localStorage.getItem(key) === 'used');
  React.useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  const time = formatTime12h(b.startTime) + ' \u2013 ' + formatTime12h(b.endTime);
  return createPortal(
    <dialog ref={dialog} aria-label="Confirmed makeup class" className="class-ticket"
      onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="ticket-sheet">
        <button className="portal-close" aria-label="Close ticket" onClick={close}><X size={19} /></button>
        <div className="portal-brand">MCSS / CONFIRMED MAKEUP</div>
        <TearTicket image={library} imageAlt="University library shelves" torn={used}
          onTear={() => { setUsed(true); localStorage.setItem(key, 'used'); }}
          stub={<div className="ticket-stub"><small>ADMIT ONE</small><strong>Room {b.roomId}</strong>
            <span>{b.sectionId}</span><i /><small>{b.bookingId}</small></div>}>
          <div className="ticket-copy">
            <small>{b.courseCode}</small>
            <strong>{b.courseTitle || 'Makeup class'}</strong>
            <span>{formatDatePretty(b.date)} &middot; {time}</span>
          </div>
        </TearTicket>
        <div className="small text-center mt-4" role="status">
          {used ? 'Stub torn \u00b7 Room ' + b.roomId : 'Drag the stub off to mark this ticket used on this device.'}
        </div>
        <div className="small text-secondary text-center mt-2">{[b.crName || b.crId, b.notes].filter(Boolean).join(' \u00b7 ')}</div>
      </div>
    </dialog>, document.body
  );
}

export default function BookingCard({ booking, children, className = 'mcss-card' }) {
  const [open, setOpen] = useState(false);
  const available = booking && (!booking.status || booking.status === 'Confirmed');
  return (
    <div className={className + (available ? ' ticket-link' : '')}
      onClick={e => { if (available && !e.target.closest('button,a,dialog')) setOpen(true); }}>
      {children}
      {available && <button type="button" className="ticket-action no-print" onClick={() => setOpen(true)}>
        <Ticket size={16} /> View ticket
      </button>}
      {open && available && <ClassTicket booking={booking} close={() => setOpen(false)} />}
    </div>
  );
}
