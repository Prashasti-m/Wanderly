import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/validators.dart';
import '../../../models/itinerary_model.dart';
import '../../../models/trip_model.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/budget_stat_card.dart';
import '../../../widgets/member_avatar.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';

class TripOverviewTab extends StatelessWidget {
  final TripModel trip;
  final List<TripInvitationItemModel> invitations;
  final VoidCallback onOpenItinerary;
  final VoidCallback? onEditTrip;

  const TripOverviewTab({
    super.key,
    required this.trip,
    required this.invitations,
    required this.onOpenItinerary,
    this.onEditTrip,
  });

  Future<void> _openInviteDialog(
    BuildContext context, {
    required TripDetailsProvider details,
    required bool isEmailVerified,
  }) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _InviteFriendSheet(
        trip: trip,
        invitations: invitations,
        details: details,
        isEmailVerified: isEmailVerified,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final user = context.select<AuthProvider, dynamic>((auth) => auth.user);
    final userId = user?.id as String?;
    final isEmailVerified = user?.isEmailVerified != false;
    final durationDays = AppFormatters.getTripDurationDays(trip.startDate, trip.endDate);
    final isCreator = trip.isCreator(userId);
    final groupBudget = trip.totalGroupBudget > 0
        ? trip.totalGroupBudget
        : trip.budgetPerPerson * trip.memberCount;

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => context.read<TripDetailsProvider>().loadTrip(trip.id, refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          if (trip.isCompleted) ...[
            const StatusBanner(
              message:
                  'This trip is marked Completed. Details and itinerary records remain available in read-only mode.',
              tone: BannerTone.info,
            ),
            const SizedBox(height: 14),
          ],

          Row(
            children: [
              Expanded(
                child: BudgetStatCard(
                  label: 'Group Budget',
                  value: AppFormatters.formatCurrency(groupBudget),
                  subtext:
                      '${trip.submittedPreferencesCount}/${trip.memberCount} prefs submitted',
                  icon: Icons.account_balance_wallet_outlined,
                  tone: BudgetCardTone.teal,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: BudgetStatCard(
                  label: 'Per Person',
                  value: AppFormatters.formatCurrency(trip.budgetPerPerson),
                  subtext: '$durationDays ${durationDays == 1 ? 'day' : 'days'}',
                  icon: Icons.person_outline_rounded,
                  tone: BudgetCardTone.sky,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: BudgetStatCard(
                  label: 'Expenses Logged',
                  value: AppFormatters.formatCurrency(trip.totalExpenses),
                  subtext: '${trip.expensesCount} entries recorded',
                  icon: Icons.receipt_long_outlined,
                  tone: BudgetCardTone.amber,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: BudgetStatCard(
                  label: 'AI Itinerary',
                  value: '${trip.itinerary.length}/$durationDays',
                  subtext: trip.itineraryMeta.status,
                  icon: Icons.auto_awesome_outlined,
                  tone: BudgetCardTone.navy,
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),

          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Destination Snapshot',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                    ),
                    if (onEditTrip != null) ...[
                      TextButton.icon(
                        onPressed: onEditTrip,
                        icon: const Icon(Icons.edit_outlined, size: 15),
                        label: const Text('Edit'),
                      ),
                    ],
                    TextButton(
                      onPressed: onOpenItinerary,
                      child: const Text('Open Itinerary'),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                _SnapshotRow(
                  icon: Icons.route_outlined,
                  label: 'Route',
                  value: trip.startingLocation.trim().isNotEmpty
                      ? '${trip.startingLocation} → ${trip.destination}'
                      : trip.destination,
                ),
                _SnapshotRow(
                  icon: Icons.calendar_today_outlined,
                  label: 'Travel Dates',
                  value: AppFormatters.formatDateRange(trip.startDate, trip.endDate),
                ),
                _SnapshotRow(
                  icon: Icons.group_outlined,
                  label: 'Travelers',
                  value: '${trip.members.length} joined (${trip.expectedMembers} planned)',
                ),
                _SnapshotRow(
                  icon: Icons.explore_outlined,
                  label: 'Travel Vibe',
                  value: trip.vibe.trim().isNotEmpty ? trip.vibe : 'Flexible',
                ),
                if (trip.weatherLabel.trim().isNotEmpty || trip.weatherSummary.trim().isNotEmpty)
                  _SnapshotRow(
                    icon: Icons.wb_sunny_outlined,
                    label: 'Weather',
                    value: trip.weatherSummary.trim().isNotEmpty
                        ? trip.weatherSummary
                        : trip.weatherLabel,
                  ),
                if (trip.description.trim().isNotEmpty) ...[
                  const Divider(height: 20, color: AppColors.line),
                  const Text(
                    'TRIP NOTES',
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.6,
                      color: AppColors.muted,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    trip.description.trim(),
                    style: const TextStyle(
                      fontSize: 13.5,
                      color: AppColors.ink,
                      height: 1.45,
                    ),
                  ),
                ],
                if (trip.interests.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  const Text(
                    'SHARED INTERESTS',
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.6,
                      color: AppColors.muted,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final interest in trip.interests)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: AppColors.softBlue,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AppColors.line),
                          ),
                          child: Text(
                            interest,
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
              ],
            ),
          ),
          const SizedBox(height: 16),

          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Text(
                      'Travel Crew',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.lightBlue,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '${trip.members.length}',
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (trip.members.isEmpty)
                  const Text(
                    'No member profiles found for this trip yet.',
                    style: TextStyle(fontSize: 13, color: AppColors.muted),
                  )
                else
                  for (var i = 0; i < trip.members.length; i++) ...[
                    _MemberTile(
                      member: trip.members[i],
                      isCreatorMember:
                          trip.createdBy.isNotEmpty && trip.members[i].id == trip.createdBy ||
                              trip.members[i].isOrganizer,
                      hasApproved: trip.itineraryMeta.approvedBy.contains(trip.members[i].id),
                    ),
                    if (i < trip.members.length - 1)
                      const Divider(height: 16, color: AppColors.line),
                  ],
              ],
            ),
          ),

          if (isCreator || invitations.isNotEmpty) ...[
            const SizedBox(height: 16),
            WanderlyCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Flexible(
                                  child: Text(
                                    'Invited Members',
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.ink,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 2,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppColors.softBlue,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    '${invitations.length}',
                                    style: const TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.navy,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 3),
                            const Text(
                              'Invitation responses for this trip.',
                              style: TextStyle(fontSize: 12, color: AppColors.muted),
                            ),
                          ],
                        ),
                      ),
                      if (isCreator && !trip.isCompleted)
                        WanderlyButton(
                          label: 'Invite Friend',
                          iconLeft: Icons.person_add_alt_1_outlined,
                          variant: WanderlyButtonVariant.secondary,
                          fullWidth: false,
                          height: 38,
                          borderRadius: 10,
                          onPressed: details.isLoading
                              ? null
                              : () => _openInviteDialog(
                                    context,
                                    details: details,
                                    isEmailVerified: isEmailVerified,
                                  ),
                        ),
                    ],
                  ),
                  if (details.actionError.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    StatusBanner(
                      message: details.actionError,
                      tone: BannerTone.error,
                      onDismiss: details.clearActionMessages,
                    ),
                  ],
                  if (details.actionSuccess.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    StatusBanner(
                      message: details.actionSuccess,
                      tone: BannerTone.success,
                      onDismiss: details.clearActionMessages,
                    ),
                  ],
                  const SizedBox(height: 12),
                  if (details.isLoading)
                    const Text(
                      'Loading invitations...',
                      style: TextStyle(fontSize: 13, color: AppColors.muted),
                    )
                  else if (invitations.isEmpty)
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Text(
                        'No invitations yet.',
                        style: TextStyle(fontSize: 13, color: AppColors.muted),
                      ),
                    )
                  else
                    for (var i = 0; i < invitations.length; i++) ...[
                      _InvitationStatusRow(
                        invitation: invitations[i],
                        canManage: isCreator && !trip.isCompleted,
                        isBusy: details.isInvitationBusy(invitations[i].id),
                        onResend: () => details.resendInvitation(invitations[i].id),
                        onRemove: () => details.removeInvitation(
                          invitations[i].id,
                          email: invitations[i].email,
                        ),
                      ),
                      if (i < invitations.length - 1)
                        const Divider(height: 14, color: AppColors.line),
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

class _SnapshotRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _SnapshotRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 17, color: AppColors.primaryBlue),
          const SizedBox(width: 10),
          SizedBox(
            width: 96,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppColors.muted,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.ink,
                height: 1.3,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MemberTile extends StatelessWidget {
  final TripMember member;
  final bool isCreatorMember;
  final bool hasApproved;

  const _MemberTile({
    required this.member,
    required this.isCreatorMember,
    required this.hasApproved,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        MemberAvatar(
          name: member.name.isNotEmpty ? member.name : member.email,
          hexColor: member.avatarColor,
          radius: 20,
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 6,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    member.name.isNotEmpty ? member.name : 'Traveler',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                    decoration: BoxDecoration(
                      color: isCreatorMember ? AppColors.lightBlue : AppColors.softBlue,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      isCreatorMember ? 'Organizer' : member.role,
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: isCreatorMember ? AppColors.navy : AppColors.muted,
                      ),
                    ),
                  ),
                ],
              ),
              if (member.email.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  member.email,
                  style: const TextStyle(fontSize: 12, color: AppColors.muted),
                ),
              ],
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: member.preferencesSubmitted
                          ? AppColors.successBg
                          : const Color(0xFFFFFBEB),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      member.preferencesSubmitted
                          ? 'Prefs submitted${member.budget != null ? ' • ${AppFormatters.formatCurrency(member.budget!)}' : ''}'
                          : 'Preferences pending',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: member.preferencesSubmitted
                            ? AppColors.success
                            : AppColors.amberText,
                      ),
                    ),
                  ),
                  if (member.preferencesSubmitted && member.vibe.isNotEmpty)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppColors.tealSoft,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        member.vibe,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.teal,
                        ),
                      ),
                    ),
                  if (hasApproved)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppColors.lightBlue,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        'Approved itinerary',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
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
    );
  }
}

