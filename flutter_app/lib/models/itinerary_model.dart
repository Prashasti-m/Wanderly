int _asInt(dynamic value, {int fallback = 0}) {
  if (value is num) return value.round();
  return int.tryParse('${value ?? ''}') ?? fallback;
}

double _asDouble(dynamic value, {double fallback = 0}) {
  if (value is num) return value.toDouble();
  return double.tryParse('${value ?? ''}') ?? fallback;
}

List<String> _asStringList(dynamic value) {
  if (value is! List) return const [];
  return value.map((e) => e.toString()).where((s) => s.trim().isNotEmpty).toList();
}

List<double> _asCoords(dynamic value) {
  if (value is! List || value.length < 2) return const [];
  final lat = value[0];
  final lng = value[1];
  if (lat is num && lng is num) {
    return [lat.toDouble(), lng.toDouble()];
  }
  return const [];
}

class ActivityModel {
  final String id;
  final String slot;
  final String title;
  final String location;
  final String address;
  final String description;
  final String startTime;
  final String endTime;
  final String openingHours;
  final String operatingDays;
  final int cost;
  final String priceStatus; // 'verified' | 'estimated' | 'unavailable'
  final String priceNote;
  final String duration;
  final int visitDurationMinutes;
  final int travelTimeMinutes;
  final double travelDistanceKm;
  final String travelEstimateSource;
  final String travelFrom;
  final bool aiRecommended;
  final String image;
  final String imageAttribution;
  final String imageLicense;
  final String imageSourceUrl;
  final List<double> coords;
  final String sourceId;
  final String sourceUrl;

  const ActivityModel({
    required this.id,
    this.slot = 'Morning',
    required this.title,
    this.location = '',
    this.address = '',
    this.description = '',
    this.startTime = '',
    this.endTime = '',
    this.openingHours = '',
    this.operatingDays = '',
    this.cost = 0,
    this.priceStatus = 'estimated',
    this.priceNote = '',
    this.duration = '',
    this.visitDurationMinutes = 0,
    this.travelTimeMinutes = 0,
    this.travelDistanceKm = 0,
    this.travelEstimateSource = '',
    this.travelFrom = '',
    this.aiRecommended = false,
    this.image = '',
    this.imageAttribution = '',
    this.imageLicense = '',
    this.imageSourceUrl = '',
    this.coords = const [],
    this.sourceId = '',
    this.sourceUrl = '',
  });

  String get displayLocation => address.trim().isNotEmpty ? address.trim() : location.trim();

  String get displayOpeningHours =>
      openingHours.trim().isNotEmpty ? openingHours.trim() : 'Hours not verified';

  String get displayDuration {
    if (duration.trim().isNotEmpty) return duration.trim();
    if (visitDurationMinutes > 0) {
      if (visitDurationMinutes >= 60 && visitDurationMinutes % 60 == 0) {
        return '${visitDurationMinutes ~/ 60}h';
      }
      if (visitDurationMinutes > 60) {
        return '${visitDurationMinutes ~/ 60}h ${visitDurationMinutes % 60}m';
      }
      return '$visitDurationMinutes min';
    }
    return '';
  }

  String get displayTimeRange {
    if (startTime.trim().isNotEmpty && endTime.trim().isNotEmpty) {
      return '${startTime.trim()} – ${endTime.trim()}';
    }
    return startTime.trim();
  }

