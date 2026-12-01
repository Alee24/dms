import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';
import '../../photos/presentation/recovery_photos_screen.dart';

class LocateDashboardScreen extends ConsumerStatefulWidget {
  const LocateDashboardScreen({super.key});

  @override
  ConsumerState<LocateDashboardScreen> createState() => _LocateDashboardScreenState();
}

class _LocateDashboardScreenState extends ConsumerState<LocateDashboardScreen> {
  final _serverUrlCtrl = TextEditingController(text: AppBranding.defaultServerUrl);
  bool _consentChecked = false;
  bool _busy = false;
  String? _issuedCredential;
  String? _statusMsg;

  @override
  void dispose() {
    _serverUrlCtrl.dispose();
    super.dispose();
  }

  void _toast(String msg, {bool isError = false}) {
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

  Future<void> _captureNow() async {
    setState(() => _busy = true);
    try {
      final res = await ref.read(nativeBridgeProvider).testGpsAcquisition();
      await ref.read(dmsControllerProvider.notifier).refreshAll();
      final ok = res['success'] == true || res['latitude'] != null;
      final lat = (res['latitude'] as num?)?.toDouble();
      final lng = (res['longitude'] as num?)?.toDouble();
      final acc = (res['accuracyMeters'] as num?)?.toDouble() ?? 0.0;
      final msg = (ok && lat != null && lng != null)
          ? 'GPS fix acquired: ${lat.toStringAsFixed(5)}, ${lng.toStringAsFixed(5)} (±${acc.toStringAsFixed(0)}m)'
          : 'Could not acquire GPS fix — ensure Location is enabled on your phone.';
      setState(() => _statusMsg = msg);
      if (mounted) _toast(msg, isError: !(ok && lat != null && lng != null));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _enroll() async {
    if (!_consentChecked) {
      _toast('Please confirm consent before linking with the Recovery Portal.', isError: true);
      return;
    }
    setState(() => _busy = true);
    try {
      final res = await ref
          .read(dmsControllerProvider.notifier)
          .enrollInRecoveryPortal(_serverUrlCtrl.text.trim());
      setState(() {
        _issuedCredential = res.recoveryPortalCredential;
        _statusMsg = 'Device enrolled! Save your Recovery Credential safely off this phone.';
      });
      if (mounted) _toast('Recovery Portal linked successfully!');
    } catch (e) {
      setState(() => _statusMsg = 'Enrollment failed: $e');
      if (mounted) _toast('Enrollment failed: $e', isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _syncNow() async {
    setState(() => _busy = true);
    try {
      await ref.read(nativeBridgeProvider).triggerImmediateSync();
      await ref.read(dmsControllerProvider.notifier).refreshAll();
      const msg = 'Recovery sync triggered with mulika.kkdes.co.ke.';
      setState(() => _statusMsg = msg);
      if (mounted) _toast(msg);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _unenroll() async {
    setState(() => _busy = true);
    try {
      await ref.read(dmsControllerProvider.notifier).unenrollFromRecoveryPortal(purge: true);
      setState(() {
        _issuedCredential = null;
        _statusMsg = 'Unenrolled and purged remote recovery records.';
      });
      if (mounted) _toast('Unenrolled from Recovery Portal and purged remote records.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final loc = status.lastKnownLocation;
    final mapCenter = loc != null
        ? LatLng(loc.latitude, loc.longitude)
        : const LatLng(-1.286389, 36.817223);

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(title: const Text('Locate & Recovery Map')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // 1. Privacy Transparency Banner
            DmsGlassPanel(
              borderColor: DmsColors.neonCyan.withValues(alpha: 0.45),
              padding: const EdgeInsets.all(12),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.privacy_tip_outlined, color: DmsColors.neonCyan, size: 20),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Zero Continuous Tracking: GPS stays OFF while DMS Mulika Mwizi is idle. Location updates activate ONLY when your secret alert key triggers Lost Mode, or when you manually tap "Test GPS Fix" below.',
                      style: TextStyle(fontSize: 12.5, height: 1.4),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2. Interactive Map & Quick GPS Fix Card
            DmsSectionCard(
              title: 'Device Location Preview',
              accentColor: DmsColors.neonEmerald,
              trailing: DmsStatusChip(
                label: loc != null ? '±${loc.accuracyMeters.toStringAsFixed(0)}m' : 'Idle',
                color: loc != null ? DmsColors.neonEmerald : DmsColors.slateGrey,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: SizedBox(
                      height: 220,
                      child: FlutterMap(
                        options: MapOptions(
                          initialCenter: mapCenter,
                          initialZoom: loc != null ? 15.5 : 11.5,
                        ),
                        children: [
                          TileLayer(
                            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                            userAgentPackageName: AppBranding.packageId,
                          ),
                          if (loc != null)
                            MarkerLayer(
                              markers: [
                                Marker(
                                  point: mapCenter,
                                  width: 44,
                                  height: 44,
                                  child: const Icon(
                                    Icons.location_on_rounded,
                                    color: DmsColors.alertRed,
                                    size: 40,
                                  ),
                                ),
                              ],
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (loc != null)
                    Text(
                      'Last Fix: ${loc.latitude.toStringAsFixed(5)}, ${loc.longitude.toStringAsFixed(5)}  •  Battery ${loc.batteryPercent ?? status.batteryPercent}%',
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 12,
                        color: DmsColors.neonCyan,
                      ),
                    )
                  else
                    const Text(
                      'No GPS coordinates recorded yet. Tap below to verify GPS reception.',
                      style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                    ),
                  const SizedBox(height: 12),
                  DmsGlowButton(
                    label: _busy ? 'Acquiring GPS Fix...' : 'Test GPS Fix Now',
                    icon: Icons.my_location_rounded,
                    onPressed: _busy ? null : _captureNow,
                  ),
                  if (_statusMsg != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _statusMsg!,
                      style: const TextStyle(fontSize: 12, color: DmsColors.neonCyan),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2B. Saved Lost-Mode Front-Camera Photos (shown right alongside the map)
            const RecoveryPhotosStripCard(maxPreview: 12),
            const SizedBox(height: DmsSpacing.md),

            // 3. Recovery Portal Cloud Sync (Optional, Collapsible)
            DmsGlassPanel(
              padding: EdgeInsets.zero,
              child: ExpansionTile(
                initiallyExpanded: status.portalEnrolled,
                shape: const Border(),
                collapsedShape: const Border(),
                leading: Icon(
                  status.portalEnrolled
                      ? Icons.cloud_done_rounded
                      : Icons.cloud_upload_outlined,
                  color: status.portalEnrolled
                      ? DmsColors.neonEmerald
                      : DmsColors.neonCyan,
                ),
                title: const Text(
                  'Web Recovery Portal Sync',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                ),
                subtitle: Text(
                  status.portalEnrolled
                      ? 'Linked • ${status.pendingLocationCount} pending upload(s)'
                      : 'Optional: view triggered GPS map at mulika.kkdes.co.ke',
                  style: const TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                ),
                childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                children: [
                  if (!status.portalEnrolled) ...[
                    const Text(
                      'Enroll your device if you want triggered Alert Mode GPS updates uploaded securely over HTTPS to your read-only Recovery Portal.',
                      style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _serverUrlCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Recovery Server URL',
                        prefixIcon: Icon(Icons.link_rounded),
                      ),
                    ),
                    const SizedBox(height: 6),
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: _consentChecked,
                      onChanged: (v) => setState(() => _consentChecked = v ?? false),
                      title: const Text(
                        'I consent to uploading GPS coordinates ONLY while Alert Mode is active.',
                        style: TextStyle(fontSize: 12.5),
                      ),
                    ),
                    const SizedBox(height: 8),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: _busy ? null : _enroll,
                        icon: const Icon(Icons.cloud_done_outlined, size: 18),
                        label: const Text('Enroll in Recovery Portal'),
                      ),
                    ),
                  ] else ...[
                    if (_issuedCredential != null) ...[
                      Container(
                        padding: const EdgeInsets.all(10),
                        margin: const EdgeInsets.only(bottom: 10),
                        decoration: BoxDecoration(
                          color: DmsColors.neonEmerald.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: SelectableText(
                                'Recovery Code: $_issuedCredential',
                                style: const TextStyle(
                                  fontFamily: 'monospace',
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12.5,
                                ),
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.copy_rounded, size: 18),
                              onPressed: () {
                                Clipboard.setData(
                                  ClipboardData(text: _issuedCredential!),
                                );
                                _toast('Recovery portal code copied!');
                              },
                            ),
                          ],
                        ),
                      ),
                    ],
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: _busy ? null : _syncNow,
                            icon: const Icon(Icons.sync_rounded, size: 18),
                            label: const Text('Sync Now'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: DmsColors.alertRed,
                            ),
                            onPressed: _busy ? null : _unenroll,
                            icon: const Icon(Icons.delete_outline_rounded, size: 18),
                            label: const Text('Unenroll'),
                          ),
                        ),
                      ],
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
