import '../core/constants/api_config.dart';
import '../models/invitation_model.dart';
import '../models/itinerary_model.dart';
import '../models/trip_model.dart';
import 'api_client.dart';

class TripDetailsResponse {
  final TripModel trip;
  final List<TripInvitationItemModel> invitations;

  const TripDetailsResponse({
    required this.trip,
    this.invitations = const [],
  });
}

class UpdateTripDetailsResult {
  final TripModel trip;
  final List<TripInvitationItemModel> invitations;
  final bool itineraryAffectingChanged;
  final bool regenerated;
  final String itineraryWarning;

  const UpdateTripDetailsResult({
    required this.trip,
    this.invitations = const [],
    this.itineraryAffectingChanged = false,
    this.regenerated = false,
    this.itineraryWarning = '',
  });
}

class TripService {
  final ApiClient _client;

  TripService(this._client);

  ApiClient get client => _client;

  Future<List<TripModel>> getTrips() async {
    final data = await _client.get(ApiConfig.trips);
    final raw = data['trips'];
    if (raw is! List) return const [];
    return raw.whereType<Map<String, dynamic>>().map(TripModel.fromJson).toList();
  }

  Future<TripModel> getTripById(String tripId) async {
    final details = await getTripDetailsById(tripId);
    return details.trip;
  }

