import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import '../core/constants/api_config.dart';
import 'storage_service.dart';

class ApiException implements Exception {
  final int statusCode;
  final String message;
  final String? code;
  final bool isNetworkError;

  const ApiException({
    required this.statusCode,
    required this.message,
    this.code,
    this.isNetworkError = false,
  });

  bool get isUnauthorized => statusCode == 401;

  @override
  String toString() => message;
}

class ApiClient {
  final http.Client _httpClient;
  final TokenVault _storage;
  final String baseUrl;
  void Function()? onUnauthorized;

  ApiClient({
    required TokenVault storage,
    http.Client? httpClient,
    String? baseUrl,
    this.onUnauthorized,
    // ignore: prefer_initializing_formals
  })  : _storage = storage,
        _httpClient = httpClient ?? http.Client(),
        baseUrl = (baseUrl ?? ApiConfig.baseUrl).replaceAll(RegExp(r'/+$'), '');

  Future<Map<String, dynamic>> get(
    String endpoint, {
    bool authenticated = true,
    Duration? timeout,
  }) =>
      _request('GET', endpoint, authenticated: authenticated, timeout: timeout);

  Future<Map<String, dynamic>> post(
    String endpoint, {
    Map<String, dynamic>? body,
    bool authenticated = true,
    Duration? timeout,
  }) =>
      _request('POST', endpoint, body: body, authenticated: authenticated, timeout: timeout);

  Future<Map<String, dynamic>> put(
    String endpoint, {
    Map<String, dynamic>? body,
    bool authenticated = true,
    Duration? timeout,
  }) =>
      _request('PUT', endpoint, body: body, authenticated: authenticated, timeout: timeout);

  Future<Map<String, dynamic>> patch(
    String endpoint, {
    Map<String, dynamic>? body,
    bool authenticated = true,
    Duration? timeout,
  }) =>
      _request('PATCH', endpoint, body: body, authenticated: authenticated, timeout: timeout);

  Future<Map<String, dynamic>> delete(
    String endpoint, {
    Map<String, dynamic>? body,
    bool authenticated = true,
    Duration? timeout,
  }) =>
      _request('DELETE', endpoint, body: body, authenticated: authenticated, timeout: timeout);

  Future<Map<String, dynamic>> _request(
    String method,
    String endpoint, {
    Map<String, dynamic>? body,
    bool authenticated = true,
    Duration? timeout,
  }) async {
    final uri = Uri.parse('$baseUrl$endpoint');
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    String? token;
    if (authenticated) {
      token = await _storage.readToken();
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }

    http.Response response;
    try {
      final future = switch (method) {
        'GET' => _httpClient.get(uri, headers: headers),
        'POST' => _httpClient.post(
            uri,
            headers: headers,
            body: body != null ? jsonEncode(body) : null,
          ),
        'PUT' => _httpClient.put(
            uri,
            headers: headers,
            body: body != null ? jsonEncode(body) : null,
          ),
        'PATCH' => _httpClient.patch(
            uri,
            headers: headers,
            body: body != null ? jsonEncode(body) : null,
          ),
        'DELETE' => _httpClient.delete(
            uri,
            headers: headers,
            body: body != null ? jsonEncode(body) : null,
          ),
        _ => throw UnsupportedError('HTTP method $method not supported'),
      };
      response = await future.timeout(timeout ?? ApiConfig.requestTimeout);
    } on TimeoutException {
      throw const ApiException(
        statusCode: 0,
        message: 'Connection timed out. Please verify the Wanderly server is running and reachable.',
        isNetworkError: true,
      );
    } on SocketException {
      throw const ApiException(
        statusCode: 0,
        message: 'Unable to reach Wanderly server. Check your internet connection.',
        isNetworkError: true,
      );
    } on http.ClientException {
      throw const ApiException(
        statusCode: 0,
        message: 'Network request failed. Please check your connection.',
        isNetworkError: true,
      );
    }

    Map<String, dynamic> decoded = {};
    if (response.body.isNotEmpty) {
      try {
        final raw = jsonDecode(response.body);
        if (raw is Map<String, dynamic>) {
          decoded = raw;
        }
      } catch (_) {
        decoded = {};
      }
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (response.statusCode == 401 && authenticated && token != null && token.isNotEmpty) {
        onUnauthorized?.call();
      }
      final fallbackMsg = response.statusCode >= 500
          ? 'Server error (${response.statusCode}). Please try again shortly.'
          : 'Request failed (${response.statusCode}).';
      throw ApiException(
        statusCode: response.statusCode,
        message: (decoded['message'] ?? fallbackMsg).toString(),
        code: decoded['code']?.toString(),
      );
    }

    return decoded;
  }
}
