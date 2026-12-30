import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, Search } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import PublicLayout from '../layouts/PublicLayout';
import DestinationCard from '../components/DestinationCard';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { POPULAR_DESTINATIONS, TRAVEL_VIBES } from '../data/mockData';

export default function ExplorePage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { invitations } = useTrips();
  const [query, setQuery] = useState('');
  const [selectedVibe, setSelectedVibe] = useState('All');

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return POPULAR_DESTINATIONS.filter((destination) => {
      const searchableText = [
        destination.name,
        destination.country,
        destination.description,
        destination.vibe,
        ...(destination.highlights || []),
      ].join(' ').toLowerCase();
      const matchesQuery = !normalizedQuery || searchableText.includes(normalizedQuery);
      const matchesVibe = selectedVibe === 'All' ||
        destination.vibe.toLowerCase().includes(selectedVibe.toLowerCase());

      return matchesQuery && matchesVibe;
    });
  }, [query, selectedVibe]);

  const handleSelectDestination = (destination) => {
    navigate(`/trips/new?destination=${encodeURIComponent(`${destination.name}, ${destination.country}`)}`);
  };
  const Layout = isAuthenticated ? DashboardLayout : PublicLayout;
  const content = (
    <div className="space-y-8 sm:space-y-10">
      <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-4 shadow-[0_16px_40px_-28px_rgba(16,42,80,0.32)] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-[440px]">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#8393A8]" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search destinations, places, or experiences..."
              aria-label="Search destinations"
              className="h-12 w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFD] pl-11 pr-4 text-sm text-[#102A50] placeholder:text-[#8393A8] transition-colors focus:border-[#0866E9] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0866E9]/10"
            />
          </div>
          <p className="text-xs font-semibold text-[#64748B]">
            Showing <span className="text-[#102A50]">{filtered.length}</span> of {POPULAR_DESTINATIONS.length} destinations
          </p>
        </div>
        <div className="mt-4 border-t border-[#EEF2F7] pt-4">
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A8BA2]">
            Browse by travel style
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by travel style">
            {['All', ...TRAVEL_VIBES].map((vibe) => (
              <button
                key={vibe}
                type="button"
                aria-pressed={selectedVibe === vibe}
                onClick={() => setSelectedVibe(vibe)}
                className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  selectedVibe === vibe
                    ? 'border-[#0866E9] bg-[#0866E9] text-white shadow-[0_5px_14px_-7px_rgba(8,102,233,0.8)]'
                    : 'border-[#E2E8F0] bg-white text-[#526780] hover:border-[#AFCBF1] hover:bg-[#F4F8FF] hover:text-[#0866E9]'
                }`}
              >
                {vibe}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="destination-results-heading">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="No matching destinations"
            description="Try a different search or travel style to find your next getaway."
            actionLabel="Clear search and filters"
            onAction={() => {
              setQuery('');
              setSelectedVibe('All');
            }}
          />
        ) : (
          <>
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0866E9]">
                  Built for the whole crew
                </p>
                <h2 id="destination-results-heading" className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#102A50] sm:text-[28px]">
                  Places worth planning together
                </h2>
              </div>
              <p className="text-xs text-[#64748B]">Choose a destination to start your trip plan.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((destination) => (
                <DestinationCard
                  key={destination.id}
                  destination={destination}
                  onSelect={handleSelectDestination}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );

  return (
    <Layout
      {...(isAuthenticated
        ? {
            invitationCount: invitations.length,
            onShowInvitations: () => navigate('/trips?tab=invitations'),
          }
        : {})}
    >
      {isAuthenticated ? (
        content
      ) : (
        <div className="mx-auto max-w-[1600px] px-[3%] py-6 sm:py-8">
          {content}
        </div>
      )}
    </Layout>
  );
}
