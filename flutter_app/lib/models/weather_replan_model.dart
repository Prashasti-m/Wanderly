int _asInt(dynamic value, {int fallback = 0}) {
  if (value is num) return value.round();
  return int.tryParse('${value ?? ''}') ?? fallback;
}

class WeatherForecastDayModel {
  final String date;
  final String condition;
  final String source;
  final double? tempMinC;
  final double? tempMaxC;
  final double? rainProbabilityMax;

  const WeatherForecastDayModel({
    required this.date,
    this.condition = '',
    this.source = 'live_forecast',
    this.tempMinC,
    this.tempMaxC,
    this.rainProbabilityMax,
  });

  bool get isSeasonal => source == 'historical_seasonal_average';

  factory WeatherForecastDayModel.fromJson(Map<String, dynamic> json) {
    final tMin = json['tempMinC'];
    final tMax = json['tempMaxC'];
    final rain = json['rainProbabilityMax'];
    return WeatherForecastDayModel(
      date: (json['date'] ?? '').toString(),
      condition: (json['condition'] ?? '').toString(),
      source: (json['source'] ?? 'live_forecast').toString(),
      tempMinC: tMin is num ? tMin.toDouble() : double.tryParse('${tMin ?? ''}'),
      tempMaxC: tMax is num ? tMax.toDouble() : double.tryParse('${tMax ?? ''}'),
      rainProbabilityMax:
          rain is num ? rain.toDouble() : double.tryParse('${rain ?? ''}'),
    );
  }
}

class WeatherOverviewModel {
  final String weatherSummary;
  final String weatherMetaLabel;
  final List<WeatherForecastDayModel> daily;

  const WeatherOverviewModel({
    this.weatherSummary = '',
    this.weatherMetaLabel = '',
    this.daily = const [],
  });

  factory WeatherOverviewModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const WeatherOverviewModel();
    final meta = json['weatherMeta'] is Map<String, dynamic>
        ? json['weatherMeta'] as Map<String, dynamic>
        : const <String, dynamic>{};
    return WeatherOverviewModel(
      weatherSummary: (json['weatherSummary'] ?? '').toString(),
      weatherMetaLabel: (meta['label'] ?? '').toString(),
      daily: (json['daily'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(WeatherForecastDayModel.fromJson)
              .toList() ??
          const [],
    );
  }
}

class WeatherImpactCountsModel {
  final int high;
  final int medium;
  final int low;
  final int noImpact;

  const WeatherImpactCountsModel({
    this.high = 0,
    this.medium = 0,
    this.low = 0,
    this.noImpact = 0,
  });

  int get affectedCount => high + medium + low;

  factory WeatherImpactCountsModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const WeatherImpactCountsModel();
    return WeatherImpactCountsModel(
      high: _asInt(json['high']),
      medium: _asInt(json['medium']),
      low: _asInt(json['low']),
      noImpact: _asInt(json['noImpact']),
    );
  }
}

class WeatherImpactActivityModel {
  final String activityId;
  final int day;
  final String date;
  final String slot;
  final String title;
  final String location;
  final String startTime;
  final String endTime;
  final String duration;
  final int cost;
  final String impactLevel; // High | Medium | Low | No Impact
  final String weatherCondition;
  final String weatherSource;
  final String weatherSourceLabel;
  final WeatherForecastDayModel? dayForecast;
  final String explanation;
  final String recommendedAction;

  const WeatherImpactActivityModel({
    required this.activityId,
    required this.day,
    this.date = '',
    this.slot = '',
    required this.title,
    this.location = '',
    this.startTime = '',
    this.endTime = '',
    this.duration = '',
    this.cost = 0,
    this.impactLevel = 'No Impact',
    this.weatherCondition = '',
    this.weatherSource = 'live_forecast',
    this.weatherSourceLabel = '',
    this.dayForecast,
    this.explanation = '',
    this.recommendedAction = '',
  });

  bool get isSeasonal => weatherSource == 'historical_seasonal_average';

