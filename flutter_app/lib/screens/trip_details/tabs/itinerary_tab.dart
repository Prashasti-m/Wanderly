import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../models/itinerary_model.dart';
import '../../../models/trip_model.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../services/itinerary_pdf_service.dart';
import '../../../widgets/activity_card.dart';
import '../../../widgets/daily_route_map.dart';
import '../../../widgets/empty_state_view.dart';
import '../../../widgets/itinerary_replan_sheet.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';
import '../../../widgets/weather_impact_sheet.dart';

class TripItineraryTab extends StatefulWidget {
  final TripModel trip;
  final int replanTrigger;

  const TripItineraryTab({
    super.key,
    required this.trip,
    this.replanTrigger = 0,
  });

  @override
  State<TripItineraryTab> createState() => _TripItineraryTabState();
}

class _TripItineraryTabState extends State<TripItineraryTab> {
  bool _isExportingPdf = false;

  Future<void> _downloadPdf(
    BuildContext context,
    TripDetailsProvider details,
  ) async {
    if (_isExportingPdf) return;
    final days = details.displayedDays;
    if (days.isEmpty) return;

    setState(() => _isExportingPdf = true);
    try {
      final archived = details.selectedArchiveVersion;
      final fileName = await ItineraryPdfService.shareItineraryPdf(
        trip: widget.trip,
        days: days,
        budgetBreakdown: details.displayedBudgetBreakdown,
        estimatedPerPersonCost: details.displayedPerPersonCost,
        estimatedGroupCost: details.displayedGroupCost,
        version: archived?.version ?? widget.trip.itineraryMeta.version,
        statusLabel: archived?.status ?? widget.trip.itineraryMeta.status,
      );
      if (!context.mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text('PDF ready: $fileName'),
            backgroundColor: AppColors.navy,
          ),
        );
    } catch (_) {
      if (!context.mounted) return;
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

  @override
  void didUpdateWidget(covariant TripItineraryTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.replanTrigger > oldWidget.replanTrigger &&
        widget.trip.itinerary.isNotEmpty &&
        !widget.trip.isCompleted &&
        !widget.trip.itineraryMeta.isFinalized) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _openReplanSheet(context, context.read<TripDetailsProvider>());
        }
      });
    }
  }

  void _openWeatherImpactSheet(
    BuildContext context,
    TripDetailsProvider details,
  ) {
    details.setSelectedVersionKey('current');
    WeatherImpactSheet.show(
      context,
      trip: widget.trip,
      isFinalized: widget.trip.itineraryMeta.isFinalized,
      onAnalyze: details.analyzeWeatherImpact,
      onProceedToReplan: widget.trip.itineraryMeta.isFinalized
          ? null
          : () => _openReplanSheet(context, details),
    );
  }

  void _openReplanSheet(
    BuildContext context,
    TripDetailsProvider details,
  ) {
    if (widget.trip.itinerary.isEmpty || widget.trip.itineraryMeta.isFinalized) {
      return;
    }
    details.setSelectedVersionKey('current');
    ItineraryReplanSheet.show(
      context,
      trip: widget.trip,
      onFetchSuggestions: details.replanItinerary,
      onApply: details.applyItineraryReplan,
    );
  }

  @override
  Widget build(BuildContext context) {
    final trip = widget.trip;
    final details = context.watch<TripDetailsProvider>();
    final userId = context.select<AuthProvider, String?>((auth) => auth.user?.id);
    final isCreator = trip.isCreator(userId);
    final isMember = trip.isMember(userId);
    final hasApproved = trip.hasApprovedItinerary(userId);
    final meta = trip.itineraryMeta;
    final days = details.displayedDays;
    final breakdown = details.displayedBudgetBreakdown;
    final totalPerPerson = details.displayedPerPersonCost;
    final totalGroup = details.displayedGroupCost;
    final durationDays = AppFormatters.getTripDurationDays(trip.startDate, trip.endDate);
    final todayUtc = DateTime.now().toUtc();

    final canAddActivity = !trip.isCompleted &&
        !details.isViewingArchivedVersion &&
        !meta.isFinalized &&
        isMember &&
        trip.itinerary.isNotEmpty;

    final canApprove = !trip.isCompleted &&
        !details.isViewingArchivedVersion &&
        !meta.isFinalized &&
        isMember &&
        !hasApproved &&
        trip.itinerary.isNotEmpty;

    final canReopen =
        !trip.isCompleted && !details.isViewingArchivedVersion && meta.isFinalized && isCreator;

    final canRegenerate =
        !trip.isCompleted && !details.isViewingArchivedVersion && !meta.isFinalized && isCreator;

    final canCheckWeather = !trip.isCompleted &&
        !details.isViewingArchivedVersion &&
        trip.itinerary.isNotEmpty;

    final canReplan = !trip.isCompleted &&
        !details.isViewingArchivedVersion &&
        !meta.isFinalized &&
        trip.itinerary.isNotEmpty;

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => details.loadTrip(trip.id, refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          if (details.actionError.isNotEmpty) ...[
            StatusBanner(
              message: details.actionError,
              tone: BannerTone.error,
              onDismiss: details.clearActionMessages,
            ),
            const SizedBox(height: 12),
          ],
          if (details.actionSuccess.isNotEmpty) ...[
            StatusBanner(
              message: details.actionSuccess,
              tone: BannerTone.success,
              onDismiss: details.clearActionMessages,
            ),
            const SizedBox(height: 12),
          ],

          if (details.isGenerating) ...[
            WanderlyCard(
              color: AppColors.softBlue,
              border: BorderSide(color: AppColors.primaryBlue.withValues(alpha: 0.35)),
              child: Row(
                children: [
                  const SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.5,
                      color: AppColors.primaryBlue,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Generating verified AI itinerary...',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Verifying attractions, timings, and group budget for ${trip.destination}.',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.muted,
                            height: 1.35,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
          ] else if (trip.generationFailed) ...[
            StatusBanner(
              message: trip.generationError.isNotEmpty
                  ? trip.generationError
                  : 'Background itinerary generation failed.',
              tone: BannerTone.error,
              actionLabel: isCreator ? 'Retry generation' : null,
              onAction: isCreator ? () => details.retryBackgroundGeneration() : null,
            ),
            const SizedBox(height: 14),
          ],

          if (meta.needsRegeneration && meta.staleReason.trim().isNotEmpty) ...[
            StatusBanner(
              message: meta.staleReason,
              tone: BannerTone.warning,
            ),
            const SizedBox(height: 12),
          ],
          if (meta.limitedAttractionsNotice.trim().isNotEmpty) ...[
            StatusBanner(
              message: meta.limitedAttractionsNotice,
              tone: BannerTone.info,
            ),
            const SizedBox(height: 12),
          ],

          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'AI Day-Wise Plan',
                        style: TextStyle(
                          fontSize: 16.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                    ),
                    _StatusBadge(status: meta.status),
                  ],
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    _TinyChip(
                      icon: Icons.people_outline_rounded,
                      label:
                          '${meta.preferenceMemberCount > 0 ? meta.preferenceMemberCount : trip.submittedPreferencesCount} of ${trip.memberCount} prefs considered',
                    ),
                    if (meta.version > 0)
                      _TinyChip(
                        icon: Icons.history_rounded,
                        label: 'Version v${meta.version}',
                      ),
                    _TinyChip(
                      icon: Icons.verified_outlined,
                      label:
                          '${meta.approvedBy.length}/${trip.memberCount} approved',
                    ),
                  ],
                ),
                if (trip.itinerary.isNotEmpty) ...[
                  const Divider(height: 22, color: AppColors.line),
                  Row(
                    children: [
                      Expanded(
                        child: _CostSummaryMetric(
                          label: 'Est. Per Person',
                          value: AppFormatters.formatCurrency(totalPerPerson),
                        ),
                      ),
                      Expanded(
                        child: _CostSummaryMetric(
                          label: 'Total Group Cost',
                          value: AppFormatters.formatCurrency(totalGroup),
                        ),
                      ),
                      Expanded(
                        child: _CostSummaryMetric(
                          label: 'Budget Cap',
                          value: AppFormatters.formatCurrency(trip.budgetPerPerson),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      _CategoryCostChip(label: 'Stay', amount: breakdown.accommodation),
                      _CategoryCostChip(label: 'Food', amount: breakdown.food),
                      _CategoryCostChip(label: 'Local Transit', amount: breakdown.transport),
                      _CategoryCostChip(label: 'Activities', amount: breakdown.activities),
                      _CategoryCostChip(label: 'Other', amount: breakdown.miscellaneous),
                    ],
                  ),
                  if (meta.priceBasis.trim().isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Text(
                      meta.priceBasis,
                      style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                    ),
                  ],
                ],

                if (trip.itineraryVersions.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  SizedBox(
                    height: 34,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        _VersionChip(
                          label: 'Current (v${meta.version > 0 ? meta.version : 1})',
                          selected: details.selectedVersionKey == 'current',
                          onTap: () => details.setSelectedVersionKey('current'),
                        ),
                        for (final v in trip.itineraryVersions.reversed) ...[
                          const SizedBox(width: 8),
                          _VersionChip(
                            label: 'v${v.version} (${v.status})',
                            selected: details.selectedVersionKey == '${v.version}',
                            onTap: () => details.setSelectedVersionKey('${v.version}'),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],

                if (details.isViewingArchivedVersion) ...[
                  const SizedBox(height: 12),
                  StatusBanner(
                    message:
                        'Viewing archived Version v${details.selectedArchiveVersion!.version}. Switch back to Current to edit or approve.',
                    tone: BannerTone.info,
                    actionLabel: 'Back to Current',
                    onAction: () => details.setSelectedVersionKey('current'),
                  ),
                ],

                if (days.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: [
                      WanderlyButton(
                        label: 'Download PDF',
                        loadingLabel: 'Preparing PDF...',
                        isLoading: _isExportingPdf,
                        iconLeft: Icons.picture_as_pdf_outlined,
                        variant: WanderlyButtonVariant.outline,
                        fullWidth: false,
                        height: 40,
                        borderRadius: 11,
                        onPressed: _isExportingPdf || details.isGenerating
                            ? null
                            : () => _downloadPdf(context, details),
                      ),
                      if (canAddActivity)
                        WanderlyButton(
                          label: 'Add Activity',
                          iconLeft: Icons.add_circle_outline_rounded,
                          variant: WanderlyButtonVariant.secondary,
                          fullWidth: false,
                          height: 40,
                          borderRadius: 11,
                          onPressed: details.isMutating || details.isGenerating
                              ? null
                              : () => _showAddActivitySheet(
                                    context,
                                    details: details,
                                    durationDays: trip.itinerary.length > durationDays
                                        ? trip.itinerary.length
                                        : durationDays,
                                  ),
                        ),
                      if (canCheckWeather)
                        WanderlyButton(
                          label: 'Check Weather Impact',
                          iconLeft: Icons.wb_sunny_outlined,
                          variant: WanderlyButtonVariant.outline,
                          fullWidth: false,
                          height: 40,
                          borderRadius: 11,
                          onPressed: details.isMutating || details.isGenerating
                              ? null
                              : () => _openWeatherImpactSheet(context, details),
                        ),
                      if (canReplan)
                        WanderlyButton(
                          label: 'Replan Itinerary',
                          iconLeft: Icons.autorenew_rounded,
                          variant: WanderlyButtonVariant.secondary,
                          fullWidth: false,
                          height: 40,
                          borderRadius: 11,
                          onPressed: details.isMutating || details.isGenerating
                              ? null
                              : () => _openReplanSheet(context, details),
                        ),
                      if (canRegenerate)
                        WanderlyButton(
                          label: 'Regenerate',
                          loadingLabel: 'Regenerating...',
                          isLoading: details.isGenerating,
                          iconLeft: Icons.refresh_rounded,
                          variant: WanderlyButtonVariant.primary,
                          fullWidth: false,
                          height: 40,
                          borderRadius: 11,
                          onPressed: details.isGenerating || details.isMutating
                              ? null
                              : () => _showGenerateConfirmSheet(
                                    context,
                                    details: details,
                                    trip: trip,
                                    isRegenerate: true,
                                  ),
                        ),
                      if (canApprove)
                        WanderlyButton(
                          label: 'Approve Plan',
                          iconLeft: Icons.check_circle_outline_rounded,
                          variant: WanderlyButtonVariant.accent,
                          fullWidth: false,
                          height: 40,
                          borderRadius: 11,
                          onPressed: details.isMutating || details.isGenerating
                              ? null
                              : () => details.approveItinerary(),
                        ),
                      if (canReopen)
                        WanderlyButton(
                          label: 'Reopen Finalized',
                          iconLeft: Icons.lock_open_rounded,
                          variant: WanderlyButtonVariant.outline,
                          fullWidth: false,
                          height: 40,
                          borderRadius: 11,
                          onPressed: details.isMutating || details.isGenerating
                              ? null
                              : () => details.reopenItinerary(),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),

          if (days.isEmpty)
            EmptyStateView(
              icon: Icons.auto_awesome_outlined,
              title: 'No AI itinerary yet',
              description: isCreator
                  ? 'Generate a realistic day-wise itinerary for ${trip.destination} using verified attractions and your group\'s preferences.'
                  : 'Waiting for the trip organizer to generate the day-wise AI itinerary.',
              actionLabel: isCreator && !trip.isCompleted
                  ? (details.isGenerating ? 'Generating...' : 'Generate AI Itinerary')
                  : null,
              onAction: isCreator && !trip.isCompleted && !details.isGenerating
                  ? () => _showGenerateConfirmSheet(
                        context,
                        details: details,
                        trip: trip,
                        isRegenerate: false,
                      )
                  : null,
            )
          else
            for (final day in days) ...[
              _ItineraryDaySection(
                day: day,
                isPast: day.isPastRelativeTo(todayUtc),
                expanded: details.isDayExpanded(day.day),
                onToggle: () => details.toggleDayExpanded(day.day),
              ),
              const SizedBox(height: 14),
            ],
        ],
      ),
    );
  }

  Future<void> _showGenerateConfirmSheet(
    BuildContext context, {
    required TripDetailsProvider details,
    required TripModel trip,
    required bool isRegenerate,
  }) async {
    bool preserveCurrentVersion = true;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return SafeArea(
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  20,
                  18,
                  20,
                  MediaQuery.of(ctx).viewInsets.bottom + 20,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isRegenerate
                          ? 'Review Group Preferences & Regenerate'
                          : 'Generate AI Itinerary',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '${trip.submittedPreferencesCount} of ${trip.members.length} members have submitted preferences for ${trip.destination}.',
                      style: const TextStyle(fontSize: 13, color: AppColors.muted),
                    ),
                    const SizedBox(height: 12),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 210),
                      child: ListView.separated(
                        shrinkWrap: true,
                        itemCount: trip.members.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (_, index) {
                          final member = trip.members[index];
                          return Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.line),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        member.name.isNotEmpty ? member.name : member.email,
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.ink,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        member.preferencesSubmitted
                                            ? '${member.vibe.isNotEmpty ? member.vibe : 'Flexible'} • ${member.budget != null ? AppFormatters.formatCurrency(member.budget!) : 'Trip budget'}'
                                            : 'Preferences not submitted yet',
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          color: AppColors.muted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Icon(
                                  member.preferencesSubmitted
                                      ? Icons.check_circle_rounded
                                      : Icons.hourglass_empty_rounded,
                                  size: 18,
                                  color: member.preferencesSubmitted
                                      ? AppColors.success
                                      : AppColors.amberText,
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                    if (isRegenerate) ...[
                      const SizedBox(height: 10),
                      CheckboxListTile(
                        value: preserveCurrentVersion,
                        contentPadding: EdgeInsets.zero,
                        activeColor: AppColors.primaryBlue,
                        title: const Text(
                          'Save current itinerary to version history',
                          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                        ),
                        onChanged: (value) {
                          setSheetState(() {
                            preserveCurrentVersion = value ?? true;
                          });
                        },
                      ),
                    ],
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: WanderlyButton(
                            label: 'Cancel',
                            variant: WanderlyButtonVariant.outline,
                            height: 44,
                            onPressed: () => Navigator.of(sheetCtx).pop(),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: WanderlyButton(
                            label: isRegenerate ? 'Regenerate' : 'Generate Now',
                            iconLeft: Icons.auto_awesome_rounded,
                            height: 44,
                            onPressed: () {
                              Navigator.of(sheetCtx).pop();
                              details.generateItinerary(
                                mode: 'group',
                                preserveCurrentVersion: preserveCurrentVersion,
                              );
                            },
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _showAddActivitySheet(
    BuildContext context, {
    required TripDetailsProvider details,
    required int durationDays,
  }) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _AddActivitySheet(
        details: details,
        durationDays: durationDays,
      ),
    );
  }
}

class _AddActivitySheet extends StatefulWidget {
  final TripDetailsProvider details;
  final int durationDays;

  const _AddActivitySheet({
    required this.details,
    required this.durationDays,
  });

  @override
  State<_AddActivitySheet> createState() => _AddActivitySheetState();
}

class _AddActivitySheetState extends State<_AddActivitySheet> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();
  final _costCtrl = TextEditingController(text: '0');
  final _durationCtrl = TextEditingController(text: '90');
  final _descCtrl = TextEditingController();

  int _selectedDay = 1;
  String _selectedSlot = 'Morning';
  String _sheetError = '';
  bool _submitting = false;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _locationCtrl.dispose();
    _costCtrl.dispose();
    _durationCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _sheetError = '';
    });

    final ok = await widget.details.addActivity(
      day: _selectedDay,
      slot: _selectedSlot,
      title: _titleCtrl.text,
      location: _locationCtrl.text,
      description: _descCtrl.text,
      cost: int.tryParse(_costCtrl.text.trim()) ?? 0,
      visitDurationMinutes: int.tryParse(_durationCtrl.text.trim()) ?? 90,
    );
    if (!mounted) return;
    if (ok) {
      Navigator.of(context).pop();
    } else {
      setState(() {
        _submitting = false;
        _sheetError = widget.details.actionError.isNotEmpty
            ? widget.details.actionError
            : 'Unable to save activity.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          18,
          20,
          MediaQuery.of(context).viewInsets.bottom + 20,
        ),
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Add Activity',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Add a custom stop directly into your itinerary.',
                style: TextStyle(fontSize: 12.5, color: AppColors.muted),
              ),
              if (_sheetError.isNotEmpty) ...[
                const SizedBox(height: 12),
                StatusBanner(message: _sheetError, tone: BannerTone.error),
              ],
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<int>(
                      initialValue: _selectedDay,
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Day'),
                      items: [
                        for (var d = 1; d <= widget.durationDays; d++)
                          DropdownMenuItem(value: d, child: Text('Day $d')),
                      ],
                      onChanged: _submitting
                          ? null
                          : (value) {
                              if (value != null) {
                                setState(() => _selectedDay = value);
                              }
                            },
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _selectedSlot,
                      isExpanded: true,
                      decoration: const InputDecoration(labelText: 'Time Slot'),
                      items: const [
                        DropdownMenuItem(value: 'Morning', child: Text('Morning')),
                        DropdownMenuItem(value: 'Afternoon', child: Text('Afternoon')),
                        DropdownMenuItem(value: 'Evening', child: Text('Evening')),
                      ],
                      onChanged: _submitting
                          ? null
                          : (value) {
                              if (value != null) {
                                setState(() => _selectedSlot = value);
                              }
                            },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _titleCtrl,
                enabled: !_submitting,
                decoration: const InputDecoration(
                  labelText: 'Activity Title *',
                  hintText: 'e.g. Chapora Fort Sunset Walk',
                ),
                validator: (v) {
                  if (v == null || v.trim().length < 2) {
                    return 'Enter at least 2 characters.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _locationCtrl,
                enabled: !_submitting,
                decoration: const InputDecoration(
                  labelText: 'Location',
                  hintText: 'e.g. Vagator, Goa',
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _costCtrl,
                      enabled: !_submitting,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Est. Cost / person (₹)',
                      ),
                      validator: (v) {
                        final parsed = int.tryParse((v ?? '').trim());
                        if (parsed == null || parsed < 0) {
                          return 'Enter 0 or higher';
                        }
                        return null;
                      },
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: TextFormField(
                      controller: _durationCtrl,
                      enabled: !_submitting,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Duration (mins)',
                      ),
                      validator: (v) {
                        final parsed = int.tryParse((v ?? '').trim());
                        if (parsed == null || parsed < 15 || parsed > 600) {
                          return '15 to 600 min';
                        }
                        return null;
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descCtrl,
                enabled: !_submitting,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'Description (optional)',
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: WanderlyButton(
                      label: 'Cancel',
                      variant: WanderlyButtonVariant.outline,
                      height: 44,
                      onPressed: _submitting ? null : () => Navigator.of(context).pop(),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: WanderlyButton(
                      label: 'Save Activity',
                      loadingLabel: 'Saving...',
                      isLoading: _submitting,
                      height: 44,
                      onPressed: _submitting ? null : _submit,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ItineraryDaySection extends StatelessWidget {
  final ItineraryDayModel day;
  final bool isPast;
  final bool expanded;
  final VoidCallback onToggle;

  const _ItineraryDaySection({
    required this.day,
    required this.isPast,
    required this.expanded,
    required this.onToggle,
  });

  @override
  Widget build(BuildContext context) {
    final slots = ['Morning', 'Afternoon', 'Evening'];
    final customSlots = day.activities
        .map((a) => a.slot)
        .where((s) => !slots.any((base) => base.toLowerCase() == s.toLowerCase()))
        .toSet()
        .toList();
    final orderedSlots = [...slots, ...customSlots];

    return WanderlyCard(
      padding: EdgeInsets.zero,
      borderRadius: 20,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: onToggle,
            borderRadius: BorderRadius.vertical(
              top: const Radius.circular(20),
              bottom: expanded ? Radius.zero : const Radius.circular(20),
            ),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: isPast ? AppColors.successBg : AppColors.navy,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      'Day ${day.day}',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: isPast ? AppColors.success : AppColors.white,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                day.title,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.ink,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2.5),
                              decoration: BoxDecoration(
                                color: isPast ? AppColors.successBg : AppColors.lightBlue,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                isPast ? 'Completed' : 'Upcoming',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: isPast ? AppColors.success : AppColors.navy,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          [
                            if (day.date.isNotEmpty) day.date,
                            '${day.activities.length} ${day.activities.length == 1 ? 'stop' : 'stops'}',
                            if (day.estimatedDayCost > 0)
                              '${AppFormatters.formatCurrency(day.estimatedDayCost)}/person',
                          ].join(' • '),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  Icon(
                    expanded
                        ? Icons.keyboard_arrow_up_rounded
                        : Icons.keyboard_arrow_down_rounded,
                    color: AppColors.muted,
                  ),
                ],
              ),
            ),
          ),

          if (expanded) ...[
            const Divider(height: 1, color: AppColors.line),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (day.budgetBreakdown.total > 0) ...[
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: [
                        _CategoryCostChip(label: 'Stay', amount: day.budgetBreakdown.accommodation),
                        _CategoryCostChip(label: 'Food', amount: day.budgetBreakdown.food),
                        _CategoryCostChip(label: 'Transit', amount: day.budgetBreakdown.transport),
                        _CategoryCostChip(label: 'Activities', amount: day.budgetBreakdown.activities),
                      ],
                    ),
                    const SizedBox(height: 12),
                  ],

                  if (day.aiNote.trim().isNotEmpty || day.paceNote.trim().isNotEmpty) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(11),
                      decoration: BoxDecoration(
                        color: AppColors.softBlue,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.line),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (day.aiNote.trim().isNotEmpty)
                            Text(
                              day.aiNote.trim(),
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.navy,
                                height: 1.4,
                              ),
                            ),
                          if (day.paceNote.trim().isNotEmpty) ...[
                            if (day.aiNote.trim().isNotEmpty) const SizedBox(height: 4),
                            Text(
                              day.paceNote.trim(),
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.teal,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],

                  if (day.mealBreaks.isNotEmpty) ...[
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: [
                        for (final meal in day.mealBreaks)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFFBEB),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: AppColors.warning.withValues(alpha: 0.35),
                              ),
                            ),
                            child: Text(
                              '${meal.meal}${meal.timeWindow.isNotEmpty ? ' (${meal.timeWindow})' : ''}',
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.amberText,
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                  ],

                  if (day.activities.isEmpty)
                    const Text(
                      'No activities scheduled for this day yet.',
                      style: TextStyle(fontSize: 13, color: AppColors.muted),
                    )
                  else ...[
                    DailyRouteMap(day: day),
                    const SizedBox(height: 12),
                    for (final slotName in orderedSlots) ...[
                      if (day.activitiesForSlot(slotName).isNotEmpty) ...[
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8, top: 4),
                          child: Text(
                            slotName.toUpperCase(),
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.7,
                              color: AppColors.muted,
                            ),
                          ),
                        ),
                        for (final activity in day.activitiesForSlot(slotName)) ...[
                          ActivityCard(
                            activity: activity,
                            stopNumber: day.activities.indexOf(activity) + 1,
                          ),
                          const SizedBox(height: 12),
                        ],
                      ],
                    ],
                  ],

                  if (day.foodRecommendations.isNotEmpty) ...[
                    const Divider(height: 20, color: AppColors.line),
                    const Text(
                      'VERIFIED FOOD PICKS',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.7,
                        color: AppColors.muted,
                      ),
                    ),
                    const SizedBox(height: 8),
                    for (final food in day.foodRecommendations) ...[
                      Container(
                        width: double.infinity,
                        margin: const EdgeInsets.only(bottom: 8),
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
                              food.name,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            if (food.cuisine.isNotEmpty || food.location.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                [
                                  if (food.mealType.isNotEmpty) food.mealType,
                                  if (food.cuisine.isNotEmpty) food.cuisine,
                                  if (food.location.isNotEmpty) food.location,
                                ].join(' • '),
                                style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _StatusBadge extends StatelessWidget {
  final String status;

  const _StatusBadge({required this.status});

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color fg) = switch (status) {
      'Finalized' => (AppColors.successBg, AppColors.success),
      'Group Personalized' => (AppColors.tealSoft, AppColors.teal),
      _ => (AppColors.lightBlue, AppColors.navy),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        status,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: fg,
        ),
      ),
    );
  }
}

class _TinyChip extends StatelessWidget {
  final IconData icon;
  final String label;

  const _TinyChip({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.line),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12.5, color: AppColors.primaryBlue),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: AppColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}

class _CostSummaryMetric extends StatelessWidget {
  final String label;
  final String value;

  const _CostSummaryMetric({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
            color: AppColors.muted,
          ),
        ),
        const SizedBox(height: 3),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            value,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
        ),
      ],
    );
  }
}

class _CategoryCostChip extends StatelessWidget {
  final String label;
  final int amount;

  const _CategoryCostChip({required this.label, required this.amount});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.line),
      ),
      child: Text(
        '$label: ${AppFormatters.formatCurrency(amount)}',
        style: const TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w600,
          color: AppColors.ink,
        ),
      ),
    );
  }
}

class _VersionChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _VersionChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(
        label,
        style: TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w700,
          color: selected ? AppColors.white : AppColors.navy,
        ),
      ),
      selected: selected,
      selectedColor: AppColors.primaryBlue,
      backgroundColor: AppColors.surface,
      side: const BorderSide(color: AppColors.line),
      showCheckmark: false,
      onSelected: (_) => onTap(),
    );
  }
}
