import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/validators.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';
import 'auth_shell.dart';

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _emailController = TextEditingController();
  String? _emailError;
  String? _submitError;
  String? _successMessage;
  bool _isSubmitting = false;

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    if (_isSubmitting) return;
    final emailErr = Validators.validateEmail(_emailController.text);
    if (emailErr != null) {
      setState(() {
        _emailError = emailErr;
        _submitError = null;
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submitError = null;
    });

    try {
      final msg = await context
          .read<AuthProvider>()
          .forgotPassword(_emailController.text.trim());
      if (mounted) {
        setState(() => _successMessage = msg);
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to send reset request right now.');
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthShell(
      title: 'Forgot password?',
      subtitle: 'Enter your registered email and we’ll send you a secure reset link.',
      footerText: 'Remembered your password?',
      footerActionLabel: 'Back to Log In',
      onFooterAction: () => context.go('/login'),
      child: _successMessage != null
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                StatusBanner(
                  message: '$_successMessage\nReset links expire in 20 minutes and are single-use.',
                  tone: BannerTone.success,
                ),
                const SizedBox(height: 16),
                WanderlyButton(
                  label: 'Try a different email',
                  variant: WanderlyButtonVariant.outline,
                  height: 46,
                  onPressed: () {
                    setState(() {
                      _successMessage = null;
                      _emailController.clear();
                    });
                  },
                ),
                const SizedBox(height: 10),
                WanderlyButton(
                  label: 'Return to Log In',
                  iconLeft: Icons.arrow_back_rounded,
                  height: 50,
                  onPressed: () => context.go('/login'),
                ),
              ],
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_submitError != null) ...[
                  StatusBanner(
                    message: _submitError!,
                    tone: BannerTone.error,
                    onDismiss: () => setState(() => _submitError = null),
                  ),
                  const SizedBox(height: 12),
                ],
                WanderlyTextField(
                  controller: _emailController,
                  label: 'Registered Email Address',
                  hint: 'name@example.com',
                  prefixIcon: Icons.mail_outline_rounded,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.done,
                  errorText: _emailError,
                  enabled: !_isSubmitting,
                  onChanged: (_) {
                    if (_emailError != null || _submitError != null) {
                      setState(() {
                        _emailError = null;
                        _submitError = null;
                      });
                    }
                  },
                  onSubmitted: (_) => _handleSubmit(),
                ),
                const SizedBox(height: 18),
                WanderlyButton(
                  label: 'Send Reset Link',
                  loadingLabel: 'Sending reset link...',
                  isLoading: _isSubmitting,
                  iconRight: Icons.arrow_forward_rounded,
                  height: 50,
                  onPressed: _handleSubmit,
                ),
                const SizedBox(height: 8),
                Text(
                  'Check your spam folder if the reset email does not arrive within a minute.',
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.authLabel,
                  ),
                ),
              ],
            ),
    );
  }
}
