import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/trip_model.dart';
import 'status_banner.dart';
import 'wanderly_button.dart';

/// Mobile bottom-sheet port of `frontend/src/features/trips/DuplicateTripModal.jsx`.
class DuplicateTripSheet extends StatefulWidget {
  final TripModel trip;
  final Future<TripModel> Function({
    required String name,
    required String startDate,
    required String endDate,
  }) onConfirm;

  const DuplicateTripSheet({
    super.key,
    required this.trip,
    required this.onConfirm,
  });

  static Future<TripModel?> show(
    BuildContext context, {
    required TripModel trip,
    required Future<TripModel> Function({
      required String name,
      required String startDate,
      required String endDate,
    }) onConfirm,
  }) {
    return showModalBottomSheet<TripModel>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => DuplicateTripSheet(
        trip: trip,
        onConfirm: onConfirm,
      ),
    );
  }

  @override
  State<DuplicateTripSheet> createState() => _DuplicateTripSheetState();
}

class _DuplicateTripSheetState extends State<DuplicateTripSheet> {
  late final TextEditingController _nameCtrl;
  late final TextEditingController _startCtrl;
  late final TextEditingController _endCtrl;
  bool _submitting = false;
  String _error = '';

  @override
  void initState() {
    super.initState();
    final today = AppFormatters.getUtcTodayIsoDate();
    final duration = AppFormatters.getTripDurationDays(
      widget.trip.startDate,
      widget.trip.endDate,
    );
    _nameCtrl = TextEditingController(text: '${widget.trip.name} (Copy)');
    _startCtrl = TextEditingController(text: today);
    _endCtrl = TextEditingController(
      text: AppFormatters.addDaysToIsoDate(today, duration > 1 ? duration - 1 : 0),
    );
    _startCtrl.addListener(_onDateChanged);
    _endCtrl.addListener(_onDateChanged);
  }

  void _onDateChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _startCtrl.dispose();
    _endCtrl.dispose();
    super.dispose();
  }

  int get _durationDays {
    final s = _startCtrl.text.trim();
    final e = _endCtrl.text.trim();
    if (s.isEmpty || e.isEmpty || e.compareTo(s) < 0) return 0;
    return AppFormatters.getTripDurationDays(s, e);
  }

  Future<void> _pickDate(TextEditingController ctrl, {String? minIso}) async {
    final initial = DateTime.tryParse(ctrl.text.trim()) ?? DateTime.now();
    final minDate = minIso != null ? DateTime.tryParse(minIso) : null;
    final firstDate = minDate ?? DateTime.now().toUtc();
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
    ctrl.text = iso;
    if (ctrl == _startCtrl &&
        _endCtrl.text.trim().isNotEmpty &&
        _endCtrl.text.trim().compareTo(iso) < 0) {
      _endCtrl.text = iso;
    }
    setState(() => _error = '');
  }

  Future<void> _handleSubmit() async {
    final name = _nameCtrl.text.trim();
    final start = _startCtrl.text.trim();
    final end = _endCtrl.text.trim();

    if (name.isEmpty) {
      setState(() => _error = 'Enter a name for the new trip.');
      return;
    }
    if (start.isEmpty || end.isEmpty) {
      setState(() => _error = 'Select both start and end dates.');
      return;
    }
    if (end.compareTo(start) < 0) {
      setState(() => _error = 'End date cannot be earlier than start date.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = '';
    });

    try {
      final created = await widget.onConfirm(
        name: name,
        startDate: start,
        endDate: end,
      );
      if (!mounted) return;
      Navigator.of(context).pop(created);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.toString().replaceFirst('ApiException', '').trim();
        if (_error.isEmpty) _error = 'Unable to duplicate this trip.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final days = _durationDays;

    return PopScope(
      canPop: !_submitting,
      child: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(
            20,
            18,
            20,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Duplicate / Plan Again',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: AppColors.ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Create a fresh Draft trip based on ${widget.trip.destination}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed:
                        _submitting ? null : () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFF0F9FC),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: AppColors.teal.withValues(alpha: 0.2),
                  ),
                ),
                child: const Text(
                  'Copies the destination, your preferences, and itinerary schedule into a separate Draft trip. Old expenses, members, and invitations are not copied, and the original trip stays unchanged.',
                  style: TextStyle(
                    fontSize: 12,
                    color: AppColors.ink,
                    height: 1.4,
                  ),
                ),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _nameCtrl,
                enabled: !_submitting,
                maxLength: 120,
                onChanged: (_) => setState(() => _error = ''),
                decoration: const InputDecoration(
                  labelText: 'New Trip Name',
                  counterText: '',
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _startCtrl,
                      enabled: !_submitting,
                      readOnly: true,
                      onTap: _submitting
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
                      enabled: !_submitting,
                      readOnly: true,
                      onTap: _submitting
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
              if (days > 0) ...[
                const SizedBox(height: 8),
                Row(
                  children: [
                    const Icon(Icons.calendar_month_outlined,
                        size: 14, color: AppColors.teal),
                    const SizedBox(width: 5),
                    Text(
                      '$days ${days == 1 ? 'day' : 'days'} selected',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ],
              if (_error.isNotEmpty) ...[
                const SizedBox(height: 12),
                StatusBanner(message: _error, tone: BannerTone.error),
              ],
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: WanderlyButton(
                      label: 'Cancel',
                      variant: WanderlyButtonVariant.outline,
                      height: 44,
                      onPressed:
                          _submitting ? null : () => Navigator.of(context).pop(),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: WanderlyButton(
                      label: 'Create Draft Trip',
                      loadingLabel: 'Creating...',
                      isLoading: _submitting,
                      iconLeft: Icons.copy_rounded,
                      height: 44,
                      onPressed: _submitting ? null : _handleSubmit,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
