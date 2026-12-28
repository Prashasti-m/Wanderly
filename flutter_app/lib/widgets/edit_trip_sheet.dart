import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/trip_model.dart';
import '../services/trip_service.dart';
import 'status_banner.dart';
import 'wanderly_button.dart';

/// Mobile bottom-sheet port of `frontend/src/features/trips/EditTripModal.jsx`.
class EditTripSheet extends StatefulWidget {
  final TripModel trip;
  final Future<UpdateTripDetailsResult> Function({
    required String name,
    required String destination,
    required String startingLocation,
    required String startDate,
    required String endDate,
    required int expectedMembers,
    required int budgetPerPerson,
    required String description,
    required bool reopenFinalized,
    required bool regenerate,
  }) onSave;
  final VoidCallback? onAfterRegenerate;

  const EditTripSheet({
    super.key,
    required this.trip,
    required this.onSave,
    this.onAfterRegenerate,
  });

  static Future<void> show(
    BuildContext context, {
    required TripModel trip,
    required Future<UpdateTripDetailsResult> Function({
      required String name,
      required String destination,
      required String startingLocation,
      required String startDate,
      required String endDate,
      required int expectedMembers,
      required int budgetPerPerson,
      required String description,
      required bool reopenFinalized,
      required bool regenerate,
    }) onSave,
    VoidCallback? onAfterRegenerate,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => EditTripSheet(
        trip: trip,
        onSave: onSave,
        onAfterRegenerate: onAfterRegenerate,
      ),
    );
  }

  @override
  State<EditTripSheet> createState() => _EditTripSheetState();
}

class _EditTripSheetState extends State<EditTripSheet> {
  static const int _maxBudget = 1000000;

  late final TextEditingController _nameCtrl;
  late final TextEditingController _destCtrl;
  late final TextEditingController _originCtrl;
  late final TextEditingController _startCtrl;
  late final TextEditingController _endCtrl;
  late final TextEditingController _membersCtrl;
  late final TextEditingController _budgetCtrl;
  late final TextEditingController _descCtrl;

  late final int _acceptedCount;
  late final int _initialBudget;
  bool _reopenConfirmed = false;
  String _savingMode = ''; // '' | 'save' | 'regenerate'
  String _error = '';

  @override
  void initState() {
    super.initState();
    final trip = widget.trip;
    _acceptedCount = trip.members.isNotEmpty ? trip.members.length : 1;
    TripMember? ownerMember;
    for (final m in trip.members) {
      if (m.id == trip.createdBy || m.isOrganizer) {
        ownerMember = m;
        break;
      }
    }
    _initialBudget = trip.budgetPerPerson > 0
        ? trip.budgetPerPerson
        : (ownerMember?.budget ?? 0);

    _nameCtrl = TextEditingController(text: trip.name);
    _destCtrl = TextEditingController(text: trip.destination);
    _originCtrl = TextEditingController(text: trip.startingLocation);
    _startCtrl = TextEditingController(text: trip.startDate);
    _endCtrl = TextEditingController(text: trip.endDate);
    _membersCtrl = TextEditingController(
      text:
          '${trip.expectedMembers >= _acceptedCount ? trip.expectedMembers : _acceptedCount}',
    );
    _budgetCtrl = TextEditingController(
      text: _initialBudget > 0 ? '$_initialBudget' : '',
    );
    _descCtrl = TextEditingController(text: trip.description);

    for (final c in [
      _nameCtrl,
      _destCtrl,
      _originCtrl,
      _startCtrl,
      _endCtrl,
      _membersCtrl,
      _budgetCtrl,
      _descCtrl,
    ]) {
      c.addListener(_onChanged);
    }
  }

