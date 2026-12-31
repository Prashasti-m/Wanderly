import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:wanderly_mobile/main.dart';
import 'package:wanderly_mobile/models/trip_model.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/dashboard_provider.dart';
import 'package:wanderly_mobile/providers/trip_details_provider.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/itinerary_tab.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/overview_tab.dart';
import 'package:wanderly_mobile/services/api_client.dart';
import 'package:wanderly_mobile/services/auth_service.dart';
import 'package:wanderly_mobile/services/itinerary_service.dart';
import 'package:wanderly_mobile/services/storage_service.dart';
import 'package:wanderly_mobile/services/trip_service.dart';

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
  Future<void> writeRememberedEmail(String? email) async => rememberedEmail = email;

  @override
  Future<void> writeToken(String t) async => token = t;
}

Map<String, dynamic> _sampleTripJson({
  bool withItinerary = false,
  String metaStatus = 'Preliminary',
  List<String> approvedBy = const [],
  List<Map<String, dynamic>>? versions,
}) {
  return {
    'id': 't1',
    'createdBy': 'u1',
    'name': 'Goa Coastal Escape',
    'description': 'Chill coastal beaches and Portuguese heritage walk.',
    'startingLocation': 'Hyderabad',
    'destination': 'Goa, India',
    'startDate': '2027-03-10',
    'endDate': '2027-03-12',
    'expectedMembers': 3,
    'budgetPerPerson': 15000,
    'vibe': 'Relaxation',
    'interests': ['Beaches & Coast', 'Street Food'],
    'status': 'Planning',
    'weatherSummary': 'Sunny coastal breeze (26°C - 32°C)',
    'weatherMeta': {
      'source': 'historical_seasonal_average',
      'label': 'Historical seasonal climate estimate',
      'attribution': 'Open-Meteo',
    },
    'members': [
      {
        'id': 'm1',
        'userId': 'u1',
        'name': 'Asha Rao',
        'email': 'asha@gmail.com',
        'role': 'Organizer',
        'avatarColor': '#087E83',
        'budget': 15000,
        'vibe': 'Relaxation',
        'interests': ['Beaches & Coast', 'Street Food'],
        'foodPreferences': ['Coastal Seafood'],
        'accommodationPreferences': ['Boutique Beach Stay'],
        'preferencesSubmitted': true,
      },
      {
        'id': 'm2',
        'userId': 'u2',
        'name': 'Ravi Kiran',
        'email': 'ravi@gmail.com',
        'role': 'Member',
        'avatarColor': '#397FC5',
        'budget': null,
        'vibe': '',
        'interests': [],
        'preferencesSubmitted': false,
      },
    ],
    'groupPreferences': {'submittedCount': 1, 'totalGroupBudget': 15000},
    'itineraryMeta': {
      'status': metaStatus,
      'version': withItinerary ? 1 : 0,
      'preferenceMemberCount': 1,
      'groupSize': 2,
      'perPersonBudget': withItinerary ? 4800 : 0,
      'totalBudget': withItinerary ? 9600 : 0,
      'budgetBreakdown': withItinerary
          ? {
              'accommodation': 2500,
              'food': 1100,
              'transport': 500,
              'activities': 400,
              'miscellaneous': 300,
              'total': 4800,
            }
          : {},
      'modifiedAt': withItinerary ? '2026-12-20T10:00:00.000Z' : null,
      'voteCount': 0,
      'approvedBy': approvedBy,
      'priceBasis': 'Estimated only; prices are not live.',
    },
    'itineraryVersions': versions ?? [],
    'itinerary': withItinerary
        ? [
            {
              'day': 1,
              'date': '2027-03-10',
              'title': 'North Goa Coastline',
              'aiNote': 'Relaxed arrival day along coastal viewpoints.',
              'paceNote': 'Light coastal pacing.',
              'budgetBreakdown': {
                'accommodation': 1250,
                'food': 550,
                'transport': 250,
                'activities': 200,
                'miscellaneous': 150,
                'total': 2400,
              },
              'mealBreaks': [
                {'meal': 'Lunch', 'timeWindow': '1:00 PM - 2:00 PM', 'note': 'Coastal cafe'}
              ],
              'foodRecommendations': [
                {
                  'name': 'Curlies Beach Shack',
                  'location': 'Anjuna',
                  'cuisine': 'Goan',
                  'mealType': 'Lunch',
                }
              ],
              'activities': <Map<String, dynamic>>[
                {
                  'id': 'a1',
                  'slot': 'Morning',
                  'title': 'Fort Aguada Overlook',
                  'location': 'Candolim, Goa',
                  'address': 'Aguada Fort Rd, Candolim',
                  'description': 'Historic 17th-century Portuguese sea fort.',
                  'startTime': '09:30 AM',
                  'endTime': '11:00 AM',
                  'openingHours': '09:30 AM - 06:00 PM',
                  'cost': 200,
                  'priceStatus': 'estimated',
                  'duration': '1h 30m',
                  'visitDurationMinutes': 90,
                  'travelTimeMinutes': 0,
                  'travelDistanceKm': 0,
                  'aiRecommended': true,
                },
                {
                  'id': 'a2',
                  'slot': 'Evening',
                  'title': 'Chapora Cliff Sunset',
                  'location': 'Vagator, Goa',
                  'description': 'Scenic bay sunset point.',
                  'startTime': '05:15 PM',
                  'endTime': '06:30 PM',
                  'openingHours': '',
                  'cost': 0,
                  'priceStatus': 'unavailable',
                  'duration': '1h 15m',
                  'visitDurationMinutes': 75,
                  'travelTimeMinutes': 25,
                  'travelDistanceKm': 11.2,
                  'travelEstimateSource': 'osrm',
                  'travelFrom': 'Fort Aguada Overlook',
                  'aiRecommended': false,
                },
              ],
            }
          ]
        : [],
  };
}

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  group('Phase 2 models, ItineraryService & TripDetailsProvider', () {
    test('builds exact expectedReview snapshot matching backend verifyReviewSnapshot', () {
      final trip = TripModel.fromJson(_sampleTripJson(withItinerary: true));
      final vault = _TestVault();
      final client = ApiClient(
        storage: vault,
        httpClient: MockClient((_) async => http.Response('{}', 200)),
        baseUrl: 'http://test.local/api/v1',
      );
      final service = ItineraryService(client);
      final review = service.buildExpectedReview(trip);

      expect(review['version'], 1);
      expect(review['status'], 'Preliminary');
      expect(review['modifiedAt'], '2026-12-20T10:00:00.000Z');
      final members = review['members'] as List<dynamic>;
      expect(members.length, 2);
      expect(members[0]['memberId'], 'u1');
      expect(members[0]['submitted'], true);
      expect(members[0]['budget'], 15000);
      expect(members[1]['memberId'], 'u2');
      expect(members[1]['submitted'], false);
      expect(members[1]['budget'], isNull);

      final secondAct = trip.itinerary.first.activities[1];
      expect(secondAct.displayOpeningHours, 'Hours not verified');
      expect(secondAct.priceStatus, 'unavailable');
    });

    test('generateItinerary prevents duplicate concurrent calls and handles addActivity / approve / reopen', () async {
      final vault = _TestVault()..token = 'valid.jwt';
      int generateCount = 0;
      var currentTrip = _sampleTripJson(withItinerary: false);

      final mockHttp = MockClient((req) async {
        final path = req.url.path;
        if (path.endsWith('/trips/t1') && req.method == 'GET') {
          return http.Response(jsonEncode({'trip': currentTrip, 'invitations': []}), 200);
        }
        if (path.endsWith('/trips/t1/itinerary/generate')) {
          generateCount += 1;
          await Future<void>.delayed(const Duration(milliseconds: 20));
          currentTrip = _sampleTripJson(withItinerary: true, metaStatus: 'Group Personalized');
          return http.Response(
            jsonEncode({
              'trip': currentTrip,
              'summary': 'Generated 1 verified day for Goa, India.',
            }),
            200,
          );
        }
        if (path.endsWith('/trips/t1/itinerary/activities')) {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          if ((body['cost'] as num) > 20000) {
            return http.Response(
              jsonEncode({'message': 'Adding this activity exceeds per-person budget.'}),
              422,
            );
          }
          final updated = _sampleTripJson(withItinerary: true, metaStatus: 'Group Personalized');
          final day1 = (updated['itinerary'] as List).first as Map<String, dynamic>;
          (day1['activities'] as List).add({
            'id': 'a3',
            'slot': body['slot'],
            'title': body['title'],
            'location': body['location'],
            'cost': body['cost'],
            'priceStatus': 'estimated',
          });
          currentTrip = updated;
          return http.Response(jsonEncode({'trip': currentTrip}), 200);
        }
        if (path.endsWith('/trips/t1/itinerary/approve')) {
          currentTrip = _sampleTripJson(
            withItinerary: true,
            metaStatus: 'Finalized',
            approvedBy: ['u1'],
          );
          return http.Response(jsonEncode({'trip': currentTrip}), 200);
        }
        if (path.endsWith('/trips/t1/itinerary/reopen')) {
          currentTrip = _sampleTripJson(withItinerary: true, metaStatus: 'Group Personalized');
          return http.Response(jsonEncode({'trip': currentTrip}), 200);
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final provider = TripDetailsProvider(
        tripService: TripService(client),
        itineraryService: ItineraryService(client),
      );

      await provider.loadTrip('t1');
      expect(provider.trip?.itinerary, isEmpty);

      // Simultaneous taps should trigger only a single backend generation call.
      final f1 = provider.generateItinerary();
      final f2 = provider.generateItinerary();
      final results = await Future.wait([f1, f2]);
      expect(results, [true, false]);
      expect(generateCount, 1);
      expect(provider.trip?.itinerary.length, 1);

      final tooExpensive = await provider.addActivity(
        day: 1,
        slot: 'Afternoon',
        title: 'Charter Yacht',
        location: 'Mandovi',
        cost: 30000,
      );
      expect(tooExpensive, isFalse);
      expect(provider.actionError, contains('exceeds'));

      final added = await provider.addActivity(
        day: 1,
        slot: 'Afternoon',
        title: 'Fontainhas Walk',
        location: 'Panjim',
        cost: 350,
      );
      expect(added, isTrue);
      expect(provider.trip?.itinerary.first.activities.length, 3);

      expect(await provider.approveItinerary(), isTrue);
      expect(provider.trip?.itineraryMeta.isFinalized, isTrue);

      expect(await provider.reopenItinerary(), isTrue);
      expect(provider.trip?.itineraryMeta.isFinalized, isFalse);
    });

    test('expired JWT during Trip Details load clears auth state via onUnauthorized', () async {
      final vault = _TestVault()..token = 'expired.jwt';
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/me')) {
          return http.Response(
            jsonEncode({
              'user': {
                'id': 'u1',
                'name': 'Asha Rao',
                'email': 'asha@gmail.com',
                'isEmailVerified': true,
              },
            }),
            200,
          );
        }
        if (req.url.path.endsWith('/trips/t1')) {
          return http.Response(jsonEncode({'message': 'Invalid or expired authentication token.'}), 401);
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      client.onUnauthorized = auth.handleUnauthorized;

      await auth.initializeSession();
      expect(auth.isAuthenticated, isTrue);

      final provider = TripDetailsProvider(
        tripService: TripService(client),
        itineraryService: ItineraryService(client),
      );
      await provider.loadTrip('t1');
      await Future<void>.delayed(Duration.zero);

      expect(provider.errorMessage, contains('Invalid or expired'));
      expect(auth.isAuthenticated, isFalse);
      expect(await vault.readToken(), isNull);
    });
  });

  group('Phase 2 Trip Details screen navigation & interactive flow', () {
    testWidgets('taps Dashboard TripCard -> renders Overview -> switches to Itinerary -> generates, expands/collapses, adds activity', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final vault = _TestVault()..token = 'valid.jwt';
      var serverTrip = _sampleTripJson(withItinerary: false);

      final mockHttp = MockClient((req) async {
        final path = req.url.path;
        if (path.endsWith('/auth/me')) {
          return http.Response(
            jsonEncode({
              'user': {
                'id': 'u1',
                'name': 'Asha Rao',
                'email': 'asha@gmail.com',
                'isEmailVerified': true,
              },
            }),
            200,
          );
        }
        if (path.endsWith('/trips')) {
          return http.Response(jsonEncode({'trips': [serverTrip]}), 200);
        }
        if (path.endsWith('/invitations')) {
          return http.Response(jsonEncode({'invitations': []}), 200);
        }
        if (path.endsWith('/trips/t1') && req.method == 'GET') {
          return http.Response(
            jsonEncode({
              'trip': serverTrip,
              'invitations': [
                {
                  'id': 'inv9',
                  'email': 'meera@gmail.com',
                  'status': 'Pending',
                  'deliveryStatus': 'sent',
                }
              ],
            }),
            200,
          );
        }
        if (path.endsWith('/trips/t1/itinerary/generate')) {
          serverTrip = _sampleTripJson(
            withItinerary: true,
            metaStatus: 'Group Personalized',
            versions: [
              {
                'version': 1,
                'status': 'Preliminary',
                'perPersonBudget': 4200,
                'totalBudget': 8400,
                'budgetBreakdown': {'total': 4200},
                'days': [],
              }
            ],
          );
          return http.Response(
            jsonEncode({'trip': serverTrip, 'summary': 'Itinerary ready for Goa!'}),
            200,
          );
        }
        if (path.endsWith('/trips/t1/itinerary/activities')) {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          final updated = _sampleTripJson(withItinerary: true, metaStatus: 'Group Personalized');
          final day1 = (updated['itinerary'] as List).first as Map<String, dynamic>;
          (day1['activities'] as List).add({
            'id': 'a99',
            'slot': body['slot'],
            'title': body['title'],
            'location': body['location'],
            'cost': body['cost'],
            'priceStatus': 'estimated',
          });
          serverTrip = updated;
          return http.Response(jsonEncode({'trip': serverTrip}), 200);
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final dashboard = DashboardProvider(TripService(client));

      await auth.initializeSession();
      await tester.pumpWidget(
        WanderlyApp(authProviderOverride: auth, dashboardProviderOverride: dashboard),
      );
      await tester.pumpAndSettle();

      final homeScrollable = find.descendant(
        of: find.byType(IndexedStack),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(
        find.text('Goa Coastal Escape'),
        150,
        scrollable: homeScrollable,
      );
      await tester.drag(homeScrollable, const Offset(0, -180));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Goa Coastal Escape').first);
      await tester.pumpAndSettle();

      // Overview tab checks (scroll down inside Overview ListView)
      expect(find.text('Overview'), findsOneWidget);
      expect(find.text('Itinerary'), findsOneWidget);
      expect(find.text('Preferences'), findsOneWidget);
      expect(find.text('Expenses'), findsOneWidget);
      expect(find.text('Transport'), findsOneWidget);
      expect(find.text('Destination Snapshot'), findsOneWidget);

      final overviewScroll = find.descendant(
        of: find.byType(TripOverviewTab),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(find.text('Travel Crew'), 180, scrollable: overviewScroll);
      expect(find.text('Travel Crew'), findsOneWidget);
      expect(find.text('Organizer'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('meera@gmail.com'), 180, scrollable: overviewScroll);
      expect(find.text('meera@gmail.com'), findsOneWidget);

      // Switch to Itinerary tab
      await tester.tap(find.text('Itinerary'));
      await tester.pumpAndSettle();

      final itineraryScroll = find.descendant(
        of: find.byType(TripItineraryTab),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(find.text('Generate AI Itinerary'), 180, scrollable: itineraryScroll);
      await tester.tap(find.text('Generate AI Itinerary'));
      await tester.pumpAndSettle();
      expect(find.text('1 of 2 members have submitted preferences for Goa, India.'), findsOneWidget);
      await tester.tap(find.text('Generate Now'));
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('North Goa Coastline'), 180, scrollable: itineraryScroll);
      expect(find.text('North Goa Coastline'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Fort Aguada Overlook'), 180, scrollable: itineraryScroll);
      expect(find.text('Fort Aguada Overlook'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Price unavailable'), 180, scrollable: itineraryScroll);
      expect(find.text('Price unavailable'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Hours not verified'), 180, scrollable: itineraryScroll);
      expect(find.text('Hours not verified'), findsOneWidget);

      // Collapse Day 1 then re-expand it
      await tester.scrollUntilVisible(find.text('North Goa Coastline'), -180, scrollable: itineraryScroll);
      await Scrollable.ensureVisible(
        tester.element(find.text('North Goa Coastline')),
        alignment: 0.4,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('North Goa Coastline'));
      await tester.pumpAndSettle();
      expect(find.text('Fort Aguada Overlook'), findsNothing);
      await tester.tap(find.text('North Goa Coastline'));
      await tester.pumpAndSettle();
      expect(find.text('Fort Aguada Overlook'), findsOneWidget);

      // Add custom activity
      await tester.scrollUntilVisible(find.text('Add Activity'), -180, scrollable: itineraryScroll);
      await tester.tap(find.text('Add Activity'));
      await tester.pumpAndSettle();
      await tester.enterText(find.widgetWithText(TextFormField, 'Activity Title *'), 'Panjim Spice Market');
      await tester.enterText(find.widgetWithText(TextFormField, 'Location'), 'Panjim, Goa');
      await tester.scrollUntilVisible(find.text('Save Activity'), 150, scrollable: find.byType(Scrollable).last);
      await tester.tap(find.text('Save Activity'));
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('Panjim Spice Market'), 200, scrollable: itineraryScroll);
      expect(find.text('Panjim Spice Market'), findsOneWidget);
    });
  });
}
