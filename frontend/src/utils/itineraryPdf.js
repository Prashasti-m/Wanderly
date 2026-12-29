import { formatDate, formatDateRange, getTripDurationDays } from './formatters';

const PAGE_WIDTH = 210; // A4 portrait width (mm)
const PAGE_HEIGHT = 297; // A4 portrait height (mm)
const MARGIN_X = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const TOP_MARGIN = 16;
const CONTINUATION_TOP_Y = 20;
const BOTTOM_LIMIT = PAGE_HEIGHT - 16;

const COLORS = {
  teal: [8, 126, 131],
  tealDark: [6, 99, 103],
  tealSoft: [236, 247, 248],
  tealBorder: [189, 224, 226],
  navy: [23, 43, 77],
  body: [60, 76, 96],
  muted: [100, 116, 139],
  surface: [245, 249, 254],
  border: [218, 229, 240],
  cream: [255, 249, 240],
  creamBorder: [244, 214, 178],
  amber: [184, 96, 20],
  white: [255, 255, 255],
};

function sanitizePdfText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u20B9/g, 'INR ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[\u00B7\u2022]/g, '|')
    .replace(/\u2192/g, '->')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n?/g, '\n')
    // Keep printable ASCII and Latin-1 characters supported by jsPDF standard Helvetica.
    .replace(/[^\x0A\x20-\x7E\xA1-\xFF]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

function formatPdfCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'INR 0';
  return `INR ${Math.round(num).toLocaleString('en-IN')}`;
}

function formatTravelMinutes(minutes) {
  const val = Math.round(Number(minutes) || 0);
  if (val <= 0) return '';
  if (val < 60) return `${val} min`;
  const hrs = Math.floor(val / 60);
  const rem = val % 60;
  return rem ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function formatActivityCost(activity = {}) {
  const cost = Number(activity.cost);
  if (activity.priceStatus === 'unavailable') {
    return activity.priceNote
      ? `Price unavailable (${sanitizePdfText(activity.priceNote)})`
      : 'Price unavailable';
  }
  if (activity.priceStatus === 'verified' && cost === 0) {
    return activity.priceNote ? `Free entry (${sanitizePdfText(activity.priceNote)})` : 'Free entry';
  }
  if (!Number.isFinite(cost) || cost <= 0) {
    return 'Price unavailable';
  }
  return `Est. ${formatPdfCurrency(cost)} / person`;
}

function formatDayHeading(day, fallbackIndex) {
  const dayNum = Number.isFinite(Number(day?.day)) ? Number(day.day) : fallbackIndex + 1;
  const rawTitle = sanitizePdfText(day?.title || '');
  const stripped = rawTitle.replace(new RegExp(`^day\\s*${dayNum}\\s*[:\\-|.]\\s*`, 'i'), '').trim();
  return {
    label: `Day ${dayNum}`,
    title: stripped || rawTitle || `Day ${dayNum} Plan`,
  };
}

function formatStatusLabel(status) {
  if (status === 'Finalized') return 'Finalized - Approved by Group';
  if (status === 'Group Personalized') return 'Group Personalized';
  if (status === 'Preliminary') return 'Preliminary';
  return sanitizePdfText(status || 'Draft Itinerary');
}

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return sanitizePdfText(
    date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  );
}

function lineHeightFor(fontSize, multiplier = 1.38) {
  // jsPDF uses pt for fontSize and mm for coordinates; 1pt = 0.352778mm.
  return fontSize * 0.352778 * multiplier;
}

function splitLines(doc, text, maxWidth, fontSize, fontStyle = 'normal') {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  doc.setFont('helvetica', fontStyle);
  doc.setFontSize(fontSize);
  return doc.splitTextToSize(clean, maxWidth);
}

