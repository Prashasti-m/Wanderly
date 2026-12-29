let loaderPromise = null;
let cachedKey = '';

export function getGoogleMapsBrowserKey() {
  return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

export function isGoogleMapsConfigured() {
  return Boolean(getGoogleMapsBrowserKey());
}

/**
 * Loads Google Maps JavaScript API (with `places` library) once per page session.
 * Never throws when unconfigured; returns `null` so callers can show a clean fallback.
 */
export function loadGoogleMaps() {
  const apiKey = getGoogleMapsBrowserKey();
  if (!apiKey || typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  if (window.google?.maps?.places) {
    return Promise.resolve(window.google);
  }

  if (loaderPromise && cachedKey === apiKey) {
    return loaderPromise;
  }

  cachedKey = apiKey;
  loaderPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector('script[data-wanderly-gmaps="true"]');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.google || null), { once: true });
      existingScript.addEventListener('error', () => {
        loaderPromise = null;
        reject(new Error('Google Maps JavaScript API failed to load.'));
      }, { once: true });
      return;
    }

    const callbackName = `__wanderlyGoogleMapsReady_${Date.now()}`;
    window[callbackName] = () => {
      delete window[callbackName];
      resolve(window.google || null);
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&callback=${callbackName}`;
    script.async = true;
    script.defer = true;
    script.dataset.wanderlyGmaps = 'true';
    script.onerror = () => {
      delete window[callbackName];
      loaderPromise = null;
      reject(new Error('Unable to load Google Maps JavaScript API.'));
    };
    document.head.appendChild(script);
  });

  return loaderPromise;
}
