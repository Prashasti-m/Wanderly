import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'core/theme/app_theme.dart';
import 'core/utils/deep_link_parser.dart';
import 'models/station_model.dart';
import 'providers/auth_provider.dart';
import 'providers/dashboard_provider.dart';
import 'providers/trip_details_provider.dart';
import 'screens/auth/forgot_password_screen.dart';
import 'screens/auth/login_screen.dart';
import 'screens/auth/reset_password_screen.dart';
import 'screens/auth/signup_screen.dart';
import 'screens/auth/verify_email_screen.dart';
import 'screens/dashboard/dashboard_screen.dart';
import 'screens/explore/explore_screen.dart';
import 'screens/invitations/invitation_accept_screen.dart';
import 'screens/profile/account_settings_screen.dart';
import 'screens/splash/splash_screen.dart';
import 'screens/stations/station_finder_screen.dart';
import 'screens/trip_details/preferences_screen.dart';
import 'screens/trip_details/trip_details_screen.dart';
import 'services/api_client.dart';
import 'services/auth_service.dart';
import 'services/itinerary_service.dart';
import 'services/station_service.dart';
import 'services/storage_service.dart';
import 'services/trip_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const WanderlyApp());
}

class WanderlyApp extends StatefulWidget {
  final AuthProvider? authProviderOverride;
  final DashboardProvider? dashboardProviderOverride;
  final TripDetailsProvider? tripDetailsProviderOverride;

  const WanderlyApp({
    super.key,
    this.authProviderOverride,
    this.dashboardProviderOverride,
    this.tripDetailsProviderOverride,
  });

  @override
  State<WanderlyApp> createState() => _WanderlyAppState();
}

class _WanderlyAppState extends State<WanderlyApp> {
  late final AuthProvider _authProvider;
  late final DashboardProvider _dashboardProvider;
  late final TripDetailsProvider _tripDetailsProvider;
  late final StationService _stationService;
  late final GoRouter _router;
  StreamSubscription<Uri>? _deepLinkSub;
  String? _queuedDeepLink;

