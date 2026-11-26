import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  Future<void> _editNickname(BuildContext context, WidgetRef ref, String current) async {
    final ctrl = TextEditingController(text: current);
    final res = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Device Nickname'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(
            labelText: 'Optional Device Nickname',
            hintText: 'e.g. Primary Work Phone',
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (res != null) {
      await ref.read(dmsControllerProvider.notifier).setDeviceNickname(res);
    }
  }

  void _showLegalDialog(BuildContext context, String title, String content) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(child: Text(content)),
        actions: [
          FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final ctrl = ref.read(dmsControllerProvider.notifier);

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // 0. Mulika Mwizi Account, Free Trial & One-Time License
            DmsSectionCard(
              title: 'Account, Free Trial & One-Time License',
              accentColor: DmsColors.neonCyan,
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.account_circle_outlined, color: DmsColors.neonCyan),
                    title: const Text('Sign Up / Login & License Status'),
                    subtitle: const Text(
                      'M-Pesa (KES 100), International (\$1 USD), or Request 30-Day Free Trial',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/auth/account'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 1. General
            DmsSectionCard(
              title: 'General',
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.smartphone_outlined),
                    title: const Text('Device Nickname'),
                    subtitle: Text(status.nickname?.isNotEmpty == true ? status.nickname! : 'Not configured (Optional)'),
                    trailing: const Icon(Icons.edit_outlined),
                    onTap: () => _editNickname(context, ref, status.nickname ?? ''),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.language),
                    title: const Text('Application Language'),
                    trailing: DropdownButton<String>(
                      value: state.appLanguage,
                      underline: const SizedBox.shrink(),
                      items: const [
                        DropdownMenuItem(value: 'en', child: Text('English')),
                        DropdownMenuItem(value: 'sw', child: Text('Kiswahili')),
                      ],
                      onChanged: (v) {
                        if (v != null) ctrl.setAppLanguage(v);
                      },
                    ),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.brightness_6_outlined),
                    title: const Text('Theme'),
                    trailing: DropdownButton<ThemeMode>(
                      value: state.themeMode,
                      underline: const SizedBox.shrink(),
                      items: const [
                        DropdownMenuItem(value: ThemeMode.system, child: Text('System')),
                        DropdownMenuItem(value: ThemeMode.light, child: Text('Light')),
                        DropdownMenuItem(value: ThemeMode.dark, child: Text('Dark')),
                      ],
                      onChanged: (m) {
                        if (m != null) ctrl.setThemeMode(m);
                      },
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2. Security
            DmsSectionCard(
              title: 'Security',
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.sms_outlined),
                    title: const Text('SMS Credentials & Command Sheet'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/sms'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.lock_reset),
                    title: const Text('Local Emergency Recovery'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/recovery'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.admin_panel_settings_outlined),
                    title: const Text('Device Administration'),
                    subtitle: Text(status.deviceAdminEnabled ? 'Enabled' : 'Disabled'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => ref.read(nativeBridgeProvider).requestDeviceAdmin(),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 3. Recovery & Connectivity
            DmsSectionCard(
              title: 'Recovery & Connectivity',
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.volume_up_outlined),
                    title: const Text('Alarm, Contact & Announcement Preferences'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.go('/alarm'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.cloud_sync_outlined),
                    title: const Text('Location Sync & Recovery Portal Enrollment'),
                    subtitle: Text(
                      status.portalEnrolled
                          ? 'Enrolled • ${status.pendingLocationCount} pending record(s)'
                          : 'Offline local-only storage',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.go('/locate'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.security_update_good_outlined),
                    title: const Text('Android Permissions & Background Execution'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/permissions'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 4. Privacy (Kenya Data Protection Act, 2019 aligned)
            DmsSectionCard(
              title: 'Privacy & Data Protection',
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.cleaning_services_outlined),
                    title: const Text('Purge Expired Local Records'),
                    subtitle: const Text('Applies configured retention policy (30d synced locations / 90d events)'),
                    onTap: () async {
                      await ref.read(dmsDatabaseProvider).purgeExpiredRecords();
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Expired local records purged.')),
                        );
                      }
                    },
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.delete_forever_outlined, color: DmsColors.alertRed),
                    title: const Text('Delete Local Recovery & Event History'),
                    subtitle: const Text('Preserves your SMS keys and Recovery PIN'),
                    onTap: () async {
                      await ref.read(dmsDatabaseProvider).wipeLocalRecoveryData();
                      await ctrl.refreshAll();
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Local recovery history deleted.')),
                        );
                      }
                    },
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 5. Diagnostics
            DmsSectionCard(
              title: 'Diagnostics',
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.verified_user_outlined),
                    title: const Text('Device & Managed Capabilities'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/capabilities'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.science_outlined),
                    title: const Text('Diagnostics & Controlled Protection Tests'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/diagnostics'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.list_alt),
                    title: const Text('Security Event Register'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/activity'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 6. About
            DmsSectionCard(
              title: 'About',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    AppBranding.displayTitle,
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                  ),
                  const Text(AppBranding.tagline, style: TextStyle(color: DmsColors.slateGrey)),
                  const SizedBox(height: 6),
                  const Text('Version ${AppBranding.appVersion} • ${AppBranding.developer}'),
                  Text(
                    'App Device ID: ${status.appDeviceId}',
                    style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      TextButton(
                        onPressed: () => _showLegalDialog(
                          context,
                          'Privacy Policy (Kenya DPA 2019 Aligned)',
                          'DMS — Dead Man Switch processes SMS authentication, device locking, recovery alarms, and local voice recordings strictly on your device. DMS never collects or uploads unrelated personal SMS messages, contacts, call logs, photos, browser history, or voice recordings. Authorized recovery GPS coordinates are collected solely during active Lost Mode and uploaded over HTTPS only if you explicitly enroll in the optional read-only Recovery Portal.',
                        ),
                        child: const Text('Privacy Policy'),
                      ),
                      TextButton(
                        onPressed: () => _showLegalDialog(
                          context,
                          'Terms of Service',
                          'DMS — Dead Man Switch is provided by KK Dynamic Enterprise Solutions Ltd. exclusively for legitimate device owners to protect and recover their own authorized Android devices. Misuse for covert surveillance or unauthorized device control is strictly prohibited. Standard Android OS restrictions apply to hardware restarts, battery depletion, and factory resets.',
                        ),
                        child: const Text('Terms of Service'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
