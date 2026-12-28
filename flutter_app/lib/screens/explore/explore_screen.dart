import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../data/popular_destinations.dart';
import '../../widgets/destination_card.dart';
import '../../widgets/empty_state_view.dart';
import '../dashboard/create_trip_sheet.dart';

/// Mobile port of `frontend/src/pages/ExplorePage.jsx`.
/// Reuses the exact `POPULAR_DESTINATIONS` dataset and vibe filters from `mockData.js`.
class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  final _searchCtrl = TextEditingController();
  String _selectedVibe = 'All';

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  List<PopularDestination> get _filtered {
    final q = _searchCtrl.text.trim().toLowerCase();
    return kPopularDestinations.where((dest) {
      final matchesQuery = q.isEmpty ||
          dest.name.toLowerCase().contains(q) ||
          dest.country.toLowerCase().contains(q) ||
          dest.description.toLowerCase().contains(q);
      final matchesVibe = _selectedVibe == 'All' || dest.vibe == _selectedVibe;
      return matchesQuery && matchesVibe;
    }).toList();
  }

  Future<void> _selectDestination(PopularDestination dest) async {
    final created = await CreateTripSheet.show(
      context,
      initialDestination: dest.fullDestination,
    );
    if (created != null && mounted) {
      context.push('/trips/${created.id}');
    }
  }

  void _resetFilters() {
    setState(() {
      _searchCtrl.clear();
      _selectedVibe = 'All';
    });
  }

  @override
  Widget build(BuildContext context) {
    final results = _filtered;
    final vibeFilters = kExploreVibeFilters;

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: const Text(
          'Explore Destinations',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
        ),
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
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
        children: [
          // Header Banner
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFFDCEEFF), Color(0xFFF5F9FE)],
              ),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFDCE7F2)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFDCEEFF),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Text(
                    'EXPLORE DESTINATIONS',
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.7,
                      color: AppColors.primaryBlue,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Curated group-friendly escapes',
                  style: TextStyle(
                    fontSize: 21,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Pick a destination to pre-fill your group trip with estimated budgets and top highlights.',
                  style: TextStyle(
                    fontSize: 12.5,
                    color: AppColors.muted,
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _searchCtrl,
                  onChanged: (_) => setState(() {}),
                  decoration: InputDecoration(
                    hintText: 'Search city, country, or experience...',
                    prefixIcon: const Icon(Icons.search_rounded),
                    suffixIcon: _searchCtrl.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.close_rounded, size: 18),
                            onPressed: () {
                              _searchCtrl.clear();
                              setState(() {});
                            },
                          )
                        : null,
                    filled: true,
                    fillColor: AppColors.white,
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: Color(0xFFDCE7F2)),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: Color(0xFFDCE7F2)),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final vibe in vibeFilters) ...[
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(
                              vibe,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: _selectedVibe == vibe
                                    ? AppColors.white
                                    : AppColors.muted,
                              ),
                            ),
                            selected: _selectedVibe == vibe,
                            selectedColor: AppColors.primaryBlue,
                            backgroundColor: AppColors.white,
                            showCheckmark: false,
                            side: BorderSide(
                              color: _selectedVibe == vibe
                                  ? AppColors.primaryBlue
                                  : const Color(0xFFDCE7F2),
                            ),
                            onSelected: (_) => setState(() => _selectedVibe = vibe),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),

          if (results.isEmpty)
            EmptyStateView(
              icon: Icons.explore_outlined,
              title: 'No matching destinations',
              description:
                  'Try clearing your search or choosing another travel vibe.',
              actionLabel: 'Reset Filters',
              onAction: _resetFilters,
            )
          else ...[
            Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'THE FULL COLLECTION',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.9,
                          color: AppColors.primaryBlue,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Explore every destination',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                    ],
                  ),
                ),
                Text(
                  '${results.length} ${results.length == 1 ? 'place' : 'places'}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.muted,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            for (final dest in results) ...[
              DestinationCard(
                destination: dest,
                onSelect: () => _selectDestination(dest),
              ),
              const SizedBox(height: 14),
            ],
          ],
        ],
      ),
    );
  }
}
