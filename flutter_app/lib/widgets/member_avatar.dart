import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/formatters.dart';
import '../models/trip_model.dart';

class MemberAvatar extends StatelessWidget {
  final String name;
  final String? hexColor;
  final double radius;

  const MemberAvatar({
    super.key,
    required this.name,
    this.hexColor,
    this.radius = 18,
  });

  @override
  Widget build(BuildContext context) {
    final bg = AppColors.parseHexColor(hexColor, fallback: AppColors.tealConfirmed);
    return CircleAvatar(
      radius: radius,
      backgroundColor: bg,
      child: Text(
        AppFormatters.getInitials(name),
        style: TextStyle(
          color: AppColors.white,
          fontSize: radius * 0.68,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class MemberAvatarGroup extends StatelessWidget {
  final List<TripMember> members;
  final int maxVisible;

  const MemberAvatarGroup({
    super.key,
    required this.members,
    this.maxVisible = 4,
  });

  @override
  Widget build(BuildContext context) {
    if (members.isEmpty) {
      return const SizedBox.shrink();
    }
    final shown = members.take(maxVisible).toList();
    final overflow = members.length - shown.length;
    const size = 26.0;
    const overlap = 17.0;
    final totalWidth = size + ((shown.length - 1 + (overflow > 0 ? 1 : 0)) * overlap);

    return SizedBox(
      height: size,
      width: totalWidth,
      child: Stack(
        children: [
          for (var i = 0; i < shown.length; i++)
            Positioned(
              left: i * overlap,
              child: Container(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.white, width: 1.8),
                ),
                child: MemberAvatar(
                  name: shown[i].name,
                  hexColor: shown[i].avatarColor,
                  radius: 11,
                ),
              ),
            ),
          if (overflow > 0)
            Positioned(
              left: shown.length * overlap,
              child: Container(
                width: size,
                height: size,
                decoration: BoxDecoration(
                  color: AppColors.softBlue,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.white, width: 1.8),
                ),
                alignment: Alignment.center,
                child: Text(
                  '+$overflow',
                  style: const TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.navy,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
