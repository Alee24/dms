import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

/// High-contrast Crimson Glassmorphism Preview of Alert / Lost Mode.
/// Allows verifying the recovery screen safely without locking the phone.
class LostModePreviewScreen extends ConsumerWidget {
  const LostModePreviewScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final alarmCfg = ref.watch(dmsControllerProvider.select((s) => s.alarmConfig));
    final message = alarmCfg.customMessage.isNotEmpty
        ? alarmCfg.customMessage
        : AppBranding.defaultAnnouncementEn;

    return DmsGlassScaffold(
      alertMode: true,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const DmsStatusChip(
                  label: 'SAFE DEMO PREVIEW — PHONE NOT LOCKED',
                  color: DmsColors.warningAmber,
                ),
                const SizedBox(height: 18),
                const Text(
                  AppBranding.appName,
                  style: TextStyle(
                    color: DmsColors.cleanWhite,
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 1.0,
                  ),
                ),
                const Text(
                  'Active — Triggered',
                  style: TextStyle(
                    color: Color(0xFFFCA5A5),
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 18),

                // Glowing crimson alert triangle badge
                Container(
                  width: 92,
                  height: 92,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: DmsColors.alertRed.withValues(alpha: 0.16),
                    border: Border.all(
                      color: DmsColors.alertRed.withValues(alpha: 0.75),
                      width: 2,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: DmsColors.alertRed.withValues(alpha: 0.45),
                        blurRadius: 28,
                      ),
                    ],
                  ),
                  child: const Icon(
                    Icons.warning_amber_rounded,
                    color: DmsColors.alertRed,
                    size: 52,
                  ),
                ),
                const SizedBox(height: 18),
                const Text(
                  'ALERT MODE ACTIVE',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: DmsColors.alertRed,
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Color(0xFFE2E8F0),
                    fontSize: 14,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 18),

                // Active Recovery Protections Glass Card
                DmsGlassPanel(
                  borderColor: DmsColors.alertRed.withValues(alpha: 0.55),
                  glowColor: DmsColors.alertRed,
                  child: const Column(
                    children: [
                      _AlertCheckRow('Supported Android Lock Armed'),
                      _AlertCheckRow('Offline Recovery Alarm Cycling'),
                      _AlertCheckRow('Authorized GNSS Location Capture'),
                      _AlertCheckRow('Recovery Contact Announcement Active'),
                    ],
                  ),
                ),
                const SizedBox(height: 18),

                // Red audio waveform visual matching reference design
                const DmsWaveformBar(color: DmsColors.alertRed, height: 48),
                const SizedBox(height: 18),

                if (alarmCfg.displayRecoveryPhone &&
                    alarmCfg.primaryRecoveryPhone.isNotEmpty) ...[
                  DmsGlassPanel(
                    borderColor: DmsColors.alertRed.withValues(alpha: 0.5),
                    glowColor: DmsColors.alertRed,
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    child: Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: DmsColors.electricBlue.withValues(alpha: 0.22),
                            border: Border.all(
                              color: DmsColors.neonCyan.withValues(alpha: 0.5),
                            ),
                          ),
                          child: const Icon(Icons.phone_in_talk_rounded, color: DmsColors.neonCyan),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                "Owner's Recovery Number",
                                style: TextStyle(
                                  color: DmsColors.slateGrey,
                                  fontSize: 12,
                                ),
                              ),
                              Text(
                                alarmCfg.primaryRecoveryPhone,
                                style: const TextStyle(
                                  color: DmsColors.cleanWhite,
                                  fontSize: 17,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                ],

                DmsGlowButton(
                  label: 'Emergency Call (Always Available)',
                  icon: Icons.emergency_outlined,
                  colors: const [Color(0xFF991B1B), Color(0xFFDC2626), Color(0xFFEF4444)],
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Demo Preview: Emergency Call opens Android Emergency Dialer (never blocked).'),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 12),
                DmsGlowButton(
                  label: 'Authorized Owner Recovery',
                  icon: Icons.lock_open_rounded,
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Demo Preview: Authorized Owner Recovery verified safely.'),
                      ),
                    );
                    context.pop();
                  },
                ),
                const SizedBox(height: 12),
                TextButton.icon(
                  onPressed: () => context.pop(),
                  icon: const Icon(Icons.close_rounded),
                  label: const Text('Close Safe Preview'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AlertCheckRow extends StatelessWidget {
  const _AlertCheckRow(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        children: [
          Container(
            width: 22,
            height: 22,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: DmsColors.alertRed.withValues(alpha: 0.22),
              border: Border.all(color: DmsColors.alertRed.withValues(alpha: 0.75)),
            ),
            child: const Icon(Icons.check_rounded, size: 14, color: DmsColors.alertRed),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: const TextStyle(color: DmsColors.cleanWhite, fontSize: 13.5),
            ),
          ),
        ],
      ),
    );
  }
}
