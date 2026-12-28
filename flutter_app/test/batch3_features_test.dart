import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:wanderly_mobile/core/utils/validators.dart';
import 'package:wanderly_mobile/models/itinerary_model.dart';
import 'package:wanderly_mobile/models/trip_model.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/models/weather_replan_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/dashboard_provider.dart';
import 'package:wanderly_mobile/providers/trip_details_provider.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/overview_tab.dart';
import 'package:wanderly_mobile/services/api_client.dart';
import 'package:wanderly_mobile/services/auth_service.dart';
import 'package:wanderly_mobile/services/itinerary_service.dart';
import 'package:wanderly_mobile/services/storage_service.dart';
import 'package:wanderly_mobile/services/trip_service.dart';
import 'package:wanderly_mobile/widgets/completed_trip_summary_view.dart';
import 'package:wanderly_mobile/widgets/duplicate_trip_sheet.dart';
import 'package:wanderly_mobile/widgets/edit_trip_sheet.dart';
import 'package:wanderly_mobile/widgets/itinerary_replan_sheet.dart';
import 'package:wanderly_mobile/widgets/weather_impact_sheet.dart';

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

http.Response _jsonResponse(Map<String, dynamic> body, int statusCode) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    statusCode,
    headers: const {'content-type': 'application/json; charset=utf-8'},
  );
}

Map<String, dynamic> _sampleTripJson({
  String status = 'Planning',
  String itineraryStatus = 'Group Personalized',
  bool archivedManually = false,
  String duplicatedFrom = '',
}) {
  return {
    'id': 't1',
    'createdBy': 'u1',
    'updatedAt': '2026-12-28T10:00:00.000Z',
    'name': 'Goa Coastal Escape',
    'description': 'Beach and heritage getaway',
    'startingLocation': 'Hyderabad',
    'destination': 'Goa, India',
    'startDate': '2027-03-10',
    'endDate': '2027-03-12',
    'expectedMembers': 4,
    'budgetPerPerson': 15000,
    'status': status,
    'archivedManually': archivedManually,
    'completedAt': status == 'Completed' ? '2027-03-13T08:00:00.000Z' : '',
    'duplicatedFrom': duplicatedFrom,
    'weatherSummary': 'Warm breeze · 24°C – 31°C',
    'weatherMeta': {
      'source': 'live_forecast',
      'label': 'Live Open-Meteo Forecast',
      'tempMinC': 24,
      'tempMaxC': 31,
      'rainProbabilityMax': 20,
    },
    'members': [
      {
        'id': 'm1',
        'userId': 'u1',
        'name': 'Asha Rao',
        'email': 'asha@gmail.com',
        'role': 'Organizer',
        'budget': 15000,
        'vibe': 'Relaxation',
        'interests': ['Beaches & Coast'],
        'preferencesSubmitted': true,
      },
      {
        'id': 'm2',
        'userId': 'u2',
        'name': 'Ravi Kiran',
        'email': 'ravi@gmail.com',
        'role': 'Member',
        'budget': 12000,
        'vibe': 'Adventure',
        'interests': ['Street Food'],
        'preferencesSubmitted': true,
      },
    ],
    'groupPreferences': {'submittedCount': 2, 'totalGroupBudget': 27000},
    'expenses': [
      {
        'id': 'e1',
        'title': 'Resort Deposit',
        'category': 'Stay',
        'amount': 6000,
        'paidById': 'm1',
        'splitAmongIds': ['m1', 'm2'],
        'date': '2027-03-10',
      },
    ],
    'votingPlaces': [
      {
        'id': 'v1',
        'name': 'Anjuna Market',
        'category': 'Shopping',
        'likes': 2,
        'dislikes': 0,
      },
    ],
    'packingList': [
      {
        'id': 'p1',
        'name': 'Sunscreen',
        'category': 'Personal Care',
        'packed': true,
      },
      {
        'id': 'p2',
        'name': 'Sunglasses',
        'category': 'Travel Essentials',
        'packed': false,
      },
    ],
    'transportationPlan': {
      'origin': 'Hyderabad',
      'destination': 'Goa, India',
      'firstLocation': 'Fort Aguada',
      'lastLocation': 'Baga Beach',
      'selectedOutboundOptionId': 'opt-train-1',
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
          'farePerPersonINR': 1150,
          'fareStatus': 'provider',
        },
      ],
      'returnOptions': [],
    },
    'itineraryMeta': {
      'status': itineraryStatus,
      'version': 1,
      'perPersonBudget': 15000,
      'totalBudget': 6000,
      'approvedBy': itineraryStatus == 'Finalized' ? ['u1', 'u2'] : ['u1'],
    },
    'itinerary': [
      {
        'day': 1,
        'date': '2027-03-10',
        'title': 'Day 1: North Goa',
        'activities': [
          {
            'id': 'a1',
            'slot': 'Morning',
            'title': 'Fort Aguada',
            'location': 'Candolim, Goa',
            'cost': 200,
            'startTime': '09:30',
            'endTime': '11:30',
            'visitDurationMinutes': 120,
          },
        ],
        'foodRecommendations': [
          {'name': 'Britto’s', 'cuisine': 'Goan Seafood'},
        ],
      },
    ],
  };
}

