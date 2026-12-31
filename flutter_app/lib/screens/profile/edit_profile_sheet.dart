import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../providers/auth_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/member_avatar.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';

const List<String> kProfileAvatarColors = [
  '#087E83', // Teal
  '#397FC5', // Wanderly Blue
  '#123B63', // Navy
  '#F08E35', // Amber
  '#16866A', // Emerald
  '#DC5252', // Coral
  '#4F46E5', // Indigo
  '#475569', // Slate
];

class EditProfileSheet extends StatefulWidget {
  const EditProfileSheet({super.key});

  static Future<String?> show(BuildContext context) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (_) => const EditProfileSheet(),
    );
  }

  @override
  State<EditProfileSheet> createState() => _EditProfileSheetState();
}

class _EditProfileSheetState extends State<EditProfileSheet> {
  late final TextEditingController _nameController;
  late final TextEditingController _homeCityController;
  late String _selectedColor;

  String? _nameErr;
  String? _cityErr;
  String? _submitError;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    final user = context.read<AuthProvider>().user;
    _nameController = TextEditingController(text: user?.name ?? '');
    _homeCityController = TextEditingController(text: user?.homeCity ?? '');
    final existingColor = (user?.avatarColor ?? '#087E83').toUpperCase();
    _selectedColor = kProfileAvatarColors.contains(existingColor)
        ? existingColor
        : existingColor;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _homeCityController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_isSubmitting) return;
    final trimmedName = _nameController.text.trim();
    final trimmedCity = _homeCityController.text.trim();

    String? nameErr;
    if (trimmedName.length < 2) {
      nameErr = 'Name must be at least 2 characters.';
    } else if (trimmedName.length > 80) {
      nameErr = 'Name must be 80 characters or fewer.';
    }

    String? cityErr;
    if (trimmedCity.length > 100) {
      cityErr = 'Home city must be 100 characters or fewer.';
    }

    if (nameErr != null || cityErr != null) {
      setState(() {
        _nameErr = nameErr;
        _cityErr = cityErr;
        _submitError = null;
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submitError = null;
    });

    try {
      final message = await context.read<AuthProvider>().updateProfile(
            name: trimmedName,
            homeCity: trimmedCity,
            avatarColor: _selectedColor,
          );
      if (mounted) Navigator.of(context).pop(message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _submitError = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _submitError = 'Unable to update profile right now.');
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final previewName = _nameController.text.trim().isNotEmpty
        ? _nameController.text.trim()
        : (context.read<AuthProvider>().user?.name ?? 'Traveler');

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
              'Edit Profile',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Changes are synced with your Wanderly account.',
              style: TextStyle(fontSize: 12.5, color: AppColors.muted),
            ),
            const SizedBox(height: 18),
            if (_submitError != null) ...[
              StatusBanner(
                message: _submitError!,
                tone: BannerTone.error,
                onDismiss: () => setState(() => _submitError = null),
              ),
              const SizedBox(height: 12),
            ],
            // Live Avatar Preview & Color Picker
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.line),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      MemberAvatar(
                        name: previewName,
                        hexColor: _selectedColor,
                        radius: 26,
                      ),
                      const SizedBox(width: 14),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Avatar Color',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            SizedBox(height: 2),
                            Text(
                              'Wanderly uses monogram color avatars across all group trips.',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: AppColors.muted,
                                height: 1.3,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: [
                      for (final hex in kProfileAvatarColors)
                        Semantics(
                          label: 'Select avatar color $hex',
                          selected: _selectedColor.toUpperCase() == hex,
                          button: true,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(99),
                            onTap: _isSubmitting
                                ? null
                                : () => setState(() => _selectedColor = hex),
                            child: Container(
                              width: 34,
                              height: 34,
                              decoration: BoxDecoration(
                                color: AppColors.parseHexColor(hex),
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: _selectedColor.toUpperCase() == hex
                                      ? AppColors.ink
                                      : AppColors.white,
                                  width: _selectedColor.toUpperCase() == hex ? 2.5 : 1.5,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: AppColors.ink.withValues(alpha: 0.12),
                                    blurRadius: 4,
                                    offset: const Offset(0, 2),
                                  ),
                                ],
                              ),
                              child: _selectedColor.toUpperCase() == hex
                                  ? const Icon(
                                      Icons.check_rounded,
                                      color: AppColors.white,
                                      size: 18,
                                    )
                                  : null,
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            WanderlyTextField(
              controller: _nameController,
              label: 'Full Name',
              hint: 'Your display name',
              prefixIcon: Icons.person_outline_rounded,
              textInputAction: TextInputAction.next,
              errorText: _nameErr,
              enabled: !_isSubmitting,
              onChanged: (_) => setState(() {
                _nameErr = null;
                _submitError = null;
              }),
            ),
            const SizedBox(height: 12),
            WanderlyTextField(
              controller: _homeCityController,
              label: 'Home City (Optional)',
              hint: 'e.g. Hyderabad, Bengaluru, Mumbai',
              prefixIcon: Icons.location_city_outlined,
              textInputAction: TextInputAction.done,
              errorText: _cityErr,
              enabled: !_isSubmitting,
              onChanged: (_) => setState(() {
                _cityErr = null;
                _submitError = null;
              }),
              onSubmitted: (_) => _submit(),
            ),
            const SizedBox(height: 20),
            WanderlyButton(
              label: 'Save Changes',
              loadingLabel: 'Saving...',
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
