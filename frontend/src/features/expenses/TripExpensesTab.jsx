import React, { useMemo, useState } from 'react';
import { Lock, Plus, Receipt } from 'lucide-react';
import DayPicker from '../../components/DayPicker';
import Button from '../../components/Button';
import EmptyState from '../../components/EmptyState';
import MemberAvatar from '../../components/MemberAvatar';
import Modal from '../../components/Modal';
import OptionTiles from '../../components/OptionTiles';
import { categoryOf } from '../../components/category';
import Ledger from './Ledger';
import SpendByCategory from './SpendByCategory';
import { BalanceChart, Transfers } from './SettleUp';
import { useAuth } from '../../context/AuthContext';
import { EXPENSE_CATEGORIES } from '../../data/mockData';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import { formatCurrency } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { getMyMoney } from '../../utils/tripInsights';


/** The group as faces to press. */
function PeoplePick({ label, members, chosen, onPick }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-4 gap-y-3">
      {members.map((member) => {
        const on = chosen.includes(member.id);
        return (
          <button key={member.id} type="button" aria-pressed={on} onClick={() => onPick(member.id)} className="tap flex w-16 flex-col items-center gap-2 text-[15px]">
            <span
              style={{ backgroundColor: member.avatarColor || '#3072B5' }}
              className={`flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white transition-[box-shadow,opacity] duration-200 ${on ? 'shadow-[0_0_0_3px_#fff,0_0_0_6px_#3072B5]' : 'opacity-45'}`}
            >
              {member.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
            </span>
            <span className={`w-full truncate text-center ${on ? 'font-bold' : 'text-muted'}`}>{member.name.split(' ')[0]}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function TripExpensesTab({ trip, readOnly = false }) {
  const { addExpense, updateExpense, deleteExpense } = useTrips();
  const { showToast } = useToast();
  const { user } = useAuth();
  const [category, setCategory] = useState('');
  const isReadOnly = readOnly || trip.status === 'Completed';

  const makeEmptyForm = () => ({
    title: '',
    category: 'Food & Dining',
    amount: '',
    paidById: trip.members[0]?.id || '',
    splitAmongIds: trip.members.map((m) => m.id),
    date: new Date().toISOString().slice(0, 10),
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [form, setForm] = useState(makeEmptyForm);
  const [error, setError] = useState('');

  const openAddModal = () => {
    setEditingExpenseId('');
    setForm(makeEmptyForm());
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (expense) => {
    setEditingExpenseId(expense.id);
    setForm({
      title: expense.title || '',
      category: expense.category || 'Food & Dining',
      amount: String(expense.amount ?? ''),
      paidById: expense.paidById || trip.members[0]?.id || '',
      splitAmongIds:
        Array.isArray(expense.splitAmongIds) && expense.splitAmongIds.length > 0
          ? expense.splitAmongIds
          : trip.members.map((m) => m.id),
      date: expense.date || new Date().toISOString().slice(0, 10),
    });
    setError('');
    setModalOpen(true);
  };

  const { totalSpent, memberBalances, settlements } = useMemo(
    () => calculateExpenseSplits(trip.members, trip.expenses),
    [trip.members, trip.expenses]
  );

  const memberCount = Math.max(1, trip.members.length);
  const groupPreferences = getGroupPreferences(trip);
  const totalGroupBudget = groupPreferences.totalGroupBudget;
  const remainingBudget = totalGroupBudget - totalSpent;

  const toggleSplitMember = (memberId) => {
    setForm((prev) => {
      const exists = prev.splitAmongIds.includes(memberId);

      const next = exists
        ? prev.splitAmongIds.filter((id) => id !== memberId)
        : [...prev.splitAmongIds, memberId];

      return { ...prev, splitAmongIds: next };
    });
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();

    if (isReadOnly) return;

    const numericAmount = Number(form.amount);

    if (!form.title.trim()) {
      setError('Please enter an expense description.');
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }

    if (!form.paidById) {
      setError('Select who paid for this expense.');
      return;
    }

    if (form.splitAmongIds.length === 0) {
      setError('Select at least one person to split this expense with.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      if (editingExpenseId) {
        await updateExpense(trip.id, editingExpenseId, form);
        showToast(
          `Updated "${form.title.trim()}" (${formatCurrency(numericAmount)})`
        );
      } else {
        await addExpense(trip.id, form);
        showToast(
          `Logged ${formatCurrency(numericAmount)} for "${form.title.trim()}"`
        );
      }

      setForm(makeEmptyForm());
      setEditingExpenseId('');
      setModalOpen(false);
    } catch (saveError) {
      setError(saveError.message || 'Unable to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (isReadOnly) return;

    setDeletingId(expenseId);

    try {
      await deleteExpense(trip.id, expenseId);
      showToast('Expense removed', 'info');
    } catch (deleteError) {
      showToast(
        deleteError.message || 'Unable to remove expense.',
        'error'
      );
    } finally {
      setDeletingId('');
    }
  };

  const expenses = trip.expenses || [];
  const entries = expenses.map((expense) => ({ ...expense, trip }));
  const money = getMyMoney(trip, user);
  const used = totalGroupBudget > 0 ? Math.round((totalSpent / totalGroupBudget) * 100) : 0;
  const heading = 'text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]';
  const facts = [
    ['For each person', formatCurrency(totalSpent / memberCount)],
    [remainingBudget < 0 ? 'Over budget by' : 'Left to spend', totalGroupBudget ? formatCurrency(Math.abs(remainingBudget)) : 'No budget yet'],
    ['You have paid', formatCurrency(money.paid)],
    ['Your share', formatCurrency(money.share)],
  ];

  return (
    <div className="space-y-9 sm:space-y-12">
      <section className="rounded-3xl bg-navy p-5 text-white shadow-card sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-4 max-sm:items-end sm:gap-x-10 sm:gap-y-6">
          <div>
            <h2 className="text-base font-medium text-pale sm:text-lg">Spent so far</h2>
            <p className="tnum mt-1 text-[2.5rem] sm:text-[clamp(3.25rem,9vw,7rem)] font-bold leading-[0.88] tracking-[-0.055em]">{formatCurrency(totalSpent)}</p>
          </div>
          {isReadOnly ? (
            <p className="flex items-center gap-2 text-base text-pale"><Lock className="h-4 w-4" /> Closed with the trip</p>
          ) : (
            <Button variant="inverse" size="lg" className="max-sm:!h-11 max-sm:!min-h-11 max-sm:!px-4 max-sm:!text-[15px]" iconLeft={<Plus className="h-5 w-5" />} onClick={openAddModal}>Add expense</Button>
          )}
        </div>
        {totalGroupBudget > 0 && (
          <div className="mt-5 sm:mt-9">
            <div role="progressbar" aria-label="Budget used" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden sm:h-5 rounded-lg bg-white/15">
              <span className={`bar-grow block h-full rounded-lg ${used > 100 ? 'bg-warning' : 'bg-sky'}`} style={{ width: `${Math.min(100, used)}%` }} />
            </div>
            <p className="tnum mt-2 flex justify-between text-[15px] text-pale sm:mt-2.5 sm:text-base"><span>{used}% used</span><span>{formatCurrency(totalGroupBudget)} together</span></p>
          </div>
        )}
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-white/20 pt-4 sm:mt-7 sm:gap-y-5 sm:pt-6 lg:grid-cols-4">
          {facts.map(([term, detail]) => (
            <div key={term}>
              <dt className="text-[15px] text-pale">{term}</dt>
              <dd className="tnum mt-0.5 text-xl font-bold sm:text-2xl tracking-[-0.03em]">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      {expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses logged yet"
          description={isReadOnly ? 'No shared expenses were recorded for this completed trip.' : 'Add a hotel, a meal or a taxi and the split is worked out for you.'}
          actionLabel={isReadOnly ? undefined : 'Add first expense'}
          onAction={isReadOnly ? undefined : openAddModal}
        />
      ) : (
        <>
          <div className="grid gap-x-8 gap-y-8 sm:gap-y-10 lg:grid-cols-2">
            <section>
              <h3 className={heading}>{settlements.length ? `${settlements.length} ${settlements.length === 1 ? 'payment settles' : 'payments settle'} everything` : 'All square'}</h3>
              <div className="mt-3 sm:mt-5"><Transfers settlements={settlements} user={user} /></div>
            </section>
            <section>
              <h3 className={heading}>Who is ahead</h3>
              <div className="mt-3 sm:mt-5"><BalanceChart balances={memberBalances} user={user} /></div>
            </section>
          </div>

          <div className="grid gap-x-10 gap-y-8 sm:gap-y-10 lg:grid-cols-[5fr_7fr]">
            <section className="self-start lg:sticky lg:top-36">
              <h3 className={heading}>Where it went</h3>
              <div className="mt-2 sm:mt-4"><SpendByCategory expenses={expenses} value={category} onChange={setCategory} /></div>
            </section>
            <section>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className={heading}>{category ? categoryOf(category).short : 'Every payment'}</h3>
                {category && <button type="button" onClick={() => setCategory('')} className="min-h-11 text-[15px] font-semibold text-action hover:underline">Show all</button>}
              </div>
              <div className="mt-3 sm:mt-5">
                <Ledger
                  entries={entries.filter((entry) => !category || (entry.category || 'Other') === category)}
                  user={user}
                  busyId={deletingId}
                  onEdit={isReadOnly ? undefined : openEditModal}
                  onDelete={(item) => handleDeleteExpense(item.id)}
                />
              </div>
            </section>
          </div>
        </>
      )}

      {/* Add / Edit Expense Modal */}
      {!isReadOnly && (
        <Modal
          isOpen={modalOpen}
          onClose={() => !saving && setModalOpen(false)}
          title={
            editingExpenseId
              ? 'Edit expense'
              : 'New expense'
          }
                  >
          <form onSubmit={handleSaveExpense} className="space-y-6">
            <label className="flex items-baseline gap-1 border-b-2 border-line pb-2 text-[clamp(3rem,12vw,4.25rem)] font-bold leading-none tracking-[-0.05em] text-navy focus-within:border-action">
              <span className="sr-only">Amount in rupees</span>
              <span aria-hidden="true">₹</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => {
                  setForm({ ...form, amount: e.target.value });
                  setError('');
                }}
                placeholder="0"
                className="number-plain min-w-0 flex-1 border-0 !bg-transparent p-0 !shadow-none [font:inherit] [letter-spacing:inherit]"
              />
            </label>

            <div>
              <label htmlFor="expense-title" className="field-label">What was it for?</label>
              <input
                id="expense-title"
                type="text"
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  setError('');
                }}
                placeholder="Dinner by the lake"
                className="field"
              />
            </div>

            <OptionTiles
              label="Category"
              columns="grid-cols-2 sm:grid-cols-3"
              options={EXPENSE_CATEGORIES.map((name) => ({ value: name, label: categoryOf(name).short, icon: categoryOf(name).icon }))}
              value={form.category}
              onChange={(category) => setForm({ ...form, category })}
            />

            <div>
              <p className="field-label">Who paid?</p>
              <PeoplePick label="Paid by" members={trip.members} chosen={[form.paidById]} onPick={(id) => setForm({ ...form, paidById: id })} />
            </div>

            <div>
              <p className="field-label flex justify-between gap-3">
                Split between
                {Number(form.amount) > 0 && form.splitAmongIds.length > 0 && (
                  <span className="tnum font-medium text-muted">{formatCurrency(Number(form.amount) / form.splitAmongIds.length)} each</span>
                )}
              </p>
              <PeoplePick label="Split between" members={trip.members} chosen={form.splitAmongIds} onPick={toggleSplitMember} />
            </div>

            <div>
              <label htmlFor="expense-date" className="field-label">When</label>
              <DayPicker id="expense-date" label="When" value={form.date} onChange={(date) => setForm({ ...form, date })} />
            </div>

            {error && (
              <p role="alert" className="text-sm text-rose-700">{error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              {editingExpenseId && (
                <Button
                  variant="ghost"
                  className="mr-auto !text-rose-700 sm:hidden"
                  disabled={saving}
                  onClick={() => {
                    setModalOpen(false);
                    handleDeleteExpense(editingExpenseId);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={saving}>
                {saving
                  ? 'Saving...'
                  : editingExpenseId
                    ? 'Update expense'
                    : 'Save expense'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}