import React, { useEffect, useMemo, useState } from 'react';
import { boxes, conductor, connectors } from './systemMap.js';
import { findSymbol, unmapped } from './source.js';
import { getListings } from '../listings.js';
import { getRoute } from '../geo.js';
import { suggestedPlaces } from '../athens.js';
import { defaultAssumptions, defaultDays, estimateTrip, simulate } from '../simulation.js';
import './how.css';

const parts = Object.fromEntries([conductor, ...boxes, ...connectors].map(part => [part.id, part]));

/** #how: the app's parts, what crosses between them, and the real code behind each. */
export default function HowItWorks() {
  const [focus, setFocus] = useState('data');
  const examples = useLiveExamples();
  const part = parts[focus];

  return (
    <main className="how">
      <header className="how-head">
        <a className="how-back" href="#"><i className="mark" aria-hidden="true" />LeaseFinder</a>
        <h1>How it works</h1>
        <p>
          Three boxes, joined by three hand-offs. Any box can be rebuilt on its own, as long as what it
          hands on keeps its shape. This page reads the code itself, so what you see here is what runs.
        </p>
      </header>

      <section className="how-diagram" aria-label="The parts of LeaseFinder">
        <Part part={conductor} focus={focus} onFocus={setFocus} />
        <div className="how-stems" aria-hidden="true"><i /><i /><i /></div>
        <div className="how-row">
          {boxes.map((box, index) => (
            <React.Fragment key={box.id}>
              <Part part={box} focus={focus} onFocus={setFocus} />
              <Handoff connector={connectors[index]} focus={focus} onFocus={setFocus} />
            </React.Fragment>
          ))}
          <div className="how-you"><i className="mark" aria-hidden="true" />You</div>
        </div>
      </section>

      <section className="how-detail" key={focus} aria-live="polite">
        {part.fields
          ? <ConnectorDetail connector={part} example={examples?.[part.id]} onFocus={setFocus} />
          : <PartDetail part={part} onFocus={setFocus} />}
      </section>

      <Unmapped />
    </main>
  );
}

function Part({ part, focus, onFocus }) {
  const files = new Set(part.entries.map(entry => entry.file));
  const services = [...new Set(part.entries.map(entry => entry.calls).filter(Boolean))];
  return (
    <button
      type="button" aria-pressed={focus === part.id} onClick={() => onFocus(part.id)}
      className={`how-part how-part-${part.number ? 'box' : 'conductor'}${focus === part.id ? ' is-focus' : ''}`}
    >
      <span className="how-part-title">
        {part.number && <span className="how-number">{part.number}</span>}
        {part.title}
      </span>
      <span className="how-part-summary">{part.summary}</span>
      <span className="how-part-meta">
        {files.size} {files.size === 1 ? 'file' : 'files'} · {part.entries.length} parts
        {services.length > 0 && <> · talks to {services.join(', ')}</>}
      </span>
    </button>
  );
}

function Handoff({ connector, focus, onFocus }) {
  return (
    <button
      type="button" aria-pressed={focus === connector.id} onClick={() => onFocus(connector.id)}
      className={`how-handoff${focus === connector.id ? ' is-focus' : ''}`}
    >
      <span className="how-handoff-label">{connector.title}</span>
    </button>
  );
}

function Chip({ id, onFocus }) {
  const part = parts[id];
  if (!part) return <span className="how-chip is-you">you</span>;
  return (
    <button type="button" className={`how-chip${part.fields ? ' is-shape' : ''}`} onClick={() => onFocus(id)}>
      {part.number && <span className="how-number">{part.number}</span>}{part.title}
    </button>
  );
}

function PartDetail({ part, onFocus }) {
  const takes = connectors.find(connector => connector.to === part.id);
  const gives = connectors.find(connector => connector.from === part.id);
  const byFile = [...new Set(part.entries.map(entry => entry.file))]
    .map(file => [file, part.entries.filter(entry => entry.file === file)]);

  return (
    <>
      <div className="how-detail-head">
        <h2>{part.number && <span className="how-number">{part.number}</span>}{part.title}</h2>
        <p>{part.summary}</p>
        {(takes || gives) && (
          <p className="how-flow">
            {takes && <>Takes in <Chip id={takes.id} onFocus={onFocus} /></>}
            {takes && gives && <span className="how-flow-gap" />}
            {gives && <>Hands on <Chip id={gives.id} onFocus={onFocus} /></>}
          </p>
        )}
        {part.grown && (
          <ol className="how-grown" aria-label="How this box has grown">
            {part.grown.map((version, index) => <li key={version}><b>v{index + 1}</b>{version}</li>)}
          </ol>
        )}
      </div>
      {byFile.map(([file, entries]) => (
        <div className="how-file" key={file}>
          <h3>{file}</h3>
          <ul>{entries.map(entry => <Entry key={entry.name} entry={entry} />)}</ul>
        </div>
      ))}
    </>
  );
}

