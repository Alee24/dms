import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

class SmsCommandsScreen extends ConsumerStatefulWidget {
  const SmsCommandsScreen({super.key});

  @override
  ConsumerState<SmsCommandsScreen> createState() => _SmsCommandsScreenState();
}

class _SmsCommandsScreenState extends ConsumerState<SmsCommandsScreen> {
  final _customKeyCtrl = TextEditingController();
  final _testCtrl = TextEditingController();
  bool _busy = false;
  bool _savingKey = false;
  bool _obscureKey = false;
  String? _lastSavedPhrase;
  String? _verifyResult;
  bool? _verifyOk;

  @override
  void dispose() {
    _customKeyCtrl.dispose();
    _testCtrl.dispose();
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

  Future<void> _saveCustomKey() async {
    final key = _customKeyCtrl.text.trim();
    if (key.length < 4) {
      _toast(
        'Enter a unique word, sentence, or number sequence (at least 4 characters).',
        isError: true,
      );
      return;
    }
    setState(() => _savingKey = true);
    try {
      await ref.read(dmsControllerProvider.notifier).saveCustomCommandKey(key);
      if (mounted) {
        setState(() {
          _lastSavedPhrase = key;
          _testCtrl.text = key;
          _customKeyCtrl.clear();
        });
        _toast(
          'Secret Alert Key saved! Now copy or share it with someone trusted for safekeeping.',
        );
      }
    } catch (e) {
      if (mounted) _toast('Could not save key: $e', isError: true);
    } finally {
      if (mounted) setState(() => _savingKey = false);
    }
  }

  Future<void> _generateSheet() async {
    setState(() => _busy = true);
    try {
      await ref.read(dmsControllerProvider.notifier).generateSmsSheet();
      if (mounted) {
        _toast('Generated fresh single-use emergency backup codes.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyCommand() async {
    final text = _testCtrl.text.trim();
    if (text.isEmpty) {
      _toast('Type your secret alert word/phrase to test verification.', isError: true);
      return;
    }
    HapticFeedback.mediumImpact();
    final accepted =
        await ref.read(nativeBridgeProvider).verifySetupCredentialOnly(text);
    final isStop = text.toLowerCase().startsWith('stop ') ||
        text.toLowerCase().startsWith('off ') ||
        text.toLowerCase().startsWith('deactivate ') ||
        text.toLowerCase().startsWith('dms deactivate');
    final action = isStop ? 'DEACTIVATE' : 'ACTIVATE';
    setState(() {
      _verifyOk = accepted;
      _verifyResult = accepted
          ? 'VERIFIED ($action): Matches your saved secret alert key in Android Keystore!'
          : 'NOT MATCHED: Does not match your saved secret alert key.';
    });
    _toast(
      accepted ? 'Verified! Your alert key triggers $action.' : 'Did not match saved alert key.',
      isError: !accepted,
    );
  }

  String _buildSafekeepingText(String deviceId) {
    final phrase = _lastSavedPhrase ?? '<YOUR_SECRET_ALERT_KEY>';
    return 'DMS MULIKA MWIZI — SAFEKEEPING ALERT KEY\n'
        'Device ID: $deviceId\n\n'
        '• To TRIGGER LOUD ALARM (send via SMS, WhatsApp, or Email):\n'
        '  $phrase\n\n'
        '• To STOP ALARM REMOTELY (optional):\n'
        '  STOP $phrase\n\n'
        'Keep this secret! Only send it if the phone is genuinely missing.';
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final commands = state.smsCommands;

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Secret Alert Key & Backup Codes')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // Critical Peace-Disturbance Warning
            DmsGlassPanel(
              borderColor: DmsColors.warningAmber.withValues(alpha: 0.7),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.warning_amber_rounded,
                      color: DmsColors.warningAmber, size: 24),
                  SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Choose a Unique & Clever Alert Word',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            color: Color(0xFFFDE68A),
                            fontSize: 13.5,
                          ),
                        ),
                        SizedBox(height: 4),
                        Text(
                          'You do NOT need to type "DMS activate". ANY unique word, sentence, or series of numbers you save here will directly trigger the alarm.\n\n'
                          'Pick something clever that nobody would ever send you by accident — once triggered, the phone blasts a very loud siren at max volume and can disturb the peace!',
                          style: TextStyle(fontSize: 12.5, height: 1.4),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 1. Set Your Secret Alert Word / Sentence / Numbers
            DmsSectionCard(
              title: '1. Your Secret Alert Word, Sentence, or Numbers',
              accentColor: DmsColors.neonCyan,
              trailing: DmsStatusChip(
                label: status.customKeyConfigured ? 'Configured' : 'Not Set',
                color: status.customKeyConfigured
                    ? DmsColors.neonEmerald
                    : DmsColors.warningAmber,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Examples: "simba blue 9042", "kiboko7781", or "where is my umbrella 44". Stored strictly as a one-way PBKDF2 hash in Android Keystore — never plaintext.',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _customKeyCtrl,
                    obscureText: _obscureKey,
                    decoration: InputDecoration(
                      labelText: 'Enter Unique Word, Sentence, or Numbers',
                      hintText: 'e.g. kiboko blue 9042',
                      prefixIcon: const Icon(Icons.key_rounded),
                      suffixIcon: IconButton(
                        tooltip: _obscureKey ? 'Show' : 'Hide',
                        icon: Icon(
                          _obscureKey ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                        ),
                        onPressed: () => setState(() => _obscureKey = !_obscureKey),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  DmsGlowButton(
                    label: _savingKey ? 'Securing Alert Key...' : 'Save Secret Alert Key',
                    icon: Icons.lock_outline_rounded,
                    onPressed: _savingKey ? null : _saveCustomKey,
                  ),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: DmsColors.securityBlue.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: DmsColors.neonCyan.withValues(alpha: 0.35),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'How to trigger or stop remotely:',
                          style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Trigger Alarm:  ${_lastSavedPhrase ?? '<your secret word / sentence / numbers>'}',
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.w700,
                            fontSize: 12.5,
                            color: DmsColors.alertRed,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Stop Remotely:  STOP ${_lastSavedPhrase ?? '<your secret>'}',
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.w700,
                            fontSize: 12.5,
                            color: DmsColors.neonEmerald,
                          ),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'You can also stop the alarm locally by unlocking with your fingerprint/biometrics, screen lock, or entering your secret key in the app.',
                          style: TextStyle(fontSize: 11.5, color: DmsColors.slateGrey),
                        ),
                      ],
                    ),
                  ),
                  if (_lastSavedPhrase != null) ...[
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () {
                              Clipboard.setData(
                                ClipboardData(
                                  text: _buildSafekeepingText(status.appDeviceId),
                                ),
                              );
                              _toast('Alert key copied — store it safely off this phone!');
                            },
                            icon: const Icon(Icons.copy_rounded, size: 17),
                            label: const Text('Copy for Safekeeping'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: () async {
                              HapticFeedback.mediumImpact();
                              await Share.share(
                                _buildSafekeepingText(status.appDeviceId),
                              );
                            },
                            icon: const Icon(Icons.share_rounded, size: 17),
                            label: const Text('Share Externally'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2. Non-destructive Test Verification
            DmsSectionCard(
              title: '2. Test Your Alert Word (Safe Dry-Run)',
              accentColor: DmsColors.neonEmerald,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Type your secret alert word (or "STOP <your secret>") below to verify it matches without setting off the loud alarm.',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _testCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Test Secret Alert Word or Phrase',
                      hintText: 'Type your saved secret here',
                    ),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: _verifyCommand,
                    icon: const Icon(Icons.verified_user_outlined),
                    label: const Text('Verify Without Sounding Alarm'),
                  ),
                  if (_verifyResult != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: (_verifyOk == true
                                ? DmsColors.neonEmerald
                                : DmsColors.alertRed)
                            .withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        _verifyResult!,
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: _verifyOk == true
                              ? DmsColors.neonEmerald
                              : DmsColors.alertRed,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 3. Optional Single-Use Cryptographic Backup Sheet (Collapsible)
            DmsGlassPanel(
              padding: EdgeInsets.zero,
              child: ExpansionTile(
                shape: const Border(),
                collapsedShape: const Border(),
                leading: const Icon(Icons.vpn_key_outlined, color: DmsColors.neonCyan),
                title: const Text(
                  'Advanced: Single-Use Emergency SMS Sheet',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                ),
                subtitle: Text(
                  commands.isEmpty
                      ? 'Optional signed one-time backup codes'
                      : '${commands.where((c) => !c.used).length} unused backup commands ready',
                  style: const TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                ),
                childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: _busy ? null : _generateSheet,
                          icon: const Icon(Icons.refresh_rounded, size: 18),
                          label: Text(
                            _busy ? 'Generating...' : 'Generate New Backup Sheet',
                          ),
                        ),
                      ),
                      if (commands.isNotEmpty) ...[
                        const SizedBox(width: 8),
                        IconButton(
                          tooltip: 'Share sheet',
                          icon: const Icon(Icons.share_rounded, color: DmsColors.neonCyan),
                          onPressed: () {
                            HapticFeedback.mediumImpact();
                            final text = commands
                                .map((c) => '${c.action}: ${c.commandText}')
                                .join('\n');
                            Share.share(
                              'DMS Mulika Mwizi Backup Sheet (Device ${status.appDeviceId}):\n\n$text',
                            );
                          },
                        ),
                      ],
                    ],
                  ),
                  if (commands.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    ...commands.map(
                      (c) => ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          c.action == 'ACTIVATE'
                              ? Icons.notifications_active_outlined
                              : Icons.lock_open_outlined,
                          size: 18,
                          color: c.action == 'ACTIVATE'
                              ? DmsColors.alertRed
                              : DmsColors.neonEmerald,
                        ),
                        title: SelectableText(
                          c.commandText,
                          style: const TextStyle(fontFamily: 'monospace', fontSize: 11.5),
                        ),
                        subtitle: Text(c.used ? 'Used' : 'Unused • ${c.action}'),
                        trailing: IconButton(
                          icon: const Icon(Icons.copy_rounded, size: 16),
                          onPressed: () {
                            Clipboard.setData(ClipboardData(text: c.commandText));
                            _toast('Copied ${c.action} backup command.');
                          },
                        ),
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
