import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import 'wanderly_card.dart';

enum BudgetCardTone { teal, sky, amber, navy }

class BudgetStatCard extends StatelessWidget {
  final String label;
  final String value;
  final String subtext;
  final IconData icon;
  final BudgetCardTone tone;

  const BudgetStatCard({
    super.key,
    required this.label,
    required this.value,
    required this.subtext,
    required this.icon,
    this.tone = BudgetCardTone.teal,
  });

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color fg) = switch (tone) {
      BudgetCardTone.teal => (AppColors.teal.withValues(alpha: 0.12), AppColors.teal),
      BudgetCardTone.sky => (AppColors.lightBlue, AppColors.primaryBlue),
      BudgetCardTone.amber => (AppColors.warning.withValues(alpha: 0.14), AppColors.amberText),
      BudgetCardTone.navy => (AppColors.navy.withValues(alpha: 0.10), AppColors.navy),
    };

    return WanderlyCard(
      padding: const EdgeInsets.all(14),
      borderRadius: 18,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  label.toUpperCase(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                    color: AppColors.muted,
                  ),
                ),
                const SizedBox(height: 6),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(
                    value,
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                      color: AppColors.ink,
                    ),
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  subtext,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppColors.muted,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(11),
            ),
            child: Icon(icon, size: 18, color: fg),
          ),
        ],
      ),
    );
  }
}
