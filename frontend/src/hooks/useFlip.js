import { useLayoutEffect, useRef } from 'react';
import { prefersStill } from './useScene';

/**
 * Rows travel to their new place when a list changes order. Put `ref={flip(id)}` on each row
 * and pass a value that changes with the order.
 */
export function useFlip(signature, duration = 340) {
  const nodes = useRef(new Map());
  const places = useRef(new Map());
  const setters = useRef(new Map());

  useLayoutEffect(() => {
    const next = new Map();
    nodes.current.forEach((node, id) => {
      if (!node?.isConnected) return;
      const box = node.getBoundingClientRect();
      const at = { x: box.left + window.scrollX, y: box.top + window.scrollY };
      const before = places.current.get(id);
      next.set(id, at);
      if (!before || prefersStill()) return;
      const dx = before.x - at.x;
      const dy = before.y - at.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
        duration,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
      });
    });
    places.current = next;
  }, [signature, duration]);

  return (id) => {
    if (!setters.current.has(id)) {
      setters.current.set(id, (node) => (node ? nodes.current.set(id, node) : nodes.current.delete(id)));
    }
    return setters.current.get(id);
  };
}

export default useFlip;
