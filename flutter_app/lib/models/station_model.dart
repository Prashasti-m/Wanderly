enum StationType {
  fuel,
  ev;

  String get apiValue => this == StationType.ev ? 'ev' : 'fuel';

  String get label =>
      this == StationType.ev ? 'EV Charging' : 'Fuel Stations';

  String get shortLabel => this == StationType.ev ? 'EV' : 'Fuel';
}

double? _toDouble(dynamic value) {
  if (value == null || value == '') return null;
  if (value is num && value.isFinite) return value.toDouble();
  final parsed = double.tryParse('$value');
  return (parsed != null && parsed.isFinite) ? parsed : null;
}

int? _toInt(dynamic value) {
  final d = _toDouble(value);
  return d?.round();
}

List<String> _toStrList(dynamic value) {
  if (value is! List) return const [];
  return value
      .map((e) => e.toString().trim())
      .where((s) => s.isNotEmpty)
      .toList();
}

class FuelPriceEntry {
  final String type;
  final double price;
  final String currency;

  const FuelPriceEntry({
    required this.type,
    required this.price,
    this.currency = 'INR',
  });

  factory FuelPriceEntry.fromJson(Map<String, dynamic> json) {
    return FuelPriceEntry(
      type: (json['type'] ?? 'Fuel').toString(),
      price: _toDouble(json['price']) ?? 0,
      currency: (json['currency'] ?? 'INR').toString(),
    );
  }
}

class StationModel {
  final String id;
  final String name;
  final StationType type;
  final double lat;
  final double lng;
  final double distanceKm;
  final String address;
  final bool? openNow;
  final String openingHours;
  final String operator;
  final List<String> fuelTypes;
  final List<FuelPriceEntry> fuelPrices;
  final List<String> connectors;
  final int? connectorCount;
  final int? availableConnectors;
  final String mapsUri;
  final String source;

  const StationModel({
    required this.id,
    required this.name,
    required this.type,
    required this.lat,
    required this.lng,
    required this.distanceKm,
    this.address = '',
    this.openNow,
    this.openingHours = '',
    this.operator = '',
    this.fuelTypes = const [],
    this.fuelPrices = const [],
    this.connectors = const [],
    this.connectorCount,
    this.availableConnectors,
    this.mapsUri = '',
    this.source = '',
  });

  String get formattedDistance {
    if (distanceKm < 1.0) {
      return '${(distanceKm * 1000).round()} m';
    }
    return '${distanceKm.toStringAsFixed(1)} km';
  }

  factory StationModel.fromJson(Map<String, dynamic> json) {
    final rawType = (json['type'] ?? 'fuel').toString().toLowerCase();
    return StationModel(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? (rawType == 'ev' ? 'EV Charging Station' : 'Fuel Station'))
          .toString(),
      type: rawType == 'ev' ? StationType.ev : StationType.fuel,
      lat: _toDouble(json['lat']) ?? 0,
      lng: _toDouble(json['lng']) ?? 0,
      distanceKm: _toDouble(json['distanceKm']) ?? 0,
      address: (json['address'] ?? '').toString(),
      openNow: json['openNow'] is bool ? json['openNow'] as bool : null,
      openingHours: (json['openingHours'] ?? '').toString(),
      operator: (json['operator'] ?? '').toString(),
      fuelTypes: _toStrList(json['fuelTypes']),
      fuelPrices: (json['fuelPrices'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(FuelPriceEntry.fromJson)
              .toList() ??
          const [],
      connectors: _toStrList(json['connectors']),
      connectorCount: _toInt(json['connectorCount']),
      availableConnectors: _toInt(json['availableConnectors']),
      mapsUri: (json['mapsUri'] ?? '').toString(),
      source: (json['source'] ?? '').toString(),
    );
  }
}

class StationSearchResult {
  final StationType type;
  final int radiusMeters;
  final String provider;
  final List<StationModel> stations;

  const StationSearchResult({
    required this.type,
    required this.radiusMeters,
    required this.provider,
    required this.stations,
  });

  factory StationSearchResult.fromJson(Map<String, dynamic> json) {
    final rawType = (json['type'] ?? 'fuel').toString().toLowerCase();
    final rawStations = json['stations'];
    return StationSearchResult(
      type: rawType == 'ev' ? StationType.ev : StationType.fuel,
      radiusMeters: _toInt(json['radiusMeters']) ?? 5000,
      provider: (json['provider'] ?? '').toString(),
      stations: rawStations is List
          ? rawStations
              .whereType<Map<String, dynamic>>()
              .map(StationModel.fromJson)
              .toList()
          : const [],
    );
  }
}
