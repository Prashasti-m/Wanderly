import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../models/itinerary_model.dart';
import '../../../models/transportation_model.dart';
import '../../../models/trip_model.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';
import '../../../widgets/wanderly_map_view.dart';

/// Mobile equivalent of `frontend/src/features/itinerary/TransportationPlanner.jsx`.
class TripTransportationTab extends StatefulWidget {
  final TripModel trip;
  final VoidCallback? onOpenItinerary;

  const TripTransportationTab({
    super.key,
    required this.trip,
    this.onOpenItinerary,
  });

  @override
  State<TripTransportationTab> createState() => _TripTransportationTabState();
}

class _TripTransportationTabState extends State<TripTransportationTab> {
  String _activeDirection = 'outbound';
  String _modeFilter = 'all';
  bool _showVehicleCalc = false;
  String _lastRouteKey = '';

  final _mileageCtrl = TextEditingController();
  final _fuelPriceCtrl = TextEditingController();
  final _tollCtrl = TextEditingController();
  final _otherCostsCtrl = TextEditingController();
  final _passengersCtrl = TextEditingController();
  String _fuelType = 'petrol';

  @override
  void initState() {
    super.initState();
    _syncVehicleForm(widget.trip);
    _lastRouteKey = _getRouteKey(widget.trip);
    WidgetsBinding.instance.addPostFrameCallback((_) => _maybeAutoSearch());
  }

  @override
  void didUpdateWidget(covariant TripTransportationTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    final nextKey = _getRouteKey(widget.trip);
    if (oldWidget.trip.transportationPlan.lastUpdatedAt !=
            widget.trip.transportationPlan.lastUpdatedAt ||
        oldWidget.trip.transportationPlan.generatedAt !=
            widget.trip.transportationPlan.generatedAt) {
      _syncVehicleForm(widget.trip);
    }
    if (nextKey != _lastRouteKey) {
      _lastRouteKey = nextKey;
      WidgetsBinding.instance.addPostFrameCallback((_) => _maybeAutoSearch());
    }
  }

  @override
  void dispose() {
    _mileageCtrl.dispose();
    _fuelPriceCtrl.dispose();
    _tollCtrl.dispose();
    _otherCostsCtrl.dispose();
    _passengersCtrl.dispose();
    super.dispose();
  }

  void _syncVehicleForm(TripModel trip) {
    final cfg = trip.transportationPlan.vehicleConfig;
    final preset = kFuelPresets[cfg.fuelType] ?? kFuelPresets['petrol']!;
    _fuelType = kFuelPresets.containsKey(cfg.fuelType) ? cfg.fuelType : 'petrol';
    _mileageCtrl.text = _trimNum(cfg.mileage > 0 ? cfg.mileage : preset.mileage);
    _fuelPriceCtrl.text = _trimNum(cfg.fuelPriceINR >= 0 ? cfg.fuelPriceINR : preset.priceINR);
    _tollCtrl.text = cfg.tollChargesINR != null ? _trimNum(cfg.tollChargesINR!) : '';
    _otherCostsCtrl.text = _trimNum(cfg.otherCostsINR);
    _passengersCtrl.text = '${cfg.passengers ?? trip.memberCount}';
  }

  String _trimNum(double value) =>
      value == value.roundToDouble() ? value.round().toString() : value.toString();

  (ActivityModel?, ActivityModel?) _getAnchors(TripModel trip) {
    if (trip.itinerary.isEmpty) return (null, null);
    final days = List<ItineraryDayModel>.from(trip.itinerary)
      ..sort((a, b) => a.day.compareTo(b.day));
    final first = days.first.activities.isNotEmpty ? days.first.activities.first : null;
    final lastDay = days.last;
    final last = lastDay.activities.isNotEmpty ? lastDay.activities.last : null;
    return (first, last);
  }

  String _getRouteKey(TripModel trip) {
    final (first, last) = _getAnchors(trip);
    final firstId = first?.sourceId.isNotEmpty == true ? first!.sourceId : (first?.id ?? '');
    final lastId = last?.sourceId.isNotEmpty == true ? last!.sourceId : (last?.id ?? '');
    final budget = trip.itineraryMeta.perPersonBudget > 0
        ? trip.itineraryMeta.perPersonBudget
        : trip.budgetPerPerson;
    return [
      trip.id,
      trip.startingLocation,
      trip.destination,
      trip.startDate,
      trip.endDate,
      firstId,
      lastId,
      trip.memberCount,
      budget,
      trip.itineraryMeta.version,
    ].join('|');
  }

  bool _planMatchesTrip(TransportationPlanModel plan, TripModel trip) {
    if (!plan.hasGenerated) return false;
    final (first, last) = _getAnchors(trip);
    final firstId = first?.sourceId.isNotEmpty == true ? first!.sourceId : (first?.id ?? '');
    final lastId = last?.sourceId.isNotEmpty == true ? last!.sourceId : (last?.id ?? '');
    final budget = trip.itineraryMeta.perPersonBudget > 0
        ? trip.itineraryMeta.perPersonBudget
        : trip.budgetPerPerson;
    return plan.origin == trip.startingLocation &&
        plan.destination == trip.destination &&
        plan.startDate == trip.startDate &&
        plan.endDate == trip.endDate &&
        plan.firstPlaceId == firstId &&
        plan.lastPlaceId == lastId &&
        plan.itineraryVersion == trip.itineraryMeta.version &&
        plan.travelerCount == trip.memberCount &&
        plan.perPersonBudgetINR.round() == budget;
  }

