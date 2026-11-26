import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';

class AlarmDashboardScreen extends ConsumerStatefulWidget {
  const AlarmDashboardScreen({super.key});

  @override
  ConsumerState<AlarmDashboardScreen> createState() => _AlarmDashboardScreenState();
}

class _AlarmDashboardScreenState extends ConsumerState<AlarmDashboardScreen> {
  late AlarmConfiguration _draft;
  bool _initializedDraft = false;
  late TextEditingController _msgCtrl;
  late TextEditingController _primaryPhoneCtrl;
  late TextEditingController _altPhoneCtrl;

  static const _alarmLibrary = [
    ('alarm_standard_siren', 'Standard Security Siren', 'Bundled offline sweeping siren'),
    ('alarm_electronic_alert', 'Electronic Security Alert', 'Bundled offline dual-tone pulses'),
    ('alarm_pulsating', 'Pulsating Alarm', 'Bundled offline modulated security tone'),
    ('alarm_repeating_warning', 'Repeating Warning Tone', 'Bundled offline triple-beep alert'),
    ('alarm_alternating', 'Alternating Security Alert', 'Bundled offline two-tone security alert'),
    ('custom_voice', 'Custom Recorded Voice', 'Plays your locally recorded message'),
    ('imported_audio', 'Imported Audio', 'Plays a locally imported audio file'),
    ('tts_announcement', 'Text-to-Speech Announcement', 'Speaks recovery message & number offline'),
    ('combined_siren_voice', 'Combined Siren & Voice Announcement', 'Cycles siren and spoken recovery message'),
  ];

  @override
  void initState() {
    super.initState();
    _draft = const AlarmConfiguration();
    _msgCtrl = TextEditingController();
    _primaryPhoneCtrl = TextEditingController();
    _altPhoneCtrl = TextEditingController();
  }

  @override
  void dispose() {
    _msgCtrl.dispose();
    _primaryPhoneCtrl.dispose();
    _altPhoneCtrl.dispose();
    super.dispose();
  }

  void _syncDraftFromState(AlarmConfiguration cfg) {
    if (_initializedDraft) return;
    _draft = cfg;
    _msgCtrl.text = cfg.customMessage;
    _primaryPhoneCtrl.text = cfg.primaryRecoveryPhone;
    _altPhoneCtrl.text = cfg.alternativeRecoveryPhone;
    _initializedDraft = true;
  }

  String? _validatePhone(String value) {
    final v = value.trim();
    if (v.isEmpty) return null;
    final ok = RegExp(r'^(\+254[17]\d{8}|\+\d{8,15}|0[17]\d{8})$').hasMatch(v);
    return ok ? null : 'Enter valid Kenyan (+254...) or international (+...) number';
  }

