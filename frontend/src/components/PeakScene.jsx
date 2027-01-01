import React, { useRef } from 'react';
import { useScene } from '../hooks/useScene';
import { PHOTOS, masked } from '../features/landing/scenery';

/**
 * The mountain from the landing page as a quiet backdrop: three planes that shift slightly
 * with the pointer and the scroll. Place it inside a `relative overflow-hidden` box.
 */
export default function PeakScene({ width = 1800 }) {
  const root = useRef(null);
  const range = useRef(null);
  const cloud = useRef(null);
  const near = useRef(null);

  useScene(
    root,
    ({ x, y, view, intro }) => {
      const lift = (view - 0.5) * -46;
      const rise = (1 - intro) * 40;
      range.current.style.transform = `translate3d(${x * 7}px, ${y * 4 + lift * 0.4 + rise * 0.5}px, 0) scale(1.05)`;
      cloud.current.style.transform = `translate3d(${x * 16}px, ${y * 7 + lift * 0.7}px, 0)`;
      near.current.style.transform = `translate3d(${x * 22}px, ${y * 9 + lift + rise}px, 0) scale(1.1)`;
    },
    { introMs: 1100 }
  );

  return (
    <div ref={root} aria-hidden="true" className="peak-scene absolute inset-0 overflow-hidden">
      <img src="/scenes/mist-puff.webp" alt="" className="drift absolute left-[48%] top-[4%] w-[52%] min-w-[300px] opacity-50" />
      <div ref={range} className="absolute inset-0 will-change-transform">
        <div className="peak-plate plate" style={masked(PHOTOS.peak, 'peak-range', width)} />
      </div>
      <div ref={cloud} className="absolute inset-0 will-change-transform">
        <img src="/scenes/mist-puff.webp" alt="" className="drift-back absolute left-[24%] top-[50%] w-[60%] min-w-[320px] opacity-45" />
      </div>
      <div ref={near} className="absolute inset-0 will-change-transform">
        <div className="peak-plate plate" style={masked(PHOTOS.peak, 'peak-near', width)} />
      </div>
    </div>
  );
}
