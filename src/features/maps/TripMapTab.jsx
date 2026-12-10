import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, Compass } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export default function TripMapTab({ trip }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const [selectedId, setSelectedId] = useState(null);
  const [filterType, setFilterType] = useState('all');

  const locations = useMemo(() => {
    const itineraryMarkers = (trip.itinerary || []).flatMap((day) =>
      (day.activities || [])
        .filter((a) => Array.isArray(a.coords) && a.coords.length === 2)
        .map((act) => ({
          id: act.id,
          name: act.title,
          subtitle: `Day ${day.day} · ${act.slot}`,
          type: 'itinerary',
          cost: act.cost,
          coords: act.coords,
        }))
    );

    const votingMarkers = (trip.votingPlaces || [])
      .filter((v) => Array.isArray(v.coords) && v.coords.length === 2)
      .map((place) => ({
        id: place.id,
        name: place.name,
        subtitle: `Voting · ${place.category}`,
        type: 'voting',
        cost: place.estimatedCost,
        coords: place.coords,
      }));

    return [...itineraryMarkers, ...votingMarkers];
  }, [trip]);

  const filteredLocations = useMemo(() => {
    if (filterType === 'all') return locations;
    return locations.filter((l) => l.type === filterType);
  }, [locations, filterType]);

  useEffect(() => {
    if (!mapContainerRef.current) return undefined;

    if (!mapInstanceRef.current) {
      const center = trip.centerCoords || [35.0116, 135.7681];
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center,
        zoom: 12,
        scrollWheelZoom: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;

    // Clear previous markers
    Object.values(markersRef.current).forEach((marker) => marker.remove());
    markersRef.current = {};

    const bounds = [];

    filteredLocations.forEach((loc, index) => {
      const isItinerary = loc.type === 'itinerary';
      const pinColor = isItinerary ? '#087E83' : '#FFAA5C';
      const textColor = isItinerary ? '#ffffff' : '#172B4D';

      const icon = L.divIcon({
        className: 'wanderly-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${pinColor};color:${textColor};font-weight:700;font-size:12px;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(23,43,77,0.3);">${
          index + 1
        }</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -14],
      });

      const marker = L.marker(loc.coords, { icon }).addTo(map);
      marker.bindPopup(
        `<div style="font-family:Inter,sans-serif;min-width:160px;">
          <div style="font-size:11px;font-weight:700;color:#087E83;text-transform:uppercase;">${loc.subtitle}</div>
          <div style="font-size:13px;font-weight:700;color:#172B4D;margin-top:2px;">${loc.name}</div>
          <div style="font-size:12px;color:#42526E;margin-top:4px;">Est. ${formatCurrency(loc.cost)} / person</div>
        </div>`
      );
      marker.on('click', () => setSelectedId(loc.id));
      markersRef.current[loc.id] = marker;
      bounds.push(loc.coords);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 13 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }

    // Ensure proper size calculation when tab becomes visible
    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return undefined;
  }, [filteredLocations, trip.centerCoords]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  const handleFocusLocation = (loc) => {
    setSelectedId(loc.id);
    const map = mapInstanceRef.current;
    const marker = markersRef.current[loc.id];
    if (map && marker) {
      map.flyTo(loc.coords, 14, { duration: 0.6 });
      marker.openPopup();
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Filter */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-soft">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#087E83]/10 text-[#087E83]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#172B4D]">
              Interactive Destination Map
            </h3>
            <p className="text-xs text-slate-500">
              Powered by Leaflet &amp; OpenStreetMap · Click any stop to inspect coordinates
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: `All Pins (${locations.length})` },
            { id: 'itinerary', label: 'Itinerary' },
            { id: 'voting', label: 'Voting Ideas' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilterType(btn.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                filterType === btn.id
                  ? 'bg-[#087E83] text-white shadow-sm'
                  : 'bg-[#F8FAFC] text-slate-600 hover:bg-slate-100'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Map + Location List */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
          {filteredLocations.map((loc, idx) => {
            const isActive = selectedId === loc.id;
            const isItinerary = loc.type === 'itinerary';
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => handleFocusLocation(loc)}
                className={`w-full flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  isActive
                    ? 'border-[#087E83] bg-[#087E83]/5 shadow-soft'
                    : 'border-slate-100 bg-white hover:border-[#087E83]/35'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isItinerary
                      ? 'bg-[#087E83] text-white'
                      : 'bg-[#FFAA5C] text-[#172B4D]'
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#087E83]">
                    {loc.subtitle}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#172B4D]">{loc.name}</p>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>Est. {formatCurrency(loc.cost)}</span>
                    <span className="inline-flex items-center gap-1 text-[#087E83] font-medium">
                      <Navigation className="h-3 w-3" /> Focus
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
          {filteredLocations.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              <MapPin className="mx-auto h-6 w-6 text-slate-300 mb-2" />
              No pins match this filter yet.
            </div>
          )}
        </div>

        <div className="lg:col-span-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft">
          <div ref={mapContainerRef} className="h-[420px] lg:h-[480px] w-full" />
        </div>
      </div>
    </div>
  );
}
