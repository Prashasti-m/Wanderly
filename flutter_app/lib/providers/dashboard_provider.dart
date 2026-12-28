import 'package:flutter/foundation.dart';
import '../models/invitation_model.dart';
import '../models/trip_model.dart';
import '../services/api_client.dart';
import '../services/trip_service.dart';

enum TripFilterMode { all, upcoming, completed }

class DashboardProvider extends ChangeNotifier {
  final TripService _tripService;

  List<TripModel> _trips = const [];
  List<InvitationModel> _invitations = const [];
  bool _isLoading = false;
  bool _isRefreshing = false;
  bool _hasLoadedOnce = false;
  String _tripsError = '';
  String _invitationsError = '';
  String _searchQuery = '';
  TripFilterMode _filterMode = TripFilterMode.all;
  final Set<String> _workingInvitationIds = <String>{};

  DashboardProvider(this._tripService);

  TripService get tripService => _tripService;

  List<TripModel> get trips => _trips;
  List<InvitationModel> get invitations => _invitations;
  bool get isLoading => _isLoading;
  bool get isRefreshing => _isRefreshing;
  bool get hasLoadedOnce => _hasLoadedOnce;
  String get tripsError => _tripsError;
  String get invitationsError => _invitationsError;
  String get searchQuery => _searchQuery;
  TripFilterMode get filterMode => _filterMode;
  bool isInvitationWorking(String id) => _workingInvitationIds.contains(id);

  List<TripModel> get filteredTrips {
    Iterable<TripModel> base = _trips;
    switch (_filterMode) {
      case TripFilterMode.upcoming:
        base = base.where((t) => !t.isCompleted);
      case TripFilterMode.completed:
        base = base.where((t) => t.isCompleted);
      case TripFilterMode.all:
        break;
    }

    final q = _searchQuery.trim().toLowerCase();
    if (q.isEmpty) return base.toList();

    return base.where((trip) {
      return trip.name.toLowerCase().contains(q) ||
          trip.destination.toLowerCase().contains(q) ||
          trip.members.any(
            (m) => m.preferencesSubmitted && m.vibe.toLowerCase().contains(q),
          );
    }).toList();
  }

  List<TripModel> get upcomingTrips =>
      _trips.where((t) => !t.isCompleted).toList();

  List<TripModel> get completedTrips =>
      _trips.where((t) => t.isCompleted).toList();

  int get combinedGroupBudgetINR =>
      upcomingTrips.fold<int>(0, (sum, t) => sum + t.totalGroupBudget);

  List<TripNotification> get allNotifications {
    final merged = <TripNotification>[];
    for (final trip in _trips) {
      merged.addAll(trip.notifications);
    }
    merged.sort((a, b) {
      final aTime = a.createdAt?.millisecondsSinceEpoch ?? 0;
      final bTime = b.createdAt?.millisecondsSinceEpoch ?? 0;
      return bTime.compareTo(aTime);
    });
    return merged;
  }

  int get totalUnreadNotifications =>
      _trips.fold<int>(0, (sum, t) => sum + t.unreadNotificationCount);

  void setSearchQuery(String query) {
    if (_searchQuery == query) return;
    _searchQuery = query;
    notifyListeners();
  }

  void setFilterMode(TripFilterMode mode) {
    if (_filterMode == mode) return;
    _filterMode = mode;
    notifyListeners();
  }

  Future<void> loadDashboard({bool refresh = false}) async {
    if (refresh) {
      _isRefreshing = true;
    } else {
      _isLoading = true;
    }
    _tripsError = '';
    _invitationsError = '';
    notifyListeners();

    final tripsFuture = _tripService.getTrips().then((value) {
      _trips = value;
    }).catchError((Object err) {
      _tripsError = err is ApiException ? err.message : 'Unable to load your trips.';
    });

    final invitesFuture = _tripService.getMyInvitations().then((value) {
      _invitations = value;
    }).catchError((Object err) {
      _invitationsError =
          err is ApiException ? err.message : 'Unable to load your invitations.';
    });

    await Future.wait([tripsFuture, invitesFuture]);

    _hasLoadedOnce = true;
    _isLoading = false;
    _isRefreshing = false;
    notifyListeners();
  }

  Future<TripModel> createTrip({
    required String name,
    required String startingLocation,
    required String destination,
    required String startDate,
    required String endDate,
    required int memberCount,
    required int budgetPerPerson,
    required String vibe,
    required List<String> interests,
    String description = '',
  }) async {
    final created = await _tripService.createTrip(
      name: name,
      startingLocation: startingLocation,
      destination: destination,
      startDate: startDate,
      endDate: endDate,
      memberCount: memberCount,
      budgetPerPerson: budgetPerPerson,
      vibe: vibe,
      interests: interests,
      description: description,
    );
    _trips = [created, ..._trips.where((t) => t.id != created.id)];
    notifyListeners();
    return created;
  }

  Future<TripModel> fetchTripDetails(String tripId) async {
    final fresh = await _tripService.getTripById(tripId);
    _trips = _trips.map((t) => t.id == tripId ? fresh : t).toList();
    notifyListeners();
    return fresh;
  }

  Future<Map<String, dynamic>> acceptInvitation(String invitationId) async {
    _workingInvitationIds.add(invitationId);
    notifyListeners();

    try {
      final result = await _tripService.acceptMyInvitation(invitationId);
      _invitations = _invitations.where((inv) => inv.id != invitationId).toList();
      final trips = await _tripService.getTrips();
      _trips = trips;
      return result;
    } finally {
      _workingInvitationIds.remove(invitationId);
      notifyListeners();
    }
  }

  Future<void> declineInvitation(String invitationId) async {
    _workingInvitationIds.add(invitationId);
    notifyListeners();

    try {
      await _tripService.declineMyInvitation(invitationId);
      _invitations = _invitations.where((inv) => inv.id != invitationId).toList();
    } finally {
      _workingInvitationIds.remove(invitationId);
      notifyListeners();
    }
  }

  Future<void> markAllNotificationsRead() async {
    final unreadTripIds = _trips
        .where((t) => t.unreadNotificationCount > 0)
        .map((t) => t.id)
        .toList();
    if (unreadTripIds.isEmpty) return;

    await Future.wait(unreadTripIds.map(_tripService.markNotificationsRead));
    await loadDashboard(refresh: true);
  }

  void upsertTrip(TripModel updated) {
    final idx = _trips.indexWhere((t) => t.id == updated.id);
    if (idx >= 0) {
      _trips = [..._trips]..[idx] = updated;
    } else {
      _trips = [updated, ..._trips];
    }
    notifyListeners();
  }

  void removeTrip(String tripId) {
    final next = _trips.where((t) => t.id != tripId).toList();
    if (next.length != _trips.length) {
      _trips = next;
      notifyListeners();
    }
  }

  void reset() {
    _trips = const [];
    _invitations = const [];
    _isLoading = false;
    _isRefreshing = false;
    _hasLoadedOnce = false;
    _tripsError = '';
    _invitationsError = '';
    _searchQuery = '';
    _filterMode = TripFilterMode.all;
    _workingInvitationIds.clear();
    notifyListeners();
  }
}
