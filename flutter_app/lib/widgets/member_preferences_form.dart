import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../models/trip_model.dart';
import 'status_banner.dart';
import 'wanderly_button.dart';

class MemberPreferencesPayload {
  final int budget;
  final String vibe;
  final List<String> interests;
  final List<String> foodPreferences;
  final List<String> accommodationPreferences;
  final List<String> activityPreferences;

  const MemberPreferencesPayload({
    required this.budget,
    required this.vibe,
    required this.interests,
    required this.foodPreferences,
    required this.accommodationPreferences,
    required this.activityPreferences,
  });
}

class MemberPreferencesForm extends StatefulWidget {
  final TripMember? initialMember;
  final Future<String?> Function(MemberPreferencesPayload payload) onSubmit;
  final VoidCallback? onCancel;
  final String submitLabel;
  final String budgetLabel;
  final bool showHeader;
  final String title;
  final String description;

  const MemberPreferencesForm({
    super.key,
    required this.initialMember,
    required this.onSubmit,
    this.onCancel,
    this.submitLabel = 'Save My Preferences',
    this.budgetLabel = 'Your Individual Budget (₹)',
    this.showHeader = true,
    this.title = 'Your Budget & Travel Preferences',
    this.description =
        'These are your individual preferences. You can update them any time.',
  });

  @override
  State<MemberPreferencesForm> createState() => _MemberPreferencesFormState();
}

class _MemberPreferencesFormState extends State<MemberPreferencesForm> {
  static const int _maxBudget = 1000000;
  static const List<int> _budgetPresets = [5000, 10000, 15000, 25000, 50000];

  final _budgetController = TextEditingController();
  late List<String> _vibes;
  late List<String> _interests;
  late List<String> _foodPreferences;
  late List<String> _accommodationPreferences;
  late List<String> _activityPreferences;

