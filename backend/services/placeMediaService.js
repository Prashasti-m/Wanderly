const { resolveGooglePhotoUri } = require('./googlePlacesService');

const MEDIA_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MEDIA_TIMEOUT_MS = 5000;
const mediaCache = new Map();
const mediaInFlight = new Map();

const GENERIC_PLACE_WORDS = new Set([
  'the', 'and', 'of', 'in', 'at', 'to', 'for', 'a', 'an', 'near',
  'park', 'garden', 'gardens', 'museum', 'temple', 'church', 'mosque',
  'fort', 'palace', 'beach', 'falls', 'waterfall', 'viewpoint', 'view',
  'point', 'hill', 'hills', 'lake', 'river', 'island', 'market', 'road',
  'street', 'center', 'centre', 'restaurant', 'cafe', 'hotel', 'resort',
  'monument', 'memorial', 'statue', 'tower', 'bridge', 'gate', 'old', 'new',
]);

const NON_PHOTO_FILE_PATTERN = /\.(svg|pdf|ogg|ogv|webm|wav|mp3|tif|tiff)$/i;
const NON_PHOTO_NAME_PATTERN = /\b(locator|map|flag|coat[_ ]of[_ ]arms|logo|icon|emblem|seal|diagram|chart|stub|blank)\b/i;

function getCachedMedia(key) {
  const hit = mediaCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return hit.value;
}

function setCachedMedia(key, value) {
  mediaCache.set(key, { value, expiresAt: Date.now() + MEDIA_CACHE_TTL_MS });
  return value;
}

function stripHtml(raw) {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

/**
 * Checks whether a Wikipedia article title genuinely corresponds to the OSM attraction name.
 */
function isAttractionTitleMatch(placeName, wikiTitle) {
  const cleanPlace = String(placeName || '').toLowerCase().trim();
  const cleanWiki = String(wikiTitle || '').toLowerCase().trim();
  if (!cleanPlace || !cleanWiki) return false;
  if (cleanPlace === cleanWiki) return true;

  const placeTokens = normalizeTokens(cleanPlace);
  const wikiTokens = normalizeTokens(cleanWiki);
  if (!placeTokens.length || !wikiTokens.length) return false;

  const placeSpecific = placeTokens.filter((t) => !GENERIC_PLACE_WORDS.has(t));
  const wikiSet = new Set(wikiTokens);
  const placeSet = new Set(placeTokens);

  if (placeSpecific.length > 0) {
    const matchedSpecific = placeSpecific.filter((t) => wikiSet.has(t));
    // Require all or majority of distinctive words to match so city articles don't false-match
    if (matchedSpecific.length === 0) return false;
    const ratio = matchedSpecific.length / placeSpecific.length;
    if (ratio < 0.6) return false;
  }

  const shared = placeTokens.filter((t) => wikiSet.has(t)).length;
  const union = new Set([...placeSet, ...wikiSet]).size;
  return shared >= 2 || (shared >= 1 && shared / union >= 0.45);
}

function isUsablePhotoTitle(fileTitle, mime = '') {
  const title = String(fileTitle || '');
  if (!title) return false;
  if (NON_PHOTO_FILE_PATTERN.test(title) || NON_PHOTO_NAME_PATTERN.test(title)) return false;
  if (mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(mime)) return false;
  return true;
}

async function fetchMediaJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MEDIA_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': process.env.WANDERLY_USER_AGENT || 'Wanderly/1.0 (travel itinerary media)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCommonsImageMetadata(commonsFileTitle) {
  const normalizedTitle = commonsFileTitle.startsWith('File:')
    ? commonsFileTitle
    : `File:${commonsFileTitle}`;
  if (!isUsablePhotoTitle(normalizedTitle)) return null;

  const endpoint = (process.env.WIKIMEDIA_COMMONS_API_URL || 'https://commons.wikimedia.org/w/api.php').trim();
  const url = new URL(endpoint);
  url.searchParams.set('action', 'query');
  url.searchParams.set('titles', normalizedTitle);
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|extmetadata|mime');
  url.searchParams.set('iiurlwidth', '800');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const payload = await fetchMediaJson(url);
  const pages = payload?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;
  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info || !isUsablePhotoTitle(normalizedTitle, info.mime)) return null;

  const imageUrl = info.thumburl || info.url || '';
  if (!imageUrl || !imageUrl.startsWith('https://')) return null;

  const meta = info.extmetadata || {};
  const artist = stripHtml(meta.Artist?.value || meta.Credit?.value || '');
  const license = stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || '');

  return {
    image: imageUrl,
    imageAttribution: artist ? `${artist} via Wikimedia Commons` : 'Wikimedia Commons',
    imageLicense: license || 'Wikimedia Commons',
    imageSourceUrl: info.descriptionurl || '',
  };
}

