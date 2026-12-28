import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/split_calculator.dart';
import '../../../models/expense_model.dart';
import '../../../models/trip_model.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/budget_stat_card.dart';
import '../../../widgets/confirm_dialog.dart';
import '../../../widgets/empty_state_view.dart';
import '../../../widgets/member_avatar.dart';
import '../../../widgets/status_banner.dart';
import '../../../widgets/wanderly_button.dart';
import '../../../widgets/wanderly_card.dart';

class TripExpensesTab extends StatelessWidget {
  final TripModel trip;

  const TripExpensesTab({super.key, required this.trip});

  static const List<Color> _chartColors = [
    AppColors.primaryBlue,
    AppColors.teal,
    AppColors.amberAccent,
    AppColors.navy,
    AppColors.skyBlue,
    Color(0xFF8E9AAF),
  ];

  String _firstName(String name) {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return 'Member';
    return trimmed.split(RegExp(r'\s+')).first;
  }

  TripMember? _findMember(String rawId) {
    for (final m in trip.members) {
      if (m.expenseMemberId == rawId || m.id == rawId) return m;
    }
    return null;
  }

  Future<void> _openExpenseSheet(
    BuildContext context, {
    required TripDetailsProvider details,
    ExpenseModel? existing,
  }) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (_) => _ExpenseFormSheet(
        trip: trip,
        details: details,
        existing: existing,
      ),
    );
  }

  Future<void> _confirmDelete(
    BuildContext context, {
    required TripDetailsProvider details,
    required ExpenseModel expense,
  }) async {
    final confirmed = await WanderlyConfirmDialog.show(
      context,
      title: 'Delete expense?',
      message:
          'Remove "${expense.title}" (${AppFormatters.formatCurrency(expense.amount)}) from this trip? Balances will recalculate automatically.',
      confirmLabel: 'Delete',
      destructive: true,
    );
    if (!confirmed || !context.mounted) return;
    await details.deleteExpense(expense.id);
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final split = SplitCalculator.calculate(trip.members, trip.expenses);
    final memberCount = trip.memberCount;
    final groupBudget = trip.totalGroupBudget > 0
        ? trip.totalGroupBudget
        : trip.budgetPerPerson * memberCount;
    final remainingBudget = groupBudget - split.totalSpent;
    final avgPerPerson = memberCount > 0 ? split.totalSpent / memberCount : 0;

    final categoryTotals = <String, double>{};
    for (final expense in trip.expenses) {
      final cat = expense.category.trim().isNotEmpty ? expense.category : 'Other';
      categoryTotals[cat] = (categoryTotals[cat] ?? 0) + expense.amount;
    }
    final categoryEntries = categoryTotals.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final maxCategoryTotal =
        categoryEntries.isNotEmpty ? categoryEntries.first.value : 0.0;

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

          // Header Action Card
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Group Budget & Cost Split',
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          SizedBox(height: 2),
                          Text(
                            'Track shared costs and minimal settlements.',
                            style: TextStyle(
                              fontSize: 12.5,
                              color: AppColors.muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (trip.isCompleted)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: AppColors.line),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.lock_outline_rounded, size: 14, color: AppColors.muted),
                            SizedBox(width: 4),
                            Text(
                              'Read-only',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
                if (!trip.isCompleted) ...[
                  const SizedBox(height: 14),
                  WanderlyButton(
                    label: 'Add Expense',
                    iconLeft: Icons.add_rounded,
                    height: 44,
                    onPressed: details.isMutating || trip.members.isEmpty
                        ? null
                        : () => _openExpenseSheet(context, details: details),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),

          // 2x2 Summary KPI Cards
          Row(
            children: [
              Expanded(
                child: BudgetStatCard(
                  label: 'Group Budget',
                  value: AppFormatters.formatCurrency(groupBudget),
                  subtext: '${trip.submittedPreferencesCount}/$memberCount prefs',
                  icon: Icons.account_balance_wallet_outlined,
                  tone: BudgetCardTone.teal,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: BudgetStatCard(
                  label: 'Total Spent',
                  value: AppFormatters.formatCurrency(split.totalSpent),
                  subtext: '${trip.expenses.length} items logged',
                  icon: Icons.receipt_long_outlined,
                  tone: BudgetCardTone.amber,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: BudgetStatCard(
                  label: 'Remaining',
                  value: AppFormatters.formatCurrency(remainingBudget),
                  subtext: remainingBudget >= 0 ? 'Within target' : 'Over budget',
                  icon: Icons.trending_up_rounded,
                  tone: BudgetCardTone.sky,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: BudgetStatCard(
                  label: 'Avg / Person',
                  value: AppFormatters.formatCurrency(avgPerPerson),
                  subtext: '$memberCount members',
                  icon: Icons.group_outlined,
                  tone: BudgetCardTone.navy,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),

          // Who Owes Whom (Settlements)
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Who Owes Whom (Auto-Split)',
                  style: TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                const Text(
                  'Minimal transfers to settle all group expenses evenly.',
                  style: TextStyle(fontSize: 12, color: AppColors.muted),
                ),
                const SizedBox(height: 12),
                if (split.settlements.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.softBlue,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Row(
                      children: [
                        Icon(
                          Icons.check_circle_outline_rounded,
                          size: 20,
                          color: AppColors.primaryBlue,
                        ),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'Everyone is settled up! No pending transfers.',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  for (var i = 0; i < split.settlements.length; i++) ...[
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.line),
                      ),
                      child: Row(
                        children: [
                          MemberAvatar(
                            name: split.settlements[i].from.name,
                            hexColor: split.settlements[i].from.avatarColor,
                            radius: 15,
                          ),
                          const SizedBox(width: 8),
                          Flexible(
                            child: Text(
                              _firstName(split.settlements[i].from.name),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                          const Padding(
                            padding: EdgeInsets.symmetric(horizontal: 6),
                            child: Icon(
                              Icons.arrow_forward_rounded,
                              size: 16,
                              color: AppColors.subtle,
                            ),
                          ),
                          MemberAvatar(
                            name: split.settlements[i].to.name,
                            hexColor: split.settlements[i].to.avatarColor,
                            radius: 15,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _firstName(split.settlements[i].to.name),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.lightBlue,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              AppFormatters.formatCurrency(
                                split.settlements[i].amount,
                              ),
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryBlue,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (i < split.settlements.length - 1) const SizedBox(height: 8),
                  ],
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Individual Contributions
          if (split.memberBalances.isNotEmpty) ...[
            WanderlyCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Individual Contributions',
                    style: TextStyle(
                      fontSize: 15.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 12),
                  for (var i = 0; i < split.memberBalances.length; i++) ...[
                    _MemberBalanceRow(balance: split.memberBalances[i]),
                    if (i < split.memberBalances.length - 1)
                      const Divider(height: 16, color: AppColors.line),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 16),
          ],

          // Category Breakdown Chart
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Spending by Category',
                  style: TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                const Text(
                  'Visual breakdown of shared group expenses.',
                  style: TextStyle(fontSize: 12, color: AppColors.muted),
                ),
                const SizedBox(height: 14),
                if (categoryEntries.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 18),
                    child: Center(
                      child: Text(
                        'Add an expense to see category analytics.',
                        style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                      ),
                    ),
                  )
                else
                  for (var i = 0; i < categoryEntries.length; i++) ...[
                    _CategoryBarRow(
                      label: categoryEntries[i].key,
                      amount: categoryEntries[i].value,
                      fraction: maxCategoryTotal > 0
                          ? (categoryEntries[i].value / maxCategoryTotal)
                              .clamp(0.0, 1.0)
                          : 0,
                      color: _chartColors[i % _chartColors.length],
                    ),
                    if (i < categoryEntries.length - 1)
                      const SizedBox(height: 12),
                  ],
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Expense History
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Expense History (${trip.expenses.length})',
                  style: const TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 12),
                if (trip.expenses.isEmpty)
                  EmptyStateView(
                    icon: Icons.receipt_long_outlined,
                    title: 'No expenses logged yet',
                    description: trip.isCompleted
                        ? 'No shared expenses were recorded for this completed trip.'
                        : 'Record shared stays, meals, or transport to automatically split costs.',
                    actionLabel: trip.isCompleted ? null : 'Add First Expense',
                    onAction: trip.isCompleted
                        ? null
                        : () => _openExpenseSheet(context, details: details),
                  )
                else
                  for (var i = 0; i < trip.expenses.length; i++) ...[
                    _ExpenseHistoryItem(
                      expense: trip.expenses[i],
                      payer: _findMember(trip.expenses[i].paidById),
                      totalMembers: trip.members.length,
                      readOnly: trip.isCompleted,
                      isDeleting: details.isDeletingExpense(trip.expenses[i].id),
                      onEdit: () => _openExpenseSheet(
                        context,
                        details: details,
                        existing: trip.expenses[i],
                      ),
                      onDelete: () => _confirmDelete(
                        context,
                        details: details,
                        expense: trip.expenses[i],
                      ),
                    ),
                    if (i < trip.expenses.length - 1)
                      const Divider(height: 18, color: AppColors.line),
                  ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MemberBalanceRow extends StatelessWidget {
  final MemberBalance balance;

  const _MemberBalanceRow({required this.balance});

  @override
  Widget build(BuildContext context) {
    final isPositive = balance.netBalance > 0.01;
    final isNegative = balance.netBalance < -0.01;
    final badgeBg = isPositive
        ? AppColors.successBg
        : isNegative
            ? const Color(0xFFFFFBEB)
            : AppColors.surface;
    final badgeFg = isPositive
        ? AppColors.success
        : isNegative
            ? AppColors.amberText
            : AppColors.muted;
    final badgeText = isPositive
        ? '+${AppFormatters.formatCurrency(balance.netBalance)}'
        : isNegative
            ? '-${AppFormatters.formatCurrency(balance.netBalance.abs())}'
            : 'Settled';

    return Row(
      children: [
        MemberAvatar(
          name: balance.member.name,
          hexColor: balance.member.avatarColor,
          radius: 17,
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                balance.member.name.isNotEmpty
                    ? balance.member.name
                    : 'Traveler',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.ink,
                ),
              ),
              Text(
                'Paid ${AppFormatters.formatCurrency(balance.paid)} · Share ${AppFormatters.formatCurrency(balance.fairShare)}',
                style: const TextStyle(fontSize: 11.5, color: AppColors.muted),
              ),
            ],
          ),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: badgeBg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            badgeText,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: badgeFg,
            ),
          ),
        ),
      ],
    );
  }
}

class _CategoryBarRow extends StatelessWidget {
  final String label;
  final double amount;
  final double fraction;
  final Color color;

  const _CategoryBarRow({
    required this.label,
    required this.amount,
    required this.fraction,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.ink,
                ),
              ),
            ),
            Text(
              AppFormatters.formatCurrency(amount),
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(99),
          child: LinearProgressIndicator(
            value: fraction,
            minHeight: 9,
            backgroundColor: AppColors.softBlue,
            valueColor: AlwaysStoppedAnimation<Color>(color),
          ),
        ),
      ],
    );
  }
}

class _ExpenseHistoryItem extends StatelessWidget {
  final ExpenseModel expense;
  final TripMember? payer;
  final int totalMembers;
  final bool readOnly;
  final bool isDeleting;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  const _ExpenseHistoryItem({
    required this.expense,
    required this.payer,
    required this.totalMembers,
    required this.readOnly,
    required this.isDeleting,
    required this.onEdit,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final splitLabel = expense.splitAmongIds.isEmpty ||
            expense.splitAmongIds.length >= totalMembers
        ? 'Split among all'
        : 'Split among ${expense.splitAmongIds.length}';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    expense.title,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.softBlue,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          expense.category,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryBlue,
                          ),
                        ),
                      ),
                      Text(
                        'Paid by ${payer?.name ?? 'Member'} · $splitLabel',
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: AppColors.muted,
                        ),
                      ),
                    ],
                  ),
                  if (expense.date.trim().isNotEmpty) ...[
                    const SizedBox(height: 3),
                    Text(
                      AppFormatters.formatDate(expense.date),
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.subtle,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 10),
            Text(
              AppFormatters.formatCurrency(expense.amount),
              style: const TextStyle(
                fontSize: 14.5,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
          ],
        ),
        if (!readOnly) ...[
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              TextButton.icon(
                onPressed: isDeleting ? null : onEdit,
                icon: const Icon(Icons.edit_outlined, size: 15),
                label: const Text('Edit'),
                style: TextButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  foregroundColor: AppColors.primaryBlue,
                ),
              ),
              const SizedBox(width: 4),
              TextButton.icon(
                onPressed: isDeleting ? null : onDelete,
                icon: isDeleting
                    ? const SizedBox(
                        width: 13,
                        height: 13,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.delete_outline_rounded, size: 15),
                label: const Text('Delete'),
                style: TextButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  foregroundColor: AppColors.error,
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}

class _ExpenseFormSheet extends StatefulWidget {
  final TripModel trip;
  final TripDetailsProvider details;
  final ExpenseModel? existing;

  const _ExpenseFormSheet({
    required this.trip,
    required this.details,
    this.existing,
  });

  @override
  State<_ExpenseFormSheet> createState() => _ExpenseFormSheetState();
}

class _ExpenseFormSheetState extends State<_ExpenseFormSheet> {
  final _titleController = TextEditingController();
  final _amountController = TextEditingController();
  late String _category;
  late String _paidById;
  late Set<String> _splitAmongIds;
  late DateTime _selectedDate;
  String? _error;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    final existing = widget.existing;
    final members = widget.trip.members;
    if (existing != null) {
      _titleController.text = existing.title;
      _amountController.text = existing.amount.round().toString();
      _category = ExpenseModel.categories.contains(existing.category)
          ? existing.category
          : ExpenseModel.categories.first;
      final matchedPayer = members.where(
        (m) => m.expenseMemberId == existing.paidById || m.id == existing.paidById,
      );
      _paidById = matchedPayer.isNotEmpty
          ? matchedPayer.first.expenseMemberId
          : (members.isNotEmpty ? members.first.expenseMemberId : '');
      final validSplit = <String>{};
      for (final rawId in existing.splitAmongIds) {
        final match = members.where(
          (m) => m.expenseMemberId == rawId || m.id == rawId,
        );
        if (match.isNotEmpty) {
          validSplit.add(match.first.expenseMemberId);
        }
      }
      _splitAmongIds = validSplit.isNotEmpty
          ? validSplit
          : members.map((m) => m.expenseMemberId).toSet();
      _selectedDate = DateTime.tryParse(existing.date) ?? DateTime.now();
    } else {
      _category = 'Food & Dining';
      _paidById = members.isNotEmpty ? members.first.expenseMemberId : '';
      _splitAmongIds = members.map((m) => m.expenseMemberId).toSet();
      _selectedDate = DateTime.now();
    }
  }

  @override
  void dispose() {
    _titleController.dispose();
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(now.year - 2),
      lastDate: DateTime(now.year + 2),
    );
    if (picked != null && mounted) {
      setState(() => _selectedDate = picked);
    }
  }

  Future<void> _submit() async {
    if (_submitting) return;
    final title = _titleController.text.trim();
    final amount =
        int.tryParse(_amountController.text.replaceAll(',', '').trim());

    if (title.isEmpty || title.length > 160) {
      setState(() => _error = 'Enter an expense description (1–160 characters).');
      return;
    }
    if (amount == null || amount <= 0 || amount > 1000000) {
      setState(
        () => _error = 'Enter a whole-rupee amount between ₹1 and ₹10,00,000.',
      );
      return;
    }
    if (_paidById.isEmpty) {
      setState(() => _error = 'Select who paid for this expense.');
      return;
    }
    if (_splitAmongIds.isEmpty) {
      setState(
        () => _error = 'Select at least one member to split this expense with.',
      );
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    final isoDate = DateFormat('yyyy-MM-dd').format(_selectedDate);
    final bool ok;
    if (widget.existing != null) {
      ok = await widget.details.updateExpense(
        expenseId: widget.existing!.id,
        title: title,
        category: _category,
        amount: amount,
        paidById: _paidById,
        splitAmongIds: _splitAmongIds.toList(),
        date: isoDate,
      );
    } else {
      ok = await widget.details.addExpense(
        title: title,
        category: _category,
        amount: amount,
        paidById: _paidById,
        splitAmongIds: _splitAmongIds.toList(),
        date: isoDate,
      );
    }

    if (!mounted) return;
    if (ok) {
      Navigator.of(context).pop();
    } else {
      setState(() {
        _submitting = false;
        _error = widget.details.actionError.isNotEmpty
            ? widget.details.actionError
            : 'Unable to save expense.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final members = widget.trip.members;
    final isEdit = widget.existing != null;

    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.84,
        minChildSize: 0.55,
        maxChildSize: 0.94,
        builder: (ctx, scrollController) => Column(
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
              padding: const EdgeInsets.fromLTRB(20, 14, 12, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          isEdit ? 'Edit Expense' : 'Add Expense',
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: AppColors.ink,
                          ),
                        ),
                        const Text(
                          'Split shared costs accurately across members.',
                          style: TextStyle(fontSize: 12, color: AppColors.muted),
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
            ),
            const Divider(),
            Expanded(
              child: ListView(
                controller: scrollController,
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
                children: [
                  if (_error != null) ...[
                    StatusBanner(
                      message: _error!,
                      tone: BannerTone.error,
                      onDismiss: () => setState(() => _error = null),
                    ),
                    const SizedBox(height: 12),
                  ],
                  const Text(
                    'Description',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _titleController,
                    enabled: !_submitting,
                    maxLength: 160,
                    decoration: const InputDecoration(
                      hintText: 'e.g. Beachfront dinner at Anjuna',
                      counterText: '',
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Amount (₹)',
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            const SizedBox(height: 6),
                            TextField(
                              controller: _amountController,
                              enabled: !_submitting,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(
                                hintText: '2400',
                                prefixIcon: Icon(
                                  Icons.currency_rupee_rounded,
                                  size: 18,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Date',
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.ink,
                              ),
                            ),
                            const SizedBox(height: 6),
                            InkWell(
                              onTap: _submitting ? null : _pickDate,
                              borderRadius: BorderRadius.circular(14),
                              child: Container(
                                height: 50,
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 12),
                                decoration: BoxDecoration(
                                  color: AppColors.white,
                                  borderRadius: BorderRadius.circular(14),
                                  border: Border.all(color: AppColors.line),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(
                                      Icons.calendar_today_outlined,
                                      size: 16,
                                      color: AppColors.primaryBlue,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        DateFormat('MMM d, yyyy')
                                            .format(_selectedDate),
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
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Category',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    initialValue: _category,
                    decoration: const InputDecoration(),
                    items: ExpenseModel.categories
                        .map(
                          (c) => DropdownMenuItem<String>(
                            value: c,
                            child: Text(c),
                          ),
                        )
                        .toList(),
                    onChanged: _submitting
                        ? null
                        : (val) {
                            if (val != null) setState(() => _category = val);
                          },
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Paid By',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    initialValue: _paidById.isNotEmpty ? _paidById : null,
                    decoration: const InputDecoration(),
                    items: members
                        .map(
                          (m) => DropdownMenuItem<String>(
                            value: m.expenseMemberId,
                            child: Text(m.name.isNotEmpty ? m.name : m.email),
                          ),
                        )
                        .toList(),
                    onChanged: _submitting
                        ? null
                        : (val) {
                            if (val != null) setState(() => _paidById = val);
                          },
                  ),
                  const SizedBox(height: 16),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Split Among',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink,
                        ),
                      ),
                      TextButton(
                        onPressed: _submitting
                            ? null
                            : () {
                                setState(() {
                                  if (_splitAmongIds.length == members.length) {
                                    _splitAmongIds = <String>{};
                                  } else {
                                    _splitAmongIds = members
                                        .map((m) => m.expenseMemberId)
                                        .toSet();
                                  }
                                });
                              },
                        child: Text(
                          _splitAmongIds.length == members.length
                              ? 'Clear all'
                              : 'Select all',
                        ),
                      ),
                    ],
                  ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final member in members)
                        FilterChip(
                          label: Text(
                            member.name.isNotEmpty ? member.name : member.email,
                          ),
                          selected:
                              _splitAmongIds.contains(member.expenseMemberId),
                          onSelected: _submitting
                              ? null
                              : (selected) {
                                  setState(() {
                                    if (selected) {
                                      _splitAmongIds
                                          .add(member.expenseMemberId);
                                    } else {
                                      _splitAmongIds
                                          .remove(member.expenseMemberId);
                                    }
                                    _error = null;
                                  });
                                },
                          selectedColor: AppColors.lightBlue,
                          checkmarkColor: AppColors.primaryBlue,
                        ),
                    ],
                  ),
                  const SizedBox(height: 22),
                  Row(
                    children: [
                      Expanded(
                        child: WanderlyButton(
                          label: 'Cancel',
                          variant: WanderlyButtonVariant.outline,
                          height: 46,
                          onPressed: _submitting
                              ? null
                              : () => Navigator.of(context).pop(),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        flex: 2,
                        child: WanderlyButton(
                          label: isEdit ? 'Save Changes' : 'Add Expense',
                          loadingLabel: 'Saving...',
                          isLoading: _submitting,
                          height: 46,
                          onPressed: _submit,
                        ),
                      ),
                    ],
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
