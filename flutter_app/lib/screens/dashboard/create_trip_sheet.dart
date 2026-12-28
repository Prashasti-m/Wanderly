import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../models/trip_model.dart';
import '../../providers/dashboard_provider.dart';
import '../../services/api_client.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_text_field.dart';

class CreateTripSheet extends StatefulWidget {
  final String? initialDestination;

  const CreateTripSheet({super.key, this.initialDestination});

  static Future<TripModel?> show(
    BuildContext context, {
    String? initialDestination,
  }) {
    return showModalBottomSheet<TripModel>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (_) => CreateTripSheet(initialDestination: initialDestination),
    );
  }

  @override
  State<CreateTripSheet> createState() => _CreateTripSheetState();
}

class _CreateTripSheetState extends State<CreateTripSheet> {
  final _nameController = TextEditingController();
  final _originController = TextEditingController();
  final _destController = TextEditingController();
  final _budgetController = TextEditingController(text: '15000');

  late DateTime _startDate;
  late DateTime _endDate;
  int _memberCount = 4;
  String _selectedVibe = TripModel.travelVibes.first;
  final Set<String> _selectedInterests = {'Street Food', 'Photography'};

  String? _error;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    final initialDest = widget.initialDestination?.trim() ?? '';
    if (initialDest.isNotEmpty) {
      _destController.text = initialDest;
    }
    final now = DateTime.now();
    _startDate = DateTime(now.year, now.month, now.day).add(const Duration(days: 14));
    _endDate = _startDate.add(const Duration(days: 4));
  }

  @override
  void dispose() {
    _nameController.dispose();
    _originController.dispose();
    _destController.dispose();
    _budgetController.dispose();
    super.dispose();
  }

  Future<void> _pickDate({required bool isStart}) async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final initial = isStart ? _startDate : (_endDate.isBefore(_startDate) ? _startDate : _endDate);
    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isBefore(today) ? today : initial,
      firstDate: isStart ? today : _startDate,
      lastDate: today.add(const Duration(days: 730)),
    );
    if (picked == null) return;
    setState(() {
      if (isStart) {
        _startDate = picked;
        if (_endDate.isBefore(picked)) {
          _endDate = picked.add(const Duration(days: 2));
        }
      } else {
        _endDate = picked;
      }
      _error = null;
    });
  }

  Future<void> _submit() async {
    if (_isSubmitting) return;
    final name = _nameController.text.trim();
    final origin = _originController.text.trim();
    final dest = _destController.text.trim();
    final budget = int.tryParse(_budgetController.text.trim());

    if (name.isEmpty) {
      setState(() => _error = 'Please enter a trip name.');
      return;
    }
    if (origin.isEmpty) {
      setState(() => _error = 'Please enter your starting location.');
      return;
    }
    if (dest.isEmpty) {
      setState(() => _error = 'Please enter your destination.');
      return;
    }
    if (budget == null || budget <= 0 || budget > 1000000) {
      setState(() => _error = 'Enter a whole-rupee budget between ₹1 and ₹10,00,000.');
      return;
    }
    if (_selectedInterests.isEmpty) {
      setState(() => _error = 'Select at least one travel interest.');
      return;
    }

    setState(() {
      _isSubmitting = true;
      _error = null;
    });

    final isoFmt = DateFormat('yyyy-MM-dd');
    try {
      final created = await context.read<DashboardProvider>().createTrip(
            name: name,
            startingLocation: origin,
            destination: dest,
            startDate: isoFmt.format(_startDate),
            endDate: isoFmt.format(_endDate),
            memberCount: _memberCount,
            budgetPerPerson: budget,
            vibe: _selectedVibe,
            interests: _selectedInterests.toList(),
          );
      if (mounted) Navigator.of(context).pop(created);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Unable to create trip right now. Please try again.');
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final displayFmt = DateFormat('MMM d, yyyy');

    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.88,
        minChildSize: 0.6,
        maxChildSize: 0.95,
        builder: (context, scrollController) => Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 42,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.subtle.withValues(alpha: 0.45),
                borderRadius: BorderRadius.circular(99),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 16, 8),
              child: Row(
                children: [
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Create New Trip',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: AppColors.ink,
                          ),
                        ),
                        Text(
                          'Launch a shared group workspace',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: _isSubmitting ? null : () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded, color: AppColors.muted),
                  ),
                ],
              ),
            ),
            const Divider(),
            Expanded(
              child: ListView(
                controller: scrollController,
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
                children: [
                  if (_error != null) ...[
                    StatusBanner(
                      message: _error!,
                      tone: BannerTone.error,
                      onDismiss: () => setState(() => _error = null),
                    ),
                    const SizedBox(height: 14),
                  ],
                  WanderlyTextField(
                    controller: _nameController,
                    label: 'Trip Name',
                    hint: 'e.g. Goa Monsoon Escape',
                    prefixIcon: Icons.luggage_outlined,
                    enabled: !_isSubmitting,
                  ),
                  const SizedBox(height: 12),
                  WanderlyTextField(
                    controller: _originController,
                    label: 'Starting Location',
                    hint: 'e.g. Hyderabad, India',
                    prefixIcon: Icons.my_location_outlined,
                    enabled: !_isSubmitting,
                  ),
                  const SizedBox(height: 12),
                  WanderlyTextField(
                    controller: _destController,
                    label: 'Destination',
                    hint: 'e.g. Goa, India',
                    prefixIcon: Icons.location_on_outlined,
                    enabled: !_isSubmitting,
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: _DatePickerTile(
                          label: 'Start Date',
                          value: displayFmt.format(_startDate),
                          onTap: _isSubmitting ? null : () => _pickDate(isStart: true),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _DatePickerTile(
                          label: 'End Date',
                          value: displayFmt.format(_endDate),
                          onTap: _isSubmitting ? null : () => _pickDate(isStart: false),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: WanderlyTextField(
                          controller: _budgetController,
                          label: 'Budget / Person (₹)',
                          hint: '15000',
                          prefixIcon: Icons.currency_rupee_rounded,
                          keyboardType: TextInputType.number,
                          enabled: !_isSubmitting,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Group Size',
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Container(
                              height: 48,
                              padding: const EdgeInsets.symmetric(horizontal: 6),
                              decoration: BoxDecoration(
                                color: AppColors.white,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: AppColors.line),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  IconButton(
                                    onPressed: _isSubmitting || _memberCount <= 1
                                        ? null
                                        : () => setState(() => _memberCount--),
                                    icon: const Icon(Icons.remove_rounded, size: 18),
                                  ),
                                  Text(
                                    '$_memberCount',
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.ink,
                                    ),
                                  ),
                                  IconButton(
                                    onPressed: _isSubmitting || _memberCount >= 30
                                        ? null
                                        : () => setState(() => _memberCount++),
                                    icon: const Icon(Icons.add_rounded, size: 18),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Travel Vibe',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.ink),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final vibe in TripModel.travelVibes)
                        ChoiceChip(
                          label: Text(vibe),
                          selected: _selectedVibe == vibe,
                          onSelected: _isSubmitting
                              ? null
                              : (_) => setState(() => _selectedVibe = vibe),
                          selectedColor: AppColors.lightBlue,
                          backgroundColor: AppColors.white,
                          side: BorderSide(
                            color: _selectedVibe == vibe
                                ? AppColors.primaryBlue
                                : AppColors.line,
                          ),
                          labelStyle: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: _selectedVibe == vibe
                                ? AppColors.navy
                                : AppColors.muted,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Travel Interests',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.ink),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final interest in TripModel.travelInterests)
                        FilterChip(
                          label: Text(interest),
                          selected: _selectedInterests.contains(interest),
                          onSelected: _isSubmitting
                              ? null
                              : (selected) {
                                  setState(() {
                                    if (selected) {
                                      _selectedInterests.add(interest);
                                    } else {
                                      _selectedInterests.remove(interest);
                                    }
                                    _error = null;
                                  });
                                },
                          selectedColor: AppColors.tealSoft,
                          checkmarkColor: AppColors.tealConfirmed,
                          backgroundColor: AppColors.white,
                          side: BorderSide(
                            color: _selectedInterests.contains(interest)
                                ? AppColors.tealConfirmed
                                : AppColors.line,
                          ),
                          labelStyle: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: _selectedInterests.contains(interest)
                                ? AppColors.tealConfirmed
                                : AppColors.muted,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 22),
                  WanderlyButton(
                    label: 'Create Trip Workspace',
                    loadingLabel: 'Creating trip...',
                    isLoading: _isSubmitting,
                    iconRight: Icons.arrow_forward_rounded,
                    height: 52,
                    onPressed: _submit,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DatePickerTile extends StatelessWidget {
  final String label;
  final String value;
  final VoidCallback? onTap;

  const _DatePickerTile({
    required this.label,
    required this.value,
    this.onTap,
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
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(14),
          child: Container(
            height: 48,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.line),
            ),
            child: Row(
              children: [
                const Icon(Icons.calendar_today_outlined, size: 16, color: AppColors.primaryBlue),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
