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
}
