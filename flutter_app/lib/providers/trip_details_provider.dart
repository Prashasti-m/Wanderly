import 'dart:async';
import 'package:flutter/foundation.dart';
import '../models/itinerary_model.dart';
import '../models/trip_model.dart';
import '../services/api_client.dart';
import '../services/itinerary_service.dart';
import '../services/trip_service.dart';
import 'dashboard_provider.dart';

class TripDetailsProvider extends ChangeNotifier {
  final TripService _tripService;
  final ItineraryService _itineraryService;
  final DashboardProvider? _dashboardProvider;
  final Duration pollInterval;

  String _activeTripId = '';
  TripModel? _trip;
  List<TripInvitationItemModel> _invitations = const [];
  bool _isLoading = false;
  bool _isRefreshing = false;
  bool _isGenerating = false;
  bool _isMutating = false;
  String _errorMessage = '';
  String _actionError = '';
  String _actionSuccess = '';
  String _selectedVersionKey = 'current';
  final Set<int> _collapsedDays = <int>{};
  Timer? _pollTimer;
  bool _disposed = false;

  TripDetailsProvider({
    required TripService tripService,
    required ItineraryService itineraryService,
    DashboardProvider? dashboardProvider,
    this.pollInterval = const Duration(seconds: 4),
    // ignore: prefer_initializing_formals
  })  : _tripService = tripService,
        // ignore: prefer_initializing_formals
        _itineraryService = itineraryService,
        // ignore: prefer_initializing_formals
        _dashboardProvider = dashboardProvider;

  TripModel? get trip => _trip;
  List<TripInvitationItemModel> get invitations => _invitations;
  bool get isLoading => _isLoading;
  bool get isRefreshing => _isRefreshing;
  bool get isGenerating => _isGenerating || (_trip?.isGenerating ?? false);
  bool get isMutating => _isMutating;
  String get errorMessage => _errorMessage;
  String get actionError => _actionError;
  String get actionSuccess => _actionSuccess;
  String get selectedVersionKey => _selectedVersionKey;

  bool isDayExpanded(int dayNumber) => !_collapsedDays.contains(dayNumber);

  void toggleDayExpanded(int dayNumber) {
    if (_collapsedDays.contains(dayNumber)) {
      _collapsedDays.remove(dayNumber);
    } else {
      _collapsedDays.add(dayNumber);
    }
    notifyListeners();
  }

  void setSelectedVersionKey(String versionKey) {
    _selectedVersionKey = versionKey;
    _collapsedDays.clear();
    notifyListeners();
  }

  void clearActionMessages() {
    if (_actionError.isEmpty && _actionSuccess.isEmpty) return;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();
  }

  List<ItineraryDayModel> get displayedDays {
    final currentTrip = _trip;
    if (currentTrip == null) return const [];
    if (_selectedVersionKey == 'current') {
      return currentTrip.itinerary;
    }
    final versionNumber = int.tryParse(_selectedVersionKey);
    if (versionNumber == null) return currentTrip.itinerary;
    for (final v in currentTrip.itineraryVersions) {
      if (v.version == versionNumber) return v.days;
    }
    return currentTrip.itinerary;
  }

  ItineraryVersionModel? get selectedArchiveVersion {
    final currentTrip = _trip;
    if (currentTrip == null || _selectedVersionKey == 'current') return null;
    final versionNumber = int.tryParse(_selectedVersionKey);
    if (versionNumber == null) return null;
    for (final v in currentTrip.itineraryVersions) {
      if (v.version == versionNumber) return v;
    }
    return null;
  }

  bool get isViewingArchivedVersion => selectedArchiveVersion != null;

  BudgetBreakdownModel get displayedBudgetBreakdown {
    final archive = selectedArchiveVersion;
    if (archive != null) return archive.budgetBreakdown;
    return _trip?.itineraryMeta.budgetBreakdown ?? const BudgetBreakdownModel();
  }

  int get displayedPerPersonCost {
    final archive = selectedArchiveVersion;
    if (archive != null) return archive.perPersonBudget;
    final metaTotal = _trip?.itineraryMeta.budgetBreakdown.total ?? 0;
    if (metaTotal > 0) return metaTotal;
    return _trip?.itineraryMeta.perPersonBudget ?? 0;
  }

  int get displayedGroupCost {
    final archive = selectedArchiveVersion;
    if (archive != null) return archive.totalBudget;
    final current = _trip;
    if (current == null) return 0;
    if (current.itineraryMeta.totalBudget > 0) return current.itineraryMeta.totalBudget;
    return displayedPerPersonCost * current.memberCount;
  }

