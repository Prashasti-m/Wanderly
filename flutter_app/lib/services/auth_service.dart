import '../core/constants/api_config.dart';
import '../models/user_model.dart';
import 'api_client.dart';

class AuthResult {
  final String? token;
  final UserModel user;
  final bool verificationEmailSent;
  final String message;

  const AuthResult({
    this.token,
    required this.user,
    this.verificationEmailSent = false,
    this.message = '',
  });
}

class AuthService {
  final ApiClient _client;

  AuthService(this._client);

  Future<AuthResult> login({
    required String email,
    required String password,
  }) async {
    final data = await _client.post(
      ApiConfig.authLogin,
      authenticated: false,
      body: {
        'email': email.trim(),
        'password': password,
      },
    );
    return AuthResult(
      token: data['token']?.toString(),
      user: UserModel.fromJson((data['user'] as Map<String, dynamic>?) ?? const {}),
      message: (data['message'] ?? '').toString(),
    );
  }

  Future<AuthResult> register({
    required String name,
    required String email,
    required String password,
    required String confirmPassword,
  }) async {
    final data = await _client.post(
      ApiConfig.authRegister,
      authenticated: false,
      body: {
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
        'confirmPassword': confirmPassword,
      },
    );
    return AuthResult(
      token: data['token']?.toString(),
      user: UserModel.fromJson((data['user'] as Map<String, dynamic>?) ?? const {}),
      verificationEmailSent: data['verificationEmailSent'] == true,
      message: (data['message'] ?? '').toString(),
    );
  }

  Future<UserModel> getMe() async {
    final data = await _client.get(ApiConfig.authMe);
    final rawUser = data['user'];
    if (rawUser is! Map<String, dynamic>) {
      throw const ApiException(statusCode: 500, message: 'Invalid user payload from server.');
    }
    return UserModel.fromJson(rawUser);
  }

  Future<AuthResult> updateProfile({
    String? name,
    String? homeCity,
    String? avatarColor,
  }) async {
    final body = <String, dynamic>{};
    if (name != null) body['name'] = name.trim();
    if (homeCity != null) body['homeCity'] = homeCity.trim();
    if (avatarColor != null) body['avatarColor'] = avatarColor.trim().toUpperCase();

    final data = await _client.patch(ApiConfig.authMe, body: body);
    final rawUser = data['user'];
    if (rawUser is! Map<String, dynamic>) {
      throw const ApiException(statusCode: 500, message: 'Invalid user payload from server.');
    }
    return AuthResult(
      user: UserModel.fromJson(rawUser),
      message: (data['message'] ?? 'Profile updated successfully.').toString(),
    );
  }

  Future<String> forgotPassword(String email) async {
    final data = await _client.post(
      ApiConfig.authForgotPassword,
      authenticated: false,
      body: {'email': email.trim()},
    );
    return (data['message'] ??
            'If an account exists with this email, you will receive a password reset link.')
        .toString();
  }

  Future<String> resendVerification(String email) async {
    final data = await _client.post(
      ApiConfig.authResendVerification,
      authenticated: false,
      body: {'email': email.trim()},
    );
    return (data['message'] ?? 'Verification email sent if applicable.').toString();
  }

  Future<AuthResult> changePassword({
    required String currentPassword,
    required String newPassword,
    required String confirmNewPassword,
  }) async {
    final data = await _client.post(
      ApiConfig.authChangePassword,
      body: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
        'confirmNewPassword': confirmNewPassword,
      },
    );
    return AuthResult(
      token: data['token']?.toString(),
      user: UserModel.fromJson((data['user'] as Map<String, dynamic>?) ?? const {}),
      message: (data['message'] ?? 'Password updated successfully.').toString(),
    );
  }

  Future<AuthResult> googleAuth(String idToken) async {
    final data = await _client.post(
      ApiConfig.authGoogle,
      authenticated: false,
      body: {'credential': idToken.trim()},
    );
    return AuthResult(
      token: data['token']?.toString(),
      user: UserModel.fromJson((data['user'] as Map<String, dynamic>?) ?? const {}),
      message: (data['message'] ?? '').toString(),
    );
  }

  Future<AuthResult> linkGoogleAccount({
    required String idToken,
    String? currentPassword,
  }) async {
    final data = await _client.post(
      ApiConfig.authGoogleLink,
      body: {
        'credential': idToken.trim(),
        if (currentPassword != null && currentPassword.isNotEmpty)
          'currentPassword': currentPassword,
      },
    );
    return AuthResult(
      user: UserModel.fromJson((data['user'] as Map<String, dynamic>?) ?? const {}),
      message: (data['message'] ?? 'Google Sign-In linked successfully.').toString(),
    );
  }

  Future<AuthResult> verifyEmail(String token) async {
    final data = await _client.post(
      ApiConfig.authVerifyEmail,
      authenticated: false,
      body: {'token': token.trim()},
    );
    return AuthResult(
      token: data['token']?.toString(),
      user: UserModel.fromJson((data['user'] as Map<String, dynamic>?) ?? const {}),
      message: (data['message'] ??
              'Email verified successfully! Your Wanderly account is now active.')
          .toString(),
    );
  }

  Future<String> resetPassword({
    required String token,
    required String password,
    required String confirmPassword,
  }) async {
    final data = await _client.post(
      ApiConfig.authResetPassword,
      authenticated: false,
      body: {
        'token': token.trim(),
        'password': password,
        'confirmPassword': confirmPassword,
      },
    );
    return (data['message'] ??
            'Your password has been reset successfully. Please log in with your new password.')
        .toString();
  }
}
