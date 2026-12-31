import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/budget_stat_card.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state_view.dart';
import '../../widgets/invitation_card.dart';
import '../../widgets/link_google_sheet.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/member_avatar.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/trip_card.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_card.dart';
import '../../widgets/wanderly_logo.dart';
import 'change_password_sheet.dart';
import 'create_trip_sheet.dart';
import '../profile/edit_profile_sheet.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  int _tabIndex = 0;
  final _searchController = TextEditingController();
  bool _isResendingVerification = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final dashboard = context.read<DashboardProvider>();
      if (!dashboard.hasLoadedOnce) {
        dashboard.loadDashboard();
      }
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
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

  Future<void> _openCreateTrip() async {
    final created = await CreateTripSheet.show(context);
    if (created != null && mounted) {
      _showSnack('Trip "${created.name}" created!');
    }
  }

  Future<void> _handleAcceptInvitation(String id, String tripName) async {
    try {
      final result = await context.read<DashboardProvider>().acceptInvitation(id);
      if (!mounted) return;
      _showSnack(
        result['alreadyAccepted'] == true
            ? 'You already joined "$tripName".'
            : 'Joined "$tripName"!',
      );
      final tripId = (result['tripId'] ?? '').toString();
      if (tripId.isNotEmpty) {
        final prefsSubmitted = result['preferencesSubmitted'] == true;
        context.push(prefsSubmitted ? '/trips/$tripId' : '/trips/$tripId/preferences');
      }
    } on ApiException catch (e) {
      _showSnack(e.message, isError: true);
    } catch (_) {
      _showSnack('Unable to accept invitation right now.', isError: true);
    }
  }

  Future<void> _handleDeclineInvitation(String id, String tripName) async {
    try {
      await context.read<DashboardProvider>().declineInvitation(id);
      _showSnack('Declined invitation to "$tripName".');
    } on ApiException catch (e) {
      _showSnack(e.message, isError: true);
    } catch (_) {
      _showSnack('Unable to decline invitation right now.', isError: true);
    }
  }

  Future<void> _handleResendVerification() async {
    if (_isResendingVerification) return;
    setState(() => _isResendingVerification = true);
    try {
      final msg = await context.read<AuthProvider>().resendVerification();
      _showSnack(msg);
    } on ApiException catch (e) {
      _showSnack(e.message, isError: true);
    } catch (_) {
      _showSnack('Could not resend verification email right now.', isError: true);
    } finally {
      if (mounted) setState(() => _isResendingVerification = false);
    }
  }

  Future<void> _handleLogout() async {
    final userEmail = context.read<AuthProvider>().user?.email;
    final confirmed = await WanderlyConfirmDialog.show(
      context,
      title: 'Log out of Wanderly?',
      message: userEmail != null && userEmail.isNotEmpty
          ? 'You will be signed out from $userEmail on this device.'
          : 'You will be signed out on this device.',
      confirmLabel: 'Log Out',
      destructive: true,
    );
    if (!confirmed || !mounted) return;
    context.read<DashboardProvider>().reset();
    await context.read<AuthProvider>().logout();
  }

  void _openNotificationsSheet(DashboardProvider dashboard) {
    final notifications = dashboard.allNotifications;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetCtx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Notifications',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  if (dashboard.totalUnreadNotifications > 0)
                    TextButton(
                      onPressed: () {
                        Navigator.of(sheetCtx).pop();
                        dashboard.markAllNotificationsRead();
                      },
                      child: const Text('Mark all read'),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              if (notifications.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 28),
                  child: Text(
                    'No notifications yet. Trip updates and itinerary alerts will appear here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 13, color: AppColors.muted),
                  ),
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 360),
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: notifications.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (_, idx) {
                      final n = notifications[idx];
                      return WanderlyCard(
                        padding: const EdgeInsets.all(12),
                        borderRadius: 14,
                        color: n.isRead ? AppColors.white : AppColors.softBlue,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  n.tripName,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.primaryBlue,
                                  ),
                                ),
                                if (!n.isRead)
                                  Container(
                                    width: 7,
                                    height: 7,
                                    decoration: const BoxDecoration(
                                      color: AppColors.amberAccent,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 3),
                            Text(
                              n.title,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            if (n.message.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                n.message,
                                style: const TextStyle(fontSize: 12, color: AppColors.muted),
                              ),
                            ],
                          ],
                        ),
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final dashboard = context.watch<DashboardProvider>();
    final user = auth.user;
    final unreadCount = dashboard.totalUnreadNotifications;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: const WanderlyLogo(markSize: 32, fontSize: 17),
        actions: [
          Stack(
            alignment: Alignment.center,
            children: [
              IconButton(
                onPressed: () => _openNotificationsSheet(dashboard),
                tooltip: 'Notifications',
                icon: const Icon(Icons.notifications_none_rounded, color: AppColors.ink),
              ),
              if (unreadCount > 0)
                Positioned(
                  right: 9,
                  top: 9,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                    decoration: BoxDecoration(
                      color: AppColors.amberAccent,
                      borderRadius: BorderRadius.circular(99),
                    ),
                    child: Text(
                      unreadCount > 9 ? '9+' : '$unreadCount',
                      style: const TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.white,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.only(right: 14),
            child: InkWell(
              onTap: () => setState(() => _tabIndex = 3),
              borderRadius: BorderRadius.circular(99),
              child: MemberAvatar(
                name: user?.name ?? 'Traveler',
                hexColor: user?.avatarColor,
                radius: 17,
              ),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          if (auth.pendingBannerMessage != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              child: StatusBanner(
                message: auth.pendingBannerMessage!,
                tone: BannerTone.info,
                onDismiss: () => auth.dismissPendingBanner(),
              ),
            ),
          Expanded(
            child: IndexedStack(
              index: _tabIndex,
              children: [
                _buildHomeTab(auth, dashboard),
                _buildTripsTab(dashboard),
                _buildInvitationsTab(dashboard),
                _buildProfileTab(auth),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AppColors.line)),
        ),
        child: NavigationBar(
          selectedIndex: _tabIndex,
          onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
          destinations: [
            const NavigationDestination(
              icon: Icon(Icons.dashboard_outlined),
              selectedIcon: Icon(Icons.dashboard_rounded),
              label: 'Dashboard',
            ),
            const NavigationDestination(
              icon: Icon(Icons.explore_outlined),
              selectedIcon: Icon(Icons.explore_rounded),
              label: 'My Trips',
            ),
            NavigationDestination(
              icon: Badge(
                isLabelVisible: dashboard.invitations.isNotEmpty,
                label: Text('${dashboard.invitations.length}'),
                backgroundColor: AppColors.amberAccent,
                child: const Icon(Icons.mail_outline_rounded),
              ),
              selectedIcon: Badge(
                isLabelVisible: dashboard.invitations.isNotEmpty,
                label: Text('${dashboard.invitations.length}'),
                backgroundColor: AppColors.amberAccent,
                child: const Icon(Icons.mail_rounded),
              ),
              label: 'Invites',
            ),
            const NavigationDestination(
              icon: Icon(Icons.person_outline_rounded),
              selectedIcon: Icon(Icons.person_rounded),
              label: 'Profile',
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildHomeTab(AuthProvider auth, DashboardProvider dashboard) {
    final userName = auth.user?.name.trim() ?? '';

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => dashboard.loadDashboard(refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          // Welcome Hero Banner matching React DashboardPage.jsx
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: AppColors.heroGradient,
              borderRadius: BorderRadius.circular(24),
              boxShadow: [
                BoxShadow(
                  color: AppColors.navy.withValues(alpha: 0.2),
                  blurRadius: 24,
                  offset: const Offset(0, 10),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                  decoration: BoxDecoration(
                    color: AppColors.white.withValues(alpha: 0.16),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.explore_outlined, size: 14, color: AppColors.white),
                      const SizedBox(width: 6),
                      Text(
                        userName.isNotEmpty ? 'Welcome back, $userName!' : 'Welcome back!',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.white,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Ready to plan your next group journey?',
                  style: TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    height: 1.2,
                    color: AppColors.white,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Coordinate friends, align budgets, and manage shared plans in one workspace.',
                  style: TextStyle(
                    fontSize: 13,
                    color: AppColors.white.withValues(alpha: 0.85),
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 16),
                WanderlyButton(
                  label: 'Create New Trip',
                  variant: WanderlyButtonVariant.accent,
                  iconLeft: Icons.add_rounded,
                  height: 46,
                  onPressed: _openCreateTrip,
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: SizedBox(
                        height: 42,
                        child: OutlinedButton.icon(
                          onPressed: () => context.push('/explore'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.white,
                            side: BorderSide(
                              color: AppColors.white.withValues(alpha: 0.45),
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: const Icon(Icons.explore_outlined, size: 17),
                          label: const Text(
                            'Explore',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: SizedBox(
                        height: 42,
                        child: OutlinedButton.icon(
                          onPressed: () => context.push('/stations'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.white,
                            side: BorderSide(
                              color: AppColors.white.withValues(alpha: 0.45),
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: const Icon(Icons.local_gas_station_outlined, size: 17),
                          label: const Text(
                            'Fuel & EV',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Quick Stats Grid (2x2 mobile grid matching 4 React BudgetCards)
          GridView.count(
            crossAxisCount: 2,
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.55,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            children: [
              BudgetStatCard(
                label: 'Upcoming',
                value: '${dashboard.upcomingTrips.length}',
                subtext: 'Active & planning',
                icon: Icons.explore_outlined,
                tone: BudgetCardTone.teal,
              ),
              BudgetStatCard(
                label: 'Invites',
                value: '${dashboard.invitations.length}',
                subtext: 'Pending RSVPs',
                icon: Icons.mail_outline_rounded,
                tone: BudgetCardTone.amber,
              ),
              BudgetStatCard(
                label: 'Group Budget',
                value: AppFormatters.formatCurrency(dashboard.combinedGroupBudgetINR),
                subtext: 'Upcoming trips total',
                icon: Icons.account_balance_wallet_outlined,
                tone: BudgetCardTone.sky,
              ),
              BudgetStatCard(
                label: 'Completed',
                value: '${dashboard.completedTrips.length}',
                subtext: 'Archived journeys',
                icon: Icons.history_rounded,
                tone: BudgetCardTone.navy,
              ),
            ],
          ),

          // Pending Invitations Highlight if present
          if (dashboard.invitations.isNotEmpty) ...[
            const SizedBox(height: 22),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Trip Invitations (${dashboard.invitations.length})',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                TextButton(
                  onPressed: () => setState(() => _tabIndex = 2),
                  child: const Text('See all'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            InvitationCard(
              invitation: dashboard.invitations.first,
              isWorking: dashboard.isInvitationWorking(dashboard.invitations.first.id),
              onAccept: () => _handleAcceptInvitation(
                dashboard.invitations.first.id,
                dashboard.invitations.first.tripName,
              ),
              onDecline: () => _handleDeclineInvitation(
                dashboard.invitations.first.id,
                dashboard.invitations.first.tripName,
              ),
            ),
          ],

          const SizedBox(height: 22),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Your Trips (${dashboard.trips.length})',
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: AppColors.ink,
                ),
              ),
              if (dashboard.trips.isNotEmpty)
                TextButton(
                  onPressed: () => setState(() => _tabIndex = 1),
                  child: const Text('View all'),
                ),
            ],
          ),
          const SizedBox(height: 8),

          if (dashboard.tripsError.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: StatusBanner(
                message: dashboard.tripsError,
                tone: BannerTone.error,
                actionLabel: 'Retry',
                onAction: () => dashboard.loadDashboard(refresh: true),
              ),
            ),

          if (dashboard.isLoading && dashboard.trips.isEmpty)
            const WanderlyLoadingIndicator(label: 'Loading your trips...')
          else if (dashboard.trips.isEmpty)
            EmptyStateView(
              icon: Icons.explore_outlined,
              title: 'No trips planned yet',
              description:
                  'Create your first group trip to align budgets, invite friends, and track travel plans together.',
              actionLabel: 'Create New Trip',
              onAction: _openCreateTrip,
            )
          else
            Column(
              children: [
                for (final trip in dashboard.trips.take(4)) ...[
                  TripCard(
                    trip: trip,
                    onTap: () => context.push('/trips/${trip.id}'),
                  ),
                  const SizedBox(height: 14),
                ],
              ],
            ),
        ],
      ),
    );
  }

  Widget _buildTripsTab(DashboardProvider dashboard) {
    final filtered = dashboard.filteredTrips;

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => dashboard.loadDashboard(refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'My Trips',
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  color: AppColors.ink,
                ),
              ),
              WanderlyButton(
                label: 'New Trip',
                iconLeft: Icons.add_rounded,
                fullWidth: false,
                height: 38,
                borderRadius: 11,
                onPressed: _openCreateTrip,
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _searchController,
            onChanged: dashboard.setSearchQuery,
            decoration: InputDecoration(
              hintText: 'Filter trips by name or destination...',
              prefixIcon: const Icon(Icons.search_rounded, size: 19, color: AppColors.subtle),
              suffixIcon: _searchController.text.isNotEmpty
                  ? IconButton(
                      onPressed: () {
                        _searchController.clear();
                        dashboard.setSearchQuery('');
                      },
                      icon: const Icon(Icons.close_rounded, size: 18),
                    )
                  : null,
            ),
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _FilterPill(
                  label: 'All (${dashboard.trips.length})',
                  selected: dashboard.filterMode == TripFilterMode.all,
                  onTap: () => dashboard.setFilterMode(TripFilterMode.all),
                ),
                const SizedBox(width: 8),
                _FilterPill(
                  label: 'Upcoming (${dashboard.upcomingTrips.length})',
                  selected: dashboard.filterMode == TripFilterMode.upcoming,
                  onTap: () => dashboard.setFilterMode(TripFilterMode.upcoming),
                ),
                const SizedBox(width: 8),
                _FilterPill(
                  label: 'Completed (${dashboard.completedTrips.length})',
                  selected: dashboard.filterMode == TripFilterMode.completed,
                  onTap: () => dashboard.setFilterMode(TripFilterMode.completed),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (dashboard.tripsError.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: StatusBanner(
                message: dashboard.tripsError,
                tone: BannerTone.error,
                actionLabel: 'Retry',
                onAction: () => dashboard.loadDashboard(refresh: true),
              ),
            ),
          if (dashboard.isLoading && dashboard.trips.isEmpty)
            const WanderlyLoadingIndicator(label: 'Fetching your trips...')
          else if (filtered.isEmpty)
            EmptyStateView(
              icon: Icons.luggage_outlined,
              title: dashboard.trips.isEmpty
                  ? 'No trips created yet'
                  : 'No matching trips',
              description: dashboard.trips.isEmpty
                  ? 'Tap below to create a group trip and start collaborating.'
                  : 'Try clearing your search filter to see all trips.',
              actionLabel: dashboard.trips.isEmpty ? 'Create New Trip' : 'Reset Filters',
              onAction: () {
                if (dashboard.trips.isEmpty) {
                  _openCreateTrip();
                } else {
                  _searchController.clear();
                  dashboard.setSearchQuery('');
                  dashboard.setFilterMode(TripFilterMode.all);
                }
              },
            )
          else
            for (final trip in filtered) ...[
              TripCard(
                trip: trip,
                onTap: () => context.push('/trips/${trip.id}'),
              ),
              const SizedBox(height: 14),
            ],
        ],
      ),
    );
  }

  Widget _buildInvitationsTab(DashboardProvider dashboard) {
    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => dashboard.loadDashboard(refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
        children: [
          const Text(
            'Trip Invitations',
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Pending group trip invites sent to your email address.',
            style: TextStyle(fontSize: 13, color: AppColors.muted),
          ),
          const SizedBox(height: 16),
          if (dashboard.invitationsError.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: StatusBanner(
                message: dashboard.invitationsError,
                tone: BannerTone.error,
                actionLabel: 'Retry',
                onAction: () => dashboard.loadDashboard(refresh: true),
              ),
            ),
          if (dashboard.isLoading && dashboard.invitations.isEmpty)
            const WanderlyLoadingIndicator(label: 'Checking for invitations...')
          else if (dashboard.invitations.isEmpty)
            const EmptyStateView(
              icon: Icons.mark_email_read_outlined,
              title: 'All caught up',
              description: 'New trip invitations from friends will appear here.',
            )
          else
            for (final inv in dashboard.invitations) ...[
              InvitationCard(
                invitation: inv,
                isWorking: dashboard.isInvitationWorking(inv.id),
                onAccept: () => _handleAcceptInvitation(inv.id, inv.tripName),
                onDecline: () => _handleDeclineInvitation(inv.id, inv.tripName),
              ),
              const SizedBox(height: 14),
            ],
        ],
      ),
    );
  }

  Widget _buildProfileTab(AuthProvider auth) {
    final user = auth.user;
    final hasLocalPassword =
        user?.hasPassword != false && !(user?.authProvider == 'google' && user?.hasPassword == false);

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => auth.refreshUser(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    MemberAvatar(
                      name: user?.name ?? 'Traveler',
                      hexColor: user?.avatarColor,
                      radius: 28,
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            user?.name ?? 'Traveler',
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            user?.email ?? '',
                            style: const TextStyle(fontSize: 13, color: AppColors.muted),
                          ),
                          if (user?.homeCity.trim().isNotEmpty == true) ...[
                            const SizedBox(height: 3),
                            Row(
                              children: [
                                const Icon(
                                  Icons.location_city_outlined,
                                  size: 13,
                                  color: AppColors.primaryBlue,
                                ),
                                const SizedBox(width: 4),
                                Flexible(
                                  child: Text(
                                    user!.homeCity.trim(),
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.navy,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: (user?.isEmailVerified == true)
                                      ? AppColors.successBg
                                      : const Color(0xFFFFFBEB),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: (user?.isEmailVerified == true)
                                        ? AppColors.success.withValues(alpha: 0.35)
                                        : AppColors.warning.withValues(alpha: 0.5),
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      user?.isEmailVerified == true
                                          ? Icons.verified_outlined
                                          : Icons.info_outline_rounded,
                                      size: 13.5,
                                      color: user?.isEmailVerified == true
                                          ? AppColors.success
                                          : const Color(0xFF92400E),
                                    ),
                                    const SizedBox(width: 5),
                                    Text(
                                      user?.isEmailVerified == true
                                          ? 'Email Verified'
                                          : 'Email Not Verified',
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: user?.isEmailVerified == true
                                            ? AppColors.success
                                            : const Color(0xFF92400E),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppColors.softBlue,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(color: AppColors.line),
                                ),
                                child: Text(
                                  user?.hasGoogleLinked == true
                                      ? (hasLocalPassword
                                          ? 'Email + Google Linked'
                                          : 'Google Sign-In')
                                      : 'Email & Password',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.navy,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                WanderlyButton(
                  label: 'Edit Profile',
                  iconLeft: Icons.edit_outlined,
                  variant: WanderlyButtonVariant.secondary,
                  height: 42,
                  onPressed: () async {
                    final msg = await EditProfileSheet.show(context);
                    if (msg != null && mounted) _showSnack(msg);
                  },
                ),
              ],
            ),
          ),

          if (user?.isEmailVerified != true) ...[
            const SizedBox(height: 14),
            StatusBanner(
              message:
                  'Verify your email address to unlock trip invitations and protect account recovery.',
              tone: BannerTone.warning,
              actionLabel: _isResendingVerification
                  ? 'Sending verification email...'
                  : 'Resend Verification Email',
              onAction: _isResendingVerification ? null : _handleResendVerification,
            ),
          ],

          const SizedBox(height: 18),
          const Text(
            'Travel Tools',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 10),
          WanderlyCard(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
            child: ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: AppColors.tealSoft,
                  borderRadius: BorderRadius.circular(11),
                ),
                child: const Icon(
                  Icons.ev_station_rounded,
                  color: AppColors.tealConfirmed,
                  size: 20,
                ),
              ),
              title: const Text(
                'Smart Fuel & EV Station Finder',
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
              ),
              subtitle: const Text(
                'Find nearby fuel pumps & EV chargers with live directions',
                style: TextStyle(fontSize: 12, color: AppColors.muted),
              ),
              trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.subtle),
              onTap: () => context.push('/stations'),
            ),
          ),

          const SizedBox(height: 18),
          const Text(
            'Account & Security',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 10),
          WanderlyCard(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            child: Column(
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.manage_accounts_outlined, color: AppColors.primaryBlue),
                  title: const Text(
                    'Account Settings',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                  ),
                  subtitle: const Text(
                    'View full profile details, sign-in methods & security',
                    style: TextStyle(fontSize: 12, color: AppColors.muted),
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.subtle),
                  onTap: () => context.push('/settings'),
                ),
                const Divider(),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    Icons.account_circle_outlined,
                    color: (user?.hasGoogleLinked == true)
                        ? AppColors.success
                        : AppColors.primaryBlue,
                  ),
                  title: Text(
                    (user?.hasGoogleLinked == true)
                        ? 'Google Sign-In Linked'
                        : 'Link Google Account',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  subtitle: Text(
                    (user?.hasGoogleLinked == true)
                        ? 'Your Wanderly account is connected to Google'
                        : 'Verify with your password to enable Google Sign-In',
                    style: const TextStyle(fontSize: 12, color: AppColors.muted),
                  ),
                  trailing: (user?.hasGoogleLinked == true)
                      ? const Icon(
                          Icons.check_circle_rounded,
                          color: AppColors.success,
                          size: 20,
                        )
                      : const Icon(
                          Icons.chevron_right_rounded,
                          color: AppColors.subtle,
                        ),
                  onTap: (user?.hasGoogleLinked == true)
                      ? null
                      : () async {
                          final msg = await LinkGoogleSheet.show(context);
                          if (msg != null && mounted) _showSnack(msg);
                        },
                ),
                const Divider(),
                if (hasLocalPassword) ...[
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.lock_reset_rounded, color: AppColors.primaryBlue),
                    title: const Text(
                      'Change Password',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                    ),
                    subtitle: const Text(
                      'Update your password & sign out other devices',
                      style: TextStyle(fontSize: 12, color: AppColors.muted),
                    ),
                    trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.subtle),
                    onTap: () async {
                      final msg = await ChangePasswordSheet.show(context);
                      if (msg != null && mounted) _showSnack(msg);
                    },
                  ),
                  const Divider(),
                ] else ...[
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.password_rounded, color: AppColors.primaryBlue),
                    title: const Text(
                      'Set a Local Password',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                    ),
                    subtitle: const Text(
                      'Add email/password login to your Google account',
                      style: TextStyle(fontSize: 12, color: AppColors.muted),
                    ),
                    trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.subtle),
                    onTap: () => context.push('/forgot-password'),
                  ),
                  const Divider(),
                ],
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.logout_rounded, color: AppColors.error),
                  title: const Text(
                    'Log Out',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.error,
                    ),
                  ),
                  subtitle: const Text(
                    'Remove your saved session from this device',
                    style: TextStyle(fontSize: 12, color: AppColors.muted),
                  ),
                  onTap: _handleLogout,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _FilterPill extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterPill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.primaryBlue : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? AppColors.primaryBlue : AppColors.line,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: selected ? AppColors.white : AppColors.muted,
          ),
        ),
      ),
    );
  }
}
