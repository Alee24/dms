import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:permission_handler/permission_handler.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';

class CapabilitiesScreen extends ConsumerStatefulWidget {
  const CapabilitiesScreen({super.key});

  @override
  ConsumerState<CapabilitiesScreen> createState() => _CapabilitiesScreenState();
}

class _CapabilitiesScreenState extends ConsumerState<CapabilitiesScreen>
    with WidgetsBindingObserver {
  static const _adbDeviceOwnerCommand =
      'adb shell dpm set-device-owner ke.co.kkdes.dms/.admin.DmsDeviceAdminReceiver';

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
    if (state == AppLifecycleState.resumed) {
      ref.read(dmsControllerProvider.notifier).refreshAll();
    }
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'SUPPORTED_AND_ENABLED':
        return DmsColors.neonEmerald;
      case 'REQUIRES_AUTHORIZATION':
      case 'SUPPORTED_BUT_DISABLED':
        return DmsColors.warningAmber;
      case 'REQUIRES_MANAGED_PROVISIONING':
        return DmsColors.neonCyan;
      default:
        return DmsColors.slateGrey;
    }
  }

  Future<void> _activateCapability(CapabilityEntry cap) async {
    final bridge = ref.read(nativeBridgeProvider);
    switch (cap.id) {
      case 'device_lock':
        final res = await bridge.requestDeviceAdmin();
        if (res['directPrompt'] != true && mounted) {
          _showDeviceAdminGuide();
        }
        await ref.read(dmsControllerProvider.notifier).refreshAll();
        break;

      case 'sms_telephony':
        final st = await Permission.sms.request();
        if (!st.isGranted) {
          await bridge.openAppSettings();
        }
        await ref.read(dmsControllerProvider.notifier).refreshAll();
        break;

      case 'gnss_gps':
        final st = await Permission.locationWhenInUse.request();
        if (st.isGranted) {
          await bridge.openLocationSettings();
        } else {
          await bridge.openAppSettings();
        }
        await ref.read(dmsControllerProvider.notifier).refreshAll();
        break;

      case 'device_owner':
      case 'lock_task_mode':
      case 'uninstall_restriction':
      case 'managed_recovery_message':
      case 'factory_reset_restriction':
        _showDeviceOwnerGuide(cap.title);
        break;

      case 'hardware_power_override':
        _showHardwareRestartGuide();
        break;

      default:
        await bridge.openAppSettings();
    }
  }

  void _showDeviceAdminGuide() {
    final bridge = ref.read(nativeBridgeProvider);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('How to Enable Device Admin (Screen Locking)'),
        content: const SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('1. Tap "Activate Now" to trigger Android\'s Device Admin approval screen and tap "Activate this device admin app".\n'),
              Text('2. If your phone does not open the prompt directly, tap "Open Security Settings" below.\n'),
              Text('3. Navigate to:\n• Stock Android / Pixel: Settings → Security & privacy → More security & privacy → Device admin apps → DMS\n• Samsung One UI: Settings → Security and privacy → Other security settings → Device admin apps → DMS\n• Xiaomi / Tecno / Infinix / Oppo: Settings → Passwords & security → Privacy → Device admin apps → DMS\n'),
              Text('4. Enable "DMS Device Protection Administrator". Your existing screen PIN/pattern is never changed.'),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
          OutlinedButton(
            onPressed: () {
              Navigator.pop(ctx);
              bridge.openSecuritySettings();
            },
            child: const Text('Open Security Settings'),
          ),
          FilledButton(
            onPressed: () async {
              Navigator.pop(ctx);
              await bridge.requestDeviceAdmin();
              await ref.read(dmsControllerProvider.notifier).refreshAll();
            },
            child: const Text('Activate Now'),
          ),
        ],
      ),
    );
  }

  void _showDeviceOwnerGuide(String capabilityTitle) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Setup Guide: $capabilityTitle'),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Android does NOT allow enabling "Device Owner" from normal phone Settings after personal accounts are signed in — this is an Android OS security rule.\n',
              ),
              const Text(
                'Good news: DMS core anti-theft (SMS/WhatsApp activation, Device Admin locking, offline alarm, voice recovery, and GPS tracking) works WITHOUT Device Owner.\n',
                style: TextStyle(fontWeight: FontWeight.w600, color: DmsColors.neonEmerald),
              ),
              const Text(
                'If you DO want full Android Enterprise Device Owner mode (uninstall lock, volume lock, Settings factory-reset restriction), run these steps once from a computer:\n',
              ),
              const Text('1. Enable Developer Options → USB Debugging on your phone.\n'),
              const Text('2. Temporarily remove all Google / Work accounts in Settings → Passwords & accounts (you can sign back in immediately after step 4).\n'),
              const Text('3. Connect your phone via USB and run this command on your PC/Mac:\n'),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: DmsColors.obsidianBg,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: DmsColors.darkBorder),
                ),
                child: const SelectableText(
                  _adbDeviceOwnerCommand,
                  style: TextStyle(
                    fontFamily: 'monospace',
                    fontSize: 12,
                    color: DmsColors.neonCyan,
                  ),
                ),
              ),
              const SizedBox(height: 10),
              const Text('4. Re-add your Google account. Return to DMS — all Enterprise capabilities will turn green.'),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
          FilledButton.icon(
            onPressed: () {
              Clipboard.setData(const ClipboardData(text: _adbDeviceOwnerCommand));
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Copied ADB Device Owner command.')),
              );
            },
            icon: const Icon(Icons.copy, size: 16),
            label: const Text('Copy ADB Command'),
          ),
        ],
      ),
    );
  }

  void _showHardwareRestartGuide() {
    final bridge = ref.read(nativeBridgeProvider);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Samsung & Android Power-Off Lock Guide'),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                '1. FULL ANDROID ENTERPRISE LOCKDOWN (Recommended — disables Power-Off Menu, Quick Settings, Wi-Fi/Data/Airplane toggle, Home, Recents & Volume):\n',
                style: TextStyle(fontWeight: FontWeight.w700, color: DmsColors.neonCyan),
              ),
              const Text(
                'Enable Mulika Mwizi as Device Owner once via USB/ADB so Android officially enforces LOCK_TASK_FEATURE_NONE and blocks the long-press power-off dialog + status bar:\n',
              ),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: DmsColors.obsidianBg,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: DmsColors.darkBorder),
                ),
                child: const SelectableText(
                  _adbDeviceOwnerCommand,
                  style: TextStyle(
                    fontFamily: 'monospace',
                    fontSize: 12,
                    color: DmsColors.neonCyan,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                '2. SAMSUNG ONE UI BUILT-IN POWER & NETWORK LOCK (Works immediately without ADB):\n',
                style: TextStyle(fontWeight: FontWeight.w700, color: DmsColors.neonEmerald),
              ),
              const Text('• Settings → Lock screen → Secure lock settings → Turn ON "Lock network and security" (blocks turning off Wi-Fi, Mobile Data, Airplane Mode, OR powering off the phone without your PIN).\n'),
              const Text('• Settings → Advanced features → Side button → Press and hold → set to "Wake Bixby" (removes the Power off menu from long-pressing the side button).\n'),
              const Text('• Other OEMs (Xiaomi / Oppo / Tecno / Infinix / Vivo): Settings → Security / Privacy → Turn ON "Require password to power off".\n'),
              const SizedBox(height: 6),
              const Text(
                '3. INSTANT REBOOT RECOVERY (DIRECT BOOT) & SIM SETTING:\n',
                style: TextStyle(fontWeight: FontWeight.w700, color: DmsColors.warningAmber),
              ),
              const Text('• On Samsung, holding Power + Volume Down forces a RESTART (not permanent power-off). Mulika Mwizi uses Android Direct Boot (LOCKED_BOOT_COMPLETED) to restart the max-volume siren, vibration, and Alert Lock Screen IMMEDIATELY after reboot — BEFORE anyone unlocks the phone.\n'),
              const Text('• IMPORTANT: Keep your Screen Lock PIN ON, but turn OFF SIM Card Lock (Settings → Security & privacy → More security settings → SIM card security → Lock SIM card = OFF) so the phone reconnects to cellular SMS & Mobile Data automatically after a forced restart.\n'),
              const Text(
                'Security boundary: No Android app can bypass Android\'s SIM PIN or lockscreen encryption, or power on a phone whose OS is completely shut down.',
                style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
          OutlinedButton(
            onPressed: () {
              Clipboard.setData(const ClipboardData(text: _adbDeviceOwnerCommand));
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Copied ADB Device Owner command.')),
              );
            },
            child: const Text('Copy ADB Command'),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              bridge.openSecuritySettings();
            },
            child: const Text('Security Settings'),
          ),
        ],
      ),
    );
  }

  String _primaryActionLabel(CapabilityEntry cap) {
    if (cap.status == 'SUPPORTED_AND_ENABLED') {
      return cap.id == 'gnss_gps' ? 'Location Settings' : 'Enabled';
    }
    switch (cap.id) {
      case 'device_lock':
        return 'Activate Device Admin';
      case 'sms_telephony':
        return 'Grant SMS Permission';
      case 'gnss_gps':
        return 'Enable Location';
      case 'hardware_power_override':
        return 'OEM Hardening Guide';
      default:
        return 'How to Enable (Guide)';
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final bridge = ref.read(nativeBridgeProvider);

    return DmsGlassScaffold(
      appBar: AppBar(
        title: const Text('Device & Enterprise Capabilities'),
        actions: [
          IconButton(
            tooltip: 'Refresh Status',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => ref.read(dmsControllerProvider.notifier).refreshAll(),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Device Protection & OEM Guidance',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Tap any capability below to activate it directly or open its step-by-step setup guide. Standard Android security rules apply to hardware restarts and factory resets.',
                  ),
                  if (state.status.manufacturerGuidance.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Text(
                      state.status.manufacturerGuidance,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: DmsColors.neonCyan,
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: () => bridge.openSecuritySettings(),
                        icon: const Icon(Icons.security_rounded, size: 18),
                        label: const Text('Security Settings'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => bridge.openBatteryOptimizationSettings(),
                        icon: const Icon(Icons.battery_saver_rounded, size: 18),
                        label: const Text('Battery Settings'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),
            ...state.capabilities.map(
              (cap) {
                final enabled = cap.status == 'SUPPORTED_AND_ENABLED';
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(DmsSpacing.radiusMd),
                    onTap: () => _activateCapability(cap),
                    child: DmsSectionCard(
                      title: cap.title,
                      trailing: DmsStatusChip(
                        label: cap.status.replaceAll('_', ' '),
                        color: _statusColor(cap.status),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(cap.explanation),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              if (!enabled)
                                FilledButton.icon(
                                  onPressed: () => _activateCapability(cap),
                                  icon: Icon(
                                    cap.id == 'device_lock'
                                        ? Icons.admin_panel_settings_rounded
                                        : Icons.menu_book_rounded,
                                    size: 18,
                                  ),
                                  label: Text(_primaryActionLabel(cap)),
                                ),
                              if (cap.id == 'device_lock')
                                OutlinedButton.icon(
                                  onPressed: _showDeviceAdminGuide,
                                  icon: const Icon(Icons.help_outline_rounded, size: 18),
                                  label: const Text('Where to Find Setting'),
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
