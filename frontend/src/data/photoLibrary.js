/** Photographs by region, so a trip has a set of pictures as soon as it has a destination. */
const REGIONS = [
  {
    match: /meghalaya|shillong|cherrapunji|sohra|dawki|mawlynnong/i,
    photos: [
      ['1622308644420-b20142dc993c', 'Hill town under the cloud'],
      ['1625826415766-001bd75aaf52', 'Waterfall and its pool'],
      ['1448375240586-882707db888b', 'Deep forest'],
      ['1432405972618-c60b0225b8f9', 'Falls over the rocks'],
      ['1470071459604-3b5ec3a7fe05', 'First light on the ridge'],
    ],
  },
  {
    match: /goa|gokarna|konkan/i,
    photos: [
      ['1512343879784-a960bf40e7f2', 'The bay from the water'],
      ['1614082242765-7c98ca0f3df3', 'Beach huts under the palms'],
      ['1560179406-1c6c60e0dc76', 'Afternoon on the sand'],
      ['1587922546307-776227941871', 'Painted huts'],
      ['1582972236019-ea4af5ffe587', 'The quiet end of the beach'],
    ],
  },
  {
    match: /kashmir|srinagar|gulmarg|pahalgam|sonamarg/i,
    photos: [
      ['1564329494258-3f72215ba175', 'Shikara on the lake'],
      ['1598091383021-15ddea10925d', 'Meadow below the snow'],
      ['1595815771614-ade9d652a65d', 'Houseboats at the bank'],
      ['1455156218388-5e61b526818b', 'River in winter'],
      ['1605649487212-47bdab064df7', 'Pines and high snow'],
    ],
  },
  {
    match: /jaipur|udaipur|rajasthan|jodhpur|jaisalmer|pushkar/i,
    photos: [
      ['1477587458883-47145ed94245', 'Hawa Mahal in the morning'],
      ['1599661046827-dacff0c0f09a', 'The fort from the lake'],
      ['1603262110263-fb0112e7cc33', 'Hawa Mahal at dusk'],
      ['1599661046289-e31897846e41', 'Fort walls'],
      ['1519955266818-0231b63402bc', 'Columned hall'],
    ],
  },
  {
    match: /kerala|munnar|alleppey|alappuzha|kochi|wayanad|kumarakom/i,
    photos: [
      ['1602216056096-3b40cc0c9944', 'Houseboat in the canal'],
      ['1506461883276-594a12b11cf3', 'Rowing past the palms'],
      ['1593693397690-362cb9666fc2', 'Out on the open backwater'],
      ['1590050752117-238cb0fb12b1', 'Evening on the water'],
    ],
  },
  {
    match: /manali|himachal|spiti|bir|shimla|kasol|solang|dharamshala|ladakh|leh|tawang/i,
    photos: [
      ['1626621341517-bbf3d9990a23', 'Walking the snow ridge'],
      ['1597074866923-dc0589150358', 'Houses down the hillside'],
      ['1581793745862-99fde7fa73d2', 'The high road'],
      ['1605649487212-47bdab064df7', 'Pines and high snow'],
      ['1551632811-561732d1e306', 'On the trail'],
    ],
  },
  {
    match: /delhi|agra/i,
    photos: [
      ['1587474260584-136574528ed5', 'India Gate at dusk'],
      ['1564507592333-c60657eea523', 'The Taj Mahal'],
      ['1548013146-72479768bada', 'Through the gateway'],
      ['1532664189809-02133fee698d', 'Reflection in the pool'],
    ],
  },
  {
    match: /mumbai|bombay/i,
    photos: [
      ['1570168007204-dfb528c6958f', 'Gateway of India'],
      ['1567157577867-05ccb1388e66', 'The seafront'],
      ['1529253355930-ddbe423a2ac7', 'After the rain'],
    ],
  },
  {
    match: /varanasi|banaras|kashi/i,
    photos: [
      ['1561361058-c24cecae35ca', 'The ghats from the river'],
      ['1571536802807-30451e3955d8', 'Boats at first light'],
    ],
  },
  {
    match: /amritsar|punjab/i,
    photos: [
      ['1514222134-b57cbb8ce073', 'The Golden Temple'],
      ['1601050690597-df0568f70950', 'Fresh samosas'],
    ],
  },
  {
    match: /andaman|havelock|lakshadweep|pondicherry|puducherry|varkala|beach|island/i,
    photos: [
      ['1586500036706-41963de24d8b', 'White sand and palms'],
      ['1609766418204-94aae0ecfdfc', 'Clear water'],
      ['1507525428034-b723cf961d3e', 'First wave of the morning'],
      ['1519046904884-53103b34b206', 'Shade on the beach'],
    ],
  },
  {
    match: /hampi|karnataka|tamil|madurai|coorg|chikmagalur|ooty|coonoor/i,
    photos: [
      ['1620766182966-c6eb5ed2b788', 'Temple tower'],
      ['1582510003544-4d00b7f74220', 'Temple at sunset'],
      ['1511497584788-876760111969', 'Hills through the trees'],
    ],
  },
  {
    match: /rishikesh|mussoorie|uttarakhand|nainital|auli/i,
    photos: [
      ['1596021688656-35fdc9ed0274', 'Rafts on the river'],
      ['1544735716-392fe2489ffa', 'High path'],
      ['1551632811-561732d1e306', 'On the trail'],
    ],
  },
];

