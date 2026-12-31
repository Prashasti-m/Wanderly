import 'package:flutter/foundation.dart';
import '../models/user_model.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/storage_service.dart';

enum AuthStatus { unknown, authenticated, unauthenticated }

class AuthProvider extends ChangeNotifier {
  final AuthService _authService;
  final TokenVault _storage;

  AuthStatus _status = AuthStatus.unknown;
  UserModel? _user;
  String? _rememberedEmail;
  String? _pendingBannerMessage;
  String? _sessionExpiredMessage;
  String? _pendingDeepLink;
  bool _isBusy = false;

  AuthProvider({
    required AuthService authService,
    required TokenVault storage,
    // ignore: prefer_initializing_formals
  })  : _authService = authService,
        // ignore: prefer_initializing_formals
        _storage = storage;

  AuthStatus get status => _status;
  bool get isAuthenticated => _status == AuthStatus.authenticated && _user != null;
  bool get isInitializing => _status == AuthStatus.unknown;
  bool get isBusy => _isBusy;
  UserModel? get user => _user;
  String? get rememberedEmail => _rememberedEmail;
  String? get pendingBannerMessage => _pendingBannerMessage;
  String? get sessionExpiredMessage => _sessionExpiredMessage;
  String? get pendingDeepLink => _pendingDeepLink;

  void setPendingDeepLink(String? route) {
    final clean = route?.trim() ?? '';
    _pendingDeepLink = clean.isEmpty ? null : clean;
  }

  String? consumePendingDeepLink() {
    final target = _pendingDeepLink;
    _pendingDeepLink = null;
    return target;
  }

  Future<void> initializeSession() async {
    _sessionExpiredMessage = null;
    try {
      _rememberedEmail = await _storage.readRememberedEmail();
      final token = await _storage.readToken();
      if (token == null || token.trim().isEmpty) {
        await _storage.deleteCachedUser();
        _user = null;
        _status = AuthStatus.unauthenticated;
        notifyListeners();
        return;
      }

      final verifiedUser = await _authService.getMe();
      await _storage.writeCachedUser(verifiedUser);
      _user = verifiedUser;
      _status = AuthStatus.authenticated;
    } on ApiException catch (e) {
      if (e.isUnauthorized) {
        await _clearCredentials();
        _sessionExpiredMessage = 'Your session has expired. Please log in again.';
      } else {
        await _clearCredentials();
      }
      _status = AuthStatus.unauthenticated;
    } catch (_) {
      await _clearCredentials();
      _status = AuthStatus.unauthenticated;
    }
    notifyListeners();
  }

  Future<void> login({
    required String email,
    required String password,
    bool rememberMe = true,
  }) async {
    if (_isBusy) return;
    _isBusy = true;
    _sessionExpiredMessage = null;
    notifyListeners();

    try {
      final result = await _authService.login(email: email, password: password);
      final token = result.token;
      if (token == null || token.isEmpty) {
        throw const ApiException(
          statusCode: 500,
          message: 'Server did not return an authentication token.',
        );
      }

      await _storage.writeToken(token);
      await _storage.writeCachedUser(result.user);
      if (rememberMe) {
        _rememberedEmail = result.user.email;
        await _storage.writeRememberedEmail(result.user.email);
      } else {
        _rememberedEmail = null;
        await _storage.writeRememberedEmail(null);
      }

      _user = result.user;
      _status = AuthStatus.authenticated;
    } finally {
      _isBusy = false;
      notifyListeners();
    }
  }

  Future<void> register({
    required String name,
    required String email,
    required String password,
    required String confirmPassword,
  }) async {
    if (_isBusy) return;
    _isBusy = true;
    _sessionExpiredMessage = null;
    notifyListeners();

    try {
      final result = await _authService.register(
        name: name,
        email: email,
        password: password,
        confirmPassword: confirmPassword,
      );
      final token = result.token;
      if (token != null && token.isNotEmpty) {
        await _storage.writeToken(token);
      }
      await _storage.writeCachedUser(result.user);
      await _storage.writeRememberedEmail(result.user.email);
      _rememberedEmail = result.user.email;

      _user = result.user;
      _status = AuthStatus.authenticated;
      _pendingBannerMessage = result.verificationEmailSent
          ? 'Your account is ready! Please verify your email to secure your account.'
          : null;
    } finally {
      _isBusy = false;
      notifyListeners();
    }
  }

