/**
 * Curated database of famous, iconic, and must-visit tourist destinations across
 * all 28 Indian States and all 8 Union Territories.
 *
 * Sources referenced: Incredible India (incredibleindia.gov.in) and official
 * state/UT tourism boards. Coordinates are real-world geographic locations used
 * solely for map pins, route calculations (OSRM), and day-grouping AFTER famous
 * destinations are selected by fame + user preferences.
 */

const CATEGORY_SET = [
  'Nature',
  'Historical',
  'Sightseeing',
  'Shopping',
  'Religious',
  'Adventure',
  'Wildlife',
  'Beaches',
  'Food & Culture',
  'Hill Stations',
  'Backwaters',
  'Heritage',
  'Wellness',
];

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function dest(name, city, lat, lon, categories, popularityScore, visitDurationMinutes, estimatedCostINR, feeTag, description, sourceUrl = '') {
  return {
    name,
    city,
    lat,
    lon,
    categories,
    popularityScore,
    mustVisit: popularityScore >= 8,
    visitDurationMinutes,
    estimatedCostINR,
    feeTag,
    description,
    sourceUrl,
  };
}

function food(name, city, lat, lon, cuisine, dietary, description, sourceUrl = '') {
  return {
    name,
    city,
    lat,
    lon,
    cuisine,
    dietary,
    description,
    sourceUrl,
  };
}

