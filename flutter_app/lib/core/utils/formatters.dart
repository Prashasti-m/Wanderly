import 'package:intl/intl.dart';

/// Currency & date formatting utilities matching `frontend/src/utils/formatters.js`.
class AppFormatters {
  AppFormatters._();

  static final NumberFormat _inrFormat = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  static String formatCurrency(num amount) => _inrFormat.format(amount.round());

  static String formatDate(String? dateStr) {
    final parsed = _parseIsoDateOnly(dateStr);
    if (parsed == null) {
      final raw = (dateStr ?? '').trim();
      return raw.isEmpty ? 'Date TBD' : raw;
    }
    return DateFormat('MMM d, yyyy').format(parsed);
  }

  static DateTime? _parseIsoDateOnly(String? dateStr) {
    if (dateStr == null) return null;
    final trimmed = dateStr.trim();
    if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(trimmed)) return null;
    final parts = trimmed.split('-').map(int.parse).toList();
    final parsed = DateTime.utc(parts[0], parts[1], parts[2]);
    if (parsed.year == parts[0] && parsed.month == parts[1] && parsed.day == parts[2]) {
      return parsed;
    }
    return null;
  }

  static String formatDateRange(String? startDate, String? endDate) {
    if (startDate == null || startDate.isEmpty || endDate == null || endDate.isEmpty) {
      return 'Dates TBD';
    }
    final start = _parseIsoDateOnly(startDate);
    final end = _parseIsoDateOnly(endDate);
    if (start == null || end == null) {
      return '$startDate - $endDate';
    }

    final sameYear = start.year == end.year;
    final startFmt = (sameYear ? DateFormat('MMM d') : DateFormat('MMM d, yyyy')).format(start);
    final endFmt = DateFormat('MMM d, yyyy').format(end);
    return '$startFmt – $endFmt';
  }

  static int getTripDurationDays(String? startDate, String? endDate) {
    final start = _parseIsoDateOnly(startDate);
    final end = _parseIsoDateOnly(endDate);
    if (start == null || end == null) return 1;
    final diff = end.difference(start).inDays + 1;
    return diff < 1 ? 1 : diff;
  }

  static String getInitials(String name) {
    final cleaned = name.trim();
    if (cleaned.isEmpty) return 'W';
    final parts = cleaned.split(RegExp(r'\s+'));
    if (parts.length == 1) {
      return parts.first.substring(0, parts.first.length >= 2 ? 2 : 1).toUpperCase();
    }
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }
}
