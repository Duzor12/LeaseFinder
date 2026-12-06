// The map of LeaseFinder shown at #how. Every entry names a real function or constant;
// the page finds it in the source, so a renamed one shows up as missing.

export const conductor = {
  id: 'conductor',
  title: 'Conductor',
  summary: 'Asks one question at a time, holds your answers, and passes them between the boxes.',
  entries: [
    { file: 'src/main.jsx', name: 'Root', does: 'Shows the app, or this page at #how.' },
    { file: 'src/App.jsx', name: 'App', does: 'The whole app: every answer you give lives here.' },
    { file: 'src/App.jsx', name: 'flow', does: 'The order of the questions.' },
    { file: 'src/App.jsx', name: 'go', does: 'Moves to another question and points the map.' },
    { file: 'src/App.jsx', name: 'selectListing', does: 'Remembers the listing you picked and zooms to it.' },
    { file: 'src/App.jsx', name: 'back', does: 'Steps back one question.' },
  ],
};

export const boxes = [
  {
    id: 'data',
    number: 1,
    title: 'Data retrieval',
    summary: 'Gets the rental listings and puts every one in the same shape.',
    grown: ['6 hand-made examples', '1,045 RentCast listings, cleaned when the app loads'],
    entries: [
      { file: 'scripts/sync.mjs', name: 'fetchRentCastListings', does: 'Downloads Athens rentals. You run it by hand: npm run sync.', calls: 'RentCast' },
      { file: 'scripts/sync.mjs', name: 'fetchPage', does: 'One request: up to 500 listings.', calls: 'RentCast' },
      { file: 'scripts/sync.mjs', name: 'normalize', does: 'Turns a RentCast row into a Listing.' },
      { file: 'src/listings.js', name: 'getListings', does: 'Loads the saved snapshot, or the examples if there is none.' },
      { file: 'src/listings.js', name: 'plausible', does: 'Drops impossible rents.' },
      { file: 'src/listings.js', name: 'spreadBuildings', does: 'Fans out units that share one building’s point.' },
    ],
  },
  {
    id: 'query',
    number: 2,
    title: 'Querying + displaying',
    summary: 'Narrows the listings down to the one you want to picture, and shows them on the map.',
    grown: ['a dropdown list', 'a typing pill that completes as you type', 'clusters that ripple in from your place'],
    entries: [
      { file: 'src/athens.js', name: 'areas', does: 'The neighborhoods the pill types out first.' },
      { file: 'src/athens.js', name: 'inAthens', does: 'Keeps everything inside Athens.' },
      { file: 'src/geo.js', name: 'searchPlaces', does: 'Finds any place in Athens you type.', calls: 'Photon' },
      { file: 'src/Prompt.jsx', name: 'Prompt', does: 'The indigo pill: typing, completion, Return to choose.' },
      { file: 'src/Prompt.jsx', name: 'useTypewriter', does: 'Types the suggestions out when the pill is empty.' },
      { file: 'src/Prompt.jsx', name: 'mergeResults', does: 'Ranks matches: the app’s own list first, then online results.' },
      { file: 'src/App.jsx', name: 'matches', does: 'Applies the filters: rent, size, offer.' },
      { file: 'src/App.jsx', name: 'featuredOptions', does: 'The listings the pill suggests: nearest, or cheapest for all of Athens.' },
      { file: 'src/panels.jsx', name: 'Filters', does: 'The Filters band.' },
      { file: 'src/panels.jsx', name: 'ListingFacts', does: 'The line of facts under the map.' },
      { file: 'src/AthensMap.jsx', name: 'AthensMap', does: 'The map: pins, clusters, routes, camera.', calls: 'OpenFreeMap' },
      { file: 'src/AthensMap.jsx', name: 'paintClusters', does: 'Grows the clusters in, nearest first.' },
      { file: 'src/mapStyle.js', name: 'mapStyle', does: 'How the map looks: indigo ground, violet roads.' },
    ],
  },
  {
    id: 'sim',
    number: 3,
    title: 'Simulation',
    summary: 'Works out what living there costs in money and in time.',
    grown: ['straight-line guesses', 'real road routes, with the guess as a backup'],
    entries: [
      { file: 'src/athens.js', name: 'suggestedPlaces', does: 'Places the pill suggests for work and class.' },
      { file: 'src/geo.js', name: 'nameAt', does: 'Names the spot when you drop a pin.', calls: 'Photon' },
      { file: 'src/geo.js', name: 'getRoute', does: 'The real road route between two points, by car, bike or foot.', calls: 'OSRM' },
      { file: 'src/geo.js', name: 'fetchRoute', does: 'The request itself; getRoute keeps each answer so it is asked once.', calls: 'OSRM' },
      { file: 'src/simulation.js', name: 'estimateTrip', does: 'A straight-line guess while the route loads.' },
      { file: 'src/App.jsx', name: 'tripsFor', does: 'Pairs your stops with their routes.' },
      { file: 'src/simulation.js', name: 'modes', does: 'Car, bike, walk.' },
      { file: 'src/simulation.js', name: 'defaultDays', does: 'How many days a week you go, to start with.' },
      { file: 'src/simulation.js', name: 'defaultAssumptions', does: 'Starting costs: food, utilities, everything else.' },
      { file: 'src/simulation.js', name: 'simulate', does: 'Adds it all up into a monthly Result.' },
      { file: 'src/panels.jsx', name: 'Stats', does: 'Shows the Result.' },
      { file: 'src/panels.jsx', name: 'TripLines', does: 'Shows each trip’s time and distance.' },
      { file: 'src/panels.jsx', name: 'Parameters', does: 'Lets you change every assumption.' },
    ],
  },
];

// What crosses between the boxes. Keep these shapes and either side can be rebuilt alone.
export const connectors = [
  {
    id: 'listing',
    from: 'data',
    to: 'query',
    title: 'Listing',
    summary: 'One rental, in the same shape whatever the source.',
    fields: [
      ['id', 'string'],
      ['name', 'string', 'street and unit'],
      ['coordinates', '[lon, lat]'],
      ['rent', 'number', 'dollars a month'],
      ['beds', 'number'],
      ['baths', 'number'],
      ['sqft', 'number | null'],
      ['propertyType', 'string'],
      ['source', 'string', 'who listed it'],
    ],
  },
  {
    id: 'choice',
    from: 'query',
    to: 'sim',
    title: 'Choice',
    summary: 'The listing you picked, where you go each week, how you get there, and what things cost.',
    fields: [
      ['listing', 'Listing'],
      ['trips', 'Trip[]', 'one per stop: kind, coordinates, days, miles, minutes, geometry'],
      ['mode', "'car' | 'bike' | 'walk'"],
      ['assumptions', 'object', 'food, utilities, misc, costPerMile, parking, budget'],
    ],
  },
  {
    id: 'result',
    from: 'sim',
    to: null,
    title: 'Result',
    summary: 'What living there costs, and how long you spend getting around.',
    fields: [
      ['lines', '{ label, monthly }[]', 'rent, getting around, food…'],
      ['monthly', 'number', 'dollars, all in'],
      ['weeklyMinutes', 'number'],
      ['weeklyMiles', 'number'],
      ['dailyMinutes', 'number', 'on a day you go somewhere'],
      ['remaining', 'number | null', 'left of your budget'],
      ['estimated', 'boolean', 'true while a route is a guess'],
    ],
  },
];