function Entry({ entry }) {
  const [open, setOpen] = useState(false);
  const found = useMemo(() => findSymbol(entry.file, entry.name), [entry]);
  return (
    <li className={`how-entry${open ? ' is-open' : ''}`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} disabled={!found}>
        <code>{entry.name}</code>
        <span className="how-does">{entry.does}</span>
        {entry.calls && <span className="how-calls">{entry.calls}</span>}
        <span className={found ? 'how-line' : 'how-line is-missing'}>{found ? `line ${found.line}` : 'missing from the code'}</span>
      </button>
      {open && found && (
        <pre className="how-source">
          {found.lines.map((text, index) => <span key={index}><b>{found.start + index}</b>{text}{'\n'}</span>)}
        </pre>
      )}
    </li>
  );
}

function ConnectorDetail({ connector, example, onFocus }) {
  return (
    <>
      <div className="how-detail-head">
        <h2><span className="how-shape-mark" aria-hidden="true" />{connector.title}</h2>
        <p>{connector.summary}</p>
        <p className="how-flow">From <Chip id={connector.from} onFocus={onFocus} /><span className="how-flow-gap" />to <Chip id={connector.to} onFocus={onFocus} /></p>
      </div>
      <div className="how-shape">
        <table>
          <caption>The shape</caption>
          <tbody>
            {connector.fields.map(([name, type, note]) => (
              <tr key={name}><th scope="row"><code>{name}</code></th><td><code>{type}</code></td><td>{note}</td></tr>
            ))}
          </tbody>
        </table>
        <figure>
          <figcaption>A real one, made just now by the app’s own functions</figcaption>
          <pre className="how-source how-example">{example ? show(example) : 'Making one…'}</pre>
        </figure>
      </div>
    </>
  );
}

function Unmapped() {
  const rest = useMemo(() => unmapped([conductor, ...boxes].flatMap(part => part.entries)), []);
  if (!rest.length) return null;
  return (
    <footer className="how-foot">
      <h3>Smaller helpers, not on the map</h3>
      <p>
        {rest.map(({ file, name }) => <span key={`${file}#${name}`}><code>{name}</code> {file}</span>)}
      </p>
    </footer>
  );
}

// One real Listing, Choice and Result: a random listing, a trip to the Main Library, default costs.
function useLiveExamples() {
  const [examples, setExamples] = useState(null);
  useEffect(() => {
    let live = true;
    getListings().then(async ({ listings }) => {
      const complete = listings.filter(listing => listing.sqft);
      const listing = complete[Math.floor(Math.random() * complete.length)] ?? listings[0];
      const library = suggestedPlaces.find(place => place.name === 'Main Library') ?? suggestedPlaces[0];
      const route = await getRoute('car', listing.coordinates, library.coordinates)
        .catch(() => estimateTrip('car', listing.coordinates, library.coordinates));
      const trip = { kind: 'class', name: library.name, coordinates: library.coordinates, days: defaultDays.class, ...route };
      const choice = { listing, trips: [trip], mode: 'car', assumptions: defaultAssumptions };
      if (live) {
        setExamples({
          listing,
          choice: { ...choice, listing: { [SHORT]: `the Listing at ${listing.name}` } },
          result: simulate(choice),
        });
      }
    });
    return () => { live = false; };
  }, []);
  return examples;
}

const SHORT = Symbol('short');

// Prints a value like source code, trimming long arrays so it stays readable.
function show(value, depth = 0, key = '') {
  const pad = '  '.repeat(depth + 1);
  const end = '  '.repeat(depth);
  if (value == null || typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    return String(Number.isInteger(value) ? value : +value.toFixed(key === 'coordinates' ? 5 : 2));
  }
  if (typeof value === 'string') return JSON.stringify(value.length > 52 ? `${value.slice(0, 51)}…` : value);
  if (value[SHORT]) return `‹${value[SHORT]}›`;
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    if (value.length <= 2 && value.every(item => typeof item === 'number')) {
      return `[${value.map(item => show(item, 0, 'coordinates')).join(', ')}]`;
    }
    if (value.every(Array.isArray)) return `[ ${value.length} points along the road ]`;
    const items = value.slice(0, 6).map(item => pad + show(item, depth + 1));
    if (value.length > 6) items.push(`${pad}… ${value.length - 6} more`);
    return `[\n${items.join(',\n')}\n${end}]`;
  }
  const keys = Object.keys(value);
  return `{\n${keys.map(name => `${pad}${name}: ${show(value[name], depth + 1, name)}`).join(',\n')}\n${end}}`;
}
