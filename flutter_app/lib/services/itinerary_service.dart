import '../core/constants/api_config.dart';
import '../models/trip_model.dart';
import 'api_client.dart';

class GenerateItineraryResult {
  final TripModel trip;
  final String summary;

  const GenerateItineraryResult({
    required this.trip,
    this.summary = '',
  });
}

class ItineraryService {
  final ApiClient _client;

  ItineraryService(this._client);

  /// Builds the exact `expectedReview` snapshot verified by
  /// `backend/services/itineraryService.js#verifyReviewSnapshot`.
  Map<String, dynamic> buildExpectedReview(TripModel trip) {
    final sortedMembers = [...trip.members]
      ..sort((a, b) => a.id.compareTo(b.id));

    return {
      'version': trip.itineraryMeta.version,
      'voteCount': trip.itineraryMeta.voteCount,
      'modifiedAt': trip.itineraryMeta.modifiedAtRaw,
      'status': trip.itineraryMeta.status.isNotEmpty
          ? trip.itineraryMeta.status
          : 'Preliminary',
      'members': sortedMembers.map((member) {
        final submitted = member.preferencesSubmitted;
        return {
          'memberId': member.id,
          'submitted': submitted,
          'budget': submitted ? member.budget : null,
          'vibe': submitted ? member.vibe : '',
          'interests': submitted ? member.interests : <String>[],
        };
      }).toList(),
    };
  }

  Future<GenerateItineraryResult> generateItinerary({
    required TripModel trip,
    String mode = 'group',
    bool preserveCurrentVersion = true,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/${trip.id}/itinerary/generate',
      timeout: ApiConfig.aiGenerationTimeout,
      body: {
        'mode': mode,
        'preserveCurrentVersion': preserveCurrentVersion,
        'expectedReview': buildExpectedReview(trip),
      },
    );

    final rawTrip = data['trip'];
    if (rawTrip is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected itinerary generation response from server.',
      );
    }

    return GenerateItineraryResult(
      trip: TripModel.fromJson(rawTrip),
      summary: (data['summary'] ?? '').toString(),
    );
  }

  Future<TripModel> retryBackgroundGeneration(String tripId) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/generation/retry',
      timeout: ApiConfig.aiGenerationTimeout,
      body: {},
    );
    final rawTrip = data['trip'];
    if (rawTrip is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected retry generation response from server.',
      );
    }
    return TripModel.fromJson(rawTrip);
  }

  Future<TripModel> addActivity({
    required String tripId,
    required int day,
    required String slot,
    required String title,
    required String location,
    String description = '',
    int cost = 0,
    int visitDurationMinutes = 90,
  }) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/itinerary/activities',
      body: {
        'day': day,
        'slot': slot,
        'title': title.trim(),
        'location': location.trim(),
        'description': description.trim(),
        'cost': cost,
        'visitDurationMinutes': visitDurationMinutes,
      },
    );
    final rawTrip = data['trip'];
    if (rawTrip is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected add-activity response from server.',
      );
    }
    return TripModel.fromJson(rawTrip);
  }

  Future<TripModel> approveItinerary(String tripId) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/itinerary/approve',
      body: {},
    );
    final rawTrip = data['trip'];
    if (rawTrip is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected approve-itinerary response from server.',
      );
    }
    return TripModel.fromJson(rawTrip);
  }

  Future<TripModel> reopenItinerary(String tripId) async {
    final data = await _client.post(
      '${ApiConfig.trips}/$tripId/itinerary/reopen',
      body: {},
    );
    final rawTrip = data['trip'];
    if (rawTrip is! Map<String, dynamic>) {
      throw const ApiException(
        statusCode: 500,
        message: 'Unexpected reopen-itinerary response from server.',
      );
    }
    return TripModel.fromJson(rawTrip);
  }
}
