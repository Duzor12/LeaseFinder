import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { athensBounds, athensCenter } from './athens.js';
import { emptyCollection, lineCollection, mapStyle } from './mapStyle.js';
import { money } from './simulation.js';

const destinationLabels = { work: 'Work', class: 'Class' };

// The reveal: listings appear in a ripple from the chosen place, nearest first.
const RIPPLE = 1.1; // seconds for the ripple to reach the farthest listing
const POP = 0.4; // seconds each circle takes to grow in
const clusterRadius = ['step', ['get', 'point_count'], 14, 10, 17, 40, 21, 120, 25];

// Paint for the cluster layers at `t` seconds into the reveal.
function paintClusters(instance, t, faded) {
  const shown = ['min', 1, ['max', 0, ['/', ['-', t, ['get', 'delay']], POP]]];
  const opacity = ['*', faded ? 0.55 : 1, shown];
  const grow = ['interpolate', ['linear'], shown, 0, 0, 0.6, 1.15, 1, 1];
  instance.setPaintProperty('clusters', 'circle-opacity', opacity);
  instance.setPaintProperty('clusters', 'circle-stroke-opacity', opacity);
  instance.setPaintProperty('clusters', 'circle-radius', ['*', clusterRadius, grow]);
  instance.setPaintProperty('cluster-count', 'text-opacity', opacity);
}

/**
 * listings     rentals to show; nearby ones group into counted clusters until zoomed in
 *              (the selected one is always its own large pin)
 * hintId       a listing to lift slightly, e.g. the one the pill is suggesting
 * destinations [{ kind: 'work' | 'class', name, coordinates }], draggable
 * placing      'work' | 'class' | null, a click on the map places that pin
 * routes       [{ kind, coordinates }] road geometry
 * camera       { id, points | center, zoom, duration } moves the camera; { id, stop: true } halts it
 * onUserMove   called when the person drags or zooms the map themselves
 * reveal       { id, from: [lon, lat] }; a new id makes the listings ripple in from `from`
 */
