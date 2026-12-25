import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../models/trip_model.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/member_avatar.dart';
import '../../widgets/wanderly_card.dart';

class TripOverviewSheet extends StatefulWidget {
  final TripModel initialTrip;

  const TripOverviewSheet({super.key, required this.initialTrip});

  static Future<void> show(BuildContext context, TripModel trip) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (_) => TripOverviewSheet(initialTrip: trip),
    );
  }

  @override
  State<TripOverviewSheet> createState() => _TripOverviewSheetState();
}

class _TripOverviewSheetState extends State<TripOverviewSheet> {
  late TripModel _trip;
  bool _refreshing = false;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _trip = widget.initialTrip;
    _refreshFromBackend();
  }

  Future<void> _refreshFromBackend() async {
    setState(() {
      _refreshing = true;
      _error = '';
    });
    try {
      final fresh = await context.read<DashboardProvider>().fetchTripDetails(_trip.id);
      if (mounted) {
        setState(() => _trip = fresh);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _error = e.toString());
      }
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final days = AppFormatters.getTripDurationDays(_trip.startDate, _trip.endDate);

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.78,
      minChildSize: 0.5,
      maxChildSize: 0.94,
      builder: (context, scrollController) => Column(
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
          Expanded(
            child: ListView(
              controller: scrollController,
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.lightBlue,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              '${_trip.status} · $days ${days == 1 ? 'day' : 'days'}',
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: AppColors.navy,
                              ),
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            _trip.name,
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                              letterSpacing: -0.4,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              const Icon(Icons.location_on_outlined, size: 15, color: AppColors.primaryBlue),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  _trip.startingLocation.isNotEmpty
                                      ? '${_trip.startingLocation} → ${_trip.destination}'
                                      : _trip.destination,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    color: AppColors.muted,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: _refreshing ? null : _refreshFromBackend,
                      tooltip: 'Refresh trip details',
                      icon: _refreshing
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.refresh_rounded, color: AppColors.navy),
                    ),
                  ],
                ),
                if (_error.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(
                    _error,
                    style: const TextStyle(fontSize: 12, color: AppColors.error),
                  ),
                ],
                const SizedBox(height: 16),

                // Key Metrics Row
                Row(
                  children: [
                    Expanded(
                      child: _MetricTile(
                        label: 'Dates',
                        value: AppFormatters.formatDateRange(_trip.startDate, _trip.endDate),
                        icon: Icons.calendar_today_outlined,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _MetricTile(
                        label: 'Group Budget',
                        value: AppFormatters.formatCurrency(
                          _trip.totalGroupBudget > 0
                              ? _trip.totalGroupBudget
                              : _trip.budgetPerPerson,
                        ),
                        icon: Icons.account_balance_wallet_outlined,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: _MetricTile(
                        label: 'AI Itinerary',
                        value: _trip.itineraryDaysCount > 0
                            ? '${_trip.itineraryDaysCount} day plan ready'
                            : _trip.isGenerating
                                ? 'Generating...'
                                : 'Not generated',
                        icon: Icons.auto_awesome_outlined,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _MetricTile(
                        label: 'Expenses',
                        value: _trip.expensesCount > 0
                            ? '${AppFormatters.formatCurrency(_trip.totalExpenses)} (${_trip.expensesCount})'
                            : 'No expenses yet',
                        icon: Icons.receipt_long_outlined,
                      ),
                    ),
                  ],
                ),

                if (_trip.description.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  WanderlyCard(
                    padding: const EdgeInsets.all(14),
                    borderRadius: 16,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Trip Notes',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _trip.description,
                          style: const TextStyle(fontSize: 13.5, color: AppColors.ink),
                        ),
                      ],
                    ),
                  ),
                ],

                if (_trip.interests.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  const Text(
                    'Travel Vibe & Interests',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (_trip.vibe.isNotEmpty)
                        _TagChip(label: _trip.vibe, highlighted: true),
                      for (final item in _trip.interests) _TagChip(label: item),
                    ],
                  ),
                ],

                const SizedBox(height: 18),
                Text(
                  'Group Members (${_trip.members.length})',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 10),
                if (_trip.members.isEmpty && _refreshing)
                  const WanderlyLoadingIndicator()
                else
                  WanderlyCard(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    borderRadius: 18,
                    child: Column(
                      children: [
                        for (var i = 0; i < _trip.members.length; i++) ...[
                          if (i > 0) const Divider(),
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 10),
                            child: Row(
                              children: [
                                MemberAvatar(
                                  name: _trip.members[i].name,
                                  hexColor: _trip.members[i].avatarColor,
                                  radius: 17,
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        _trip.members[i].name,
                                        style: const TextStyle(
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.ink,
                                        ),
                                      ),
                                      Text(
                                        _trip.members[i].role,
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
                                    color: _trip.members[i].preferencesSubmitted
                                        ? AppColors.successBg
                                        : AppColors.surface,
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(
                                      color: _trip.members[i].preferencesSubmitted
                                          ? AppColors.success.withValues(alpha: 0.3)
                                          : AppColors.line,
                                    ),
                                  ),
                                  child: Text(
                                    _trip.members[i].preferencesSubmitted
                                        ? (_trip.members[i].budget != null
                                            ? AppFormatters.formatCurrency(_trip.members[i].budget!)
                                            : 'Submitted')
                                        : 'Pending prefs',
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: _trip.members[i].preferencesSubmitted
                                          ? AppColors.success
                                          : AppColors.muted,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;

  const _MetricTile({
    required this.label,
    required this.value,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return WanderlyCard(
      padding: const EdgeInsets.all(12),
      borderRadius: 16,
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: AppColors.softBlue,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 17, color: AppColors.primaryBlue),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w600, color: AppColors.muted),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.ink),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TagChip extends StatelessWidget {
  final String label;
  final bool highlighted;

  const _TagChip({required this.label, this.highlighted = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
      decoration: BoxDecoration(
        color: highlighted ? AppColors.primaryBlue : AppColors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: highlighted ? AppColors.primaryBlue : AppColors.line,
        ),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: highlighted ? AppColors.white : AppColors.ink,
        ),
      ),
    );
  }
}
