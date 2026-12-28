import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../models/trip_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/trip_details_provider.dart';
import '../../widgets/completed_trip_summary_view.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/duplicate_trip_sheet.dart';
import '../../widgets/edit_trip_sheet.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import 'tabs/expenses_tab.dart';
import 'tabs/itinerary_tab.dart';
import 'tabs/map_tab.dart';
import 'tabs/overview_tab.dart';
import 'tabs/packing_tab.dart';
import 'tabs/preferences_tab.dart';
import 'tabs/transportation_tab.dart';
import 'tabs/voting_tab.dart';

class TripDetailsScreen extends StatefulWidget {
  final String tripId;

  const TripDetailsScreen({super.key, required this.tripId});

  @override
  State<TripDetailsScreen> createState() => _TripDetailsScreenState();
}

class _TripDetailsScreenState extends State<TripDetailsScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  int _replanTrigger = 0;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 8, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        context.read<TripDetailsProvider>().loadTrip(widget.tripId);
      }
    });
  }

  @override
  void didUpdateWidget(covariant TripDetailsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.tripId != widget.tripId) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          context.read<TripDetailsProvider>().loadTrip(widget.tripId);
        }
      });
    }
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _navigateBack() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/dashboard');
    }
  }

  void _showSnack(String message, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(message),
          backgroundColor: isError ? AppColors.error : AppColors.navy,
        ),
      );
  }

  Future<void> _openEditTrip(TripDetailsProvider details, TripModel trip) async {
    await EditTripSheet.show(
      context,
      trip: trip,
      onSave: details.updateTripDetails,
      onAfterRegenerate: () => _tabController.animateTo(1),
    );
  }

  Future<void> _openDuplicateTrip(
    TripDetailsProvider details,
    TripModel trip,
  ) async {
    final duplicated = await DuplicateTripSheet.show(
      context,
      trip: trip,
      onConfirm: details.duplicateTrip,
    );
    if (duplicated != null && mounted) {
      _showSnack('Created Draft trip "${duplicated.name}"!');
      context.push('/trips/${duplicated.id}');
    }
  }

  Future<void> _confirmArchive(
    TripDetailsProvider details,
    TripModel trip,
  ) async {
    final confirmed = await WanderlyConfirmDialog.show(
      context,
      title: 'Mark Trip as Completed?',
      message:
          'This moves "${trip.name}" to Previous Trips and makes it read-only for all members. You can still view everything or duplicate it later.',
      confirmLabel: 'Mark Completed',
    );
    if (!confirmed || !mounted) return;
    final ok = await details.archiveTrip();
    if (!mounted) return;
    if (ok) {
      _showSnack('"${trip.name}" marked as completed.');
    } else if (details.actionError.isNotEmpty) {
      _showSnack(details.actionError, isError: true);
    }
  }

  Future<void> _confirmDelete(
    TripDetailsProvider details,
    TripModel trip,
  ) async {
    final confirmed = await WanderlyConfirmDialog.show(
      context,
      title: 'Delete Trip Permanently?',
      message:
          'This permanently deletes "${trip.name}", its itinerary, votes, packing list, and invitations for all members. This action cannot be undone.',
      confirmLabel: 'Delete Permanently',
      destructive: true,
    );
    if (!confirmed || !mounted) return;
    final ok = await details.deleteTrip();
    if (!mounted) return;
    if (ok) {
      _showSnack('Permanently deleted "${trip.name}".');
      context.go('/dashboard');
    } else if (details.actionError.isNotEmpty) {
      _showSnack(details.actionError, isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final userId = context.select<AuthProvider, String?>((a) => a.user?.id);
    final trip = details.trip;

    if (details.isLoading && trip == null) {
      return Scaffold(
        backgroundColor: AppColors.surface,
        appBar: AppBar(
          leading: IconButton(
            icon: const Icon(Icons.arrow_back_rounded),
            onPressed: _navigateBack,
          ),
          title: const Text('Trip Workspace'),
        ),
        body: const Center(
          child: WanderlyLoadingIndicator(label: 'Loading trip details...'),
        ),
      );
    }

    if (trip == null) {
      return Scaffold(
        backgroundColor: AppColors.surface,
        appBar: AppBar(
          leading: IconButton(
            icon: const Icon(Icons.arrow_back_rounded),
            onPressed: _navigateBack,
          ),
          title: const Text('Trip Workspace'),
        ),
        body: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              StatusBanner(
                message: details.errorMessage.isNotEmpty
                    ? details.errorMessage
                    : 'Unable to open this trip.',
                tone: BannerTone.error,
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: WanderlyButton(
                      label: 'Back to Dashboard',
                      variant: WanderlyButtonVariant.outline,
                      onPressed: _navigateBack,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: WanderlyButton(
                      label: 'Retry',
                      onPressed: () => details.loadTrip(widget.tripId),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    }

    final isOrganizer = trip.isCreator(userId);
    if (trip.isCompleted) {
      return CompletedTripSummaryView(
        trip: trip,
        isOrganizer: isOrganizer,
        onBack: _navigateBack,
        onDuplicate: () => _openDuplicateTrip(details, trip),
        onDelete: isOrganizer ? () => _confirmDelete(details, trip) : null,
      );
    }

    final durationDays = AppFormatters.getTripDurationDays(trip.startDate, trip.endDate);
    final canReplanFromHeader =
        trip.itinerary.isNotEmpty && !trip.itineraryMeta.isFinalized;

    return Scaffold(
      backgroundColor: AppColors.surface,
      body: NestedScrollView(
        headerSliverBuilder: (ctx, _) => [
          SliverToBoxAdapter(
            child: _TripHeaderBanner(
              trip: trip,
              durationDays: durationDays,
              isRefreshing: details.isRefreshing,
              isOrganizer: isOrganizer,
              canReplan: canReplanFromHeader,
              onBack: _navigateBack,
              onRefresh: () => details.loadTrip(trip.id, refresh: true),
              onReplan: () {
                _tabController.animateTo(1);
                setState(() => _replanTrigger += 1);
              },
              onEdit: () => _openEditTrip(details, trip),
              onArchive: () => _confirmArchive(details, trip),
              onDelete: () => _confirmDelete(details, trip),
              onDuplicate: () => _openDuplicateTrip(details, trip),
            ),
          ),
          if (trip.isDuplicatedDraft && isOrganizer)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: StatusBanner(
                  message:
                      'Draft trip copied from a previous journey. Update details, invite new travelers, and generate when ready.',
                  tone: BannerTone.warning,
                ),
              ),
            ),
          if (details.errorMessage.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: StatusBanner(
                  message: details.errorMessage,
                  tone: BannerTone.error,
                  actionLabel: 'Retry',
                  onAction: () => details.loadTrip(trip.id, refresh: true),
                ),
              ),
            ),
          SliverPersistentHeader(
            pinned: true,
            delegate: _PinnedTabBarDelegate(
              TabBar(
                controller: _tabController,
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                labelColor: AppColors.primaryBlue,
                unselectedLabelColor: AppColors.muted,
                indicatorColor: AppColors.primaryBlue,
                indicatorWeight: 2.5,
                labelStyle: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
                unselectedLabelStyle:
                    const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600),
                tabs: const [
                  Tab(text: 'Overview'),
                  Tab(text: 'Itinerary'),
                  Tab(text: 'Preferences'),
                  Tab(text: 'Voting'),
                  Tab(text: 'Map'),
                  Tab(text: 'Transport'),
                  Tab(text: 'Expenses'),
                  Tab(text: 'Packing'),
                ],
              ),
            ),
          ),
        ],
        body: TabBarView(
          controller: _tabController,
          children: [
            TripOverviewTab(
              trip: trip,
              invitations: details.invitations,
              onOpenItinerary: () => _tabController.animateTo(1),
              onEditTrip: isOrganizer ? () => _openEditTrip(details, trip) : null,
            ),
            TripItineraryTab(
              trip: trip,
              replanTrigger: _replanTrigger,
            ),
            TripPreferencesTab(
              trip: trip,
              onSwitchToItinerary: () => _tabController.animateTo(1),
            ),
            TripVotingTab(trip: trip),
            TripMapTab(trip: trip),
            TripTransportationTab(
              trip: trip,
              onOpenItinerary: () => _tabController.animateTo(1),
            ),
            TripExpensesTab(trip: trip),
            TripPackingTab(trip: trip),
          ],
        ),
      ),
    );
  }
}

class _TripHeaderBanner extends StatelessWidget {
  final TripModel trip;
  final int durationDays;
  final bool isRefreshing;
  final bool isOrganizer;
  final bool canReplan;
  final VoidCallback onBack;
  final VoidCallback onRefresh;
  final VoidCallback onReplan;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onDelete;
  final VoidCallback onDuplicate;

  const _TripHeaderBanner({
    required this.trip,
    required this.durationDays,
    required this.isRefreshing,
    required this.isOrganizer,
    required this.canReplan,
    required this.onBack,
    required this.onRefresh,
    required this.onReplan,
    required this.onEdit,
    required this.onArchive,
    required this.onDelete,
    required this.onDuplicate,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(gradient: AppColors.heroGradient),
      child: Stack(
        children: [
          if (trip.coverImage.trim().isNotEmpty)
            Positioned.fill(
              child: Image.network(
                trip.coverImage.trim(),
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),
            ),
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    AppColors.navy.withValues(alpha: 0.58),
                    AppColors.navy.withValues(alpha: 0.86),
                  ],
                ),
              ),
            ),
          ),
          SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      IconButton(
                        onPressed: onBack,
                        tooltip: 'Back',
                        style: IconButton.styleFrom(
                          backgroundColor: AppColors.white.withValues(alpha: 0.16),
                        ),
                        icon: const Icon(Icons.arrow_back_rounded, color: AppColors.white),
                      ),
                      const Spacer(),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: trip.isCompleted
                              ? AppColors.successBg
                              : AppColors.white.withValues(alpha: 0.92),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          trip.status,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: trip.isCompleted ? AppColors.success : AppColors.navy,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        onPressed: isRefreshing ? null : onRefresh,
                        tooltip: 'Refresh trip',
                        style: IconButton.styleFrom(
                          backgroundColor: AppColors.white.withValues(alpha: 0.16),
                        ),
                        icon: isRefreshing
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppColors.white,
                                ),
                              )
                            : const Icon(Icons.refresh_rounded, color: AppColors.white),
                      ),
                      const SizedBox(width: 4),
                      PopupMenuButton<String>(
                        tooltip: 'Trip actions',
                        icon: const Icon(Icons.more_vert_rounded, color: AppColors.white),
                        style: IconButton.styleFrom(
                          backgroundColor: AppColors.white.withValues(alpha: 0.16),
                        ),
                        onSelected: (value) {
                          switch (value) {
                            case 'replan':
                              onReplan();
                            case 'edit':
                              onEdit();
                            case 'duplicate':
                              onDuplicate();
                            case 'archive':
                              onArchive();
                            case 'delete':
                              onDelete();
                          }
                        },
                        itemBuilder: (_) => [
                          if (canReplan)
                            const PopupMenuItem(
                              value: 'replan',
                              child: Row(
                                children: [
                                  Icon(Icons.autorenew_rounded, size: 18, color: AppColors.teal),
                                  SizedBox(width: 10),
                                  Text('Replan Itinerary'),
                                ],
                              ),
                            ),
                          if (isOrganizer)
                            const PopupMenuItem(
                              value: 'edit',
                              child: Row(
                                children: [
                                  Icon(Icons.edit_outlined, size: 18, color: AppColors.ink),
                                  SizedBox(width: 10),
                                  Text('Edit Trip'),
                                ],
                              ),
                            ),
                          const PopupMenuItem(
                            value: 'duplicate',
                            child: Row(
                              children: [
                                Icon(Icons.copy_rounded, size: 18, color: AppColors.ink),
                                SizedBox(width: 10),
                                Text('Duplicate Trip'),
                              ],
                            ),
                          ),
                          if (isOrganizer && !trip.isDraft)
                            const PopupMenuItem(
                              value: 'archive',
                              child: Row(
                                children: [
                                  Icon(Icons.archive_outlined, size: 18, color: AppColors.amberText),
                                  SizedBox(width: 10),
                                  Text('Mark Completed'),
                                ],
                              ),
                            ),
                          if (isOrganizer)
                            const PopupMenuItem(
                              value: 'delete',
                              child: Row(
                                children: [
                                  Icon(Icons.delete_outline_rounded, size: 18, color: AppColors.error),
                                  SizedBox(width: 10),
                                  Text('Delete Trip', style: TextStyle(color: AppColors.error)),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(
                              Icons.place_outlined,
                              size: 15,
                              color: AppColors.lightBlue,
                            ),
                            const SizedBox(width: 4),
                            Expanded(
                              child: Text(
                                trip.destination,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.lightBlue,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          trip.name,
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: AppColors.white,
                            letterSpacing: -0.4,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            _HeaderMetaPill(
                              icon: Icons.calendar_today_outlined,
                              label: AppFormatters.formatDateRange(trip.startDate, trip.endDate),
                            ),
                            _HeaderMetaPill(
                              icon: Icons.wb_sunny_outlined,
                              label: '$durationDays ${durationDays == 1 ? 'day' : 'days'}',
                            ),
                            _HeaderMetaPill(
                              icon: Icons.group_outlined,
                              label: '${trip.memberCount} travelers',
                            ),
                            _HeaderMetaPill(
                              icon: Icons.account_balance_wallet_outlined,
                              label:
                                  '${AppFormatters.formatCurrency(trip.budgetPerPerson)}/person',
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _HeaderMetaPill extends StatelessWidget {
  final IconData icon;
  final String label;

  const _HeaderMetaPill({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: AppColors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.white.withValues(alpha: 0.2)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12.5, color: AppColors.white),
          const SizedBox(width: 5),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: AppColors.white,
            ),
          ),
        ],
      ),
    );
  }
}

class _PinnedTabBarDelegate extends SliverPersistentHeaderDelegate {
  final TabBar tabBar;

  _PinnedTabBarDelegate(this.tabBar);

  @override
  double get minExtent => tabBar.preferredSize.height + 1;

  @override
  double get maxExtent => tabBar.preferredSize.height + 1;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.line)),
      ),
      child: tabBar,
    );
  }

  @override
  bool shouldRebuild(covariant _PinnedTabBarDelegate oldDelegate) =>
      tabBar != oldDelegate.tabBar;
}
