/**
 * Calculates member balances and minimal "who owes whom" settlements
 * from a trip's expense list and member roster.
 *
 * @param {Array} members - [{ id, name, email, avatarColor }]
 * @param {Array} expenses - [{ id, title, amount, paidById, splitAmongIds, category, date }]
 * @returns {{ totalSpent: number, memberBalances: Array, settlements: Array }}
 */
export function calculateExpenseSplits(members = [], expenses = []) {
  if (!members.length) {
    return { totalSpent: 0, memberBalances: [], settlements: [] };
  }

  const balanceMap = new Map();
  const paidMap = new Map();
  const shareMap = new Map();

  members.forEach((m) => {
    balanceMap.set(m.id, 0);
    paidMap.set(m.id, 0);
    shareMap.set(m.id, 0);
  });

  let totalSpent = 0;

  expenses.forEach((expense) => {
    const amount = Number(expense.amount) || 0;
    if (amount <= 0) return;
    totalSpent += amount;

    const participants =
      expense.splitAmongIds && expense.splitAmongIds.length > 0
        ? expense.splitAmongIds.filter((id) => balanceMap.has(id))
        : members.map((m) => m.id);

    if (participants.length === 0) return;

    const share = amount / participants.length;
    if (balanceMap.has(expense.paidById)) {
      paidMap.set(expense.paidById, paidMap.get(expense.paidById) + amount);
      balanceMap.set(expense.paidById, balanceMap.get(expense.paidById) + amount);
    }

    participants.forEach((pid) => {
      shareMap.set(pid, shareMap.get(pid) + share);
      balanceMap.set(pid, balanceMap.get(pid) - share);
    });
  });

  const memberBalances = members.map((m) => ({
    ...m,
    paid: Math.round((paidMap.get(m.id) || 0) * 100) / 100,
    fairShare: Math.round((shareMap.get(m.id) || 0) * 100) / 100,
    netBalance: Math.round((balanceMap.get(m.id) || 0) * 100) / 100,
  }));

  // Greedy creditor-debtor matching for minimal settlement transfers
  const debtors = memberBalances
    .filter((m) => m.netBalance < -0.01)
    .map((m) => ({ ...m, remaining: Math.abs(m.netBalance) }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = memberBalances
    .filter((m) => m.netBalance > 0.01)
    .map((m) => ({ ...m, remaining: m.netBalance }))
    .sort((a, b) => b.remaining - a.remaining);

  const settlements = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Math.min(debtor.remaining, creditor.remaining);

    if (transfer > 0.01) {
      settlements.push({
        id: `${debtor.id}-${creditor.id}`,
        from: debtor,
        to: creditor,
        amount: Math.round(transfer * 100) / 100,
      });
    }

    debtor.remaining -= transfer;
    creditor.remaining -= transfer;

    if (debtor.remaining <= 0.01) i += 1;
    if (creditor.remaining <= 0.01) j += 1;
  }

  return {
    totalSpent: Math.round(totalSpent * 100) / 100,
    memberBalances,
    settlements,
  };
}
