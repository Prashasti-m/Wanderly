import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/utils/validators.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/password_requirements_checklist.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';
import 'auth_shell.dart';

/// Mobile port of `frontend/src/pages/ResetPasswordPage.jsx`.
class ResetPasswordScreen extends StatefulWidget {
  final String token;

  const ResetPasswordScreen({super.key, required this.token});

  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _passwordCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();

  String? _passwordError;
  String? _confirmError;
  String _submitError = '';
  String _successMessage = '';
  bool _isSubmitting = false;

  String get _cleanToken => widget.token.trim();

  @override
  void dispose() {
    _passwordCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleReset() async {
    if (_isSubmitting || _cleanToken.isEmpty) return;

    final passErr = Validators.validateStrongPassword(_passwordCtrl.text);
    final confirmErr = Validators.validateConfirmPassword(
      _confirmCtrl.text,
      _passwordCtrl.text,
    );
    if (passErr != null || confirmErr != null) {
      setState(() {
        _passwordError = passErr;
        _confirmError = confirmErr;
        _submitError = '';
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submitError = '';
    });

    try {
      final msg = await context.read<AuthProvider>().resetPassword(
            token: _cleanToken,
            password: _passwordCtrl.text,
            confirmPassword: _confirmCtrl.text,
          );
      if (!mounted) return;
      setState(() {
        _successMessage = msg;
        _isSubmitting = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _submitError = e.message;
        _isSubmitting = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitError =
            'This password reset link is invalid or has expired. Please request a new one.';
        _isSubmitting = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthShell(
      title: 'Set a new password',
      subtitle: 'Choose a strong, unique password for your Wanderly account.',
      footerText: 'Remembered your password?',
      footerActionLabel: 'Log in',
      onFooterAction: () => context.go('/login'),
      child: _cleanToken.isEmpty
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const StatusBanner(
                  message:
                      'This password reset link is incomplete or missing a token.',
                  tone: BannerTone.error,
                ),
                const SizedBox(height: 16),
                WanderlyButton(
                  label: 'Request New Reset Link',
                  height: 50,
                  onPressed: () => context.go('/forgot-password'),
                ),
              ],
            )
          : _successMessage.isNotEmpty
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    StatusBanner(
                      message: _successMessage,
                      tone: BannerTone.success,
                    ),
                    const SizedBox(height: 16),
                    WanderlyButton(
                      label: 'Continue to Log In',
                      iconRight: Icons.arrow_forward_rounded,
                      height: 50,
                      onPressed: () => context.go('/login'),
                    ),
                  ],
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_submitError.isNotEmpty) ...[
                      StatusBanner(
                        message: _submitError,
                        tone: BannerTone.error,
                        actionLabel: 'Request new link',
                        onAction: () => context.go('/forgot-password'),
                      ),
                      const SizedBox(height: 12),
                    ],
                    WanderlyPasswordField(
                      controller: _passwordCtrl,
                      label: 'New Password',
                      hint: 'Enter your new password',
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.newPassword],
                      errorText: _passwordError,
                      enabled: !_isSubmitting,
                      onChanged: (_) {
                        setState(() {
                          _passwordError = null;
                          _submitError = '';
                        });
                      },
                    ),
                    PasswordRequirementsChecklist(password: _passwordCtrl.text),
                    const SizedBox(height: 12),
                    WanderlyPasswordField(
                      controller: _confirmCtrl,
                      label: 'Confirm New Password',
                      hint: 'Confirm your new password',
                      textInputAction: TextInputAction.done,
                      autofillHints: const [AutofillHints.newPassword],
                      errorText: _confirmError,
                      enabled: !_isSubmitting,
                      onChanged: (_) {
                        setState(() {
                          _confirmError = null;
                          _submitError = '';
                        });
                      },
                      onSubmitted: (_) => _handleReset(),
                    ),
                    const SizedBox(height: 18),
                    WanderlyButton(
                      label: 'Reset Password',
                      loadingLabel: 'Updating password...',
                      isLoading: _isSubmitting,
                      iconRight: Icons.arrow_forward_rounded,
                      height: 52,
                      onPressed: _handleReset,
                    ),
                  ],
                ),
    );
  }
}