const INDIA_REGIONS = [
  // ───────────────────────────── 28 STATES ─────────────────────────────
  {
    regionName: 'Andhra Pradesh',
    regionType: 'state',
    aliases: ['andhra', 'ap', 'andhra pradesh state'],
    tourismSource: 'https://tourism.ap.gov.in',
    center: { lat: 15.9129, lon: 79.74 },
    destinations: [
      dest('Sri Venkateswara Temple, Tirumala', 'Tirupati', 13.6833, 79.3472, ['Religious', 'Historical', 'Sightseeing'], 10, 180, 300, 'yes', 'One of the world’s most visited pilgrimage temples perched atop the seven hills of Tirumala.'),
      dest('Araku Valley', 'Araku', 18.3273, 82.8775, ['Nature', 'Hill Stations', 'Sightseeing', 'Food & Culture'], 9, 240, 200, 'no', 'Misty Eastern Ghats hill station renowned for tribal heritage, coffee plantations, and scenic ghat roads.'),
      dest('Borra Caves', 'Araku', 18.2806, 83.0389, ['Nature', 'Adventure', 'Sightseeing'], 9, 120, 100, 'yes', 'Million-year-old limestone caves featuring dramatic illuminated stalactites and stalagmites.'),
      dest('RK Beach & INS Kurusura Submarine Museum', 'Visakhapatnam', 17.7143, 83.3236, ['Beaches', 'Sightseeing', 'Historical'], 9, 150, 70, 'yes', 'Visakhapatnam’s iconic beachfront promenade featuring a decommissioned submarine museum.'),
      dest('Gandikota Fort & Grand Canyon', 'Kadapa', 14.8152, 78.2849, ['Historical', 'Nature', 'Adventure', 'Sightseeing'], 9, 180, 0, 'no', 'Spectacular Pennar River gorge often called the Grand Canyon of India, framed by a centuries-old fort.'),
      dest('Lepakshi Veerabhadra Temple', 'Anantapur', 13.8037, 77.6094, ['Historical', 'Religious', 'Heritage'], 8, 120, 0, 'no', '16th-century Vijayanagara architectural gem famed for its hanging pillar and massive monolithic Nandi.'),
      dest('Mallikarjuna Swamy Temple', 'Srisailam', 16.0736, 78.8686, ['Religious', 'Nature', 'Wildlife'], 8, 150, 200, 'yes', 'Sacred Jyotirlinga temple nestled inside the Nallamala hills near the Krishna River.'),
      dest('Undavalli Caves', 'Vijayawada', 16.497, 80.5819, ['Historical', 'Heritage', 'Sightseeing'], 8, 90, 25, 'yes', '4th-century rock-cut cave temples showcasing a colossal reclining Vishnu sculpture.'),
      dest('Kailasagiri Hilltop Park', 'Visakhapatnam', 17.7492, 83.3422, ['Sightseeing', 'Nature', 'Relaxation'], 8, 120, 100, 'yes', 'Panoramic coastal viewpoint overlooking the Bay of Bengal and Visakhapatnam city.'),
      dest('Amaravati Stupa & Dhyana Buddha', 'Amaravati', 16.5729, 80.3575, ['Historical', 'Religious', 'Heritage'], 7, 120, 50, 'yes', 'Ancient Buddhist heritage site along the Krishna River with a monumental Dhyana Buddha statue.'),
    ],
    foodSpots: [
      food('Dharani Traditional Andhra Dining', 'Tirupati', 13.6288, 79.4192, 'Andhra vegetarian', ['vegetarian'], 'Classic Andhra banana-leaf thali with sambar, gongura, and local sweets.'),
      food('Bamboo Chicken Stalls, Araku', 'Araku', 18.327, 82.878, 'Tribal Andhra', [], 'Famous Araku specialty slow-cooked inside bamboo shafts with forest spices.'),
      food('Spicy Venue / Coastal Seafood Kitchen', 'Visakhapatnam', 17.721, 83.318, 'Coastal Andhra', [], 'Authentic coastal curries, royya iguru, and traditional Andhra biryani.'),
      food('Babai Hotel Heritage Tiffins', 'Vijayawada', 16.5062, 80.648, 'South Indian tiffin', ['vegetarian'], 'Iconic Andhra breakfast stop known for butter idlis and chutneys.'),
    ],
  },
  {
    regionName: 'Arunachal Pradesh',
    regionType: 'state',
    aliases: ['arunachal', 'arunachal pradesh state'],
    tourismSource: 'https://www.arunachaltourism.com',
    center: { lat: 28.218, lon: 94.7278 },
    destinations: [
      dest('Tawang Monastery', 'Tawang', 27.5861, 91.8594, ['Religious', 'Historical', 'Sightseeing', 'Hill Stations'], 10, 150, 0, 'no', 'India’s largest Buddhist monastery overlooking the dramatic snow-lined Tawang Valley.'),
      dest('Sela Pass', 'Tawang', 27.5034, 92.1038, ['Nature', 'Adventure', 'Hill Stations', 'Sightseeing'], 10, 90, 0, 'no', 'High-altitude Himalayan mountain pass at 13,700 ft framed by the frozen Sela Lake.'),
      dest('Ziro Valley', 'Ziro', 27.5949, 93.8386, ['Nature', 'Food & Culture', 'Hill Stations', 'Sightseeing'], 9, 240, 0, 'no', 'UNESCO-tentative terraced pine valley home to the Apatani tribal community.'),
      dest('Shungatser (Madhuri) Lake', 'Tawang', 27.7176, 91.8256, ['Nature', 'Sightseeing', 'Hill Stations'], 9, 120, 0, 'no', 'Serene high-altitude alpine lake framed by dead tree trunks and rugged Himalayan peaks.'),
      dest('Bomdila Monastery & Viewpoint', 'Bomdila', 27.2645, 92.4159, ['Religious', 'Hill Stations', 'Nature'], 8, 120, 0, 'no', 'Picturesque ridge town offering sweeping views of the Kangto and Gorichen peaks.'),
      dest('Namdapha National Park', 'Changlang', 27.4926, 96.3827, ['Wildlife', 'Nature', 'Adventure'], 8, 240, 300, 'yes', 'Biodiversity hotspot sheltering snow leopards, clouded leopards, and hoolock gibbons.'),
      dest('Dirang Valley & Sangti Valley', 'Dirang', 27.358, 92.2408, ['Nature', 'Hill Stations', 'Sightseeing'], 8, 150, 0, 'no', 'Tranquil Himalayan valley dotted with apple orchards, kiwi farms, and stone-built Monpa villages.'),
      dest('Nuranang (Jang) Falls', 'Tawang', 27.5882, 91.9862, ['Nature', 'Sightseeing', 'Adventure'], 8, 90, 0, 'no', 'Thunderous 100-meter waterfall near Jang surrounded by emerald alpine forests.'),
      dest('Ita Fort & Ganga Lake', 'Itanagar', 27.0844, 93.6053, ['Historical', 'Nature', 'Sightseeing'], 7, 120, 50, 'yes', '14th-century brick fort and lush forest lake marking the cultural heart of Itanagar.'),
    ],
    foodSpots: [
      food('Dragon Restaurant, Tawang', 'Tawang', 27.5865, 91.86, 'Monpa & Tibetan', ['vegetarian'], 'Warm thukpa, steamed momos, and traditional Monpa zan in Tawang town.'),
      food('Ziro Valley Tribal Kitchen', 'Ziro', 27.595, 93.839, 'Apatani Arunachali', [], 'Local Apatani smoked dishes, bamboo shoot curries, and rice beer pairings.'),
      food('Donyi Polo Local Eatery', 'Itanagar', 27.085, 93.606, 'Northeast Indian', [], 'Authentic regional thalis with local herbs and bamboo-shoot specialties.'),
    ],
  },
  {
    regionName: 'Assam',
    regionType: 'state',
    aliases: ['assam state'],
    tourismSource: 'https://tourism.assam.gov.in',
    center: { lat: 26.2006, lon: 92.9376 },
    destinations: [
      dest('Kaziranga National Park', 'Kaziranga', 26.5775, 93.1711, ['Wildlife', 'Nature', 'Adventure', 'Sightseeing'], 10, 240, 1000, 'yes', 'UNESCO World Heritage park famous for the world’s largest population of one-horned rhinoceroses.'),
      dest('Kamakhya Temple', 'Guwahati', 26.1664, 91.7055, ['Religious', 'Historical', 'Heritage'], 10, 150, 0, 'no', 'Revered Shakti Peetha perched on Nilachal Hill overlooking Guwahati and the Brahmaputra.'),
      dest('Majuli River Island', 'Majuli', 26.95, 94.1667, ['Nature', 'Food & Culture', 'Heritage', 'Religious'], 9, 240, 100, 'no', 'World’s largest river island known for vibrant Vaishnavite satras and Mishing culture.'),
      dest('Manas National Park', 'Barpeta', 26.6594, 91.0011, ['Wildlife', 'Nature', 'Adventure'], 9, 240, 800, 'yes', 'UNESCO biosphere reserve in the Himalayan foothills home to golden langurs and wild water buffaloes.'),
      dest('Sivasagar Historical Monuments (Rang Ghar & Talatal Ghar)', 'Sivasagar', 26.9826, 94.6425, ['Historical', 'Heritage', 'Sightseeing'], 8, 180, 50, 'yes', 'Royal capital of the Ahom Dynasty featuring Asia’s oldest surviving amphitheatre.'),
      dest('Umananda Island', 'Guwahati', 26.1965, 91.745, ['Religious', 'Nature', 'Sightseeing'], 8, 90, 50, 'yes', 'Smallest inhabited river island in the world set mid-stream on the Brahmaputra.'),
      dest('Jorhat Tea Estates (Tocklai & Heritage Bungalows)', 'Jorhat', 26.7509, 94.2037, ['Nature', 'Food & Culture', 'Sightseeing'], 8, 150, 200, 'no', 'Lush sprawling Assam tea gardens offering heritage walks and single-origin tea tasting.'),
      dest('Hajo Pilgrimage Complex', 'Hajo', 26.2454, 91.5248, ['Religious', 'Historical', 'Heritage'], 7, 120, 0, 'no', 'Unique multi-faith pilgrimage town uniting Hindu, Buddhist, and Islamic shrines.'),
    ],
    foodSpots: [
      food('Paradise Assamese Thali', 'Guwahati', 26.185, 91.745, 'Assamese', [], 'Traditional Assamese thali with khar, tenga fish curry, and pitha desserts.'),
      food('Kaziranga Orchid Dining Hall', 'Kaziranga', 26.582, 93.176, 'Assamese & Tribal', ['vegetarian'], 'Regional buffet featuring locally grown greens, duck curry, and Assamese rice.'),
      food('Majuli Mishing Heritage Kitchen', 'Majuli', 26.953, 94.17, 'Tribal Assamese', [], 'Authentic island cuisine prepared with organic local vegetables and bamboo herbs.'),
    ],
  },
  {
    regionName: 'Bihar',
    regionType: 'state',
    aliases: ['bihar state'],
    tourismSource: 'https://tourism.bihar.gov.in',
    center: { lat: 25.0961, lon: 85.3131 },
    destinations: [
      dest('Mahabodhi Temple Complex', 'Bodh Gaya', 24.6959, 84.9914, ['Religious', 'Historical', 'Heritage', 'Sightseeing'], 10, 180, 0, 'no', 'UNESCO World Heritage site marking the sacred Bodhi Tree where Gautama Buddha attained enlightenment.'),
      dest('Nalanda University Ruins', 'Nalanda', 25.1357, 85.4439, ['Historical', 'Heritage', 'Sightseeing'], 10, 150, 40, 'yes', 'Remains of the ancient 5th-century residential university that drew scholars across Asia.'),
      dest('Rajgir Hills, Vishwa Shanti Stupa & Ropeway', 'Rajgir', 25.0258, 85.4176, ['Historical', 'Religious', 'Nature', 'Sightseeing'], 9, 180, 150, 'yes', 'Scenic valley ringed by five sacred hills featuring the Peace Pagoda and hot springs.'),
      dest('Takht Sri Patna Sahib', 'Patna', 25.5955, 85.2291, ['Religious', 'Historical', 'Heritage'], 9, 120, 0, 'no', 'One of the five revered Sikh Takhts, birthplace of Guru Gobind Singh Ji.'),
      dest('Valmiki Tiger Reserve', 'West Champaran', 27.4342, 83.9144, ['Wildlife', 'Nature', 'Adventure'], 8, 240, 500, 'yes', 'Bihar’s sole tiger reserve nestled against the Himalayan foothills and Gandak River.'),
      dest('Vikramshila Ruins', 'Bhagalpur', 25.3247, 87.2879, ['Historical', 'Heritage'], 8, 120, 25, 'yes', 'Major ancient center of Tantric Buddhist learning dating back to the Pala Empire.'),
      dest('Vaishali Archaeological Site & Ashoka Pillar', 'Vaishali', 25.9866, 85.1283, ['Historical', 'Religious', 'Heritage'], 8, 120, 25, 'yes', 'Celebrated as the world’s first republic and a key site in Buddhist and Jain history.'),
      dest('Kakolat Waterfall', 'Nawada', 24.7161, 85.6226, ['Nature', 'Sightseeing', 'Adventure'], 8, 120, 0, 'no', 'Refreshing forested cascade plunging into a crystal-clear natural pool.'),
    ],
    foodSpots: [
      food('Be Happy Cafe & Tibetan Kitchen', 'Bodh Gaya', 24.696, 84.992, 'Tibetan & Indian', ['vegetarian'], 'Popular cafe near Mahabodhi Temple serving wholesome vegetarian plates and momos.'),
      food('Bansi Vihar Heritage Restaurant', 'Patna', 25.61, 85.137, 'Bihari & North Indian', ['vegetarian'], 'Famous Patna stop for traditional vegetarian thalis and classic Litti Chokha.'),
      food('Rajgir Local Bihari Bhojanalaya', 'Rajgir', 25.027, 85.42, 'Bihari', ['vegetarian'], 'Authentic roasted Litti Chokha, sattu paratha, and traditional sweets like khaja.'),
    ],
  },
  {
    regionName: 'Chhattisgarh',
    regionType: 'state',
    aliases: ['chhattisgarh state', 'cg'],
    tourismSource: 'https://www.chhattisgarhtourism.in',
    center: { lat: 21.2787, lon: 81.8661 },
    destinations: [
      dest('Chitrakote Waterfalls', 'Jagdalpur', 19.2072, 81.7001, ['Nature', 'Sightseeing', 'Adventure'], 10, 150, 0, 'no', 'India’s widest waterfall, nicknamed the Niagara of India, thundering across the Indravati River.'),
      dest('Tirathgarh Waterfalls', 'Jagdalpur', 18.9128, 81.8698, ['Nature', 'Sightseeing', 'Adventure'], 9, 120, 50, 'yes', 'Dramatic multi-tiered cascade set deep inside the lush Kanger Valley National Park.'),
      dest('Kanger Valley National Park & Kutumsar Caves', 'Jagdalpur', 18.8768, 81.9533, ['Wildlife', 'Nature', 'Adventure'], 9, 180, 200, 'yes', 'Dense forest sanctuary celebrated for underground limestone caves and Bastar wildlife.'),
      dest('Bhoramdeo Temple Complex', 'Kawardha', 22.1157, 81.1489, ['Historical', 'Religious', 'Heritage'], 9, 120, 0, 'no', '11th-century intricately carved temple often called the Khajuraho of Chhattisgarh.'),
      dest('Sirpur Heritage Site', 'Mahasamund', 21.3446, 82.1819, ['Historical', 'Heritage', 'Religious'], 8, 150, 25, 'yes', 'Ancient riverside archaeological hub featuring the brick Laxman Temple and Buddhist viharas.'),
      dest('Barnawapara Wildlife Sanctuary', 'Baloda Bazar', 21.4041, 82.4357, ['Wildlife', 'Nature'], 8, 180, 300, 'yes', 'Scenic sanctuary known for Indian bison (gaur), leopards, and rich birdlife.'),
      dest('Mainpat Plateau', 'Surguja', 22.8154, 83.2712, ['Hill Stations', 'Nature', 'Food & Culture'], 8, 180, 0, 'no', 'Cool forested hill station called the Shimla of Chhattisgarh with Tibetan monasteries.'),
      dest('Purkhauti Muktangan & Naya Raipur', 'Raipur', 21.1418, 81.774, ['Food & Culture', 'Sightseeing', 'Heritage'], 7, 120, 50, 'yes', 'Open-air cultural garden showcasing Chhattisgarh’s tribal art, architecture, and folklore.'),
    ],
    foodSpots: [
      food('Gadh Kalewa Traditional Kitchen', 'Raipur', 21.238, 81.633, 'Chhattisgarhi', ['vegetarian'], 'Authentic regional specialties including chila, fara, muthia, and local chutneys.'),
      food('Bastar Tribal Heritage Diner', 'Jagdalpur', 19.074, 82.022, 'Bastar Tribal', [], 'Local forest-inspired recipes, bamboo dishes, and traditional Chhattisgarh thali.'),
      food('Mainpat Tibetan Kitchen', 'Mainpat', 22.816, 83.272, 'Tibetan', ['vegetarian'], 'Steaming momos, thukpa, and local snacks overlooking the plateau.'),
    ],
  },
  {
    regionName: 'Goa',
    regionType: 'state',
    aliases: ['goa state', 'north goa', 'south goa'],
    tourismSource: 'https://goatourism.gov.in',
    center: { lat: 15.2993, lon: 74.124 },
    destinations: [
      dest('Baga Beach & Calangute Coast', 'North Goa', 15.5553, 73.7517, ['Beaches', 'Sightseeing', 'Shopping', 'Adventure'], 10, 180, 0, 'no', 'Goa’s most vibrant coastline famed for water sports, beach shacks, and lively evenings.'),
      dest('Basilica of Bom Jesus', 'Old Goa', 15.5009, 73.9116, ['Historical', 'Religious', 'Heritage', 'Sightseeing'], 10, 90, 0, 'no', 'UNESCO World Heritage Baroque church housing the mortal remains of St. Francis Xavier.'),
      dest('Dudhsagar Waterfalls', 'Mollem', 15.3144, 74.3143, ['Nature', 'Adventure', 'Wildlife', 'Sightseeing'], 10, 240, 600, 'yes', 'Four-tiered milky-white cascade plunging 310 meters along the Goa–Karnataka border.'),
      dest('Fort Aguada & Lighthouse', 'Sinquerim', 15.4922, 73.7736, ['Historical', 'Sightseeing', 'Beaches'], 9, 120, 0, 'no', '17th-century Portuguese sea fort offering sweeping views of the Arabian Sea.'),
      dest('Palolem Beach', 'South Goa', 15.01, 74.0232, ['Beaches', 'Nature', 'Wellness'], 9, 180, 0, 'no', 'Crescent-shaped turquoise bay lined with palms, kayaking, and relaxed beach huts.'),
      dest('Anjuna Beach & Flea Market', 'Anjuna', 15.5736, 73.7406, ['Beaches', 'Shopping', 'Food & Culture'], 9, 150, 0, 'no', 'Iconic red-cliff beach renowned for bohemian stalls, crafts, and sunset cafes.'),
      dest('Chapora Fort', 'Vagator', 15.6061, 73.7361, ['Historical', 'Sightseeing', 'Adventure'], 9, 90, 0, 'no', 'Hilltop fort immortalized in cinema with panoramic views over Vagator Beach.'),
      dest('Se Cathedral & Fontainhas Latin Quarter', 'Panaji', 15.4986, 73.8295, ['Heritage', 'Historical', 'Sightseeing', 'Food & Culture'], 9, 120, 0, 'no', 'Colourful Indo-Portuguese streets, heritage villas, and Asia’s largest cathedral nearby.'),
      dest('Colva Beach & Benaulim', 'South Goa', 15.2797, 73.9136, ['Beaches', 'Relaxation'], 8, 150, 0, 'no', 'Expansive white-sand shoreline known for calm sunsets and coastal seafood dining.'),
      dest('Dona Paula Viewpoint', 'Panaji', 15.4526, 73.8027, ['Sightseeing', 'Beaches'], 8, 60, 0, 'no', 'Scenic coastal headland where the Zuari and Mandovi rivers meet the Arabian Sea.'),
    ],
    foodSpots: [
      food('Fisherman’s Wharf, Mobor', 'South Goa', 15.146, 73.946, 'Goan Coastal', [], 'Iconic riverside restaurant serving Goan fish curry, xacuti, and bebinca.'),
      food('Vinayak Family Restaurant', 'Assagao', 15.595, 73.771, 'Authentic Goan', [], 'Beloved local favorite famous for crisp rava fried fish and Goan thalis.'),
      food('Britto’s, Baga Beach', 'North Goa', 15.557, 73.751, 'Goan & Seafood', [], 'Landmark beachfront eatery celebrated for seafood platters and Goan desserts.'),
      food('Gunpowder, Assagao', 'North Goa', 15.594, 73.772, 'South Indian & Goan', ['vegetarian'], 'Garden-courtyard cafe famous for Malabar parotta and spicy coastal plates.'),
    ],
  },
  {
    regionName: 'Gujarat',
    regionType: 'state',
    aliases: ['gujarat state'],
    tourismSource: 'https://www.gujarattourism.com',
    center: { lat: 22.2587, lon: 71.1924 },
    destinations: [
      dest('Statue of Unity', 'Kevadia', 21.838, 73.7191, ['Sightseeing', 'Historical', 'Heritage'], 10, 180, 380, 'yes', 'World’s tallest statue standing 182 meters high overlooking the Narmada River and Sardar Sarovar Dam.'),
      dest('Great Rann of Kutch (White Desert)', 'Kutch', 23.7337, 69.8597, ['Nature', 'Food & Culture', 'Sightseeing', 'Shopping'], 10, 240, 100, 'yes', 'Surreal white salt marsh celebrated worldwide for Rann Utsav and full-moon vistas.'),
      dest('Gir National Park', 'Junagadh', 21.1243, 70.8242, ['Wildlife', 'Nature', 'Adventure'], 10, 240, 800, 'yes', 'Last natural habitat of the majestic Asiatic Lion in Gujarat’s dry deciduous forest.'),
      dest('Somnath Jyotirlinga Temple', 'Veraval', 20.888, 70.4013, ['Religious', 'Historical', 'Heritage'], 10, 120, 0, 'no', 'First of the twelve sacred Jyotirlingas rising dramatically beside the Arabian Sea.'),
      dest('Dwarkadhish Temple', 'Dwarka', 22.2376, 68.9674, ['Religious', 'Historical', 'Heritage'], 9, 120, 0, 'no', 'Ancient Char Dham pilgrimage temple steeped in the legends of Lord Krishna.'),
      dest('Sabarmati Ashram & Old City Heritage Walk', 'Ahmedabad', 23.0607, 72.5804, ['Historical', 'Heritage', 'Sightseeing'], 9, 150, 0, 'no', 'Mahatma Gandhi’s historic riverfront residence inside UNESCO-listed Ahmedabad.'),
      dest('Rani ki Vav (Queen’s Stepwell)', 'Patan', 23.8589, 72.1016, ['Historical', 'Heritage', 'Sightseeing'], 9, 120, 40, 'yes', 'UNESCO World Heritage inverted-temple stepwell famed for intricate Solanki sculptures.'),
      dest('Modhera Sun Temple', 'Modhera', 23.5835, 72.133, ['Historical', 'Heritage', 'Sightseeing'], 8, 90, 25, 'yes', '11th-century sandstone temple dedicated to the Sun God with a symmetrical stepwell.'),
      dest('Saputara Hill Station', 'Dang', 20.579, 73.7495, ['Hill Stations', 'Nature', 'Sightseeing'], 8, 180, 0, 'no', 'Gujarat’s scenic Sahyadri hill station featuring lakes, ropeway rides, and tribal culture.'),
    ],
    foodSpots: [
      food('Agashiye Heritage Rooftop Dining', 'Ahmedabad', 23.027, 72.581, 'Gujarati Thali', ['vegetarian'], 'Iconic rooftop heritage restaurant serving elaborate seasonal Gujarati thalis.'),
      food('Manek Chowk Night Food Market', 'Ahmedabad', 23.024, 72.59, 'Gujarati Street Food', ['vegetarian'], 'Famous late-night food plaza known for dhokla, kulfi, and crispy dosas.'),
      food('Bhuj Kutchi Dabeli & Traditional Dining', 'Kutch', 23.242, 69.666, 'Kutchi Gujarati', ['vegetarian'], 'Authentic Kutchi dabeli, bajra rotla, and spicy garlic chutney.'),
      food('Dwarka Sattvik Thali House', 'Dwarka', 22.24, 68.968, 'Gujarati Vegetarian', ['vegetarian'], 'Wholesome pure-veg temple-town meals featuring dal, kadhi, and shrikhand.'),
    ],
  },
  {
    regionName: 'Haryana',
    regionType: 'state',
    aliases: ['haryana state'],
    tourismSource: 'https://haryanatourism.gov.in',
    center: { lat: 29.0588, lon: 76.0856 },
    destinations: [
      dest('Brahma Sarovar & Jyotisar', 'Kurukshetra', 29.9695, 76.837, ['Religious', 'Historical', 'Heritage', 'Sightseeing'], 9, 150, 0, 'no', 'Sacred ancient water tank and the revered birthplace of the Bhagavad Gita.'),
      dest('Pinjore (Yadavindra) Gardens', 'Panchkula', 30.7939, 76.9144, ['Nature', 'Historical', 'Sightseeing'], 9, 120, 20, 'yes', '17th-century seven-tiered Mughal garden famed for fountains, palaces, and festivals.'),
      dest('Sultanpur National Park', 'Gurugram', 28.4633, 76.8906, ['Wildlife', 'Nature', 'Sightseeing'], 8, 150, 40, 'yes', 'Renowned wetland bird sanctuary hosting hundreds of migratory birds each winter.'),
      dest('Morni Hills & Tikkar Taal', 'Panchkula', 30.6889, 77.0819, ['Hill Stations', 'Nature', 'Adventure'], 8, 180, 0, 'no', 'Haryana’s only hill station offering pine forests, tranquil twin lakes, and short treks.'),
      dest('Surajkund Lake & Heritage Village', 'Faridabad', 28.4894, 77.2847, ['Heritage', 'Shopping', 'Food & Culture'], 8, 150, 120, 'yes', '10th-century reservoir famous for the annual Surajkund International Crafts Mela.'),
      dest('DLF CyberHub & Ambience Plaza', 'Gurugram', 28.495, 77.0895, ['Food & Culture', 'Shopping', 'Sightseeing'], 8, 150, 0, 'no', 'Vibrant dining and entertainment district representing modern Haryana.'),
      dest('Heritage Transport Museum', 'Gurugram', 28.3168, 76.916, ['Historical', 'Sightseeing'], 8, 120, 400, 'yes', 'India’s first comprehensive museum celebrating vintage cars, railways, and aviation.'),
      dest('Damdama Lake', 'Sohna', 28.2994, 77.1292, ['Nature', 'Adventure', 'Sightseeing'], 7, 150, 0, 'no', 'Aravalli hillside lake popular for boating, kayaking, and weekend escapes.'),
    ],
    foodSpots: [
      food('Amrik Sukhdev Dhaba', 'Murthal', 29.0265, 77.068, 'Punjabi & Haryanvi', ['vegetarian'], 'Legendary highway dhaba famed across North India for tandoori parathas and white butter.'),
      food('CyberHub Social & Regional Dining', 'Gurugram', 28.495, 77.089, 'North Indian & Global', [], 'Lively dining promenade with multi-cuisine restaurants and cafes.'),
      food('Haryana Tourism Parakeet / Kurukshetra Dining', 'Kurukshetra', 29.97, 76.84, 'Haryanvi Vegetarian', ['vegetarian'], 'Traditional desi ghee meals, bajra khichdi, and sweet lassi.'),
    ],
  },
  {
    regionName: 'Himachal Pradesh',
    regionType: 'state',
    aliases: ['himachal', 'hp', 'himachal pradesh state'],
    tourismSource: 'https://himachaltourism.gov.in',
    center: { lat: 31.1048, lon: 77.1734 },
    destinations: [
      dest('The Ridge, Mall Road & Christ Church', 'Shimla', 31.1046, 77.174, ['Hill Stations', 'Historical', 'Shopping', 'Sightseeing'], 10, 180, 0, 'no', 'Iconic colonial-era promenade crowned by Shimla’s historic Gothic church and mountain views.'),
      dest('Solang Valley & Hadimba Temple', 'Manali', 32.3166, 77.1574, ['Adventure', 'Hill Stations', 'Nature', 'Religious'], 10, 210, 0, 'no', 'Adventure hub for paragliding, snow activities, and cedar-forest temples in Kullu Valley.'),
      dest('Rohtang Pass & Atal Tunnel Route', 'Manali', 32.3716, 77.2466, ['Adventure', 'Nature', 'Hill Stations', 'Sightseeing'], 10, 240, 500, 'yes', 'Dramatic high-altitude snow pass connecting Kullu with Lahaul and Spiti.'),
      dest('McLeod Ganj & Tsuglagkhang Dalai Lama Temple', 'Dharamshala', 32.2386, 76.3213, ['Religious', 'Hill Stations', 'Food & Culture', 'Shopping'], 9, 180, 0, 'no', 'Serene Tibetan spiritual center tucked below the snow-capped Dhauladhar range.'),
      dest('Spiti Valley & Key Monastery', 'Spiti', 32.2981, 78.0114, ['Nature', 'Adventure', 'Religious', 'Sightseeing'], 9, 240, 0, 'no', 'High-altitude cold desert valley crowned by a thousand-year-old hilltop Buddhist monastery.'),
      dest('Khajjiar Meadows & Dalhousie', 'Dalhousie', 32.5558, 76.0656, ['Hill Stations', 'Nature', 'Sightseeing'], 9, 180, 0, 'no', 'Emerald saucer-shaped alpine meadow framed by deodar forests, called Mini Switzerland.'),
      dest('Bir Billing Paragliding Site', 'Bir', 32.0439, 76.7166, ['Adventure', 'Hill Stations', 'Nature'], 9, 180, 2500, 'yes', 'One of the world’s premier paragliding take-off sites with monastery cafes below.'),
      dest('Kasol & Parvati Valley', 'Kasol', 32.01, 77.315, ['Nature', 'Adventure', 'Food & Culture', 'Hill Stations'], 9, 180, 0, 'no', 'Pine-scented riverside village famous for trekking trails to Kheerganga and cozy cafes.'),
      dest('Great Himalayan National Park', 'Kullu', 31.7347, 77.5608, ['Wildlife', 'Nature', 'Adventure'], 8, 240, 200, 'yes', 'UNESCO heritage alpine park home to blue sheep, snow leopards, and dramatic river valleys.'),
    ],
    foodSpots: [
      food('Johnson’s Cafe & Restaurant', 'Manali', 32.248, 77.189, 'Himachali & Continental', [], 'Beloved Old Manali courtyard serving fresh Himalayan trout and wood-fired fare.'),
      food('Cafe Simla Times', 'Shimla', 31.104, 77.175, 'Cafe & Himachali', ['vegetarian'], 'Panoramic Mall Road cafe with live music, pizzas, and local teas.'),
      food('Illiterati Books & Coffee', 'McLeod Ganj', 32.242, 76.322, 'Tibetan & Cafe', ['vegetarian'], 'Mountain-view book cafe famed for warm soups, momos, and fresh bakes.'),
      food('Evergreen Cafe, Kasol', 'Kasol', 32.01, 77.315, 'Israeli & Himachali', ['vegetarian'], 'Classic Parvati Valley hangout serving hummus platters, shakshuka, and siddu.'),
    ],
  },
  {
    regionName: 'Jharkhand',
    regionType: 'state',
    aliases: ['jharkhand state'],
    tourismSource: 'https://tourism.jharkhand.gov.in',
    center: { lat: 23.6102, lon: 85.2799 },
    destinations: [
      dest('Baba Baidyanath Jyotirlinga Temple', 'Deoghar', 24.4925, 86.7, ['Religious', 'Historical', 'Heritage'], 10, 150, 0, 'no', 'Major Hindu pilgrimage site housing one of the twelve sacred Jyotirlingas.'),
      dest('Hundru Waterfalls', 'Ranchi', 23.45, 85.667, ['Nature', 'Sightseeing', 'Adventure'], 9, 120, 20, 'yes', 'Scenic 98-meter cascade carved by the Subarnarekha River amidst rugged forests.'),
      dest('Betla National Park', 'Latehar', 23.8866, 84.1912, ['Wildlife', 'Nature', 'Adventure'], 9, 240, 200, 'yes', 'Palamau reserve known for elephants, bison, tigers, and historic Palamu Forts.'),
      dest('Netarhat Hill Station', 'Latehar', 23.467, 84.267, ['Hill Stations', 'Nature', 'Sightseeing'], 9, 180, 0, 'no', 'Chotanagpur’s Queen of Hills celebrated for pine-lined sunrise and sunset viewpoints.'),
      dest('Parasnath Hill (Shikharji)', 'Giridih', 23.9636, 86.1303, ['Religious', 'Adventure', 'Nature'], 9, 240, 0, 'no', 'Jharkhand’s highest peak and the most sacred pilgrimage mountain for Jains.'),
      dest('Dassam & Jonha Waterfalls', 'Ranchi', 23.145, 85.467, ['Nature', 'Sightseeing'], 8, 150, 20, 'yes', 'Twin celebrated waterfalls outside Ranchi ideal for scenic drives and nature photography.'),
      dest('Patratu Valley', 'Ramgarh', 23.635, 85.291, ['Nature', 'Sightseeing', 'Adventure'], 8, 120, 0, 'no', 'Sweeping hairpin ghat road overlooking emerald Patratu Dam and forested hills.'),
      dest('Jubilee Park & Dalma Wildlife Sanctuary', 'Jamshedpur', 22.8131, 86.1832, ['Nature', 'Wildlife', 'Sightseeing'], 7, 150, 30, 'yes', 'Expansive botanical park backed by elephant habitats across the Dalma hills.'),
    ],
    foodSpots: [
      food('Kaveri Restaurant, Ranchi', 'Ranchi', 23.368, 85.325, 'North Indian & Jharkhand', ['vegetarian'], 'Long-standing Ranchi favorite serving wholesome thalis and local snacks.'),
      food('Dhuska & Litti Street Kitchen', 'Deoghar', 24.485, 86.695, 'Jharkhandi', ['vegetarian'], 'Traditional deep-fried rice-lentil dhuska with spicy chana ghugni.'),
      food('Netarhat Forest Retreat Dining', 'Netarhat', 23.468, 84.268, 'Regional Indian', ['vegetarian'], 'Homely hill-station meals prepared with fresh local produce.'),
    ],
  },
  {
    regionName: 'Karnataka',
    regionType: 'state',
    aliases: ['karnataka state'],
    tourismSource: 'https://www.karnatakatourism.org',
    center: { lat: 15.3173, lon: 75.7139 },
    destinations: [
      dest('Mysore Palace', 'Mysuru', 12.3052, 76.6552, ['Historical', 'Heritage', 'Sightseeing'], 10, 150, 100, 'yes', 'Opulent Indo-Saracenic royal palace dazzling with stained glass and Sunday night illuminations.'),
      dest('Hampi UNESCO Ruins (Virupaksha & Vittala Temple)', 'Hampi', 15.335, 76.46, ['Historical', 'Heritage', 'Sightseeing', 'Adventure'], 10, 240, 40, 'yes', 'Surreal boulder-strewn capital of the Vijayanagara Empire with its iconic stone chariot.'),
      dest('Coorg (Abbey Falls & Raja’s Seat)', 'Kodagu', 12.4586, 75.7166, ['Hill Stations', 'Nature', 'Food & Culture', 'Sightseeing'], 10, 180, 50, 'yes', 'Lush coffee-scented hills of the Western Ghats famed for misty waterfalls and estates.'),
      dest('Gokarna Beaches (Om & Kudle Beach)', 'Gokarna', 14.5194, 74.322, ['Beaches', 'Nature', 'Religious', 'Adventure'], 9, 210, 0, 'no', 'Laid-back coastal temple town celebrated for Om-shaped coves and scenic cliff treks.'),
      dest('Jog Falls', 'Shivamogga', 14.2294, 74.8125, ['Nature', 'Sightseeing', 'Adventure'], 9, 120, 30, 'yes', 'India’s iconic plunge waterfall roaring 253 meters down the Sharavathi River gorge.'),
      dest('Chikmagalur & Mullayanagiri Peak', 'Chikmagalur', 13.3909, 75.7214, ['Hill Stations', 'Nature', 'Adventure'], 9, 210, 0, 'no', 'Karnataka’s highest peak framed by aromatic heritage coffee plantations.'),
      dest('Bandipur National Park', 'Chamarajanagar', 11.6664, 76.6291, ['Wildlife', 'Nature', 'Adventure'], 9, 180, 500, 'yes', 'Premier Nilgiri Biosphere tiger reserve ideal for dawn and dusk jeep safaris.'),
      dest('Badami, Pattadakal & Aihole Cave Temples', 'Bagalkot', 15.918, 75.685, ['Historical', 'Heritage', 'Religious'], 8, 180, 40, 'yes', '6th-century Chalukyan sandstone cave temples carved into dramatic red cliff walls.'),
      dest('Lalbagh Botanical Garden & Vidhana Soudha', 'Bengaluru', 12.9507, 77.5848, ['Nature', 'Sightseeing', 'Shopping'], 8, 150, 30, 'yes', 'Historic 240-acre garden and glasshouse paired with Bengaluru’s grand legislative landmark.'),
      dest('Belur & Halebidu Hoysala Temples', 'Hassan', 13.165, 75.8615, ['Historical', 'Heritage', 'Religious'], 8, 150, 0, 'no', 'UNESCO-inscribed soapstone temples famed for astonishingly intricate 12th-century friezes.'),
    ],
    foodSpots: [
      food('MTR (Mavalli Tiffin Rooms)', 'Bengaluru', 12.955, 77.5855, 'Karnataka Udupi', ['vegetarian'], 'Legendary heritage eatery serving crispy ghee masala dosa and filter coffee since 1924.'),
      food('Vinayaka Mylari', 'Mysuru', 12.313, 76.657, 'Mysuru Dosa', ['vegetarian'], 'Iconic stop celebrated for pillowy soft Mylari butter dosas.'),
      food('Coorg Cuisine, Madikeri', 'Kodagu', 12.423, 75.738, 'Kodava Coorgi', [], 'Authentic Kodava specialties including pandi curry, kadambuttu, and bamboo shoot fry.'),
      food('Mango Tree Restaurant, Hampi', 'Hampi', 15.335, 76.462, 'South Indian & Cafe', ['vegetarian'], 'Relaxed traveler favorite overlooking banana plantations with flavorful thalis.'),
    ],
  },
  {
    regionName: 'Kerala',
    regionType: 'state',
    aliases: ['kerala state', 'gods own country', "god's own country"],
    tourismSource: 'https://www.keralatourism.org',
    center: { lat: 10.8505, lon: 76.2711 },
    destinations: [
      dest('Munnar Tea Gardens & Eravikulam National Park', 'Munnar', 10.0889, 77.0595, ['Hill Stations', 'Nature', 'Wildlife', 'Sightseeing'], 10, 240, 200, 'yes', 'Rolling emerald tea estates, misty Western Ghats peaks, and home to the endangered Nilgiri tahr.'),
      dest('Alleppey Backwaters & Houseboat Cruise', 'Alleppey', 9.4981, 76.3388, ['Backwaters', 'Nature', 'Sightseeing', 'Wellness'], 10, 240, 1500, 'yes', 'Iconic palm-fringed canals and tranquil lagoons best experienced aboard a traditional kettuvallam houseboat.'),
      dest('Fort Kochi & Chinese Fishing Nets', 'Kochi', 9.9658, 76.2421, ['Historical', 'Heritage', 'Food & Culture', 'Shopping', 'Sightseeing'], 10, 180, 0, 'no', 'Historic port enclave blending colonial lanes, cantilevered fishing nets, spice markets, and art cafes.'),
      dest('Wayanad (Edakkal Caves & Banasura Sagar Dam)', 'Wayanad', 11.6267, 76.2342, ['Nature', 'Adventure', 'Historical', 'Hill Stations'], 9, 240, 100, 'yes', 'Forested highland district known for prehistoric rock carvings, waterfalls, and mist-clad peaks.'),
      dest('Varkala Cliff & Papanasam Beach', 'Varkala', 8.7379, 76.7163, ['Beaches', 'Nature', 'Wellness', 'Sightseeing'], 9, 180, 0, 'no', 'Dramatic red laterite cliffs dropping straight to the Arabian Sea, lined with sunset cafes and yoga retreats.'),
      dest('Kovalam Lighthouse Beach', 'Thiruvananthapuram', 8.3988, 76.9781, ['Beaches', 'Wellness', 'Sightseeing'], 9, 150, 0, 'no', 'Crescent coastal bay crowned by a striped red-and-white lighthouse with panoramic ocean views.'),
      dest('Thekkady & Periyar Wildlife Sanctuary', 'Thekkady', 9.5916, 77.1603, ['Wildlife', 'Nature', 'Adventure'], 9, 210, 450, 'yes', 'Spice-scented reserve offering tranquil boat safaris to spot wild elephants around Periyar Lake.'),
      dest('Athirappilly Waterfalls', 'Thrissur', 10.2851, 76.5698, ['Nature', 'Sightseeing', 'Adventure'], 9, 120, 50, 'yes', 'Kerala’s largest waterfall, an 80-foot thunderous cascade surrounded by lush Sholayar rainforest.'),
      dest('Sree Padmanabhaswamy Temple', 'Thiruvananthapuram', 8.4828, 76.9436, ['Religious', 'Historical', 'Heritage'], 9, 120, 0, 'no', 'Architectural masterpiece in Dravidian-Kerala style renowned as one of India’s most sacred temples.'),
      dest('Kumarakom Bird Sanctuary & Vembanad Lake', 'Kumarakom', 9.6175, 76.4301, ['Backwaters', 'Wildlife', 'Nature', 'Wellness'], 8, 150, 100, 'yes', 'Serene backwater village bordering Vembanad Lake, prized for migratory birds and Ayurveda resorts.'),
      dest('Mattancherry Palace & Jew Town Spice Market', 'Kochi', 9.9574, 76.2597, ['Historical', 'Shopping', 'Heritage', 'Food & Culture'], 8, 120, 20, 'yes', '16th-century mural-lined palace beside fragrant antique and spice-trading lanes.'),
      dest('Bekal Fort', 'Kasaragod', 12.3929, 75.0333, ['Historical', 'Beaches', 'Sightseeing'], 8, 120, 25, 'yes', 'Kerala’s largest coastal fort curving dramatically into the Arabian Sea.'),
    ],
    foodSpots: [
      food('Kashi Art Cafe', 'Kochi', 9.9675, 76.244, 'Cafe & Kerala Fusion', ['vegetarian'], 'Iconic Fort Kochi gallery cafe celebrated for breakfast plates, fresh cakes, and coffee.'),
      food('Paragon Restaurant', 'Kochi', 10.0085, 76.308, 'Malabar Kerala', [], 'Legendary culinary icon famous for Malabar biryani, appam, and fish mango curry.'),
      food('Thaff Delicacy / Cassava Traditional Kitchen', 'Alleppey', 9.498, 76.338, 'Alleppey Backwater Cuisine', [], 'Fresh karimeen pollichathu (pearl spot in banana leaf) and traditional Kerala sadya.'),
      food('Saravana Bhavan / Rapsy Restaurant', 'Munnar', 10.0885, 77.06, 'Kerala & South Indian', ['vegetarian'], 'Popular hill-station stop for hearty appam-stew, parottas, and steaming filter coffee.'),
      food('Cafe del Mar, Varkala Cliff', 'Varkala', 8.7385, 76.7045, 'Coastal Seafood & Cafe', [], 'Cliffside ocean-view dining famed for fresh catch grills and tropical smoothies.'),
    ],
  },
  {
    regionName: 'Madhya Pradesh',
    regionType: 'state',
    aliases: ['mp', 'madhya pradesh state', 'heart of india'],
    tourismSource: 'https://www.mptourism.com',
    center: { lat: 22.9734, lon: 78.6569 },
    destinations: [
      dest('Khajuraho Group of Monuments', 'Khajuraho', 24.8529, 79.922, ['Historical', 'Heritage', 'Religious', 'Sightseeing'], 10, 180, 40, 'yes', 'UNESCO World Heritage Nagara temples famed for exquisite medieval sandstone sculptures.'),
      dest('Sanchi Stupa', 'Sanchi', 23.4793, 77.7397, ['Historical', 'Heritage', 'Religious'], 10, 120, 40, 'yes', 'Oldest surviving stone Buddhist monument commissioned by Emperor Ashoka.'),
      dest('Bandhavgarh National Park', 'Umaria', 23.7224, 81.0243, ['Wildlife', 'Nature', 'Adventure'], 10, 240, 1200, 'yes', 'Renowned tiger reserve boasting one of India’s highest Royal Bengal tiger densities.'),
      dest('Kanha National Park', 'Mandla', 22.3345, 80.6115, ['Wildlife', 'Nature', 'Adventure'], 9, 240, 1200, 'yes', 'Lush sal forests and meadows that inspired Rudyard Kipling’s The Jungle Book.'),
      dest('Mahakaleshwar Jyotirlinga & Mahakal Lok', 'Ujjain', 23.1828, 75.7682, ['Religious', 'Historical', 'Heritage'], 10, 150, 0, 'no', 'Sacred Jyotirlinga shrine paired with the monumental sculpted Mahakal Lok corridor.'),
      dest('Gwalior Fort & Jai Vilas Palace', 'Gwalior', 26.2313, 78.1695, ['Historical', 'Heritage', 'Sightseeing'], 9, 180, 150, 'yes', 'Commanding hilltop citadel known as the Gibraltar of India with vibrant blue-tiled walls.'),
      dest('Pachmarhi Hill Station & Bee Falls', 'Pachmarhi', 22.4674, 78.4346, ['Hill Stations', 'Nature', 'Adventure', 'Sightseeing'], 9, 210, 0, 'no', 'Satpura’s sole hill station packed with misty waterfalls, caves, and forest viewpoints.'),
      dest('Orchha Fort Complex & Betwa River', 'Orchha', 25.3519, 78.641, ['Historical', 'Heritage', 'Sightseeing', 'Religious'], 9, 180, 30, 'yes', 'Atmospheric medieval Bundela palaces and riverside cenotaphs frozen in time.'),
      dest('Bhimbetka Rock Shelters', 'Raisen', 22.9372, 77.6122, ['Historical', 'Heritage', 'Nature'], 8, 120, 25, 'yes', 'UNESCO prehistoric rock shelters displaying 30,000-year-old cave paintings.'),
      dest('Bhedaghat Marble Rocks & Dhuandhar Falls', 'Jabalpur', 23.1306, 79.8007, ['Nature', 'Sightseeing', 'Adventure'], 9, 150, 100, 'yes', 'Towering white marble gorges along the Narmada culminating in misty Dhuandhar Falls.'),
    ],
    foodSpots: [
      food('Sarafa Bazaar Night Street Food', 'Indore', 22.7177, 75.8545, 'Indori Street Food', ['vegetarian'], 'Legendary jewelry market transforming nightly into India’s most famous street-food lane.'),
      food('Chappan Dukan, Indore', 'Indore', 22.7244, 75.8842, 'Malwa Street Food', ['vegetarian'], 'Iconic 56-shop plaza famous for poha-jalebi, bhutte ka kees, and sweets.'),
      food('Raja Cafe, Khajuraho', 'Khajuraho', 24.853, 79.923, 'North Indian & Cafe', ['vegetarian'], 'Relaxed terrace eatery directly across from the Western Group of Temples.'),
      food('Betwa Retreat Traditional Thali', 'Orchha', 25.352, 78.642, 'Bundelkhandi', ['vegetarian'], 'Regional meals served overlooking the historic riverfront cenotaphs.'),
    ],
  },
  {
    regionName: 'Maharashtra',
    regionType: 'state',
    aliases: ['maharashtra state', 'mh'],
    tourismSource: 'https://www.maharashtratourism.gov.in',
    center: { lat: 19.7515, lon: 75.7139 },
    destinations: [
      dest('Ajanta Caves', 'Chhatrapati Sambhajinagar', 20.5519, 75.7033, ['Historical', 'Heritage', 'Religious', 'Sightseeing'], 10, 210, 40, 'yes', 'UNESCO rock-cut Buddhist cave sanctuaries preserving extraordinary 2,000-year-old frescoes.'),
      dest('Ellora Caves (Kailasa Temple)', 'Chhatrapati Sambhajinagar', 20.0268, 75.1771, ['Historical', 'Heritage', 'Religious', 'Sightseeing'], 10, 210, 40, 'yes', 'Monumental monolithic rock-cut temples representing Hindu, Buddhist, and Jain traditions.'),
      dest('Gateway of India & Marine Drive', 'Mumbai', 18.922, 72.8347, ['Sightseeing', 'Historical', 'Heritage', 'Shopping'], 10, 150, 0, 'no', 'Mumbai’s iconic harbor arch paired with the sweeping Queen’s Necklace seafront promenade.'),
      dest('Lonavala, Khandala & Tiger’s Leap', 'Lonavala', 18.7557, 73.4091, ['Hill Stations', 'Nature', 'Adventure', 'Sightseeing'], 9, 180, 0, 'no', 'Popular Sahyadri getaway famed for monsoon waterfalls, forts, and peanut chikki.'),
      dest('Mahabaleshwar & Arthur’s Seat', 'Mahabaleshwar', 17.9237, 73.6586, ['Hill Stations', 'Nature', 'Sightseeing', 'Food & Culture'], 9, 210, 0, 'no', 'Strawberry capital of India offering sweeping valley viewpoints and Venna Lake boating.'),
      dest('Shirdi Sai Baba Temple', 'Shirdi', 19.7662, 74.4762, ['Religious', 'Sightseeing'], 10, 150, 0, 'no', 'One of India’s most revered spiritual centers visited by millions of devotees annually.'),
      dest('Tadoba-Andhari Tiger Reserve', 'Chandrapur', 20.2423, 79.3607, ['Wildlife', 'Nature', 'Adventure'], 9, 240, 1000, 'yes', 'Maharashtra’s oldest and largest national park, famed for thrilling tiger sightings.'),
      dest('Alibaug Beach & Kolaba Fort', 'Alibaug', 18.6414, 72.8722, ['Beaches', 'Historical', 'Sightseeing'], 8, 180, 0, 'no', 'Breezy coastal retreat across Mumbai harbor with a tidal 17th-century sea fort.'),
      dest('Shaniwar Wada & Aga Khan Palace', 'Pune', 18.5196, 73.8554, ['Historical', 'Heritage', 'Sightseeing'], 8, 150, 25, 'yes', 'Maratha Peshwa citadel and serene memorial palace reflecting Pune’s royal heritage.'),
      dest('Elephanta Caves', 'Mumbai', 18.9633, 72.9315, ['Historical', 'Heritage', 'Sightseeing'], 8, 180, 40, 'yes', 'UNESCO island cave complex reached by ferry, famed for its monumental Trimurti sculpture.'),
    ],
    foodSpots: [
      food('Leopold Cafe & Colaba Dining', 'Mumbai', 18.922, 72.8315, 'Irani Cafe & Multi-cuisine', [], 'Historic Colaba landmark near Gateway of India serving classic Bombay bites.'),
      food('Britannia & Co. Parsi Diner', 'Mumbai', 18.936, 72.839, 'Parsi & Irani', [], 'Iconic Ballard Estate institution famous for berry pulao and caramel custard.'),
      food('Vaishali, FC Road', 'Pune', 18.522, 73.841, 'South Indian & Maharashtrian', ['vegetarian'], 'Beloved Pune institution famed for SPDP, dosas, and filter coffee.'),
      food('Mapro Garden Cafe, Mahabaleshwar', 'Mahabaleshwar', 17.926, 73.719, 'Cafe & Strawberry Treats', ['vegetarian'], 'Scenic hill-station cafe known for fresh strawberry cream and wood-fired sandwiches.'),
    ],
  },
  {
    regionName: 'Manipur',
    regionType: 'state',
    aliases: ['manipur state'],
    tourismSource: 'https://manipurtourism.gov.in',
    center: { lat: 24.6637, lon: 93.9063 },
    destinations: [
      dest('Loktak Lake & Sendra Island', 'Bishnupur', 24.5579, 93.8165, ['Nature', 'Sightseeing', 'Wildlife'], 10, 180, 50, 'no', 'Largest freshwater lake in Northeast India dotted with unique floating phumdis.'),
      dest('Keibul Lamjao National Park', 'Bishnupur', 24.4998, 93.829, ['Wildlife', 'Nature', 'Adventure'], 10, 180, 100, 'yes', 'World’s only floating national park and last home of the endangered Sangai brow-antlered deer.'),
      dest('Kangla Fort', 'Imphal', 24.8074, 93.9438, ['Historical', 'Heritage', 'Sightseeing'], 9, 120, 30, 'yes', 'Ancient seat of Manipur’s kings surrounded by sacred shrines, moats, and museums.'),
      dest('Ima Keithel (Mother’s Market)', 'Imphal', 24.808, 93.934, ['Shopping', 'Food & Culture', 'Sightseeing'], 9, 120, 0, 'no', 'World’s largest all-women-run traditional market offering handlooms, crafts, and local produce.'),
      dest('Shirui Kashong Hills', 'Ukhrul', 25.1297, 94.4562, ['Hill Stations', 'Nature', 'Adventure'], 8, 180, 0, 'no', 'Scenic mountain ridges famed for the rare seasonal Shirui Lily found nowhere else on Earth.'),
      dest('INA Memorial & Moirang Museum', 'Moirang', 24.5048, 93.7764, ['Historical', 'Heritage'], 8, 90, 20, 'yes', 'Historic town where the Indian National Army first hoisted the tricolor on Indian soil.'),
      dest('Andro Cultural Heritage Village', 'Imphal East', 24.756, 94.041, ['Food & Culture', 'Heritage'], 7, 120, 50, 'yes', 'Traditional pottery village preserving a sacred eternal fire and museum of tribal arts.'),
    ],
    foodSpots: [
      food('Luxmi Kitchen, Imphal', 'Imphal', 24.808, 93.937, 'Manipuri', [], 'Celebrated traditional eatery serving authentic Manipuri thalis with eromba and black-rice kheer.'),
      food('Sendra Park Lakeside Restaurant', 'Loktak', 24.558, 93.816, 'Manipuri & Indian', ['vegetarian'], 'Panoramic hilltop dining overlooking Loktak Lake’s floating islands.'),
      food('Ima Keithel Local Tea & Snacks', 'Imphal', 24.808, 93.934, 'Local Street Food', ['vegetarian'], 'Fresh chak-hao (black rice) delicacies and singju salads inside the market.'),
    ],
  },
  {
    regionName: 'Meghalaya',
    regionType: 'state',
    aliases: ['meghalaya state', 'abode of clouds'],
    tourismSource: 'https://www.meghalayatourism.in',
    center: { lat: 25.467, lon: 91.3662 },
    destinations: [
      dest('Double Decker Living Root Bridge, Nongriat', 'Cherrapunji', 25.2528, 91.6719, ['Nature', 'Adventure', 'Sightseeing'], 10, 240, 50, 'yes', 'Iconic bio-engineered bridge woven from living rubber tree roots deep inside the rainforest.'),
      dest('Nohkalikai Falls', 'Cherrapunji', 25.2756, 91.6865, ['Nature', 'Sightseeing'], 10, 90, 50, 'yes', 'India’s tallest plunge waterfall tumbling 340 meters into a vivid turquoise plunge pool.'),
      dest('Dawki & Umngot River', 'Dawki', 25.1846, 92.0209, ['Nature', 'Adventure', 'Sightseeing'], 10, 150, 200, 'yes', 'Crystal-clear emerald river so transparent that wooden boats appear to float in mid-air.'),
      dest('Mawlynnong (Cleanest Village in Asia)', 'East Khasi Hills', 25.202, 91.9162, ['Nature', 'Food & Culture', 'Sightseeing'], 9, 120, 50, 'yes', 'Picturesque Khasi village famed for living root bridges, bamboo skywalks, and manicured lanes.'),
      dest('Umiam Lake & Ward’s Lake', 'Shillong', 25.6542, 91.894, ['Nature', 'Hill Stations', 'Sightseeing'], 9, 120, 50, 'yes', 'Sweeping misty reservoir welcoming visitors to Shillong, Scotland of the East.'),
      dest('Laitlum Canyons', 'Shillong', 25.4488, 91.9082, ['Nature', 'Adventure', 'Hill Stations'], 9, 150, 0, 'no', 'Dramatic amphitheatre of steep emerald gorges and cloud-swept ridges.'),
      dest('Mawsmai Limestone Cave', 'Cherrapunji', 25.2446, 91.724, ['Adventure', 'Nature', 'Sightseeing'], 8, 90, 40, 'yes', 'Illuminated limestone cave passages showcasing natural formations near Sohra.'),
      dest('Wei Sawdong Falls', 'Cherrapunji', 25.2804, 91.6736, ['Nature', 'Adventure'], 8, 120, 50, 'yes', 'Three-tiered emerald forest waterfall reached by a short scenic bamboo-railing trail.'),
      dest('Don Bosco Museum & Police Bazar', 'Shillong', 25.5882, 91.8902, ['Food & Culture', 'Shopping', 'Historical'], 8, 150, 100, 'yes', 'Seven-story cultural museum celebrating all Northeast Indian tribes beside Shillong’s main market.'),
    ],
    foodSpots: [
      food('Dylan’s Cafe, Shillong', 'Shillong', 25.568, 91.896, 'Cafe & Continental', ['vegetarian'], 'Shillong’s beloved music-themed cafe serving warm soups, burgers, and artisan coffee.'),
      food('Jadoh Kitchen, Police Bazar', 'Shillong', 25.576, 91.883, 'Khasi Traditional', [], 'Famous local meal of fragrant turmeric rice cooked with Khasi spices and fresh greens.'),
      food('Orange Roots, Sohra', 'Cherrapunji', 25.272, 91.73, 'Pure Vegetarian Indian', ['vegetarian'], 'Reliable Cherrapunji favorite offering hearty North Indian and Khasi vegetarian thalis.'),
    ],
  },
  {
    regionName: 'Mizoram',
    regionType: 'state',
    aliases: ['mizoram state'],
    tourismSource: 'https://tourism.mizoram.gov.in',
    center: { lat: 23.1645, lon: 92.9376 },
    destinations: [
      dest('Reiek Tlang & Heritage Village', 'Reiek', 23.6947, 92.607, ['Hill Stations', 'Adventure', 'Nature', 'Food & Culture'], 9, 180, 50, 'yes', 'Scenic ridge hike offering panoramic views of Mizo hills and a model traditional village.'),
      dest('Vantawng Waterfalls', 'Serchhip', 23.257, 92.753, ['Nature', 'Sightseeing'], 9, 120, 20, 'yes', 'Mizoram’s tallest waterfall cascading 229 meters down lush green cliffs.'),
      dest('Phawngpui (Blue Mountain) National Park', 'Lawngtlai', 22.6333, 93.04, ['Wildlife', 'Nature', 'Adventure', 'Hill Stations'], 9, 240, 100, 'yes', 'Highest peak in Mizoram celebrated for orchids, rhododendrons, and sweeping valleys.'),
      dest('Durtlang Hills & Solomon’s Temple', 'Aizawl', 23.771, 92.732, ['Sightseeing', 'Religious', 'Hill Stations'], 8, 120, 0, 'no', 'Iconic ridge viewpoints overlooking Aizawl’s hillside skyline and gleaming white marble church.'),
      dest('Tam Dil Lake', 'Saitual', 23.743, 92.953, ['Nature', 'Sightseeing'], 8, 120, 50, 'yes', 'Tranquil forested lake prized for boating, birdlife, and peaceful mountain picnics.'),
      dest('Champhai Vineyards & Murlen National Park', 'Champhai', 23.457, 93.329, ['Nature', 'Wildlife', 'Food & Culture'], 8, 180, 100, 'yes', 'Borderland hill town famed for rolling vineyards and dense evergreen wildlife sanctuary.'),
    ],
    foodSpots: [
      food('Red Pepper Restaurant, Aizawl', 'Aizawl', 23.727, 92.717, 'Mizo & Pan-Asian', [], 'Popular city diner offering authentic Mizo bai stew, smoked dishes, and Asian plates.'),
      food('David’s Kitchen, Aizawl', 'Aizawl', 23.736, 92.719, 'Mizo & Indian', [], 'Cozy local kitchen known for traditional rice platters and bamboo shoot specialties.'),
      food('Cafe Escapade, Aizawl', 'Aizawl', 23.73, 92.718, 'Cafe', ['vegetarian'], 'Hillside cafe serving local coffees, pastries, and relaxed city views.'),
    ],
  },
  {
    regionName: 'Nagaland',
    regionType: 'state',
    aliases: ['nagaland state'],
    tourismSource: 'https://tourism.nagaland.gov.in',
    center: { lat: 26.1584, lon: 94.5624 },
    destinations: [
      dest('Dzukou Valley', 'Kohima', 25.561, 94.072, ['Adventure', 'Nature', 'Hill Stations', 'Sightseeing'], 10, 240, 100, 'yes', 'Emerald rolling alpine meadows famed for seasonal Dzukou lilies and sweeping cloudscapes.'),
      dest('Kisama Heritage Village', 'Kohima', 25.605, 94.113, ['Food & Culture', 'Heritage', 'Sightseeing'], 10, 150, 50, 'yes', 'Permanent cultural showcase of all 16 Naga tribes and home of the iconic Hornbill Festival.'),
      dest('Kohima War Cemetery', 'Kohima', 25.6685, 94.1045, ['Historical', 'Heritage', 'Sightseeing'], 9, 90, 0, 'no', 'Solemn hilltop memorial honoring World War II soldiers from the pivotal Battle of Kohima.'),
      dest('Khonoma Green Village', 'Kohima', 25.653, 94.022, ['Nature', 'Food & Culture', 'Heritage'], 9, 180, 0, 'no', 'India’s first green village celebrated for terraced alder farms and Angami heritage.'),
      dest('Longwa Village, Mon', 'Mon', 26.647, 95.197, ['Food & Culture', 'Heritage', 'Sightseeing'], 8, 180, 0, 'no', 'Remarkable Konyak Naga village whose chief’s home literally straddles the India–Myanmar border.'),
      dest('Japfu Peak', 'Kohima', 25.598, 94.063, ['Adventure', 'Nature', 'Hill Stations'], 8, 240, 0, 'no', 'Nagaland’s second-highest peak offering thrilling sunrise vistas over Dzukou Valley.'),
      dest('Kachari Ruins', 'Dimapur', 25.908, 93.726, ['Historical', 'Heritage'], 7, 90, 20, 'yes', 'Mysterious 10th-century mushroom-shaped stone monoliths from the ancient Kachari Kingdom.'),
    ],
    foodSpots: [
      food('Naga Kitchen, Kohima', 'Kohima', 25.67, 94.107, 'Naga Traditional', [], 'Famous spot for authentic Naga thalis featuring smoked meats, raja mircha chutney, and local greens.'),
      food('D Cafe, Kohima', 'Kohima', 25.672, 94.108, 'Cafe & Continental', ['vegetarian'], 'Warm hangout known for local Naga coffee, cakes, and hearty vegetarian bowls.'),
      food('Et Al Cafe, Dimapur', 'Dimapur', 25.906, 93.727, 'Cafe & Regional', [], 'Contemporary dining lounge blending Naga ingredients with modern plates.'),
    ],
  },
  {
    regionName: 'Odisha',
    regionType: 'state',
    aliases: ['orissa', 'odisha state'],
    tourismSource: 'https://odishatourism.gov.in',
    center: { lat: 20.9517, lon: 85.0985 },
    destinations: [
      dest('Konark Sun Temple', 'Konark', 19.8876, 86.0945, ['Historical', 'Heritage', 'Religious', 'Sightseeing'], 10, 150, 40, 'yes', 'UNESCO 13th-century monumental stone chariot dedicated to Surya, the Sun God.'),
      dest('Shri Jagannath Temple & Puri Beach', 'Puri', 19.8049, 85.8179, ['Religious', 'Beaches', 'Heritage', 'Sightseeing'], 10, 180, 0, 'no', 'Sacred Char Dham temple famed for Rath Yatra paired with golden Bay of Bengal sands.'),
      dest('Chilika Lake & Nalabana Bird Sanctuary', 'Puri / Khordha', 19.713, 85.317, ['Nature', 'Wildlife', 'Sightseeing'], 10, 210, 200, 'yes', 'Asia’s largest brackish-water lagoon renowned for Irrawaddy dolphins and migratory birds.'),
      dest('Lingaraj Temple & Old Town', 'Bhubaneswar', 20.2382, 85.8338, ['Religious', 'Historical', 'Heritage'], 9, 120, 0, 'no', 'Magnificent 11th-century Kalinga masterpiece anchoring the Temple City of India.'),
      dest('Udayagiri & Khandagiri Caves', 'Bhubaneswar', 20.263, 85.7859, ['Historical', 'Heritage', 'Sightseeing'], 8, 120, 25, 'yes', 'Ancient rock-cut Jain monastic caves adorned with intricate Kalinga inscriptions.'),
      dest('Simlipal National Park', 'Mayurbhanj', 21.8492, 86.348, ['Wildlife', 'Nature', 'Adventure'], 9, 240, 200, 'yes', 'Forested biosphere reserve sheltering tigers, elephants, and towering Barehipani Falls.'),
      dest('Raghurajpur Artist Heritage Village', 'Puri', 19.887, 85.819, ['Food & Culture', 'Shopping', 'Heritage'], 8, 120, 0, 'no', 'Renowned craft village celebrated for hand-painted Pattachitra scrolls and palm-leaf art.'),
      dest('Gopalpur-on-Sea Beach', 'Ganjam', 19.257, 84.909, ['Beaches', 'Nature', 'Wellness'], 8, 150, 0, 'no', 'Tranquil, uncrowded coastal town lined with casuarina trees and old lighthouse views.'),
    ],
    foodSpots: [
      food('Dalma Authentic Odia Cuisine', 'Bhubaneswar', 20.296, 85.824, 'Odia Traditional', ['vegetarian'], 'Top spot for authentic Odia thalis including dalma, pakhala bhata, and chhena poda.'),
      food('Wildgrass Restaurant, Puri', 'Puri', 19.804, 85.828, 'Odia & Coastal', [], 'Lush courtyard restaurant known for traditional seafood curries and Odia home-style cooking.'),
      food('Chilika Dhaba, Barkul', 'Chilika', 19.672, 85.197, 'Coastal Odia', [], 'Fresh catch prawn and crab delicacies served near the Chilika jetty.'),
    ],
  },
  {
    regionName: 'Punjab',
    regionType: 'state',
    aliases: ['punjab state'],
    tourismSource: 'https://punjabtourism.punjab.gov.in',
    center: { lat: 31.1471, lon: 75.3412 },
    destinations: [
      dest('Golden Temple (Sri Harmandir Sahib)', 'Amritsar', 31.62, 74.8765, ['Religious', 'Historical', 'Heritage', 'Sightseeing'], 10, 180, 0, 'no', 'The gleaming gilded spiritual heart of Sikhism, open to all alongside the sacred Amrit Sarovar.'),
      dest('Attari–Wagah Border Ceremony', 'Amritsar', 31.6047, 74.5734, ['Sightseeing', 'Heritage', 'Food & Culture'], 10, 150, 0, 'no', 'Electrifying daily sunset flag-lowering parade at the India–Pakistan international border.'),
      dest('Jallianwala Bagh & Partition Museum', 'Amritsar', 31.6206, 74.8801, ['Historical', 'Heritage', 'Sightseeing'], 10, 150, 0, 'no', 'Deeply moving national memorial and museum preserving India’s freedom struggle history.'),
      dest('Takht Sri Kesgarh Sahib, Anandpur Sahib', 'Rupnagar', 31.236, 76.498, ['Religious', 'Historical', 'Heritage'], 9, 150, 0, 'no', 'Birthplace of the Khalsa nestled near the scenic Shivalik foothills.'),
      dest('Gobindgarh Fort & Heritage Bazaar', 'Amritsar', 31.6238, 74.8594, ['Historical', 'Shopping', 'Food & Culture'], 8, 150, 200, 'yes', 'Restored 18th-century fort featuring cultural shows, museums, and Punjabi crafts.'),
      dest('Qila Mubarak & Sheesh Mahal', 'Patiala', 30.3267, 76.394, ['Historical', 'Heritage', 'Sightseeing'], 8, 150, 50, 'yes', 'Royal Patiala palace complex renowned for mirror-work halls and Sikh heritage.'),
      dest('Harike Wetland & Bird Sanctuary', 'Tarn Taran', 31.147, 74.946, ['Wildlife', 'Nature'], 7, 150, 0, 'no', 'Major Ramsar wetland at the confluence of the Beas and Sutlej rivers.'),
    ],
    foodSpots: [
      food('Kesar Da Dhaba', 'Amritsar', 31.622, 74.872, 'Punjabi', ['vegetarian'], 'Century-old heritage dhaba famed for slow-simmered dal makhani and flaky lachha paratha.'),
      food('Bharawan Da Dhaba', 'Amritsar', 31.626, 74.881, 'Amritsari Punjabi', ['vegetarian'], 'Iconic stop near Town Hall famous for stuffed Amritsari kulchas and frothy lassi.'),
      food('Gian Chand Lassi, Katra Ahluwalia', 'Amritsar', 31.623, 74.877, 'Punjabi Beverages', ['vegetarian'], 'Famous thick malai lassi served in tall brass glasses.'),
      food('Gopal Sweets & Heritage Diner', 'Patiala', 30.339, 76.386, 'Punjabi', ['vegetarian'], 'Beloved Patiala institution for chole bhature, sweets, and rich Punjabi meals.'),
    ],
  },
  {
    regionName: 'Rajasthan',
    regionType: 'state',
    aliases: ['rajasthan state', 'land of kings'],
    tourismSource: 'https://www.tourism.rajasthan.gov.in',
    center: { lat: 27.0238, lon: 74.2179 },
    destinations: [
      dest('Amber Fort & Sheesh Mahal', 'Jaipur', 26.9855, 75.8513, ['Historical', 'Heritage', 'Sightseeing'], 10, 180, 100, 'yes', 'UNESCO hilltop fortress of honey-gold sandstone boasting mirrored halls and sweeping lake views.'),
      dest('Hawa Mahal & City Palace', 'Jaipur', 26.9239, 75.8267, ['Historical', 'Heritage', 'Shopping', 'Sightseeing'], 10, 180, 200, 'yes', 'Pink City icons framed by 953 honeycomb jharokha windows and royal museum courtyards.'),
      dest('Udaipur City Palace & Lake Pichola', 'Udaipur', 24.5764, 73.6835, ['Historical', 'Heritage', 'Sightseeing', 'Nature'], 10, 210, 350, 'yes', 'Lakeside royal complex paired with sunset boat rides around Jag Mandir in the City of Lakes.'),
      dest('Mehrangarh Fort & Blue City', 'Jodhpur', 26.2981, 73.0185, ['Historical', 'Heritage', 'Sightseeing'], 10, 180, 200, 'yes', 'Colossal cliff-top citadel towering dramatically above Jodhpur’s indigo-painted old lanes.'),
      dest('Jaisalmer Fort & Sam Sand Dunes', 'Jaisalmer', 26.9124, 70.9124, ['Historical', 'Adventure', 'Nature', 'Food & Culture'], 10, 240, 200, 'yes', 'Living golden sandstone fort paired with Thar Desert camel safaris and starry dunes.'),
      dest('Ranthambore National Park', 'Sawai Madhopur', 26.0173, 76.5026, ['Wildlife', 'Nature', 'Adventure'], 10, 240, 1200, 'yes', 'India’s iconic tiger reserve framed by ancient lake ruins and dry deciduous hills.'),
      dest('Pushkar Lake & Brahma Temple', 'Pushkar', 26.4897, 74.5511, ['Religious', 'Food & Culture', 'Shopping'], 9, 150, 0, 'no', 'Sacred desert town ringed by 52 bathing ghats, lively bazaars, and the rare Brahma Temple.'),
      dest('Chittorgarh Fort', 'Chittorgarh', 24.8879, 74.6451, ['Historical', 'Heritage', 'Sightseeing'], 9, 180, 40, 'yes', 'India’s largest fort complex steeped in legendary Rajput tales of valor and sacrifice.'),
      dest('Dilwara Jain Temples & Nakki Lake', 'Mount Abu', 24.6095, 72.7228, ['Religious', 'Hill Stations', 'Historical'], 8, 150, 0, 'no', 'Exquisitely carved white marble temples nestled in Rajasthan’s cool Aravalli hill station.'),
      dest('Johari & Bapu Bazaar', 'Jaipur', 26.9189, 75.8245, ['Shopping', 'Food & Culture'], 8, 120, 0, 'no', 'Vibrant Pink City markets famous for Bandhani textiles, mojris, blue pottery, and gems.'),
    ],
    foodSpots: [
      food('Laxmi Mishthan Bhandar (LMB)', 'Jaipur', 26.9195, 75.824, 'Rajasthani', ['vegetarian'], 'Historic Johari Bazaar icon serving traditional Rajasthani dal baati churma and ghewar.'),
      food('Ambrai Restaurant, Lake Pichola', 'Udaipur', 24.579, 73.6795, 'Rajasthani & North Indian', [], 'Unforgettable lakeside dining framed by illuminated City Palace views.'),
      food('Gypsy Dining Hall', 'Jodhpur', 26.279, 73.01, 'Marwari Rajasthani', ['vegetarian'], 'Celebrated Jodhpur thali hall serving 30+ authentic Marwari vegetarian dishes.'),
      food('Chokhi Dhani Village Resort', 'Jaipur', 26.768, 75.838, 'Rajasthani Cultural Dining', ['vegetarian'], 'Traditional village-style dining with folk dances, puppet shows, and rich dal baati.'),
    ],
  },
  {
    regionName: 'Sikkim',
    regionType: 'state',
    aliases: ['sikkim state'],
    tourismSource: 'https://www.sikkimtourism.gov.in',
    center: { lat: 27.533, lon: 88.5122 },
    destinations: [
      dest('Tsomgo (Changu) Lake', 'Gangtok', 27.3742, 88.7619, ['Nature', 'Hill Stations', 'Sightseeing', 'Adventure'], 10, 180, 300, 'yes', 'Glacial high-altitude alpine lake reflecting dramatic snow-dusted Himalayan ridges.'),
      dest('Nathula Pass', 'Gangtok', 27.3866, 88.8309, ['Adventure', 'Nature', 'Historical', 'Sightseeing'], 10, 180, 400, 'yes', 'Historic mountain pass on the ancient Silk Route at 14,140 ft along the Indo-China border.'),
      dest('Yumthang Valley & Lachung', 'North Sikkim', 27.8267, 88.6952, ['Nature', 'Hill Stations', 'Adventure'], 10, 240, 200, 'yes', 'Valley of Flowers framed by rhododendron forests, alpine streams, and hot springs.'),
      dest('Rumtek Monastery', 'Gangtok', 27.2886, 88.5612, ['Religious', 'Heritage', 'Sightseeing'], 9, 120, 0, 'no', 'Magnificent Tibetan Buddhist monastery housing intricate murals and ancient scriptures.'),
      dest('Pelling Skywalk & Pemayangtse Monastery', 'Pelling', 27.3046, 88.2484, ['Hill Stations', 'Sightseeing', 'Religious', 'Nature'], 9, 180, 100, 'yes', 'Glass skywalk overlooking giant Chenrezig statue with dramatic Mt. Kanchenjunga panoramas.'),
      dest('Gurudongmar Lake', 'Lachen', 28.0258, 88.7097, ['Nature', 'Adventure', 'Religious'], 9, 240, 200, 'yes', 'One of the world’s highest sacred lakes shimmering at 17,800 ft in North Sikkim.'),
      dest('MG Marg Promenade', 'Gangtok', 27.3296, 88.613, ['Shopping', 'Food & Culture', 'Sightseeing'], 9, 120, 0, 'no', 'Pedestrian-only heart of Gangtok lined with bakeries, craft boutiques, and mountain cafes.'),
      dest('Namchi Char Dham & Samdruptse', 'Namchi', 27.167, 88.364, ['Religious', 'Sightseeing', 'Hill Stations'], 8, 150, 50, 'yes', 'Hilltop pilgrimage complex replicating India’s four Char Dhams beneath soaring peaks.'),
    ],
    foodSpots: [
      food('Nimtho, MG Marg', 'Gangtok', 27.329, 88.612, 'Sikkimese & Nepali', ['vegetarian'], 'Top heritage kitchen serving traditional Sikkimese thalis with gundruk, kinema, and sel roti.'),
      food('Taste of Tibet, MG Marg', 'Gangtok', 27.33, 88.613, 'Tibetan', ['vegetarian'], 'Beloved Gangtok eatery famous for juicy momos and hearty thukpa noodle soup.'),
      food('Baker’s Cafe, MG Marg', 'Gangtok', 27.328, 88.612, 'Cafe & Bakery', ['vegetarian'], 'Cozy mountain cafe known for fresh pastries, hot chocolate, and espresso.'),
    ],
  },
  {
    regionName: 'Tamil Nadu',
    regionType: 'state',
    aliases: ['tamilnadu', 'tn', 'tamil nadu state'],
    tourismSource: 'https://www.tamilnadutourism.tn.gov.in',
    center: { lat: 11.1271, lon: 78.6569 },
    destinations: [
      dest('Meenakshi Amman Temple', 'Madurai', 9.9195, 78.1193, ['Religious', 'Historical', 'Heritage', 'Sightseeing'], 10, 180, 0, 'no', 'Soaring rainbow-colored Dravidian gopurams crowning South India’s most celebrated temple.'),
      dest('Ooty (Nilgiri Mountain Railway & Botanical Gardens)', 'Ooty', 11.4102, 76.695, ['Hill Stations', 'Nature', 'Sightseeing', 'Heritage'], 10, 240, 200, 'yes', 'Queen of the Nilgiris famed for tea hills, misty lakes, and the UNESCO toy train.'),
      dest('Mahabalipuram Shore Temple & Pancha Rathas', 'Mahabalipuram', 12.6164, 80.1993, ['Historical', 'Heritage', 'Beaches', 'Sightseeing'], 10, 180, 40, 'yes', 'UNESCO Pallava granite temples sculpted directly beside the Bay of Bengal.'),
      dest('Kodaikanal Lake & Coaker’s Walk', 'Kodaikanal', 10.2381, 77.4892, ['Hill Stations', 'Nature', 'Sightseeing'], 9, 210, 0, 'no', 'Misty Palani Hills retreat centered around star-shaped Kodai Lake and pine walks.'),
      dest('Ramanathaswamy Temple & Dhanushkodi', 'Rameswaram', 9.2881, 79.3174, ['Religious', 'Beaches', 'Historical'], 10, 210, 0, 'no', 'Revered island pilgrimage famed for its monumental pillared corridors and ghost-town spit.'),
      dest('Kanyakumari Vivekananda Rock & Sunrise Point', 'Kanyakumari', 8.078, 77.5554, ['Sightseeing', 'Religious', 'Beaches'], 9, 150, 100, 'yes', 'India’s southern tip where the Arabian Sea, Bay of Bengal, and Indian Ocean converge.'),
      dest('Brihadeeswarar Temple (Big Temple)', 'Thanjavur', 10.7828, 79.1318, ['Historical', 'Heritage', 'Religious'], 10, 120, 0, 'no', 'UNESCO Chola architectural marvel built with an iconic 66-meter granite vimana.'),
      dest('Marina Beach & Kapaleeshwarar Temple', 'Chennai', 13.05, 80.2824, ['Beaches', 'Religious', 'Food & Culture', 'Shopping'], 9, 150, 0, 'no', 'One of the world’s longest urban beaches paired with historic Mylapore temple lanes.'),
      dest('Mudumalai Tiger Reserve', 'Nilgiris', 11.5623, 76.5345, ['Wildlife', 'Nature', 'Adventure'], 8, 180, 400, 'yes', 'Lush Nilgiri forest sanctuary supporting wild elephants, gaur, and Bengal tigers.'),
    ],
    foodSpots: [
      food('Murugan Idli Shop', 'Madurai', 9.919, 78.12, 'Tamil South Indian', ['vegetarian'], 'Legendary spot for melt-in-the-mouth idlis, podi, jigarthanda, and chutneys.'),
      food('Sree Annapoorna', 'Coimbatore / Ooty', 11.41, 76.696, 'South Indian', ['vegetarian'], 'Beloved Tamil institution famed for crispy ghee roast dosa and filter coffee.'),
      food('Ratna Cafe, Triplicane', 'Chennai', 13.058, 80.273, 'Chennai Tiffin', ['vegetarian'], 'Iconic Chennai breakfast landmark renowned for sambar idli.'),
      food('Moonrakers, Mahabalipuram', 'Mahabalipuram', 12.62, 80.194, 'Coastal Seafood & Tamil', [], 'Cheerful coastal cafe serving fresh catch seafood curries and local favorites.'),
    ],
  },
  {
    regionName: 'Telangana',
    regionType: 'state',
    aliases: ['telangana state', 'ts'],
    tourismSource: 'https://tourism.telangana.gov.in',
    center: { lat: 18.1124, lon: 79.0193 },
    destinations: [
      dest('Charminar & Laad Bazaar', 'Hyderabad', 17.3616, 78.4747, ['Historical', 'Heritage', 'Shopping', 'Food & Culture'], 10, 150, 25, 'yes', 'Hyderabad’s iconic 1591 monument surrounded by glittering bangle markets and Old City lanes.'),
      dest('Golconda Fort', 'Hyderabad', 17.3833, 78.4011, ['Historical', 'Heritage', 'Sightseeing'], 10, 180, 25, 'yes', 'Epic Qutb Shahi citadel celebrated for ingenious acoustics and sunset city panoramas.'),
      dest('Ramoji Film City', 'Hyderabad', 17.2543, 78.6808, ['Sightseeing', 'Food & Culture', 'Adventure'], 10, 240, 1350, 'yes', 'World’s largest integrated film studio complex featuring grand sets, shows, and gardens.'),
      dest('Ramappa (Rudreshwara) Temple', 'Mulugu', 18.2592, 79.9432, ['Historical', 'Heritage', 'Religious'], 10, 120, 40, 'yes', 'UNESCO 13th-century Kakatiya temple renowned for floating bricks and delicate carvings.'),
      dest('Hussain Sagar Lake & Buddha Statue', 'Hyderabad', 17.4239, 78.4738, ['Sightseeing', 'Nature'], 9, 120, 50, 'yes', 'Heart-shaped heritage lake linking Hyderabad and Secunderabad with evening ferry rides.'),
      dest('Warangal Fort & Thousand Pillar Temple', 'Warangal', 17.9565, 79.6152, ['Historical', 'Heritage', 'Religious'], 9, 150, 25, 'yes', 'Iconic Kakatiya carved stone gateways (Kala Thoranam) and star-shaped temple shrine.'),
      dest('Nagarjuna Sagar Dam & Ethipothala Falls', 'Nalgonda', 16.5759, 79.3125, ['Nature', 'Sightseeing', 'Historical'], 8, 180, 50, 'yes', 'Colossal Krishna River dam paired with Buddhist island ruins and scenic waterfalls.'),
      dest('Sri Lakshmi Narasimha Temple, Yadagirigutta', 'Yadadri', 17.5892, 78.9438, ['Religious', 'Heritage', 'Sightseeing'], 8, 120, 0, 'no', 'Grandly rebuilt black-granite hilltop pilgrimage temple honoring Lord Narasimha.'),
      dest('Bhongir Fort', 'Bhongir', 17.5082, 78.8886, ['Adventure', 'Historical', 'Sightseeing'], 8, 150, 0, 'no', 'Striking monolithic rock fort offering panoramic sunrise treks above the Deccan plains.'),
      dest('Shilparamam Arts & Crafts Village', 'Hyderabad', 17.4526, 78.378, ['Shopping', 'Food & Culture', 'Heritage'], 9, 150, 60, 'yes', 'Vibrant arts and crafts bazaar showcasing Indian handlooms, pottery, jewelry, and folk performances.'),
      dest('Pochampally Handloom Weaving Village', 'Yadadri Bhuvanagiri', 17.3457, 78.8147, ['Shopping', 'Heritage', 'Food & Culture'], 9, 180, 0, 'no', 'UNWTO-recognized Best Tourism Village famed worldwide for GI-tagged Pochampally Ikat silk sarees.'),
      dest('Begum Bazaar & Mozamjahi Market', 'Hyderabad', 17.3768, 78.4713, ['Shopping', 'Food & Culture', 'Historical'], 8, 120, 0, 'no', 'Centuries-old heritage market hub celebrated for spices, dry fruits, perfumes, and local crafts.'),
      dest('Nirmal Toys & Crafts Village', 'Nirmal', 19.0964, 78.343, ['Shopping', 'Heritage', 'Food & Culture'], 8, 150, 0, 'no', 'Artisan town renowned for GI-tagged hand-painted wooden Nirmal toys and traditional paintings.'),
    ],
    foodSpots: [
      food('Paradise / Bawarchi Biryani House', 'Hyderabad', 17.406, 78.497, 'Hyderabadi Mughlai', [], 'Iconic Hyderabadi kitchens celebrated for fragrant saffron dum biryani and mirchi ka salan.'),
      food('Nimrah Cafe & Bakery', 'Hyderabad', 17.3612, 78.474, 'Irani Cafe', ['vegetarian'], 'Historic Charminar-side cafe famous for Irani chai and warm Osmania biscuits.'),
      food('Chutneys, Banjara Hills', 'Hyderabad', 17.425, 78.44, 'South Indian & Telangana', ['vegetarian'], 'Popular dining chain serving six signature chutneys, pesarattu, and Guntur idli.'),
      food('Warangal Pachi Pulusu & Local Mess', 'Warangal', 17.968, 79.594, 'Authentic Telangana', ['vegetarian'], 'Traditional spicy Telangana meals featuring jonna rotte, sarva pindi, and tangy stews.'),
    ],
  },
  {
    regionName: 'Tripura',
    regionType: 'state',
    aliases: ['tripura state'],
    tourismSource: 'https://tripuratourism.gov.in',
    center: { lat: 23.9408, lon: 91.9882 },
    destinations: [
      dest('Ujjayanta Palace & State Museum', 'Agartala', 23.8375, 91.2827, ['Historical', 'Heritage', 'Sightseeing'], 10, 120, 30, 'yes', 'Dazzling white neoclassical royal palace flanked by reflecting Mughal-style gardens.'),
      dest('Neermahal Water Palace', 'Melaghar', 23.4958, 91.3204, ['Historical', 'Nature', 'Sightseeing'], 10, 150, 50, 'yes', 'Enchanting red-and-white palace rising from the center of Rudrasagar Lake.'),
      dest('Unakoti Rock Carvings', 'Kailashahar', 24.3167, 92.0667, ['Historical', 'Religious', 'Nature', 'Heritage'], 9, 150, 0, 'no', 'Enigmatic ancient Shaivite bas-reliefs carved across forested hillside cliffs.'),
      dest('Tripura Sundari Temple (Matabari)', 'Udaipur', 23.5166, 91.498, ['Religious', 'Historical'], 9, 120, 0, 'no', 'One of the 51 sacred Shakti Peethas overlooking the tranquil Kalyan Sagar pond.'),
      dest('Sepahijala Wildlife Sanctuary', 'Bishalgarh', 23.6667, 91.3167, ['Wildlife', 'Nature'], 8, 150, 50, 'yes', 'Lush botanical and wildlife sanctuary famed for spectacled monkeys and clouded leopards.'),
      dest('Jampui Hills', 'North Tripura', 24.006, 92.273, ['Hill Stations', 'Nature', 'Sightseeing'], 8, 180, 0, 'no', 'Orange-orchard ridge offering crisp air, sunrise viewpoints, and tribal hospitality.'),
    ],
    foodSpots: [
      food('Sherowali / Local Tripuri Kitchen', 'Agartala', 23.835, 91.281, 'Tripuri & Bengali', [], 'Regional specialties such as mui borok, bamboo shoots, and classic Bengali sweets.'),
      food('Neermahal Lakeside Dining', 'Melaghar', 23.496, 91.321, 'Regional Indian', ['vegetarian'], 'Relaxed lakeside meals served before boating out to the water palace.'),
    ],
  },
  {
    regionName: 'Uttar Pradesh',
    regionType: 'state',
    aliases: ['up', 'uttar pradesh state'],
    tourismSource: 'https://uptourism.gov.in',
    center: { lat: 26.8467, lon: 80.9462 },
    destinations: [
      dest('Taj Mahal', 'Agra', 27.1751, 78.0421, ['Historical', 'Heritage', 'Sightseeing'], 10, 180, 250, 'yes', 'Iconic ivory-white marble mausoleum and UNESCO Wonder of the World along the Yamuna River.'),
      dest('Kashi Vishwanath Corridor & Dashashwamedh Ghat', 'Varanasi', 25.3109, 83.0107, ['Religious', 'Historical', 'Food & Culture', 'Sightseeing'], 10, 210, 0, 'no', 'One of the world’s oldest living cities, illuminated nightly by the mesmerizing Ganga Aarti.'),
      dest('Shri Ram Janmabhoomi Mandir', 'Ayodhya', 26.7956, 82.1944, ['Religious', 'Heritage', 'Historical'], 10, 150, 0, 'no', 'Grand Nagara-style sandstone temple marking the sacred birthplace of Lord Rama.'),
      dest('Agra Fort & Fatehpur Sikri', 'Agra', 27.1795, 78.0211, ['Historical', 'Heritage', 'Sightseeing'], 9, 180, 50, 'yes', 'UNESCO Mughal imperial citadels crafted from luminous red sandstone.'),
      dest('Bara Imambara & Rumi Darwaza', 'Lucknow', 26.8691, 80.9129, ['Historical', 'Heritage', 'Food & Culture'], 9, 150, 50, 'yes', 'Architectural jewel of Nawabi Awadh famed for its labyrinthine Bhool Bhulaiya.'),
      dest('Sarnath Buddhist Ruins & Dhamek Stupa', 'Varanasi', 25.3814, 83.0214, ['Historical', 'Religious', 'Heritage'], 9, 120, 25, 'yes', 'Sacred deer park where Gautama Buddha delivered his very first sermon.'),
      dest('Triveni Sangam', 'Prayagraj', 25.4295, 81.8891, ['Religious', 'Sightseeing', 'Heritage'], 9, 120, 0, 'no', 'Sacred confluence of the Ganga, Yamuna, and mythical Saraswati rivers.'),
      dest('Prem Mandir & Banke Bihari Temple', 'Mathura / Vrindavan', 27.5715, 77.6716, ['Religious', 'Heritage', 'Sightseeing'], 9, 180, 0, 'no', 'Radiant white marble shrine and historic devotion centers celebrating Lord Krishna.'),
      dest('Dudhwa National Park', 'Lakhimpur Kheri', 28.498, 80.668, ['Wildlife', 'Nature', 'Adventure'], 8, 240, 500, 'yes', 'Terai wilderness sanctuary home to swamp deer, tigers, and one-horned rhinos.'),
    ],
    foodSpots: [
      food('Tunday Kababi, Aminabad', 'Lucknow', 26.848, 80.927, 'Awadhi Mughlai', [], 'Century-old Lucknow legend celebrated for melt-in-the-mouth galouti kebabs.'),
      food('Kashi Chat Bhandar', 'Varanasi', 25.308, 83.006, 'Banarasi Street Food', ['vegetarian'], 'Famed Varanasi institution serving tamatar chaat, golgappa, and palak patta chaat.'),
      food('Pinch of Spice / Dasaprakash', 'Agra', 27.163, 78.043, 'North & South Indian', ['vegetarian'], 'Top-rated Agra restaurants serving Mughlai curries and authentic Agra petha nearby.'),
      food('Blue Lassi Shop, Kachori Gali', 'Varanasi', 25.311, 83.01, 'Banarasi Beverages', ['vegetarian'], 'Iconic heritage shop serving dozens of fruit and saffron lassi varieties in clay kulhads.'),
    ],
  },
  {
    regionName: 'Uttarakhand',
    regionType: 'state',
    aliases: ['uttaranchal', 'uk', 'uttarakhand state', 'devbhoomi'],
    tourismSource: 'https://uttarakhandtourism.gov.in',
    center: { lat: 30.0668, lon: 79.0193 },
    destinations: [
      dest('Rishikesh (Laxman Jhula, Triveni Ghat & Rafting)', 'Rishikesh', 30.1033, 78.2948, ['Adventure', 'Religious', 'Wellness', 'Nature'], 10, 210, 0, 'no', 'Yoga Capital of the World pairing sacred evening Ganga Aarti with white-water rafting.'),
      dest('Har Ki Pauri', 'Haridwar', 29.9567, 78.171, ['Religious', 'Food & Culture', 'Sightseeing'], 10, 150, 0, 'no', 'Revered river ghat hosting the awe-inspiring daily Ganga Aarti beneath the Shivalik hills.'),
      dest('Naini Lake & Mall Road', 'Nainital', 29.3803, 79.4636, ['Hill Stations', 'Nature', 'Shopping', 'Sightseeing'], 10, 180, 0, 'no', 'Classic Kumaon emerald lake town framed by misty peaks, boating, and ropeway rides.'),
      dest('Mussoorie & Kempty Falls', 'Mussoorie', 30.4598, 78.0644, ['Hill Stations', 'Nature', 'Sightseeing'], 9, 210, 0, 'no', 'Queen of the Hills offering colonial walkways, cascading falls, and Doon Valley vistas.'),
      dest('Jim Corbett National Park', 'Nainital District', 29.53, 78.7747, ['Wildlife', 'Nature', 'Adventure'], 10, 240, 1000, 'yes', 'India’s oldest national park celebrated for thrilling Royal Bengal tiger safaris.'),
      dest('Valley of Flowers National Park', 'Chamoli', 30.728, 79.6053, ['Nature', 'Adventure', 'Wildlife'], 9, 240, 150, 'yes', 'UNESCO alpine valley blooming with hundreds of rare wild Himalayan flowers each monsoon.'),
      dest('Kedarnath Temple', 'Rudraprayag', 30.7352, 79.0669, ['Religious', 'Adventure', 'Nature'], 10, 240, 0, 'no', 'Sacred Char Dham shrine framed dramatically by towering snow-covered Himalayan peaks.'),
      dest('Badrinath Temple', 'Chamoli', 30.7433, 79.4938, ['Religious', 'Hill Stations', 'Nature'], 9, 180, 0, 'no', 'Vibrant riverside Char Dham temple dedicated to Lord Vishnu along the Alaknanda.'),
      dest('Auli Ski Resort & Cable Car', 'Chamoli', 30.529, 79.566, ['Adventure', 'Hill Stations', 'Nature'], 9, 180, 1000, 'yes', 'Premier Himalayan snow destination commanding unobstructed views of Nanda Devi.'),
    ],
    foodSpots: [
      food('Chotiwala Restaurant', 'Rishikesh', 30.119, 78.313, 'Garhwali & North Indian', ['vegetarian'], 'Historic riverside eatery famous for wholesome pure-veg Indian thalis and lassi.'),
      food('The Beatles Cafe / Little Buddha Cafe', 'Rishikesh', 30.125, 78.323, 'Cafe & Organic', ['vegetarian'], 'Peaceful Ganga-view terrace cafes serving smoothie bowls, hummus, and chai.'),
      food('Sakley’s Restaurant & Pastry Shop', 'Nainital', 29.389, 79.456, 'Bakery & Continental', ['vegetarian'], 'Beloved 1940s lakeside institution known for pastries, sizzlers, and warm mountain charm.'),
      food('Kalsang Friends Corner', 'Mussoorie', 30.458, 78.074, 'Tibetan & Chinese', ['vegetarian'], 'Popular Mall Road stop serving steaming momos, thukpa, and comforting noodles.'),
    ],
  },
  {
    regionName: 'West Bengal',
    regionType: 'state',
    aliases: ['bengal', 'wb', 'west bengal state'],
    tourismSource: 'https://www.wbtourism.gov.in',
    center: { lat: 22.9868, lon: 87.855 },
    destinations: [
      dest('Victoria Memorial & Maidan', 'Kolkata', 22.5448, 88.3426, ['Historical', 'Heritage', 'Sightseeing', 'Nature'], 10, 150, 50, 'yes', 'Grand white Makrana-marble monument celebrating Kolkata’s art, gardens, and colonial history.'),
      dest('Darjeeling Tiger Hill & Himalayan Railway', 'Darjeeling', 27.036, 88.2627, ['Hill Stations', 'Nature', 'Heritage', 'Sightseeing'], 10, 240, 200, 'yes', 'Legendary sunrise viewpoint facing Kanchenjunga paired with the UNESCO Toy Train and tea estates.'),
      dest('Sundarbans National Park', 'South 24 Parganas', 21.9497, 89.1833, ['Wildlife', 'Nature', 'Adventure'], 10, 240, 500, 'yes', 'World’s largest mangrove delta and UNESCO biosphere reserve home to swimming Bengal tigers.'),
      dest('Howrah Bridge & Dakshineswar Kali Temple', 'Kolkata', 22.5851, 88.3468, ['Sightseeing', 'Religious', 'Historical'], 9, 150, 0, 'no', 'Kolkata’s iconic cantilever bridge paired with the revered riverfront Kali temple.'),
      dest('Kalimpong Hills & Deolo Hill', 'Kalimpong', 27.0594, 88.4695, ['Hill Stations', 'Nature', 'Religious'], 8, 180, 0, 'no', 'Peaceful ridge town renowned for nurseries, monasteries, and sweeping Teesta Valley views.'),
      dest('Shantiniketan (Visva-Bharati)', 'Birbhum', 23.6815, 87.685, ['Heritage', 'Food & Culture', 'Historical'], 8, 150, 0, 'no', 'UNESCO literary and cultural sanctuary founded by Nobel laureate Rabindranath Tagore.'),
      dest('Digha & Mandarmani Beaches', 'Purba Medinipur', 21.622, 87.509, ['Beaches', 'Sightseeing', 'Relaxation'], 8, 180, 0, 'no', 'Breezy Bay of Bengal shorelines famous for sunrise walks and fresh coastal seafood.'),
      dest('Bishnupur Terracotta Temples', 'Bankura', 23.0679, 87.3198, ['Historical', 'Heritage', 'Shopping'], 8, 150, 25, 'yes', 'Distinctive 17th-century terracotta temples celebrated alongside Baluchari silk weaving.'),
    ],
    foodSpots: [
      food('Flurys, Park Street', 'Kolkata', 22.5515, 88.352, 'Heritage Bakery & Cafe', ['vegetarian'], 'Legendary 1927 tearoom famous for English breakfasts, rum balls, and pastries.'),
      food('6 Ballygunge Place', 'Kolkata', 22.526, 88.366, 'Authentic Bengali', [], 'Restored heritage bungalow serving celebrated kosha mangsho, daab chingri, and mishti doi.'),
      food('Glenary’s Bakery & Restaurant', 'Darjeeling', 27.043, 88.264, 'Bakery & Continental', ['vegetarian'], 'Iconic Darjeeling ridge bakery prized for Himalayan views, pies, and single-estate tea.'),
      food('Balaram Mullick & Radharaman Mullick', 'Kolkata', 22.533, 88.348, 'Bengali Sweets', ['vegetarian'], 'Celebrated sweet shop famous for baked rasgulla, sandesh, and mishti doi.'),
    ],
  },

  // ─────────────────────── 8 UNION TERRITORIES ─────────────────────────
  {
    regionName: 'Andaman and Nicobar Islands',
    regionType: 'union_territory',
    aliases: ['andaman', 'andaman & nicobar', 'andaman and nicobar', 'nicobar', 'port blair', 'havelock'],
    tourismSource: 'https://www.andamantourism.gov.in',
    center: { lat: 11.7401, lon: 92.6586 },
    destinations: [
      dest('Radhanagar Beach (Beach No. 7)', 'Havelock Island (Swaraj Dweep)', 11.9845, 92.9508, ['Beaches', 'Nature', 'Sightseeing'], 10, 180, 0, 'no', 'Award-winning powder-white shoreline framed by rainforest and calm turquoise waves.'),
      dest('Cellular Jail National Memorial', 'Port Blair', 11.674, 92.747, ['Historical', 'Heritage', 'Sightseeing'], 10, 150, 30, 'yes', 'Poignant colonial-era prison honoring India’s freedom fighters with an evocative evening light show.'),
      dest('Elephant Beach & Coral Snorkeling', 'Havelock Island (Swaraj Dweep)', 12.012, 92.944, ['Adventure', 'Beaches', 'Nature'], 9, 180, 500, 'yes', 'Crystal-clear reef bay famous for snorkeling, sea walking, and vibrant marine life.'),
      dest('Netaji Subhas Chandra Bose (Ross) Island', 'Port Blair', 11.676, 92.762, ['Historical', 'Nature', 'Sightseeing'], 9, 150, 100, 'yes', 'Atmospheric island ruins intertwined with banyan roots, spotted deer, and emerald ocean views.'),
      dest('Neil Island (Shaheed Dweep) & Natural Bridge', 'Neil Island', 11.835, 93.047, ['Beaches', 'Nature', 'Sightseeing'], 9, 180, 0, 'no', 'Tranquil coral island famed for Bharatpur Beach, Laxmanpur sunsets, and a natural rock arch.'),
      dest('Baratang Limestone Caves & Mud Volcano', 'Baratang', 12.1, 92.75, ['Adventure', 'Nature', 'Sightseeing'], 8, 240, 300, 'yes', 'Mangrove boat journey opening into dramatic subterranean limestone caverns.'),
      dest('Chidiya Tapu Sunset Point', 'Port Blair', 11.509, 92.707, ['Nature', 'Wildlife', 'Beaches'], 8, 120, 0, 'no', 'Serene bird-watcher’s cove famed for Andaman’s most painted golden sunsets.'),
    ],
    foodSpots: [
      food('Something Different – A Beachside Cafe', 'Havelock Island (Swaraj Dweep)', 12.031, 92.982, 'Coastal Seafood & Cafe', [], 'Vibrant oceanfront cafe serving fresh grilled fish, wood-fired pizzas, and tropical drinks.'),
      food('New Lighthouse Restaurant', 'Port Blair', 11.671, 92.742, 'Andaman Seafood', [], 'Open-air harbor favorite known for lobster, snapper grills, and curries.'),
      food('Full Moon Cafe', 'Havelock Island (Swaraj Dweep)', 12.032, 92.983, 'Seafood & Continental', ['vegetarian'], 'Relaxed palm-shaded cafe serving fresh curries, salads, and seafood.'),
    ],
  },
  {
    regionName: 'Chandigarh',
    regionType: 'union_territory',
    aliases: ['chandigarh ut', 'city beautiful'],
    tourismSource: 'https://chandigarhtourism.gov.in',
    center: { lat: 30.7333, lon: 76.7794 },
    destinations: [
      dest('Rock Garden of Chandigarh', 'Chandigarh', 30.7525, 76.8101, ['Sightseeing', 'Food & Culture', 'Heritage'], 10, 120, 30, 'yes', 'Whimsical 40-acre sculpture wonderland crafted entirely from industrial and home waste.'),
      dest('Sukhna Lake', 'Chandigarh', 30.7421, 76.8188, ['Nature', 'Sightseeing', 'Wellness'], 10, 120, 0, 'no', 'Tranquil Shivalik-backed promenade ideal for sunrise walks, boating, and lakeside cafes.'),
      dest('Zakir Hussain Rose Garden', 'Chandigarh', 30.7463, 76.7822, ['Nature', 'Sightseeing'], 9, 90, 0, 'no', 'Asia’s largest rose garden bursting with over 1,600 blooming rose varieties.'),
      dest('Capitol Complex (UNESCO)', 'Chandigarh', 30.758, 76.805, ['Historical', 'Heritage', 'Sightseeing'], 9, 120, 0, 'no', 'Le Corbusier’s celebrated modernist landmark anchored by the Open Hand Monument.'),
      dest('Sector 17 Plaza & Elante', 'Chandigarh', 30.741, 76.783, ['Shopping', 'Food & Culture', 'Sightseeing'], 8, 150, 0, 'no', 'Bustling pedestrian plaza and premier shopping hub lined with fountains and eateries.'),
      dest('Japanese Garden & Leisure Valley', 'Chandigarh', 30.706, 76.771, ['Nature', 'Wellness'], 8, 90, 0, 'no', 'Peaceful themed garden featuring pagodas, meditation huts, and bamboo bridges.'),
    ],
    foodSpots: [
      food('Pal Dhaba, Sector 28', 'Chandigarh', 30.718, 76.803, 'Punjabi', [], 'Chandigarh institution celebrated for classic North Indian gravies and tandoori naan.'),
      food('Indian Coffee House, Sector 17', 'Chandigarh', 30.741, 76.782, 'South Indian & Cafe', ['vegetarian'], 'Nostalgic plaza hangout serving filter coffee, cutlets, and dosas.'),
      food('Nik Baker’s, Sector 35', 'Chandigarh', 30.723, 76.759, 'Bakery & Cafe', ['vegetarian'], 'Beloved patisserie famed for artisanal breads, cakes, and cafe meals.'),
    ],
  },
  {
    regionName: 'Dadra and Nagar Haveli and Daman and Diu',
    regionType: 'union_territory',
    aliases: ['daman and diu', 'daman & diu', 'daman', 'diu', 'silvassa', 'dadra and nagar haveli'],
    tourismSource: 'https://www.diutourismgov.in',
    center: { lat: 20.4143, lon: 72.8324 },
    destinations: [
      dest('Diu Fort & Lighthouse', 'Diu', 20.7145, 70.9907, ['Historical', 'Heritage', 'Beaches', 'Sightseeing'], 10, 120, 0, 'no', 'Imposing 16th-century Portuguese sea fort surrounded on three sides by the Arabian Sea.'),
      dest('Nagoa Beach', 'Diu', 20.7048, 70.9225, ['Beaches', 'Adventure', 'Relaxation'], 9, 150, 0, 'no', 'Horseshoe-shaped palm-lined cove ideal for swimming and water sports.'),
      dest('Naida Caves', 'Diu', 20.7116, 70.9806, ['Nature', 'Sightseeing', 'Historical'], 9, 90, 0, 'no', 'Photogenic labyrinth of sunlit sandstone caverns carved outside Diu Fort.'),
      dest('St. Paul’s Church & Diu Museum', 'Diu', 20.7142, 70.987, ['Historical', 'Religious', 'Heritage'], 8, 90, 0, 'no', 'Ornate Baroque whitewashed church famed for intricate wooden carvings.'),
      dest('Devka & Jampore Beaches', 'Daman', 20.427, 72.828, ['Beaches', 'Sightseeing'], 8, 150, 0, 'no', 'Breezy Arabian Sea promenades perfect for evening walks and local snacks.'),
      dest('Vasona Lion Safari & Dudhni Lake', 'Silvassa', 20.228, 73.014, ['Wildlife', 'Nature', 'Adventure'], 8, 180, 100, 'yes', 'Forested safari park and vast scenic lake nestled in the Western Ghats foothills.'),
    ],
    foodSpots: [
      food('O Coqueiro, Diu', 'Diu', 20.715, 70.985, 'Portuguese & Coastal', [], 'Charming heritage diner serving fresh seafood grills and Goan-Portuguese curries.'),
      food('Apana Foodland, Diu', 'Diu', 20.714, 70.986, 'Gujarati & Coastal', ['vegetarian'], 'Popular Diu town eatery offering wholesome vegetarian thalis and coastal snacks.'),
      food('Daman Delite / Mirasol Lakefront', 'Daman', 20.425, 72.835, 'Seafood & Indian', [], 'Relaxed seaside dining popular for crisp pomfret and North Indian fare.'),
    ],
  },
  {
    regionName: 'Delhi',
    regionType: 'union_territory',
    aliases: ['new delhi', 'delhi ncr', 'nct of delhi', 'dilli'],
    tourismSource: 'https://delhitourism.gov.in',
    center: { lat: 28.6139, lon: 77.209 },
    destinations: [
      dest('India Gate & Kartavya Path', 'New Delhi', 28.6129, 77.2295, ['Historical', 'Sightseeing', 'Heritage'], 10, 120, 0, 'no', 'Iconic national war memorial anchoring New Delhi’s grand ceremonial boulevard.'),
      dest('Red Fort (Lal Qila)', 'Old Delhi', 28.6562, 77.241, ['Historical', 'Heritage', 'Sightseeing'], 10, 150, 50, 'yes', 'UNESCO Mughal sandstone fortress from which India’s Independence Day address is delivered.'),
      dest('Qutub Minar Complex', 'South Delhi', 28.5245, 77.1855, ['Historical', 'Heritage', 'Sightseeing'], 10, 120, 40, 'yes', 'World’s tallest brick minaret rising 73 meters amidst ancient sandstone arches.'),
      dest('Humayun’s Tomb', 'Central Delhi', 28.5933, 77.2507, ['Historical', 'Heritage', 'Sightseeing'], 10, 120, 40, 'yes', 'UNESCO garden tomb that inspired the architectural grandeur of the Taj Mahal.'),
      dest('Lotus Temple', 'South Delhi', 28.5535, 77.2588, ['Religious', 'Sightseeing', 'Wellness'], 9, 90, 0, 'no', 'Serene marble Baháʼí House of Worship sculpted like a blooming 27-petal white lotus.'),
      dest('Swaminarayan Akshardham Temple', 'East Delhi', 28.6127, 77.2773, ['Religious', 'Heritage', 'Sightseeing'], 9, 180, 0, 'no', 'Monumental carved sandstone complex celebrating Indian art, culture, and spirituality.'),
      dest('Chandni Chowk & Jama Masjid', 'Old Delhi', 28.6507, 77.2334, ['Shopping', 'Food & Culture', 'Religious', 'Historical'], 10, 180, 0, 'no', 'Bustling 17th-century bazaar beside India’s grandest mosque, famous for street food and spices.'),
      dest('Lodhi Garden & Hauz Khas Village', 'South Delhi', 28.5931, 77.2197, ['Nature', 'Food & Culture', 'Shopping', 'Historical'], 9, 150, 0, 'no', 'Leafy heritage park studded with Lodi-era tombs paired with stylish cafes and boutiques.'),
    ],
    foodSpots: [
      food('Karim’s, Jama Masjid', 'Old Delhi', 28.6499, 77.2338, 'Mughlai', [], 'Historic 1913 eatery celebrated for mutton burra, nihari, and roomali roti.'),
      food('Paranthe Wali Gali', 'Old Delhi', 28.6552, 77.2305, 'Old Delhi Street Food', ['vegetarian'], 'Legendary narrow lane frying stuffed crispy parathas with tangy chutneys.'),
      food('Saravana Bhavan, Connaught Place', 'New Delhi', 28.632, 77.218, 'South Indian', ['vegetarian'], 'Reliable favorite for crispy dosas, idlis, and steaming filter coffee.'),
      food('Indian Accent / Big Chill Cafe, Khan Market', 'New Delhi', 28.6003, 77.227, 'Cafe & Modern Indian', ['vegetarian'], 'Renowned Khan Market dining hub for gourmet desserts, pasta, and modern plates.'),
    ],
  },
  {
    regionName: 'Jammu and Kashmir',
    regionType: 'union_territory',
    aliases: ['j&k', 'jammu & kashmir', 'kashmir', 'srinagar', 'jk'],
    tourismSource: 'https://www.jktourism.jk.gov.in',
    center: { lat: 33.7782, lon: 76.5762 },
    destinations: [
      dest('Dal Lake & Shikara Ride', 'Srinagar', 34.1136, 74.8685, ['Nature', 'Sightseeing', 'Food & Culture', 'Wellness'], 10, 180, 500, 'yes', 'Shimmering mirror-like lake lined with carved cedar houseboats, floating markets, and shikaras.'),
      dest('Gulmarg Gondola & Meadows', 'Gulmarg', 34.0484, 74.3805, ['Hill Stations', 'Adventure', 'Nature', 'Sightseeing'], 10, 240, 800, 'yes', 'Asia’s highest cable car ascending to snow-clad Apharwat Peak and alpine flower meadows.'),
      dest('Pahalgam & Betaab Valley', 'Pahalgam', 34.0161, 75.315, ['Nature', 'Hill Stations', 'Adventure', 'Sightseeing'], 10, 240, 100, 'yes', 'Emerald pine valley traversed by the glacial Lidder River and beloved Himalayan treks.'),
      dest('Sonamarg (Meadow of Gold)', 'Ganderbal', 34.3033, 75.2932, ['Nature', 'Adventure', 'Hill Stations'], 9, 240, 0, 'no', 'Dramatic glacier-lined alpine valley leading toward Thajiwas Glacier and Zoji La.'),
      dest('Shri Mata Vaishno Devi Shrine', 'Katra', 33.0308, 74.949, ['Religious', 'Adventure', 'Heritage'], 10, 240, 0, 'no', 'Revered hilltop cave shrine nestled in the Trikuta Mountains visited by millions annually.'),
      dest('Shalimar Bagh & Nishat Bagh Mughal Gardens', 'Srinagar', 34.1486, 74.8729, ['Nature', 'Historical', 'Heritage', 'Sightseeing'], 9, 120, 30, 'yes', 'Terraced royal gardens overlooking Dal Lake framed by ancient chinar trees and fountains.'),
      dest('Patnitop Hill Resort', 'Udhampur', 33.0819, 75.3347, ['Hill Stations', 'Nature', 'Adventure'], 8, 150, 0, 'no', 'Deodar-draped Jammu hilltop prized for tranquil viewpoints and gentle snow slopes.'),
    ],
    foodSpots: [
      food('Ahdoos Restaurant', 'Srinagar', 34.072, 74.813, 'Kashmiri Wazwan', [], 'Century-old Srinagar landmark famed for authentic rogan josh, yakhni, and gushtaba.'),
      food('Chai Jaai, Bund Promenade', 'Srinagar', 34.0725, 74.814, 'Kashmiri Tea Room', ['vegetarian'], 'Charming riverfront tearoom serving fragrant saffron kahwa, noon chai, and bakes.'),
      food('Dana Pani, Pahalgam', 'Pahalgam', 34.016, 75.316, 'Vegetarian Indian', ['vegetarian'], 'Warm family-friendly Pahalgam stop for North Indian thalis and Kashmiri pulao.'),
    ],
  },
  {
    regionName: 'Ladakh',
    regionType: 'union_territory',
    aliases: ['leh ladakh', 'leh', 'ladakh ut'],
    tourismSource: 'https://ladakh.gov.in/tourism',
    center: { lat: 34.1526, lon: 77.5771 },
    destinations: [
      dest('Pangong Tso Lake', 'Leh / Changthang', 33.7595, 78.6674, ['Nature', 'Adventure', 'Sightseeing'], 10, 240, 200, 'yes', 'Breathtaking high-altitude salt lake shifting brilliantly across shades of sapphire and turquoise.'),
      dest('Nubra Valley & Hunder Sand Dunes', 'Nubra', 34.5762, 77.5015, ['Nature', 'Adventure', 'Sightseeing'], 10, 240, 200, 'yes', 'Surreal cold-desert dunes famous for double-humped Bactrian camels and Diskit Monastery.'),
      dest('Khardung La Pass', 'Leh', 34.2787, 77.6047, ['Adventure', 'Nature', 'Sightseeing'], 10, 90, 0, 'no', 'Legendary high-altitude motorable pass connecting Leh to the dramatic Shyok and Nubra valleys.'),
      dest('Shanti Stupa & Leh Palace', 'Leh', 34.1729, 77.5754, ['Historical', 'Religious', 'Sightseeing'], 9, 150, 30, 'yes', 'Gleaming hilltop white stupa paired with the 17th-century royal fortress overlooking Leh.'),
      dest('Thiksey & Hemis Monasteries', 'Leh', 34.0566, 77.6669, ['Religious', 'Heritage', 'Sightseeing'], 9, 180, 50, 'yes', 'Spectacular tiered Buddhist monasteries housing towering golden Maitreya statues and murals.'),
      dest('Tso Moriri Lake', 'Changthang', 32.912, 78.316, ['Nature', 'Wildlife', 'Adventure'], 9, 240, 200, 'yes', 'Remote cobalt-blue high-altitude wetland reserve ringed by snow-dusted peaks.'),
      dest('Magnetic Hill & Sangam Confluence', 'Leh', 34.1714, 77.3502, ['Sightseeing', 'Nature', 'Adventure'], 8, 120, 0, 'no', 'Dramatic confluence of the emerald Indus and turquoise Zanskar rivers along the Srinagar highway.'),
    ],
    foodSpots: [
      food('The Tibetan Kitchen', 'Leh', 34.165, 77.584, 'Ladakhi & Tibetan', ['vegetarian'], 'Leh’s celebrated dining spot for steaming thenthuk, momos, and traditional skyu stew.'),
      food('Bon Appetit, Leh', 'Leh', 34.167, 77.583, 'Cafe & Ladakhi Fusion', ['vegetarian'], 'Stylish garden terrace offering apricot treats, wood-fired fare, and panoramic mountain views.'),
      food('Gesmo Restaurant, Fort Road', 'Leh', 34.163, 77.582, 'Bakery & Tibetan', ['vegetarian'], 'Iconic traveler cafe prized for yak cheese toast, hot ginger tea, and hearty breakfasts.'),
    ],
  },
  {
    regionName: 'Lakshadweep',
    regionType: 'union_territory',
    aliases: ['lakshadweep islands', 'kavaratti', 'agatti'],
    tourismSource: 'https://lakshadweeptourism.com',
    center: { lat: 10.5667, lon: 72.6417 },
    destinations: [
      dest('Agatti Island Lagoon', 'Agatti', 10.855, 72.194, ['Beaches', 'Nature', 'Adventure', 'Sightseeing'], 10, 240, 0, 'no', 'Turquoise coral lagoon serving as the scenic gateway to Lakshadweep’s white-sand islands.'),
      dest('Bangaram Atoll Island', 'Bangaram', 10.94, 72.288, ['Beaches', 'Nature', 'Adventure', 'Wellness'], 10, 240, 0, 'no', 'Uninhabited tear-drop coral island celebrated for bioluminescent shores and reef diving.'),
      dest('Kavaratti Island & Marine Aquarium', 'Kavaratti', 10.5669, 72.6417, ['Beaches', 'Sightseeing', 'Nature', 'Religious'], 9, 180, 50, 'yes', 'Lush capital island known for calm snorkeling bays, coral museum, and historic mosques.'),
      dest('Minicoy Island & Lighthouse', 'Minicoy', 8.2833, 73.05, ['Beaches', 'Historical', 'Food & Culture'], 9, 180, 50, 'yes', 'Southernmost crescent atoll steeped in vibrant Maldivian-influenced Lava dance and sea history.'),
      dest('Kalpeni Island & Tip Beach', 'Kalpeni', 10.081, 73.643, ['Beaches', 'Adventure', 'Nature'], 8, 180, 0, 'no', 'Crystal-clear shallow lagoon ideal for kayaking, reef walks, and serene sunset vistas.'),
      dest('Kadmat Island Coral Reef', 'Kadmat', 11.216, 72.775, ['Beaches', 'Adventure', 'Wildlife'], 9, 210, 500, 'yes', 'Scuba diving paradise fringed by untouched coral gardens and sea turtle nesting beaches.'),
    ],
    foodSpots: [
      food('Agatti Lagoon Seafood Shack', 'Agatti', 10.855, 72.195, 'Lakshadweep Coastal', [], 'Freshly caught tuna curry, coconut rice, and island-style grilled fish.'),
      food('Kavaratti Island Kitchen', 'Kavaratti', 10.567, 72.642, 'Malabar & Island Cuisine', ['vegetarian'], 'Traditional coconut-infused island curries, appams, and tropical refreshments.'),
    ],
  },
  {
    regionName: 'Puducherry',
    regionType: 'union_territory',
    aliases: ['pondicherry', 'pondy', 'puducherry ut'],
    tourismSource: 'https://tourism.py.gov.in',
    center: { lat: 11.9416, lon: 79.8083 },
    destinations: [
      dest('White Town (French Quarter) & Promenade Beach', 'Puducherry', 11.934, 79.8355, ['Heritage', 'Beaches', 'Sightseeing', 'Food & Culture'], 10, 180, 0, 'no', 'Mustard-yellow colonial villas, bougainvillea-draped lanes, and breezy Rock Beach evenings.'),
      dest('Auroville & Matrimandir Viewpoint', 'Auroville', 12.0069, 79.8106, ['Wellness', 'Religious', 'Sightseeing', 'Nature'], 10, 180, 0, 'no', 'Experimental universal township centered around the radiant golden-orb Matrimandir.'),
      dest('Paradise Beach (Chunnambar)', 'Puducherry', 11.8842, 79.8195, ['Beaches', 'Nature', 'Adventure'], 9, 180, 300, 'yes', 'Secluded golden sandbar reached by a scenic backwater ferry ride through mangroves.'),
      dest('Sri Aurobindo Ashram', 'Puducherry', 11.9372, 79.8342, ['Wellness', 'Religious', 'Heritage'], 9, 90, 0, 'no', 'Tranquil spiritual sanctuary and garden courtyard nestled at the heart of White Town.'),
      dest('Serenity Beach', 'Puducherry', 11.9698, 79.8424, ['Beaches', 'Adventure', 'Relaxation'], 8, 150, 0, 'no', 'Laid-back surfing shoreline celebrated for sunrise views, stone pier, and beachfront cafes.'),
      dest('Basilica of the Sacred Heart of Jesus', 'Puducherry', 11.9255, 79.8294, ['Historical', 'Religious', 'Heritage'], 8, 60, 0, 'no', 'Striking Gothic church glowing with rare stained-glass panels depicting sacred stories.'),
      dest('Arikamedu Archaeological Site', 'Puducherry', 11.9016, 79.819, ['Historical', 'Heritage'], 7, 90, 0, 'no', 'Ancient Indo-Roman coastal trading post tucked beside the Ariyankuppam River.'),
    ],
    foodSpots: [
      food('Villa Shanti, White Town', 'Puducherry', 11.931, 79.834, 'French & Coastal Indian', [], 'Celebrated courtyard restaurant blending classic French techniques with Tamil coastal flavors.'),
      food('Coromandel Cafe', 'Puducherry', 11.9325, 79.8335, 'French Bakery & Cafe', ['vegetarian'], 'Instagram-famous heritage mansion cafe serving croissants, brunch plates, and artisan coffee.'),
      food('Cafe des Arts', 'Puducherry', 11.9345, 79.834, 'Bohemian French Cafe', ['vegetarian'], 'Vintage courtyard cafe known for crepes, baguettes, and eclectic art.'),
      food('Surguru Pure Vegetarian', 'Puducherry', 11.936, 79.827, 'South Indian', ['vegetarian'], 'Beloved local spot for crispy dosas, Tamil meals, and filter coffee.'),
    ],
  },
];

