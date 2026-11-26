import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:permission_handler/permission_handler.dart';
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
  final _testMessageCtrl = TextEditingController();
  bool _obscureKey = true;
  bool _savingKey = false;
  bool _generating = false;
  String? _justSavedKey;
  String? _testResultText;
  bool? _testAccepted;

  @override
  void dispose() {
    _customKeyCtrl.dispose();
    _testMessageCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveCustomKey() async {
    final key = _customKeyCtrl.text.trim();
    if (key.length < 4) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Please enter your own secret key of at least 4 characters.'),
        ),
      );
      return;
    }
    setState(() => _savingKey = true);
    try {
      await ref.read(dmsControllerProvider.notifier).saveCustomCommandKey(key);
      setState(() {
        _justSavedKey = key;
        _customKeyCtrl.clear();
        _testMessageCtrl.text = 'DMS activate $key';
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Your secret command key is now saved securely in Android Keystore.'),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Error: $e')));
      }
    } finally {
      if (mounted) setState(() => _savingKey = false);
    }
  }

  Future<void> _verifyCommandOnly() async {
    final raw = _testMessageCtrl.text.trim();
    if (raw.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Type your command text first to verify it.')),
      );
      return;
    }
    // Extract candidate secret without locking the phone when user is just testing syntax
    final verified = await ref
        .read(nativeBridgeProvider)
        .verifySetupCredentialOnly(
          raw
              .replaceFirst(RegExp(r'^(?:dms|mulika)\s+(?:activate|deactivate)\s+', caseSensitive: false), '')
              .trim(),
        );
    setState(() {
      _testAccepted = verified;
      _testResultText = verified
          ? 'VERIFIED: Your command matches the encrypted key stored on this device.'
          : 'REJECTED: Does not match your saved secret key.';
    });
  }

  Future<void> _regenerate() async {
    setState(() => _generating = true);
    try {
      await ref.read(dmsControllerProvider.notifier).generateSmsSheet();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Generated fresh one-time cryptographic SMS commands.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(dmsControllerProvider);
    final status = state.status;
    final bridge = ref.read(nativeBridgeProvider);
    final smsPermGranted =
        state.permissions.any((p) => p.id == 'receive_sms' && p.granted);
    final notifEnabled = status.notificationListenerEnabled;

    final livePreviewKey = _customKeyCtrl.text.trim().isNotEmpty
        ? _customKeyCtrl.text.trim()
        : (_justSavedKey ?? '<YOUR_SAVED_KEY>');

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('SMS & Notification Engine')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            // 1. Real Custom Secret Key Configuration (Zero Hardcoded Dummy Text)
            DmsSectionCard(
              title: 'Your Secret Command Key',
              trailing: DmsStatusChip(
                label: status.customKeyConfigured ? 'SAVED ON PHONE' : 'NOT SET',
                color: status.customKeyConfigured
                    ? DmsColors.neonEmerald
                    : DmsColors.warningAmber,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    status.customKeyConfigured
                        ? 'Your custom secret key is saved encrypted in Android Keystore on this phone. Enter a new key below only if you want to replace it.'
                        : 'Create your own memorable secret key (a word, date, or phrase you will never forget). Stored PBKDF2-SHA256 hashed in Android Keystore — never plaintext.',
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _customKeyCtrl,
                    obscureText: _obscureKey,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: status.customKeyConfigured
                          ? 'Enter New Key to Replace Existing'
                          : 'Enter Your Secret Key (min 4 characters)',
                      border: const OutlineInputBorder(),
                      suffixIcon: IconButton(
                        tooltip: _obscureKey ? 'Show key' : 'Hide key',
                        icon: Icon(_obscureKey ? Icons.visibility : Icons.visibility_off),
                        onPressed: () => setState(() => _obscureKey = !_obscureKey),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: DmsColors.obsidianBg.withValues(alpha: 0.65),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: DmsColors.darkBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Exact SMS / WhatsApp / Email command format:',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Activate:    DMS activate $livePreviewKey',
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                            color: DmsColors.alertRed,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Deactivate: DMS deactivate $livePreviewKey',
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                            color: DmsColors.neonEmerald,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (_justSavedKey != null) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        OutlinedButton.icon(
                          onPressed: () {
                            Clipboard.setData(
                              ClipboardData(
                                text:
                                    'Activate: DMS activate $_justSavedKey\nDeactivate: DMS deactivate $_justSavedKey',
                              ),
                            );
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Commands copied to clipboard.')),
                            );
                          },
                          icon: const Icon(Icons.copy, size: 16),
                          label: const Text('Copy Commands'),
                        ),
                        OutlinedButton.icon(
                          onPressed: () {
                            Share.share(
                              'Mulika Mwizi Recovery Commands (Store Safely Off-Device)\n'
                              'Activate: DMS activate $_justSavedKey\n'
                              'Deactivate: DMS deactivate $_justSavedKey',
                            );
                          },
                          icon: const Icon(Icons.send_outlined, size: 16),
                          label: const Text('Send to Safe Place'),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 14),
                  DmsGlowButton(
                    label: _savingKey ? 'Saving...' : 'Save Secret Key to Phone',
                    icon: Icons.save_outlined,
                    onPressed: _savingKey ? null : _saveCustomKey,
                  ),
                  if (status.customKeyConfigured) ...[
                    const SizedBox(height: 8),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: () async {
                          await ref.read(dmsControllerProvider.notifier).clearCustomCommandKey();
                          setState(() => _justSavedKey = null);
                          if (context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Custom secret key removed.')),
                            );
                          }
                        },
                        icon: const Icon(Icons.delete_outline, color: DmsColors.alertRed),
                        label: const Text('Remove Custom Key'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 2. Trigger Channels
            DmsSectionCard(
              title: 'Trigger Channels (SMS + Notifications)',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      smsPermGranted ? Icons.check_circle : Icons.sms_outlined,
                      color: smsPermGranted ? DmsColors.neonEmerald : DmsColors.warningAmber,
                    ),
                    title: const Text('Primary: Direct Offline SMS'),
                    subtitle: Text(
                      smsPermGranted
                          ? 'Permission granted (${status.smsCapable ? 'Cellular SMS ready' : 'No SIM / Airplane mode'})'
                          : 'Tap to grant RECEIVE_SMS permission',
                    ),
                    trailing: smsPermGranted
                        ? const DmsStatusChip(label: 'ACTIVE', color: DmsColors.neonEmerald)
                        : OutlinedButton(
                            onPressed: () async {
                              await Permission.sms.request();
                              await ref.read(dmsControllerProvider.notifier).refreshAll();
                            },
                            child: const Text('Enable'),
                          ),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      notifEnabled ? Icons.check_circle : Icons.notifications_active_outlined,
                      color: notifEnabled ? DmsColors.neonEmerald : DmsColors.warningAmber,
                    ),
                    title: const Text('WhatsApp, Email & All Notifications'),
                    subtitle: const Text(
                      'Detects your saved command in WhatsApp, Gmail, SMS, or messaging notifications. Unrelated notifications are ignored immediately.',
                    ),
                    trailing: notifEnabled
                        ? const DmsStatusChip(label: 'ACTIVE', color: DmsColors.neonEmerald)
                        : FilledButton(
                            onPressed: () async {
                              await bridge.openNotificationListenerSettings();
                              await ref.read(dmsControllerProvider.notifier).refreshAll();
                            },
                            child: const Text('Enable'),
                          ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 3. Key Verification Tester (Non-Destructive)
            DmsSectionCard(
              title: 'Verify Saved Command Key',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Type your activation or deactivation command below to confirm it matches your encrypted key stored on this phone (verifies safely without locking).',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _testMessageCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Type your command to verify',
                      hintText: 'DMS activate <your key>',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  FilledButton.icon(
                    onPressed: _verifyCommandOnly,
                    icon: const Icon(Icons.verified_outlined),
                    label: const Text('Verify Key Match'),
                  ),
                  if (_testResultText != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: (_testAccepted == true
                                ? DmsColors.neonEmerald
                                : DmsColors.alertRed)
                            .withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                          color: _testAccepted == true
                              ? DmsColors.neonEmerald
                              : DmsColors.alertRed,
                        ),
                      ),
                      child: Text(
                        _testResultText!,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: _testAccepted == true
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

            // 4. Advanced One-Time Cryptographic Sheet (DMS1)
            DmsSectionCard(
              title: 'One-Time Cryptographic SMS Sheet (DMS1)',
              trailing: OutlinedButton.icon(
                onPressed: _generating ? null : _regenerate,
                icon: const Icon(Icons.autorenew, size: 18),
                label: Text(state.smsCommands.isEmpty ? 'Generate' : 'Rotate'),
              ),
              child: state.smsCommands.isEmpty
                  ? const Text(
                      'Generate single-use HMAC-SHA256 signed SMS commands to store offline as backup.',
                      style: TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            OutlinedButton.icon(
                              onPressed: () {
                                final text = state.smsCommands
                                    .where((c) => !c.used)
                                    .map((c) => '[${c.action}] ${c.commandText}')
                                    .join('\n');
                                Clipboard.setData(ClipboardData(text: text));
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text('Copied all unused emergency SMS commands.')),
                                );
                              },
                              icon: const Icon(Icons.copy_all, size: 18),
                              label: const Text('Copy All'),
                            ),
                            OutlinedButton.icon(
                              onPressed: () {
                                final text = state.smsCommands
                                    .where((c) => !c.used)
                                    .map((c) => '[${c.action}] ${c.commandText}')
                                    .join('\n');
                                Share.share(
                                  'Mulika Mwizi One-Time Emergency SMS Commands\nDevice: ${status.nickname ?? status.appDeviceId}\n\n$text',
                                );
                              },
                              icon: const Icon(Icons.share_outlined, size: 18),
                              label: const Text('Send to Safe Place'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        ...state.smsCommands.map((cmd) {
                          final exp = DateFormat.yMMMd().format(
                            DateTime.fromMillisecondsSinceEpoch(cmd.expiresAtEpochSec * 1000),
                          );
                          final isAct = cmd.action == 'ACTIVATE';
                          return Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(
                                color: cmd.used
                                    ? DmsColors.slateGrey.withValues(alpha: 0.4)
                                    : (isAct ? DmsColors.alertRed : DmsColors.neonEmerald)
                                        .withValues(alpha: 0.5),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    DmsStatusChip(
                                      label: cmd.used ? '${cmd.action} (USED)' : cmd.action,
                                      color: cmd.used
                                          ? DmsColors.slateGrey
                                          : (isAct ? DmsColors.alertRed : DmsColors.neonEmerald),
                                    ),
                                    Text(
                                      'Expires $exp',
                                      style: const TextStyle(fontSize: 11, color: DmsColors.slateGrey),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                SelectableText(
                                  cmd.commandText,
                                  style: const TextStyle(
                                    fontFamily: 'monospace',
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                Align(
                                  alignment: Alignment.centerRight,
                                  child: TextButton.icon(
                                    onPressed: cmd.used
                                        ? null
                                        : () {
                                            Clipboard.setData(ClipboardData(text: cmd.commandText));
                                            ScaffoldMessenger.of(context).showSnackBar(
                                              SnackBar(content: Text('Copied ${cmd.action} command.')),
                                            );
                                          },
                                    icon: const Icon(Icons.copy, size: 16),
                                    label: const Text('Copy'),
                                  ),
                                ),
                              ],
                            ),
                          );
                        }),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
