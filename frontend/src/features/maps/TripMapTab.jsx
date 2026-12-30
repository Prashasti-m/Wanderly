import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { MapPin, Navigation, Compass } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { getTripMapLocations } from './tripMapLocations';

export default function TripMapTab({ trip }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerClusterRef = useRef(null);
  const routeLineRef = useRef(null);
  const markersRef = useRef({});
  const [selectedId, setSelectedId] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [tileError, setTileError] = useState(false);
  const mapData = useMemo(() => getTripMapLocations(trip), [trip]);
  const locations = mapData.locations;

  const filteredLocations = useMemo(() => {
    if (filterType === 'all') return locations;
    return locations.filter((location) => location.type === filterType);
  }, [locations, filterType]);

  useEffect(() => {
    if (!mapContainerRef.current) return undefined;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center: mapData.center,
        zoom: mapData.zoom,
        scrollWheelZoom: true,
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
    if (markerClusterRef.current) map.removeLayer(markerClusterRef.current);
    if (routeLineRef.current) {
      map.removeLayer(routeLineRef.current);
      routeLineRef.current = null;
    }
    const markerCluster = new MarkerClusterGroup({
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      maxClusterRadius: 48,
    });
    markersRef.current = {};

    const bounds = [];
    filteredLocations.forEach((location, index) => {
      const isItinerary = location.type === 'itinerary';
      const pinColor = isItinerary ? '#0866E9' : '#AFCBF1';
      const textColor = isItinerary ? '#ffffff' : '#102A50';
      const icon = L.divIcon({
        className: 'wanderly-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${pinColor};color:${textColor};font-weight:700;font-size:12px;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(23,43,77,0.3);">${index + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -14],
      });

      const marker = L.marker(location.coords, { icon });
      const popup = document.createElement('div');
      popup.style.cssText = 'font-family:Inter,sans-serif;min-width:160px;';
      const subtitle = document.createElement('div');
      subtitle.style.cssText = 'font-size:11px;font-weight:700;color:#0866E9;text-transform:uppercase;';
      subtitle.textContent = location.subtitle;
      const title = document.createElement('div');
      title.style.cssText = 'font-size:13px;font-weight:700;color:#102A50;margin-top:2px;';
      title.textContent = location.name;
      const cost = document.createElement('div');
      cost.style.cssText = 'font-size:12px;color:#64748B;margin-top:4px;';
      cost.textContent = `Est. ${formatCurrency(location.cost)} / person`;
      popup.append(subtitle, title, cost);
      marker.bindPopup(popup);
      marker.on('click', () => setSelectedId(location.id));
      markersRef.current[location.id] = marker;
      markerCluster.addLayer(marker);
      bounds.push(location.coords);
    });

    markerCluster.addTo(map);
    markerClusterRef.current = markerCluster;
    const itineraryCoords = filteredLocations
      .filter((location) => location.type === 'itinerary')
      .map((location) => location.coords);
    if (itineraryCoords.length >= 2) {
      routeLineRef.current = L.polyline(itineraryCoords, {
        color: '#0866E9',
        weight: 3,
        opacity: 0.75,
        dashArray: '6, 8',
      }).addTo(map);
    }
    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    } else {
      map.setView(mapData.center, mapData.zoom);
    }

    const resizeTimer = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(resizeTimer);
  }, [filteredLocations, mapData]);

  useEffect(() => () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      markerClusterRef.current = null;
      routeLineRef.current = null;
    }
  }, []);

  const handleFocusLocation = (location) => {
    setSelectedId(location.id);
    const marker = markersRef.current[location.id];
    if (mapInstanceRef.current && marker) {
      mapInstanceRef.current.flyTo(location.coords, 14, { duration: 0.6 });
      markerClusterRef.current?.zoomToShowLayer(marker, () => marker.openPopup());
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0866E9]/10 text-[#0866E9]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#102A50]">Interactive Destination Map</h3>
            <p className="text-xs text-slate-500">Powered by Leaflet &amp; OpenStreetMap · Click any stop to inspect it</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: `All Pins (${locations.length})` },
            { id: 'itinerary', label: 'Itinerary' },
            { id: 'voting', label: 'Voting Ideas' },
          ].map((button) => (
            <button
              key={button.id}
              type="button"
              onClick={() => setFilterType(button.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${filterType === button.id ? 'bg-[#0866E9] text-white shadow-sm' : 'bg-[#F2F6FC] text-slate-600 hover:bg-slate-100'}`}
            >
              {button.label}
            </button>
          ))}
        </div>
      </div>

      {mapData.fallbackMode && filteredLocations.length > 0 && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          {mapData.fallbackMode === 'stale_itinerary_cluster'
            ? `Showing pins from your currently saved itinerary stops (${trip.itineraryMeta?.staleReason || 'trip details updated'}). Regenerate the itinerary to update stops and routes for ${trip.destination}.`
            : `Showing pins centered on the saved itinerary cluster for ${trip.destination}.`}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="max-h-[55dvh] space-y-2.5 overflow-y-auto pr-1 lg:max-h-[480px] lg:col-span-4">
          {filteredLocations.map((location, index) => {
            const isActive = selectedId === location.id;
            const isItinerary = location.type === 'itinerary';
            return (
              <button
                key={location.id}
                type="button"
                onClick={() => handleFocusLocation(location)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${isActive ? 'border-[#0866E9] bg-[#0866E9]/5 shadow-soft' : 'border-slate-100 bg-white hover:border-[#0866E9]/35'}`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isItinerary ? 'bg-[#0866E9] text-white' : 'bg-[#AFCBF1] text-[#102A50]'}`}>{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0866E9]">{location.subtitle}</p>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#102A50]">{location.name}</p>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>Est. {formatCurrency(location.cost)}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#0866E9]"><Navigation className="h-3 w-3" /> Focus</span>
                  </div>
                </div>
              </button>
            );
          })}
          {filteredLocations.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              <MapPin className="mx-auto mb-2 h-6 w-6 text-slate-300" />
              No verified pins match this filter yet.
            </div>
          )}
        </div>
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft lg:col-span-8">
          {tileError && (
            <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              Map background tiles could not be loaded cleanly. Verified stop pins and routes remain shown below.
            </div>
          )}
          <div ref={mapContainerRef} className="h-[55dvh] min-h-[240px] max-h-[420px] w-full lg:max-h-[480px]" />
        </div>
      </div>
    </div>
  );
}