class _InviteFriendSheet extends StatefulWidget {
  final TripModel trip;
  final List<TripInvitationItemModel> invitations;
  final TripDetailsProvider details;
  final bool isEmailVerified;

  const _InviteFriendSheet({
    required this.trip,
    required this.invitations,
    required this.details,
    required this.isEmailVerified,
  });

  @override
  State<_InviteFriendSheet> createState() => _InviteFriendSheetState();
}

class _InviteFriendSheetState extends State<_InviteFriendSheet> {
  final _emailCtrl = TextEditingController();
  String _error = '';
  bool _submitting = false;

  @override
  void dispose() {
    _emailCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final cleanEmail = Validators.normalizeEmail(_emailCtrl.text);
    if (!Validators.isValidGmailAddress(cleanEmail)) {
      setState(
        () => _error = 'Enter a valid Gmail address ending in @gmail.com.',
      );
      return;
    }
    final alreadyMember = widget.trip.members.any(
      (m) => m.email.trim().toLowerCase() == cleanEmail,
    );
    final alreadyInvited = widget.invitations.any(
      (inv) => inv.email.trim().toLowerCase() == cleanEmail,
    );
    if (alreadyMember || alreadyInvited) {
      setState(
        () => _error = 'This friend is already a member or has been invited.',
      );
      return;
    }

    setState(() {
      _submitting = true;
      _error = '';
    });

    try {
      await widget.details.inviteMember(cleanEmail);
      if (!mounted) return;
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.toString().replaceFirst('ApiException', '').trim();
        if (_error.isEmpty) _error = 'Unable to send this invitation.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_submitting,
      child: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(
            20,
            18,
            20,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Invite a Friend',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: AppColors.ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Add a group member to ${widget.trip.name}',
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
                        _submitting ? null : () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                  ),
                ],
              ),
              if (!widget.isEmailVerified) ...[
                const SizedBox(height: 12),
                const StatusBanner(
                  message:
                      'Please verify your email address in Account Settings before sending trip invitations.',
                  tone: BannerTone.warning,
                ),
              ],
              const SizedBox(height: 14),
              TextField(
                controller: _emailCtrl,
                enabled: !_submitting,
                keyboardType: TextInputType.emailAddress,
                autocorrect: false,
                onChanged: (_) => setState(() => _error = ''),
                decoration: const InputDecoration(
                  labelText: "Friend's Email Address",
                  hintText: 'friend@gmail.com',
                  helperText: 'Invitations can only be sent to Gmail addresses.',
                ),
              ),
              if (_error.isNotEmpty) ...[
                const SizedBox(height: 10),
                StatusBanner(message: _error, tone: BannerTone.error),
              ],
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: WanderlyButton(
                      label: 'Cancel',
                      variant: WanderlyButtonVariant.outline,
                      height: 44,
                      onPressed:
                          _submitting ? null : () => Navigator.of(context).pop(),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: WanderlyButton(
                      label: 'Send Invite',
                      loadingLabel: 'Sending...',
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

class _InvitationStatusRow extends StatelessWidget {
  final TripInvitationItemModel invitation;
  final bool canManage;
  final bool isBusy;
  final VoidCallback onResend;
  final VoidCallback onRemove;

  const _InvitationStatusRow({
    required this.invitation,
    required this.canManage,
    required this.isBusy,
    required this.onResend,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    final normalized = invitation.status.toLowerCase();
    final isExpired = invitation.expiresAt != null &&
        !invitation.expiresAt!.isAfter(DateTime.now().toUtc());
    final canResend = canManage &&
        normalized == 'pending' &&
        (invitation.deliveryStatus == 'failed' || isExpired);
    final canRemove = canManage && normalized == 'pending';

    final (Color bg, Color fg) = switch (normalized) {
      'accepted' => (AppColors.successBg, AppColors.success),
      'rejected' || 'declined' => (AppColors.errorBg, AppColors.error),
      _ => (const Color(0xFFFFFBEB), AppColors.amberText),
    };

    final subtitle = switch (normalized) {
      'accepted' => 'Joined the trip.',
      'rejected' || 'declined' => 'Invitation declined.',
      _ when invitation.deliveryStatus == 'failed' =>
        invitation.deliveryError.isNotEmpty
            ? invitation.deliveryError
            : 'Email delivery failed. Try sending again.',
      _ when invitation.deliveryStatus == 'queued' =>
        'Invitation email is queued for delivery.',
      _ when isExpired => 'Invitation expired. Send a fresh link.',
      _ => 'Invitation email sent; waiting for a response.',
    };

    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        const Icon(Icons.mail_outline_rounded, size: 17, color: AppColors.primaryBlue),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                invitation.email,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                style: TextStyle(
                  fontSize: 11,
                  color: invitation.deliveryStatus == 'failed'
                      ? AppColors.error
                      : AppColors.muted,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 6),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            invitation.status,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: fg,
            ),
          ),
        ),
        if (canResend)
          IconButton(
            onPressed: isBusy ? null : onResend,
            tooltip: 'Resend invitation to ${invitation.email}',
            visualDensity: VisualDensity.compact,
            icon: isBusy
                ? const SizedBox(
                    width: 15,
                    height: 15,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.refresh_rounded, size: 18, color: AppColors.teal),
          ),
        if (canRemove)
          IconButton(
            onPressed: isBusy ? null : onRemove,
            tooltip: 'Remove invitation to ${invitation.email}',
            visualDensity: VisualDensity.compact,
            icon: const Icon(
              Icons.delete_outline_rounded,
              size: 18,
              color: AppColors.muted,
            ),
          ),
      ],
    );
  }
}
