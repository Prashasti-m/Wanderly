import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { ArrowLeft, ArrowRight, MapPin, Pause, Play } from 'lucide-react';
import EmptyState from '../../components/EmptyState';
import SectionHead from '../../components/SectionHead';
import SmartImage from '../../components/SmartImage';
import Button from '../../components/Button';
import { prefersStill } from '../../hooks/useScene';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { distanceKm, getTripMapLocations } from './tripMapLocations';

const TOUR_STEP = 3400;
const samePlace = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

const pin = (label, type, active) => L.divIcon({
  className: 'wanderly-pin',
  html: `<span class="map-pin" data-type="${type}" data-active="${active}">${label}</span>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

/** The whole trip on one map, with its stops as a strip of photographs along the bottom. */
export default function TripMapTab({ trip }) {
  const holder = useRef(null);
  const map = useRef(null);
  const layers = useRef([]);
  const markers = useRef({});
  const strip = useRef(null);
  const [view, setView] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [touring, setTouring] = useState(false);
  const [tileError, setTileError] = useState(false);
  const mapData = useMemo(() => getTripMapLocations(trip), [trip]);
  const { locations } = mapData;

  const views = useMemo(() => {
    const days = [...new Set(locations.filter((stop) => stop.day).map((stop) => stop.day))];
    const ideas = locations.some((stop) => stop.type === 'voting');
    return [
      { id: 'all', label: 'Whole trip' },
      ...days.map((day) => ({ id: `day-${day}`, label: `Day ${day}`, day })),
      ...(ideas ? [{ id: 'voting', label: 'Ideas' }] : []),
    ];
  }, [locations]);
  const day = views.find((item) => item.id === view)?.day;

  const stops = useMemo(() => locations.filter((stop) => {
    if (view === 'all') return true;
    return view === 'voting' ? stop.type === 'voting' : stop.day === day;
  }), [locations, view, day]);
  const current = stops.findIndex((stop) => stop.id === selectedId);

  const choose = useCallback((stop) => {
    setSelectedId(stop.id);
    const target = map.current;
    if (!target) return;
    const zoom = Math.max(13, target.getZoom());
    if (prefersStill()) target.setView(stop.coords, zoom, { animate: false });
    else target.flyTo(stop.coords, zoom, { duration: 1.1 });
  }, []);

  useEffect(() => {
    if (!holder.current) return undefined;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    // The wheel and one-finger swipes belong to the page until the map has been clicked.
    const next = L.map(holder.current, { center: mapData.center, zoom: mapData.zoom, scrollWheelZoom: false, dragging: !touch, zoomControl: false });
    L.control.zoom({ position: 'topright' }).addTo(next);
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 18 });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    tiles.addTo(next);
    next.on('click', () => next.scrollWheelZoom.enable());
    next.on('mouseout', () => next.scrollWheelZoom.disable());
    map.current = next;
    const observer = new ResizeObserver(() => next.invalidateSize());
    observer.observe(holder.current);
    return () => {
      observer.disconnect();
      next.remove();
      map.current = null;
    };
    // The view is moved by the effect below; the map itself is only made once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const target = map.current;
    if (!target) return;
    layers.current.forEach((layer) => target.removeLayer(layer));
    layers.current = [];
    markers.current = {};

    const cluster = new MarkerClusterGroup({ showCoverageOnHover: false, spiderfyOnMaxZoom: true, maxClusterRadius: 34 });
    stops.forEach((stop, index) => {
      const marker = L.marker(stop.coords, { icon: pin(index + 1, stop.type, false), title: stop.name, alt: stop.name });
      marker.on('click', () => {
        setTouring(false);
        choose(stop);
      });
      markers.current[stop.id] = { marker, index, type: stop.type };
      cluster.addLayer(marker);
    });
    target.addLayer(cluster);
    layers.current.push(cluster);

    // One line per day, so the way from the last stop of a day to the next morning is not drawn as a route.
    [...new Set(stops.map((stop) => stop.day).filter(Boolean))].forEach((number) => {
      const line = stops.filter((stop) => stop.day === number).map((stop) => stop.coords);
      if (line.length > 1) layers.current.push(L.polyline(line, { color: '#3072B5', weight: 4, opacity: 0.85, lineJoin: 'round' }).addTo(target));
    });

    const bounds = stops.map((stop) => stop.coords);
    if (bounds.length > 1) target.fitBounds(bounds, { paddingTopLeft: [50, 90], paddingBottomRight: [60, 190], maxZoom: 13, animate: false });
    else if (bounds.length) target.setView(bounds[0], 13, { animate: false });
    else target.setView(mapData.center, mapData.zoom, { animate: false });
  }, [stops, mapData, choose]);

  // Mark the chosen stop on the map and bring its photograph into the strip.
  useEffect(() => {
    Object.entries(markers.current).forEach(([id, { marker, index, type }]) => {
      marker.setIcon(pin(index + 1, type, id === String(selectedId)));
      marker.setZIndexOffset(id === String(selectedId) ? 1000 : 0);
    });
    const card = strip.current?.querySelector('[aria-pressed="true"]');
    if (card) {
      const box = strip.current;
      box.scrollTo({ left: card.offsetLeft - (box.clientWidth - card.offsetWidth) / 2, behavior: prefersStill() ? 'auto' : 'smooth' });
    }
  }, [selectedId, stops]);

  useEffect(() => {
    if (!touring) return undefined;
    if (current >= stops.length - 1) {
      setTouring(false);
      return undefined;
    }
    const timer = window.setTimeout(() => choose(stops[current + 1]), current < 0 ? 0 : TOUR_STEP);
    return () => window.clearTimeout(timer);
  }, [touring, current, stops, choose]);

  const step = (by) => {
    setTouring(false);
    choose(stops[(Math.max(current, by > 0 ? -1 : 0) + by + stops.length) % stops.length]);
  };
  const startTour = () => {
    if (touring) return setTouring(false);
    if (current < 0 || current >= stops.length - 1) choose(stops[0]);
    return setTouring(true);
  };

  if (!locations.length) {
    return (
      <EmptyState
        icon={MapPin}
        title="Nothing to pin yet"
        description="Stops appear here once the plan has places with a known location."
      />
    );
  }

  const length = stops.reduce((sum, stop, index) => {
    const before = stops[index - 1];
    return before && before.day === stop.day && !samePlace(before.coords, stop.coords) ? sum + distanceKm(before.coords, stop.coords) : sum;
  }, 0);

  return (
    <section>
      <SectionHead title="Every stop, on one map" description="Pick a day, press a photograph, or let it fly you through the route.">
        {stops.length > 1 && (
          <Button onClick={startTour} iconLeft={touring ? <Pause className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />}>
            {touring ? 'Stop here' : 'Fly the route'}
          </Button>
        )}
      </SectionHead>

      {mapData.fallbackMode === 'stale_itinerary_cluster' && (
        <p role="status" className="mt-5 rounded-2xl bg-amber-50 px-5 py-4 text-[15px] text-amber-950">
          These are the stops of the saved plan. Regenerate it to match {trip.destination}.
        </p>
      )}
      {tileError && (
        <p role="status" className="mt-5 rounded-2xl bg-amber-50 px-5 py-4 text-[15px] text-amber-950">
          The background of the map did not load. The stops and routes are still right.
        </p>
      )}

      <div className="relative isolate mt-6 overflow-hidden rounded-3xl bg-pale shadow-float">
        <div ref={holder} role="region" aria-label={`Map of ${trip.destination}`} className="z-0 h-[38rem] w-full lg:h-[min(46rem,80vh)]" />

        <div role="group" aria-label="What to show" className="no-scrollbar absolute left-0 right-16 top-0 z-10 flex gap-2 overflow-x-auto p-3 sm:p-4">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={view === item.id}
              onClick={() => {
                setTouring(false);
                setSelectedId(null);
                setView(item.id);
              }}
              className={`tap tnum min-h-11 shrink-0 rounded px-4 text-[15px] font-semibold shadow-card ${view === item.id ? 'bg-navy text-white' : 'bg-white text-ink hover:bg-pale'}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10">
          <div className="flex items-end justify-between gap-3 px-3 sm:px-4">
            <p className="tnum rounded bg-white px-3.5 py-2 text-[15px] font-medium shadow-card">
              {stops.length} {stops.length === 1 ? 'stop' : 'stops'}{length >= 1 ? `, about ${Math.round(length)} km` : ''}
            </p>
            {stops.length > 1 && (
              <span className="pointer-events-auto flex gap-2">
                <button type="button" aria-label="Previous stop" onClick={() => step(-1)} className="tap flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-card hover:bg-pale"><ArrowLeft className="h-5 w-5" /></button>
                <button type="button" aria-label="Next stop" onClick={() => step(1)} className="tap flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-card hover:bg-pale"><ArrowRight className="h-5 w-5" /></button>
              </span>
            )}
          </div>
          <div ref={strip} className="no-scrollbar pointer-events-auto relative mt-3 flex gap-3 overflow-x-auto px-3 pb-3 sm:px-4">
            {stops.map((stop, index) => {
              const active = stop.id === selectedId;
              return (
                <button
                  key={stop.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTouring(false);
                    choose(stop);
                  }}
                  className={`tap group flex w-[17rem] shrink-0 items-center gap-3.5 rounded-2xl p-2.5 text-left shadow-float ${active ? 'bg-navy text-white' : 'bg-white hover:bg-pale'}`}
                >
                  <span className="relative h-[4.75rem] w-[4.75rem] shrink-0 overflow-hidden rounded-xl bg-pale">
                    {stop.image
                      ? <SmartImage src={stop.image} alt="" className="photo-zoom h-full w-full object-cover" />
                      : <MapPin className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 text-action" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-base font-bold leading-tight tracking-[-0.015em]">{index + 1}. {stop.name}</span>
                    <span className={`tnum mt-1 block truncate text-[15px] ${active ? 'text-pale' : 'text-muted'}`}>
                      {[stop.day ? `Day ${stop.day}` : 'Idea', stop.time, stop.cost > 0 && formatCurrency(stop.cost)].filter(Boolean).join(', ')}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {day && <p className="tnum mt-4 text-[15px] text-muted">{formatDate(stops[0]?.date)}. Distances are measured in a straight line between stops.</p>}
    </section>
  );
}
