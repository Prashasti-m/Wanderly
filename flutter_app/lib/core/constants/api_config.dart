import 'dart:io' show Platform;
import 'package:flutter/foundation.dart' show kIsWeb;

/// Centralized backend API configuration matching `frontend/src/services/apiClient.js`.
///
/// Override at build/run time using:
/// `flutter run --dart-define=API_BASE_URL=https://your-backend-host.onrender.com/api/v1`
class ApiConfig {
  ApiConfig._();

  static const String _envBaseUrl = String.fromEnvironment('API_BASE_URL');
  static const String googleServerClientId = String.fromEnvironment(
    'GOOGLE_SERVER_CLIENT_ID',
  );

  static String get baseUrl {
    final override = _envBaseUrl.trim();
    if (override.isNotEmpty) {
      return override.replaceAll(RegExp(r'/+$'), '');
    }
    if (!kIsWeb && Platform.isAndroid) {
      // Android emulator routes host machine localhost through 10.0.2.2
      return 'http://10.0.2.2:5000/api/v1';
    }
    return 'http://localhost:5000/api/v1';
  }

  static const Duration requestTimeout = Duration(seconds: 25);
  static const Duration aiGenerationTimeout = Duration(seconds: 95);

  static const String authLogin = '/auth/login';
  static const String authRegister = '/auth/register';
  static const String authMe = '/auth/me';
  static const String authForgotPassword = '/auth/forgot-password';
  static const String authResetPassword = '/auth/reset-password';
  static const String authVerifyEmail = '/auth/verify-email';
  static const String authResendVerification = '/auth/resend-verification';
  static const String authChangePassword = '/auth/change-password';
  static const String authGoogle = '/auth/google';
  static const String authGoogleLink = '/auth/google/link';

  static const String trips = '/trips';
  static const String invitations = '/invitations';
  static const String stationsNearby = '/stations/nearby';
}
