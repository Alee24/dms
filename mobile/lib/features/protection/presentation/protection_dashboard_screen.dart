import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';
import '../../../shared/widgets/live_mode_dialogs.dart';
import '../../authentication/data/future_auth_repository.dart';

class ProtectionDashboardScreen extends ConsumerWidget {
  const ProtectionDashboardScreen({super.key});

  void _toast(BuildContext context, String msg, {bool isError = false}) {
    if (isError) {
      HapticFeedback.heavyImpact();
    } else {
      HapticFeedback.mediumImpact();
    }
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(msg),
          backgroundColor: isError ? DmsColors.alertRed : const Color(0xFF0F2948),
          behavior: SnackBarBehavior.floating,
        ),
      );
  }

  Future<void> _promptPaymentForLiveMode(BuildContext context) async {
    HapticFeedback.heavyImpact();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Live Mode Requires Payment'),
        content: const Text(
          'Safe Demo Mode stays active before payment so you can safely test alarms and the Alert Screen.\n\nComplete your one-time M-Pesa payment or request a free trial to unlock Live Mode and SMS/WhatsApp/Email triggers.',
        ),
        actions: [
          TextButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx);
            },
            child: const Text('Stay in Demo'),
          ),
          FilledButton.icon(
            onPressed: () {
              HapticFeedback.mediumImpact();
              Navigator.pop(ctx);
              context.push('/auth/account');
            },
            icon: const Icon(Icons.payments_rounded, size: 18),
            label: const Text('Go to Payment'),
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

    final isSubscribed = acc.isSubscribed;
    final inLostMode = status.protectionMode == ProtectionMode.lostMode;
    final demoActive = !isSubscribed || status.demoModeEnabled;
    final grantedPerms = state.permissions.where((p) => p.granted).length;
    final totalPerms = state.permissions.length;

    final keyReady = status.customKeyConfigured || status.smsCredentialsConfigured;
    final pinReady = status.emergencyPinConfigured;
    final permsReady = totalPerms > 0 && grantedPerms >= 3;
    final contactReady = state.alarmConfig.primaryRecoveryPhone.trim().isNotEmpty;
    final readyCount =
        [keyReady, pinReady, permsReady, contactReady].where((x) => x).length;

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        title: const Text('Protection Center'),
        actions: [
          IconButton(
            tooltip: 'Guided Setup',
            icon: const Icon(Icons.auto_fix_high_rounded),
            onPressed: () {
              HapticFeedback.selectionClick();
              context.push('/setup');
            },
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // 1. Hero Protection Mode Card
            DmsGlassPanel(
              borderColor: (inLostMode
                      ? DmsColors.alertRed
                      : (demoActive ? DmsColors.warningAmber : DmsColors.neonEmerald))
                  .withValues(alpha: 0.65),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: (inLostMode
                                  ? DmsColors.alertRed
                                  : (demoActive
                                      ? DmsColors.warningAmber
                                      : DmsColors.neonEmerald))
                              .withValues(alpha: 0.2),
                        ),
                        child: Icon(
                          inLostMode
                              ? Icons.warning_amber_rounded
                              : (demoActive
                                  ? Icons.science_rounded
                                  : Icons.verified_user_rounded),
                          color: inLostMode
                              ? DmsColors.alertRed
                              : (demoActive
                                  ? DmsColors.warningAmber
                                  : DmsColors.neonEmerald),
                          size: 26,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              inLostMode
                                  ? 'Alert Mode Active'
                                  : (demoActive
                                      ? 'Safe Demo Mode Active'
                                      : 'Live Protection Mode'),
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              inLostMode
                                  ? 'Loud alarm & recovery screen active.'
                                  : (demoActive
                                      ? 'Safe testing enabled — phone lock is simulated until you switch to Live Mode.'
                                      : 'Real screen lock, loud alarm, and Direct Boot restart recovery armed.'),
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: DmsColors.slateGrey,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  const Divider(height: 1),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text(
                      'Safe Demo Mode (Test Without Locking Phone)',
                      style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5),
                    ),
                    subtitle: Text(
                      !isSubscribed
                          ? 'Active automatically until you pay or start a trial'
                          : (status.demoModeEnabled
                              ? 'ON — tap to switch to Live Mode'
                              : 'OFF — Live phone lock enabled'),
                      style: const TextStyle(fontSize: 12),
                    ),
                    value: demoActive,
                    activeColor: DmsColors.warningAmber,
                    onChanged: (val) async {
                      if (!isSubscribed && !val) {
                        await _promptPaymentForLiveMode(context);
                        return;
                      }
                      if (!val) {
                        // Turning Live Mode ON (Demo -> Live): show recovery guide popup
                        final proceed = await showArmingRecoveryGuideDialog(
                          context,
                          ref,
                          confirmLabel: 'Enable Live Mode',
                        );
                        if (!proceed) return;
                        await ctrl.setDemoMode(false);
                        if (context.mounted) {
                          _toast(context, 'Live Protection Mode enabled!');
                        }
                      } else {
                        // Turning Live Mode OFF (Live -> Demo): require password verification
                        final verified = await verifyPasswordToUnlockLiveMode(
                          context,
                          ref,
                          title: 'Password Required to Turn Off Live Mode',
                          subtitle:
                              'Enter your account password (or Local Recovery PIN) to switch out of Live Protection Mode into Safe Demo Mode.',
                        );
                        if (!verified) return;
                        await ctrl.setDemoMode(true);
                        if (context.mounted) {
                          _toast(
                            context,
                            'Switched to Safe Demo Mode — testing will not lock your phone.',
                          );
                        }
                      }
                    },
                  ),
                  if (inLostMode) ...[
                    const SizedBox(height: 8),
                    DmsGlowButton(
                      label: 'Open Owner Recovery & Stop Alert',
                      icon: Icons.lock_open_rounded,
                      colors: const [Color(0xFFDC2626), Color(0xFFEF4444)],
                      onPressed: () {
                        HapticFeedback.mediumImpact();
                        context.push('/recovery');
                      },
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2. Simple Setup Checklist
            DmsSectionCard(
              title: 'Protection Readiness ($readyCount / 4 Ready)',
              accentColor: readyCount == 4 ? DmsColors.neonEmerald : DmsColors.neonCyan,
              child: Column(
                children: [
                  _ChecklistRow(
                    icon: Icons.key_rounded,
                    title: '1. Secret Alert Word / Sentence',
                    subtitle: keyReady
                        ? 'Configured (hashed in Android Keystore)'
                        : 'Tap to set your unique word, sentence, or numbers',
                    ready: keyReady,
                    onTap: () => context.push('/sms'),
                  ),
                  const Divider(height: 1),
                  _ChecklistRow(
                    icon: Icons.pin_outlined,
                    title: '2. Local Recovery PIN & Backup Codes',
                    subtitle: pinReady
                        ? 'Configured for offline & restart unlock'
                        : 'Set a backup PIN to unlock after restart',
                    ready: pinReady,
                    onTap: () => context.push('/recovery'),
                  ),
                  const Divider(height: 1),
                  _ChecklistRow(
                    icon: Icons.security_rounded,
                    title: '3. Android Security Permissions',
                    subtitle: '$grantedPerms of $totalPerms permissions granted',
                    ready: permsReady,
                    onTap: () => context.push('/permissions'),
                  ),
                  const Divider(height: 1),
                  _ChecklistRow(
                    icon: Icons.phone_in_talk_outlined,
                    title: '4. Return Contact & Loud Alarm',
                    subtitle: contactReady
                        ? 'Contact: ${state.alarmConfig.primaryRecoveryPhone}'
                        : 'Add a return number shown on the Alert Screen',
                    ready: contactReady,
                    onTap: () => context.go('/alarm'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 3. Safe Demo & Testing Tools (Always Usable Pre-Payment!)
            DmsSectionCard(
              title: 'Test Safely (Demo Mode)',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Preview how DMS Mulika Mwizi alerts people nearby and verifies your credentials without locking yourself out.',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: () {
                            HapticFeedback.mediumImpact();
                            context.push('/lost-mode-preview');
                          },
                          icon: const Icon(Icons.visibility_rounded, size: 18),
                          label: const Text('Alert Preview'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () {
                            HapticFeedback.mediumImpact();
                            context.push('/diagnostics');
                          },
                          icon: const Icon(Icons.science_outlined, size: 18),
                          label: const Text('Safe Tests'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: () {
                      HapticFeedback.selectionClick();
                      context.push('/setup');
                    },
                    icon: const Icon(Icons.checklist_rounded, size: 18),
                    label: const Text('Run 4-Step Guided Setup Wizard'),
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

class _ChecklistRow extends StatelessWidget {
  const _ChecklistRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.ready,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool ready;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: (ready ? DmsColors.neonEmerald : DmsColors.warningAmber)
              .withValues(alpha: 0.16),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(
          icon,
          size: 20,
          color: ready ? DmsColors.neonEmerald : DmsColors.warningAmber,
        ),
      ),
      title: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(fontSize: 12, color: DmsColors.slateGrey),
      ),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          DmsStatusChip(
            label: ready ? 'Ready' : 'Setup',
            color: ready ? DmsColors.neonEmerald : DmsColors.warningAmber,
          ),
          const SizedBox(width: 4),
          const Icon(Icons.chevron_right_rounded, size: 18),
        ],
      ),
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
    );
  }
}
