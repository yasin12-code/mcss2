import { useCallback, useEffect, useRef, useState } from 'react';
import { onDataChange } from '../api';

const REFRESH_MS = 30000;

/**
 * Load data and keep it current: after any change in this browser (including
 * other tabs), when the tab regains focus, and every 30 seconds while visible.
 */
export default function useLiveData(load, deps = []) {
  const [state, setState] = useState({ data: null, error: null });
  const latest = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const refresh = useCallback(async () => {
    const id = ++latest.current;
    try {
      const data = await loadRef.current();
      if (id === latest.current) setState({ data, error: null });
    } catch (error) {
      if (id === latest.current) setState((prev) => ({ data: prev.data, error }));
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => { latest.current += 1; };
  }, [refresh, ...deps]);

  useEffect(() => {
    const whenVisible = () => document.visibilityState === 'visible' && refresh();
    const timer = setInterval(whenVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', whenVisible);
    const off = onDataChange(refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', whenVisible);
      off();
    };
  }, [refresh]);

  return { ...state, refresh, loading: !state.data && !state.error };
}
