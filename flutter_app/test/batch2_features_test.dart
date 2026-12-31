import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:wanderly_mobile/core/utils/trip_map_locations.dart';
import 'package:wanderly_mobile/models/trip_model.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/trip_details_provider.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/map_tab.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/packing_tab.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/transportation_tab.dart';
import 'package:wanderly_mobile/services/api_client.dart';
import 'package:wanderly_mobile/services/auth_service.dart';
import 'package:wanderly_mobile/services/itinerary_service.dart';
import 'package:wanderly_mobile/services/storage_service.dart';
import 'package:wanderly_mobile/services/trip_service.dart';
import 'package:wanderly_mobile/widgets/daily_route_map.dart';

class _TestVault implements TokenVault {
  String? token;
  UserModel? cachedUser;
  String? rememberedEmail;

  @override
  Future<void> deleteCachedUser() async => cachedUser = null;

  @override
  Future<void> deleteToken() async => token = null;

  @override
  Future<UserModel?> readCachedUser() async => cachedUser;

  @override
  Future<String?> readRememberedEmail() async => rememberedEmail;

  @override
  Future<String?> readToken() async => token;

  @override
  Future<void> writeCachedUser(UserModel user) async => cachedUser = user;

  @override
  Future<void> writeRememberedEmail(String? email) async =>
      rememberedEmail = email;

  @override
  Future<void> writeToken(String t) async => token = t;
}