function setColor(doc, rgb, mode = 'text') {
  if (mode === 'fill') doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  else if (mode === 'draw') doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  else doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

function drawTextLines(doc, lines, x, y, fontSize, color, fontStyle = 'normal', multiplier = 1.38) {
  if (!lines.length) return y;
  doc.setFont('helvetica', fontStyle);
  doc.setFontSize(fontSize);
  setColor(doc, color, 'text');
  const lh = lineHeightFor(fontSize, multiplier);
  let cursor = y;
  for (const line of lines) {
    doc.text(line, x, cursor);
    cursor += lh;
  }
  return cursor;
}

/**
 * Generates a safe, readable download filename for a trip's itinerary PDF.
 * Example: Wanderly_Goa_Itinerary.pdf
 */
export function buildItineraryPdfFilename(trip) {
  const rawBase = sanitizePdfText(trip?.destination || trip?.name || 'Trip');
  const slug = rawBase
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return `Wanderly_${slug || 'Trip'}_Itinerary.pdf`;
}

function drawContinuationHeader(doc, tripTitle, destination) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  setColor(doc, COLORS.teal, 'text');
  doc.text('WANDERLY', MARGIN_X, 11);

  const label = [tripTitle, destination].filter(Boolean).join(' - ');
  if (label) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setColor(doc, COLORS.muted, 'text');
    const maxW = CONTENT_WIDTH - 24;
    const truncated = doc.splitTextToSize(label, maxW)[0] || label;
    doc.text(truncated, PAGE_WIDTH - MARGIN_X, 11, { align: 'right' });
  }

  setColor(doc, COLORS.border, 'draw');
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X, 13.5, PAGE_WIDTH - MARGIN_X, 13.5);
}

function drawPageFooters(doc, tripTitle) {
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    setColor(doc, COLORS.border, 'draw');
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_HEIGHT - 11.5, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    setColor(doc, COLORS.muted, 'text');
    const leftLabel = tripTitle
      ? `Wanderly Itinerary | ${tripTitle}`
      : 'Wanderly Travel Itinerary';
    doc.text(leftLabel.slice(0, 80), MARGIN_X, PAGE_HEIGHT - 7.5);
    doc.text(`Page ${page} of ${totalPages}`, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 7.5, {
      align: 'right',
    });
  }
}

/**
 * Builds a fresh jsPDF document from the currently displayed itinerary data.
 * Never caches results so regeneration always exports the latest itinerary.
 */
