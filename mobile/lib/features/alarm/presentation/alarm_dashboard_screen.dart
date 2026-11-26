import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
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
  final _phoneCtrl = TextEditingController();
  final _msgCtrl = TextEditingController();
  late AlarmConfiguration _draft;
  bool _hydrated = false;
  bool _previewing = false;
  bool _saving = false;

  static const _tones = [
    ('alarm_standard_siren', 'Standard Security Siren', 'Sharp rising & falling emergency siren', Icons.campaign_rounded),
    ('alarm_rapid_pulse', 'Rapid Pulse Alert', 'High-urgency repeating security pulse', Icons.graphic_eq_rounded),
    ('alarm_dual_tone', 'Dual-Tone Klaxon', 'Deep resonant locator horn for crowded spaces', Icons.surround_sound_rounded),
    ('alarm_high_pitch', 'Piercing Locator Beep', 'High-visibility indoor attention chime', Icons.notifications_active_rounded),
    ('alarm_urgent_strobe', 'Max Urgent Alarm', 'Maximum-attention theft deterrent siren', Icons.warning_amber_rounded),
  ];

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _msgCtrl.dispose();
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

  void _hydrate(AlarmConfiguration cfg) {
    if (_hydrated) return;
    _draft = cfg;
    _phoneCtrl.text = cfg.primaryRecoveryPhone;
    _msgCtrl.text = cfg.customMessage;
    _hydrated = true;
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final updated = _draft.copyWith(
        primaryRecoveryPhone: _phoneCtrl.text.trim(),
        customMessage: _msgCtrl.text.trim(),
      );
      await ref.read(dmsControllerProvider.notifier).saveAlarmConfig(updated);
      if (mounted) {
        _toast('Alarm sound, volume & return contact saved!');
      }
    } catch (e) {
      if (mounted) _toast('Could not save alarm settings: $e', isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _previewAlarm() async {
    HapticFeedback.mediumImpact();
    setState(() => _previewing = true);
    final previewCfg = _draft.copyWith(
      primaryRecoveryPhone: _phoneCtrl.text.trim(),
      customMessage: _msgCtrl.text.trim(),
    );
    await ref.read(nativeBridgeProvider).previewAlarm(previewCfg);
    if (mounted) {
      _toast('Playing alarm preview at ${_draft.safeVolumePercent}% volume — tap Stop anytime.');
    }
  }

  Future<void> _stopPreview() async {
    HapticFeedback.selectionClick();
    await ref.read(nativeBridgeProvider).stopAlarm();
    if (mounted) {
      setState(() => _previewing = false);
      _toast('Alarm preview stopped.');
    }
  }

  String _toneTitle(String id) {
    for (final t in _tones) {
      if (t.$1 == id) return t.$2;
    }
    return 'Standard Security Siren';
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    _hydrate(state.alarmConfig);

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        title: const Text('Loud Alarm & Alert'),
        actions: [
          IconButton(
            tooltip: 'Voice Studio',
            icon: const Icon(Icons.mic_rounded),
            onPressed: () {
              HapticFeedback.selectionClick();
              context.push('/voice-studio');
            },
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // 1. Quick Preview Hero Card
            DmsGlassPanel(
              borderColor: (_previewing ? DmsColors.alertRed : DmsColors.neonCyan)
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
                          color: (_previewing ? DmsColors.alertRed : DmsColors.neonCyan)
                              .withValues(alpha: 0.2),
                        ),
                        child: Icon(
                          _previewing
                              ? Icons.volume_up_rounded
                              : Icons.notifications_active_rounded,
                          color: _previewing ? DmsColors.alertRed : DmsColors.neonCyan,
                          size: 26,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _toneTitle(_draft.profileId),
                              style: const TextStyle(
                                fontSize: 16.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            Text(
                              'Volume ${_draft.safeVolumePercent}% • Cycle ${_draft.alarmDurationSec}s • Volume keys blocked in Alert Mode',
                              style: const TextStyle(
                                fontSize: 12,
                                color: DmsColors.slateGrey,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: _previewAlarm,
                          icon: const Icon(Icons.play_arrow_rounded),
                          label: const Text('Test Sound'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _stopPreview,
                          icon: const Icon(Icons.stop_rounded, color: DmsColors.alertRed),
                          label: const Text('Stop Sound'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2. Choose Alarm Tone
            DmsSectionCard(
              title: 'Choose Alarm Siren',
              accentColor: DmsColors.neonCyan,
              child: Column(
                children: [
                  ..._tones.map((t) {
                    final selected = _draft.profileId == t.$1;
                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(12),
                        color: selected
                            ? DmsColors.securityBlue.withValues(alpha: 0.22)
                            : Colors.white.withValues(alpha: 0.03),
                        border: Border.all(
                          color: selected
                              ? DmsColors.neonCyan
                              : Colors.white.withValues(alpha: 0.1),
                        ),
                      ),
                      child: ListTile(
                        dense: true,
                        leading: Icon(
                          t.$4,
                          color: selected ? DmsColors.neonCyan : DmsColors.slateGrey,
                        ),
                        title: Text(
                          t.$2,
                          style: TextStyle(
                            fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                          ),
                        ),
                        subtitle: Text(
                          t.$3,
                          style: const TextStyle(fontSize: 11.5, color: DmsColors.slateGrey),
                        ),
                        trailing: Icon(
                          selected
                              ? Icons.check_circle_rounded
                              : Icons.radio_button_unchecked_rounded,
                          color: selected ? DmsColors.neonCyan : DmsColors.slateGrey,
                        ),
                        onTap: () {
                          HapticFeedback.selectionClick();
                          setState(() => _draft = _draft.copyWith(profileId: t.$1));
                        },
                      ),
                    );
                  }),
                  const SizedBox(height: 4),
                  OutlinedButton.icon(
                    onPressed: () {
                      HapticFeedback.selectionClick();
                      context.push('/voice-studio');
                    },
                    icon: const Icon(Icons.mic_none_rounded, size: 18),
                    label: Text(
                      state.voiceRecordings.isEmpty
                          ? 'Optional: Record Spoken Alert in Voice Studio'
                          : 'Voice Studio (${state.voiceRecordings.length} local recording)',
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 3. Volume, Cycle & Spoken Alert Controls
            DmsSectionCard(
              title: 'Volume & Spoken Recovery Alert',
              accentColor: DmsColors.warningAmber,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Alarm Volume',
                          style: TextStyle(fontWeight: FontWeight.w600)),
                      DmsStatusChip(
                        label: '${_draft.safeVolumePercent}%',
                        color: DmsColors.alertRed,
                      ),
                    ],
                  ),
                  Slider(
                    value: _draft.safeVolumePercent.clamp(50, 100).toDouble(),
                    min: 50,
                    max: 100,
                    divisions: 10,
                    activeColor: DmsColors.alertRed,
                    onChanged: (v) => setState(
                      () => _draft = _draft.copyWith(safeVolumePercent: v.round()),
                    ),
                  ),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Siren Burst Duration',
                          style: TextStyle(fontWeight: FontWeight.w600)),
                      DmsStatusChip(
                        label: '${_draft.alarmDurationSec} sec',
                        color: DmsColors.neonCyan,
                      ),
                    ],
                  ),
                  Slider(
                    value: _draft.alarmDurationSec.clamp(10, 60).toDouble(),
                    min: 10,
                    max: 60,
                    divisions: 10,
                    onChanged: (v) => setState(
                      () => _draft = _draft.copyWith(alarmDurationSec: v.round()),
                    ),
                  ),
                  const Divider(height: 12),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Show Return Phone on Alert Screen'),
                    subtitle: const Text('Allow a finder nearby to see & call your number'),
                    value: _draft.displayRecoveryPhone,
                    onChanged: (v) => setState(
                      () => _draft = _draft.copyWith(displayRecoveryPhone: v),
                    ),
                  ),
                  const Divider(height: 1),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Speak Return Phone Aloud'),
                    subtitle: const Text('Announce your contact number between siren cycles'),
                    value: _draft.announceRecoveryPhone,
                    onChanged: (v) => setState(
                      () => _draft = _draft.copyWith(announceRecoveryPhone: v),
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Announcement Language',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 6),
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'en', label: Text('English')),
                      ButtonSegment(value: 'sw', label: Text('Kiswahili')),
                    ],
                    selected: {_draft.ttsLanguage == 'sw' ? 'sw' : 'en'},
                    onSelectionChanged: (s) => setState(
                      () => _draft = _draft.copyWith(ttsLanguage: s.first),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 4. Lost Screen Return Contact & Message
            DmsSectionCard(
              title: 'Return Contact Shown on Alert Screen',
              accentColor: DmsColors.neonEmerald,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Displayed on the Alert Lock Screen so anyone nearby who finds your phone can call you immediately.',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _phoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Alternate Recovery Phone Number',
                      hintText: '+254 7XX XXX XXX',
                      prefixIcon: Icon(Icons.phone_outlined),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _msgCtrl,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Custom Message for Finder (Optional)',
                      hintText: 'Please call the number above to return this phone.',
                      prefixIcon: Icon(Icons.message_outlined),
                    ),
                  ),
                  const SizedBox(height: 16),
                  DmsGlowButton(
                    label: _saving ? 'Saving Preferences...' : 'Save Alarm Preferences',
                    icon: Icons.save_rounded,
                    onPressed: _saving ? null : _save,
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
