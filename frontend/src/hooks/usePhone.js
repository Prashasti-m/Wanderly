import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(max-width: 639px)');
const subscribe = (notify) => {
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

/** True on phone widths, for the few places where a phone gets its own layout. */
export const usePhone = () => useSyncExternalStore(subscribe, () => query.matches);