function normalizeRegionQuery(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\b(india|state|union territory|ut|tourism|trip|tour)\b/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REGION_LOOKUP = new Map();
for (const region of INDIA_REGIONS) {
  REGION_LOOKUP.set(normalizeRegionQuery(region.regionName), region);
  for (const alias of region.aliases || []) {
    REGION_LOOKUP.set(normalizeRegionQuery(alias), region);
  }
}

/**
 * Matches an entered destination string to an Indian state or union territory.
 * Returns null for city-level destinations (e.g. "Hyderabad", "Kochi", "Coorg", "Paris").
 */
function resolveIndianStateRegion(destination) {
  const cleaned = normalizeRegionQuery(destination);
  if (!cleaned) return null;
  return REGION_LOOKUP.get(cleaned) || null;
}

/**
 * Converts a curated Indian state/UT record into Wanderly's standard research payload
 * format so Gemini, map rendering, OSRM routing, and media enrichment all work seamlessly.
 */
function buildCuratedStateResearch(region) {
  const regionSlug = slugify(region.regionName);
  const attractions = region.destinations.map((item) => {
    const itemSlug = slugify(`${regionSlug}-${item.name}`);
    const id = `curated/${itemSlug}`;
    const sourceUrl = item.sourceUrl || region.tourismSource || 'https://www.incredibleindia.gov.in';
    return {
      id,
      name: item.name,
      kind: 'attraction',
      category: (item.categories[0] || 'Sightseeing').toLowerCase(),
      categories: item.categories,
      city: item.city,
      location: `${item.city}, ${region.regionName}`,
      description: item.description,
      lat: item.lat,
      lon: item.lon,
      countryCode: 'in',
      countryName: 'India',
      countryBoundaryVerified: true,
      popularityScore: item.popularityScore,
      mustVisit: Boolean(item.mustVisit),
      source: 'curated_india',
      sourceUrl,
      openingHours: 'Check local timings',
      openingHoursRaw: '',
      operatingDays: 'Daily',
      openingHoursVerified: false,
      feeTag: item.feeTag || '',
      chargeTag: item.estimatedCostINR > 0 ? `₹${item.estimatedCostINR}` : '',
      estimatedCostINR: item.estimatedCostINR || 0,
      visitDurationMinutes: item.visitDurationMinutes || 120,
      wikipediaTag: `en:${item.name}`,
      wikidataTag: '',
      distanceFromDestinationKm: null,
    };
  });

  const food = (region.foodSpots || []).map((item) => {
    const itemSlug = slugify(`${regionSlug}-food-${item.name}`);
    const id = `curated/${itemSlug}`;
    const sourceUrl = item.sourceUrl || region.tourismSource || 'https://www.incredibleindia.gov.in';
    return {
      id,
      name: item.name,
      kind: 'food',
      category: 'restaurant',
      categories: ['Food & Culture'],
      city: item.city,
      location: `${item.city}, ${region.regionName}`,
      description: item.description,
      cuisine: item.cuisine || 'Local cuisine',
      dietary: item.dietary || [],
      lat: item.lat,
      lon: item.lon,
      countryCode: 'in',
      countryName: 'India',
      countryBoundaryVerified: true,
      popularityScore: 8,
      mustVisit: false,
      source: 'curated_india',
      sourceUrl,
      openingHours: 'Check local timings',
      openingHoursRaw: '',
      operatingDays: 'Daily',
      openingHoursVerified: false,
      distanceFromDestinationKm: null,
    };
  });

  return {
    scope: 'state_wide',
    regionName: region.regionName,
    regionType: region.regionType,
    tourismSource: region.tourismSource,
    destinationPoint: {
      lat: region.center.lat,
      lon: region.center.lon,
      countryCode: 'in',
      countryName: 'India',
      displayName: `${region.regionName}, India`,
      isStateRegion: true,
      regionName: region.regionName,
      regionType: region.regionType,
      sourceId: `curated/${regionSlug}`,
      sourceUrl: region.tourismSource,
    },
    attractions,
    food,
  };
}

const CITY_ALIASES = {
  bangalore: 'bengaluru',
  banglore: 'bengaluru',
  blr: 'bengaluru',
  mysore: 'mysuru',
  mangalore: 'mangaluru',
  alappuzha: 'alleppey',
  trivandrum: 'thiruvananthapuram',
  cochin: 'kochi',
  calicut: 'kozhikode',
  bombay: 'mumbai',
  poona: 'pune',
  madras: 'chennai',
  calcutta: 'kolkata',
  banaras: 'varanasi',
  benares: 'varanasi',
  kashi: 'varanasi',
  vizag: 'visakhapatnam',
  pondicherry: 'puducherry',
  simla: 'shimla',
  gauhati: 'guwahati',
  baroda: 'vadodara',
  panjim: 'panaji',
  trichy: 'tiruchirappalli',
  tanjore: 'thanjavur',
  ootacamund: 'ooty',
  'new delhi': 'delhi',
};

function normalizeCityToken(raw) {
  let token = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip trailing country or generic suffix when no comma separated it (e.g. "hyderabad india")
  token = token.replace(/\s+(?:india|state|city|district)$/i, '').trim();
  return CITY_ALIASES[token] || token;
}

/**
 * Returns curated famous landmarks matching a specific Indian city query
 * (e.g., "Hyderabad", "Hyderabad, Telangana", "hyderabad india", "Jaipur", "Mysore", "Alappuzha").
 * Never used to replace OSM city tests — merged cleanly during itinerary generation.
 */
function findCuratedCityLandmarks(destination) {
  const cleaned = normalizeRegionQuery(destination);
  if (!cleaned) return [];
  const rawFirstPart = String(destination || '').split(',')[0];
  const cityToken = normalizeCityToken(rawFirstPart);
  if (!cityToken || cityToken.length < 3) return [];

  const matched = [];
  for (const region of INDIA_REGIONS) {
    const built = buildCuratedStateResearch(region);
    for (const place of built.attractions) {
      // Split slash-delimited city labels (e.g. "Puri / Khordha", "Leh / Changthang") BEFORE stripping punctuation
      const placeCities = String(place.city || '')
        .split(/\s*\/\s*/)
        .map((part) => normalizeCityToken(part))
        .filter(Boolean);
      const joinedCity = normalizeCityToken(place.city);
      if (joinedCity === cityToken || placeCities.includes(cityToken)) {
        matched.push(place);
      }
    }
  }
  return matched.sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0));
}

