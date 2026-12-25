import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/validators.dart';

class PasswordRequirementsChecklist extends StatelessWidget {
  final String password;

  const PasswordRequirementsChecklist({
    super.key,
    required this.password,
  });

  @override
  Widget build(BuildContext context) {
    final checks = Validators.getPasswordChecks(password);
    final items = [
      ('At least 8 characters', checks.minLength),
      ('At least one uppercase letter (A–Z)', checks.uppercase),
      ('At least one lowercase letter (a–z)', checks.lowercase),
      ('At least one number (0–9)', checks.number),
      ('At least one special character (e.g. @, #, \$, !)', checks.specialChar),
    ];

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.white.withValues(alpha: 0.9),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const SizedBox(height: 5),
            Row(
              children: [
                Icon(
                  items[i].$2
                      ? Icons.check_circle_rounded
                      : Icons.radio_button_unchecked_rounded,
                  size: 14,
                  color: items[i].$2 ? AppColors.success : AppColors.subtle,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    items[i].$1,
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: items[i].$2 ? FontWeight.w600 : FontWeight.w400,
                      color: items[i].$2 ? AppColors.success : AppColors.muted,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
