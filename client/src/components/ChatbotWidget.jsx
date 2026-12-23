import React, { useState } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

const ROLE_USES = {
  student: [
    'What classes do I have today?',
    'Any upcoming makeup classes?',
    'Who teaches my courses?',
  ],
  cr: [
    'What is my section schedule today?',
    'Any pending teacher makeup requests?',
    'How do I book a makeup room?',
  ],
  teacher: [
    'When is my next lecture?',
    'Which sections do I teach?',
    'How do I request a CR to book a makeup?',
  ],
  admin: [
    'How many pending signups are there?',
    'How do I approve new accounts?',
    'How many active rooms are available?',
  ],
};

function PandaIcon({ size = 26 }) {
  const face = React.useRef(null);
  React.useEffect(() => {
    const svg = face.current;
    function track(event) {
      const rect = svg.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      const distance = Math.hypot(x, y);
      const scale = 3 / Math.max(30, distance);
      svg.querySelector('.pupil-pair').setAttribute('transform', 'translate(' + x * scale + ' ' + y * scale + ')');
      svg.classList.toggle('blushing', distance < 135);
    }
    window.addEventListener('pointermove', track);
    return () => window.removeEventListener('pointermove', track);
  }, []);
  return (
    <svg ref={face} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="16" cy="18" r="9" fill="#111827" />
      <circle cx="48" cy="18" r="9" fill="#111827" />
      <circle cx="32" cy="35" r="22" className="fur" fill="#ffffff" stroke="#111827" strokeWidth="3" />
      <ellipse cx="23" cy="32" rx="5.5" ry="7" transform="rotate(-15 23 32)" fill="#111827" />
      <ellipse cx="41" cy="32" rx="5.5" ry="7" transform="rotate(15 41 32)" fill="#111827" />
      <g className="pupil-pair">
        {[23, 41].map(x => <g key={x}>
          <circle cx={x} cy="32" r="3.6" fill="white" />
          <circle cx={x} cy="32" r="1.9" fill="#111827" />
        </g>)}
      </g>
      <ellipse cx="32" cy="39" rx="3.5" ry="2.5" fill="#111827" />
      <path d="M27 44 Q32 48 37 44" fill="none" stroke="#111827" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="18" cy="40" r="3" fill="#fda4af" opacity="0.7" />
      <circle cx="46" cy="40" r="3" fill="#fda4af" opacity="0.7" />
    </svg>
  );
}

export default function ChatbotWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'model',
      text:
        'Assalam-o-Alaikum! I am Pando, your MCSS AI Assistant.\n\nWhat I can help you with:\n• Check your section timetable & ongoing/upcoming classes\n• Track confirmed makeup classes & room locations\n• Explain Teacher → CR booking & Admin signup approval steps',
    },
  ]);

  if (!user) return null;

  const quickPrompts = ROLE_USES[user.role] || ROLE_USES.student;

  const sendText = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || loading) return;

    const nextMessages = [...messages, { role: 'user', text }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const data = await apiFetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: nextMessages.slice(-8),
        }),
      });
      setMessages([...nextMessages, { role: 'model', text: data.reply }]);
    } catch (err) {
      setMessages([
        ...nextMessages,
        { role: 'model', text: err.message || 'Unable to reach Pando right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendText(input);
  };

  return (
    <div className="mcss-chat-launcher no-print">
      {open && (
        <div className="mcss-chat-drawer">
          <div className="mcss-chat-header">
            <div className="d-flex align-items-center gap-2">
              <PandaIcon size={28} />
              <div>
                <div className="fw-bold" style={{ fontSize: '0.95rem' }}>Pando · MCSS AI</div>
                <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                  {user.sectionId ? `Synced to ${user.sectionId}` : user.role.toUpperCase()}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm text-white border-0 p-0"
              onClick={() => setOpen(false)}
              aria-label="Close Pando chat"
            >
              <i className="bi bi-x-lg" />
            </button>
          </div>

          <div className="mcss-chat-body">
            {messages.map((m, idx) => (
              <div key={idx} className={`mcss-chat-msg ${m.role === 'user' ? 'user' : 'bot'}`}>
                {m.text}
              </div>
            ))}
            {loading && <div className="mcss-chat-msg bot text-secondary">Pando is thinking...</div>}
          </div>

          <div className="mcss-chat-chips">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                className="mcss-chat-chip"
                onClick={() => sendText(q)}
                disabled={loading}
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mcss-chat-footer">
            <input
              type="text"
              className="mcss-input"
              style={{ padding: '8px 12px', fontSize: '0.88rem' }}
              placeholder="Ask Pando about your schedule..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="btn btn-primary rounded-pill px-3"
            >
              <i className="bi bi-send" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="mcss-pando-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open} aria-label={open ? "Close Pando" : "Open Pando AI Chatbot"}
      >
        <PandaIcon size={54} />
        {open && <span aria-hidden="true" className="pando-pop">
          {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--angle': i * 22.5 + 'deg' }} />)}
        </span>}
        <span>{open ? 'Close Pando' : 'Pando'}</span>
      </button>
    </div>
  );
}
