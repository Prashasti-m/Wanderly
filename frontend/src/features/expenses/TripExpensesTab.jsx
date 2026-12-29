import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Receipt,
  Users,
  ArrowRight,
  Plus,
  Pencil,
  Trash2,
  TrendingUp,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import BudgetCard from '../../components/BudgetCard';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import MemberAvatar from '../../components/MemberAvatar';
import EmptyState from '../../components/EmptyState';
import { EXPENSE_CATEGORIES } from '../../data/mockData';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';

const CHART_COLORS = ['#397FC5', '#78B8ED', '#78B8ED', '#172B45', '#2A9D8F', '#8E9AAF'];

export default function TripExpensesTab({ trip, readOnly = false }) {
  const { addExpense, updateExpense, deleteExpense } = useTrips();
  const { showToast } = useToast();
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

  const categoryData = useMemo(() => {
    const map = new Map();

    (trip.expenses || []).forEach((exp) => {
      map.set(
        exp.category,
        (map.get(exp.category) || 0) + (Number(exp.amount) || 0)
      );
    });

    return Array.from(map.entries()).map(([name, total]) => ({
      name,
      total,
    }));
  }, [trip.expenses]);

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

  const memberLookup = useMemo(() => {
    const map = {};

    trip.members.forEach((m) => {
      map[m.id] = m;
    });

    return map;
  }, [trip.members]);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-soft">
        <div>
          <h3 className="font-display text-lg font-bold text-[#172B45]">
            Group Budget &amp; Smart Cost Split
          </h3>
          <p className="text-xs text-slate-500">
            Track shared costs and calculate minimal settlements automatically.
          </p>
        </div>

        {isReadOnly ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
            <Lock className="h-3.5 w-3.5" />
            Read-only archive
          </span>
        ) : (
          <Button
            size="sm"
            iconLeft={<Plus className="h-4 w-4" />}
            onClick={openAddModal}
          >
            Add Expense
          </Button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BudgetCard
          label="Total Group Budget"
          value={formatCurrency(totalGroupBudget)}
          subtext={`${groupPreferences.submittedCount}/${memberCount} individual budgets submitted`}
          icon={Wallet}
          tone="teal"
        />

        <BudgetCard
          label="Total Expenses Logged"
          value={formatCurrency(totalSpent)}
          subtext={`${trip.expenses?.length || 0} recorded items`}
          icon={Receipt}
          tone="amber"
          progress={
            totalGroupBudget > 0
              ? (totalSpent / totalGroupBudget) * 100
              : 0
          }
        />

        <BudgetCard
          label="Remaining Budget"
          value={formatCurrency(remainingBudget)}
          subtext={
            remainingBudget >= 0
              ? 'Within group target'
              : 'Over group budget'
          }
          icon={TrendingUp}
          tone="sky"
        />

        <BudgetCard
          label="Avg. Spend / Person"
          value={formatCurrency(totalSpent / memberCount)}
          subtext={`Across ${memberCount} trip members`}
          icon={Users}
          tone="navy"
        />
      </div>

      {/* Who Owes Whom + Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Who Owes Whom & Individual Contributions */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
            <h4 className="font-display text-base font-bold text-[#172B45]">
              Who Owes Whom (Auto-Split)
            </h4>

            <p className="mt-0.5 text-xs text-slate-500">
              Minimal transfers to settle all group expenses evenly.
            </p>

            {settlements.length === 0 ? (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#EDF4FB] p-4 text-sm font-medium text-[#397FC5]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>
                  Everyone is settled up! No pending transfers.
                </span>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {settlements.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F5F9FE] p-3.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MemberAvatar
                        name={s.from.name}
                        color={s.from.avatarColor}
                        size="sm"
                      />

                      <span className="truncate text-sm font-semibold text-[#172B45]">
                        {s.from.name.split(' ')[0]}
                      </span>

                      <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />

                      <MemberAvatar
                        name={s.to.name}
                        color={s.to.avatarColor}
                        size="sm"
                      />

                      <span className="truncate text-sm font-semibold text-[#172B45]">
                        {s.to.name.split(' ')[0]}
                      </span>
                    </div>

                    <span className="rounded-xl bg-[#397FC5]/10 px-3 py-1 font-display text-sm font-bold text-[#397FC5] shrink-0">
                      {formatCurrency(s.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Individual Contributions */}
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
            <h4 className="font-display text-base font-bold text-[#172B45]">
              Individual Contributions
            </h4>

            <div className="mt-4 space-y-3">
              {memberBalances.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar
                      name={m.name}
                      color={m.avatarColor}
                      size="sm"
                    />

                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172B45]">
                        {m.name}
                      </p>

                      <p className="text-xs text-slate-500">
                        Paid {formatCurrency(m.paid)} · Share{' '}
                        {formatCurrency(m.fairShare)}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold shrink-0 ${
                      m.netBalance > 0.01
                        ? 'bg-emerald-50 text-emerald-700'
                        : m.netBalance < -0.01
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {m.netBalance > 0.01
                      ? `+${formatCurrency(m.netBalance)}`
                      : m.netBalance < -0.01
                        ? `-${formatCurrency(Math.abs(m.netBalance))}`
                        : 'Settled'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Spending Chart */}
        <div className="lg:col-span-6 rounded-3xl border border-slate-100 bg-white p-6 shadow-soft flex flex-col">
          <h4 className="font-display text-base font-bold text-[#172B45]">
            Spending by Category
          </h4>

          <p className="mt-0.5 text-xs text-slate-500">
            Visual breakdown of your group’s shared expenses.
          </p>

          {categoryData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-xs text-slate-400">
              Add an expense to see category analytics.
            </div>
          ) : (
            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
                  margin={{
                    top: 10,
                    right: 10,
                    left: -10,
                    bottom: 10,
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => formatCurrency(value)}
                  />

                  <Tooltip
                    formatter={(val) => [
                      formatCurrency(val),
                      'Spent',
                    ]}
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 8px 24px rgba(23,43,77,0.08)',
                    }}
                  />

                  <Bar
                    dataKey="total"
                    radius={[10, 10, 0, 0]}
                    maxBarSize={52}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Expense History */}
      <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
        <h4 className="font-display text-base font-bold text-[#172B45]">
          Expense History
        </h4>

        {!trip.expenses || trip.expenses.length === 0 ? (
          <EmptyState
            className="mt-4 border-0 bg-[#F5F9FE]"
            icon={Receipt}
            title="No expenses logged yet"
            description={
              isReadOnly
                ? 'No shared expenses were recorded for this completed trip.'
                : 'Record shared hotels, meals, or transport to automatically split costs.'
            }
            actionLabel={isReadOnly ? undefined : 'Add First Expense'}
            onAction={isReadOnly ? undefined : openAddModal}
          />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <th className="pb-3 pr-4">Expense</th>
                  <th className="pb-3 pr-4">Category</th>
                  <th className="pb-3 pr-4">Paid By</th>
                  <th className="pb-3 pr-4">Date</th>
                  <th
                    className={`pb-3 text-right ${
                      isReadOnly ? '' : 'pr-4'
                    }`}
                  >
                    Amount
                  </th>
                  {!isReadOnly && (
                    <th className="pb-3 text-right">Action</th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {trip.expenses.map((exp) => {
                  const payer = memberLookup[exp.paidById];
                  const splitCount =
                    exp.splitAmongIds?.length || memberCount;

                  return (
                    <tr
                      key={exp.id}
                      className="hover:bg-[#F8FAFC]/80"
                    >
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#172B4D]">
                          {exp.title}
                        </p>

                        <p className="text-[11px] text-slate-400">
                          Split among {splitCount}{' '}
                          {splitCount === 1 ? 'member' : 'members'}
                        </p>
                      </td>

                      <td className="py-3.5 pr-4">
                        <span className="rounded-full bg-[#F5F9FE] border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#64748B]">
                          {exp.category}
                        </span>
                      </td>

                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2">
                          <MemberAvatar
                            name={payer?.name || 'Member'}
                            color={payer?.avatarColor}
                            size="xs"
                          />

                          <span className="text-xs font-medium text-slate-600">
                            {payer?.name || 'Member'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 text-xs text-slate-500">
                        {formatDate(exp.date)}
                      </td>

                      <td
                        className={`py-3.5 text-right font-display font-bold text-[#172B4D] ${
                          isReadOnly ? '' : 'pr-4'
                        }`}
                      >
                        {formatCurrency(exp.amount)}
                      </td>

                      {!isReadOnly && (
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === exp.id}
                              onClick={() => openEditModal(exp)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-[#087E83]/10 hover:text-[#087E83] transition-colors disabled:opacity-40"
                              aria-label="Edit expense"
                              title="Edit expense"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              disabled={deletingId === exp.id}
                              onClick={() => handleDeleteExpense(exp.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-40"
                              aria-label="Delete expense"
                              title="Delete expense"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      {!isReadOnly && (
        <Modal
          isOpen={modalOpen}
          onClose={() => !saving && setModalOpen(false)}
          title={
            editingExpenseId
              ? 'Edit Group Expense'
              : 'Add Group Expense'
          }
          subtitle="Automatically split across selected travelers and saved permanently"
        >
          <form onSubmit={handleSaveExpense} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#172B45] mb-1">
                Expense Title
              </label>

              <input
                type="text"
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  setError('');
                }}
                placeholder="e.g., Shinkansen Bullet Train Tickets"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1">
                  Amount (₹)
                </label>

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => {
                    setForm({ ...form, amount: e.target.value });
                    setError('');
                  }}
                  placeholder="1200"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1">
                  Category
                </label>

                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1">
                  Paid By
                </label>

                <select
                  value={form.paidById}
                  onChange={(e) =>
                    setForm({ ...form, paidById: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
                >
                  {trip.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1">
                  Date
                </label>

                <input
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    setForm({ ...form, date: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B45] mb-2">
                Split Equally Among
              </label>

              <div className="flex flex-wrap gap-2">
                {trip.members.map((m) => {
                  const checked = form.splitAmongIds.includes(m.id);

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleSplitMember(m.id)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                        checked
                          ? 'border-[#397FC5] bg-[#397FC5]/10 text-[#397FC5]'
                          : 'border-slate-200 bg-white text-slate-500'
                      }`}
                    >
                      <MemberAvatar
                        name={m.name}
                        color={m.avatarColor}
                        size="xs"
                      />

                      {m.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-600">{error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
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
                    ? 'Update Expense'
                    : 'Save Expense'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}