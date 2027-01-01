import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, Search } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import SmartImage from '../components/SmartImage';
import { categoryOf } from '../components/category';
import Loader from '../components/Loader';
import DashboardLayout from '../layouts/DashboardLayout';
import Ledger from '../features/expenses/Ledger';
import PeopleBalances from '../features/expenses/PeopleBalances';
import SpendByCategory from '../features/expenses/SpendByCategory';
import TravelStory from '../features/trips/TravelStory';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { formatCurrency } from '../utils/formatters';
import { getPeopleBalances } from '../utils/tripInsights';

const sum = (items) => items.reduce((total, item) => total + (Number(item.amount) || 0), 0);

/** One photograph per trip with what it cost. Choosing one narrows the page to it. */
function TripSwitch({ trips, value, onChange, total }) {
  const tile = (selected) =>
    `tap group relative isolate block h-44 w-52 shrink-0 snap-start overflow-hidden rounded-2xl p-4 text-left text-white shadow-card outline-offset-4 ${selected ? 'ring-4 ring-action' : ''} ${value && !selected ? 'opacity-70' : ''}`;
  return (
    <div role="group" aria-label="Choose a trip" className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 py-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-10 lg:scroll-px-10 lg:px-10">
      <button type="button" aria-pressed={!value} onClick={() => onChange('')} className={`${tile(!value)} bg-navy`}>
        <span className="flex h-full flex-col justify-between">
          <span className="text-lg font-semibold leading-tight">All trips</span>
          <span className="tnum text-2xl font-bold tracking-[-0.03em]">{formatCurrency(total)}</span>
        </span>
      </button>
      {trips.map((trip) => (
        <button key={trip.id} type="button" aria-pressed={value === trip.id} onClick={() => onChange(value === trip.id ? '' : trip.id)} className={`${tile(value === trip.id)} bg-navy`}>
          <span className="absolute inset-0 -z-10">
            <SmartImage src={trip.coverImage} alt="" className="photo-zoom h-full w-full object-cover" />
            <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.62),rgba(15,33,56,0.18)_45%,rgba(15,33,56,0.86))]" />
          </span>
          <span className="flex h-full flex-col justify-between">
            <span className="line-clamp-2 text-lg font-semibold leading-tight">{trip.name}</span>
            <span className="tnum text-2xl font-bold tracking-[-0.03em]">{formatCurrency(sum(trip.expenses || []))}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export default function ExpensesPage() {
  const { trips, tripsLoading, tripsInitialized, tripsError } = useTrips();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [tripId, setTripId] = useState('');
  const [category, setCategory] = useState('');

  const spending = useMemo(() => trips.filter((trip) => trip.expenses?.length), [trips]);
  const chosen = useMemo(() => spending.filter((trip) => !tripId || trip.id === tripId), [spending, tripId]);
  const people = useMemo(() => getPeopleBalances(chosen, user), [chosen, user]);
  const net = people.reduce((total, person) => total + person.net, 0);
  const inTrips = useMemo(() => chosen.flatMap((trip) => trip.expenses.map((expense) => ({ ...expense, trip }))), [chosen]);
  const entries = useMemo(() => {
    const text = query.trim().toLowerCase();
    return inTrips
      .filter((entry) => !category || (entry.category || 'Other') === category)
      .filter((entry) => {
        if (!text) return true;
        const payer = entry.trip.members?.find((member) => member.id === entry.paidById)?.name;
        return [entry.title, entry.category, payer, entry.trip.name, entry.trip.destination].some((value) => String(value || '').toLowerCase().includes(text));
      });
  }, [inTrips, category, query]);

  const chooseTrip = (id) => {
    setTripId(id);
    setCategory('');
  };
  const openTrip = trips.find((trip) => trip.status !== 'Completed') || trips[0];
  const heading = 'text-[1.375rem] sm:text-[clamp(1.75rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.035em]';
  const square = Math.abs(net) < 0.5;

  return (
    <DashboardLayout>
      <h1 className="sr-only">Expenses</h1>
      {tripsError && <p role="alert" className="mb-6 rounded bg-rose-50 px-4 py-3 text-sm text-rose-700">{tripsError}</p>}

      {tripsLoading && !tripsInitialized ? (
        <Loader title="Adding it all up" />
      ) : !spending.length ? (
        <EmptyState
          icon={Receipt}
          title="No expenses logged yet"
          description="Add what anyone pays on a trip and it appears here, already split."
          actionLabel={openTrip ? 'Open a trip' : 'Create a trip'}
          onAction={() => navigate(openTrip ? `/trips/${openTrip.id}?tab=expenses` : '/trips/new')}
        />
      ) : (
        <div className="space-y-9 sm:space-y-12">
          <section className="grid gap-x-14 gap-y-5 sm:gap-y-10 rounded-3xl bg-navy p-5 text-white shadow-card sm:p-9 lg:grid-cols-[7fr_5fr] lg:items-center">
            <div>
              <p className="text-base font-medium text-pale sm:text-xl">{square ? 'Nothing to pay, nothing to collect' : net > 0 ? 'Your friends owe you' : 'You owe your friends'}</p>
              <p className="tnum mt-2 text-[2.75rem] sm:text-[clamp(3.5rem,10vw,8.5rem)] font-bold leading-[0.86] tracking-[-0.055em]">{square ? 'All square' : formatCurrency(Math.abs(net))}</p>
              <p className="mt-3 max-w-[42ch] text-[15px] leading-relaxed sm:mt-6 sm:text-lg sm:leading-relaxed text-pale">
                {tripId ? `On ${chosen[0]?.name}.` : `Across ${spending.length} ${spending.length === 1 ? 'trip' : 'trips'} and ${inTrips.length} payments.`}
              </p>
            </div>
            {people.length > 0 && <PeopleBalances people={people} light />}
          </section>

          <TravelStory trips={trips} user={user} />

          <section>
            <h2 className={heading}>What each trip cost</h2>
            <div className="mt-4"><TripSwitch trips={spending} value={tripId} onChange={chooseTrip} total={sum(spending.flatMap((trip) => trip.expenses))} /></div>
          </section>

          <div className="grid gap-x-10 gap-y-9 sm:gap-y-10 lg:grid-cols-[5fr_7fr]">
            <section className="self-start lg:sticky lg:top-28">
              <h2 className={heading}>Where it went</h2>
              <div className="mt-2 sm:mt-5"><SpendByCategory expenses={inTrips} value={category} onChange={setCategory} /></div>
            </section>
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
                <h2 className={heading}>{category ? categoryOf(category).short : 'Every payment'}</h2>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Taxi, Goa, Dev" aria-label="Search expenses" className="field pl-11" />
                </div>
              </div>
              <div className="mt-4 sm:mt-6">
                {entries.length ? (
                  <Ledger entries={entries} user={user} showTrip={!tripId} />
                ) : (
                  <EmptyState
                    title="Nothing matches"
                    description="Try another word, or go back to every payment."
                    actionLabel="Show everything"
                    onAction={() => { setQuery(''); setCategory(''); setTripId(''); }}
                  />
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
