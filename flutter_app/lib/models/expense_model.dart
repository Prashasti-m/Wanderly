class ExpenseModel {
  static const List<String> categories = [
    'Accommodation',
    'Food & Dining',
    'Transport',
    'Activities',
    'Shopping',
    'Other',
  ];

  final String id;
  final String title;
  final String category;
  final double amount;
  final String paidById;
  final List<String> splitAmongIds;
  final String date;

  const ExpenseModel({
    required this.id,
    required this.title,
    this.category = 'Other',
    required this.amount,
    required this.paidById,
    this.splitAmongIds = const [],
    this.date = '',
  });

  factory ExpenseModel.fromJson(Map<String, dynamic> json) {
    final rawAmount = json['amount'];
    return ExpenseModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      category: (json['category'] ?? 'Other').toString(),
      amount: rawAmount is num
          ? rawAmount.toDouble()
          : (double.tryParse('${rawAmount ?? 0}') ?? 0),
      paidById: (json['paidById'] ?? '').toString(),
      splitAmongIds: (json['splitAmongIds'] as List?)
              ?.map((e) => e.toString())
              .toList() ??
          const [],
      date: (json['date'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'title': title,
      'category': category,
      'amount': amount,
      'paidById': paidById,
      'splitAmongIds': splitAmongIds,
      'date': date,
    };
  }
}
