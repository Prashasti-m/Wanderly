import 'package:material_ui/material_ui.dart';

/// Exact color tokens extracted from `frontend/tailwind.config.js` and `frontend/src/index.css`.
class AppColors {
  AppColors._();

  static const Color navy = Color(0xFF123B63);
  static const Color logoNavy = Color(0xFF174B83);
  static const Color ink = Color(0xFF172B45);
  static const Color authInk = Color(0xFF174E9C);
  static const Color authSubtitle = Color(0xFF2866A8);
  static const Color authLabel = Color(0xFF285A99);

  static const Color primaryBlue = Color(0xFF397FC5);
  static const Color skyBlue = Color(0xFF78B8ED);
  static const Color lightBlue = Color(0xFFDCEEFF);
  static const Color softBlue = Color(0xFFEDF4FB);
  static const Color authCardBg = Color(0xFFDCEBFB);
  static const Color authBackdrop = Color(0xFFBFD8F4);

  static const Color teal = Color(0xFF087E8B);
  static const Color tealConfirmed = Color(0xFF087E83);
  static const Color tealSoft = Color(0xFFEDF7F8);

  static const Color surface = Color(0xFFF5F9FE);
  static const Color white = Color(0xFFFFFFFF);
  static const Color line = Color(0xFFDCE7F2);
  static const Color muted = Color(0xFF64748B);
  static const Color subtle = Color(0xFF94A8BC);

  static const Color success = Color(0xFF16866A);
  static const Color successBg = Color(0xFFECFDF5);
  static const Color warning = Color(0xFFE6A23C);
  static const Color amberAccent = Color(0xFFF08E35);
  static const Color amberWarm = Color(0xFFFFAA5C);
  static const Color amberText = Color(0xFFB87518);
  static const Color error = Color(0xFFDC5252);
  static const Color errorBg = Color(0xFFFFF1F2);

  static const LinearGradient heroGradient = LinearGradient(
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
    colors: [navy, primaryBlue, skyBlue],
  );

  static const LinearGradient authGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xFFEAF3FD), authBackdrop],
  );

  static Color parseHexColor(String? hex, {Color fallback = tealConfirmed}) {
    if (hex == null) return fallback;
    final cleaned = hex.trim().replaceAll('#', '');
    if (cleaned.length == 6) {
      final value = int.tryParse('FF$cleaned', radix: 16);
      if (value != null) return Color(value);
    } else if (cleaned.length == 8) {
      final value = int.tryParse(cleaned, radix: 16);
      if (value != null) return Color(value);
    }
    return fallback;
  }
}
