import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const EXIT_MS = 160;

const WIDTHS = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({ isOpen, onClose, title, subtitle, children, size = 'md' }) {
  const [mounted, setMounted] = useState(isOpen);
  const [shown, setShown] = useState(false);
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  const lastContent = useRef(null);
  closeRef.current = onClose;

  // Callers often clear their data as they close, so the exit keeps the last open content.
  if (isOpen) lastContent.current = { title, subtitle, children };

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = setTimeout(() => setMounted(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (event) => {
      if (event.key === 'Escape') {
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = dialogRef.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (shown && !dialogRef.current?.contains(document.activeElement)) {
      dialogRef.current?.focus({ preventScroll: true });
    }
  }, [shown]);

  if (!isOpen && !mounted) return null;
  const content = isOpen ? { title, subtitle, children } : lastContent.current;
  if (!content) return null;

  return createPortal(
    <div
      className={`scrim fixed inset-0 z-[9999] flex items-end justify-center bg-ink/50 sm:items-center sm:p-4 ${
        isOpen ? '' : 'pointer-events-none'
      }`}
      data-state={shown ? 'open' : 'closed'}
      onClick={() => isOpen && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        className={`dialog relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-overlay outline-none sm:rounded-3xl ${
          WIDTHS[size] || WIDTHS.md
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-6 sm:px-8 sm:pt-7">
          <div>
            <h3 id="modal-title" className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.035em] text-ink">
              {content.title}
            </h3>
            {content.subtitle && <p className="mt-1.5 text-base text-muted">{content.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap -mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded text-muted hover:bg-wash hover:text-ink"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-5 sm:px-8 sm:pb-8">
          {content.children}
        </div>
      </div>
    </div>,
    document.body
  );
}
