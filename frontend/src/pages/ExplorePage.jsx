import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Compass } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import DestinationCard from '../components/DestinationCard';
import DestinationCarousel from '../components/DestinationCarousel';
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

  const handleSelectDestination = (destination) => {
    navigate(`/trips/new?destination=${encodeURIComponent(`${destination.name}, ${destination.country}`)}`);
  };

  return (
    <PublicLayout>
      <section className="bg-gradient-to-b from-[#DCEEFF] to-[#F5F9FE] border-b border-[#DCE7F2] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="rounded-full bg-[#DCEEFF] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#397FC5]">
              Explore Destinations
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold text-[#172B45] sm:text-4xl">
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
                className="w-full rounded-2xl border border-[#DCE7F2] bg-white py-3 pl-10 pr-4 text-sm shadow-soft focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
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
                      ? 'bg-[#397FC5] text-white shadow-sm'
                      : 'bg-white text-[#64748B] border border-[#DCE7F2] hover:border-[#397FC5]/40'
                  }`}
                >
                  {vibe}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <DestinationCarousel destinations={filtered} onSelect={handleSelectDestination} />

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
          <>
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#397FC5]">
                  The full collection
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#172B45]">
                  Explore every destination
                </h2>
              </div>
              <span className="shrink-0 text-xs font-medium text-slate-500">
                {filtered.length} {filtered.length === 1 ? 'place' : 'places'}
              </span>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((dest) => (
                <DestinationCard
                  key={dest.id}
                  destination={dest}
                  onSelect={handleSelectDestination}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </PublicLayout>
  );
}
