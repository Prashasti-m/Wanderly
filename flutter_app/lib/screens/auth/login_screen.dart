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

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  String? _emailError;
  String? _passwordError;
  String? _submitError;
  bool _rememberMe = true;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    final remembered = context.read<AuthProvider>().rememberedEmail;
    if (remembered != null && remembered.isNotEmpty) {
      _emailController.text = remembered;
      _rememberMe = true;
    }
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (_isSubmitting) return;
    final emailErr = Validators.validateEmail(_emailController.text);
    final passErr = Validators.validateLoginPassword(_passwordController.text);

    if (emailErr != null || passErr != null) {
      setState(() {
        _emailError = emailErr;
        _passwordError = passErr;
        _submitError = null;
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submitError = null;
    });

    final auth = context.read<AuthProvider>();
    try {
      await auth.login(
        email: _emailController.text.trim(),
        password: _passwordController.text,
        rememberMe: _rememberMe,
      );
      if (!mounted) return;
      context.go('/dashboard');
    } on ApiException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to log in right now. Please try again.');
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sessionExpired = context.watch<AuthProvider>().sessionExpiredMessage;

    return AuthShell(
      title: 'Welcome back',
      subtitle: 'Log in to manage your group trips, votes, and shared expenses.',
      footerText: 'New to Wanderly?',
      footerActionLabel: 'Create an account',
      onFooterAction: () => context.go('/signup'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (sessionExpired != null && _submitError == null) ...[
            StatusBanner(
              message: sessionExpired,
              tone: BannerTone.warning,
              onDismiss: () => context.read<AuthProvider>().clearSessionExpiredMessage(),
            ),
            const SizedBox(height: 12),
          ],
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
            label: 'Email Address',
            hint: 'Enter your email',
            prefixIcon: Icons.mail_outline_rounded,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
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
          ),
          const SizedBox(height: 14),
          WanderlyPasswordField(
            controller: _passwordController,
            label: 'Password',
            hint: 'Enter your password',
            autofillHints: const [AutofillHints.password],
            errorText: _passwordError,
            enabled: !_isSubmitting,
            onChanged: (_) {
              if (_passwordError != null || _submitError != null) {
                setState(() {
                  _passwordError = null;
                  _submitError = null;
                });
              }
            },
            onSubmitted: (_) => _handleLogin(),
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: InkWell(
                  onTap: _isSubmitting
                      ? null
                      : () => setState(() => _rememberMe = !_rememberMe),
                  borderRadius: BorderRadius.circular(8),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SizedBox(
                          width: 20,
                          height: 20,
                          child: Checkbox(
                            value: _rememberMe,
                            onChanged: _isSubmitting
                                ? null
                                : (val) => setState(() => _rememberMe = val ?? true),
                            activeColor: AppColors.primaryBlue,
                            materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                        ),
                        const SizedBox(width: 6),
                        const Flexible(
                          child: Text(
                            'Remember email',
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w500,
                              color: AppColors.authLabel,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              TextButton(
                onPressed: _isSubmitting ? null : () => context.push('/forgot-password'),
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: const Text(
                  'Forgot Password?',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF1E72C9),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          WanderlyButton(
            label: 'Log In',
            loadingLabel: 'Logging in...',
            isLoading: _isSubmitting,
            iconRight: Icons.arrow_forward_rounded,
            height: 52,
            onPressed: _handleLogin,
          ),
        ],
      ),
    );
  }
}
