import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import 'wanderly_button.dart';

class WanderlyConfirmDialog {
  WanderlyConfirmDialog._();

  static Future<bool> show(
    BuildContext context, {
    required String title,
    required String message,
    String confirmLabel = 'Confirm',
    String cancelLabel = 'Cancel',
    bool destructive = false,
  }) async {
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: AppColors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        title: Text(
          title,
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppColors.ink,
          ),
        ),
        content: Text(
          message,
          style: const TextStyle(
            fontSize: 13.5,
            color: AppColors.muted,
            height: 1.45,
          ),
        ),
        actionsPadding: const EdgeInsets.fromLTRB(20, 0, 20, 18),
        actions: [
          Row(
            children: [
              Expanded(
                child: WanderlyButton(
                  label: cancelLabel,
                  variant: WanderlyButtonVariant.outline,
                  height: 42,
                  onPressed: () => Navigator.of(dialogContext).pop(false),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: WanderlyButton(
                  label: confirmLabel,
                  variant: destructive
                      ? WanderlyButtonVariant.danger
                      : WanderlyButtonVariant.primary,
                  height: 42,
                  onPressed: () => Navigator.of(dialogContext).pop(true),
                ),
              ),
            ],
          ),
        ],
      ),
    );
    return result == true;
  }
}
