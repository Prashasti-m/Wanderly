import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:wanderly_mobile/core/utils/split_calculator.dart';
import 'package:wanderly_mobile/main.dart';
import 'package:wanderly_mobile/models/expense_model.dart';
import 'package:wanderly_mobile/models/trip_model.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/dashboard_provider.dart';
import 'package:wanderly_mobile/providers/trip_details_provider.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/expenses_tab.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/preferences_tab.dart';
import 'package:wanderly_mobile/screens/trip_details/tabs/voting_tab.dart';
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

Map<String, dynamic> _baseTrip({
  String status = 'Planning',
  bool ashaSubmitted = true,
  List<Map<String, dynamic>>? expenses,
  List<Map<String, dynamic>>? votingPlaces,
}) {
  return {
    'id': 't1',
    'createdBy': 'u1',
    'updatedAt': '2026-12-28T12:00:00.000Z',
    'name': 'Munnar Retreat',
    'startingLocation': 'Kochi',
    'destination': 'Munnar, Kerala',
    'startDate': '2027-04-10',
    'endDate': '2027-04-12',
    'expectedMembers': 3,
    'budgetPerPerson': 12000,
    'vibe': 'Nature',
    'interests': ['Photography'],
    'status': status,
    'members': [
      {
        'id': 'm1',
        'userId': 'u1',
        'name': 'Asha Rao',
        'email': 'asha@gmail.com',
        'role': 'Organizer',
        'avatarColor': '#087E83',
        'budget': ashaSubmitted ? 12000 : null,
        'vibe': ashaSubmitted ? 'Nature' : '',
        'interests': ashaSubmitted ? ['Photography', 'Hiking & Trails'] : [],
        'foodPreferences': ashaSubmitted ? ['Vegetarian'] : [],
        'accommodationPreferences': ashaSubmitted ? ['Homestay'] : [],
        'activityPreferences': ashaSubmitted ? ['Nature & Parks'] : [],
        'preferencesSubmitted': ashaSubmitted,
      },
      {
        'id': 'm2',
        'userId': 'u2',
        'name': 'Ravi Kiran',
        'email': 'ravi@gmail.com',
        'role': 'Member',
        'avatarColor': '#397FC5',
        'budget': 10000,
        'vibe': 'Relaxation',
        'interests': ['Street Food'],
        'foodPreferences': [],
        'accommodationPreferences': [],
        'activityPreferences': [],
        'preferencesSubmitted': true,
      },
    ],
    'groupPreferences': {
      'submittedCount': ashaSubmitted ? 2 : 1,
      'totalGroupBudget': ashaSubmitted ? 22000 : 10000,
    },
    'expenses': expenses ?? [],
    'votingPlaces': votingPlaces ?? [],
    'itinerary': [],
    'itineraryMeta': {
      'status': 'Preliminary',
      'version': 0,
      'approvedBy': [],
    },
  };
}

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  group('SplitCalculator', () {
    const asha = TripMember(
      id: 'u1',
      memberId: 'm1',
      name: 'Asha Rao',
      email: 'asha@gmail.com',
    );
    const ravi = TripMember(
      id: 'u2',
      memberId: 'm2',
      name: 'Ravi Kiran',
      email: 'ravi@gmail.com',
    );
    const meera = TripMember(
      id: 'u3',
      memberId: 'm3',
      name: 'Meera Nair',
      email: 'meera@gmail.com',
    );

    test('computes equal split and minimal settlement transfers', () {
      final result = SplitCalculator.calculate(
        [asha, ravi, meera],
        [
          const ExpenseModel(
            id: 'e1',
            title: 'Villa Stay',
            category: 'Accommodation',
            amount: 9000,
            paidById: 'm1',
            splitAmongIds: ['m1', 'm2', 'm3'],
          ),
          const ExpenseModel(
            id: 'e2',
            title: 'Dinner',
            category: 'Food & Dining',
            amount: 1200,
            paidById: 'm2',
            splitAmongIds: ['m1', 'm2'],
          ),
        ],
      );

      expect(result.totalSpent, 10200);
      final byId = {for (final b in result.memberBalances) b.member.memberId: b};
      expect(byId['m1']!.paid, 9000);
      expect(byId['m1']!.fairShare, 3600);
      expect(byId['m1']!.netBalance, 5400);
      expect(byId['m2']!.netBalance, -2400);
      expect(byId['m3']!.netBalance, -3000);

      expect(result.settlements.length, 2);
      expect(result.settlements[0].from.memberId, 'm3');
      expect(result.settlements[0].to.memberId, 'm1');
      expect(result.settlements[0].amount, 3000);
      expect(result.settlements[1].from.memberId, 'm2');
      expect(result.settlements[1].to.memberId, 'm1');
      expect(result.settlements[1].amount, 2400);
    });

    test('resolves legacy userId aliases and empty splits safely', () {
      final result = SplitCalculator.calculate(
        [asha, ravi],
        [
          const ExpenseModel(
            id: 'e1',
            title: 'Tea Estate Pass',
            category: 'Activities',
            amount: 1000,
            paidById: 'u1',
            splitAmongIds: [],
          ),
        ],
      );
      expect(result.totalSpent, 1000);
      expect(result.settlements.length, 1);
      expect(result.settlements.first.from.id, 'u2');
      expect(result.settlements.first.to.id, 'u1');
      expect(result.settlements.first.amount, 500);
    });
  });

  group('TripService & TripDetailsProvider Batch 1 API integration', () {
    test('saves preferences, manages expense CRUD, and adds/toggles voting places', () async {
      final vault = _TestVault()..token = 'valid.jwt';
      var serverTrip = _baseTrip();
      String? lastMethod;
      String? lastPath;
      Map<String, dynamic>? lastBody;

      final mockHttp = MockClient((req) async {
        lastMethod = req.method;
        lastPath = req.url.path;
        lastBody = req.body.isNotEmpty
            ? jsonDecode(req.body) as Map<String, dynamic>
            : null;

        if (req.url.path.endsWith('/trips/t1') && req.method == 'GET') {
          return http.Response(
            jsonEncode({'trip': serverTrip, 'invitations': []}),
            200,
          );
        }
        if (req.url.path.endsWith('/trips/t1/preferences') && req.method == 'PUT') {
          expect(lastBody?['expectedUpdatedAt'], '2026-12-28T12:00:00.000Z');
          final members = List<Map<String, dynamic>>.from(
            (serverTrip['members'] as List).map((e) => Map<String, dynamic>.from(e as Map)),
          );
          members[0]['budget'] = lastBody!['budget'];
          members[0]['vibe'] = lastBody!['vibe'];
          members[0]['interests'] = lastBody!['interests'];
          members[0]['foodPreferences'] = lastBody!['foodPreferences'];
          members[0]['accommodationPreferences'] = lastBody!['accommodationPreferences'];
          members[0]['activityPreferences'] = lastBody!['activityPreferences'];
          members[0]['preferencesSubmitted'] = true;
          serverTrip = {
            ...serverTrip,
            'members': members,
            'groupPreferences': {
              'submittedCount': 2,
              'totalGroupBudget': (lastBody!['budget'] as int) + 10000,
            },
          };
          return http.Response(
            jsonEncode({'trip': serverTrip, 'preferences': lastBody}),
            200,
          );
        }
        if (req.url.path.endsWith('/trips/t1/expenses') && req.method == 'POST') {
          final created = {
            'id': 'exp-1',
            ...lastBody!,
          };
          serverTrip = {
            ...serverTrip,
            'expenses': [created],
          };
          return http.Response(
            jsonEncode({'trip': serverTrip, 'expense': created}),
            201,
          );
        }
        if (req.url.path.endsWith('/trips/t1/expenses/exp-1') && req.method == 'PATCH') {
          final updated = {
            'id': 'exp-1',
            ...lastBody!,
          };
          serverTrip = {
            ...serverTrip,
            'expenses': [updated],
          };
          return http.Response(
            jsonEncode({'trip': serverTrip, 'expense': updated}),
            200,
          );
        }
        if (req.url.path.endsWith('/trips/t1/expenses/exp-1') && req.method == 'DELETE') {
          serverTrip = {
            ...serverTrip,
            'expenses': [],
          };
          return http.Response(jsonEncode({'trip': serverTrip}), 200);
        }
        if (req.url.path.endsWith('/trips/t1/voting-places') && req.method == 'POST') {
          final created = {
            'id': 'vote-1',
            'name': lastBody!['name'],
            'category': lastBody!['category'],
            'description': lastBody!['description'],
            'estimatedCost': lastBody!['estimatedCost'],
            'likes': 1,
            'dislikes': 0,
            'userVote': 'like',
          };
          serverTrip = {
            ...serverTrip,
            'votingPlaces': [created],
          };
          return http.Response(jsonEncode({'trip': serverTrip}), 201);
        }
        if (req.url.path.endsWith('/trips/t1/voting-places/vote-1/vote') &&
            req.method == 'POST') {
          final vote = lastBody!['vote'];
          serverTrip = {
            ...serverTrip,
            'votingPlaces': [
              {
                'id': 'vote-1',
                'name': 'Eravikulam Park',
                'category': 'Nature & Views',
                'description': 'Rolling tea hills',
                'estimatedCost': 500,
                'likes': vote == 'like' ? 1 : 0,
                'dislikes': vote == 'dislike' ? 1 : 0,
                'userVote': vote,
              }
            ],
          };
          return http.Response(jsonEncode({'trip': serverTrip}), 200);
        }
        return http.Response('{}', 404);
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

      // Preferences
      final prefsOk = await provider.savePreferences(
        budget: 18000,
        vibe: 'Nature, Photography',
        interests: ['Hiking & Trails'],
        foodPreferences: ['Vegetarian'],
        accommodationPreferences: ['Homestay'],
        activityPreferences: ['Sunrise & Sunset Spots'],
      );
      expect(prefsOk, isTrue);
      expect(provider.trip?.totalGroupBudget, 28000);
      expect(provider.trip?.members.first.budget, 18000);

      // Expense CRUD
      expect(
        await provider.addExpense(
          title: 'Homestay',
          category: 'Accommodation',
          amount: 4000,
          paidById: 'm1',
          splitAmongIds: ['m1', 'm2'],
          date: '2027-04-10',
        ),
        isTrue,
      );
      expect(lastMethod, 'POST');
      expect(provider.trip?.expenses.length, 1);

      expect(
        await provider.updateExpense(
          expenseId: 'exp-1',
          title: 'Homestay + Breakfast',
          category: 'Accommodation',
          amount: 4600,
          paidById: 'm1',
          splitAmongIds: ['m1', 'm2'],
          date: '2027-04-10',
        ),
        isTrue,
      );
      expect(lastMethod, 'PATCH');
      expect(provider.trip?.expenses.first.amount, 4600);

      expect(await provider.deleteExpense('exp-1'), isTrue);
      expect(lastMethod, 'DELETE');
      expect(provider.trip?.expenses, isEmpty);

      // Voting
      expect(
        await provider.addVotingPlace(
          name: 'Eravikulam Park',
          category: 'Nature & Views',
          description: 'Rolling tea hills',
          estimatedCost: 500,
        ),
        isTrue,
      );
      expect(provider.trip?.votingPlaces.first.likes, 1);
      expect(provider.trip?.votingPlaces.first.userVote, 'like');

      expect(
        await provider.voteOnPlace(placeId: 'vote-1', vote: null),
        isTrue,
      );
      expect(lastPath, endsWith('/trips/t1/voting-places/vote-1/vote'));
      expect(provider.trip?.votingPlaces.first.likes, 0);
      expect(provider.trip?.votingPlaces.first.userVote, isNull);
    });
  });

  group('Batch 1 Widget Flows', () {
    testWidgets('Preferences, Voting, and Expenses tabs work end-to-end', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final vault = _TestVault()..token = 'valid.jwt';
      var serverTrip = _baseTrip(
        expenses: [
          {
            'id': 'e1',
            'title': 'Cottage Stay',
            'category': 'Accommodation',
            'amount': 6000,
            'paidById': 'm1',
            'splitAmongIds': ['m1', 'm2'],
            'date': '2027-04-10',
          }
        ],
        votingPlaces: [
          {
            'id': 'v1',
            'name': 'Top Station Viewpoint',
            'category': 'Nature & Views',
            'description': 'Panoramic valley sunrise.',
            'estimatedCost': 300,
            'likes': 1,
            'dislikes': 0,
            'userVote': 'like',
          }
        ],
      );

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
            jsonEncode({'trip': serverTrip, 'invitations': []}),
            200,
          );
        }
        if (path.endsWith('/trips/t1/preferences') && req.method == 'PUT') {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          final members = List<Map<String, dynamic>>.from(
            (serverTrip['members'] as List).map((e) => Map<String, dynamic>.from(e as Map)),
          );
          members[0]['budget'] = body['budget'];
          members[0]['vibe'] = body['vibe'];
          members[0]['interests'] = body['interests'];
          members[0]['preferencesSubmitted'] = true;
          serverTrip = {
            ...serverTrip,
            'members': members,
            'groupPreferences': {
              'submittedCount': 2,
              'totalGroupBudget': (body['budget'] as int) + 10000,
            },
          };
          return http.Response(jsonEncode({'trip': serverTrip}), 200);
        }
        if (path.endsWith('/trips/t1/voting-places') && req.method == 'POST') {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          final list = List<Map<String, dynamic>>.from(
            (serverTrip['votingPlaces'] as List).map((e) => Map<String, dynamic>.from(e as Map)),
          );
          list.insert(0, {
            'id': 'v2',
            'name': body['name'],
            'category': body['category'],
            'description': body['description'],
            'estimatedCost': body['estimatedCost'],
            'likes': 1,
            'dislikes': 0,
            'userVote': 'like',
          });
          serverTrip = {...serverTrip, 'votingPlaces': list};
          return http.Response(jsonEncode({'trip': serverTrip}), 201);
        }
        if (path.endsWith('/trips/t1/voting-places/v1/vote') && req.method == 'POST') {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          final vote = body['vote'];
          final list = (serverTrip['votingPlaces'] as List).map((raw) {
            final item = Map<String, dynamic>.from(raw as Map);
            if (item['id'] == 'v1') {
              item['likes'] = vote == 'like' ? 1 : 0;
              item['dislikes'] = vote == 'dislike' ? 1 : 0;
              item['userVote'] = vote;
            }
            return item;
          }).toList();
          serverTrip = {...serverTrip, 'votingPlaces': list};
          return http.Response(jsonEncode({'trip': serverTrip}), 200);
        }
        if (path.endsWith('/trips/t1/expenses') && req.method == 'POST') {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          final list = List<Map<String, dynamic>>.from(
            (serverTrip['expenses'] as List).map((e) => Map<String, dynamic>.from(e as Map)),
          );
          list.insert(0, {'id': 'e2', ...body});
          serverTrip = {...serverTrip, 'expenses': list};
          return http.Response(jsonEncode({'trip': serverTrip}), 201);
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
        WanderlyApp(authProviderOverride: auth, dashboardProviderOverride: dashboard),
      );
      await tester.pumpAndSettle();

      // Open trip details
      final homeScrollable = find.descendant(
        of: find.byType(IndexedStack),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(find.text('Munnar Retreat'), 150, scrollable: homeScrollable);
      await tester.drag(homeScrollable, const Offset(0, -180));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Munnar Retreat').first);
      await tester.pumpAndSettle();

      // 1. Preferences Tab
      await tester.tap(find.text('Preferences'));
      await tester.pumpAndSettle();
      expect(find.byType(TripPreferencesTab), findsOneWidget);
      expect(find.text('Group Preferences'), findsOneWidget);
      expect(find.text('Edit My Preferences'), findsOneWidget);

      await tester.tap(find.text('Edit My Preferences'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, '15000');
      await tester.pumpAndSettle();
      final prefsSheetScrollState = tester.state<ScrollableState>(
        find.descendant(
          of: find.byType(DraggableScrollableSheet),
          matching: find.byType(Scrollable),
        ).first,
      );
      prefsSheetScrollState.position.jumpTo(
        prefsSheetScrollState.position.maxScrollExtent,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save Preferences'));
      await tester.pumpAndSettle();
      expect(find.text('Your individual preferences were saved!'), findsOneWidget);

      // 2. Voting Tab
      await tester.tap(find.text('Voting'));
      await tester.pumpAndSettle();
      expect(find.byType(TripVotingTab), findsOneWidget);
      expect(find.text('GROUP FAVORITE RIGHT NOW'), findsOneWidget);
      expect(find.text('Top Station Viewpoint'), findsAtLeastNWidgets(1));

      await tester.scrollUntilVisible(
        find.text('Suggest a Place'),
        120,
        scrollable: find.descendant(
          of: find.byType(TripVotingTab),
          matching: find.byType(Scrollable),
        ).first,
      );
      await tester.tap(find.text('Suggest a Place'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.widgetWithText(TextField, 'e.g. Sunset Cliffside Rooftop Bar'),
        'Mattupetty Dam',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'Why should the group check this out?'),
        'Great boating spot.',
      );
      await tester.tap(find.text('Add Suggestion'));
      await tester.pumpAndSettle();
      expect(find.text('Mattupetty Dam'), findsAtLeastNWidgets(1));

      // 3. Expenses Tab
      final expensesTab = find.descendant(
        of: find.byType(TabBar),
        matching: find.text('Expenses'),
      );
      await tester.ensureVisible(expensesTab);
      await tester.pumpAndSettle();
      await tester.tap(expensesTab);
      await tester.pumpAndSettle();
      expect(find.byType(TripExpensesTab), findsOneWidget);
      final expensesScroll = find.descendant(
        of: find.byType(TripExpensesTab),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(
        find.text('Who Owes Whom (Auto-Split)'),
        150,
        scrollable: expensesScroll,
      );
      expect(find.text('Who Owes Whom (Auto-Split)'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Spending by Category'),
        150,
        scrollable: expensesScroll,
      );
      expect(find.text('Spending by Category'), findsOneWidget);

      final expensesScrollState = tester.state<ScrollableState>(expensesScroll);
      expensesScrollState.position.jumpTo(0);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Add Expense'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.widgetWithText(TextField, 'e.g. Beachfront dinner at Anjuna'),
        'Tea Museum Tickets',
      );
      await tester.enterText(find.widgetWithText(TextField, '2400'), '800');
      await tester.pumpAndSettle();
      final expenseSheetScrollState = tester.state<ScrollableState>(
        find.descendant(
          of: find.byType(DraggableScrollableSheet),
          matching: find.byType(Scrollable),
        ).first,
      );
      expenseSheetScrollState.position.jumpTo(
        expenseSheetScrollState.position.maxScrollExtent,
      );
      await tester.pumpAndSettle();
      await tester.tap(
        find.descendant(
          of: find.byType(DraggableScrollableSheet),
          matching: find.text('Add Expense'),
        ).last,
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Tea Museum Tickets'),
        220,
        scrollable: expensesScroll,
      );
      expect(find.text('Tea Museum Tickets'), findsOneWidget);
    });

    testWidgets('Completed trip keeps Preferences, Voting, and Expenses read-only', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final vault = _TestVault()..token = 'valid.jwt';
      final completedTrip = _baseTrip(status: 'Completed');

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
          return http.Response(jsonEncode({'trips': [completedTrip]}), 200);
        }
        if (path.endsWith('/invitations')) {
          return http.Response(jsonEncode({'invitations': []}), 200);
        }
        if (path.endsWith('/trips/t1')) {
          return http.Response(
            jsonEncode({'trip': completedTrip, 'invitations': []}),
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
        WanderlyApp(authProviderOverride: auth, dashboardProviderOverride: dashboard),
      );
      await tester.pumpAndSettle();

      final homeScrollable = find.descendant(
        of: find.byType(IndexedStack),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(find.text('Munnar Retreat'), 150, scrollable: homeScrollable);
      await tester.drag(homeScrollable, const Offset(0, -180));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Munnar Retreat').first);
      await tester.pumpAndSettle();

      await tester.tap(find.text('Preferences'));
      await tester.pumpAndSettle();
      expect(find.text('Edit My Preferences'), findsNothing);
      expect(find.textContaining('locked in read-only mode'), findsOneWidget);

      await tester.tap(find.text('Voting'));
      await tester.pumpAndSettle();
      expect(find.text('Suggest a Place'), findsNothing);

      final expensesTab = find.descendant(
        of: find.byType(TabBar),
        matching: find.text('Expenses'),
      );
      await tester.ensureVisible(expensesTab);
      await tester.pumpAndSettle();
      await tester.tap(expensesTab);
      await tester.pumpAndSettle();
      expect(find.text('Add Expense'), findsNothing);
      expect(find.text('Read-only'), findsOneWidget);
    });
  });
}
