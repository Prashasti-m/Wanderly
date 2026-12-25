import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/trip_model.dart';
import 'member_avatar.dart';

class TripCard extends StatelessWidget {
  final TripModel trip;
  final VoidCallback onTap;

  const TripCard({
    super.key,
    required this.trip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final statusBadge = trip.isGenerating
        ? 'Generating itinerary…'
        : trip.generationFailed
            ? 'Generation failed'
            : trip.status;

    final (Color pillBg, Color pillText, Color pillBorder) = switch (trip.status) {
      'Draft' => (const Color(0xFFF1F5F9), AppColors.muted, const Color(0xFFE2E8F0)),
      'Confirmed' => (AppColors.tealSoft, AppColors.tealConfirmed, AppColors.tealConfirmed.withValues(alpha: 0.3)),
      'Completed' => (AppColors.successBg, AppColors.success, AppColors.success.withValues(alpha: 0.3)),
      _ => (AppColors.amberWarm.withValues(alpha: 0.2), const Color(0xFFC96B16), AppColors.amberWarm.withValues(alpha: 0.35)),
    };

    final durationDays = AppFormatters.getTripDurationDays(trip.startDate, trip.endDate);

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.line),
        boxShadow: [
          BoxShadow(
            color: AppColors.navy.withValues(alpha: 0.06),
            blurRadius: 20,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Cover Image + Overlay
              SizedBox(
                height: 146,
                width: double.infinity,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (trip.coverImage.isNotEmpty)
                      Image.network(
                        trip.coverImage,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => _FallbackBanner(label: trip.destination),
                      )
                    else
                      _FallbackBanner(label: trip.destination),
                    Container(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            AppColors.navy.withValues(alpha: 0.08),
                            AppColors.navy.withValues(alpha: 0.85),
                          ],
                        ),
                      ),
                    ),
                    Positioned(
                      top: 12,
                      left: 12,
                      right: 12,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.white.withValues(alpha: 0.94),
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: pillBorder),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (trip.isCompleted) ...[
                                  Icon(Icons.check_circle_outline, size: 13, color: pillText),
                                  const SizedBox(width: 4),
                                ] else
                                  Container(
                                    width: 6,
                                    height: 6,
                                    margin: const EdgeInsets.only(right: 5),
                                    decoration: BoxDecoration(
                                      color: pillBg == pillBorder ? pillText : pillText,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                Text(
                                  statusBadge,
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: pillText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.navy.withValues(alpha: 0.72),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              trip.isCompleted
                                  ? '$durationDays ${durationDays == 1 ? 'day' : 'days'}'
                                  : '${trip.submittedPreferencesCount}/${trip.memberCount} prefs',
                              style: const TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.white,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Positioned(
                      bottom: 12,
                      left: 14,
                      right: 14,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            trip.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.white,
                              letterSpacing: -0.2,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Row(
                            children: [
                              Icon(
                                Icons.location_on_outlined,
                                size: 14,
                                color: trip.isCompleted
                                    ? AppColors.amberWarm
                                    : AppColors.skyBlue,
                              ),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  trip.destination,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AppColors.white.withValues(alpha: 0.92),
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
              ),

              // Body Details
              Padding(
                padding: const EdgeInsets.all(15),
                child: Column(
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.calendar_today_outlined, size: 14, color: AppColors.primaryBlue),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            AppFormatters.formatDateRange(trip.startDate, trip.endDate),
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.muted,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                        Text(
                          '$durationDays ${durationDays == 1 ? 'day' : 'days'}',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.subtle,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Icon(
                          trip.isCompleted ? Icons.receipt_long_outlined : Icons.account_balance_wallet_outlined,
                          size: 14,
                          color: trip.isCompleted ? AppColors.amberAccent : AppColors.teal,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            trip.isCompleted
                                ? '${AppFormatters.formatCurrency(trip.totalExpenses)} total spent'
                                : '${AppFormatters.formatCurrency(trip.totalGroupBudget > 0 ? trip.totalGroupBudget : trip.budgetPerPerson)} ${trip.totalGroupBudget > 0 ? 'group budget' : 'per person'}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.ink,
                            ),
                          ),
                        ),
                        const Icon(Icons.group_outlined, size: 14, color: AppColors.subtle),
                        const SizedBox(width: 4),
                        Text(
                          '${trip.memberCount} ${trip.memberCount == 1 ? 'member' : 'members'}',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const Divider(),
                    const SizedBox(height: 10),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        MemberAvatarGroup(members: trip.members),
                        const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'View details',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryBlue,
                              ),
                            ),
                            SizedBox(width: 4),
                            Icon(
                              Icons.arrow_forward_rounded,
                              size: 14,
                              color: AppColors.primaryBlue,
                            ),
                          ],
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
    );
  }
}

class _FallbackBanner extends StatelessWidget {
  final String label;

  const _FallbackBanner({required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(gradient: AppColors.heroGradient),
      alignment: Alignment.center,
      child: Icon(
        Icons.landscape_outlined,
        size: 40,
        color: AppColors.white.withValues(alpha: 0.4),
      ),
    );
  }
}
