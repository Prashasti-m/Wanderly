import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Clock3,
  ExternalLink,
  Flame,
  Fuel,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { tripService } from '../../services/tripService';

const STATION_META = {
  ev: {
    label: 'EV Charging',
    shortLabel: 'EV',
    color: '#16A34A',
    badgeClass: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
    glyph: 'bolt',
    Icon: Zap,
  },
  petrol: {
    label: 'Petrol',
    shortLabel: 'Petrol',
    color: '#EA580C',
    badgeClass: 'border border-orange-200 bg-orange-50 text-orange-700',
    glyph: 'P',
    Icon: Fuel,
  },
  diesel: {
    label: 'Diesel',
    shortLabel: 'Diesel',
    color: '#475569',
    badgeClass: 'border border-slate-300 bg-slate-100 text-slate-700',
    glyph: 'D',
    Icon: Truck,
  },
  cng: {
    label: 'CNG',
    shortLabel: 'CNG',
    color: '#0284C7',
    badgeClass: 'border border-sky-200 bg-sky-50 text-sky-700',
    glyph: 'C',
    Icon: Flame,
  },
};

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'ev', label: 'EV Charging' },
  { id: 'petrol', label: 'Petrol' },
  { id: 'diesel', label: 'Diesel' },
  { id: 'cng', label: 'CNG' },
];

function formatDurationMinutes(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(Number(minutes))) return '';
  const total = Math.max(0, Math.round(Number(minutes)));
  if (total === 0) return '0 min';
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  if (!hrs) return `${mins} min`;
  return mins ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

function formatDistanceKm(km) {
  if (km === null || km === undefined || !Number.isFinite(Number(km))) return null;
  const val = Number(km);
  if (val < 1) return `${val.toFixed(2)} km`;
  return `${val.toFixed(1)} km`;
}

function createStationMarkerIcon(categoryKey, { isSelected = false, isMulti = false } = {}) {
  const meta = STATION_META[categoryKey] || STATION_META.petrol;
  const size = isSelected ? 34 : 28;
  const ring = isSelected
    ? '0 0 0 3px #ffffff, 0 0 0 6px rgba(8,126,131,0.45), 0 6px 16px rgba(23,43,77,0.35)'
    : isMulti
    ? '0 0 0 2.5px #ffffff, 0 0 0 4.5px rgba(8,126,131,0.75), 0 3px 10px rgba(23,43,77,0.28)'
    : '0 0 0 2px #ffffff, 0 3px 10px rgba(23,43,77,0.28)';

  const content =
    meta.glyph === 'bolt'
      ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="#ffffff" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>'
      : `<span style="font-size:${isSelected ? 13 : 11}px;font-weight:800;line-height:1;">${meta.glyph}</span>`;

  return L.divIcon({
    className: 'wanderly-station-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};color:#ffffff;box-shadow:${ring};transition:transform 0.15s ease;">${content}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2) - 4],
  });
}

