import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../models/packing_model.dart';
import '../../../models/trip_model.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';

class TripPackingTab extends StatefulWidget {
  final TripModel trip;

  const TripPackingTab({super.key, required this.trip});

  @override
  State<TripPackingTab> createState() => _TripPackingTabState();
}

class _TripPackingTabState extends State<TripPackingTab> {
  final _itemNameController = TextEditingController();
  String _selectedCategory = PackingItemModel.categories.first;
  bool _onlyUnpacked = false;
  String _formError = '';

  @override
  void dispose() {
    _itemNameController.dispose();
    super.dispose();
  }

  ({String text, Color bg, Color fg, Color border}) _weatherBadge(String source) {
    return switch (source) {
      'live_forecast' => (
          text: 'Live Forecast',
          bg: AppColors.successBg,
          fg: AppColors.success,
          border: const Color(0xFFA7F3D0),
        ),
      'mixed_forecast_and_seasonal' => (
          text: 'Forecast + Multi-Year Climate',
          bg: AppColors.softBlue,
          fg: AppColors.primaryBlue,
          border: AppColors.skyBlue.withValues(alpha: 0.45),
        ),
      'historical_seasonal_average' => (
          text: 'Historical Seasonal Average',
          bg: const Color(0xFFFFFBEB),
          fg: const Color(0xFF92400E),
          border: const Color(0xFFFDE68A),
        ),
      _ => (
          text: 'Weather Unavailable · General Guide',
          bg: AppColors.surface,
          fg: AppColors.muted,
          border: AppColors.line,
        ),
    };
  }

  ({String label, Color bg, Color fg}) _sourceTag(String source) {
    return switch (source) {
      'weather' => (
          label: 'Weather',
          bg: AppColors.successBg,
          fg: AppColors.success,
        ),
      'climate' => (
          label: 'Climate',
          bg: const Color(0xFFFFFBEB),
          fg: AppColors.amberText,
        ),
      'activity' => (
          label: 'Activity',
          bg: AppColors.lightBlue,
          fg: AppColors.primaryBlue,
        ),
      'ai' => (
          label: 'AI Tip',
          bg: const Color(0xFFF5F3FF),
          fg: const Color(0xFF6D28D9),
        ),
      'user' => (
          label: 'Custom',
          bg: AppColors.surface,
          fg: AppColors.ink,
        ),
      _ => (
          label: 'Essential',
          bg: AppColors.softBlue,
          fg: AppColors.primaryBlue,
        ),
    };
  }

  IconData _categoryIcon(String category) {
    return switch (category) {
      'Clothing' => Icons.checkroom_outlined,
      'Electronics' => Icons.smartphone_outlined,
      'Personal Care' => Icons.auto_awesome_outlined,
      'Documents' => Icons.description_outlined,
      _ => Icons.work_outline_rounded,
    };
  }

