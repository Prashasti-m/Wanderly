/// Parses incoming Wanderly deep links (`wanderly://`, `http://`, `https://`)
/// into in-app GoRouter paths.
///
/// Supported link shapes:
/// - `/reset-password/:token` or `/reset-password?token=...`
/// - `wanderly://reset-password/:token` or `wanderly://reset-password?token=...`
/// - `/verify-email/:token` or `/verify-email?token=...`
/// - `wanderly://verify-email/:token` or `wanderly://verify-email?token=...`
/// - `/invitations/:token` or `wanderly://invitations/:token`
class DeepLinkParser {
  DeepLinkParser._();

  static String? parseToAppRoute(Uri? uri) {
    if (uri == null) return null;

    final scheme = uri.scheme.toLowerCase();
    final segments = uri.pathSegments.where((s) => s.trim().isNotEmpty).toList();
    final queryToken = (uri.queryParameters['token'] ?? '').trim();

    String action = '';
    String pathToken = '';

    if (scheme == 'wanderly') {
      action = uri.host.toLowerCase();
      if (segments.isNotEmpty) {
        pathToken = segments.first.trim();
      }
    } else if (scheme == 'http' || scheme == 'https') {
      if (segments.isEmpty) return null;
      action = segments.first.toLowerCase();
      if (segments.length >= 2) {
        pathToken = segments[1].trim();
      }
    } else {
      return null;
    }

    final token = pathToken.isNotEmpty ? pathToken : queryToken;
    final encodedToken = Uri.encodeComponent(token);

    switch (action) {
      case 'reset-password':
        return token.isNotEmpty ? '/reset-password/$encodedToken' : '/reset-password';
      case 'verify-email':
        return token.isNotEmpty ? '/verify-email/$encodedToken' : '/verify-email';
      case 'invitations':
        if (token.isEmpty) return null;
        return '/invitations/$encodedToken';
      default:
        return null;
    }
  }
}
