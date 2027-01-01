import { useEffect, useRef } from 'react';
import { afterBoot } from '../utils/boot';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const easeOut = (t) => 1 - (1 - t) ** 4;

export const lerp = (from, to, t) => from + (to - from) * t;
/** Progress of t through the window [start, end], eased at both ends. */
export const span = (t, start, end) => {
  const x = clamp((t - start) / (end - start));
  return x * x * (3 - 2 * x);
};
export const prefersStill = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Drives one scroll scene. `draw` receives smoothed values and writes transforms straight to
 * refs, so React never renders per frame:
 *   p      0 to 1 while the section is pinned
 *   view   0 when its top meets the bottom of the window, 1 when its bottom leaves the top
 *   x, y   pointer position from the centre, -1 to 1 (0 on touch)
 *   intro  0 to 1 once, when the scene first plays
 * The entrance waits for the opening screen to lift, so nobody misses it. The loop sleeps whenever the scene is off screen or has settled. With reduced motion it
 * draws a single resting frame.
 */
export function useScene(ref, draw, { introMs = 0, rest = 0 } = {}) {
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    if (prefersStill()) {
      const drawStill = () =>
        drawRef.current({ p: rest, view: 0.5, x: 0, y: 0, intro: 1, vw: window.innerWidth, vh: window.innerHeight });
      drawStill();
      window.addEventListener('resize', drawStill);
      return () => window.removeEventListener('resize', drawStill);
    }

    let top = 0;
    let height = 0;
    let vw = 0;
    let vh = 0;
    let frame = 0;
    let last = 0;
    let visible = false;
    let started = 0;
    let open = !introMs;
    const now = { p: null, view: 0, x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };

    const target = () => {
      const scrolled = window.scrollY - top;
      return {
        p: clamp(scrolled / Math.max(1, height - vh)),
        view: clamp((scrolled + vh) / (height + vh)),
        ...pointer,
      };
    };

    const tick = (time) => {
      // The elements can leave the page a frame before this effect is cleaned up.
      if (!ref.current) return;
      const goal = target();
      const step = last ? Math.min(64, time - last) : 16;
      last = time;
      if (now.p === null) Object.assign(now, goal);
      const follow = 1 - Math.exp(-step / 85);
      const drift = 1 - Math.exp(-step / 220);
      now.p += (goal.p - now.p) * follow;
      now.view += (goal.view - now.view) * follow;
      now.x += (goal.x - now.x) * drift;
      now.y += (goal.y - now.y) * drift;
      if (!started && open) started = time;
      const intro = !started ? 0 : introMs ? easeOut(clamp((time - started) / introMs)) : 1;
      drawRef.current({ ...now, intro, vw, vh });

      const settled =
        intro === 1 &&
        Math.abs(goal.p - now.p) < 0.0004 &&
        Math.abs(goal.view - now.view) < 0.0004 &&
        Math.abs(goal.x - now.x) < 0.002 &&
        Math.abs(goal.y - now.y) < 0.002;
      if (visible && !settled) frame = requestAnimationFrame(tick);
      else {
        frame = 0;
        last = 0;
      }
    };
    const wake = () => {
      if (visible && !frame) frame = requestAnimationFrame(tick);
    };

    const measure = () => {
      const rect = element.getBoundingClientRect();
      top = rect.top + window.scrollY;
      height = rect.height;
      vw = document.documentElement.clientWidth;
      vh = window.innerHeight;
      wake();
    };
    const onPointer = (event) => {
      if (event.pointerType !== 'mouse') return;
      pointer.x = (event.clientX / vw) * 2 - 1;
      pointer.y = (event.clientY / vh) * 2 - 1;
      wake();
    };

    const visibility = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) measure();
      },
      { rootMargin: '20% 0px' }
    );
    visibility.observe(element);
    const stopWaiting = open ? () => {} : afterBoot(() => {
      open = true;
      wake();
    });
    const size = new ResizeObserver(measure);
    size.observe(element);
    size.observe(document.body);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('resize', measure);

    return () => {
      cancelAnimationFrame(frame);
      stopWaiting();
      visibility.disconnect();
      size.disconnect();
      window.removeEventListener('scroll', wake);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', measure);
    };
  }, [ref, introMs, rest]);
}

export default useScene;
