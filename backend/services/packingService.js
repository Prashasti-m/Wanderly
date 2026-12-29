const crypto = require('crypto');
const { getTripWeather } = require('./weatherService');

const PACKING_CATEGORIES = [
  'Clothing',
  'Travel Essentials',
  'Electronics',
  'Personal Care',
  'Documents',
];

const GEMINI_PACKING_TIMEOUT_MS = 10000;

function normalizeItemKey(name) {
  return String(name || '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function durationDaysForTrip(trip) {
  const start = Date.parse(`${trip.startDate}T00:00:00Z`);
  const end = Date.parse(`${trip.endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 1;
  return Math.max(1, Math.round((end - start) / 86400000) + 1);
}

function collectGroupPreferenceTokens(trip) {
  const tokens = new Set();
  const addAll = (list) => {
    for (const item of list || []) {
      String(item || '')
        .split(',')
        .map((part) => part.trim().toLocaleLowerCase())
        .filter(Boolean)
        .forEach((part) => tokens.add(part));
    }
  };
  addAll([trip.vibe]);
  addAll(trip.interests);
  for (const member of trip.members || []) {
    if (!member.preferencesSubmitted) continue;
    addAll([member.vibe]);
    addAll(member.interests);
    addAll(member.activityPreferences);
    addAll(member.foodPreferences);
    addAll(member.accommodationPreferences);
  }
  return tokens;
}

function hasAnyToken(tokens, keywords) {
  for (const token of tokens) {
    if (keywords.some((kw) => token.includes(kw))) return true;
  }
  return false;
}

function buildDeterministicPackingItems(trip, weatherMeta) {
  const days = durationDaysForTrip(trip);
  const tokens = collectGroupPreferenceTokens(trip);
  const meta = weatherMeta || {};
  const hasWeather = meta.source && meta.source !== 'unavailable' &&
    Number.isFinite(meta.tempMinC) && Number.isFinite(meta.tempMaxC);
  const weatherSource = meta.source === 'historical_seasonal_average' ? 'climate' : (hasWeather ? 'weather' : 'default');
  const tempMin = hasWeather ? Number(meta.tempMinC) : 18;
  const tempMax = hasWeather ? Number(meta.tempMaxC) : 24;
  const isCold = hasWeather && tempMin < 12;
  const isVeryCold = hasWeather && tempMin < 6;
  const isCool = hasWeather && tempMin >= 12 && tempMin < 18;
  const isHot = hasWeather && tempMax >= 28;
  const isRainy = hasWeather && (
    (Number.isFinite(meta.precipitationMm) && meta.precipitationMm >= 2) ||
    (Number.isFinite(meta.rainProbabilityMax) && meta.rainProbabilityMax >= 35)
  );
  const isHighUv = hasWeather && ((Number.isFinite(meta.uvIndexMax) && meta.uvIndexMax >= 6) || tempMax >= 28);
  const isWindy = hasWeather && Number.isFinite(meta.windSpeedMaxKmh) && meta.windSpeedMaxKmh >= 28;

  const candidates = [];
  const push = (name, category, source, reason) => {
    candidates.push({ name, category, source, reason });
  };

  // Clothing scaled by duration & temperature
  const outfitCount = Math.min(10, days + 1);
  push(
    `Breathable tops & bottoms (${outfitCount} day-sets)`,
    'Clothing',
    hasWeather ? weatherSource : 'default',
    hasWeather ? `${Math.round(tempMin)}°C–${Math.round(tempMax)}°C over ${days} day${days === 1 ? '' : 's'}` : `${days}-day trip`
  );
  push('Comfortable walking shoes', 'Clothing', 'default', 'Daily sightseeing');

  if (isVeryCold) {
    push('Thermal base layers & warm socks', 'Clothing', weatherSource, `Cold lows near ${Math.round(tempMin)}°C`);
    push('Insulated winter jacket, gloves & beanie', 'Clothing', weatherSource, `Low temperatures (${Math.round(tempMin)}°C)`);
  } else if (isCold) {
    push('Warm sweater or fleece layer', 'Clothing', weatherSource, `Chilly lows near ${Math.round(tempMin)}°C`);
    push('Warm outer jacket', 'Clothing', weatherSource, `Cool evenings (${Math.round(tempMin)}°C)`);
  } else if (isCool || !hasWeather || isWindy) {
    push(
      isWindy ? 'Windproof light outer jacket' : 'Light layering jacket or cardigan',
      'Clothing',
      hasWeather ? weatherSource : 'default',
      isWindy ? `Wind gusts up to ${Math.round(meta.windSpeedMaxKmh)} km/h` : hasWeather ? `Cooler periods (${Math.round(tempMin)}°C)` : 'Versatile layering'
    );
  }

  if (isHot) {
    push('Lightweight cotton or linen outfits', 'Clothing', weatherSource, `Warm highs up to ${Math.round(tempMax)}°C`);
    push('Sun hat & UV-protective sunglasses', 'Travel Essentials', weatherSource, `Warm highs (${Math.round(tempMax)}°C)`);
    push('Electrolyte hydration packets', 'Personal Care', weatherSource, `High daytime temperatures (${Math.round(tempMax)}°C)`);
  }

  if (isRainy) {
    const rainNote = meta.rainProbabilityMax != null
      ? `Rain probability ${Math.round(meta.rainProbabilityMax)}%`
      : `Precipitation ~${meta.precipitationMm} mm`;
    push('Compact umbrella or waterproof rain poncho', 'Travel Essentials', weatherSource, rainNote);
    push('Waterproof pouch for phone & documents', 'Travel Essentials', weatherSource, rainNote);
    push('Extra quick-dry socks', 'Clothing', weatherSource, rainNote);
  }

  // Activity & preference items
  if (hasAnyToken(tokens, ['hik', 'trail', 'trek', 'adventure', 'mountain'])) {
    push('Sturdy trail shoes & blister bandages', 'Clothing', 'activity', 'Hiking & outdoor trails');
  }
  if (hasAnyToken(tokens, ['beach', 'coast', 'swim', 'boat', 'island', 'lake'])) {
    push('Swimwear & quick-dry microfiber towel', 'Clothing', 'activity', 'Coastal / water activities');
  }
  if (hasAnyToken(tokens, ['photo', 'camera'])) {
    push('Extra memory card & lens cleaning cloth', 'Electronics', 'activity', 'Photography preference');
  }
  if (hasAnyToken(tokens, ['nature', 'forest', 'park', 'waterfall', 'safari']) || (isRainy && tempMax >= 22)) {
    push('Insect & mosquito repellent', 'Personal Care', hasWeather && isRainy ? weatherSource : 'activity', 'Outdoor / humid conditions');
  }

  // Core essentials & electronics
  push('Reusable water bottle & daypack', 'Travel Essentials', 'default', 'Day excursions');
  push('Universal travel adapter & powerbank', 'Electronics', 'default', 'Keep phones & maps charged');
  push('Phone charging cables', 'Electronics', 'default', 'Daily navigation');
  push(
    isHighUv ? 'SPF 50+ sunscreen & personal medications' : 'Sunscreen & personal medications',
    'Personal Care',
    isHighUv ? weatherSource : 'default',
    isHighUv ? `High UV index (${Math.round(meta.uvIndexMax || 6)}+)` : 'Health & sun protection'
  );
  push('Hand sanitizer & travel tissues', 'Personal Care', 'default', 'On-the-go hygiene');
  push('Government ID / passport & booking confirmations', 'Documents', 'default', 'Check-ins & transit');

  return candidates;
}

async function enrichWithGemini(trip, weatherMeta, existingNames) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || process.env.PACKING_GEMINI_ENRICH === 'false') return [];
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_PACKING_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{
            text: [
              'Suggest up to 4 practical, destination-specific packing items as JSON.',
              'Do NOT repeat generic items already in existingItems. Keep names short (2-6 words).',
              JSON.stringify({
                destination: trip.destination,
                dates: { start: trip.startDate, end: trip.endDate },
                weather: weatherMeta,
                preferences: [...collectGroupPreferenceTokens(trip)].slice(0, 12),
                existingItems: existingNames.slice(0, 20),
              }),
            ].join('\n\n'),
          }],
        }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 512,
          responseMimeType: 'application/json',
          responseJsonSchema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    name: { type: 'string' },
                    category: { type: 'string', enum: PACKING_CATEGORIES },
                    reason: { type: 'string' },
                  },
                  required: ['name', 'category', 'reason'],
                },
              },
            },
            required: ['items'],
          },
        },
      }),
    });
    if (!response.ok) return [];
    const payload = await response.json().catch(() => null);
    const text = payload?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
    if (!text) return [];
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed?.items)) return [];
    return parsed.items
      .filter((item) =>
        item && typeof item.name === 'string' && item.name.trim().length >= 2 &&
        PACKING_CATEGORIES.includes(item.category)
      )
      .slice(0, 4)
      .map((item) => ({
        name: item.name.trim().slice(0, 120),
        category: item.category,
        source: 'ai',
        reason: typeof item.reason === 'string' ? item.reason.trim().slice(0, 140) : 'Destination tip',
      }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Merges newly generated suggestions into an existing packing list while:
 * - Preserving all user-created items (`source === 'user'`)
 * - Preserving all packed items (`packed === true`) and retaining packed state on matching items
 * - Deduplicating items by normalized name
 */
function mergePackingLists(existingList = [], generatedItems = []) {
  const result = [];
  const seenKeys = new Set();
  const existingByKey = new Map();

  for (const item of existingList) {
    if (!item || !item.name) continue;
    const key = normalizeItemKey(item.name);
    if (!key) continue;
    existingByKey.set(key, item);
    if (item.source === 'user' || item.packed === true) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        result.push({
          id: item.id || `pack-${crypto.randomUUID()}`,
          name: String(item.name).trim().slice(0, 140),
          category: PACKING_CATEGORIES.includes(item.category) ? item.category : 'Travel Essentials',
          packed: item.packed === true,
          source: item.source || 'user',
          reason: item.reason || '',
          addedBy: item.addedBy || null,
          updatedAt: item.updatedAt || new Date(),
        });
      }
    }
  }

  for (const suggestion of generatedItems) {
    const key = normalizeItemKey(suggestion.name);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    const prior = existingByKey.get(key);
    result.push({
      id: prior?.id || `pack-${crypto.randomUUID()}`,
      name: String(suggestion.name).trim().slice(0, 140),
      category: PACKING_CATEGORIES.includes(suggestion.category) ? suggestion.category : 'Travel Essentials',
      packed: prior?.packed === true,
      source: suggestion.source || 'weather',
      reason: suggestion.reason || '',
      addedBy: null,
      updatedAt: new Date(),
    });
  }

  return result;
}

async function generateSmartPackingList(trip, weatherMeta, { enrich = false } = {}) {
  const deterministic = buildDeterministicPackingItems(trip, weatherMeta);
  let enriched = [];
  if (enrich) {
    enriched = await enrichWithGemini(trip, weatherMeta, deterministic.map((item) => item.name));
  }
  return mergePackingLists(trip.packingList || [], [...deterministic, ...enriched]);
}

async function applyWeatherAndPacking(trip, { enrich = false, reuseExistingWeather = false } = {}) {
  let weatherResult;
  if (reuseExistingWeather && trip.weatherMeta?.source && trip.weatherMeta.source !== 'unavailable') {
    weatherResult = {
      weatherSummary: trip.weatherSummary,
      weatherMeta: trip.weatherMeta,
      coords: trip.centerCoords || [],
    };
  } else {
    const knownCoords = trip.centerDestination === trip.destination ? trip.centerCoords : [];
    weatherResult = await getTripWeather({
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      knownCoords,
    });
  }
  trip.weatherSummary = weatherResult.weatherSummary;
  trip.weatherMeta = weatherResult.weatherMeta;
  if ((!trip.centerCoords || !trip.centerCoords.length || trip.centerDestination !== trip.destination) && weatherResult.coords?.length === 2) {
    trip.centerCoords = weatherResult.coords;
    trip.centerDestination = trip.destination;
  }
  trip.packingList = await generateSmartPackingList(trip, weatherResult.weatherMeta, { enrich });
  return trip;
}

module.exports = {
  PACKING_CATEGORIES,
  normalizeItemKey,
  buildDeterministicPackingItems,
  mergePackingLists,
  generateSmartPackingList,
  applyWeatherAndPacking,
};
