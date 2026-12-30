import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  History,
  Receipt,
  Search,
  Wallet,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import BudgetCard from '../components/BudgetCard';
import EmptyState from '../components/EmptyState';
import MemberAvatar from '../components/MemberAvatar';
import { useTrips } from '../context/TripContext';
import { formatCurrency, formatDate, formatDateRange } from '../utils/formatters';

const FILTERS = [
  { id: 'all', label: 'All trips' },
  { id: 'current', label: 'Current trips' },
  { id: 'previous', label: 'Previous trips' },
];

function expenseDateValue(date) {
  if (!date) return 0;
  const timestamp = new Date(`${String(date).slice(0, 10)}T00:00:00Z`).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function sumAmounts(expenses) {
  return expenses.reduce((total, expense) => total + (Number(expense.amount) || 0), 0);
}

function getTripExpensesPath(trip) {
  return trip.status === 'Completed'
    ? `/trips/${trip.id}`
    : `/trips/${trip.id}?tab=expenses`;
}

export default function ExpensesPage() {
  const { trips, tripsLoading, tripsInitialized, tripsError } = useTrips();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  const allExpenses = useMemo(
    () => trips.flatMap((trip) => (trip.expenses || []).map((expense) => {
      const payer = (trip.members || []).find((member) => member.id === expense.paidById);
      return {
        ...expense,
        tripId: trip.id,
        trip,
        payerName: payer?.name || 'Trip member',
        payerColor: payer?.avatarColor,
        tripStatus: trip.status === 'Completed' ? 'previous' : 'current',
      };
    })),
    [trips]
  );

  const currentExpenses = useMemo(
    () => allExpenses.filter((expense) => expense.tripStatus === 'current'),
    [allExpenses]
  );
  const previousExpenses = useMemo(
    () => allExpenses.filter((expense) => expense.tripStatus === 'previous'),
    [allExpenses]
  );

  const visibleExpenses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return allExpenses
      .filter((expense) => activeFilter === 'all' || expense.tripStatus === activeFilter)
      .filter((expense) => {
        if (!normalizedQuery) return true;
        return [
          expense.title,
          expense.category,
          expense.payerName,
          expense.trip.name,
          expense.trip.destination,
        ].some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
      })
      .sort((left, right) => expenseDateValue(right.date) - expenseDateValue(left.date));
  }, [activeFilter, allExpenses, query]);

  const tripGroups = useMemo(() => {
    const groups = new Map();
    visibleExpenses.forEach((expense) => {
      const group = groups.get(expense.tripId) || {
        trip: expense.trip,
        expenses: [],
      };
      group.expenses.push(expense);
      groups.set(expense.tripId, group);
    });
    return Array.from(groups.values());
  }, [visibleExpenses]);

  const firstTrip = trips.find((trip) => trip.status !== 'Completed') || trips[0];
  const emptyAction = firstTrip
    ? {
        label: 'Open a trip',
        onAction: () => navigate(getTripExpensesPath(firstTrip)),
      }
    : {
        label: 'Create a trip',
        onAction: () => navigate('/trips/new'),
      };

  return (
    <DashboardLayout>
      <div className="space-y-6 sm:space-y-7">
        <section className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E4EEFC] text-[#0866E9]">
              <Receipt className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0866E9]">
                Shared trip spending
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#102A50] sm:text-[28px]">
                Expenses
              </h1>
              <p className="mt-1 text-sm text-[#64748B]">
                See every expense across your current and previous trips.
              </p>
            </div>
          </div>
          <Link
            to="/trips"
            className="inline-flex items-center gap-2 self-start rounded-xl border border-[#D7E4F4] bg-[#F8FAFD] px-4 py-2.5 text-xs font-bold text-[#315B94] transition-colors hover:border-[#AFCBF1] hover:bg-[#F0F6FF] sm:self-center"
          >
            <CalendarDays className="h-4 w-4" />
            Browse trips
          </Link>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Expense totals">
          <BudgetCard
            label="All Trip Expenses"
            value={formatCurrency(sumAmounts(allExpenses))}
            subtext={`${allExpenses.length} items across ${trips.length} trips`}
            icon={Receipt}
            tone="teal"
          />
          <BudgetCard
            label="Current Trips"
            value={formatCurrency(sumAmounts(currentExpenses))}
            subtext={`${currentExpenses.length} expense items`}
            icon={Wallet}
            tone="sky"
          />
          <BudgetCard
            label="Previous Trips"
            value={formatCurrency(sumAmounts(previousExpenses))}
            subtext={`${previousExpenses.length} expense items`}
            icon={History}
            tone="navy"
          />
        </section>

        <section className="space-y-4">
          <div className="flex flex-col gap-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A50]">Expense history</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Review spending by trip, payer, category, and date.
              </p>
            </div>
            <div className="relative w-full sm:max-w-[340px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8393A8]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search expenses or trips..."
                aria-label="Search expenses or trips"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] pl-10 pr-4 text-sm text-[#102A50] placeholder:text-[#8393A8] transition-colors focus:border-[#0866E9] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0866E9]/10"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-[#E2E8F0] bg-white p-1.5">
              {FILTERS.map((filter) => {
                const count = filter.id === 'all'
                  ? allExpenses.length
                  : filter.id === 'current'
                    ? currentExpenses.length
                    : previousExpenses.length;
                const selected = activeFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveFilter(filter.id)}
                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                      selected
                        ? 'bg-[#0866E9] text-white shadow-[0_5px_14px_-7px_rgba(8,102,233,0.8)]'
                        : 'text-[#526780] hover:bg-[#F2F6FC] hover:text-[#0866E9]'
                    }`}
                  >
                    {filter.label} ({count})
                  </button>
                );
              })}
            </div>
            <p className="shrink-0 text-xs font-semibold text-[#64748B]">
              {visibleExpenses.length} {visibleExpenses.length === 1 ? 'expense' : 'expenses'}
            </p>
          </div>
        </section>

        {tripsError && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {tripsError}
          </div>
        )}

        {tripsLoading && !tripsInitialized ? (
          <div className="flex items-center justify-center rounded-[24px] border border-[#E2E8F0] bg-white py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#0866E9] border-t-transparent" />
          </div>
        ) : tripGroups.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={allExpenses.length === 0 ? 'No expenses logged yet' : 'No matching expenses'}
            description={
              allExpenses.length === 0
                ? 'Expenses from all your trips will appear here once they are recorded.'
                : 'Try another search or switch between current and previous trips.'
            }
            actionLabel={allExpenses.length === 0 ? emptyAction.label : 'Clear search and filters'}
            onAction={
              allExpenses.length === 0
                ? emptyAction.onAction
                : () => {
                    setQuery('');
                    setActiveFilter('all');
                  }
            }
            className="border-solid border-[#E2E8F0] bg-white"
          />
        ) : (
          <div className="space-y-5">
            {tripGroups.map(({ trip, expenses }) => (
              <section
                key={trip.id}
                className="overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-white shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)]"
              >
                <header className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                        trip.status === 'Completed'
                          ? 'bg-[#EDE7FF] text-[#6E5BE0]'
                          : 'bg-[#D5F5ED] text-[#087E69]'
                      }`}>
                        {trip.status === 'Completed' ? 'Previous trip' : trip.status || 'Current trip'}
                      </span>
                      <span className="text-[11px] font-medium text-[#7A8BA2]">
                        {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}
                      </span>
                    </div>
                    <h3 className="truncate font-display text-lg font-extrabold text-[#102A50]">
                      {trip.name}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                      <span>{trip.destination}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3 w-3" />
                        {formatDateRange(trip.startDate, trip.endDate)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                    <div className="sm:text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#7A8BA2]">
                        Listed expenses
                      </p>
                      <p className="mt-0.5 font-display text-xl font-extrabold text-[#102A50]">
                        {formatCurrency(sumAmounts(expenses))}
                      </p>
                    </div>
                    <Link
                      to={getTripExpensesPath(trip)}
                      aria-label={`Open expenses for ${trip.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0866E9] transition-colors hover:bg-[#F2F6FC]"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </header>

                <div className="overflow-x-auto border-t border-[#EEF2F7]">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-[#F8FAFD] text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A8BA2]">
                      <tr>
                        <th className="px-5 py-3.5">Expense</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-4 py-3.5">Paid by</th>
                        <th className="px-4 py-3.5">Date</th>
                        <th className="px-5 py-3.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F7]">
                      {expenses.map((expense) => (
                        <tr key={`${trip.id}:${expense.id}`} className="transition-colors hover:bg-[#F8FAFD]">
                          <td className="px-5 py-4">
                            <p className="font-semibold text-[#102A50]">{expense.title}</p>
                            <p className="mt-0.5 text-[11px] text-[#8393A8]">
                              Split among {expense.splitAmongIds?.length || trip.members?.length || 1}{' '}
                              {(expense.splitAmongIds?.length || trip.members?.length || 1) === 1 ? 'member' : 'members'}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#526780]">
                              {expense.category || 'Other'}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium text-[#526780]">
                              <MemberAvatar name={expense.payerName} color={expense.payerColor} size="xs" />
                              {expense.payerName}
                            </span>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-xs text-[#64748B]">
                            {formatDate(expense.date) || 'Date not set'}
                          </td>
                          <td className="px-5 py-4 text-right font-display font-bold text-[#102A50]">
                            {formatCurrency(expense.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
