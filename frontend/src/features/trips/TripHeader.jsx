import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MoreHorizontal, Pencil, RefreshCw } from 'lucide-react';
import Button from '../../components/Button';
import StatusMark from '../../components/StatusMark';
import { MemberAvatarGroup } from '../../components/MemberAvatar';
import { usePhone } from '../../hooks/usePhone';
import { formatDateRange } from '../../utils/formatters';
import { getTiming } from '../../utils/tripInsights';

function MoreMenu({ items }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      rootRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More trip actions"
        onClick={() => setOpen((value) => !value)}
        className="tap inline-flex h-11 w-11 items-center justify-center rounded border border-slate-300 bg-white text-ink hover:border-navy"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {open && (
        <div
          role="menu"
          className="menu-pop absolute right-0 top-full z-30 mt-1.5 w-56 overflow-hidden rounded-xl bg-white shadow-overlay"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={`${item.phone ? 'sm:hidden' : ''} block w-full border-b border-line px-4 py-3 text-left text-sm font-medium last:border-b-0 ${
                item.danger ? 'text-rose-700 hover:bg-rose-50' : 'text-ink hover:bg-wash'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The same slim bar on every tab, so each section starts near the top and the tabs never move. */
export default function TripHeader({ trip, isOrganizer, onShare, onEdit, onReplan, onArchive, onDelete }) {
  const phone = usePhone();
  const timing = getTiming(trip);
  const moreItems = [
    onReplan && { label: 'Replan', onSelect: onReplan, phone: true },
    isOrganizer && { label: 'Edit trip', onSelect: onEdit, phone: true },
    { label: 'Share the link', onSelect: onShare },
    isOrganizer && trip.status !== 'Draft' && { label: 'Mark as completed', onSelect: onArchive },
    isOrganizer && { label: 'Delete trip', onSelect: onDelete, danger: true },
  ].filter(Boolean);

  return (
    <header className="flex items-center gap-x-3 gap-y-4 sm:flex-wrap sm:items-center sm:gap-x-5">
      <Link to="/trips" aria-label="All trips" className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-card hover:bg-pale">
        <ArrowLeft className="h-5 w-5" />
      </Link>
      <div className="min-w-0 flex-1 sm:basis-60">
        <h1 className="text-[1.1875rem] sm:text-[clamp(1.75rem,3.6vw,2.75rem)] font-bold leading-[1.02] tracking-[-0.04em] [overflow-wrap:anywhere]">{trip.name}</h1>
        <p className="tnum mt-0.5 flex flex-wrap items-center gap-x-3 text-sm sm:mt-1.5 sm:gap-x-4 sm:gap-y-1 sm:text-base text-muted">
          {formatDateRange(trip.startDate, trip.endDate)}
          <StatusMark status={trip.status}>{trip.status === 'Draft' ? 'Draft' : phone ? timing.short : `${trip.status}, ${timing.short.toLowerCase()}`}</StatusMark>
        </p>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="mr-2 hidden sm:block"><MemberAvatarGroup members={trip.members || []} max={5} /></div>
        {isOrganizer && (
          <Button variant="outline" className="max-sm:hidden" onClick={onEdit} iconLeft={<Pencil className="h-4 w-4" />}>
            Edit
          </Button>
        )}
        {onReplan && (
          <Button className="max-sm:hidden" onClick={onReplan} iconLeft={<RefreshCw className="h-4 w-4" />}>
            Replan
          </Button>
        )}
        <MoreMenu items={moreItems} />
      </div>
    </header>
  );
}
