import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/invitation_model.dart';
import 'wanderly_button.dart';

class InvitationCard extends StatelessWidget {
  final InvitationModel invitation;
  final bool isWorking;
  final VoidCallback onAccept;
  final VoidCallback onDecline;

  const InvitationCard({
    super.key,
    required this.invitation,
    required this.isWorking,
    required this.onAccept,
    required this.onDecline,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.line),
        boxShadow: [
          BoxShadow(
            color: AppColors.navy.withValues(alpha: 0.06),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 112,
            width: double.infinity,
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (invitation.coverImage.isNotEmpty)
                  Image.network(
                    invitation.coverImage,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => Container(
                      decoration: const BoxDecoration(gradient: AppColors.heroGradient),
                    ),
                  )
                else
                  Container(
                    decoration: const BoxDecoration(gradient: AppColors.heroGradient),
                  ),
                Container(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Colors.transparent,
                        AppColors.ink.withValues(alpha: 0.84),
                      ],
                    ),
                  ),
                ),
                Positioned(
                  bottom: 10,
                  left: 14,
                  right: 14,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Invited by ${invitation.invitedBy}',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: AppColors.amberWarm,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        invitation.tripName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.white,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  invitation.destination,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  AppFormatters.formatDateRange(invitation.startDate, invitation.endDate),
                  style: const TextStyle(fontSize: 12, color: AppColors.muted),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.group_outlined, size: 14, color: AppColors.tealConfirmed),
                        const SizedBox(width: 4),
                        Text(
                          '${invitation.membersCount} ${invitation.membersCount == 1 ? 'traveler' : 'travelers'}',
                          style: const TextStyle(fontSize: 12, color: AppColors.ink),
                        ),
                      ],
                    ),
                    const Text(
                      'Pending RSVP',
                      style: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.tealConfirmed,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                const Divider(),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: WanderlyButton(
                        label: 'Decline',
                        variant: WanderlyButtonVariant.outline,
                        height: 40,
                        borderRadius: 11,
                        iconLeft: Icons.close_rounded,
                        onPressed: isWorking ? null : onDecline,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: WanderlyButton(
                        label: 'Accept',
                        loadingLabel: 'Joining...',
                        isLoading: isWorking,
                        variant: WanderlyButtonVariant.primary,
                        height: 40,
                        borderRadius: 11,
                        iconLeft: Icons.check_rounded,
                        onPressed: isWorking ? null : onAccept,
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
  }
}