export async function createItineraryPdfDocument({
  trip = {},
  itinerary,
  itineraryMeta,
  groupSize,
} = {}) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const days = Array.isArray(itinerary)
    ? itinerary
    : Array.isArray(trip?.itinerary)
    ? trip.itinerary
    : [];
  const meta = itineraryMeta || trip?.itineraryMeta || {};
  const resolvedGroupSize = Number(groupSize) || Number(meta?.groupSize) || trip?.members?.length || 1;

  const tripTitle = sanitizePdfText(trip?.name || 'Travel Itinerary');
  const destination = sanitizePdfText(trip?.destination || '');
  const startingLocation = sanitizePdfText(trip?.startingLocation || '');
  const description = sanitizePdfText(trip?.description || '');
  const weatherSummary = sanitizePdfText(trip?.weatherSummary || '');
  const limitedNotice = sanitizePdfText(meta?.limitedAttractionsNotice || '');
  const hasDates = Boolean(trip?.startDate && trip?.endDate);
  const dateRangeLabel = hasDates
    ? sanitizePdfText(formatDateRange(trip.startDate, trip.endDate))
    : trip?.startDate
    ? sanitizePdfText(formatDate(trip.startDate))
    : 'Dates TBD';
  const durationDays = hasDates
    ? getTripDurationDays(trip.startDate, trip.endDate)
    : Math.max(days.length, 0);
  const durationLabel = durationDays > 0 ? `${durationDays} ${durationDays === 1 ? 'day' : 'days'}` : '';
  const totalStops = days.reduce((sum, day) => sum + (Array.isArray(day?.activities) ? day.activities.length : 0), 0);
  const generatedLabel = formatTimestamp(meta?.generatedAt || meta?.savedAt);
  const exportedLabel = formatTimestamp(new Date());

  doc.setProperties({
    title: `${tripTitle} - Wanderly Itinerary`,
    subject: destination ? `Travel itinerary for ${destination}` : 'Travel itinerary',
    author: 'Wanderly',
    creator: 'Wanderly',
  });

  let y = TOP_MARGIN;

  const addPage = () => {
    doc.addPage();
    drawContinuationHeader(doc, tripTitle, destination);
    y = CONTINUATION_TOP_Y;
  };

  const ensureSpace = (neededHeight) => {
    if (y + neededHeight > BOTTOM_LIMIT && y > CONTINUATION_TOP_Y + 2) {
      addPage();
      return true;
    }
    return false;
  };

  // --- Header Banner ---
  const titleLines = splitLines(doc, tripTitle, CONTENT_WIDTH - 14, 19, 'bold');
  const destLine = destination ? [destination] : [];
  const metaHeaderLine = sanitizePdfText(
    [
      durationLabel ? `${dateRangeLabel} (${durationLabel})` : dateRangeLabel,
      `${totalStops} ${totalStops === 1 ? 'activity' : 'activities'}`,
      `${resolvedGroupSize} ${resolvedGroupSize === 1 ? 'traveler' : 'travelers'}`,
    ]
      .filter(Boolean)
      .join('  |  ')
  );
  const metaHeaderLines = splitLines(doc, metaHeaderLine, CONTENT_WIDTH - 14, 9, 'normal');

  const bannerHeight =
    8 + // top pad + brand eyebrow
    6 +
    titleLines.length * lineHeightFor(19, 1.18) +
    (destLine.length ? 5.5 : 0) +
    metaHeaderLines.length * lineHeightFor(9, 1.3) +
    6; // bottom pad

  setColor(doc, COLORS.teal, 'fill');
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, bannerHeight, 3, 3, 'F');

  let bannerY = y + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setColor(doc, [205, 238, 240], 'text');
  const eyebrow = sanitizePdfText(
    `WANDERLY TRAVEL ITINERARY${meta?.status ? `  |  ${formatStatusLabel(meta.status).toUpperCase()}` : ''}`
  );
  doc.text(eyebrow, MARGIN_X + 7, bannerY);
  bannerY += 7.5;

  bannerY = drawTextLines(doc, titleLines, MARGIN_X + 7, bannerY, 19, COLORS.white, 'bold', 1.18);

  if (destLine.length) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    setColor(doc, [255, 223, 184], 'text');
    doc.text(destination, MARGIN_X + 7, bannerY);
    bannerY += 5.5;
  }

  drawTextLines(doc, metaHeaderLines, MARGIN_X + 7, bannerY, 9, [232, 246, 247], 'normal', 1.3);
  y += bannerHeight + 5;

  // --- Trip Summary Info Card ---
  const infoPairs = [];
  if (destination) infoPairs.push(['Destination', destination]);
  infoPairs.push(['Travel Dates', durationLabel ? `${dateRangeLabel} (${durationLabel})` : dateRangeLabel]);
  if (startingLocation) infoPairs.push(['Starting From', startingLocation]);
  infoPairs.push([
    'Group Size',
    `${resolvedGroupSize} ${resolvedGroupSize === 1 ? 'traveler' : 'travelers'}${
      meta?.preferenceMemberCount ? ` (${meta.preferenceMemberCount} prefs included)` : ''
    }`,
  ]);
  if (meta?.version > 0 || generatedLabel) {
    const versionParts = [];
    if (meta?.version > 0) versionParts.push(`Version ${meta.version}`);
    if (generatedLabel) versionParts.push(`Generated ${generatedLabel}`);
    infoPairs.push(['Itinerary Version', versionParts.join(' | ')]);
  }
  infoPairs.push(['PDF Exported', exportedLabel]);

  const colGap = 6;
  const colWidth = (CONTENT_WIDTH - 10 - colGap) / 2;
  const rows = [];
  for (let i = 0; i < infoPairs.length; i += 2) {
    const left = infoPairs[i];
    const right = infoPairs[i + 1] || null;
    const leftValLines = splitLines(doc, left[1], colWidth, 8.8, 'bold');
    const rightValLines = right ? splitLines(doc, right[1], colWidth, 8.8, 'bold') : [];
    const maxLines = Math.max(leftValLines.length, rightValLines.length, 1);
    rows.push({ left, leftValLines, right, rightValLines, height: 3.8 + maxLines * lineHeightFor(8.8, 1.25) + 2 });
  }

  const descLines = description ? splitLines(doc, description, CONTENT_WIDTH - 10, 8.5, 'normal') : [];
  const summaryCardHeight =
    5 +
    rows.reduce((sum, r) => sum + r.height, 0) +
    (descLines.length ? 3 + descLines.length * lineHeightFor(8.5, 1.35) : 0) +
    3;

  ensureSpace(summaryCardHeight);
  setColor(doc, COLORS.surface, 'fill');
  setColor(doc, COLORS.border, 'draw');
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, summaryCardHeight, 2.2, 2.2, 'FD');

  let sy = y + 6;
  for (const row of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    setColor(doc, COLORS.muted, 'text');
    doc.text(row.left[0].toUpperCase(), MARGIN_X + 5, sy);
    drawTextLines(doc, row.leftValLines, MARGIN_X + 5, sy + 3.6, 8.8, COLORS.navy, 'bold', 1.25);

    if (row.right) {
      const rx = MARGIN_X + 5 + colWidth + colGap;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      setColor(doc, COLORS.muted, 'text');
      doc.text(row.right[0].toUpperCase(), rx, sy);
      drawTextLines(doc, row.rightValLines, rx, sy + 3.6, 8.8, COLORS.navy, 'bold', 1.25);
    }
    sy += row.height;
  }

  if (descLines.length) {
    setColor(doc, COLORS.border, 'draw');
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X + 5, sy - 0.8, MARGIN_X + CONTENT_WIDTH - 5, sy - 0.8);
    drawTextLines(doc, descLines, MARGIN_X + 5, sy + 3.2, 8.5, COLORS.body, 'normal', 1.35);
  }
  y += summaryCardHeight + 4.5;

  // --- Budget Summary Strip (when present) ---
  const breakdown = meta?.budgetBreakdown || null;
  const pdfSummaryTotal = breakdown
    ? (Number(breakdown.food) || 0) +
      (Number(breakdown.transport) || 0) +
      (Number(breakdown.activities) || 0) +
      (Number(breakdown.miscellaneous) || 0)
    : Number(meta?.totalBudget) || 0;
  const hasBudgetSummary = Number(meta?.perPersonBudget) > 0 || pdfSummaryTotal > 0;
  const hasBreakdown = breakdown && (
    Number(breakdown.food) > 0 ||
    Number(breakdown.transport) > 0 ||
    Number(breakdown.activities) > 0 ||
    Number(breakdown.miscellaneous) > 0
  );

  if (hasBudgetSummary || hasBreakdown) {
    const boxHeight = (hasBudgetSummary ? 14 : 0) + (hasBreakdown ? 11.5 : 0) + 5;
    ensureSpace(boxHeight);
    setColor(doc, COLORS.white, 'fill');
    setColor(doc, COLORS.border, 'draw');
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxHeight, 2.2, 2.2, 'FD');

    let by = y + 6;
    if (hasBudgetSummary) {
      const stats = [
        ['EST. TOTAL / PERSON', formatPdfCurrency(pdfSummaryTotal), COLORS.teal],
        [`TOTAL GROUP (${resolvedGroupSize})`, formatPdfCurrency(pdfSummaryTotal * resolvedGroupSize), COLORS.navy],
        ['PER-PERSON CAP', meta.perPersonBudget > 0 ? formatPdfCurrency(meta.perPersonBudget) : 'Not set', COLORS.navy],
      ];
      const sw = (CONTENT_WIDTH - 10) / 3;
      stats.forEach(([label, val, color], idx) => {
        const sx = MARGIN_X + 5 + idx * sw;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        setColor(doc, COLORS.muted, 'text');
        doc.text(label, sx, by);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        setColor(doc, color, 'text');
        doc.text(val, sx, by + 4.8);
      });
      by += 11;
    }

    if (hasBreakdown) {
      if (hasBudgetSummary) {
        setColor(doc, COLORS.border, 'draw');
        doc.setLineWidth(0.2);
        doc.line(MARGIN_X + 5, by - 1.5, MARGIN_X + CONTENT_WIDTH - 5, by - 1.5);
        by += 2.5;
      }
      const categories = [
        ['Food', breakdown.food],
        ['Transport', breakdown.transport],
        ['Activities', breakdown.activities],
        ['Other', breakdown.miscellaneous],
      ];
      const cw = (CONTENT_WIDTH - 10) / 4;
      categories.forEach(([label, amount], idx) => {
        const cx = MARGIN_X + 5 + idx * cw;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        setColor(doc, COLORS.muted, 'text');
        doc.text(label.toUpperCase(), cx, by);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        setColor(doc, COLORS.navy, 'text');
        doc.text(formatPdfCurrency(amount || 0), cx, by + 3.8);
      });
    }
    y += boxHeight + 4.5;
  }

  // --- Weather Summary / Notices ---
  const renderCallout = (label, text, fillColor, borderColor, labelColor) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const lines = splitLines(doc, `${label}: ${clean}`, CONTENT_WIDTH - 10, 8.2, 'normal');
    const h = 4 + lines.length * lineHeightFor(8.2, 1.35) + 2;
    ensureSpace(h);
    setColor(doc, fillColor, 'fill');
    setColor(doc, borderColor, 'draw');
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, h, 2, 2, 'FD');
    drawTextLines(doc, lines, MARGIN_X + 5, y + 5, 8.2, labelColor, 'normal', 1.35);
    y += h + 4;
  };

  if (weatherSummary) {
    renderCallout('Weather Overview', weatherSummary, COLORS.tealSoft, COLORS.tealBorder, COLORS.navy);
  }
  if (limitedNotice) {
    renderCallout('Note', limitedNotice, COLORS.surface, COLORS.border, COLORS.body);
  }

  // --- Helper: Flowing activity card (handles normal & very long cards safely) ---
  const drawActivity = (activity, stopNumber) => {
    if (!activity) return;

    const innerX = MARGIN_X + 4.5;
    const innerWidth = CONTENT_WIDTH - 9;

    const slotText = sanitizePdfText(activity.slot || '');
    const timeText = activity.startTime && activity.endTime
      ? `${sanitizePdfText(activity.startTime)} - ${sanitizePdfText(activity.endTime)}`
      : sanitizePdfText(activity.startTime || activity.endTime || '');
    const badgeText = [slotText, timeText].filter(Boolean).join('  |  ');
    const costText = formatActivityCost(activity);

    const titleText = sanitizePdfText(activity.title || `Stop ${stopNumber}`);
    const titleLines = splitLines(doc, `${stopNumber}. ${titleText}`, innerWidth, 10.2, 'bold');

    const addressText = sanitizePdfText(activity.address || '');
    const locationText = sanitizePdfText(activity.location || '');
    let displayLocation = addressText || locationText;
    if (addressText && locationText && !addressText.toLowerCase().includes(locationText.toLowerCase())) {
      displayLocation = `${locationText} - ${addressText}`;
    }
    const locationLines = displayLocation
      ? splitLines(doc, `Location: ${displayLocation}`, innerWidth, 8.1, 'normal')
      : [];

    const descText = sanitizePdfText(activity.description || '');
    const descriptionLines = descText ? splitLines(doc, descText, innerWidth, 8.3, 'normal') : [];

    const metaParts = [];
    if (activity.openingHours) metaParts.push(`Hours: ${sanitizePdfText(activity.openingHours)}`);
    if (activity.duration) metaParts.push(`Duration: ${sanitizePdfText(activity.duration)}`);
    if (activity.operatingDays) metaParts.push(`Open: ${sanitizePdfText(activity.operatingDays)}`);
    if (Number(activity.travelTimeMinutes) > 0) {
      const travelTime = formatTravelMinutes(activity.travelTimeMinutes);
      const dist = Number(activity.travelDistanceKm) > 0 ? ` (${activity.travelDistanceKm} km)` : '';
      const hasRealPrev =
        activity.travelFrom &&
        activity.travelFrom.trim() &&
        activity.travelFrom.trim().toLowerCase() !== 'destination center';
      const from = hasRealPrev ? ` from ${sanitizePdfText(activity.travelFrom)}` : '';
      metaParts.push(`Travel: ${travelTime}${dist}${from}`);
    }
    metaParts.push(`Cost: ${costText}`);
    const metaLines = splitLines(doc, metaParts.join('  |  '), innerWidth, 7.6, 'normal');

    const estimatedCardHeight =
      4.5 + // top padding
      (badgeText ? 5.2 : 0) +
      titleLines.length * lineHeightFor(10.2, 1.28) +
      (locationLines.length ? locationLines.length * lineHeightFor(8.1, 1.32) + 1 : 0) +
      (descriptionLines.length ? descriptionLines.length * lineHeightFor(8.3, 1.36) + 1.5 : 0) +
      metaLines.length * lineHeightFor(7.6, 1.32) +
      4.2; // bottom padding

    const pageAvailableHeight = BOTTOM_LIMIT - CONTINUATION_TOP_Y;

    // Keep standard activity cards unbroken across pages whenever possible.
    if (estimatedCardHeight <= pageAvailableHeight) {
      ensureSpace(estimatedCardHeight);

      setColor(doc, COLORS.white, 'fill');
      setColor(doc, COLORS.border, 'draw');
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, estimatedCardHeight, 2, 2, 'FD');

      // Left teal accent bar
      setColor(doc, COLORS.teal, 'fill');
      doc.roundedRect(MARGIN_X, y, 1.6, estimatedCardHeight, 1, 1, 'F');

      let ay = y + 5.6;
      if (badgeText) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        setColor(doc, COLORS.teal, 'text');
        doc.text(badgeText, innerX, ay);
        if (activity.aiRecommended) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          setColor(doc, COLORS.muted, 'text');
          doc.text('AI Recommended', MARGIN_X + CONTENT_WIDTH - 4.5, ay, { align: 'right' });
        }
        ay += 5;
      }

      ay = drawTextLines(doc, titleLines, innerX, ay, 10.2, COLORS.navy, 'bold', 1.28);

      if (locationLines.length) {
        ay = drawTextLines(doc, locationLines, innerX, ay + 0.5, 8.1, COLORS.muted, 'normal', 1.32);
        ay += 0.5;
      }

      if (descriptionLines.length) {
        ay = drawTextLines(doc, descriptionLines, innerX, ay + 0.8, 8.3, COLORS.body, 'normal', 1.36);
        ay += 1;
      }

      setColor(doc, COLORS.border, 'draw');
      doc.setLineWidth(0.18);
      doc.line(innerX, ay - 0.5, MARGIN_X + CONTENT_WIDTH - 4.5, ay - 0.5);
      drawTextLines(doc, metaLines, innerX, ay + 2.6, 7.6, COLORS.muted, 'normal', 1.32);

      y += estimatedCardHeight + 3.2;
      return;
    }

    // Fallback for unusually long activities (>1 page tall): flow line-by-line with no clipping.
    ensureSpace(16);
    if (badgeText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      setColor(doc, COLORS.teal, 'text');
      doc.text(badgeText, MARGIN_X + 2, y + 3);
      y += 5;
    }

    const writeFlowingLines = (lines, fontSize, color, fontStyle, multiplier) => {
      const lh = lineHeightFor(fontSize, multiplier);
      doc.setFont('helvetica', fontStyle);
      doc.setFontSize(fontSize);
      setColor(doc, color, 'text');
      for (const line of lines) {
        if (y + lh > BOTTOM_LIMIT) {
          addPage();
          doc.setFont('helvetica', fontStyle);
          doc.setFontSize(fontSize);
          setColor(doc, color, 'text');
        }
        doc.text(line, MARGIN_X + 2, y + lh * 0.8);
        y += lh;
      }
    };

    writeFlowingLines(titleLines, 10.2, COLORS.navy, 'bold', 1.28);
    if (locationLines.length) writeFlowingLines(locationLines, 8.1, COLORS.muted, 'normal', 1.32);
    if (descriptionLines.length) {
      y += 1;
      writeFlowingLines(descriptionLines, 8.3, COLORS.body, 'normal', 1.36);
    }
    y += 1;
    writeFlowingLines(metaLines, 7.6, COLORS.muted, 'normal', 1.32);
    setColor(doc, COLORS.border, 'draw');
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, y + 1.5, PAGE_WIDTH - MARGIN_X, y + 1.5);
    y += 4.5;
  };

  // --- Day-Wise Itinerary Sections ---
  if (days.length === 0) {
    ensureSpace(18);
    setColor(doc, COLORS.surface, 'fill');
    setColor(doc, COLORS.border, 'draw');
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    setColor(doc, COLORS.muted, 'text');
    doc.text('No itinerary days are currently available.', MARGIN_X + 6, y + 9.5);
    y += 22;
  }

  days.forEach((day, dayIndex) => {
    const { label: dayLabel, title: dayTitle } = formatDayHeading(day, dayIndex);
    const dayDate = day?.date ? sanitizePdfText(formatDate(day.date)) : '';
    const activities = Array.isArray(day?.activities) ? day.activities : [];
    const dayTotal =
      Number(day?.budgetBreakdown?.total) ||
      activities.reduce((sum, act) => sum + (Number(act?.cost) || 0), 0);

    const dayHeadingLines = splitLines(doc, `${dayLabel}: ${dayTitle}`, CONTENT_WIDTH - 48, 12, 'bold');
    const dayNoteRaw = [sanitizePdfText(day?.paceNote || ''), sanitizePdfText(day?.aiNote || '')]
      .filter(Boolean)
      .join(' | ');
    const dayNoteLines = dayNoteRaw ? splitLines(doc, dayNoteRaw, CONTENT_WIDTH - 10, 8, 'normal') : [];

    const dayHeaderHeight =
      5 +
      dayHeadingLines.length * lineHeightFor(12, 1.2) +
      (dayDate ? 4 : 0) +
      (dayNoteLines.length ? 1.5 + dayNoteLines.length * lineHeightFor(8, 1.32) : 0) +
      3.5;

    // Avoid orphaned day headers by ensuring room for the header + a small start of content.
    ensureSpace(dayHeaderHeight + 22);

    if (dayIndex > 0 && y > CONTINUATION_TOP_Y + 2) {
      y += 2.5;
    }

    setColor(doc, COLORS.tealSoft, 'fill');
    setColor(doc, COLORS.tealBorder, 'draw');
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, dayHeaderHeight, 2.2, 2.2, 'FD');

    let dy = y + 6.5;
    drawTextLines(doc, dayHeadingLines, MARGIN_X + 5, dy, 12, COLORS.navy, 'bold', 1.2);

    if (dayTotal > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      setColor(doc, COLORS.teal, 'text');
      doc.text(`Est. ${formatPdfCurrency(dayTotal)} / person`, MARGIN_X + CONTENT_WIDTH - 5, y + 6.5, {
        align: 'right',
      });
    }

    dy += dayHeadingLines.length * lineHeightFor(12, 1.2);
    if (dayDate) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      setColor(doc, COLORS.tealDark, 'text');
      doc.text(dayDate, MARGIN_X + 5, dy + 0.5);
      dy += 4;
    }

    if (dayNoteLines.length) {
      drawTextLines(doc, dayNoteLines, MARGIN_X + 5, dy + 1, 8, COLORS.body, 'normal', 1.32);
    }

    y += dayHeaderHeight + 3.2;

    // Day-level budget breakdown (compact single strip)
    const dayBreakdown = day?.budgetBreakdown;
    const hasDayBreakdown = dayBreakdown && (
      Number(dayBreakdown.food) > 0 ||
      Number(dayBreakdown.transport) > 0 ||
      Number(dayBreakdown.activities) > 0 ||
      Number(dayBreakdown.miscellaneous) > 0
    );
    if (hasDayBreakdown) {
      const stripParts = [
        ['Food', dayBreakdown.food],
        ['Transport', dayBreakdown.transport],
        ['Activities', dayBreakdown.activities],
        ['Other', dayBreakdown.miscellaneous],
      ]
        .filter(([, val]) => Number(val) > 0)
        .map(([label, val]) => `${label}: ${formatPdfCurrency(val)}`);
      if (stripParts.length) {
        const stripLines = splitLines(doc, `Daily Budget Breakdown - ${stripParts.join('  |  ')}`, CONTENT_WIDTH - 6, 7.6, 'normal');
        const sh = stripLines.length * lineHeightFor(7.6, 1.3) + 2;
        ensureSpace(sh);
        drawTextLines(doc, stripLines, MARGIN_X + 2, y + 2.5, 7.6, COLORS.muted, 'normal', 1.3);
        y += sh + 1.5;
      }
    }

    // Meal Breaks
    const mealBreaks = Array.isArray(day?.mealBreaks) ? day.mealBreaks : [];
    if (mealBreaks.length > 0) {
      const mealSummary = mealBreaks
        .map((brk) => {
          const meal = sanitizePdfText(brk?.meal || 'Meal');
          const windowText = sanitizePdfText(brk?.timeWindow || '');
          const note = sanitizePdfText(brk?.note || '');
          return `${meal}${windowText ? ` (${windowText})` : ''}${note ? `: ${note}` : ''}`;
        })
        .filter(Boolean)
        .join('\n');
      if (mealSummary) {
        const mealLines = splitLines(doc, mealSummary, CONTENT_WIDTH - 10, 7.8, 'normal');
        const mh = 6.5 + mealLines.length * lineHeightFor(7.8, 1.32) + 2;
        ensureSpace(mh);
        setColor(doc, COLORS.cream, 'fill');
        setColor(doc, COLORS.creamBorder, 'draw');
        doc.setLineWidth(0.2);
        doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, mh, 1.8, 1.8, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        setColor(doc, COLORS.amber, 'text');
        doc.text('SUGGESTED MEAL BREAKS', MARGIN_X + 5, y + 4.4);
        drawTextLines(doc, mealLines, MARGIN_X + 5, y + 8, 7.8, COLORS.body, 'normal', 1.32);
        y += mh + 3;
      }
    }

    // Activities
    if (activities.length === 0) {
      ensureSpace(12);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      setColor(doc, COLORS.muted, 'text');
      doc.text('No scheduled activities listed for this day.', MARGIN_X + 3, y + 5);
      y += 9;
    } else {
      activities.forEach((activity, actIdx) => {
        drawActivity(activity, actIdx + 1);
      });
    }

    // Food & Dining Recommendations
    const foods = Array.isArray(day?.foodRecommendations) ? day.foodRecommendations : [];
    if (foods.length > 0) {
      const foodEntries = foods.map((food) => {
        const name = sanitizePdfText(food?.name || 'Dining spot');
        const cuisine = sanitizePdfText(food?.cuisine || '');
        const head = cuisine ? `${name} (${cuisine})` : name;
        const details = [
          food?.location ? sanitizePdfText(food.location) : '',
          food?.openingHours ? `Hours: ${sanitizePdfText(food.openingHours)}` : '',
          food?.recommendation ? sanitizePdfText(food.recommendation) : '',
        ]
          .filter(Boolean)
          .join(' | ');
        const lines = splitLines(doc, details ? `${head} - ${details}` : head, CONTENT_WIDTH - 10, 7.8, 'normal');
        return lines;
      });
      const totalFoodLines = foodEntries.reduce((sum, lines) => sum + lines.length, 0);
      const fh = 7 + totalFoodLines * lineHeightFor(7.8, 1.32) + (foodEntries.length - 1) * 1.2 + 2;

      if (fh <= BOTTOM_LIMIT - CONTINUATION_TOP_Y) {
        ensureSpace(fh);
        setColor(doc, COLORS.cream, 'fill');
        setColor(doc, COLORS.creamBorder, 'draw');
        doc.setLineWidth(0.2);
        doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, fh, 1.8, 1.8, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        setColor(doc, COLORS.amber, 'text');
        doc.text('VERIFIED FOOD & DINING PICKS', MARGIN_X + 5, y + 4.5);

        let fy = y + 8.3;
        foodEntries.forEach((lines, idx) => {
          fy = drawTextLines(doc, lines, MARGIN_X + 5, fy, 7.8, COLORS.body, 'normal', 1.32);
          if (idx < foodEntries.length - 1) fy += 1.2;
        });
        y += fh + 3.5;
      } else {
        ensureSpace(12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        setColor(doc, COLORS.amber, 'text');
        doc.text('VERIFIED FOOD & DINING PICKS', MARGIN_X + 2, y + 4);
        y += 6.5;
        foodEntries.forEach((lines) => {
          const entryH = lines.length * lineHeightFor(7.8, 1.32) + 1.5;
          ensureSpace(entryH);
          y = drawTextLines(doc, lines, MARGIN_X + 3, y + 2, 7.8, COLORS.body, 'normal', 1.32) + 1;
        });
        y += 2;
      }
    }
  });

  // --- Source Attribution Disclaimer ---
  const attribution =
    'Costs are estimates, not live prices. Place names, opening hours, and locations: OpenStreetMap contributors. Travel times and distances are routing or geographic estimates and do not reflect live traffic conditions.';
  const attrLines = splitLines(doc, attribution, CONTENT_WIDTH, 7.2, 'italic');
  const attrHeight = attrLines.length * lineHeightFor(7.2, 1.35) + 4;
  ensureSpace(attrHeight);
  y += 2;
  drawTextLines(doc, attrLines, MARGIN_X, y + 2, 7.2, COLORS.muted, 'italic', 1.35);

  // --- Consistent Page Numbers & Running Footers ---
  drawPageFooters(doc, tripTitle);

  return doc;
}

/**
 * Generates and downloads a fresh PDF of the currently displayed itinerary.
 */
export async function downloadItineraryPdf({
  trip,
  itinerary,
  itineraryMeta,
  groupSize,
}) {
  const doc = await createItineraryPdfDocument({
    trip,
    itinerary,
    itineraryMeta,
    groupSize,
  });
  const filename = buildItineraryPdfFilename(trip);
  doc.save(filename);
  return filename;
}
