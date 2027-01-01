import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersStill } from './useScene';

/**
 * Moves through `count` items by itself. It waits while the pointer or keyboard focus is on it,
 * while it is off screen, and while the tab is hidden; with reduced motion it only moves by hand.
 * Spread `holdProps` on the element that should pause it, and put `ref` on the same element.
 */
export function useCycle(count, { delay = 4500, start = 0, offset = 0, pause = false } = {}) {
  const ref = useRef(null);
  const [index, setIndex] = useState(start);
  const [playing, setPlaying] = useState(() => !prefersStill());
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(false);
  const [awake, setAwake] = useState(true);
  const first = useRef(true);

  const go = useCallback((next) => {
    setIndex((current) => {
      const target = typeof next === 'function' ? next(current) : next;
      return count > 0 ? ((target % count) + count) % count : 0;
    });
  }, [count]);

  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(element);
    const onVisibility = () => setAwake(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const running = playing && !pause && !held && seen && awake && count > 1;

  useEffect(() => {
    if (!running) return undefined;
    // `offset` keeps several of these on one page from changing in step.
    const wait = delay + (first.current ? offset : 0);
    const timer = window.setTimeout(() => {
      first.current = false;
      go((current) => current + 1);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [running, index, delay, offset, go]);

  const holdProps = {
    onPointerEnter: (event) => event.pointerType === 'mouse' && setHeld(true),
    onPointerLeave: (event) => event.pointerType === 'mouse' && setHeld(false),
    onFocus: (event) => event.target.matches?.(':focus-visible') && setHeld(true),
    onBlur: () => setHeld(false),
  };

  return { ref, index, go, next: () => go((i) => i + 1), prev: () => go((i) => i - 1), playing, setPlaying, running, holdProps, delay };
}

export default useCycle;
