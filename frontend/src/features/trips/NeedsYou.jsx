import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, HandCoins, Luggage, MapPinned, Route, SlidersHorizontal, ThumbsUp, UserRoundCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export const TASK_ICONS = {
  draft: Route,
  preferences: SlidersHorizontal,
  owe: HandCoins,
  vote: ThumbsUp,
  plan: MapPinned,
  approve: Route,
  waiting: UserRoundCheck,
  pack: Luggage,
};

/** Everything waiting on this traveller, across every trip, each with the button that settles it. */
export default function NeedsYou({ tasks }) {
  const [all, setAll] = useState(false);
  const shown = all ? tasks : tasks.slice(0, 5);
  const many = new Set(tasks.map((task) => task.trip.id)).size > 1;

  if (!tasks.length) {
    return (
      <section className="panel flex flex-col justify-center p-5 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal text-white"><Check className="h-6 w-6" /></span>
        <h2 className="mt-5 text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">Nothing is waiting on you</h2>
        <p className="mt-2 max-w-[44ch] text-base text-muted">When someone needs a vote, a budget or some money back, it shows up here.</p>
      </section>
    );
  }

  return (
    <section className="panel p-3 sm:p-4">
      <div className="flex items-baseline justify-between gap-4 px-2 pb-1.5 pt-1.5 sm:px-4 sm:pb-3 sm:pt-3">
        <h2 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">Waiting on you</h2>
        <span className="tnum text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em] text-action">{tasks.length}</span>
      </div>
      <ul>
        {shown.map((task) => {
          const Icon = TASK_ICONS[task.kind.split('-')[0]] || Route;
          return (
            <li key={task.id} className="border-t border-line first:border-t-0">
              <Link to={task.to} className="task-row group grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 rounded-xl px-2 py-2 sm:grid-cols-[2.75rem_1fr_auto] sm:gap-3.5 sm:py-3.5 sm:px-4">
                <span className="flex h-9 w-9 items-center sm:h-11 sm:w-11 justify-center rounded-xl bg-pale text-navy transition-colors duration-150 group-hover:bg-action group-hover:text-white">
                  <Icon className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-snug sm:text-base sm:leading-snug text-ink">{task.text}</span>
                  {many && <span className="block truncate text-sm text-muted">{task.trip.name}</span>}
                </span>
                <span className="tnum flex items-center gap-2 text-[15px] font-semibold text-action">
                  {task.amount ? formatCurrency(task.amount) : <span className="hidden sm:inline">{task.action}</span>}
                  <ArrowRight className="arrow-nudge h-4 w-4" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {tasks.length > 5 && (
        <button type="button" onClick={() => setAll((value) => !value)} className="tap mt-1 min-h-11 w-full rounded-xl text-[15px] font-semibold text-action hover:bg-wash">
          {all ? 'Show fewer' : `Show ${tasks.length - 5} more`}
        </button>
      )}
    </section>
  );
}
