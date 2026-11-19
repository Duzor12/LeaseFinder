# LeaseFinder

Find a place in Athens, GA, one question at a time. Each answer goes into a single indigo pill and shows up on a small map beneath it: where you want to live, which rental, where you work, where you have class, and how you get around. Then the map opens up into a simulation of what living there costs in money and time. Each estimate shows the assumptions behind it, and you can edit every one.

## Run

Use Node.js 22 or later.

```sh
npm install
npm run dev
npm run build
```

## Data sources

The browser calls these free, keyless services directly:

- **Map:** OpenStreetMap vector tiles from [OpenFreeMap](https://openfreemap.org), drawn with a custom style (`src/mapStyle.js`).
- **Place search and pin names:** [Photon](https://photon.komoot.io), limited to Athens–Clarke County.
- **Routes and travel times:** the FOSSGIS OSRM servers (`routing.openstreetmap.de`), which have separate car, bike and foot networks. If routing is unavailable, the app falls back to a straight-line estimate and labels the result as estimated.

The bundled listings are examples from public ads, so availability may have changed. To use live listings, copy `.env.example` to `.env`, set `RENTCAST_API_KEY`, and run `npm run sync`. The importer writes `public/rentcast.json`, and the app uses it when it exists. For a production build, run the sync before `npm run build`.

## Where to look

- `src/App.jsx`: the questions, their order, and what the map shows at each one.
- `src/AthensMap.jsx`: MapLibre map, pins (● home, ■ work, ▲ class), and routes.
- `src/Prompt.jsx`: the indigo pill: typewriter suggestions and inline autocomplete.
- `src/panels.jsx`: stats, and the collapsible Filters and Parameters bands.
- `src/simulation.js`: the cost and time model and its default assumptions.
- `src/geo.js`: place search, reverse lookup, and routing.
- `src/athens.js`: city bounds and suggested places.
- `src/styles.css`: the visual system (paper, indigo, oxblood, vermilion).
- `scripts/sync.mjs`: RentCast importer.
