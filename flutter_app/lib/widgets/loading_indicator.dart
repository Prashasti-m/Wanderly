import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';

class WanderlyLoadingIndicator extends StatelessWidget {
  final String? label;
  final Color color;

  const WanderlyLoadingIndicator({
    super.key,
    this.label,
    this.color = AppColors.primaryBlue,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 28,
              height: 28,
              child: CircularProgressIndicator(strokeWidth: 2.6, color: color),
            ),
            if (label != null && label!.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text(
                label!,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  color: AppColors.muted,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
