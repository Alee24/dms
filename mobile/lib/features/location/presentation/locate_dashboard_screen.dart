import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';

class LocateDashboardScreen extends ConsumerStatefulWidget {
  const LocateDashboardScreen({super.key});

  @override
  ConsumerState<LocateDashboardScreen> createState() => _LocateDashboardScreenState();
}

class _LocateDashboardScreenState extends ConsumerState<LocateDashboardScreen> {
  final _serverUrlCtrl = TextEditingController(text: 'https://recovery.dms.example.com');
  bool _enrolling = false;
  String? _issuedRecoveryCredential;

  @override
  void dispose() {
    _serverUrlCtrl.dispose();
    super.dispose();
  }

  Future<void> _enroll() async {
    setState(() {
      _enrolling = true;
      _issuedRecoveryCredential = null;
    });
    try {
      final res = await ref
          .read(dmsControllerProvider.notifier)
          .enrollInRecoveryPortal(_serverUrlCtrl.text.trim());
      setState(() => _issuedRecoveryCredential = res.recoveryPortalCredential);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
      }
    } finally {
      if (mounted) setState(() => _enrolling = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final loc = status.lastKnownLocation;
    final bridge = ref.read(nativeBridgeProvider);

    final lastSyncText = status.lastSyncTimestampMs > 0
        ? DateFormat.yMMMd().add_jm().format(
            DateTime.fromMillisecondsSinceEpoch(status.lastSyncTimestampMs),
          )
        : 'Never synchronized';

    return Scaffold(
      appBar: AppBar(title: const Text('Locate & Recovery Sync')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Last Known Recovery Location (Real GNSS)',
              trailing: DmsStatusChip(
                label: status.gpsProviderEnabled ? 'GNSS ENABLED' : 'GPS OFF',
                color: status.gpsProviderEnabled
                    ? DmsColors.neonEmerald
                    : DmsColors.warningAmber,
              ),
              child: loc == null
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'No recovery coordinates captured yet. Mulika Mwizi collects real GNSS/GPS coordinates only during active Lost Mode or when you manually capture a fix below.',
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton.icon(
                          onPressed: () async {
                            final fix = await bridge.testGpsAcquisition();
                            await ref.read(dmsControllerProvider.notifier).refreshAll();
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(
                                    fix['success'] == true
                                        ? 'Real GPS fix saved: ${fix['latitude']}, ${fix['longitude']}'
                                        : '${fix['error']}',
                                  ),
                                ),
                              );
                            }
                          },
                          icon: const Icon(Icons.my_location),
                          label: const Text('Acquire Real GPS Fix Now'),
                        ),
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${loc.latitude.toStringAsFixed(6)}, ${loc.longitude.toStringAsFixed(6)}',
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text('Accuracy: ±${loc.accuracyMeters.round()} meters • Provider: ${loc.provider.toUpperCase()}'),
                        Text('Recorded Timestamp: ${loc.recordedAt}'),
                        const SizedBox(height: 10),
                        if (status.hasInternet)
                          SizedBox(
                            height: 200,
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(8),
                              child: FlutterMap(
                                options: MapOptions(
                                  initialCenter: LatLng(loc.latitude, loc.longitude),
                                  initialZoom: 15,
                                ),
                                children: [
                                  TileLayer(
                                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                                    userAgentPackageName: 'ke.co.kkdes.dms',
                                  ),
                                  MarkerLayer(
                                    markers: [
                                      Marker(
                                        point: LatLng(loc.latitude, loc.longitude),
                                        width: 36,
                                        height: 36,
                                        child: const Icon(
                                          Icons.location_pin,
                                          color: DmsColors.alertRed,
                                          size: 36,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          )
                        else
                          const Text(
                            'Offline mode: coordinates are displayed directly from encrypted local storage without requiring online map tiles.',
                            style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                          ),
                        const SizedBox(height: 10),
                        OutlinedButton.icon(
                          onPressed: () {
                            Clipboard.setData(
                              ClipboardData(text: '${loc.latitude}, ${loc.longitude}'),
                            );
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Coordinates copied.')),
                            );
                          },
                          icon: const Icon(Icons.copy, size: 18),
                          label: const Text('Copy Coordinates'),
                        ),
                      ],
                    ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Synchronization Status & Reporting Frequency',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Active Recovery Incident: ${status.activeIncidentId ?? 'None'}'),
                  Text('Pending Offline Location Records: ${status.pendingLocationCount}'),
                  Text('Last Successful Upload: $lastSyncText'),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    value: state.reportingIntervalSec,
                    decoration: const InputDecoration(
                      labelText: 'Target Lost Mode Reporting Interval',
                      border: OutlineInputBorder(),
                    ),
                    items: const [
                      DropdownMenuItem(value: 30, child: Text('30 seconds (Adaptive High)')),
                      DropdownMenuItem(value: 60, child: Text('60 seconds (Balanced Default)')),
                      DropdownMenuItem(value: 120, child: Text('120 seconds (Battery Saver)')),
                      DropdownMenuItem(value: 300, child: Text('300 seconds (Extended Window)')),
                    ],
                    onChanged: (v) {
                      if (v != null) {
                        ref.read(dmsControllerProvider.notifier).setReportingInterval(v);
                      }
                    },
                  ),
                  const SizedBox(height: 10),
                  if (status.portalEnrolled)
                    OutlinedButton.icon(
                      onPressed: () async {
                        await bridge.triggerImmediateSync();
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Queued pending recovery location sync.')),
                          );
                        }
                      },
                      icon: const Icon(Icons.sync),
                      label: const Text('Sync Pending Records Now'),
                    ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Optional Read-Only Recovery Portal Enrollment',
              trailing: DmsStatusChip(
                label: status.portalEnrolled ? 'ENROLLED' : 'LOCAL ONLY',
                color: status.portalEnrolled
                    ? DmsColors.protectedGreen
                    : DmsColors.slateGrey,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Enrolling allows your device to upload Lost Mode GPS fixes to the read-only Recovery Portal whenever internet becomes available. No user account is required and the server can never control your phone.',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  Text('Device ID: ${status.appDeviceId}', style: const TextStyle(fontFamily: 'monospace', fontSize: 12)),
                  const SizedBox(height: 10),
                  if (!status.portalEnrolled) ...[
                    TextField(
                      controller: _serverUrlCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Recovery Server HTTPS URL',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 10),
                    FilledButton.icon(
                      onPressed: _enrolling ? null : _enroll,
                      icon: const Icon(Icons.cloud_upload_outlined),
                      label: Text(_enrolling ? 'Enrolling...' : 'Enroll Device (Account-Free)'),
                    ),
                  ] else ...[
                    Text('Server: ${status.serverBaseUrl ?? 'Configured'}'),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: () async {
                        await ref
                            .read(dmsControllerProvider.notifier)
                            .unenrollFromRecoveryPortal(purge: true);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Device unenrolled and remote recovery records purged.')),
                          );
                        }
                      },
                      icon: const Icon(Icons.link_off, color: DmsColors.alertRed),
                      label: const Text('Unenroll & Purge Remote Data'),
                    ),
                  ],
                  if (_issuedRecoveryCredential != null) ...[
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: DmsColors.warningAmber.withValues(alpha: 0.14),
                        border: Border.all(color: DmsColors.warningAmber),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'SAVE THIS OWNER RECOVERY PORTAL CREDENTIAL OFF-DEVICE NOW (shown once):',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
                          ),
                          const SizedBox(height: 6),
                          SelectableText(
                            _issuedRecoveryCredential!,
                            style: const TextStyle(fontFamily: 'monospace', fontWeight: FontWeight.w700),
                          ),
                          TextButton.icon(
                            onPressed: () {
                              Clipboard.setData(ClipboardData(text: _issuedRecoveryCredential!));
                            },
                            icon: const Icon(Icons.copy, size: 16),
                            label: const Text('Copy Credential'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
