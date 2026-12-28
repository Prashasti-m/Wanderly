import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/trip_model.dart';
import '../models/weather_replan_model.dart';
import 'status_banner.dart';
import 'wanderly_button.dart';

/// Mobile bottom-sheet port of `frontend/src/features/itinerary/ItineraryReplanModal.jsx`.
class ItineraryReplanSheet extends StatefulWidget {
  final TripModel trip;
  final Future<ItineraryReplanResultModel> Function() onFetchSuggestions;
  final Future<int> Function(List<ReplanSuggestionModel> accepted) onApply;

  const ItineraryReplanSheet({
    super.key,
    required this.trip,
    required this.onFetchSuggestions,
    required this.onApply,
  });

  static Future<void> show(
    BuildContext context, {
    required TripModel trip,
    required Future<ItineraryReplanResultModel> Function() onFetchSuggestions,
    required Future<int> Function(List<ReplanSuggestionModel> accepted) onApply,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => ItineraryReplanSheet(
        trip: trip,
        onFetchSuggestions: onFetchSuggestions,
        onApply: onApply,
      ),
    );
  }

  @override
  State<ItineraryReplanSheet> createState() => _ItineraryReplanSheetState();
}

class _ItineraryReplanSheetState extends State<ItineraryReplanSheet> {
  bool _loading = true;
  bool _applying = false;
  String _error = '';
  String _applyError = '';
  ItineraryReplanResultModel? _data;
  final Set<String> _selectedIds = <String>{};

  @override
  void initState() {
    super.initState();
    _loadSuggestions();
  }

  Future<void> _loadSuggestions() async {
    setState(() {
      _loading = true;
      _error = '';
      _applyError = '';
      _data = null;
      _selectedIds.clear();
    });
    try {
      final result = await widget.onFetchSuggestions();
      if (!mounted) return;
      setState(() {
        _data = result;
        _selectedIds
          ..clear()
          ..addAll(result.suggestions.map((s) => s.activityId));
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('ApiException', '').trim();
        if (_error.isEmpty) {
          _error = 'Unable to generate weather replan suggestions right now.';
        }
        _loading = false;
      });
    }
  }

  void _toggleSuggestion(String activityId) {
    setState(() {
      if (_selectedIds.contains(activityId)) {
        _selectedIds.remove(activityId);
      } else {
        _selectedIds.add(activityId);
      }
    });
  }

