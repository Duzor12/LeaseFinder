import examples from './data/examples.json';

// Uses the RentCast snapshot written by `npm run sync`, or the bundled examples.
export async function getListings() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}rentcast.json`);
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return examples;

    const snapshot = await response.json();
    if (Array.isArray(snapshot.listings) && snapshot.listings.length) {
      return { ...snapshot, listings: spreadBuildings(snapshot.listings.filter(plausible)) };
    }
  } catch {
    // The bundled examples also work without a downloaded snapshot.
  }
  return examples;
}

// RentCast occasionally lists a whole property as one unit ($21,944 for an apartment).
const plausible = listing => listing.rent >= 300 && listing.rent <= 10000;

// Units in one building share a single coordinate, so their pins would sit on top of each other.
// Fan each stack out in a sunflower spiral (about 18 m apart) so every unit can be seen and tapped
// once the map is zoomed in. The first unit stays on the building's real point.
const SPACING_M = 10;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function spreadBuildings(listings) {
  const stacks = new Map();
  for (const listing of listings) {
    const key = listing.coordinates.join();
    stacks.set(key, [...(stacks.get(key) ?? []), listing]);
  }

  return [...stacks.values()].flatMap(stack => {
    if (stack.length === 1) return stack;
    const [lon, lat] = stack[0].coordinates;
    const metresPerDegLon = 111320 * Math.cos((lat * Math.PI) / 180);
    return stack
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map((listing, n) => {
        const radius = SPACING_M * Math.sqrt(n);
        const angle = n * GOLDEN_ANGLE;
        return {
          ...listing,
          building: stack.length,
          coordinates: [lon + (radius * Math.cos(angle)) / metresPerDegLon, lat + (radius * Math.sin(angle)) / 110540],
        };
      });
  });
}
