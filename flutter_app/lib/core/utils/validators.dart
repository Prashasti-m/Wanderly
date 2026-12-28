/// Validation rules synchronized with `backend/utils/authValidation.js`
/// and `frontend/src/utils/validators.js`.
class Validators {
  Validators._();

  static final RegExp _specialCharRegex = RegExp(r'[^A-Za-z0-9\s]');
  static final RegExp _tldRegex = RegExp(r'^(?:[a-z]{2,24}|xn--[a-z0-9]{2,59})$', caseSensitive: false);
  static final RegExp _domainLabelRegex = RegExp(r'^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$', caseSensitive: false);
  static final RegExp _localPartRegex = RegExp(r"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$", caseSensitive: false);
  static final RegExp _gmailRegex = RegExp(
    r'^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@gmail\.com$',
    caseSensitive: false,
  );

  static String normalizeEmail(String email) => email.trim().toLowerCase();

  /// Matches `GMAIL_REGEX` in `backend/controllers/invitationController.js`.
  static bool isValidGmailAddress(String rawEmail) {
    final email = normalizeEmail(rawEmail);
    if (email.isEmpty || email.contains('..')) return false;
    return _gmailRegex.hasMatch(email);
  }

  static bool isValidEmail(String rawEmail) {
    final email = normalizeEmail(rawEmail);
    if (email.isEmpty || email.length > 254 || RegExp(r'\s').hasMatch(email)) {
      return false;
    }

    final atIndex = email.indexOf('@');
    if (atIndex <= 0 || atIndex != email.lastIndexOf('@')) {
      return false;
    }

    final localPart = email.substring(0, atIndex);
    final domainPart = email.substring(atIndex + 1);

    if (localPart.isEmpty ||
        localPart.length > 64 ||
        localPart.startsWith('.') ||
        localPart.endsWith('.') ||
        localPart.contains('..') ||
        !_localPartRegex.hasMatch(localPart)) {
      return false;
    }

    if (domainPart.length < 3 ||
        domainPart.length > 253 ||
        domainPart.startsWith('.') ||
        domainPart.endsWith('.') ||
        domainPart.contains('..') ||
        !domainPart.contains('.')) {
      return false;
    }

    final labels = domainPart.split('.');
    if (labels.length < 2) return false;
    if (labels.any((label) => !_domainLabelRegex.hasMatch(label))) return false;

    return _tldRegex.hasMatch(labels.last);
  }

  static PasswordChecks getPasswordChecks(String password) {
    return PasswordChecks(
      minLength: password.length >= 8,
      uppercase: RegExp(r'[A-Z]').hasMatch(password),
      lowercase: RegExp(r'[a-z]').hasMatch(password),
      number: RegExp(r'\d').hasMatch(password),
      specialChar: _specialCharRegex.hasMatch(password),
    );
  }

  static String? validateEmail(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) return 'Email address is required.';
    if (!isValidEmail(trimmed)) return 'Enter a valid email address.';
    return null;
  }

  static String? validateName(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) return 'Full name is required.';
    if (trimmed.length < 2) return 'Name must be at least 2 characters.';
    return null;
  }

  static String? validateLoginPassword(String? value) {
    if (value == null || value.isEmpty) return 'Password is required.';
    return null;
  }

  static String? validateStrongPassword(String? value) {
    final password = value ?? '';
    if (password.isEmpty) return 'Password is required.';
    final checks = getPasswordChecks(password);
    final missing = <String>[];
    if (!checks.minLength) missing.add('at least 8 characters');
    if (!checks.uppercase) missing.add('an uppercase letter');
    if (!checks.lowercase) missing.add('a lowercase letter');
    if (!checks.number) missing.add('a number');
    if (!checks.specialChar) missing.add('a special character');

    if (missing.isNotEmpty) {
      return 'Password must contain ${missing.join(', ')}.';
    }
    return null;
  }

  static String? validateConfirmPassword(String? value, String original) {
    if (value == null || value.isEmpty) return 'Please confirm your password.';
    if (value != original) return 'Passwords do not match.';
    return null;
  }
}

class PasswordChecks {
  final bool minLength;
  final bool uppercase;
  final bool lowercase;
  final bool number;
  final bool specialChar;

  const PasswordChecks({
    required this.minLength,
    required this.uppercase,
    required this.lowercase,
    required this.number,
    required this.specialChar,
  });

  bool get allPassed => minLength && uppercase && lowercase && number && specialChar;
}
