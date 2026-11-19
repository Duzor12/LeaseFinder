import { writeFile, rename, rm, mkdir } from 'node:fs/promises';

// A second source can return the same listing objects from its own fetch function.
async function fetchRentCastListings(apiKey) {
  const url = new URL('https://api.rentcast.io/v1/listings/rental/long-term');
  url.search = new URLSearchParams({ city: 'Athens', state: 'GA', status: 'Active', limit: '500' });
  const response = await fetch(url, {
    headers: { 'X-Api-Key': apiKey },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`RentCast returned HTTP ${response.status}.`);

  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('RentCast returned an unexpected response.');

  return rows
    .filter(row => row.id && row.formattedAddress && Number.isFinite(row.price) &&
      row.price > 0 && Number.isFinite(row.longitude) && Number.isFinite(row.latitude))
    .map(row => ({
      id: `rentcast-${row.id}`,
      name: [row.addressLine1, row.addressLine2].filter(Boolean).join(', ') || row.formattedAddress,
      address: row.formattedAddress,
      coordinates: [row.longitude, row.latitude],
      rent: row.price,
      beds: row.bedrooms ?? null,
      baths: row.bathrooms ?? null,
      type: 'lease',
      basis: null,
      lastSeenAt: row.lastSeenDate ?? null,
      source: 'RentCast',
      url: row.listingOffice?.website ?? row.listingAgent?.website ?? null,
    }));
}

try {
  if (!process.env.RENTCAST_API_KEY?.trim()) {
    throw new Error('Set RENTCAST_API_KEY in .env or in your shell.');
  }
  const listings = await fetchRentCastListings(process.env.RENTCAST_API_KEY.trim());
  if (!listings.length) throw new Error('RentCast returned no mappable Athens listings.');
  const directory = new URL('../public/', import.meta.url);
  await mkdir(directory, { recursive: true });
  const snapshot = { label: 'RentCast snapshot', fetchedAt: new Date().toISOString(), listings };
  const temporaryFile = new URL(`rentcast-${process.pid}.tmp`, directory);
  try {
    await writeFile(temporaryFile, JSON.stringify(snapshot, null, 2) + '\n');
    await rename(temporaryFile, new URL('rentcast.json', directory));
  } finally {
    await rm(temporaryFile, { force: true });
  }
  console.log(`Saved ${listings.length} Athens listings to public/rentcast.json.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
