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
    if (parsed != null) {
      return DateFormat('MMM d, yyyy').format(parsed);
    }
    final raw = (dateStr ?? '').trim();
    if (raw.isEmpty) return 'Date TBD';
    final parsedDateTime = DateTime.tryParse(raw);
    if (parsedDateTime != null) {
      return DateFormat('MMM d, yyyy').format(parsedDateTime.toUtc());
    }
    return raw;
  }

  static String getUtcTodayIsoDate([DateTime? now]) {
    final utc = (now ?? DateTime.now()).toUtc();
    return '${utc.year.toString().padLeft(4, '0')}-${utc.month.toString().padLeft(2, '0')}-${utc.day.toString().padLeft(2, '0')}';
  }

  static String addDaysToIsoDate(String isoDate, int days) {
    final parsed = _parseIsoDateOnly(isoDate);
    if (parsed == null) return isoDate;
    final next = parsed.add(Duration(days: days));
    return '${next.year.toString().padLeft(4, '0')}-${next.month.toString().padLeft(2, '0')}-${next.day.toString().padLeft(2, '0')}';
  }

  static String getWeekdayLabel(String? isoDate) {
    final parsed = _parseIsoDateOnly(isoDate);
    if (parsed == null) return '';
    return DateFormat('EEEE').format(parsed);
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
