double? _numOrNull(dynamic value) {
  if (value == null || value == '') return null;
  if (value is num && value.isFinite) return value.toDouble();
  final parsed = double.tryParse('$value');
  return (parsed != null && parsed.isFinite) ? parsed : null;
}

int? _intOrNull(dynamic value) {
  final n = _numOrNull(value);
  return n?.round();
}

List<String> _strList(dynamic value) {
  if (value is! List) return const [];
  return value.map((e) => e.toString()).where((s) => s.trim().isNotEmpty).toList();
}

class FuelPreset {
  final String key;
  final String label;
  final double mileage;
  final double priceINR;
  final String unit;

  const FuelPreset({
    required this.key,
    required this.label,
    required this.mileage,
    required this.priceINR,
    required this.unit,
  });
}

const Map<String, FuelPreset> kFuelPresets = {
  'petrol': FuelPreset(
    key: 'petrol',
    label: 'Petrol',
    mileage: 16,
    priceINR: 105,
    unit: 'L',
  ),
  'diesel': FuelPreset(
    key: 'diesel',
    label: 'Diesel',
    mileage: 20,
    priceINR: 94,
    unit: 'L',
  ),
  'cng': FuelPreset(
    key: 'cng',
    label: 'CNG',
    mileage: 24,
    priceINR: 85,
    unit: 'kg',
  ),
  'ev': FuelPreset(
    key: 'ev',
    label: 'Electric (EV)',
    mileage: 6.5,
    priceINR: 10,
    unit: 'kWh',
  ),
};

class TransportationLegModel {
  final String mode;
  final String operator;
  final String departurePoint;
  final String arrivalPoint;
  final int? durationMinutes;
  final double? distanceKm;
  final double? fareAmount;
  final String fareCurrency;
  final double? farePerPersonINR;
  final String fareStatus;
  final String fareSource;
  final String departureAt;
  final String arrivalAt;

  const TransportationLegModel({
    this.mode = '',
    this.operator = '',
    this.departurePoint = '',
    this.arrivalPoint = '',
    this.durationMinutes,
    this.distanceKm,
    this.fareAmount,
    this.fareCurrency = '',
    this.farePerPersonINR,
    this.fareStatus = 'unavailable',
    this.fareSource = '',
    this.departureAt = '',
    this.arrivalAt = '',
  });

  factory TransportationLegModel.fromJson(Map<String, dynamic> json) {
    return TransportationLegModel(
      mode: (json['mode'] ?? '').toString(),
      operator: (json['operator'] ?? '').toString(),
      departurePoint: (json['departurePoint'] ?? '').toString(),
      arrivalPoint: (json['arrivalPoint'] ?? '').toString(),
      durationMinutes: _intOrNull(json['durationMinutes']),
      distanceKm: _numOrNull(json['distanceKm']),
      fareAmount: _numOrNull(json['fareAmount']),
      fareCurrency: (json['fareCurrency'] ?? '').toString(),
      farePerPersonINR: _numOrNull(json['farePerPersonINR']),
      fareStatus: (json['fareStatus'] ?? 'unavailable').toString(),
      fareSource: (json['fareSource'] ?? '').toString(),
      departureAt: (json['departureAt'] ?? '').toString(),
      arrivalAt: (json['arrivalAt'] ?? '').toString(),
    );
  }
}

class VehicleCostDetailsModel {
  final String fuelType;
  final String fuelLabel;
  final String fuelUnit;
  final double mileage;
  final double fuelPriceINR;
  final double fuelRequired;
  final double fuelCostINR;
  final double? tollChargesINR;
  final String tollStatus;
  final String tollSourceLabel;
  final double otherCostsINR;
  final double totalVehicleCostINR;
  final int passengers;
  final double perPersonCostINR;
  final bool isEstimate;
  final String assumptionsNote;

  const VehicleCostDetailsModel({
    this.fuelType = 'petrol',
    this.fuelLabel = 'Petrol',
    this.fuelUnit = 'L',
    this.mileage = 16,
    this.fuelPriceINR = 105,
    this.fuelRequired = 0,
    this.fuelCostINR = 0,
    this.tollChargesINR,
    this.tollStatus = 'unavailable',
    this.tollSourceLabel = 'Toll charges not available',
    this.otherCostsINR = 0,
    this.totalVehicleCostINR = 0,
    this.passengers = 1,
    this.perPersonCostINR = 0,
    this.isEstimate = true,
    this.assumptionsNote = '',
  });

