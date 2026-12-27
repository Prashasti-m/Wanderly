import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../models/itinerary_model.dart';
import '../../../models/trip_model.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/budget_stat_card.dart';
import '../../../widgets/member_avatar.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_card.dart';

class TripOverviewTab extends StatelessWidget {
  final TripModel trip;
  final List<TripInvitationItemModel> invitations;
  final VoidCallback onOpenItinerary;

  const TripOverviewTab({
    super.key,
    required this.trip,
    required this.invitations,
    required this.onOpenItinerary,
  });

  @override
  Widget build(BuildContext context) {
    final userId = context.select<AuthProvider, String?>((auth) => auth.user?.id);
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
                    const SizedBox(width: 8),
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
                  const Text(
                    'Invited Members',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Email invitations associated with this trip.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                  ),
                  const SizedBox(height: 12),
                  if (invitations.isEmpty)
                    const Text(
                      'No email invitations sent for this trip yet.',
                      style: TextStyle(fontSize: 13, color: AppColors.muted),
                    )
                  else
                    for (var i = 0; i < invitations.length; i++) ...[
                      _InvitationStatusRow(invitation: invitations[i]),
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

class _InvitationStatusRow extends StatelessWidget {
  final TripInvitationItemModel invitation;

  const _InvitationStatusRow({required this.invitation});

  @override
  Widget build(BuildContext context) {
    final normalized = invitation.status.toLowerCase();
    final (Color bg, Color fg) = switch (normalized) {
      'accepted' => (AppColors.successBg, AppColors.success),
      'rejected' || 'declined' => (AppColors.errorBg, AppColors.error),
      _ => (const Color(0xFFFFFBEB), AppColors.amberText),
    };

    return Row(
      children: [
        const Icon(Icons.mail_outline_rounded, size: 17, color: AppColors.primaryBlue),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                invitation.email,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.ink,
                ),
              ),
              if (invitation.deliveryStatus == 'failed')
                Text(
                  invitation.deliveryError.isNotEmpty
                      ? invitation.deliveryError
                      : 'Email delivery failed',
                  style: const TextStyle(fontSize: 11, color: AppColors.error),
                ),
            ],
          ),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            invitation.status,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: fg,
            ),
          ),
        ),
      ],
    );
  }
}
