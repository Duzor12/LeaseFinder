// Athens–Clarke County. Coordinates are [longitude, latitude].
export const athensCenter = [-83.381, 33.951];
export const athensBounds = [[-83.56, 33.84], [-83.22, 34.06]];

export function inAthens([longitude, latitude]) {
  const [[west, south], [east, north]] = athensBounds;
  return longitude >= west && longitude <= east && latitude >= south && latitude <= north;
}

// First-screen suggestions. "Anywhere" shows the whole city.
export const areas = [
  { name: 'Athens, Georgia', detail: 'Anywhere in town', coordinates: athensCenter, city: true },
  { name: 'Downtown', detail: 'Athens', coordinates: [-83.3766, 33.9585] },
  { name: 'Five Points', detail: 'Athens', coordinates: [-83.3866, 33.9393] },
  { name: 'Normaltown', detail: 'Athens', coordinates: [-83.4018, 33.9638] },
  { name: 'Cobbham', detail: 'Athens', coordinates: [-83.3878, 33.9600] },
];

// Shown before the person types, so the first choice is one tap away.
export const suggestedPlaces = [
  { name: 'Tate Student Center', detail: 'University of Georgia', coordinates: [-83.3753, 33.9505] },
  { name: 'Main Library', detail: 'University of Georgia', coordinates: [-83.3738, 33.9540] },
  { name: 'Science Learning Center', detail: 'University of Georgia', coordinates: [-83.3765, 33.9427] },
  { name: 'Downtown Athens', detail: 'College Ave & Clayton St', coordinates: [-83.3766, 33.9585] },
  { name: 'Piedmont Athens Regional', detail: 'Prince Avenue', coordinates: [-83.3995, 33.9607] },
];
