import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../providers/auth_provider.dart';
import '../../providers/trip_details_provider.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/member_preferences_form.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_card.dart';

/// Post-invite onboarding screen matching `/trips/:tripId/preferences` on web.
class TripPreferencesScreen extends StatefulWidget {
  final String tripId;

  const TripPreferencesScreen({super.key, required this.tripId});

  @override
  State<TripPreferencesScreen> createState() => _TripPreferencesScreenState();
}

class _TripPreferencesScreenState extends State<TripPreferencesScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        context.read<TripDetailsProvider>().loadTrip(widget.tripId);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final userId = context.select<AuthProvider, String?>((auth) => auth.user?.id);
    final trip = details.trip;
    final currentMember = trip?.memberForUser(userId);

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () {
            if (context.canPop()) {
              context.pop();
            } else {
              context.go('/dashboard');
            }
          },
        ),
        title: const Text('Your Trip Preferences'),
      ),
      body: details.isLoading && trip == null
          ? const Center(
              child: WanderlyLoadingIndicator(label: 'Loading trip...'),
            )
          : (trip == null || currentMember == null)
              ? Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      StatusBanner(
                        message: details.errorMessage.isNotEmpty
                            ? details.errorMessage
                            : 'You are not a member of this trip.',
                        tone: BannerTone.error,
                      ),
                      const SizedBox(height: 16),
                      WanderlyButton(
                        label: 'Back to Dashboard',
                        variant: WanderlyButtonVariant.outline,
                        onPressed: () => context.go('/dashboard'),
                      ),
                    ],
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                  children: [
                    Container(
                      padding: const EdgeInsets.all(20),
                      decoration: BoxDecoration(
                        gradient: AppColors.heroGradient,
                        borderRadius: BorderRadius.circular(22),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            trip.name,
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: AppColors.lightBlue,
                            ),
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            "Let's understand how you like to travel",
                            style: TextStyle(
                              fontSize: 21,
                              fontWeight: FontWeight.w800,
                              color: AppColors.white,
                              height: 1.2,
                            ),
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            "Your preferences help Wanderly build an itinerary that fits everyone's budget and interests.",
                            style: TextStyle(
                              fontSize: 13,
                              color: Colors.white70,
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 12,
                            runSpacing: 6,
                            children: [
                              _BannerMeta(
                                icon: Icons.place_outlined,
                                label: trip.destination,
                              ),
                              _BannerMeta(
                                icon: Icons.calendar_today_outlined,
                                label: AppFormatters.formatDateRange(
                                  trip.startDate,
                                  trip.endDate,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    WanderlyCard(
                      padding: const EdgeInsets.all(18),
                      child: MemberPreferencesForm(
                        initialMember: currentMember,
                        title: 'Your Individual Preferences',
                        description:
                            'Set your own budget, travel vibe, and interests. You can update them later.',
                        submitLabel: 'Save Preferences & Open Trip',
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
                            if (context.mounted) {
                              context.go('/trips/${trip.id}');
                            }
                            return null;
                          }
                          return details.actionError.isNotEmpty
                              ? details.actionError
                              : 'Unable to save your preferences.';
                        },
                      ),
                    ),
                  ],
                ),
    );
  }
}

class _BannerMeta extends StatelessWidget {
  final IconData icon;
  final String label;

  const _BannerMeta({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 14, color: AppColors.lightBlue),
        const SizedBox(width: 5),
        Text(
          label,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: AppColors.white,
          ),
        ),
      ],
    );
  }
}
