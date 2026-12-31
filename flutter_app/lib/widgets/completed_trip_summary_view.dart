import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../core/utils/split_calculator.dart';
import '../models/transportation_model.dart';
import '../models/trip_model.dart';
import '../services/itinerary_pdf_service.dart';
import 'member_avatar.dart';
import 'wanderly_button.dart';

/// Mobile read-only briefing port of
/// `frontend/src/features/trips/CompletedTripSummaryView.jsx`.
class CompletedTripSummaryView extends StatefulWidget {
  final TripModel trip;
  final bool isOrganizer;
  final VoidCallback onBack;
  final VoidCallback onDuplicate;
  final VoidCallback? onDelete;

  const CompletedTripSummaryView({
    super.key,
    required this.trip,
    required this.isOrganizer,
    required this.onBack,
    required this.onDuplicate,
    this.onDelete,
  });

  @override
  State<CompletedTripSummaryView> createState() =>
      _CompletedTripSummaryViewState();
}

class _CompletedTripSummaryViewState extends State<CompletedTripSummaryView> {
  bool _isExportingPdf = false;

  Future<void> _downloadPdf() async {
    if (_isExportingPdf) return;
    setState(() => _isExportingPdf = true);
    try {
      final fileName = await ItineraryPdfService.shareItineraryPdf(
        trip: widget.trip,
        days: widget.trip.itinerary,
        budgetBreakdown: widget.trip.itineraryMeta.budgetBreakdown,
        version: widget.trip.itineraryMeta.version,
        statusLabel: 'Completed',
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text('PDF ready: $fileName'),
            backgroundColor: AppColors.navy,
          ),
        );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Unable to generate PDF right now. Please try again.'),
            backgroundColor: AppColors.error,
          ),
        );
    } finally {
      if (mounted) setState(() => _isExportingPdf = false);
    }
  }

  String _cleanDayTitle(String title, int dayNumber) {
    final cleaned = title
        .replaceFirst(RegExp('^\\s*day\\s*$dayNumber\\s*[:\\-–—.]\\s*', caseSensitive: false), '')
        .trim();
    return cleaned.isNotEmpty ? cleaned : 'Day $dayNumber';
  }

  String _formatMinutes(int? minutes) {
    if (minutes == null || minutes <= 0) return '—';
    final hrs = minutes ~/ 60;
    final rem = minutes % 60;
    if (hrs > 0 && rem > 0) return '${hrs}h ${rem}m';
    if (hrs > 0) return '${hrs}h';
    return '${rem}m';
  }

  String _formatJourneyTime(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return '—';
    if (RegExp(r'^\d{1,2}:\d{2}').hasMatch(trimmed)) return trimmed;
    final parsed = DateTime.tryParse(trimmed);
    if (parsed == null) return trimmed;
    final h = parsed.hour % 12 == 0 ? 12 : parsed.hour % 12;
    final m = parsed.minute.toString().padLeft(2, '0');
    final suffix = parsed.hour >= 12 ? 'PM' : 'AM';
    return '$h:$m $suffix';
  }

  @override
  Widget build(BuildContext context) {
    final trip = widget.trip;
    final isOrganizer = widget.isOrganizer;
    final onBack = widget.onBack;
    final onDuplicate = widget.onDuplicate;
    final onDelete = widget.onDelete;

    final durationDays =
        AppFormatters.getTripDurationDays(trip.startDate, trip.endDate);
    final members = trip.members;
    final memberCount = members.isNotEmpty ? members.length : 1;
    final split = SplitCalculator.calculate(members, trip.expenses);
    final totalSpent = split.totalSpent;
    final perPersonSpend = (totalSpent / memberCount).round();
    final remainingBudget = trip.totalGroupBudget - totalSpent;

    final itinerary = trip.itinerary;
    final totalStops = itinerary.fold<int>(
      0,
      (sum, day) => sum + day.activities.length,
    );

    final memberNames = {
      for (final m in members) ...{
        m.id: m.name,
        m.memberId: m.name,
      },
    };

    final catTotals = <String, double>{};
    for (final exp in trip.expenses) {
      final cat = exp.category.isNotEmpty ? exp.category : 'Other';
      catTotals[cat] = (catTotals[cat] ?? 0) + exp.amount;
    }
    final topCategories = catTotals.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));

    final sortedVotes = [...trip.votingPlaces]
      ..sort((a, b) => (b.likes - b.dislikes).compareTo(a.likes - a.dislikes));

    final packingList = trip.packingList;
    final packedCount = packingList.where((p) => p.packed).length;
    final packingPct = packingList.isNotEmpty
        ? ((packedCount / packingList.length) * 100).round()
        : 0;
    final packingByCat = <String, ({int packed, int total})>{};
    for (final item in packingList) {
      final cat = item.category.isNotEmpty ? item.category : 'Other';
      final prev = packingByCat[cat] ?? (packed: 0, total: 0);
      packingByCat[cat] = (
        packed: prev.packed + (item.packed ? 1 : 0),
        total: prev.total + 1,
      );
    }

    final plan = trip.transportationPlan;
    final outbound = plan.selectedOutbound;
    final returnLeg = plan.selectedReturn;
    final originLabel = trip.startingLocation.trim().isNotEmpty
        ? trip.startingLocation
        : (plan.origin.isNotEmpty ? plan.origin : trip.destination);
    final firstStop = plan.firstLocation.isNotEmpty
        ? plan.firstLocation
        : (itinerary.isNotEmpty && itinerary.first.activities.isNotEmpty
            ? itinerary.first.activities.first.location
            : trip.destination);
    final lastStop = plan.lastLocation.isNotEmpty
        ? plan.lastLocation
        : (itinerary.isNotEmpty && itinerary.last.activities.isNotEmpty
            ? itinerary.last.activities.last.location
            : trip.destination);

    final completedLabel = trip.completedAt.isNotEmpty
        ? AppFormatters.formatDate(trip.completedAt)
        : AppFormatters.formatDate(trip.endDate);

    final weatherLine = (trip.weatherMeta.tempMinC != null &&
            trip.weatherMeta.tempMaxC != null)
        ? '${trip.weatherMeta.tempMinC!.round()}°C – ${trip.weatherMeta.tempMaxC!.round()}°C'
            '${trip.weatherMeta.rainProbabilityMax != null ? ' · ${trip.weatherMeta.rainProbabilityMax!.round()}% rain' : ''}'
        : (trip.weatherSummary.isNotEmpty ? trip.weatherSummary : 'Not recorded');

    final refId = trip.id.length > 8
        ? trip.id.substring(trip.id.length - 8).toUpperCase()
        : trip.id.toUpperCase();

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        backgroundColor: AppColors.white,
        surfaceTintColor: AppColors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          tooltip: 'Back to Previous Trips',
          onPressed: onBack,
        ),
        title: const Text(
          'Completed Trip Briefing',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        actions: [
          if (isOrganizer && onDelete != null)
            IconButton(
              icon: const Icon(Icons.delete_outline_rounded, color: AppColors.error),
              tooltip: 'Delete trip permanently',
              onPressed: onDelete,
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
        children: [
          // Top action bar
          Wrap(
            spacing: 10,
            runSpacing: 8,
            alignment: WrapAlignment.start,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              WanderlyButton(
                label: 'Duplicate / Plan Again',
                iconLeft: Icons.copy_rounded,
                fullWidth: false,
                height: 40,
                borderRadius: 11,
                onPressed: onDuplicate,
              ),
              if (trip.itinerary.isNotEmpty)
                WanderlyButton(
                  label: 'Download PDF',
                  loadingLabel: 'Preparing PDF...',
                  isLoading: _isExportingPdf,
                  iconLeft: Icons.picture_as_pdf_outlined,
                  variant: WanderlyButtonVariant.outline,
                  fullWidth: false,
                  height: 40,
                  borderRadius: 11,
                  onPressed: _isExportingPdf ? null : _downloadPdf,
                ),
              if (isOrganizer && onDelete != null)
                WanderlyButton(
                  label: 'Delete',
                  iconLeft: Icons.delete_outline_rounded,
                  variant: WanderlyButtonVariant.outline,
                  fullWidth: false,
                  height: 40,
                  borderRadius: 11,
                  onPressed: onDelete,
                ),
            ],
          ),
          const SizedBox(height: 14),

          // Main Dossier Container
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.line),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Signature Teal Header Bar
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.teal,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'WANDERLY ARCHIVE · READ-ONLY BRIEFING',
                              style: TextStyle(
                                fontSize: 9.5,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.1,
                                color: Color(0xCCFFFFFF),
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              trip.name,
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                color: AppColors.white,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 10,
                              runSpacing: 4,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(
                                      Icons.place_outlined,
                                      size: 13.5,
                                      color: AppColors.amberAccent,
                                    ),
                                    const SizedBox(width: 3),
                                    Flexible(
                                      child: Text(
                                        trip.destination,
                                        style: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.white,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                Text(
                                  'Completed $completedLabel',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    color: Color(0xDDFFFFFF),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 10),
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: AppColors.white.withValues(alpha: 0.16),
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: AppColors.white.withValues(alpha: 0.25),
                          ),
                        ),
                        child: const Icon(
                          Icons.schedule_rounded,
                          color: AppColors.white,
                          size: 22,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),

                // Metadata rows
                _MetadataRow(label: 'Trip', value: trip.name),
                _MetadataRow(
                  label: 'Dates',
                  value:
                      '${AppFormatters.formatDateRange(trip.startDate, trip.endDate)} ($durationDays ${durationDays == 1 ? 'day' : 'days'})',
                ),
                _MetadataRow(
                  label: 'Travelers',
                  value:
                      '${members.isNotEmpty ? members.map((m) => m.name).join(', ') : '—'} (${members.length})',
                ),
                _MetadataRow(label: 'From', value: originLabel),
                _MetadataRow(label: 'Weather', value: weatherLine),
                _MetadataRow(
                  label: 'Status',
                  value:
                      'Completed · $totalStops itinerary ${totalStops == 1 ? 'stop' : 'stops'}',
                ),
                if (trip.description.trim().isNotEmpty)
                  _MetadataRow(label: 'Notes', value: trip.description.trim()),

                const SizedBox(height: 18),
                const Text(
                  'Travel & Budget Summary',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.teal,
                  ),
                ),
                const SizedBox(height: 10),

                _TransportTicketStrip(
                  stubLabel: 'Outbound',
                  stubColor: AppColors.teal,
                  date: AppFormatters.formatDate(trip.startDate),
                  option: outbound,
                  fallbackFrom: originLabel,
                  fallbackTo: firstStop,
                  fallbackSub: 'Start of trip',
                  formatMinutes: _formatMinutes,
                  formatTime: _formatJourneyTime,
                ),
                const SizedBox(height: 10),

                _TransportTicketStrip(
                  stubLabel: 'Return',
                  stubColor: const Color(0xFF0F4C5C),
                  date: AppFormatters.formatDate(trip.endDate),
                  option: returnLeg,
                  fallbackFrom: lastStop,
                  fallbackTo: originLabel,
                  fallbackSub: 'End of trip',
                  formatMinutes: _formatMinutes,
                  formatTime: _formatJourneyTime,
                ),
                const SizedBox(height: 10),

                // Finances strip
                _TicketStripContainer(
                  stubLabel: 'Finances',
                  stubColor: AppColors.navy,
                  fields: [
                    ('Planned Group Budget', AppFormatters.formatCurrency(trip.totalGroupBudget)),
                    (
                      'Total Expenses Logged',
                      '${AppFormatters.formatCurrency(totalSpent)} (${trip.expenses.length} items)',
                    ),
                    (
                      'vs. Budget',
                      trip.totalGroupBudget > 0
                          ? (remainingBudget >= 0
                              ? '${AppFormatters.formatCurrency(remainingBudget)} under'
                              : '${AppFormatters.formatCurrency(remainingBudget.abs())} over')
                          : '—',
                    ),
                    (
                      'Top Categories',
                      topCategories.isNotEmpty
                          ? topCategories
                              .take(3)
                              .map((e) => '${e.key} (${AppFormatters.formatCurrency(e.value)})')
                              .join(' · ')
                          : 'No expenses recorded',
                    ),
                    (
                      'Settlement Status',
                      split.settlements.isEmpty
                          ? 'All settled up'
                          : '${split.settlements.length} pending transfer${split.settlements.length == 1 ? '' : 's'}',
                    ),
                  ],
                  highlightLabel: 'AVG. / PERSON',
                  highlightValue: AppFormatters.formatCurrency(perPersonSpend),
                  highlightSub:
                      'Across $memberCount ${memberCount == 1 ? 'traveler' : 'travelers'}',
                ),

                const SizedBox(height: 20),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Day by day',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppColors.teal,
                        ),
                      ),
                    ),
                    Text(
                      '${itinerary.length} ${itinerary.length == 1 ? 'day' : 'days'} · $totalStops ${totalStops == 1 ? 'stop' : 'stops'}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                if (itinerary.isEmpty)
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.line),
                    ),
                    child: const Text(
                      'No itinerary stops were saved for this trip.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                    ),
                  )
                else
                  for (final day in itinerary) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: 12),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.line),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 10,
                            ),
                            decoration: const BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.vertical(
                                top: Radius.circular(13),
                              ),
                              border: Border(
                                bottom: BorderSide(color: AppColors.line),
                              ),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 26,
                                  height: 26,
                                  decoration: const BoxDecoration(
                                    color: AppColors.teal,
                                    shape: BoxShape.circle,
                                  ),
                                  alignment: Alignment.center,
                                  child: Text(
                                    '${day.day}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.white,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'Day ${day.day}${AppFormatters.getWeekdayLabel(day.date).isNotEmpty ? ' · ${AppFormatters.getWeekdayLabel(day.date)}' : ''}',
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.ink,
                                        ),
                                      ),
                                      Text(
                                        _cleanDayTitle(day.title, day.day),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          color: AppColors.muted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                if (day.date.isNotEmpty)
                                  Text(
                                    AppFormatters.formatDate(day.date),
                                    style: const TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.muted,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          if (day.activities.isEmpty)
                            const Padding(
                              padding: EdgeInsets.all(14),
                              child: Text(
                                'No stops listed for this day.',
                                style: TextStyle(fontSize: 12, color: AppColors.muted),
                              ),
                            )
                          else
                            for (var i = 0; i < day.activities.length; i++) ...[
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 9,
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    SizedBox(
                                      width: 68,
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            day.activities[i].startTime.isNotEmpty
                                                ? day.activities[i].startTime
                                                : day.activities[i].slot,
                                            style: const TextStyle(
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.teal,
                                            ),
                                          ),
                                          if (day.activities[i].startTime.isNotEmpty)
                                            Text(
                                              day.activities[i].slot,
                                              style: const TextStyle(
                                                fontSize: 10,
                                                color: AppColors.muted,
                                              ),
                                            ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            day.activities[i].title,
                                            style: const TextStyle(
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.ink,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Wrap(
                                            spacing: 8,
                                            runSpacing: 2,
                                            children: [
                                              if (day.activities[i].displayLocation.isNotEmpty)
                                                Text(
                                                  day.activities[i].displayLocation,
                                                  style: const TextStyle(
                                                    fontSize: 11,
                                                    color: AppColors.muted,
                                                  ),
                                                ),
                                              Text(
                                                [
                                                  if (day.activities[i].displayDuration.isNotEmpty)
                                                    day.activities[i].displayDuration,
                                                  if (day.activities[i].cost > 0)
                                                    AppFormatters.formatCurrency(
                                                      day.activities[i].cost,
                                                    ),
                                                ].join(' · '),
                                                style: const TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w600,
                                                  color: AppColors.muted,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (i < day.activities.length - 1)
                                const Divider(height: 1, color: AppColors.line),
                            ],
                          if (day.foodRecommendations.isNotEmpty)
                            Container(
                              width: double.infinity,
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
                              decoration: const BoxDecoration(
                                color: Color(0xFFFDF9EC),
                                borderRadius: BorderRadius.vertical(
                                  bottom: Radius.circular(13),
                                ),
                                border: Border(
                                  top: BorderSide(color: AppColors.line),
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(
                                    Icons.restaurant_outlined,
                                    size: 14,
                                    color: Color(0xFFC96B16),
                                  ),
                                  const SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      'Dining: ${day.foodRecommendations.map((f) => f.name).join(', ')}',
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: Color(0xFF6F5820),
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
                const Text(
                  'Expense Log & Settlements',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.teal,
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.line),
                  ),
                  child: trip.expenses.isEmpty
                      ? const Padding(
                          padding: EdgeInsets.all(16),
                          child: Text(
                            'No shared expenses were logged for this trip.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12, color: AppColors.muted),
                          ),
                        )
                      : Column(
                          children: [
                            for (var i = 0; i < trip.expenses.length; i++) ...[
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 9,
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            trip.expenses[i].title,
                                            style: const TextStyle(
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.ink,
                                            ),
                                          ),
                                          Text(
                                            '${trip.expenses[i].category} · Paid by ${memberNames[trip.expenses[i].paidById] ?? 'Member'}'
                                            '${trip.expenses[i].date.isNotEmpty ? ' · ${AppFormatters.formatDate(trip.expenses[i].date)}' : ''}',
                                            style: const TextStyle(
                                              fontSize: 11,
                                              color: AppColors.muted,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Text(
                                      AppFormatters.formatCurrency(
                                        trip.expenses[i].amount,
                                      ),
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.ink,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (i < trip.expenses.length - 1)
                                const Divider(height: 1, color: AppColors.line),
                            ],
                          ],
                        ),
                ),
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.line),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'FINAL SETTLEMENTS',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.5,
                          color: AppColors.muted,
                        ),
                      ),
                      const SizedBox(height: 6),
                      if (split.settlements.isEmpty)
                        const Row(
                          children: [
                            Icon(Icons.check_circle_outline_rounded,
                                size: 15, color: AppColors.success),
                            SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                'All settled up — no balances owed.',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.success,
                                ),
                              ),
                            ),
                          ],
                        )
                      else
                        for (final s in split.settlements)
                          Container(
                            margin: const EdgeInsets.only(bottom: 6),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 8,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.white,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AppColors.line),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${s.from.name.split(' ').first} → ${s.to.name.split(' ').first}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.ink,
                                    ),
                                  ),
                                ),
                                Text(
                                  AppFormatters.formatCurrency(s.amount),
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.teal,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      if (split.memberBalances.isNotEmpty) ...[
                        const Divider(height: 16, color: AppColors.line),
                        const Text(
                          'MEMBER TOTALS',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.5,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 6),
                        for (final b in split.memberBalances)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    b.member.name,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.ink,
                                    ),
                                  ),
                                ),
                                Text(
                                  'Paid ${AppFormatters.formatCurrency(b.paid)} · Share ${AppFormatters.formatCurrency(b.fairShare)}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppColors.muted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ],
                  ),
                ),

                const SizedBox(height: 18),
                const Divider(height: 1, color: AppColors.line),
                const SizedBox(height: 14),

                // Travelers & Preferences
                _SectionCard(
                  title: 'TRAVELERS & PREFERENCES (${members.length})',
                  child: Column(
                    children: [
                      for (final m in members)
                        Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.white,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: AppColors.line),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  MemberAvatar(
                                    name: m.name,
                                    hexColor: m.avatarColor,
                                    radius: 13,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      m.name,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.ink,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    m.isOrganizer ? 'Organizer' : 'Member',
                                    style: const TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.teal,
                                    ),
                                  ),
                                ],
                              ),
                              if (m.preferencesSubmitted) ...[
                                const SizedBox(height: 5),
                                Text(
                                  '${m.budget != null ? AppFormatters.formatCurrency(m.budget!) : 'Budget N/A'} · ${m.vibe}'
                                  '${m.interests.isNotEmpty ? ' · ${m.interests.take(3).join(', ')}' : ''}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppColors.muted,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),

                // Group Voting Highlights
                _SectionCard(
                  title: 'GROUP VOTES (${sortedVotes.length})',
                  child: sortedVotes.isEmpty
                      ? const Text(
                          'No voted places recorded.',
                          style: TextStyle(fontSize: 12, color: AppColors.muted),
                        )
                      : Column(
                          children: [
                            for (var i = 0; i < sortedVotes.length && i < 5; i++)
                              Container(
                                margin: const EdgeInsets.only(bottom: 6),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 8,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.white,
                                  borderRadius: BorderRadius.circular(10),
                                  border: Border.all(color: AppColors.line),
                                ),
                                child: Row(
                                  children: [
                                    if (i == 0 && sortedVotes[i].likes > 0) ...[
                                      const Icon(
                                        Icons.emoji_events_outlined,
                                        size: 14,
                                        color: AppColors.amberAccent,
                                      ),
                                      const SizedBox(width: 6),
                                    ],
                                    Expanded(
                                      child: Text(
                                        sortedVotes[i].name,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.ink,
                                        ),
                                      ),
                                    ),
                                    Text(
                                      '${sortedVotes[i].likes}↑ ${sortedVotes[i].dislikes}↓',
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: AppColors.muted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                ),
                const SizedBox(height: 12),

                // Packing Recap
                _SectionCard(
                  title: 'PACKING RECAP ($packingPct%)',
                  child: packingList.isEmpty
                      ? const Text(
                          'No packing checklist saved.',
                          style: TextStyle(fontSize: 12, color: AppColors.muted),
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(999),
                              child: LinearProgressIndicator(
                                value: packingList.isNotEmpty
                                    ? packedCount / packingList.length
                                    : 0,
                                minHeight: 8,
                                backgroundColor: AppColors.line,
                                valueColor: const AlwaysStoppedAnimation<Color>(
                                  AppColors.teal,
                                ),
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '$packedCount of ${packingList.length} items packed',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.muted,
                              ),
                            ),
                            const SizedBox(height: 8),
                            for (final entry in packingByCat.entries)
                              Container(
                                margin: const EdgeInsets.only(bottom: 5),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 6,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.white,
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: AppColors.line),
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        entry.key,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          color: AppColors.muted,
                                        ),
                                      ),
                                    ),
                                    Text(
                                      '${entry.value.packed}/${entry.value.total}',
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.ink,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                ),

                const SizedBox(height: 16),
                const Divider(height: 1, color: AppColors.line),
                const SizedBox(height: 10),
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  spacing: 12,
                  runSpacing: 4,
                  children: [
                    const Text(
                      'Wanderly Trip Briefing · Generated from archived trip records',
                      style: TextStyle(fontSize: 10.5, color: AppColors.muted),
                    ),
                    Text(
                      'Ref: $refId',
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MetadataRow extends StatelessWidget {
  final String label;
  final String value;

  const _MetadataRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 7),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: AppColors.line)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 78,
            child: Text(
              '$label:',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.ink,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: AppColors.muted,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TransportTicketStrip extends StatelessWidget {
  final String stubLabel;
  final Color stubColor;
  final String date;
  final TransportationOptionModel? option;
  final String fallbackFrom;
  final String fallbackTo;
  final String fallbackSub;
  final String Function(int?) formatMinutes;
  final String Function(String) formatTime;

  const _TransportTicketStrip({
    required this.stubLabel,
    required this.stubColor,
    required this.date,
    required this.option,
    required this.fallbackFrom,
    required this.fallbackTo,
    required this.fallbackSub,
    required this.formatMinutes,
    required this.formatTime,
  });

  @override
  Widget build(BuildContext context) {
    final opt = option;
    final fromLabel = opt != null
        ? (opt.departureStation.isNotEmpty
            ? opt.departureStation
            : (opt.departurePoint.isNotEmpty ? opt.departurePoint : fallbackFrom))
        : fallbackFrom;
    final toLabel = opt != null
        ? (opt.arrivalStation.isNotEmpty
            ? opt.arrivalStation
            : (opt.arrivalPoint.isNotEmpty ? opt.arrivalPoint : fallbackTo))
        : fallbackTo;
    final modeText = opt != null
        ? '${opt.modeLabel.isNotEmpty ? opt.modeLabel : opt.mode}${opt.operator.isNotEmpty ? ' · ${opt.operator}' : ''}'
        : 'Not booked in app';
    final timeText = (opt != null && opt.departureAt.isNotEmpty)
        ? '${formatTime(opt.departureAt)} → ${formatTime(opt.arrivalAt)}'
        : '—';

    return _TicketStripContainer(
      stubLabel: stubLabel,
      stubColor: stubColor,
      fields: [
        ('Date', date),
        ('Mode / Operator', modeText),
        ('Duration', opt != null ? formatMinutes(opt.durationMinutes) : '—'),
        ('From', fromLabel),
        ('To', toLabel),
        ('Time', timeText),
      ],
      highlightLabel: opt?.farePerPersonINR != null ? 'FARE / PERSON' : 'LEG STATUS',
      highlightValue: opt?.farePerPersonINR != null
          ? AppFormatters.formatCurrency(opt!.farePerPersonINR!)
          : 'Logged',
      highlightSub: (opt != null && opt.fareStatus.isNotEmpty && opt.fareStatus != 'unavailable')
          ? '${opt.fareStatus} fare'
          : fallbackSub,
    );
  }
}

class _TicketStripContainer extends StatelessWidget {
  final String stubLabel;
  final Color stubColor;
  final List<(String, String)> fields;
  final String highlightLabel;
  final String highlightValue;
  final String highlightSub;

  const _TicketStripContainer({
    required this.stubLabel,
    required this.stubColor,
    required this.fields,
    required this.highlightLabel,
    required this.highlightValue,
    required this.highlightSub,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.line),
        color: AppColors.white,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            color: stubColor,
            child: Text(
              stubLabel.toUpperCase(),
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.7,
                color: AppColors.white,
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Wrap(
              spacing: 14,
              runSpacing: 8,
              children: [
                for (final f in fields)
                  ConstrainedBox(
                    constraints: const BoxConstraints(minWidth: 110, maxWidth: 260),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          f.$1.toUpperCase(),
                          style: const TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          f.$2.isNotEmpty ? f.$2 : '—',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.ink,
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: const BoxDecoration(
              color: Color(0xFFFDF3D7),
              border: Border(top: BorderSide(color: Color(0xFFE5D5A6))),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        highlightLabel,
                        style: const TextStyle(
                          fontSize: 9.5,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF8C6D1F),
                        ),
                      ),
                      Text(
                        highlightSub,
                        style: const TextStyle(
                          fontSize: 10.5,
                          color: Color(0xFF6F5820),
                        ),
                      ),
                    ],
                  ),
                ),
                Text(
                  highlightValue,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  final String title;
  final Widget child;

  const _SectionCard({required this.title, required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.5,
              color: AppColors.teal,
            ),
          ),
          const SizedBox(height: 8),
          child,
        ],
      ),
    );
  }
}
