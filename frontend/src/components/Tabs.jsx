import React, { useLayoutEffect, useRef } from 'react';

/**
 * Underlined tabs with one bar that slides between them.
 * tabs: [{ id, label, count? }]
 */
export default function Tabs({ tabs, value, onChange, label, className = '' }) {
  const listRef = useRef(null);
  const barRef = useRef(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const bar = barRef.current;
    if (!list || !bar) return undefined;

    const place = () => {
      const active = list.querySelector('[aria-selected="true"]');
      if (!active) {
        bar.style.opacity = '0';
        return;
      }
      bar.style.opacity = '1';
      bar.style.transform = `translateX(${active.offsetLeft}px) scaleX(${active.offsetWidth / 100})`;
    };

    place();
    // Bring the active tab into view inside its own strip, never by scrolling the page.
    const active = list.querySelector('[aria-selected="true"]');
    if (active && list.scrollWidth > list.clientWidth) {
      list.scrollTo({ left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2 });
    }
    const observer = new ResizeObserver(place);
    observer.observe(list);
    document.fonts?.ready.then(place);
    return () => observer.disconnect();
  }, [value, tabs]);

  const handleKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === value);
    const next = (index + step + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`no-scrollbar relative flex gap-6 overflow-x-auto border-b border-line sm:gap-8 ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={`shrink-0 whitespace-nowrap py-3.5 text-[0.9375rem] transition-colors duration-150 focus-visible:-outline-offset-2 ${
              isActive ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-navy'
            }`}
          >
            {tab.label}
            {typeof tab.count === 'number' && (
              <span className={`tnum ml-2 ${isActive ? 'text-action' : 'text-muted'}`}>{tab.count}</span>
            )}
          </button>
        );
      })}
      <span ref={barRef} aria-hidden="true" className="tab-bar" />
    </div>
  );
}
