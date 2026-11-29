import 'dart:async';
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../shared/providers/dms_providers.dart';
import '../../authentication/data/future_auth_repository.dart';

/// Animated Mulika Mwizi Launching Screen.
/// Displays the transparent-background emblem inside pulsing radar rings,
/// then routes unauthenticated users straight to Login (/auth/login) or
/// signed-in users directly to the Home Dashboard (/home).
class LaunchSplashScreen extends ConsumerStatefulWidget {
  const LaunchSplashScreen({super.key});

  @override
  ConsumerState<LaunchSplashScreen> createState() => _LaunchSplashScreenState();
}

class _LaunchSplashScreenState extends ConsumerState<LaunchSplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _introCtrl;
  late final AnimationController _pulseCtrl;
  late final AnimationController _progressCtrl;

  late final Animation<double> _logoScale;
  late final Animation<double> _logoFade;
  late final Animation<double> _textFade;

  Timer? _navTimer;

  @override
  void initState() {
    super.initState();

    _introCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    _pulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1800),
    )..repeat();
    _progressCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2000),
    );

    _logoScale = Tween<double>(begin: 0.74, end: 1.0).animate(
      CurvedAnimation(parent: _introCtrl, curve: Curves.easeOutBack),
    );
    _logoFade = Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(
        parent: _introCtrl,
        curve: const Interval(0.0, 0.65, curve: Curves.easeOut),
      ),
    );
    _textFade = Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(
        parent: _introCtrl,
        curve: const Interval(0.35, 1.0, curve: Curves.easeOut),
      ),
    );

    _introCtrl.forward();
    _progressCtrl.forward();

    // Pre-hydrate persisted user session immediately while splash animates
    Future.microtask(() async {
      await ref.read(mulikaAccountStateProvider.notifier).hydrateLocal();
    });

    _navTimer = Timer(const Duration(milliseconds: 2000), _finishSplash);
  }

  Future<void> _finishSplash() async {
    if (!mounted) return;
    bool signedIn = false;
    String? onboardingSeen;
    try {
      final repo = ref.read(mulikaAccountRepositoryProvider);
      await ref.read(mulikaAccountStateProvider.notifier).hydrateLocal();
      signedIn = await repo.hasPersistedSession();
      onboardingSeen =
          await ref.read(dmsDatabaseProvider).getSetting('onboarding_seen');
    } catch (_) {}
    if (!mounted) return;
    if (signedIn) {
      // Refresh subscription & profile in background without blocking home navigation
      ref.read(mulikaAccountStateProvider.notifier).refresh();
      context.go('/home');
    } else if (onboardingSeen != 'true') {
      context.go('/onboarding');
    } else {
      context.go('/auth/login');
    }
  }

  @override
  void dispose() {
    _navTimer?.cancel();
    _introCtrl.dispose();
    _pulseCtrl.dispose();
    _progressCtrl.dispose();
    super.dispose();
  }

  String _phaseLabel(double progress) {
    if (progress < 0.40) return 'Starting Mulika Mwizi...';
    if (progress < 0.78) return 'Checking Command Listener...';
    return 'Ready';
  }

  @override
  Widget build(BuildContext context) {
    return DmsGlassScaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 24),
          child: Column(
            children: [
              const Spacer(),
              // Clean transparent Mulika Mwizi emblem floating inside pulsing radar rings (no black box)
              SizedBox(
                width: 280,
                height: 280,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    AnimatedBuilder(
                      animation: _pulseCtrl,
                      builder: (_, __) {
                        final v1 = _pulseCtrl.value;
                        final v2 = (_pulseCtrl.value + 0.5) % 1.0;
                        return Stack(
                          alignment: Alignment.center,
                          children: [
                            _RadarRing(
                              progress: v1,
                              color: DmsColors.neonCyan,
                              maxSize: 276,
                            ),
                            _RadarRing(
                              progress: v2,
                              color: DmsColors.alertRed,
                              maxSize: 276,
                            ),
                          ],
                        );
                      },
                    ),
                    FadeTransition(
                      opacity: _logoFade,
                      child: ScaleTransition(
                        scale: _logoScale,
                        child: Image.asset(
                          'assets/branding/splash_logo.png',
                          width: 220,
                          height: 220,
                          fit: BoxFit.contain,
                          filterQuality: FilterQuality.high,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              FadeTransition(
                opacity: _textFade,
                child: const Column(
                  children: [
                    Text(
                      AppBranding.appName,
                      style: TextStyle(
                        fontSize: 30,
                        fontWeight: FontWeight.w800,
                        color: DmsColors.cleanWhite,
                        letterSpacing: 1.0,
                      ),
                    ),
                    SizedBox(height: 6),
                    Text(
                      'ANTI-THEFT & DEVICE RECOVERY',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: DmsColors.neonCyan,
                        letterSpacing: 2.2,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              AnimatedBuilder(
                animation: _progressCtrl,
                builder: (_, __) {
                  final val = _progressCtrl.value;
                  return ClipRRect(
                    borderRadius: BorderRadius.circular(18),
                    child: BackdropFilter(
                      filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
                      child: Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                        decoration: BoxDecoration(
                          color: const Color(0x880B1733),
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(
                            color: DmsColors.neonCyan.withValues(alpha: 0.28),
                          ),
                        ),
                        child: Column(
                          children: [
                            Text(
                              _phaseLabel(val),
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                color: DmsColors.cleanWhite,
                              ),
                            ),
                            const SizedBox(height: 10),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(10),
                              child: SizedBox(
                                height: 6,
                                child: Stack(
                                  children: [
                                    Container(color: const Color(0x44334155)),
                                    FractionallySizedBox(
                                      widthFactor: val.clamp(0.05, 1.0),
                                      child: Container(
                                        decoration: const BoxDecoration(
                                          gradient: LinearGradient(
                                            colors: [
                                              DmsColors.securityBlue,
                                              DmsColors.neonCyan,
                                              DmsColors.alertRed,
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 14),
              const Text(
                AppBranding.developer,
                style: TextStyle(fontSize: 11, color: DmsColors.slateGrey),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RadarRing extends StatelessWidget {
  const _RadarRing({
    required this.progress,
    required this.color,
    required this.maxSize,
  });

  final double progress;
  final Color color;
  final double maxSize;

  @override
  Widget build(BuildContext context) {
    final size = 180 + (maxSize - 180) * progress;
    final opacity = (1.0 - progress).clamp(0.0, 1.0) * 0.55;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: color.withValues(alpha: opacity),
          width: 2.0,
        ),
      ),
    );
  }
}