const ANYWHERE = [
  ['1506905925346-21bda4d32df4', 'Above the cloud'],
  ['1539635278303-d4002c07eae3', 'The group on the trail'],
  ['1501785888041-af3ef285b470', 'Boat on the lake'],
  ['1504280390367-361c6d9f38f4', 'Waking up outside'],
];

/** With a `height` the picture is cut to shape before it is sent, which a tall phone screen needs. */
export const unsplash = (id, width = 1400, height = 0) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}${height ? `&h=${height}` : ''}&q=80`;

/** A few shared sizes, so one photograph used in several places is only fetched once. */
const sharedWidth = (width) => {
  const sizes = window.innerWidth < 640 ? [200, 640, 900] : [200, 640, 1100, 1600, 2000];
  return sizes.find((size) => size >= width) || sizes[sizes.length - 1];
};

const photoKey = (src = '') => src.match(/photo-(\d+)/)?.[1] || src;
export const atWidth = (src, width) =>
  src.includes('images.unsplash.com') ? src.replace(/([?&])w=\d+/, `$1w=${width}`) : src;

/**
 * Every picture a trip can show: its cover, the photographs of its own stops, then the region's.
 * Returns [{ src, caption }], never empty, without repeats.
 */
export function getTripPhotos(trip = {}, { width: asked = 1400, max = 7, min = 4 } = {}) {
  const width = sharedWidth(asked);
  const region = REGIONS.find((entry) => entry.match.test(`${trip.destination || ''} ${trip.name || ''}`));
  const seen = new Set();
  const photos = [];
  const add = (src, caption) => {
    if (!src || seen.has(photoKey(src)) || photos.length >= max) return;
    seen.add(photoKey(src));
    photos.push({ src: atWidth(src, width), caption });
  };

  const known = new Map((region?.photos || []).map(([id, caption]) => [photoKey(`photo-${id}`), caption]));
  add(trip.coverImage, known.get(photoKey(trip.coverImage)) || String(trip.destination || '').split(',')[0]);
  (trip.itinerary || []).forEach((day) =>
    (day.activities || []).forEach((stop) => add(stop.image, `${stop.title}, day ${day.day}`))
  );
  (region?.photos || []).forEach(([id, caption]) => add(unsplash(id, width), caption));
  if (photos.length < min) ANYWHERE.forEach(([id, caption]) => photos.length < min && add(unsplash(id, width), caption));
  return photos;
}
