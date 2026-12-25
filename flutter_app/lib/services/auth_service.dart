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
}
