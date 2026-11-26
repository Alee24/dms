import 'package:flutter/material.dart';
import '../tokens/dms_colors.dart';

class DmsTheme {
  static TextTheme _buildTextTheme(Color primary, Color secondary) {
    return TextTheme(
      headlineSmall: TextStyle(
        fontSize: 24,
        fontWeight: FontWeight.w700,
        color: primary,
        letterSpacing: -0.2,
      ),
      titleLarge: TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.w700,
        color: primary,
      ),
      titleMedium: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        color: primary,
      ),
      bodyMedium: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w400,
        color: primary,
        height: 1.45,
      ),
      bodySmall: TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: secondary,
        height: 1.4,
      ),
      labelLarge: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w600,
        color: primary,
      ),
    );
  }

  static ThemeData dark() {
    const scheme = ColorScheme.dark(
      primary: DmsColors.electricBlue,
      onPrimary: Colors.white,
      secondary: DmsColors.neonCyan,
      onSecondary: DmsColors.obsidianBg,
      error: DmsColors.alertRed,
      onError: Colors.white,
      surface: DmsColors.darkSurface,
      onSurface: DmsColors.cleanWhite,
      outline: DmsColors.darkBorder,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: Colors.transparent,
      canvasColor: DmsColors.securityNavy,
      fontFamily: 'Roboto',
      textTheme: _buildTextTheme(DmsColors.cleanWhite, DmsColors.slateGrey),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        foregroundColor: DmsColors.cleanWhite,
        elevation: 0,
        centerTitle: false,
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: const Color(0xF00B1733),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusLg),
          side: const BorderSide(color: DmsColors.darkBorder),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: const Color(0xF0112246),
        contentTextStyle: const TextStyle(color: DmsColors.cleanWhite),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: DmsColors.darkBorder),
        ),
      ),
      dividerTheme: DividerThemeData(
        color: DmsColors.neonCyan.withValues(alpha: 0.14),
        thickness: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0x99071126),
        labelStyle: const TextStyle(color: DmsColors.slateGrey),
        hintStyle: const TextStyle(color: Color(0xFF64748B)),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusSm),
          borderSide: const BorderSide(color: DmsColors.darkBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusSm),
          borderSide: const BorderSide(color: DmsColors.darkBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusSm),
          borderSide: const BorderSide(color: DmsColors.neonCyan, width: 1.5),
        ),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.all(Colors.white),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return DmsColors.protectedGreen;
          }
          return const Color(0x55475569);
        }),
      ),
      sliderTheme: const SliderThemeData(
        activeTrackColor: DmsColors.neonCyan,
        inactiveTrackColor: Color(0x4464748B),
        thumbColor: DmsColors.electricBlue,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: DmsColors.securityBlue,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, DmsSpacing.minTouchTarget),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(DmsSpacing.radiusPill),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: DmsColors.cleanWhite,
          backgroundColor: const Color(0x44162A56),
          minimumSize: const Size(0, DmsSpacing.minTouchTarget),
          side: const BorderSide(color: Color(0x6660A5FA)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(DmsSpacing.radiusPill),
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(foregroundColor: DmsColors.neonCyan),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        indicatorColor: const Color(0x382563EB),
        height: 68,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 12,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            color: selected ? DmsColors.neonCyan : DmsColors.slateGrey,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return const IconThemeData(color: DmsColors.neonCyan);
          }
          return const IconThemeData(color: DmsColors.slateGrey);
        }),
      ),
    );
  }

  static ThemeData light() {
    // Cohesive translucent frosted light-blue glass theme when user explicitly chooses Light
    const scheme = ColorScheme.light(
      primary: DmsColors.securityBlue,
      onPrimary: Colors.white,
      secondary: DmsColors.securityNavy,
      onSecondary: Colors.white,
      error: DmsColors.alertCrimson,
      onError: Colors.white,
      surface: Color(0xE6FFFFFF),
      onSurface: DmsColors.securityNavy,
      outline: Color(0x6694A3B8),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      scaffoldBackgroundColor: Colors.transparent,
      fontFamily: 'Roboto',
      textTheme: _buildTextTheme(DmsColors.securityNavy, const Color(0xFF475569)),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        foregroundColor: DmsColors.securityNavy,
        elevation: 0,
        centerTitle: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0xBFFFFFFF),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusSm),
          borderSide: const BorderSide(color: Color(0x8894A3B8)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusSm),
          borderSide: const BorderSide(color: Color(0x8894A3B8)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusSm),
          borderSide: const BorderSide(color: DmsColors.securityBlue, width: 1.5),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: DmsColors.securityBlue,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, DmsSpacing.minTouchTarget),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(DmsSpacing.radiusPill),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, DmsSpacing.minTouchTarget),
          side: const BorderSide(color: Color(0x882563EB)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(DmsSpacing.radiusPill),
          ),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        indicatorColor: const Color(0x282563EB),
        height: 68,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return const IconThemeData(color: DmsColors.securityBlue);
          }
          return const IconThemeData(color: Color(0xFF475569));
        }),
      ),
    );
  }
}
