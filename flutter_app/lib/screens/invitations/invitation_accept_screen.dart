import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_card.dart';

/// Mobile port of `frontend/src/pages/InvitationAcceptPage.jsx`
/// for token-based invitation links (`/invitations/:token`).
class InvitationAcceptScreen extends StatefulWidget {
  final String token;

  const InvitationAcceptScreen({super.key, required this.token});

  @override
  State<InvitationAcceptScreen> createState() => _InvitationAcceptScreenState();
}

class _InvitationAcceptScreenState extends State<InvitationAcceptScreen> {
  bool _loading = true;
  bool _accepting = false;
  String _error = '';
  Map<String, dynamic>? _data;

  bool _startedAuthenticatedLoad = false;

  @override
  void initState() {
    super.initState();
    final isAuthenticated = context.read<AuthProvider>().isAuthenticated;
    if (isAuthenticated) {
      _startedAuthenticatedLoad = true;
      _loadInvitation();
    } else {
      _loading = false;
    }
  }

  Future<void> _loadInvitation() async {
    setState(() {
      _loading = true;
      _error = '';
      _data = null;
    });
    try {
      final result = await context
          .read<DashboardProvider>()
          .tripService
          .getInvitationByToken(widget.token);
      if (!mounted) return;
      setState(() {
        _data = result;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to load this invitation.';
        _loading = false;
      });
    }
  }

