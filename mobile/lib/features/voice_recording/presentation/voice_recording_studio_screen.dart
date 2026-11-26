import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:permission_handler/permission_handler.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

/// Custom Voice Recording Studio (Section 15).
/// - Requests microphone permission ONLY when the owner explicitly taps Record.
/// - Recordings are stored locally on device and NEVER uploaded.
class VoiceRecordingStudioScreen extends ConsumerStatefulWidget {
  const VoiceRecordingStudioScreen({super.key});

  @override
  ConsumerState<VoiceRecordingStudioScreen> createState() =>
      _VoiceRecordingStudioScreenState();
}

class _VoiceRecordingStudioScreenState
    extends ConsumerState<VoiceRecordingStudioScreen> {
  final _nameCtrl = TextEditingController(text: 'Owner_Recovery_Message');
  bool _recording = false;
  bool _paused = false;
  int _elapsedSec = 0;
  Timer? _timer;

  @override
  void dispose() {
    _timer?.cancel();
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    final perm = await Permission.microphone.request();
    if (!perm.isGranted) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Microphone permission is required only for recording your custom voice message.'),
          ),
        );
      }
      return;
    }

    await ref
        .read(nativeBridgeProvider)
        .startVoiceRecording(_nameCtrl.text.trim());
    _timer?.cancel();
    setState(() {
      _recording = true;
      _paused = false;
      _elapsedSec = 0;
    });
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!_paused && mounted) setState(() => _elapsedSec += 1);
    });
  }

  Future<void> _togglePause() async {
    final bridge = ref.read(nativeBridgeProvider);
    if (_paused) {
      await bridge.resumeVoiceRecording();
      setState(() => _paused = false);
    } else {
      await bridge.pauseVoiceRecording();
      setState(() => _paused = true);
    }
  }

  Future<void> _stop() async {
    _timer?.cancel();
    await ref.read(nativeBridgeProvider).stopVoiceRecording();
    setState(() {
      _recording = false;
      _paused = false;
    });
    await ref.read(dmsControllerProvider.notifier).refreshAll();
  }

  Future<void> _renameDialog(String path, String currentName) async {
    final ctrl = TextEditingController(text: currentName);
    final newName = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rename Recording'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(labelText: 'Recording Name'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Rename'),
          ),
        ],
      ),
    );
    if (newName != null && newName.isNotEmpty) {
      await ref.read(nativeBridgeProvider).renameVoiceRecording(path, newName);
      await ref.read(dmsControllerProvider.notifier).refreshAll();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final bridge = ref.read(nativeBridgeProvider);
    final activePath = state.alarmConfig.activeVoiceRecordingPath;

    final mins = (_elapsedSec ~/ 60).toString().padLeft(2, '0');
    final secs = (_elapsedSec % 60).toString().padLeft(2, '0');

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Voice Recording Studio')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Record Personal Recovery Announcement',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Recordings stay strictly local on your phone and are never uploaded. The microphone is never activated automatically during Lost Mode.',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _nameCtrl,
                    enabled: !_recording,
                    decoration: const InputDecoration(
                      labelText: 'Recording Name',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Center(
                    child: Text(
                      '$mins:$secs',
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                            color: _recording ? DmsColors.alertRed : null,
                          ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (!_recording)
                        FilledButton.icon(
                          style: FilledButton.styleFrom(backgroundColor: DmsColors.alertRed),
                          onPressed: _start,
                          icon: const Icon(Icons.mic),
                          label: const Text('Start Recording'),
                        )
                      else ...[
                        OutlinedButton.icon(
                          onPressed: _togglePause,
                          icon: Icon(_paused ? Icons.play_arrow : Icons.pause),
                          label: Text(_paused ? 'Resume' : 'Pause'),
                        ),
                        FilledButton.icon(
                          onPressed: _stop,
                          icon: const Icon(Icons.stop),
                          label: const Text('Stop & Save'),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Saved Local Recordings (${state.voiceRecordings.length})',
              child: state.voiceRecordings.isEmpty
                  ? const Text('No local voice recordings saved yet.')
                  : Column(
                      children: state.voiceRecordings.map((rec) {
                        final isSelected = rec.path == activePath;
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: Icon(
                            isSelected ? Icons.check_circle : Icons.graphic_eq,
                            color: isSelected
                                ? DmsColors.protectedGreen
                                : DmsColors.securityBlue,
                          ),
                          title: Text(rec.name),
                          subtitle: Text(
                            '${(rec.sizeBytes / 1024).toStringAsFixed(1)} KB${isSelected ? ' • Active Recovery Voice' : ''}',
                          ),
                          trailing: Wrap(
                            spacing: 4,
                            children: [
                              IconButton(
                                tooltip: 'Preview',
                                icon: const Icon(Icons.play_arrow),
                                onPressed: () => bridge.previewVoiceRecording(rec.path),
                              ),
                              IconButton(
                                tooltip: 'Select Active',
                                icon: const Icon(Icons.check),
                                onPressed: () async {
                                  await ref
                                      .read(dmsControllerProvider.notifier)
                                      .saveAlarmConfig(
                                        state.alarmConfig.copyWith(
                                          profileId: 'custom_voice',
                                          activeVoiceRecordingPath: rec.path,
                                        ),
                                      );
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text('Selected "${rec.name}" as active recovery recording.')),
                                    );
                                  }
                                },
                              ),
                              IconButton(
                                tooltip: 'Rename',
                                icon: const Icon(Icons.edit_outlined),
                                onPressed: () => _renameDialog(rec.path, rec.name),
                              ),
                              IconButton(
                                tooltip: 'Delete',
                                icon: const Icon(Icons.delete_outline, color: DmsColors.alertRed),
                                onPressed: () async {
                                  await bridge.deleteVoiceRecording(rec.path);
                                  await ref.read(dmsControllerProvider.notifier).refreshAll();
                                },
                              ),
                            ],
                          ),
                        );
                      }).toList(),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
