import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronDown, ChevronUp, MapPinned, Route } from 'lucide-react';
import { isValidCoordinatePair } from '../maps/tripMapLocations';

export default function DailyRouteMap({ day }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const [expanded, setExpanded] = useState(true);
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
        coords: [Number(act.coords[0]), Number(act.coords[1])],
      }));
  }, [day]);

  useEffect(() => {
    if (!expanded || !mapContainerRef.current || stops.length === 0) return undefined;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center: stops[0].coords,
        zoom: 12,
        scrollWheelZoom: false,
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

    stops.forEach((stop) => {
      const icon = L.divIcon({
        className: 'wanderly-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#087E83;color:#ffffff;font-weight:700;font-size:12px;border:2.5px solid #ffffff;box-shadow:0 4px 10px rgba(23,43,77,0.3);">${stop.order}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      });

      const popupEl = document.createElement('div');
      popupEl.style.cssText = 'font-family:Inter,sans-serif;min-width:150px;';
      const badgeEl = document.createElement('div');
      badgeEl.style.cssText = 'font-size:10px;font-weight:700;color:#087E83;text-transform:uppercase;';
      badgeEl.textContent = `Stop ${stop.order} · ${stop.slot}`;
      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-size:13px;font-weight:700;color:#172B4D;margin-top:2px;';
      titleEl.textContent = stop.title;
      popupEl.append(badgeEl, titleEl);
      if (stop.timeWindow) {
        const timeEl = document.createElement('div');
        timeEl.style.cssText = 'font-size:11px;color:#42526E;margin-top:3px;';
        timeEl.textContent = stop.timeWindow;
        popupEl.append(timeEl);
      }

      const marker = L.marker(stop.coords, { icon }).bindPopup(popupEl);
      group.addLayer(marker);
      bounds.push(stop.coords);
    });

    if (stops.length >= 2) {
      const polyline = L.polyline(
        stops.map((s) => s.coords),
        {
          color: '#087E83',
          weight: 3,
          opacity: 0.8,
          dashArray: '6, 8',
        }
      );
      group.addLayer(polyline);
    }

    group.addTo(map);
    layerGroupRef.current = group;

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }

    const timer = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(timer);
  }, [expanded, stops]);

  useEffect(() => {
    if (!expanded && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    }
  }, [expanded]);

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
    return null;
  }

  const totalDayDistanceKm = (day?.activities || []).reduce(
    (sum, a) => sum + (Number(a.travelDistanceKm) || 0),
    0
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]">
            <Route className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h5 className="font-display text-sm font-bold text-[#172B4D] truncate">
              Day {day.day} Route Map ({stops.length} stop{stops.length === 1 ? '' : 's'} in visiting order)
            </h5>
            {totalDayDistanceKm > 0 && (
              <p className="text-[11px] text-slate-500">
                Approx. {totalDayDistanceKm.toFixed(1)} km total route distance · OpenStreetMap
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#172B4D] hover:border-[#087E83]/40 hover:text-[#087E83]"
        >
          <MapPinned className="h-3.5 w-3.5" />
          <span>{expanded ? 'Hide Map' : 'Show Map'}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <div>
          {tileError && (
            <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              Map tiles could not be loaded cleanly. Numbered stops and route order remain plotted.
            </div>
          )}
          <div ref={mapContainerRef} className="h-60 w-full sm:h-72" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 bg-[#F8FAFC] px-4 py-2.5 text-[11px] text-slate-600">
            {stops.map((stop) => (
              <span key={stop.id} className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#087E83] text-[10px] font-bold text-white px-1.5">
                  {stop.order}
                </span>
                <span className="font-medium text-[#172B4D]">{stop.title}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
