const { geocodeDestination } = require('./itineraryResearchService');

const WEATHER_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FORECAST_HORIZON_DAYS = 16;
const HISTORICAL_YEARS_COUNT = 3;
const ARCHIVE_LAG_DAYS = 5;
const WEATHER_TIMEOUT_MS = 9000;
const WEATHER_MAX_RETRIES = 2;
const WEATHER_RETRY_BASE_MS = 350;

const weatherCache = new Map();
const weatherInFlight = new Map();

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function enumerateDates(startDate, endDate, maxDays = 31) {
  const dates = [];
  let cursor = startDate;
  while (cursor <= endDate && dates.length < maxDays) {
    dates.push(cursor);
    cursor = addDaysIso(cursor, 1);
  }
  return dates;
}

function shiftIsoYear(isoDate, targetYear) {
  const [, month, day] = isoDate.split('-').map(Number);
  // Clamp Feb 29 safely to Feb 28 in non-leap years.
  const maxDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  const safeDay = Math.min(day, maxDay);
  return new Date(Date.UTC(targetYear, month - 1, safeDay)).toISOString().slice(0, 10);
}

function priorYearsForRange(startIso, endIso, todayIso, count = HISTORICAL_YEARS_COUNT) {
  const cutoffIso = addDaysIso(todayIso, -ARCHIVE_LAG_DAYS);
  const startYear = Number(startIso.slice(0, 4));
  const endYear = Number(endIso.slice(0, 4));
  const yearSpan = Math.max(0, endYear - startYear);
  const todayYear = Number(todayIso.slice(0, 4));
  const years = [];
  let candidateYear = Math.min(startYear, todayYear);
  while (years.length < count && candidateYear >= 1950) {
    const shiftedEnd = shiftIsoYear(endIso, candidateYear + yearSpan);
    if (shiftedEnd <= cutoffIso) {
      years.push(candidateYear);
    }
    candidateYear -= 1;
  }
  return years;
}

function retryDelayMs(response, attempt) {
  const retryAfter = response?.headers?.get?.('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(2500, Math.max(100, seconds * 1000));
    }
  }
  return Math.min(2000, WEATHER_RETRY_BASE_MS * (2 ** attempt));
}

