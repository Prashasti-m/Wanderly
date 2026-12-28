import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../models/trip_model.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/member_avatar.dart';
import '../../../widgets/member_preferences_form.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';

class TripPreferencesTab extends StatelessWidget {
  final TripModel trip;
  final VoidCallback? onSwitchToItinerary;

  const TripPreferencesTab({
    super.key,
    required this.trip,
    this.onSwitchToItinerary,
  });

  Future<void> _openEditModal(
    BuildContext context, {
    required TripDetailsProvider details,
    required TripMember? currentMember,
  }) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (sheetCtx) {
        final bottomInset = MediaQuery.of(sheetCtx).viewInsets.bottom;
        return Padding(
          padding: EdgeInsets.only(bottom: bottomInset),
          child: DraggableScrollableSheet(
            expand: false,
            initialChildSize: 0.88,
            minChildSize: 0.55,
            maxChildSize: 0.95,
            builder: (ctx, scrollController) => Column(
              children: [
                const SizedBox(height: 10),
                Container(
                  width: 42,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.subtle.withValues(alpha: 0.45),
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 14, 12, 8),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Edit Your Travel Preferences',
                              style: TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                            Text(
                              'Update your budget, vibes, interests, food & stay.',
                              style: TextStyle(
                                fontSize: 12,
                                color: AppColors.muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.of(sheetCtx).pop(),
                        icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                const Divider(),
                Expanded(
                  child: ListView(
                    controller: scrollController,
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
                    children: [
                      MemberPreferencesForm(
                        initialMember: currentMember,
                        showHeader: false,
                        submitLabel: 'Save Preferences',
                        onCancel: () => Navigator.of(sheetCtx).pop(),
                        onSubmit: (payload) async {
                          final ok = await details.savePreferences(
                            budget: payload.budget,
                            vibe: payload.vibe,
                            interests: payload.interests,
                            foodPreferences: payload.foodPreferences,
                            accommodationPreferences:
                                payload.accommodationPreferences,
                            activityPreferences: payload.activityPreferences,
                          );
                          if (ok) {
                            if (sheetCtx.mounted) Navigator.of(sheetCtx).pop();
                            return null;
                          }
                          return details.actionError.isNotEmpty
                              ? details.actionError
                              : 'Unable to save your preferences.';
                        },
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final userId = context.select<AuthProvider, String?>((auth) => auth.user?.id);
    final isOrganizer = trip.isCreator(userId);
    final currentMember = trip.memberForUser(userId);
    final submittedCount =
        trip.members.where((m) => m.preferencesSubmitted).length;
    final pendingCount = trip.members.length - submittedCount;
    final combinedBudget = trip.totalGroupBudget > 0
        ? trip.totalGroupBudget
        : trip.members
            .where((m) => m.preferencesSubmitted)
            .fold<int>(0, (sum, m) => sum + (m.budget ?? 0));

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
          if (trip.isCompleted) ...[
            const StatusBanner(
              message:
                  'This trip is completed. Individual budgets and travel preferences are locked in read-only mode.',
              tone: BannerTone.info,
            ),
            const SizedBox(height: 12),
          ],

          // Group Preferences Header Card
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Group Preferences',
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          SizedBox(height: 3),
                          Text(
                            'Each budget belongs to that member.',
                            style: TextStyle(
                              fontSize: 12.5,
                              color: AppColors.muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.softBlue,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          const Text(
                            'COMBINED BUDGETS',
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.5,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            AppFormatters.formatCurrency(combinedBudget),
                            style: const TextStyle(
                              fontSize: 15.5,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _CountPill(
                      icon: Icons.check_circle_outline_rounded,
                      label: '$submittedCount submitted',
                      bg: AppColors.successBg,
                      fg: AppColors.success,
                    ),
                    _CountPill(
                      icon: Icons.schedule_rounded,
                      label: '$pendingCount pending',
                      bg: const Color(0xFFFFFBEB),
                      fg: AppColors.amberText,
                    ),
                  ],
                ),
                if (currentMember != null && !trip.isCompleted) ...[
                  const SizedBox(height: 14),
                  WanderlyButton(
                    label: currentMember.preferencesSubmitted
                        ? 'Edit My Preferences'
                        : 'Add My Preferences',
                    iconLeft: Icons.edit_outlined,
                    variant: WanderlyButtonVariant.outline,
                    height: 44,
                    onPressed: details.isMutating
                        ? null
                        : () => _openEditModal(
                              context,
                              details: details,
                              currentMember: currentMember,
                            ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Per-member preference cards
          for (final member in trip.members) ...[
            _MemberPreferenceCard(
              member: member,
              isCurrentUser: currentMember != null &&
                  (member.id == currentMember.id ||
                      member.expenseMemberId == currentMember.expenseMemberId),
              canEdit: !trip.isCompleted &&
                  currentMember != null &&
                  (member.id == currentMember.id ||
                      member.expenseMemberId == currentMember.expenseMemberId),
              onEdit: () => _openEditModal(
                context,
                details: details,
                currentMember: currentMember,
              ),
            ),
            const SizedBox(height: 12),
          ],

          // Notice & Regenerate jump
          WanderlyCard(
            color: AppColors.softBlue,
            border: BorderSide(color: AppColors.primaryBlue.withValues(alpha: 0.22)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.auto_awesome_outlined,
                      size: 18,
                      color: AppColors.primaryBlue,
                    ),
                    SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'The AI itinerary uses preferences submitted by accepted members. Pending invitees are excluded until they join and submit theirs.',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: AppColors.navy,
                          height: 1.4,
                        ),
                      ),
                    ),
                  ],
                ),
                if (isOrganizer &&
                    !trip.isCompleted &&
                    trip.itinerary.isNotEmpty &&
                    onSwitchToItinerary != null) ...[
                  const SizedBox(height: 12),
                  WanderlyButton(
                    label: 'Review & Regenerate Itinerary',
                    iconLeft: Icons.auto_awesome_rounded,
                    height: 42,
                    borderRadius: 12,
                    onPressed: onSwitchToItinerary,
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MemberPreferenceCard extends StatelessWidget {
  final TripMember member;
  final bool isCurrentUser;
  final bool canEdit;
  final VoidCallback onEdit;

  const _MemberPreferenceCard({
    required this.member,
    required this.isCurrentUser,
    required this.canEdit,
    required this.onEdit,
  });

  @override
  Widget build(BuildContext context) {
    return WanderlyCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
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
                    Text(
                      member.name.isNotEmpty ? member.name : 'Traveler',
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    Text(
                      isCurrentUser
                          ? 'Your preferences'
                          : 'Individual preferences',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: member.preferencesSubmitted
                      ? AppColors.successBg
                      : const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      member.preferencesSubmitted
                          ? Icons.check_circle_rounded
                          : Icons.schedule_rounded,
                      size: 12.5,
                      color: member.preferencesSubmitted
                          ? AppColors.success
                          : AppColors.amberText,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      member.preferencesSubmitted ? 'Submitted' : 'Pending',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: member.preferencesSubmitted
                            ? AppColors.success
                            : AppColors.amberText,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (member.preferencesSubmitted) ...[
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Individual budget',
                  style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                ),
                Text(
                  member.budget != null
                      ? AppFormatters.formatCurrency(member.budget!)
                      : 'Not set',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryBlue,
                  ),
                ),
              ],
            ),
            if (member.vibe.trim().isNotEmpty) ...[
              const SizedBox(height: 6),
              RichText(
                text: TextSpan(
                  style: const TextStyle(fontSize: 12.5, color: AppColors.muted),
                  children: [
                    const TextSpan(
                      text: 'Travel style: ',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        color: AppColors.ink,
                      ),
                    ),
                    TextSpan(text: member.vibe),
                  ],
                ),
              ),
            ],
            if (member.interests.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final tag in member.interests) _PrefTag(label: tag),
                ],
              ),
            ],
            if (member.foodPreferences.isNotEmpty) ...[
              const SizedBox(height: 8),
              _LabeledLine(
                label: 'Food',
                value: member.foodPreferences.join(', '),
              ),
            ],
            if (member.accommodationPreferences.isNotEmpty) ...[
              const SizedBox(height: 4),
              _LabeledLine(
                label: 'Stay',
                value: member.accommodationPreferences.join(', '),
              ),
            ],
            if (member.activityPreferences.isNotEmpty) ...[
              const SizedBox(height: 4),
              _LabeledLine(
                label: 'Activities',
                value: member.activityPreferences.join(', '),
              ),
            ],
          ] else ...[
            const SizedBox(height: 10),
            const Text(
              'Waiting for this member to add their own budget and travel preferences.',
              style: TextStyle(fontSize: 12.5, color: AppColors.muted),
            ),
          ],
          if (canEdit) ...[
            const Divider(height: 20, color: AppColors.line),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined, size: 15),
                label: Text(
                  member.preferencesSubmitted
                      ? 'Edit Preferences'
                      : 'Add Preferences',
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _CountPill extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color bg;
  final Color fg;

  const _CountPill({
    required this.icon,
    required this.label,
    required this.bg,
    required this.fg,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13.5, color: fg),
          const SizedBox(width: 5),
          Text(
            label,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}

class _PrefTag extends StatelessWidget {
  final String label;

  const _PrefTag({required this.label});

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
        label,
        style: const TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w600,
          color: AppColors.ink,
        ),
      ),
    );
  }
}

class _LabeledLine extends StatelessWidget {
  final String label;
  final String value;

  const _LabeledLine({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return RichText(
      text: TextSpan(
        style: const TextStyle(fontSize: 12, color: AppColors.muted, height: 1.35),
        children: [
          TextSpan(
            text: '$label: ',
            style: const TextStyle(
              fontWeight: FontWeight.w700,
              color: AppColors.ink,
            ),
          ),
          TextSpan(text: value),
        ],
      ),
    );
  }
}