  void _maybeAutoSearch() {
    if (!mounted) return;
    final trip = widget.trip;
    if (trip.isCompleted ||
        trip.startingLocation.trim().isEmpty ||
        trip.itinerary.isEmpty) {
      return;
    }
    if (_planMatchesTrip(trip.transportationPlan, trip)) return;
    context.read<TripDetailsProvider>().searchTransportation(refresh: false);
  }

  Future<void> _openExternalUrl(String rawUrl) async {
    final uri = Uri.tryParse(rawUrl.trim());
    if (uri == null || !(uri.isScheme('https') || uri.isScheme('http'))) return;
    try {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: Text('Could not open external link.')),
        );
    }
  }

  String _googleMapsTransitUrl(String origin, String destination) {
    final uri = Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'origin': origin,
      'destination': destination,
      'travelmode': 'transit',
    });
    return uri.toString();
  }

  void _onFuelTypeChanged(String next) {
    final preset = kFuelPresets[next] ?? kFuelPresets['petrol']!;
    setState(() {
      _fuelType = next;
      _mileageCtrl.text = _trimNum(preset.mileage);
      _fuelPriceCtrl.text = _trimNum(preset.priceINR);
    });
  }

  Future<void> _applyVehicleSettings(TripDetailsProvider details) async {
    final preset = kFuelPresets[_fuelType] ?? kFuelPresets['petrol']!;
    final mileage = double.tryParse(_mileageCtrl.text.trim()) ?? preset.mileage;
    final fuelPrice = double.tryParse(_fuelPriceCtrl.text.trim()) ?? 0;
    final tollRaw = _tollCtrl.text.trim();
    final toll = tollRaw.isEmpty ? null : double.tryParse(tollRaw);
    final other = double.tryParse(_otherCostsCtrl.text.trim()) ?? 0;
    final passengers = (int.tryParse(_passengersCtrl.text.trim()) ?? 1).clamp(1, 30);

    await details.updateVehicleSettings(
      fuelType: _fuelType,
      mileage: mileage > 0 ? mileage : preset.mileage,
      fuelPriceINR: fuelPrice >= 0 ? fuelPrice : 0,
      tollChargesINR: toll,
      otherCostsINR: other >= 0 ? other : 0,
      passengers: passengers,
    );
  }

  String _formatTimestamp(String iso) {
    final parsed = DateTime.tryParse(iso);
    if (parsed == null) return '';
    return DateFormat('hh:mm a').format(parsed.toLocal());
  }

  String _humanizePlanNote(String note) {
    final text = note.trim();
    if (text.isEmpty) return '';
    if (text.contains('GOOGLE_MAPS_API_KEY') && !text.contains('RAILCORE')) {
      return 'Google Routes toll/transit lookup is unconfigured; OSRM road routes and Reclaim City GTFS schedules remain active.';
    }
    if (text.contains('100 days')) {
      return 'Some live transit timetables only return schedules within the next 100 days.';
    }
    if (text.contains('up to 9 passengers')) {
      return 'Online flight quotes support groups of up to 9 travelers at once.';
    }
    return text;
  }

  bool _matchesFilter(TransportationOptionModel opt, String filterKey) {
    if (filterKey == 'all') return true;
    if (filterKey == 'car') return opt.mode == 'car' || opt.mode == 'taxi';
    return opt.mode == filterKey;
  }

  List<String> _qualityBadges(
    List<TransportationOptionModel> options,
    TransportationOptionModel option,
  ) {
    final badges = <String>[];
    final priced = options.where((e) => e.farePerPersonINR != null).toList();
    if (priced.length >= 2) {
      priced.sort((a, b) => a.farePerPersonINR!.compareTo(b.farePerPersonINR!));
      if (identical(option, priced.first)) badges.add('Cheapest');
    }

    final timed = options.where((e) => e.durationMinutes != null).toList();
    if (timed.length >= 2) {
      timed.sort((a, b) => a.durationMinutes!.compareTo(b.durationMinutes!));
      if (identical(option, timed.first)) badges.add('Fastest');
    }

    final comparable = options
        .where((e) => e.farePerPersonINR != null && e.durationMinutes != null)
        .toList();
    if (comparable.length >= 2) {
      final minCost = comparable
          .map((e) => e.farePerPersonINR!)
          .reduce((a, b) => a < b ? a : b);
      final maxCost = comparable
          .map((e) => e.farePerPersonINR!)
          .reduce((a, b) => a > b ? a : b);
      final minTime = comparable
          .map((e) => e.durationMinutes!)
          .reduce((a, b) => a < b ? a : b);
      final maxTime = comparable
          .map((e) => e.durationMinutes!)
          .reduce((a, b) => a > b ? a : b);

      double score(TransportationOptionModel e) {
        final costScore = maxCost == minCost
            ? 0.0
            : (e.farePerPersonINR! - minCost) / (maxCost - minCost);
        final timeScore = maxTime == minTime
            ? 0.0
            : (e.durationMinutes! - minTime) / (maxTime - minTime);
        return costScore * 0.6 + timeScore * 0.4;
      }

      comparable.sort((a, b) => score(a).compareTo(score(b)));
      if (identical(option, comparable.first)) badges.add('Best Value');
    }
    return badges;
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final trip = widget.trip;
    final isReadOnly = trip.isCompleted;
    final plan = planMatchesTripOrFallback(trip.transportationPlan);

    if (trip.startingLocation.trim().isEmpty) {
      return ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          WanderlyCard(
            color: const Color(0xFFFFFBEB),
            border: const BorderSide(color: Color(0xFFFDE68A)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.pin_drop_outlined, color: Color(0xFFB45309), size: 20),
                    SizedBox(width: 8),
                    Text(
                      'TRANSPORTATION PLANNING',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.7,
                        color: Color(0xFFB45309),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                const Text(
                  'Add a starting location',
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Set the trip starting city from Edit Trip Details so Wanderly can compare trains, buses, and driving routes between your origin and ${trip.destination}.',
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: Color(0xFF92400E),
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ],
      );
    }

    if (trip.itinerary.isEmpty) {
      return ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.pin_drop_outlined, color: AppColors.tealConfirmed, size: 19),
                    SizedBox(width: 6),
                    Text(
                      'TRANSPORTATION PLANNING',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.7,
                        color: AppColors.tealConfirmed,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                const Text(
                  'No itinerary routes yet',
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  isReadOnly
                      ? 'No transportation routes were saved for this completed trip.'
                      : 'Generate an AI itinerary first so Wanderly can anchor outbound and return journeys to your actual first and last destination stops.',
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.muted,
                    height: 1.4,
                  ),
                ),
                if (!isReadOnly && widget.onOpenItinerary != null) ...[
                  const SizedBox(height: 14),
                  WanderlyButton(
                    label: 'Go to AI Itinerary',
                    iconLeft: Icons.auto_awesome_outlined,
                    height: 44,
                    onPressed: widget.onOpenItinerary,
                  ),
                ],
              ],
            ),
          ),
        ],
      );
    }

    final isReady = _planMatchesTrip(plan, trip);
    final outboundOptions = plan.outboundOptions;
    final returnOptions = plan.returnOptions;
    final activeOptions =
        _activeDirection == 'outbound' ? outboundOptions : returnOptions;
    final activeSelectedId = _activeDirection == 'outbound'
        ? plan.selectedOutboundOptionId
        : plan.selectedReturnOptionId;

    TransportationOptionModel? findOption(
      List<TransportationOptionModel> list,
      String id,
    ) {
      for (final o in list) {
        if (o.id == id) return o;
      }
      return null;
    }

    final selectedOutbound =
        findOption(outboundOptions, plan.selectedOutboundOptionId);
    final selectedReturn = findOption(returnOptions, plan.selectedReturnOptionId);
    final budget = plan.budgetSummary;

    final otherDirectionCost = _activeDirection == 'outbound'
        ? ((selectedReturn?.budgetImpactIncluded == true &&
                selectedReturn?.farePerPersonINR != null)
            ? selectedReturn!.farePerPersonINR!
            : 0.0)
        : ((selectedOutbound?.budgetImpactIncluded == true &&
                selectedOutbound?.farePerPersonINR != null)
            ? selectedOutbound!.farePerPersonINR!
            : 0.0);

    final filtered =
        activeOptions.where((o) => _matchesFilter(o, _modeFilter)).toList();
    final counts = {
      'all': activeOptions.length,
      'train': activeOptions.where((o) => o.mode == 'train').length,
      'bus': activeOptions.where((o) => o.mode == 'bus').length,
      'car': activeOptions
          .where((o) => o.mode == 'car' || o.mode == 'taxi')
          .length,
    };

    final friendlyNotes = plan.notes
        .map(_humanizePlanNote)
        .where((s) => s.isNotEmpty)
        .toSet()
        .take(4)
        .toList();

    final originLabel =
        plan.origin.isNotEmpty ? plan.origin : trip.startingLocation;
    final destLabel =
        plan.destination.isNotEmpty ? plan.destination : trip.destination;
    final manualMapsUrl = _googleMapsTransitUrl(
      _activeDirection == 'outbound' ? originLabel : destLabel,
      _activeDirection == 'outbound' ? destLabel : originLabel,
    );

    final fuelPreset = kFuelPresets[_fuelType] ?? kFuelPresets['petrol']!;

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => details.loadTrip(trip.id, refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // Header Card
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(
                            children: [
                              Icon(
                                Icons.route_rounded,
                                size: 16,
                                color: AppColors.tealConfirmed,
                              ),
                              SizedBox(width: 5),
                              Expanded(
                                child: Text(
                                  'TRANSPORTATION PLANNING',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 0.7,
                                    color: AppColors.tealConfirmed,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Train, Bus & Road',
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '$originLabel → $destLabel',
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.muted,
                            ),
                          ),
                          if (plan.lastUpdatedAt.isNotEmpty)
                            Text(
                              'Updated ${_formatTimestamp(plan.lastUpdatedAt)}',
                              style: const TextStyle(
                                fontSize: 10.5,
                                color: AppColors.subtle,
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    WanderlyButton(
                      label: 'Refresh',
                      iconLeft: Icons.refresh_rounded,
                      isLoading: details.isSearchingTransport,
                      variant: WanderlyButtonVariant.outline,
                      fullWidth: false,
                      height: 38,
                      borderRadius: 11,
                      onPressed: (isReadOnly || details.isSearchingTransport)
                          ? null
                          : () => details.searchTransportation(refresh: true),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // Matched Rail Hubs
          if (plan.originStations.isNotEmpty ||
              plan.destinationStations.isNotEmpty ||
              plan.searchedRailCombinations.isNotEmpty) ...[
            const SizedBox(height: 12),
            WanderlyCard(
              color: AppColors.surface,
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (plan.originStations.isNotEmpty ||
                      plan.destinationStations.isNotEmpty)
                    Text(
                      'Matched rail hubs: ${[
                        ...plan.originStations.take(3),
                        ...plan.destinationStations.take(3),
                      ].map((s) {
                        final parts = <String>[];
                        if (s.code.isNotEmpty) parts.add(s.code);
                        if (s.distanceKm != null) parts.add('${s.distanceKm} km');
                        return parts.isNotEmpty
                            ? '${s.name} (${parts.join(', ')})'
                            : s.name;
                      }).join(' · ')}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.muted,
                        height: 1.35,
                      ),
                    ),
                  if (plan.searchedRailCombinations.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Corridors checked: ${plan.searchedRailCombinations.join(', ')}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],

          // Selected Transport & Trip Budget Summary
          if (isReady && budget != null) ...[
            const SizedBox(height: 12),
            WanderlyCard(
              color: AppColors.tealSoft,
              border: BorderSide(
                color: AppColors.tealConfirmed.withValues(alpha: 0.25),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: Row(
                          children: [
                            Icon(
                              Icons.account_balance_wallet_outlined,
                              size: 16,
                              color: AppColors.tealConfirmed,
                            ),
                            SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                'Selected Transport & Budget',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.ink,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        '${AppFormatters.formatCurrency(budget.budgetCapPerPersonINR)}/p cap',
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.muted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: _SelectionSummaryTile(
                          label: 'Outbound selected',
                          value: selectedOutbound != null
                              ? '${selectedOutbound.mode.toUpperCase()} · ${budget.outboundJourneyPerPersonINR != null ? AppFormatters.formatCurrency(budget.outboundJourneyPerPersonINR!) : 'Unavailable'}'
                              : 'None selected',
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SelectionSummaryTile(
                          label: 'Return selected',
                          value: selectedReturn != null
                              ? '${selectedReturn.mode.toUpperCase()} · ${budget.returnJourneyPerPersonINR != null ? AppFormatters.formatCurrency(budget.returnJourneyPerPersonINR!) : 'Unavailable'}'
                              : 'None selected',
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 18, color: AppColors.line),
                  Text(
                    'Local transport: ${AppFormatters.formatCurrency(budget.localTransportPerPersonINR)}/p · Group transport: ${AppFormatters.formatCurrency(budget.groupTransportTotalINR)}',
                    style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 10,
                    runSpacing: 4,
                    alignment: WrapAlignment.spaceBetween,
                    children: [
                      Text(
                        'Est. total: ${AppFormatters.formatCurrency(budget.estimatedTripTotalPerPersonINR)}/p',
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink,
                        ),
                      ),
                      Text(
                        budget.overBudget
                            ? 'Over by ${AppFormatters.formatCurrency(budget.remainingBudgetPerPersonINR.abs())}/p'
                            : '${AppFormatters.formatCurrency(budget.remainingBudgetPerPersonINR)}/p left',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: budget.overBudget
                              ? AppColors.error
                              : AppColors.success,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],

          if (details.transportError.isNotEmpty) ...[
            const SizedBox(height: 12),
            StatusBanner(
              message: details.transportError,
              tone: BannerTone.error,
              actionLabel: isReadOnly ? null : 'Retry',
              onAction: isReadOnly
                  ? null
                  : () => details.searchTransportation(refresh: true),
            ),
          ],

          if (!details.isSearchingTransport && friendlyNotes.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFFDE68A)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final note in friendlyNotes)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 3),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Padding(
                            padding: EdgeInsets.only(top: 2, right: 6),
                            child: Icon(
                              Icons.info_outline_rounded,
                              size: 13.5,
                              color: Color(0xFF92400E),
                            ),
                          ),
                          Expanded(
                            child: Text(
                              note,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: Color(0xFF92400E),
                                height: 1.35,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 14),

          // Outbound / Return Switcher
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: const Color(0xFFE9EFF6),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Row(
              children: [
                Expanded(
                  child: _DirectionTab(
                    label: 'OUTBOUND',
                    route: '$originLabel → $destLabel',
                    active: _activeDirection == 'outbound',
                    onTap: () => setState(() => _activeDirection = 'outbound'),
                  ),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: _DirectionTab(
                    label: 'RETURN',
                    route: '$destLabel → $originLabel',
                    active: _activeDirection == 'return',
                    onTap: () => setState(() => _activeDirection = 'return'),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // Mode Filters + Fuel & Tolls Calculator Toggle
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              for (final entry in [
                ('all', 'All (${counts['all']})'),
                ('train', 'Train (${counts['train']})'),
                ('bus', 'Bus (${counts['bus']})'),
                ('car', 'Vehicle (${counts['car']})'),
              ])
                ChoiceChip(
                  label: Text(entry.$2),
                  selected: _modeFilter == entry.$1,
                  onSelected: (_) => setState(() => _modeFilter = entry.$1),
                  selectedColor: AppColors.tealConfirmed,
                  backgroundColor: AppColors.white,
                  labelStyle: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: _modeFilter == entry.$1
                        ? AppColors.white
                        : AppColors.muted,
                  ),
                ),
              ActionChip(
                avatar: const Icon(
                  Icons.tune_rounded,
                  size: 16,
                  color: AppColors.tealConfirmed,
                ),
                label: const Text('Fuel & Tolls'),
                backgroundColor:
                    _showVehicleCalc ? AppColors.tealSoft : AppColors.white,
                onPressed: isReadOnly
                    ? null
                    : () => setState(() => _showVehicleCalc = !_showVehicleCalc),
              ),
              ActionChip(
                avatar: Icon(
                  _fuelType == 'ev'
                      ? Icons.ev_station_rounded
                      : Icons.local_gas_station_rounded,
                  size: 16,
                  color: AppColors.primaryBlue,
                ),
                label: Text(_fuelType == 'ev' ? 'Nearby EV' : 'Nearby Fuel'),
                backgroundColor: AppColors.white,
                onPressed: () => context.push(
                  _fuelType == 'ev' ? '/stations?type=ev' : '/stations?type=fuel',
                ),
              ),
            ],
          ),

          // Private Vehicle Calculator
          if (_showVehicleCalc && !isReadOnly) ...[
            const SizedBox(height: 12),
            WanderlyCard(
              color: AppColors.surface,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.local_gas_station_rounded,
                            size: 17,
                            color: AppColors.tealConfirmed,
                          ),
                          SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              'Private Vehicle Calculator',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                        ],
                      ),
                      Text(
                        'Shared per passenger',
                        style: TextStyle(fontSize: 10.5, color: AppColors.subtle),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _fuelType,
                          isExpanded: true,
                          decoration: const InputDecoration(
                            labelText: 'Fuel type',
                            isDense: true,
                          ),
                          items: kFuelPresets.values
                              .map(
                                (p) => DropdownMenuItem(
                                  value: p.key,
                                  child: Text(p.label),
                                ),
                              )
                              .toList(),
                          onChanged: (v) {
                            if (v != null) _onFuelTypeChanged(v);
                          },
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _passengersCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Passengers',
                            isDense: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _mileageCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: InputDecoration(
                            labelText: 'Mileage (km/${fuelPreset.unit})',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _fuelPriceCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: InputDecoration(
                            labelText: 'Price (₹/${fuelPreset.unit})',
                            isDense: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _tollCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Toll charges (₹)',
                            hintText: 'Auto / optional',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _otherCostsCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Parking/permit (₹)',
                            isDense: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Uses OSRM road distance ÷ mileage × price + tolls.',
                          style: TextStyle(fontSize: 10.5, color: AppColors.subtle),
                        ),
                      ),
                      const SizedBox(width: 8),
                      WanderlyButton(
                        label: 'Recalculate',
                        loadingLabel: 'Updating...',
                        isLoading: details.isSavingVehicleSettings,
                        variant: WanderlyButtonVariant.accent,
                        fullWidth: false,
                        height: 38,
                        borderRadius: 11,
                        onPressed: details.isSavingVehicleSettings
                            ? null
                            : () => _applyVehicleSettings(details),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 14),

          // Results Area
          if (details.isSearchingTransport && !isReady)
            WanderlyCard(
              color: AppColors.surface,
              child: const Row(
                children: [
                  SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.tealConfirmed,
                    ),
                  ),
                  SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Searching train, bus GTFS, and OSRM road options...',
                      style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                    ),
                  ),
                ],
              ),
            )
          else if (filtered.isEmpty)
            WanderlyCard(
              color: AppColors.surface,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _modeFilter == 'train'
                        ? 'No direct or nearby train schedules returned for this route.'
                        : _modeFilter == 'bus'
                            ? 'No verified GTFS bus schedule available between these stops.'
                            : 'No routes returned for this filter.',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  InkWell(
                    onTap: () => _openExternalUrl(manualMapsUrl),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Check transit on Google Maps',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.tealConfirmed,
                          ),
                        ),
                        SizedBox(width: 4),
                        Icon(
                          Icons.open_in_new_rounded,
                          size: 14,
                          color: AppColors.tealConfirmed,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            )
          else
            for (final option in filtered) ...[
              Builder(
                builder: (_) {
                  final projectedTotal = budget != null
                      ? budget.baseTripEstimatePerPersonINR +
                          (option.budgetImpactIncluded &&
                                  option.farePerPersonINR != null
                              ? option.farePerPersonINR!
                              : 0.0) +
                          otherDirectionCost
                      : null;
                  final budgetFits = (budget != null &&
                          option.budgetImpactIncluded &&
                          projectedTotal != null)
                      ? projectedTotal <= budget.budgetCapPerPersonINR
                      : null;

                  return _JourneyOptionCard(
                    option: option,
                    badges: _qualityBadges(activeOptions, option),
                    selected: activeSelectedId == option.id,
                    selecting: isReadOnly || details.isSavingTransportSelection,
                    budgetFits: budgetFits,
                    onSelect: () => details.selectTransportationOption(
                      direction: _activeDirection,
                      optionId: option.id,
                    ),
                    onOpenUrl: _openExternalUrl,
                  );
                },
              ),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }

  TransportationPlanModel planMatchesTripOrFallback(TransportationPlanModel plan) =>
      plan;
}

class _DirectionTab extends StatelessWidget {
  final String label;
  final String route;
  final bool active;
  final VoidCallback onTap;

  const _DirectionTab({
    required this.label,
    required this.route,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
        decoration: BoxDecoration(
          color: active ? AppColors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          boxShadow: active
              ? [
                  BoxShadow(
                    color: AppColors.ink.withValues(alpha: 0.06),
                    blurRadius: 6,
                    offset: const Offset(0, 2),
                  ),
                ]
              : null,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.6,
                color: AppColors.tealConfirmed,
              ),
            ),
            Text(
              route,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.ink,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SelectionSummaryTile extends StatelessWidget {
  final String label;
  final String value;

  const _SelectionSummaryTile({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(11),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 10.5, color: AppColors.muted),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}

class _JourneyOptionCard extends StatefulWidget {
  final TransportationOptionModel option;
  final List<String> badges;
  final bool selected;
  final bool selecting;
  final bool? budgetFits;
  final VoidCallback onSelect;
  final ValueChanged<String> onOpenUrl;

  const _JourneyOptionCard({
    required this.option,
    required this.badges,
    required this.selected,
    required this.selecting,
    required this.budgetFits,
    required this.onSelect,
    required this.onOpenUrl,
  });

  @override
  State<_JourneyOptionCard> createState() => _JourneyOptionCardState();
}

class _JourneyOptionCardState extends State<_JourneyOptionCard> {
  bool _expanded = false;

  IconData _modeIcon(String mode) {
    final key = mode.toLowerCase();
    if (key.contains('flight') || key.contains('air')) return Icons.flight_rounded;
    if (key.contains('train') ||
        key.contains('rail') ||
        key.contains('subway') ||
        key.contains('metro')) {
      return Icons.train_rounded;
    }
    if (key.contains('bus')) return Icons.directions_bus_rounded;
    if (key.contains('walk')) return Icons.directions_walk_rounded;
    return Icons.directions_car_rounded;
  }

  String _formatDuration(int? minutes) {
    if (minutes == null) return 'Duration unavailable';
    final hrs = minutes ~/ 60;
    final rem = minutes % 60;
    if (hrs == 0) return '$rem min';
    return rem > 0 ? '$hrs hr $rem min' : '$hrs hr';
  }

  ({String label, String badge, Color bg, Color fg, String hint}) _priceInfo(
    TransportationOptionModel opt,
  ) {
    if (opt.mode == 'walking') {
      return (
        label: 'Free',
        badge: 'Actual',
        bg: AppColors.successBg,
        fg: AppColors.success,
        hint: '',
      );
    }
    if (opt.fareRangeMinINR != null && opt.fareRangeMaxINR != null) {
      final range = opt.fareRangeMinINR == opt.fareRangeMaxINR
          ? AppFormatters.formatCurrency(opt.fareRangeMinINR!)
          : '${AppFormatters.formatCurrency(opt.fareRangeMinINR!)} – ${AppFormatters.formatCurrency(opt.fareRangeMaxINR!)}';
      return (
        label: '$range / person',
        badge: opt.fareStatus == 'estimated' ? 'Estimated' : 'Provider',
        bg: const Color(0xFFFFFBEB),
        fg: AppColors.amberText,
        hint: opt.fareStatus == 'estimated'
            ? 'Estimated fare range based on route distance and travel time. Please confirm before travelling.'
            : '',
      );
    }
    if (opt.farePerPersonINR != null) {
      final isEst = opt.fareStatus == 'estimated';
      final isActual =
          opt.fareStatus == 'provider' || opt.fareStatus == 'live_quote';
      return (
        label: '${AppFormatters.formatCurrency(opt.farePerPersonINR!)} / person',
        badge: isEst ? 'Estimated' : (isActual ? 'Actual' : 'Partial'),
        bg: isEst
            ? const Color(0xFFFFFBEB)
            : (isActual ? AppColors.successBg : AppColors.softBlue),
        fg: isEst
            ? AppColors.amberText
            : (isActual ? AppColors.success : AppColors.primaryBlue),
        hint: isEst
            ? (opt.vehicleCostDetails?.assumptionsNote.isNotEmpty == true
                ? opt.vehicleCostDetails!.assumptionsNote
                : 'Estimated fare based on road distance and fuel configuration.')
            : '',
      );
    }
    if (opt.flightFarePerPersonINR != null) {
      return (
        label:
            '${AppFormatters.formatCurrency(opt.flightFarePerPersonINR!)} / person',
        badge: 'Partial fare',
        bg: AppColors.softBlue,
        fg: AppColors.primaryBlue,
        hint: 'Includes the main ticket only — local transfer fares are unavailable.',
      );
    }
    if (opt.fareAmount != null) {
      final curr = opt.fareCurrency.toUpperCase();
      return (
        label: '${curr.isNotEmpty ? '$curr ' : ''}${opt.fareAmount!.round()} / person',
        badge: opt.fareStatus == 'partial' ? 'Partial fare' : 'Provider currency',
        bg: AppColors.softBlue,
        fg: AppColors.primaryBlue,
        hint: 'Shown in the provider currency because INR conversion is unavailable.',
      );
    }
    return (
      label: 'Fare unavailable',
      badge: 'Unavailable',
      bg: AppColors.surface,
      fg: AppColors.muted,
      hint: "Ticket fare data isn't provided by this feed; please verify before booking.",
    );
  }

  String _groupPrice(TransportationOptionModel opt) {
    if (opt.mode == 'walking') return 'Free';
    if (opt.groupFareRangeMinINR != null && opt.groupFareRangeMaxINR != null) {
      return opt.groupFareRangeMinINR == opt.groupFareRangeMaxINR
          ? AppFormatters.formatCurrency(opt.groupFareRangeMinINR!)
          : '${AppFormatters.formatCurrency(opt.groupFareRangeMinINR!)} – ${AppFormatters.formatCurrency(opt.groupFareRangeMaxINR!)}';
    }
    if (opt.groupFareINR != null) {
      return AppFormatters.formatCurrency(opt.groupFareINR!);
    }
    if (opt.groupFareAmount != null) {
      return '${opt.fareCurrency.toUpperCase()} ${opt.groupFareAmount!.round()}'.trim();
    }
    return 'Unavailable';
  }

  @override
  Widget build(BuildContext context) {
    final opt = widget.option;
    final price = _priceInfo(opt);
    final totalKm = opt.computedDistanceKm;
    final vc = opt.vehicleCostDetails;

    return WanderlyCard(
      border: BorderSide(
        color: widget.selected ? AppColors.tealConfirmed : AppColors.line,
        width: widget.selected ? 1.8 : 1,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Container(
                          width: 28,
                          height: 28,
                          decoration: BoxDecoration(
                            color: AppColors.tealConfirmed.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Icon(
                            _modeIcon(opt.mode),
                            size: 16,
                            color: AppColors.tealConfirmed,
                          ),
                        ),
                        Text(
                          opt.modeLabel.isNotEmpty ? opt.modeLabel : opt.mode,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppColors.ink,
                          ),
                        ),
                        if (widget.selected)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.successBg,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'Selected',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: AppColors.success,
                              ),
                            ),
                          ),
                      ],
                    ),
                    if (opt.operator.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        opt.operator,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: AppColors.tealConfirmed,
                        ),
                      ),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      '${opt.departureStation.isNotEmpty ? opt.departureStation : opt.departurePoint} → ${opt.arrivalStation.isNotEmpty ? opt.arrivalStation : opt.arrivalPoint}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    price.label,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  Text(
                    'Group: ${_groupPrice(opt)}',
                    style: const TextStyle(fontSize: 10.5, color: AppColors.muted),
                  ),
                  const SizedBox(height: 4),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 7,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: price.bg,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      price.badge,
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: price.fg,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),

          if (widget.badges.isNotEmpty || opt.highways.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final badge in widget.badges)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: badge == 'Cheapest'
                          ? AppColors.lightBlue
                          : (badge == 'Fastest'
                              ? const Color(0xFFFFFBEB)
                              : AppColors.tealSoft),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      badge,
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: badge == 'Cheapest'
                            ? AppColors.primaryBlue
                            : (badge == 'Fastest'
                                ? AppColors.amberText
                                : AppColors.tealConfirmed),
                      ),
                    ),
                  ),
                for (final hw in opt.highways.take(3))
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      hw,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        color: AppColors.muted,
                      ),
                    ),
                  ),
              ],
            ),
          ],

          const SizedBox(height: 8),
          Wrap(
            spacing: 10,
            runSpacing: 4,
            children: [
              if (opt.departureAt.isNotEmpty || opt.arrivalAt.isNotEmpty)
                Text(
                  '${opt.departureAt.isNotEmpty ? opt.departureAt : '--:--'} → ${opt.arrivalAt.isNotEmpty ? opt.arrivalAt : '--:--'}',
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
              Text(
                _formatDuration(opt.durationMinutes),
                style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
              ),
              if (totalKm != null)
                Text(
                  '$totalKm km',
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.tealConfirmed,
                  ),
                ),
              Text(
                opt.transferCount == 0
                    ? 'Direct'
                    : '${opt.transferCount} ${opt.transferCount == 1 ? 'transfer' : 'transfers'}',
                style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
              ),
              if (widget.budgetFits != null)
                Text(
                  widget.budgetFits! ? 'Fits budget' : 'Over budget',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: widget.budgetFits!
                        ? AppColors.success
                        : AppColors.error,
                  ),
                ),
            ],
          ),

          if (vc != null && vc.tollStatus == 'unavailable') ...[
            const SizedBox(height: 6),
            Text(
              'Fuel est. ${AppFormatters.formatCurrency(vc.fuelCostINR)} (${vc.fuelRequired} ${vc.fuelUnit}) · Toll charges not available',
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: AppColors.amberText,
              ),
            ),
          ],

          if (opt.mode == 'train' &&
              (opt.ticketFarePerPersonINR != null ||
                  opt.transferCostPerPersonINR > 0 ||
                  opt.fareClasses.isNotEmpty)) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(9),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(11),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (opt.ticketFarePerPersonINR != null)
                    Text(
                      'Train ticket: ${AppFormatters.formatCurrency(opt.ticketFarePerPersonINR!)}/p',
                      style: const TextStyle(fontSize: 11, color: AppColors.ink),
                    ),
                  if (opt.transferCostPerPersonINR > 0)
                    Text(
                      'Station transfer (${opt.transferDistanceKm} km): +${AppFormatters.formatCurrency(opt.transferCostPerPersonINR)}/p',
                      style: const TextStyle(fontSize: 11, color: AppColors.muted),
                    ),
                  if (opt.fareClasses.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        for (final fc in opt.fareClasses.take(5))
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.white,
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: AppColors.line),
                            ),
                            child: Text(
                              '${fc.classCode} ${fc.fareINR != null ? AppFormatters.formatCurrency(fc.fareINR!) : 'N/A'}${fc.availability.isNotEmpty ? ' · ${fc.availability}' : ''}',
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],

          if (opt.mode == 'bus' &&
              (opt.serviceCategory.isNotEmpty ||
                  opt.intermediateStopsCount != null ||
                  opt.transferLocations.isNotEmpty ||
                  (opt.waitMinutes ?? 0) > 0 ||
                  opt.transferCostPerPersonINR > 0)) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (opt.serviceCategory.isNotEmpty)
                  _BusBadge(opt.serviceCategory),
                if (opt.intermediateStopsCount != null)
                  _BusBadge('${opt.intermediateStopsCount} stops'),
                if (opt.transferLocations.isNotEmpty)
                  _BusBadge('Transfer: ${opt.transferLocations.join(', ')}'),
                if ((opt.waitMinutes ?? 0) > 0)
                  _BusBadge('${opt.waitMinutes}m wait'),
                if (opt.transferCostPerPersonINR > 0)
                  _BusBadge(
                    'Last-mile (${opt.transferDistanceKm} km): +${AppFormatters.formatCurrency(opt.transferCostPerPersonINR)}/p',
                  ),
              ],
            ),
          ],

          const Divider(height: 20, color: AppColors.line),
          Text(
            opt.dataFreshness.isNotEmpty ? opt.dataFreshness : opt.source,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 10.5, color: AppColors.subtle),
          ),
          const SizedBox(height: 6),
          Wrap(
            alignment: WrapAlignment.end,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 6,
            runSpacing: 6,
            children: [
              TextButton(
                onPressed: () => setState(() => _expanded = !_expanded),
                child: Text(_expanded ? 'Hide details' : 'Journey details'),
              ),
              WanderlyButton(
                label: widget.selected ? 'Selected' : 'Select',
                variant: widget.selected
                    ? WanderlyButtonVariant.accent
                    : WanderlyButtonVariant.outline,
                fullWidth: false,
                height: 36,
                borderRadius: 10,
                onPressed: widget.selecting ? null : widget.onSelect,
              ),
            ],
          ),

          if (_expanded) ...[
            const Divider(height: 18, color: AppColors.line),
            if (price.hint.isNotEmpty) ...[
              Text(
                price.hint,
                style: const TextStyle(
                  fontSize: 11.5,
                  color: AppColors.muted,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: 10),
            ],
            if (vc != null) ...[
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.line),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Vehicle Cost Breakdown (${vc.passengers} sharing)',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 6),
                    _KvRow(
                      'Fuel required (${vc.fuelLabel})',
                      '${vc.fuelRequired} ${vc.fuelUnit}',
                    ),
                    _KvRow(
                      'Fuel cost (@ ₹${vc.fuelPriceINR}/${vc.fuelUnit})',
                      AppFormatters.formatCurrency(vc.fuelCostINR),
                    ),
                    _KvRow(
                      'Toll charges',
                      vc.tollChargesINR != null
                          ? AppFormatters.formatCurrency(vc.tollChargesINR!)
                          : 'Toll charges not available',
                    ),
                    if (vc.otherCostsINR > 0)
                      _KvRow(
                        'Other travel costs',
                        AppFormatters.formatCurrency(vc.otherCostsINR),
                      ),
                    const Divider(height: 12, color: AppColors.line),
                    _KvRow(
                      'Total vehicle cost',
                      AppFormatters.formatCurrency(vc.totalVehicleCostINR),
                      bold: true,
                    ),
                    _KvRow(
                      'Per-person share',
                      AppFormatters.formatCurrency(vc.perPersonCostINR),
                      bold: true,
                      valueColor: AppColors.tealConfirmed,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 10),
            ],
            if (opt.legs.isNotEmpty) ...[
              for (var i = 0; i < opt.legs.length; i++) ...[
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(9),
                  margin: const EdgeInsets.only(bottom: 6),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${i + 1}. ${opt.legs[i].mode}${opt.legs[i].operator.isNotEmpty ? ' · ${opt.legs[i].operator}' : ''}',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            Text(
                              '${opt.legs[i].departurePoint} → ${opt.legs[i].arrivalPoint}',
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.muted,
                              ),
                            ),
                            if (opt.legs[i].departureAt.isNotEmpty ||
                                opt.legs[i].arrivalAt.isNotEmpty)
                              Text(
                                '${opt.legs[i].departureAt.isNotEmpty ? opt.legs[i].departureAt : '--:--'} – ${opt.legs[i].arrivalAt.isNotEmpty ? opt.legs[i].arrivalAt : '--:--'}',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.ink,
                                ),
                              ),
                          ],
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            _formatDuration(opt.legs[i].durationMinutes),
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.muted,
                            ),
                          ),
                          if (opt.legs[i].distanceKm != null)
                            Text(
                              '${opt.legs[i].distanceKm} km',
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.subtle,
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ],
            if (opt.routeGeometry.length >= 2) ...[
              const SizedBox(height: 6),
              _RouteGeometryPreview(points: opt.routeGeometry),
            ],
            if (opt.bookingUrl.isNotEmpty || opt.sourceUrl.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 16,
                runSpacing: 6,
                children: [
                  if (opt.bookingUrl.isNotEmpty)
                    InkWell(
                      onTap: () => widget.onOpenUrl(opt.bookingUrl),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            'Open provider / map',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.tealConfirmed,
                            ),
                          ),
                          SizedBox(width: 4),
                          Icon(
                            Icons.open_in_new_rounded,
                            size: 13,
                            color: AppColors.tealConfirmed,
                          ),
                        ],
                      ),
                    ),
                  if (opt.sourceUrl.isNotEmpty)
                    InkWell(
                      onTap: () => widget.onOpenUrl(opt.sourceUrl),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            'Source',
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.muted,
                            ),
                          ),
                          SizedBox(width: 4),
                          Icon(
                            Icons.open_in_new_rounded,
                            size: 13,
                            color: AppColors.muted,
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ],
          ],
        ],
      ),
    );
  }
}

