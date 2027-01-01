import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, Printer, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../../components/Button';
import MemberAvatar from '../../components/MemberAvatar';
import SmartImage from '../../components/SmartImage';
import TripPhotoStage from './TripPhotoStage';
import { BalanceChart, Transfers } from '../expenses/SettleUp';
import Ledger from '../expenses/Ledger';
import SpendByCategory from '../expenses/SpendByCategory';
import { useAuth } from '../../context/AuthContext';
import { getTripPhotos } from '../../data/photoLibrary';
import { formatCurrency, formatDate, formatDateRange, getTripDurationDays } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { getMyMoney, isMe, localDay, plural } from '../../utils/tripInsights';

const cleanDayTitle = (title = '', number) =>
  String(title || '').replace(new RegExp(`^\\s*day\\s*${number}\\s*[:\\-–—.]\\s*`, 'i'), '').trim() || `Day ${number}`;

const heading = 'text-[1.375rem] sm:text-[clamp(1.75rem,3.4vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.035em]';

function Journey({ title, date, leg, from, to }) {
  return (
    <div className="rounded-3xl bg-white p-6 shadow-card sm:p-7">
      <p className="flex justify-between gap-4 text-base text-muted"><span>{title}</span><span className="tnum">{formatDate(date)}</span></p>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[1.25rem] sm:text-[clamp(1.5rem,2.8vw,2.1rem)] font-bold leading-tight tracking-[-0.035em]">
        {String(from).split(',')[0]} <ArrowRight className="h-6 w-6 shrink-0 text-action" /> {String(to).split(',')[0]}
      </p>
      <p className="tnum mt-4 text-base">
        {leg
          ? [leg.modeLabel || leg.mode, leg.operator, leg.farePerPersonINR > 0 && `${formatCurrency(leg.farePerPersonINR)} each`].filter(Boolean).join(', ')
          : 'Arranged outside Wanderly'}
      </p>
    </div>
  );
}

