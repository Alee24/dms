import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

/// Pre-Login Onboarding & Permissions Transparency Screen.
/// Shown BEFORE the Login page so every user clearly understands:
/// 1. What DMS Mulika Mwizi does and when it is most effective.
/// 2. The 4-step workflow (Set Alert Key -> Share Externally -> Activate/Deactivate -> How Alert Works).
/// 3. Every Android permission the app requests and exactly what each permission does.
class PreLoginOnboardingScreen extends ConsumerStatefulWidget {
  const PreLoginOnboardingScreen({super.key});

  @override
  ConsumerState<PreLoginOnboardingScreen> createState() =>
      _PreLoginOnboardingScreenState();
}

class _PreLoginOnboardingScreenState
    extends ConsumerState<PreLoginOnboardingScreen> {
  bool _continuing = false;

  void _showLegalModal(String title, String body) {
    HapticFeedback.selectionClick();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(
          child: Text(body, style: const TextStyle(height: 1.45, fontSize: 13)),
        ),
        actions: [
          FilledButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx);
            },
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  Future<void> _continueToLogin() async {
    HapticFeedback.mediumImpact();
    setState(() => _continuing = true);
    try {
      await ref.read(dmsDatabaseProvider).setSetting('onboarding_seen', 'true');
      if (mounted) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            const SnackBar(
              content: Text('Welcome to DMS Mulika Mwizi — please sign in or create an account.'),
              behavior: SnackBarBehavior.floating,
              backgroundColor: Color(0xFF0F2948),
            ),
          );
        context.go('/auth/login');
      }
    } finally {
      if (mounted) setState(() => _continuing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DmsGlassScaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            DmsSpacing.md,
            DmsSpacing.md,
            DmsSpacing.md,
            DmsSpacing.xl,
          ),
          children: [
            // Header
            Row(
              children: [
                Image.asset(
                  'assets/branding/splash_logo.png',
                  width: 54,
                  height: 54,
                  fit: BoxFit.contain,
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        AppBranding.appName,
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          color: DmsColors.cleanWhite,
                        ),
                      ),
                      Text(
                        'Before you sign in — how it works & permissions',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: DmsColors.neonCyan,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: DmsSpacing.md),

            // Purpose & Best-Use Effectiveness Card
            DmsSectionCard(
              title: 'What DMS Mulika Mwizi Does',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'DMS Mulika Mwizi is a rapid-response alert and recovery companion designed to draw immediate attention to a missing phone — especially when you realize your phone is gone right away and is still within the nearby premises.',
                    style: TextStyle(fontSize: 13.5, height: 1.45),
                  ),
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(11),
                    decoration: BoxDecoration(
                      color: DmsColors.warningAmber.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: DmsColors.warningAmber.withValues(alpha: 0.45),
                      ),
                    ),
                    child: const Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.info_outline_rounded,
                            color: DmsColors.warningAmber, size: 18),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Important: DMS Mulika Mwizi is an alert and recovery aid only — it is NOT a guarantee that a lost or stolen phone will be recovered. While idle, it does NOT continuously track your location.',
                            style: TextStyle(fontSize: 12, height: 1.4),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // 4-Step How It Works Card
            DmsSectionCard(
              title: 'How It Works — 4 Simple Steps',
              accentColor: DmsColors.securityBlue,
              child: const Column(
                children: [
                  _OnboardingStepTile(
                    stepNumber: '1',
                    color: DmsColors.neonCyan,
                    title: 'Set Your Secret Alert Key',
                    body:
                        'Choose ANY unique word, sentence, or series of numbers as your alert key — no special "DMS activate" prefix needed. Pick something clever that nobody would ever send you accidentally, because once triggered it blasts a very loud siren that can disturb the peace.',
                  ),
                  Divider(height: 20),
                  _OnboardingStepTile(
                    stepNumber: '2',
                    color: DmsColors.neonEmerald,
                    title: 'Share Your Keys Externally for Safekeeping',
                    body:
                        'Copy and store your alert key and backup recovery codes with a trusted friend, family member, or another device so you can trigger the alarm from any phone if yours goes missing.',
                  ),
                  Divider(height: 20),
                  _OnboardingStepTile(
                    stepNumber: '3',
                    color: DmsColors.warningAmber,
                    title: 'Activate or Deactivate Anytime',
                    body:
                        'Try everything safely in Safe Demo Mode before paying. Once subscribed, arm or temporarily pause protection with one tap and choose which channels (SMS, WhatsApp, or Email) can trigger it.',
                  ),
                  Divider(height: 20),
                  _OnboardingStepTile(
                    stepNumber: '4',
                    color: DmsColors.alertRed,
                    title: 'What Happens When Triggered',
                    body:
                        '• Blasts a very loud alarm at maximum volume with continuous vibration.\n'
                        '• Volume buttons are blocked and cannot lower or mute the sound.\n'
                        '• Survives restarts: if the phone is restarted, the app automatically starts again and continues sounding the alarm until you unlock the phone with your biometrics/screen lock OR enter your saved alert key / Recovery PIN.',
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // Full Permissions Transparency Card
            DmsSectionCard(
              title: 'Permissions Explained (Full Transparency)',
              accentColor: DmsColors.neonEmerald,
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Before signing in, here is every Android permission DMS Mulika Mwizi may request and exactly what it does:',
                    style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                  ),
                  SizedBox(height: 12),
                  _PermissionExplainRow(
                    icon: Icons.sms_outlined,
                    title: 'SMS Messages (Offline Trigger)',
                    desc:
                        'Checks incoming SMS in memory against your hashed secret alert key so you can trigger the phone even without internet. Personal texts are never stored or uploaded.',
                  ),
                  _PermissionExplainRow(
                    icon: Icons.notifications_active_outlined,
                    title: 'Notification Access (Optional Channels)',
                    desc:
                        'Lets you trigger the alert from WhatsApp or Email notifications if you enable those channels. All other notifications are ignored immediately.',
                  ),
                  _PermissionExplainRow(
                    icon: Icons.location_on_outlined,
                    title: 'GPS Location (Only When Triggered)',
                    desc:
                        'Stays OFF during normal use. Turns on ONLY after your alert key is received to help pinpoint where the device is.',
                  ),
                  _PermissionExplainRow(
                    icon: Icons.admin_panel_settings_outlined,
                    title: 'Device Administrator',
                    desc:
                        'Locks the screen immediately when your secret alert key triggers Lost Mode.',
                  ),
                  _PermissionExplainRow(
                    icon: Icons.layers_outlined,
                    title: 'Display Over Other Apps & Full-Screen Alert',
                    desc:
                        'Keeps the Alert Lock Screen visible on top and blocks volume buttons until you authenticate.',
                  ),
                  _PermissionExplainRow(
                    icon: Icons.battery_charging_full_outlined,
                    title: 'Unrestricted Battery Usage',
                    desc:
                        'Prevents Android from pausing the alert service during an active alarm or after a restart.',
                  ),
                  _PermissionExplainRow(
                    icon: Icons.mic_none_rounded,
                    title: 'Microphone (Optional — Voice Studio Only)',
                    desc:
                        'Used only if you record a custom spoken announcement stored locally on your device. Never records covertly.',
                  ),
                ],
              ),
            ),
            const SizedBox(height: DmsSpacing.md),

            // Legal links
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                TextButton.icon(
                  onPressed: () => _showLegalModal(
                    'DMS Mulika Mwizi — Terms of Service',
                    AppBranding.termsOfServiceText,
                  ),
                  icon: const Icon(Icons.description_outlined, size: 16),
                  label: const Text('Terms of Service'),
                ),
                const SizedBox(width: 8),
                TextButton.icon(
                  onPressed: () => _showLegalModal(
                    'DMS Mulika Mwizi — Privacy Policy',
                    AppBranding.privacyPolicyText,
                  ),
                  icon: const Icon(Icons.privacy_tip_outlined, size: 16),
                  label: const Text('Privacy Policy'),
                ),
              ],
            ),
            const SizedBox(height: 8),

            // CTA Button
            DmsGlowButton(
              label: _continuing
                  ? 'Opening Sign In...'
                  : 'I Understand — Continue to Sign In',
              icon: Icons.arrow_forward_rounded,
              onPressed: _continuing ? null : _continueToLogin,
            ),
          ],
        ),
      ),
    );
  }
}

class _OnboardingStepTile extends StatelessWidget {
  const _OnboardingStepTile({
    required this.stepNumber,
    required this.color,
    required this.title,
    required this.body,
  });

  final String stepNumber;
  final Color color;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 32,
          height: 32,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: color.withValues(alpha: 0.2),
            border: Border.all(color: color, width: 1.5),
          ),
          child: Center(
            child: Text(
              stepNumber,
              style: TextStyle(
                color: color,
                fontWeight: FontWeight.w800,
                fontSize: 14,
              ),
            ),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 14.5,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                body,
                style: const TextStyle(
                  fontSize: 12.5,
                  height: 1.45,
                  color: DmsColors.slateGrey,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _PermissionExplainRow extends StatelessWidget {
  const _PermissionExplainRow({
    required this.icon,
    required this.title,
    required this.desc,
  });

  final IconData icon;
  final String title;
  final String desc;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(7),
            decoration: BoxDecoration(
              color: DmsColors.securityBlue.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 17, color: DmsColors.neonCyan),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  desc,
                  style: const TextStyle(
                    fontSize: 12,
                    height: 1.4,
                    color: DmsColors.slateGrey,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
