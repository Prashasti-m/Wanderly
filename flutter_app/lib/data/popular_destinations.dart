import '../models/trip_model.dart';

class PopularDestination {
  final String id;
  final String name;
  final String country;
  final String region;
  final String vibe;
  final int avgBudget;
  final String duration;
  final double rating;
  final String description;
  final String image;
  final List<String> highlights;
  final List<double> coords;

  const PopularDestination({
    required this.id,
    required this.name,
    required this.country,
    required this.region,
    required this.vibe,
    required this.avgBudget,
    required this.duration,
    required this.rating,
    required this.description,
    required this.image,
    required this.highlights,
    required this.coords,
  });

  String get fullDestination => '$name, $country';
}

/// Exact vibe filter chips from `frontend/src/pages/ExplorePage.jsx`:
/// `['All', ...TRAVEL_VIBES.slice(0, 5)]`.
List<String> get kExploreVibeFilters => [
      'All',
      ...TripModel.travelVibes.take(5),
    ];

/// Exact port of `POPULAR_DESTINATIONS` from `frontend/src/data/mockData.js`.
const List<PopularDestination> kPopularDestinations = [
  PopularDestination(
    id: 'dest-goa',
    name: 'North & South Goa',
    country: 'India',
    region: 'Asia',
    vibe: 'Beach and Nightlife',
    avgBudget: 18000,
    duration: '5 days',
    rating: 4.8,
    description:
        'Golden beaches, lively beach clubs, Portuguese-inspired streets, and sunset cruises perfect for unforgettable group getaways.',
    image:
        'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=900&q=80',
    highlights: ['Baga Beach', 'Fort Aguada', 'Dudhsagar Falls'],
    coords: [15.2993, 74.1240],
  ),
  PopularDestination(
    id: 'dest-manali',
    name: 'Manali & Solang Valley',
    country: 'India',
    region: 'Asia',
    vibe: 'Adventure',
    avgBudget: 16000,
    duration: '6 days',
    rating: 4.9,
    description:
        'Snow-covered peaks, scenic mountain drives, riverside cafes, and thrilling outdoor activities surrounded by the Himalayas.',
    image:
        'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=900&q=80',
    highlights: ['Solang Valley', 'Rohtang Pass', 'Old Manali'],
    coords: [32.2432, 77.1892],
  ),
  PopularDestination(
    id: 'dest-kerala',
    name: 'Munnar & Alleppey',
    country: 'India',
    region: 'Asia',
    vibe: 'Nature and Relaxation',
    avgBudget: 22000,
    duration: '6 days',
    rating: 4.9,
    description:
        'Endless tea plantations, misty hills, peaceful backwaters, and traditional houseboat stays surrounded by lush greenery.',
    image:
        'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=900&q=80',
    highlights: ['Tea Gardens', 'Alleppey Houseboats', 'Eravikulam National Park'],
    coords: [10.0889, 77.0595],
  ),
  PopularDestination(
    id: 'dest-jaipur',
    name: 'Jaipur & Udaipur',
    country: 'India',
    region: 'Asia',
    vibe: 'Heritage and Culture',
    avgBudget: 25000,
    duration: '6 days',
    rating: 4.8,
    description:
        'Royal palaces, colorful bazaars, magnificent forts, and romantic lakefront evenings showcasing the timeless charm of Rajasthan.',
    image:
        'https://images.unsplash.com/photo-1599661046827-dacff0c0f09a?auto=format&fit=crop&w=900&q=80',
    highlights: ['Hawa Mahal', 'Amber Fort', 'Lake Pichola'],
    coords: [26.9124, 75.7873],
  ),
  PopularDestination(
    id: 'dest-kashmir',
    name: 'Srinagar & Gulmarg',
    country: 'India',
    region: 'Asia',
    vibe: 'Nature',
    avgBudget: 30000,
    duration: '7 days',
    rating: 4.9,
    description:
        'Snowy mountain landscapes, peaceful shikara rides, colorful gardens, and breathtaking valleys for a magical Himalayan escape.',
    image:
        'https://images.unsplash.com/photo-1595815771614-ade9d652a65d?auto=format&fit=crop&w=900&q=80',
    highlights: ['Dal Lake', 'Gulmarg Gondola', 'Pahalgam Valley'],
    coords: [34.0837, 74.7973],
  ),
  PopularDestination(
    id: 'dest-meghalaya',
    name: 'Shillong & Cherrapunji',
    country: 'India',
    region: 'Asia',
    vibe: 'Adventure and Nature',
    avgBudget: 24000,
    duration: '6 days',
    rating: 4.9,
    description:
        'Living root bridges, spectacular waterfalls, misty mountain roads, and crystal-clear rivers make this a paradise for explorers.',
    image:
        'https://images.unsplash.com/photo-1622308644420-b20142dc993c?auto=format&fit=crop&w=900&q=80',
    highlights: ['Double Decker Root Bridge', 'Dawki River', 'Nohkalikai Falls'],
    coords: [25.5788, 91.8933],
  ),
  PopularDestination(
    id: 'dest-rishikesh',
    name: 'Rishikesh & Mussoorie',
    country: 'India',
    region: 'Asia',
    vibe: 'Adventure and Spirituality',
    avgBudget: 15000,
    duration: '5 days',
    rating: 4.8,
    description:
        'River rafting, mountain viewpoints, peaceful riverside cafes, and spiritual experiences make this an exciting group destination.',
    image:
        'https://images.unsplash.com/photo-1609766857041-ed402ea8069a?auto=format&fit=crop&w=900&q=80',
    highlights: ['River Rafting', 'Laxman Jhula', 'Kempty Falls'],
    coords: [30.0869, 78.2676],
  ),
  PopularDestination(
    id: 'dest-hampi',
    name: 'Hampi',
    country: 'India',
    region: 'Asia',
    vibe: 'History and Exploration',
    avgBudget: 12000,
    duration: '3 days',
    rating: 4.8,
    description:
        'Ancient temple ruins, enormous boulder landscapes, sunset viewpoints, and fascinating architecture create a unique travel experience.',
    image:
        'https://images.unsplash.com/photo-1600100397608-f010f4c6e6e6?auto=format&fit=crop&w=900&q=80',
    highlights: ['Virupaksha Temple', 'Vijaya Vittala Temple', 'Matanga Hill'],
    coords: [15.3350, 76.4600],
  ),
  PopularDestination(
    id: 'dest-andaman',
    name: 'Andaman & Havelock Island',
    country: 'India',
    region: 'Asia',
    vibe: 'Beach and Adventure',
    avgBudget: 35000,
    duration: '6 days',
    rating: 4.9,
    description:
        'Turquoise waters, white sandy beaches, vibrant coral reefs, and unforgettable scuba diving adventures across tropical islands.',
    image:
        'https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=900&q=80',
    highlights: ['Radhanagar Beach', 'Cellular Jail', 'Elephant Beach'],
    coords: [11.7401, 92.6586],
  ),
  PopularDestination(
    id: 'dest-coorg',
    name: 'Coorg & Chikmagalur',
    country: 'India',
    region: 'Asia',
    vibe: 'Nature and Relaxation',
    avgBudget: 14000,
    duration: '4 days',
    rating: 4.8,
    description:
        'Coffee plantations, misty hills, cascading waterfalls, and cozy homestays offer the perfect peaceful escape into the Western Ghats.',
    image:
        'https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=900&q=80',
    highlights: ['Abbey Falls', 'Raja Seat', 'Mullayanagiri Peak'],
    coords: [12.3375, 75.8069],
  ),
  PopularDestination(
    id: 'dest-spiti',
    name: 'Spiti Valley',
    country: 'India',
    region: 'Asia',
    vibe: 'Adventure',
    avgBudget: 28000,
    duration: '7 days',
    rating: 4.9,
    description:
        'Rugged mountain passes, ancient monasteries, high-altitude villages, and breathtaking Himalayan landscapes for adventurous groups.',
    image:
        'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=80',
    highlights: ['Key Monastery', 'Chandratal Lake', 'Kibber Village'],
    coords: [32.2460, 78.0349],
  ),
  PopularDestination(
    id: 'dest-bir',
    name: 'Bir Billing',
    country: 'India',
    region: 'Asia',
    vibe: 'Adventure',
    avgBudget: 15000,
    duration: '4 days',
    rating: 4.8,
    description:
        'Soar above the Himalayan valleys, experience thrilling paragliding adventures, and unwind in charming mountain cafes.',
    image:
        'https://images.unsplash.com/photo-1473448912268-2022ce9509d8?auto=format&fit=crop&w=900&q=80',
    highlights: ['Paragliding', 'Billing Takeoff Point', 'Deer Park Institute'],
    coords: [32.0493, 76.7181],
  ),
  PopularDestination(
    id: 'dest-pondicherry',
    name: 'Pondicherry',
    country: 'India',
    region: 'Asia',
    vibe: 'Relaxation',
    avgBudget: 14000,
    duration: '4 days',
    rating: 4.8,
    description:
        'French-inspired streets, peaceful seaside promenades, boutique cafes, and beautiful beachside stays for a relaxing escape.',
    image:
        'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=900&q=80',
    highlights: ['White Town', 'Paradise Beach', 'Auroville'],
    coords: [11.9416, 79.8083],
  ),
  PopularDestination(
    id: 'dest-ooty',
    name: 'Ooty & Coonoor',
    country: 'India',
    region: 'Asia',
    vibe: 'Relaxation',
    avgBudget: 16000,
    duration: '4 days',
    rating: 4.8,
    description:
        'Rolling tea estates, mist-covered hills, scenic toy train journeys, and cozy colonial cottages offer a refreshing mountain retreat.',
    image:
        'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80',
    highlights: ['Ooty Lake', 'Nilgiri Mountain Railway', 'Doddabetta Peak'],
    coords: [11.4102, 76.6950],
  ),
  PopularDestination(
    id: 'dest-wayanad',
    name: 'Wayanad',
    country: 'India',
    region: 'Asia',
    vibe: 'Nature',
    avgBudget: 17000,
    duration: '4 days',
    rating: 4.9,
    description:
        'Dense forests, misty mountain trails, cascading waterfalls, and wildlife experiences make Wayanad a paradise for nature lovers.',
    image:
        'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=900&q=80',
    highlights: ['Edakkal Caves', 'Banasura Sagar Dam', 'Soochipara Falls'],
    coords: [11.6854, 76.1320],
  ),
  PopularDestination(
    id: 'dest-tawang',
    name: 'Tawang',
    country: 'India',
    region: 'Asia',
    vibe: 'Nature',
    avgBudget: 26000,
    duration: '6 days',
    rating: 4.9,
    description:
        'Snow-capped Himalayan peaks, peaceful monasteries, turquoise lakes, and spectacular mountain roads create an unforgettable escape.',
    image:
        'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=80',
    highlights: ['Tawang Monastery', 'Sela Pass', 'Madhuri Lake'],
    coords: [27.5860, 91.8594],
  ),
  PopularDestination(
    id: 'dest-hyderabad',
    name: 'Hyderabad',
    country: 'India',
    region: 'Asia',
    vibe: 'Food and Culture',
    avgBudget: 12000,
    duration: '3 days',
    rating: 4.8,
    description:
        'Historic forts, bustling bazaars, iconic biryani spots, and beautiful Indo-Islamic architecture bring the city’s rich heritage to life.',
    image:
        'https://images.unsplash.com/photo-1572445271230-a78b5944a659?auto=format&fit=crop&w=900&q=80',
    highlights: ['Charminar', 'Golconda Fort', 'Shadab Restaurant'],
    coords: [17.3850, 78.4867],
  ),
  PopularDestination(
    id: 'dest-varanasi',
    name: 'Varanasi',
    country: 'India',
    region: 'Asia',
    vibe: 'Food and Culture',
    avgBudget: 13000,
    duration: '3 days',
    rating: 4.9,
    description:
        'Ancient riverfront ghats, mesmerizing Ganga Aarti ceremonies, traditional street food, and timeless spiritual heritage.',
    image:
        'https://images.unsplash.com/photo-1561361513-2d000a50f0dc?auto=format&fit=crop&w=900&q=80',
    highlights: ['Dashashwamedh Ghat', 'Kashi Vishwanath Temple', 'Assi Ghat'],
    coords: [25.3176, 82.9739],
  ),
  PopularDestination(
    id: 'dest-amritsar',
    name: 'Amritsar',
    country: 'India',
    region: 'Asia',
    vibe: 'Food and Culture',
    avgBudget: 11000,
    duration: '3 days',
    rating: 4.8,
    description:
        'Experience the serenity of the Golden Temple, explore historic landmarks, and enjoy legendary Punjabi food and hospitality.',
    image:
        'https://images.unsplash.com/photo-1514222134-b57cbb8ce073?auto=format&fit=crop&w=900&q=80',
    highlights: ['Golden Temple', 'Jallianwala Bagh', 'Wagah Border'],
    coords: [31.6340, 74.8723],
  ),
  PopularDestination(
    id: 'dest-mumbai',
    name: 'Mumbai',
    country: 'India',
    region: 'Asia',
    vibe: 'Shopping',
    avgBudget: 18000,
    duration: '4 days',
    rating: 4.8,
    description:
        'Explore bustling street markets, trendy shopping districts, iconic cafes, and the vibrant nightlife of India’s city that never sleeps.',
    image:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=900&q=80',
    highlights: ['Colaba Causeway', 'Fashion Street', 'Linking Road'],
    coords: [19.0760, 72.8777],
  ),
  PopularDestination(
    id: 'dest-delhi',
    name: 'Delhi & Agra',
    country: 'India',
    region: 'Asia',
    vibe: 'Shopping',
    avgBudget: 18000,
    duration: '4 days',
    rating: 4.9,
    description:
        'Discover colorful street markets, traditional handicrafts, iconic monuments, and unforgettable shopping experiences across two historic cities.',
    image:
        'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=900&q=80',
    highlights: ['Chandni Chowk', 'Sarojini Nagar', 'Taj Mahal'],
    coords: [28.6139, 77.2090],
  ),
];
