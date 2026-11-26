import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

class DiagnosticsScreen extends ConsumerStatefulWidget {
  const DiagnosticsScreen({super.key});

  @override
  ConsumerState<DiagnosticsScreen> createState() => _DiagnosticsScreenState();
}

class _DiagnosticsScreenState extends ConsumerState<DiagnosticsScreen> {
  final Map<String, String> _testOutputs = {};

  void _record(String key, String message) {
    setState(() => _testOutputs[key] = message);
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final bridge = ref.read(nativeBridgeProvider);

    bool perm(String id) => state.permissions.any((p) => p.id == id && p.granted);

    final lastTest = status.lastTestTimestampMs > 0
        ? DateFormat.yMMMd().add_jm().format(
            DateTime.fromMillisecondsSinceEpoch(status.lastTestTimestampMs),
          )
        : 'Never';

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Diagnostics & Protection Tests')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'System & Protection Readiness Diagnostics',
              child: Column(
                children: [
                  _DiagRow('Android Version', 'Android ${status.androidVersion}'),
                  _DiagRow('Device Manufacturer', '${status.manufacturer} ${status.model}'),
                  const _DiagRow('Application Version', AppBranding.appVersion),
                  _DiagRow('Device Administration', status.deviceAdminEnabled ? 'Enabled' : 'Disabled'),
                  _DiagRow('SMS Permission', perm('receive_sms') ? 'Granted' : 'Denied'),
                  _DiagRow('SMS Reception Readiness', status.smsCapable ? 'Cellular SMS Ready' : 'Unavailable'),
                  _DiagRow('Command Auth Readiness', status.smsCredentialsConfigured ? 'Keystore HMAC Ready' : 'Unconfigured'),
                  _DiagRow('GPS Availability', status.gpsProviderEnabled ? 'Provider Enabled' : 'Provider Off'),
                  _DiagRow('Location Permission', perm('fine_location') ? 'Granted' : 'Denied'),
                  const _DiagRow('Alarm Readiness', 'Bundled Offline WAV Ready'),
                  _DiagRow('Notification Permission', perm('notifications') ? 'Granted' : 'Denied'),
                  _DiagRow('Battery Optimization', status.ignoringBatteryOpt ? 'Unrestricted' : 'Restricted by OS'),
                  _DiagRow('Background Execution', status.ignoringBatteryOpt ? 'Eligible' : 'May be restricted by OEM'),
                  _DiagRow('Backend Connectivity', status.hasInternet ? 'Internet Reachable' : 'Offline'),
                  _DiagRow('Sync Queue Size', '${status.pendingLocationCount} pending record(s)'),
                  _DiagRow('Last Successful Test', lastTest),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Controlled Protection Tests',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Tests verify actual device behavior safely. Controlled Lost Mode tests require your Local Emergency Recovery PIN to be configured first so you can never lock yourself out.',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  _TestTile(
                    title: '1. Recovery Alarm Test',
                    result: _testOutputs['alarm'],
                    onRun: () async {
                      await bridge.previewAlarm(state.alarmConfig);
                      _record('alarm', 'Alarm preview started offline.');
                    },
                    secondaryLabel: 'Stop',
                    onSecondary: () async {
                      await bridge.stopAlarm();
                      _record('alarm', 'Alarm stopped.');
                    },
                  ),
                  _TestTile(
                    title: '2. Voice Announcement Test',
                    result: _testOutputs['voice'],
                    onRun: () async {
                      await bridge.previewVoiceAnnouncement(state.alarmConfig);
                      _record('voice', 'Triggered offline voice announcement.');
                    },
                  ),
                  _TestTile(
                    title: '3. GPS Acquisition Test',
                    result: _testOutputs['gps'],
                    onRun: () async {
                      final r = await bridge.testGpsAcquisition();
                      _record(
                        'gps',
                        r['success'] == true
                            ? 'Fix: ${r['latitude']}, ${r['longitude']} (±${r['accuracyMeters']}m)'
                            : '${r['error']}',
                      );
                    },
                  ),
                  _TestTile(
                    title: '4. Supported Device Lock Test',
                    result: _testOutputs['lock'],
                    onRun: () async {
                      final r = await bridge.testDeviceLock();
                      _record('lock', '${r['code']}: ${r['message']}');
                    },
                  ),
                  _TestTile(
                    title: '5. Controlled SMS Activation Engine Test',
                    result: _testOutputs['sms_act'],
                    onRun: () async {
                      final r = await bridge.runControlledSmsSelfTest('ACTIVATE');
                      _record('sms_act', '${r['reasonCode']}: ${r['message']}');
                      await ref.read(dmsControllerProvider.notifier).refreshAll();
                    },
                  ),
                  _TestTile(
                    title: '6. Controlled SMS Deactivation Engine Test',
                    result: _testOutputs['sms_deact'],
                    onRun: () async {
                      final r = await bridge.runControlledSmsSelfTest('DEACTIVATE');
                      _record('sms_deact', '${r['reasonCode']}: ${r['message']}');
                      await ref.read(dmsControllerProvider.notifier).refreshAll();
                    },
                  ),
                  _TestTile(
                    title: '7. Recovery Server Sync Test',
                    result: _testOutputs['sync'],
                    onRun: () async {
                      if (!status.portalEnrolled || status.serverBaseUrl == null) {
                        _record('sync', 'Local-only mode (Recovery Portal not enrolled).');
                        return;
                      }
                      final ok = await ref
                          .read(syncClientProvider)
                          .checkHealth(status.serverBaseUrl!);
                      if (ok) await bridge.triggerImmediateSync();
                      _record('sync', ok ? 'HTTPS server healthy; sync queued.' : 'Server unreachable.');
                    },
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

class _DiagRow extends StatelessWidget {
  const _DiagRow(this.label, this.value);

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
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class _TestTile extends StatelessWidget {
  const _TestTile({
    required this.title,
    required this.onRun,
    this.result,
    this.secondaryLabel,
    this.onSecondary,
  });

  final String title;
  final VoidCallback onRun;
  final String? result;
  final String? secondaryLabel;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w600))),
              if (secondaryLabel != null && onSecondary != null) ...[
                TextButton(onPressed: onSecondary, child: Text(secondaryLabel!)),
                const SizedBox(width: 4),
              ],
              OutlinedButton(onPressed: onRun, child: const Text('Run')),
            ],
          ),
          if (result != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(result!, style: const TextStyle(fontSize: 12, color: DmsColors.securityBlue)),
            ),
          const Divider(height: 12),
        ],
      ),
    );
  }
}