  factory ActivityModel.fromJson(Map<String, dynamic> json) {
    final rawStatus = (json['priceStatus'] ?? 'estimated').toString();
    final priceStatus = (rawStatus == 'verified' || rawStatus == 'estimated' || rawStatus == 'unavailable')
        ? rawStatus
        : 'estimated';

    return ActivityModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      slot: (json['slot'] ?? 'Morning').toString(),
      title: (json['title'] ?? 'Activity').toString(),
      location: (json['location'] ?? '').toString(),
      address: (json['address'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      startTime: (json['startTime'] ?? '').toString(),
      endTime: (json['endTime'] ?? '').toString(),
      openingHours: (json['openingHours'] ?? '').toString(),
      operatingDays: (json['operatingDays'] ?? '').toString(),
      cost: _asInt(json['cost']),
      priceStatus: priceStatus,
      priceNote: (json['priceNote'] ?? '').toString(),
      duration: (json['duration'] ?? '').toString(),
      visitDurationMinutes: _asInt(json['visitDurationMinutes']),
      travelTimeMinutes: _asInt(json['travelTimeMinutes']),
      travelDistanceKm: _asDouble(json['travelDistanceKm']),
      travelEstimateSource: (json['travelEstimateSource'] ?? '').toString(),
      travelFrom: (json['travelFrom'] ?? '').toString(),
      aiRecommended: json['aiRecommended'] == true,
      image: (json['image'] ?? '').toString(),
      imageAttribution: (json['imageAttribution'] ?? '').toString(),
      imageLicense: (json['imageLicense'] ?? '').toString(),
      imageSourceUrl: (json['imageSourceUrl'] ?? '').toString(),
      coords: _asCoords(json['coords']),
      sourceId: (json['sourceId'] ?? '').toString(),
      sourceUrl: (json['sourceUrl'] ?? '').toString(),
    );
  }
}

class FoodRecommendationModel {
  final String name;
  final String location;
  final String cuisine;
  final String openingHours;
  final String mealType;
  final String recommendation;

  const FoodRecommendationModel({
    required this.name,
    this.location = '',
    this.cuisine = '',
    this.openingHours = '',
    this.mealType = '',
    this.recommendation = '',
  });

  factory FoodRecommendationModel.fromJson(Map<String, dynamic> json) {
    return FoodRecommendationModel(
      name: (json['name'] ?? '').toString(),
      location: (json['location'] ?? '').toString(),
      cuisine: (json['cuisine'] ?? '').toString(),
      openingHours: (json['openingHours'] ?? '').toString(),
      mealType: (json['mealType'] ?? '').toString(),
      recommendation: (json['recommendation'] ?? '').toString(),
    );
  }
}

class MealBreakModel {
  final String meal;
  final String timeWindow;
  final String note;

  const MealBreakModel({
    this.meal = '',
    this.timeWindow = '',
    this.note = '',
  });

  factory MealBreakModel.fromJson(Map<String, dynamic> json) {
    return MealBreakModel(
      meal: (json['meal'] ?? '').toString(),
      timeWindow: (json['timeWindow'] ?? '').toString(),
      note: (json['note'] ?? '').toString(),
    );
  }
}

class BudgetBreakdownModel {
  final int accommodation;
  final int food;
  final int transport;
  final int activities;
  final int miscellaneous;
  final int total;

  const BudgetBreakdownModel({
    this.accommodation = 0,
    this.food = 0,
    this.transport = 0,
    this.activities = 0,
    this.miscellaneous = 0,
    this.total = 0,
  });

  factory BudgetBreakdownModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const BudgetBreakdownModel();
    final acc = _asInt(json['accommodation']);
    final food = _asInt(json['food']);
    final trans = _asInt(json['transport']);
    final act = _asInt(json['activities']);
    final misc = _asInt(json['miscellaneous']);
    final rawTotal = _asInt(json['total']);
    return BudgetBreakdownModel(
      accommodation: acc,
      food: food,
      transport: trans,
      activities: act,
      miscellaneous: misc,
      total: rawTotal > 0 ? rawTotal : (acc + food + trans + act + misc),
    );
  }
}

class ItineraryDayModel {
  final int day;
  final String date;
  final String title;
  final String aiNote;
  final String paceNote;
  final List<ActivityModel> activities;
  final List<FoodRecommendationModel> foodRecommendations;
  final List<MealBreakModel> mealBreaks;
  final BudgetBreakdownModel budgetBreakdown;

  const ItineraryDayModel({
    required this.day,
    this.date = '',
    required this.title,
    this.aiNote = '',
    this.paceNote = '',
    this.activities = const [],
    this.foodRecommendations = const [],
    this.mealBreaks = const [],
    this.budgetBreakdown = const BudgetBreakdownModel(),
  });

  int get estimatedDayCost => budgetBreakdown.total > 0
      ? budgetBreakdown.total
      : activities.fold<int>(0, (sum, a) => sum + (a.priceStatus == 'unavailable' ? 0 : a.cost));

