import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../config/app_features.dart';
import '../design_system/tokens/dms_colors.dart';
import '../design_system/widgets/dms_glass_scaffold.dart';
import '../features/activity/presentation/activity_screen.dart';
import '../features/alarm/presentation/alarm_dashboard_screen.dart';
import '../features/authentication/presentation/auth_screens.dart';
import '../features/dashboard/presentation/home_dashboard_screen.dart';
import '../features/device_admin/presentation/capabilities_screen.dart';
import '../features/diagnostics/presentation/diagnostics_screen.dart';
import '../features/location/presentation/locate_dashboard_screen.dart';
import '../features/lost_mode/presentation/lost_mode_preview_screen.dart';
import '../features/onboarding/presentation/pre_login_onboarding_screen.dart';
import '../features/permissions/presentation/permissions_screen.dart';
import '../features/photos/presentation/recovery_photos_screen.dart';
import '../features/protection/presentation/minimal_setup_screen.dart';
import '../features/protection/presentation/protection_dashboard_screen.dart';
import '../features/recovery/presentation/local_recovery_screen.dart';
import '../features/settings/presentation/settings_screen.dart';
import '../features/sms_commands/presentation/sms_commands_screen.dart';
import '../features/splash/presentation/launch_splash_screen.dart';
import '../features/voice_recording/presentation/voice_recording_studio_screen.dart';
import '../shared/providers/dms_providers.dart';

final _rootNavKey = GlobalKey<NavigatorState>();

GoRouter createDmsRouter() {
  return GoRouter(
    navigatorKey: _rootNavKey,
    initialLocation: '/splash',
    routes: [
      GoRoute(
        path: '/splash',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const LaunchSplashScreen(),
      ),
      GoRoute(
        path: '/onboarding',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const PreLoginOnboardingScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return _DmsShellScaffold(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/home',
                builder: (_, __) => const HomeDashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/protection',
                builder: (_, __) => const ProtectionDashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/alarm',
                builder: (_, __) => const AlarmDashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/locate',
                builder: (_, __) => const LocateDashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/settings',
                builder: (_, __) => const SettingsScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/setup',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const MinimalSetupScreen(),
      ),
      GoRoute(
        path: '/sms',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const SmsCommandsScreen(),
      ),
      GoRoute(
        path: '/permissions',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const PermissionsScreen(),
      ),
      GoRoute(
        path: '/capabilities',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const CapabilitiesScreen(),
      ),
      GoRoute(
        path: '/voice-studio',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const VoiceRecordingStudioScreen(),
      ),
      GoRoute(
        path: '/activity',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const ActivityScreen(),
      ),
      GoRoute(
        path: '/diagnostics',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const DiagnosticsScreen(),
      ),
      GoRoute(
        path: '/recovery',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const LocalRecoveryScreen(),
      ),
      GoRoute(
        path: '/lost-mode-preview',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const LostModePreviewScreen(),
      ),
      GoRoute(
        path: '/photos',
        parentNavigatorKey: _rootNavKey,
        builder: (_, __) => const RecoveryPhotosScreen(),
      ),
      // Future Authentication routes: only reachable when explicitly enabled via AppFeatures
      if (AppFeatures.authenticationEnabled) ...[
        GoRoute(
          path: '/auth/login',
          parentNavigatorKey: _rootNavKey,
          builder: (_, __) => const FutureLoginScreen(),
        ),
        GoRoute(
          path: '/auth/register',
          parentNavigatorKey: _rootNavKey,
          builder: (_, __) => const FutureRegisterScreen(),
        ),
        GoRoute(
          path: '/auth/account',
          parentNavigatorKey: _rootNavKey,
          builder: (_, __) => const FutureAccountManagementScreen(),
        ),
      ],
    ],
  );
}

class _DmsShellScaffold extends ConsumerWidget {
  const _DmsShellScaffold({required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final demoMode =
        ref.watch(dmsControllerProvider.select((s) => s.status.demoModeEnabled));
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return DmsGlassBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: Column(
          children: [
            if (demoMode)
              ClipRect(
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
                  child: Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          DmsColors.warningAmber.withValues(alpha: 0.28),
                          DmsColors.securityBlue.withValues(alpha: 0.22),
                        ],
                      ),
                      border: Border(
                        bottom: BorderSide(
                          color: DmsColors.warningAmber.withValues(alpha: 0.55),
                        ),
                      ),
                    ),
                    child: SafeArea(
                      bottom: false,
                      child: InkWell(
                        onTap: () => navigationShell.goBranch(1),
                        child: const Padding(
                          padding: EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                          child: Row(
                            children: [
                              Icon(Icons.shield_outlined, size: 15, color: Color(0xFFFCD34D)),
                              SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'SAFE DEMO MODE — Phone locking disabled while reviewing all screens',
                                  style: TextStyle(
                                    color: Color(0xFFFEF3C7),
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            Expanded(child: navigationShell),
          ],
        ),
        bottomNavigationBar: ClipRect(
          child: BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 20, sigmaY: 20),
            child: Container(
              decoration: BoxDecoration(
                color: isDark
                    ? const Color(0xB8061024)
                    : const Color(0xCCFFFFFF),
                border: Border(
                  top: BorderSide(
                    color: isDark
                        ? DmsColors.neonCyan.withValues(alpha: 0.22)
                        : const Color(0x442563EB),
                  ),
                ),
              ),
              child: NavigationBar(
                selectedIndex: navigationShell.currentIndex,
                onDestinationSelected: (index) {
                  navigationShell.goBranch(
                    index,
                    initialLocation: index == navigationShell.currentIndex,
                  );
                },
                destinations: const [
                  NavigationDestination(
                    icon: Icon(Icons.home_outlined),
                    selectedIcon: Icon(Icons.home_rounded),
                    label: 'Home',
                  ),
                  NavigationDestination(
                    icon: Icon(Icons.shield_outlined),
                    selectedIcon: Icon(Icons.shield_rounded),
                    label: 'Protection',
                  ),
                  NavigationDestination(
                    icon: Icon(Icons.notifications_active_outlined),
                    selectedIcon: Icon(Icons.notifications_active_rounded),
                    label: 'Alarm',
                  ),
                  NavigationDestination(
                    icon: Icon(Icons.location_on_outlined),
                    selectedIcon: Icon(Icons.location_on_rounded),
                    label: 'Locate',
                  ),
                  NavigationDestination(
                    icon: Icon(Icons.settings_outlined),
                    selectedIcon: Icon(Icons.settings_rounded),
                    label: 'Settings',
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
