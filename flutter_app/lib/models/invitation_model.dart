class InvitationModel {
  final String id;
  final String tripId;
  final String tripName;
  final String destination;
  final String startDate;
  final String endDate;
  final String coverImage;
  final String invitedBy;
  final String invitedByEmail;
  final int membersCount;
  final String email;
  final String status;
  final DateTime? expiresAt;

  const InvitationModel({
    required this.id,
    required this.tripId,
    required this.tripName,
    required this.destination,
    required this.startDate,
    required this.endDate,
    this.coverImage = '',
    required this.invitedBy,
    this.invitedByEmail = '',
    this.membersCount = 1,
    required this.email,
    this.status = 'Pending',
    this.expiresAt,
  });

  factory InvitationModel.fromJson(Map<String, dynamic> json) {
    return InvitationModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      tripId: (json['tripId'] ?? '').toString(),
      tripName: (json['tripName'] ?? 'Trip Invitation').toString(),
      destination: (json['destination'] ?? '').toString(),
      startDate: (json['startDate'] ?? '').toString(),
      endDate: (json['endDate'] ?? '').toString(),
      coverImage: (json['coverImage'] ?? '').toString(),
      invitedBy: (json['invitedBy'] ?? 'Trip organizer').toString(),
      invitedByEmail: (json['invitedByEmail'] ?? '').toString(),
      membersCount: (json['membersCount'] is num)
          ? (json['membersCount'] as num).toInt()
          : 1,
      email: (json['email'] ?? '').toString(),
      status: (json['status'] ?? 'Pending').toString(),
      expiresAt: DateTime.tryParse((json['expiresAt'] ?? '').toString()),
    );
  }
}
