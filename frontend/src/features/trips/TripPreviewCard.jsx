import React, { useEffect, useRef, useState } from 'react';
import PeakScene from '../../components/PeakScene';
import PhotoFade from '../../components/PhotoFade';
import { POPULAR_DESTINATIONS } from '../../data/mockData';
import { formatDateRange } from '../../utils/formatters';
import { prefersStill, useScene } from '../../hooks/useScene';

const PICTURES = POPULAR_DESTINATIONS.map((place) => ({ src: place.image.replace(/w=\d+/, 'w=1100') }));

/**
 * The trip taking shape beside the form. It stands straight, with the photograph set back behind
 * the words; it only leans, and catches the light, while the mouse is on it.
 */
export default function TripPreviewCard({ form }) {
  const root = useRef(null);
  const photo = useRef(null);
  const words = useRef(null);
  const typed = (form.destination || '').trim().toLowerCase();
  const at = typed.length > 2 ? POPULAR_DESTINATIONS.findIndex((item) => `${item.name}, ${item.country}`.toLowerCase().includes(typed)) : -1;
  // The mountain stays until the first photograph has loaded.
  const [ready, setReady] = useState(-1);
  useEffect(() => {
    if (at < 0) {
      setReady(-1);
      return undefined;
    }
    let live = true;
    const image = new Image();
    image.src = PICTURES[at].src;
    image.decode().catch(() => {}).then(() => live && setReady(at));
    return () => { live = false; };
  }, [at]);
  const travellers = Number(form.memberCount) || 1;

  // Far things move against the pointer and near things with it, which is what gives the depth.
  useScene(root, ({ x, y }) => {
    photo.current.style.transform = `translate3d(${x * -12}px, ${y * -9}px, 0) scale(1.08)`;
    words.current.style.transform = `translate3d(${x * 5}px, ${y * 4}px, 0)`;
  });

  const lean = (event) => {
    if (event.pointerType !== 'mouse' || prefersStill()) return;
    const box = root.current.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    const { style } = root.current;
    style.setProperty('--lean-x', `${(0.5 - y) * 5}deg`);
    style.setProperty('--lean-y', `${(x - 0.5) * 6}deg`);
    style.setProperty('--light-x', `${(x - 0.5) * 100}%`);
    style.setProperty('--light-y', `${(y - 0.5) * 100}%`);
    root.current.dataset.lit = 'true';
  };
  const settle = () => {
    root.current.style.setProperty('--lean-x', '0deg');
    root.current.style.setProperty('--lean-y', '0deg');
    delete root.current.dataset.lit;
  };

  return (
    <div ref={root} onPointerMove={lean} onPointerLeave={settle} className="trip-card h-[34rem]">
      <div className="trip-card-body relative h-full rounded-3xl text-white">
        <div className="absolute inset-0 [clip-path:inset(0_round_1.5rem)]">
          <div ref={photo} className="absolute inset-0 will-change-transform">
            <PeakScene width={1400} />
            {ready >= 0 && <div className="photo-in absolute inset-0"><PhotoFade photos={PICTURES} cycle={{ index: ready }} eager /></div>}
          </div>
          {at !== ready && at >= 0 && <div className="line-loader !absolute inset-x-0 top-0 !h-[3px]" />}
          <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,transparent_38%,rgba(15,33,56,0.88)_84%)]" />
          <div aria-hidden="true" className="trip-card-light absolute -inset-1/2" />
        </div>
        <div ref={words} className="absolute inset-x-0 bottom-0 p-7 will-change-transform">
          <p className="line-clamp-3 text-[2rem] font-bold leading-[1.02] tracking-[-0.035em] [overflow-wrap:anywhere]">
            {form.name?.trim() || 'Your next trip'}
          </p>
          <p className="mt-2 text-lg">{form.destination?.trim() || 'Pick a destination'}</p>
          <p className="tnum mt-4 border-t border-white/30 pt-4 text-base">
            {form.startDate && form.endDate ? `${formatDateRange(form.startDate, form.endDate)}, ` : ''}
            {travellers} {travellers === 1 ? 'traveller' : 'travellers'}
          </p>
        </div>
      </div>
    </div>
  );
}
