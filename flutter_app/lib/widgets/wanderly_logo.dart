import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:google_fonts/google_fonts.dart';
import '../core/constants/app_colors.dart';

class WanderlyLogo extends StatelessWidget {
  final double markSize;
  final double fontSize;
  final bool showTagline;
  final bool light;

  const WanderlyLogo({
    super.key,
    this.markSize = 42,
    this.fontSize = 21,
    this.showTagline = false,
    this.light = false,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        SvgPicture.asset(
          'assets/images/wanderly-logo.svg',
          width: markSize,
          height: markSize,
          semanticsLabel: 'Wanderly logo',
        ),
        const SizedBox(width: 10),
        Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'WANDERLY',
              style: GoogleFonts.montserrat(
                fontSize: fontSize,
                fontWeight: FontWeight.w600,
                letterSpacing: 3.4,
                height: 1.0,
                color: light ? AppColors.white : AppColors.logoNavy,
              ),
            ),
            if (showTagline) ...[
              const SizedBox(height: 3),
              Text(
                'GROUP TRIP PLANNER',
                style: GoogleFonts.inter(
                  fontSize: 9.5,
                  fontWeight: FontWeight.w600,
                  letterSpacing: 1.1,
                  color: light
                      ? AppColors.white.withValues(alpha: 0.78)
                      : AppColors.muted,
                ),
              ),
            ],
          ],
        ),
      ],
    );
  }
}
