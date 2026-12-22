import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Printer,
  Trash2,
  Trophy,
  Utensils,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import MemberAvatar from '../../components/MemberAvatar';
import Button from '../../components/Button';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import {
  formatCurrency,
  formatDate,
  formatDateRange,
  getTripDurationDays,
} from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';

function cleanDayTitle(title = '', dayNumber) {
  const regex = new RegExp(`^\\s*day\\s*${dayNumber}\\s*[:\\-–—.]\\s*`, 'i');
  return String(title || '').replace(regex, '').trim() || `Day ${dayNumber}`;
}

function getWeekdayLabel(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return parsed.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

function formatMinutes(minutes) {
  const mins = Number(minutes);
  if (!Number.isFinite(mins) || mins <= 0) return '—';
  const hrs = Math.floor(mins / 60);
  const rem = Math.round(mins % 60);
  if (hrs > 0 && rem > 0) return `${hrs}h ${rem}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${rem}m`;
}

function formatJourneyTime(raw) {
  if (!raw) return '—';
  if (/^\d{1,2}:\d{2}/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function TicketStrip({ stubLabel, stubTone = 'teal', fields, highlightLabel, highlightValue, highlightSub }) {
  const stubBg = stubTone === 'dark'
    ? 'bg-[#172B4D]'
    : stubTone === 'navy'
      ? 'bg-[#0F4C5C]'
      : 'bg-[#087E83]';

  return (
    <div className="flex flex-col sm:flex-row overflow-hidden rounded-2xl border border-slate-300/80 bg-white">
      {/* Left colored stub */}
      <div className={`${stubBg} flex items-center justify-center px-4 py-3 sm:w-28 shrink-0 text-white`}>
        <span className="font-display text-sm font-bold tracking-wide text-center leading-tight">
          {stubLabel}
        </span>
      </div>

      {/* Middle structured fields */}
      <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 divide-y divide-slate-100 sm:divide-y-0 sm:gap-y-2.5 p-3.5 sm:px-5 sm:py-3.5 text-xs">
        {fields.map((field) => (
          <div key={field.label} className={`pr-3 ${field.span ? 'col-span-2 sm:col-span-2' : ''}`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {field.label}
            </p>
            <p className="mt-0.5 font-semibold text-[#172B4D] break-words">
              {field.value || '—'}
            </p>
          </div>
        ))}
      </div>

      {/* Perforated divider + warm cream right stub */}
      <div className="border-t sm:border-t-0 sm:border-l border-dashed border-slate-300 bg-[#FDF3D7] px-4 py-3 sm:w-44 shrink-0 flex flex-col items-center justify-center text-center">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6D1F]">
          {highlightLabel}
        </p>
        <p className="mt-1 font-display text-base font-extrabold text-[#172B4D] break-words">
          {highlightValue}
        </p>
        {highlightSub && (
          <p className="mt-0.5 text-[10px] font-medium text-[#6F5820]">
            {highlightSub}
          </p>
        )}
      </div>
    </div>
  );
}

export default function CompletedTripSummaryView({
  trip,
  isOrganizer = false,
  onDuplicate,
  onDelete,
}) {
  const durationDays = getTripDurationDays(trip.startDate, trip.endDate);
  const members = trip.members || [];
  const memberCount = Math.max(1, members.length);
  const groupPreferences = useMemo(() => getGroupPreferences(trip), [trip]);
  const { totalSpent, memberBalances, settlements } = useMemo(
    () => calculateExpenseSplits(members, trip.expenses || []),
    [members, trip.expenses]
  );

  const itinerary = trip.itinerary || [];
  const totalStops = useMemo(
    () => itinerary.reduce((sum, day) => sum + (day.activities?.length || 0), 0),
    [itinerary]
  );

  const memberLookup = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [members]);

  const categorySummary = useMemo(() => {
    const map = new Map();
    (trip.expenses || []).forEach((exp) => {
      const cat = exp.category || 'Other';
      map.set(cat, (map.get(cat) || 0) + (Number(exp.amount) || 0));
    });
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
  }, [trip.expenses]);

  const votingPlaces = useMemo(() => {
    return [...(trip.votingPlaces || [])].sort(
      (a, b) => (b.likes - b.dislikes) - (a.likes - a.dislikes)
    );
  }, [trip.votingPlaces]);

  const packingList = trip.packingList || [];
  const packedCount = packingList.filter((item) => item.packed).length;
  const packingPct = packingList.length > 0 ? Math.round((packedCount / packingList.length) * 100) : 0;

  const packingByCategory = useMemo(() => {
    const map = new Map();
    packingList.forEach((item) => {
      const cat = item.category || 'Other';
      const entry = map.get(cat) || { total: 0, packed: 0 };
      entry.total += 1;
      if (item.packed) entry.packed += 1;
      map.set(cat, entry);
    });
    return Array.from(map.entries());
  }, [packingList]);

  const transportPlan = trip.transportationPlan || {};
  const outbound = transportPlan.selectedOutbound?.mode ? transportPlan.selectedOutbound : null;
  const returnLeg = transportPlan.selectedReturn?.mode ? transportPlan.selectedReturn : null;
  const originLabel = trip.startingLocation || transportPlan.origin || trip.destination;
  const firstStop = transportPlan.firstLocation || itinerary[0]?.activities?.[0]?.location || trip.destination;
  const lastDay = itinerary[itinerary.length - 1];
  const lastStop = transportPlan.lastLocation || lastDay?.activities?.[lastDay.activities.length - 1]?.location || trip.destination;

  const travelerNames = members.map((m) => m.name).join(', ') || '—';
  const completedDateLabel = trip.completedAt ? formatDate(trip.completedAt) : formatDate(trip.endDate);
  const perPersonSpend = memberCount > 0 ? Math.round(totalSpent / memberCount) : 0;
  const remainingBudget = groupPreferences.totalGroupBudget - totalSpent;

  const weatherLine = useMemo(() => {
    const meta = trip.weatherMeta;
    if (meta && Number.isFinite(meta.tempMinC) && Number.isFinite(meta.tempMaxC)) {
      const rain = meta.rainProbabilityMax != null ? ` · ${Math.round(meta.rainProbabilityMax)}% rain` : '';
      return `${Math.round(meta.tempMinC)}°C – ${Math.round(meta.tempMaxC)}°C${rain}`;
    }
    return trip.weatherSummary || 'Not recorded';
  }, [trip.weatherMeta, trip.weatherSummary]);

  return (
    <div className="space-y-4">
      {/* Compact top controls outside the printed sheet */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#087E83] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Previous Trips
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#172B4D] hover:bg-slate-50 transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          {isOrganizer && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
          {onDuplicate && (
            <Button
              size="sm"
              iconLeft={<Copy className="h-4 w-4" />}
              onClick={onDuplicate}
            >
              Duplicate / Plan Again
            </Button>
          )}
        </div>
      </div>

      {/* Main Travel Dossier Sheet */}
      <article className="mx-auto max-w-5xl rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-card space-y-7 print:border-0 print:shadow-none print:p-0">
        {/* Signature Teal Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#087E83] px-5 py-4 sm:px-7 sm:py-5 text-white">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/75">
                Wanderly Archive · Read-only Briefing
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                {trip.name}
              </h2>
            </div>
            <div className="hidden sm:block h-10 w-px bg-white/25" />
            <div className="text-xs text-white/90 space-y-0.5">
              <p className="font-semibold flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#FFAA5C]" />
                {trip.destination}
              </p>
              <p className="text-white/80">
                Completed {completedDateLabel}
              </p>
            </div>
          </div>

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 border border-white/25">
            <Clock className="h-6 w-6 text-white" />
          </div>
        </header>

        {/* Underlined Passport Metadata Grid */}
        <section className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {[
            { label: 'Trip', value: trip.name },
            { label: 'Dates', value: `${formatDateRange(trip.startDate, trip.endDate)} (${durationDays} ${durationDays === 1 ? 'day' : 'days'})` },
            { label: 'Travelers', value: `${travelerNames} (${members.length})` },
            { label: 'From', value: originLabel },
            { label: 'Weather', value: weatherLine },
            { label: 'Status', value: `Completed · ${totalStops} itinerary ${totalStops === 1 ? 'stop' : 'stops'}` },
          ].map((item) => (
            <div key={item.label} className="flex items-baseline gap-2.5 border-b border-slate-300/80 pb-1.5 min-w-0">
              <span className="shrink-0 text-xs font-bold text-[#172B4D]">{item.label}:</span>
              <span className="truncate text-xs font-medium text-slate-600">{item.value}</span>
            </div>
          ))}
          {trip.description && (
            <div className="sm:col-span-2 lg:col-span-3 flex items-baseline gap-2.5 border-b border-slate-300/80 pb-1.5">
              <span className="shrink-0 text-xs font-bold text-[#172B4D]">Notes:</span>
              <span className="text-xs text-slate-600">{trip.description}</span>
            </div>
          )}
        </section>

        {/* Boarding-Pass Travel & Budget Strips */}
        <section className="space-y-3">
          <h3 className="font-display text-sm font-extrabold text-[#087E83] tracking-wide">
            Travel &amp; Budget Summary
          </h3>

          <TicketStrip
            stubLabel="Outbound"
            stubTone="teal"
            fields={[
              { label: 'Date', value: formatDate(trip.startDate) },
              { label: 'Mode / Operator', value: outbound ? `${outbound.modeLabel || outbound.mode}${outbound.operator ? ` · ${outbound.operator}` : ''}` : 'Not booked in app' },
              { label: 'Duration', value: outbound ? formatMinutes(outbound.durationMinutes) : '—' },
              { label: 'From', value: outbound?.origin || originLabel },
              { label: 'To', value: outbound?.destination || firstStop },
              { label: 'Time', value: outbound?.departureAt ? `${formatJourneyTime(outbound.departureAt)} → ${formatJourneyTime(outbound.arrivalAt)}` : '—' },
            ]}
            highlightLabel={outbound?.farePerPersonINR ? 'Fare / Person' : 'Leg Status'}
            highlightValue={outbound?.farePerPersonINR ? formatCurrency(outbound.farePerPersonINR) : 'Logged'}
            highlightSub={outbound?.fareType && outbound.fareType !== 'unavailable' ? `${outbound.fareType} fare` : 'Start of trip'}
          />

          <TicketStrip
            stubLabel="Return"
            stubTone="navy"
            fields={[
              { label: 'Date', value: formatDate(trip.endDate) },
              { label: 'Mode / Operator', value: returnLeg ? `${returnLeg.modeLabel || returnLeg.mode}${returnLeg.operator ? ` · ${returnLeg.operator}` : ''}` : 'Not booked in app' },
              { label: 'Duration', value: returnLeg ? formatMinutes(returnLeg.durationMinutes) : '—' },
              { label: 'From', value: returnLeg?.origin || lastStop },
              { label: 'To', value: returnLeg?.destination || originLabel },
              { label: 'Time', value: returnLeg?.departureAt ? `${formatJourneyTime(returnLeg.departureAt)} → ${formatJourneyTime(returnLeg.arrivalAt)}` : '—' },
            ]}
            highlightLabel={returnLeg?.farePerPersonINR ? 'Fare / Person' : 'Leg Status'}
            highlightValue={returnLeg?.farePerPersonINR ? formatCurrency(returnLeg.farePerPersonINR) : 'Logged'}
            highlightSub={returnLeg?.fareType && returnLeg.fareType !== 'unavailable' ? `${returnLeg.fareType} fare` : 'End of trip'}
          />

          <TicketStrip
            stubLabel="Finances"
            stubTone="dark"
            fields={[
              { label: 'Planned Group Budget', value: formatCurrency(groupPreferences.totalGroupBudget) },
              { label: 'Total Expenses Logged', value: `${formatCurrency(totalSpent)} (${(trip.expenses || []).length} items)` },
              { label: 'vs. Budget', value: groupPreferences.totalGroupBudget > 0 ? (remainingBudget >= 0 ? `${formatCurrency(remainingBudget)} under` : `${formatCurrency(Math.abs(remainingBudget))} over`) : '—' },
              { label: 'Top Categories', value: categorySummary.length > 0 ? categorySummary.slice(0, 3).map((c) => `${c.name} (${formatCurrency(c.total)})`).join(' · ') : 'No expenses recorded', span: true },
              { label: 'Settlement Status', value: settlements.length === 0 ? 'All settled up' : `${settlements.length} pending transfer${settlements.length === 1 ? '' : 's'}` },
            ]}
            highlightLabel="Avg. / Person"
            highlightValue={formatCurrency(perPersonSpend)}
            highlightSub={`Across ${memberCount} ${memberCount === 1 ? 'traveler' : 'travelers'}`}
          />
        </section>

        {/* Day-by-Day 2-Column Structured Grid */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-extrabold text-[#087E83] tracking-wide">
              Day by day
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              {itinerary.length} {itinerary.length === 1 ? 'day' : 'days'} · {totalStops} {totalStops === 1 ? 'stop' : 'stops'}
            </span>
          </div>

          {itinerary.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center text-xs text-slate-500">
              No itinerary stops were saved for this trip.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {itinerary.map((day, idx) => {
                const weekday = getWeekdayLabel(day.date);
                const cleanTitle = cleanDayTitle(day.title, day.day);
                return (
                  <div
                    key={`${day.day}-${day.date || idx}`}
                    className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white flex flex-col"
                  >
                    {/* Card Header with circular teal day number */}
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-[#F8FAFC] px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#087E83] font-display text-xs font-extrabold text-white">
                          {day.day}
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-[#172B4D] truncate">
                            Day {day.day}{weekday ? ` · ${weekday}` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{cleanTitle}</p>
                        </div>
                      </div>
                      {day.date && (
                        <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                          {formatDate(day.date)}
                        </span>
                      )}
                    </div>

                    {/* Hairline-divided stop rows */}
                    <div className="flex-1 divide-y divide-slate-100 px-4 py-1">
                      {(day.activities || []).length === 0 ? (
                        <p className="py-4 text-xs text-slate-400 text-center">No stops listed for this day.</p>
                      ) : (
                        day.activities.map((activity, actIdx) => (
                          <div
                            key={activity.id || `${day.day}-${actIdx}`}
                            className="grid grid-cols-[76px_1fr] gap-3 py-2.5 text-xs"
                          >
                            <div className="shrink-0">
                              <p className="font-bold text-[#087E83]">
                                {activity.startTime || activity.slot || 'Stop'}
                              </p>
                              {activity.startTime && activity.slot && (
                                <p className="text-[10px] text-slate-400">{activity.slot}</p>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-[#172B4D] leading-snug">
                                {activity.title}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-2 text-[11px] text-slate-500">
                                <span className="truncate">{activity.location || activity.address || ''}</span>
                                <span className="shrink-0 font-medium text-slate-400">
                                  {[
                                    activity.duration || (activity.visitDurationMinutes > 0 ? formatMinutes(activity.visitDurationMinutes) : ''),
                                    activity.cost > 0 ? formatCurrency(activity.cost) : '',
                                  ].filter(Boolean).join(' · ')}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Food recommendations footer strip */}
                    {day.foodRecommendations?.length > 0 && (
                      <div className="border-t border-slate-100 bg-[#FDF9EC] px-4 py-2 text-[11px] text-[#6F5820] flex items-start gap-2">
                        <Utensils className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#C96B16]" />
                        <span className="line-clamp-2">
                          <strong>Dining:</strong> {day.foodRecommendations.map((f) => f.name).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Expense Log & Settlements Table */}
        <section className="space-y-3">
          <h3 className="font-display text-sm font-extrabold text-[#087E83] tracking-wide">
            Expense Log &amp; Settlements
          </h3>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Compact Expense Table */}
            <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-slate-200/90">
              {(trip.expenses || []).length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-slate-400 bg-slate-50/50">
                  No shared expenses were logged for this trip.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Item</th>
                        <th className="px-3 py-2.5">Paid By</th>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3.5 py-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {trip.expenses.map((exp) => (
                        <tr key={exp.id}>
                          <td className="px-3.5 py-2.5">
                            <p className="font-semibold text-[#172B4D]">{exp.title}</p>
                            <p className="text-[10px] text-slate-400">{exp.category}</p>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {memberLookup[exp.paidById]?.name || 'Member'}
                          </td>
                          <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">
                            {exp.date ? formatDate(exp.date) : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-bold text-[#172B4D] whitespace-nowrap">
                            {formatCurrency(exp.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Who Owes Whom + Balances */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-4 space-y-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Final Settlements
                </p>
                {settlements.length === 0 ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    All settled up — no balances owed.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {settlements.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#172B4D] min-w-0">
                          <span className="truncate">{s.from.name.split(' ')[0]}</span>
                          <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                          <span className="truncate">{s.to.name.split(' ')[0]}</span>
                        </span>
                        <span className="font-bold text-[#087E83] shrink-0">
                          {formatCurrency(s.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {memberBalances.length > 0 && (
                <div className="border-t border-slate-200/80 pt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Member Totals
                  </p>
                  <div className="space-y-1.5">
                    {memberBalances.map((m) => (
                      <div key={m.id} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#172B4D] truncate pr-2">{m.name}</span>
                        <span className="text-slate-500 shrink-0">
                          Paid <strong className="text-[#172B4D]">{formatCurrency(m.paid)}</strong> · Share {formatCurrency(m.fairShare)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Bottom 3-Part Briefing Footer: Crew & Prefs, Group Votes, Packing */}
        <section className="grid gap-4 md:grid-cols-3 pt-2 border-t border-slate-200/80">
          {/* Travel Crew & Preferences */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2.5">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#087E83]">
              Travelers &amp; Preferences ({members.length})
            </h4>
            <div className="space-y-2.5">
              {members.map((member) => (
                <div key={member.id} className="rounded-xl border border-slate-200/70 bg-white p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MemberAvatar name={member.name} color={member.avatarColor} size="xs" />
                      <span className="font-bold text-[#172B4D] truncate">{member.name}</span>
                    </div>
                    <span className="text-[10px] font-semibold text-[#087E83] shrink-0">
                      {member.role === 'Organizer' ? 'Organizer' : 'Member'}
                    </span>
                  </div>
                  {member.preferencesSubmitted && (
                    <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-2">
                      {formatCurrency(member.budget)} · {member.vibe}
                      {member.interests?.length ? ` · ${member.interests.slice(0, 3).join(', ')}` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Group Voting Highlights */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2.5">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#087E83]">
              Group Votes ({votingPlaces.length})
            </h4>
            {votingPlaces.length === 0 ? (
              <p className="text-xs text-slate-400">No voted places recorded.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {votingPlaces.slice(0, 5).map((place, index) => (
                  <li key={place.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                    <span className="flex items-center gap-1.5 min-w-0 font-semibold text-[#172B4D]">
                      {index === 0 && place.likes > 0 && (
                        <Trophy className="h-3.5 w-3.5 shrink-0 text-[#F08E35]" />
                      )}
                      <span className="truncate">{place.name}</span>
                    </span>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {place.likes}↑ {place.dislikes}↓
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Packing Summary */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2.5">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#087E83]">
              Packing Recap ({packingPct}%)
            </h4>
            {packingList.length === 0 ? (
              <p className="text-xs text-slate-400">No packing checklist saved.</p>
            ) : (
              <>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-[#087E83]" style={{ width: `${packingPct}%` }} />
                </div>
                <p className="text-[11px] text-slate-500">
                  {packedCount} of {packingList.length} items packed
                </p>
                <div className="space-y-1 text-xs">
                  {packingByCategory.map(([cat, stats]) => (
                    <div key={cat} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-slate-200/60">
                      <span className="text-slate-600 truncate pr-2">{cat}</span>
                      <span className="font-semibold text-[#172B4D] shrink-0">
                        {stats.packed}/{stats.total}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        {/* Subtle dossier footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[10px] font-medium text-slate-400">
          <span>Wanderly Trip Briefing · Generated from archived trip records</span>
          <span>Ref: {String(trip.id || '').slice(-8).toUpperCase()}</span>
        </footer>
      </article>
    </div>
  );
}