  Future<void> _save() async {
    final pErr = _validatePhone(_primaryPhoneCtrl.text);
    final aErr = _validatePhone(_altPhoneCtrl.text);
    if (pErr != null || aErr != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(pErr ?? aErr!)),
      );
      return;
    }
    final updated = _draft.copyWith(
      customMessage: _msgCtrl.text.trim().isEmpty
          ? (_draft.ttsLanguage == 'sw'
              ? AppBranding.defaultAnnouncementSw
              : AppBranding.defaultAnnouncementEn)
          : _msgCtrl.text.trim(),
      primaryRecoveryPhone: _primaryPhoneCtrl.text.trim(),
      alternativeRecoveryPhone: _altPhoneCtrl.text.trim(),
    );
    await ref.read(dmsControllerProvider.notifier).saveAlarmConfig(updated);
    setState(() => _draft = updated);
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Offline alarm & recovery announcement settings saved.')),
      );
    }
  }

  Future<void> _restoreDefaults() async {
    const defaults = AlarmConfiguration();
    await ref.read(dmsControllerProvider.notifier).saveAlarmConfig(defaults);
    setState(() {
      _draft = defaults;
      _msgCtrl.text = defaults.customMessage;
      _primaryPhoneCtrl.text = '';
      _altPhoneCtrl.text = '';
    });
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Restored default alarm settings.')),
      );
    }
  }

  Future<void> _importAudioFile() async {
    final picked = await FilePicker.platform.pickFiles(type: FileType.audio);
    final path = picked?.files.single.path;
    if (path != null) {
      setState(() {
        _draft = _draft.copyWith(
          profileId: 'imported_audio',
          importedAudioPath: path,
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    _syncDraftFromState(state.alarmConfig);
    final bridge = ref.read(nativeBridgeProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Alarm & Voice'),
        actions: [
          TextButton(
            onPressed: _restoreDefaults,
            child: const Text('Defaults'),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Offline Audio Preview Player',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'All default alarms and fallback announcements are bundled locally for 100% offline execution.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 12),
                  const DmsWaveformBar(color: DmsColors.neonCyan, height: 38),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      FilledButton.icon(
                        onPressed: () => bridge.previewAlarm(_draft),
                        icon: const Icon(Icons.play_arrow),
                        label: const Text('Preview Alarm'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => bridge.stopAlarm(),
                        icon: const Icon(Icons.stop),
                        label: const Text('Stop'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => bridge.previewVoiceAnnouncement(
                          _draft.copyWith(
                            customMessage: _msgCtrl.text,
                            primaryRecoveryPhone: _primaryPhoneCtrl.text,
                          ),
                        ),
                        icon: const Icon(Icons.record_voice_over_outlined),
                        label: const Text('Preview Voice & Number'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Alarm Library',
              trailing: TextButton.icon(
                onPressed: () => context.push('/voice-studio'),
                icon: const Icon(Icons.mic_none, size: 18),
                label: const Text('Voice Studio'),
              ),
              child: Column(
                children: [
                  ..._alarmLibrary.map((item) {
                    final (id, title, sub) = item;
                    return RadioListTile<String>(
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      value: id,
                      groupValue: _draft.profileId,
                      title: Text(title),
                      subtitle: Text(sub),
                      onChanged: (val) {
                        if (val != null) {
                          setState(() => _draft = _draft.copyWith(profileId: val));
                        }
                      },
                    );
                  }),
                  if (_draft.profileId == 'imported_audio')
                    Align(
                      alignment: Alignment.centerLeft,
                      child: OutlinedButton.icon(
                        onPressed: _importAudioFile,
                        icon: const Icon(Icons.audio_file_outlined),
                        label: Text(
                          _draft.importedAudioPath.isEmpty
                              ? 'Select Local Audio File'
                              : 'Selected: ${_draft.importedAudioPath.split('/').last}',
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Safe Playback & Battery Conservation',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Preview Volume: ${_draft.safeVolumePercent}% (Lost Mode always forces 100% MAX + vibration)'),
                  Slider(
                    value: _draft.safeVolumePercent.toDouble().clamp(20, 100),
                    min: 20,
                    max: 100,
                    divisions: 16,
                    onChanged: (v) =>
                        setState(() => _draft = _draft.copyWith(safeVolumePercent: v.round())),
                  ),
                  Text('Alarm Burst Duration: ${_draft.alarmDurationSec}s'),
                  Slider(
                    value: _draft.alarmDurationSec.toDouble(),
                    min: 10,
                    max: 90,
                    divisions: 16,
                    onChanged: (v) =>
                        setState(() => _draft = _draft.copyWith(alarmDurationSec: v.round())),
                  ),
                  Text('Pause Between Bursts: ${_draft.pauseDurationSec}s'),
                  Slider(
                    value: _draft.pauseDurationSec.toDouble(),
                    min: 10,
                    max: 120,
                    divisions: 11,
                    onChanged: (v) =>
                        setState(() => _draft = _draft.copyWith(pauseDurationSec: v.round())),
                  ),
                  Text('Voice Announcement Every ${_draft.voiceAnnouncementEveryCycles} Cycle(s)'),
                  Slider(
                    value: _draft.voiceAnnouncementEveryCycles.toDouble(),
                    min: 1,
                    max: 5,
                    divisions: 4,
                    onChanged: (v) => setState(
                      () => _draft = _draft.copyWith(voiceAnnouncementEveryCycles: v.round()),
                    ),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Battery Conservation Scaling'),
                    subtitle: const Text(
                      'Automatically reduces volume and lengthens pause below 15% battery to maximize recovery window.',
                    ),
                    value: _draft.batteryConservationEnabled,
                    onChanged: (v) =>
                        setState(() => _draft = _draft.copyWith(batteryConservationEnabled: v)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            DmsSectionCard(
              title: 'Recovery Message & Contact Number',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  DropdownButtonFormField<String>(
                    value: _draft.ttsLanguage,
                    decoration: const InputDecoration(
                      labelText: 'Announcement Language (Offline TTS / Bundled)',
                      border: OutlineInputBorder(),
                    ),
                    items: const [
                      DropdownMenuItem(value: 'en', child: Text('English (Default)')),
                      DropdownMenuItem(value: 'sw', child: Text('Kiswahili (Kenya)')),
                    ],
                    onChanged: (val) {
                      if (val == null) return;
                      setState(() {
                        _draft = _draft.copyWith(ttsLanguage: val);
                        _msgCtrl.text = val == 'sw'
                            ? AppBranding.defaultAnnouncementSw
                            : AppBranding.defaultAnnouncementEn;
                      });
                    },
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _msgCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Custom Recovery Message',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _primaryPhoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Primary Recovery Telephone Number (Optional)',
                      hintText: '+254712345678',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _altPhoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Alternative Recovery Number (Optional)',
                      hintText: '+254700000000',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Display Recovery Number on Lost Screen'),
                    value: _draft.displayRecoveryPhone,
                    onChanged: (v) =>
                        setState(() => _draft = _draft.copyWith(displayRecoveryPhone: v)),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Announce Recovery Number Digit-by-Digit'),
                    value: _draft.announceRecoveryPhone,
                    onChanged: (v) =>
                        setState(() => _draft = _draft.copyWith(announceRecoveryPhone: v)),
                  ),
                  const SizedBox(height: 14),
                  DmsGlowButton(
                    label: 'Save Alarm & Recovery Settings',
                    icon: Icons.save_outlined,
                    onPressed: _save,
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
