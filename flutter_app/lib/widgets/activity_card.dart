import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/itinerary_model.dart';
import 'wanderly_card.dart';

class ActivityCard extends StatefulWidget {
  final ActivityModel activity;
  final int stopNumber;

  const ActivityCard({
    super.key,
    required this.activity,
    required this.stopNumber,
  });

  @override
  State<ActivityCard> createState() => _ActivityCardState();
}

class _ActivityCardState extends State<ActivityCard> {
  bool _expanded = false;

  (Color bg, Color fg) _slotColors(String slot) {
    switch (slot.trim().toLowerCase()) {
      case 'morning':
        return (const Color(0xFFFEF3C7), const Color(0xFFB45309));
      case 'afternoon':
        return (AppColors.lightBlue, AppColors.primaryBlue);
      case 'evening':
        return (const Color(0xFFE0E7FF), AppColors.navy);
      default:
        return (AppColors.softBlue, AppColors.ink);
    }
  }

  Widget _buildPriceChip(ActivityModel a) {
    if (a.priceStatus == 'unavailable') {
      return _Pill(
        label: 'Price unavailable',
        bg: AppColors.softBlue,
        fg: AppColors.muted,
      );
    }
    if (a.cost <= 0 && a.priceStatus == 'verified') {
      return _Pill(
        label: 'Free entry',
        bg: AppColors.successBg,
        fg: AppColors.success,
      );
    }
    final prefix = a.priceStatus == 'verified' ? '' : '~';
    final suffix = a.priceStatus == 'verified' ? ' (Verified)' : ' (Est.)';
    return _Pill(
      label: '$prefix${AppFormatters.formatCurrency(a.cost)}$suffix',
      bg: a.priceStatus == 'verified' ? AppColors.successBg : AppColors.tealSoft,
      fg: a.priceStatus == 'verified' ? AppColors.success : AppColors.teal,
    );
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.activity;
    final (slotBg, slotFg) = _slotColors(a.slot);
    final hasExtraDetails = a.operatingDays.trim().isNotEmpty ||
        a.priceNote.trim().isNotEmpty ||
        a.travelFrom.trim().isNotEmpty ||
        a.imageAttribution.trim().isNotEmpty ||
        a.coords.length == 2;

    return WanderlyCard(
      padding: EdgeInsets.zero,
      borderRadius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (a.image.trim().isNotEmpty)
            ClipRRect(
              borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
              child: Stack(
                children: [
                  AspectRatio(
                    aspectRatio: 16 / 9,
                    child: Image.network(
                      a.image.trim(),
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => Container(
                        color: AppColors.softBlue,
                        alignment: Alignment.center,
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.photo_camera_outlined,
                              size: 28,
                              color: AppColors.subtle,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Image unavailable',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: AppColors.muted.withValues(alpha: 0.85),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  if (a.imageAttribution.trim().isNotEmpty)
                    Positioned(
                      right: 8,
                      bottom: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.58),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          a.imageAttribution.trim(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 10,
                            color: AppColors.white,
                            fontWeight: FontWeight.w500,
                          ),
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
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppColors.navy,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '#${widget.stopNumber}',
                        style: const TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.white,
                        ),
                      ),
                    ),
                    _Pill(label: a.slot, bg: slotBg, fg: slotFg),
                    if (a.aiRecommended)
                      _Pill(
                        label: 'AI Pick',
                        bg: AppColors.lightBlue,
                        fg: AppColors.authInk,
                        icon: Icons.auto_awesome_rounded,
                      ),
                    _buildPriceChip(a),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  a.title,
                  style: const TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                    height: 1.25,
                  ),
                ),
                if (a.displayLocation.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(top: 1.5),
                        child: Icon(
                          Icons.place_outlined,
                          size: 14,
                          color: AppColors.primaryBlue,
                        ),
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          a.displayLocation,
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.muted,
                            height: 1.35,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 10),
                Wrap(
                  spacing: 12,
                  runSpacing: 6,
                  children: [
                    if (a.displayTimeRange.isNotEmpty)
                      _MetaItem(
                        icon: Icons.schedule_rounded,
                        text: a.displayTimeRange,
                      ),
                    if (a.displayDuration.isNotEmpty)
                      _MetaItem(
                        icon: Icons.hourglass_bottom_rounded,
                        text: a.displayDuration,
                      ),
                    _MetaItem(
                      icon: Icons.door_front_door_outlined,
                      text: a.displayOpeningHours,
                      muted: a.openingHours.trim().isEmpty,
                    ),
                    if (a.travelDistanceKm > 0 || a.travelTimeMinutes > 0)
                      _MetaItem(
                        icon: Icons.directions_car_outlined,
                        text: [
                          if (a.travelDistanceKm > 0)
                            '${a.travelDistanceKm.toStringAsFixed(1)} km',
                          if (a.travelTimeMinutes > 0) '${a.travelTimeMinutes} min',
                        ].join(' • '),
                      ),
                  ],
                ),
                if (a.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(
                    a.description.trim(),
                    maxLines: _expanded ? 12 : 3,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.ink,
                      height: 1.45,
                    ),
                  ),
                ],
                if (hasExtraDetails) ...[
                  const SizedBox(height: 8),
                  InkWell(
                    borderRadius: BorderRadius.circular(8),
                    onTap: () => setState(() => _expanded = !_expanded),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Flexible(
                            child: Text(
                              _expanded ? 'Hide details' : 'View schedule & source details',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryBlue,
                              ),
                            ),
                          ),
                          const SizedBox(width: 4),
                          Icon(
                            _expanded
                                ? Icons.keyboard_arrow_up_rounded
                                : Icons.keyboard_arrow_down_rounded,
                            size: 16,
                            color: AppColors.primaryBlue,
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
                if (_expanded && hasExtraDetails) ...[
                  const Divider(height: 16, color: AppColors.line),
                  if (a.travelFrom.trim().isNotEmpty)
                    _DetailRow(
                      label: 'From previous stop',
                      value: '${a.travelFrom}${a.travelEstimateSource == 'osrm' ? ' (OSRM road estimate)' : ''}',
                    ),
                  if (a.operatingDays.trim().isNotEmpty)
                    _DetailRow(label: 'Operating days', value: a.operatingDays),
                  if (a.priceNote.trim().isNotEmpty)
                    _DetailRow(label: 'Pricing note', value: a.priceNote),
                  if (a.coords.length == 2)
                    _DetailRow(
                      label: 'Coordinates',
                      value: '${a.coords[0].toStringAsFixed(4)}, ${a.coords[1].toStringAsFixed(4)}',
                    ),
                  if (a.imageLicense.trim().isNotEmpty)
                    _DetailRow(label: 'Photo license', value: a.imageLicense),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  final String label;
  final Color bg;
  final Color fg;
  final IconData? icon;

  const _Pill({
    required this.label,
    required this.bg,
    required this.fg,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 11.5, color: fg),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}

class _MetaItem extends StatelessWidget {
  final IconData icon;
  final String text;
  final bool muted;

  const _MetaItem({
    required this.icon,
    required this.text,
    this.muted = false,
  });

  @override
  Widget build(BuildContext context) {
    final color = muted ? AppColors.subtle : AppColors.muted;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 13.5, color: color),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            text,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: color,
            ),
          ),
        ),
      ],
    );
  }
}

class _DetailRow extends StatelessWidget {
  final String label;
  final String value;

  const _DetailRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: AppColors.muted,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 11.5,
                color: AppColors.ink,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