  factory VehicleCostDetailsModel.fromJson(Map<String, dynamic> json) {
    return VehicleCostDetailsModel(
      fuelType: (json['fuelType'] ?? 'petrol').toString(),
      fuelLabel: (json['fuelLabel'] ?? 'Petrol').toString(),
      fuelUnit: (json['fuelUnit'] ?? 'L').toString(),
      mileage: _numOrNull(json['mileage']) ?? 16,
      fuelPriceINR: _numOrNull(json['fuelPriceINR']) ?? 105,
      fuelRequired: _numOrNull(json['fuelRequired']) ?? 0,
      fuelCostINR: _numOrNull(json['fuelCostINR']) ?? 0,
      tollChargesINR: _numOrNull(json['tollChargesINR']),
      tollStatus: (json['tollStatus'] ?? 'unavailable').toString(),
      tollSourceLabel:
          (json['tollSourceLabel'] ?? 'Toll charges not available').toString(),
      otherCostsINR: _numOrNull(json['otherCostsINR']) ?? 0,
      totalVehicleCostINR: _numOrNull(json['totalVehicleCostINR']) ?? 0,
      passengers: _intOrNull(json['passengers']) ?? 1,
      perPersonCostINR: _numOrNull(json['perPersonCostINR']) ?? 0,
      isEstimate: json['isEstimate'] != false,
      assumptionsNote: (json['assumptionsNote'] ?? '').toString(),
    );
  }
}

class VehicleConfigModel {
  final String fuelType;
  final double mileage;
  final double fuelPriceINR;
  final double? tollChargesINR;
  final double otherCostsINR;
  final int? passengers;

  const VehicleConfigModel({
    this.fuelType = 'petrol',
    this.mileage = 16,
    this.fuelPriceINR = 105,
    this.tollChargesINR,
    this.otherCostsINR = 0,
    this.passengers,
  });

  factory VehicleConfigModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const VehicleConfigModel();
    return VehicleConfigModel(
      fuelType: (json['fuelType'] ?? 'petrol').toString(),
      mileage: _numOrNull(json['mileage']) ?? 16,
      fuelPriceINR: _numOrNull(json['fuelPriceINR']) ?? 105,
      tollChargesINR: _numOrNull(json['tollChargesINR']),
      otherCostsINR: _numOrNull(json['otherCostsINR']) ?? 0,
      passengers: _intOrNull(json['passengers']),
    );
  }
}

class FareClassModel {
  final String classCode;
  final double? fareINR;
  final String availability;

  const FareClassModel({
    this.classCode = 'Class',
    this.fareINR,
    this.availability = '',
  });

  factory FareClassModel.fromJson(Map<String, dynamic> json) {
    return FareClassModel(
      classCode: (json['classCode'] ?? 'Class').toString(),
      fareINR: _numOrNull(json['fareINR'] ?? json['fare']),
      availability:
          (json['status'] ?? json['availabilityText'] ?? json['availability'] ?? '')
              .toString(),
    );
  }
}

class TransportationOptionModel {
  final String id;
  final String mode;
  final String modeLabel;
  final String operator;
  final String departureStation;
  final String arrivalStation;
  final String departurePoint;
  final String arrivalPoint;
  final String departureAt;
  final String arrivalAt;
  final int? durationMinutes;
  final double? distanceKm;
  final int transferCount;
  final List<String> transferLocations;
  final int? intermediateStopsCount;
  final int? waitMinutes;
  final String serviceCategory;
  final List<String> highways;
  final List<List<double>> routeGeometry;
  final double? ticketFarePerPersonINR;
  final double transferCostPerPersonINR;
  final double transferVehicleCostINR;
  final double transferDistanceKm;
  final List<FareClassModel> fareClasses;
  final double? fareAmount;
  final String fareCurrency;
  final double? groupFareAmount;
  final double? fareRangeMinINR;
  final double? fareRangeMaxINR;
  final double? farePerPersonINR;
  final double? groupFareINR;
  final double? groupFareRangeMinINR;
  final double? groupFareRangeMaxINR;
  final double? flightFarePerPersonINR;
  final String fareStatus;
  final bool budgetImpactIncluded;
  final VehicleCostDetailsModel? vehicleCostDetails;
  final String source;
  final String dataFreshness;
  final String lastUpdatedAt;
  final String sourceUrl;
  final String bookingUrl;
  final List<TransportationLegModel> legs;

