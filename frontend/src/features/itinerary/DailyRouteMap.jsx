import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronDown, ChevronUp, ExternalLink, Maximize2, Navigation, Route } from 'lucide-react';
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
      const size = isSelected ? 32 : 26;
      const bg = isSelected ? '#075BD8' : '#0866E9';
      const shadow = isSelected
        ? '0 0 0 4px rgba(20,125,120,0.3), 0 6px 14px rgba(15,95,91,0.45)'
        : '0 3px 10px rgba(15,23,42,0.28)';

      const icon = L.divIcon({
        className: 'wanderly-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:700;font-size:${isSelected ? 12 : 11}px;border:2.5px solid #ffffff;box-shadow:${shadow};transition:all 160ms ease;">${stop.order}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -(size / 2)],
      });

      const popupEl = document.createElement('div');
      popupEl.style.cssText = 'font-family:Inter,sans-serif;min-width:150px;';
      const badgeEl = document.createElement('div');
      badgeEl.style.cssText = 'font-size:10px;font-weight:700;color:#0866E9;text-transform:uppercase;';
      badgeEl.textContent = `Stop ${stop.order} · ${stop.slot}`;
      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-size:13px;font-weight:700;color:#102A50;margin-top:2px;';
      titleEl.textContent = stop.title;
      popupEl.append(badgeEl, titleEl);
      if (stop.timeWindow) {
        const timeEl = document.createElement('div');
        timeEl.style.cssText = 'font-size:11px;color:#6B7280;margin-top:3px;';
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
          color: '#0866E9',
          weight: 3.5,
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
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-soft">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0866E9]/10 text-[#0866E9]">
            <Route className="h-4 w-4" />
          </div>
          <div>
            <h5 className="font-display text-sm font-bold text-[#102A50]">Day {day.day} route map</h5>
            <p className="text-[11px] text-slate-500">No verified coordinates available for this day yet.</p>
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
    <section className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-soft">
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] bg-gradient-to-r from-[#F2F6FC] via-white to-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0866E9] text-white shadow-sm">
            <Route className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h5 className="font-display text-sm font-bold text-[#102A50]">Day {day.day} route map</h5>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {stops.length} stop{stops.length === 1 ? '' : 's'} mapped
              {totalDayDistanceKm > 0 ? ` · ${totalDayDistanceKm.toFixed(1)} km planned` : ''}
            </p>
          </div>
        </div>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0866E9] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#075BD8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0866E9] focus-visible:ring-offset-2"
        >
          <Navigation className="h-4 w-4" />
          Open in Google Maps
          <ExternalLink className="h-3.5 w-3.5 opacity-80" />
        </a>
      </div>

      <div className="relative">
        {tileError && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-800">
            Map tiles could not load cleanly. Numbered stops remain plotted.
          </div>
        )}

        <div ref={mapContainerRef} className="z-0 h-[55dvh] min-h-[240px] max-h-[360px] w-full sm:max-h-[390px] lg:max-h-[410px]" />

        {/* Floating Top-Right Action Pills */}
        <div className="pointer-events-none absolute right-2.5 top-2.5 z-[400] flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => setDetailsExpanded((prev) => !prev)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0]/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#102A50] shadow-md backdrop-blur-sm transition-colors hover:text-[#0866E9]"
          >
            <Maximize2 className="h-3 w-3 text-[#6B7280]" />
            <span>{detailsExpanded ? 'Hide Route Details' : 'Expand Route Details'}</span>
            {detailsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>

      </div>

      {detailsExpanded && (
        <div className="border-t border-[#E2E8F0] bg-[#F2F6FC] p-3">
          <ol className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-[11px]">
            {stops.map((stop) => {
              const isSelected = Boolean(selectedActivityId) && stop.id === selectedActivityId;
              return (
                <li key={stop.id}>
                  <button
                    type="button"
                    onClick={() => onSelectActivity?.(stop.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                    isSelected ? 'bg-[#0866E9]/10 text-[#075BD8]' : 'text-[#102A50] hover:bg-[#F2F6FC]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                        isSelected ? 'bg-[#075BD8]' : 'bg-[#0866E9]'
                      }`}
                    >
                      {stop.order}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{stop.title}</span>
                    {stop.travelDistanceKm > 0 && (
                      <span className="shrink-0 text-[10px] text-slate-500">
                        {stop.travelDistanceKm} km
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[10px] text-slate-500">
            Lines connect stops chronologically using OpenStreetMap coordinates.
          </p>
        </div>
      )}
    </section>
  );
}
