import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../core/constants/app_colors.dart';
import '../providers/auth_provider.dart';
import '../services/api_client.dart';
import '../services/google_auth_client.dart';
import 'google_sign_in_button.dart';
import 'status_banner.dart';
import 'wanderly_text_field.dart';

/// Secure account-linking sheet matching `POST /api/v1/auth/google/link`.
/// Requires the user's current password when a local password exists.
class LinkGoogleSheet extends StatefulWidget {
  final Future<String> Function()? googleIdTokenProvider;

  const LinkGoogleSheet({super.key, this.googleIdTokenProvider});

  static Future<String?> show(
    BuildContext context, {
    Future<String> Function()? googleIdTokenProvider,
  }) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => LinkGoogleSheet(
        googleIdTokenProvider: googleIdTokenProvider,
      ),
    );
  }

  @override
  State<LinkGoogleSheet> createState() => _LinkGoogleSheetState();
}

class _LinkGoogleSheetState extends State<LinkGoogleSheet> {
  final _passwordCtrl = TextEditingController();
  final _googleClient = GoogleAuthClient();
  String _error = '';
  bool _submitting = false;

  @override
  void dispose() {
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleLink() async {
    final auth = context.read<AuthProvider>();
    final needsPassword = auth.user?.hasPassword != false;
    final password = _passwordCtrl.text;

    if (needsPassword && password.isEmpty) {
      setState(
        () => _error = 'Enter your current password to link Google Sign-In.',
      );
      return;
    }

    setState(() {
      _submitting = true;
      _error = '';
    });

    try {
      final idToken = widget.googleIdTokenProvider != null
          ? await widget.googleIdTokenProvider!()
          : await _googleClient.requestIdToken();
      final msg = await auth.linkGoogleAccount(
        idToken: idToken,
        currentPassword: needsPassword ? password : null,
      );
      if (!mounted) return;
      Navigator.of(context).pop(msg);
    } on GoogleAuthCancelledException {
      if (mounted) setState(() => _submitting = false);
    } on GoogleAuthConfigException catch (e) {
      if (mounted) {
        setState(() {
          _submitting = false;
          _error = e.message;
        });
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _submitting = false;
          _error = e.message;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _submitting = false;
          _error = 'Unable to link Google Sign-In right now.';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final needsPassword = context.select<AuthProvider, bool>(
      (a) => a.user?.hasPassword != false,
    );

    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          18,
          20,
          MediaQuery.of(context).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Link Google Account',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Use Google Sign-In alongside your Wanderly account.',
                        style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: _submitting ? null : () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                ),
              ],
            ),
            const SizedBox(height: 12),
            const Text(
              'For security, the Google account email must match your Wanderly email address.',
              style: TextStyle(fontSize: 12.5, color: AppColors.muted, height: 1.4),
            ),
            if (needsPassword) ...[
              const SizedBox(height: 14),
              WanderlyPasswordField(
                controller: _passwordCtrl,
                label: 'Current Password',
                hint: 'Enter your current password',
                enabled: !_submitting,
                onChanged: (_) {
                  if (_error.isNotEmpty) setState(() => _error = '');
                },
              ),
            ],
            if (_error.isNotEmpty) ...[
              const SizedBox(height: 12),
              StatusBanner(message: _error, tone: BannerTone.error),
            ],
            const SizedBox(height: 16),
            GoogleSignInButton(
              label: 'Verify & Link Google',
              isLoading: _submitting,
              onPressed: _handleLink,
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: _submitting ? null : () => Navigator.of(context).pop(),
              child: const Text('Cancel'),
            ),
          ],
        ),
      ),
    );
  }
}
