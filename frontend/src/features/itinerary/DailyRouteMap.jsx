import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, Maximize2, Navigation, Route } from 'lucide-react';
import { isValidCoordinatePair } from '../maps/tripMapLocations';
import { isGoogleMapsConfigured, loadGoogleMaps } from '../../services/googleMapsLoader';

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
  const markersRef = useRef([]);
  const markerByIdRef = useRef({});
  const polylineRef = useRef(null);
  const infoWindowRef = useRef(null);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [mapError, setMapError] = useState('');
  const keyConfigured = isGoogleMapsConfigured();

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
    if (!keyConfigured || !mapContainerRef.current || stops.length === 0) return undefined;
    let cancelled = false;

    loadGoogleMaps()
      .then((googleObj) => {
        if (cancelled || !googleObj?.maps || !mapContainerRef.current) return;
        const { maps } = googleObj;

        if (!mapInstanceRef.current) {
          mapInstanceRef.current = new maps.Map(mapContainerRef.current, {
            center: { lat: stops[0].coords[0], lng: stops[0].coords[1] },
            zoom: 12,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: true,
          });
          infoWindowRef.current = new maps.InfoWindow();
        }

        const map = mapInstanceRef.current;

        markersRef.current.forEach((m) => m.setMap(null));
        markersRef.current = [];
        markerByIdRef.current = {};
        if (polylineRef.current) {
          polylineRef.current.setMap(null);
          polylineRef.current = null;
        }

        const bounds = new maps.LatLngBounds();

        stops.forEach((stop) => {
          const isSelected = Boolean(selectedActivityId) && stop.id === selectedActivityId;
          const pos = { lat: stop.coords[0], lng: stop.coords[1] };
          bounds.extend(pos);

          const marker = new maps.Marker({
            position: pos,
            map,
            title: stop.title,
            label: {
              text: String(stop.order),
              color: '#FFFFFF',
              fontSize: isSelected ? '12px' : '11px',
              fontWeight: '700',
            },
            icon: {
              path: maps.SymbolPath.CIRCLE,
              fillColor: isSelected ? '#0F5F5B' : '#147D78',
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: 2.5,
              scale: isSelected ? 15 : 13,
            },
            zIndex: isSelected ? 1000 : stop.order,
          });

          const buildPopupNode = () => {
            const container = document.createElement('div');
            container.style.cssText = 'font-family:Inter,sans-serif;min-width:150px;padding:2px;';
            const badge = document.createElement('div');
            badge.style.cssText = 'font-size:10px;font-weight:700;color:#147D78;text-transform:uppercase;';
            badge.textContent = `Stop ${stop.order} · ${stop.slot}`;
            const title = document.createElement('div');
            title.style.cssText = 'font-size:13px;font-weight:700;color:#1F2937;margin-top:2px;';
            title.textContent = stop.title;
            container.append(badge, title);
            if (stop.timeWindow) {
              const time = document.createElement('div');
              time.style.cssText = 'font-size:11px;color:#6B7280;margin-top:3px;';
              time.textContent = stop.timeWindow;
              container.append(time);
            }
            return container;
          };

          marker.addListener('click', () => {
            infoWindowRef.current?.setContent(buildPopupNode());
            infoWindowRef.current?.open({ anchor: marker, map });
            onSelectActivity?.(stop.id);
          });

          markersRef.current.push(marker);
          markerByIdRef.current[stop.id] = { marker, buildPopupNode, pos };
        });

        if (stops.length >= 2) {
          polylineRef.current = new maps.Polyline({
            path: stops.map((s) => ({ lat: s.coords[0], lng: s.coords[1] })),
            geodesic: true,
            strokeColor: '#147D78',
            strokeOpacity: 0.9,
            strokeWeight: 3.5,
            map,
          });
        }

        if (selectedActivityId && markerByIdRef.current[selectedActivityId]) {
          const entry = markerByIdRef.current[selectedActivityId];
          map.panTo(entry.pos);
          infoWindowRef.current?.setContent(entry.buildPopupNode());
          infoWindowRef.current?.open({ anchor: entry.marker, map });
        } else if (stops.length > 1) {
          map.fitBounds(bounds, 44);
        } else if (stops.length === 1) {
          map.setCenter({ lat: stops[0].coords[0], lng: stops[0].coords[1] });
          map.setZoom(13);
        }

        setMapError('');
      })
      .catch(() => {
        if (!cancelled) {
          setMapError('Interactive Google Map could not load cleanly.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [keyConfigured, stops, selectedActivityId, onSelectActivity]);

  useEffect(() => {
    return () => {
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current = [];
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
      mapInstanceRef.current = null;
    };
  }, []);

  if (stops.length === 0) {
    return (
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#147D78]/10 text-[#147D78]">
            <Route className="h-4 w-4" />
          </div>
          <div>
            <h5 className="font-display text-sm font-bold text-[#1F2937]">Day {day.day} Route Map</h5>
            <p className="text-[11px] text-[#6B7280]">No verified locations available for this day yet.</p>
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
    <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
      <div className="relative">
        {!keyConfigured || mapError ? (
          <div className="flex h-[280px] flex-col items-center justify-center gap-3 bg-[#F6F8FA] px-5 text-center">
            <MapPin className="h-7 w-7 text-[#147D78]" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#1F2937]">
                {mapError || 'Interactive Google Map preview requires a Google Maps browser key.'}
              </p>
              <p className="text-[11px] text-[#6B7280]">
                {stops.length} verified stop{stops.length === 1 ? '' : 's'} planned for Day {day.day}. View turn-by-turn directions directly in Google Maps.
              </p>
            </div>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#147D78] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F5F5B]"
            >
              <Navigation className="h-3.5 w-3.5" />
              Open Day {day.day} Route on Google Maps
            </a>
          </div>
        ) : (
          <div ref={mapContainerRef} className="z-0 h-[360px] w-full sm:h-[390px] lg:h-[410px]" />
        )}

        {/* Floating Top-Right Action Pills */}
        <div className="pointer-events-none absolute right-2.5 top-2.5 z-10 flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => setDetailsExpanded((prev) => !prev)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB]/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#1F2937] shadow-md backdrop-blur-sm transition-colors hover:text-[#147D78]"
          >
            <Maximize2 className="h-3 w-3 text-[#6B7280]" />
            <span>{detailsExpanded ? 'Hide Route Details' : 'Expand Route Details'}</span>
            {detailsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB]/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#1F2937] shadow-md backdrop-blur-sm transition-colors hover:text-[#147D78]"
          >
            <Navigation className="h-3 w-3 text-[#147D78]" />
            <span>Directions on Google Maps</span>
          </a>
        </div>

        {/* Floating Bottom-Left Route Distance Pill */}
        <div className="pointer-events-none absolute bottom-3 left-2.5 z-10">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB]/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#1F2937] shadow-md backdrop-blur-sm">
            <Route className="h-3.5 w-3.5 text-[#147D78]" />
            <span>
              {totalDayDistanceKm > 0
                ? `Route: ${totalDayDistanceKm.toFixed(1)} km total distance`
                : `${stops.length} stop${stops.length === 1 ? '' : 's'} mapped`}
            </span>
          </div>
        </div>
      </div>

      {detailsExpanded && (
        <div className="border-t border-[#E5E7EB] bg-[#F6F8FA] p-3">
          <ol className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-white p-2.5 text-[11px]">
            {stops.map((stop) => {
              const isSelected = Boolean(selectedActivityId) && stop.id === selectedActivityId;
              return (
                <li key={stop.id}>
                  <button
                    type="button"
                    onClick={() => onSelectActivity?.(stop.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                      isSelected ? 'bg-[#147D78]/10 text-[#0F5F5B]' : 'text-[#1F2937] hover:bg-[#F6F8FA]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                        isSelected ? 'bg-[#0F5F5B]' : 'bg-[#147D78]'
                      }`}
                    >
                      {stop.order}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{stop.title}</span>
                    {stop.travelDistanceKm > 0 && (
                      <span className="shrink-0 text-[10px] text-[#6B7280]">
                        {stop.travelDistanceKm} km
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[10px] text-[#6B7280]">
            Stops are plotted sequentially using Google Maps coordinates.
          </p>
        </div>
      )}
    </section>
  );
}
