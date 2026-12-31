import '../core/constants/api_config.dart';
import '../models/station_model.dart';
import 'api_client.dart';

class StationService {
  final ApiClient _client;

  StationService(this._client);

  Future<StationSearchResult> findNearbyStations({
    required double lat,
    required double lng,
    required StationType type,
    int radiusMeters = 5000,
  }) async {
    final query = Uri(queryParameters: {
      'lat': lat.toStringAsFixed(6),
      'lng': lng.toStringAsFixed(6),
      'type': type.apiValue,
      'radius': radiusMeters.toString(),
    }).query;

    final data = await _client.get('${ApiConfig.stationsNearby}?$query');
    return StationSearchResult.fromJson(data);
  }
}
