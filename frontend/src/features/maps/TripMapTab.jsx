import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Navigation, Compass, ExternalLink } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { getTripMapLocations } from './tripMapLocations';
import { isGoogleMapsConfigured, loadGoogleMaps } from '../../services/googleMapsLoader';

export default function TripMapTab({ trip }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const markerListRef = useRef([]);
  const routeLineRef = useRef(null);
  const infoWindowRef = useRef(null);
  const [selectedId, setSelectedId] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [mapError, setMapError] = useState('');
  const keyConfigured = isGoogleMapsConfigured();

  const mapData = useMemo(() => getTripMapLocations(trip), [trip]);
  const locations = mapData.locations;

  const filteredLocations = useMemo(() => {
    if (filterType === 'all') return locations;
    return locations.filter((location) => location.type === filterType);
  }, [locations, filterType]);

  useEffect(() => {
    if (!keyConfigured || !mapContainerRef.current) return undefined;
    let cancelled = false;

    loadGoogleMaps()
      .then((googleObj) => {
        if (cancelled || !googleObj?.maps || !mapContainerRef.current) return;
        const { maps } = googleObj;

        if (!mapInstanceRef.current) {
          mapInstanceRef.current = new maps.Map(mapContainerRef.current, {
            center: { lat: mapData.center[0], lng: mapData.center[1] },
            zoom: mapData.zoom,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: true,
          });
          infoWindowRef.current = new maps.InfoWindow();
        }

        const map = mapInstanceRef.current;

        markerListRef.current.forEach((m) => m.setMap(null));
        markerListRef.current = [];
        markersRef.current = {};
        if (routeLineRef.current) {
          routeLineRef.current.setMap(null);
          routeLineRef.current = null;
        }

        const bounds = new maps.LatLngBounds();

        filteredLocations.forEach((location, index) => {
          const isItinerary = location.type === 'itinerary';
          const pinColor = isItinerary ? '#397FC5' : '#78B8ED';
          const textColor = isItinerary ? '#ffffff' : '#172B45';
          const pos = { lat: location.coords[0], lng: location.coords[1] };
          bounds.extend(pos);

          const marker = new maps.Marker({
            position: pos,
            map,
            title: location.name,
            label: {
              text: String(index + 1),
              color: textColor,
              fontSize: '12px',
              fontWeight: '700',
            },
            icon: {
              path: maps.SymbolPath.CIRCLE,
              fillColor: pinColor,
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: 2.5,
              scale: 14,
            },
          });

          const buildPopupNode = () => {
            const popup = document.createElement('div');
            popup.style.cssText = 'font-family:Inter,sans-serif;min-width:160px;padding:2px;';
            const subtitle = document.createElement('div');
            subtitle.style.cssText = 'font-size:11px;font-weight:700;color:#397FC5;text-transform:uppercase;';
            subtitle.textContent = location.subtitle;
            const title = document.createElement('div');
            title.style.cssText = 'font-size:13px;font-weight:700;color:#172B45;margin-top:2px;';
            title.textContent = location.name;
            const cost = document.createElement('div');
            cost.style.cssText = 'font-size:12px;color:#64748B;margin-top:4px;';
            cost.textContent = location.cost > 0 ? `Est. ${formatCurrency(location.cost)} / person` : 'Price unavailable';
            popup.append(subtitle, title, cost);
            return popup;
          };

          marker.addListener('click', () => {
            setSelectedId(location.id);
            infoWindowRef.current?.setContent(buildPopupNode());
            infoWindowRef.current?.open({ anchor: marker, map });
          });

          markersRef.current[location.id] = { marker, buildPopupNode, pos };
          markerListRef.current.push(marker);
        });

        const itineraryCoords = filteredLocations
          .filter((location) => location.type === 'itinerary')
          .map((location) => ({ lat: location.coords[0], lng: location.coords[1] }));

        if (itineraryCoords.length >= 2) {
          routeLineRef.current = new maps.Polyline({
            path: itineraryCoords,
            geodesic: true,
            strokeColor: '#397FC5',
            strokeOpacity: 0.78,
            strokeWeight: 3,
            map,
          });
        }

        if (filteredLocations.length > 1) {
          map.fitBounds(bounds, 45);
        } else if (filteredLocations.length === 1) {
          map.setCenter({ lat: filteredLocations[0].coords[0], lng: filteredLocations[0].coords[1] });
          map.setZoom(13);
        } else {
          map.setCenter({ lat: mapData.center[0], lng: mapData.center[1] });
          map.setZoom(mapData.zoom);
        }

        setMapError('');
      })
      .catch(() => {
        if (!cancelled) {
          setMapError('Google Maps failed to load cleanly.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [keyConfigured, filteredLocations, mapData]);

  useEffect(() => () => {
    markerListRef.current.forEach((m) => m.setMap(null));
    markerListRef.current = [];
    if (routeLineRef.current) {
      routeLineRef.current.setMap(null);
      routeLineRef.current = null;
    }
    mapInstanceRef.current = null;
  }, []);

  const handleFocusLocation = (location) => {
    setSelectedId(location.id);
    const entry = markersRef.current[location.id];
    if (mapInstanceRef.current && entry) {
      mapInstanceRef.current.panTo(entry.pos);
      mapInstanceRef.current.setZoom(14);
      infoWindowRef.current?.setContent(entry.buildPopupNode());
      infoWindowRef.current?.open({ anchor: entry.marker, map: mapInstanceRef.current });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#397FC5]/10 text-[#397FC5]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#172B45]">Interactive Destination Map</h3>
            <p className="text-xs text-slate-500">Powered by Google Maps · Click any stop to inspect it</p>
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
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${filterType === button.id ? 'bg-[#397FC5] text-white shadow-sm' : 'bg-[#F5F9FE] text-slate-600 hover:bg-slate-100'}`}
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
        <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1 lg:col-span-4">
          {filteredLocations.map((location, index) => {
            const isActive = selectedId === location.id;
            const isItinerary = location.type === 'itinerary';
            return (
              <button
                key={location.id}
                type="button"
                onClick={() => handleFocusLocation(location)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${isActive ? 'border-[#397FC5] bg-[#397FC5]/5 shadow-soft' : 'border-slate-100 bg-white hover:border-[#397FC5]/35'}`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isItinerary ? 'bg-[#397FC5] text-white' : 'bg-[#78B8ED] text-[#172B45]'}`}>{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#397FC5]">{location.subtitle}</p>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#172B45]">{location.name}</p>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{location.cost > 0 ? `Est. ${formatCurrency(location.cost)}` : 'Price unavailable'}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#397FC5]"><Navigation className="h-3 w-3" /> Focus</span>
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
          {!keyConfigured || mapError ? (
            <div className="flex h-[420px] flex-col items-center justify-center gap-3 bg-[#F5F9FE] px-6 text-center lg:h-[480px]">
              <Compass className="h-8 w-8 text-[#397FC5]" />
              <p className="text-sm font-bold text-[#172B45]">
                {mapError || 'Google Maps JavaScript API key not configured.'}
              </p>
              <p className="max-w-md text-xs text-slate-500">
                Set <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px]">VITE_GOOGLE_MAPS_API_KEY</code> in frontend environment settings to enable the embedded Google Map. Your {filteredLocations.length} stop{filteredLocations.length === 1 ? '' : 's'} remain listed on the left.
              </p>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trip.destination || '')}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#397FC5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6FB0]"
              >
                Open {trip.destination} in Google Maps <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <div ref={mapContainerRef} className="h-[420px] w-full lg:h-[480px]" />
          )}
        </div>
      </div>
    </div>
  );
}
