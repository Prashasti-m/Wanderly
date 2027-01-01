import React, { useEffect, useRef, useState } from 'react';
import SmartImage from './SmartImage';
import { useCycle } from '../hooks/useCycle';
import { useNear } from '../hooks/useNear';

/**
 * Photographs that dissolve into each other inside a `relative overflow-hidden` box, each one
 * drifting slowly while it is up. A picture only starts to dissolve in once it has
 * loaded; until then the one before it stays, with a line running if that takes a moment. A
 * `poster` already on screen can stand in for the first one. Pass a `cycle` to control it from outside.
 */
export default function PhotoFade({ photos, cycle: outer, offset = 0, delay = 5200, eager = false, poster = '' }) {
  const box = useRef(null);
  const near = useNear(box, eager);
  const own = useCycle(photos.length, { delay, offset });
  const cycle = outer || own;
  const wanted = Math.min(cycle.index, photos.length - 1);
  const [current, setCurrent] = useState(wanted);
  const [slow, setSlow] = useState(false);
  const layers = useRef([{ key: 0, index: current }]);
  const top = layers.current[layers.current.length - 1];
  // The picture that was up stays underneath while the new one dissolves in over it.
  if (top.index !== current) layers.current = [top, { key: top.key + 1, index: current }];

  const wantedSrc = photos[wanted]?.src;
  useEffect(() => {
    if (wanted === current || !wantedSrc) return undefined;
    if (!near) {
      setCurrent(wanted);
      return undefined;
    }
    let live = true;
    const timer = window.setTimeout(() => setSlow(true), 300);
    const show = () => {
      if (!live) return;
      window.clearTimeout(timer);
      setSlow(false);
      setCurrent(wanted);
    };
    const image = new Image();
    image.src = wantedSrc;
    image.decode().then(show, show);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [wanted, wantedSrc, current, near]);

  // Fetch the next picture early so it never dissolves into an empty frame, but after the page's own.
  const following = photos[(current + 1) % photos.length]?.src;
  useEffect(() => {
    if (!following || !near) return undefined;
    const timer = window.setTimeout(() => { new Image().src = following; }, 1200);
    return () => window.clearTimeout(timer);
  }, [following, near]);

  return (
    <div ref={(element) => { box.current = element; if (!outer) own.ref.current = element; }} aria-hidden="true" className="absolute inset-0">
      {poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {near && layers.current.map(({ key, index }) => photos[index] && (
        <div key={key} className={`absolute inset-0 ${key ? 'photo-in' : ''}`}>
          <SmartImage src={photos[index].src} alt="" eager={eager || key > 0} className="photo-drift h-full w-full object-cover" />
        </div>
      ))}
      {slow && <div className="line-loader !absolute inset-x-0 top-0 !h-[3px]" />}
    </div>
  );
}
