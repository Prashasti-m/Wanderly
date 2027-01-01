import { calculateExpenseSplits } from './splitCalculator';
import { getGroupPreferences } from './preferences';

const DAY_MS = 86400000;
const firstName = (name) => String(name || 'Someone').split(' ')[0];

export const isMe = (member, user) =>
  Boolean(user && member) && [member.userId, member.id].some((id) => id && String(id) === String(user.id));

export const localDay = (iso) => {
  const [year, month, day] = String(iso || '').slice(0, 10).split('-').map(Number);
  return year ? new Date(year, month - 1, day) : null;
};

/** Whole local days from today: negative in the past, 0 today. */
export function daysUntil(iso) {
  const date = localDay(iso);
  if (!date) return null;
  const now = new Date();
  return Math.round((date - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / DAY_MS);
}

export function getTiming(trip) {
  const start = daysUntil(trip?.startDate);
  const end = daysUntil(trip?.endDate);
  if (start === null) return { phase: 'undated', days: null, short: 'No dates yet', long: 'No dates yet' };
  if (trip.status === 'Completed' || (end !== null && end < 0)) return { phase: 'after', days: end, short: 'Finished', long: 'Finished' };
  if (start <= 0) return { phase: 'during', days: 0, day: 1 - start, short: `Day ${1 - start}`, long: `Day ${1 - start} of the trip` };
  if (start === 1) return { phase: 'before', days: 1, short: 'Tomorrow', long: 'You leave tomorrow' };
  return { phase: 'before', days: start, short: `In ${start} days`, long: `${start} days to go` };
}

/** What this traveller has paid, owes and is owed on one trip. */
export function getMyMoney(trip, user) {
  const split = calculateExpenseSplits(trip?.members || [], trip?.expenses || []);
  const mine = split.memberBalances.find((member) => isMe(member, user));
  return {
    ...split,
    paid: mine?.paid || 0,
    share: mine?.fairShare || 0,
    net: mine?.netBalance || 0,
    owe: split.settlements.filter((item) => isMe(item.from, user)),
    owed: split.settlements.filter((item) => isMe(item.to, user)),
  };
}

/** The five things a trip needs, in order, and how far each has got. */
export function getStages(trip) {
  const preferences = getGroupPreferences(trip);
  const people = trip.members?.length || 1;
  const expected = Math.max(people, Number(trip.expectedMembers) || 0);
  const approved = trip.itineraryMeta?.approvedBy?.length || 0;
  const planned = (trip.itinerary || []).length > 0;
  const packed = (trip.packingList || []).filter((item) => item.packed).length;
  const items = (trip.packingList || []).length;
  return [
    { id: 'overview', label: 'Group', detail: `${people} of ${expected} in`, done: people >= expected },
    { id: 'preferences', label: 'Budgets', detail: `${preferences.submittedCount} of ${people} in`, done: preferences.submittedCount >= people },
    { id: 'itinerary', label: 'Plan', detail: planned ? `${trip.itinerary.length} days` : 'Not started', done: planned },
    {
      id: 'voting',
      label: 'Agreed',
      detail: trip.itineraryMeta?.status === 'Finalized' ? 'Approved' : planned ? `${approved} of ${people}` : 'Waiting',
      done: trip.itineraryMeta?.status === 'Finalized' || (planned && approved >= people),
      tab: 'itinerary',
    },
    { id: 'packing', label: 'Packed', detail: items ? `${packed} of ${items}` : 'No list yet', done: items > 0 && packed === items },
  ];
}

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** What still needs doing on a trip, the most useful first. */
export function getTasks(trip, user) {
  if (!trip || trip.status === 'Completed') return [];
  const link = (tab) => `/trips/${trip.id}?tab=${tab}`;
  const me = (trip.members || []).find((member) => isMe(member, user));
  const owner = typeof trip.createdBy === 'object' ? trip.createdBy?.id || trip.createdBy?._id : trip.createdBy;
  const organises = String(owner || '') === String(user?.id || '');
  const tasks = [];
  const add = (kind, text, action, tab, to) => tasks.push({ id: `${trip.id}-${kind}`, kind, text, action, tab, to: to || link(tab), trip });

  if (trip.status === 'Draft') {
    add('draft', 'Finish setting this trip up', 'Continue', 'overview', `/trips/new?draft=${trip.id}`);
    return tasks;
  }
  if (me && !me.preferencesSubmitted) add('preferences', 'Add your budget and what you like', 'Add', 'preferences', `/trips/${trip.id}/preferences`);

  const { owe } = getMyMoney(trip, user);
  owe.forEach((item) => add(`owe-${item.to.id}`, `Pay ${firstName(item.to.name)} back`, 'Settle', 'expenses'));
  owe.forEach((item, index) => { tasks[tasks.length - owe.length + index].amount = item.amount; });

  const open = (trip.votingPlaces || []).filter((place) => !place.userVote);
  if (open.length) add('vote', open.length === 1 ? `Vote on ${open[0].name}` : `Vote on ${open.length} places`, 'Vote', 'voting');

  if (!(trip.itinerary || []).length) {
    if (organises) add('plan', 'Build the day-by-day plan', 'Build', 'itinerary');
  } else if (trip.itineraryMeta?.status !== 'Finalized' && !(trip.itineraryMeta?.approvedBy || []).map(String).includes(String(user?.id))) {
    add('approve', 'Read the plan and approve it', 'Read', 'itinerary');
  }

  const waiting = (trip.members || []).filter((member) => !member.preferencesSubmitted && !isMe(member, user));
  if (organises && waiting.length) {
    add('waiting', waiting.length === 1 ? `${firstName(waiting[0].name)} has not added a budget` : `${waiting.length} people have not added a budget`, 'See who', 'preferences');
  }

  const unpacked = (trip.packingList || []).filter((item) => !item.packed).length;
  if (unpacked) add('pack', `${plural(unpacked, 'thing')} left to pack`, 'Pack', 'packing');
  return tasks;
}

/** One balance per person across every trip, from this traveller's side. Positive: they owe you. */
export function getPeopleBalances(trips, user) {
  const people = new Map();
  trips.forEach((trip) => {
    const { owe, owed } = getMyMoney(trip, user);
    const add = (person, amount) => {
      const key = person.email || person.userId || person.id;
      const entry = people.get(key) || { id: key, name: person.name, avatarColor: person.avatarColor, net: 0, trips: [] };
      entry.net += amount;
      entry.trips.push({ id: trip.id, name: trip.name, amount });
      people.set(key, entry);
    };
    owed.forEach((item) => add(item.from, item.amount));
    owe.forEach((item) => add(item.to, -item.amount));
  });
  return [...people.values()].sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

export { firstName, plural };
