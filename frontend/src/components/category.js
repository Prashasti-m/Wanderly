import { BedDouble, Receipt, ShoppingBag, Ticket, TrainFront, Utensils } from 'lucide-react';

/** One icon and one short name per spending category, the same on every screen. */
const CATEGORIES = {
  Accommodation: { icon: BedDouble, short: 'Places to stay' },
  'Food & Dining': { icon: Utensils, short: 'Food' },
  Transport: { icon: TrainFront, short: 'Getting around' },
  Activities: { icon: Ticket, short: 'Things to do' },
  Shopping: { icon: ShoppingBag, short: 'Shopping' },
  Other: { icon: Receipt, short: 'Other' },
};

export const categoryOf = (name) => CATEGORIES[name] || { ...CATEGORIES.Other, short: name || 'Other' };

export const sumByCategory = (expenses = []) => {
  const totals = new Map();
  expenses.forEach((item) => {
    const key = item.category || 'Other';
    totals.set(key, (totals.get(key) || 0) + (Number(item.amount) || 0));
  });
  return [...totals].map(([name, total]) => ({ name, total, ...categoryOf(name) })).sort((a, b) => b.total - a.total);
};