  factory WeatherImpactActivityModel.fromJson(Map<String, dynamic> json) {
    return WeatherImpactActivityModel(
      activityId: (json['activityId'] ?? '').toString(),
      day: _asInt(json['day'], fallback: 1),
      date: (json['date'] ?? '').toString(),
      slot: (json['slot'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      location: (json['location'] ?? '').toString(),
      startTime: (json['startTime'] ?? '').toString(),
      endTime: (json['endTime'] ?? '').toString(),
      duration: (json['duration'] ?? '').toString(),
      cost: _asInt(json['cost']),
      impactLevel: (json['impactLevel'] ?? 'No Impact').toString(),
      weatherCondition: (json['weatherCondition'] ?? '').toString(),
      weatherSource: (json['weatherSource'] ?? 'live_forecast').toString(),
      weatherSourceLabel: (json['weatherSourceLabel'] ?? '').toString(),
      dayForecast: json['dayForecast'] is Map<String, dynamic>
          ? WeatherForecastDayModel.fromJson(
              json['dayForecast'] as Map<String, dynamic>,
            )
          : null,
      explanation: (json['explanation'] ?? '').toString(),
      recommendedAction: (json['recommendedAction'] ?? '').toString(),
    );
  }
}

class WeatherImpactResultModel {
  final WeatherOverviewModel weather;
  final bool weatherAvailable;
  final String weatherBasis;
  final String weatherBasisLabel;
  final String weatherBasisNote;
  final bool isHistoricalSeasonal;
  final String summary;
  final List<WeatherImpactActivityModel> activities;
  final WeatherImpactCountsModel impactCounts;

  const WeatherImpactResultModel({
    this.weather = const WeatherOverviewModel(),
    this.weatherAvailable = false,
    this.weatherBasis = 'unavailable',
    this.weatherBasisLabel = '',
    this.weatherBasisNote = '',
    this.isHistoricalSeasonal = false,
    this.summary = '',
    this.activities = const [],
    this.impactCounts = const WeatherImpactCountsModel(),
  });

  String get basisBadgeText => switch (weatherBasis) {
        'live_forecast' => 'Live Forecast',
        'mixed_forecast_and_seasonal' => 'Mixed: Live + Seasonal Avg',
        _ => 'Historical Seasonal Avg',
      };

  factory WeatherImpactResultModel.fromJson(Map<String, dynamic> json) {
    return WeatherImpactResultModel(
      weather: WeatherOverviewModel.fromJson(
        json['weather'] is Map<String, dynamic>
            ? json['weather'] as Map<String, dynamic>
            : null,
      ),
      weatherAvailable: json['weatherAvailable'] == true,
      weatherBasis: (json['weatherBasis'] ?? 'unavailable').toString(),
      weatherBasisLabel: (json['weatherBasisLabel'] ?? '').toString(),
      weatherBasisNote: (json['weatherBasisNote'] ?? '').toString(),
      isHistoricalSeasonal: json['isHistoricalSeasonal'] == true,
      summary: (json['summary'] ?? '').toString(),
      activities: (json['activities'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(WeatherImpactActivityModel.fromJson)
              .toList() ??
          const [],
      impactCounts: WeatherImpactCountsModel.fromJson(
        json['impactCounts'] is Map<String, dynamic>
            ? json['impactCounts'] as Map<String, dynamic>
            : null,
      ),
    );
  }
}

class ReplanActivitySummaryModel {
  final String id;
  final String slot;
  final String title;
  final String location;
  final String description;
  final int cost;
  final String duration;

  const ReplanActivitySummaryModel({
    this.id = '',
    this.slot = '',
    this.title = '',
    this.location = '',
    this.description = '',
    this.cost = 0,
    this.duration = '',
  });

  factory ReplanActivitySummaryModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const ReplanActivitySummaryModel();
    return ReplanActivitySummaryModel(
      id: (json['id'] ?? '').toString(),
      slot: (json['slot'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      location: (json['location'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      cost: _asInt(json['cost']),
      duration: (json['duration'] ?? '').toString(),
    );
  }
}

class ReplanAlternativeModel {
  final String placeId;
  final String sourceUrl;
  final String title;
  final String location;
  final String address;
  final String description;
  final int estimatedCostPerPersonINR;
  final int visitDurationMinutes;
  final String duration;
  final String openingHours;

  const ReplanAlternativeModel({
    this.placeId = '',
    this.sourceUrl = '',
    this.title = '',
    this.location = '',
    this.address = '',
    this.description = '',
    this.estimatedCostPerPersonINR = 0,
    this.visitDurationMinutes = 0,
    this.duration = '',
    this.openingHours = '',
  });

  factory ReplanAlternativeModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const ReplanAlternativeModel();
    return ReplanAlternativeModel(
      placeId: (json['placeId'] ?? '').toString(),
      sourceUrl: (json['sourceUrl'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      location: (json['location'] ?? '').toString(),
      address: (json['address'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      estimatedCostPerPersonINR: _asInt(json['estimatedCostPerPersonINR']),
      visitDurationMinutes: _asInt(json['visitDurationMinutes']),
      duration: (json['duration'] ?? '').toString(),
      openingHours: (json['openingHours'] ?? '').toString(),
    );
  }
}

class ReplanSuggestionModel {
  final String activityId;
  final int day;
  final String date;
  final String slot;
  final String suggestionToken;
  final ReplanActivitySummaryModel originalActivity;
  final String weatherCondition;
  final String weatherSource;
  final String weatherSourceLabel;
  final String reasonForChange;
  final ReplanAlternativeModel suggestedAlternative;
  final String explanation;

  const ReplanSuggestionModel({
    required this.activityId,
    required this.day,
    this.date = '',
    this.slot = '',
    required this.suggestionToken,
    this.originalActivity = const ReplanActivitySummaryModel(),
    this.weatherCondition = '',
    this.weatherSource = 'live_forecast',
    this.weatherSourceLabel = '',
    this.reasonForChange = '',
    this.suggestedAlternative = const ReplanAlternativeModel(),
    this.explanation = '',
  });

  bool get isSeasonal => weatherSource == 'historical_seasonal_average';

  Map<String, dynamic> toApplyPayload() => {
        'activityId': activityId,
        'day': day,
        'suggestionToken': suggestionToken,
      };

  factory ReplanSuggestionModel.fromJson(Map<String, dynamic> json) {
    return ReplanSuggestionModel(
      activityId: (json['activityId'] ?? '').toString(),
      day: _asInt(json['day'], fallback: 1),
      date: (json['date'] ?? '').toString(),
      slot: (json['slot'] ?? '').toString(),
      suggestionToken: (json['suggestionToken'] ?? '').toString(),
      originalActivity: ReplanActivitySummaryModel.fromJson(
        json['originalActivity'] is Map<String, dynamic>
            ? json['originalActivity'] as Map<String, dynamic>
            : null,
      ),
      weatherCondition: (json['weatherCondition'] ?? '').toString(),
      weatherSource: (json['weatherSource'] ?? 'live_forecast').toString(),
      weatherSourceLabel: (json['weatherSourceLabel'] ?? '').toString(),
      reasonForChange: (json['reasonForChange'] ?? '').toString(),
      suggestedAlternative: ReplanAlternativeModel.fromJson(
        json['suggestedAlternative'] is Map<String, dynamic>
            ? json['suggestedAlternative'] as Map<String, dynamic>
            : null,
      ),
      explanation: (json['explanation'] ?? '').toString(),
    );
  }
}

class ItineraryReplanResultModel {
  final WeatherOverviewModel weather;
  final bool weatherAvailable;
  final String weatherBasis;
  final String weatherBasisLabel;
  final String weatherBasisNote;
  final bool isHistoricalSeasonal;
  final String summary;
  final List<ReplanSuggestionModel> suggestions;

  const ItineraryReplanResultModel({
    this.weather = const WeatherOverviewModel(),
    this.weatherAvailable = false,
    this.weatherBasis = 'unavailable',
    this.weatherBasisLabel = '',
    this.weatherBasisNote = '',
    this.isHistoricalSeasonal = false,
    this.summary = '',
    this.suggestions = const [],
  });

  String get basisBadgeText => switch (weatherBasis) {
        'live_forecast' => 'Live Forecast',
        'mixed_forecast_and_seasonal' => 'Mixed: Live + Seasonal Avg',
        _ => 'Historical Seasonal Avg',
      };

  factory ItineraryReplanResultModel.fromJson(Map<String, dynamic> json) {
    return ItineraryReplanResultModel(
      weather: WeatherOverviewModel.fromJson(
        json['weather'] is Map<String, dynamic>
            ? json['weather'] as Map<String, dynamic>
            : null,
      ),
      weatherAvailable: json['weatherAvailable'] == true,
      weatherBasis: (json['weatherBasis'] ?? 'unavailable').toString(),
      weatherBasisLabel: (json['weatherBasisLabel'] ?? '').toString(),
      weatherBasisNote: (json['weatherBasisNote'] ?? '').toString(),
      isHistoricalSeasonal: json['isHistoricalSeasonal'] == true,
      summary: (json['summary'] ?? '').toString(),
      suggestions: (json['suggestions'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(ReplanSuggestionModel.fromJson)
              .toList() ??
          const [],
    );
  }
}
