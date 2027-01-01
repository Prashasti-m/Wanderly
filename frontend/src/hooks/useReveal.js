import { useEffect, useRef } from 'react';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Reveals an element once, when it scrolls into view. The element is visible by default:
 * the hidden state is only applied to things still below the fold, so nothing is ever lost
 * if the observer does not run.
 */
export function useReveal({ onReveal } = {}) {
  const ref = useRef(null);
  const callback = useRef(onReveal);
  callback.current = onReveal;

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      callback.current?.();
      return undefined;
    }

    const alreadyVisible = element.getBoundingClientRect().top < window.innerHeight * 0.9;
    if (!alreadyVisible) element.dataset.reveal = 'pending';

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        if (element.dataset.reveal === 'pending') element.dataset.reveal = 'in';
        callback.current?.();
        observer.disconnect();
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.05 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return ref;
}

export default useReveal;
