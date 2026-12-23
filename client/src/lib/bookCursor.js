// Over anything clickable the pointer is an open book (see ui.css). A click
// closes the book and opens it again by stepping through the cursor frames.
const CLICKABLE =
  'a[href], button, summary, select, label, [role="button"], [role="switch"], [role="option"], .ticket-link, ' +
  'input:is([type="checkbox"], [type="radio"], [type="file"], [type="submit"])';
const FRAME_MS = 70;
const MIN_CLOSED_MS = 150;

export function installBookCursor() {
  const root = document.documentElement;
  let timers = [];
  let pressedAt = 0;
  const frame = (name, delay) => timers.push(setTimeout(() => {
    if (name) root.dataset.book = name;
    else delete root.dataset.book;
  }, delay));

  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (!e.target.closest?.(CLICKABLE) || e.target.closest(':disabled')) return;
    timers.forEach(clearTimeout);
    timers = [];
    pressedAt = performance.now();
    root.dataset.book = 'half';
    frame('closed', FRAME_MS);
  }, true);

  const release = () => {
    if (!pressedAt) return;
    // A quick click still shows the closed book for a moment.
    const wait = Math.max(0, FRAME_MS + MIN_CLOSED_MS - (performance.now() - pressedAt));
    pressedAt = 0;
    frame('half', wait);
    frame(null, wait + FRAME_MS);
  };
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', release);
}
