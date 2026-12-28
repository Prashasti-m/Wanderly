import 'dart:async';
import 'package:flutter/foundation.dart';
import '../models/itinerary_model.dart';
import '../models/trip_model.dart';
import '../models/weather_replan_model.dart';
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
  String _workingVotePlaceId = '';
  String _deletingExpenseId = '';
  String _busyPackingItemId = '';
  bool _isRefreshingPacking = false;
  bool _isSearchingTransport = false;
  bool _isSavingTransportSelection = false;
  bool _isSavingVehicleSettings = false;
  String _transportError = '';
  bool _isInviting = false;
  String _workingInvitationId = '';
  bool _isArchiving = false;
  bool _isDeletingTrip = false;
  bool _isDuplicating = false;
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
  String get workingVotePlaceId => _workingVotePlaceId;
  String get deletingExpenseId => _deletingExpenseId;

  bool isVotingOnPlace(String placeId) => _workingVotePlaceId == placeId;
  bool isDeletingExpense(String expenseId) => _deletingExpenseId == expenseId;
  bool isPackingItemBusy(String itemId) => _busyPackingItemId == itemId;
  bool get isRefreshingPacking => _isRefreshingPacking;
  bool get isSearchingTransport => _isSearchingTransport;
  bool get isSavingTransportSelection => _isSavingTransportSelection;
  bool get isSavingVehicleSettings => _isSavingVehicleSettings;
  String get transportError => _transportError;
  bool get isInviting => _isInviting;
  String get workingInvitationId => _workingInvitationId;
  bool isInvitationBusy(String invitationId) => _workingInvitationId == invitationId;
  bool get isArchiving => _isArchiving;
  bool get isDeletingTrip => _isDeletingTrip;
  bool get isDuplicating => _isDuplicating;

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

  Future<bool> savePreferences({
    required int budget,
    required String vibe,
    required List<String> interests,
    List<String> foodPreferences = const [],
    List<String> accommodationPreferences = const [],
    List<String> activityPreferences = const [],
  }) async {
    final current = _trip;
    if (current == null || _isMutating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.saveTripPreferences(
        tripId: current.id,
        budget: budget,
        vibe: vibe,
        interests: interests,
        foodPreferences: foodPreferences,
        accommodationPreferences: accommodationPreferences,
        activityPreferences: activityPreferences,
        expectedUpdatedAt: current.updatedAtRaw,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Your individual preferences were saved!';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to save your preferences right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> addExpense({
    required String title,
    required String category,
    required int amount,
    required String paidById,
    required List<String> splitAmongIds,
    String date = '',
  }) async {
    final current = _trip;
    if (current == null || _isMutating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.addExpense(
        tripId: current.id,
        title: title,
        category: category,
        amount: amount,
        paidById: paidById,
        splitAmongIds: splitAmongIds,
        date: date,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Logged "${title.trim()}".';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to save expense right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> updateExpense({
    required String expenseId,
    required String title,
    required String category,
    required int amount,
    required String paidById,
    required List<String> splitAmongIds,
    String date = '',
  }) async {
    final current = _trip;
    if (current == null || _isMutating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.updateExpense(
        tripId: current.id,
        expenseId: expenseId,
        title: title,
        category: category,
        amount: amount,
        paidById: paidById,
        splitAmongIds: splitAmongIds,
        date: date,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Updated "${title.trim()}".';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to update expense right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> deleteExpense(String expenseId) async {
    final current = _trip;
    if (current == null || _deletingExpenseId.isNotEmpty) return false;

    _deletingExpenseId = expenseId;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.deleteExpense(
        tripId: current.id,
        expenseId: expenseId,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Expense removed.';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to remove expense right now.';
      return false;
    } finally {
      if (!_disposed) {
        _deletingExpenseId = '';
        notifyListeners();
      }
    }
  }

  Future<bool> addVotingPlace({
    required String name,
    required String category,
    required String description,
    required int estimatedCost,
  }) async {
    final current = _trip;
    if (current == null || _isMutating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.addVotingPlace(
        tripId: current.id,
        name: name,
        category: category,
        description: description,
        estimatedCost: estimatedCost,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Added "${name.trim()}" to group voting!';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to add this suggestion right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> voteOnPlace({
    required String placeId,
    required String? vote,
  }) async {
    final current = _trip;
    if (current == null || _workingVotePlaceId.isNotEmpty) return false;

    _workingVotePlaceId = placeId;
    _actionError = '';
    notifyListeners();

    try {
      final updated = await _tripService.voteOnPlace(
        tripId: current.id,
        placeId: placeId,
        vote: vote,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Unable to save your vote right now.';
      return false;
    } finally {
      if (!_disposed) {
        _workingVotePlaceId = '';
        notifyListeners();
      }
    }
  }

  Future<bool> addPackingItem({
    required String name,
    required String category,
  }) async {
    final current = _trip;
    if (current == null || _isMutating) return false;

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.addPackingItem(
        tripId: current.id,
        name: name,
        category: category,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess = 'Added "${name.trim()}" to $category.';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Could not add packing item.';
      return false;
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> togglePackingItem({
    required String itemId,
    required bool packed,
  }) async {
    final current = _trip;
    if (current == null || _busyPackingItemId.isNotEmpty) return false;

    _busyPackingItemId = itemId;
    _actionError = '';
    notifyListeners();

    try {
      final updated = await _tripService.togglePackingItem(
        tripId: current.id,
        itemId: itemId,
        packed: packed,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Could not update packing item.';
      return false;
    } finally {
      if (!_disposed) {
        _busyPackingItemId = '';
        notifyListeners();
      }
    }
  }

  Future<bool> removePackingItem(String itemId, {String itemName = ''}) async {
    final current = _trip;
    if (current == null || _busyPackingItemId.isNotEmpty) return false;

    _busyPackingItemId = itemId;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.removePackingItem(
        tripId: current.id,
        itemId: itemId,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      if (itemName.isNotEmpty) {
        _actionSuccess = 'Removed "$itemName".';
      }
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Could not remove packing item.';
      return false;
    } finally {
      if (!_disposed) {
        _busyPackingItemId = '';
        notifyListeners();
      }
    }
  }

  Future<bool> refreshPackingList({bool enrich = true}) async {
    final current = _trip;
    if (current == null || _isRefreshingPacking) return false;

    _isRefreshingPacking = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.refreshPackingList(
        tripId: current.id,
        enrich: enrich,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      final label = updated.weatherMeta.label.isNotEmpty
          ? updated.weatherMeta.label
          : 'weather estimate';
      _actionSuccess =
          'Packing list updated using $label. Packed & custom items kept.';
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _actionError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _actionError = 'Could not refresh weather & packing list.';
      return false;
    } finally {
      if (!_disposed) {
        _isRefreshingPacking = false;
        notifyListeners();
      }
    }
  }

  Future<bool> searchTransportation({bool refresh = false}) async {
    final current = _trip;
    if (current == null || _isSearchingTransport || current.isCompleted) {
      return false;
    }
    if (current.startingLocation.trim().isEmpty || current.itinerary.isEmpty) {
      return false;
    }

    _isSearchingTransport = true;
    _transportError = '';
    notifyListeners();

    try {
      final updated = await _tripService.searchTransportation(
        tripId: current.id,
        refresh: refresh,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _transportError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _transportError = 'Unable to load transportation options.';
      return false;
    } finally {
      if (!_disposed) {
        _isSearchingTransport = false;
        notifyListeners();
      }
    }
  }

  Future<bool> selectTransportationOption({
    required String direction,
    required String optionId,
  }) async {
    final current = _trip;
    if (current == null || _isSavingTransportSelection || current.isCompleted) {
      return false;
    }

    _isSavingTransportSelection = true;
    _transportError = '';
    notifyListeners();

    try {
      final updated = await _tripService.selectTransportationOption(
        tripId: current.id,
        direction: direction,
        optionId: optionId,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _transportError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _transportError = 'Unable to save selected transportation option.';
      return false;
    } finally {
      if (!_disposed) {
        _isSavingTransportSelection = false;
        notifyListeners();
      }
    }
  }

  Future<bool> updateVehicleSettings({
    required String fuelType,
    required double mileage,
    required double fuelPriceINR,
    required double? tollChargesINR,
    required double otherCostsINR,
    required int passengers,
  }) async {
    final current = _trip;
    if (current == null || _isSavingVehicleSettings || current.isCompleted) {
      return false;
    }

    _isSavingVehicleSettings = true;
    _transportError = '';
    notifyListeners();

    try {
      final updated = await _tripService.updateVehicleSettings(
        tripId: current.id,
        fuelType: fuelType,
        mileage: mileage,
        fuelPriceINR: fuelPriceINR,
        tollChargesINR: tollChargesINR,
        otherCostsINR: otherCostsINR,
        passengers: passengers,
      );
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      return true;
    } on ApiException catch (e) {
      if (_disposed) return false;
      _transportError = e.message;
      return false;
    } catch (_) {
      if (_disposed) return false;
      _transportError = 'Unable to recalculate private vehicle cost.';
      return false;
    } finally {
      if (!_disposed) {
        _isSavingVehicleSettings = false;
        notifyListeners();
      }
    }
  }

  // ── Batch 3: Weather Impact & AI Replanning ──────────────────────────────

  Future<WeatherImpactResultModel> analyzeWeatherImpact() async {
    final current = _trip;
    if (current == null) {
      throw const ApiException(statusCode: 404, message: 'Trip not loaded.');
    }
    return _itineraryService.analyzeWeatherImpact(current.id);
  }

  Future<ItineraryReplanResultModel> replanItinerary() async {
    final current = _trip;
    if (current == null) {
      throw const ApiException(statusCode: 404, message: 'Trip not loaded.');
    }
    return _itineraryService.replanItinerary(current.id);
  }

  Future<int> applyItineraryReplan(
    List<ReplanSuggestionModel> acceptedChanges,
  ) async {
    final current = _trip;
    if (current == null || acceptedChanges.isEmpty) {
      throw const ApiException(
        statusCode: 400,
        message: 'Select at least one suggested change to apply.',
      );
    }

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final result = await _itineraryService.applyItineraryReplan(
        tripId: current.id,
        acceptedChanges: acceptedChanges,
      );
      if (_disposed) return result.updatedCount;
      _trip = result.trip;
      _selectedVersionKey = 'current';
      _dashboardProvider?.upsertTrip(result.trip);
      final count = result.updatedCount;
      _actionSuccess =
          'Updated $count weather-affected activit${count == 1 ? 'y' : 'ies'} in your itinerary.';
      return count;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      rethrow;
    } catch (_) {
      const msg = 'Unable to apply itinerary changes right now.';
      if (!_disposed) _actionError = msg;
      throw const ApiException(statusCode: 500, message: msg);
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  // ── Batch 3: Trip Lifecycle & Organizer Controls ─────────────────────────

  Future<UpdateTripDetailsResult> updateTripDetails({
    required String name,
    required String destination,
    required String startingLocation,
    required String startDate,
    required String endDate,
    required int expectedMembers,
    required int budgetPerPerson,
    required String description,
    bool reopenFinalized = false,
    bool regenerate = false,
  }) async {
    final current = _trip;
    if (current == null) {
      throw const ApiException(statusCode: 404, message: 'Trip not loaded.');
    }

    _isMutating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final result = await _tripService.updateTripDetails(
        tripId: current.id,
        name: name,
        destination: destination,
        startingLocation: startingLocation,
        startDate: startDate,
        endDate: endDate,
        expectedMembers: expectedMembers,
        budgetPerPerson: budgetPerPerson,
        description: description,
        reopenFinalized: reopenFinalized,
        regenerate: regenerate,
        expectedUpdatedAt: current.updatedAtRaw,
      );
      if (_disposed) return result;
      _trip = result.trip;
      _invitations = result.invitations;
      _dashboardProvider?.upsertTrip(result.trip);
      if (result.itineraryWarning.isNotEmpty) {
        _actionSuccess = 'Trip details saved.';
        _actionError = result.itineraryWarning;
      } else if (result.regenerated) {
        _selectedVersionKey = 'current';
        _actionSuccess = 'Trip updated and AI itinerary regenerated!';
      } else {
        _actionSuccess = 'Trip details updated and saved!';
      }
      return result;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      rethrow;
    } catch (_) {
      const msg = 'Unable to save trip updates right now.';
      if (!_disposed) _actionError = msg;
      throw const ApiException(statusCode: 500, message: msg);
    } finally {
      if (!_disposed) {
        _isMutating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> archiveTrip() async {
    final current = _trip;
    if (current == null || _isArchiving) return false;

    _isArchiving = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.archiveTrip(current.id);
      if (_disposed) return false;
      _trip = updated;
      _dashboardProvider?.upsertTrip(updated);
      _actionSuccess =
          '"${updated.name}" marked as completed and moved to Previous Trips.';
      return true;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      return false;
    } catch (_) {
      if (!_disposed) _actionError = 'Unable to archive this trip right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isArchiving = false;
        notifyListeners();
      }
    }
  }

  Future<TripModel> duplicateTrip({
    required String name,
    required String startDate,
    required String endDate,
  }) async {
    final current = _trip;
    if (current == null) {
      throw const ApiException(statusCode: 404, message: 'Trip not loaded.');
    }

    _isDuplicating = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final duplicated = await _tripService.duplicateTrip(
        tripId: current.id,
        name: name,
        startDate: startDate,
        endDate: endDate,
      );
      if (_disposed) return duplicated;
      _dashboardProvider?.upsertTrip(duplicated);
      _actionSuccess = 'Created Draft trip "${duplicated.name}"!';
      return duplicated;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      rethrow;
    } catch (_) {
      const msg = 'Unable to duplicate this trip right now.';
      if (!_disposed) _actionError = msg;
      throw const ApiException(statusCode: 500, message: msg);
    } finally {
      if (!_disposed) {
        _isDuplicating = false;
        notifyListeners();
      }
    }
  }

  Future<bool> deleteTrip() async {
    final current = _trip;
    if (current == null || _isDeletingTrip) return false;

    _isDeletingTrip = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      await _tripService.deleteTrip(current.id);
      if (_disposed) return true;
      _dashboardProvider?.removeTrip(current.id);
      _trip = null;
      _invitations = const [];
      return true;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      return false;
    } catch (_) {
      if (!_disposed) _actionError = 'Unable to delete this trip right now.';
      return false;
    } finally {
      if (!_disposed) {
        _isDeletingTrip = false;
        notifyListeners();
      }
    }
  }

  // ── Batch 3: Organizer Invitation Management ─────────────────────────────

  Future<TripInvitationItemModel> inviteMember(String email) async {
    final current = _trip;
    if (current == null) {
      throw const ApiException(statusCode: 404, message: 'Trip not loaded.');
    }

    _isInviting = true;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final invitation = await _tripService.inviteMemberToTrip(
        tripId: current.id,
        email: email,
      );
      if (_disposed) return invitation;
      _invitations = [..._invitations, invitation];
      if (invitation.deliveryStatus == 'sent') {
        _actionSuccess = 'Invitation sent to ${invitation.email}.';
      } else {
        _actionError =
            'Invitation saved for ${invitation.email}, but the email could not be delivered.';
      }
      return invitation;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      rethrow;
    } catch (_) {
      const msg = 'Unable to send this invitation right now.';
      if (!_disposed) _actionError = msg;
      throw const ApiException(statusCode: 500, message: msg);
    } finally {
      if (!_disposed) {
        _isInviting = false;
        notifyListeners();
      }
    }
  }

  Future<TripInvitationItemModel?> resendInvitation(String invitationId) async {
    final current = _trip;
    if (current == null || _workingInvitationId.isNotEmpty) return null;

    _workingInvitationId = invitationId;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      final updated = await _tripService.resendTripInvitation(
        tripId: current.id,
        invitationId: invitationId,
      );
      if (_disposed) return updated;
      _invitations = _invitations
          .map((item) => item.id == invitationId ? updated : item)
          .toList();
      if (updated.deliveryStatus == 'sent') {
        _actionSuccess = 'Invitation resent to ${updated.email}.';
      } else {
        _actionError = 'The email to ${updated.email} could not be delivered.';
      }
      return updated;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      return null;
    } catch (_) {
      if (!_disposed) {
        _actionError = 'Unable to resend this invitation right now.';
      }
      return null;
    } finally {
      if (!_disposed) {
        _workingInvitationId = '';
        notifyListeners();
      }
    }
  }

  Future<bool> removeInvitation(String invitationId, {String email = ''}) async {
    final current = _trip;
    if (current == null || _workingInvitationId.isNotEmpty) return false;

    _workingInvitationId = invitationId;
    _actionError = '';
    _actionSuccess = '';
    notifyListeners();

    try {
      await _tripService.removeTripInvitation(
        tripId: current.id,
        invitationId: invitationId,
      );
      if (_disposed) return true;
      _invitations =
          _invitations.where((item) => item.id != invitationId).toList();
      _actionSuccess = email.isNotEmpty
          ? 'Pending invitation to $email removed.'
          : 'Pending invitation removed.';
      return true;
    } on ApiException catch (e) {
      if (!_disposed) _actionError = e.message;
      return false;
    } catch (_) {
      if (!_disposed) {
        _actionError = 'Unable to remove this invitation right now.';
      }
      return false;
    } finally {
      if (!_disposed) {
        _workingInvitationId = '';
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
