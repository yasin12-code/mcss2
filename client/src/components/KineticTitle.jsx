import React, { useEffect, useRef } from 'react';

/** Page title with the landing headline's motion: words rise in turn, letters thicken near the pointer. */
export default function KineticTitle({ text }) {
  const root = useRef(null);

  useEffect(() => {
    const el = root.current;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let chars = [];
    let centres = [];
    let radius = 0;
    let frame = 0;
    let timer = 0;

    const release = () => {
      delete el.dataset.locked;
      chars.forEach((c) => { c.style.width = ''; });
    };
    // Freeze each letter's width first, so heavier letters never push the title around.
    const enter = () => {
      if (!fine.matches || still.matches || document.documentElement.dataset.reduceMotion === 'true') return;
      clearTimeout(timer);
      release();
      chars = [...el.querySelectorAll('.kinetic-char')];
      const boxes = chars.map((c) => c.getBoundingClientRect());
      centres = boxes.map((b) => [b.left + b.width / 2, b.top + b.height / 2]);
      chars.forEach((c, i) => { c.style.width = `${boxes[i].width}px`; });
      el.dataset.locked = 'true';
      radius = parseFloat(getComputedStyle(el).fontSize) * 1.15;
    };
    const move = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => centres.forEach(([x, y], i) => {
        const reach = Math.max(0, 1 - Math.hypot(e.clientX - x, (e.clientY - y) * 0.6) / radius);
        chars[i].style.fontWeight = Math.round(700 + 100 * reach * reach);
      }));
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      centres = [];
      chars.forEach((c) => { c.style.fontWeight = ''; });
      timer = setTimeout(release, 300);
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, []);

  const words = `${text}`.split(' ').filter(Boolean);
  return (
    <h1 ref={root} aria-label={text}>
      {words.map((word, w) => (
        <React.Fragment key={w}>
          {w > 0 && ' '}
          <span className="kinetic-word" aria-hidden="true" style={{ animationDelay: `${0.12 + Math.min(w, 5) * 0.08}s` }}>
            {[...word].map((c, i) => <span key={i} className="kinetic-char">{c}</span>)}
            {w === words.length - 1 && <span className="kinetic-char title-dot">.</span>}
          </span>
        </React.Fragment>
      ))}
    </h1>
  );
}