Map<String, dynamic> _sampleImpactJson() {
  return {
    'weatherAvailable': true,
    'weatherBasis': 'mixed_forecast_and_seasonal',
    'weatherBasisLabel': 'Live forecast + seasonal average',
    'weatherBasisNote': 'Dates beyond 16 days use 5-year historical seasonal averages.',
    'isHistoricalSeasonal': true,
    'summary': 'One outdoor stop has elevated rain risk.',
    'weather': {
      'weatherSummary': 'Scattered showers · 24°C – 30°C',
      'daily': [
        {
          'date': '2027-03-10',
          'condition': 'Moderate rain',
          'source': 'live_forecast',
        },
      ],
    },
    'impactCounts': {'high': 1, 'medium': 0, 'low': 0, 'noImpact': 0},
    'activities': [
      {
        'activityId': 'a1',
        'day': 1,
        'date': '2027-03-10',
        'slot': 'Morning',
        'title': 'Fort Aguada',
        'location': 'Candolim, Goa',
        'startTime': '09:30',
        'endTime': '11:30',
        'impactLevel': 'High',
        'weatherCondition': 'Heavy rain (80%)',
        'weatherSource': 'live_forecast',
        'weatherSourceLabel': 'Live Forecast',
        'explanation': 'Exposed fort ramparts are slippery during heavy rain.',
        'recommendedAction': 'Swap with an indoor museum or gallery.',
      },
    ],
  };
}

