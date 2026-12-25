class UserModel {
  final String id;
  final String name;
  final String email;
  final String avatarColor;
  final String homeCity;
  final String authProvider;
  final bool hasGoogleLinked;
  final bool hasPassword;
  final bool isEmailVerified;

  const UserModel({
    required this.id,
    required this.name,
    required this.email,
    this.avatarColor = '#087E83',
    this.homeCity = '',
    this.authProvider = 'local',
    this.hasGoogleLinked = false,
    this.hasPassword = true,
    this.isEmailVerified = false,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return UserModel(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      avatarColor: (json['avatarColor'] ?? '#087E83').toString(),
      homeCity: (json['homeCity'] ?? '').toString(),
      authProvider: (json['authProvider'] ?? 'local').toString(),
      hasGoogleLinked: json['hasGoogleLinked'] == true,
      hasPassword: json['hasPassword'] != false,
      isEmailVerified: json['isEmailVerified'] == true,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'email': email,
      'avatarColor': avatarColor,
      'homeCity': homeCity,
      'authProvider': authProvider,
      'hasGoogleLinked': hasGoogleLinked,
      'hasPassword': hasPassword,
      'isEmailVerified': isEmailVerified,
    };
  }

  UserModel copyWith({
    String? name,
    String? email,
    String? avatarColor,
    String? homeCity,
    String? authProvider,
    bool? hasGoogleLinked,
    bool? hasPassword,
    bool? isEmailVerified,
  }) {
    return UserModel(
      id: id,
      name: name ?? this.name,
      email: email ?? this.email,
      avatarColor: avatarColor ?? this.avatarColor,
      homeCity: homeCity ?? this.homeCity,
      authProvider: authProvider ?? this.authProvider,
      hasGoogleLinked: hasGoogleLinked ?? this.hasGoogleLinked,
      hasPassword: hasPassword ?? this.hasPassword,
      isEmailVerified: isEmailVerified ?? this.isEmailVerified,
    );
  }
}