Map<String, dynamic> _sampleTripJson({
  String status = 'Planning',
  bool withPlan = true,
  bool withCoords = true,
  bool withItinerary = true,
}) {
  return {
    'id': 't1',
    'createdBy': 'u1',
    'name': 'Goa Coastal Escape',
    'startingLocation': 'Hyderabad',
    'destination': 'Goa, India',
    'startDate': '2027-03-10',
    'endDate': '2027-03-12',
    'expectedMembers': 2,
    'budgetPerPerson': 15000,
    'status': status,
    'centerDestination': 'Goa, India',
    'centerCoords': withCoords ? [15.4909, 73.8278] : [],
    'weatherSummary': 'Warm coastal breeze · 24°C – 31°C',
    'weatherMeta': {
      'source': 'live_forecast',
      'label': 'Live Open-Meteo Forecast',
      'tempMinC': 24,
      'tempMaxC': 31,
      'rainProbabilityMax': 20,
      'uvIndexMax': 7.5,
      'windSpeedMaxKmh': 18,
      'attribution': 'Open-Meteo',
    },
    'members': [
      {
        'id': 'm1',
        'userId': 'u1',
        'name': 'Asha Rao',
        'email': 'asha@gmail.com',
        'role': 'Organizer',
        'budget': 15000,
        'preferencesSubmitted': true,
      },
      {
        'id': 'm2',
        'userId': 'u2',
        'name': 'Ravi Kiran',
        'email': 'ravi@gmail.com',
        'role': 'Member',
        'budget': 15000,
        'preferencesSubmitted': true,
      },
    ],
    'groupPreferences': {'submittedCount': 2, 'totalGroupBudget': 30000},
    'packingList': [
      {
        'id': 'p1',
        'name': 'Sunscreen SPF 50',
        'category': 'Personal Care',
        'packed': false,
        'source': 'weather',
        'reason': 'High UV index (7.5)',
      },
      {
        'id': 'p2',
        'name': 'Cotton tees',
        'category': 'Clothing',
        'packed': true,
        'source': 'default',
        'reason': 'Baseline essential',
      },
    ],
    'votingPlaces': [
      {
        'id': 'v1',
        'name': 'Anjuna Flea Market',
        'category': 'Art & Nightlife',
        'description': 'Vibrant local market',
        'estimatedCost': 500,
        'likes': 2,
        'dislikes': 0,
        'coords': withCoords ? [15.5736, 73.7407] : [],
      },
    ],
    'itineraryMeta': {
      'status': 'Group Personalized',
      'version': 1,
      'perPersonBudget': 15000,
      'totalBudget': 30000,
    },
    'itinerary': withItinerary
        ? [
            {
              'day': 1,
              'date': '2027-03-10',
              'title': 'North Goa',
              'activities': [
                {
                  'id': 'a1',
                  'sourceId': 'osm/node/1',
                  'slot': 'Morning',
                  'title': 'Fort Aguada',
                  'cost': 200,
                  'travelDistanceKm': 0,
                  'coords': withCoords ? [15.492, 73.7737] : [],
                },
                {
                  'id': 'a2',
                  'sourceId': 'osm/node/2',
                  'slot': 'Evening',
                  'title': 'Baga Beach',
                  'cost': 0,
                  'travelDistanceKm': 9.4,
                  'coords': withCoords ? [15.5553, 73.7517] : [],
                },
              ],
            }
          ]
        : [],
    'transportationPlan': withPlan
        ? {
            'status': 'ready',
            'origin': 'Hyderabad',
            'destination': 'Goa, India',
            'firstLocation': 'Fort Aguada',
            'lastLocation': 'Baga Beach',
            'firstPlaceId': 'osm/node/1',
            'lastPlaceId': 'osm/node/2',
            'itineraryVersion': 1,
            'startDate': '2027-03-10',
            'endDate': '2027-03-12',
            'travelerCount': 2,
            'perPersonBudgetINR': 15000,
            'generatedAt': '2026-12-28T10:00:00.000Z',
            'lastUpdatedAt': '2026-12-28T10:05:00.000Z',
            'selectedOutboundOptionId': 'opt-train-1',
            'selectedReturnOptionId': '',
            'vehicleConfig': {
              'fuelType': 'petrol',
              'mileage': 16,
              'fuelPriceINR': 105,
              'tollChargesINR': 650,
              'otherCostsINR': 200,
              'passengers': 2,
            },
            'nearbyStations': {
              'origin': [
                {'name': 'Secunderabad Jn', 'code': 'SC', 'distanceKm': 4.2},
              ],
              'destination': [
                {'name': 'Madgaon Jn', 'code': 'MAO', 'distanceKm': 28.0},
              ],
            },
            'searchedRailCombinations': [
              {'fromCode': 'SC', 'toCode': 'MAO'},
            ],
            'notes': [
              'Live schedules require checking within 100 days.',
            ],
            'budgetSummary': {
              'budgetCapPerPersonINR': 15000,
              'baseTripEstimatePerPersonINR': 4800,
              'outboundJourneyPerPersonINR': 1150,
              'localTransportPerPersonINR': 500,
              'returnJourneyPerPersonINR': null,
              'estimatedTransportPerPersonINR': 1650,
              'groupTransportTotalINR': 3300,
              'estimatedTripTotalPerPersonINR': 5950,
              'remainingBudgetPerPersonINR': 9050,
              'overBudget': false,
            },
            'outboundOptions': [
              {
                'id': 'opt-train-1',
                'mode': 'train',
                'modeLabel': 'Train · 17021 Express',
                'operator': 'Indian Railways',
                'departureStation': 'Secunderabad Jn',
                'arrivalStation': 'Madgaon Jn',
                'departureAt': '10:00',
                'arrivalAt': '23:30',
                'durationMinutes': 810,
                'distanceKm': 660,
                'transferCount': 0,
                'ticketFarePerPersonINR': 950,
                'transferCostPerPersonINR': 200,
                'transferDistanceKm': 28,
                'farePerPersonINR': 1150,
                'groupFareINR': 2300,
                'fareStatus': 'provider',
                'budgetImpactIncluded': true,
                'fareClasses': [
                  {'classCode': '3A', 'fareINR': 950, 'availability': 'AVL 12'},
                ],
                'source': 'RailCore API',
                'bookingUrl': 'https://www.irctc.co.in/nget/train-search',
              },
              {
                'id': 'opt-car-1',
                'mode': 'car',
                'modeLabel': 'Private Vehicle (Road)',
                'operator': 'OSRM Road Route',
                'departurePoint': 'Hyderabad',
                'arrivalPoint': 'Fort Aguada',
                'durationMinutes': 720,
                'distanceKm': 680,
                'transferCount': 0,
                'highways': ['NH65', 'NH48'],
                'farePerPersonINR': 2580,
                'groupFareINR': 5160,
                'fareStatus': 'estimated',
                'budgetImpactIncluded': true,
                'vehicleCostDetails': {
                  'fuelType': 'petrol',
                  'fuelLabel': 'Petrol',
                  'fuelUnit': 'L',
                  'mileage': 16,
                  'fuelPriceINR': 105,
                  'fuelRequired': 42.5,
                  'fuelCostINR': 4463,
                  'tollChargesINR': 650,
                  'tollStatus': 'user_entered',
                  'otherCostsINR': 200,
                  'totalVehicleCostINR': 5313,
                  'passengers': 2,
                  'perPersonCostINR': 2657,
                },
                'source': 'OSRM + OpenStreetMap',
                'bookingUrl': 'https://www.google.com/maps/dir/?api=1&origin=Hyderabad&destination=Goa',
              },
            ],
            'returnOptions': [
              {
                'id': 'opt-bus-1',
                'mode': 'bus',
                'modeLabel': 'Bus · Overnight AC',
                'operator': 'TGSRTC',
                'departurePoint': 'Baga Beach',
                'arrivalPoint': 'Hyderabad',
                'durationMinutes': 840,
                'distanceKm': 670,
                'transferCount': 1,
                'transferLocations': ['Panjim KTC'],
                'serviceCategory': 'AC Sleeper',
                'intermediateStopsCount': 6,
                'waitMinutes': 20,
                'fareRangeMinINR': 1200,
                'fareRangeMaxINR': 1600,
                'groupFareRangeMinINR': 2400,
                'groupFareRangeMaxINR': 3200,
                'fareStatus': 'estimated',
                'budgetImpactIncluded': false,
                'source': 'Reclaim City GTFS',
              },
            ],
          }
        : {},
  };
}

