import 'expense_model.dart';
import 'itinerary_model.dart';
import 'packing_model.dart';
import 'transportation_model.dart';
import 'voting_place_model.dart';

class TripMember {
  /// User ID when available (`json['userId']`), falling back to `json['id']`.
  final String id;

  /// Backend `members[].id` used by `tripController` expense validation.
  final String memberId;
  final String name;
  final String email;
  final String role;
  final String avatarColor;
  final int? budget;
  final String vibe;
  final List<String> interests;
  final List<String> foodPreferences;
  final List<String> accommodationPreferences;
  final List<String> activityPreferences;
  final bool preferencesSubmitted;

  const TripMember({
    required this.id,
    this.memberId = '',
    required this.name,
    required this.email,
    this.role = 'Member',
    this.avatarColor = '#087E83',
    this.budget,
    this.vibe = '',
    this.interests = const [],
    this.foodPreferences = const [],
    this.accommodationPreferences = const [],
    this.activityPreferences = const [],
    this.preferencesSubmitted = false,
  });

  String get expenseMemberId => memberId.isNotEmpty ? memberId : id;

  bool get isOrganizer => role.trim().toLowerCase() == 'organizer';

  List<String> get vibesList => vibe
      .split(',')
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toList();

  factory TripMember.fromJson(Map<String, dynamic> json) {
    final rawBudget = json['budget'];
    final rawMemberId = (json['id'] ?? '').toString();
    final rawUserId = (json['userId'] ?? '').toString();
    final resolvedUserId = rawUserId.isNotEmpty ? rawUserId : rawMemberId;
    final resolvedMemberId = rawMemberId.isNotEmpty ? rawMemberId : resolvedUserId;
    return TripMember(
      id: resolvedUserId,
      memberId: resolvedMemberId,
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      role: (json['role'] ?? 'Member').toString(),
      avatarColor: (json['avatarColor'] ?? '#087E83').toString(),
      budget: rawBudget is num ? rawBudget.round() : int.tryParse('${rawBudget ?? ''}'),
      vibe: (json['vibe'] ?? '').toString(),
      interests: (json['interests'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      foodPreferences:
          (json['foodPreferences'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      accommodationPreferences:
          (json['accommodationPreferences'] as List?)?.map((e) => e.toString()).toList() ??
              const [],
      activityPreferences:
          (json['activityPreferences'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      preferencesSubmitted: json['preferencesSubmitted'] == true,
    );
  }
}

class TripNotification {
  final String id;
  final String tripId;
  final String tripName;
  final String title;
  final String message;
  final bool isRead;
  final DateTime? createdAt;

  const TripNotification({
    required this.id,
    required this.tripId,
    required this.tripName,
    required this.title,
    required this.message,
    this.isRead = false,
    this.createdAt,
  });

  factory TripNotification.fromJson(
    Map<String, dynamic> json, {
    required String tripId,
    required String tripName,
  }) {
    return TripNotification(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      tripId: tripId,
      tripName: tripName,
      title: (json['title'] ?? 'Trip update').toString(),
      message: (json['message'] ?? '').toString(),
      isRead: json['readAt'] != null,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
    );
  }
}

class TripModel {
  static const List<String> travelVibes = [
    'Adventure',
    'Relaxation',
    'Nature',
    'Food and Culture',
    'Shopping',
    'Luxury',
    'Budget Friendly',
  ];

  static const List<String> travelInterests = [
    'Street Food',
    'Hiking & Trails',
    'Museums & Art',
    'Beaches & Coast',
    'Local Markets',
    'Nightlife',
    'Photography',
    'Architecture',
    'Scenic Trains',
    'Wellness & Spa',
  ];

  static const List<String> foodPreferencesPresets = [
    'Local Street Food',
    'Vegetarian',
    'Vegan',
    'Seafood',
    'Fine Dining',
    'Cafes & Bakeries',
    'Halal',
    'Budget Eats',
  ];

  static const List<String> accommodationPreferencesPresets = [
    'Boutique Hotel',
    'Budget Stay',
    'Homestay',
    'Hostel',
    'Resort',
    'City Center',
    'Quiet Retreat',
  ];

  static const List<String> activityPreferencesPresets = [
    'Heritage Walks',
    'Museum Tours',
    'Nature & Parks',
    'Food Crawls',
    'Adventure Sports',
    'Sunrise & Sunset Spots',
    'Shopping & Crafts',
    'Boat & Lake Tours',
  ];

  final String id;
  final String createdBy;
  final String updatedAtRaw;
  final String name;
  final String description;
  final String startingLocation;
  final String destination;
  final String startDate;
  final String endDate;
  final int expectedMembers;
  final int budgetPerPerson;
  final String vibe;
  final List<String> interests;
  final String coverImage;
  final String status;
  final String completedAt;
  final bool archivedManually;
  final String duplicatedFrom;
  final String weatherSummary;
  final String weatherLabel;
  final String weatherAttribution;
  final WeatherMetaModel weatherMeta;
  final List<double> centerCoords;
  final String centerDestination;
  final List<TripMember> members;
  final int submittedPreferencesCount;
  final int totalGroupBudget;
  final int itineraryDaysCount;
  final int expensesCount;
  final double totalExpenses;
  final List<ExpenseModel> expenses;
  final List<VotingPlaceModel> votingPlaces;
  final List<PackingItemModel> packingList;
  final TransportationPlanModel transportationPlan;
  final int packingTotalCount;
  final int packingPackedCount;
  final String generationStatus;
  final String generationError;
  final Map<String, dynamic>? budgetRecommendation;
  final List<ItineraryDayModel> itinerary;
  final ItineraryMetaModel itineraryMeta;
  final List<ItineraryVersionModel> itineraryVersions;
  final List<TripNotification> notifications;
  final int unreadNotificationCount;

  const TripModel({
    required this.id,
    this.createdBy = '',
    this.updatedAtRaw = '',
    required this.name,
    this.description = '',
    this.startingLocation = '',
    required this.destination,
    required this.startDate,
    required this.endDate,
    this.expectedMembers = 1,
    this.budgetPerPerson = 0,
    this.vibe = 'Food and Culture',
    this.interests = const [],
    this.coverImage = '',
    this.status = 'Planning',
    this.completedAt = '',
    this.archivedManually = false,
    this.duplicatedFrom = '',
    this.weatherSummary = '',
    this.weatherLabel = '',
    this.weatherAttribution = 'Open-Meteo',
    this.weatherMeta = const WeatherMetaModel(),
    this.centerCoords = const [],
    this.centerDestination = '',
    this.members = const [],
    this.submittedPreferencesCount = 0,
    this.totalGroupBudget = 0,
    this.itineraryDaysCount = 0,
    this.expensesCount = 0,
    this.totalExpenses = 0,
    this.expenses = const [],
    this.votingPlaces = const [],
    this.packingList = const [],
    this.transportationPlan = const TransportationPlanModel(),
    this.packingTotalCount = 0,
    this.packingPackedCount = 0,
    this.generationStatus = '',
    this.generationError = '',
    this.budgetRecommendation,
    this.itinerary = const [],
    this.itineraryMeta = const ItineraryMetaModel(),
    this.itineraryVersions = const [],
    this.notifications = const [],
    this.unreadNotificationCount = 0,
  });

  int get memberCount => members.isNotEmpty ? members.length : (expectedMembers > 0 ? expectedMembers : 1);
  bool get isCompleted => status == 'Completed';
  bool get isDraft => status == 'Draft';
  bool get isDuplicatedDraft => isDraft && duplicatedFrom.trim().isNotEmpty;
  bool get isGenerating => generationStatus == 'pending' || generationStatus == 'running';
  bool get generationFailed => generationStatus == 'failed' && itinerary.isEmpty;

  TripMember? memberForUser(String? userId) {
    if (userId == null || userId.trim().isEmpty) return null;
    for (final m in members) {
      if (m.id == userId || m.memberId == userId) return m;
    }
    return null;
  }

  bool isCreator(String? userId) {
    if (userId == null || userId.trim().isEmpty) return false;
    if (createdBy.isNotEmpty && createdBy == userId) return true;
    return members.any((m) => m.id == userId && m.isOrganizer);
  }

  bool isMember(String? userId) {
    if (userId == null || userId.trim().isEmpty) return false;
    return isCreator(userId) || members.any((m) => m.id == userId || m.memberId == userId);
  }

  bool hasApprovedItinerary(String? userId) {
    if (userId == null || userId.trim().isEmpty) return false;
    return itineraryMeta.approvedBy.contains(userId);
  }

  factory TripModel.fromJson(Map<String, dynamic> json) {
    final id = (json['id'] ?? json['_id'] ?? '').toString();
    final name = (json['name'] ?? '').toString();

    final membersList = (json['members'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(TripMember.fromJson)
            .toList() ??
        const <TripMember>[];

    final groupPrefs = json['groupPreferences'];
    int submittedCount = membersList.where((m) => m.preferencesSubmitted).length;
    int groupBudget = membersList
        .where((m) => m.preferencesSubmitted)
        .fold<int>(0, (sum, m) => sum + (m.budget ?? 0));

    if (groupPrefs is Map<String, dynamic>) {
      final rawSub = groupPrefs['submittedCount'];
      final rawBudget = groupPrefs['totalGroupBudget'];
      if (rawSub is num) submittedCount = rawSub.toInt();
      if (rawBudget is num) groupBudget = rawBudget.round();
    }

    final expensesList = (json['expenses'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(ExpenseModel.fromJson)
            .toList() ??
        const <ExpenseModel>[];
    final expSum = expensesList.fold<double>(0, (sum, item) => sum + item.amount);

    final votingPlacesList = (json['votingPlaces'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(VotingPlaceModel.fromJson)
            .toList() ??
        const <VotingPlaceModel>[];

    final generation = json['generation'] is Map<String, dynamic>
        ? json['generation'] as Map<String, dynamic>
        : const <String, dynamic>{};

    final rawCreatedBy = json['createdBy'];
    final createdById = rawCreatedBy is Map<String, dynamic>
        ? (rawCreatedBy['id'] ?? rawCreatedBy['_id'] ?? '').toString()
        : (rawCreatedBy ?? '').toString();

    final itineraryList = (json['itinerary'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(ItineraryDayModel.fromJson)
            .toList() ??
        const <ItineraryDayModel>[];

    final versionsList = (json['itineraryVersions'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(ItineraryVersionModel.fromJson)
            .toList() ??
        const <ItineraryVersionModel>[];

    final meta = ItineraryMetaModel.fromJson(
      json['itineraryMeta'] is Map<String, dynamic>
          ? json['itineraryMeta'] as Map<String, dynamic>
          : null,
    );

    final weatherMetaMap = json['weatherMeta'] is Map<String, dynamic>
        ? json['weatherMeta'] as Map<String, dynamic>
        : null;
    final parsedWeatherMeta = WeatherMetaModel.fromJson(weatherMetaMap);

    final rawCenterCoords = (json['centerCoords'] as List?) ?? const [];
    final centerCoords = rawCenterCoords.length == 2 &&
            rawCenterCoords[0] is num &&
            rawCenterCoords[1] is num
        ? [
            (rawCenterCoords[0] as num).toDouble(),
            (rawCenterCoords[1] as num).toDouble(),
          ]
        : const <double>[];

    final packingModels = (json['packingList'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(PackingItemModel.fromJson)
            .toList() ??
        const <PackingItemModel>[];
    final packedCount = packingModels.where((item) => item.packed).length;

    final transportPlan = TransportationPlanModel.fromJson(
      json['transportationPlan'] is Map<String, dynamic>
          ? json['transportationPlan'] as Map<String, dynamic>
          : null,
    );

    final rawBudgetRec = generation['budgetRecommendation'];

    final notificationsList = (json['notifications'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map((entry) => TripNotification.fromJson(entry, tripId: id, tripName: name))
            .toList() ??
        const <TripNotification>[];

    final rawUnread = json['unreadNotificationCount'];
    final unreadCount = rawUnread is num
        ? rawUnread.toInt()
        : notificationsList.where((n) => !n.isRead).length;

    return TripModel(
      id: id,
      createdBy: createdById,
      updatedAtRaw: (json['updatedAt'] ?? '').toString(),
      name: name,
      description: (json['description'] ?? '').toString(),
      startingLocation: (json['startingLocation'] ?? '').toString(),
      destination: (json['destination'] ?? '').toString(),
      startDate: (json['startDate'] ?? '').toString(),
      endDate: (json['endDate'] ?? '').toString(),
      expectedMembers: (json['expectedMembers'] is num)
          ? (json['expectedMembers'] as num).toInt()
          : 1,
      budgetPerPerson: (json['budgetPerPerson'] is num)
          ? (json['budgetPerPerson'] as num).round()
          : 0,
      vibe: (json['vibe'] ?? 'Food and Culture').toString(),
      interests: (json['interests'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      coverImage: (json['coverImage'] ?? '').toString(),
      status: (json['status'] ?? 'Planning').toString(),
      completedAt: (json['completedAt'] ?? '').toString(),
      archivedManually: json['archivedManually'] == true,
      duplicatedFrom: (json['duplicatedFrom'] ?? '').toString(),
      weatherSummary: (json['weatherSummary'] ?? '').toString(),
      weatherLabel: (weatherMetaMap?['label'] ?? '').toString(),
      weatherAttribution: (weatherMetaMap?['attribution'] ?? 'Open-Meteo').toString(),
      weatherMeta: parsedWeatherMeta,
      centerCoords: centerCoords,
      centerDestination: (json['centerDestination'] ?? '').toString(),
      members: membersList,
      submittedPreferencesCount: submittedCount,
      totalGroupBudget: groupBudget,
      itineraryDaysCount: itineraryList.length,
      expensesCount: expensesList.length,
      totalExpenses: expSum,
      expenses: expensesList,
      votingPlaces: votingPlacesList,
      packingList: packingModels,
      transportationPlan: transportPlan,
      packingTotalCount: packingModels.length,
      packingPackedCount: packedCount,
      generationStatus: (generation['status'] ?? '').toString(),
      generationError: (generation['error'] ?? '').toString(),
      budgetRecommendation:
          rawBudgetRec is Map<String, dynamic> ? Map<String, dynamic>.from(rawBudgetRec) : null,
      itinerary: itineraryList,
      itineraryMeta: meta,
      itineraryVersions: versionsList,
      notifications: notificationsList,
      unreadNotificationCount: unreadCount,
    );
  }
}