  Future<TripDetailsResponse> getTripDetailsById(String tripId) async {
    final data = await _client.get('${ApiConfig.trips}/$tripId');
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(statusCode: 404, message: 'Trip not found.');
    }
    final invitations = (data['invitations'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(TripInvitationItemModel.fromJson)
            .toList() ??
        const <TripInvitationItemModel>[];
    return TripDetailsResponse(
      trip: TripModel.fromJson(raw),
      invitations: invitations,
    );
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
    final data = await _client.post(
      ApiConfig.trips,
      body: {
        'name': name.trim(),
        'startingLocation': startingLocation.trim(),
        'destination': destination.trim(),
        'startDate': startDate.trim(),
        'endDate': endDate.trim(),
        'memberCount': memberCount,
        'budgetPerPerson': budgetPerPerson,
        'vibe': vibe,
        'interests': interests,
        if (description.trim().isNotEmpty) 'description': description.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(statusCode: 500, message: 'Unexpected trip creation response.');
    }
    return TripModel.fromJson(raw);
  }

  Future<void> markNotificationsRead(String tripId) async {
    await _client.post('${ApiConfig.trips}/$tripId/notifications/read', body: {});
  }

  Future<List<InvitationModel>> getMyInvitations() async {
    final data = await _client.get(ApiConfig.invitations);
    final raw = data['invitations'];
    if (raw is! List) return const [];
    return raw.whereType<Map<String, dynamic>>().map(InvitationModel.fromJson).toList();
  }

  Future<Map<String, dynamic>> acceptMyInvitation(String invitationId) async {
    return _client.post('${ApiConfig.invitations}/me/$invitationId/accept', body: {});
  }

  Future<Map<String, dynamic>> declineMyInvitation(String invitationId) async {
    return _client.post('${ApiConfig.invitations}/me/$invitationId/decline', body: {});
  }

  Future<TripModel> saveTripPreferences({
    required String tripId,
    required int budget,
    required String vibe,
    required List<String> interests,
    List<String> foodPreferences = const [],
    List<String> accommodationPreferences = const [],
    List<String> activityPreferences = const [],
    String? expectedUpdatedAt,
  }) async {
    final data = await _client.put(
      '${ApiConfig.trips}/$tripId/preferences',
      body: {
        'budget': budget,
        'vibe': vibe,
        'interests': interests,
        'foodPreferences': foodPreferences,
        'accommodationPreferences': accommodationPreferences,
        'activityPreferences': activityPreferences,
        if (expectedUpdatedAt != null && expectedUpdatedAt.trim().isNotEmpty)
          'expectedUpdatedAt': expectedUpdatedAt.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected save-preferences response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> addExpense({
    required String tripId,
    required String title,
    required String category,
    required int amount,
    required String paidById,
    required List<String> splitAmongIds,
    String date = '',
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/expenses',
      body: {
        'title': title.trim(),
        'category': category.trim(),
        'amount': amount,
        'paidById': paidById.trim(),
        'splitAmongIds': splitAmongIds,
        if (date.trim().isNotEmpty) 'date': date.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected add-expense response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> updateExpense({
    required String tripId,
    required String expenseId,
    required String title,
    required String category,
    required int amount,
    required String paidById,
    required List<String> splitAmongIds,
    String date = '',
  }) async {
    final data = await _client.patch(
      '${ApiConfig.trips}/$tripId/expenses/${Uri.encodeComponent(expenseId)}',
      body: {
        'title': title.trim(),
        'category': category.trim(),
        'amount': amount,
        'paidById': paidById.trim(),
        'splitAmongIds': splitAmongIds,
        'date': date.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected update-expense response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> deleteExpense({
    required String tripId,
    required String expenseId,
  }) async {
    final data = await _client.delete(
      '${ApiConfig.trips}/$tripId/expenses/${Uri.encodeComponent(expenseId)}',
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected delete-expense response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> addVotingPlace({
    required String tripId,
    required String name,
    required String category,
    required String description,
    required int estimatedCost,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/voting-places',
      body: {
        'name': name.trim(),
        'category': category.trim(),
        'description': description.trim(),
        'estimatedCost': estimatedCost,
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected add-voting-place response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> voteOnPlace({
    required String tripId,
    required String placeId,
    required String? vote,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/voting-places/${Uri.encodeComponent(placeId)}/vote',
      body: {'vote': vote},
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected vote response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> addPackingItem({
    required String tripId,
    required String name,
    required String category,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/packing',
      body: {
        'name': name.trim(),
        'category': category.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected add-packing-item response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> togglePackingItem({
    required String tripId,
    required String itemId,
    required bool packed,
  }) async {
    final data = await _client.patch(
      '${ApiConfig.trips}/$tripId/packing/${Uri.encodeComponent(itemId)}',
      body: {'packed': packed},
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected toggle-packing-item response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> removePackingItem({
    required String tripId,
    required String itemId,
  }) async {
    final data = await _client.delete(
      '${ApiConfig.trips}/$tripId/packing/${Uri.encodeComponent(itemId)}',
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected remove-packing-item response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> refreshPackingList({
    required String tripId,
    bool enrich = true,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/packing/refresh',
      timeout: ApiConfig.aiGenerationTimeout,
      body: {'enrich': enrich},
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected refresh-packing response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> searchTransportation({
    required String tripId,
    bool refresh = false,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/transportation/search',
      timeout: ApiConfig.aiGenerationTimeout,
      body: {'refresh': refresh},
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected transportation search response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> selectTransportationOption({
    required String tripId,
    required String direction,
    required String optionId,
  }) async {
    final data = await _client.put(
      '${ApiConfig.trips}/$tripId/transportation/selection',
      body: {
        'direction': direction,
        'optionId': optionId,
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected transportation selection response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> updateVehicleSettings({
    required String tripId,
    required String fuelType,
    required double mileage,
    required double fuelPriceINR,
    required double? tollChargesINR,
    required double otherCostsINR,
    required int passengers,
  }) async {
    final data = await _client.put(
      '${ApiConfig.trips}/$tripId/transportation/vehicle-settings',
      body: {
        'fuelType': fuelType,
        'mileage': mileage,
        'fuelPriceINR': fuelPriceINR,
        'tollChargesINR': tollChargesINR,
        'otherCostsINR': otherCostsINR,
        'passengers': passengers,
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected vehicle-settings response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<UpdateTripDetailsResult> updateTripDetails({
    required String tripId,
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
    String? expectedUpdatedAt,
  }) async {
    final data = await _client.patch(
      '${ApiConfig.trips}/$tripId',
      timeout: regenerate ? ApiConfig.aiGenerationTimeout : ApiConfig.requestTimeout,
      body: {
        'name': name.trim(),
        'destination': destination.trim(),
        'startingLocation': startingLocation.trim(),
        'startDate': startDate.trim(),
        'endDate': endDate.trim(),
        'expectedMembers': expectedMembers,
        'budgetPerPerson': budgetPerPerson,
        'description': description.trim(),
        'reopenFinalized': reopenFinalized,
        'regenerate': regenerate,
        if (expectedUpdatedAt != null && expectedUpdatedAt.trim().isNotEmpty)
          'expectedUpdatedAt': expectedUpdatedAt.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected update-trip response from server.',
      );
    }
    final invitations = (data['invitations'] as List?)
            ?.whereType<Map<String, dynamic>>()
            .map(TripInvitationItemModel.fromJson)
            .toList() ??
        const <TripInvitationItemModel>[];
    return UpdateTripDetailsResult(
      trip: TripModel.fromJson(raw),
      invitations: invitations,
      itineraryAffectingChanged: data['itineraryAffectingChanged'] == true,
      regenerated: data['regenerated'] == true,
      itineraryWarning: (data['itineraryWarning'] ?? '').toString(),
    );
  }

  Future<TripModel> archiveTrip(String tripId) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/archive',
      body: {},
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected archive-trip response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<TripModel> duplicateTrip({
    required String tripId,
    required String name,
    required String startDate,
    required String endDate,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/duplicate',
      body: {
        'name': name.trim(),
        'startDate': startDate.trim(),
        'endDate': endDate.trim(),
      },
    );
    final raw = data['trip'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected duplicate-trip response from server.',
      );
    }
    return TripModel.fromJson(raw);
  }

  Future<void> deleteTrip(String tripId) async {
    await _client.delete('${ApiConfig.trips}/$tripId');
  }

  Future<List<TripInvitationItemModel>> listTripInvitations(String tripId) async {
    final data = await _client.get('${ApiConfig.trips}/$tripId/invitations');
    final raw = data['invitations'];
    if (raw is! List) return const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(TripInvitationItemModel.fromJson)
        .toList();
  }

  Future<TripInvitationItemModel> inviteMemberToTrip({
    required String tripId,
    required String email,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/invitations',
      body: {'email': email.trim().toLowerCase()},
    );
    final raw = data['invitation'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected invitation response from server.',
      );
    }
    return TripInvitationItemModel.fromJson(raw);
  }

  Future<TripInvitationItemModel> resendTripInvitation({
    required String tripId,
    required String invitationId,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/invitations/${Uri.encodeComponent(invitationId)}/resend',
      body: {},
    );
    final raw = data['invitation'];
    if (raw is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected resend-invitation response from server.',
      );
    }
    return TripInvitationItemModel.fromJson(raw);
  }

  Future<void> removeTripInvitation({
    required String tripId,
    required String invitationId,
  }) async {
    await _client.delete(
      '${ApiConfig.trips}/$tripId/invitations/${Uri.encodeComponent(invitationId)}',
    );
  }

  Future<Map<String, dynamic>> getInvitationByToken(String token) async {
    return _client.get('${ApiConfig.invitations}/${Uri.encodeComponent(token)}');
  }

  Future<Map<String, dynamic>> acceptInvitationByToken(String token) async {
    return _client.post(
      '${ApiConfig.invitations}/${Uri.encodeComponent(token)}/accept',
      body: {},
    );
  }
}
