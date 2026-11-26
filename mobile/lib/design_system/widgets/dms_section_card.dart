import 'package:flutter/material.dart';
import '../tokens/dms_colors.dart';
import 'dms_glass_scaffold.dart';

class DmsSectionCard extends StatelessWidget {
  const DmsSectionCard({
    super.key,
    this.title,
    this.trailing,
    required this.child,
    this.padding = const EdgeInsets.all(DmsSpacing.md),
    this.accentColor,
  });

  final String? title;
  final Widget? trailing;
  final Widget child;
  final EdgeInsets padding;
  final Color? accentColor;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return DmsGlassPanel(
      padding: padding,
      borderColor: accentColor?.withValues(alpha: 0.55),
      glowColor: accentColor,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (title != null) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(title!, style: theme.textTheme.titleMedium),
                ),
                if (trailing != null) ...[
                  const SizedBox(width: 8),
                  trailing!,
                ],
              ],
            ),
            const SizedBox(height: DmsSpacing.sm + 4),
          ],
          child,
        ],
      ),
    );
  }
}

class DmsStatusChip extends StatelessWidget {
  const DmsStatusChip({
    super.key,
    required this.label,
    required this.color,
  });

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withValues(alpha: 0.6)),
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.22),
            blurRadius: 10,
          ),
        ],
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: color,
          letterSpacing: 0.4,
        ),
      ),
    );
  }
}

/// Stylized audio waveform visual matching the DMS alarm & alert reference screens.
class DmsWaveformBar extends StatelessWidget {
  const DmsWaveformBar({
    super.key,
    this.color = DmsColors.neonCyan,
    this.height = 42,
  });

  final Color color;
  final double height;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: height,
      child: CustomPaint(painter: _WaveformPainter(color)),
    );
  }
}

class _WaveformPainter extends CustomPainter {
  _WaveformPainter(this.color);

  final Color color;

  static const _bars = [
    0.15, 0.28, 0.18, 0.42, 0.22, 0.65, 0.34, 0.85, 0.50, 0.95,
    0.62, 0.40, 0.78, 0.92, 0.55, 0.30, 0.72, 1.00, 0.68, 0.44,
    0.82, 0.58, 0.90, 0.46, 0.74, 0.36, 0.60, 0.26, 0.40, 0.20,
    0.32, 0.16,
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final centerY = size.height / 2;
    final step = size.width / _bars.length;
    final paint = Paint()
      ..color = color
      ..strokeWidth = (step * 0.45).clamp(2.0, 4.5)
      ..strokeCap = StrokeCap.round;

    final glowPaint = Paint()
      ..color = color.withValues(alpha: 0.32)
      ..strokeWidth = (step * 0.85).clamp(4.0, 8.0)
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4);

    for (var i = 0; i < _bars.length; i++) {
      final x = step * i + step / 2;
      final halfH = (_bars[i] * (size.height * 0.46)).clamp(3.0, size.height / 2);
      canvas.drawLine(Offset(x, centerY - halfH), Offset(x, centerY + halfH), glowPaint);
      canvas.drawLine(Offset(x, centerY - halfH), Offset(x, centerY + halfH), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _WaveformPainter oldDelegate) =>
      oldDelegate.color != color;
}
