import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { athensBounds, athensCenter } from './athens.js';
import { emptyCollection, lineCollection, mapStyle } from './mapStyle.js';
import { money } from './simulation.js';

const destinationLabels = { work: 'Work', class: 'Class' };

/**
 * listings     places to show as pins (the selected one is drawn large)
 * hintId       a listing to lift slightly, e.g. the one the pill is suggesting
 * destinations [{ kind: 'work' | 'class', name, coordinates }], draggable
 * placing      'work' | 'class' | null, a click on the map places that pin
 * routes       [{ kind, coordinates }] road geometry
 * camera       { id, points | center, zoom, duration }; a new id moves the camera
 * onUserMove   called when the person drags or zooms the map themselves
 */
export default function AthensMap({
  listings, selectedId, hintId, faded, onSelect, destinations, placing, onPlace, onMove,
  routes, camera, padding, onUserMove,
}) {
  const container = useRef(null);
  const map = useRef(null);
  const listingMarkers = useRef(new Map());
  const destinationMarkers = useRef(new Map());
  const callbacks = useRef({});
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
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

  // Listing pins: kept between renders so size changes animate.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const markers = listingMarkers.current;
    const visible = new Set(listings.map(listing => listing.id));

    for (const [id, marker] of markers) {
      if (!visible.has(id)) {
        marker.remove();
        markers.delete(id);
      }
    }

    for (const listing of listings) {
      let marker = markers.get(listing.id);
      if (!marker) {
        const element = document.createElement('button');
        element.type = 'button';
        element.innerHTML = '<span class="pin-dot"></span><span class="pin-label"><strong></strong><span></span></span>';
        element.addEventListener('click', event => {
          event.stopPropagation();
          callbacks.current.onSelect?.(marker.listing);
        });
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
  }, [listings, selectedId, hintId, faded]);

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
