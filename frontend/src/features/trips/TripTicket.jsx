import React from 'react';
import { MoveRight } from 'lucide-react';
import { nightsBetween, shortDate } from '../../components/DateRange';
import { formatCurrency } from '../../utils/formatters';

function Fact({ name, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[15px] text-muted">{name}</dt>
      <dd className="tnum mt-0.5 text-lg font-bold leading-snug tracking-[-0.02em] [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** The whole trip on one ticket, to read once before it is made. */
export default function TripTicket({ form }) {
  const nights = nightsBetween(form.startDate, form.endDate);
  const invited = form.invitedEmails.length;
  return (
    <div className="ticket">
      <div className="rounded-t-3xl bg-navy px-6 py-7 text-white sm:px-9 sm:py-9">
        <p className="text-lg text-pale [overflow-wrap:anywhere]">{form.name}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[1.375rem] sm:text-[clamp(1.6rem,3.6vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.035em]">
          <span className="min-w-0 [overflow-wrap:anywhere]">{form.startingLocation.split(',')[0]}</span>
          <MoveRight className="h-8 w-8 shrink-0 text-sky" strokeWidth={2} aria-label="to" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{form.destination.split(',')[0]}</span>
        </p>
      </div>
      <div className="ticket-stub rounded-b-3xl bg-white px-6 pb-7 pt-8 sm:px-9">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <Fact name="Leave">{shortDate(form.startDate)}</Fact>
          <Fact name="Back">{shortDate(form.endDate)}</Fact>
          <Fact name="Nights">{nights}</Fact>
          <Fact name="Travellers">{form.memberCount}</Fact>
          <Fact name="Your budget">{formatCurrency(form.budgetPerPerson)}</Fact>
          <Fact name="Invited">{invited || 'Nobody yet'}</Fact>
          <div className="col-span-2"><Fact name="The mood">{form.vibe}</Fact></div>
        </dl>
        {form.interests.length > 0 && <p className="mt-6 border-t border-line pt-5 text-base leading-relaxed text-muted">{form.interests.join(', ')}</p>}
      </div>
    </div>
  );
}
