class TripMember {
  final String id;
  final String name;
  final String email;
  final String role;
  final String avatarColor;
  final int? budget;
  final String vibe;
  final List<String> interests;
  final bool preferencesSubmitted;

  const TripMember({
    required this.id,
    required this.name,
    required this.email,
    this.role = 'Member',
    this.avatarColor = '#087E83',
    this.budget,
    this.vibe = '',
    this.interests = const [],
    this.preferencesSubmitted = false,
  });

  factory TripMember.fromJson(Map<String, dynamic> json) {
    final rawBudget = json['budget'];
    return TripMember(
      id: (json['userId'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      role: (json['role'] ?? 'Member').toString(),
      avatarColor: (json['avatarColor'] ?? '#087E83').toString(),
      budget: rawBudget is num ? rawBudget.round() : int.tryParse('${rawBudget ?? ''}'),
      vibe: (json['vibe'] ?? '').toString(),
      interests: (json['interests'] as List?)?.map((e) => e.toString()).toList() ?? const [],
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

  final String id;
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
  final List<TripMember> members;
  final int submittedPreferencesCount;
  final int totalGroupBudget;
  final int itineraryDaysCount;
  final int expensesCount;
  final double totalExpenses;
  final String generationStatus;
  final String generationError;
  final List<TripNotification> notifications;
  final int unreadNotificationCount;

  const TripModel({
    required this.id,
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
    this.members = const [],
    this.submittedPreferencesCount = 0,
    this.totalGroupBudget = 0,
    this.itineraryDaysCount = 0,
    this.expensesCount = 0,
    this.totalExpenses = 0,
    this.generationStatus = '',
    this.generationError = '',
    this.notifications = const [],
    this.unreadNotificationCount = 0,
  });

  int get memberCount => members.isNotEmpty ? members.length : (expectedMembers > 0 ? expectedMembers : 1);
  bool get isCompleted => status == 'Completed';
  bool get isGenerating => generationStatus == 'pending' || generationStatus == 'running';
  bool get generationFailed => generationStatus == 'failed' && itineraryDaysCount == 0;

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

    final expensesList = (json['expenses'] as List?) ?? const [];
    final expSum = expensesList.fold<double>(0, (sum, item) {
      if (item is Map<String, dynamic>) {
        final amt = item['amount'];
        if (amt is num) return sum + amt.toDouble();
        return sum + (double.tryParse('${amt ?? 0}') ?? 0);
      }
      return sum;
    });

    final generation = json['generation'] is Map<String, dynamic>
        ? json['generation'] as Map<String, dynamic>
        : const <String, dynamic>{};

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
      members: membersList,
      submittedPreferencesCount: submittedCount,
      totalGroupBudget: groupBudget,
      itineraryDaysCount: (json['itinerary'] as List?)?.length ?? 0,
      expensesCount: expensesList.length,
      totalExpenses: expSum,
      generationStatus: (generation['status'] ?? '').toString(),
      generationError: (generation['error'] ?? '').toString(),
      notifications: notificationsList,
      unreadNotificationCount: unreadCount,
    );
  }
}
