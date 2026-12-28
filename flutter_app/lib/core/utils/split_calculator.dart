import '../../models/expense_model.dart';
import '../../models/trip_model.dart';

class MemberBalance {
  final TripMember member;
  final double paid;
  final double fairShare;
  final double netBalance;

  const MemberBalance({
    required this.member,
    required this.paid,
    required this.fairShare,
    required this.netBalance,
  });
}

class ExpenseSettlement {
  final String id;
  final TripMember from;
  final TripMember to;
  final double amount;

  const ExpenseSettlement({
    required this.id,
    required this.from,
    required this.to,
    required this.amount,
  });
}

class ExpenseSplitResult {
  final double totalSpent;
  final List<MemberBalance> memberBalances;
  final List<ExpenseSettlement> settlements;

  const ExpenseSplitResult({
    this.totalSpent = 0,
    this.memberBalances = const [],
    this.settlements = const [],
  });
}

/// Pure Dart port of `frontend/src/utils/splitCalculator.js`.
/// Resolves members by either `member.memberId` (backend `members[].id`) or
/// `member.id` (`members[].userId`) for compatibility with legacy records.
class SplitCalculator {
  SplitCalculator._();

  static double _round2(double value) => (value * 100).roundToDouble() / 100;

  static ExpenseSplitResult calculate(
    List<TripMember> members,
    List<ExpenseModel> expenses,
  ) {
    if (members.isEmpty) {
      return const ExpenseSplitResult();
    }

    final keyByAlias = <String, String>{};
    final balanceMap = <String, double>{};
    final paidMap = <String, double>{};
    final shareMap = <String, double>{};

    for (final m in members) {
      final canonical = m.expenseMemberId;
      balanceMap[canonical] = 0;
      paidMap[canonical] = 0;
      shareMap[canonical] = 0;
      if (m.expenseMemberId.isNotEmpty) {
        keyByAlias[m.expenseMemberId] = canonical;
      }
      if (m.id.isNotEmpty) {
        keyByAlias[m.id] = canonical;
      }
    }

    double totalSpent = 0;

    for (final expense in expenses) {
      final amount = expense.amount;
      if (amount <= 0) continue;
      totalSpent += amount;

      final resolvedParticipants = <String>{};
      if (expense.splitAmongIds.isNotEmpty) {
        for (final rawId in expense.splitAmongIds) {
          final canonical = keyByAlias[rawId];
          if (canonical != null) {
            resolvedParticipants.add(canonical);
          }
        }
      } else {
        resolvedParticipants.addAll(balanceMap.keys);
      }

      if (resolvedParticipants.isEmpty) continue;

      final share = amount / resolvedParticipants.length;
      final payerKey = keyByAlias[expense.paidById];
      if (payerKey != null) {
        paidMap[payerKey] = (paidMap[payerKey] ?? 0) + amount;
        balanceMap[payerKey] = (balanceMap[payerKey] ?? 0) + amount;
      }

      for (final pid in resolvedParticipants) {
        shareMap[pid] = (shareMap[pid] ?? 0) + share;
        balanceMap[pid] = (balanceMap[pid] ?? 0) - share;
      }
    }

    final memberBalances = members.map((m) {
      final canonical = m.expenseMemberId;
      return MemberBalance(
        member: m,
        paid: _round2(paidMap[canonical] ?? 0),
        fairShare: _round2(shareMap[canonical] ?? 0),
        netBalance: _round2(balanceMap[canonical] ?? 0),
      );
    }).toList();

    final debtors = memberBalances
        .where((b) => b.netBalance < -0.01)
        .map((b) => _MutableLedgerEntry(b.member, b.netBalance.abs()))
        .toList()
      ..sort((a, b) => b.remaining.compareTo(a.remaining));

    final creditors = memberBalances
        .where((b) => b.netBalance > 0.01)
        .map((b) => _MutableLedgerEntry(b.member, b.netBalance))
        .toList()
      ..sort((a, b) => b.remaining.compareTo(a.remaining));

    final settlements = <ExpenseSettlement>[];
    var i = 0;
    var j = 0;

    while (i < debtors.length && j < creditors.length) {
      final debtor = debtors[i];
      final creditor = creditors[j];
      final transfer =
          debtor.remaining < creditor.remaining ? debtor.remaining : creditor.remaining;

      if (transfer > 0.01) {
        settlements.add(
          ExpenseSettlement(
            id: '${debtor.member.expenseMemberId}-${creditor.member.expenseMemberId}',
            from: debtor.member,
            to: creditor.member,
            amount: _round2(transfer),
          ),
        );
      }

      debtor.remaining -= transfer;
      creditor.remaining -= transfer;

      if (debtor.remaining <= 0.01) i += 1;
      if (creditor.remaining <= 0.01) j += 1;
    }

    return ExpenseSplitResult(
      totalSpent: _round2(totalSpent),
      memberBalances: memberBalances,
      settlements: settlements,
    );
  }
}

class _MutableLedgerEntry {
  final TripMember member;
  double remaining;

  _MutableLedgerEntry(this.member, this.remaining);
}