class _RouteGeometryPreview extends StatelessWidget {
  final List<List<double>> points;

  const _RouteGeometryPreview({required this.points});

  @override
  Widget build(BuildContext context) {
    final validPoints = points.where((p) => p.length >= 2).toList();
    if (validPoints.isEmpty) return const SizedBox.shrink();
    final coords = [
      for (final p in validPoints) WanderlyMapCoordinate(p[0], p[1]),
    ];
    final pins = [
      WanderlyMapPin(
        id: 'route-start',
        lat: coords.first.lat,
        lng: coords.first.lng,
        label: 'A',
        title: 'Route Start',
        color: AppColors.tealConfirmed,
      ),
      if (coords.length > 1)
        WanderlyMapPin(
          id: 'route-end',
          lat: coords.last.lat,
          lng: coords.last.lng,
          label: 'B',
          title: 'Route End',
          color: AppColors.primaryBlue,
        ),
    ];

    return Container(
      height: 145,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.line),
      ),
      child: WanderlyMapView(
        height: 145,
        centerLat: coords.first.lat,
        centerLng: coords.first.lng,
        zoom: 9.0,
        pins: pins,
        polylinePoints: coords,
        polylineColor: AppColors.tealConfirmed,
      ),
    );
  }
}

class _BusBadge extends StatelessWidget {
  final String label;

  const _BusBadge(this.label);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(7),
        border: Border.all(color: AppColors.line),
      ),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w600,
          color: AppColors.ink,
        ),
      ),
    );
  }
}

class _KvRow extends StatelessWidget {
  final String label;
  final String value;
  final bool bold;
  final Color? valueColor;

  const _KvRow(
    this.label,
    this.value, {
    this.bold = false,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: bold ? FontWeight.w800 : FontWeight.w500,
                color: bold ? AppColors.ink : AppColors.muted,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Text(
            value,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: bold ? FontWeight.w800 : FontWeight.w700,
              color: valueColor ?? AppColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}
