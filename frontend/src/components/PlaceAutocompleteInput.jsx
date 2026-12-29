import React, { useEffect, useRef } from 'react';
import { isGoogleMapsConfigured, loadGoogleMaps } from '../services/googleMapsLoader';

/**
 * Text input enhanced with Google Places Autocomplete when `VITE_GOOGLE_MAPS_API_KEY` is configured.
 * Falls back transparently to standard input when unavailable.
 */
export default function PlaceAutocompleteInput({
  id,
  value = '',
  onChange,
  onPlaceSelected,
  placeholder = '',
  maxLength = 120,
  className = '',
  types,
}) {
  const inputRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onPlaceSelectedRef = useRef(onPlaceSelected);
  onChangeRef.current = onChange;
  onPlaceSelectedRef.current = onPlaceSelected;

  useEffect(() => {
    if (!isGoogleMapsConfigured() || !inputRef.current) return undefined;

    let cancelled = false;
    let listener = null;

    loadGoogleMaps()
      .then((googleObj) => {
        if (cancelled || !googleObj?.maps?.places?.Autocomplete || !inputRef.current) return;
        const options = {
          fields: ['place_id', 'name', 'formatted_address', 'geometry'],
        };
        if (Array.isArray(types) && types.length > 0) {
          options.types = types;
        }
        const autocomplete = new googleObj.maps.places.Autocomplete(inputRef.current, options);
        listener = autocomplete.addListener('place_changed', () => {
          const place = autocomplete.getPlace();
          const label = place?.formatted_address || place?.name || inputRef.current?.value || '';
          if (label) {
            onChangeRef.current?.(label);
            onPlaceSelectedRef.current?.({
              label,
              name: place?.name || label,
              placeId: place?.place_id || '',
              lat: place?.geometry?.location?.lat?.() ?? null,
              lon: place?.geometry?.location?.lng?.() ?? null,
            });
          }
        });
      })
      .catch(() => {
        // Keep manual typing functional if Google Maps JS fails to load
      });

    return () => {
      cancelled = true;
      if (listener && typeof listener.remove === 'function') {
        listener.remove();
      }
    };
  }, [types]);

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      maxLength={maxLength}
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
      autoComplete="off"
      className={className}
    />
  );
}
