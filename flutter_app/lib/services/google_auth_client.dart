import 'package:google_sign_in/google_sign_in.dart';
import '../core/constants/api_config.dart';

class GoogleAuthCancelledException implements Exception {
  const GoogleAuthCancelledException();
}

class GoogleAuthConfigException implements Exception {
  final String message;

  const GoogleAuthConfigException(this.message);

  @override
  String toString() => message;
}

/// Thin wrapper over `google_sign_in` v7.x to obtain a Google ID token
/// matching `GOOGLE_CLIENT_ID` on the Wanderly backend.
class GoogleAuthClient {
  bool _initialized = false;
  final String serverClientId;

  GoogleAuthClient({String? serverClientId})
      : serverClientId = (serverClientId ?? ApiConfig.googleServerClientId).trim();

  bool get isConfigured => serverClientId.isNotEmpty;

  Future<String> requestIdToken() async {
    if (!isConfigured) {
      throw const GoogleAuthConfigException(
        'Google Sign-In is not configured yet. Launch with '
        '--dart-define=GOOGLE_SERVER_CLIENT_ID=<your-web-client-id>.',
      );
    }

    final signIn = GoogleSignIn.instance;
    if (!_initialized) {
      await signIn.initialize(serverClientId: serverClientId);
      _initialized = true;
    }

    try {
      final account = await signIn.authenticate(
        scopeHint: const ['email', 'profile'],
      );
      final idToken = account.authentication.idToken;
      if (idToken == null || idToken.trim().isEmpty) {
        throw const GoogleAuthConfigException(
          'Google Sign-In did not return an ID token. Verify that '
          'GOOGLE_SERVER_CLIENT_ID matches the backend Web OAuth Client ID.',
        );
      }
      return idToken.trim();
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled ||
          e.code == GoogleSignInExceptionCode.interrupted) {
        throw const GoogleAuthCancelledException();
      }
      throw GoogleAuthConfigException(
        e.description?.trim().isNotEmpty == true
            ? e.description!.trim()
            : 'Google Sign-In failed (${e.code.name}). Please try again.',
      );
    }
  }
}
