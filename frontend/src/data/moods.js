/** What a place feels like: the photographs and lines that make someone want to go. */
import { unsplash } from './photoLibrary';

const FOOD = {
  dosa: '1668236543090-82eba5ee5976',
  idli: '1630383249896-424e482df921',
  prawns: '1559847844-5315695dadae',
  thali: '1546833999-b9f581a1996d',
  butter: '1565557623262-b51c2513a641',
  biryani: '1589302168068-964664d93dc0',
  pav: '1606491956689-2ea866880c84',
  kebab: '1599487488170-d11ec9c172f0',
  chaat: '1610192244261-3f33de3f55e4',
  samosa: '1601050690597-df0568f70950',
  curry: '1596797038530-2c107229654b',
  paneer: '1631452180519-c014fe946bc7',
};

/* [photo, headline, the detail that sells it] for waking up, the day, the table and the evening. */
const MOODS = [
  {
    match: /meghalaya|shillong|cherrapunji|sohra|dawki/i,
    scenes: [
      ['1622308644420-b20142dc993c', 'Wake up above the cloud', 'The valley fills with mist overnight and empties by breakfast.'],
      ['1625826415766-001bd75aaf52', 'Swim under the falls', 'Cold, green and all yours if you start before nine.'],
      [FOOD.curry, 'Eat what the hills eat', 'Slow-cooked, smoky, and always a second helping.'],
      ['1470071459604-3b5ec3a7fe05', 'Last light on the ridge', 'Ten quiet minutes when nobody reaches for a phone.'],
    ],
  },
  {
    match: /goa|gokarna|konkan/i,
    scenes: [
      ['1614082242765-7c98ca0f3df3', 'Hear the sea before you see it', 'A hut, a hammock and the tide twenty steps away.'],
      ['1512343879784-a960bf40e7f2', 'The whole bay to yourselves', 'Swim out, turn round, and there it is.'],
      [FOOD.prawns, 'Prawn curry, twice', 'Coconut, kokum and chilli, with sand still on your feet.'],
      ['1582972236019-ea4af5ffe587', 'Walk to the quiet end', 'Past the last shack the beach belongs to you.'],
    ],
  },
  {
    match: /kashmir|srinagar|gulmarg|pahalgam/i,
    scenes: [
      ['1595815771614-ade9d652a65d', 'Wake up on the water', 'Cedar walls, a kahwa tray, and the lake against the window.'],
      ['1605649487212-47bdab064df7', 'Pines, then only snow', 'The gondola climbs until the trees give up.'],
      [FOOD.kebab, 'Smoke, saffron, lamb', 'A wazwan table takes the whole evening. Let it.'],
      ['1564329494258-3f72215ba175', 'Drift until dark', 'One shikara, one lamp, and mountains upside down in the lake.'],
    ],
  },
  {
    match: /jaipur|udaipur|rajasthan|jodhpur|jaisalmer/i,
    scenes: [
      ['1477587458883-47145ed94245', 'Count the windows', 'There are 953. Someone in the group will try.'],
      ['1599661046289-e31897846e41', 'Walls that go on and on', 'Climb once, and you can see tomorrow from here.'],
      [FOOD.thali, 'A thali with no end', 'They keep filling it until you put your hand over the plate.'],
      ['1599661046827-dacff0c0f09a', 'Forts on still water', 'Stay for the lights. Everyone does.'],
    ],
  },
  {
    match: /kerala|munnar|alleppey|alappuzha|kochi|kumarakom/i,
    scenes: [
      ['1590050752117-238cb0fb12b1', 'Coffee on the deck', 'The backwater is glass until the first boat goes by.'],
      ['1506461883276-594a12b11cf3', 'Move at rowing speed', 'Palms, kingfishers, and nowhere you have to be.'],
      [FOOD.idli, 'Breakfast worth getting up for', 'Steamed, soft, and gone in three bites.'],
      ['1602216056096-3b40cc0c9944', 'Tie up for the night', 'Your own houseboat, and frogs for company.'],
    ],
  },
  {
    match: /manali|himachal|spiti|bir|shimla|kasol|solang|ladakh|leh|tawang/i,
    scenes: [
      ['1597074866923-dc0589150358', 'The whole town below you', 'Tin roofs, cedar smoke, and white peaks behind.'],
      ['1626621341517-bbf3d9990a23', 'Stand on the ridge', 'The kind of cold that makes you laugh out loud.'],
      [FOOD.curry, 'Something hot, right now', 'You have earned the second bowl.'],
      ['1581793745862-99fde7fa73d2', 'Take the high road back', 'Every bend is the best one so far.'],
    ],
  },
  {
    match: /delhi|agra/i,
    scenes: [
      ['1564507592333-c60657eea523', 'Be there when the gates open', 'Marble turns from blue to gold while you watch.'],
      ['1548013146-72479768bada', 'Step through the arch', 'Everyone goes quiet at the same moment.'],
      [FOOD.butter, 'The one everyone copies', 'Butter chicken where it was first made.'],
      ['1587474260584-136574528ed5', 'Drive past it lit up', 'Windows down, one more loop.'],
    ],
  },
  {
    match: /mumbai/i,
    scenes: [
      ['1570168007204-dfb528c6958f', 'Beat the crowd to the gate', 'Pigeons, ferries and a very good cutting chai.'],
      ['1567157577867-05ccb1388e66', 'Follow the curve of the sea', 'Sit on the wall like everyone else.'],
      [FOOD.pav, 'Butter first, questions later', 'Pav bhaji, straight off the griddle.'],
      ['1529253355930-ddbe423a2ac7', 'Rain on the city lights', 'It is better in the rain. Ask anyone.'],
    ],
  },
  {
    match: /varanasi|kashi/i,
    scenes: [
      ['1561361058-c24cecae35ca', 'Take the first boat out', 'More than eighty flights of steps go by, all of them awake.'],
      null,
      [FOOD.chaat, 'Follow the queue', 'Sweet, sour, hot, cold, all in one leaf bowl.'],
      ['1571536802807-30451e3955d8', 'Stay for the lamps', 'Hundreds of them, let go one at a time.'],
    ],
  },
  {
    match: /amritsar|punjab/i,
    scenes: [
      ['1514222134-b57cbb8ce073', 'Gold on black water', 'Go at night, then go again at dawn.'],
      null,
      [FOOD.samosa, 'Too hot to hold', 'Which has never stopped anyone.'],
      [FOOD.paneer, 'One more round', 'With white butter, obviously.'],
    ],
  },
  {
    match: /hyderabad/i,
    scenes: [
      [FOOD.biryani, 'Lift the lid', 'The steam reaches you before the plate does.'],
      null,
      [FOOD.kebab, 'Off the coals', 'Order for four, even if you are two.'],
      ['1519955266818-0231b63402bc', 'Columns and echoes', 'Clap once at the gate and listen.'],
    ],
  },
  {
    match: /andaman|havelock|pondicherry|puducherry|varkala|lakshadweep/i,
    scenes: [
      ['1507525428034-b723cf961d3e', 'First footprints of the day', 'Set one alarm. You will not regret it.'],
      ['1609766418204-94aae0ecfdfc', 'Clear to the bottom', 'You can count the stones before you jump in.'],
      [FOOD.prawns, 'Caught this morning', 'Grilled, lime, done.'],
      ['1586500036706-41963de24d8b', 'White sand, long evening', 'Nothing on the plan after four o’clock.'],
    ],
  },
  {
    match: /hampi|mysore|madurai|tamil/i,
    scenes: [
      ['1620766182966-c6eb5ed2b788', 'Carved by hand, all of it', 'Look up. Keep looking up.'],
      null,
      [FOOD.dosa, 'Longer than the plate', 'Crisp edge, soft middle, three chutneys.'],
      ['1582510003544-4d00b7f74220', 'Stone that holds the heat', 'Sit on it after sunset and stay a while.'],
    ],
  },
  {
    match: /coorg|chikmagalur|ooty|coonoor|wayanad/i,
    scenes: [
      ['1448375240586-882707db888b', 'First light through the trees', 'The hills smell of coffee flowers and rain.'],
      ['1625826415766-001bd75aaf52', 'Follow the sound of water', 'It is always further than it sounds, and worth it.'],
      [FOOD.idli, 'Steam, sambar, silence', 'Nobody talks until the second plate.'],
      ['1511497584788-876760111969', 'One bench, the whole valley', 'Bring a jumper. Stay until the sun goes.'],
    ],
  },
  {
    match: /rishikesh|mussoorie|uttarakhand/i,
    scenes: [
      ['1544735716-392fe2489ffa', 'Out before the sun', 'The path is yours and the air is sharp.'],
      ['1596021688656-35fdc9ed0274', 'Hold on', 'Cold green water, straight over the front.'],
      [FOOD.samosa, 'Riverside, still dripping', 'Fried food tastes best in wet clothes.'],
      ['1551632811-561732d1e306', 'One more viewpoint', 'It is always worth the last ten minutes.'],
    ],
  },
];

