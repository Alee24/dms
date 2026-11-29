import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:permission_handler/permission_handler.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

class PermissionsScreen extends ConsumerStatefulWidget {
  const PermissionsScreen({super.key});

  @override
  ConsumerState<PermissionsScreen> createState() => _PermissionsScreenState();
}

class _PermissionsScreenState extends ConsumerState<PermissionsScreen>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Automatically re-check Android permissions when returning from Settings
    if (state == AppLifecycleState.resumed) {
      ref.read(dmsControllerProvider.notifier).refreshAll();
    }
  }

  Future<void> _handlePermissionAction(String id) async {
    final bridge = ref.read(nativeBridgeProvider);
    switch (id) {
      case 'receive_sms':
        final status = await Permission.sms.request();
        if (status.isPermanentlyDenied || status.isRestricted) {
          if (mounted) {
            _showGuideDialog(
              title: 'Enable SMS Reception Manually',
              steps: _guideStepsFor(id),
              onOpenSettings: () => bridge.openAppSettings(),
              settingsLabel: 'Open DMS App Info',
            );
          }
        }
        break;

      case 'notification_listener':
        await bridge.openNotificationListenerSettings();
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Find "DMS" and toggle ON. If greyed out on Android 13+, tap "Restricted Settings Guide".',
              ),
            ),
          );
        }
        break;

      case 'device_admin':
        final res = await bridge.requestDeviceAdmin();
        if (res['directPrompt'] != true && mounted) {
          _showGuideDialog(
            title: 'Enable Device Admin Manually',
            steps: _guideStepsFor(id),
            onOpenSettings: () => bridge.openSecuritySettings(),
            settingsLabel: 'Open Security Settings',
          );
        }
        break;

      case 'overlay_permission':
        await bridge.openOverlayPermissionSettings();
        break;

      case 'fine_location':
        final status = await Permission.locationWhenInUse.request();
        if (status.isPermanentlyDenied || status.isRestricted) {
          await bridge.openAppSettings();
        }
        break;

      case 'background_location':
        // Android 11+ requires WhenInUse first, then redirects to App Info -> Location -> Allow all the time
        final fg = await Permission.locationWhenInUse.request();
        if (fg.isGranted) {
          final bg = await Permission.locationAlways.request();
          if (!bg.isGranted && mounted) {
            _showGuideDialog(
              title: 'Enable Background Location',
              steps: _guideStepsFor(id),
              onOpenSettings: () => bridge.openAppSettings(),
              settingsLabel: 'Open DMS App Info',
            );
          }
        } else {
          await bridge.openAppSettings();
        }
        break;

      case 'notifications':
        final status = await Permission.notification.request();
        if (!status.isGranted) {
          await bridge.openAppNotificationSettings();
        }
        break;

      case 'camera':
        final status = await Permission.camera.request();
        if (status.isPermanentlyDenied || status.isRestricted) {
          await bridge.openAppSettings();
        }
        break;

      case 'record_audio':
        final status = await Permission.microphone.request();
        if (status.isPermanentlyDenied) {
          await bridge.openAppSettings();
        }
        break;

      case 'battery_optimization':
        await bridge.openBatteryOptimizationSettings();
        break;

      default:
        await bridge.openAppSettings();
    }
    await ref.read(dmsControllerProvider.notifier).refreshAll();
  }

  List<String> _guideStepsFor(String id) {
    switch (id) {
      case 'receive_sms':
        return [
          '1. Tap "Open DMS App Info" below.',
          '2. If Android 13+ blocks SMS on a sideloaded APK: tap the 3-dot menu (⋮) in the top-right corner of App Info and tap "Allow restricted settings".',
          '3. Tap Permissions → SMS → select "Allow".',
          '4. Return to DMS — status updates automatically.',
        ];
      case 'notification_listener':
        return [
          '1. On Android 13/14/15/16 sideloaded APKs, first open DMS App Info → tap 3-dot menu (⋮) top-right → tap "Allow restricted settings" and confirm with your PIN/fingerprint.',
          '2. Next tap "Open Notification Access" below.',
          '3. Select "DMS Command Notification Trigger" and toggle ON.',
          '4. DMS will now detect "DMS activate <key>" in WhatsApp, Email, and SMS notifications.',
        ];
      case 'device_admin':
        return [
          '1. Tap "Enable Now" to open Android\'s Device Admin prompt and tap "Activate this device admin app".',
          '2. If your phone OEM blocks the direct popup, tap "Open Security Settings" below.',
          '3. Go to: Security & Privacy → More security settings → Device admin apps (on Samsung: Biometrics & security → Other security settings → Device admin apps).',
          '4. Enable "DMS Device Protection Administrator".',
        ];
      case 'overlay_permission':
        return [
          '1. Tap "Enable Now" to open Android\'s "Display over other apps" settings for DMS.',
          '2. Toggle "Allow display over other apps" ON.',
          '3. This allows DMS to launch and keep the full-screen Alert Mode lock screen on top even when triggered in the background by SMS or WhatsApp.',
        ];
      case 'fine_location':
        return [
          '1. Open DMS App Info → Permissions → Location.',
          '2. Choose "Allow only while using the app" (or "Allow all the time") and enable "Use precise location".',
          '3. Also make sure your phone\'s Location toggle in Quick Settings is ON.',
        ];
      case 'background_location':
        return [
          '1. Tap "Open DMS App Info" below.',
          '2. Tap Permissions → Location.',
          '3. Select "Allow all the time" so Lost Mode can still acquire GPS fixes while the screen is locked.',
        ];
      case 'notifications':
        return [
          '1. Open DMS Notification Settings below.',
          '2. Toggle "Allow notifications" ON so Lost Mode foreground service stays active.',
        ];
      case 'battery_optimization':
        return [
          '1. Open DMS App Info → App battery usage (or Battery).',
          '2. Select "Unrestricted" (Samsung: add DMS to "Never sleeping apps"; Xiaomi/Tecno/Infinix: enable Autostart + No battery restrictions).',
        ];
      case 'camera':
        return [
          '1. Open DMS App Info → Permissions → Camera → Allow while using the app.',
          '2. Used ONLY while Alert Mode is active to strobe the flashlight and capture front-camera recovery photos on trigger, movement, or screen use.',
        ];
      case 'record_audio':
        return [
          '1. Open DMS App Info → Permissions → Microphone → Allow while using the app.',
          '2. DMS only uses the microphone when you manually tap Record inside Voice Studio.',
        ];
      default:
        return [
          '1. Open DMS App Info → Permissions and enable the required access.',
        ];
    }
  }

  void _showGuideDialog({
    required String title,
    required List<String> steps,
    required VoidCallback onOpenSettings,
    required String settingsLabel,
  }) {
    final bridge = ref.read(nativeBridgeProvider);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: steps
                .map(
                  (s) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Text(s, style: const TextStyle(height: 1.4)),
                  ),
                )
                .toList(),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
          OutlinedButton(
            onPressed: () {
              Navigator.pop(ctx);
              bridge.openAppSettings();
            },
            child: const Text('App Info (Restricted)'),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              onOpenSettings();
            },
            child: Text(settingsLabel),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final bridge = ref.read(nativeBridgeProvider);

    return DmsGlassScaffold(
      appBar: AppBar(
        title: const Text('Permission Management'),
        actions: [
          IconButton(
            tooltip: 'Refresh Permissions',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => ref.read(dmsControllerProvider.notifier).refreshAll(),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // Android 13+ Sideloaded APK Restricted Settings helper banner
            DmsSectionCard(
              title: 'Android 13+ Sideloaded APK Tip',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'If Android greys out SMS or Notification Access because DMS was installed via APK directly: open DMS App Info → tap the 3-dot menu (⋮) top-right → tap "Allow restricted settings", then return here.',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: () => bridge.openAppSettings(),
                        icon: const Icon(Icons.settings_applications_outlined, size: 18),
                        label: const Text('Open DMS App Info'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => bridge.openSecuritySettings(),
                        icon: const Icon(Icons.admin_panel_settings_outlined, size: 18),
                        label: const Text('Security Settings'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            ...state.permissions.map((perm) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: DmsSectionCard(
                  title: perm.name,
                  trailing: DmsStatusChip(
                    label: perm.granted
                        ? 'GRANTED'
                        : (perm.required ? 'REQUIRED' : 'OPTIONAL'),
                    color: perm.granted
                        ? DmsColors.neonEmerald
                        : (perm.required ? DmsColors.alertRed : DmsColors.warningAmber),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Purpose: ${perm.purpose}'),
                      const SizedBox(height: 6),
                      Text(
                        'If denied: ${perm.consequence}',
                        style: const TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          if (!perm.granted)
                            FilledButton.icon(
                              onPressed: () => _handlePermissionAction(perm.id),
                              icon: const Icon(Icons.security_rounded, size: 18),
                              label: const Text('Enable Now'),
                            ),
                          OutlinedButton.icon(
                            onPressed: () => _showGuideDialog(
                              title: 'How to Enable ${perm.name}',
                              steps: _guideStepsFor(perm.id),
                              onOpenSettings: () => _handlePermissionAction(perm.id),
                              settingsLabel: perm.granted ? 'Open Settings' : 'Launch Now',
                            ),
                            icon: const Icon(Icons.help_outline_rounded, size: 18),
                            label: const Text('Step-by-Step Guide'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            }),
          ],
        ),
      ),
    );
  }
}
