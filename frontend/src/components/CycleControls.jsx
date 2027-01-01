import React from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';

/** Previous, next, a segment per item that fills as it waits, and a pause button. */
export default function CycleControls({ cycle, count, label, light = false, arrows = true, className = '' }) {
  if (count < 2) return null;
  const button = `tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
    light ? 'bg-white text-navy hover:bg-pale' : 'bg-white text-ink shadow-card hover:bg-pale'
  }`;
  const Toggle = cycle.playing ? Pause : Play;

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="flex min-w-0 flex-1 items-center gap-1" role="group" aria-label={label}>
        {Array.from({ length: count }, (_, index) => {
          const on = index === cycle.index;
          return (
            <button
              key={index}
              type="button"
              aria-label={`${label} ${index + 1} of ${count}`}
              aria-current={on || undefined}
              onClick={() => cycle.go(index)}
              className="group/seg flex h-11 min-w-0 max-w-12 flex-1 items-center"
            >
              <span className={`relative block h-1 w-full overflow-hidden rounded-full transition-colors ${
                light ? 'bg-white/35 group-hover/seg:bg-white/60' : 'bg-slate-300 group-hover/seg:bg-slate-400'
              }`}>
                {on && (
                  <span
                    key={`${index}-${cycle.running}`}
                    className={`absolute inset-0 origin-left rounded-full ${light ? 'bg-white' : 'bg-action'} ${cycle.running ? 'seg-fill' : ''}`}
                    style={{ '--wait': `${cycle.delay}ms` }}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={cycle.playing ? `Pause ${label}` : `Play ${label}`}
        onClick={() => cycle.setPlaying((value) => !value)}
        className={`tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${light ? 'text-white hover:bg-white/15' : 'text-ink hover:bg-wash'}`}
      >
        <Toggle className="h-4 w-4" fill="currentColor" strokeWidth={0} />
      </button>
      {arrows && (
        <div className={arrows === 'sm' ? 'hidden gap-2 sm:flex' : 'flex gap-2'}>
          <button type="button" aria-label={`Previous ${label}`} onClick={cycle.prev} className={button}><ArrowLeft className="h-5 w-5" /></button>
          <button type="button" aria-label={`Next ${label}`} onClick={cycle.next} className={button}><ArrowRight className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  );
}
