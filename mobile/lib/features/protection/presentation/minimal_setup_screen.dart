import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

/// 4-Step Production Setup & Two-Step Recovery Verification Wizard:
/// Step 1: Critical Security Briefing (what Mulika Mwizi does on lock).
/// Step 2: Critical Permissions Series (guided sequential prompts + Settings deep links).
/// Step 3: Configure Real Secret Command Key & Local Recovery PIN (zero hardcoded defaults).
/// Step 4: Mandatory Two-Step Verification (Copy/Send codes to safe place + Live Verification Challenge).
class MinimalSetupScreen extends ConsumerStatefulWidget {
  const MinimalSetupScreen({super.key});

  @override
  ConsumerState<MinimalSetupScreen> createState() => _MinimalSetupScreenState();
}

class _MinimalSetupScreenState extends ConsumerState<MinimalSetupScreen>
    with WidgetsBindingObserver {
  int _step = 0;
  bool _understoodBriefing = false;

  final _customKeyCtrl = TextEditingController();
  final _pinCtrl = TextEditingController();
  final _confirmPinCtrl = TextEditingController();
  final _verifyChallengeCtrl = TextEditingController();

  bool _savingCreds = false;
  bool _copiedOrSentCodes = false;
  bool _challengePassed = false;
  String? _savedKeyForStep4;
  List<String> _backupCodes = const [];
  String? _errorMsg;
  String? _verifyMsg;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _customKeyCtrl.dispose();
    _pinCtrl.dispose();
    _confirmPinCtrl.dispose();
    _verifyChallengeCtrl.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.read(dmsControllerProvider.notifier).refreshAll();
    }
  }

  Future<void> _grantRuntimePermissionsSeries() async {
    await Permission.sms.request();
    await Permission.notification.request();
    await Permission.locationWhenInUse.request();
    await Permission.locationAlways.request();
    await ref.read(dmsControllerProvider.notifier).refreshAll();
  }

  Future<void> _saveRealCredentials() async {
    final key = _customKeyCtrl.text.trim();
    final pin = _pinCtrl.text.trim();
    final confirmPin = _confirmPinCtrl.text.trim();

    if (key.length < 4) {
      setState(() => _errorMsg = 'Enter a secret command key of at least 4 characters.');
      return;
    }
    if (pin.length < 6) {
      setState(() => _errorMsg = 'Local Emergency Recovery PIN must be 6–16 characters.');
      return;
    }
    if (pin != confirmPin) {
      setState(() => _errorMsg = 'Recovery PIN entries do not match.');
      return;
    }

    setState(() {
      _savingCreds = true;
      _errorMsg = null;
    });
    try {
      final ctrl = ref.read(dmsControllerProvider.notifier);
      await ctrl.saveCustomCommandKey(key);
      await ctrl.generateSmsSheet();
      final codes = await ctrl.configureRecoveryPin(pin);
      setState(() {
        _savedKeyForStep4 = key;
        _backupCodes = codes;
        _copiedOrSentCodes = false;
        _challengePassed = false;
        _step = 3; // Move straight to Two-Step Verification
      });
    } catch (e) {
      setState(() => _errorMsg = 'Failed to save credentials: $e');
    } finally {
      if (mounted) setState(() => _savingCreds = false);
    }
  }

  String _buildFullRecoveryExportText(String deviceId) {
    final keyText = _savedKeyForStep4 ?? '<YOUR_SAVED_KEY>';
    final buf = StringBuffer()
      ..writeln('DMS MULIKA MWIZI — EMERGENCY RECOVERY KIT (STORE SAFELY OFF-DEVICE)')
      ..writeln('Device ID: $deviceId')
      ..writeln('')
      ..writeln('1. SMS / WhatsApp / Email Trigger Commands:')
      ..writeln('   Trigger Alarm:  $keyText')
      ..writeln('   Stop Remotely:  STOP $keyText')
      ..writeln('')
      ..writeln('2. Offline Single-Use Backup Recovery Codes:');
    for (final c in _backupCodes) {
      buf.writeln('   $c');
    }
    return buf.toString();
  }

  Future<void> _verifyChallenge() async {
    final entered = _verifyChallengeCtrl.text.trim();
    if (entered.isEmpty) {
      setState(() => _verifyMsg = 'Enter your Secret Key, Recovery PIN, or a Backup Code to verify.');
      return;
    }
    final ok = await ref
        .read(nativeBridgeProvider)
        .verifySetupCredentialOnly(entered);
    setState(() {
      _challengePassed = ok;
      _verifyMsg = ok
          ? 'VERIFIED! Your recovery credential works on this device.'
          : 'Not matched. Check your copied key, PIN, or backup code and try again.';
    });
  }

  Future<void> _completeSetup() async {
    await ref.read(dmsControllerProvider.notifier).markSetupCompleted();
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Mulika Mwizi Live Protection is now armed and ready!')),
      );
      context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final bridge = ref.read(nativeBridgeProvider);

    bool permGranted(String id) =>
        state.permissions.any((p) => p.id == id && p.granted);

    return DmsGlassScaffold(
      appBar: AppBar(
        title: const Text('Mulika Mwizi Setup'),
        actions: [
          if (state.status.setupCompleted)
            TextButton(
              onPressed: () => context.go('/home'),
              child: const Text('Home'),
            ),
        ],
      ),
      body: SafeArea(
        child: Stepper(
          currentStep: _step,
          onStepTapped: (i) {
            if (i <= _step) setState(() => _step = i);
          },
          controlsBuilder: (context, details) => const SizedBox.shrink(),
          steps: [
            // STEP 1: Critical Security Briefing
            Step(
              title: const Text('1. What Mulika Mwizi Will Do'),
              subtitle: const Text('Read before arming full phone lockdown'),
              isActive: _step >= 0,
              state: _step > 0 ? StepState.complete : StepState.indexed,
              content: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  DmsGlassPanel(
                    borderColor: DmsColors.alertRed.withValues(alpha: 0.55),
                    child: const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'CRITICAL SECURITY NOTICE',
                          style: TextStyle(
                            color: DmsColors.alertRed,
                            fontWeight: FontWeight.w800,
                            fontSize: 13,
                          ),
                        ),
                        SizedBox(height: 8),
                        Text('When Mulika Mwizi receives your authenticated activation command via SMS, WhatsApp, or Email:'),
                        SizedBox(height: 8),
                        Text('• Immediately locks and turns off your screen.'),
                        Text('• Sounds the alarm at 100% MAXIMUM device volume with continuous vibration.'),
                        Text('• Disables volume reduction and keeps the Alert Lock Screen on top until deactivated.'),
                        Text('• Continuously acquires offline GPS recovery coordinates.'),
                        Text('• Only your Deactivation SMS, Recovery PIN/Key, or Fingerprint/Phone Lock can stop it.'),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _understoodBriefing,
                    onChanged: (v) => setState(() => _understoodBriefing = v ?? false),
                    title: const Text(
                      'I understand how Mulika Mwizi locks my phone and that I must save my recovery codes safely.',
                      style: TextStyle(fontSize: 13.5),
                    ),
                  ),
                  const SizedBox(height: 10),
                  DmsGlowButton(
                    label: 'Continue to Critical Permissions',
                    icon: Icons.arrow_forward_rounded,
                    onPressed: _understoodBriefing ? () => setState(() => _step = 1) : null,
                  ),
                ],
              ),
            ),

            // STEP 2: Critical Permissions Series
            Step(
              title: const Text('2. Grant Critical Permissions'),
              subtitle: const Text('Required for full lockdown, alarm, and SMS/Notification triggers'),
              isActive: _step >= 1,
              state: _step > 1 ? StepState.complete : StepState.indexed,
              content: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Tap each prompt below so Mulika Mwizi has every permission needed for instant lockdown. Status updates automatically when you return.',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 10),
                  DmsGlowButton(
                    label: '1. Prompt Runtime Permissions (SMS, GPS, Alerts)',
                    icon: Icons.security_rounded,
                    onPressed: _grantRuntimePermissionsSeries,
                  ),
                  const SizedBox(height: 10),
                  _SetupPermRow(
                    label: 'SMS Reception (Offline Primary)',
                    granted: permGranted('receive_sms'),
                    onTap: () async {
                      await Permission.sms.request();
                      await ref.read(dmsControllerProvider.notifier).refreshAll();
                    },
                  ),
                  _SetupPermRow(
                    label: 'Device Administration (Screen-Off Lock)',
                    granted: permGranted('device_admin'),
                    onTap: () => bridge.requestDeviceAdmin(),
                  ),
                  _SetupPermRow(
                    label: 'Display Over Other Apps (Alert Lock Screen)',
                    granted: permGranted('overlay_permission'),
                    onTap: () => bridge.openOverlayPermissionSettings(),
                  ),
                  _SetupPermRow(
                    label: 'Notification Access (WhatsApp / Email / SMS)',
                    granted: permGranted('notification_listener'),
                    onTap: () => bridge.openNotificationListenerSettings(),
                  ),
                  _SetupPermRow(
                    label: 'Unrestricted Battery (Never Stop Alarm)',
                    granted: permGranted('battery_optimization'),
                    onTap: () => bridge.openBatteryOptimizationSettings(),
                  ),
                  const SizedBox(height: 8),
                  TextButton.icon(
                    onPressed: () => bridge.openAppSettings(),
                    icon: const Icon(Icons.settings_applications_outlined, size: 18),
                    label: const Text('Android 13+ Restricted Settings? Open App Info'),
                  ),
                  const SizedBox(height: 10),
                  DmsGlowButton(
                    label: 'Continue to Secret Key & Recovery PIN',
                    icon: Icons.arrow_forward_rounded,
                    onPressed: () => setState(() => _step = 2),
                  ),
                ],
              ),
            ),

            // STEP 3: Configure Real Secret Alert Key & Recovery PIN
            Step(
              title: const Text('3. Set Secret Alert Key & Recovery PIN'),
              subtitle: const Text('Any unique word, sentence, or numbers — stored hashed'),
              isActive: _step >= 2,
              state: _step > 2 ? StepState.complete : StepState.indexed,
              content: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Pick a clever, unique word, sentence, or series of numbers nobody could ever send you accidentally (no "DMS activate" prefix needed). Triggering blasts a very loud siren that can disturb the peace.',
                    style: TextStyle(fontSize: 12.5, height: 1.4),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _customKeyCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Your Unique Alert Word / Sentence / Numbers (min 4 chars)',
                      hintText: 'e.g. kiboko blue 9042',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _pinCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Local Emergency Recovery PIN (6–16 chars)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _confirmPinCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Confirm Recovery PIN',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  if (_errorMsg != null) ...[
                    const SizedBox(height: 10),
                    Text(_errorMsg!, style: const TextStyle(color: DmsColors.alertRed)),
                  ],
                  const SizedBox(height: 14),
                  DmsGlowButton(
                    label: _savingCreds ? 'Securing in Keystore...' : 'Save & Generate Recovery Codes',
                    icon: Icons.key_rounded,
                    onPressed: _savingCreds ? null : _saveRealCredentials,
                  ),
                ],
              ),
            ),

            // STEP 4: Mandatory Two-Step Verification (Copy/Send + Live Verification Challenge)
            Step(
              title: const Text('4. Two-Step Recovery Verification'),
              subtitle: const Text('Save your codes off-device & verify they work before arming'),
              isActive: _step >= 3,
              state: _challengePassed && _copiedOrSentCodes
                  ? StepState.complete
                  : StepState.indexed,
              content: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Step A — Copy & Send your recovery commands and backup codes to a safe place outside this phone (trusted contact, email, or printed sheet):',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 10),
                  if (_savedKeyForStep4 != null) ...[
                    DmsGlassPanel(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Trigger Alarm:  $_savedKeyForStep4',
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              color: DmsColors.alertRed,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Stop Remotely:  STOP $_savedKeyForStep4',
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              color: DmsColors.neonEmerald,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          if (_backupCodes.isNotEmpty) ...[
                            const Divider(height: 18),
                            const Text(
                              'Offline Single-Use Backup Codes:',
                              style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                            ),
                            const SizedBox(height: 6),
                            ..._backupCodes.map(
                              (code) => Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  SelectableText(
                                    code,
                                    style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                                  ),
                                  IconButton(
                                    tooltip: 'Copy code',
                                    icon: const Icon(Icons.copy, size: 16, color: DmsColors.neonCyan),
                                    onPressed: () {
                                      Clipboard.setData(ClipboardData(text: code));
                                      setState(() => _copiedOrSentCodes = true);
                                      ScaffoldMessenger.of(context).showSnackBar(
                                        SnackBar(content: Text('Copied $code')),
                                      );
                                    },
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton.icon(
                          onPressed: () {
                            final text = _buildFullRecoveryExportText(state.status.appDeviceId);
                            Clipboard.setData(ClipboardData(text: text));
                            setState(() => _copiedOrSentCodes = true);
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Copied all recovery commands & backup codes!')),
                            );
                          },
                          icon: const Icon(Icons.copy_all, size: 18),
                          label: const Text('Copy All Codes'),
                        ),
                        OutlinedButton.icon(
                          onPressed: () async {
                            final text = _buildFullRecoveryExportText(state.status.appDeviceId);
                            await Share.share(text);
                            setState(() => _copiedOrSentCodes = true);
                          },
                          icon: const Icon(Icons.send_rounded, size: 18),
                          label: const Text('Send to Safe Place'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Icon(
                          _copiedOrSentCodes ? Icons.check_circle : Icons.radio_button_unchecked,
                          size: 18,
                          color: _copiedOrSentCodes ? DmsColors.neonEmerald : DmsColors.warningAmber,
                        ),
                        const SizedBox(width: 8),
                        Text(
                          _copiedOrSentCodes
                              ? 'Step A complete: Codes copied / exported.'
                              : 'Tap "Copy All Codes" or "Send to Safe Place" first.',
                          style: TextStyle(
                            fontSize: 12,
                            color: _copiedOrSentCodes ? DmsColors.neonEmerald : DmsColors.warningAmber,
                          ),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 16),
                  const Text(
                    'Step B — Verify Your Recovery Credential Works:',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Type your Secret Key, Recovery PIN, or one of your Backup Codes below to prove you can unlock your phone when triggered.',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _verifyChallengeCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Re-enter Secret Key, PIN, or Backup Code',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: _verifyChallenge,
                    icon: const Icon(Icons.verified_user_outlined),
                    label: const Text('Verify Recovery Credential'),
                  ),
                  if (_verifyMsg != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _verifyMsg!,
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        color: _challengePassed ? DmsColors.neonEmerald : DmsColors.alertRed,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  DmsGlowButton(
                    label: 'Finish & Arm Live Protection',
                    icon: Icons.verified_user_rounded,
                    colors: const [Color(0xFF059669), Color(0xFF10B981), Color(0xFF22C55E)],
                    onPressed: (_copiedOrSentCodes && _challengePassed) ? _completeSetup : null,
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

class _SetupPermRow extends StatelessWidget {
  const _SetupPermRow({
    required this.label,
    required this.granted,
    required this.onTap,
  });

  final String label;
  final bool granted;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        children: [
          Icon(
            granted ? Icons.check_circle : Icons.error_outline,
            size: 20,
            color: granted ? DmsColors.neonEmerald : DmsColors.warningAmber,
          ),
          const SizedBox(width: 10),
          Expanded(child: Text(label, style: const TextStyle(fontSize: 13))),
          if (!granted)
            OutlinedButton(
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(0, 36),
                padding: const EdgeInsets.symmetric(horizontal: 12),
              ),
              onPressed: onTap,
              child: const Text('Allow', style: TextStyle(fontSize: 12)),
            )
          else
            const DmsStatusChip(label: 'OK', color: DmsColors.neonEmerald),
        ],
      ),
    );
  }
}