function createEndpointIcon(letter, bg) {
  return L.divIcon({
    className: 'wanderly-endpoint-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:800;font-size:12px;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(23,43,77,0.35);">${letter}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });
}

function buildStationPopupNode(station, activeFilter) {
  const container = document.createElement('div');
  container.style.cssText = 'font-family:Inter,system-ui,sans-serif;min-width:220px;max-width:260px;color:#172B4D;';

  // Categories row
  const badgeRow = document.createElement('div');
  badgeRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;';
  (station.categories || []).forEach((cat) => {
    const meta = STATION_META[cat];
    if (!meta) return;
    const chip = document.createElement('span');
    chip.style.cssText = `font-size:10px;font-weight:700;padding:2px 6px;border-radius:9999px;background:${meta.color};color:#ffffff;`;
    chip.textContent = meta.label;
    badgeRow.appendChild(chip);
  });
  container.appendChild(badgeRow);

  // Name
  const title = document.createElement('div');
  title.style.cssText = 'font-size:13px;font-weight:700;line-height:1.3;';
  title.textContent = station.name || 'Unnamed Station';
  container.appendChild(title);

  // Address
  if (station.address) {
    const addr = document.createElement('div');
    addr.style.cssText = 'font-size:11px;color:#475569;margin-top:3px;line-height:1.35;';
    addr.textContent = station.address;
    container.appendChild(addr);
  }

  // Rating & Opening status
  const metaLine = document.createElement('div');
  metaLine.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:6px;font-size:11px;';
  if (station.rating !== null && station.rating !== undefined) {
    const ratingEl = document.createElement('span');
    ratingEl.style.cssText = 'font-weight:700;color:#B45309;';
    const countText = station.userRatingCount ? ` (${station.userRatingCount.toLocaleString()})` : '';
    ratingEl.textContent = `★ ${station.rating}${countText}`;
    metaLine.appendChild(ratingEl);
  }
  if (station.openingHours?.openNow === true || station.openingHours?.openNow === false) {
    const openEl = document.createElement('span');
    openEl.style.cssText = `font-weight:700;color:${station.openingHours.openNow ? '#15803D' : '#BE123C'};`;
    openEl.textContent = station.openingHours.openNow ? 'Open now' : 'Closed now';
    metaLine.appendChild(openEl);
  }
  if (metaLine.childNodes.length > 0) container.appendChild(metaLine);

  // Hours snippet
  if (station.openingHours?.weekdayDescriptions?.length) {
    const jsDay = new Date().getDay(); // 0=Sun..6=Sat; Google descriptions typically start Monday=0
    const googleIdx = (jsDay + 6) % 7;
    const line = station.openingHours.weekdayDescriptions[googleIdx] || station.openingHours.weekdayDescriptions[0];
    if (line) {
      const hoursEl = document.createElement('div');
      hoursEl.style.cssText = 'font-size:10px;color:#64748B;margin-top:3px;';
      hoursEl.textContent = line;
      container.appendChild(hoursEl);
    }
  }

  // EV connector details
  if (station.evChargeOptions?.connectorCount || station.evChargeOptions?.connectors?.length) {
    const evEl = document.createElement('div');
    evEl.style.cssText = 'font-size:11px;color:#15803D;margin-top:5px;font-weight:600;';
    const parts = [];
    if (station.evChargeOptions.connectorCount) {
      parts.push(`${station.evChargeOptions.connectorCount} chargers`);
    }
    const maxKw = (station.evChargeOptions.connectors || []).reduce(
      (max, c) => (c.maxChargeRateKw && c.maxChargeRateKw > max ? c.maxChargeRateKw : max),
      0
    );
    if (maxKw > 0) parts.push(`up to ${Math.round(maxKw)} kW`);
    evEl.textContent = parts.join(' · ');
    container.appendChild(evEl);
  }

  // Fuel prices from Google fuelOptions
  if (Array.isArray(station.fuelOptions) && station.fuelOptions.length > 0) {
    const fuelList = document.createElement('div');
    fuelList.style.cssText = 'font-size:10px;color:#334155;margin-top:5px;display:flex;flex-wrap:wrap;gap:4px;';
    station.fuelOptions.slice(0, 4).forEach((fo) => {
      const span = document.createElement('span');
      span.style.cssText = 'background:#F1F5F9;border-radius:6px;padding:2px 5px;';
      span.textContent = fo.price ? `${fo.label}: ${fo.price.currencyCode} ${fo.price.amount}` : fo.label;
      fuelList.appendChild(span);
    });
    container.appendChild(fuelList);
  }

  // Route distance & detour
  const routeBits = [];
  const offRoute = formatDistanceKm(station.distanceFromRouteKm);
  if (offRoute) routeBits.push(`${offRoute} off route`);
  if (station.detourDistanceKm !== null && station.detourDistanceKm !== undefined) {
    routeBits.push(`+${station.detourDistanceKm} km detour`);
  }
  if (station.detourDurationMinutes !== null && station.detourDurationMinutes !== undefined) {
    routeBits.push(`+${formatDurationMinutes(station.detourDurationMinutes)}`);
  }
  if (routeBits.length) {
    const routeEl = document.createElement('div');
    routeEl.style.cssText = 'font-size:11px;color:#087E83;font-weight:600;margin-top:6px;padding-top:5px;border-top:1px solid #E2E8F0;';
    routeEl.textContent = routeBits.join(' · ');
    container.appendChild(routeEl);
  }

  // Availability note if any
  if (Array.isArray(station.availabilityNotes) && station.availabilityNotes.length && activeFilter === 'all') {
    const noteEl = document.createElement('div');
    noteEl.style.cssText = 'font-size:10px;color:#92400E;margin-top:4px;';
    noteEl.textContent = station.availabilityNotes[0];
    container.appendChild(noteEl);
  }

  // Navigate CTA
  const cta = document.createElement('a');
  cta.href = station.navigateUrl || station.googleMapsUrl || '#';
  cta.target = '_blank';
  cta.rel = 'noopener noreferrer';
  cta.style.cssText =
    'display:inline-flex;align-items:center;justify-content:center;gap:5px;margin-top:8px;width:100%;padding:7px 10px;border-radius:10px;background:#087E83;color:#ffffff;font-size:11px;font-weight:700;text-decoration:none;';
  cta.textContent = 'Navigate using Google Maps ↗';
  container.appendChild(cta);

  return container;
}

export default function SmartStationFinder({
  trip,
  vehicleType = 'petrol',
  direction = 'outbound',
  onDirectionChange,
}) {
  const [stationFilter, setStationFilter] = useState(
    STATION_META[vehicleType] ? vehicleType : 'all'
  );
  const [sortBy, setSortBy] = useState('route'); // 'route' | 'closest'
  const [selectedStationId, setSelectedStationId] = useState(null);
  const [tileError, setTileError] = useState(false);

  // In-memory only (Google Places content is never persisted in localStorage or MongoDB).
  const [resultsByDirection, setResultsByDirection] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const overlayLayerRef = useRef(null);
  const markersRef = useRef({});
  const lastRouteBoundsKeyRef = useRef('');

  const routeSignature = `${trip.id}|${trip.startingLocation || ''}|${trip.destination || ''}`;
  const currentData = resultsByDirection[direction] || null;

  // Reset in-memory results if trip S/D changes.
  useEffect(() => {
    setResultsByDirection({});
    setSelectedStationId(null);
    setError('');
  }, [routeSignature]);

  // Auto-select default filter whenever user switches vehicle type (user can still override afterward).
  useEffect(() => {
    setStationFilter(STATION_META[vehicleType] ? vehicleType : 'all');
  }, [vehicleType]);

  const fetchStations = async (targetDirection = direction, { signal } = {}) => {
    if (!trip.id || !trip.startingLocation?.trim() || !trip.destination?.trim()) return;
    setLoading(true);
    setError('');
    try {
      const payload = await tripService.findFuelStationsAlongRoute(trip.id, targetDirection, { signal });
      if (signal?.aborted) return;
      setResultsByDirection((prev) => ({ ...prev, [targetDirection]: payload }));
      setSelectedStationId(null);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) return;
      setError(err.message || 'Unable to discover fuel and EV stations along this route.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  // Automatically discover stations once per direction when mounted inside Private Vehicle Planner.
  useEffect(() => {
    if (resultsByDirection[direction]) return undefined;
    const controller = new AbortController();
    fetchStations(direction, { signal: controller.signal });
    return () => controller.abort();
  }, [routeSignature, direction]);

  const filteredStations = useMemo(() => {
    const list = currentData?.stations || [];
    const subset =
      stationFilter === 'all'
        ? list
        : list.filter((station) => (station.categories || []).includes(stationFilter));

    return [...subset].sort((a, b) => {
      if (sortBy === 'closest') {
        const da = a.distanceFromRouteKm ?? Number.MAX_SAFE_INTEGER;
        const db = b.distanceFromRouteKm ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
      }
      const pa = a.routeProgressKm ?? Number.MAX_SAFE_INTEGER;
      const pb = b.routeProgressKm ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (a.distanceFromRouteKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceFromRouteKm ?? Number.MAX_SAFE_INTEGER);
    });
  }, [currentData, stationFilter, sortBy]);

  const counts = useMemo(() => {
    const list = currentData?.stations || [];
    return {
      all: list.length,
      ev: list.filter((s) => (s.categories || []).includes('ev')).length,
      petrol: list.filter((s) => (s.categories || []).includes('petrol')).length,
      diesel: list.filter((s) => (s.categories || []).includes('diesel')).length,
      cng: list.filter((s) => (s.categories || []).includes('cng')).length,
    };
  }, [currentData]);

  // Initialize Leaflet map once.
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return undefined;
    const map = L.map(mapContainerRef.current, {
      center: [20.5937, 78.9629],
      zoom: 5,
      scrollWheelZoom: true,
    });
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    tiles.addTo(map);
    overlayLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      overlayLayerRef.current = null;
      markersRef.current = {};
    };
  }, []);

  // Re-render route polyline, S/D pins, and station markers whenever data or filters change.
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = overlayLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markersRef.current = {};

    const boundsCoords = [];

    if (currentData?.route?.polyline?.length >= 2) {
      L.polyline(currentData.route.polyline, {
        color: '#087E83',
        weight: 4,
        opacity: 0.85,
      }).addTo(layer);
      boundsCoords.push(...currentData.route.polyline);
    }

    if (currentData?.origin?.lat !== undefined && currentData?.origin?.lon !== undefined) {
      const originLatLng = [currentData.origin.lat, currentData.origin.lon];
      const marker = L.marker(originLatLng, { icon: createEndpointIcon('S', '#172B4D') });
      const popup = document.createElement('div');
      popup.style.cssText = 'font-family:Inter,sans-serif;font-size:12px;';
      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-size:10px;font-weight:700;color:#087E83;text-transform:uppercase;';
      lbl.textContent = 'Start';
      const name = document.createElement('div');
      name.style.cssText = 'font-weight:700;color:#172B4D;margin-top:2px;';
      name.textContent = currentData.origin.label;
      popup.append(lbl, name);
      marker.bindPopup(popup);
      marker.addTo(layer);
      boundsCoords.push(originLatLng);
    }

    if (currentData?.destination?.lat !== undefined && currentData?.destination?.lon !== undefined) {
      const destLatLng = [currentData.destination.lat, currentData.destination.lon];
      const marker = L.marker(destLatLng, { icon: createEndpointIcon('D', '#087E83') });
      const popup = document.createElement('div');
      popup.style.cssText = 'font-family:Inter,sans-serif;font-size:12px;';
      const lbl = document.createElement('div');
      lbl.style.cssText = 'font-size:10px;font-weight:700;color:#087E83;text-transform:uppercase;';
      lbl.textContent = 'Destination';
      const name = document.createElement('div');
      name.style.cssText = 'font-weight:700;color:#172B4D;margin-top:2px;';
      name.textContent = currentData.destination.label;
      popup.append(lbl, name);
      marker.bindPopup(popup);
      marker.addTo(layer);
      boundsCoords.push(destLatLng);
    }

    filteredStations.forEach((station) => {
      const lat = station.location?.lat;
      const lon = station.location?.lon;
      if (lat === undefined || lon === undefined) return;
      const markerCategory =
        stationFilter !== 'all' && (station.categories || []).includes(stationFilter)
          ? stationFilter
          : station.primaryCategory || 'petrol';
      const marker = L.marker([lat, lon], {
        icon: createStationMarkerIcon(markerCategory, {
          isSelected: selectedStationId === station.id,
          isMulti: (station.categories || []).length > 1,
        }),
        zIndexOffset: selectedStationId === station.id ? 1000 : 0,
      });
      marker.bindPopup(buildStationPopupNode(station, stationFilter), { maxWidth: 270 });
      marker.on('click', () => setSelectedStationId(station.id));
      marker.addTo(layer);
      markersRef.current[station.id] = marker;
      boundsCoords.push([lat, lon]);
    });

    const routeBoundsKey = `${direction}|${currentData?.fetchedAt || ''}`;
    if (boundsCoords.length >= 2 && lastRouteBoundsKeyRef.current !== routeBoundsKey) {
      map.fitBounds(boundsCoords, { padding: [32, 32], maxZoom: 12 });
      lastRouteBoundsKeyRef.current = routeBoundsKey;
    }

    // Ensure Leaflet measures correctly inside responsive flex/grid panels.
    const resizeTimer = setTimeout(() => map.invalidateSize(), 60);
    return () => clearTimeout(resizeTimer);
  }, [currentData, filteredStations, stationFilter, direction, selectedStationId]);

  const handleViewOnMap = (station) => {
    setSelectedStationId(station.id);
    const map = mapInstanceRef.current;
    const marker = markersRef.current[station.id];
    if (map && station.location?.lat !== undefined && station.location?.lon !== undefined) {
      map.setView([station.location.lat, station.location.lon], Math.max(map.getZoom(), 13), {
        animate: true,
      });
    }
    if (marker) {
      setTimeout(() => marker.openPopup(), 150);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[#087E83]">
            <RouteIcon className="h-4 w-4" />
            <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Smart Fuel &amp; EV Station Finder</p>
          </div>
          <h4 className="mt-0.5 text-sm font-bold text-[#172B4D]">
            Stations along your driving route
          </h4>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {currentData?.origin?.label || (direction === 'outbound' ? trip.startingLocation : trip.destination)}
            {' → '}
            {currentData?.destination?.label || (direction === 'outbound' ? trip.destination : trip.startingLocation)}
            {currentData?.route?.distanceKm ? ` · ${currentData.route.distanceKm} km` : ''}
            {currentData?.route?.durationMinutes ? ` · ${formatDurationMinutes(currentData.route.durationMinutes)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onDirectionChange && (
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onDirectionChange('outbound')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  direction === 'outbound' ? 'bg-white text-[#172B4D] shadow-sm' : 'text-slate-600 hover:text-[#172B4D]'
                }`}
              >
                Outbound
              </button>
              <button
                type="button"
                onClick={() => onDirectionChange('return')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  direction === 'return' ? 'bg-white text-[#172B4D] shadow-sm' : 'text-slate-600 hover:text-[#172B4D]'
                }`}
              >
                Return
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => fetchStations(direction)}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#172B4D] hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {/* Category Filter Tabs + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = stationFilter === tab.id;
            const meta = STATION_META[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStationFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#087E83] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                {meta && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: active ? '#ffffff' : meta.color }}
                  />
                )}
                {tab.label} ({counts[tab.id] || 0})
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <span>Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#172B4D]"
          >
            <option value="route">Along the route</option>
            <option value="closest">Closest to route</option>
          </select>
        </label>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">Station discovery unavailable</p>
            <p className="leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {/* Warnings */}
      {!error && currentData?.warnings?.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
          {currentData.warnings.slice(0, 3).map((warn) => (
            <p key={warn}>• {warn}</p>
          ))}
        </div>
      )}

      {/* Map + Station Cards */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        {/* Leaflet Map Container (kept mounted so Leaflet stays initialized cleanly) */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
          <div
            ref={mapContainerRef}
            className="h-[340px] w-full sm:h-[380px] lg:h-[430px]"
            aria-label="Map showing fuel and EV stations along the driving route"
          />

          {loading && (
            <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#172B4D] shadow-sm">
                <Loader2 className="h-4 w-4 animate-spin text-[#087E83]" />
                Searching EV, Petrol, Diesel &amp; CNG stations along route...
              </div>
            </div>
          )}

          {tileError && (
            <div className="pointer-events-none absolute left-2 top-2 z-[450] rounded-lg bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-amber-700 shadow">
              Map tiles failed to load; station cards remain available.
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 px-3 py-2 text-[10px] font-semibold text-slate-600">
            {Object.entries(STATION_META).map(([key, meta]) => (
              <span key={key} className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                {meta.label}
              </span>
            ))}
            <span className="ml-auto text-slate-400">OpenStreetMap · Google Places</span>
          </div>
        </div>

        {/* Station Cards List */}
        <div className="flex max-h-[430px] flex-col gap-2.5 overflow-y-auto pr-0.5">
          {!loading && !error && filteredStations.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
              <MapPin className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-xs font-bold text-[#172B4D]">
                {currentData?.stations?.length
                  ? `No ${FILTER_TABS.find((t) => t.id === stationFilter)?.label || 'matching'} stations found along this route`
                  : 'No fuel or EV stations returned for this route'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                {stationFilter !== 'all' && currentData?.stations?.length
                  ? 'Try switching to "All" or another fuel category. Only confirmed stations are listed under Diesel and CNG.'
                  : 'Try refreshing or open the driving route directly in Google Maps.'}
              </p>
              {stationFilter !== 'all' && currentData?.stations?.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStationFilter('all')}
                  className="mt-3 rounded-xl bg-[#087E83] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#066367]"
                >
                  Show all stations ({counts.all})
                </button>
              )}
            </div>
          )}

          {filteredStations.map((station) => {
            const isSelected = selectedStationId === station.id;
            const offRoute = formatDistanceKm(station.distanceFromRouteKm);
            const hasDetourDist =
              station.detourDistanceKm !== null && station.detourDistanceKm !== undefined;
            const hasDetourDur =
              station.detourDurationMinutes !== null && station.detourDurationMinutes !== undefined;

            return (
              <article
                key={station.id}
                className={`space-y-2 rounded-2xl border p-3 text-xs transition ${
                  isSelected
                    ? 'border-[#087E83] bg-[#F4FBFB] shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      {(station.categories || []).map((cat) => {
                        const meta = STATION_META[cat];
                        if (!meta) return null;
                        return (
                          <span
                            key={cat}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        );
                      })}
                    </div>
                    <h5 className="mt-1 truncate text-xs font-bold text-[#172B4D]" title={station.name}>
                      {station.name}
                    </h5>
                  </div>

                  {station.rating !== null && station.rating !== undefined && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {station.rating}
                      {station.userRatingCount ? (
                        <span className="font-normal text-amber-700/80">
                          ({station.userRatingCount})
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>

                {station.address && (
                  <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                    {station.address}
                  </p>
                )}

                {/* Opening hours + EV summary */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
                  {typeof station.openingHours?.openNow === 'boolean' && (
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        station.openingHours.openNow ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      <Clock3 className="h-3 w-3" />
                      {station.openingHours.openNow ? 'Open now' : 'Closed now'}
                    </span>
                  )}
                  {station.evChargeOptions?.connectorCount ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <Zap className="h-3 w-3" />
                      {station.evChargeOptions.connectorCount} chargers
                    </span>
                  ) : null}
                </div>

                {/* Distance from route & Detour info */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 px-2.5 py-2 text-[10px]">
                  <div>
                    <p className="text-slate-400">From route</p>
                    <p className="font-bold text-[#172B4D]">
                      {offRoute ? `${offRoute} off route` : 'Unavailable'}
                    </p>
                    {station.routeProgressKm !== null && station.routeProgressKm !== undefined && (
                      <p className="text-slate-400">~{station.routeProgressKm} km from start</p>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-400">Detour</p>
                    {hasDetourDist || hasDetourDur ? (
                      <p className="font-bold text-[#087E83]">
                        {[
                          hasDetourDist ? `+${station.detourDistanceKm} km` : '',
                          hasDetourDur ? `+${formatDurationMinutes(station.detourDurationMinutes)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    ) : (
                      <p className="font-semibold text-slate-500">Unavailable</p>
                    )}
                  </div>
                </div>

                {station.availabilityNotes?.length > 0 && (
                  <p className="text-[10px] text-amber-800">{station.availabilityNotes[0]}</p>
                )}

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleViewOnMap(station)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#172B4D] hover:bg-slate-50"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#087E83]" />
                    View on Map
                  </button>
                  <a
                    href={station.navigateUrl || station.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#087E83] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#066367]"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Navigate
                    <ExternalLink className="h-3 w-3 opacity-80" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Live data disclaimer */}
      <p className="text-[10px] text-slate-400">
        Live route &amp; station details fetched via Google Routes API and Google Places API (New); never permanently stored in MongoDB. Always confirm diesel or CNG availability before detouring.
      </p>
    </div>
  );
}
