import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:wanderly_mobile/models/itinerary_model.dart';
import 'package:wanderly_mobile/models/station_model.dart';
import 'package:wanderly_mobile/models/trip_model.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/dashboard_provider.dart';
import 'package:wanderly_mobile/screens/profile/account_settings_screen.dart';
import 'package:wanderly_mobile/screens/profile/edit_profile_sheet.dart';
import 'package:wanderly_mobile/screens/stations/station_finder_screen.dart';
import 'package:wanderly_mobile/services/api_client.dart';
import 'package:wanderly_mobile/services/auth_service.dart';
import 'package:wanderly_mobile/services/itinerary_pdf_service.dart';
import 'package:wanderly_mobile/services/maps_config_service.dart';
import 'package:wanderly_mobile/services/station_service.dart';
import 'package:wanderly_mobile/services/storage_service.dart';
import 'package:wanderly_mobile/services/trip_service.dart';
import 'package:wanderly_mobile/widgets/wanderly_map_view.dart';

class _MemoryVault implements TokenVault {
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
  Future<void> writeRememberedEmail(String? email) async => rememberedEmail = email;

  @override
  Future<void> writeToken(String t) async => token = t;
}

Position _fakePosition(double lat, double lng) {
  return Position(
    longitude: lng,
    latitude: lat,
    timestamp: DateTime.utc(2026, 12, 31),
    accuracy: 10,
    altitude: 0,
    altitudeAccuracy: 0,
    heading: 0,
    headingAccuracy: 0,
    speed: 0,
    speedAccuracy: 0,
  );
}

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;
  MapsConfigService.debugOverrideAvailable = false;

  group('1. Profile and Account Settings', () {
    test('updateProfile patches /auth/me and synchronizes cached user', () async {
      final vault = _MemoryVault()..token = 'jwt.valid';
      String? capturedMethod;
      String? capturedPath;
      Map<String, dynamic>? capturedBody;

      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/me') && req.method == 'GET') {
          return http.Response(
            jsonEncode({
              'user': {
                'id': 'u1',
                'name': 'Asha Rao',
                'email': 'asha@example.com',
                'homeCity': 'Pune',
                'avatarColor': '#087E83',
                'hasPassword': true,
                'isEmailVerified': true,
              },
            }),
            200,
          );
        }
        if (req.url.path.endsWith('/auth/me') && req.method == 'PATCH') {
          capturedMethod = req.method;
          capturedPath = req.url.path;
          capturedBody = jsonDecode(req.body) as Map<String, dynamic>;
          return http.Response(
            jsonEncode({
              'message': 'Profile updated successfully.',
              'user': {
                'id': 'u1',
                'name': 'Asha Sharma',
                'email': 'asha@example.com',
                'homeCity': 'Hyderabad',
                'avatarColor': '#397FC5',
                'hasPassword': true,
                'isEmailVerified': true,
              },
            }),
            200,
          );
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);

      await auth.initializeSession();
      final msg = await auth.updateProfile(
        name: 'Asha Sharma',
        homeCity: 'Hyderabad',
        avatarColor: '#397FC5',
      );

      expect(capturedMethod, 'PATCH');
      expect(capturedPath, '/api/v1/auth/me');
      expect(capturedBody?['name'], 'Asha Sharma');
      expect(capturedBody?['homeCity'], 'Hyderabad');
      expect(capturedBody?['avatarColor'], '#397FC5');
      expect(msg, 'Profile updated successfully.');
      expect(auth.user?.name, 'Asha Sharma');
      expect(auth.user?.homeCity, 'Hyderabad');
      expect(auth.user?.avatarColor, '#397FC5');
      expect((await vault.readCachedUser())?.homeCity, 'Hyderabad');
    });

    testWidgets('AccountSettingsScreen shows Google-only Set a Local Password option',
        (tester) async {
      final vault = _MemoryVault()..token = 'jwt.google';
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/me')) {
          return http.Response(
            jsonEncode({
              'user': {
                'id': 'u-g1',
                'name': 'Rohan Verma',
                'email': 'rohan@gmail.com',
                'homeCity': 'Bengaluru',
                'avatarColor': '#123B63',
                'authProvider': 'google',
                'hasGoogleLinked': true,
                'hasPassword': false,
                'isEmailVerified': true,
              },
            }),
            200,
          );
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final dashboard = DashboardProvider(TripService(client));

      await auth.initializeSession();
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider.value(value: auth),
            ChangeNotifierProvider.value(value: dashboard),
          ],
          child: const MaterialApp(home: AccountSettingsScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Rohan Verma'), findsOneWidget);
      expect(find.text('Bengaluru'), findsOneWidget);
      expect(find.text('Google Sign-In'), findsOneWidget);
      expect(find.text('Set a Local Password'), findsOneWidget);
      expect(find.text('Change Password'), findsNothing);
    });

    testWidgets('EditProfileSheet validates short name before calling API',
        (tester) async {
      final vault = _MemoryVault()..token = 'jwt.valid';
      var patchCalls = 0;
      final mockHttp = MockClient((req) async {
        if (req.method == 'PATCH') patchCalls++;
        return http.Response(
          jsonEncode({
            'user': {
              'id': 'u1',
              'name': 'Asha Rao',
              'email': 'asha@example.com',
              'isEmailVerified': true,
            },
          }),
          200,
        );
      });
      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      await auth.initializeSession();

      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: auth,
          child: const MaterialApp(
            home: Scaffold(body: EditProfileSheet()),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'A');
      await tester.ensureVisible(find.text('Save Changes'));
      await tester.tap(find.text('Save Changes'));
      await tester.pumpAndSettle();

      expect(find.text('Name must be at least 2 characters.'), findsOneWidget);
      expect(patchCalls, 0);
    });
  });

  group('2. Smart Fuel and EV Station Finder', () {
    test('StationService parses fuel and EV station responses accurately', () async {
      final vault = _MemoryVault()..token = 'jwt.valid';
      Uri? requestedUri;
      final mockHttp = MockClient((req) async {
        requestedUri = req.url;
        final isEv = req.url.queryParameters['type'] == 'ev';
        return http.Response(
          jsonEncode({
            'type': isEv ? 'ev' : 'fuel',
            'radiusMeters': 5000,
            'provider': isEv ? 'OpenStreetMap' : 'Google Places',
            'stations': isEv
                ? [
                    {
                      'id': 'ev1',
                      'name': 'Tata Power EV Hub',
                      'type': 'ev',
                      'lat': 17.44,
                      'lng': 78.38,
                      'distanceKm': 0.85,
                      'address': 'Hitech City, Hyderabad',
                      'connectors': ['CCS2 · 60 kW · ×2'],
                      'connectorCount': 2,
                      'availableConnectors': 1,
                      'source': 'Google Places',
                    }
                  ]
                : [
                    {
                      'id': 'f1',
                      'name': 'IndianOil Fuel Station',
                      'type': 'fuel',
                      'lat': 17.43,
                      'lng': 78.37,
                      'distanceKm': 1.4,
                      'address': 'Gachibowli, Hyderabad',
                      'openNow': true,
                      'fuelTypes': ['Petrol', 'Diesel'],
                      'source': 'OpenStreetMap',
                    }
                  ],
          }),
          200,
        );
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final service = StationService(client);

      final fuelRes = await service.findNearbyStations(
        lat: 17.435,
        lng: 78.375,
        type: StationType.fuel,
        radiusMeters: 5000,
      );
      expect(requestedUri?.path, '/api/v1/stations/nearby');
      expect(requestedUri?.queryParameters['type'], 'fuel');
      expect(fuelRes.stations.length, 1);
      expect(fuelRes.stations.first.formattedDistance, '1.4 km');
      expect(fuelRes.stations.first.fuelTypes, contains('Petrol'));

      final evRes = await service.findNearbyStations(
        lat: 17.435,
        lng: 78.375,
        type: StationType.ev,
        radiusMeters: 5000,
      );
      expect(evRes.stations.first.name, 'Tata Power EV Hub');
      expect(evRes.stations.first.formattedDistance, '850 m');
      expect(evRes.stations.first.availableConnectors, 1);
    });

    testWidgets('StationFinderScreen toggles between Fuel Stations and EV Charging',
        (tester) async {
      final vault = _MemoryVault()..token = 'jwt.valid';
      final mockHttp = MockClient((req) async {
        final isEv = req.url.queryParameters['type'] == 'ev';
        return http.Response(
          jsonEncode({
            'type': isEv ? 'ev' : 'fuel',
            'radiusMeters': 5000,
            'provider': 'OpenStreetMap',
            'stations': [
              if (!isEv)
                {
                  'id': 'f1',
                  'name': 'HP Petrol Bunk',
                  'type': 'fuel',
                  'lat': 17.43,
                  'lng': 78.37,
                  'distanceKm': 1.2,
                  'address': 'Madhapur Main Rd',
                  'fuelTypes': ['Petrol', 'CNG'],
                  'source': 'OpenStreetMap',
                }
              else
                {
                  'id': 'ev1',
                  'name': 'Ather Grid Station',
                  'type': 'ev',
                  'lat': 17.435,
                  'lng': 78.375,
                  'distanceKm': 0.6,
                  'address': 'Jubilee Hills',
                  'connectors': ['Type 2'],
                  'source': 'OpenStreetMap',
                }
            ],
          }),
          200,
        );
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );

      await tester.pumpWidget(
        MaterialApp(
          home: StationFinderScreen(
            stationServiceOverride: StationService(client),
            positionFetcherOverride: () async => _fakePosition(17.432, 78.372),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('HP Petrol Bunk'), findsWidgets);
      expect(find.text('Nearby Fuel Stations (1)'), findsOneWidget);

      await tester.tap(find.text('EV Charging'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Ather Grid Station'), findsWidgets);
      expect(find.text('Nearby EV Charging (1)'), findsOneWidget);
    });
  });

  group('3. Google Maps View Wrapper', () {
    testWidgets('WanderlyMapView builds cleanly with pins and fallback notice',
        (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: WanderlyMapView(
              centerLat: 15.2993,
              centerLng: 74.1240,
              zoom: 12,
              showFallbackNotice: true,
              pins: [
                WanderlyMapPin(
                  id: 'p1',
                  lat: 15.2993,
                  lng: 74.1240,
                  label: '1',
                  title: 'Panaji Heritage Walk',
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      expect(
        find.textContaining('Add MAPS_API_KEY in android/local.properties'),
        findsOneWidget,
      );
    });
  });

  group('4. Itinerary PDF Download', () {
    test('generates valid fresh PDF bytes reflecting updated itinerary versions',
        () async {
      final trip = TripModel(
        id: 'trip-1',
        name: 'Goa Coastal Escape',
        destination: 'Goa, India',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-12',
        expectedMembers: 3,
        budgetPerPerson: 12000,
        status: 'Planning',
        itineraryMeta: const ItineraryMetaModel(
          status: 'Group Personalized',
          version: 1,
          budgetBreakdown: BudgetBreakdownModel(
            accommodation: 4000,
            food: 2500,
            transport: 1500,
            activities: 1200,
            miscellaneous: 500,
            total: 9700,
          ),
        ),
      );

      final v1Days = [
        const ItineraryDayModel(
          day: 1,
          date: '2027-03-10',
          title: 'North Goa Beaches',
          activities: [
            ActivityModel(
              id: 'a1',
              slot: 'Morning',
              title: 'Calangute Beach',
              location: 'North Goa',
              cost: 300,
              startTime: '09:00',
              endTime: '11:30',
            ),
          ],
        ),
      ];

      final v2Days = [
        const ItineraryDayModel(
          day: 1,
          date: '2027-03-10',
          title: 'Heritage & Forts',
          activities: [
            ActivityModel(
              id: 'a2',
              slot: 'Morning',
              title: 'Fort Aguada',
              location: 'Sinquerim, Goa',
              description: '17th-century Portuguese fort overlooking the Arabian Sea.',
              cost: 200,
              startTime: '09:00',
              endTime: '11:00',
            ),
            ActivityModel(
              id: 'a3',
              slot: 'Evening',
              title: 'Fontainhas Walk',
              location: 'Panaji, Goa',
              cost: 500,
              startTime: '16:30',
              endTime: '18:30',
            ),
          ],
        ),
      ];

      final pdfV1 = await ItineraryPdfService.buildItineraryPdf(
        trip: trip,
        days: v1Days,
        version: 1,
        useEmbeddedFontsFallbackOnly: true,
      );
      final pdfV2 = await ItineraryPdfService.buildItineraryPdf(
        trip: trip,
        days: v2Days,
        version: 2,
        useEmbeddedFontsFallbackOnly: true,
      );

      expect(pdfV1.length, greaterThan(500));
      expect(pdfV2.length, greaterThan(500));
      expect(String.fromCharCodes(pdfV1.take(5)), '%PDF-');
      expect(String.fromCharCodes(pdfV2.take(5)), '%PDF-');
      // Regenerated/updated itinerary must produce fresh PDF bytes (not reused stale output).
      expect(pdfV1, isNot(equals(pdfV2)));

      final fileName = ItineraryPdfService.buildFileName(trip, version: 2);
      expect(fileName, startsWith('goa-coastal-escape-v2-'));
      expect(fileName, endsWith('.pdf'));
    });
  });
}
