import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

export default function ThemeToggle() {
  const { settings, updateSetting } = useSettings();
  const dark = settings.appearance === 'dark' ||
    (settings.appearance === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <button type="button" className="theme-toggle" role="switch" aria-checked={dark}
      aria-label="Dark mode" title={dark ? 'Use light mode' : 'Use dark mode'}
      onClick={() => updateSetting('appearance', dark ? 'light' : 'dark')}>
      <Sun size={16} /><Moon size={16} />
    </button>
  );
}