function parseWikipediaTag(tag) {
  const raw = String(tag || '').trim();
  if (!raw) return null;
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 5) {
    const lang = raw.slice(0, colonIdx).toLowerCase();
    const title = raw.slice(colonIdx + 1).trim();
    if (/^[a-z]{2,3}$/.test(lang) && title) return { lang, title };
  }
  return { lang: 'en', title: raw };
}

async function fetchWikipediaPageDetails(lang, title) {
  const baseHost = (process.env.WIKIPEDIA_API_HOST || `https://${lang}.wikipedia.org`).replace(/\/+$/, '');
  const url = new URL(`${baseHost}/w/api.php`);
  url.searchParams.set('action', 'query');
  url.searchParams.set('titles', title);
  url.searchParams.set('redirects', '1');
  url.searchParams.set('prop', 'pageimages|extracts|info');
  url.searchParams.set('piprop', 'thumbnail|name');
  url.searchParams.set('pithumbsize', '800');
  url.searchParams.set('exintro', '1');
  url.searchParams.set('explaintext', '1');
  url.searchParams.set('exsentences', '2');
  url.searchParams.set('inprop', 'url');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const payload = await fetchMediaJson(url);
  const pages = payload?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;
  const page = Object.values(pages)[0];
  if (!page || page.missing !== undefined) return null;

  const pageImageFile = page.pageimage || '';
  const thumbSource = page.thumbnail?.source || '';
  const summary = stripHtml(page.extract || '').slice(0, 280);
  const articleUrl = page.fullurl || '';

  if (pageImageFile && isUsablePhotoTitle(pageImageFile)) {
    const commonsMeta = await fetchCommonsImageMetadata(pageImageFile);
    if (commonsMeta) {
      return {
        ...commonsMeta,
        imageSourceUrl: commonsMeta.imageSourceUrl || articleUrl,
        summary,
      };
    }
  }

  if (thumbSource && thumbSource.startsWith('https://') && isUsablePhotoTitle(thumbSource)) {
    return {
      image: thumbSource,
      imageAttribution: 'Wikipedia / Wikimedia Commons',
      imageLicense: 'Wikimedia Commons',
      imageSourceUrl: articleUrl,
      summary,
    };
  }

  return summary ? { image: '', imageAttribution: '', imageLicense: '', imageSourceUrl: articleUrl, summary } : null;
}

async function fetchWikidataCommonsFilename(wikidataId) {
  const id = String(wikidataId || '').trim().toUpperCase();
  if (!/^Q\d+$/.test(id)) return '';
  const endpoint = (process.env.WIKIDATA_API_URL || 'https://www.wikidata.org/w/api.php').trim();
  const url = new URL(endpoint);
  url.searchParams.set('action', 'wbgetclaims');
  url.searchParams.set('entity', id);
  url.searchParams.set('property', 'P18');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const payload = await fetchMediaJson(url);
  const claims = payload?.claims?.P18;
  const file = claims?.[0]?.mainsnak?.datavalue?.value;
  return typeof file === 'string' ? file.trim() : '';
}

async function fetchWikipediaGeoMatch(place) {
  const baseHost = (process.env.WIKIPEDIA_API_HOST || 'https://en.wikipedia.org').replace(/\/+$/, '');
  const url = new URL(`${baseHost}/w/api.php`);
  url.searchParams.set('action', 'query');
  url.searchParams.set('list', 'geosearch');
  url.searchParams.set('gscoord', `${place.lat}|${place.lon}`);
  url.searchParams.set('gsradius', '1200');
  url.searchParams.set('gslimit', '6');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  const payload = await fetchMediaJson(url);
  const candidates = payload?.query?.geosearch;
  if (!Array.isArray(candidates) || !candidates.length) return null;

  const matched = candidates.find((entry) => isAttractionTitleMatch(place.name, entry.title));
  if (!matched) return null;

  return fetchWikipediaPageDetails('en', matched.title);
}