/**
 * Selects a diverse spread of famous destinations across multiple cities in a state.
 * Policy:
 *  1. Strictly honors maxCount (never returns more than requested).
 *  2. Respects the caller's ranked score order (fame + preference match) while
 *     round-robining across distinct cities so no single city dominates.
 *  3. If maxCount >= 4 and no flagship icon (popularityScore >= 10 && mustVisit)
 *     was picked naturally, reserves 1 slot for the highest-ranked flagship icon
 *     without letting non-matching flagships crowd out preference-matching picks.
 */
function selectDiverseStateCandidates(candidates, maxCount = 50) {
  if (!Array.isArray(candidates) || maxCount <= 0) return [];
  if (candidates.length <= maxCount) return [...candidates];

  // Round-robin candidates across distinct cities in caller's score order.
  const byCity = new Map();
  for (const place of candidates) {
    const key = String(place.city || 'region').toLowerCase();
    if (!byCity.has(key)) byCity.set(key, []);
    byCity.get(key).push(place);
  }
  const cityLists = [...byCity.values()];

  const selected = [];
  const usedIds = new Set();
  let round = 0;
  while (selected.length < maxCount) {
    let addedInRound = 0;
    for (const list of cityLists) {
      const item = list[round];
      if (!item || usedIds.has(item.id)) continue;
      selected.push(item);
      usedIds.add(item.id);
      addedInRound += 1;
      if (selected.length >= maxCount) break;
    }
    if (addedInRound === 0) break;
    round += 1;
  }

  // Flagship safety net: ensure at least 1 iconic landmark (popularityScore >= 10 && mustVisit)
  // survives when maxCount >= 4, without overriding multiple preference-matching slots.
  const isFlagship = (p) => Number(p.popularityScore) >= 10 && Boolean(p.mustVisit);
  if (maxCount >= 4 && !selected.some(isFlagship)) {
    const topFlagship = candidates.find((p) => isFlagship(p) && !usedIds.has(p.id));
    if (topFlagship) {
      selected[selected.length - 1] = topFlagship;
    }
  }

  return selected;
}

module.exports = {
  CATEGORY_SET,
  INDIA_REGIONS,
  resolveIndianStateRegion,
  buildCuratedStateResearch,
  selectDiverseStateCandidates,
  findCuratedCityLandmarks,
};