  Future<void> _handleAccept() async {
    final suggestions = _data?.suggestions ?? const <ReplanSuggestionModel>[];
    final selected =
        suggestions.where((s) => _selectedIds.contains(s.activityId)).toList();
    if (selected.isEmpty || _applying) return;

    setState(() {
      _applying = true;
      _applyError = '';
    });
    try {
      await widget.onApply(selected);
      if (!mounted) return;
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _applying = false;
        _applyError = e.toString().replaceFirst('ApiException', '').trim();
        if (_applyError.isEmpty) {
          _applyError = 'Unable to apply itinerary changes.';
        }
      });
    }
  }

  Future<void> _openOsmLink(String url) async {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || (uri.scheme != 'http' && uri.scheme != 'https')) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    final suggestions = data?.suggestions ?? const <ReplanSuggestionModel>[];
    final selectedCount =
        suggestions.where((s) => _selectedIds.contains(s.activityId)).length;

    return PopScope(
      canPop: !_applying,
      child: DraggableScrollableSheet(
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
                              'AI Weather Itinerary Replanner',
                              style: TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'Reviewing weather impact for ${widget.trip.destination}',
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed:
                            _applying ? null : () => Navigator.of(context).pop(),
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
                              : data != null && suggestions.isEmpty
                                  ? _buildNoChangesState(data)
                                  : data != null
                                      ? _buildSuggestionsState(
                                          data: data,
                                          suggestions: suggestions,
                                          scrollController: scrollController,
                                        )
                                      : const SizedBox.shrink(),
                ),
                if (!_loading &&
                    _error.isEmpty &&
                    data != null &&
                    data.weatherAvailable &&
                    suggestions.isNotEmpty)
                  Container(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                    decoration: const BoxDecoration(
                      color: AppColors.white,
                      border: Border(top: BorderSide(color: AppColors.line)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_applyError.isNotEmpty) ...[
                          StatusBanner(
                            message: _applyError,
                            tone: BannerTone.error,
                          ),
                          const SizedBox(height: 10),
                        ],
                        Text(
                          '$selectedCount of ${suggestions.length} change${suggestions.length == 1 ? '' : 's'} selected. Unaffected activities remain unchanged.',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: WanderlyButton(
                                label: 'Keep Original',
                                variant: WanderlyButtonVariant.outline,
                                height: 44,
                                onPressed: _applying
                                    ? null
                                    : () => Navigator.of(context).pop(),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: WanderlyButton(
                                label: 'Accept Changes',
                                loadingLabel: 'Updating...',
                                isLoading: _applying,
                                iconLeft: Icons.check_circle_outline_rounded,
                                height: 44,
                                onPressed: _applying || selectedCount == 0
                                    ? null
                                    : _handleAccept,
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
        },
      ),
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
              'Checking weather forecast & analyzing activities...',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              "We're comparing your scheduled stops against the forecast for ${widget.trip.destination}. No changes will be saved until you approve them.",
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
          message: 'Could not generate weather replan suggestions. $_error',
          tone: BannerTone.error,
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: WanderlyButton(
                label: 'Keep Original',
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
                onPressed: _loadSuggestions,
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildUnavailableState(ItineraryReplanResultModel data) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        StatusBanner(
          message: 'Weather Forecast Unavailable. ${data.summary}',
          tone: BannerTone.warning,
        ),
        const SizedBox(height: 14),
        WanderlyButton(
          label: 'Keep Original',
          variant: WanderlyButtonVariant.outline,
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }

  Widget _buildNoChangesState(ItineraryReplanResultModel data) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (data.weather.weatherSummary.isNotEmpty) ...[
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFF0F9FC),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                const Icon(Icons.wb_sunny_outlined, size: 16, color: AppColors.teal),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    data.weather.weatherSummary,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        StatusBanner(
          message:
              'Your itinerary looks good for the forecast. ${data.summary}',
          tone: BannerTone.success,
        ),
        const SizedBox(height: 14),
        WanderlyButton(
          label: 'Keep Original',
          variant: WanderlyButtonVariant.outline,
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }

  Widget _buildSuggestionsState({
    required ItineraryReplanResultModel data,
    required List<ReplanSuggestionModel> suggestions,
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
                              : 'Weather Forecast',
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
                      '${suggestions.length} suggested update${suggestions.length == 1 ? '' : 's'}',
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
                const SizedBox(height: 8),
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
                const SizedBox(height: 4),
                Text(
                  data.summary,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.muted,
                    height: 1.4,
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),
        for (final item in suggestions) ...[
          _SuggestionCard(
            item: item,
            selected: _selectedIds.contains(item.activityId),
            disabled: _applying,
            onToggle: () => _toggleSuggestion(item.activityId),
            onOpenOsm: _openOsmLink,
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

class _SuggestionCard extends StatelessWidget {
  final ReplanSuggestionModel item;
  final bool selected;
  final bool disabled;
  final VoidCallback onToggle;
  final void Function(String url) onOpenOsm;

  const _SuggestionCard({
    required this.item,
    required this.selected,
    required this.disabled,
    required this.onToggle,
    required this.onOpenOsm,
  });

  @override
  Widget build(BuildContext context) {
    final orig = item.originalActivity;
    final alt = item.suggestedAlternative;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: selected ? AppColors.white : AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: selected
              ? AppColors.teal.withValues(alpha: 0.45)
              : AppColors.line,
          width: selected ? 1.4 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.navy,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  'Day ${item.day} · ${item.slot}',
                  style: const TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.white,
                  ),
                ),
              ),
              if (item.date.isNotEmpty)
                Text(
                  AppFormatters.formatDate(item.date),
                  style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: const Color(0xFFFDE68A)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.grain_rounded, size: 12, color: AppColors.amberText),
                    const SizedBox(width: 4),
                    Text(
                      item.weatherCondition,
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.amberText,
                      ),
                    ),
                  ],
                ),
              ),
              if (item.weatherSourceLabel.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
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
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: disabled ? null : onToggle,
              style: OutlinedButton.styleFrom(
                backgroundColor:
                    selected ? AppColors.tealSoft : AppColors.white,
                foregroundColor: selected ? AppColors.teal : AppColors.muted,
                side: BorderSide(
                  color: selected ? AppColors.teal : AppColors.line,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              ),
              icon: Icon(
                selected
                    ? Icons.check_box_rounded
                    : Icons.check_box_outline_blank_rounded,
                size: 18,
              ),
              label: Text(
                selected
                    ? 'Keeping Alternative (Tap to Keep Original)'
                    : 'Keeping Original (Tap to Accept)',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text.rich(
            TextSpan(
              style: const TextStyle(fontSize: 12, color: AppColors.muted, height: 1.35),
              children: [
                const TextSpan(
                  text: 'Weather impact: ',
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
                TextSpan(text: item.reasonForChange),
              ],
            ),
          ),
          const SizedBox(height: 10),
          // Original activity box
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(11),
            decoration: BoxDecoration(
              color: selected
                  ? AppColors.surface
                  : AppColors.successBg.withValues(alpha: 0.65),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: selected ? AppColors.line : const Color(0xFF6EE7B7),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'ORIGINAL ACTIVITY',
                  style: TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.5,
                    color: AppColors.muted,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  orig.title,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
                    color: selected ? AppColors.muted : AppColors.ink,
                    decoration: selected ? TextDecoration.lineThrough : null,
                  ),
                ),
                if (orig.location.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Row(
                    children: [
                      const Icon(Icons.place_outlined, size: 12.5, color: AppColors.muted),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          orig.location,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 4),
                Text(
                  '${AppFormatters.formatCurrency(orig.cost)}${orig.duration.isNotEmpty ? ' · ${orig.duration}' : ''}',
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.muted,
                  ),
                ),
              ],
            ),
          ),
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 4),
            child: Center(
              child: Icon(Icons.arrow_downward_rounded, size: 18, color: AppColors.teal),
            ),
          ),
          // Suggested alternative box
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(11),
            decoration: BoxDecoration(
              color: selected
                  ? const Color(0xFFF0F9FC)
                  : AppColors.white.withValues(alpha: 0.7),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: selected
                    ? AppColors.teal.withValues(alpha: 0.35)
                    : AppColors.line,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.auto_awesome_rounded, size: 12, color: AppColors.teal),
                    SizedBox(width: 4),
                    Text(
                      'SUGGESTED ALTERNATIVE',
                      style: TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.5,
                        color: AppColors.teal,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 3),
                Text(
                  alt.title,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                if (alt.location.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Row(
                    children: [
                      const Icon(Icons.place_outlined, size: 12.5, color: AppColors.teal),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          alt.location,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                        ),
                      ),
                    ],
                  ),
                ],
                if (alt.description.isNotEmpty) ...[
                  const SizedBox(height: 5),
                  Text(
                    alt.description,
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppColors.muted,
                      height: 1.35,
                    ),
                  ),
                ],
                const SizedBox(height: 5),
                Text(
                  'Est. ${AppFormatters.formatCurrency(alt.estimatedCostPerPersonINR)}${alt.duration.isNotEmpty ? ' · ${alt.duration}' : ''}',
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.teal,
                  ),
                ),
                if (alt.sourceUrl.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  InkWell(
                    onTap: () => onOpenOsm(alt.sourceUrl),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Verified on OpenStreetMap',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.teal,
                            decoration: TextDecoration.underline,
                          ),
                        ),
                        SizedBox(width: 3),
                        Icon(Icons.open_in_new_rounded, size: 12, color: AppColors.teal),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (item.explanation.isNotEmpty) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text.rich(
                TextSpan(
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.muted,
                    height: 1.35,
                  ),
                  children: [
                    const TextSpan(
                      text: 'Why this works: ',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        color: AppColors.ink,
                      ),
                    ),
                    TextSpan(text: item.explanation),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
