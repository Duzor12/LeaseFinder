export const modes = {
  car: { label: 'Car', verb: 'driving', mph: 24 },
  bike: { label: 'Bicycle', verb: 'cycling', mph: 10 },
  walk: { label: 'Walk', verb: 'walking', mph: 3 },
};

// Every assumption the estimate makes. All of them are editable in the interface.
export const defaultAssumptions = {
  food: 250,
  utilities: 120,
  misc: 100,
  costPerMile: 0.3,
  parking: 0,
  budget: '',
};

export const defaultDays = { work: 3, class: 4 };
export const WEEKS_PER_MONTH = 52 / 12;

// Used only while a road route is loading or unavailable.
export function estimateTrip(mode, from, to) {
  const miles = straightMiles(from, to) * 1.3;
  return { miles, minutes: miles / modes[mode].mph * 60, geometry: null, estimated: true };
}

export function simulate({ listing, trips, mode, assumptions }) {
  const weeklyMiles = trips.reduce((sum, trip) => sum + trip.miles * 2 * trip.days, 0);
  const weeklyMinutes = trips.reduce((sum, trip) => sum + trip.minutes * 2 * trip.days, 0);
  const driving = mode === 'car';
  const transport = driving
    ? weeklyMiles * WEEKS_PER_MONTH * assumptions.costPerMile + assumptions.parking
    : 0;

  const lines = [
    { key: 'rent', label: 'Rent', monthly: listing.rent },
    { key: 'transport', label: 'Getting around', monthly: transport },
    { key: 'food', label: 'Food', monthly: assumptions.food },
    { key: 'utilities', label: 'Utilities', monthly: assumptions.utilities },
    { key: 'misc', label: 'Everything else', monthly: assumptions.misc },
  ];
  const monthly = lines.reduce((sum, line) => sum + line.monthly, 0);
  const commuteDays = Math.max(0, ...trips.map(trip => trip.days));

  return {
    lines,
    monthly,
    weeklyMinutes,
    weeklyMiles,
    // Average time on the road on a day with at least one trip.
    dailyMinutes: commuteDays ? weeklyMinutes / commuteDays : 0,
    remaining: assumptions.budget === '' ? null : Number(assumptions.budget) - monthly,
    estimated: trips.some(trip => trip.estimated),
  };
}

function straightMiles([lonA, latA], [lonB, latB]) {
  const east = (lonB - lonA) * Math.cos((latA + latB) * Math.PI / 360);
  return 69 * Math.hypot(east, latB - latA);
}

export const money = amount => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
}).format(Math.round(amount));

export function duration(minutes) {
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