  @override
  void initState() {
    super.initState();

    if (widget.authProviderOverride != null &&
        widget.dashboardProviderOverride != null) {
      _authProvider = widget.authProviderOverride!;
      _dashboardProvider = widget.dashboardProviderOverride!;
      _stationService = StationService(_dashboardProvider.tripService.client);
      _tripDetailsProvider = widget.tripDetailsProviderOverride ??
          TripDetailsProvider(
            tripService: _dashboardProvider.tripService,
            itineraryService: ItineraryService(_dashboardProvider.tripService.client),
            dashboardProvider: _dashboardProvider,
          );
    } else {
      final storage = SecureStorageService();
      final apiClient = ApiClient(storage: storage);
      final authService = AuthService(apiClient);
      final tripService = TripService(apiClient);
      final itineraryService = ItineraryService(apiClient);
      _stationService = StationService(apiClient);

      _authProvider = AuthProvider(authService: authService, storage: storage);
      _dashboardProvider = DashboardProvider(tripService);
      _tripDetailsProvider = widget.tripDetailsProviderOverride ??
          TripDetailsProvider(
            tripService: tripService,
            itineraryService: itineraryService,
            dashboardProvider: _dashboardProvider,
          );

      apiClient.onUnauthorized = () {
        _dashboardProvider.reset();
        _authProvider.handleUnauthorized();
      };

      _authProvider.initializeSession();
    }

    _router = GoRouter(
      initialLocation: '/splash',
      refreshListenable: _authProvider,
      redirect: (context, state) {
        final loc = state.matchedLocation;
        final isAuthRoute =
            loc == '/login' || loc == '/signup' || loc == '/forgot-password';
        final isPublicDeepLink = loc == '/reset-password' ||
            loc.startsWith('/reset-password/') ||
            loc == '/verify-email' ||
            loc.startsWith('/verify-email/') ||
            loc.startsWith('/invitations/');

        if (_authProvider.isInitializing) {
          if (isPublicDeepLink) {
            _queuedDeepLink = state.uri.toString();
          }
          return loc == '/splash' ? null : '/splash';
        }

        if (_authProvider.isAuthenticated) {
          if (loc == '/splash') {
            final queued = _queuedDeepLink;
            _queuedDeepLink = null;
            if (queued != null && queued.isNotEmpty) return queued;
            return _authProvider.consumePendingDeepLink() ?? '/dashboard';
          }
          if (isAuthRoute) {
            return _authProvider.consumePendingDeepLink() ?? '/dashboard';
          }
          return null;
        }

        if (isPublicDeepLink) {
          return null;
        }

        if (!isAuthRoute) {
          final queued = _queuedDeepLink;
          _queuedDeepLink = null;
          if (queued != null && queued.isNotEmpty) return queued;
          return '/login';
        }
        return null;
      },
      routes: [
        GoRoute(
          path: '/splash',
          builder: (_, _) => const SplashScreen(),
        ),
        GoRoute(
          path: '/login',
          builder: (_, _) => const LoginScreen(),
        ),
        GoRoute(
          path: '/signup',
          builder: (_, _) => const SignUpScreen(),
        ),
        GoRoute(
          path: '/forgot-password',
          builder: (_, _) => const ForgotPasswordScreen(),
        ),
        GoRoute(
          path: '/reset-password',
          builder: (_, state) => ResetPasswordScreen(
            token: state.uri.queryParameters['token'] ?? '',
          ),
        ),
        GoRoute(
          path: '/reset-password/:token',
          builder: (_, state) => ResetPasswordScreen(
            token: state.pathParameters['token'] ?? '',
          ),
        ),
        GoRoute(
          path: '/verify-email',
          builder: (_, state) => VerifyEmailScreen(
            token: state.uri.queryParameters['token'] ?? '',
          ),
        ),
        GoRoute(
          path: '/verify-email/:token',
          builder: (_, state) => VerifyEmailScreen(
            token: state.pathParameters['token'] ?? '',
          ),
        ),
        GoRoute(
          path: '/explore',
          builder: (_, _) => const ExploreScreen(),
        ),
        GoRoute(
          path: '/dashboard',
          builder: (_, _) => const DashboardScreen(),
        ),
        GoRoute(
          path: '/settings',
          builder: (_, _) => const AccountSettingsScreen(),
        ),
        GoRoute(
          path: '/stations',
          builder: (_, state) {
            final typeParam = state.uri.queryParameters['type']?.toLowerCase();
            return StationFinderScreen(
              initialType: typeParam == 'ev' ? StationType.ev : StationType.fuel,
            );
          },
        ),
        GoRoute(
          path: '/invitations/:token',
          builder: (_, state) => InvitationAcceptScreen(
            token: state.pathParameters['token'] ?? '',
          ),
        ),
        GoRoute(
          path: '/trips/:tripId/preferences',
          builder: (_, state) => TripPreferencesScreen(
            tripId: state.pathParameters['tripId'] ?? '',
          ),
        ),
        GoRoute(
          path: '/trips/:tripId',
          builder: (_, state) => TripDetailsScreen(
            tripId: state.pathParameters['tripId'] ?? '',
          ),
        ),
      ],
    );

    if (widget.authProviderOverride == null) {
      _initDeepLinks();
    }
  }

  Future<void> _initDeepLinks() async {
    try {
      final links = AppLinks();
      final initial = await links.getInitialLink();
      if (initial != null && mounted) {
        _handleIncomingUri(initial);
      }
      _deepLinkSub = links.uriLinkStream.listen(
        (uri) {
          if (mounted) _handleIncomingUri(uri);
        },
        onError: (_) {},
      );
    } catch (_) {
      // Ignore platform channel failures in unsupported environments (tests/desktop).
    }
  }

  void _handleIncomingUri(Uri uri) {
    final route = DeepLinkParser.parseToAppRoute(uri);
    if (route == null || route.isEmpty) return;
    if (_authProvider.isInitializing) {
      _queuedDeepLink = route;
      return;
    }
    _router.go(route);
  }

  @override
  void dispose() {
    _deepLinkSub?.cancel();
    if (widget.tripDetailsProviderOverride == null) {
      _tripDetailsProvider.dispose();
    }
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthProvider>.value(value: _authProvider),
        ChangeNotifierProvider<DashboardProvider>.value(value: _dashboardProvider),
        ChangeNotifierProvider<TripDetailsProvider>.value(value: _tripDetailsProvider),
        Provider<StationService>.value(value: _stationService),
      ],
      child: MaterialApp.router(
        title: 'Wanderly',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        routerConfig: _router,
      ),
    );
  }
}