  String? _error;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _syncFromMember(widget.initialMember);
  }

  @override
  void didUpdateWidget(covariant MemberPreferencesForm oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialMember?.id != widget.initialMember?.id ||
        oldWidget.initialMember?.preferencesSubmitted !=
            widget.initialMember?.preferencesSubmitted ||
        oldWidget.initialMember?.budget != widget.initialMember?.budget ||
        oldWidget.initialMember?.vibe != widget.initialMember?.vibe) {
      _syncFromMember(widget.initialMember);
    }
  }

  void _syncFromMember(TripMember? member) {
    final submitted = member?.preferencesSubmitted == true;
    _budgetController.text =
        submitted && (member?.budget ?? 0) > 0 ? '${member!.budget}' : '';
    _vibes = submitted ? List<String>.from(member!.vibesList) : <String>[];
    _interests = submitted ? List<String>.from(member!.interests) : <String>[];
    _foodPreferences =
        submitted ? List<String>.from(member!.foodPreferences) : <String>[];
    _accommodationPreferences = submitted
        ? List<String>.from(member!.accommodationPreferences)
        : <String>[];
    _activityPreferences =
        submitted ? List<String>.from(member!.activityPreferences) : <String>[];
  }

  @override
  void dispose() {
    _budgetController.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    if (_isSaving) return;
    final budgetText = _budgetController.text.replaceAll(',', '').trim();
    final numericBudget = int.tryParse(budgetText);

    if (numericBudget == null ||
        numericBudget <= 0 ||
        numericBudget > _maxBudget) {
      setState(() {
        _error = 'Enter a whole-rupee budget from ₹1 to ₹10,00,000.';
      });
      return;
    }
    if (_vibes.isEmpty) {
      setState(() {
        _error = 'Choose or add at least one preferred travel vibe.';
      });
      return;
    }
    if (_interests.isEmpty) {
      setState(() {
        _error = 'Select or add at least one travel interest.';
      });
      return;
    }

    setState(() {
      _isSaving = true;
      _error = null;
    });

    final err = await widget.onSubmit(
      MemberPreferencesPayload(
        budget: numericBudget,
        vibe: _vibes.join(', '),
        interests: List<String>.unmodifiable(_interests),
        foodPreferences: List<String>.unmodifiable(_foodPreferences),
        accommodationPreferences:
            List<String>.unmodifiable(_accommodationPreferences),
        activityPreferences: List<String>.unmodifiable(_activityPreferences),
      ),
    );

    if (!mounted) return;
    setState(() {
      _isSaving = false;
      _error = err;
    });
  }

  @override
  Widget build(BuildContext context) {
    final currentBudget =
        int.tryParse(_budgetController.text.replaceAll(',', '').trim());

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (widget.showHeader) ...[
          Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: AppColors.primaryBlue.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(11),
                ),
                child: const Icon(
                  Icons.tune_rounded,
                  size: 19,
                  color: AppColors.primaryBlue,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.title,
                      style: const TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    Text(
                      widget.description,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
        ],
        if (_error != null && _error!.isNotEmpty) ...[
          StatusBanner(
            message: _error!,
            tone: BannerTone.error,
            onDismiss: () => setState(() => _error = null),
          ),
          const SizedBox(height: 14),
        ],
        Text(
          widget.budgetLabel,
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: AppColors.ink,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: _budgetController,
          enabled: !_isSaving,
          keyboardType: TextInputType.number,
          onChanged: (_) => setState(() => _error = null),
          decoration: const InputDecoration(
            hintText: 'e.g. 15000',
            prefixIcon: Icon(Icons.currency_rupee_rounded, size: 18),
            helperText: 'Whole rupees between ₹1 and ₹10,00,000',
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: [
            for (final preset in _budgetPresets)
              ChoiceChip(
                label: Text('₹${preset ~/ 1000}k'),
                selected: currentBudget == preset,
                onSelected: _isSaving
                    ? null
                    : (_) => setState(() {
                          _budgetController.text = '$preset';
                          _error = null;
                        }),
                selectedColor: AppColors.lightBlue,
                labelStyle: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: currentBudget == preset
                      ? AppColors.primaryBlue
                      : AppColors.ink,
                ),
              ),
          ],
        ),
        const SizedBox(height: 18),
        _TagGroupSelector(
          label: 'Preferred Travel Vibe (at least 1)',
          presets: TripModel.travelVibes,
          selected: _vibes,
          enabled: !_isSaving,
          placeholder: 'Add custom vibe (e.g. Slow Backpacker)',
          maxItems: 10,
          onChanged: (next) => setState(() {
            _vibes = next;
            _error = null;
          }),
        ),
        const SizedBox(height: 16),
        _TagGroupSelector(
          label: 'Travel Interests (at least 1)',
          presets: TripModel.travelInterests,
          selected: _interests,
          enabled: !_isSaving,
          placeholder: 'Add custom interest (e.g. Temple Architecture)',
          maxItems: 20,
          onChanged: (next) => setState(() {
            _interests = next;
            _error = null;
          }),
        ),
        const SizedBox(height: 16),
        _TagGroupSelector(
          label: 'Food Preferences',
          presets: TripModel.foodPreferencesPresets,
          selected: _foodPreferences,
          enabled: !_isSaving,
          placeholder: 'Add food preference (e.g. Filter Coffee)',
          onChanged: (next) => setState(() => _foodPreferences = next),
        ),
        const SizedBox(height: 16),
        _TagGroupSelector(
          label: 'Accommodation Preferences',
          presets: TripModel.accommodationPreferencesPresets,
          selected: _accommodationPreferences,
          enabled: !_isSaving,
          placeholder: 'Add stay preference (e.g. Heritage Haveli)',
          onChanged: (next) => setState(() => _accommodationPreferences = next),
        ),
        const SizedBox(height: 16),
        _TagGroupSelector(
          label: 'Preferred Activities',
          presets: TripModel.activityPreferencesPresets,
          selected: _activityPreferences,
          enabled: !_isSaving,
          placeholder: 'Add activity preference (e.g. Kayaking)',
          onChanged: (next) => setState(() => _activityPreferences = next),
        ),
        const SizedBox(height: 20),
        if (widget.onCancel != null)
          Row(
            children: [
              Expanded(
                child: WanderlyButton(
                  label: 'Cancel',
                  variant: WanderlyButtonVariant.outline,
                  height: 46,
                  onPressed: _isSaving ? null : widget.onCancel,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 2,
                child: WanderlyButton(
                  label: widget.submitLabel,
                  loadingLabel: 'Saving...',
                  isLoading: _isSaving,
                  height: 46,
                  onPressed: _handleSubmit,
                ),
              ),
            ],
          )
        else
          WanderlyButton(
            label: widget.submitLabel,
            loadingLabel: 'Saving...',
            isLoading: _isSaving,
            height: 48,
            onPressed: _handleSubmit,
          ),
      ],
    );
  }
}

