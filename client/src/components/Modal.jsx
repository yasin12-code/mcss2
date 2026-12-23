import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/** Dialog that stays mounted so CSS can animate it both in and out. */
export default function Modal({ open, onClose, title, children }) {
  const dialog = useRef(null);
  const content = useRef(null);
  if (open) content.current = { title, children };

  useEffect(() => {
    const el = dialog.current;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return createPortal(
    <dialog
      ref={dialog}
      className="portal-modal ui-modal"
      aria-label={content.current?.title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ui-modal-body">
        <h2>{content.current?.title}</h2>
        {content.current?.children}
      </div>
    </dialog>,
    document.body
  );
}