/** A finished trip, kept as an album: the pictures first, then the days, the money and the people. */
export default function CompletedTripSummaryView({ trip, isOrganizer = false, onDuplicate, onDelete }) {
  const { user } = useAuth();
  const [category, setCategory] = useState('');
  const members = trip.members || [];
  const expenses = trip.expenses || [];
  const itinerary = trip.itinerary || [];
  const money = useMemo(() => getMyMoney(trip, user), [trip, user]);
  const preferences = useMemo(() => getGroupPreferences(trip), [trip]);
  const photos = useMemo(() => getTripPhotos(trip, { width: 900, max: 12 }), [trip]);
  const favourites = useMemo(
    () => [...(trip.votingPlaces || [])].sort((a, b) => (b.likes - b.dislikes) - (a.likes - a.dislikes)).slice(0, 4),
    [trip.votingPlaces]
  );

  const days = getTripDurationDays(trip.startDate, trip.endDate);
  const stops = itinerary.reduce((sum, day) => sum + (day.activities?.length || 0), 0);
  const each = Math.round(money.totalSpent / Math.max(1, members.length));
  const left = preferences.totalGroupBudget - money.totalSpent;
  const packing = trip.packingList || [];
  const packed = packing.filter((item) => item.packed).length;
  const plan = trip.transportationPlan || {};
  const home = trip.startingLocation || plan.origin;
  const numbers = [
    [days, days === 1 ? 'day away' : 'days away'],
    [stops, stops === 1 ? 'stop' : 'stops'],
    [members.length, members.length === 1 ? 'traveller' : 'travellers'],
    [formatCurrency(each), 'spent each'],
  ].filter(([value]) => value);

  return (
    <div className="space-y-10 sm:space-y-24">
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3 sm:mb-7 sm:gap-x-4 sm:gap-y-4">
          <Link to="/trips" aria-label="Back to trips" className="tap print-hide flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white sm:h-12 sm:w-12 shadow-card hover:bg-pale">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1 basis-60">
            <h1 className="text-[1.375rem] sm:text-[clamp(1.75rem,3.6vw,2.75rem)] font-bold leading-[1.02] tracking-[-0.04em] [overflow-wrap:anywhere]">{trip.name}</h1>
            <p className="tnum mt-0.5 text-sm text-muted sm:mt-1.5 sm:text-base">{formatDateRange(trip.startDate, trip.endDate)}</p>
          </div>
          <div className="print-hide flex flex-wrap gap-2.5 max-sm:w-full max-sm:flex-nowrap max-sm:gap-1.5 max-sm:[&>*]:!px-3">
            {isOrganizer && onDelete && <Button variant="ghost" onClick={onDelete} iconLeft={<Trash2 className="h-4 w-4" />}>Delete</Button>}
            <Button variant="outline" onClick={() => window.print()} iconLeft={<Printer className="h-4 w-4" />}>Print</Button>
            {onDuplicate && <Button className="max-sm:order-first max-sm:flex-1" onClick={onDuplicate} iconLeft={<Copy className="h-4 w-4" />}>Plan it again</Button>}
          </div>
        </div>
        <div className="print-hide"><TripPhotoStage trip={trip} /></div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:mt-10 sm:gap-y-8 lg:flex lg:justify-between">
          {numbers.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="mt-1 text-[15px] text-muted sm:mt-2 sm:text-lg">{label}</dt>
              <dd className="tnum text-[2rem] sm:text-[clamp(2.75rem,7vw,5.5rem)] font-bold leading-[0.9] tracking-[-0.055em]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {itinerary.length > 0 && (
        <section>
          <h2 className={heading}>What you did</h2>
          <ol className="mt-4 space-y-8 sm:mt-8 sm:space-y-16">
            {itinerary.map((day, index) => {
              const own = (day.activities || []).find((stop) => stop.image)?.image;
              const picture = own || photos[(index + 1) % photos.length]?.src;
              const weekday = localDay(day.date)?.toLocaleDateString('en-IN', { weekday: 'long' });
              return (
                <li key={`${day.day}-${day.date || index}`} className="grid items-center gap-4 sm:gap-6 md:grid-cols-2 md:gap-12">
                  <div className={`group overflow-hidden rounded-3xl shadow-card ${index % 2 ? 'md:order-last' : ''}`}>
                    <SmartImage src={picture} alt="" className="photo-zoom aspect-[2/1] sm:aspect-[4/3] w-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[1.25rem] sm:text-[clamp(1.6rem,3vw,2.35rem)] font-bold leading-[1.05] tracking-[-0.035em]">{cleanDayTitle(day.title, day.day)}</h3>
                    <p className="tnum mt-1 text-[15px] text-muted sm:mt-2 sm:text-base">Day {day.day}{weekday ? `, ${weekday}` : ''}{day.date ? `, ${formatDate(day.date)}` : ''}</p>
                    <ul className="mt-3 divide-y divide-line border-y border-line sm:mt-5">
                      {(day.activities || []).map((stop, order) => (
                        <li key={stop.id || order} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-baseline gap-2.5 py-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:gap-3 sm:py-3.5">
                          <span className="tnum text-[15px] font-semibold text-action sm:text-base">{stop.startTime || stop.slot}</span>
                          <span className="min-w-0 text-base font-semibold leading-snug sm:text-lg sm:leading-snug tracking-[-0.015em]">{stop.title}</span>
                          <span className="tnum text-[15px] text-muted sm:text-base">{stop.cost > 0 ? formatCurrency(stop.cost) : ''}</span>
                        </li>
                      ))}
                    </ul>
                    {day.foodRecommendations?.length > 0 && <p className="mt-3 text-[15px] text-muted sm:mt-4 sm:text-base">Places to eat: {day.foodRecommendations.map((food) => food.name).join(', ')}.</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {expenses.length > 0 && (
        <section>
          <h2 className={heading}>What it cost</h2>
          <p className="tnum mt-1.5 max-w-[60ch] text-[15px] text-muted sm:mt-3 sm:text-lg">
            {formatCurrency(money.totalSpent)} between you{preferences.totalGroupBudget > 0 ? `, ${formatCurrency(Math.abs(left))} ${left >= 0 ? 'under' : 'over'} the budget you set` : ''}.
          </p>
          <div className="mt-4 grid items-start gap-7 sm:mt-8 sm:gap-10 lg:grid-cols-[5fr_7fr] lg:gap-14">
            <div className="space-y-8 lg:sticky lg:top-24">
              <SpendByCategory expenses={expenses} value={category} onChange={setCategory} />
              <Transfers settlements={money.settlements} user={user} />
            </div>
            <div className="space-y-8">
              <BalanceChart balances={money.memberBalances} user={user} />
              <Ledger user={user} entries={expenses.map((item) => ({ ...item, trip })).filter((item) => !category || (item.category || 'Other') === category)} />
            </div>
          </div>
        </section>
      )}

      <section>
        <h2 className={heading}>Who went</h2>
        <ul className="mt-4 grid gap-x-10 gap-y-4 sm:mt-8 sm:gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((member) => (
            <li key={member.id} className="flex items-start gap-4">
              <MemberAvatar name={member.name} color={member.avatarColor} size="lg" />
              <div className="min-w-0">
                <p className="text-base font-bold leading-tight sm:text-xl sm:leading-tight tracking-[-0.02em]">{isMe(member, user) ? 'You' : member.name}</p>
                <p className="mt-0.5 text-[15px] leading-snug text-muted sm:mt-1 sm:text-base sm:leading-snug">
                  {[member.role === 'Organizer' && 'Organised it', member.vibe, ...(member.interests || []).slice(0, 2)].filter(Boolean).join(', ') || 'Came along'}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {home && (
          <div className="mt-6 grid gap-4 sm:mt-10 md:grid-cols-2">
            <Journey title="Going" date={trip.startDate} leg={plan.selectedOutbound?.mode ? plan.selectedOutbound : null} from={home} to={trip.destination} />
            <Journey title="Coming back" date={trip.endDate} leg={plan.selectedReturn?.mode ? plan.selectedReturn : null} from={trip.destination} to={home} />
          </div>
        )}
      </section>

      {favourites.length > 0 && (
        <section>
          <h2 className={heading}>What the group voted for</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {favourites.map((place) => (
              <li key={place.id} className="flex items-center gap-3.5 py-3 sm:gap-5 sm:py-4">
                <SmartImage src={place.image} alt="" className="h-16 w-20 shrink-0 rounded-xl object-cover" />
                <span className="min-w-0 flex-1 text-base font-bold leading-snug sm:text-xl sm:leading-snug tracking-[-0.02em]">{place.name}</span>
                <span className="tnum shrink-0 text-sm text-muted sm:text-base">{place.likes} yes, {place.dislikes} no</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(packing.length > 0 || trip.weatherSummary) && (
        <p className="max-w-[60ch] text-base leading-relaxed text-muted">
          {packing.length > 0 && `${packed} of ${plural(packing.length, 'thing')} made it into the bags. `}
          {trip.weatherSummary && `The forecast said: ${trip.weatherSummary}`}
        </p>
      )}
    </div>
  );
}
