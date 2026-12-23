import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({ label = 'Password', icon, className = '', ...props }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="mcss-input-wrap">
      {icon && <i className={`bi ${icon} left-icon`} />}
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        aria-label={label}
        className={`mcss-input has-right ${icon ? 'has-left' : ''} ${className}`}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        title={visible ? 'Hide password' : 'Show password'}
      >
        <Icon key={String(visible)} size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
