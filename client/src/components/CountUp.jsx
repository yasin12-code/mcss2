import { useEffect, useRef, useState } from 'react';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  || document.documentElement.dataset.reduceMotion === 'true';

/** Counts up as it arrives, then from the old figure to the new one whenever it changes. */
export default function CountUp({ value, duration = 1200 }) {
  const [shown, setShown] = useState(() => (still() ? value : 0));
  const current = useRef(shown);

  useEffect(() => {
    const from = current.current;
    const show = (n) => { current.current = n; setShown(n); };
    if (from === value || still()) {
      show(value);
      return undefined;
    }
    let frame;
    let start;
    const tick = (now) => {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      show(t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 4)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return shown;
}
