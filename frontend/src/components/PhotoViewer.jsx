import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import CycleControls from './CycleControls';
import SmartImage from './SmartImage';
import { useCycle } from '../hooks/useCycle';

/** The photographs one at a time, as large as the window allows. Arrow keys move, Escape closes. */
export default function PhotoViewer({ photos, start = 0, title, onClose }) {
  const dialog = useRef(null);
  const cycle = useCycle(photos.length, { start, delay: 5000 });
  const { setPlaying } = cycle;

  useEffect(() => {
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setPlaying(false);
    element.showModal();
    return () => {
      document.body.style.overflow = overflow;
      element.close();
    };
  }, [setPlaying]);

  const photo = photos[cycle.index];
  return (
    <dialog
      ref={dialog}
      aria-label={`Photographs of ${title}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') cycle.next();
        if (event.key === 'ArrowLeft') cycle.prev();
      }}
      className="photo-viewer m-0 h-[100dvh] max-h-none w-screen max-w-none bg-ink p-0 text-white"
    >
      <div ref={cycle.ref} className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-8 sm:py-5">
          <p className="min-w-0 truncate text-lg font-semibold">{photo.caption}</p>
          <button type="button" aria-label="Close the photographs" onClick={onClose} className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-navy hover:bg-pale">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="relative min-h-0 flex-1 px-4 sm:px-8">
          <SmartImage key={photo.src} src={photo.src} alt={photo.caption || ''} eager className="tab-enter h-full w-full rounded-2xl object-contain" />
        </div>
        <CycleControls cycle={cycle} count={photos.length} label="photo" light className="mx-auto w-full max-w-2xl px-4 py-4 sm:py-6" />
      </div>
    </dialog>
  );
}
