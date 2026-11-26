import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';

class HomeDashboardScreen extends ConsumerWidget {
  const HomeDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final theme = Theme.of(context);

    final (statusColor, statusLabel, statusSubtitle) = switch (status.protectionMode) {
      ProtectionMode.protectionReady => (
          DmsColors.neonEmerald,
          'Status: Ready',
          'Armed and waiting for your DMS activate command via SMS & notifications.'
        ),
      ProtectionMode.lostMode => (
          DmsColors.alertRed,
          'Status: Alert Mode Active',
          'Recovery mode is active. Alarm, voice recovery, and GPS tracking are engaged.'
        ),
      ProtectionMode.protectionDegraded => (
          DmsColors.warningAmber,
          'Status: Attention Needed',
          'Grant missing permissions or set your custom DMS key to reach Ready status.'
        ),
      _ => (
          DmsColors.neonCyan,
          'Status: Ready to Configure',
          'Set your memorable DMS key and permissions to arm instant SMS protection.'
        ),
    };

    bool permGranted(String id) =>
        state.permissions.any((p) => p.id == id && p.granted);

    final lastTestLabel = status.lastTestTimestampMs > 0
        ? DateFormat.yMMMd().add_jm().format(
            DateTime.fromMillisecondsSinceEpoch(status.lastTestTimestampMs),
          )
        : 'Not tested yet';

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        centerTitle: true,
        leading: IconButton(
          tooltip: 'Refresh Status',
          icon: const Icon(Icons.refresh_rounded),
          onPressed: () => ref.read(dmsControllerProvider.notifier).refreshAll(),
        ),
        title: const Column(
          children: [
            Text(
              AppBranding.appName,
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                letterSpacing: 1.4,
              ),
            ),
            Text(
              AppBranding.fullName,
              style: TextStyle(
                fontSize: 11,
                color: DmsColors.slateGrey,
                letterSpacing: 0.4,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Settings',
            icon: const Icon(Icons.settings_outlined),
            onPressed: () => context.go('/settings'),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          color: DmsColors.neonCyan,
          onRefresh: () => ref.read(dmsControllerProvider.notifier).refreshAll(),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(
              DmsSpacing.md,
              DmsSpacing.sm,
              DmsSpacing.md,
              DmsSpacing.lg,
            ),
            children: [
              // Hero Glowing Shield Orb (matching reference design)
              Column(
                children: [
                  const SizedBox(height: 6),
                  _HeroShieldOrb(color: statusColor),
                  const SizedBox(height: 18),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: statusColor,
                          boxShadow: [
                            BoxShadow(
                              color: statusColor.withValues(alpha: 0.8),
                              blurRadius: 10,
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        statusLabel,
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Text(
                      statusSubtitle,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodySmall?.copyWith(fontSize: 13),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // Features Ready Frosted Glass Card
              DmsSectionCard(
                title: 'Features Ready',
                trailing: TextButton(
                  onPressed: () => context.push('/permissions'),
                  child: const Text('Permissions'),
                ),
                child: Column(
                  children: [
                    _ReadinessRow(
                      label: 'SMS & Notification Trigger',
                      ok: (permGranted('receive_sms') || status.notificationListenerEnabled),
                      detail: status.notificationListenerEnabled
                          ? 'SMS + Notifications'
                          : (permGranted('receive_sms') ? 'Direct SMS Ready' : 'Enable Trigger'),
                    ),
                    _ReadinessRow(
                      label: 'Custom Command Key',
                      ok: status.smsCredentialsConfigured,
                      detail: status.customKeyConfigured
                          ? 'Memorable Key Set'
                          : (status.smsCredentialsConfigured ? 'HMAC Sheet Set' : 'Set Key'),
                    ),
                    _ReadinessRow(
                      label: 'Supported Device Lock',
                      ok: status.deviceAdminEnabled || status.demoModeEnabled,
                      detail: status.demoModeEnabled
                          ? 'Safe Demo Mode'
                          : (status.deviceAdminEnabled ? 'Device Admin On' : 'Authorize'),
                    ),
                    const _ReadinessRow(
                      label: 'Offline Recovery Alarm & Voice',
                      ok: true,
                      detail: 'Bundled Ready',
                    ),
                    _ReadinessRow(
                      label: 'GPS Location Recovery',
                      ok: permGranted('fine_location') && status.gpsProviderEnabled,
                      detail: permGranted('fine_location')
                          ? 'GNSS Ready'
                          : 'Permission Needed',
                    ),
                    _ReadinessRow(
                      label: 'Owner Emergency Recovery',
                      ok: status.emergencyPinConfigured,
                      detail: status.emergencyPinConfigured ? 'PIN & Codes Set' : 'Configure PIN',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: DmsSpacing.md),

              // Primary Glowing Pill CTA
              if (status.protectionMode == ProtectionMode.lostMode)
                DmsGlowButton(
                  label: 'Authorized Owner Recovery',
                  icon: Icons.lock_open_rounded,
                  colors: const [Color(0xFFB91C1C), Color(0xFFDC2626), Color(0xFFEF4444)],
                  onPressed: () => context.push('/recovery'),
                )
              else
                DmsGlowButton(
                  label: status.smsCredentialsConfigured
                      ? 'Configure SMS & Custom Key'
                      : 'Arm Protection Setup',
                  icon: Icons.play_arrow_rounded,
                  onPressed: () => context.push(
                    status.smsCredentialsConfigured ? '/sms' : '/setup',
                  ),
                ),
              const SizedBox(height: DmsSpacing.md),

              // Quick Actions Frosted Grid
              DmsSectionCard(
                title: 'Quick Actions',
                child: Wrap(
                  spacing: DmsSpacing.sm,
                  runSpacing: DmsSpacing.sm,
                  children: [
                    _QuickActionBtn(
                      icon: Icons.sms_outlined,
                      label: 'Custom SMS Key',
                      onTap: () => context.push('/sms'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.visibility_outlined,
                      label: 'Preview Alert UI',
                      onTap: () => context.push('/lost-mode-preview'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.fact_check_outlined,
                      label: 'Test Protection',
                      onTap: () => context.push('/diagnostics'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.volume_up_outlined,
                      label: 'Test Alarm',
                      onTap: () => context.go('/alarm'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.location_searching,
                      label: 'View Location',
                      onTap: () => context.go('/locate'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.history_rounded,
                      label: 'Security Logs',
                      onTap: () => context.push('/activity'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: DmsSpacing.md),

              // Device Information Glass Card
              DmsSectionCard(
                title: 'Device Telemetry',
                child: Column(
                  children: [
                    _InfoRow(
                      label: 'Battery',
                      value: status.batteryPercent >= 0
                          ? '${status.batteryPercent}%${status.isCharging ? ' (Charging)' : ''}'
                          : 'Unavailable',
                    ),
                    _InfoRow(
                      label: 'Device Model',
                      value: '${status.manufacturer} ${status.model}',
                    ),
                    _InfoRow(
                      label: 'Android Version',
                      value: 'Android ${status.androidVersion}',
                    ),
                    _InfoRow(
                      label: 'Network Status',
                      value: status.connectivityLabel,
                    ),
                    _InfoRow(
                      label: 'Last Protection Test',
                      value: lastTestLabel,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: DmsSpacing.md),

              // Recent Activity
              DmsSectionCard(
                title: 'Recent Security Logs',
                trailing: TextButton(
                  onPressed: () => context.push('/activity'),
                  child: const Text('View All'),
                ),
                child: state.events.isEmpty
                    ? Text(
                        'No security events recorded yet. Configure your custom DMS key or run a safe test to verify logging.',
                        style: theme.textTheme.bodySmall,
                      )
                    : Column(
                        children: state.events.take(5).map((evt) {
                          final ts = DateFormat.MMMd().add_Hm().format(
                            DateTime.fromMillisecondsSinceEpoch(evt.timestampMs),
                          );
                          final isErr = evt.result.contains('FAIL') ||
                              evt.result.contains('REJECT') ||
                              evt.result.contains('DENIED');
                          final dotColor = isErr
                              ? DmsColors.alertRed
                              : (evt.result.contains('DEMO')
                                  ? DmsColors.warningAmber
                                  : DmsColors.neonEmerald);

                          return ListTile(
                            contentPadding: EdgeInsets.zero,
                            dense: true,
                            leading: Container(
                              width: 28,
                              height: 28,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: dotColor.withValues(alpha: 0.2),
                                border: Border.all(color: dotColor.withValues(alpha: 0.7)),
                              ),
                              child: Icon(
                                isErr ? Icons.close_rounded : Icons.check_rounded,
                                size: 16,
                                color: dotColor,
                              ),
                            ),
                            title: Text(
                              '${evt.category} (${evt.result})',
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                            subtitle: Text(
                              evt.details,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                            trailing: Text(ts, style: theme.textTheme.bodySmall),
                          );
                        }).toList(),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HeroShieldOrb extends StatelessWidget {
  const _HeroShieldOrb({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    // Clean, frame-free Mulika Mwizi emblem with subtle ambient glow (no circular outer border)
    return Container(
      width: 176,
      height: 176,
      decoration: BoxDecoration(
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.30),
            blurRadius: 38,
            spreadRadius: 2,
          ),
          BoxShadow(
            color: DmsColors.securityBlue.withValues(alpha: 0.25),
            blurRadius: 46,
          ),
        ],
      ),
      child: Image.asset(
        'assets/branding/logo.png',
        width: 176,
        height: 176,
        fit: BoxFit.contain,
        filterQuality: FilterQuality.high,
      ),
    );
  }
}

class _ReadinessRow extends StatelessWidget {
  const _ReadinessRow({
    required this.label,
    required this.ok,
    required this.detail,
  });

  final String label;
  final bool ok;
  final String detail;

  @override
  Widget build(BuildContext context) {
    final c = ok ? DmsColors.neonEmerald : DmsColors.warningAmber;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Container(
            width: 22,
            height: 22,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: c.withValues(alpha: 0.2),
              border: Border.all(color: c.withValues(alpha: 0.7)),
            ),
            child: Icon(
              ok ? Icons.check_rounded : Icons.priority_high_rounded,
              size: 14,
              color: c,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(label, style: Theme.of(context).textTheme.bodyMedium),
          ),
          Flexible(
            child: Text(
              detail,
              textAlign: TextAlign.end,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: ok ? DmsColors.neonCyan : DmsColors.warningAmber,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickActionBtn extends StatelessWidget {
  const _QuickActionBtn({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: (MediaQuery.sizeOf(context).width - 72) / 2,
      child: OutlinedButton.icon(
        style: OutlinedButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
        ),
        onPressed: onTap,
        icon: Icon(icon, size: 17, color: DmsColors.neonCyan),
        label: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 13),
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: Theme.of(context)
                  .textTheme
                  .bodyMedium
                  ?.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}
