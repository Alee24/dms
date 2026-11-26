import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';

class LocalRecoveryScreen extends ConsumerStatefulWidget {
  const LocalRecoveryScreen({super.key});

  @override
  ConsumerState<LocalRecoveryScreen> createState() => _LocalRecoveryScreenState();
}

class _LocalRecoveryScreenState extends ConsumerState<LocalRecoveryScreen> {
  final _verifyCtrl = TextEditingController();
  final _newPinCtrl = TextEditingController();
  final _confirmPinCtrl = TextEditingController();
  List<String> _generatedCodes = const [];
  String? _feedback;

  @override
  void dispose() {
    _verifyCtrl.dispose();
    _newPinCtrl.dispose();
    _confirmPinCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final isLostMode = state.status.protectionMode == ProtectionMode.lostMode;

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Local Emergency Recovery')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            if (isLostMode) ...[
              DmsSectionCard(
                title: 'Deactivate Active Lost Mode Locally',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Enter your Local Emergency Recovery PIN or an unused offline backup recovery code to immediately stop the alarm, stop GPS collection, and restore Normal Mode.',
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _verifyCtrl,
                      obscureText: true,
                      decoration: const InputDecoration(
                        labelText: 'Recovery PIN or Backup Code',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: DmsColors.protectedGreen),
                      onPressed: () async {
                        final ok = await ref
                            .read(nativeBridgeProvider)
                            .verifyEmergencyRecovery(_verifyCtrl.text.trim());
                        await ref.read(dmsControllerProvider.notifier).refreshAll();
                        setState(() {
                          _feedback = ok
                              ? 'Authorized owner recovery succeeded. Lost Mode terminated.'
                              : 'Invalid credential or temporarily rate-limited.';
                        });
                      },
                      icon: const Icon(Icons.lock_open),
                      label: const Text('Verify & Recover Device'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: DmsSpacing.md),
            ],

            DmsSectionCard(
              title: 'Configure / Rotate Owner Recovery PIN',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'This safeguard allows legitimate owner recovery if the SIM is removed, cellular service is unavailable, or Lost Mode was accidentally triggered. Stored salted with PBKDF2-HMAC-SHA256 in Android Keystore.',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _newPinCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'New Recovery PIN (6–16 characters)',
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
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: () async {
                      final p1 = _newPinCtrl.text.trim();
                      if (p1.length < 6 || p1 != _confirmPinCtrl.text.trim()) {
                        setState(() => _feedback = 'PIN must be at least 6 characters and match.');
                        return;
                      }
                      final codes = await ref
                          .read(dmsControllerProvider.notifier)
                          .configureRecoveryPin(p1);
                      setState(() {
                        _generatedCodes = codes;
                        _feedback = 'Recovery PIN saved and 6 offline backup codes generated.';
                      });
                    },
                    icon: const Icon(Icons.save_outlined),
                    label: const Text('Save Recovery PIN & Generate Backup Codes'),
                  ),
                  if (_feedback != null) ...[
                    const SizedBox(height: 10),
                    Text(_feedback!, style: const TextStyle(color: DmsColors.securityBlue)),
                  ],
                  if (_generatedCodes.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    SelectableText(_generatedCodes.join('\n'), style: const TextStyle(fontFamily: 'monospace')),
                    TextButton.icon(
                      onPressed: () {
                        Clipboard.setData(ClipboardData(text: _generatedCodes.join('\n')));
                      },
                      icon: const Icon(Icons.copy, size: 16),
                      label: const Text('Copy Offline Backup Codes'),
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
