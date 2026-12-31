import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../models/user_model.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/link_google_sheet.dart';
import '../../widgets/member_avatar.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_card.dart';
import '../dashboard/change_password_sheet.dart';
import 'edit_profile_sheet.dart';

/// Dedicated Account Settings screen matching `frontend/src/pages/AccountSettingsPage.jsx`.
class AccountSettingsScreen extends StatefulWidget {
  const AccountSettingsScreen({super.key});

  @override
  State<AccountSettingsScreen> createState() => _AccountSettingsScreenState();
}

class _AccountSettingsScreenState extends State<AccountSettingsScreen> {
  bool _isResendingVerification = false;
  String? _statusMessage;
  BannerTone _statusTone = BannerTone.success;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        context.read<AuthProvider>().refreshUser().catchError((_) {});
      }
    });
  }

  void _setFeedback(String message, BannerTone tone) {
    if (!mounted) return;
    setState(() {
      _statusMessage = message;
      _statusTone = tone;
    });
  }

  Future<void> _handleResendVerification() async {
    if (_isResendingVerification) return;
    setState(() => _isResendingVerification = true);
    try {
      final msg = await context.read<AuthProvider>().resendVerification();
      _setFeedback(msg, BannerTone.success);
    } on ApiException catch (e) {
      _setFeedback(e.message, BannerTone.error);
    } catch (_) {
      _setFeedback('Could not send verification email right now.', BannerTone.error);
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

  String _signInMethodLabel(UserModel? user) {
    final hasLocalPassword =
        user?.hasPassword != false && !(user?.authProvider == 'google' && user?.hasPassword == false);
    if (user?.hasGoogleLinked == true) {
      return hasLocalPassword ? 'Email + Google Linked' : 'Google Sign-In';
    }
    return 'Email & Password';
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final user = auth.user;
    final hasLocalPassword =
        user?.hasPassword != false && !(user?.authProvider == 'google' && user?.hasPassword == false);

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          tooltip: 'Back',
          onPressed: () {
            if (context.canPop()) {
              context.pop();
            } else {
              context.go('/dashboard');
            }
          },
        ),
        title: const Text('Account Settings'),
      ),
      body: RefreshIndicator(
        color: AppColors.primaryBlue,
        onRefresh: () => auth.refreshUser(),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
          children: [
            if (_statusMessage != null) ...[
              StatusBanner(
                message: _statusMessage!,
                tone: _statusTone,
                onDismiss: () => setState(() => _statusMessage = null),
              ),
              const SizedBox(height: 12),
            ],

            // Profile Overview Card
            WanderlyCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      MemberAvatar(
                        name: user?.name ?? 'Traveler',
                        hexColor: user?.avatarColor,
                        radius: 30,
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
                              style: const TextStyle(fontSize: 12.5, color: AppColors.muted),
                            ),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                _StatusPill(
                                  icon: user?.isEmailVerified == true
                                      ? Icons.verified_outlined
                                      : Icons.info_outline_rounded,
                                  label: user?.isEmailVerified == true
                                      ? 'Email Verified'
                                      : 'Email Not Verified',
                                  backgroundColor: user?.isEmailVerified == true
                                      ? AppColors.successBg
                                      : const Color(0xFFFFFBEB),
                                  borderColor: user?.isEmailVerified == true
                                      ? AppColors.success.withValues(alpha: 0.35)
                                      : AppColors.warning.withValues(alpha: 0.5),
                                  foregroundColor: user?.isEmailVerified == true
                                      ? AppColors.success
                                      : const Color(0xFF92400E),
                                ),
                                _StatusPill(
                                  icon: Icons.key_rounded,
                                  label: _signInMethodLabel(user),
                                  backgroundColor: AppColors.softBlue,
                                  borderColor: AppColors.line,
                                  foregroundColor: AppColors.navy,
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 24),
                  _InfoRow(
                    icon: Icons.location_city_outlined,
                    label: 'Home City',
                    value: (user?.homeCity.trim().isNotEmpty == true)
                        ? user!.homeCity.trim()
                        : 'Not set yet',
                  ),
                  const SizedBox(height: 10),
                  _InfoRow(
                    icon: Icons.palette_outlined,
                    label: 'Avatar Color',
                    value: (user?.avatarColor ?? '#087E83').toUpperCase(),
                    trailingSwatch: AppColors.parseHexColor(user?.avatarColor),
                  ),
                  const SizedBox(height: 16),
                  WanderlyButton(
                    label: 'Edit Profile',
                    iconLeft: Icons.edit_outlined,
                    variant: WanderlyButtonVariant.secondary,
                    height: 44,
                    onPressed: () async {
                      final msg = await EditProfileSheet.show(context);
                      if (msg != null) _setFeedback(msg, BannerTone.success);
                    },
                  ),
                ],
              ),
            ),

            if (user?.isEmailVerified != true) ...[
              const SizedBox(height: 14),
              StatusBanner(
                message:
                    'Verify your email address to unlock trip invitations and secure account recovery.',
                tone: BannerTone.warning,
                actionLabel: _isResendingVerification
                    ? 'Sending...'
                    : 'Resend Verification Email',
                onAction: _isResendingVerification ? null : _handleResendVerification,
              ),
            ],

            const SizedBox(height: 20),
            const Text(
              'Security & Sign-In',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w800,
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
                    leading: Icon(
                      Icons.account_circle_outlined,
                      color: user?.hasGoogleLinked == true
                          ? AppColors.success
                          : AppColors.primaryBlue,
                    ),
                    title: Text(
                      user?.hasGoogleLinked == true
                          ? 'Google Sign-In Linked'
                          : 'Link Google Account',
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                      user?.hasGoogleLinked == true
                          ? 'Your Wanderly account is connected to Google'
                          : 'Verify with your password to enable Google Sign-In',
                      style: const TextStyle(fontSize: 12, color: AppColors.muted),
                    ),
                    trailing: user?.hasGoogleLinked == true
                        ? const Icon(
                            Icons.check_circle_rounded,
                            color: AppColors.success,
                            size: 20,
                          )
                        : const Icon(Icons.chevron_right_rounded, color: AppColors.subtle),
                    onTap: user?.hasGoogleLinked == true
                        ? null
                        : () async {
                            final msg = await LinkGoogleSheet.show(context);
                            if (msg != null) _setFeedback(msg, BannerTone.success);
                          },
                  ),
                  const Divider(),
                  if (hasLocalPassword)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(
                        Icons.lock_reset_rounded,
                        color: AppColors.primaryBlue,
                      ),
                      title: const Text(
                        'Change Password',
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                      ),
                      subtitle: const Text(
                        'Update your password & sign out other devices',
                        style: TextStyle(fontSize: 12, color: AppColors.muted),
                      ),
                      trailing: const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.subtle,
                      ),
                      onTap: () async {
                        final msg = await ChangePasswordSheet.show(context);
                        if (msg != null) _setFeedback(msg, BannerTone.success);
                      },
                    )
                  else
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(
                        Icons.password_rounded,
                        color: AppColors.primaryBlue,
                      ),
                      title: const Text(
                        'Set a Local Password',
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                      ),
                      subtitle: const Text(
                        'This account uses Google Sign-In. Request a setup link to add email/password login.',
                        style: TextStyle(fontSize: 12, color: AppColors.muted),
                      ),
                      trailing: const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.subtle,
                      ),
                      onTap: () => context.push('/forgot-password'),
                    ),
                ],
              ),
            ),

            const SizedBox(height: 20),
            const Text(
              'Session',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 10),
            WanderlyCard(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              child: ListTile(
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
            ),
          ],
        ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color backgroundColor;
  final Color borderColor;
  final Color foregroundColor;

  const _StatusPill({
    required this.icon,
    required this.label,
    required this.backgroundColor,
    required this.borderColor,
    required this.foregroundColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: borderColor),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12.5, color: foregroundColor),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: foregroundColor,
            ),
          ),
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color? trailingSwatch;

  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
    this.trailingSwatch,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 17, color: AppColors.primaryBlue),
        const SizedBox(width: 10),
        Text(
          label,
          style: const TextStyle(
            fontSize: 13,
            color: AppColors.muted,
            fontWeight: FontWeight.w500,
          ),
        ),
        const Spacer(),
        if (trailingSwatch != null) ...[
          Container(
            width: 14,
            height: 14,
            margin: const EdgeInsets.only(right: 6),
            decoration: BoxDecoration(
              color: trailingSwatch,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.line),
            ),
          ),
        ],
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.end,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: AppColors.ink,
            ),
          ),
        ),
      ],
    );
  }
}
