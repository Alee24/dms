import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:permission_handler/permission_handler.dart';
import '../../design_system/tokens/dms_colors.dart';
import '../../features/authentication/data/future_auth_repository.dart';
import '../providers/dms_providers.dart';

/// Popup shown every time the user arms DMS Mulika Mwizi or turns Live Mode ON.
/// Explains optimal recovery timing (immediate vs. days later), camera flash +
/// front-camera movement capture, Wi-Fi/Mobile Data readiness, and password-locked disarm.
Future<bool> showArmingRecoveryGuideDialog(
  BuildContext context,
  WidgetRef ref, {
  String confirmLabel = 'I Understand — Arm Now',
}) async {
  HapticFeedback.mediumImpact();
  final status = ref.read(dmsControllerProvider).status;
  final bridge = ref.read(nativeBridgeProvider);
  final hasInternet = status.hasInternet;

  final confirmed = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => AlertDialog(
      title: const Row(
        children: [
          Icon(Icons.shield_rounded, color: DmsColors.neonCyan, size: 22),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'How to Successfully Recover Your Phone',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
      content: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            _GuideHighlightBox(
              color: DmsColors.neonEmerald,
              icon: Icons.bolt_rounded,
              title: 'Best Chance: Trigger Immediately Nearby',
              body:
                  'Activate the alarm the moment you realize your phone is missing or stolen — while the thief is still inside the room, matatu, building, or nearby area. You will hear the loud siren and spot the flashing camera strobe light immediately.',
            ),
            const SizedBox(height: 10),
            _GuideHighlightBox(
              color: DmsColors.neonCyan,
              icon: Icons.camera_front_rounded,
              title: 'If Missing for Days: Live Recovery Data',
              body:
                  'If the phone has left the area, recovery relies on live GPS coordinates and front-camera photos automatically captured on activation, movement, and screen use — uploaded to mulika.kkdes.co.ke/recovery.',
            ),
            const SizedBox(height: 10),
            _GuideHighlightBox(
              color: hasInternet ? DmsColors.neonEmerald : DmsColors.warningAmber,
              icon: hasInternet ? Icons.wifi_rounded : Icons.wifi_off_rounded,
              title: hasInternet
                  ? 'Wi-Fi / Mobile Data Ready'
                  : 'Turn On Wi-Fi or Mobile Data Now',
              body: hasInternet
                  ? 'Your internet connection is active so GPS and front-camera recovery photos can upload immediately when triggered.'
                  : 'Android requires your tap to switch Wi-Fi or Mobile Data ON. Keep mobile data or Wi-Fi enabled so Alert Mode photos and GPS upload immediately.',
              action: !hasInternet
                  ? Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: OutlinedButton.icon(
                        onPressed: () {
                          HapticFeedback.mediumImpact();
                          bridge.openInternetConnectivityPanel();
                        },
                        icon: const Icon(Icons.network_wifi_rounded, size: 16),
                        label: const Text('Turn On Wi-Fi / Mobile Data'),
                      ),
                    )
                  : null,
            ),
            const SizedBox(height: 10),
            const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.lock_outline_rounded, size: 16, color: DmsColors.warningAmber),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Once Live Mode is armed, your account password (or Recovery PIN) will be required to disarm or turn Live Mode off.',
                    style: TextStyle(fontSize: 12, color: DmsColors.slateGrey, height: 1.35),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () {
            HapticFeedback.selectionClick();
            Navigator.pop(ctx, false);
          },
          child: const Text('Cancel'),
        ),
        FilledButton.icon(
          onPressed: () {
            HapticFeedback.mediumImpact();
            Navigator.pop(ctx, true);
          },
          icon: const Icon(Icons.verified_user_rounded, size: 18),
          label: Text(confirmLabel),
        ),
      ],
    ),
  );

  if (confirmed == true) {
    // Request camera permission cleanly if not yet granted so Alert Mode flashlight & front photos work
    try {
      final camStatus = await Permission.camera.status;
      if (!camStatus.isGranted) {
        await Permission.camera.request();
      }
    } catch (_) {}
    return true;
  }
  return false;
}

/// Requires the user's Account Password (or Local Recovery PIN fallback) before
/// disarming armed protection or switching Live Mode back to Demo Mode.
Future<bool> verifyPasswordToUnlockLiveMode(
  BuildContext context,
  WidgetRef ref, {
  String title = 'Password Required',
  String subtitle =
      'Enter your account password (or Local Recovery PIN) to unlock and turn off Live Mode.',
}) async {
  HapticFeedback.mediumImpact();
  final pwdCtrl = TextEditingController();
  String? errorText;
  bool checking = false;

  final ok = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setLocal) => AlertDialog(
        title: Row(
          children: [
            const Icon(Icons.lock_rounded, color: DmsColors.alertRed, size: 22),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                title,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              subtitle,
              style: const TextStyle(fontSize: 12.5, color: DmsColors.slateGrey, height: 1.4),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: pwdCtrl,
              obscureText: true,
              autofocus: true,
              decoration: InputDecoration(
                labelText: 'Account Password / Recovery PIN',
                prefixIcon: const Icon(Icons.password_rounded),
                errorText: errorText,
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: checking
                ? null
                : () {
                    HapticFeedback.selectionClick();
                    Navigator.pop(ctx, false);
                  },
            child: const Text('Cancel'),
          ),
          FilledButton.icon(
            onPressed: checking
                ? null
                : () async {
                    HapticFeedback.mediumImpact();
                    if (pwdCtrl.text.trim().isEmpty) {
                      setLocal(() => errorText = 'Please enter your password.');
                      return;
                    }
                    setLocal(() {
                      checking = true;
                      errorText = null;
                    });
                    final verified = await ref
                        .read(mulikaAccountRepositoryProvider)
                        .verifyUnlockPassword(pwdCtrl.text);
                    if (!ctx.mounted) return;
                    if (verified) {
                      HapticFeedback.mediumImpact();
                      Navigator.pop(ctx, true);
                    } else {
                      HapticFeedback.heavyImpact();
                      setLocal(() {
                        checking = false;
                        errorText = 'Incorrect password or Recovery PIN.';
                      });
                    }
                  },
            icon: checking
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : const Icon(Icons.lock_open_rounded, size: 18),
            label: Text(checking ? 'Verifying...' : 'Unlock & Confirm'),
          ),
        ],
      ),
    ),
  );

  pwdCtrl.dispose();
  return ok == true;
}

class _GuideHighlightBox extends StatelessWidget {
  const _GuideHighlightBox({
    required this.color,
    required this.icon,
    required this.title,
    required this.body,
    this.action,
  });

  final Color color;
  final IconData icon;
  final String title;
  final String body;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.45)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(width: 9),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                    color: color,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  body,
                  style: const TextStyle(fontSize: 12, height: 1.38),
                ),
                if (action != null) action!,
              ],
            ),
          ),
        ],
      ),
    );
  }
}
