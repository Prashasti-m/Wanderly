import 'dart:io' show Platform;
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

/// Checks whether the native Google Maps SDK API key has been configured
/// via build-time manifest placeholder / env var (never hardcoded in Dart).
class MapsConfigService {
  MapsConfigService._();

  static const MethodChannel _channel =
      MethodChannel('com.wanderly.mobile/maps_config');

  static bool? _cachedAvailable;
  static bool? debugOverrideAvailable;

  static Future<bool> isGoogleMapsAvailable() async {
    if (debugOverrideAvailable != null) {
      return debugOverrideAvailable!;
    }
    if (_cachedAvailable != null) return _cachedAvailable!;
    if (kIsWeb || (!Platform.isAndroid && !Platform.isIOS)) {
      _cachedAvailable = false;
      return false;
    }
    if (Platform.isIOS) {
      // iOS requires GMSServices.provideAPIKey in AppDelegate.swift as well.
      _cachedAvailable = false;
      return false;
    }
    try {
      final result = await _channel.invokeMethod<bool>('isGoogleMapsKeyConfigured');
      _cachedAvailable = result == true;
      return _cachedAvailable!;
    } catch (_) {
      _cachedAvailable = false;
      return false;
    }
  }

  /// Launches Google Maps turn-by-turn directions to [lat], [lng].
  static Future<bool> openDirections({
    required double lat,
    required double lng,
    double? originLat,
    double? originLng,
    String travelMode = 'driving',
    String? fallbackMapsUri,
  }) async {
    final params = <String, String>{
      'api': '1',
      'destination': '$lat,$lng',
      'travelmode': travelMode,
    };
    if (originLat != null && originLng != null) {
      params['origin'] = '$originLat,$originLng';
    }
    final googleUri = Uri.https('www.google.com', '/maps/dir/', params);
    final candidates = <Uri>[
      googleUri,
      if (fallbackMapsUri != null && fallbackMapsUri.trim().isNotEmpty)
        if (Uri.tryParse(fallbackMapsUri.trim()) != null)
          Uri.parse(fallbackMapsUri.trim()),
      Uri.parse('geo:$lat,$lng?q=$lat,$lng'),
    ];

    for (final uri in candidates) {
      try {
        final launched = await launchUrl(
          uri,
          mode: LaunchMode.externalApplication,
        );
        if (launched) return true;
      } catch (_) {
        continue;
      }
    }
    return false;
  }
}
