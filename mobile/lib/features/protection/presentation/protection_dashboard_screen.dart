import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';

class ProtectionDashboardScreen extends ConsumerWidget {
  const ProtectionDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final bridge = ref.read(nativeBridgeProvider);

    final smsReady = status.smsCredentialsConfigured &&
        state.permissions.any((p) => p.id == 'receive_sms' && p.granted);

    return Scaffold(
      appBar: AppBar(title: const Text('Protection')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Operating Safety Mode',
              trailing: DmsStatusChip(
                label: status.demoModeEnabled ? 'SAFE DEMO MODE' : 'LIVE PROTECTION',
                color: status.demoModeEnabled
                    ? DmsColors.warningAmber
                    : DmsColors.protectedGreen,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Safe Demo Mode (Do Not Lock Phone)'),
                    subtitle: Text(
                      status.demoModeEnabled
                          ? 'Active: Device locking and lock-screen overlay are simulated safely so you can test every screen without locking your phone.'
                          : 'Off: Live Protection Mode is armed. Authenticated SMS commands will trigger real Android locking and Lost Mode.',
                    ),
                    value: status.demoModeEnabled,
                    onChanged: (val) async {
                      if (!val) {
                        final confirm = await showDialog<bool>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: const Text('Switch to Live Protection Mode?'),
                            content: const Text(
                              'Turning off Safe Demo Mode enables real Android device locking and Lost Mode foreground protection. Make sure your Local Emergency Recovery PIN is set first.',
                            ),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(ctx, false),
                                child: const Text('Keep Demo Mode'),
                              ),
                              FilledButton(
                                onPressed: () => Navigator.pop(ctx, true),
                                child: const Text('Enable Live Mode'),
                              ),
                            ],
                          ),
                        );
                        if (confirm != true) return;
                      }
                      await ref.read(dmsControllerProvider.notifier).setDemoMode(val);
                    },
                  ),
                  const SizedBox(height: 6),
                  OutlinedButton.icon(
                    onPressed: () => context.push('/lost-mode-preview'),
                    icon: const Icon(Icons.visibility_outlined),
                    label: const Text('Preview Lost Mode Screen (Safe)'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'SMS Protection Readiness',
              trailing: DmsStatusChip(
                label: smsReady ? 'READY FOR SMS' : 'SETUP REQUIRED',
                color: smsReady ? DmsColors.protectedGreen : DmsColors.warningAmber,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    smsReady
                        ? 'This device is armed to authenticate and process offline DMS1 ACTIVATE and DEACTIVATE SMS commands.'
                        : 'Configure cryptographic SMS credentials, your local emergency recovery PIN, and SMS reception permission to arm protection.',
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      FilledButton.icon(
                        onPressed: () => context.push('/setup'),
                        icon: const Icon(Icons.playlist_add_check),
                        label: const Text('Minimal Protection Setup'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => context.push('/sms'),
                        icon: const Icon(Icons.key),
                        label: const Text('Emergency SMS Commands'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Protection Modules',
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.sms_outlined),
                    title: const Text('SMS Activation & Deactivation'),
                    subtitle: Text(
                      status.smsCredentialsConfigured
                          ? '${state.smsCommands.where((c) => !c.used).length} unused one-time emergency commands ready'
                          : 'Not configured — generate device-specific HMAC key',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/sms'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.lock_reset),
                    title: const Text('Local Emergency Recovery'),
                    subtitle: Text(
                      status.emergencyPinConfigured
                          ? 'Owner Recovery PIN & offline backup codes active'
                          : 'Required safeguard against SIM loss or accidental activation',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/recovery'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.admin_panel_settings_outlined),
                    title: const Text('Android Device Administration'),
                    subtitle: Text(
                      status.deviceAdminEnabled
                          ? 'Enabled — supported OS screen locking active'
                          : 'Tap to authorize Android DevicePolicyManager screen lock',
                    ),
                    trailing: status.deviceAdminEnabled
                        ? const Icon(Icons.check_circle, color: DmsColors.protectedGreen)
                        : const Icon(Icons.chevron_right),
                    onTap: () async {
                      await bridge.requestDeviceAdmin();
                      await ref.read(dmsControllerProvider.notifier).refreshAll();
                    },
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.verified_user_outlined),
                    title: const Text('Managed-Device & OEM Capability Report'),
                    subtitle: Text(
                      status.deviceOwnerEnabled
                          ? 'Android Enterprise Device Owner Active'
                          : 'Standard Android mode — view supported & restricted features',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/capabilities'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.security_update_good_outlined),
                    title: const Text('Permission Management'),
                    subtitle: Text(
                      '${state.permissions.where((p) => p.granted).length} of ${state.permissions.length} permissions granted',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/permissions'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.science_outlined),
                    title: const Text('Controlled Protection Testing'),
                    subtitle: const Text('Test alarm, voice, GPS, locking, and SMS workflow safely'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/diagnostics'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.list_alt),
                    title: const Text('Security Activity History'),
                    subtitle: Text('${state.events.length} recorded local audit event(s)'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/activity'),
                  ),
                ],
              ),
            ),

            if (status.protectionMode == ProtectionMode.lostMode) ...[
              const SizedBox(height: DmsSpacing.md),
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: DmsColors.alertRed),
                onPressed: () => context.push('/recovery'),
                icon: const Icon(Icons.lock_open),
                label: const Text('Deactivate Lost Mode via Local Owner Recovery'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