  bool isPastRelativeTo(DateTime utcToday) {
    final trimmed = date.trim();
    if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(trimmed)) return false;
    final todayIso =
        '${utcToday.year.toString().padLeft(4, '0')}-${utcToday.month.toString().padLeft(2, '0')}-${utcToday.day.toString().padLeft(2, '0')}';
    return trimmed.compareTo(todayIso) < 0;
  }

  List<ActivityModel> activitiesForSlot(String slot) {
    final normalized = slot.trim().toLowerCase();
    return activities.where((a) => a.slot.trim().toLowerCase() == normalized).toList();
  }

  factory ItineraryDayModel.fromJson(Map<String, dynamic> json) {
    return ItineraryDayModel(
      day: _asInt(json['day'], fallback: 1),
      date: (json['date'] ?? '').toString(),
      title: (json['title'] ?? 'Day').toString(),
      aiNote: (json['aiNote'] ?? '').toString(),
      paceNote: (json['paceNote'] ?? '').toString(),
      activities: (json['activities'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(ActivityModel.fromJson)
              .toList() ??
          const [],
      foodRecommendations: (json['foodRecommendations'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(FoodRecommendationModel.fromJson)
              .toList() ??
          const [],
      mealBreaks: (json['mealBreaks'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(MealBreakModel.fromJson)
              .toList() ??
          const [],
      budgetBreakdown: BudgetBreakdownModel.fromJson(
        json['budgetBreakdown'] is Map<String, dynamic>
            ? json['budgetBreakdown'] as Map<String, dynamic>
            : null,
      ),
    );
  }
}

class ItineraryMetaModel {
  final String status; // 'Preliminary' | 'Group Personalized' | 'Finalized'
  final String generatedAt;
  final List<String> preferenceMemberIds;
  final List<String> preferenceMemberNames;
  final int preferenceMemberCount;
  final int groupSize;
  final int perPersonBudget;
  final int totalBudget;
  final BudgetBreakdownModel budgetBreakdown;
  final String transportCostBasis;
  final String priceBasis;
  final String sourceAttribution;
  final String limitedAttractionsNotice;
  final String weatherNote;
  final int version;
  final String? modifiedAtRaw;
  final bool needsRegeneration;
  final String staleReason;
  final int voteCount;
  final List<String> approvedBy;

  const ItineraryMetaModel({
    this.status = 'Preliminary',
    this.generatedAt = '',
    this.preferenceMemberIds = const [],
    this.preferenceMemberNames = const [],
    this.preferenceMemberCount = 0,
    this.groupSize = 1,
    this.perPersonBudget = 0,
    this.totalBudget = 0,
    this.budgetBreakdown = const BudgetBreakdownModel(),
    this.transportCostBasis = '',
    this.priceBasis = 'Estimated only; prices are not live.',
    this.sourceAttribution = 'OpenStreetMap contributors',
    this.limitedAttractionsNotice = '',
    this.weatherNote = '',
    this.version = 0,
    this.modifiedAtRaw,
    this.needsRegeneration = false,
    this.staleReason = '',
    this.voteCount = 0,
    this.approvedBy = const [],
  });

  bool get isFinalized => status == 'Finalized';

  factory ItineraryMetaModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const ItineraryMetaModel();
    final rawModified = json['modifiedAt'];
    String? modifiedIso;
    if (rawModified != null && rawModified.toString().trim().isNotEmpty) {
      final parsed = DateTime.tryParse(rawModified.toString());
      modifiedIso = parsed != null ? parsed.toUtc().toIso8601String() : rawModified.toString();
    }

    return ItineraryMetaModel(
      status: (json['status'] ?? 'Preliminary').toString(),
      generatedAt: (json['generatedAt'] ?? '').toString(),
      preferenceMemberIds: _asStringList(json['preferenceMemberIds']),
      preferenceMemberNames: _asStringList(json['preferenceMemberNames']),
      preferenceMemberCount: _asInt(json['preferenceMemberCount']),
      groupSize: _asInt(json['groupSize'], fallback: 1),
      perPersonBudget: _asInt(json['perPersonBudget']),
      totalBudget: _asInt(json['totalBudget']),
      budgetBreakdown: BudgetBreakdownModel.fromJson(
        json['budgetBreakdown'] is Map<String, dynamic>
            ? json['budgetBreakdown'] as Map<String, dynamic>
            : null,
      ),
      transportCostBasis: (json['transportCostBasis'] ?? '').toString(),
      priceBasis: (json['priceBasis'] ?? 'Estimated only; prices are not live.').toString(),
      sourceAttribution: (json['sourceAttribution'] ?? 'OpenStreetMap contributors').toString(),
      limitedAttractionsNotice: (json['limitedAttractionsNotice'] ?? '').toString(),
      weatherNote: (json['weatherNote'] ?? '').toString(),
      version: _asInt(json['version']),
      modifiedAtRaw: modifiedIso,
      needsRegeneration: json['needsRegeneration'] == true,
      staleReason: (json['staleReason'] ?? '').toString(),
      voteCount: _asInt(json['voteCount']),
      approvedBy: _asStringList(json['approvedBy']),
    );
  }
}

class ItineraryVersionModel {
  final int version;
  final String status;
  final String generatedAt;
  final String savedAt;
  final String reason;
  final List<String> preferenceMemberNames;
  final int preferenceMemberCount;
  final int groupSize;
  final int perPersonBudget;
  final int totalBudget;
  final BudgetBreakdownModel budgetBreakdown;
  final String sourceAttribution;
  final List<ItineraryDayModel> days;

  const ItineraryVersionModel({
    required this.version,
    this.status = 'Preliminary',
    this.generatedAt = '',
    this.savedAt = '',
    this.reason = '',
    this.preferenceMemberNames = const [],
    this.preferenceMemberCount = 0,
    this.groupSize = 1,
    this.perPersonBudget = 0,
    this.totalBudget = 0,
    this.budgetBreakdown = const BudgetBreakdownModel(),
    this.sourceAttribution = 'OpenStreetMap contributors',
    this.days = const [],
  });

  factory ItineraryVersionModel.fromJson(Map<String, dynamic> json) {
    return ItineraryVersionModel(
      version: _asInt(json['version'], fallback: 1),
      status: (json['status'] ?? 'Preliminary').toString(),
      generatedAt: (json['generatedAt'] ?? '').toString(),
      savedAt: (json['savedAt'] ?? '').toString(),
      reason: (json['reason'] ?? '').toString(),
      preferenceMemberNames: _asStringList(json['preferenceMemberNames']),
      preferenceMemberCount: _asInt(json['preferenceMemberCount']),
      groupSize: _asInt(json['groupSize'], fallback: 1),
      perPersonBudget: _asInt(json['perPersonBudget']),
      totalBudget: _asInt(json['totalBudget']),
      budgetBreakdown: BudgetBreakdownModel.fromJson(
        json['budgetBreakdown'] is Map<String, dynamic>
            ? json['budgetBreakdown'] as Map<String, dynamic>
            : null,
      ),
      sourceAttribution: (json['sourceAttribution'] ?? 'OpenStreetMap contributors').toString(),
      days: (json['days'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(ItineraryDayModel.fromJson)
              .toList() ??
          const [],
    );
  }
}

class TripInvitationItemModel {
  final String id;
  final String email;
  final String status;
  final String deliveryStatus;
  final String deliveryError;
  final String invitedByName;
  final DateTime? expiresAt;
  final DateTime? acceptedAt;

  const TripInvitationItemModel({
    required this.id,
    required this.email,
    this.status = 'Pending',
    this.deliveryStatus = 'sent',
    this.deliveryError = '',
    this.invitedByName = '',
    this.expiresAt,
    this.acceptedAt,
  });

  factory TripInvitationItemModel.fromJson(Map<String, dynamic> json) {
    return TripInvitationItemModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      status: (json['status'] ?? 'Pending').toString(),
      deliveryStatus: (json['deliveryStatus'] ?? 'sent').toString(),
      deliveryError: (json['deliveryError'] ?? '').toString(),
      invitedByName: (json['invitedByName'] ?? '').toString(),
      expiresAt: DateTime.tryParse((json['expiresAt'] ?? '').toString()),
      acceptedAt: DateTime.tryParse((json['acceptedAt'] ?? '').toString()),
    );
  }
}
