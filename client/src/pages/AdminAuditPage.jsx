import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import TopBar from '../components/TopBar';
import Select from '../components/Select';

export default function AdminAuditPage() {
  const [logs, setLogs] = useState([]);
  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');

  const loadLogs = () => {
    const params = new URLSearchParams();
    if (actorId) params.set('actorId', actorId);
    if (action) params.set('action', action);
    if (entityType) params.set('entityType', entityType);
    apiFetch(`/api/admin/audit-logs?${params.toString()}`)
      .then((d) => setLogs(d.logs || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar backTo="/admin-dashboard.html" titleOverride="Audit Logs" subtitleOverride="System & security trail" />

      <div className="mcss-card">
        <div className="row g-2 mb-2">
          <div className="col-6">
            <input
              type="text"
              className="mcss-input mono"
              placeholder="Actor ID (e.g. ADM-001)"
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
            />
          </div>
          <div className="col-6">
            <input
              type="text"
              className="mcss-input mono"
              placeholder="Action (e.g. LOGIN_FAILED)"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
          </div>
        </div>
        <div className="d-flex gap-2">
          <Select
            label="Record type"
            value={entityType}
            onChange={setEntityType}
            options={[
              { value: '', label: 'All records' },
              { value: 'User', label: 'Users' },
              { value: 'TimetableEntry', label: 'Timetable' },
              { value: 'MakeupBooking', label: 'Makeup bookings' },
            ]}
          />
          <button type="button" className="mcss-btn-primary w-auto px-4" onClick={loadLogs}>
            Filter
          </button>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="mcss-card text-secondary">No audit logs found.</div>
      ) : (
        logs.map((log) => (
          <div key={log._id} className="mcss-card py-3">
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="mono fw-semibold" style={{ color: 'var(--mcss-teal)', fontSize: '0.82rem' }}>
                {log.action}
              </span>
              <span className={`mcss-pill ${log.success ? 'mcss-pill-green' : 'mcss-pill-red'}`}>
                {log.success ? 'Success' : 'Failed'}
              </span>
            </div>
            <div className="small">
              <strong>Actor:</strong> <span className="mono">{log.actorId}</span> ({log.role}) ·{' '}
              <strong>Entity:</strong> {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
            </div>
            <div className="text-secondary mono mt-1" style={{ fontSize: '0.75rem' }}>
              {new Date(log.timestamp).toLocaleString()} {log.ip ? `· IP ${log.ip}` : ''}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
