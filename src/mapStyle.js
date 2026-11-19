// Real OpenStreetMap vector tiles (OpenMapTiles schema, served by OpenFreeMap),
// drawn in the LeaseFinder palette: deep indigo ground, quiet violet streets, cream type.
const ink = {
  ground: '#2c0b6e',
  water: '#1c0451',
  green: '#310f78',
  building: '#36137f',
  minor: '#46259a',
  street: '#5534a8',
  arterial: '#6447b6',
  highway: '#7a5fc8',
  label: 'rgba(240, 230, 255, 0.5)',
  district: 'rgba(240, 230, 255, 0.42)',
  halo: 'rgba(36, 8, 92, 0.85)',
};

const roadWidth = (base, peak) => ['interpolate', ['exponential', 1.6], ['zoom'], 11, base, 17, peak];
const roadClass = classes => ['match', ['get', 'class'], classes, true, false];

export const mapStyle = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    osm: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution: '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>',
    },
    routes: { type: 'geojson', data: emptyCollection() },
    // Rentals, grouped into counted circles until you zoom in past street level.
    // Each feature carries a reveal `delay`; a cluster appears with its earliest member.
    listings: {
      type: 'geojson', data: emptyCollection(), cluster: true, clusterRadius: 52, clusterMaxZoom: 16,
      clusterProperties: { delay: ['min', ['get', 'delay']] },
    },
  },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': ink.ground } },
    {
      id: 'green', type: 'fill', source: 'osm', 'source-layer': 'park',
      paint: { 'fill-color': ink.green },
    },
    {
      id: 'landcover', type: 'fill', source: 'osm', 'source-layer': 'landcover',
      filter: roadClass(['wood', 'grass']),
      paint: { 'fill-color': ink.green, 'fill-opacity': 0.7 },
    },
    {
      id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water',
      paint: { 'fill-color': ink.water },
    },
    {
      id: 'waterway', type: 'line', source: 'osm', 'source-layer': 'waterway',
      paint: { 'line-color': ink.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 16, 4] },
    },
    {
      id: 'building', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 14,
      paint: { 'fill-color': ink.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] },
    },
    {
      id: 'path', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 15,
      filter: roadClass(['path']),
      paint: { 'line-color': ink.minor, 'line-width': 1, 'line-dasharray': [2, 2] },
    },
    {
      id: 'rail', type: 'line', source: 'osm', 'source-layer': 'transportation',
      filter: roadClass(['rail']),
      paint: { 'line-color': ink.street, 'line-width': 1, 'line-dasharray': [3, 3] },
    },
    {
      id: 'road-minor', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 12,
      filter: roadClass(['minor', 'service']),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.minor, 'line-width': roadWidth(0.4, 6) },
    },
    {
      id: 'road-street', type: 'line', source: 'osm', 'source-layer': 'transportation',
      filter: roadClass(['secondary', 'tertiary']),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.street, 'line-width': roadWidth(0.8, 10) },
    },
    {
      id: 'road-arterial', type: 'line', source: 'osm', 'source-layer': 'transportation',
      filter: roadClass(['primary', 'trunk']),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.arterial, 'line-width': roadWidth(1.1, 13) },
    },
    {
      id: 'road-highway', type: 'line', source: 'osm', 'source-layer': 'transportation',
      filter: roadClass(['motorway']),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ink.highway, 'line-width': roadWidth(1.4, 15) },
    },
    {
      id: 'route-casing', type: 'line', source: 'routes',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#1c0451', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 16, 10], 'line-opacity': 0.85 },
    },
    {
      id: 'route-line', type: 'line', source: 'routes',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'kind'], 'work', '#f2784b', '#f4eee4'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.25, 16, 5],
        'line-opacity': ['case', ['get', 'muted'], 0.35, 1],
      },
    },
    {
      id: 'road-label', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 14.5,
      filter: roadClass(['primary', 'trunk', 'secondary', 'tertiary', 'minor']),
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 10.5,
        'text-letter-spacing': 0.02,
      },
      paint: { 'text-color': ink.label, 'text-halo-color': ink.halo, 'text-halo-width': 1.2 },
    },
    {
      id: 'district-label', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 12,
      filter: roadClass(['suburb', 'neighbourhood', 'quarter']),
      layout: {
        'text-field': ['upcase', ['coalesce', ['get', 'name:en'], ['get', 'name']]],
        'text-font': ['Noto Sans Bold'],
        'text-size': 9.5,
        'text-letter-spacing': 0.22,
        'text-max-width': 8,
      },
      paint: { 'text-color': ink.district, 'text-halo-color': ink.halo, 'text-halo-width': 1 },
    },
    {
      id: 'town-label', type: 'symbol', source: 'osm', 'source-layer': 'place', maxzoom: 13,
      filter: roadClass(['city', 'town']),
      layout: {
        'text-field': ['upcase', ['coalesce', ['get', 'name:en'], ['get', 'name']]],
        'text-font': ['Noto Sans Bold'],
        'text-size': 12,
        'text-letter-spacing': 0.3,
      },
      paint: { 'text-color': ink.district, 'text-halo-color': ink.halo, 'text-halo-width': 1 },
    },
    {
      id: 'clusters', type: 'circle', source: 'listings', filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#a3160f',
        'circle-radius': ['step', ['get', 'point_count'], 14, 10, 17, 40, 21, 120, 25],
        'circle-stroke-color': '#f4eee4',
        'circle-stroke-width': 2,
        'circle-opacity': 1,
        'circle-stroke-opacity': 1,
      },
    },
    {
      id: 'cluster-count', type: 'symbol', source: 'listings', filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11.5,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#f4eee4', 'text-opacity': 1 },
    },
  ],
};

export function emptyCollection() {
  return { type: 'FeatureCollection', features: [] };
}

export function lineCollection(lines) {
  return {
    type: 'FeatureCollection',
    features: lines.map(({ coordinates, ...properties }) => ({
      type: 'Feature', properties, geometry: { type: 'LineString', coordinates },
    })),
  };
}
