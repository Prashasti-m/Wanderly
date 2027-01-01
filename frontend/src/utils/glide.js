import { prefersStill } from '../hooks/useScene';

/** Runs a change of view as a dissolve where the browser can, and at once where it cannot. */
export function dissolve(change) {
  if (!document.startViewTransition || prefersStill()) {
    change();
    return Promise.resolve();
  }
  const transition = document.startViewTransition(change);
  // A second change can cut the first one short. That is expected, not an error.
  transition.ready.catch(() => {});
  return transition.finished.catch(() => {});
}

/** To a part of the same page: near ones scroll, far ones dissolve instead of racing past everything. */
export function glideTo(element) {
  if (!element) return;
  const far = Math.abs(element.getBoundingClientRect().top) > window.innerHeight * 0.9;
  if (far) dissolve(() => element.scrollIntoView({ behavior: 'instant', block: 'start' }));
  else element.scrollIntoView({ behavior: prefersStill() ? 'instant' : 'smooth', block: 'start' });
}
