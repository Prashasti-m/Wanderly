import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/trip_model.dart';
import '../models/weather_replan_model.dart';
import 'status_banner.dart';
import 'wanderly_button.dart';

/// Mobile bottom-sheet port of `frontend/src/features/itinerary/WeatherImpactModal.jsx`.
class WeatherImpactSheet extends StatefulWidget {
  final TripModel trip;
  final bool isFinalized;
  final Future<WeatherImpactResultModel> Function() onAnalyze;
  final VoidCallback? onProceedToReplan;

  const WeatherImpactSheet({
    super.key,
    required this.trip,
    required this.isFinalized,
    required this.onAnalyze,
    this.onProceedToReplan,
  });

  static Future<void> show(
    BuildContext context, {
    required TripModel trip,
    required bool isFinalized,
    required Future<WeatherImpactResultModel> Function() onAnalyze,
    VoidCallback? onProceedToReplan,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => WeatherImpactSheet(
        trip: trip,
        isFinalized: isFinalized,
        onAnalyze: onAnalyze,
        onProceedToReplan: onProceedToReplan,
      ),
    );
  }

  @override
  State<WeatherImpactSheet> createState() => _WeatherImpactSheetState();
}

class _WeatherImpactSheetState extends State<WeatherImpactSheet> {
  bool _loading = true;
  String _error = '';
  WeatherImpactResultModel? _data;

  @override
  void initState() {
    super.initState();
    _runAnalysis();
  }