  Future<void> loginWithGoogle(String idToken) async {
    if (_isBusy) return;
    _isBusy = true;
    _sessionExpiredMessage = null;
    notifyListeners();

    try {
      final result = await _authService.googleAuth(idToken);
      final token = result.token;
      if (token == null || token.isEmpty) {
        throw const ApiException(
          statusCode: 500,
          message: 'Server did not return an authentication token.',
        );
      }

      await _storage.writeToken(token);
      await _storage.writeCachedUser(result.user);
      _rememberedEmail = result.user.email;
      await _storage.writeRememberedEmail(result.user.email);

      _user = result.user;
      _status = AuthStatus.authenticated;
    } finally {
      _isBusy = false;
      notifyListeners();
    }
  }

  Future<String> linkGoogleAccount({
    required String idToken,
    String? currentPassword,
  }) async {
    final result = await _authService.linkGoogleAccount(
      idToken: idToken,
      currentPassword: currentPassword,
    );
    await _storage.writeCachedUser(result.user);
    _user = result.user;
    notifyListeners();
    return result.message;
  }

  Future<AuthResult> verifyEmail(String token) async {
    final result = await _authService.verifyEmail(token);
    if (result.token != null && result.token!.isNotEmpty) {
      await _storage.writeToken(result.token!);
      await _storage.writeCachedUser(result.user);
      _user = result.user;
      _status = AuthStatus.authenticated;
      notifyListeners();
    }
    return result;
  }

  Future<String> resetPassword({
    required String token,
    required String password,
    required String confirmPassword,
  }) {
    return _authService.resetPassword(
      token: token,
      password: password,
      confirmPassword: confirmPassword,
    );
  }

  Future<String> forgotPassword(String email) {
    return _authService.forgotPassword(email);
  }

  Future<String> resendVerification() async {
    final email = _user?.email ?? '';
    if (email.isEmpty) {
      throw const ApiException(statusCode: 400, message: 'No account email found.');
    }
    return _authService.resendVerification(email);
  }

  Future<String> changePassword({
    required String currentPassword,
    required String newPassword,
    required String confirmNewPassword,
  }) async {
    final result = await _authService.changePassword(
      currentPassword: currentPassword,
      newPassword: newPassword,
      confirmNewPassword: confirmNewPassword,
    );
    if (result.token != null && result.token!.isNotEmpty) {
      await _storage.writeToken(result.token!);
    }
    await _storage.writeCachedUser(result.user);
    _user = result.user;
    notifyListeners();
    return result.message;
  }

  Future<void> refreshUser() async {
    if (!isAuthenticated) return;
    final fresh = await _authService.getMe();
    await _storage.writeCachedUser(fresh);
    _user = fresh;
    notifyListeners();
  }

  Future<String> updateProfile({
    String? name,
    String? homeCity,
    String? avatarColor,
  }) async {
    final result = await _authService.updateProfile(
      name: name,
      homeCity: homeCity,
      avatarColor: avatarColor,
    );
    await _storage.writeCachedUser(result.user);
    _user = result.user;
    notifyListeners();
    return result.message;
  }

  void dismissPendingBanner() {
    if (_pendingBannerMessage != null) {
      _pendingBannerMessage = null;
      notifyListeners();
    }
  }

  void clearSessionExpiredMessage() {
    if (_sessionExpiredMessage != null) {
      _sessionExpiredMessage = null;
      notifyListeners();
    }
  }

  Future<void> handleUnauthorized() async {
    if (_status != AuthStatus.authenticated) return;
    await _clearCredentials();
    _sessionExpiredMessage = 'Your session expired. Please log in again.';
    _status = AuthStatus.unauthenticated;
    notifyListeners();
  }

  Future<void> logout() async {
    await _clearCredentials();
    _pendingBannerMessage = null;
    _sessionExpiredMessage = null;
    _status = AuthStatus.unauthenticated;
    notifyListeners();
  }

  Future<void> _clearCredentials() async {
    await _storage.deleteToken();
    await _storage.deleteCachedUser();
    _user = null;
  }
}
