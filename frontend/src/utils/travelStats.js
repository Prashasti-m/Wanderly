import { POPULAR_DESTINATIONS } from '../data/mockData';
import { getMyMoney, getTiming, isMe, localDay } from './tripInsights';

const CITIES = {
  ahmedabad: [23.02, 72.57], amritsar: [31.63, 74.87], bangalore: [12.97, 77.59], bengaluru: [12.97, 77.59], bhopal: [23.26, 77.41],
  bhubaneswar: [20.3, 85.82], chandigarh: [30.73, 76.78], chennai: [13.08, 80.27], coimbatore: [11.02, 76.96], dehradun: [30.32, 78.03],
  delhi: [28.61, 77.21], goa: [15.3, 74.12], gurgaon: [28.46, 77.03], gurugram: [28.46, 77.03], guwahati: [26.14, 91.74],
  hyderabad: [17.39, 78.49], indore: [22.72, 75.86], jaipur: [26.91, 75.79], kochi: [9.93, 76.27], kolkata: [22.57, 88.36],
  lucknow: [26.85, 80.95], mangalore: [12.91, 74.86], mumbai: [19.08, 72.88], mysore: [12.3, 76.64], mysuru: [12.3, 76.64],
  nagpur: [21.15, 79.09], noida: [28.54, 77.39], patna: [25.59, 85.14], pune: [18.52, 73.86], raipur: [21.25, 81.63],
  ranchi: [23.34, 85.31], surat: [21.17, 72.83], thiruvananthapuram: [8.52, 76.94], vijayawada: [16.51, 80.65], visakhapatnam: [17.69, 83.22],
};

const cityOf = (text) => {
  const words = String(text || '').toLowerCase();
  const key = Object.keys(CITIES).find((name) => words.includes(name));
  return key ? CITIES[key] : null;
};
const destinationOf = (trip) => {
  if (trip.centerCoords?.length === 2 && trip.centerCoords.every(Number.isFinite)) return trip.centerCoords;
  return POPULAR_DESTINATIONS.find((place) => String(trip.destination || '').includes(place.name))?.coords || cityOf(trip.destination);
};

const rad = (degrees) => (degrees * Math.PI) / 180;
const apart = ([lat1, lng1], [lat2, lng2]) => {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};

/** There and back in a straight line, or 0 when either end is not known. */
export function tripDistance(trip) {
  const from = cityOf(trip.startingLocation);
  const to = destinationOf(trip);
  return from && to ? apart(from, to) * 2 : 0;
}

export function tripDays(trip) {
  const from = localDay(trip.startDate);
  const to = localDay(trip.endDate) || from;
  return from ? Math.max(1, Math.round((to - from) / 86400000) + 1) : 0;
}

/** Distances worth passing, in kilometres. */
const MARKS = [
  { km: 3214, name: 'India from top to bottom' },
  { km: 12742, name: 'straight through the Earth' },
  { km: 40075, name: 'once around the Earth' },
  { km: 384400, name: 'all the way to the Moon' },
];

const total = (trips, measure) => trips.reduce((sum, trip) => sum + measure(trip), 0);

/** What one traveller has behind them. Null until a trip is finished. */
export function getTravelStats(trips, user) {
  const dated = trips.filter((trip) => trip.status !== 'Draft' && localDay(trip.startDate));
  const done = dated.filter((trip) => getTiming(trip).phase === 'after').sort((a, b) => localDay(b.startDate) - localDay(a.startDate));
  if (!done.length) return null;
  const ahead = dated.filter((trip) => getTiming(trip).phase !== 'after').sort((a, b) => localDay(a.startDate) - localDay(b.startDate));

  const km = Math.round(total(done, tripDistance));
  const days = total(done, tripDays);
  const spent = total(done, (trip) => getMyMoney(trip, user).share);
  const friends = new Set(done.flatMap((trip) => (trip.members || []).filter((member) => !isMe(member, user)).map((member) => member.email || member.userId || member.id)));
  const passed = [...MARKS].reverse().find((mark) => km >= mark.km) || null;
  const next = MARKS.find((mark) => km < mark.km) || null;

  let reach = km;
  const crossing = next && ahead.find((trip) => {
    reach += tripDistance(trip);
    return reach >= next.km;
  });
  return {
    done, km, days, passed, next, crossing: crossing || null,
    places: new Set(done.map((trip) => String(trip.destination || trip.name).toLowerCase())).size,
    friends: friends.size,
    perDay: days ? Math.round(spent / days) : 0,
  };
}
