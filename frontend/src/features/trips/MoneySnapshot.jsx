import React from 'react';
import { ArrowRight } from 'lucide-react';
import Button from '../../components/Button';
import PeopleBalances from '../expenses/PeopleBalances';
import { formatCurrency } from '../../utils/formatters';

/** Where this traveller stands with everyone, over every trip. */
export default function MoneySnapshot({ people }) {
  const net = people.reduce((sum, person) => sum + person.net, 0);
  return (
    <section className="flex flex-col rounded-2xl bg-navy p-6 text-white shadow-card sm:p-8">
      <h2 className="text-lg font-medium text-pale">
        {net > 0 ? 'You are owed' : net < 0 ? 'You owe' : 'You are even with everyone'}
      </h2>
      <p className="tnum mt-1 text-[clamp(2.75rem,5.4vw,4.25rem)] font-bold leading-none tracking-[-0.045em]">{formatCurrency(Math.abs(net))}</p>
      <div className="mt-6 flex-1 border-t border-white/20 pt-3">
        {people.length ? (
          <PeopleBalances people={people} light max={4} />
        ) : (
          <p className="py-3 text-base text-pale">Log what anyone pays and the shortest way to settle up is worked out here.</p>
        )}
      </div>
      <Button to="/expenses" variant="inverseOutline" className="mt-5 self-start" iconRight={<ArrowRight className="h-4 w-4" />}>
        See all expenses
      </Button>
    </section>
  );
}
