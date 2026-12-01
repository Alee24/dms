import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/models/dms_models.dart';
import '../../../shared/providers/dms_providers.dart';
import '../../../shared/widgets/live_mode_dialogs.dart';
import '../../authentication/data/future_auth_repository.dart';
import '../../photos/presentation/recovery_photos_screen.dart';

class HomeDashboardScreen extends ConsumerWidget {
  const HomeDashboardScreen({super.key});

  void _toast(BuildContext context, String msg, {bool isError = false}) {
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

  Future<void> _showSubscriptionRequiredDialog(
    BuildContext context, {
    String featureName = 'arming DMS Mulika Mwizi',
  }) async {
    HapticFeedback.heavyImpact();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Payment Required'),
        content: Text(
          'Live activation channels (SMS, WhatsApp, Email) and $featureName are locked until you complete your one-time payment or have an approved free trial.\n\nSafe Demo Mode remains active so you can test the alarm and alert screen right now.',
        ),
        actions: [
          TextButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx);
            },
            child: const Text('Stay in Demo'),
          ),
          FilledButton.icon(
            onPressed: () {
              HapticFeedback.mediumImpact();
              Navigator.pop(ctx);
              context.push('/auth/account');
            },
            icon: const Icon(Icons.payments_rounded, size: 18),
            label: const Text('Go to Payment'),
          ),
        ],
      ),
    );
  }

  Future<void> _toggleArm(
    BuildContext context,
    WidgetRef ref,
    bool currentlyArmed,
    bool isSubscribed,
  ) async {
    if (!currentlyArmed && !isSubscribed) {
      await _showSubscriptionRequiredDialog(context, featureName: 'arming protection');
      return;
    }

    if (!currentlyArmed) {
      // Show Recovery Guidance popup every time user arms DMS Mulika Mwizi
      final proceed = await showArmingRecoveryGuideDialog(
        context,
        ref,
        confirmLabel: 'I Understand — Arm Now',
      );
      if (!proceed) return;
      final ctrl = ref.read(dmsControllerProvider.notifier);
      // Ensure Live Mode is active when arming for real protection
      await ctrl.setDemoMode(false);
      await ctrl.setProtectionArmed(true);
      if (context.mounted) {
        _toast(
          context,
          'DMS Mulika Mwizi ARMED (Live Mode) — Listening for your secret alert word.',
        );
      }
    } else {
      // Require account password / Recovery PIN before turning off armed Live Mode
      final verified = await verifyPasswordToUnlockLiveMode(
        context,
        ref,
        title: 'Enter Password to Disarm',
        subtitle:
            'Enter your account password (or Local Recovery PIN) to disarm DMS Mulika Mwizi and turn off Live Mode.',
      );
      if (!verified) return;
      await ref.read(dmsControllerProvider.notifier).setProtectionArmed(false);
      if (context.mounted) {
        _toast(
          context,
          'DMS Mulika Mwizi verified & temporarily deactivated (Disarmed).',
        );
      }
    }
  }

  Future<void> _updateChannels(
    BuildContext context,
    WidgetRef ref, {
    required bool isSubscribed,
    required bool sms,
    required bool whatsapp,
    required bool email,
    required bool other,
    required String summary,
  }) async {
    if (!isSubscribed) {
      await _showSubscriptionRequiredDialog(
        context,
        featureName: 'changing live trigger channels',
      );
      return;
    }
    await ref.read(dmsControllerProvider.notifier).setTriggerChannelPreferences(
          smsEnabled: sms,
          whatsappEnabled: whatsapp,
          emailEnabled: email,
          otherNotifEnabled: other,
        );
    if (context.mounted) {
      _toast(context, summary);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(dmsControllerProvider);
    final acc = ref.watch(mulikaAccountStateProvider);
    final status = state.status;
    final armed = status.protectionArmed;
    final inLostMode = status.protectionMode == ProtectionMode.lostMode;
    final isSubscribed = acc.isSubscribed;
    final smsOnly = status.smsTriggerEnabled &&
        !status.whatsappTriggerEnabled &&
        !status.emailTriggerEnabled &&
        !status.otherNotificationsEnabled;

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        centerTitle: true,
        leading: IconButton(
          tooltip: 'Subscription & Account',
          icon: Icon(
            isSubscribed ? Icons.verified_user_rounded : Icons.payments_outlined,
            color: isSubscribed ? DmsColors.neonEmerald : DmsColors.warningAmber,
          ),
          onPressed: () {
            HapticFeedback.selectionClick();
            context.push('/auth/account');
          },
        ),
        title: const Text(
          AppBranding.appName,
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, letterSpacing: 1.0),
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () async {
              HapticFeedback.selectionClick();
              await ref.read(dmsControllerProvider.notifier).refreshAll();
              await ref.read(mulikaAccountStateProvider.notifier).refresh();
              if (context.mounted) _toast(context, 'Status refreshed.');
            },
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          color: DmsColors.neonCyan,
          onRefresh: () async {
            await ref.read(dmsControllerProvider.notifier).refreshAll();
            await ref.read(mulikaAccountStateProvider.notifier).refresh();
          },
          child: ListView(
            padding: const EdgeInsets.fromLTRB(
              DmsSpacing.md,
              DmsSpacing.sm,
              DmsSpacing.md,
              DmsSpacing.lg,
            ),
            children: [
              // 0. ALWAYS-VISIBLE USER SUBSCRIPTION & ACCOUNT STATUS CARD
              _HomeSubscriptionCard(
                acc: acc,
                onTap: () {
                  HapticFeedback.mediumImpact();
                  context.push('/auth/account');
                },
              ),
              const SizedBox(height: DmsSpacing.sm),

              // Safe Demo quick test buttons when not yet subscribed
              if (!isSubscribed) ...[
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () {
                          HapticFeedback.mediumImpact();
                          context.push('/lost-mode-preview');
                        },
                        icon: const Icon(Icons.play_circle_outline_rounded,
                            size: 18, color: DmsColors.neonCyan),
                        label: const Text('Try Demo Alert Screen'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () {
                          HapticFeedback.mediumImpact();
                          context.go('/alarm');
                        },
                        icon: const Icon(Icons.volume_up_rounded,
                            size: 18, color: DmsColors.neonEmerald),
                        label: const Text('Test Alarm Sound'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: DmsSpacing.md),
              ] else
                const SizedBox(height: DmsSpacing.xs),

              // 1. BIG FLIP / ARM BUTTON (RED = ARMED, GREEN = DISARMED)
              _BigArmFlipButton(
                armed: armed || inLostMode,
                inLostMode: inLostMode,
                isSubscribed: isSubscribed,
                onTap: () {
                  if (inLostMode) {
                    HapticFeedback.mediumImpact();
                    context.push('/recovery');
                  } else {
                    _toggleArm(context, ref, armed, isSubscribed);
                  }
                },
              ),
              const SizedBox(height: DmsSpacing.md),

              // 1B. SAVED ALERT-MODE RECOVERY PHOTOS (Appears automatically once logged in)
              const RecoveryPhotosStripCard(),
              const SizedBox(height: DmsSpacing.md),

              // 2. TRANSPARENT PRIVACY & SENSORS OVERVIEW (Replaces homepage logo)
              DmsSectionCard(
                title: 'How Tracking & Sensors Work',
                accentColor: DmsColors.neonCyan,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: DmsColors.securityBlue.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: DmsColors.neonCyan.withValues(alpha: 0.35),
                        ),
                      ),
                      child: const Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(Icons.visibility_off_outlined, color: DmsColors.neonCyan, size: 20),
                          SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              'No continuous tracking. While idle, ONLY the lightweight code listener runs in the background. GPS, alarm, vibration, and location uploads activate ONLY after your secret trigger code arrives.',
                              style: TextStyle(fontSize: 12.5, height: 1.4),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Sensors activated ONLY when alarm is triggered:',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: DmsColors.slateGrey,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        _SensorChip(icon: Icons.location_on_outlined, label: 'GPS Location'),
                        _SensorChip(icon: Icons.volume_up_outlined, label: 'Max Alarm & Vibration'),
                        _SensorChip(icon: Icons.flashlight_on_rounded, label: 'Flashlight Strobe'),
                        _SensorChip(icon: Icons.camera_front_rounded, label: 'Front Camera (On Move/Use)'),
                        _SensorChip(icon: Icons.phonelink_lock_rounded, label: 'Screen & Button Lock'),
                        _SensorChip(icon: Icons.cloud_upload_outlined, label: 'Recovery Data Sync'),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: DmsSpacing.md),

              // 3. ACTIVATION CHANNELS & TEMPORARY DEACTIVATION CONTROLS
              DmsSectionCard(
                title: isSubscribed
                    ? 'Activation Channels & Controls'
                    : 'Activation Channels (Locked Until Payment)',
                accentColor: !isSubscribed
                    ? DmsColors.warningAmber
                    : (armed ? DmsColors.alertRed : DmsColors.neonEmerald),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (!isSubscribed) ...[
                      Container(
                        padding: const EdgeInsets.all(10),
                        margin: const EdgeInsets.only(bottom: 10),
                        decoration: BoxDecoration(
                          color: DmsColors.warningAmber.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: DmsColors.warningAmber.withValues(alpha: 0.4),
                          ),
                        ),
                        child: const Row(
                          children: [
                            Icon(Icons.lock_rounded,
                                size: 17, color: DmsColors.warningAmber),
                            SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'SMS, WhatsApp, and Email triggers are disabled before payment. Complete payment or activate a free trial to enable live triggers.',
                                style: TextStyle(fontSize: 12, height: 1.35),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                    // Quick Mode Selector: SMS Only vs SMS + Notifications
                    Opacity(
                      opacity: isSubscribed ? 1.0 : 0.55,
                      child: Row(
                        children: [
                          Expanded(
                            child: ChoiceChip(
                              label: const Center(child: Text('SMS Only')),
                              selected: isSubscribed && smsOnly,
                              onSelected: (_) => _updateChannels(
                                context,
                                ref,
                                isSubscribed: isSubscribed,
                                sms: true,
                                whatsapp: false,
                                email: false,
                                other: false,
                                summary:
                                    'Mode set to SMS Only — WhatsApp & Email listeners disabled.',
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: ChoiceChip(
                              label: const Center(child: Text('SMS + Notifications')),
                              selected: isSubscribed && !smsOnly,
                              onSelected: (_) => _updateChannels(
                                context,
                                ref,
                                isSubscribed: isSubscribed,
                                sms: true,
                                whatsapp: true,
                                email: true,
                                other: true,
                                summary:
                                    'Mode set to SMS + WhatsApp + Email notifications.',
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Opacity(
                      opacity: isSubscribed ? 1.0 : 0.55,
                      child: Column(
                        children: [
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            secondary: Icon(
                              isSubscribed ? Icons.sms_outlined : Icons.lock_outline_rounded,
                              color: isSubscribed ? DmsColors.neonCyan : DmsColors.warningAmber,
                            ),
                            title: const Text('SMS Trigger Listener'),
                            subtitle: Text(
                              isSubscribed
                                  ? 'Offline primary trigger via SMS text'
                                  : 'Disabled before payment',
                            ),
                            value: isSubscribed && status.smsTriggerEnabled,
                            onChanged: (v) => _updateChannels(
                              context,
                              ref,
                              isSubscribed: isSubscribed,
                              sms: v,
                              whatsapp: status.whatsappTriggerEnabled,
                              email: status.emailTriggerEnabled,
                              other: status.otherNotificationsEnabled,
                              summary: v ? 'SMS trigger enabled.' : 'SMS trigger disabled.',
                            ),
                          ),
                          const Divider(height: 1),
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            secondary: Icon(
                              isSubscribed ? Icons.chat_bubble_outline_rounded : Icons.lock_outline_rounded,
                              color: isSubscribed ? DmsColors.neonEmerald : DmsColors.warningAmber,
                            ),
                            title: const Text('WhatsApp Notifications'),
                            subtitle: Text(
                              isSubscribed
                                  ? 'Allow triggering from WhatsApp messages'
                                  : 'Disabled before payment',
                            ),
                            value: isSubscribed && status.whatsappTriggerEnabled,
                            onChanged: (v) => _updateChannels(
                              context,
                              ref,
                              isSubscribed: isSubscribed,
                              sms: status.smsTriggerEnabled,
                              whatsapp: v,
                              email: status.emailTriggerEnabled,
                              other: status.otherNotificationsEnabled,
                              summary: v
                                  ? 'WhatsApp trigger enabled.'
                                  : 'WhatsApp notifications deactivated.',
                            ),
                          ),
                          const Divider(height: 1),
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            secondary: Icon(
                              isSubscribed ? Icons.email_outlined : Icons.lock_outline_rounded,
                              color: isSubscribed ? DmsColors.securityBlue : DmsColors.warningAmber,
                            ),
                            title: const Text('Email Notifications'),
                            subtitle: Text(
                              isSubscribed
                                  ? 'Allow triggering from Gmail / Email alerts'
                                  : 'Disabled before payment',
                            ),
                            value: isSubscribed && status.emailTriggerEnabled,
                            onChanged: (v) => _updateChannels(
                              context,
                              ref,
                              isSubscribed: isSubscribed,
                              sms: status.smsTriggerEnabled,
                              whatsapp: status.whatsappTriggerEnabled,
                              email: v,
                              other: status.otherNotificationsEnabled,
                              summary: v
                                  ? 'Email trigger enabled.'
                                  : 'Email notifications deactivated.',
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Divider(height: 1),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Protection Active (Arm / Temporary Pause)'),
                      subtitle: Text(
                        !isSubscribed
                            ? 'Pay or activate trial to arm live protection'
                            : (armed
                                ? 'Active — waiting for your secret alert word'
                                : 'Temporarily deactivated'),
                      ),
                      value: isSubscribed && armed,
                      activeColor: DmsColors.alertRed,
                      onChanged: (_) => _toggleArm(context, ref, armed, isSubscribed),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: DmsSpacing.md),

              // 4. Essential Quick Actions (Clean, zero clutter)
              DmsSectionCard(
                title: 'Quick Setup & Controls',
                child: Wrap(
                  spacing: DmsSpacing.sm,
                  runSpacing: DmsSpacing.sm,
                  children: [
                    _QuickActionBtn(
                      icon: Icons.key_rounded,
                      label: 'Secret Code',
                      onTap: () => context.push('/sms'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.security_rounded,
                      label: 'Permissions',
                      onTap: () => context.push('/permissions'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.volume_up_rounded,
                      label: 'Alarm & Voice',
                      onTap: () => context.go('/alarm'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.payments_rounded,
                      label: 'Subscription',
                      onTap: () => context.push('/auth/account'),
                    ),
                    _QuickActionBtn(
                      icon: Icons.photo_camera_front_rounded,
                      label: 'Lost Photos (${acc.photos.length})',
                      onTap: () => context.push('/photos'),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Big Interactive Arm/Disarm Flip Button:
/// - RED when Armed
/// - GREEN when Disarmed
class _BigArmFlipButton extends StatelessWidget {
  const _BigArmFlipButton({
    required this.armed,
    required this.inLostMode,
    required this.isSubscribed,
    required this.onTap,
  });

  final bool armed;
  final bool inLostMode;
  final bool isSubscribed;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final primaryColor = armed ? const Color(0xFFDC2626) : const Color(0xFF16A34A);
    final accentColor = armed ? const Color(0xFFEF4444) : const Color(0xFF22C55E);
    final darkShade = armed ? const Color(0xFF7F1D1D) : const Color(0xFF14532D);

    final title = inLostMode
        ? 'ALERT MODE ACTIVE'
        : (armed ? 'ARMED' : 'DISARMED');
    final subtitle = inLostMode
        ? 'Tap to open Owner Recovery'
        : (armed
            ? 'Tap to temporarily deactivate protection'
            : (isSubscribed
                ? 'Tap to ARM Mulika Mwizi'
                : 'Subscription required to arm'));

    return AnimatedContainer(
      duration: const Duration(milliseconds: 260),
      curve: Curves.easeOutCubic,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [darkShade, primaryColor, accentColor],
        ),
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.35),
          width: 1.5,
        ),
        boxShadow: [
          BoxShadow(
            color: accentColor.withValues(alpha: 0.45),
            blurRadius: 28,
            spreadRadius: 2,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(24),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 26, horizontal: 20),
            child: Column(
              children: [
                Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.18),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.55),
                      width: 2,
                    ),
                  ),
                  child: Icon(
                    armed ? Icons.shield_rounded : Icons.power_settings_new_rounded,
                    color: Colors.white,
                    size: 40,
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  title,
                  style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                    letterSpacing: 1.6,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  subtitle,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: Colors.white.withValues(alpha: 0.92),
                  ),
                ),
                const SizedBox(height: 14),
                // Visual Flip Switch Track
                Container(
                  width: 96,
                  height: 34,
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(999),
                    color: Colors.black.withValues(alpha: 0.28),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.35)),
                  ),
                  child: AnimatedAlign(
                    duration: const Duration(milliseconds: 220),
                    alignment: armed ? Alignment.centerRight : Alignment.centerLeft,
                    child: Container(
                      width: 44,
                      height: 26,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(999),
                        color: Colors.white,
                      ),
                      child: Center(
                        child: Text(
                          armed ? 'ON' : 'OFF',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w900,
                            color: primaryColor,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SensorChip extends StatelessWidget {
  const _SensorChip({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(10),
        color: const Color(0x660F2447),
        border: Border.all(color: DmsColors.neonCyan.withValues(alpha: 0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: DmsColors.neonCyan),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

class _QuickActionBtn extends StatelessWidget {
  const _QuickActionBtn({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: (MediaQuery.sizeOf(context).width - 72) / 2,
      child: OutlinedButton.icon(
        style: OutlinedButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
        ),
        onPressed: () {
          HapticFeedback.selectionClick();
          onTap();
        },
        icon: Icon(icon, size: 17, color: DmsColors.neonCyan),
        label: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 13),
        ),
      ),
    );
  }
}

/// Always-visible Homepage Subscription & User Status Card.
class _HomeSubscriptionCard extends StatelessWidget {
  const _HomeSubscriptionCard({
    required this.acc,
    required this.onTap,
  });

  final MulikaAccountState acc;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final user = acc.user;
    final status = user?.licenseStatus ?? 'UNPAID';

    late final Color accent;
    late final IconData icon;
    late final String badgeText;
    late final String subtitle;

    if (user == null) {
      accent = DmsColors.warningAmber;
      icon = Icons.person_outline_rounded;
      badgeText = 'NOT SIGNED IN';
      subtitle = 'Tap to sign in and activate your Mulika Mwizi subscription.';
    } else if (status == 'PAID_LIFETIME') {
      accent = DmsColors.neonEmerald;
      icon = Icons.verified_user_rounded;
      badgeText = 'LIFETIME ACTIVE';
      subtitle = 'Full lifetime protection unlocked • Live SMS, flash & camera triggers ready.';
    } else if (status == 'TRIAL_ACTIVE' && user.hasActiveLicense) {
      accent = DmsColors.neonCyan;
      icon = Icons.workspace_premium_rounded;
      badgeText = 'FREE TRIAL (${user.trialDaysRemaining}d LEFT)';
      subtitle = 'Live protection unlocked during trial • Tap to upgrade or redeem coupon.';
    } else if (status == 'PENDING_PAYMENT' || status == 'TRIAL_REQUESTED') {
      accent = DmsColors.warningAmber;
      icon = Icons.hourglass_top_rounded;
      badgeText = status == 'PENDING_PAYMENT' ? 'PAYMENT PENDING' : 'TRIAL REQUESTED';
      subtitle = 'Awaiting confirmation • Tap to refresh status or redeem a coupon code.';
    } else {
      accent = DmsColors.warningAmber;
      icon = Icons.lock_outline_rounded;
      badgeText = 'DEMO MODE (UNPAID)';
      subtitle =
          'Tap to pay KES ${acc.billing.feeKes.toStringAsFixed(0)} via M-Pesa or redeem a free coupon code.';
    }

    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: DmsGlassPanel(
        borderColor: accent.withValues(alpha: 0.65),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(9),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: accent.withValues(alpha: 0.16),
              ),
              child: Icon(icon, color: accent, size: 22),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          user != null && user.fullName.trim().isNotEmpty
                              ? user.fullName
                              : 'Mulika Mwizi Subscription',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 13.5,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      DmsStatusChip(label: badgeText, color: accent),
                    ],
                  ),
                  if (user != null) ...[
                    const SizedBox(height: 2),
                    Text(
                      user.phoneNumber.isNotEmpty ? user.phoneNumber : user.email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: DmsColors.neonCyan,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                  const SizedBox(height: 3),
                  Text(
                    subtitle,
                    style: const TextStyle(fontSize: 11.5, color: DmsColors.slateGrey, height: 1.3),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 4),
            Icon(Icons.chevron_right_rounded, color: accent),
          ],
        ),
      ),
    );
  }
}
