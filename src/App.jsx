import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import AthensMap from './AthensMap.jsx';
import Prompt from './Prompt.jsx';
import { Filters, ListingFacts, Parameters, Segmented, Stats, shapes } from './panels.jsx';
import { areas, suggestedPlaces } from './athens.js';
import { getRoute, nameAt, searchPlaces } from './geo.js';
import { getListings } from './listings.js';
import {
  defaultAssumptions, defaultDays, duration, estimateTrip, modes, simulate,
} from './simulation.js';

// One question at a time over a small map. The last step opens the big map.
const flow = ['where', 'pick', 'work', 'class', 'travel', 'result'];
const titles = {
  where: 'Where do you want to live?',
  pick: 'Pick one to picture living there.',
  work: 'Where do you work?',
  class: 'Where do you have class?',
  travel: 'How do you get around?',
};
const skips = { work: 'I don’t work', class: 'I’m not a student' };
const routeKey = (mode, from, to) => `${mode}:${from.join()}:${to.join()}`;

const searchRemote = (query, signal) => searchPlaces(query, signal);
const localAreas = () => areas;
const localPlaces = () => suggestedPlaces;

export default function App() {
  const [step, setStep] = useState('where');
  const [snapshot, setSnapshot] = useState(null);
  const [area, setArea] = useState(areas[0]);
  const [reveal, setReveal] = useState(null);
  const [filters, setFilters] = useState({ maxRent: '', beds: 0, type: 'all' });
  const [selectedId, setSelectedId] = useState(null);
  const [baselineId, setBaselineId] = useState(null);
  const [hintId, setHintId] = useState(null);
  const [stops, setStops] = useState({});
  const [mode, setMode] = useState(null);
  const [assumptions, setAssumptions] = useState(defaultAssumptions);
  const [period, setPeriod] = useState('month');
  const [bandOpen, setBandOpen] = useState(false);
  const [routes, setRoutes] = useState({});
  const [camera, setCamera] = useState(null);
  const [drift, setDrift] = useState(true);
  const [wide, setWide] = useState(() => matchMedia('(min-width: 900px)').matches);

  useEffect(() => { getListings().then(setSnapshot); }, []);
  useEffect(() => {
    const query = matchMedia('(min-width: 900px)');
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const allListings = useMemo(() => snapshot?.listings ?? [], [snapshot]);
  const listings = useMemo(() => allListings.filter(listing => matches(listing, filters)), [allListings, filters]);
  const listingOptions = useMemo(() => listings.map(listing => ({
    name: listing.name, also: listing.address, coordinates: listing.coordinates, listing,
  })), [listings]);
  // What the pill suggests while you pick: the closest few to the chosen area,
  // or the cheapest few when the whole city was chosen.
  const featuredOptions = useMemo(() => {
    const [lon, lat] = area.coordinates;
    const distance = ({ coordinates: [x, y] }) => (x - lon) ** 2 + (y - lat) ** 2;
    const ranked = [...listingOptions].sort((a, b) => (area.city
      ? a.listing.rent - b.listing.rent
      : distance(a) - distance(b)));
    return ranked.slice(0, 8);
  }, [listingOptions, area]);
  const selected = allListings.find(listing => listing.id === selectedId) ?? null;
  const baseline = allListings.find(listing => listing.id === baselineId) ?? null;
  const destinations = useMemo(() => ['work', 'class']
    .filter(kind => stops[kind])
    .map(kind => ({ kind, ...stops[kind] })), [stops]);

  const localListings = useCallback(() => listingOptions, [listingOptions]);

  // ---- Routes -------------------------------------------------------------
  // Walking until a mode is chosen; all three while choosing, so each option can show its time.

  const activeMode = mode ?? 'walk';
  const neededModes = step === 'travel' ? Object.keys(modes)
    : ['work', 'class', 'result'].includes(step) ? [activeMode] : [];
  const neededKey = neededModes.join() + [selected, baseline].map(home => home?.id).join();
  useEffect(() => {
    for (const home of [selected, baseline].filter(Boolean)) {
      for (const travel of neededModes) {
        for (const destination of destinations) {
          const key = routeKey(travel, home.coordinates, destination.coordinates);
          getRoute(travel, home.coordinates, destination.coordinates)
            .then(route => setRoutes(current => current[key] === route ? current : { ...current, [key]: route }))
            .catch(() => setRoutes(current => current[key] ? current : {
              ...current, [key]: estimateTrip(travel, home.coordinates, destination.coordinates),
            }));
        }
      }
    }
    // neededKey stands in for the arrays derived from step, mode and the two homes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [neededKey, destinations]);

  const tripsFor = useCallback((home, travel) => destinations.map(destination => {
    const route = routes[routeKey(travel, home.coordinates, destination.coordinates)];
    return route
      ? { ...destination, ...route, loading: false }
      : { ...destination, ...estimateTrip(travel, home.coordinates, destination.coordinates), loading: true };
  }), [destinations, routes]);

  const trips = selected ? tripsFor(selected, activeMode) : [];
  const result = selected && simulate({ listing: selected, trips, mode: activeMode, assumptions });
  const comparison = useMemo(() => {
    if (!baseline || !selected || baseline.id === selected.id || step !== 'result') return null;
    const before = simulate({ listing: baseline, trips: tripsFor(baseline, activeMode), mode: activeMode, assumptions });
    return { name: baseline.name, money: result.monthly - before.monthly, minutes: result.weeklyMinutes - before.weeklyMinutes };
  }, [baseline, selected, step, tripsFor, activeMode, assumptions, result?.monthly, result?.weeklyMinutes]);

  // ---- Camera and navigation --------------------------------------------

  const look = view => view && setCamera({ id: `${Date.now()}-${Math.random()}`, ...view });
  const cityView = { points: allListings.map(listing => listing.coordinates), maxZoom: 13.4 };
  const areaView = place => (place.city ? cityView : { center: place.coordinates, zoom: 14.2 });
  const homeView = (home = selected, extra = destinations) => home && (extra.length
    ? { points: [home.coordinates, ...extra.map(destination => destination.coordinates)], maxZoom: 15.5 }
    : { center: home.coordinates, zoom: 15.5 });

  function go(next, view) {
    const apply = () => {
      flushSync(() => {
        setStep(next);
        setBandOpen(false);
      });
      look(view);
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !still) document.startViewTransition(apply);
    else apply();
  }

  function previewArea(place) {
    if (drift) look({ ...areaView(place), duration: 2800 });
  }

  function selectListing(listing) {
    if (step === 'result') {
      if (selected && listing.id !== selected.id) {
        setBaselineId(selected.id);
        setSelectedId(listing.id);
        look(homeView(listing));
      }
      return;
    }
    if (step !== 'where' && step !== 'pick') return;
    setSelectedId(listing.id);
    setHintId(null);
    // A unit in a big building zooms in further, so the building's other units fan out around it.
    const zoomIn = { center: listing.coordinates, zoom: listing.building > 1 ? 17.2 : 15.5, duration: 1200 };
    if (step === 'where') go('pick', zoomIn);
    else look(zoomIn);
  }

  function changeFilters(next) {
    setFilters(next);
    if (selected && !matches(selected, next)) setSelectedId(null);
  }

  function placeStop(kind, place, refit = true) {
    const next = { ...stops, [kind]: { name: place.name, coordinates: place.coordinates, days: stops[kind]?.days ?? defaultDays[kind] } };
    setStops(next);
    if (refit) look(homeView(selected, ['work', 'class'].filter(key => next[key]).map(key => next[key])));
  }

  // A pin from a tap or drag starts unnamed, then takes the nearest address.
  function pinStop(kind, coordinates, refit = true) {
    placeStop(kind, { name: 'Pinned spot', coordinates }, refit);
    nameAt(coordinates).then(name => name && setStops(current =>
      current[kind]?.coordinates === coordinates ? { ...current, [kind]: { ...current[kind], name } } : current,
    )).catch(() => {});
  }

  function skipStop(kind) {
    const next = { ...stops };
    delete next[kind];
    setStops(next);
    advanceFrom(kind, next);
  }

  function advanceFrom(kind, current = stops) {
    const placed = ['work', 'class'].filter(key => current[key]).map(key => current[key]);
    if (kind === 'work') return go('class', homeView(selected, placed));
    go(placed.length ? 'travel' : 'result', homeView(selected, placed));
  }

  function back() {
    const previous = {
      pick: 'where', work: 'pick', class: 'work', travel: 'class',
      result: destinations.length ? 'travel' : 'class',
    }[step];
    go(previous, previous === 'where' ? cityView : previous === 'pick' && selected
      ? { center: selected.coordinates, zoom: 15.5 } : homeView());
  }

  function startOver() {
    setSelectedId(null);
    setBaselineId(null);
    setStops({});
    setMode(null);
    setDrift(true);
    go('where', cityView);
  }

  // Once routes land, frame them whole: they often swing wider than the pins.
  const routeFrame = selected && ['work', 'class', 'result'].includes(step) || (step === 'travel' && mode)
    ? trips.filter(trip => trip.geometry).map(trip => `${trip.kind}${trip.geometry.length}`).join() : '';
  useEffect(() => {
    if (!routeFrame || !selected) return;
    const points = [selected.coordinates, ...trips.flatMap(trip => [trip.coordinates, ...(trip.geometry ?? [])])];
    look({ points, maxZoom: 15.5 });
    // Only a newly arrived route should move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeFrame]);

  // ---- What each step shows ----------------------------------------------

  const ask = step !== 'result';
  const placing = step === 'work' || step === 'class' ? step : null;
  const progress = (flow.indexOf(step) + 1) / flow.length;

  const mapListings = step === 'where' ? []
    : step === 'pick' ? listings
    : step === 'result' ? listings.concat(selected && !listings.includes(selected) ? [selected] : [])
      : selected ? [selected] : [];
  const showRoutes = step === 'work' || step === 'class' || step === 'result' || (step === 'travel' && mode);
  // The road route plus the last few metres to each pin, so the line always meets them.
  const routeLines = showRoutes && selected
    ? trips.filter(trip => trip.geometry).map(trip => ({
      kind: trip.kind, coordinates: [selected.coordinates, ...trip.geometry, trip.coordinates],
    }))
    : [];
  // Room for pin labels below each point, and the zoom buttons on the right.
  const padding = ask
    ? { top: 56, bottom: 72, left: 64, right: 84 }
    : wide ? { top: 70, bottom: 80, left: 440, right: 90 } : { top: 56, bottom: 72, left: 48, right: 72 };

  const tripSummary = list => list.map(trip => (
    <span key={trip.kind} className="note-trip">
      <span className={`shape shape-${trip.kind}`} aria-hidden="true">{shapes[trip.kind]}</span>
      {trip.loading ? '…' : `${Math.round(trip.minutes)} min`} {modes[activeMode].verb} to {trip.kind}
    </span>
  ));

  let note = null;
  if (step === 'pick') {
    note = selected
      ? <ListingFacts listing={selected} />
      : snapshot && `${listings.length} ${listings.length === 1 ? 'place' : 'places'} for rent`;
  } else if (placing) {
    const trip = trips.find(item => item.kind === placing);
    note = trip ? <>{tripSummary([trip])} each way · drag the {shapes[placing]} to adjust</> : 'Or tap the map.';
  } else if (step === 'travel' && mode) {
    note = <>{tripSummary(trips)} · each way</>;
  }

  let control = null;
  if (step === 'where') {
    control = (
      <Prompt
        key="where" label={titles.where} suggestions={areas} local={localAreas} remote={searchRemote} autoFocus
        onPreview={previewArea} onType={() => look({ stop: true })} onPick={place => {
          setArea(place);
          setReveal({ id: Date.now(), from: place.coordinates });
          go('pick', areaView(place));
        }}
      />
    );
  } else if (step === 'pick') {
    control = (
      <Prompt
        key="pick" label={titles.pick} suggestions={featuredOptions} local={localListings} autoFocus
        initialText={selected?.name ?? ''} emptyNote="no place by that name"
        onPreview={option => setHintId(option.listing.id)}
        onPick={option => selectListing(option.listing)}
        onConfirm={() => selected && go('work', homeView(selected, []))}
      />
    );
  } else if (placing) {
    control = (
      <Prompt
        key={placing} label={titles[placing]} suggestions={suggestedPlaces} local={localPlaces} remote={searchRemote} autoFocus
        initialText={stops[placing]?.name ?? ''}
        onPick={place => placeStop(placing, place)}
        onConfirm={() => advanceFrom(placing)}
      />
    );
  } else if (step === 'travel') {
    control = (
      <Segmented
        className="segmented-pill" label={titles.travel} value={mode} onChange={setMode}
        options={Object.entries(modes).map(([value, { label }]) => {
          const modeTrips = selected ? tripsFor(selected, value) : [];
          const weekly = modeTrips.reduce((sum, trip) => sum + trip.minutes * 2 * trip.days, 0);
          return {
            value, label,
            detail: modeTrips.some(trip => trip.loading) ? '…' : <>{duration(weekly)}<span className="wide-only"> a week</span></>,
          };
        })}
      />
    );
  } else {
    control = (
      <Segmented
        className="segmented-pill segmented-compact" label="Show amounts per" value={period} onChange={setPeriod}
        options={[{ value: 'week', label: 'Per week' }, { value: 'month', label: 'Per month' }]}
      />
    );
  }

  let action = null;
  if (step === 'pick' && selected) {
    action = <button type="button" className="button button-primary" onClick={() => go('work', homeView(selected, []))}>Picture living here <span aria-hidden="true">→</span></button>;
  } else if (placing) {
    action = stops[placing]
      ? <button type="button" className="button button-primary" onClick={() => advanceFrom(placing)}>Next <span aria-hidden="true">→</span></button>
      : <button type="button" className="button button-ghost" onClick={() => skipStop(placing)}>Skip<small>{skips[placing]}</small></button>;
  } else if (step === 'travel') {
    action = (
      <button type="button" className="button button-primary" disabled={!mode} onClick={() => go('result', homeView())}>
        Simulate <span aria-hidden="true">→</span>
      </button>
    );
  } else if (step === 'result') {
    action = <button type="button" className="button button-ghost" onClick={startOver}>Start over</button>;
  }

  return (
    <main className={`app ${ask ? 'phase-ask' : 'phase-sim'} step-${step}`}>
      <div className="progress" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>

      <div className="stage">
        <header className="head">
          {!ask && <button type="button" className="wordmark" onClick={startOver} title="Start over"><i className="mark" aria-hidden="true" />LeaseFinder</button>}
          <h1 className="question" key={step}>
            {ask ? titles[step] : <>Living at <em>{selected?.name}</em></>}
          </h1>
          <div className="control-row">
            <div className="slot slot-left">
              {step !== 'where' && <button type="button" className="round-button" onClick={back} aria-label="Back">←</button>}
            </div>
            <div className="control">{control}</div>
            <div className="slot slot-right">{action}</div>
          </div>
        </header>

        <section className="map-frame" aria-label="Map">
          <AthensMap
            listings={mapListings} selectedId={selectedId} hintId={step === 'pick' ? hintId : null}
            faded={step === 'result'} onSelect={selectListing}
            destinations={destinations} placing={placing}
            onPlace={coordinates => pinStop(placing, coordinates)}
            onMove={(kind, coordinates) => pinStop(kind, coordinates, false)}
            routes={routeLines} camera={camera} padding={padding} onUserMove={() => setDrift(false)} reveal={reveal}
          />
          {step === 'result' && result && (
            <div className="map-panel">
              <Stats result={result} trips={trips} mode={activeMode} period={period} comparison={comparison} />
            </div>
          )}
          {step === 'result' && listings.length > 1 && (
            <p className="map-hint">Tap another dot to compare. Zoom out to see them all.</p>
          )}
        </section>

        {ask && <p className="map-note" aria-live="polite">{note}</p>}
      </div>

      {ask && (
        <footer className="foot">
          <span>
            <button type="button" className="wordmark-text" onClick={startOver}><i className="mark" aria-hidden="true" />LeaseFinder</button>
            <a className="foot-link" href="#how">How it works</a>
          </span>
          <span>The best lease simulator Athens has to offer.</span>
        </footer>
      )}

      {step === 'pick' && (
        <Filters
          filters={filters} onChange={changeFilters} shown={listings.length} total={allListings.length}
          open={bandOpen} onToggle={() => setBandOpen(!bandOpen)}
        />
      )}
      {step === 'result' && result && (
        <Parameters
          result={result} period={period} open={bandOpen} onToggle={() => setBandOpen(!bandOpen)}
          assumptions={assumptions} onAssumptions={setAssumptions}
          mode={activeMode} onMode={setMode} hasTrips={destinations.length > 0}
          destinations={destinations} onDays={(kind, days) => setStops({ ...stops, [kind]: { ...stops[kind], days } })}
        />
      )}
    </main>
  );
}

function matches(listing, filters) {
  return (filters.maxRent === '' || listing.rent <= filters.maxRent) &&
    (!filters.beds || (listing.beds ?? 0) >= filters.beds) &&
    (filters.type === 'all' || listing.type === filters.type);
}
