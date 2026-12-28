import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:wanderly_mobile/core/utils/deep_link_parser.dart';
import 'package:wanderly_mobile/data/popular_destinations.dart';
import 'package:wanderly_mobile/models/user_model.dart';
import 'package:wanderly_mobile/providers/auth_provider.dart';
import 'package:wanderly_mobile/providers/dashboard_provider.dart';
import 'package:wanderly_mobile/screens/auth/login_screen.dart';
import 'package:wanderly_mobile/screens/auth/reset_password_screen.dart';
import 'package:wanderly_mobile/screens/auth/verify_email_screen.dart';
import 'package:wanderly_mobile/screens/explore/explore_screen.dart';
import 'package:wanderly_mobile/screens/invitations/invitation_accept_screen.dart';
import 'package:wanderly_mobile/services/api_client.dart';
import 'package:wanderly_mobile/services/auth_service.dart';
import 'package:wanderly_mobile/services/google_auth_client.dart';
import 'package:wanderly_mobile/services/storage_service.dart';
import 'package:wanderly_mobile/services/trip_service.dart';
import 'package:wanderly_mobile/widgets/link_google_sheet.dart';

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

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  group('Batch 4 DeepLinkParser', () {
    test('parses custom scheme and http/https deep links accurately', () {
      expect(
        DeepLinkParser.parseToAppRoute(
          Uri.parse('wanderly://reset-password/tok_abc123'),
        ),
        '/reset-password/tok_abc123',
      );
      expect(
        DeepLinkParser.parseToAppRoute(
          Uri.parse('wanderly://reset-password?token=tok_q1'),
        ),
        '/reset-password/tok_q1',
      );
      expect(
        DeepLinkParser.parseToAppRoute(
          Uri.parse('https://localhost:5173/verify-email/ver_999'),
        ),
        '/verify-email/ver_999',
      );
      expect(
        DeepLinkParser.parseToAppRoute(
          Uri.parse('http://localhost/invitations/inv_token_42'),
        ),
        '/invitations/inv_token_42',
      );
      expect(
        DeepLinkParser.parseToAppRoute(Uri.parse('https://example.com/unknown')),
        isNull,
      );
      expect(
        DeepLinkParser.parseToAppRoute(Uri.parse('wanderly://invitations')),
        isNull,
      );
    });
  });

  group('Batch 4 Google Sign-In & Auth Deep-Link APIs', () {
    test('logs in with Google ID token, stores JWT, and links password account', () async {
      final vault = _TestVault();
      String? capturedAuthHeader;
      String? capturedLinkPassword;

      final mockHttp = MockClient((req) async {
        final body = req.body.isNotEmpty
            ? jsonDecode(req.body) as Map<String, dynamic>
            : <String, dynamic>{};

        if (req.url.path.endsWith('/auth/google') && req.method == 'POST') {
          expect(body['credential'], 'google.id.token');
          return _jsonResponse({
            'token': 'wanderly.jwt.token',
            'user': {
              'id': 'u1',
              'name': 'Asha Rao',
              'email': 'asha@gmail.com',
              'authProvider': 'google',
              'hasGoogleLinked': true,
              'hasPassword': true,
              'isEmailVerified': true,
            },
          }, 200);
        }

        if (req.url.path.endsWith('/auth/google/link') && req.method == 'POST') {
          capturedAuthHeader = req.headers['authorization'];
          capturedLinkPassword = body['currentPassword'] as String?;
          return _jsonResponse({
            'message': 'Google Sign-In linked successfully.',
            'user': {
              'id': 'u1',
              'name': 'Asha Rao',
              'email': 'asha@gmail.com',
              'hasGoogleLinked': true,
              'hasPassword': true,
              'isEmailVerified': true,
            },
          }, 200);
        }

        if (req.url.path.endsWith('/auth/verify-email')) {
          return _jsonResponse({
            'message': 'Email verified!',
            'token': 'verified.jwt',
            'user': {
              'id': 'u1',
              'name': 'Asha Rao',
              'email': 'asha@gmail.com',
              'isEmailVerified': true,
            },
          }, 200);
        }

        if (req.url.path.endsWith('/auth/reset-password')) {
          return _jsonResponse({
            'message': 'Your password has been reset successfully.',
          }, 200);
        }

        return _jsonResponse({}, 404);
      });

      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);

      await auth.loginWithGoogle('google.id.token');
      expect(auth.isAuthenticated, isTrue);
      expect(vault.token, 'wanderly.jwt.token');
      expect(auth.user?.hasGoogleLinked, isTrue);

      final linkMsg = await auth.linkGoogleAccount(
        idToken: 'google.link.token',
        currentPassword: 'Password@123',
      );
      expect(linkMsg, 'Google Sign-In linked successfully.');
      expect(capturedAuthHeader, 'Bearer wanderly.jwt.token');
      expect(capturedLinkPassword, 'Password@123');

      final verified = await auth.verifyEmail('valid_verify_token_1234567890123456');
      expect(verified.message, 'Email verified!');
      expect(vault.token, 'verified.jwt');

      final resetMsg = await auth.resetPassword(
        token: 'valid_reset_token_1234567890123456',
        password: 'NewPassword@123',
        confirmPassword: 'NewPassword@123',
      );
      expect(resetMsg, contains('reset successfully'));
    });
  });

  group('Batch 4 Widget Tests', () {
    void usePhoneViewport(WidgetTester tester) {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
    }

    testWidgets('LoginScreen handles Google cancel, success, and pending deep link redirect', (tester) async {
      usePhoneViewport(tester);
      final vault = _TestVault();
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/google')) {
          return _jsonResponse({
            'token': 'jwt.google',
            'user': {
              'id': 'u1',
              'name': 'Asha Rao',
              'email': 'asha@gmail.com',
              'hasGoogleLinked': true,
              'isEmailVerified': true,
            },
          }, 200);
        }
        return _jsonResponse({}, 200);
      });
      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      auth.setPendingDeepLink('/invitations/inv-tok-99');

      var cancelFirst = true;
      String? landedRoute;
      final router = GoRouter(
        initialLocation: '/login',
        routes: [
          GoRoute(
            path: '/login',
            builder: (_, _) => LoginScreen(
              googleIdTokenProvider: () async {
                if (cancelFirst) {
                  cancelFirst = false;
                  throw const GoogleAuthCancelledException();
                }
                return 'valid.google.id.token';
              },
            ),
          ),
          GoRoute(
            path: '/invitations/:token',
            builder: (_, state) {
              landedRoute = state.uri.toString();
              return const Scaffold(body: Text('Landed on invite'));
            },
          ),
        ],
      );

      await tester.pumpWidget(
        ChangeNotifierProvider<AuthProvider>.value(
          value: auth,
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();

      // First tap: cancelled -> no error shown, stays on login
      await tester.tap(find.text('Continue with Google'));
      await tester.pumpAndSettle();
      expect(find.text('Continue with Google'), findsOneWidget);
      expect(landedRoute, isNull);

      // Second tap: succeeds -> routes to pending invite deep link!
      await tester.tap(find.text('Continue with Google'));
      await tester.pumpAndSettle();
      expect(landedRoute, '/invitations/inv-tok-99');
      expect(find.text('Landed on invite'), findsOneWidget);
    });

    testWidgets('LinkGoogleSheet requires current password for local-password accounts', (tester) async {
      usePhoneViewport(tester);
      final user = const UserModel(
        id: 'u1',
        name: 'Asha',
        email: 'asha@gmail.com',
        hasPassword: true,
        hasGoogleLinked: false,
      );
      final vault = _TestVault()
        ..token = 'jwt'
        ..cachedUser = user;
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/me')) {
          return _jsonResponse({'user': user.toJson()}, 200);
        }
        return _jsonResponse({}, 200);
      });
      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      await auth.initializeSession();

      await tester.pumpWidget(
        ChangeNotifierProvider<AuthProvider>.value(
          value: auth,
          child: MaterialApp(
            home: Scaffold(
              body: LinkGoogleSheet(
                googleIdTokenProvider: () async => 'tok',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Verify & Link Google'));
      await tester.pumpAndSettle();
      expect(
        find.text('Enter your current password to link Google Sign-In.'),
        findsOneWidget,
      );
    });

    testWidgets('ResetPasswordScreen handles missing token, expired error, and success', (tester) async {
      usePhoneViewport(tester);
      final vault = _TestVault();
      var returnError = true;
      final mockHttp = MockClient((req) async {
        if (returnError) {
          return _jsonResponse({'message': 'Reset link expired.'}, 400);
        }
        return _jsonResponse({'message': 'Password updated successfully.'}, 200);
      });
      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);

      // Missing token
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthProvider>.value(
          value: auth,
          child: const MaterialApp(home: ResetPasswordScreen(token: '')),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.text('This password reset link is incomplete or missing a token.'),
        findsOneWidget,
      );

      // Valid token -> expired error -> retry success
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthProvider>.value(
          value: auth,
          child: const MaterialApp(
            home: ResetPasswordScreen(token: 'valid_reset_token_1234567890123456'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'StrongPass@1');
      await tester.enterText(fields.at(1), 'StrongPass@1');
      await tester.ensureVisible(find.text('Reset Password'));
      await tester.tap(find.text('Reset Password'));
      await tester.pumpAndSettle();
      expect(find.text('Reset link expired.'), findsOneWidget);

      returnError = false;
      await tester.ensureVisible(find.text('Reset Password'));
      await tester.tap(find.text('Reset Password'));
      await tester.pumpAndSettle();
      expect(find.text('Password updated successfully.'), findsOneWidget);
    });

    testWidgets('VerifyEmailScreen handles verified and error states', (tester) async {
      usePhoneViewport(tester);
      final vault = _TestVault();
      final mockHttp = MockClient((req) async {
        if (req.url.path.endsWith('/auth/verify-email')) {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          if (body['token'] == 'bad_tok') {
            return _jsonResponse({'message': 'Verification link expired.'}, 400);
          }
          return _jsonResponse({
            'message': 'Email verified successfully!',
            'token': 'v.jwt',
            'user': {
              'id': 'u1',
              'name': 'Asha',
              'email': 'asha@gmail.com',
              'isEmailVerified': true,
            },
          }, 200);
        }
        return _jsonResponse({}, 200);
      });
      final client = ApiClient(
        storage: vault,
        httpClient: mockHttp,
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final dashboard = DashboardProvider(TripService(client));

      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthProvider>.value(value: auth),
            ChangeNotifierProvider<DashboardProvider>.value(value: dashboard),
          ],
          child: const MaterialApp(
            home: VerifyEmailScreen(key: ValueKey('bad'), token: 'bad_tok'),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Verification link expired.'), findsOneWidget);
      expect(find.text('Resend Verification Email'), findsOneWidget);

      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthProvider>.value(value: auth),
            ChangeNotifierProvider<DashboardProvider>.value(value: dashboard),
          ],
          child: const MaterialApp(
            home: VerifyEmailScreen(key: ValueKey('good'), token: 'good_tok'),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Email verified successfully!'), findsOneWidget);
    });

    testWidgets('InvitationAcceptScreen shows Sign In / Create Account when logged out', (tester) async {
      usePhoneViewport(tester);
      final vault = _TestVault();
      final client = ApiClient(
        storage: vault,
        httpClient: MockClient((_) async => _jsonResponse({}, 200)),
        baseUrl: 'http://test.local/api/v1',
      );
      final auth = AuthProvider(authService: AuthService(client), storage: vault);
      final dashboard = DashboardProvider(TripService(client));

      final router = GoRouter(
        initialLocation: '/invitations/tok_xyz',
        routes: [
          GoRoute(
            path: '/invitations/:token',
            builder: (_, state) => InvitationAcceptScreen(
              token: state.pathParameters['token'] ?? '',
            ),
          ),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('Login Route')),
          ),
        ],
      );

      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthProvider>.value(value: auth),
            ChangeNotifierProvider<DashboardProvider>.value(value: dashboard),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text("You're invited to a trip"), findsOneWidget);
      await tester.tap(find.text('Sign In'));
      await tester.pumpAndSettle();
      expect(auth.pendingDeepLink, '/invitations/tok_xyz');
      expect(find.text('Login Route'), findsOneWidget);
    });

    testWidgets('ExploreScreen matches website data, filters, empty reset, and prefills CreateTripSheet', (tester) async {
      usePhoneViewport(tester);
      expect(kPopularDestinations.length, 21);
      expect(kExploreVibeFilters, [
        'All',
        'Adventure',
        'Relaxation',
        'Nature',
        'Food and Culture',
        'Shopping',
      ]);

      final vault = _TestVault();
      final client = ApiClient(
        storage: vault,
        httpClient: MockClient((_) async => _jsonResponse({}, 200)),
        baseUrl: 'http://test.local/api/v1',
      );
      final dashboard = DashboardProvider(TripService(client));

      await tester.pumpWidget(
        ChangeNotifierProvider<DashboardProvider>.value(
          value: dashboard,
          child: const MaterialApp(home: ExploreScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('21 places'), findsOneWidget);

      // Filter by Shopping -> Mumbai & Delhi & Agra
      await tester.ensureVisible(find.text('Shopping'));
      await tester.tap(find.text('Shopping'));
      await tester.pumpAndSettle();
      expect(find.text('2 places'), findsOneWidget);

      // Search -> empty state -> Reset Filters
      await tester.enterText(find.byType(TextField).first, 'zzzznotaplace');
      await tester.pumpAndSettle();
      expect(find.text('No matching destinations'), findsOneWidget);
      await tester.tap(find.text('Reset Filters'));
      await tester.pumpAndSettle();
      expect(find.text('21 places'), findsOneWidget);

      // Select North & South Goa -> prefills CreateTripSheet
      await tester.scrollUntilVisible(
        find.text('Plan Trip').first,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('Plan Trip').first);
      await tester.pumpAndSettle();
      expect(find.text('North & South Goa, India'), findsOneWidget);
    });
  });
}
