import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, Search } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import PublicLayout from '../layouts/PublicLayout';
import EmptyState from '../components/EmptyState';
import MonthStage from '../features/explore/MonthStage';
import PlaceTile from '../features/explore/PlaceTile';
import PlaceView from '../features/explore/PlaceView';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { POPULAR_DESTINATIONS, TRAVEL_VIBES } from '../data/mockData';

/** Rows of two and three in turn, with the last row stretched to fill the width. */
function tileSpans(count) {
  const spans = [];
  for (let row = 0; spans.length < count; row += 1) {
    const left = count - spans.length;
    if (left === 1) spans.push('col-span-2 lg:col-span-12');
    else if (left === 2 || left === 4) spans.push('lg:col-span-6', 'lg:col-span-6');
    else if (row % 2) spans.push('lg:col-span-4', 'lg:col-span-4', 'lg:col-span-4');
    else spans.push(...(row % 4 ? ['lg:col-span-5', 'lg:col-span-7'] : ['lg:col-span-7', 'lg:col-span-5']));
  }
  return spans;
}

/** How wide a tile is drawn, so the browser fetches a photograph that fits it. */
const sizesOf = (span) => {
  const columns = Number(span.match(/lg:col-span-(\d+)/)[1]);
  return `(min-width: 1024px) ${Math.round((columns / 12) * 90)}vw, ${span.startsWith('col-span-2') ? 94 : 47}vw`;
};

export default function ExplorePage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { invitations } = useTrips();
  const [query, setQuery] = useState('');
  const [selectedVibe, setSelectedVibe] = useState('All');
  const [opened, setOpened] = useState(null);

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

  const open = useCallback((place, poster) => setOpened({ place, poster }), []);
  const plan = useCallback((destination) => {
    navigate(`/trips/new?destination=${encodeURIComponent(`${destination.name}, ${destination.country}`)}`);
  }, [navigate]);
  const spans = tileSpans(filtered.length);

  const Layout = isAuthenticated ? DashboardLayout : PublicLayout;
  const content = (
    <div>
      <MonthStage onOpen={open} onPlan={plan} covered={Boolean(opened)} />

      <div className="mt-8 flex flex-col gap-3.5 sm:gap-5 sm:mt-16 lg:flex-row lg:items-end lg:justify-between">
        <h2 className="text-[1.375rem] sm:text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1] tracking-[-0.04em]">Or pick a mood</h2>
        <div className="relative w-full lg:w-96">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Beach, rafting, forts" aria-label="Search destinations" className="field pl-12" />
        </div>
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto sm:mt-6 px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter by travel style">
        {['All', ...TRAVEL_VIBES].map((vibe) => (
          <button
            key={vibe}
            type="button"
            aria-pressed={selectedVibe === vibe}
            onClick={() => setSelectedVibe(vibe)}
            className={`tap min-h-11 shrink-0 rounded-xl px-4 text-[15px] font-medium sm:text-base ${selectedVibe === vibe ? 'bg-action text-white' : 'bg-white text-ink hover:bg-pale'}`}
          >
            {vibe}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">{filtered.length} of {POPULAR_DESTINATIONS.length} places</p>

      {filtered.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={Compass}
            title="No places match"
            description="Try a different search or travel style."
            actionLabel="Clear search and filters"
            onAction={() => {
              setQuery('');
              setSelectedVibe('All');
            }}
          />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 sm:mt-7 gap-3 sm:gap-4 lg:grid-cols-12 lg:gap-5">
          {filtered.map((destination, index) => (
            <PlaceTile key={destination.id} place={destination} onOpen={open} onPlan={plan} className={spans[index]} sizes={sizesOf(spans[index])} />
          ))}
        </div>
      )}
      {opened && <PlaceView key={opened.place.id} place={opened.place} poster={opened.poster} onClose={() => setOpened(null)} onPlan={plan} />}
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
      {isAuthenticated ? content : <div className="frame py-5 sm:py-14">{content}</div>}
    </Layout>
  );
}
