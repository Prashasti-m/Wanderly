import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../models/trip_model.dart';
import '../../../models/voting_place_model.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/empty_state_view.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';

class TripVotingTab extends StatefulWidget {
  final TripModel trip;

  const TripVotingTab({super.key, required this.trip});

  @override
  State<TripVotingTab> createState() => _TripVotingTabState();
}

class _TripVotingTabState extends State<TripVotingTab> {
  bool _sortByTop = true;

  Future<void> _openSuggestSheet(
    BuildContext context,
    TripDetailsProvider details,
  ) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (_) => _SuggestPlaceSheet(details: details),
    );
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final trip = widget.trip;
    final places = List<VotingPlaceModel>.from(trip.votingPlaces);
    if (_sortByTop) {
      places.sort((a, b) => b.netScore.compareTo(a.netScore));
    }
    final topWinner = places.isNotEmpty ? places.first : null;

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

          // Header card
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Collaborative Place Voting',
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                const Text(
                  "Vote on recommended stops so everyone's voice shapes the final itinerary.",
                  style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                ),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    WanderlyButton(
                      label: _sortByTop ? 'Sorted: Top Voted' : 'Sorted: Default',
                      iconLeft: Icons.sort_rounded,
                      variant: _sortByTop
                          ? WanderlyButtonVariant.secondary
                          : WanderlyButtonVariant.outline,
                      fullWidth: false,
                      height: 40,
                      borderRadius: 12,
                      onPressed: () => setState(() => _sortByTop = !_sortByTop),
                    ),
                    if (!trip.isCompleted)
                      WanderlyButton(
                        label: 'Suggest a Place',
                        iconLeft: Icons.add_rounded,
                        fullWidth: false,
                        height: 40,
                        borderRadius: 12,
                        onPressed: details.isMutating
                            ? null
                            : () => _openSuggestSheet(context, details),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Group Favorite Banner
          if (topWinner != null && topWinner.likes > 0) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFFF3F8EC),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: AppColors.skyBlue.withValues(alpha: 0.45),
                ),
              ),
              child: Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.skyBlue,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.emoji_events_rounded,
                      size: 21,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'GROUP FAVORITE RIGHT NOW',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.6,
                            color: AppColors.navy,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          topWinner.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.ink,
                          ),
                        ),
                        Text(
                          '${topWinner.likes} likes · ${topWinner.dislikes} dislikes · Est. ${AppFormatters.formatCurrency(topWinner.estimatedCost)} / person',
                          style: const TextStyle(
                            fontSize: 11.5,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
          ],

          if (places.isEmpty)
            EmptyStateView(
              icon: Icons.thumb_up_alt_outlined,
              title: 'No places suggested yet',
              description: trip.isCompleted
                  ? 'No voting suggestions were recorded for this completed trip.'
                  : 'Suggest restaurants, landmarks, or day tours for your friends to vote on.',
              actionLabel: trip.isCompleted ? null : 'Suggest First Place',
              onAction: trip.isCompleted
                  ? null
                  : () => _openSuggestSheet(context, details),
            )
          else
            for (final place in places) ...[
              _VotingPlaceCard(
                place: place,
                readOnly: trip.isCompleted,
                isWorking: details.isVotingOnPlace(place.id),
                onVote: (vote) {
                  // Tapping active vote toggles it off (sends null).
                  final nextVote = place.userVote == vote ? null : vote;
                  details.voteOnPlace(placeId: place.id, vote: nextVote);
                },
              ),
              const SizedBox(height: 14),
            ],
        ],
      ),
    );
  }
}

class _VotingPlaceCard extends StatelessWidget {
  final VotingPlaceModel place;
  final bool readOnly;
  final bool isWorking;
  final ValueChanged<String> onVote;

  const _VotingPlaceCard({
    required this.place,
    required this.readOnly,
    required this.isWorking,
    required this.onVote,
  });

