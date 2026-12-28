class PackingItemModel {
  static const List<String> categories = [
    'Clothing',
    'Travel Essentials',
    'Electronics',
    'Personal Care',
    'Documents',
  ];

  final String id;
  final String name;
  final String category;
  final bool packed;
  final String source; // weather | climate | activity | ai | user | default
  final String reason;

  const PackingItemModel({
    required this.id,
    required this.name,
    this.category = 'Travel Essentials',
    this.packed = false,
    this.source = 'user',
    this.reason = '',
  });

  factory PackingItemModel.fromJson(Map<String, dynamic> json) {
    return PackingItemModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      category: (json['category'] ?? 'Travel Essentials').toString(),
      packed: json['packed'] == true,
      source: (json['source'] ?? 'user').toString(),
      reason: (json['reason'] ?? '').toString(),
    );
  }
}

class WeatherMetaModel {
  final String source; // live_forecast | historical_seasonal_average | mixed_forecast_and_seasonal | unavailable
  final String label;
  final double? tempMinC;
  final double? tempMaxC;
  final double? precipitationMm;
  final double? rainProbabilityMax;
  final double? uvIndexMax;
  final double? windSpeedMaxKmh;
  final int forecastDays;
  final int historicalDays;
  final String attribution;

  const WeatherMetaModel({
    this.source = 'unavailable',
    this.label = 'Weather unavailable',
    this.tempMinC,
    this.tempMaxC,
    this.precipitationMm,
    this.rainProbabilityMax,
    this.uvIndexMax,
    this.windSpeedMaxKmh,
    this.forecastDays = 0,
    this.historicalDays = 0,
    this.attribution = 'Open-Meteo',
  });

  bool get hasTemps => tempMinC != null && tempMaxC != null;

  static double? _asNullableDouble(dynamic value) {
    if (value == null) return null;
    if (value is num && value.isFinite) return value.toDouble();
    final parsed = double.tryParse('$value');
    return (parsed != null && parsed.isFinite) ? parsed : null;
  }

  factory WeatherMetaModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const WeatherMetaModel();
    return WeatherMetaModel(
      source: (json['source'] ?? 'unavailable').toString(),
      label: (json['label'] ?? 'Weather unavailable').toString(),
      tempMinC: _asNullableDouble(json['tempMinC']),
      tempMaxC: _asNullableDouble(json['tempMaxC']),
      precipitationMm: _asNullableDouble(json['precipitationMm']),
      rainProbabilityMax: _asNullableDouble(json['rainProbabilityMax']),
      uvIndexMax: _asNullableDouble(json['uvIndexMax']),
      windSpeedMaxKmh: _asNullableDouble(json['windSpeedMaxKmh']),
      forecastDays: (json['forecastDays'] is num) ? (json['forecastDays'] as num).toInt() : 0,
      historicalDays: (json['historicalDays'] is num) ? (json['historicalDays'] as num).toInt() : 0,
      attribution: (json['attribution'] ?? 'Open-Meteo').toString(),
    );
  }
}