  void _onChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    for (final c in [
      _nameCtrl,
      _destCtrl,
      _originCtrl,
      _startCtrl,
      _endCtrl,
      _membersCtrl,
      _budgetCtrl,
      _descCtrl,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _itineraryAffectingChanged {
    final trip = widget.trip;
    return _destCtrl.text.trim() != trip.destination ||
        _originCtrl.text.trim() != trip.startingLocation ||
        _startCtrl.text.trim() != trip.startDate ||
        _endCtrl.text.trim() != trip.endDate ||
        (int.tryParse(_budgetCtrl.text.trim()) ?? 0) != _initialBudget;
  }

  bool get _isFinalized => widget.trip.itineraryMeta.isFinalized;
  bool get _hasItinerary => widget.trip.itinerary.isNotEmpty;
  bool get _requiresReopen => _isFinalized && _itineraryAffectingChanged;

  Future<void> _pickDate(TextEditingController controller, {String? minIso}) async {
    final initial = DateTime.tryParse(controller.text.trim()) ?? DateTime.now();
    final minDate = minIso != null ? DateTime.tryParse(minIso) : null;
    final firstDate = minDate ?? DateTime(2020);
    final safeInitial = initial.isBefore(firstDate) ? firstDate : initial;
    final picked = await showDatePicker(
      context: context,
      initialDate: safeInitial,
      firstDate: firstDate,
      lastDate: DateTime(2100),
    );
    if (picked == null) return;
    final iso =
        '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
    controller.text = iso;
    if (controller == _startCtrl &&
        _endCtrl.text.trim().isNotEmpty &&
        _endCtrl.text.trim().compareTo(iso) < 0) {
      _endCtrl.text = iso;
    }
  }

  String _validate() {
    final name = _nameCtrl.text.trim();
    final dest = _destCtrl.text.trim();
    final origin = _originCtrl.text.trim();
    final start = _startCtrl.text.trim();
    final end = _endCtrl.text.trim();
    final members = int.tryParse(_membersCtrl.text.trim());
    final budget = int.tryParse(_budgetCtrl.text.trim());
    final desc = _descCtrl.text.trim();
    final today = AppFormatters.getUtcTodayIsoDate();

    if (name.isEmpty || name.length > 120) {
      return 'Trip name is required and must be 120 characters or fewer.';
    }
    if (dest.isEmpty || dest.length > 120) {
      return 'Destination is required and must be 120 characters or fewer.';
    }
    if (origin.isEmpty || origin.length > 120) {
      return 'Starting location is required and must be 120 characters or fewer.';
    }
    if (start.isEmpty || end.isEmpty) {
      return 'Start and end dates are required.';
    }
    if (start.compareTo(today) < 0 && start != widget.trip.startDate) {
      return 'Starting date cannot be in the past.';
    }
    if (end.compareTo(start) < 0) {
      return 'End date cannot be earlier than start date.';
    }
    if (members == null || members < _acceptedCount || members > 30) {
      return 'Number of travellers must be between $_acceptedCount (accepted members) and 30.';
    }
    if (budget == null || budget <= 0 || budget > _maxBudget) {
      return 'Enter a whole-rupee per-person budget between ₹1 and ₹10,00,000.';
    }
    if (desc.length > 1000) {
      return 'Trip description cannot exceed 1000 characters.';
    }
    if (_requiresReopen && !_reopenConfirmed) {
      return 'Confirm reopening the finalized itinerary to save itinerary-affecting changes.';
    }
    return '';
  }

  Future<void> _submit({required bool regenerate}) async {
    final err = _validate();
    if (err.isNotEmpty) {
      setState(() => _error = err);
      return;
    }

    setState(() {
      _error = '';
      _savingMode = regenerate ? 'regenerate' : 'save';
    });

    try {
      final result = await widget.onSave(
        name: _nameCtrl.text.trim(),
        destination: _destCtrl.text.trim(),
        startingLocation: _originCtrl.text.trim(),
        startDate: _startCtrl.text.trim(),
        endDate: _endCtrl.text.trim(),
        expectedMembers: int.parse(_membersCtrl.text.trim()),
        budgetPerPerson: int.parse(_budgetCtrl.text.trim()),
        description: _descCtrl.text.trim(),
        reopenFinalized: _requiresReopen && _reopenConfirmed,
        regenerate: regenerate,
      );
      if (!mounted) return;
      if (regenerate && result.regenerated && widget.onAfterRegenerate != null) {
        widget.onAfterRegenerate!();
      }
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('ApiException', '').trim();
        if (_error.isEmpty) _error = 'Unable to save trip updates.';
        _savingMode = '';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = _savingMode.isNotEmpty;
    final showRegenerate = _hasItinerary || _itineraryAffectingChanged;

    return PopScope(
      canPop: !busy,
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.88,
        minChildSize: 0.55,
        maxChildSize: 0.95,
        builder: (ctx, scrollController) {
          return SafeArea(
            child: Column(
              children: [
                const SizedBox(height: 10),
                Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.line,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 14, 12, 10),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Edit Trip Details',
                              style: TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                            SizedBox(height: 2),
                            Text(
                              'Update destination, travel dates, group size, budget, or notes.',
                              style: TextStyle(fontSize: 12, color: AppColors.muted),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed: busy ? null : () => Navigator.of(context).pop(),
                        icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1, color: AppColors.line),
                Expanded(
                  child: ListView(
                    controller: scrollController,
                    padding: EdgeInsets.fromLTRB(
                      20,
                      16,
                      20,
                      MediaQuery.of(ctx).viewInsets.bottom + 20,
                    ),
                    children: [
                      TextField(
                        controller: _nameCtrl,
                        enabled: !busy,
                        maxLength: 120,
                        decoration: const InputDecoration(
                          labelText: 'Trip Name',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _destCtrl,
                        enabled: !busy,
                        maxLength: 120,
                        decoration: const InputDecoration(
                          labelText: 'Destination',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _originCtrl,
                        enabled: !busy,
                        maxLength: 120,
                        decoration: const InputDecoration(
                          labelText: 'Starting Location',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _startCtrl,
                              enabled: !busy,
                              readOnly: true,
                              onTap: busy
                                  ? null
                                  : () => _pickDate(
                                        _startCtrl,
                                        minIso: AppFormatters.getUtcTodayIsoDate(),
                                      ),
                              decoration: const InputDecoration(
                                labelText: 'Start Date',
                                suffixIcon: Icon(Icons.calendar_today_outlined, size: 17),
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: TextField(
                              controller: _endCtrl,
                              enabled: !busy,
                              readOnly: true,
                              onTap: busy
                                  ? null
                                  : () => _pickDate(
                                        _endCtrl,
                                        minIso: _startCtrl.text.trim().isNotEmpty
                                            ? _startCtrl.text.trim()
                                            : null,
                                      ),
                              decoration: const InputDecoration(
                                labelText: 'End Date',
                                suffixIcon: Icon(Icons.calendar_today_outlined, size: 17),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _membersCtrl,
                              enabled: !busy,
                              keyboardType: TextInputType.number,
                              decoration: InputDecoration(
                                labelText: 'Travellers',
                                helperText: 'Min $_acceptedCount joined',
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: TextField(
                              controller: _budgetCtrl,
                              enabled: !busy,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(
                                labelText: 'Budget / Person (₹)',
                                helperText: '₹1 – ₹10,00,000',
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _descCtrl,
                        enabled: !busy,
                        maxLines: 3,
                        maxLength: 1000,
                        decoration: const InputDecoration(
                          labelText: 'Trip Description & Notes',
                          hintText:
                              'Share key goals, must-see spots, pace, or group notes...',
                        ),
                      ),
                      if (_hasItinerary && _itineraryAffectingChanged) ...[
                        const SizedBox(height: 10),
                        const StatusBanner(
                          message:
                              'Itinerary-affecting changes detected: changing destination, starting location, dates, or budget invalidates existing approvals so members can review the updated plan.',
                          tone: BannerTone.warning,
                        ),
                      ],
                      if (_requiresReopen) ...[
                        const SizedBox(height: 10),
                        Material(
                          color: const Color(0xFFFFF1F2),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                            side: const BorderSide(color: Color(0xFFFECDD3)),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: CheckboxListTile(
                            value: _reopenConfirmed,
                            activeColor: AppColors.primaryBlue,
                            controlAffinity: ListTileControlAffinity.leading,
                            title: const Text(
                              'Reopen finalized itinerary',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF9F1239),
                              ),
                            ),
                            subtitle: const Text(
                              'Preserve the finalized itinerary in version history and clear current approvals so these edits can be applied.',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: Color(0xFF9F1239),
                                height: 1.35,
                              ),
                            ),
                            onChanged: busy
                                ? null
                                : (val) => setState(
                                      () => _reopenConfirmed = val ?? false,
                                    ),
                          ),
                        ),
                      ],
                      if (_error.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        StatusBanner(message: _error, tone: BannerTone.error),
                      ],
                      const SizedBox(height: 18),
                      WanderlyButton(
                        label: 'Save Changes',
                        loadingLabel: 'Saving...',
                        isLoading: _savingMode == 'save',
                        variant: showRegenerate
                            ? WanderlyButtonVariant.outline
                            : WanderlyButtonVariant.primary,
                        height: 46,
                        onPressed: busy ? null : () => _submit(regenerate: false),
                      ),
                      if (showRegenerate) ...[
                        const SizedBox(height: 10),
                        WanderlyButton(
                          label: 'Save & Regenerate Itinerary',
                          loadingLabel: 'Saving & Regenerating...',
                          isLoading: _savingMode == 'regenerate',
                          iconLeft: Icons.auto_awesome_rounded,
                          height: 46,
                          onPressed: busy ? null : () => _submit(regenerate: true),
                        ),
                      ],
                      const SizedBox(height: 8),
                      Center(
                        child: TextButton(
                          onPressed: busy ? null : () => Navigator.of(context).pop(),
                          child: const Text('Cancel'),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