  Future<void> _handleAdd(TripDetailsProvider details) async {
    final trimmed = _itemNameController.text.replaceAll(RegExp(r'\s+'), ' ').trim();
    if (trimmed.length < 2) {
      setState(() => _formError = 'Enter at least 2 characters for the packing item.');
      return;
    }
    setState(() => _formError = '');
    final ok = await details.addPackingItem(
      name: trimmed,
      category: _selectedCategory,
    );
    if (ok && mounted) {
      _itemNameController.clear();
    }
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final trip = widget.trip;
    final isReadOnly = trip.isCompleted;
    final items = trip.packingList;
    final packedCount = items.where((i) => i.packed).length;
    final progress = items.isNotEmpty ? ((packedCount / items.length) * 100).round() : 0;
    final weatherMeta = trip.weatherMeta;
    final badge = _weatherBadge(weatherMeta.source);

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => details.loadTrip(trip.id, refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          if (details.actionError.isNotEmpty) ...[
            StatusBanner(
              message: details.actionError,
              tone: BannerTone.error,
              onDismiss: details.clearActionMessages,
            ),
            const SizedBox(height: 12),
          ],
          if (details.actionSuccess.isNotEmpty) ...[
            StatusBanner(
              message: details.actionSuccess,
              tone: BannerTone.success,
              onDismiss: details.clearActionMessages,
            ),
            const SizedBox(height: 12),
          ],

          // Weather + Progress Header Card
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppColors.lightBlue.withValues(alpha: 0.6),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.cloud_outlined, size: 14, color: AppColors.primaryBlue),
                          SizedBox(width: 5),
                          Text(
                            'Weather-Aware Checklist',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                      decoration: BoxDecoration(
                        color: badge.bg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: badge.border),
                      ),
                      child: Text(
                        badge.text,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: badge.fg,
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
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Smart Packing List',
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            trip.weatherSummary.trim().isNotEmpty
                                ? trip.weatherSummary.trim()
                                : 'Tailored to destination climate and planned activities.',
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.muted,
                              height: 1.4,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          '$progress%',
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryBlue,
                          ),
                        ),
                        Text(
                          '$packedCount/${items.length} packed',
                          style: const TextStyle(
                            fontSize: 11.5,
                            color: AppColors.subtle,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                if (weatherMeta.hasTemps) ...[
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      _WeatherChip(
                        icon: Icons.thermostat_outlined,
                        color: AppColors.primaryBlue,
                        label:
                            '${weatherMeta.tempMinC!.round()}°C – ${weatherMeta.tempMaxC!.round()}°C',
                      ),
                      if (weatherMeta.rainProbabilityMax != null ||
                          weatherMeta.precipitationMm != null)
                        _WeatherChip(
                          icon: Icons.water_drop_outlined,
                          color: Colors.lightBlue.shade700,
                          label: weatherMeta.rainProbabilityMax != null
                              ? '${weatherMeta.rainProbabilityMax!.round()}% rain chance'
                              : '${weatherMeta.precipitationMm} mm/day avg',
                        ),
                      if (weatherMeta.uvIndexMax != null)
                        _WeatherChip(
                          icon: Icons.wb_sunny_outlined,
                          color: AppColors.amberAccent,
                          label: 'UV ${weatherMeta.uvIndexMax}',
                        ),
                      if (weatherMeta.windSpeedMaxKmh != null)
                        _WeatherChip(
                          icon: Icons.air_rounded,
                          color: AppColors.muted,
                          label: '${weatherMeta.windSpeedMaxKmh!.round()} km/h',
                        ),
                    ],
                  ),
                ],
                const SizedBox(height: 12),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: items.isNotEmpty ? (packedCount / items.length).clamp(0.0, 1.0) : 0,
                    minHeight: 9,
                    backgroundColor: AppColors.softBlue,
                    valueColor: const AlwaysStoppedAnimation<Color>(AppColors.primaryBlue),
                  ),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 12,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (!isReadOnly)
                      WanderlyButton(
                        label: 'Refresh Weather & Packing',
                        loadingLabel: 'Refreshing...',
                        isLoading: details.isRefreshingPacking,
                        iconLeft: Icons.refresh_rounded,
                        variant: WanderlyButtonVariant.secondary,
                        fullWidth: false,
                        height: 38,
                        borderRadius: 11,
                        onPressed: details.isRefreshingPacking
                            ? null
                            : () => details.refreshPackingList(enrich: true),
                      ),
                    if (weatherMeta.attribution.trim().isNotEmpty)
                      Text(
                        'Data: ${weatherMeta.attribution}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.subtle,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Add Packing Item Card or Archived Notice
          if (isReadOnly)
            WanderlyCard(
              color: AppColors.surface,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Packing List Archived',
                    style: TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'This trip is completed. Your packing checklist is saved in read-only mode.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                  ),
                  const SizedBox(height: 8),
                  CheckboxListTile(
                    value: _onlyUnpacked,
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    activeColor: AppColors.tealConfirmed,
                    controlAffinity: ListTileControlAffinity.leading,
                    title: const Text(
                      'Show unpacked items only',
                      style: TextStyle(fontSize: 13, color: AppColors.ink),
                    ),
                    onChanged: (v) => setState(() => _onlyUnpacked = v ?? false),
                  ),
                ],
              ),
            )
          else
            WanderlyCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Add Packing Item',
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                      Text(
                        'Synced with group',
                        style: TextStyle(fontSize: 11, color: AppColors.subtle),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  if (_formError.isNotEmpty) ...[
                    Text(
                      _formError,
                      style: const TextStyle(fontSize: 12, color: AppColors.error),
                    ),
                    const SizedBox(height: 8),
                  ],
                  TextField(
                    controller: _itemNameController,
                    enabled: !details.isMutating,
                    textInputAction: TextInputAction.done,
                    onChanged: (_) {
                      if (_formError.isNotEmpty) setState(() => _formError = '');
                    },
                    onSubmitted: (_) => _handleAdd(details),
                    decoration: const InputDecoration(
                      hintText: 'e.g., Polarized sunglasses',
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _selectedCategory,
                          isExpanded: true,
                          decoration: const InputDecoration(),
                          items: PackingItemModel.categories
                              .map(
                                (cat) => DropdownMenuItem<String>(
                                  value: cat,
                                  child: Text(cat, overflow: TextOverflow.ellipsis),
                                ),
                              )
                              .toList(),
                          onChanged: details.isMutating
                              ? null
                              : (val) {
                                  if (val != null) setState(() => _selectedCategory = val);
                                },
                        ),
                      ),
                      const SizedBox(width: 10),
                      WanderlyButton(
                        label: 'Add',
                        iconLeft: Icons.add_rounded,
                        fullWidth: false,
                        height: 48,
                        borderRadius: 12,
                        onPressed:
                            details.isMutating ? null : () => _handleAdd(details),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  CheckboxListTile(
                    value: _onlyUnpacked,
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    activeColor: AppColors.primaryBlue,
                    controlAffinity: ListTileControlAffinity.leading,
                    title: const Text(
                      'Show unpacked items only',
                      style: TextStyle(fontSize: 13, color: AppColors.ink),
                    ),
                    onChanged: (v) => setState(() => _onlyUnpacked = v ?? false),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 16),

          // Categorized Checklist Cards
          for (final cat in PackingItemModel.categories) ...[
            Builder(
              builder: (_) {
                final allCatItems = items.where((i) => i.category == cat).toList();
                final catPacked = allCatItems.where((i) => i.packed).length;
                final visibleItems = _onlyUnpacked
                    ? allCatItems.where((i) => !i.packed).toList()
                    : allCatItems;

                return WanderlyCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: AppColors.primaryBlue.withValues(alpha: 0.1),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Icon(
                              _categoryIcon(cat),
                              size: 18,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              cat,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                          Text(
                            '$catPacked/${allCatItems.length}',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.subtle,
                            ),
                          ),
                        ],
                      ),
                      const Divider(height: 20, color: AppColors.line),
                      if (visibleItems.isEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          child: Center(
                            child: Text(
                              _onlyUnpacked && allCatItems.isNotEmpty
                                  ? 'Everything in this category is packed!'
                                  : 'No items in this category yet.',
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.subtle,
                              ),
                            ),
                          ),
                        )
                      else
                        for (final item in visibleItems) ...[
                          Builder(
                            builder: (_) {
                              final tag = _sourceTag(item.source);
                              final busy = details.isPackingItemBusy(item.id);
                              return Padding(
                                padding: const EdgeInsets.symmetric(vertical: 4),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    InkWell(
                                      borderRadius: BorderRadius.circular(8),
                                      onTap: (isReadOnly || busy)
                                          ? null
                                          : () => details.togglePackingItem(
                                                itemId: item.id,
                                                packed: !item.packed,
                                              ),
                                      child: Padding(
                                        padding: const EdgeInsets.only(top: 2, right: 10),
                                        child: AnimatedContainer(
                                          duration: const Duration(milliseconds: 150),
                                          width: 22,
                                          height: 22,
                                          decoration: BoxDecoration(
                                            color: item.packed
                                                ? AppColors.primaryBlue
                                                : AppColors.white,
                                            borderRadius: BorderRadius.circular(6),
                                            border: Border.all(
                                              color: item.packed
                                                  ? AppColors.primaryBlue
                                                  : AppColors.subtle,
                                              width: 1.5,
                                            ),
                                          ),
                                          child: item.packed
                                              ? const Icon(
                                                  Icons.check_rounded,
                                                  size: 15,
                                                  color: AppColors.white,
                                                )
                                              : null,
                                        ),
                                      ),
                                    ),
                                    Expanded(
                                      child: InkWell(
                                        borderRadius: BorderRadius.circular(8),
                                        onTap: (isReadOnly || busy)
                                            ? null
                                            : () => details.togglePackingItem(
                                                  itemId: item.id,
                                                  packed: !item.packed,
                                                ),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              item.name,
                                              style: TextStyle(
                                                fontSize: 13.5,
                                                fontWeight: FontWeight.w600,
                                                color: item.packed
                                                    ? AppColors.subtle
                                                    : AppColors.ink,
                                                decoration: item.packed
                                                    ? TextDecoration.lineThrough
                                                    : null,
                                              ),
                                            ),
                                            const SizedBox(height: 3),
                                            Wrap(
                                              spacing: 6,
                                              runSpacing: 4,
                                              crossAxisAlignment:
                                                  WrapCrossAlignment.center,
                                              children: [
                                                Container(
                                                  padding: const EdgeInsets.symmetric(
                                                    horizontal: 6,
                                                    vertical: 2,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: tag.bg,
                                                    borderRadius:
                                                        BorderRadius.circular(5),
                                                  ),
                                                  child: Text(
                                                    tag.label,
                                                    style: TextStyle(
                                                      fontSize: 10,
                                                      fontWeight: FontWeight.w700,
                                                      color: tag.fg,
                                                    ),
                                                  ),
                                                ),
                                                if (item.reason.trim().isNotEmpty)
                                                  Text(
                                                    item.reason.trim(),
                                                    style: const TextStyle(
                                                      fontSize: 11,
                                                      color: AppColors.subtle,
                                                    ),
                                                  ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    if (!isReadOnly)
                                      IconButton(
                                        tooltip: 'Remove ${item.name}',
                                        visualDensity: VisualDensity.compact,
                                        onPressed: busy
                                            ? null
                                            : () => details.removePackingItem(
                                                  item.id,
                                                  itemName: item.name,
                                                ),
                                        icon: busy
                                            ? const SizedBox(
                                                width: 14,
                                                height: 14,
                                                child: CircularProgressIndicator(
                                                  strokeWidth: 2,
                                                ),
                                              )
                                            : const Icon(
                                                Icons.delete_outline_rounded,
                                                size: 18,
                                                color: AppColors.subtle,
                                              ),
                                      ),
                                  ],
                                ),
                              );
                            },
                          ),
                        ],
                    ],
                  ),
                );
              },
            ),
            const SizedBox(height: 12),
          ],
        ],
      ),
    );
  }
}

class _WeatherChip extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;

  const _WeatherChip({
    required this.icon,
    required this.color,
    required this.label,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.line),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: 5),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: AppColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}
