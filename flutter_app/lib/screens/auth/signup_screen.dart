import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/utils/validators.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_client.dart';
import '../../services/google_auth_client.dart';
import '../../widgets/google_sign_in_button.dart';
import '../../widgets/password_requirements_checklist.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';
import 'auth_shell.dart';

class SignUpScreen extends StatefulWidget {
  final Future<String> Function()? googleIdTokenProvider;

  const SignUpScreen({super.key, this.googleIdTokenProvider});

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();
  final _googleClient = GoogleAuthClient();

  String? _nameError;
  String? _emailError;
  String? _passwordError;
  String? _confirmError;
  String? _submitError;
  bool _isSubmitting = false;
  bool _isGoogleBusy = false;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _handleSignUp() async {
    if (_isSubmitting) return;
    final nameErr = Validators.validateName(_nameController.text);
    final emailErr = Validators.validateEmail(_emailController.text);
    final passErr = Validators.validateStrongPassword(_passwordController.text);
    final confirmErr = Validators.validateConfirmPassword(
      _confirmController.text,
      _passwordController.text,
    );

    if (nameErr != null || emailErr != null || passErr != null || confirmErr != null) {
      setState(() {
        _nameError = nameErr;
        _emailError = emailErr;
        _passwordError = passErr;
        _confirmError = confirmErr;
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
      await auth.register(
        name: _nameController.text.trim(),
        email: _emailController.text.trim(),
        password: _passwordController.text,
        confirmPassword: _confirmController.text,
      );
      if (!mounted) return;
      context.go(auth.consumePendingDeepLink() ?? '/dashboard');
    } on ApiException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to create account right now. Please try again.');
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _handleGoogleSignUp() async {
    if (_isSubmitting || _isGoogleBusy) return;
    setState(() {
      _isGoogleBusy = true;
      _submitError = null;
    });

    final auth = context.read<AuthProvider>();
    try {
      final idToken = widget.googleIdTokenProvider != null
          ? await widget.googleIdTokenProvider!()
          : await _googleClient.requestIdToken();
      await auth.loginWithGoogle(idToken);
      if (!mounted) return;
      context.go(auth.consumePendingDeepLink() ?? '/dashboard');
    } on GoogleAuthCancelledException {
      // User cancelled Google picker.
    } on GoogleAuthConfigException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _submitError = 'Google Sign-In failed. Please try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _isGoogleBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = _isSubmitting || _isGoogleBusy;

    return AuthShell(
      title: 'Create your Wanderly account',
      subtitle: 'Start planning smarter group trips in under two minutes.',
      footerText: 'Already have an account?',
      footerActionLabel: 'Log in',
      onFooterAction: () => context.go('/login'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          GoogleSignInButton(
            label: 'Sign up with Google',
            disabled: _isSubmitting,
            isLoading: _isGoogleBusy,
            onPressed: _handleGoogleSignUp,
          ),
          const SizedBox(height: 14),
          const Row(
            children: [
              Expanded(child: Divider(color: Color(0xFFE2E8F0))),
              Padding(
                padding: EdgeInsets.symmetric(horizontal: 10),
                child: Text(
                  'or register with email',
                  style: TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                ),
              ),
              Expanded(child: Divider(color: Color(0xFFE2E8F0))),
            ],
          ),
          const SizedBox(height: 14),
          if (_submitError != null) ...[
            StatusBanner(
              message: _submitError!,
              tone: BannerTone.error,
              onDismiss: () => setState(() => _submitError = null),
            ),
            const SizedBox(height: 12),
          ],
          WanderlyTextField(
            controller: _nameController,
            label: 'Full Name',
            hint: 'Enter your name',
            prefixIcon: Icons.person_outline_rounded,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.name],
            errorText: _nameError,
            enabled: !busy,
            onChanged: (_) {
              if (_nameError != null || _submitError != null) {
                setState(() {
                  _nameError = null;
                  _submitError = null;
                });
              }
            },
          ),
          const SizedBox(height: 12),
          WanderlyTextField(
            controller: _emailController,
            label: 'Email Address',
            hint: 'name@example.com',
            prefixIcon: Icons.mail_outline_rounded,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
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
          const SizedBox(height: 12),
          WanderlyPasswordField(
            controller: _passwordController,
            label: 'Password',
            hint: 'Create a strong password',
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.newPassword],
            errorText: _passwordError,
            enabled: !_isSubmitting,
            onChanged: (_) {
              setState(() {
                _passwordError = null;
                _submitError = null;
              });
            },
          ),
          PasswordRequirementsChecklist(password: _passwordController.text),
          const SizedBox(height: 12),
          WanderlyPasswordField(
            controller: _confirmController,
            label: 'Confirm Password',
            hint: 'Confirm your password',
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.newPassword],
            errorText: _confirmError,
            enabled: !_isSubmitting,
            onChanged: (_) {
              if (_confirmError != null || _submitError != null) {
                setState(() {
                  _confirmError = null;
                  _submitError = null;
                });
              }
            },
            onSubmitted: (_) => _handleSignUp(),
          ),
          const SizedBox(height: 18),
          WanderlyButton(
            label: 'Create Account',
            loadingLabel: 'Creating account...',
            isLoading: _isSubmitting,
            iconRight: Icons.arrow_forward_rounded,
            height: 52,
            onPressed: _handleSignUp,
          ),
        ],
      ),
    );
  }
}
