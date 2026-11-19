import { athensBounds, athensCenter, inAthens } from './athens.js';

// Place search: Photon (OpenStreetMap data, no key). Results are limited to Athens–Clarke.
export async function searchPlaces(query, signal) {
  const [[west, south], [east, north]] = athensBounds;
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({
    q: query, limit: '7', lang: 'en',
    lat: String(athensCenter[1]), lon: String(athensCenter[0]),
    bbox: [west, south, east, north].join(','),
  });
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Place search returned HTTP ${response.status}.`);
  const { features = [] } = await response.json();

  const seen = new Set();
  return features
    .filter(feature => inAthens(feature.geometry.coordinates))
    .map(({ properties: p, geometry }) => {
      const street = [p.housenumber, p.street].filter(Boolean).join(' ');
      const name = p.name || street || p.city || 'Pinned place';
      const detail = [p.name ? street : null, p.district || p.city].filter(Boolean).join(', ');
      return { name, detail, coordinates: geometry.coordinates };
    })
    .filter(place => {
      const key = `${place.name}|${place.detail}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

// Names a tapped or dragged pin after the nearest address or street.
export async function nameAt([longitude, latitude]) {
  const url = new URL('https://photon.komoot.io/reverse');
  url.search = new URLSearchParams({ lon: String(longitude), lat: String(latitude), limit: '1', lang: 'en' });
  url.searchParams.append('layer', 'house');
  url.searchParams.append('layer', 'street');
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Place lookup returned HTTP ${response.status}.`);
  const p = (await response.json()).features?.[0]?.properties;
  if (!p) return null;
  return p.name && p.osm_key !== 'highway' ? p.name : [p.housenumber, p.street ?? p.name].filter(Boolean).join(' ') || null;
}

// Road routing: the FOSSGIS OSRM servers have separate car, bike and foot networks.
const profiles = { car: 'routed-car', bike: 'routed-bike', walk: 'routed-foot' };
const routeCache = new Map();

export function getRoute(mode, from, to) {
  const key = `${mode}:${from.join(',')}:${to.join(',')}`;
  if (!routeCache.has(key)) {
    const request = fetchRoute(mode, from, to).catch(error => {
      routeCache.delete(key);
      throw error;
    });
    routeCache.set(key, request);
  }
  return routeCache.get(key);
}

async function fetchRoute(mode, from, to) {
  const points = [from, to].map(point => point.map(n => n.toFixed(5)).join(',')).join(';');
  const url = `https://routing.openstreetmap.de/${profiles[mode]}/route/v1/driving/${points}?overview=full&geometries=geojson`;
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Routing returned HTTP ${response.status}.`);
  const body = await response.json();
  const route = body.routes?.[0];
  if (body.code !== 'Ok' || !route) throw new Error('No route found.');
  return {
    miles: route.distance / 1609.344,
    minutes: route.duration / 60,
    geometry: route.geometry.coordinates,
    estimated: false,
  };
}
