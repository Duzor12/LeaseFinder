import examples from './data/examples.json';

// Uses the RentCast snapshot written by `npm run sync`, or the bundled examples.
export async function getListings() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}rentcast.json`);
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return examples;

    const snapshot = await response.json();
    if (Array.isArray(snapshot.listings) && snapshot.listings.length) return snapshot;
  } catch {
    // The bundled examples also work without a downloaded snapshot.
  }
  return examples;
}
