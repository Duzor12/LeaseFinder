import { writeFile, rename, rm, mkdir } from 'node:fs/promises';

// One request returns up to 500 listings. The free RentCast plan allows 50 requests a month,
// so stop after a few pages even if Athens somehow has more.
const PAGE_SIZE = 500;
const MAX_PAGES = 4;
const ATHENS = { west: -83.56, south: 33.84, east: -83.22, north: 34.06 };

async function fetchPage(apiKey, offset) {
  const url = new URL('https://api.rentcast.io/v1/listings/rental/long-term');
  url.search = new URLSearchParams({
    city: 'Athens', state: 'GA', status: 'Active', limit: String(PAGE_SIZE), offset: String(offset),
  });
  const response = await fetch(url, {
    headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401) throw new Error('RentCast rejected the API key. Check RENTCAST_API_KEY in .env.');
  if (!response.ok) throw new Error(`RentCast returned HTTP ${response.status}: ${await response.text()}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('RentCast returned an unexpected response.');
  return rows;
}

async function fetchRentCastListings(apiKey) {
  const rows = [];
  let requests = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await fetchPage(apiKey, page * PAGE_SIZE);
    requests += 1;
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return { rows, requests };
}

const inAthens = (longitude, latitude) =>
  longitude >= ATHENS.west && longitude <= ATHENS.east && latitude >= ATHENS.south && latitude <= ATHENS.north;

function normalize(row) {
  const office = row.listingOffice?.name || row.listingAgent?.name || null;
  return {
    id: `rentcast-${row.id}`,
    name: [row.addressLine1, row.addressLine2].filter(Boolean).join(', ') || row.formattedAddress,
    address: row.formattedAddress,
    coordinates: [row.longitude, row.latitude],
    approximate: false,
    rent: row.price,
    beds: row.bedrooms ?? null,
    baths: row.bathrooms ?? null,
    sqft: row.squareFootage ?? null,
    propertyType: row.propertyType ?? null,
    type: 'lease',
    basis: 'unit',
    listedAt: row.listedDate ?? null,
    lastSeenAt: row.lastSeenDate ?? null,
    source: office ? `${office} via RentCast` : 'RentCast',
    url: row.listingOffice?.website ?? row.listingAgent?.website ?? null,
  };
}

try {
  const apiKey = process.env.RENTCAST_API_KEY?.trim();
  if (!apiKey) throw new Error('Set RENTCAST_API_KEY in .env or in your shell.');

  const { rows, requests } = await fetchRentCastListings(apiKey);
  const seen = new Set();
  const listings = rows
    .filter(row => row.id && Number.isFinite(row.price) && row.price > 0 &&
      Number.isFinite(row.longitude) && Number.isFinite(row.latitude) && inAthens(row.longitude, row.latitude))
    .filter(row => !seen.has(row.id) && seen.add(row.id))
    .map(normalize);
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
  console.log(`Saved ${listings.length} Athens listings to public/rentcast.json (${rows.length} returned, ${requests} API request${requests === 1 ? '' : 's'} used).`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
