import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';

enum BannerTone { info, success, warning, error }

class StatusBanner extends StatelessWidget {
  final String message;
  final BannerTone tone;
  final VoidCallback? onDismiss;
  final String? actionLabel;
  final VoidCallback? onAction;

  const StatusBanner({
    super.key,
    required this.message,
    this.tone = BannerTone.info,
    this.onDismiss,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color border, Color fg, IconData icon) = switch (tone) {
      BannerTone.error => (AppColors.errorBg, AppColors.error.withValues(alpha: 0.35), const Color(0xFFB91C1C), Icons.error_outline_rounded),
      BannerTone.success => (AppColors.successBg, AppColors.success.withValues(alpha: 0.35), const Color(0xFF047857), Icons.check_circle_outline_rounded),
      BannerTone.warning => (const Color(0xFFFFFBEB), AppColors.warning.withValues(alpha: 0.45), const Color(0xFF92400E), Icons.info_outline_rounded),
      BannerTone.info => (AppColors.softBlue, AppColors.primaryBlue.withValues(alpha: 0.3), AppColors.navy, Icons.mark_email_unread_outlined),
    };

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: fg),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  message,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w500,
                    color: fg,
                    height: 1.35,
                  ),
                ),
                if (actionLabel != null && onAction != null) ...[
                  const SizedBox(height: 6),
                  GestureDetector(
                    onTap: onAction,
                    child: Text(
                      actionLabel!,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: fg,
                        decoration: TextDecoration.underline,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (onDismiss != null)
            InkWell(
              onTap: onDismiss,
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.all(2),
                child: Icon(Icons.close_rounded, size: 16, color: fg),
              ),
            ),
        ],
      ),
    );
  }
}
