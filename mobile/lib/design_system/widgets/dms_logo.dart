import 'package:flutter/material.dart';

/// Displays the official Mulika Mwizi logo.png asset cleanly clipped inside a glass emblem frame.
class DmsLogo extends StatelessWidget {
  const DmsLogo({
    super.key,
    this.size = 44,
    this.circular = false,
  });

  final double size;
  final bool circular;

  @override
  Widget build(BuildContext context) {
    final img = Image.asset(
      'assets/branding/logo.png',
      width: size,
      height: size,
      fit: BoxFit.cover,
      filterQuality: FilterQuality.high,
    );

    if (circular) {
      return ClipOval(child: img);
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(size * 0.22),
      child: img,
    );
  }
}
