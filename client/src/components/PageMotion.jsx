import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const TONES = ['#4f6ef7', '#7062ff', '#9a55f0', '#7062ff', '#b45cf0'];
// Fixed per line, so the rhythm survives resizes.
const random = (seed) => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** The landing page's falling lights and pointer glow, on the same grid lines the page background draws. */
export default function PageMotion() {
  const { pathname } = useLocation();
  const layer = useRef(null);
  const [lines, setLines] = useState([]);
  const hidden = pathname === '/' || pathname.startsWith('/login');

  useEffect(() => {
    const el = layer.current;
    if (!el) return undefined;
    let step = 116;
    let xs = [];
    const place = () => {
      const width = el.clientWidth;
      step = Math.max(88, window.innerWidth * 0.09); // matches the body background
      const reach = Math.ceil(width / 2 / step);
      const next = [];
      for (let i = -reach; i <= reach; i += 1) {
        const x = width / 2 + (i - 0.5) * step;
        if (x > 1 && x < width - 1) next.push({ i, x });
      }
      xs = next.map((l) => l.x);
      setLines(next);
    };
    const observer = new ResizeObserver(place);
    observer.observe(el);

    // Ease toward the pointer and light only the nearest lines, as on the landing page.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const s = { tx: 0, ty: 0, x: 0, y: 0, level: 0, target: 0, frame: 0 };
    const tick = () => {
      s.x += (s.tx - s.x) * 0.18;
      s.y += (s.ty - s.y) * 0.18;
      s.level += (s.target - s.level) * 0.12;
      el.style.setProperty('--glow-y', `${s.y}px`);
      el.querySelectorAll('.page-glint').forEach((glint, i) => {
        const near = Math.max(0, 1 - Math.abs((xs[i] ?? -9999) - s.x) / (step * 0.85));
        glint.style.opacity = (near * near * s.level).toFixed(3);
      });
      const settled = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) < 0.5 && Math.abs(s.target - s.level) < 0.01;
      s.frame = settled ? 0 : requestAnimationFrame(tick);
    };
    const run = () => { if (!s.frame) s.frame = requestAnimationFrame(tick); };
    const move = (e) => {
      if (e.pointerType === 'touch' || still.matches || document.documentElement.dataset.reduceMotion === 'true') return;
      s.tx = e.clientX;
      s.ty = e.clientY;
      if (s.level < 0.02) { s.x = s.tx; s.y = s.ty; }
      s.target = 1;
      run();
    };
    const leave = () => { s.target = 0; run(); };
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(s.frame);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [hidden]);

  if (hidden) return null;
  return (
    <div ref={layer} className="page-motion no-print" aria-hidden="true">
      {lines.map(({ i, x }) => <span key={`g${i}`} className="page-glint" style={{ left: x }} />)}
      {lines.map(({ i, x }) => (
        <span key={`p${i}`} className="page-pulse" style={{
          left: x,
          background: TONES[Math.floor(random(i + 170) * TONES.length)],
          animationDuration: `${(6 + random(i + 90) * 5).toFixed(2)}s`,
          animationDelay: `${(0.8 + random(i + 130) * 7.7).toFixed(2)}s`,
        }} />
      ))}
    </div>
  );
}
