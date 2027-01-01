import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronDown, ChevronUp, Maximize2, Navigation, Route } from 'lucide-react';
import { isValidCoordinatePair } from '../maps/tripMapLocations';

function buildGoogleMapsDirectionsUrl(stops) {
  if (!stops.length) return '';
  if (stops.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${stops[0].coords[0]},${stops[0].coords[1]}`;
  }
  const origin = `${stops[0].coords[0]},${stops[0].coords[1]}`;
  const destination = `${stops[stops.length - 1].coords[0]},${stops[stops.length - 1].coords[1]}`;
  const waypoints = stops
    .slice(1, -1)
    .map((s) => `${s.coords[0]},${s.coords[1]}`)
    .join('|');
  const params = new URLSearchParams({ api: '1', origin, destination });
  if (waypoints) params.set('waypoints', waypoints);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export default function DailyRouteMap({
  day,
  selectedActivityId = '',
  onSelectActivity,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [tileError, setTileError] = useState(false);

  const stops = useMemo(() => {
    return (day?.activities || [])
      .filter((act) => isValidCoordinatePair(act.coords))
      .map((act, idx) => ({
        id: act.id || `${day.day}-${idx}`,
        order: idx + 1,
        title: act.title || 'Itinerary stop',
        slot: act.slot || 'Activity',
        timeWindow: act.startTime && act.endTime ? `${act.startTime} – ${act.endTime}` : '',
        travelDistanceKm: Number(act.travelDistanceKm) || 0,
        travelTimeMinutes: Number(act.travelTimeMinutes) || 0,
        coords: [Number(act.coords[0]), Number(act.coords[1])],
      }));
  }, [day]);

  useEffect(() => {
    if (!mapContainerRef.current || stops.length === 0) return undefined;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center: stops[0].coords,
        zoom: 12,
        scrollWheelZoom: false,
        zoomControl: true,
      });

      const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      });
      tileLayer.on('tileerror', () => setTileError(true));
      tileLayer.on('tileload', () => setTileError(false));
      tileLayer.addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;
    if (layerGroupRef.current) {
      map.removeLayer(layerGroupRef.current);
    }

    const group = L.layerGroup();
    const bounds = [];
    const markerMap = {};

    stops.forEach((stop) => {
      const isSelected = Boolean(selectedActivityId) && stop.id === selectedActivityId;
      const size = isSelected ? 34 : 28;
      const bg = isSelected ? '#123B63' : '#3072B5';

      const icon = L.divIcon({
        className: 'wanderly-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#fff;font-weight:700;font-size:13px;border:3px solid #fff;outline:1px solid ${bg};">${stop.order}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -(size / 2)],
      });

      const popupEl = document.createElement('div');
      popupEl.style.cssText = 'font-family:Archivo,sans-serif;min-width:150px;';
      const badgeEl = document.createElement('div');
      badgeEl.style.cssText = 'font-size:12px;font-weight:600;color:#3072B5;';
      badgeEl.textContent = `Stop ${stop.order}, ${stop.slot}`;
      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-size:13px;font-weight:700;color:#172B45;margin-top:2px;';
      titleEl.textContent = stop.title;
      popupEl.append(badgeEl, titleEl);
      if (stop.timeWindow) {
        const timeEl = document.createElement('div');
        timeEl.style.cssText = 'font-size:12px;color:#4b5d74;margin-top:3px;';
        timeEl.textContent = stop.timeWindow;
        popupEl.append(timeEl);
      }

      const marker = L.marker(stop.coords, { icon, zIndexOffset: isSelected ? 1000 : 0 }).bindPopup(popupEl);
      marker.on('click', () => onSelectActivity?.(stop.id));
      markerMap[stop.id] = marker;
      group.addLayer(marker);
      bounds.push(stop.coords);
    });

    if (stops.length >= 2) {
      const polyline = L.polyline(
        stops.map((s) => s.coords),
        {
          color: '#3072B5',
          weight: 4,
          opacity: 0.9,
        }
      );
      group.addLayer(polyline);
    }

    group.addTo(map);
    layerGroupRef.current = group;

    if (selectedActivityId && markerMap[selectedActivityId]) {
      const activeStop = stops.find((s) => s.id === selectedActivityId);
      if (activeStop) {
        map.panTo(activeStop.coords, { animate: true });
        markerMap[selectedActivityId].openPopup();
      }
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }

    const timer = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(timer);
  }, [stops, selectedActivityId, onSelectActivity]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (stops.length === 0) {
    return (
      <section className="rounded border border-line bg-white p-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-action/10 text-action">
            <Route className="h-4 w-4" />
          </div>
          <div>
            <h5 className="text-sm font-bold text-ink">Day {day.day} Route map</h5>
            <p className="text-sm text-muted">No verified coordinates available for this day yet.</p>
          </div>
        </div>
      </section>
    );
  }

  const totalDayDistanceKm = (day?.activities || []).reduce(
    (sum, a) => sum + (Number(a.travelDistanceKm) || 0),
    0
  );
  const googleMapsUrl = buildGoogleMapsDirectionsUrl(stops);

  return (
    <section className="overflow-hidden rounded-3xl bg-white shadow-card">
      <div className="relative">
        {tileError && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            Map tiles could not load cleanly. Numbered stops remain plotted.
          </div>
        )}

        <div ref={mapContainerRef} className="z-0 h-[360px] w-full sm:h-[390px] lg:h-[410px]" />

        {/* Floating Top-Right Action Pills */}
        <div className="pointer-events-none absolute right-2.5 top-2.5 z-[400] flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => setDetailsExpanded((prev) => !prev)}
            className="tap pointer-events-auto inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-3.5 text-sm font-semibold text-ink shadow-card hover:text-action"
          >
            <Maximize2 className="h-3 w-3 text-muted" />
            <span>{detailsExpanded ? 'Hide the stops' : 'List the stops'}</span>
            {detailsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="tap pointer-events-auto inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-3.5 text-sm font-semibold text-ink shadow-card hover:text-action"
          >
            <Navigation className="h-3 w-3 text-action" />
            <span>Directions</span>
          </a>
        </div>

        {/* Floating Bottom-Left Route Distance Pill */}
        <div className="pointer-events-none absolute bottom-3 left-2.5 z-[400]">
          <div className="tnum inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-ink shadow-card">
            <Route className="h-3.5 w-3.5 text-action" />
            <span>
              {totalDayDistanceKm > 0
                ? `${totalDayDistanceKm.toFixed(1)} km in all`
                : `${stops.length} stop${stops.length === 1 ? '' : 's'} mapped`}
            </span>
          </div>
        </div>
      </div>

      {detailsExpanded && (
        <div className="p-3">
          <ol className="space-y-1 text-[15px]">
            {stops.map((stop) => {
              const isSelected = Boolean(selectedActivityId) && stop.id === selectedActivityId;
              return (
                <li key={stop.id}>
                  <button
                    type="button"
                    onClick={() => onSelectActivity?.(stop.id)}
                    className={`flex w-full items-center min-h-11 gap-3 rounded-lg px-2.5 text-left transition-colors ${
                      isSelected ? 'bg-action/10 text-navy' : 'text-ink hover:bg-paper'
                    }`}
                  >
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                        isSelected ? 'bg-navy' : 'bg-action'
                      }`}
                    >
                      {stop.order}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{stop.title}</span>
                    {stop.travelDistanceKm > 0 && (
                      <span className="tnum shrink-0 text-sm text-muted">
                        {stop.travelDistanceKm} km
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-sm text-muted">
            Lines connect stops chronologically using OpenStreetMap coordinates.
          </p>
        </div>
      )}
    </section>
  );
}
