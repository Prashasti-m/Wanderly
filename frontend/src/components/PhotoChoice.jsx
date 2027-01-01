import React from 'react';
import { Check } from 'lucide-react';
import SmartImage from './SmartImage';
import { unsplash } from '../data/photoLibrary';

const PHOTOS = {
  Adventure: '1596021688656-35fdc9ed0274',
  Relaxation: '1507525428034-b723cf961d3e',
  Nature: '1448375240586-882707db888b',
  'Food and Culture': '1546833999-b9f581a1996d',
  Shopping: '1533900298318-6b8da08a523e',
  Luxury: '1551882547-ff40c63fe5fa',
  'Budget Friendly': '1504280390367-361c6d9f38f4',
};

/** Travel styles picked from photographs. More than one can be on. */
export default function PhotoChoice({ options, selected, onToggle, label }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {options.map((option) => {
        const on = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(option)}
            className={`tap group relative aspect-[4/3] overflow-hidden last:odd:col-span-2 last:odd:aspect-[8/3] sm:last:odd:aspect-auto rounded-2xl bg-navy text-left text-white ${on ? 'shadow-[0_0_0_3px_#fff,0_0_0_6px_#3072B5]' : ''}`}
          >
            <SmartImage src={unsplash(PHOTOS[option], 480)} alt="" className="photo-zoom absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-0 bg-[linear-gradient(180deg,transparent_30%,rgba(15,33,56,0.82))]" />
            <span className="absolute inset-x-3.5 bottom-3 text-base font-bold leading-tight tracking-[-0.015em]">{option}</span>
            {on && <span className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-action"><Check className="tick h-4 w-4" strokeWidth={3} /></span>}
          </button>
        );
      })}
    </div>
  );
}
