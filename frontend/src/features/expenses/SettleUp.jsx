import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import MemberAvatar from '../../components/MemberAvatar';
import { formatCurrency } from '../../utils/formatters';
import { firstName, isMe } from '../../utils/tripInsights';

/** Each payment that would square the group, with the amount travelling from one person to the other. */
export function Transfers({ settlements, user }) {
  if (!settlements.length) {
    return (
      <p className="flex items-center gap-3 rounded-2xl bg-pale p-5 text-lg font-semibold text-navy">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-action" /> Nobody owes anybody.
      </p>
    );
  }
  const name = (person) => (isMe(person, user) ? 'You' : firstName(person.name));
  return (
    <ul className="space-y-2 sm:space-y-3">
      {settlements.map((item) => {
        const mine = isMe(item.from, user) || isMe(item.to, user);
        return (
          <li key={item.id}>
            <div className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 sm:hidden ${mine ? 'bg-pale' : 'bg-white shadow-card'}`}>
              <MemberAvatar name={item.from.name} color={item.from.avatarColor} size="sm" />
              <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{name(item.from)} {isMe(item.from, user) ? 'pay' : 'pays'} {isMe(item.to, user) ? 'you' : firstName(item.to.name)}</span>
              <span className="tnum text-lg font-bold tracking-[-0.03em]">{formatCurrency(item.amount)}</span>
            </div>
            <div className={`hidden grid-cols-[auto_minmax(0,1fr)_auto] items-center rounded-2xl p-4 sm:grid sm:gap-4 sm:px-5 ${mine ? 'bg-pale' : 'bg-white shadow-card'}`}>
            <span className="flex w-16 flex-col items-center gap-1.5 text-center">
              <MemberAvatar name={item.from.name} color={item.from.avatarColor} size="lg" />
              <span className="w-full truncate text-[15px] font-medium">{name(item.from)}</span>
            </span>
            <span className="-mt-6 text-center">
              <span className="sr-only">pays </span>
              <span className="tnum text-xl font-bold tracking-[-0.03em] sm:text-2xl">{formatCurrency(item.amount)}</span>
              <span aria-hidden="true" className="mt-1 flex items-center text-action">
                <span className="h-0.5 flex-1 rounded bg-action" />
                <ArrowRight className="-ml-2 h-5 w-5" strokeWidth={2.5} />
              </span>
            </span>
            <span className="flex w-16 flex-col items-center gap-1.5 text-center">
              <MemberAvatar name={item.to.name} color={item.to.avatarColor} size="lg" />
              <span className="w-full truncate text-[15px] font-medium">{name(item.to)}</span>
            </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Paid against share for everyone, on one centre line: left still owes, right gets money back. */
export function BalanceChart({ balances, user }) {
  const top = Math.max(1, ...balances.map((member) => Math.abs(member.netBalance)));
  return (
    <div className="panel px-4 py-2.5 sm:p-7">
      <div aria-hidden="true" className="hidden grid-cols-2 pb-2 text-[15px] text-muted sm:grid sm:pl-28">
        <span className="pr-4 text-right">Owes</span>
        <span className="pl-4">Gets back</span>
      </div>
      <ul>
        {balances.map((member) => {
          const net = member.netBalance;
          const width = `${(Math.abs(net) / top) * 100}%`;
          return (
            <li key={member.id} title={`Paid ${formatCurrency(member.paid)}, share ${formatCurrency(member.fairShare)}`} className="grid items-center gap-x-4 py-2.5 sm:grid-cols-[6rem_minmax(0,1fr)]">
              <span className="flex min-w-0 items-baseline justify-between gap-3 max-sm:mb-1.5 sm:block sm:truncate sm:text-base sm:font-medium">
                <span className="truncate text-[15px] font-medium sm:text-base">{isMe(member, user) ? 'You' : firstName(member.name)}</span>
                <span className="tnum shrink-0 text-[15px] font-bold sm:hidden">{Math.abs(net) < 0.01 ? 'Even' : `${net < 0 ? 'Owes' : 'Gets'} ${formatCurrency(Math.abs(net))}`}</span>
              </span>
              <span className="grid grid-cols-2">
                <span className="flex h-2.5 justify-end sm:h-9 border-r border-slate-400">
                  {net < -0.01 && <span className="bar-grow block h-full origin-right rounded-l bg-warning" style={{ width }} />}
                </span>
                <span className="flex h-2.5 sm:h-9">
                  {net > 0.01 && <span className="bar-grow block h-full rounded-r bg-action" style={{ width }} />}
                </span>
              </span>
              <span className="tnum mt-1 flex justify-between gap-3 text-[0.875rem] text-muted sm:col-start-2 sm:text-[15px]">
                <span>Paid {formatCurrency(member.paid)}, share {formatCurrency(member.fairShare)}</span>
                <span className="font-bold text-ink max-sm:hidden">{Math.abs(net) < 0.01 ? 'Even' : `${net < 0 ? 'Owes' : 'Gets'} ${formatCurrency(Math.abs(net))}`}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