export default function AthensMap({
  listings, selectedId, hintId, faded, onSelect, destinations, placing, onPlace, onMove,
  routes, camera, padding, onUserMove, reveal,
}) {
  const container = useRef(null);
  const map = useRef(null);
  const listingMarkers = useRef(new Map());
  const destinationMarkers = useRef(new Map());
  const callbacks = useRef({});
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // Listings not currently folded into a cluster. Only these get HTML pins.
  const [loose, setLoose] = useState(() => new Set());
  // When the current reveal started, where from, and how far away the farthest listing is.
  const ripple = useRef({ start: -Infinity, from: null, reach: 1 });
  const fadedRef = useRef(faded);
  fadedRef.current = faded;
  callbacks.current = { onSelect, onPlace, onMove, onUserMove };

  useEffect(() => {
    let instance;
    try {
      instance = new maplibregl.Map({
        container: container.current,
        style: mapStyle,
        center: athensCenter,
        zoom: 12.2,
        minZoom: 10.5,
        maxZoom: 17.5,
        maxBounds: [[athensBounds[0][0] - 0.1, athensBounds[0][1] - 0.08], [athensBounds[1][0] + 0.1, athensBounds[1][1] + 0.08]],
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
        fadeDuration: 150,
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = instance;
    instance.touchZoomRotate.disableRotation();
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    instance.once('load', () => {
      // Start the credits folded into their ⓘ button so they don't sit on top of labels.
      instance.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      setReady(true);
    });
    const updateLoose = () => {
      if (!instance.getSource('listings') || !instance.isSourceLoaded('listings')) return;
      const ids = new Set(instance.querySourceFeatures('listings')
        .filter(feature => !feature.properties.cluster)
        .map(feature => feature.properties.id));
      setLoose(current => (current.size === ids.size && [...ids].every(id => current.has(id)) ? current : ids));
    };
    let pending = false;
    const updateSoon = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; updateLoose(); });
    };
    instance.on('move', updateSoon);
    instance.on('moveend', updateLoose);
    instance.on('sourcedata', event => { if (event.sourceId === 'listings' && event.isSourceLoaded) updateSoon(); });

    // Tapping a cluster zooms to where it splits apart.
    instance.on('click', 'clusters', async event => {
      const feature = event.features?.[0];
      if (!feature) return;
      callbacks.current.onUserMove?.();
      const zoom = await instance.getSource('listings').getClusterExpansionZoom(feature.properties.cluster_id);
      instance.easeTo({ center: feature.geometry.coordinates, zoom: Math.min(zoom + 0.3, 17), duration: 650 });
    });
    instance.on('mouseenter', 'clusters', () => { instance.getCanvas().style.cursor = 'pointer'; });
    instance.on('mouseleave', 'clusters', () => { instance.getCanvas().style.cursor = ''; });

    const userMoved = event => { if (event.originalEvent) callbacks.current.onUserMove?.(); };
    instance.on('dragstart', userMoved);
    instance.on('zoomstart', userMoved);

    // Redraw in the same frame as a size change, so growing or shrinking never flashes.
    const observer = new ResizeObserver(() => {
      instance.resize();
      try { instance.redraw(); } catch { /* style still loading */ }
    });
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      listingMarkers.current.clear();
      destinationMarkers.current.clear();
    };
  }, []);

  // Seconds after the reveal starts that a listing appears: nearer ones first.
  const delayOf = coordinates => {
    const { from, reach } = ripple.current;
    if (!from) return 0;
    const distance = Math.hypot(coordinates[0] - from[0], coordinates[1] - from[1]);
    return 0.1 + RIPPLE * Math.min(1, distance / reach) ** 0.8;
  };
  const elapsed = () => (performance.now() - ripple.current.start) / 1000;

  // Start a new ripple.
  useEffect(() => {
    if (!reveal?.from) return;
    const reach = Math.max(0.005, ...listings.map(({ coordinates: [x, y] }) =>
      Math.hypot(x - reveal.from[0], y - reveal.from[1])));
    ripple.current = { start: performance.now(), from: reveal.from, reach };
    // listings are read when the reveal starts, not followed afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.id]);

  useEffect(() => {
    if (!ready) return;
    map.current.getSource('listings').setData({
      type: 'FeatureCollection',
      features: listings.filter(listing => listing.id !== selectedId).map(listing => ({
        type: 'Feature',
        properties: { id: listing.id, delay: delayOf(listing.coordinates) },
        geometry: { type: 'Point', coordinates: listing.coordinates },
      })),
    });
    // delayOf reads the ripple ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, listings, selectedId, reveal?.id]);

  // Animate the clusters in, or just set their resting state.
  useEffect(() => {
    if (!ready) return;
    const instance = map.current;
    const end = RIPPLE + POP + 0.2;
    let frame;
    const tick = () => {
      const t = elapsed();
      paintClusters(instance, t < end ? t : 1e4, fadedRef.current);
      if (t < end) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
    // elapsed reads the ripple ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, faded, reveal?.id]);

  // HTML pins for loose listings, plus the selected and suggested ones.
  // Kept between renders so size changes animate.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const markers = listingMarkers.current;
    const pinned = listings.filter(listing => loose.has(listing.id) || listing.id === selectedId || listing.id === hintId);
    const visible = new Set(pinned.map(listing => listing.id));

    for (const [id, marker] of markers) {
      if (!visible.has(id)) {
        marker.remove();
        markers.delete(id);
      }
    }

    for (const listing of pinned) {
      let marker = markers.get(listing.id);
      if (!marker) {
        const element = document.createElement('button');
        element.type = 'button';
        element.innerHTML = '<span class="pin-dot"></span><span class="pin-label"><strong></strong><span></span></span>';
        element.addEventListener('click', event => {
          event.stopPropagation();
          callbacks.current.onSelect?.(marker.listing);
        });
        const wait = delayOf(listing.coordinates) - elapsed();
        if (wait > -POP) {
          element.classList.add('is-popping');
          element.style.setProperty('--pop-delay', `${Math.max(0, wait)}s`);
          element.addEventListener('animationend', () => element.classList.remove('is-popping'), { once: true });
        }
        marker = new maplibregl.Marker({ element }).setLngLat(listing.coordinates).addTo(instance);
        markers.set(listing.id, marker);
      }
      marker.listing = listing;
      marker.setLngLat(listing.coordinates);

      const element = marker.getElement();
      const selected = listing.id === selectedId;
      const hinted = !selected && listing.id === hintId;
      // classList, not className: MapLibre's own marker classes position the pin.
      element.classList.add('pin', 'pin-home');
      element.classList.toggle('is-selected', selected);
      element.classList.toggle('is-hinted', hinted);
      element.classList.toggle('is-faded', Boolean(faded) && !selected);
      element.style.zIndex = selected ? 3 : hinted ? 2 : 1;
      element.setAttribute('aria-pressed', String(selected));
      element.setAttribute('aria-label', `${listing.name}, ${money(listing.rent)} a month`);
      element.querySelector('strong').textContent = listing.name;
      element.querySelector('.pin-label > span').textContent = `${money(listing.rent)}${listing.basis === 'room' ? ' / room' : ''}`;
    }
  }, [listings, loose, selectedId, hintId, faded]);

  // Work and class pins.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const markers = destinationMarkers.current;
    const present = new Set(destinations.map(destination => destination.kind));

    for (const [kind, marker] of markers) {
      if (!present.has(kind)) {
        marker.remove();
        markers.delete(kind);
      }
    }

    for (const destination of destinations) {
      let marker = markers.get(destination.kind);
      if (!marker) {
        const element = document.createElement('div');
        element.className = `pin pin-${destination.kind}`;
        element.innerHTML = '<span class="pin-dot"></span><span class="pin-label"><strong></strong><span></span></span>';
        element.querySelector('strong').textContent = destinationLabels[destination.kind];
        element.title = 'Drag to move';
        marker = new maplibregl.Marker({ element, draggable: true }).setLngLat(destination.coordinates).addTo(instance);
        marker.on('dragend', () => {
          const { lng, lat } = marker.getLngLat();
          callbacks.current.onMove?.(destination.kind, [lng, lat]);
        });
        markers.set(destination.kind, marker);
      }
      marker.setLngLat(destination.coordinates);
      marker.getElement().querySelector('.pin-label > span').textContent = destination.name;
    }
  }, [destinations]);

  useEffect(() => {
    if (!ready || !placing) return;
    const instance = map.current;
    const handleClick = event => {
      if (event.originalEvent.target.closest?.('.pin')) return;
      callbacks.current.onPlace?.([event.lngLat.lng, event.lngLat.lat]);
    };
    instance.getCanvas().style.cursor = 'crosshair';
    instance.on('click', handleClick);
    return () => {
      instance.getCanvas().style.cursor = '';
      instance.off('click', handleClick);
    };
  }, [ready, placing]);

  useEffect(() => {
    if (!ready) return;
    map.current.getSource('routes').setData(routes.length ? lineCollection(routes) : emptyCollection());
  }, [ready, routes]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !camera) return;
    if (camera.stop) {
      instance.stop();
      return;
    }
    instance.resize();
    const edges = typeof padding === 'number' ? { top: padding, bottom: padding, left: padding, right: padding } : padding;
    const duration = camera.duration ?? 900;
    if (camera.points?.length > 1) {
      const bounds = camera.points.reduce(
        (box, point) => box.extend(point),
        new maplibregl.LngLatBounds(camera.points[0], camera.points[0]),
      );
      instance.fitBounds(bounds, { padding: edges, duration, essential: true, maxZoom: camera.maxZoom ?? 15 });
    } else {
      const center = camera.center ?? camera.points?.[0];
      // An offset, not padding: easeTo would keep padding on the map and later fits would add to it.
      const offset = [(edges.left - edges.right) / 2, (edges.top - edges.bottom) / 2];
      if (center) instance.easeTo({ center, offset, duration, essential: true, zoom: camera.zoom ?? instance.getZoom() });
    }
    // Only a new camera request moves the map; padding changes alone should not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  return (
    <>
      <div className="map" ref={container} aria-label="Map of Athens, Georgia" />
      {failed && <p className="map-error">The map could not start in this browser. Everything else still works.</p>}
    </>
  );
}
