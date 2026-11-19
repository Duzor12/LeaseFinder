import React from 'react';
import { duration, modes, money, WEEKS_PER_MONTH } from './simulation.js';

export function Segmented({ label, options, value, onChange, className = '' }) {
  return (
    <div className={`segmented ${className}`} role="radiogroup" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
        >
          <span>{option.label}</span>
          {option.detail && <small>{option.detail}</small>}
        </button>
      ))}
    </div>
  );
}

export const shapes = { work: '■', class: '▲' };

// One line of facts under the map once a place is picked.
export function ListingFacts({ listing }) {
  const facts = [
    listing.beds == null ? null : listing.beds === 0 ? 'Studio' : `${listing.beds} bd`,
    listing.baths == null ? null : `${listing.baths} ba`,
    listing.sqft ? `${listing.sqft.toLocaleString('en-US')} sq ft` : null,
    listing.propertyType,
    listing.type === 'sublease' ? 'Sublease' : 'Lease',
    listing.term,
    listing.approximate ? 'approximate spot' : null,
  ].filter(Boolean);
  return (
    <>
      <strong>{money(listing.rent)}</strong> {listing.basis === 'room' ? 'a month per room' : 'a month'}
      {' · '}{facts.join(' · ')}{' · '}
      {listing.url
        ? <a href={listing.url} target="_blank" rel="noreferrer">{listing.source} ↗</a>
        : listing.source}
    </>
  );
}