  Future<void> loadTrip(String tripId, {bool refresh = false}) async {
    final cleanId = tripId.trim();
    if (cleanId.isEmpty) {
      _errorMessage = 'Invalid trip link.';
      _isLoading = false;
      notifyListeners();
      return;
    }

    if (!refresh && _activeTripId != cleanId) {
      _pollTimer?.cancel();
      _trip = _findCachedTrip(cleanId);
      _invitations = const [];
      _selectedVersionKey = 'current';
      _collapsedDays.clear();
      _actionError = '';
      _actionSuccess = '';
    }
    _activeTripId = cleanId;

    if (refresh) {
      _isRefreshing = true;
    } else {
      _isLoading = true;
      _errorMessage = '';
    }
    notifyListeners();

    try {
      final response = await _tripService.getTripDetailsById(cleanId);
      if (_disposed || _activeTripId != cleanId) return;
      _trip = response.trip;
      _invitations = response.invitations;
      _errorMessage = '';
      _dashboardProvider?.upsertTrip(response.trip);
      _syncPolling();
    } on ApiException catch (e) {
      if (_disposed || _activeTripId != cleanId) return;
      _errorMessage = e.message;
    } catch (_) {
      if (_disposed || _activeTripId != cleanId) return;
      _errorMessage = 'Unable to load trip details right now. Please try again.';
    } finally {
      if (!_disposed && _activeTripId == cleanId) {
        _isLoading = false;
        _isRefreshing = false;
        notifyListeners();
      }
    }
  }

  TripModel? _findCachedTrip(String id) {
    final list = _dashboardProvider?.trips;
    if (list == null) return null;
    for (final t in list) {
      if (t.id == id) return t;
    }
    return null;
  }

  void _syncPolling() {
    _pollTimer?.cancel();
    if (_trip != null && _trip!.isGenerating && !_disposed) {
      _pollTimer = Timer.periodic(pollInterval, (_) async {
        if (_disposed || _activeTripId.isEmpty) {
          _pollTimer?.cancel();
          return;
        }
        try {
          final response = await _tripService.getTripDetailsById(_activeTripId);
          if (_disposed) return;
          _trip = response.trip;
          _invitations = response.invitations;
          _dashboardProvider?.upsertTrip(response.trip);
          if (!response.trip.isGenerating) {
            _pollTimer?.cancel();
          }
          notifyListeners();
        } catch (_) {
          // Ignore transient poll errors and keep waiting cleanly.
        }
      });
    }
  }

  Future<bool> generateItinerary({
    String mode = 'group',
    bool preserveCurrentVersion = true,
  }) async {
    final current = _trip;
    if (current == null || _isGenerating || _isMutating) return false;

    _isGenerating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      // Refresh first when needed so expectedReview snapshot matches latest member state.
      final fresh = await _tripService.getTripDetailsById(current.id);
      if (_disposed) return false;
      _trip = fresh.trip;
      _invitations = fresh.invitations;

      final effectiveMode = (fresh.trip.itinerary.isEmpty && fresh.trip.submittedPreferencesCount == 0)
          ? 'preliminary'
          : mode;

      final result = await _itineraryService.generateItinerary(
        trip: fresh.trip,
        mode: effectiveMode,
        preserveCurrentVersion: preserveCurrentVersion,
      );
      if (_disposed) return false;

      _trip = result.trip;
      _selectedVersionKey = 'current';
      _collapsedDays.clear();
      _dashboardProvider?.upsertTrip(result.trip);
      _actionSuccess = result.summary.trim().isNotEmpty
          ? result.summary.trim()
          : 'AI itinerary generated for ${result.trip.destination}.';
      _syncPolling();
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Could not generate the itinerary right now. Please retry.';
      return false;
    } finally {
      if (!_disposed) {
        _isGenerating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> retryBackgroundGeneration() async {
    final current = _trip;
    if (current == null || _isGenerating || _isMutating) return false;

    _isGenerating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _itineraryService.retryBackgroundGeneration(current.id);
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Retrying AI itinerary generation in background...';
      _syncPolling();
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to retry generation right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isGenerating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> addActivity({
    required int day,
    required String slot,
    required String title,
    required String location,
    String description = '',
    int cost = 0,
    int visitDurationMinutes = 90,
  }) async {
    final current = _trip;
    if (current == null || _isMutating || _isGenerating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _itineraryService.addActivity(
        tripId: current.id,
        day: day,
        slot: slot,
        title: title,
        location: location,
        description: description,
        cost: cost,
        visitDurationMinutes: visitDurationMinutes,
      );
      if (_disposed) return false;
      _trip = updated;
      _selectedVersionKey = 'current';
      _collapsedDays.remove(day);
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Added "$title" to Day $day.';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to add activity right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> approveItinerary() async {
    final current = _trip;
    if (current == null || _isMutating || _isGenerating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _itineraryService.approveItinerary(current.id);
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = updated.itineraryMeta.isFinalized
          ? 'Itinerary finalized with full group approval.'
          : 'Your approval has been recorded.';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to approve the itinerary right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> reopenItinerary() async {
    final current = _trip;
    if (current == null || _isMutating || _isGenerating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _itineraryService.reopenItinerary(current.id);
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Itinerary reopened for group edits.';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to reopen the itinerary right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _pollTimer?.cancel();
    super.dispose();
  }
}
