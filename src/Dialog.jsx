import React, { useEffect, useRef } from 'react';

export default function Dialog({ labelledBy, onClose, children, size = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={`workspace-dialog ${size}`}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="workspace-dialog-body">{children}</div>
    </dialog>
  );
}
