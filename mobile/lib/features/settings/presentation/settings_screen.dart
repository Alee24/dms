import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';
import '../../authentication/data/future_auth_repository.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  void _toast(BuildContext context, String msg) {
    HapticFeedback.mediumImpact();
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(msg),
          backgroundColor: const Color(0xFF0F2948),
          behavior: SnackBarBehavior.floating,
        ),
      );
  }

  Future<void> _editNickname(
    BuildContext context,
    WidgetRef ref,
    String current,
  ) async {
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
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (res != null) {
      await ref.read(dmsControllerProvider.notifier).setDeviceNickname(res);
      if (context.mounted) _toast(context, 'Device nickname updated.');
    }
  }

  void _showLegalDialog(BuildContext context, String title, String content) {
    HapticFeedback.selectionClick();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(
          child: Text(content, style: const TextStyle(height: 1.45, fontSize: 13)),
        ),
        actions: [
          FilledButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx);
            },
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(dmsControllerProvider);
    final acc = ref.watch(mulikaAccountStateProvider);
    final status = state.status;
    final ctrl = ref.read(dmsControllerProvider.notifier);

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(title: const Text('Settings')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            const Padding(
              padding: EdgeInsets.only(bottom: 10, left: 2),
              child: Text(
                'Tap any category below to expand and configure settings.',
                style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
              ),
            ),

            // 1. GENERAL (Collapsible — includes Account & Subscription Management)
            _CollapsibleSettingsGroup(
              icon: Icons.tune_rounded,
              accentColor: DmsColors.neonCyan,
              title: 'General & Account',
              subtitle: acc.user != null
                  ? '${acc.user!.fullName} • ${acc.isSubscribed ? "Active License" : "Demo Mode"}'
                  : 'Account, Subscription, Nickname, Language & Theme',
              badge: DmsStatusChip(
                label: acc.isSubscribed ? 'Active' : 'Demo',
                color: acc.isSubscribed
                    ? DmsColors.neonEmerald
                    : DmsColors.warningAmber,
              ),
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(
                    Icons.account_circle_outlined,
                    color: DmsColors.neonCyan,
                  ),
                  title: const Text(
                    'Manage Account & Subscription',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                  subtitle: Text(
                    acc.user != null
                        ? '${acc.user!.email ?? acc.user!.phoneNumber ?? ""} • ${acc.isSubscribed ? "Subscribed" : "M-Pesa Payment or Free Trial"}'
                        : 'Sign in, M-Pesa payment (KES 100) or Free Trial',
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/auth/account');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.smartphone_outlined),
                  title: const Text('Device Nickname'),
                  subtitle: Text(
                    status.nickname?.isNotEmpty == true
                        ? status.nickname!
                        : 'Not configured (Optional)',
                  ),
                  trailing: const Icon(Icons.edit_outlined, size: 19),
                  onTap: () => _editNickname(context, ref, status.nickname ?? ''),
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.language_rounded),
                  title: const Text('Application Language'),
                  trailing: DropdownButton<String>(
                    value: state.appLanguage,
                    underline: const SizedBox.shrink(),
                    items: const [
                      DropdownMenuItem(value: 'en', child: Text('English')),
                      DropdownMenuItem(value: 'sw', child: Text('Kiswahili')),
                    ],
                    onChanged: (v) {
                      if (v != null) {
                        ctrl.setAppLanguage(v);
                        _toast(context, 'Language updated.');
                      }
                    },
                  ),
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.brightness_6_outlined),
                  title: const Text('Appearance Theme'),
                  trailing: DropdownButton<ThemeMode>(
                    value: state.themeMode,
                    underline: const SizedBox.shrink(),
                    items: const [
                      DropdownMenuItem(value: ThemeMode.system, child: Text('System')),
                      DropdownMenuItem(value: ThemeMode.light, child: Text('Light')),
                      DropdownMenuItem(value: ThemeMode.dark, child: Text('Dark')),
                    ],
                    onChanged: (m) {
                      if (m != null) {
                        ctrl.setThemeMode(m);
                        _toast(context, 'Theme updated.');
                      }
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: DmsSpacing.sm),

            // 2. SECURITY & ALERT WORD
            _CollapsibleSettingsGroup(
              icon: Icons.shield_outlined,
              accentColor: DmsColors.neonEmerald,
              title: 'Security & Alert Key',
              subtitle: 'Secret alert word, Recovery PIN & Device Admin',
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.key_rounded, color: DmsColors.neonCyan),
                  title: const Text('Secret Alert Word & Backup Codes'),
                  subtitle: Text(
                    status.customKeyConfigured
                        ? 'Configured (hashed securely)'
                        : 'Tap to set your unique word, sentence, or numbers',
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/sms');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.lock_reset_rounded),
                  title: const Text('Local Emergency Recovery PIN'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/recovery');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.admin_panel_settings_outlined),
                  title: const Text('Device Administration'),
                  subtitle: Text(status.deviceAdminEnabled ? 'Enabled' : 'Disabled'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    ref.read(nativeBridgeProvider).requestDeviceAdmin();
                  },
                ),
              ],
            ),
            const SizedBox(height: DmsSpacing.sm),

            // 3. ALARM, LOCATE & PERMISSIONS
            _CollapsibleSettingsGroup(
              icon: Icons.notifications_active_outlined,
              accentColor: DmsColors.warningAmber,
              title: 'Alarm, Locate & Permissions',
              subtitle: 'Siren tones, Recovery Portal sync & Android permissions',
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.volume_up_outlined),
                  title: const Text('Alarm Sound & Contact Preferences'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.go('/alarm');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.cloud_sync_outlined),
                  title: const Text('Location Map & Recovery Portal'),
                  subtitle: Text(
                    status.portalEnrolled
                        ? 'Linked • ${status.pendingLocationCount} pending record(s)'
                        : 'Offline local-only storage',
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.go('/locate');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.security_update_good_outlined),
                  title: const Text('Android Permissions & Background Access'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/permissions');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.info_outline_rounded),
                  title: const Text('Review How It Works & Permissions Guide'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/onboarding');
                  },
                ),
              ],
            ),
            const SizedBox(height: DmsSpacing.sm),

            // 4. PRIVACY & DATA PROTECTION
            _CollapsibleSettingsGroup(
              icon: Icons.privacy_tip_outlined,
              accentColor: DmsColors.securityBlue,
              title: 'Privacy & Data Protection',
              subtitle: 'Kenya Data Protection Act (2019) controls & cleanup',
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.cleaning_services_outlined),
                  title: const Text('Purge Expired Local Records'),
                  subtitle: const Text('Applies retention policy (30d locations / 90d events)'),
                  onTap: () async {
                    await ref.read(dmsDatabaseProvider).purgeExpiredRecords();
                    if (context.mounted) {
                      _toast(context, 'Expired local records purged.');
                    }
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(
                    Icons.delete_forever_outlined,
                    color: DmsColors.alertRed,
                  ),
                  title: const Text('Delete Local Recovery & Event History'),
                  subtitle: const Text('Keeps your Secret Alert Key and Recovery PIN'),
                  onTap: () async {
                    await ref.read(dmsDatabaseProvider).wipeLocalRecoveryData();
                    await ctrl.refreshAll();
                    if (context.mounted) {
                      _toast(context, 'Local recovery history deleted.');
                    }
                  },
                ),
              ],
            ),
            const SizedBox(height: DmsSpacing.sm),

            // 5. DIAGNOSTICS & LOGS
            _CollapsibleSettingsGroup(
              icon: Icons.science_outlined,
              accentColor: DmsColors.neonCyan,
              title: 'Diagnostics & Logs',
              subtitle: 'Safe tests, capabilities & security event register',
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.verified_user_outlined),
                  title: const Text('Device & Managed Capabilities'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/capabilities');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.science_outlined),
                  title: const Text('Diagnostics & Safe Protection Tests'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/diagnostics');
                  },
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.list_alt_rounded),
                  title: const Text('Security Event Register'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () {
                    HapticFeedback.selectionClick();
                    context.push('/activity');
                  },
                ),
              ],
            ),
            const SizedBox(height: DmsSpacing.sm),

            // 6. LEGAL & ABOUT — DMS MULIKA MWIZI
            _CollapsibleSettingsGroup(
              icon: Icons.gavel_rounded,
              accentColor: DmsColors.slateGrey,
              title: 'Legal & About — ${AppBranding.appName}',
              subtitle: 'Terms of Service, Privacy Policy & Version ${AppBranding.appVersion}',
              children: [
                const SizedBox(height: 4),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    AppBranding.displayTitle,
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                  ),
                ),
                const SizedBox(height: 2),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    'Version ${AppBranding.appVersion} • ${AppBranding.developer}',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                ),
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerLeft,
                  child: SelectableText(
                    'App Device ID: ${status.appDeviceId}',
                    style: const TextStyle(fontFamily: 'monospace', fontSize: 11.5),
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: DmsColors.warningAmber.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Text(
                    'Disclaimer: DMS Mulika Mwizi is an alert and recovery aid only — not a guarantee of device recovery. It is most effective immediately after loss while still within the nearby premises.',
                    style: TextStyle(fontSize: 12, height: 1.4),
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _showLegalDialog(
                          context,
                          'DMS Mulika Mwizi — Terms of Service',
                          AppBranding.termsOfServiceText,
                        ),
                        icon: const Icon(Icons.description_outlined, size: 17),
                        label: const Text('Terms of Service'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _showLegalDialog(
                          context,
                          'DMS Mulika Mwizi — Privacy Policy',
                          AppBranding.privacyPolicyText,
                        ),
                        icon: const Icon(Icons.privacy_tip_outlined, size: 17),
                        label: const Text('Privacy Policy'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _CollapsibleSettingsGroup extends StatelessWidget {
  const _CollapsibleSettingsGroup({
    required this.icon,
    required this.accentColor,
    required this.title,
    required this.subtitle,
    required this.children,
    this.badge,
  });

  final IconData icon;
  final Color accentColor;
  final String title;
  final String subtitle;
  final List<Widget> children;
  final Widget? badge;

  @override
  Widget build(BuildContext context) {
    return DmsGlassPanel(
      padding: EdgeInsets.zero,
      borderColor: accentColor.withValues(alpha: 0.32),
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
          childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
          leading: Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: accentColor.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 20, color: accentColor),
          ),
          title: Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                ),
              ),
              if (badge != null) badge!,
            ],
          ),
          subtitle: Text(
            subtitle,
            style: const TextStyle(fontSize: 12, color: DmsColors.slateGrey),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          children: children,
        ),
      ),
    );
  }
}
