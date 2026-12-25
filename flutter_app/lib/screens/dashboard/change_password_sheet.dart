import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/validators.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/password_requirements_checklist.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';

class ChangePasswordSheet extends StatefulWidget {
  const ChangePasswordSheet({super.key});

  static Future<String?> show(BuildContext context) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (_) => const ChangePasswordSheet(),
    );
  }

  @override
  State<ChangePasswordSheet> createState() => _ChangePasswordSheetState();
}

class _ChangePasswordSheetState extends State<ChangePasswordSheet> {
  final _currentController = TextEditingController();
  final _newController = TextEditingController();
  final _confirmController = TextEditingController();

  String? _currentErr;
  String? _newErr;
  String? _confirmErr;
  String? _submitError;
  bool _isSubmitting = false;

  @override
  void dispose() {
    _currentController.dispose();
    _newController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_isSubmitting) return;
    final currErr = Validators.validateLoginPassword(_currentController.text);
    String? newErr = Validators.validateStrongPassword(_newController.text);
    if (newErr == null && _newController.text == _currentController.text) {
      newErr = 'New password must be different from your current password.';
    }
    final confErr = Validators.validateConfirmPassword(
      _confirmController.text,
      _newController.text,
    );

    if (currErr != null || newErr != null || confErr != null) {
      setState(() {
        _currentErr = currErr;
        _newErr = newErr;
        _confirmErr = confErr;
        _submitError = null;
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submitError = null;
    });

    try {
      final msg = await context.read<AuthProvider>().changePassword(
            currentPassword: _currentController.text,
            newPassword: _newController.text,
            confirmNewPassword: _confirmController.text,
          );
      if (mounted) Navigator.of(context).pop(msg);
    } on ApiException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to update password right now.');
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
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
            const SizedBox(height: 16),
            const Text(
              'Change Password',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Changing your password signs out all other active devices.',
              style: TextStyle(fontSize: 12.5, color: AppColors.muted),
            ),
            const SizedBox(height: 16),
            if (_submitError != null) ...[
              StatusBanner(
                message: _submitError!,
                tone: BannerTone.error,
                onDismiss: () => setState(() => _submitError = null),
              ),
              const SizedBox(height: 12),
            ],
            WanderlyPasswordField(
              controller: _currentController,
              label: 'Current Password',
              hint: 'Enter your current password',
              textInputAction: TextInputAction.next,
              errorText: _currentErr,
              enabled: !_isSubmitting,
              onChanged: (_) => setState(() {
                _currentErr = null;
                _submitError = null;
              }),
            ),
            const SizedBox(height: 12),
            WanderlyPasswordField(
              controller: _newController,
              label: 'New Password',
              hint: 'Create a strong new password',
              textInputAction: TextInputAction.next,
              errorText: _newErr,
              enabled: !_isSubmitting,
              onChanged: (_) => setState(() {
                _newErr = null;
                _submitError = null;
              }),
            ),
            PasswordRequirementsChecklist(password: _newController.text),
            const SizedBox(height: 12),
            WanderlyPasswordField(
              controller: _confirmController,
              label: 'Confirm New Password',
              hint: 'Re-enter your new password',
              textInputAction: TextInputAction.done,
              errorText: _confirmErr,
              enabled: !_isSubmitting,
              onChanged: (_) => setState(() {
                _confirmErr = null;
                _submitError = null;
              }),
              onSubmitted: (_) => _submit(),
            ),
            const SizedBox(height: 20),
            WanderlyButton(
              label: 'Update Password',
              loadingLabel: 'Updating password...',
              isLoading: _isSubmitting,
              height: 50,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}