const ANYWHERE = [
  ['1506905925346-21bda4d32df4', 'Wake up above the cloud', 'Somewhere up here is your breakfast table.'],
  ['1501785888041-af3ef285b470', 'Take the boat out', 'No schedule, no signal.'],
  [FOOD.thali, 'Say yes to seconds', 'You are on holiday.'],
  ['1504280390367-361c6d9f38f4', 'Stay out late', 'The good stories start after dark.'],
];

const TIMES = ['Morning', 'Midday', 'At the table', 'Evening'];

/** Four scenes from the trip: [{ time, src, title, text }]. */
export function getMood({ name = '', destination = '' } = {}, width = 1200, height = 0) {
  const found = MOODS.find((mood) => mood.match.test(`${destination} ${name}`));
  return (found?.scenes || ANYWHERE)
    .map((scene, index) => scene && { time: TIMES[index], src: unsplash(scene[0], width, height), title: scene[1], text: scene[2] })
    .filter(Boolean);
}

/** A good place for each month, January first. */
export const CALENDAR = [
  ['dest-jaipur', 'Cool days, clear forts', '1477587458883-47145ed94245'],
  ['dest-goa', 'Dry, blue and warm', '1512343879784-a960bf40e7f2'],
  ['dest-rishikesh', 'Rafting season', '1596021688656-35fdc9ed0274'],
  ['dest-kashmir', 'Tulips and the last snow', '1598091383021-15ddea10925d'],
  ['dest-manali', 'Out of the heat', '1626621341517-bbf3d9990a23'],
  ['dest-spiti', 'The high road opens', '1581793745862-99fde7fa73d2'],
  ['dest-coorg', 'Green after the rain', '1511497584788-876760111969'],
  ['dest-kerala', 'Snake-boat races', '1602216056096-3b40cc0c9944'],
  ['dest-wayanad', 'Forest at its thickest', '1448375240586-882707db888b'],
  ['dest-meghalaya', 'Full falls, clear skies', '1625826415766-001bd75aaf52'],
  ['dest-varanasi', 'Lamps on the river', '1571536802807-30451e3955d8'],
  ['dest-andaman', 'Still, clear water', '1586500036706-41963de24d8b'],
].map(([id, why, photo], month) => ({ id, why, photo, month }));

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The months this list recommends a place for. */
export const bestMonths = (id) => CALENDAR.filter((entry) => entry.id === id).map((entry) => MONTHS[entry.month]);
