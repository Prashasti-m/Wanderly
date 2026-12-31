import 'dart:convert';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:wanderly_mobile/core/utils/formatters.dart';
import 'package:wanderly_mobile/core/utils/validators.dart';
import 'package:wanderly_mobile/main.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/dashboard_provider.dart';
import 'package:wanderly_mobile/services/api_client.dart';
import 'package:wanderly_mobile/services/auth_service.dart';
import 'package:wanderly_mobile/services/storage_service.dart';
import 'package:wanderly_mobile/services/trip_service.dart';

class InMemoryVault implements TokenVault {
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

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  group('Validators & Formatters', () {
    test('accepts Gmail, VNRVJIET, and custom domains while rejecting invalid emails', () {
      expect(Validators.isValidEmail('traveler@gmail.com'), isTrue);
      expect(Validators.isValidEmail('22071A0501@vnrvjiet.in'), isTrue);
      expect(Validators.isValidEmail('ops@wanderly-trips.co.uk'), isTrue);
      expect(Validators.isValidEmail('bad-email'), isFalse);
      expect(Validators.isValidEmail('missing@domain'), isFalse);
      expect(Validators.isValidEmail('two..dots@gmail.com'), isFalse);
    });

    test('enforces strong signup passwords but keeps login permissive for legacy passwords', () {
      expect(Validators.validateStrongPassword('abc12!'), isNotNull);
      expect(Validators.validateStrongPassword('lowercase1!'), isNotNull);
      expect(Validators.validateStrongPassword('NoNumber!'), isNotNull);
      expect(Validators.validateStrongPassword('NoSpecial1'), isNotNull);
      expect(Validators.validateStrongPassword('Strong@Pass1'), isNull);

      expect(Validators.validateLoginPassword('old123'), isNull);
      expect(Validators.validateLoginPassword(''), isNotNull);
    });

    test('formats INR currency and trip date ranges cleanly', () {
      expect(AppFormatters.formatCurrency(15000), contains('15,000'));
      expect(AppFormatters.formatDateRange('2027-05-14', '2027-05-20'), 'May 14 – May 20, 2027');
      expect(AppFormatters.getTripDurationDays('2027-05-14', '2027-05-16'), 3);
      expect(AppFormatters.getInitials('Asha Rao'), 'AR');
    });
  });

