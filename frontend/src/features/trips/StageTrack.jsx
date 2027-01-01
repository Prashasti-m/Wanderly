import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { getStages } from '../../utils/tripInsights';

/** The five things a trip needs, drawn as stops on a line. Each one opens the part it is about. */
export default function StageTrack({ trip, light = false, onOpen, className = '' }) {
  const stages = getStages(trip);
  const current = stages.findIndex((stage) => !stage.done);

  return (
    <ol className={`grid grid-cols-5 ${className}`} aria-label="How far this trip has got">
      {stages.map((stage, index) => {
        const now = index === current;
        const tab = stage.tab || stage.id;
        const body = (
          <>
            <span className="relative flex h-6 items-center">
              {index < stages.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-6 right-0 h-0.5 ${stage.done ? (light ? 'bg-white' : 'bg-action') : light ? 'bg-white/35' : 'bg-line'}`}
                />
              )}
              <span
                className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                  stage.done
                    ? light ? 'border-white bg-white text-navy' : 'border-action bg-action text-white'
                    : now
                      ? light ? 'border-white bg-white/20' : 'border-action bg-white'
                      : light ? 'border-white/50' : 'border-slate-300 bg-white'
                }`}
              >
                {stage.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                {now && <span className={`h-2 w-2 rounded-full ${light ? 'bg-white' : 'bg-action'}`} />}
              </span>
            </span>
            <span className={`mt-2 block text-[13px] font-semibold leading-tight sm:text-[15px] ${light ? 'text-white' : 'text-ink'}`}>
              <span className="max-[359px]:text-[11px]">{stage.label}</span>
              <span className="sr-only">{stage.done ? ', done' : ', not done'}</span>
            </span>
            <span className={`tnum mt-0.5 hidden text-sm leading-tight sm:block ${light ? 'text-white/90' : 'text-muted'}`}>{stage.detail}</span>
          </>
        );
        const classes = `block w-full rounded text-left ${light ? 'focus-visible:outline-white' : ''}`;
        return (
          <li key={stage.id} className="min-w-0">
            {onOpen ? (
              <button type="button" onClick={() => onOpen(tab)} className={classes}>{body}</button>
            ) : (
              <Link to={`/trips/${trip.id}?tab=${tab}`} className={classes}>{body}</Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
