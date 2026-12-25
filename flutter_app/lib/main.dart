import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'core/theme/app_theme.dart';
import 'providers/auth_provider.dart';
import 'providers/dashboard_provider.dart';
import 'screens/auth/forgot_password_screen.dart';
import 'screens/auth/login_screen.dart';
import 'screens/auth/signup_screen.dart';
import 'screens/dashboard/dashboard_screen.dart';
import 'screens/splash/splash_screen.dart';
import 'services/api_client.dart';
import 'services/auth_service.dart';
import 'services/storage_service.dart';
import 'services/trip_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const WanderlyApp());
}

class WanderlyApp extends StatefulWidget {
  final AuthProvider? authProviderOverride;
  final DashboardProvider? dashboardProviderOverride;

  const WanderlyApp({
    super.key,
    this.authProviderOverride,
    this.dashboardProviderOverride,
  });

  @override
  State<WanderlyApp> createState() => _WanderlyAppState();
}

class _WanderlyAppState extends State<WanderlyApp> {
  late final AuthProvider _authProvider;
  late final DashboardProvider _dashboardProvider;
  late final GoRouter _router;

  @override
  void initState() {
    super.initState();

    if (widget.authProviderOverride != null &&
        widget.dashboardProviderOverride != null) {
      _authProvider = widget.authProviderOverride!;
      _dashboardProvider = widget.dashboardProviderOverride!;
    } else {
      final storage = SecureStorageService();
      final apiClient = ApiClient(storage: storage);
      final authService = AuthService(apiClient);
      final tripService = TripService(apiClient);

      _authProvider = AuthProvider(authService: authService, storage: storage);
      _dashboardProvider = DashboardProvider(tripService);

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

        if (_authProvider.isInitializing) {
          return loc == '/splash' ? null : '/splash';
        }

        if (_authProvider.isAuthenticated) {
          if (loc == '/splash' || isAuthRoute) {
            return '/dashboard';
          }
          return null;
        }

        if (!isAuthRoute) {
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
          path: '/dashboard',
          builder: (_, _) => const DashboardScreen(),
        ),
      ],
    );
  }

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthProvider>.value(value: _authProvider),
        ChangeNotifierProvider<DashboardProvider>.value(value: _dashboardProvider),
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