async function fetchWeatherJson(url) {
  let lastError;
  for (let attempt = 0; attempt <= WEATHER_MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WEATHER_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (weather planning)',
          Accept: 'application/json',
        },
      });
      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        let detail = '';
        if (errorBody) {
          try {
            const parsed = JSON.parse(errorBody);
            detail = String(parsed?.reason || parsed?.error?.message || parsed?.message || '').trim();
          } catch {
            detail = errorBody.replace(/\s+/g, ' ').trim();
          }
        }
        const suffix = detail ? `: ${detail.slice(0, 180)}` : '';
        const httpError = new Error(`Weather API HTTP ${response.status}${suffix}`);
        httpError.statusCode = response.status;
        if ((response.status === 429 || response.status >= 500) && attempt < WEATHER_MAX_RETRIES) {
          lastError = httpError;
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs(response, attempt)));
          continue;
        }
        throw httpError;
      }
      return await response.json();
    } catch (error) {
      if (error.name === 'AbortError') {
        lastError = new Error('Weather API request timed out');
        lastError.statusCode = 504;
      } else {
        lastError = error;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('Weather API request failed');
}

function describeWeatherCode(code) {
  if (!Number.isFinite(code)) return '';
  if (code === 0) return 'Clear sky';
  if (code <= 3) return code === 1 ? 'Mainly clear' : code === 2 ? 'Partly cloudy' : 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return code >= 65 ? 'Heavy rain' : 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return code === 82 ? 'Violent rain showers' : 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed conditions';
}

function summarizeDayCondition({ source = 'live_forecast', weatherCode, rainProbabilityMax, precipitationMm, windSpeedMaxKmh, tempMaxC, tempMinC }) {
  const isHistorical = source === 'historical_seasonal_average';
  const codeText = isHistorical ? '' : describeWeatherCode(weatherCode);
  const parts = [];
  if (isHistorical) {
    if (Number.isFinite(rainProbabilityMax) && rainProbabilityMax >= 40) {
      parts.push(`Seasonal avg: wet in ~${Math.round(rainProbabilityMax)}% of prior years`);
    } else if (Number.isFinite(precipitationMm) && precipitationMm >= 2) {
      parts.push(`Seasonal avg: ~${Number(precipitationMm.toFixed(1))} mm precipitation`);
    } else {
      parts.push('Seasonal avg: typically dry');
    }
  } else {
    if (codeText) parts.push(codeText);
    if (Number.isFinite(rainProbabilityMax) && rainProbabilityMax >= 40) {
      parts.push(`${Math.round(rainProbabilityMax)}% rain chance`);
    } else if (Number.isFinite(precipitationMm) && precipitationMm >= 2) {
      parts.push(`${Number(precipitationMm.toFixed(1))} mm precipitation`);
    }
  }
  if (Number.isFinite(windSpeedMaxKmh) && windSpeedMaxKmh >= 30) {
    parts.push(`${isHistorical ? 'avg peak winds' : 'winds'} up to ${Math.round(windSpeedMaxKmh)} km/h`);
  }
  if (Number.isFinite(tempMinC) && Number.isFinite(tempMaxC)) {
    parts.push(`${Math.round(tempMinC)}–${Math.round(tempMaxC)}°C`);
  }
  return parts.join(', ') || (isHistorical ? 'Historical seasonal data available' : 'Weather data available');
}

function extractDailyRows(daily, source) {
  if (!daily || !Array.isArray(daily.time) || !daily.time.length) return [];
  const basisLabel = source === 'historical_seasonal_average' ? 'Historical seasonal average' : 'Live forecast';
  return daily.time.map((date, idx) => {
    const tempMinC = Number.isFinite(daily.temperature_2m_min?.[idx]) ? Number(daily.temperature_2m_min[idx].toFixed(1)) : null;
    const tempMaxC = Number.isFinite(daily.temperature_2m_max?.[idx]) ? Number(daily.temperature_2m_max[idx].toFixed(1)) : null;
    const precipitationMm = Number.isFinite(daily.precipitation_sum?.[idx]) ? Number(daily.precipitation_sum[idx].toFixed(1)) : null;
    const rainProbabilityMax = Number.isFinite(daily.precipitation_probability_max?.[idx]) ? Math.round(daily.precipitation_probability_max[idx]) : null;
    const uvIndexMax = Number.isFinite(daily.uv_index_max?.[idx]) ? Number(daily.uv_index_max[idx].toFixed(1)) : null;
    const windSpeedMaxKmh = Number.isFinite(daily.wind_speed_10m_max?.[idx]) ? Number(daily.wind_speed_10m_max[idx].toFixed(1)) : null;
    const weatherCode = Number.isFinite(daily.weather_code?.[idx]) ? daily.weather_code[idx] : null;
    return {
      date,
      source,
      basisLabel,
      tempMinC,
      tempMaxC,
      precipitationMm,
      rainProbabilityMax,
      uvIndexMax,
      windSpeedMaxKmh,
      weatherCode,
      condition: summarizeDayCondition({ source, weatherCode, rainProbabilityMax, precipitationMm, windSpeedMaxKmh, tempMaxC, tempMinC }),
    };
  });
}

function aggregateDailyRows(daily, source = 'live_forecast') {
  if (!daily || !Array.isArray(daily.time) || !daily.time.length) return null;
  const mins = (daily.temperature_2m_min || []).filter(Number.isFinite);
  const maxs = (daily.temperature_2m_max || []).filter(Number.isFinite);
  const precips = (daily.precipitation_sum || []).filter(Number.isFinite);
  const probs = (daily.precipitation_probability_max || []).filter(Number.isFinite);
  const uvs = (daily.uv_index_max || []).filter(Number.isFinite);
  const winds = (daily.wind_speed_10m_max || []).filter(Number.isFinite);
  if (!mins.length || !maxs.length) return null;

  const wetDays = precips.filter((mm) => mm >= 1).length;
  return {
    days: daily.time.length,
    dailyRows: extractDailyRows(daily, source),
    tempMinC: Math.min(...mins),
    tempMaxC: Math.max(...maxs),
    avgMinC: mins.reduce((a, b) => a + b, 0) / mins.length,
    avgMaxC: maxs.reduce((a, b) => a + b, 0) / maxs.length,
    avgDailyPrecipMm: precips.length ? precips.reduce((a, b) => a + b, 0) / precips.length : 0,
    totalPrecipMm: precips.length ? precips.reduce((a, b) => a + b, 0) : 0,
    wetDayRatio: precips.length ? wetDays / precips.length : 0,
    rainProbabilityMax: probs.length ? Math.max(...probs) : null,
    uvIndexMax: uvs.length ? Math.max(...uvs) : null,
    windSpeedMaxKmh: winds.length ? Math.max(...winds) : null,
  };
}

function formatWeatherSummary(meta) {
  if (!meta || meta.source === 'unavailable' || !Number.isFinite(meta.tempMinC) || !Number.isFinite(meta.tempMaxC)) {
    return 'Weather unavailable · Pack versatile layers for your trip dates';
  }
  const minStr = `${Math.round(meta.tempMinC)}°C`;
  const maxStr = `${Math.round(meta.tempMaxC)}°C`;
  const cues = [];
  if (meta.rainProbabilityMax !== null && meta.rainProbabilityMax >= 35) {
    cues.push(`Rain risk ${Math.round(meta.rainProbabilityMax)}%`);
  } else if (meta.precipitationMm !== null && meta.precipitationMm >= 2) {
    cues.push('Rain expected');
  } else {
    cues.push('Mostly dry');
  }
  if (meta.tempMinC < 12) cues.push('Cold layers needed');
  else if (meta.tempMaxC >= 30) cues.push('Warm & sunny');
  if (meta.uvIndexMax !== null && meta.uvIndexMax >= 6) cues.push(`High UV (${Math.round(meta.uvIndexMax)})`);
  return `${meta.label} · ${minStr} – ${maxStr} · ${cues.join(' · ')}`;
}

async function fetchForecastSegment(lat, lon, startDate, endDate) {
  const base = (process.env.OPEN_METEO_FORECAST_URL || 'https://api.open-meteo.com/v1/forecast').trim();
  const url = new URL(base);
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set('start_date', startDate);
  url.searchParams.set('end_date', endDate);
  url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max,weather_code');
  url.searchParams.set('timezone', 'auto');
  const payload = await fetchWeatherJson(url);
  return aggregateDailyRows(payload?.daily, 'live_forecast');
}

function averageHistoricalDailyRows(validSamples, targetDates) {
  return targetDates.map((date, idx) => {
    const dayRows = validSamples.map((sample) => sample.dailyRows?.[idx]).filter(Boolean);
    const mins = dayRows.map((row) => row.tempMinC).filter(Number.isFinite);
    const maxs = dayRows.map((row) => row.tempMaxC).filter(Number.isFinite);
    const precips = dayRows.map((row) => row.precipitationMm).filter(Number.isFinite);
    const winds = dayRows.map((row) => row.windSpeedMaxKmh).filter(Number.isFinite);
    const tempMinC = mins.length ? Number((mins.reduce((a, b) => a + b, 0) / mins.length).toFixed(1)) : null;
    const tempMaxC = maxs.length ? Number((maxs.reduce((a, b) => a + b, 0) / maxs.length).toFixed(1)) : null;
    const precipitationMm = precips.length ? Number((precips.reduce((a, b) => a + b, 0) / precips.length).toFixed(1)) : null;
    const rainProbabilityMax = precips.length
      ? Math.round((precips.filter((mm) => mm >= 1).length / precips.length) * 100)
      : null;
    const windSpeedMaxKmh = winds.length ? Number((winds.reduce((a, b) => a + b, 0) / winds.length).toFixed(1)) : null;
    const wetDays = precips.filter((mm) => mm >= 1).length;
    const weatherCode = precips.length && wetDays >= Math.ceil(precips.length / 2) ? 61 : null;
    return {
      date,
      source: 'historical_seasonal_average',
      basisLabel: 'Historical seasonal average',
      tempMinC,
      tempMaxC,
      precipitationMm,
      rainProbabilityMax,
      uvIndexMax: Number.isFinite(tempMaxC) && tempMaxC >= 27 ? 7 : null,
      windSpeedMaxKmh,
      weatherCode,
      condition: summarizeDayCondition({
        source: 'historical_seasonal_average',
        weatherCode,
        rainProbabilityMax,
        precipitationMm,
        windSpeedMaxKmh,
        tempMaxC,
        tempMinC,
      }),
    };
  });
}

async function fetchHistoricalSegment(lat, lon, startDate, endDate, todayIso) {
  const base = (process.env.OPEN_METEO_ARCHIVE_URL || 'https://archive-api.open-meteo.com/v1/archive').trim();
  const years = priorYearsForRange(startDate, endDate, todayIso, HISTORICAL_YEARS_COUNT);
  if (!years.length) return null;

  const yearSpan = Math.max(0, Number(endDate.slice(0, 4)) - Number(startDate.slice(0, 4)));
  const valid = [];
  const failures = [];

  // Query sequentially to avoid triggering per-second rate limits on shared deployment IPs.
  for (const year of years) {
    const shiftedStart = shiftIsoYear(startDate, year);
    const shiftedEnd = shiftIsoYear(endDate, year + yearSpan);
    const url = new URL(base);
    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('start_date', shiftedStart);
    url.searchParams.set('end_date', shiftedEnd);
    url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,weather_code');
    url.searchParams.set('timezone', 'auto');
    try {
      const payload = await fetchWeatherJson(url);
      const aggregated = aggregateDailyRows(payload?.daily, 'historical_seasonal_average');
      if (aggregated) valid.push(aggregated);
    } catch (error) {
      failures.push(`${shiftedStart}..${shiftedEnd}: ${String(error.message || 'failed').slice(0, 120)}`);
    }
  }

  if (failures.length && !valid.length) {
    console.warn(`[Weather] Open-Meteo archive failed for all ${years.length} sampled years (${failures.join(' | ')})`);
  } else if (failures.length) {
    console.warn(`[Weather] Open-Meteo archive partial failure (${failures.join(' | ')})`);
  }
  if (!valid.length) return null;

  const targetDates = enumerateDates(startDate, endDate);
  const avgMinC = valid.reduce((sum, item) => sum + item.avgMinC, 0) / valid.length;
  const avgMaxC = valid.reduce((sum, item) => sum + item.avgMaxC, 0) / valid.length;
  const avgTotalPrecip = valid.reduce((sum, item) => sum + item.totalPrecipMm, 0) / valid.length;
  const avgWetRatio = valid.reduce((sum, item) => sum + item.wetDayRatio, 0) / valid.length;
  const maxWinds = valid.map((item) => item.windSpeedMaxKmh).filter(Number.isFinite);
  return {
    days: valid[0].days,
    dailyRows: averageHistoricalDailyRows(valid, targetDates),
    yearsSampled: valid.length,
    tempMinC: Number(avgMinC.toFixed(1)),
    tempMaxC: Number(avgMaxC.toFixed(1)),
    precipitationMm: Number(avgTotalPrecip.toFixed(1)),
    wetDayRatio: avgWetRatio,
    rainProbabilityMax: Math.round(avgWetRatio * 100),
    uvIndexMax: avgMaxC >= 27 ? 7 : null,
    windSpeedMaxKmh: maxWinds.length ? Number((maxWinds.reduce((a, b) => a + b, 0) / maxWinds.length).toFixed(1)) : null,
  };
}

async function geocodeWithOpenMeteo(destination) {
  const base = (process.env.OPEN_METEO_GEOCODING_URL || 'https://geocoding-api.open-meteo.com/v1/search').trim();
  const trimmed = String(destination || '').trim();
  if (!trimmed) throw new Error('Empty destination');
  const candidates = [trimmed];
  const leading = trimmed.split(',')[0]?.trim();
  if (leading && leading !== trimmed) candidates.push(leading);

  for (const name of candidates) {
    const url = new URL(base);
    url.searchParams.set('name', name);
    url.searchParams.set('count', '1');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');
    const payload = await fetchWeatherJson(url);
    const match = payload?.results?.[0];
    const lat = Number(match?.latitude);
    const lon = Number(match?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return { lat, lon };
    }
  }
  throw new Error(`Open-Meteo geocoding found no match for "${trimmed}"`);
}

async function resolveCoordinates(destination, knownCoords = []) {
  if (Array.isArray(knownCoords) && knownCoords.length === 2 &&
      Number.isFinite(Number(knownCoords[0])) && Number.isFinite(Number(knownCoords[1]))) {
    return { lat: Number(knownCoords[0]), lon: Number(knownCoords[1]) };
  }
  try {
    const point = await geocodeDestination(destination);
    return { lat: point.lat, lon: point.lon };
  } catch (nominatimError) {
    console.warn(`[Weather] Nominatim geocoding failed for "${destination}", trying Open-Meteo fallback: ${String(nominatimError.message || 'failed').slice(0, 140)}`);
    return geocodeWithOpenMeteo(destination);
  }
}

async function getTripWeather({ destination, startDate, endDate, knownCoords = [], todayIso = new Date().toISOString().slice(0, 10) }) {
  const unavailable = {
    weatherSummary: 'Weather unavailable · Pack versatile layers for your trip dates',
    weatherMeta: {
      source: 'unavailable',
      label: 'Weather unavailable',
      tempMinC: null,
      tempMaxC: null,
      precipitationMm: null,
      rainProbabilityMax: null,
      uvIndexMax: null,
      windSpeedMaxKmh: null,
      forecastDays: 0,
      historicalDays: 0,
      historicalYearsSampled: 0,
      fetchedAt: new Date(),
      attribution: 'Open-Meteo',
    },
    coords: Array.isArray(knownCoords) && knownCoords.length === 2 ? knownCoords : [],
    daily: [],
  };

  if (!destination || !startDate || !endDate || endDate < startDate) {
    return unavailable;
  }

  let coords;
  try {
    coords = await resolveCoordinates(destination, knownCoords);
  } catch (error) {
    console.warn(`[Weather] Could not resolve coordinates for "${destination}": ${String(error.message || 'failed').slice(0, 160)}`);
    return unavailable;
  }

  const cacheKey = `${coords.lat.toFixed(2)}:${coords.lon.toFixed(2)}:${startDate}:${endDate}:${todayIso}`;
  const cachedEntry = weatherCache.get(cacheKey);
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return cachedEntry.value;
  }
  if (weatherInFlight.has(cacheKey)) {
    return weatherInFlight.get(cacheKey);
  }

  const promise = (async () => {
    const horizonEnd = addDaysIso(todayIso, FORECAST_HORIZON_DAYS - 1);
    const allDates = enumerateDates(startDate, endDate);
    const forecastDates = allDates.filter((d) => d >= todayIso && d <= horizonEnd);
    const historicalDates = allDates.filter((d) => d < todayIso || d > horizonEnd);

    let forecastStats = null;
    if (forecastDates.length) {
      try {
        forecastStats = await fetchForecastSegment(
          coords.lat,
          coords.lon,
          forecastDates[0],
          forecastDates[forecastDates.length - 1]
        );
      } catch (error) {
        console.warn(`[Weather] Open-Meteo forecast failed: ${String(error.message || 'failed').slice(0, 140)}`);
      }
    }

    // If forecast failed for near-term dates, treat them as historical seasonal fallback.
    const effectiveHistoricalDates = forecastDates.length && !forecastStats
      ? allDates
      : historicalDates;

    let historicalStats = null;
    if (effectiveHistoricalDates.length) {
      try {
        historicalStats = await fetchHistoricalSegment(
          coords.lat,
          coords.lon,
          effectiveHistoricalDates[0],
          effectiveHistoricalDates[effectiveHistoricalDates.length - 1],
          todayIso
        );
      } catch (error) {
        console.warn(`[Weather] Open-Meteo archive failed: ${String(error.message || 'failed').slice(0, 140)}`);
      }
    }

    if (!forecastStats && !historicalStats) {
      return { ...unavailable, coords: [coords.lat, coords.lon] };
    }

    let source;
    let label;
    if (forecastStats && historicalStats) {
      source = 'mixed_forecast_and_seasonal';
      label = `Live forecast + ${historicalStats.yearsSampled}-yr seasonal average`;
    } else if (forecastStats) {
      source = 'live_forecast';
      label = 'Live forecast';
    } else {
      source = 'historical_seasonal_average';
      label = `Historical seasonal average (${historicalStats.yearsSampled}-yr)`;
    }

    const mins = [forecastStats?.tempMinC, historicalStats?.tempMinC].filter(Number.isFinite);
    const maxs = [forecastStats?.tempMaxC, historicalStats?.tempMaxC].filter(Number.isFinite);
    const precips = [forecastStats?.totalPrecipMm, historicalStats?.precipitationMm].filter(Number.isFinite);
    const probs = [forecastStats?.rainProbabilityMax, historicalStats?.rainProbabilityMax].filter(Number.isFinite);
    const uvs = [forecastStats?.uvIndexMax, historicalStats?.uvIndexMax].filter(Number.isFinite);
    const winds = [forecastStats?.windSpeedMaxKmh, historicalStats?.windSpeedMaxKmh].filter(Number.isFinite);

    const weatherMeta = {
      source,
      label,
      tempMinC: Number(Math.min(...mins).toFixed(1)),
      tempMaxC: Number(Math.max(...maxs).toFixed(1)),
      precipitationMm: precips.length ? Number(precips.reduce((a, b) => a + b, 0).toFixed(1)) : 0,
      rainProbabilityMax: probs.length ? Math.round(Math.max(...probs)) : null,
      uvIndexMax: uvs.length ? Number(Math.max(...uvs).toFixed(1)) : null,
      windSpeedMaxKmh: winds.length ? Number(Math.max(...winds).toFixed(1)) : null,
      forecastDays: forecastStats ? forecastDates.length : 0,
      historicalDays: historicalStats ? effectiveHistoricalDates.length : 0,
      historicalYearsSampled: historicalStats ? historicalStats.yearsSampled : 0,
      fetchedAt: new Date(),
      attribution: 'Open-Meteo',
    };
    const dailyByDate = new Map();
    for (const row of [...(historicalStats?.dailyRows || []), ...(forecastStats?.dailyRows || [])]) {
      if (row?.date) dailyByDate.set(row.date, row);
    }
    const daily = allDates.map((date) => dailyByDate.get(date)).filter(Boolean);
    const result = {
      weatherSummary: formatWeatherSummary(weatherMeta),
      weatherMeta,
      coords: [coords.lat, coords.lon],
      daily,
    };
    weatherCache.set(cacheKey, { value: result, expiresAt: Date.now() + WEATHER_CACHE_TTL_MS });
    return result;
  })();

  weatherInFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    if (weatherInFlight.get(cacheKey) === promise) weatherInFlight.delete(cacheKey);
  }
}

module.exports = {
  getTripWeather,
  _testOnly: {
    enumerateDates,
    priorYearsForRange,
    shiftIsoYear,
    formatWeatherSummary,
    resetCache() {
      weatherCache.clear();
      weatherInFlight.clear();
    },
  },
};