  group('AuthProvider & DashboardProvider backend integration', () {
    test('login stores JWT securely, persists email, and loads trips & invitations', () async {
      final vault = InMemoryVault();
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/login')) {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          expect(body['email'], 'asha@gmail.com');
          return http.Response(
            jsonEncode({
              'token': 'jwt.token.value',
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
        if (req.url.path.endsWith('/trips')) {
          expect(req.headers['Authorization'], 'Bearer jwt.token.value');
          return http.Response(
            jsonEncode({
              'trips': [
                {
                  'id': 't1',
                  'name': 'Coorg Mist',
                  'destination': 'Coorg, Karnataka',
                  'startDate': '2027-01-10',
                  'endDate': '2027-01-14',
                  'expectedMembers': 4,
                  'budgetPerPerson': 12000,
                  'status': 'Planning',
                  'members': [
                    {'id': 'u1', 'name': 'Asha Rao', 'email': 'asha@gmail.com', 'budget': 12000, 'preferencesSubmitted': true}
                  ],
                  'groupPreferences': {'submittedCount': 1, 'totalGroupBudget': 12000},
                }
              ],
            }),
            200,
          );
        }
        if (req.url.path.endsWith('/invitations')) {
          return http.Response(
            jsonEncode({
              'invitations': [
                {
                  'id': 'inv1',
                  'tripId': 't2',
                  'tripName': 'Goa Getaway',
                  'destination': 'Goa',
                  'startDate': '2027-02-05',
                  'endDate': '2027-02-09',
                  'invitedBy': 'Ravi',
                  'membersCount': 3,
                  'email': 'asha@gmail.com',
                  'status': 'Pending',
                }
              ],
            }),
            200,
          );
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final dashboard = DashboardProvider(TripService(client));

      await auth.login(email: 'asha@gmail.com', password: 'Strong@Password1', rememberMe: true);
      expect(auth.isAuthenticated, isTrue);
      expect(await vault.readToken(), 'jwt.token.value');
      expect(await vault.readRememberedEmail(), 'asha@gmail.com');

      await dashboard.loadDashboard();
      expect(dashboard.trips.length, 1);
      expect(dashboard.trips.first.name, 'Coorg Mist');
      expect(dashboard.invitations.length, 1);
      expect(dashboard.invitations.first.tripName, 'Goa Getaway');
      expect(dashboard.combinedGroupBudgetINR, 12000);
    });

    test('registration signs user in immediately and queues verification banner', () async {
      final vault = InMemoryVault();
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/register')) {
          return http.Response(
            jsonEncode({
              'token': 'signup.jwt.token',
              'verificationEmailSent': true,
              'message': 'Your account is ready! Please verify your email to secure your account.',
              'user': {
                'id': 'u2',
                'name': 'Student User',
                'email': '22071a0501@vnrvjiet.in',
                'isEmailVerified': false,
              },
            }),
            201,
          );
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final auth = AuthProvider(authService: AuthService(client), storage: vault);

      await auth.register(
        name: 'Student User',
        email: '22071a0501@vnrvjiet.in',
        password: 'Strong@Password1',
        confirmPassword: 'Strong@Password1',
      );
      expect(auth.isAuthenticated, isTrue);
      expect(auth.user?.isEmailVerified, isFalse);
      expect(auth.pendingBannerMessage, contains('Please verify your email'));
    });

    test('expired JWT during session restore clears token and prompts login', () async {
      final vault = InMemoryVault()..token = 'expired.jwt';
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/me')) {
          return http.Response(jsonEncode({'message': 'Invalid or expired authentication token.'}), 401);
        }
        return http.Response('{}', 404);
      });

      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final auth = AuthProvider(authService: AuthService(client), storage: vault);

      await auth.initializeSession();
      expect(auth.isAuthenticated, isFalse);
      expect(await vault.readToken(), isNull);
      expect(auth.sessionExpiredMessage, isNotNull);
    });
  });

  group('WanderlyApp widget flow', () {
    testWidgets('shows Splash then routes unauthenticated user to Login and toggles to Sign Up', (tester) async {
      final vault = InMemoryVault();
      final mockHttp = MockClient((_) async => http.Response('{}', 401));
      final client = ApiClient(storage: vault, httpClient: mockHttp, baseUrl: 'http://test.local/api/v1');
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final dashboard = DashboardProvider(TripService(client));

      await tester.pumpWidget(
        WanderlyApp(authProviderOverride: auth, dashboardProviderOverride: dashboard),
      );
      expect(find.text('WANDERLY'), findsOneWidget);
      expect(find.text('Checking your session...'), findsOneWidget);

      await auth.initializeSession();
      await tester.pumpAndSettle();

      expect(find.text('Welcome back'), findsOneWidget);
      expect(find.text('Log In'), findsOneWidget);

      await tester.ensureVisible(find.text('Create an account'));
      await tester.tap(find.text('Create an account'));
      await tester.pumpAndSettle();

      expect(find.text('Create your Wanderly account'), findsOneWidget);
      expect(find.text('At least 8 characters'), findsOneWidget);
    });

    testWidgets('renders authenticated Dashboard with live trips and invitations', (tester) async {
      final vault = InMemoryVault()..token = 'valid.jwt';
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
        if (req.url.path.endsWith('/trips')) {
          return http.Response(
            jsonEncode({
              'trips': [
                {
                  'id': 't1',
                  'name': 'Goa Beach Crew',
                  'destination': 'Goa, India',
                  'startDate': '2027-03-10',
                  'endDate': '2027-03-14',
                  'expectedMembers': 3,
                  'budgetPerPerson': 14000,
                  'status': 'Planning',
                  'members': [],
                  'groupPreferences': {'submittedCount': 1, 'totalGroupBudget': 14000},
                }
              ],
            }),
            200,
          );
        }
        if (req.url.path.endsWith('/invitations')) {
          return http.Response(jsonEncode({'invitations': []}), 200);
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

      expect(find.text('Welcome back, Asha Rao!'), findsOneWidget);
      expect(find.text('Create New Trip'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Goa Beach Crew'),
        150,
        scrollable: find.descendant(
          of: find.byType(IndexedStack),
          matching: find.byType(Scrollable),
        ).first,
      );
      expect(find.text('Goa Beach Crew'), findsAtLeastNWidgets(1));

      await tester.tap(find.text('Profile'));
      await tester.pumpAndSettle();
      expect(find.text('Email Verified'), findsOneWidget);
      await tester.ensureVisible(find.text('Change Password'));
      await tester.pumpAndSettle();
      expect(find.text('Change Password'), findsOneWidget);

      await tester.ensureVisible(find.text('Log Out'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Log Out'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Log Out').last);
      await tester.pumpAndSettle();
      expect(await vault.readToken(), isNull);
      expect(find.text('Welcome back'), findsOneWidget);
    });
  });
}
