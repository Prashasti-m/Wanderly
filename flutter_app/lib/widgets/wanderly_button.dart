import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';

enum WanderlyButtonVariant { primary, secondary, accent, outline, ghost, danger }

class WanderlyButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final WanderlyButtonVariant variant;
  final bool isLoading;
  final String? loadingLabel;
  final IconData? iconLeft;
  final IconData? iconRight;
  final bool fullWidth;
  final double height;
  final double borderRadius;

  const WanderlyButton({
    super.key,
    required this.label,
    this.onPressed,
    this.variant = WanderlyButtonVariant.primary,
    this.isLoading = false,
    this.loadingLabel,
    this.iconLeft,
    this.iconRight,
    this.fullWidth = true,
    this.height = 50,
    this.borderRadius = 14,
  });

  @override
  Widget build(BuildContext context) {
    final disabled = onPressed == null || isLoading;

    final Color bg;
    final Color fg;
    BorderSide? border;

    switch (variant) {
      case WanderlyButtonVariant.primary:
        bg = AppColors.primaryBlue;
        fg = AppColors.white;
      case WanderlyButtonVariant.secondary:
        bg = AppColors.lightBlue;
        fg = AppColors.navy;
        border = BorderSide(color: AppColors.skyBlue.withValues(alpha: 0.45));
      case WanderlyButtonVariant.accent:
        bg = AppColors.teal;
        fg = AppColors.white;
      case WanderlyButtonVariant.outline:
        bg = AppColors.white;
        fg = AppColors.navy;
        border = const BorderSide(color: AppColors.line);
      case WanderlyButtonVariant.ghost:
        bg = Colors.transparent;
        fg = AppColors.muted;
      case WanderlyButtonVariant.danger:
        bg = AppColors.errorBg;
        fg = AppColors.error;
        border = BorderSide(color: AppColors.error.withValues(alpha: 0.25));
    }

    final child = Row(
      mainAxisSize: fullWidth ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (isLoading) ...[
          SizedBox(
            width: 16,
            height: 16,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: fg,
            ),
          ),
          const SizedBox(width: 8),
        ] else if (iconLeft != null) ...[
          Icon(iconLeft, size: 18, color: fg),
          const SizedBox(width: 8),
        ],
        Flexible(
          child: Text(
            isLoading ? (loadingLabel ?? label) : label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w600,
              color: fg,
            ),
          ),
        ),
        if (!isLoading && iconRight != null) ...[
          const SizedBox(width: 8),
          Icon(iconRight, size: 17, color: fg),
        ],
      ],
    );

    return SizedBox(
      width: fullWidth ? double.infinity : null,
      height: height,
      child: Material(
        color: disabled ? bg.withValues(alpha: 0.55) : bg,
        borderRadius: BorderRadius.circular(borderRadius),
        child: InkWell(
          borderRadius: BorderRadius.circular(borderRadius),
          onTap: disabled ? null : onPressed,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 18),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(borderRadius),
              border: border != null ? Border.fromBorderSide(border) : null,
            ),
            alignment: Alignment.center,
            child: child,
          ),
        ),
      ),
    );
  }
}