  Future<void> _runAnalysis() async {
    setState(() {
      _loading = true;
      _error = '';
      _data = null;
    });
    try {
      final result = await widget.onAnalyze();
      if (!mounted) return;
      setState(() {
        _data = result;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('ApiException', '').trim();
        if (_error.isEmpty) {
          _error = 'Unable to analyze weather impact right now.';
        }
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    final counts = data?.impactCounts ?? const WeatherImpactCountsModel();
    final affectedCount = counts.affectedCount;

    final byDay = <int, List<WeatherImpactActivityModel>>{};
    for (final act in data?.activities ?? const <WeatherImpactActivityModel>[]) {
      byDay.putIfAbsent(act.day, () => []).add(act);
    }

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (ctx, scrollController) {
        return SafeArea(
          child: Column(
            children: [
              const SizedBox(height: 10),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.line,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 12, 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Weather-Based Activity Impact Analysis',
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Evaluating planned activities for ${widget.trip.destination}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1, color: AppColors.line),
              Expanded(
                child: _loading
                    ? _buildLoadingState()
                    : _error.isNotEmpty
                        ? _buildErrorState()
                        : data != null && !data.weatherAvailable
                            ? _buildUnavailableState(data)
                            : data != null
                                ? _buildContentState(
                                    data: data,
                                    counts: counts,
                                    byDay: byDay,
                                    scrollController: scrollController,
                                  )
                                : const SizedBox.shrink(),
              ),
              if (!_loading && _error.isEmpty && data != null)
                Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                  decoration: const BoxDecoration(
                    color: AppColors.white,
                    border: Border(top: BorderSide(color: AppColors.line)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (data.weatherAvailable) ...[
                        Text(
                          widget.isFinalized
                              ? 'This itinerary is finalized. Reopen it first if you want to replan activities.'
                              : affectedCount > 0
                                  ? 'Your itinerary is unchanged. You can close this and replan anytime.'
                                  : 'All activities look compatible with the current forecast.',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 10),
                      ],
                      Wrap(
                        alignment: WrapAlignment.end,
                        spacing: 10,
                        runSpacing: 8,
                        children: [
                          WanderlyButton(
                            label: 'Close',
                            variant: WanderlyButtonVariant.outline,
                            fullWidth: false,
                            height: 42,
                            onPressed: () => Navigator.of(context).pop(),
                          ),
                          if (data.weatherAvailable &&
                              !widget.isFinalized &&
                              affectedCount > 0 &&
                              widget.onProceedToReplan != null)
                            WanderlyButton(
                              label: 'Proceed to Replan Itinerary',
                              iconLeft: Icons.auto_awesome_rounded,
                              fullWidth: false,
                              height: 42,
                              onPressed: () {
                                Navigator.of(context).pop();
                                widget.onProceedToReplan!();
                              },
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildLoadingState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: AppColors.tealSoft,
                borderRadius: BorderRadius.circular(16),
              ),
              child: const Center(
                child: SizedBox(
                  width: 24,
                  height: 24,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.6,
                    color: AppColors.teal,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'Fetching Open-Meteo forecasts & analyzing activities...',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Checking every scheduled stop against date-specific weather conditions for ${widget.trip.destination}. Your itinerary will not be modified.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12.5,
                color: AppColors.muted,
                height: 1.4,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildErrorState() {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        StatusBanner(
          message: 'Could not complete weather impact analysis. $_error',
          tone: BannerTone.error,
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: WanderlyButton(
                label: 'Close',
                variant: WanderlyButtonVariant.outline,
                height: 44,
                onPressed: () => Navigator.of(context).pop(),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: WanderlyButton(
                label: 'Try Again',
                iconLeft: Icons.refresh_rounded,
                height: 44,
                onPressed: _runAnalysis,
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildUnavailableState(WeatherImpactResultModel data) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        StatusBanner(
          message: 'Weather Forecast Unavailable. ${data.summary}',
          tone: BannerTone.warning,
        ),
      ],
    );
  }

  Widget _buildContentState({
    required WeatherImpactResultModel data,
    required WeatherImpactCountsModel counts,
    required Map<int, List<WeatherImpactActivityModel>> byDay,
    required ScrollController scrollController,
  }) {
    final (Color basisBg, Color basisFg) = switch (data.weatherBasis) {
      'live_forecast' => (AppColors.successBg, AppColors.success),
      'mixed_forecast_and_seasonal' => (
          const Color(0xFFFEF3C7),
          AppColors.amberText,
        ),
      _ => (const Color(0xFFE0E7FF), const Color(0xFF3730A3)),
    };

    return ListView(
      controller: scrollController,
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
      children: [
        // Weather Overview & Daily Strip
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFFF0F9FC),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.teal.withValues(alpha: 0.2)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.wb_sunny_outlined, size: 16, color: AppColors.teal),
                      const SizedBox(width: 5),
                      Flexible(
                        child: Text(
                          data.weatherBasisLabel.isNotEmpty
                              ? data.weatherBasisLabel
                              : (data.weather.weatherMetaLabel.isNotEmpty
                                  ? data.weather.weatherMetaLabel
                                  : 'Open-Meteo Forecast'),
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.teal,
                          ),
                        ),
                      ),
                    ],
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: basisBg,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      data.basisBadgeText.toUpperCase(),
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: basisFg,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.line),
                    ),
                    child: Text(
                      '${data.activities.length} activit${data.activities.length == 1 ? 'y' : 'ies'} analyzed',
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.ink,
                      ),
                    ),
                  ),
                ],
              ),
              if (data.isHistoricalSeasonal && data.weatherBasisNote.isNotEmpty) ...[
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFFBEB),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFDE68A)),
                  ),
                  child: Text(
                    'Seasonal Outlook Notice: ${data.weatherBasisNote}',
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppColors.amberText,
                      height: 1.35,
                    ),
                  ),
                ),
              ],
              if (data.weather.weatherSummary.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(
                  data.weather.weatherSummary,
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
              ],
              if (data.summary.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  data.summary,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.muted,
                    height: 1.4,
                  ),
                ),
              ],
              if (data.weather.daily.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final day in data.weather.daily)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                        decoration: BoxDecoration(
                          color: AppColors.white,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: AppColors.line),
                        ),
                        child: Wrap(
                          spacing: 5,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              AppFormatters.formatDate(day.date),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                              decoration: BoxDecoration(
                                color: day.isSeasonal
                                    ? const Color(0xFFEEF2FF)
                                    : AppColors.successBg,
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: Text(
                                day.isSeasonal ? 'SEASONAL AVG' : 'LIVE',
                                style: TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.w700,
                                  color: day.isSeasonal
                                      ? const Color(0xFF4338CA)
                                      : AppColors.success,
                                ),
                              ),
                            ),
                            if (day.condition.isNotEmpty)
                              Text(
                                day.condition,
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
              ],
            ],
          ),
        ),
        const SizedBox(height: 12),

        // 4 Classification Summary Counters
        Row(
          children: [
            Expanded(
              child: _ImpactCounterCard(
                label: 'High',
                count: counts.high,
                bg: const Color(0xFFFFF1F2),
                border: const Color(0xFFFECDD3),
                fg: const Color(0xFF9F1239),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _ImpactCounterCard(
                label: 'Medium',
                count: counts.medium,
                bg: const Color(0xFFFFFBEB),
                border: const Color(0xFFFDE68A),
                fg: AppColors.amberText,
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _ImpactCounterCard(
                label: 'Low',
                count: counts.low,
                bg: const Color(0xFFF0F9FF),
                border: const Color(0xFFBAE6FD),
                fg: const Color(0xFF075985),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _ImpactCounterCard(
                label: 'None',
                count: counts.noImpact,
                bg: AppColors.successBg,
                border: const Color(0xFFA7F3D0),
                fg: AppColors.success,
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),

        // Activity-by-Activity Breakdown
        for (final entry in byDay.entries) ...[
          Row(
            children: [
              Expanded(
                child: Text(
                  'Day ${entry.key} · ${AppFormatters.formatDate(entry.value.first.date)}',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
              ),
              if (entry.value.first.dayForecast?.condition.isNotEmpty == true)
                Flexible(
                  child: Text(
                    entry.value.first.dayForecast!.condition,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          for (final item in entry.value) ...[
            _ImpactActivityCard(item: item),
            const SizedBox(height: 10),
          ],
          const SizedBox(height: 6),
        ],
      ],
    );
  }
}

class _ImpactCounterCard extends StatelessWidget {
  final String label;
  final int count;
  final Color bg;
  final Color border;
  final Color fg;

  const _ImpactCounterCard({
    required this.label,
    required this.count,
    required this.bg,
    required this.border,
    required this.fg,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 9),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 9.5,
              fontWeight: FontWeight.w700,
              color: fg.withValues(alpha: 0.85),
            ),
          ),
          const SizedBox(height: 2),
          Text(
            '$count',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}

class _ImpactActivityCard extends StatelessWidget {
  final WeatherImpactActivityModel item;

  const _ImpactActivityCard({required this.item});

  @override
  Widget build(BuildContext context) {
    final (
      Color cardBg,
      Color cardBorder,
      Color badgeBg,
      Color badgeFg,
      IconData icon,
      String label,
    ) = switch (item.impactLevel) {
      'High' => (
          const Color(0xFFFFF1F2).withValues(alpha: 0.65),
          const Color(0xFFFECDD3),
          const Color(0xFFFFE4E6),
          const Color(0xFF9F1239),
          Icons.warning_amber_rounded,
          'High Impact',
        ),
      'Medium' => (
          const Color(0xFFFFFBEB).withValues(alpha: 0.65),
          const Color(0xFFFDE68A),
          const Color(0xFFFEF3C7),
          AppColors.amberText,
          Icons.grain_rounded,
          'Medium Impact',
        ),
      'Low' => (
          const Color(0xFFF0F9FF).withValues(alpha: 0.65),
          const Color(0xFFBAE6FD),
          const Color(0xFFE0F2FE),
          const Color(0xFF075985),
          Icons.info_outline_rounded,
          'Low Impact',
        ),
      _ => (
          AppColors.white,
          AppColors.line,
          AppColors.successBg,
          AppColors.success,
          Icons.check_circle_outline_rounded,
          'No Impact',
        ),
    };

    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: cardBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.navy,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      item.slot,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: AppColors.white,
                      ),
                    ),
                  ),
                  if (item.startTime.isNotEmpty && item.endTime.isNotEmpty) ...[
                    const SizedBox(width: 6),
                    Text(
                      '${item.startTime} – ${item.endTime}',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: cardBorder),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(icon, size: 13, color: badgeFg),
                    const SizedBox(width: 4),
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: badgeFg,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            item.title,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          if (item.location.isNotEmpty) ...[
            const SizedBox(height: 3),
            Row(
              children: [
                const Icon(Icons.place_outlined, size: 13, color: AppColors.teal),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    item.location,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 9),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: AppColors.white.withValues(alpha: 0.9),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.line),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text.rich(
                      TextSpan(
                        style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                        children: [
                          const TextSpan(
                            text: 'Weather: ',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.ink,
                            ),
                          ),
                          TextSpan(text: item.weatherCondition),
                        ],
                      ),
                    ),
                    if (item.weatherSourceLabel.isNotEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: item.isSeasonal
                              ? const Color(0xFFEEF2FF)
                              : AppColors.successBg,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          item.weatherSourceLabel,
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w700,
                            color: item.isSeasonal
                                ? const Color(0xFF4338CA)
                                : AppColors.success,
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 5),
                Text.rich(
                  TextSpan(
                    style: const TextStyle(fontSize: 11.5, color: AppColors.muted, height: 1.35),
                    children: [
                      const TextSpan(
                        text: 'Analysis: ',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink,
                        ),
                      ),
                      TextSpan(text: item.explanation),
                    ],
                  ),
                ),
                const SizedBox(height: 5),
                Text.rich(
                  TextSpan(
                    style: const TextStyle(fontSize: 11.5, color: AppColors.muted, height: 1.35),
                    children: [
                      const TextSpan(
                        text: 'Recommended action: ',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.teal,
                        ),
                      ),
                      TextSpan(text: item.recommendedAction),
                    ],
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
