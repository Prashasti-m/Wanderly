import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Compass } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import DestinationCard from '../components/DestinationCard';
import EmptyState from '../components/EmptyState';
import { POPULAR_DESTINATIONS, TRAVEL_VIBES } from '../data/mockData';

export default function ExplorePage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedVibe, setSelectedVibe] = useState('All');

  const filtered = useMemo(() => {
    return POPULAR_DESTINATIONS.filter((dest) => {
      const matchesQuery =
        !query.trim() ||
        dest.name.toLowerCase().includes(query.toLowerCase()) ||
        dest.country.toLowerCase().includes(query.toLowerCase()) ||
        dest.description.toLowerCase().includes(query.toLowerCase());
      const matchesVibe = selectedVibe === 'All' || dest.vibe === selectedVibe;
      return matchesQuery && matchesVibe;
    });
  }, [query, selectedVibe]);

  return (
    <PublicLayout>
      <section className="bg-gradient-to-b from-[#ECF8F8] to-[#F8FAFC] border-b border-slate-200/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="rounded-full bg-[#087E83]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#087E83]">
              Explore Destinations
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold text-[#172B4D] sm:text-4xl">
              Curated group-friendly escapes
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              Pick a destination to pre-fill your group trip wizard with estimated budgets and top
              highlights.
            </p>
          </div>

          <div className="mt-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search city, country, or experience..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm shadow-soft focus:border-[#087E83] focus:outline-none focus:ring-2 focus:ring-[#087E83]/15"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {['All', ...TRAVEL_VIBES.slice(0, 5)].map((vibe) => (
                <button
                  key={vibe}
                  type="button"
                  onClick={() => setSelectedVibe(vibe)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                    selectedVibe === vibe
                      ? 'bg-[#087E83] text-white shadow-sm'
                      : 'bg-white text-[#42526E] border border-slate-200 hover:border-[#087E83]/40'
                  }`}
                >
                  {vibe}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="No matching destinations"
            description="Try clearing your search or choosing another travel vibe."
            actionLabel="Reset Filters"
            onAction={() => {
              setQuery('');
              setSelectedVibe('All');
            }}
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((dest) => (
              <DestinationCard
                key={dest.id}
                destination={dest}
                onSelect={(d) =>
                  navigate(`/trips/new?destination=${encodeURIComponent(`${d.name}, ${d.country}`)}`)
                }
              />
            ))}
          </div>
        )}
      </section>
    </PublicLayout>
  );
}
