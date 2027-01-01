import React, { useCallback, useEffect, useRef, useState } from 'react';
import { prefersStill } from '../hooks/useScene';

const wrap = (value, size) => ((((value + size / 2) % size) + size) % size) - size / 2;

/**
 * An endless row of cards standing round a wide drum: the chosen one is nearest and faces you, the
 * others turn away and sink into `haze`, the colour of the page behind. It follows `cycle` (see useCycle), can be dragged
 * or swiped with momentum, and answers to the arrow keys. The page itself scrolls past freely.
 * `children(item, { active, away, index })` draws one card; `away` counts the cards from the centre.
 */
export default function Reel({ items, cycle, cardClass, bend = 13, gap = 24, haze = '#0F2138',  label, children, className = '' }) {
  const stage = useRef(null);
  const cards = useRef([]);
  const state = useRef({ pos: cycle.index, goal: cycle.index, frame: 0, last: 0, drag: null, step: 1 });
  // A short list is repeated so the loop never shows a hole.
  const copies = Math.max(1, Math.ceil(7 / Math.max(1, items.length)));
  const count = items.length * copies;
  const [centre, setCentre] = useState(cycle.index);

  const draw = useCallback(() => {
    const s = state.current;
    const width = stage.current?.clientWidth || 1;
    const each = (bend * Math.PI) / 180;
    // The radius at which neighbouring cards meet edge to edge.
    const radius = s.step / (2 * Math.tan(each / 2));
    cards.current.forEach((card, index) => {
      if (!card) return;
      const away = wrap(index - s.pos, count);
      const angle = away * each;
      const x = Math.sin(angle) * radius;
      const visible = Math.abs(angle) < 1.3 && Math.abs(x) < width / 2 + s.step;
      card.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) return;
      const turn = Math.max(-1.2, Math.min(1.2, x / (width / 2)));
      card.style.transform = `translate3d(calc(-50% + ${x}px), 0, ${(Math.cos(angle) - 1) * radius}px) rotateY(${away * bend}deg)`;
      card.lastElementChild.style.opacity = Math.min(0.62, Math.abs(away) * 0.3).toFixed(3);
      card.style.zIndex = String(100 - Math.round(Math.abs(away) * 10));
      const pan = card.querySelector('[data-pan]');
      if (pan) pan.style.transform = `translate3d(${turn * -6}%, 0, 0) scale(1.16)`;
    });
  }, [bend, count]);

  const wake = useCallback(() => {
    const s = state.current;
    if (s.frame) return;
    const tick = (time) => {
      if (!stage.current) return;
      const step = s.last ? Math.min(48, time - s.last) : 16;
      s.last = time;
      if (!s.drag) s.pos += (s.goal - s.pos) * (1 - Math.exp(-step / 150));
      draw();
      if (s.drag || Math.abs(s.goal - s.pos) > 0.0008) s.frame = requestAnimationFrame(tick);
      else {
        s.pos = s.goal;
        draw();
        s.frame = 0;
        s.last = 0;
      }
    };
    if (prefersStill()) {
      s.pos = s.goal;
      draw();
      return;
    }
    s.frame = requestAnimationFrame(tick);
  }, [draw]);

  useEffect(() => {
    const measure = () => {
      state.current.step = (cards.current[0]?.offsetWidth || 1) + gap;
      draw();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(state.current.frame);
      state.current.frame = 0;
    };
  }, [draw, gap]);

  // Take the short way round to whatever the cycle points at.
  useEffect(() => {
    const s = state.current;
    s.goal = Math.round(s.goal) + wrap(cycle.index - Math.round(s.goal), items.length);
    setCentre(((s.goal % count) + count) % count);
    wake();
  }, [cycle.index, items.length, count, wake]);

  // Sideways trackpad and shift-wheel scrolling moves the row; vertical scrolling is left alone.
  useEffect(() => {
    const element = stage.current;
    let resting = 0;
    const onWheel = (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 6) return;
      event.preventDefault();
      if (event.timeStamp < resting) return;
      resting = event.timeStamp + 420;
      cycle.go((index) => index + Math.sign(event.deltaX));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [cycle.go]);

  const onPointerDown = (event) => {
    if (event.button !== 0 || state.current.drag) return;
    const s = state.current;
    s.drag = { id: event.pointerId, x: event.clientX, from: s.pos, moved: false, last: event.clientX, at: event.timeStamp, speed: 0 };
  };
  const onPointerMove = (event) => {
    const s = state.current;
    const drag = s.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 7) return;
      drag.moved = true;
      stage.current.setPointerCapture(event.pointerId);
      stage.current.dataset.dragging = 'true';
    }
    const time = Math.max(1, event.timeStamp - drag.at);
    drag.speed = drag.speed * 0.6 + ((event.clientX - drag.last) / time) * 0.4;
    drag.last = event.clientX;
    drag.at = event.timeStamp;
    s.pos = drag.from - dx / s.step;
    wake();
  };
  const onPointerUp = (event) => {
    const s = state.current;
    const drag = s.drag;
    if (!drag || drag.id !== event.pointerId) return;
    s.drag = null;
    if (!drag.moved) return;
    window.setTimeout(() => stage.current && delete stage.current.dataset.dragging, 0);
    const throwBy = Math.max(-1.5, Math.min(1.5, (-drag.speed * 220) / s.step));
    s.goal = Math.round(s.pos + throwBy);
    setCentre(((s.goal % count) + count) % count);
    cycle.go(s.goal);
    wake();
  };

  return (
    <div
      ref={stage}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      className={`reel relative touch-pan-y select-none [perspective:1300px] ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(event) => {
        // The release that ends a drag is not a click on the card under it.
        if (stage.current.dataset.dragging) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onDragStart={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        cycle.go((index) => index + step);
      }}
    >
      {Array.from({ length: count }, (_, index) => {
        const real = index % items.length;
        const active = index === centre;
        return (
          <div
            key={index}
            ref={(element) => {
              cards.current[index] = element;
            }}
            aria-hidden={!active || undefined}
            className={`absolute left-1/2 top-0 h-full will-change-transform rounded-3xl outline outline-1 outline-transparent shadow-[0_34px_50px_-30px_rgba(8,20,36,0.75)] [backface-visibility:hidden] ${cardClass}`}
          >
            {/* One clip around picture and haze together, so a turned card has a single clean edge. */}
            <div className="absolute inset-0 [clip-path:inset(1px_round_1.5rem)]">
              {children(items[real], { active, away: Math.abs(wrap(index - centre, count)), index: real, go: () => cycle.go(real) })}
            </div>
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 [clip-path:inset(1px_round_1.5rem)]" style={{ backgroundColor: haze }} />
          </div>
        );
      })}
    </div>
  );
}