  const TransportationOptionModel({
    required this.id,
    required this.mode,
    this.modeLabel = '',
    this.operator = '',
    this.departureStation = '',
    this.arrivalStation = '',
    this.departurePoint = '',
    this.arrivalPoint = '',
    this.departureAt = '',
    this.arrivalAt = '',
    this.durationMinutes,
    this.distanceKm,
    this.transferCount = 0,
    this.transferLocations = const [],
    this.intermediateStopsCount,
    this.waitMinutes,
    this.serviceCategory = '',
    this.highways = const [],
    this.routeGeometry = const [],
    this.ticketFarePerPersonINR,
    this.transferCostPerPersonINR = 0,
    this.transferVehicleCostINR = 0,
    this.transferDistanceKm = 0,
    this.fareClasses = const [],
    this.fareAmount,
    this.fareCurrency = '',
    this.groupFareAmount,
    this.fareRangeMinINR,
    this.fareRangeMaxINR,
    this.farePerPersonINR,
    this.groupFareINR,
    this.groupFareRangeMinINR,
    this.groupFareRangeMaxINR,
    this.flightFarePerPersonINR,
    this.fareStatus = 'unavailable',
    this.budgetImpactIncluded = false,
    this.vehicleCostDetails,
    this.source = '',
    this.dataFreshness = '',
    this.lastUpdatedAt = '',
    this.sourceUrl = '',
    this.bookingUrl = '',
    this.legs = const [],
  });

  double? get computedDistanceKm {
    if (distanceKm != null) {
      return double.parse(distanceKm!.toStringAsFixed(1));
    }
    double total = 0;
    for (final leg in legs) {
      if (leg.distanceKm != null) total += leg.distanceKm!;
    }
    return total > 0 ? double.parse(total.toStringAsFixed(1)) : null;
  }

