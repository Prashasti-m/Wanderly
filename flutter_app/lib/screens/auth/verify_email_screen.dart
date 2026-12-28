import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/utils/validators.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../services/api_client.dart';
import '../../services/auth_service.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';
import 'auth_shell.dart';

/// Mobile port of `frontend/src/pages/VerifyEmailPage.jsx`.
/// Deduplicates attempts per token so single-use verification tokens aren't consumed twice.
class VerifyEmailScreen extends StatefulWidget {
  final String token;

  const VerifyEmailScreen({super.key, required this.token});

  @override
  State<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends State<VerifyEmailScreen> {
  static final Map<String, Future<AuthResult>> _attemptCache = {};

  final _resendEmailCtrl = TextEditingController();
  String _status = 'verifying'; // 'verifying' | 'verified' | 'error' | 'missing'
  String _message = '';
  String? _resendError;
  String _resendFeedback = '';
  bool _isResending = false;

  String get _cleanToken => widget.token.trim();

  @override
  void initState() {
    super.initState();
    _runVerification();
  }

  @override
  void didUpdateWidget(covariant VerifyEmailScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.token.trim() != _cleanToken) {
      setState(() {
        _status = 'verifying';
        _message = '';
        _resendError = null;
        _resendFeedback = '';
      });
      _runVerification();
    }
  }

  @override
  void dispose() {
    _resendEmailCtrl.dispose();
    super.dispose();
  }

  Future<void> _runVerification() async {
    if (_cleanToken.isEmpty) {
      setState(() {
        _status = 'missing';
        _message =
            'Verification link is incomplete. Please request a new verification email.';
      });
      return;
    }

    final auth = context.read<AuthProvider>();
    final attempt = _attemptCache.putIfAbsent(
      _cleanToken,
      () => auth.verifyEmail(_cleanToken),
    );

    try {
      final result = await attempt;
      if (!mounted) return;
      setState(() {
        _status = 'verified';
        _message = result.message.isNotEmpty
            ? result.message
            : 'Your email address has been verified!';
      });
    } on ApiException catch (e) {
      _attemptCache.remove(_cleanToken);
      if (!mounted) return;
      setState(() {
        _status = 'error';
        _message = e.message;
      });
    } catch (_) {
      _attemptCache.remove(_cleanToken);
      if (!mounted) return;
      setState(() {
        _status = 'error';
        _message =
            'Verification link is invalid or has expired. Please request a new one.';
      });
    }
  }

  Future<void> _handleResend() async {
    final email = _resendEmailCtrl.text.trim();
    final err = Validators.validateEmail(email);
    if (err != null) {
      setState(() {
        _resendError = err;
        _resendFeedback = '';
      });
      return;
    }

    setState(() {
      _isResending = true;
      _resendError = null;
      _resendFeedback = '';
    });

    try {
      final apiClient = context.read<DashboardProvider>().tripService.client;
      final msg = await AuthService(apiClient).resendVerification(email);
      if (!mounted) return;
      setState(() => _resendFeedback = msg);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _resendError = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _resendError =
            'Unable to resend verification email right now.',
      );
    } finally {
      if (mounted) setState(() => _isResending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isAuthenticated =
        context.select<AuthProvider, bool>((a) => a.isAuthenticated);

    return AuthShell(
      title: 'Email verification',
      subtitle:
          'Confirming your email address keeps your Wanderly group trips secure.',
      footerText: 'Ready to sign in?',
      footerActionLabel: 'Go to Log In',
      onFooterAction: () => context.go('/login'),
      child: switch (_status) {
        'verifying' => const Padding(
            padding: EdgeInsets.symmetric(vertical: 28),
            child: WanderlyLoadingIndicator(
              label: 'Verifying your email link...',
            ),
          ),
        'verified' => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              StatusBanner(message: _message, tone: BannerTone.success),
              const SizedBox(height: 16),
              WanderlyButton(
                label: isAuthenticated ? 'Continue to Dashboard' : 'Go to Log In',
                iconRight: Icons.arrow_forward_rounded,
                height: 50,
                onPressed: () => context.go(
                  isAuthenticated ? '/dashboard' : '/login',
                ),
              ),
            ],
          ),
        _ => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              StatusBanner(message: _message, tone: BannerTone.error),
              const SizedBox(height: 16),
              WanderlyTextField(
                controller: _resendEmailCtrl,
                label: 'Request a new verification link',
                hint: 'Enter your email address',
                prefixIcon: Icons.mail_outline_rounded,
                keyboardType: TextInputType.emailAddress,
                errorText: _resendError,
                enabled: !_isResending,
                onChanged: (_) {
                  if (_resendError != null) setState(() => _resendError = null);
                },
              ),
              if (_resendFeedback.isNotEmpty) ...[
                const SizedBox(height: 10),
                StatusBanner(
                  message: _resendFeedback,
                  tone: BannerTone.success,
                ),
              ],
              const SizedBox(height: 14),
              WanderlyButton(
                label: 'Resend Verification Email',
                loadingLabel: 'Sending link...',
                isLoading: _isResending,
                height: 46,
                onPressed: _handleResend,
              ),
            ],
          ),
      },
    );
  }
}
