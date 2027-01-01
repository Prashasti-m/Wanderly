import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * A panel hung on its trigger. It opens to whichever side has room and becomes a sheet from the
 * bottom on phones. Escape or a press outside closes it and focus goes back to the trigger.
 */
export default function Popover({ anchor, onClose, label, width = 420, children }) {
  const panel = useRef(null);
  const [place, setPlace] = useState(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const put = () => {
      if (!anchor.current) return;
      if (window.innerWidth < 640) {
        setPlace({ sheet: true });
        return;
      }
      const box = anchor.current.getBoundingClientRect();
      const above = box.top - 24;
      const below = window.innerHeight - box.bottom - 24;
      const up = below < 430 && above > below;
      const wide = Math.min(width, window.innerWidth - 32);
      setPlace({
        up,
        style: {
          width: wide,
          left: Math.max(16, Math.min(box.left, window.innerWidth - wide - 16)),
          maxHeight: Math.min(440, up ? above : below),
          ...(up ? { bottom: window.innerHeight - box.top + 12 } : { top: box.bottom + 12 }),
        },
      });
    };
    put();
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, true);
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put, true);
    };
  }, [anchor, width]);

  useEffect(() => {
    const trigger = anchor.current;
    const press = (event) => {
      if (panel.current?.contains(event.target) || trigger?.contains(event.target)) return;
      close.current();
    };
    const key = (event) => {
      // A dialog underneath must not pull the focus back while someone tabs through this.
      if (event.key === 'Tab' && panel.current?.contains(document.activeElement)) event.stopPropagation();
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close.current();
      trigger?.querySelector('button, input')?.focus();
    };
    document.addEventListener('pointerdown', press);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', press);
      document.removeEventListener('keydown', key, true);
    };
  }, [anchor]);

  if (!place) return null;
  return createPortal(
    <>
      {place.sheet && <div aria-hidden="true" className="sheet-scrim fixed inset-0 z-[10000] bg-ink/45" />}
      <div
        ref={panel}
        role="dialog"
        aria-label={label}
        data-up={place.up || undefined}
        className={`fixed z-[10001] flex flex-col overflow-hidden bg-white text-ink shadow-overlay ${place.sheet ? 'sheet-up inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)]' : 'pop rounded-3xl'}`}
        style={place.style}
      >
        {children}
      </div>
    </>,
    document.body
  );
}