  Future<void> _handleAccept() async {
    setState(() {
      _accepting = true;
      _error = '';
    });
    try {
      final dashboard = context.read<DashboardProvider>();
      final result =
          await dashboard.tripService.acceptInvitationByToken(widget.token);
      if (!mounted) return;
      await dashboard.loadDashboard(refresh: true);
      if (!mounted) return;
      final tripId = (result['tripId'] ?? '').toString();
      final prefsSubmitted = result['preferencesSubmitted'] == true;
      if (tripId.isNotEmpty) {
        context.go(
          prefsSubmitted ? '/trips/$tripId' : '/trips/$tripId/preferences',
        );
      } else {
        context.go('/dashboard');
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _accepting = false;
        _error = e.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _accepting = false;
        _error = 'Unable to accept this invitation.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final user = auth.user;

    if (!auth.isAuthenticated) {
      return Scaffold(
        backgroundColor: AppColors.surface,
        appBar: AppBar(title: const Text('Trip Invitation')),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: WanderlyCard(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      decoration: BoxDecoration(
                        color: AppColors.softBlue,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: const Icon(
                        Icons.mail_outline_rounded,
                        color: AppColors.primaryBlue,
                        size: 28,
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      "You're invited to a trip",
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Sign in or create a Wanderly account with the Gmail address this invitation was sent to. No separate email code is needed.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 13.5,
                        color: AppColors.muted,
                        height: 1.45,
                      ),
                    ),
                    const SizedBox(height: 22),
                    Row(
                      children: [
                        Expanded(
                          child: WanderlyButton(
                            label: 'Sign In',
                            height: 46,
                            onPressed: () {
                              auth.setPendingDeepLink(
                                '/invitations/${Uri.encodeComponent(widget.token)}',
                              );
                              context.go('/login');
                            },
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: WanderlyButton(
                            label: 'Create Account',
                            variant: WanderlyButtonVariant.outline,
                            height: 46,
                            onPressed: () {
                              auth.setPendingDeepLink(
                                '/invitations/${Uri.encodeComponent(widget.token)}',
                              );
                              context.go('/signup');
                            },
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    if (!_startedAuthenticatedLoad) {
      _startedAuthenticatedLoad = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _loadInvitation();
      });
    }

    final invitation = _data?['invitation'] is Map<String, dynamic>
        ? _data!['invitation'] as Map<String, dynamic>
        : null;
    final trip = _data?['trip'] is Map<String, dynamic>
        ? _data!['trip'] as Map<String, dynamic>
        : null;
    final status = (invitation?['status'] ?? '').toString();
    final isAccepted = status == 'Accepted';
    final prefsSubmitted = invitation?['preferencesSubmitted'] == true;
    final tripId = (trip?['id'] ?? '').toString();

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: const Text('Trip Invitation'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.go('/dashboard'),
        ),
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: WanderlyCard(
              padding: const EdgeInsets.all(22),
              child: _loading
                  ? const Padding(
                      padding: EdgeInsets.symmetric(vertical: 28),
                      child: WanderlyLoadingIndicator(
                        label: 'Checking your invitation...',
                      ),
                    )
                  : _error.isNotEmpty && invitation == null
                      ? Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Text(
                              'Invitation unavailable',
                              style: TextStyle(
                                fontSize: 19,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                            const SizedBox(height: 12),
                            StatusBanner(message: _error, tone: BannerTone.error),
                            const SizedBox(height: 16),
                            WanderlyButton(
                              label: 'Back to Dashboard',
                              variant: WanderlyButtonVariant.outline,
                              onPressed: () => context.go('/dashboard'),
                            ),
                          ],
                        )
                      : Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 56,
                              height: 56,
                              decoration: BoxDecoration(
                                color: isAccepted
                                    ? AppColors.successBg
                                    : AppColors.softBlue,
                                borderRadius: BorderRadius.circular(16),
                              ),
                              child: Icon(
                                isAccepted
                                    ? Icons.check_circle_outline_rounded
                                    : Icons.mail_outline_rounded,
                                color: isAccepted
                                    ? AppColors.success
                                    : AppColors.primaryBlue,
                                size: 28,
                              ),
                            ),
                            const SizedBox(height: 14),
                            Text(
                              isAccepted
                                  ? "You've joined this trip"
                                  : 'Join the trip',
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                            if (user?.email != null) ...[
                              const SizedBox(height: 4),
                              Text(
                                'Signed in as ${user!.email}',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.muted,
                                ),
                              ),
                            ],
                            if (trip != null) ...[
                              const SizedBox(height: 16),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(14),
                                decoration: BoxDecoration(
                                  color: AppColors.surface,
                                  borderRadius: BorderRadius.circular(14),
                                  border: Border.all(color: AppColors.line),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      (trip['name'] ?? 'Trip').toString(),
                                      style: const TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.ink,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    Row(
                                      children: [
                                        const Icon(
                                          Icons.place_outlined,
                                          size: 15,
                                          color: AppColors.primaryBlue,
                                        ),
                                        const SizedBox(width: 6),
                                        Expanded(
                                          child: Text(
                                            (trip['destination'] ?? '').toString(),
                                            style: const TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w600,
                                              color: AppColors.primaryBlue,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Row(
                                      children: [
                                        const Icon(
                                          Icons.calendar_today_outlined,
                                          size: 14,
                                          color: AppColors.muted,
                                        ),
                                        const SizedBox(width: 6),
                                        Expanded(
                                          child: Text(
                                            AppFormatters.formatDateRange(
                                              (trip['startDate'] ?? '').toString(),
                                              (trip['endDate'] ?? '').toString(),
                                            ),
                                            style: const TextStyle(
                                              fontSize: 12.5,
                                              color: AppColors.muted,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            ],
                            if (_error.isNotEmpty) ...[
                              const SizedBox(height: 12),
                              StatusBanner(message: _error, tone: BannerTone.error),
                            ],
                            const SizedBox(height: 18),
                            if (isAccepted)
                              WanderlyButton(
                                label: prefsSubmitted
                                    ? 'Open Trip'
                                    : 'Add Your Preferences',
                                onPressed: () => context.go(
                                  prefsSubmitted
                                      ? '/trips/$tripId'
                                      : '/trips/$tripId/preferences',
                                ),
                              )
                            else
                              WanderlyButton(
                                label: 'Accept Invitation',
                                loadingLabel: 'Joining...',
                                isLoading: _accepting,
                                onPressed: _accepting ? null : _handleAccept,
                              ),
                          ],
                        ),
            ),
          ),
        ),
      ),
    );
  }
}
