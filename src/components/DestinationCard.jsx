import React from 'react';
import { MapPin, Star, ArrowUpRight, Clock } from 'lucide-react';
import SmartImage from './SmartImage';
import { formatCurrency } from '../utils/formatters';

export default function DestinationCard({ destination, onSelect }) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card">
      <div className="relative h-52 overflow-hidden">
        <SmartImage
          src={destination.image}
          alt={`${destination.name}, ${destination.country}`}
          fallbackLabel={destination.name}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#172B4D]/70 via-[#172B4D]/15 to-transparent" />
        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
          <span className="rounded-full bg-white/90 backdrop-blur-sm px-3 py-1 text-xs font-semibold text-[#087E83]">
            {destination.vibe}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#172B4D]/75 backdrop-blur-sm px-2.5 py-1 text-xs font-semibold text-white">
            <Star className="h-3.5 w-3.5 fill-[#FFAA5C] text-[#FFAA5C]" />
            {destination.rating}
          </span>
        </div>
        <div className="absolute bottom-3.5 left-4 right-4 text-white">
          <h3 className="font-display text-xl font-bold leading-tight">{destination.name}</h3>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-white/85">
            <MapPin className="h-3.5 w-3.5 text-[#FFAA5C]" />
            {destination.country}
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-sm leading-relaxed text-slate-600 line-clamp-2">
            {destination.description}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {destination.highlights?.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-lg bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#42526E]"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
              Est. / person
            </p>
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold text-[#172B4D]">
                {formatCurrency(destination.avgBudget)}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3 w-3" />
                {destination.duration}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect?.(destination)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83]/10 px-3.5 py-2 text-xs font-semibold text-[#087E83] transition-colors hover:bg-[#087E83] hover:text-white"
          >
            Plan Trip
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