const EMPTY_MEDIA = {
  image: '',
  imageAttribution: '',
  imageLicense: '',
  imageSourceUrl: '',
  summary: '',
};

/**
 * Resolves a verified, attraction-matched photograph and summary from Wikipedia / Wikimedia Commons.
 * Never throws; returns empty fields when no verified match is found.
 */
async function resolvePlaceMedia(place) {
  if (!place || !place.name) return { ...EMPTY_MEDIA };
  if (process.env.PLACE_MEDIA_ENABLED === 'false') return { ...EMPTY_MEDIA };

  const cacheKey = `media:v2:${place.id || place.name}:${place.photoName || ''}:${place.wikipediaTag || ''}`;
  const hit = getCachedMedia(cacheKey);
  if (hit) return hit;
  if (mediaInFlight.has(cacheKey)) return mediaInFlight.get(cacheKey);

  const task = (async () => {
    try {
      // 1. Direct Google Places API (New) photo when photo resource name is present
      if (place.photoName) {
        const googlePhotoUrl = await resolveGooglePhotoUri(place.photoName);
        if (googlePhotoUrl) {
          return setCachedMedia(cacheKey, {
            ...EMPTY_MEDIA,
            image: googlePhotoUrl,
            imageAttribution: 'Google Maps Places Photo',
            imageLicense: 'Google Maps Platform',
            imageSourceUrl: place.googleMapsUri || place.sourceUrl || '',
          });
        }
      }

      // 2. Direct Wikimedia Commons tag if present
      if (place.commonsTag && /^File:/i.test(place.commonsTag)) {
        const directCommons = await fetchCommonsImageMetadata(place.commonsTag);
        if (directCommons?.image) {
          return setCachedMedia(cacheKey, { ...EMPTY_MEDIA, ...directCommons });
        }
      }

      // 2. Direct OSM wikipedia tag
      const wikiRef = parseWikipediaTag(place.wikipediaTag);
      if (wikiRef) {
        const wikiMedia = await fetchWikipediaPageDetails(wikiRef.lang, wikiRef.title);
        if (wikiMedia?.image) {
          return setCachedMedia(cacheKey, { ...EMPTY_MEDIA, ...wikiMedia });
        }
      }

      // 3. Direct OSM wikidata P18 image
      if (place.wikidataTag) {
        const file = await fetchWikidataCommonsFilename(place.wikidataTag);
        if (file) {
          const commonsMeta = await fetchCommonsImageMetadata(file);
          if (commonsMeta?.image) {
            return setCachedMedia(cacheKey, { ...EMPTY_MEDIA, ...commonsMeta });
          }
        }
      }

      // 4. Coordinate-bounded Wikipedia GeoSearch with strict title matching
      if (Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
        const geoMatch = await fetchWikipediaGeoMatch(place);
        if (geoMatch) {
          return setCachedMedia(cacheKey, { ...EMPTY_MEDIA, ...geoMatch });
        }
      }

      return setCachedMedia(cacheKey, { ...EMPTY_MEDIA });
    } catch {
      return { ...EMPTY_MEDIA };
    } finally {
      mediaInFlight.delete(cacheKey);
    }
  })();

  mediaInFlight.set(cacheKey, task);
  return task;
}

/**
 * Enriches selected places in small concurrent batches so external API rate limits are respected.
 */
async function enrichPlacesWithMedia(places = []) {
  const unique = [...new Map(places.filter(Boolean).map((p) => [p.id || p.name, p])).values()];
  const results = new Map();
  const CONCURRENCY = 4;

  for (let i = 0; i < unique.length; i += CONCURRENCY) {
    const batch = unique.slice(i, i + CONCURRENCY);
    const resolved = await Promise.all(batch.map((place) => resolvePlaceMedia(place)));
    batch.forEach((place, idx) => {
      results.set(place.id || place.name, resolved[idx]);
    });
  }
  return results;
}

module.exports = {
  resolvePlaceMedia,
  enrichPlacesWithMedia,
  _testOnly: {
    isAttractionTitleMatch,
    isUsablePhotoTitle,
    parseWikipediaTag,
    resetCache() {
      mediaCache.clear();
      mediaInFlight.clear();
    },
  },
};