export function TripLines({ trips, mode }) {
  return (
    <ul className="trips">
      {trips.map(trip => (
        <li key={trip.kind} className={trip.loading ? 'is-loading' : ''}>
          <span className={`shape shape-${trip.kind}`} aria-hidden="true">{shapes[trip.kind]}</span>
          <span>
            <strong>{trip.loading ? '…' : `${Math.round(trip.minutes)} min`}</strong> each way to {trip.kind === 'work' ? 'work' : 'class'}
            <small>{trip.name} · {trip.miles.toFixed(1)} mi {modes[mode].verb}{trip.estimated && !trip.loading ? ' · estimated' : ''}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Stats({ result, trips, mode, period, comparison }) {
  const perPeriod = period === 'week' ? 1 / WEEKS_PER_MONTH : 1;
  const minutes = period === 'week' ? result.weeklyMinutes : result.weeklyMinutes * WEEKS_PER_MONTH;
  const word = period === 'week' ? 'a week' : 'a month';

  return (
    <section className="stats" aria-live="polite">
      <p className="stat">
        <strong>{money(result.monthly * perPeriod)}</strong>
        <span>{word}, all in</span>
      </p>
      {trips.length > 0 ? (
        <>
          <p className="stat stat-small">
            <strong>{duration(minutes)}</strong>
            <span>{word} getting around · about {duration(result.dailyMinutes)} on a busy day</span>
          </p>
          <TripLines trips={trips} mode={mode} />
        </>
      ) : (
        <p className="stat-note">No commute counted. You skipped work and class.</p>
      )}
      {result.remaining !== null && (
        <p className={`stat-note ${result.remaining < 0 ? 'is-over' : ''}`}>
          {result.remaining < 0
            ? `${money(-result.remaining * perPeriod)} over your budget`
            : `${money(result.remaining * perPeriod)} left from your budget`}
        </p>
      )}
      {comparison && (
        <p className="stat-compare">
          Compared with {comparison.name}<br />
          <strong>{signed(comparison.money * perPeriod, money)}</strong> {word} ·{' '}
          <strong>{signed(comparison.minutes * (period === 'week' ? 1 : WEEKS_PER_MONTH), duration)}</strong> on the road
        </p>
      )}
    </section>
  );
}

function signed(value, format) {
  if (Math.round(value) === 0) return 'same';
  return `${value > 0 ? '+' : '−'}${format(Math.abs(value))}`;
}

// The vermilion band. It sits in the page flow, so opening it moves the layout instead of covering the map.
function Band({ label, open, onToggle, bar, children }) {
  return (
    <section className={`band${open ? ' is-open' : ''}`} aria-label={label}>
      <button type="button" className="band-bar" aria-expanded={open} onClick={onToggle}>
        {bar}
        <span className="band-chevron" aria-hidden="true" />
        <span className="sr-only">{open ? 'Collapse' : 'Expand'}</span>
      </button>
      <div className="band-body" {...(open ? {} : { inert: '' })}>
        <div className="band-inner">
          <div className="band-content">{children}</div>
        </div>
      </div>
    </section>
  );
}

const rentSteps = { min: 500, max: 3000, step: 50 };
const bedLabels = ['Any size', '1+ bedrooms', '2+ bedrooms', '3+ bedrooms'];
const offerLabels = { all: 'All offers', lease: 'Leases', sublease: 'Subleases' };

export function Filters({ filters, onChange, shown, total, open, onToggle }) {
  const rent = filters.maxRent === '' ? rentSteps.max : filters.maxRent;
  return (
    <Band
      label="Filters" open={open} onToggle={onToggle}
      bar={(
        <>
          <span className="band-title">Filters</span>
          <span className="band-summary">
            {filters.maxRent === '' ? 'Any rent' : `Up to ${money(filters.maxRent)}`} · {bedLabels[filters.beds]} · {offerLabels[filters.type]}
          </span>
          <span className="band-count">{shown === total ? `${total} places` : `${shown} of ${total} places`}</span>
        </>
      )}
    >
      <label className="field field-range">
        <span>Up to <strong>{filters.maxRent === '' ? 'any rent' : money(filters.maxRent)}</strong></span>
        <input
          type="range" min={rentSteps.min} max={rentSteps.max} step={rentSteps.step} value={rent}
          aria-label="Maximum monthly rent"
          onChange={event => {
            const value = Number(event.target.value);
            onChange({ ...filters, maxRent: value >= rentSteps.max ? '' : value });
          }}
        />
      </label>
      <div className="field">
        <span>Bedrooms</span>
        <Segmented
          label="Bedrooms" value={filters.beds} onChange={beds => onChange({ ...filters, beds })}
          options={[{ value: 0, label: 'Any' }, { value: 1, label: '1+' }, { value: 2, label: '2+' }, { value: 3, label: '3+' }]}
        />
      </div>
      <div className="field">
        <span>Offer</span>
        <Segmented
          label="Offer type" value={filters.type} onChange={type => onChange({ ...filters, type })}
          options={[{ value: 'all', label: 'All' }, { value: 'lease', label: 'Lease' }, { value: 'sublease', label: 'Sublease' }]}
        />
      </div>
    </Band>
  );
}

export function Parameters({
  result, period, open, onToggle, assumptions, onAssumptions, mode, onMode, destinations, onDays, hasTrips,
}) {
  const scale = period === 'week' ? 1 / WEEKS_PER_MONTH : 1;
  const set = (key, value) => onAssumptions({ ...assumptions, [key]: value });

  return (
    <Band
      label="Parameters" open={open} onToggle={onToggle}
      bar={(
        <>
          <span className="band-title">Parameters</span>
          <span className="equation">
            {result.lines.map((line, index) => (
              <span key={line.key}>
                {index > 0 && <i aria-hidden="true">+</i>}
                <small>{line.label}</small> {money(line.monthly * scale)}
              </span>
            ))}
            <span className="equation-total"><i aria-hidden="true">=</i> {money(result.monthly * scale)}</span>
          </span>
        </>
      )}
    >
      <div className="band-grid">
        <Money label="Food" suffix="/ month" value={assumptions.food} onChange={value => set('food', value)} />
        <Money label="Utilities" suffix="/ month" value={assumptions.utilities} onChange={value => set('utilities', value)} />
        <Money label="Everything else" suffix="/ month" value={assumptions.misc} onChange={value => set('misc', value)} />
        <Money label="Monthly budget" suffix="optional" value={assumptions.budget} optional onChange={value => set('budget', value)} />
        {hasTrips && (
          <div className="field">
            <span>Getting around</span>
            <Segmented
              label="Getting around" value={mode} onChange={onMode}
              options={Object.entries(modes).map(([value, { label }]) => ({ value, label }))}
            />
          </div>
        )}
        {destinations.map(destination => (
          <label key={destination.kind} className="field">
            <span>{destination.kind === 'work' ? 'Work' : 'Class'} days a week</span>
            <input
              type="number" min="0" max="7" step="1" value={destination.days}
              onChange={event => onDays(destination.kind, clamp(Math.round(Number(event.target.value)), 0, 7))}
            />
          </label>
        ))}
        {hasTrips && mode === 'car' && (
          <>
            <Money label="Driving cost" suffix="/ mile" step="0.01" value={assumptions.costPerMile} onChange={value => set('costPerMile', value)} />
            <Money label="Parking" suffix="/ month" value={assumptions.parking} onChange={value => set('parking', value)} />
          </>
        )}
        <p className="band-note">
          Routes and times come from OpenStreetMap road data, without traffic or waiting.
          Each day you go in counts as a round trip. A month is 52 ÷ 12 weeks.
          {mode === 'car' ? ' Driving cost covers fuel and wear.' : ' Walking and cycling cost nothing here.'}
        </p>
      </div>
    </Band>
  );
}

function Money({ label, suffix, value, onChange, optional, step = '1' }) {
  return (
    <label className="field">
      <span>{label} <small>{suffix}</small></span>
      <span className="money-input">
        <i aria-hidden="true">$</i>
        <input
          type="number" min="0" step={step} value={value} placeholder={optional ? 'Optional' : undefined}
          onChange={event => {
            const raw = event.target.value;
            onChange(raw === '' ? (optional ? '' : 0) : Math.max(0, Number(raw)));
          }}
        />
      </span>
    </label>
  );
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
