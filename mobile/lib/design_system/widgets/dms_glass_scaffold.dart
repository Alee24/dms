import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../tokens/dms_colors.dart';

/// Unified atmospheric glassmorphism background wrapper used across every screen.
class DmsGlassBackground extends StatelessWidget {
  const DmsGlassBackground({
    super.key,
    required this.child,
    this.alertMode = false,
  });

  final Widget child;
  final bool alertMode;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    if (!isDark && !alertMode) {
      return Stack(
        fit: StackFit.expand,
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Color(0xFFE6F0FF),
                  Color(0xFFF3F7FF),
                  Color(0xFFDCEBFF),
                ],
              ),
            ),
          ),
          Positioned(
            top: -80,
            right: -60,
            child: _GlowOrb(
              size: 260,
              color: DmsColors.securityBlue.withValues(alpha: 0.16),
            ),
          ),
          Positioned(
            bottom: -90,
            left: -70,
            child: _GlowOrb(
              size: 280,
              color: DmsColors.neonCyan.withValues(alpha: 0.16),
            ),
          ),
          child,
        ],
      );
    }

    final topGlow = alertMode
        ? DmsColors.alertRed.withValues(alpha: 0.34)
        : DmsColors.securityBlue.withValues(alpha: 0.34);
    final midGlow = alertMode
        ? const Color(0xFF991B1B).withValues(alpha: 0.24)
        : DmsColors.neonCyan.withValues(alpha: 0.18);
    final bgGradient = alertMode
        ? const [Color(0xFF1A050A), Color(0xFF0C0409), Color(0xFF19060B)]
        : const [Color(0xFF040917), Color(0xFF07132B), Color(0xFF040A19)];

    return Stack(
      fit: StackFit.expand,
      children: [
        Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: bgGradient,
            ),
          ),
        ),
        Positioned(
          top: -90,
          left: -40,
          child: _GlowOrb(size: 300, color: topGlow),
        ),
        Positioned(
          top: 220,
          right: -110,
          child: _GlowOrb(size: 280, color: midGlow),
        ),
        Positioned(
          bottom: -100,
          left: 30,
          child: _GlowOrb(
            size: 320,
            color: alertMode
                ? DmsColors.alertCrimson.withValues(alpha: 0.22)
                : DmsColors.securityBlue.withValues(alpha: 0.22),
          ),
        ),
        child,
      ],
    );
  }
}

class _GlowOrb extends StatelessWidget {
  const _GlowOrb({required this.size, required this.color});

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(
            colors: [color, color.withValues(alpha: 0.0)],
          ),
        ),
      ),
    );
  }
}

/// Consistent frosted glass container used for cards, panels, and bottom bars.
class DmsGlassPanel extends StatelessWidget {
  const DmsGlassPanel({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(DmsSpacing.md),
    this.borderRadius = DmsSpacing.radiusMd,
    this.borderColor,
    this.glowColor,
    this.blurSigma = 16,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double borderRadius;
  final Color? borderColor;
  final Color? glowColor;
  final double blurSigma;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final effectiveBorder = borderColor ??
        (isDark
            ? const Color(0x5260A5FA)
            : const Color(0x80FFFFFF));

    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(borderRadius),
        boxShadow: [
          BoxShadow(
            color: (glowColor ?? (isDark ? DmsColors.securityBlue : Colors.black))
                .withValues(alpha: isDark ? 0.14 : 0.06),
            blurRadius: 20,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(borderRadius),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: blurSigma, sigmaY: blurSigma),
          child: Container(
            padding: padding,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(borderRadius),
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: isDark
                    ? const [Color(0x9E102145), Color(0x7809142B)]
                    : const [Color(0xCCFFFFFF), Color(0x99EEF5FF)],
              ),
              border: Border.all(color: effectiveBorder, width: 1.1),
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// Signature luminous pill button matching the DMS reference design.
class DmsGlowButton extends StatelessWidget {
  const DmsGlowButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.colors,
    this.fullWidth = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final List<Color>? colors;
  final bool fullWidth;

  @override
  Widget build(BuildContext context) {
    final gradientColors = colors ??
        const [
          Color(0xFF1D4ED8),
          Color(0xFF2563EB),
          Color(0xFF0EA5E9),
        ];

    return Opacity(
      opacity: onPressed == null ? 0.55 : 1.0,
      child: Container(
        width: fullWidth ? double.infinity : null,
        height: 50,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(DmsSpacing.radiusPill),
          gradient: LinearGradient(colors: gradientColors),
          border: Border.all(
            color: Colors.white.withValues(alpha: 0.35),
            width: 1,
          ),
          boxShadow: [
            BoxShadow(
              color: gradientColors.last.withValues(alpha: 0.42),
              blurRadius: 18,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: BorderRadius.circular(DmsSpacing.radiusPill),
            onTap: onPressed == null
                ? null
                : () {
                    HapticFeedback.mediumImpact();
                    onPressed!();
                  },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(
                mainAxisSize: fullWidth ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (icon != null) ...[
                    Icon(icon, color: Colors.white, size: 20),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.2,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Drop-in glassmorphism Scaffold used on every screen for 100% consistent visual identity.
class DmsGlassScaffold extends StatelessWidget {
  const DmsGlassScaffold({
    super.key,
    this.appBar,
    required this.body,
    this.bottomNavigationBar,
    this.alertMode = false,
  });

  final PreferredSizeWidget? appBar;
  final Widget body;
  final Widget? bottomNavigationBar;
  final bool alertMode;

  @override
  Widget build(BuildContext context) {
    return DmsGlassBackground(
      alertMode: alertMode,
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: appBar,
        body: body,
        bottomNavigationBar: bottomNavigationBar,
      ),
    );
  }
}
