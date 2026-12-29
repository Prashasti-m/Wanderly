const DAY_ORDER = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const DAY_FULL_NAMES = {
  Su: 'Sunday',
  Mo: 'Monday',
  Tu: 'Tuesday',
  We: 'Wednesday',
  Th: 'Thursday',
  Fr: 'Friday',
  Sa: 'Saturday',
};

function parseTimeToMinutes(hhmm) {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 24 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

function formatMinutes12h(totalMinutes) {
  if (!Number.isFinite(totalMinutes)) return '';
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${suffix}`;
}

function expandDayToken(token) {
  const clean = token.trim();
  if (!clean) return [];
  const rangeMatch = clean.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)\s*-\s*(Mo|Tu|We|Th|Fr|Sa|Su)$/i);
  if (rangeMatch) {
    const start = DAY_ORDER.findIndex((d) => d.toLowerCase() === rangeMatch[1].toLowerCase());
    const end = DAY_ORDER.findIndex((d) => d.toLowerCase() === rangeMatch[2].toLowerCase());
    if (start === -1 || end === -1) return [];
    const days = [];
    let cursor = start;
    for (let guard = 0; guard < 7; guard += 1) {
      days.push(DAY_ORDER[cursor]);
      if (cursor === end) break;
      cursor = (cursor + 1) % 7;
    }
    return days;
  }
  const single = DAY_ORDER.find((d) => d.toLowerCase() === clean.toLowerCase());
  return single ? [single] : [];
}

function expandDaySet(daySpec) {
  if (!daySpec || !daySpec.trim()) return [...DAY_ORDER];
  const parts = daySpec.split(',').map((p) => p.trim()).filter(Boolean);
  const days = new Set();
  for (const part of parts) {
    if (/^(PH|SH)$/i.test(part)) continue;
    for (const d of expandDayToken(part)) {
      days.add(d);
    }
  }
  return days.size ? [...days] : [];
}

/**
 * Parses weekday opening-hours strings into structured schedules.
 * Returns { verified, raw, label, operatingDays, scheduleByDay }.
 */
function parseOpeningHours(rawHours) {
  const raw = typeof rawHours === 'string' ? rawHours.trim() : '';
  if (!raw) {
    return {
      verified: false,
      raw: '',
      label: 'Hours not verified',
      operatingDays: '',
      scheduleByDay: null,
    };
  }

  if (/^24\/7$/i.test(raw)) {
    const scheduleByDay = Object.fromEntries(
      DAY_ORDER.map((d) => [d, [{ openMinutes: 0, closeMinutes: 1440 }]])
    );
    return {
      verified: true,
      raw,
      label: 'Open 24 hours (Daily)',
      operatingDays: 'Daily (24/7)',
      scheduleByDay,
    };
  }

  const rules = raw.split(';').map((r) => r.trim()).filter(Boolean);
  const scheduleByDay = Object.fromEntries(DAY_ORDER.map((d) => [d, null]));
  let parsedAny = false;

  for (const rule of rules) {
    if (/^PH\b/i.test(rule)) continue;
    const offMatch = rule.match(/^(?:([A-Za-z,\-\s]+)\s+)?(off|closed)$/i);
    if (offMatch) {
      const targetDays = offMatch[1] ? expandDaySet(offMatch[1]) : [...DAY_ORDER];
      for (const d of targetDays) {
        scheduleByDay[d] = [];
      }
      parsedAny = true;
      continue;
    }

    const timeRuleMatch = rule.match(
      /^(?:((?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH))*)\s+)?(\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*)$/i
    );
    if (!timeRuleMatch) continue;

    const targetDays = timeRuleMatch[1] ? expandDaySet(timeRuleMatch[1]) : [...DAY_ORDER];
    if (!targetDays.length) continue;

    const ranges = [];
    for (const span of timeRuleMatch[2].split(',')) {
      const [openStr, closeStr] = span.split('-');
      const openMinutes = parseTimeToMinutes(openStr);
      const closeMinutes = parseTimeToMinutes(closeStr);
      if (openMinutes !== null && closeMinutes !== null && closeMinutes > openMinutes) {
        ranges.push({ openMinutes, closeMinutes });
      }
    }
    if (!ranges.length) continue;
    for (const d of targetDays) {
      scheduleByDay[d] = ranges;
    }
    parsedAny = true;
  }

  if (!parsedAny) {
    return {
      verified: true,
      raw,
      label: raw,
      operatingDays: '',
      scheduleByDay: null,
    };
  }

  const openDays = DAY_ORDER.filter((d) => Array.isArray(scheduleByDay[d]) && scheduleByDay[d].length > 0);
  const closedDays = DAY_ORDER.filter((d) => Array.isArray(scheduleByDay[d]) && scheduleByDay[d].length === 0);

  let operatingDays = '';
  if (openDays.length === 7) {
    operatingDays = 'Daily';
  } else if (openDays.length > 0 && closedDays.length > 0) {
    operatingDays = `Closed ${closedDays.map((d) => DAY_FULL_NAMES[d]).join(', ')}`;
  } else if (openDays.length > 0) {
    operatingDays = openDays.map((d) => d).join(', ');
  }

  return {
    verified: true,
    raw,
    label: raw,
    operatingDays,
    scheduleByDay,
  };
}

function getWeekdayCode(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return DAY_ORDER[date.getUTCDay()];
}

function getWeekdayName(isoDate) {
  const code = getWeekdayCode(isoDate);
  return code ? DAY_FULL_NAMES[code] : '';
}

function isOpenOnDate(parsedHours, isoDate) {
  if (!parsedHours?.scheduleByDay) return true;
  const code = getWeekdayCode(isoDate);
  if (!code) return true;
  const windows = parsedHours.scheduleByDay[code];
  if (windows === null || windows === undefined) return true;
  return Array.isArray(windows) && windows.length > 0;
}

/**
 * Returns the opening/closing window [openMinutes, closeMinutes] for a date if verified.
 */
function getWindowsForDate(parsedHours, isoDate) {
  if (!parsedHours?.scheduleByDay) return null;
  const code = getWeekdayCode(isoDate);
  if (!code) return null;
  return parsedHours.scheduleByDay[code];
}

/**
 * Finds the earliest start minute >= desiredStartMinutes where a visit of durationMinutes
 * fits completely within an open window for isoDate. Returns null if it cannot fit.
 */
function fitVisitInOpeningHours(parsedHours, isoDate, desiredStartMinutes, durationMinutes) {
  const windows = getWindowsForDate(parsedHours, isoDate);
  if (!windows) return desiredStartMinutes;
  if (Array.isArray(windows) && windows.length === 0) return null;

  for (const win of windows) {
    const start = Math.max(desiredStartMinutes, win.openMinutes);
    if (start + durationMinutes <= win.closeMinutes) {
      return start;
    }
  }
  return null;
}

/**
 * Parses Google Places API (New) `regularOpeningHours` object (`periods`, `weekdayDescriptions`)
 * into Wanderly's normalized weekday schedule format.
 */
function parseGoogleOpeningHours(regularOpeningHours) {
  if (!regularOpeningHours || typeof regularOpeningHours !== 'object') {
    return {
      verified: false,
      raw: '',
      label: 'Hours not verified',
      operatingDays: '',
      scheduleByDay: null,
    };
  }

  const periods = Array.isArray(regularOpeningHours.periods) ? regularOpeningHours.periods : [];
  const descriptions = Array.isArray(regularOpeningHours.weekdayDescriptions)
    ? regularOpeningHours.weekdayDescriptions.map((line) => String(line || '').trim()).filter(Boolean)
    : [];

  // Google marks 24/7 places with a single open period { day: 0, hour: 0, minute: 0 } without `close`.
  if (periods.length === 1 && periods[0]?.open && !periods[0]?.close && Number(periods[0].open.hour) === 0 && Number(periods[0].open.minute) === 0) {
    const scheduleByDay = Object.fromEntries(
      DAY_ORDER.map((d) => [d, [{ openMinutes: 0, closeMinutes: 1440 }]])
    );
    return {
      verified: true,
      raw: '24/7',
      label: 'Open 24 hours (Daily)',
      operatingDays: 'Daily (24/7)',
      scheduleByDay,
    };
  }

  const scheduleByDay = Object.fromEntries(DAY_ORDER.map((d) => [d, []]));
  let parsedAny = false;

  for (const period of periods) {
    const openDayIdx = Number(period?.open?.day);
    const openHour = Number(period?.open?.hour);
    const openMin = Number(period?.open?.minute ?? 0);
    if (!Number.isInteger(openDayIdx) || openDayIdx < 0 || openDayIdx > 6 || !Number.isFinite(openHour)) {
      continue;
    }
    const dayCode = DAY_ORDER[openDayIdx];
    const openMinutes = openHour * 60 + openMin;

    let closeMinutes = 1440;
    if (period?.close && Number.isFinite(Number(period.close.hour))) {
      const closeDayIdx = Number(period.close.day ?? openDayIdx);
      const closeHour = Number(period.close.hour);
      const closeMin = Number(period.close.minute ?? 0);
      const rawClose = closeHour * 60 + closeMin;
      closeMinutes = closeDayIdx === openDayIdx && rawClose > openMinutes ? rawClose : 1440;
    }

    if (closeMinutes > openMinutes) {
      scheduleByDay[dayCode].push({ openMinutes, closeMinutes });
      parsedAny = true;
    }
  }

  if (!parsedAny && !descriptions.length) {
    return {
      verified: false,
      raw: '',
      label: 'Hours not verified',
      operatingDays: '',
      scheduleByDay: null,
    };
  }

  const openDays = parsedAny
    ? DAY_ORDER.filter((d) => Array.isArray(scheduleByDay[d]) && scheduleByDay[d].length > 0)
    : [];
  const closedDays = parsedAny
    ? DAY_ORDER.filter((d) => Array.isArray(scheduleByDay[d]) && scheduleByDay[d].length === 0)
    : [];

  let operatingDays = '';
  if (openDays.length === 7) {
    operatingDays = 'Daily';
  } else if (openDays.length > 0 && closedDays.length > 0) {
    operatingDays = `Closed ${closedDays.map((d) => DAY_FULL_NAMES[d]).join(', ')}`;
  } else if (openDays.length > 0) {
    operatingDays = openDays.join(', ');
  }

  const label = descriptions.length
    ? descriptions.slice(0, 2).join(' · ')
    : openDays.length
    ? openDays.map((code) => {
        const win = scheduleByDay[code][0];
        return `${code} ${formatMinutes12h(win.openMinutes)}–${formatMinutes12h(win.closeMinutes)}`;
      }).slice(0, 3).join('; ')
    : 'Hours verified';

  return {
    verified: true,
    raw: descriptions.join('; '),
    label,
    operatingDays,
    scheduleByDay: parsedAny ? scheduleByDay : null,
  };
}

module.exports = {
  parseOpeningHours,
  parseGoogleOpeningHours,
  formatMinutes12h,
  getWeekdayCode,
  getWeekdayName,
  isOpenOnDate,
  getWindowsForDate,
  fitVisitInOpeningHours,
};