class _TagGroupSelector extends StatefulWidget {
  final String label;
  final List<String> presets;
  final List<String> selected;
  final bool enabled;
  final String placeholder;
  final int maxItems;
  final ValueChanged<List<String>> onChanged;

  const _TagGroupSelector({
    required this.label,
    required this.presets,
    required this.selected,
    required this.enabled,
    required this.placeholder,
    this.maxItems = 15,
    required this.onChanged,
  });

  @override
  State<_TagGroupSelector> createState() => _TagGroupSelectorState();
}

class _TagGroupSelectorState extends State<_TagGroupSelector> {
  final _customController = TextEditingController();

  @override
  void dispose() {
    _customController.dispose();
    super.dispose();
  }

  void _toggle(String item) {
    if (!widget.enabled) return;
    final lower = item.toLowerCase();
    final exists = widget.selected.any((e) => e.toLowerCase() == lower);
    if (exists) {
      widget.onChanged(
        widget.selected.where((e) => e.toLowerCase() != lower).toList(),
      );
    } else if (widget.selected.length < widget.maxItems) {
      widget.onChanged([...widget.selected, item]);
    }
  }

  void _addCustom() {
    if (!widget.enabled) return;
    final clean =
        _customController.text.replaceAll(RegExp(r'\s+'), ' ').trim();
    if (clean.length < 2 || clean.length > 40) return;
    final exists =
        widget.selected.any((e) => e.toLowerCase() == clean.toLowerCase());
    if (!exists && widget.selected.length < widget.maxItems) {
      widget.onChanged([...widget.selected, clean]);
    }
    _customController.clear();
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final allOptions = <String>[...widget.presets];
    for (final item in widget.selected) {
      if (!allOptions.any((p) => p.toLowerCase() == item.toLowerCase())) {
        allOptions.add(item);
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                widget.label,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.ink,
                ),
              ),
            ),
            Text(
              '${widget.selected.length} selected',
              style: const TextStyle(fontSize: 11, color: AppColors.muted),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final item in allOptions)
              Builder(
                builder: (_) {
                  final selected = widget.selected
                      .any((e) => e.toLowerCase() == item.toLowerCase());
                  final isCustom = !widget.presets
                      .any((p) => p.toLowerCase() == item.toLowerCase());
                  return FilterChip(
                    label: Text(item),
                    selected: selected,
                    onSelected: widget.enabled ? (_) => _toggle(item) : null,
                    showCheckmark: true,
                    checkmarkColor: AppColors.primaryBlue,
                    selectedColor: AppColors.lightBlue,
                    backgroundColor: AppColors.white,
                    side: BorderSide(
                      color: selected
                          ? AppColors.primaryBlue.withValues(alpha: 0.45)
                          : AppColors.line,
                    ),
                    labelStyle: TextStyle(
                      fontSize: 12,
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                      color: selected ? AppColors.primaryBlue : AppColors.ink,
                    ),
                    deleteIcon: isCustom && selected
                        ? const Icon(Icons.close_rounded, size: 14)
                        : null,
                    onDeleted: (isCustom && selected && widget.enabled)
                        ? () => _toggle(item)
                        : null,
                  );
                },
              ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _customController,
                enabled: widget.enabled,
                maxLength: 40,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _addCustom(),
                decoration: InputDecoration(
                  hintText: widget.placeholder,
                  counterText: '',
                  isDense: true,
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 11,
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            WanderlyButton(
              label: 'Add',
              iconLeft: Icons.add_rounded,
              variant: WanderlyButtonVariant.outline,
              fullWidth: false,
              height: 40,
              borderRadius: 12,
              onPressed: widget.enabled ? _addCustom : null,
            ),
          ],
        ),
      ],
    );
  }
}