http.Response _jsonResponse(Map<String, dynamic> body, int statusCode) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    statusCode,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  group('TripMapLocationsHelper (port of tripMapLocations.js)', () {
    test('filters verified itinerary and voting markers inside radius', () {
      final trip = TripModel.fromJson(_sampleTripJson());
      final mapData = TripMapLocationsHelper.getTripMapLocations(trip);
      expect(mapData.fallbackMode, isNull);
      expect(mapData.locations.length, 3);
      expect(mapData.locations.where((l) => l.type == 'itinerary').length, 2);
      expect(mapData.locations.where((l) => l.type == 'voting').length, 1);
      expect(mapData.zoom, 11.0);
    });

    test('falls back to dominant cluster when centerCoords missing', () {
      final json = _sampleTripJson();
      json['centerCoords'] = [];
      final trip = TripModel.fromJson(json);
      final mapData = TripMapLocationsHelper.getTripMapLocations(trip);
      expect(mapData.fallbackMode, 'cluster_fallback');
      expect(mapData.locations.length, 2); // voting excluded without verified center
    });

    test('computes reasonable Haversine distance', () {
      final d = TripMapLocationsHelper.distanceKm(15.492, 73.7737, 15.5553, 73.7517);
      expect(d, greaterThan(5));
      expect(d, lessThan(12));
    });
  });

  group('Batch 2 TripService & TripDetailsProvider API integration', () {
    test('handles packing add/toggle/delete/refresh and transport search/select/vehicle', () async {
      final vault = _TestVault()..token = 'valid.jwt';
      var serverTrip = _sampleTripJson();
      String? lastMethod;
      String? lastPath;

      final mockHttp = MockClient((req) async {
        lastMethod = req.method;
        lastPath = req.url.path;
        final body = req.body.isNotEmpty
            ? jsonDecode(req.body) as Map<String, dynamic>
            : <String, dynamic>{};

        if (req.url.path.endsWith('/trips/t1') && req.method == 'GET') {
          return _jsonResponse({'trip': serverTrip, 'invitations': []}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/packing') && req.method == 'POST') {
          final list = List<Map<String, dynamic>>.from(
            (serverTrip['packingList'] as List).map((e) => Map<String, dynamic>.from(e as Map)),
          );
          final item = {
            'id': 'p3',
            'name': body['name'],
            'category': body['category'],
            'packed': false,
            'source': 'user',
            'reason': 'Added by member',
          };
          list.add(item);
          serverTrip = {...serverTrip, 'packingList': list};
          return _jsonResponse({'trip': serverTrip, 'item': item}, 201);
        }
        if (req.url.path.endsWith('/trips/t1/packing/p3') && req.method == 'PATCH') {
          final list = (serverTrip['packingList'] as List).map((raw) {
            final m = Map<String, dynamic>.from(raw as Map);
            if (m['id'] == 'p3') m['packed'] = body['packed'];
            return m;
          }).toList();
          serverTrip = {...serverTrip, 'packingList': list};
          return _jsonResponse({'trip': serverTrip}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/packing/p3') && req.method == 'DELETE') {
          final list = (serverTrip['packingList'] as List)
              .where((e) => (e as Map)['id'] != 'p3')
              .toList();
          serverTrip = {...serverTrip, 'packingList': list};
          return _jsonResponse({'trip': serverTrip}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/packing/refresh') && req.method == 'POST') {
          return _jsonResponse({'trip': serverTrip}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/transportation/search') && req.method == 'POST') {
          return _jsonResponse({
            'trip': serverTrip,
            'transportationPlan': serverTrip['transportationPlan'],
          }, 200);
        }
        if (req.url.path.endsWith('/trips/t1/transportation/selection') &&
            req.method == 'PUT') {
          final plan = Map<String, dynamic>.from(serverTrip['transportationPlan'] as Map);
          plan['selectedOutboundOptionId'] = body['optionId'];
          serverTrip = {...serverTrip, 'transportationPlan': plan};
          return _jsonResponse({
            'trip': serverTrip,
            'transportationPlan': plan,
          }, 200);
        }
        if (req.url.path.endsWith('/trips/t1/transportation/vehicle-settings') &&
            req.method == 'PUT') {
          final plan = Map<String, dynamic>.from(serverTrip['transportationPlan'] as Map);
          plan['vehicleConfig'] = body;
          serverTrip = {...serverTrip, 'transportationPlan': plan};
          return _jsonResponse({
            'trip': serverTrip,
            'transportationPlan': plan,
          }, 200);
        }
        return _jsonResponse({}, 404);
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final provider = TripDetailsProvider(
        tripService: TripService(client),
        itineraryService: ItineraryService(client),
      );

      await provider.loadTrip('t1');

      // Packing
      final added = await provider.addPackingItem(name: 'Sunglasses', category: 'Travel Essentials');
      expect(added, isTrue);
      expect(lastMethod, 'POST');
      expect(provider.trip?.packingList.length, 3);

      expect(await provider.togglePackingItem(itemId: 'p3', packed: true), isTrue);
      expect(lastMethod, 'PATCH');
      expect(provider.trip?.packingList.firstWhere((e) => e.id == 'p3').packed, isTrue);

      expect(await provider.removePackingItem('p3', itemName: 'Sunglasses'), isTrue);
      expect(lastMethod, 'DELETE');
      expect(provider.trip?.packingList.length, 2);

      expect(await provider.refreshPackingList(), isTrue);
      expect(lastPath, endsWith('/trips/t1/packing/refresh'));

      // Transportation
      expect(await provider.searchTransportation(refresh: true), isTrue);
      expect(lastPath, endsWith('/trips/t1/transportation/search'));

      expect(
        await provider.selectTransportationOption(
          direction: 'outbound',
          optionId: 'opt-car-1',
        ),
        isTrue,
      );
      expect(provider.trip?.transportationPlan.selectedOutboundOptionId, 'opt-car-1');

      expect(
        await provider.updateVehicleSettings(
          fuelType: 'diesel',
          mileage: 20,
          fuelPriceINR: 94,
          tollChargesINR: 500,
          otherCostsINR: 100,
          passengers: 2,
        ),
        isTrue,
      );
      expect(provider.trip?.transportationPlan.vehicleConfig.fuelType, 'diesel');
    });
  });

  group('Batch 2 Widget Tests', () {
    Widget wrapWithProviders({
      required TripModel trip,
      required Widget child,
      MockClient? httpClient,
    }) {
      final vault = _TestVault()..token = 'valid.jwt';
      final client = ApiClient(
        storage: vault,
        httpClient: httpClient ?? MockClient((_) async => http.Response('{}', 200)),
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final details = TripDetailsProvider(
        tripService: TripService(client),
        itineraryService: ItineraryService(client),
      );
      return MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthProvider>.value(value: auth),
          ChangeNotifierProvider<TripDetailsProvider>.value(value: details),
        ],
        child: MaterialApp(home: Scaffold(body: child)),
      );
    }

    testWidgets('TripPackingTab renders weather metadata, categories, filter, and respects readOnly', (tester) async {
      final trip = TripModel.fromJson(_sampleTripJson());
      await tester.pumpWidget(
        wrapWithProviders(trip: trip, child: TripPackingTab(trip: trip)),
      );
      await tester.pumpAndSettle();

      expect(find.text('Smart Packing List'), findsOneWidget);
      expect(find.text('Live Forecast'), findsOneWidget);
      expect(find.text('50%'), findsOneWidget);
      expect(find.text('1/2 packed'), findsOneWidget);
      expect(find.text('Refresh Weather & Packing'), findsOneWidget);
      expect(find.text('Add Packing Item'), findsOneWidget);

      // Completed trip read-only mode
      final completed = TripModel.fromJson(_sampleTripJson(status: 'Completed'));
      await tester.pumpWidget(
        wrapWithProviders(trip: completed, child: TripPackingTab(trip: completed)),
      );
      await tester.pumpAndSettle();
      expect(find.text('Packing List Archived'), findsOneWidget);
      expect(find.text('Refresh Weather & Packing'), findsNothing);
    });

    testWidgets('TripTransportationTab renders hubs, budget summary, filters, fuel calculator, and options', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final trip = TripModel.fromJson(_sampleTripJson());
      await tester.pumpWidget(
        wrapWithProviders(trip: trip, child: TripTransportationTab(trip: trip)),
      );
      await tester.pumpAndSettle();

      expect(find.text('Train, Bus & Road'), findsOneWidget);
      expect(find.textContaining('SC'), findsAtLeastNWidgets(1));
      expect(find.text('Selected Transport & Budget'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Train · 17021 Express'),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Train · 17021 Express'), findsOneWidget);

      // Toggle Fuel & Tolls calculator
      await tester.scrollUntilVisible(
        find.text('Fuel & Tolls'),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Fuel & Tolls'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Fuel & Tolls'));
      await tester.pumpAndSettle();
      expect(find.text('Private Vehicle Calculator'), findsOneWidget);

      // Switch to Return direction
      await tester.scrollUntilVisible(
        find.text('RETURN'),
        -150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('RETURN'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('RETURN'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Bus · Overnight AC'), findsOneWidget);
    });

    testWidgets('TripMapTab and DailyRouteMap render pins, filters, and hide/show toggle', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final trip = TripModel.fromJson(_sampleTripJson());
      await tester.pumpWidget(
        wrapWithProviders(trip: trip, child: TripMapTab(trip: trip)),
      );
      await tester.pump();
      expect(find.text('Interactive Destination Map'), findsOneWidget);
      expect(find.text('All Pins (3)'), findsOneWidget);
      expect(find.text('Itinerary'), findsOneWidget);
      expect(find.text('Voting Ideas'), findsOneWidget);

      // DailyRouteMap toggle
      await tester.pumpWidget(
        wrapWithProviders(
          trip: trip,
          child: DailyRouteMap(day: trip.itinerary.first),
        ),
      );
      await tester.pump();
      expect(find.text('Day 1 Route Map (2 stops)'), findsOneWidget);
      expect(find.text('Hide Map'), findsOneWidget);
      await tester.tap(find.text('Hide Map'));
      await tester.pump();
      expect(find.text('Show Map'), findsOneWidget);
    });
  });
}