  @override
  Widget build(BuildContext context) {
    final liked = place.userVote == 'like';
    final disliked = place.userVote == 'dislike';

    return WanderlyCard(
      padding: EdgeInsets.zero,
      borderRadius: 20,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
            child: Stack(
              children: [
                SizedBox(
                  height: 148,
                  width: double.infinity,
                  child: place.image.trim().isNotEmpty
                      ? Image.network(
                          place.image.trim(),
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const _ImageFallback(),
                        )
                      : const _ImageFallback(),
                ),
                Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Colors.transparent,
                          AppColors.ink.withValues(alpha: 0.78),
                        ],
                      ),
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
                      Flexible(
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.white.withValues(alpha: 0.92),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            place.category,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.ink.withValues(alpha: 0.8),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          '${AppFormatters.formatCurrency(place.estimatedCost)} / person',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.white,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Positioned(
                  left: 14,
                  right: 14,
                  bottom: 12,
                  child: Text(
                    place.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      color: AppColors.white,
                    ),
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
                  place.description,
                  style: const TextStyle(
                    fontSize: 13.5,
                    color: AppColors.muted,
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Group Approval: ${place.approvalPercent}%',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '${place.totalVotes} total ${place.totalVotes == 1 ? 'vote' : 'votes'}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.subtle,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(
                    value: place.totalVotes > 0
                        ? (place.likes / place.totalVotes).clamp(0.0, 1.0)
                        : 0,
                    minHeight: 8,
                    backgroundColor: AppColors.softBlue,
                    valueColor: const AlwaysStoppedAnimation<Color>(
                      AppColors.primaryBlue,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: _VoteButton(
                        icon: Icons.thumb_up_rounded,
                        label: 'Yes (${place.likes})',
                        active: liked,
                        activeColor: AppColors.primaryBlue,
                        disabled: readOnly || isWorking,
                        onTap: () => onVote('like'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _VoteButton(
                        icon: Icons.thumb_down_rounded,
                        label: 'Pass (${place.dislikes})',
                        active: disliked,
                        activeColor: AppColors.error,
                        disabled: readOnly || isWorking,
                        onTap: () => onVote('dislike'),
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

class _VoteButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool active;
  final Color activeColor;
  final bool disabled;
  final VoidCallback onTap;

  const _VoteButton({
    required this.icon,
    required this.label,
    required this.active,
    required this.activeColor,
    required this.disabled,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active ? activeColor : AppColors.surface,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: disabled ? null : onTap,
        child: Container(
          height: 42,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: active ? activeColor : AppColors.line,
            ),
          ),
          alignment: Alignment.center,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 16,
                color: active
                    ? AppColors.white
                    : (disabled ? AppColors.subtle : AppColors.ink),
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: active
                      ? AppColors.white
                      : (disabled ? AppColors.subtle : AppColors.ink),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ImageFallback extends StatelessWidget {
  const _ImageFallback();

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(gradient: AppColors.heroGradient),
      alignment: Alignment.center,
      child: Icon(
        Icons.place_outlined,
        size: 38,
        color: AppColors.white.withValues(alpha: 0.45),
      ),
    );
  }
}

class _SuggestPlaceSheet extends StatefulWidget {
  final TripDetailsProvider details;

  const _SuggestPlaceSheet({required this.details});

  @override
  State<_SuggestPlaceSheet> createState() => _SuggestPlaceSheetState();
}

class _SuggestPlaceSheetState extends State<_SuggestPlaceSheet> {
  final _nameController = TextEditingController();
  final _costController = TextEditingController(text: '3500');
  final _descController = TextEditingController();
  String _category = VotingPlaceModel.categories.first;
  String? _error;
  bool _submitting = false;

  @override
  void dispose() {
    _nameController.dispose();
    _costController.dispose();
    _descController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;
    final name = _nameController.text.trim();
    final desc = _descController.text.trim();
    final cost = int.tryParse(_costController.text.replaceAll(',', '').trim());

    if (name.isEmpty || name.length > 160) {
      setState(() => _error = 'Please enter a valid place name.');
      return;
    }
    if (desc.isEmpty || desc.length > 500) {
      setState(() => _error = 'Please enter a short description.');
      return;
    }
    if (cost == null || cost < 0 || cost > 1000000) {
      setState(
        () => _error = 'Enter an estimated cost as a whole-rupee amount (₹0–₹10,00,000).',
      );
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    final ok = await widget.details.addVotingPlace(
      name: name,
      category: _category,
      description: desc,
      estimatedCost: cost,
    );

    if (!mounted) return;
    if (ok) {
      Navigator.of(context).pop();
    } else {
      setState(() {
        _submitting = false;
        _error = widget.details.actionError.isNotEmpty
            ? widget.details.actionError
            : 'Unable to add this suggestion.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.subtle.withValues(alpha: 0.45),
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
            const SizedBox(height: 14),
            const Text(
              'Suggest a Place to Vote On',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 2),
            const Text(
              'Your friends can upvote or pass on this recommendation.',
              style: TextStyle(fontSize: 12.5, color: AppColors.muted),
            ),
            const SizedBox(height: 14),
            if (_error != null) ...[
              StatusBanner(
                message: _error!,
                tone: BannerTone.error,
                onDismiss: () => setState(() => _error = null),
              ),
              const SizedBox(height: 12),
            ],
            const Text(
              'Place Name',
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _nameController,
              enabled: !_submitting,
              maxLength: 160,
              decoration: const InputDecoration(
                hintText: 'e.g. Sunset Cliffside Rooftop Bar',
                counterText: '',
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Category',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink,
                        ),
                      ),
                      const SizedBox(height: 6),
                      DropdownButtonFormField<String>(
                        initialValue: _category,
                        isExpanded: true,
                        decoration: const InputDecoration(),
                        items: VotingPlaceModel.categories
                            .map(
                              (c) => DropdownMenuItem<String>(
                                value: c,
                                child: Text(c, overflow: TextOverflow.ellipsis),
                              ),
                            )
                            .toList(),
                        onChanged: _submitting
                            ? null
                            : (val) {
                                if (val != null) setState(() => _category = val);
                              },
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Est. Cost (₹)',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _costController,
                        enabled: !_submitting,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          prefixIcon: Icon(
                            Icons.currency_rupee_rounded,
                            size: 18,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            const Text(
              'Short Description',
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _descController,
              enabled: !_submitting,
              maxLines: 3,
              maxLength: 500,
              decoration: const InputDecoration(
                hintText: 'Why should the group check this out?',
                counterText: '',
              ),
            ),
            const SizedBox(height: 18),
            Row(
              children: [
                Expanded(
                  child: WanderlyButton(
                    label: 'Cancel',
                    variant: WanderlyButtonVariant.outline,
                    height: 46,
                    onPressed:
                        _submitting ? null : () => Navigator.of(context).pop(),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: WanderlyButton(
                    label: 'Add Suggestion',
                    loadingLabel: 'Saving...',
                    isLoading: _submitting,
                    height: 46,
                    onPressed: _submit,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