Map<String, dynamic> _sampleReplanJson() {
  return {
    'weatherAvailable': true,
    'weatherBasis': 'live_forecast',
    'weatherBasisLabel': 'Live Open-Meteo Forecast',
    'weatherBasisNote': 'Based on live forecasts.',
    'isHistoricalSeasonal': false,
    'summary': 'Found 1 weather-affected activity with a verified OSM alternative.',
    'weather': {'weatherSummary': 'Heavy rain expected on Day 1.'},
    'suggestions': [
      {
        'activityId': 'a1',
        'day': 1,
        'date': '2027-03-10',
        'slot': 'Morning',
        'suggestionToken': 'tok.sig',
        'weatherCondition': 'Heavy rain',
        'weatherSource': 'live_forecast',
        'weatherSourceLabel': 'Live Forecast',
        'reasonForChange': 'Exposed outdoor fort during rain.',
        'explanation': 'Indoor heritage museum stays dry and matches preferences.',
        'originalActivity': {
          'id': 'a1',
          'title': 'Fort Aguada',
          'location': 'Candolim, Goa',
          'cost': 200,
          'duration': '2h',
        },
        'suggestedAlternative': {
          'placeId': 'osm/node/99',
          'title': 'Goa State Museum',
          'location': 'Panaji, Goa',
          'description': 'Indoor museum covering Goan art and history.',
          'estimatedCostPerPersonINR': 100,
          'duration': '1h 30m',
          'sourceUrl': 'https://www.openstreetmap.org/node/99',
        },
      },
    ],
  };
}

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  group('Batch 3 Validators & Models', () {
    test('validates Gmail addresses identically to backend GMAIL_REGEX', () {
      expect(Validators.isValidGmailAddress('friend@gmail.com'), isTrue);
      expect(Validators.isValidGmailAddress('A.User+1@GMAIL.COM'), isTrue);
      expect(Validators.isValidGmailAddress('user@yahoo.com'), isFalse);
      expect(Validators.isValidGmailAddress('bad..email@gmail.com'), isFalse);
      expect(Validators.isValidGmailAddress(''), isFalse);
    });

    test('parses lifecycle fields and selected transport options', () {
      final completed = TripModel.fromJson(
        _sampleTripJson(status: 'Completed', archivedManually: true),
      );
      expect(completed.isCompleted, isTrue);
      expect(completed.archivedManually, isTrue);
      expect(completed.completedAt, isNotEmpty);
      expect(completed.transportationPlan.selectedOutbound?.operator, 'Indian Railways');

      final draftCopy = TripModel.fromJson(
        _sampleTripJson(status: 'Draft', duplicatedFrom: 'orig-123'),
      );
      expect(draftCopy.isDuplicatedDraft, isTrue);
    });
  });

  group('Batch 3 API Integration (Weather, Lifecycle, Invitations)', () {
    test('exercises weather impact, replan, apply, edit, archive, duplicate, delete, and invitations', () async {
      final vault = _TestVault()..token = 'valid.jwt';
      var serverTrip = _sampleTripJson();
      var serverInvites = <Map<String, dynamic>>[
        {
          'id': 'inv1',
          'email': 'failed@gmail.com',
          'status': 'Pending',
          'deliveryStatus': 'failed',
          'deliveryError': 'SMTP error',
          'expiresAt': '2027-04-01T00:00:00.000Z',
        },
      ];
      final calls = <String>[];

      final mockHttp = MockClient((req) async {
        calls.add('${req.method} ${req.url.path}');
        final body = req.body.isNotEmpty
            ? jsonDecode(req.body) as Map<String, dynamic>
            : <String, dynamic>{};

        if (req.url.path.endsWith('/trips/t1') && req.method == 'GET') {
          return _jsonResponse({'trip': serverTrip, 'invitations': serverInvites}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/itinerary/weather-impact')) {
          return _jsonResponse(_sampleImpactJson(), 200);
        }
        if (req.url.path.endsWith('/trips/t1/itinerary/replan')) {
          return _jsonResponse(_sampleReplanJson(), 200);
        }
        if (req.url.path.endsWith('/trips/t1/itinerary/replan/apply')) {
          expect((body['acceptedChanges'] as List).length, 1);
          return _jsonResponse({'trip': serverTrip, 'updatedCount': 1}, 200);
        }
        if (req.url.path.endsWith('/trips/t1') && req.method == 'PATCH') {
          serverTrip = {...serverTrip, 'name': body['name']};
          return _jsonResponse({
            'trip': serverTrip,
            'invitations': serverInvites,
            'itineraryAffectingChanged': false,
            'regenerated': false,
            'itineraryWarning': '',
          }, 200);
        }
        if (req.url.path.endsWith('/trips/t1/archive')) {
          serverTrip = {...serverTrip, 'status': 'Completed', 'archivedManually': true};
          return _jsonResponse({'trip': serverTrip, 'alreadyArchived': false}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/duplicate')) {
          final dup = {
            ..._sampleTripJson(status: 'Draft', duplicatedFrom: 't1'),
            'id': 't2',
            'name': body['name'],
          };
          return _jsonResponse({'trip': dup, 'sourceTripId': 't1'}, 201);
        }
        if (req.url.path.endsWith('/trips/t1/invitations') && req.method == 'POST') {
          final created = {
            'id': 'inv2',
            'email': body['email'],
            'status': 'Pending',
            'deliveryStatus': 'sent',
            'expiresAt': '2027-04-01T00:00:00.000Z',
          };
          serverInvites = [...serverInvites, created];
          return _jsonResponse({'invitation': created}, 201);
        }
        if (req.url.path.endsWith('/trips/t1/invitations/inv1/resend')) {
          final resent = {...serverInvites.first, 'deliveryStatus': 'sent', 'deliveryError': ''};
          serverInvites[0] = resent;
          return _jsonResponse({'invitation': resent}, 200);
        }
        if (req.url.path.endsWith('/trips/t1/invitations/inv2') && req.method == 'DELETE') {
          serverInvites = serverInvites.where((e) => e['id'] != 'inv2').toList();
          return _jsonResponse({'message': 'Pending invitation removed.'}, 200);
        }
        if (req.url.path.endsWith('/invitations/abc123') && req.method == 'GET') {
          return _jsonResponse({
            'invitation': {'status': 'Pending', 'email': 'friend@gmail.com'},
            'trip': {'id': 't1', 'name': 'Goa Coastal Escape', 'destination': 'Goa, India'},
          }, 200);
        }
        if (req.url.path.endsWith('/invitations/abc123/accept')) {
          return _jsonResponse({'tripId': 't1', 'preferencesSubmitted': false}, 200);
        }
        if (req.url.path.endsWith('/trips/t1') && req.method == 'DELETE') {
          return _jsonResponse({'message': 'Trip permanently deleted.', 'tripId': 't1'}, 200);
        }
        return _jsonResponse({}, 404);
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final tripService = TripService(client);
      final dashboard = DashboardProvider(tripService);
      final provider = TripDetailsProvider(
        tripService: tripService,
        itineraryService: ItineraryService(client),
        dashboardProvider: dashboard,
      );

      await provider.loadTrip('t1');

      // Weather impact & replan
      final impact = await provider.analyzeWeatherImpact();
      expect(impact.weatherAvailable, isTrue);
      expect(impact.impactCounts.high, 1);

      final replan = await provider.replanItinerary();
      expect(replan.suggestions.length, 1);

      final applied = await provider.applyItineraryReplan(replan.suggestions);
      expect(applied, 1);

      // Edit trip
      await provider.updateTripDetails(
        name: 'Goa Escape Updated',
        destination: 'Goa, India',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-12',
        expectedMembers: 4,
        budgetPerPerson: 15000,
        description: 'Updated notes',
      );
      expect(provider.trip?.name, 'Goa Escape Updated');

      // Invitations: invite, resend, remove
      final createdInv = await provider.inviteMember('newfriend@gmail.com');
      expect(createdInv.email, 'newfriend@gmail.com');
      expect(provider.invitations.length, 2);

      final resent = await provider.resendInvitation('inv1');
      expect(resent?.deliveryStatus, 'sent');

      expect(await provider.removeInvitation('inv2', email: 'newfriend@gmail.com'), isTrue);
      expect(provider.invitations.length, 1);

      // Token invite lookup & accept
      final tokenInfo = await tripService.getInvitationByToken('abc123');
      expect((tokenInfo['trip'] as Map)['id'], 't1');
      final accepted = await tripService.acceptInvitationByToken('abc123');
      expect(accepted['preferencesSubmitted'], isFalse);

      // Duplicate & Archive & Delete
      final dup = await provider.duplicateTrip(
        name: 'Goa 2028',
        startDate: '2028-03-10',
        endDate: '2028-03-12',
      );
      expect(dup.isDuplicatedDraft, isTrue);

      expect(await provider.archiveTrip(), isTrue);
      expect(provider.trip?.isCompleted, isTrue);

      expect(await provider.deleteTrip(), isTrue);
      expect(provider.trip, isNull);
      expect(calls, contains('DELETE /api/v1/trips/t1'));
    });
  });

  group('Batch 3 Widget Tests (412x915 phone viewport)', () {
    void usePhoneViewport(WidgetTester tester) {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
    }

    Future<Widget> wrapWithProviders({
      required Widget child,
      UserModel? user,
      MockClient? httpClient,
    }) async {
      final effectiveUser = user ??
          const UserModel(
            id: 'u1',
            name: 'Asha Rao',
            email: 'asha@gmail.com',
            isEmailVerified: true,
          );
      final vault = _TestVault()
        ..token = 'valid.jwt'
        ..cachedUser = effectiveUser;
      final client = ApiClient(
        storage: vault,
        httpClient: httpClient ??
            MockClient((req) async {
              if (req.url.path.endsWith('/auth/me')) {
                return _jsonResponse({'user': effectiveUser.toJson()}, 200);
              }
              return _jsonResponse({}, 200);
            }),
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      await auth.initializeSession();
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

    testWidgets('WeatherImpactSheet shows seasonal notice, counters, and proceed CTA', (tester) async {
      usePhoneViewport(tester);
      final trip = TripModel.fromJson(_sampleTripJson());
      var proceeded = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: WeatherImpactSheet(
              trip: trip,
              isFinalized: false,
              onAnalyze: () async => WeatherImpactResultModel.fromJson(_sampleImpactJson()),
              onProceedToReplan: () => proceeded = true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Weather-Based Activity Impact Analysis'), findsOneWidget);
      expect(find.text('HIGH'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('High Impact'),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('High Impact'), findsOneWidget);
      expect(find.text('Proceed to Replan Itinerary'), findsOneWidget);
      await tester.tap(find.text('Proceed to Replan Itinerary'));
      await tester.pump();
      expect(proceeded, isTrue);
    });

    testWidgets('ItineraryReplanSheet toggles selection and enables Accept Changes', (tester) async {
      usePhoneViewport(tester);
      final trip = TripModel.fromJson(_sampleTripJson());
      var appliedCount = 0;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ItineraryReplanSheet(
              trip: trip,
              onFetchSuggestions: () async =>
                  ItineraryReplanResultModel.fromJson(_sampleReplanJson()),
              onApply: (items) async {
                appliedCount = items.length;
                return items.length;
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('AI Weather Itinerary Replanner'), findsOneWidget);
      expect(find.text('Fort Aguada'), findsOneWidget);
      expect(find.text('Goa State Museum'), findsOneWidget);
      expect(find.text('1 of 1 change selected. Unaffected activities remain unchanged.'), findsOneWidget);

      await tester.tap(find.text('Accept Changes'));
      await tester.pumpAndSettle();
      expect(appliedCount, 1);
    });

    testWidgets('EditTripSheet enforces reopen checkbox on finalized itinerary edits', (tester) async {
      usePhoneViewport(tester);
      final finalized = TripModel.fromJson(
        _sampleTripJson(itineraryStatus: 'Finalized'),
      );
      var saveCalled = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: EditTripSheet(
              trip: finalized,
              onSave: ({
                required name,
                required destination,
                required startingLocation,
                required startDate,
                required endDate,
                required expectedMembers,
                required budgetPerPerson,
                required description,
                required reopenFinalized,
                required regenerate,
              }) async {
                saveCalled = true;
                expect(reopenFinalized, isTrue);
                return UpdateTripDetailsResult(trip: finalized);
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Change destination -> triggers reopen confirmation
      await tester.enterText(
        find.widgetWithText(TextField, 'Destination'),
        'Gokarna, India',
      );
      await tester.pumpAndSettle();

      final sheetList = find.byType(Scrollable).first;
      await tester.scrollUntilVisible(
        find.text('Reopen finalized itinerary'),
        150,
        scrollable: sheetList,
      );
      expect(find.text('Reopen finalized itinerary'), findsOneWidget);

      await tester.scrollUntilVisible(
        find.text('Save Changes'),
        150,
        scrollable: sheetList,
      );
      await tester.ensureVisible(find.text('Save Changes'));
      await tester.tap(find.text('Save Changes'));
      await tester.pumpAndSettle();
      expect(saveCalled, isFalse);

      await tester.scrollUntilVisible(
        find.text('Reopen finalized itinerary'),
        -150,
        scrollable: sheetList,
      );
      await tester.ensureVisible(find.text('Reopen finalized itinerary'));
      await tester.tap(find.text('Reopen finalized itinerary'));
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.text('Save Changes'),
        150,
        scrollable: sheetList,
      );
      await tester.ensureVisible(find.text('Save Changes'));
      await tester.tap(find.text('Save Changes'));
      await tester.pumpAndSettle();
      expect(saveCalled, isTrue);
    });

    testWidgets('DuplicateTripSheet submits valid copy name and dates', (tester) async {
      usePhoneViewport(tester);
      final trip = TripModel.fromJson(_sampleTripJson(status: 'Completed'));
      String? capturedName;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: DuplicateTripSheet(
              trip: trip,
              onConfirm: ({required name, required startDate, required endDate}) async {
                capturedName = name;
                return TripModel.fromJson(
                  _sampleTripJson(status: 'Draft', duplicatedFrom: 't1'),
                );
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Duplicate / Plan Again'), findsOneWidget);
      await tester.tap(find.text('Create Draft Trip'));
      await tester.pumpAndSettle();
      expect(capturedName, 'Goa Coastal Escape (Copy)');
    });

    testWidgets('CompletedTripSummaryView renders dossier sections without overflow', (tester) async {
      usePhoneViewport(tester);
      final completed = TripModel.fromJson(_sampleTripJson(status: 'Completed'));

      await tester.pumpWidget(
        MaterialApp(
          home: CompletedTripSummaryView(
            trip: completed,
            isOrganizer: true,
            onBack: () {},
            onDuplicate: () {},
            onDelete: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Completed Trip Briefing'), findsOneWidget);
      expect(find.text('Duplicate / Plan Again'), findsOneWidget);
      expect(find.text('Travel & Budget Summary'), findsOneWidget);
      expect(find.text('OUTBOUND'), findsOneWidget);
      expect(find.text('RETURN'), findsOneWidget);
      expect(find.text('FINANCES'), findsOneWidget);
    });

    testWidgets('TripOverviewTab displays organizer invitation management controls', (tester) async {
      usePhoneViewport(tester);
      final trip = TripModel.fromJson(_sampleTripJson());
      final invitations = [
        TripInvitationItemModel(
          id: 'inv1',
          email: 'failed@gmail.com',
          status: 'Pending',
          deliveryStatus: 'failed',
          deliveryError: 'Delivery failed',
          expiresAt: DateTime.now().toUtc().add(const Duration(days: 5)),
        ),
      ];

      await tester.pumpWidget(
        await wrapWithProviders(
          child: TripOverviewTab(
            trip: trip,
            invitations: invitations,
            onOpenItinerary: () {},
            onEditTrip: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.text('Invited Members'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      expect(find.text('Invite Friend'), findsOneWidget);
      expect(find.text('failed@gmail.com'), findsOneWidget);
      expect(find.byTooltip('Resend invitation to failed@gmail.com'), findsOneWidget);
      expect(find.byTooltip('Remove invitation to failed@gmail.com'), findsOneWidget);
    });
  });
}
