class VotingPlaceModel {
  static const List<String> categories = [
    'Food & Culture',
    'Nature & Views',
    'Adventure',
    'Art & Nightlife',
    'Wellness & Spa',
  ];

  final String id;
  final String name;
  final String category;
  final String description;
  final int estimatedCost;
  final String image;
  final int likes;
  final int dislikes;
  final String? userVote;
  final List<double> coords;

  const VotingPlaceModel({
    required this.id,
    required this.name,
    this.category = 'Activity',
    this.description = '',
    this.estimatedCost = 0,
    this.image = '',
    this.likes = 0,
    this.dislikes = 0,
    this.userVote,
    this.coords = const [],
  });

  int get totalVotes => likes + dislikes;

  int get approvalPercent =>
      totalVotes > 0 ? ((likes / totalVotes) * 100).round() : 0;

  int get netScore => likes - dislikes;

  factory VotingPlaceModel.fromJson(Map<String, dynamic> json) {
    final rawCost = json['estimatedCost'];
    final rawLikes = json['likes'];
    final rawDislikes = json['dislikes'];
    final rawVote = json['userVote']?.toString();
    final normalizedVote =
        (rawVote == 'like' || rawVote == 'dislike') ? rawVote : null;
    final rawCoords = (json['coords'] as List?)
            ?.whereType<num>()
            .map((e) => e.toDouble())
            .toList() ??
        const <double>[];

    return VotingPlaceModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      category: (json['category'] ?? 'Activity').toString(),
      description: (json['description'] ?? '').toString(),
      estimatedCost: rawCost is num
          ? rawCost.round()
          : (int.tryParse('${rawCost ?? 0}') ?? 0),
      image: (json['image'] ?? '').toString(),
      likes: rawLikes is num
          ? rawLikes.toInt()
          : (int.tryParse('${rawLikes ?? 0}') ?? 0),
      dislikes: rawDislikes is num
          ? rawDislikes.toInt()
          : (int.tryParse('${rawDislikes ?? 0}') ?? 0),
      userVote: normalizedVote,
      coords: rawCoords,
    );
  }
}
