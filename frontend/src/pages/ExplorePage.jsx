import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Compass, MapPin, Search, Star } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import PublicLayout from '../layouts/PublicLayout';
import DestinationCard from '../components/DestinationCard';
import SmartImage from '../components/SmartImage';
import EmptyState from '../components/EmptyState';
import dashboardHeroBanner from '../assets/dashboard-hero-banner.jpg';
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

  const featuredDestination = filtered[0];
  const handleSelectDestination = (destination) => {
    navigate(`/trips/new?destination=${encodeURIComponent(`${destination.name}, ${destination.country}`)}`);
  };
  const Layout = isAuthenticated ? DashboardLayout : PublicLayout;
  const content = (
    <div className="space-y-8 sm:space-y-10">
      <section
        className="relative isolate overflow-hidden rounded-[28px] border border-white/80 bg-[#DCEEFF] shadow-[0_18px_44px_-28px_rgba(21,84,199,0.45)]"
        style={{
          backgroundImage: `url(${dashboardHeroBanner})`,
          backgroundPosition: 'center',
          backgroundSize: 'cover',
        }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(100deg,rgba(246,250,255,0.98)_0%,rgba(246,250,255,0.9)_38%,rgba(246,250,255,0.25)_73%,rgba(246,250,255,0.08)_100%)]"
        />
        <div className="relative grid min-h-[330px] items-center gap-7 px-6 py-8 sm:px-9 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(250px,320px)] lg:px-12">
          <div className="max-w-[620px]">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#CFE1FA] bg-white/75 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#2567B7] backdrop-blur-sm">
              <Compass className="h-3.5 w-3.5" />
              The Wanderly destination guide
            </span>
            <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1.08] tracking-tight text-[#102A50] sm:text-[40px] lg:text-[46px]">
              Find your crew&apos;s next <span className="text-[#0866E9]">great escape.</span>
            </h1>
            <p className="mt-3 max-w-[520px] text-sm leading-relaxed text-[#405977] sm:text-base">
              Discover memorable places, compare trip styles, and find a getaway everyone will be excited to plan.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#365A87]">
              <span className="rounded-full border border-white/80 bg-white/75 px-3 py-1.5 backdrop-blur-sm">
                {POPULAR_DESTINATIONS.length} handpicked destinations
              </span>
              <span className="rounded-full border border-white/80 bg-white/75 px-3 py-1.5 backdrop-blur-sm">
                Made for group trips
              </span>
            </div>
          </div>

          {featuredDestination && (
            <article className="hidden w-full overflow-hidden rounded-[24px] border border-white/80 bg-white/95 p-2.5 shadow-[0_18px_46px_-24px_rgba(16,42,80,0.42)] backdrop-blur-md lg:block">
              <div className="relative h-[150px] overflow-hidden rounded-[18px] bg-[#DCEEFF]">
                <SmartImage
                  src={featuredDestination.image}
                  alt={`${featuredDestination.name}, ${featuredDestination.country}`}
                  fallbackLabel={featuredDestination.name}
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-[#2567B7]">
                  Featured escape
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-2 pb-1 pt-3">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-bold text-[#102A50]">
                    {featuredDestination.name}
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#64748B]">
                    <MapPin className="h-3 w-3 text-[#0866E9]" />
                    {featuredDestination.country}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFF5DD] px-2.5 py-1 text-xs font-bold text-[#946200]">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {featuredDestination.rating}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectDestination(featuredDestination)}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0866E9] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#075BD8]"
              >
                Plan a trip here
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </article>
          )}
        </div>
      </section>

      <section className="relative z-10 -mt-3 rounded-[24px] border border-[#E2E8F0] bg-white p-4 shadow-[0_16px_40px_-28px_rgba(16,42,80,0.32)] sm:-mt-5 sm:p-5">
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
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#397FC5]">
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
