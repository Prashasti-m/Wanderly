import { useEffect, useState } from 'react';

/** True once the element is within a screen of being seen, so its pictures are not fetched before. */
export function useNear(ref, start = false) {
  const [near, setNear] = useState(start);
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: '100% 0px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near, ref]);
  return near;
}