  factory TransportationOptionModel.fromJson(Map<String, dynamic> json) {
    final rawGeom = (json['routeGeometry'] as List?) ?? const [];
    final geom = <List<double>>[];
    for (final point in rawGeom) {
      if (point is List && point.length >= 2) {
        final lat = _numOrNull(point[0]);
        final lng = _numOrNull(point[1]);
        if (lat != null && lng != null) {
          geom.add([lat, lng]);
        }
      }
    }

    return TransportationOptionModel(
      id: (json['id'] ?? '').toString(),
      mode: (json['mode'] ?? '').toString(),
      modeLabel: (json['modeLabel'] ?? '').toString(),
      operator: (json['operator'] ?? '').toString(),
      departureStation: (json['departureStation'] ?? '').toString(),
      arrivalStation: (json['arrivalStation'] ?? '').toString(),
      departurePoint: (json['departurePoint'] ?? '').toString(),
      arrivalPoint: (json['arrivalPoint'] ?? '').toString(),
      departureAt: (json['departureAt'] ?? '').toString(),
      arrivalAt: (json['arrivalAt'] ?? '').toString(),
      durationMinutes: _intOrNull(json['durationMinutes']),
      distanceKm: _numOrNull(json['distanceKm']),
      transferCount: _intOrNull(json['transferCount']) ?? 0,
      transferLocations: _strList(json['transferLocations']),
      intermediateStopsCount: _intOrNull(json['intermediateStopsCount']),
      waitMinutes: _intOrNull(json['waitMinutes']),
      serviceCategory: (json['serviceCategory'] ?? '').toString(),
      highways: _strList(json['highways']),
      routeGeometry: geom,
      ticketFarePerPersonINR: _numOrNull(json['ticketFarePerPersonINR']),
      transferCostPerPersonINR: _numOrNull(json['transferCostPerPersonINR']) ?? 0,
      transferVehicleCostINR: _numOrNull(json['transferVehicleCostINR']) ?? 0,
      transferDistanceKm: _numOrNull(json['transferDistanceKm']) ?? 0,
      fareClasses: (json['fareClasses'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(FareClassModel.fromJson)
              .toList() ??
          const [],
      fareAmount: _numOrNull(json['fareAmount']),
      fareCurrency: (json['fareCurrency'] ?? '').toString(),
      groupFareAmount: _numOrNull(json['groupFareAmount']),
      fareRangeMinINR: _numOrNull(json['fareRangeMinINR']),
      fareRangeMaxINR: _numOrNull(json['fareRangeMaxINR']),
      farePerPersonINR: _numOrNull(json['farePerPersonINR']),
      groupFareINR: _numOrNull(json['groupFareINR']),
      groupFareRangeMinINR: _numOrNull(json['groupFareRangeMinINR']),
      groupFareRangeMaxINR: _numOrNull(json['groupFareRangeMaxINR']),
      flightFarePerPersonINR: _numOrNull(json['flightFarePerPersonINR']),
      fareStatus: (json['fareStatus'] ?? 'unavailable').toString(),
      budgetImpactIncluded: json['budgetImpactIncluded'] == true,
      vehicleCostDetails: json['vehicleCostDetails'] is Map<String, dynamic>
          ? VehicleCostDetailsModel.fromJson(
              json['vehicleCostDetails'] as Map<String, dynamic>,
            )
          : null,
      source: (json['source'] ?? '').toString(),
      dataFreshness: (json['dataFreshness'] ?? '').toString(),
      lastUpdatedAt: (json['lastUpdatedAt'] ?? '').toString(),
      sourceUrl: (json['sourceUrl'] ?? '').toString(),
      bookingUrl: (json['bookingUrl'] ?? '').toString(),
      legs: (json['legs'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(TransportationLegModel.fromJson)
              .toList() ??
          const [],
    );
  }
}

class TransportationBudgetSummaryModel {
  final double budgetCapPerPersonINR;
  final double baseTripEstimatePerPersonINR;
  final double? outboundJourneyPerPersonINR;
  final double localTransportPerPersonINR;
  final double? returnJourneyPerPersonINR;
  final double estimatedTransportPerPersonINR;
  final double groupTransportTotalINR;
  final double estimatedTripTotalPerPersonINR;
  final double remainingBudgetPerPersonINR;
  final bool overBudget;

  const TransportationBudgetSummaryModel({
    this.budgetCapPerPersonINR = 0,
    this.baseTripEstimatePerPersonINR = 0,
    this.outboundJourneyPerPersonINR,
    this.localTransportPerPersonINR = 0,
    this.returnJourneyPerPersonINR,
    this.estimatedTransportPerPersonINR = 0,
    this.groupTransportTotalINR = 0,
    this.estimatedTripTotalPerPersonINR = 0,
    this.remainingBudgetPerPersonINR = 0,
    this.overBudget = false,
  });

  factory TransportationBudgetSummaryModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const TransportationBudgetSummaryModel();
    return TransportationBudgetSummaryModel(
      budgetCapPerPersonINR: _numOrNull(json['budgetCapPerPersonINR']) ?? 0,
      baseTripEstimatePerPersonINR:
          _numOrNull(json['baseTripEstimatePerPersonINR']) ?? 0,
      outboundJourneyPerPersonINR: _numOrNull(json['outboundJourneyPerPersonINR']),
      localTransportPerPersonINR:
          _numOrNull(json['localTransportPerPersonINR']) ?? 0,
      returnJourneyPerPersonINR: _numOrNull(json['returnJourneyPerPersonINR']),
      estimatedTransportPerPersonINR:
          _numOrNull(json['estimatedTransportPerPersonINR']) ?? 0,
      groupTransportTotalINR: _numOrNull(json['groupTransportTotalINR']) ?? 0,
      estimatedTripTotalPerPersonINR:
          _numOrNull(json['estimatedTripTotalPerPersonINR']) ?? 0,
      remainingBudgetPerPersonINR:
          _numOrNull(json['remainingBudgetPerPersonINR']) ?? 0,
      overBudget: json['overBudget'] == true,
    );
  }
}

class NearbyStationModel {
  final String name;
  final String code;
  final double? distanceKm;

  const NearbyStationModel({
    required this.name,
    this.code = '',
    this.distanceKm,
  });

  factory NearbyStationModel.fromJson(Map<String, dynamic> json) {
    return NearbyStationModel(
      name: (json['name'] ?? '').toString(),
      code: (json['code'] ?? '').toString(),
      distanceKm: _numOrNull(json['distanceKm']),
    );
  }
}

class TransportationPlanModel {
  final String status;
  final String origin;
  final String destination;
  final String firstLocation;
  final String lastLocation;
  final String firstPlaceId;
  final String lastPlaceId;
  final int itineraryVersion;
  final String startDate;
  final String endDate;
  final int travelerCount;
  final double perPersonBudgetINR;
  final VehicleConfigModel vehicleConfig;
  final List<TransportationOptionModel> outboundOptions;
  final List<TransportationOptionModel> returnOptions;
  final String selectedOutboundOptionId;
  final String selectedReturnOptionId;
  final List<NearbyStationModel> originStations;
  final List<NearbyStationModel> destinationStations;
  final List<String> searchedRailCombinations;
  final List<String> notes;
  final TransportationBudgetSummaryModel? budgetSummary;
  final String generatedAt;
  final String lastUpdatedAt;

  const TransportationPlanModel({
    this.status = 'unavailable',
    this.origin = '',
    this.destination = '',
    this.firstLocation = '',
    this.lastLocation = '',
    this.firstPlaceId = '',
    this.lastPlaceId = '',
    this.itineraryVersion = 0,
    this.startDate = '',
    this.endDate = '',
    this.travelerCount = 1,
    this.perPersonBudgetINR = 0,
    this.vehicleConfig = const VehicleConfigModel(),
    this.outboundOptions = const [],
    this.returnOptions = const [],
    this.selectedOutboundOptionId = '',
    this.selectedReturnOptionId = '',
    this.originStations = const [],
    this.destinationStations = const [],
    this.searchedRailCombinations = const [],
    this.notes = const [],
    this.budgetSummary,
    this.generatedAt = '',
    this.lastUpdatedAt = '',
  });

  bool get hasGenerated => generatedAt.trim().isNotEmpty;

  TransportationOptionModel? get selectedOutbound {
    if (selectedOutboundOptionId.isEmpty) return null;
    for (final opt in outboundOptions) {
      if (opt.id == selectedOutboundOptionId) return opt;
    }
    return null;
  }

  TransportationOptionModel? get selectedReturn {
    if (selectedReturnOptionId.isEmpty) return null;
    for (final opt in returnOptions) {
      if (opt.id == selectedReturnOptionId) return opt;
    }
    return null;
  }

  factory TransportationPlanModel.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const TransportationPlanModel();

    final nearby = json['nearbyStations'] is Map<String, dynamic>
        ? json['nearbyStations'] as Map<String, dynamic>
        : const <String, dynamic>{};

    final rawCombos = (json['searchedRailCombinations'] as List?) ?? const [];
    final combos = <String>[];
    for (final item in rawCombos) {
      if (item is Map) {
        final from = (item['fromCode'] ?? '').toString();
        final to = (item['toCode'] ?? '').toString();
        if (from.isNotEmpty || to.isNotEmpty) {
          combos.add('$from→$to');
        }
      } else {
        final text = item.toString().trim();
        if (text.isNotEmpty) combos.add(text);
      }
    }

    return TransportationPlanModel(
      status: (json['status'] ?? 'unavailable').toString(),
      origin: (json['origin'] ?? '').toString(),
      destination: (json['destination'] ?? '').toString(),
      firstLocation: (json['firstLocation'] ?? '').toString(),
      lastLocation: (json['lastLocation'] ?? '').toString(),
      firstPlaceId: (json['firstPlaceId'] ?? '').toString(),
      lastPlaceId: (json['lastPlaceId'] ?? '').toString(),
      itineraryVersion: _intOrNull(json['itineraryVersion']) ?? 0,
      startDate: (json['startDate'] ?? '').toString(),
      endDate: (json['endDate'] ?? '').toString(),
      travelerCount: _intOrNull(json['travelerCount']) ?? 1,
      perPersonBudgetINR: _numOrNull(json['perPersonBudgetINR']) ?? 0,
      vehicleConfig: VehicleConfigModel.fromJson(
        json['vehicleConfig'] is Map<String, dynamic>
            ? json['vehicleConfig'] as Map<String, dynamic>
            : null,
      ),
      outboundOptions: (json['outboundOptions'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(TransportationOptionModel.fromJson)
              .toList() ??
          const [],
      returnOptions: (json['returnOptions'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(TransportationOptionModel.fromJson)
              .toList() ??
          const [],
      selectedOutboundOptionId:
          (json['selectedOutboundOptionId'] ?? '').toString(),
      selectedReturnOptionId: (json['selectedReturnOptionId'] ?? '').toString(),
      originStations: (nearby['origin'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(NearbyStationModel.fromJson)
              .toList() ??
          const [],
      destinationStations: (nearby['destination'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .map(NearbyStationModel.fromJson)
              .toList() ??
          const [],
      searchedRailCombinations: combos,
      notes: _strList(json['notes']),
      budgetSummary: json['budgetSummary'] is Map<String, dynamic>
          ? TransportationBudgetSummaryModel.fromJson(
              json['budgetSummary'] as Map<String, dynamic>,
            )
          : null,
      generatedAt: (json['generatedAt'] ?? '').toString(),
      lastUpdatedAt: (json['lastUpdatedAt'] ?? '').toString(),
    );
  }
}
