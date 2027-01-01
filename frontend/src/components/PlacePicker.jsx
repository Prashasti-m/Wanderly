import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import Popover from './Popover';
import SmartImage from './SmartImage';
import { POPULAR_DESTINATIONS } from '../data/mockData';
import { formatCurrency } from '../utils/formatters';

const small = (src) => String(src).replace(/w=\d+/, 'w=240');

/**
 * Choose a place from photographs, or type any other. `value` is text such as "Goa, India";
 * `onChange(text, place)` also gets the known place when there is one.
 */
export default function PlacePicker({ value, onChange, id, trigger, label = 'Destination', className = '' }) {
  const anchor = useRef(null);
  const input = useRef(null);
  const list = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const found = useMemo(() => {
    const words = query.trim().toLowerCase();
    return POPULAR_DESTINATIONS.filter((place) =>
      !words || [place.name, place.vibe, ...(place.highlights || [])].join(' ').toLowerCase().includes(words));
  }, [query]);
  const own = query.trim();
  const options = own && !found.some((place) => place.name.toLowerCase() === own.toLowerCase()) ? [...found, { own }] : found;

  useEffect(() => {
    if (!open) return;
    const at = POPULAR_DESTINATIONS.findIndex((place) => value?.startsWith(place.name));
    setQuery('');
    setActive(Math.max(0, at));
    // The panel is placed first, then takes the focus.
    window.setTimeout(() => {
      input.current?.focus({ preventScroll: true });
      list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }, 30);
  }, [open]);

  const choose = (option) => {
    if (!option) return;
    onChange(option.own || `${option.name}, ${option.country}`, option.own ? null : option);
    setOpen(false);
    anchor.current?.querySelector('button')?.focus();
  };
  const onKeyDown = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const next = (active + step + options.length) % options.length;
      setActive(next);
      list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(options[active]);
    }
  };

  return (
    <div ref={anchor} className={`min-w-0 ${className}`}>
      {trigger({ id, open, toggle: () => setOpen((now) => !now) })}
      {open && (
        <Popover anchor={anchor} onClose={() => setOpen(false)} label={label} width={420}>
          <div className="relative shrink-0 p-3">
            <Search className="pointer-events-none absolute left-7 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input
              ref={input}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={options.length ? `${id}-${active}` : undefined}
              aria-label="Search places, or type your own"
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search, or type any place"
              className="h-11 w-full border-0 !bg-wash pl-12 pr-4 text-base"
            />
          </div>
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Places" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
            {options.map((option, index) => {
              const on = index === active;
              const selected = !option.own && value?.startsWith(option.name);
              return (
                <li
                  key={option.id || 'own'}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={selected}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(option)}
                  className={`flex cursor-pointer items-center gap-3.5 rounded-xl p-2 ${on ? 'bg-pale' : ''}`}
                >
                  {option.own ? (
                    <>
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-navy text-white"><ArrowRight className="h-5 w-5" /></span>
                      <span className="min-w-0 text-base">Go to <strong className="[overflow-wrap:anywhere]">{option.own}</strong></span>
                    </>
                  ) : (
                    <>
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                        <SmartImage src={small(option.image)} alt="" className="h-full w-full object-cover" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold leading-tight">{option.name}</span>
                        <span className="mt-0.5 block truncate text-[15px] text-muted">{option.vibe}</span>
                      </span>
                      <span className="tnum shrink-0 pr-2 text-[15px] text-muted">{formatCurrency(option.avgBudget)}</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Popover>
      )}
    </div>
  );
}
