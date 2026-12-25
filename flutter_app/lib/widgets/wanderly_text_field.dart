import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';

class WanderlyTextField extends StatelessWidget {
  final TextEditingController controller;
  final String label;
  final String hint;
  final IconData? prefixIcon;
  final String? errorText;
  final TextInputType keyboardType;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String>? autofillHints;
  final bool enabled;

  const WanderlyTextField({
    super.key,
    required this.controller,
    required this.label,
    required this.hint,
    this.prefixIcon,
    this.errorText,
    this.keyboardType = TextInputType.text,
    this.textInputAction = TextInputAction.next,
    this.onChanged,
    this.onSubmitted,
    this.autofillHints,
    this.enabled = true,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: AppColors.ink,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          enabled: enabled,
          keyboardType: keyboardType,
          textInputAction: textInputAction,
          autofillHints: autofillHints,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          style: const TextStyle(
            fontSize: 14.5,
            color: AppColors.ink,
          ),
          decoration: InputDecoration(
            hintText: hint,
            errorText: errorText?.isNotEmpty == true ? errorText : null,
            errorMaxLines: 2,
            prefixIcon: prefixIcon != null
                ? Icon(prefixIcon, size: 19, color: AppColors.subtle)
                : null,
          ),
        ),
      ],
    );
  }
}

class WanderlyPasswordField extends StatefulWidget {
  final TextEditingController controller;
  final String label;
  final String hint;
  final String? errorText;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String>? autofillHints;
  final bool enabled;

  const WanderlyPasswordField({
    super.key,
    required this.controller,
    required this.label,
    required this.hint,
    this.errorText,
    this.textInputAction = TextInputAction.done,
    this.onChanged,
    this.onSubmitted,
    this.autofillHints,
    this.enabled = true,
  });

  @override
  State<WanderlyPasswordField> createState() => _WanderlyPasswordFieldState();
}

class _WanderlyPasswordFieldState extends State<WanderlyPasswordField> {
  bool _obscure = true;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          widget.label,
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: AppColors.ink,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: widget.controller,
          enabled: widget.enabled,
          obscureText: _obscure,
          textInputAction: widget.textInputAction,
          autofillHints: widget.autofillHints,
          onChanged: widget.onChanged,
          onSubmitted: widget.onSubmitted,
          style: const TextStyle(
            fontSize: 14.5,
            color: AppColors.ink,
          ),
          decoration: InputDecoration(
            hintText: widget.hint,
            errorText: widget.errorText?.isNotEmpty == true ? widget.errorText : null,
            errorMaxLines: 2,
            prefixIcon: const Icon(Icons.lock_outline_rounded, size: 19, color: AppColors.subtle),
            suffixIcon: IconButton(
              onPressed: () => setState(() => _obscure = !_obscure),
              tooltip: _obscure ? 'Show password' : 'Hide password',
              icon: Icon(
                _obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                size: 19,
                color: AppColors.muted,
              ),
            ),
          ),
        ),
      ],
    );
  }
}
