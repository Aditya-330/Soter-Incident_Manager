import React, { useEffect } from 'react';

export default function Modal({ open, onClose, children, maxWidth = 'max-w-lg', borderClass = '' }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`bg-white border border-black/10 rounded-2xl w-full ${maxWidth} max-h-[90vh] overflow-y-auto p-6 shadow-2xl ${borderClass}`}
      >
        {children}
      </div>
    </div>
  );
}
