import React, { useRef } from 'react';
import { useScene } from '../../hooks/useScene';
import { PHOTOS, photo } from './scenery';

const PARTS = [
  'Four friends, four budgets and',
  { img: PHOTOS.houseboat, alt: 'A houseboat on the Kerala backwaters' },
  'one very long group chat. Wanderly puts the money, the votes',
  { img: PHOTOS.windPalace, alt: 'Horses in front of the Hawa Mahal, Jaipur' },
  'and the days in one place, so the trip',
  { img: PHOTOS.beachHuts, alt: 'Beach huts under palms in Goa' },
  'actually happens.',
];

/** A statement that inks itself in as it is read, with photographs set into the line. */
export default function StatementScene() {
  const root = useRef(null);
  const pieces = useRef([]);
  pieces.current = [];
  const keep = (element) => element && pieces.current.push(element);

  useScene(
    root,
    ({ view }) => {
      const list = pieces.current;
      const lit = ((view - 0.24) / 0.36) * list.length;
      list.forEach((element, index) => {
        const t = Math.min(1, Math.max(0, lit - index));
        if (element.dataset.photo) {
          element.style.transform = `scale(${0.72 + t * 0.28}) rotate(${(1 - t) * -8}deg)`;
        } else {
          element.style.color = `color-mix(in srgb, #172B45 ${Math.round(t * 100)}%, #7F97B0)`;
        }
      });
    }
  );

  return (
    <section id="idea" ref={root} className="relative bg-paper pb-14 pt-12 sm:pb-28 sm:pt-20">
      <p className="frame max-w-[76rem] text-center text-[clamp(1.9rem,5.2vw,4.5rem)] font-bold leading-[1.14] tracking-[-0.035em] text-ink">
        {PARTS.map((part, index) =>
          typeof part === 'string' ? (
            part.split(' ').map((word, position) => (
              <React.Fragment key={`${index}-${position}`}>
                <span ref={keep}>{word}</span>{' '}
              </React.Fragment>
            ))
          ) : (
            <React.Fragment key={part.img}>
              <img
                ref={keep}
                data-photo="true"
                src={photo(part.img, 420)}
                alt={part.alt}
                loading="lazy"
                className="inline-block h-[0.86em] w-[1.75em] rounded-[0.22em] object-cover align-[-0.1em] shadow-float"
              />{' '}
            </React.Fragment>
          )
        )}
      </p>
    </section>
  );
}
