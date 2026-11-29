import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/constants/app_branding.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../data/future_auth_repository.dart';
import '../domain/auth_models.dart';

void _notifyPopup(
  BuildContext context,
  String message, {
  bool isError = false,
}) {
  if (isError) {
    HapticFeedback.heavyImpact();
  } else {
    HapticFeedback.mediumImpact();
  }
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? DmsColors.alertRed : const Color(0xFF0F2948),
        behavior: SnackBarBehavior.floating,
      ),
    );
}

class FutureLoginScreen extends ConsumerStatefulWidget {
  const FutureLoginScreen({super.key});

  @override
  ConsumerState<FutureLoginScreen> createState() => _FutureLoginScreenState();
}

class _FutureLoginScreenState extends ConsumerState<FutureLoginScreen> {
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      final savedIdent =
          await ref.read(mulikaAccountRepositoryProvider).getLastIdentifier();
      if (mounted &&
          savedIdent != null &&
          savedIdent.isNotEmpty &&
          _identifierCtrl.text.isEmpty) {
        _identifierCtrl.text = savedIdent;
      }
    });
  }

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    HapticFeedback.mediumImpact();
    if (_identifierCtrl.text.trim().isEmpty || _passwordCtrl.text.isEmpty) {
      setState(() => _error = 'Please enter your email or phone number and password.');
      _notifyPopup(context, _error!, isError: true);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final user = await ref.read(mulikaAccountRepositoryProvider).login(
            identifier: _identifierCtrl.text,
            password: _passwordCtrl.text,
          );
      ref.read(mulikaAccountStateProvider.notifier).setSignedInUser(user);
      if (mounted) {
        _notifyPopup(context, 'Welcome back, ${user.fullName}!');
        context.go('/home');
      }
    } catch (e) {
      final msg = e.toString();
      setState(() => _error = msg);
      if (mounted) _notifyPopup(context, msg, isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DmsGlassScaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.lg),
          children: [
            const SizedBox(height: 16),
            Center(
              child: Image.asset(
                'assets/branding/splash_logo.png',
                width: 112,
                height: 112,
                fit: BoxFit.contain,
              ),
            ),
            const SizedBox(height: 12),
            const Text(
              AppBranding.appName,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 26,
                fontWeight: FontWeight.w800,
                color: DmsColors.cleanWhite,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Sign in to manage protection and subscription',
              textAlign: TextAlign.center,
              style: TextStyle(color: DmsColors.slateGrey, fontSize: 13),
            ),
            const SizedBox(height: 24),
            DmsSectionCard(
              title: 'Sign In',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: _identifierCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Email or Phone Number',
                      hintText: '+254712345678 or name@example.com',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _passwordCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Password'),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: const TextStyle(color: DmsColors.alertRed)),
                  ],
                  const SizedBox(height: 18),
                  DmsGlowButton(
                    label: _loading ? 'Signing In...' : 'Sign In',
                    icon: Icons.login_rounded,
                    onPressed: _loading ? null : _signIn,
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: () {
                      HapticFeedback.selectionClick();
                      context.push('/auth/register');
                    },
                    icon: const Icon(Icons.person_add_alt_1_rounded, size: 18),
                    label: const Text('Create New Account'),
                  ),
                  const SizedBox(height: 8),
                  TextButton.icon(
                    onPressed: () {
                      HapticFeedback.selectionClick();
                      context.push('/onboarding');
                    },
                    icon: const Icon(Icons.info_outline_rounded, size: 17),
                    label: const Text('How DMS Mulika Mwizi Works & Permissions'),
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

class FutureRegisterScreen extends ConsumerStatefulWidget {
  const FutureRegisterScreen({super.key});

  @override
  ConsumerState<FutureRegisterScreen> createState() => _FutureRegisterScreenState();
}

class _FutureRegisterScreenState extends ConsumerState<FutureRegisterScreen> {
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _trialNoteCtrl = TextEditingController();

  String _countryCode = 'KE';
  bool _requestTrial = false;
  bool _loading = false;
  String? _error;
  BillingConfig _billing = const BillingConfig();

  @override
  void initState() {
    super.initState();
    _loadConfig();
  }

  Future<void> _loadConfig() async {
    final cfg = await ref.read(mulikaAccountRepositoryProvider).fetchBillingConfig();
    if (mounted) setState(() => _billing = cfg);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _passwordCtrl.dispose();
    _trialNoteCtrl.dispose();
    super.dispose();
  }

  Future<void> _register() async {
    HapticFeedback.mediumImpact();
    if (_nameCtrl.text.trim().length < 2 ||
        _emailCtrl.text.trim().isEmpty ||
        _phoneCtrl.text.trim().length < 7 ||
        _passwordCtrl.text.length < 6) {
      const msg = 'Please fill all fields (password minimum 6 characters).';
      setState(() => _error = msg);
      _notifyPopup(context, msg, isError: true);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final user = await ref.read(mulikaAccountRepositoryProvider).register(
            fullName: _nameCtrl.text,
            email: _emailCtrl.text,
            phoneNumber: _phoneCtrl.text,
            countryCode: _countryCode,
            password: _passwordCtrl.text,
            requestTrial: _requestTrial,
            trialNote: _trialNoteCtrl.text,
          );
      ref.read(mulikaAccountStateProvider.notifier).setSignedInUser(user);
      if (mounted) {
        _notifyPopup(
          context,
          _requestTrial
              ? 'Account created & free trial requested!'
              : 'Account created! Complete payment to arm protection.',
        );
        context.go('/home');
      }
    } catch (e) {
      final msg = e.toString();
      setState(() => _error = msg);
      if (mounted) _notifyPopup(context, msg, isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final priceLabel = _countryCode == 'KE'
        ? 'KES ${_billing.feeKes.toStringAsFixed(0)} one-time payment via M-Pesa'
        : 'USD \$${_billing.feeUsd.toStringAsFixed(2)} one-time payment';

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Create Account')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'New Mulika Mwizi Account',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: DmsColors.securityBlue.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: DmsColors.neonCyan.withValues(alpha: 0.4),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          priceLabel,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            color: DmsColors.neonCyan,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Or request a ${_billing.defaultTrialDays}-day free trial for approval.',
                          style: const TextStyle(fontSize: 12, color: DmsColors.slateGrey),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _nameCtrl,
                    decoration: const InputDecoration(labelText: 'Full Name'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _phoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Phone Number',
                      hintText: '+254712345678',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(labelText: 'Email Address'),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    value: _countryCode,
                    decoration: const InputDecoration(labelText: 'Region'),
                    items: [
                      DropdownMenuItem(
                        value: 'KE',
                        child: Text('Kenya (KES ${_billing.feeKes.toStringAsFixed(0)} via M-Pesa)'),
                      ),
                      DropdownMenuItem(
                        value: 'INTL',
                        child: Text('International (USD \$${_billing.feeUsd.toStringAsFixed(2)})'),
                      ),
                    ],
                    onChanged: (v) {
                      if (v != null) setState(() => _countryCode = v);
                    },
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _passwordCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Password (min 6 characters)'),
                  ),
                  const SizedBox(height: 10),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _requestTrial,
                    onChanged: (v) {
                      HapticFeedback.selectionClick();
                      setState(() => _requestTrial = v ?? false);
                    },
                    title: Text(
                      'Request a ${_billing.defaultTrialDays}-day free trial',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                  ),
                  if (_requestTrial) ...[
                    TextField(
                      controller: _trialNoteCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Optional note',
                        hintText: 'e.g. Evaluating on my Android phone',
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    Text(_error!, style: const TextStyle(color: DmsColors.alertRed)),
                  ],
                  const SizedBox(height: 16),
                  DmsGlowButton(
                    label: _loading ? 'Creating Account...' : 'Create Account',
                    icon: Icons.person_add_alt_1_rounded,
                    onPressed: _loading ? null : _register,
                  ),
                  const SizedBox(height: 10),
                  TextButton(
                    onPressed: () {
                      HapticFeedback.selectionClick();
                      context.go('/auth/login');
                    },
                    child: const Text('Already have an account? Sign In'),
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

/// Clean Subscription & Automatic M-Pesa Payment Screen.
/// No "STK Push" jargon, no manual code submission or direct transfer forms.
class FutureAccountManagementScreen extends ConsumerStatefulWidget {
  const FutureAccountManagementScreen({super.key});

  @override
  ConsumerState<FutureAccountManagementScreen> createState() =>
      _FutureAccountManagementScreenState();
}

class _FutureAccountManagementScreenState
    extends ConsumerState<FutureAccountManagementScreen> {
  bool _busy = false;
  String? _activeCheckoutId;
  final _mpesaPhoneCtrl = TextEditingController();
  final _couponCtrl = TextEditingController();
  final _trialNoteCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      await ref.read(mulikaAccountStateProvider.notifier).refresh();
      final user = ref.read(mulikaAccountStateProvider).user;
      if (user != null && _mpesaPhoneCtrl.text.isEmpty) {
        _mpesaPhoneCtrl.text = user.phoneNumber;
      }
    });
  }

  @override
  void dispose() {
    _mpesaPhoneCtrl.dispose();
    _couponCtrl.dispose();
    _trialNoteCtrl.dispose();
    super.dispose();
  }

  Future<void> _showActivationSuccessDialog({
    required String title,
    required String message,
  }) async {
    if (!mounted) return;
    HapticFeedback.heavyImpact();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            const Icon(Icons.verified_rounded, color: DmsColors.neonEmerald),
            const SizedBox(width: 8),
            Expanded(child: Text(title)),
          ],
        ),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx);
            },
            child: const Text('Stay Here'),
          ),
          FilledButton(
            onPressed: () {
              HapticFeedback.mediumImpact();
              Navigator.pop(ctx);
              if (mounted) context.go('/home');
            },
            child: const Text('Go to Dashboard'),
          ),
        ],
      ),
    );
  }

  Future<void> _redeemCoupon() async {
    HapticFeedback.mediumImpact();
    final code = _couponCtrl.text.trim();
    if (code.length < 3) {
      _notifyPopup(context, 'Enter a valid coupon code.', isError: true);
      return;
    }
    setState(() => _busy = true);
    try {
      final msg = await ref
          .read(mulikaAccountRepositoryProvider)
          .redeemCoupon(code);
      await ref.read(mulikaAccountStateProvider.notifier).refresh();
      _couponCtrl.clear();
      await _showActivationSuccessDialog(
        title: 'Coupon Activated',
        message: msg,
      );
    } catch (e) {
      if (mounted) _notifyPopup(context, e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _waitForMpesaConfirmation({
    required String checkoutRequestId,
    required String phoneNumber,
    required num amount,
  }) async {
    if (!mounted) return;
    final repo = ref.read(mulikaAccountRepositoryProvider);

    String outcome = 'PENDING';
    String outcomeMessage =
        'Payment prompt sent to $phoneNumber. Tap "Verify Payment Status" after entering your M-Pesa PIN.';
    String? receipt;

    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogCtx) {
        return _MpesaVerificationDialog(
          phoneNumber: phoneNumber,
          amount: amount,
          onPoll: () => repo.checkMpesaPaymentStatus(checkoutRequestId),
          onFinished: (status, message, mpesaReceipt) {
            outcome = status;
            outcomeMessage = message;
            receipt = mpesaReceipt;
            if (dialogCtx.mounted) Navigator.of(dialogCtx).pop();
          },
        );
      },
    );

    await ref.read(mulikaAccountStateProvider.notifier).refresh();
    if (!mounted) return;

    if (outcome == 'COMPLETED') {
      _activeCheckoutId = null;
      final receiptText = (receipt != null && receipt!.isNotEmpty)
          ? '\n\nM-Pesa Receipt: $receipt'
          : '';
      await _showActivationSuccessDialog(
        title: 'Payment Confirmed!',
        message:
            'Your M-Pesa payment was confirmed and your Lifetime Protection license is now active.$receiptText',
      );
    } else if (outcome == 'FAILED' || outcome == 'REJECTED') {
      _activeCheckoutId = null;
      _notifyPopup(context, outcomeMessage, isError: true);
    } else {
      _notifyPopup(context, outcomeMessage);
    }
  }

  Future<void> _payWithMpesa() async {
    HapticFeedback.mediumImpact();
    final phone = _mpesaPhoneCtrl.text.trim();
    if (phone.length < 9) {
      _notifyPopup(context, 'Enter a valid Kenyan M-Pesa phone number.', isError: true);
      return;
    }
    setState(() => _busy = true);
    try {
      final res = await ref
          .read(mulikaAccountRepositoryProvider)
          .initiateMpesaStkPush(phone);
      await ref.read(mulikaAccountStateProvider.notifier).refresh();
      final sent = res['stkSent'] == true;
      final checkoutId = (res['checkoutRequestId'] ?? '').toString().trim();
      final amount = (res['amount'] as num?) ??
          ref.read(mulikaAccountStateProvider).billing.feeKes;

      if (mounted) {
        setState(() => _busy = false);
      }

      if (sent && checkoutId.isNotEmpty) {
        _activeCheckoutId = checkoutId;
        await _waitForMpesaConfirmation(
          checkoutRequestId: checkoutId,
          phoneNumber: phone,
          amount: amount,
        );
      } else if (mounted) {
        final serverMsg = (res['message'] ?? '').toString().trim();
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('M-Pesa Payment Notice'),
            content: Text(
              serverMsg.isNotEmpty
                  ? serverMsg
                  : 'M-Pesa automated payment is currently being configured by the administrator. You can redeem a coupon code or request a free trial below.',
            ),
            actions: [
              FilledButton(
                onPressed: () {
                  HapticFeedback.selectionClick();
                  Navigator.pop(ctx);
                },
                child: const Text('OK'),
              ),
            ],
          ),
        );
      }
    } catch (e) {
      if (mounted) _notifyPopup(context, e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyPaymentNow() async {
    HapticFeedback.mediumImpact();
    setState(() => _busy = true);
    try {
      if (_activeCheckoutId != null && _activeCheckoutId!.isNotEmpty) {
        final statusRes = await ref
            .read(mulikaAccountRepositoryProvider)
            .checkMpesaPaymentStatus(_activeCheckoutId!);
        await ref.read(mulikaAccountStateProvider.notifier).refresh();
        final st = (statusRes['status'] ?? 'PENDING').toString();
        final activated = statusRes['activated'] == true;
        final msg = (statusRes['message'] ?? '').toString();
        if (st == 'COMPLETED' || activated) {
          _activeCheckoutId = null;
          await _showActivationSuccessDialog(
            title: 'Payment Confirmed!',
            message: msg.isNotEmpty
                ? msg
                : 'Your M-Pesa payment is confirmed and lifetime protection is active.',
          );
          return;
        }
        if (st == 'FAILED' || st == 'REJECTED') {
          _activeCheckoutId = null;
          if (mounted) {
            _notifyPopup(
              context,
              msg.isNotEmpty ? msg : 'M-Pesa payment was cancelled or failed.',
              isError: true,
            );
          }
          return;
        }
      }

      await ref.read(mulikaAccountStateProvider.notifier).refresh();
      if (!mounted) return;
      final ok = ref.read(mulikaAccountStateProvider).isSubscribed;
      if (ok) {
        _activeCheckoutId = null;
        await _showActivationSuccessDialog(
          title: 'License Active!',
          message: 'Your subscription is active. You can now arm Mulika Mwizi protection.',
        );
      } else {
        _notifyPopup(
          context,
          'Payment still pending confirmation. Enter your M-Pesa PIN on your phone and try again.',
          isError: true,
        );
      }
    } catch (e) {
      if (mounted) _notifyPopup(context, e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestTrial() async {
    HapticFeedback.mediumImpact();
    setState(() => _busy = true);
    try {
      final msg = await ref
          .read(mulikaAccountRepositoryProvider)
          .requestTrial(note: _trialNoteCtrl.text);
      await ref.read(mulikaAccountStateProvider.notifier).refresh();
      _trialNoteCtrl.clear();
      if (mounted) {
        _notifyPopup(context, msg);
      }
    } catch (e) {
      if (mounted) _notifyPopup(context, e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Color _licenseColor(String status) {
    switch (status) {
      case 'PAID_LIFETIME':
        return DmsColors.neonEmerald;
      case 'TRIAL_ACTIVE':
        return DmsColors.neonCyan;
      case 'TRIAL_REQUESTED':
      case 'PENDING_PAYMENT':
        return DmsColors.warningAmber;
      default:
        return DmsColors.alertRed;
    }
  }

  @override
  Widget build(BuildContext context) {
    final acc = ref.watch(mulikaAccountStateProvider);
    final user = acc.user;
    final billing = acc.billing;

    if (user != null && _mpesaPhoneCtrl.text.isEmpty) {
      _mpesaPhoneCtrl.text = user.phoneNumber;
    }

    return DmsGlassScaffold(
      appBar: AppBar(
        title: const Text('Subscription & Payment'),
        actions: [
          IconButton(
            tooltip: 'Check Payment Status',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () async {
              HapticFeedback.selectionClick();
              await ref.read(mulikaAccountStateProvider.notifier).refresh();
              if (context.mounted) {
                _notifyPopup(context, 'Subscription status refreshed.');
              }
            },
          ),
        ],
      ),
      body: SafeArea(
        child: acc.loading
            ? const Center(child: CircularProgressIndicator())
            : user == null
                ? ListView(
                    padding: const EdgeInsets.all(DmsSpacing.md),
                    children: [
                      DmsSectionCard(
                        title: 'Sign In Required',
                        accentColor: DmsColors.neonCyan,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            const Text('Sign in or create an account to activate your one-time license.'),
                            const SizedBox(height: 16),
                            DmsGlowButton(
                              label: 'Sign In',
                              icon: Icons.login_rounded,
                              onPressed: () => context.go('/auth/login'),
                            ),
                            const SizedBox(height: 10),
                            OutlinedButton(
                              onPressed: () => context.push('/auth/register'),
                              child: const Text('Create Account'),
                            ),
                          ],
                        ),
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(DmsSpacing.md),
                    children: [
                      DmsSectionCard(
                        title: user.fullName,
                        accentColor: _licenseColor(user.licenseStatus),
                        trailing: DmsStatusChip(
                          label: user.licenseStatus.replaceAll('_', ' '),
                          color: _licenseColor(user.licenseStatus),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${user.email} • ${user.phoneNumber}'),
                            const SizedBox(height: 6),
                            if (user.hasActiveLicense)
                              Text(
                                user.licenseStatus == 'PAID_LIFETIME'
                                    ? 'Lifetime protection unlocked. You can arm and disarm Mulika Mwizi anytime.'
                                    : 'Free trial active (${user.trialDaysRemaining} days remaining). You can arm Mulika Mwizi now.',
                                style: const TextStyle(
                                  color: DmsColors.neonEmerald,
                                  fontWeight: FontWeight.w600,
                                ),
                              )
                            else
                              const Text(
                                'Payment or approved trial is required before you can arm Mulika Mwizi.',
                                style: TextStyle(
                                  color: DmsColors.warningAmber,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: DmsSpacing.md),
                      if (!user.hasActiveLicense || user.licenseStatus == 'TRIAL_ACTIVE') ...[
                        DmsSectionCard(
                          title: 'Activate One-Time License',
                          accentColor: DmsColors.neonEmerald,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Kenya: KES ${billing.feeKes.toStringAsFixed(0)} one-time   •   International: USD \$${billing.feeUsd.toStringAsFixed(2)} one-time',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  color: DmsColors.neonEmerald,
                                ),
                              ),
                              const SizedBox(height: 8),
                              const Text(
                                'Enter your M-Pesa phone number and tap Pay Now. You will receive an automatic M-Pesa prompt on your phone, and your license activates automatically once confirmed.',
                                style: TextStyle(fontSize: 13, color: DmsColors.slateGrey),
                              ),
                              const SizedBox(height: 14),
                              TextField(
                                controller: _mpesaPhoneCtrl,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'M-Pesa Phone Number',
                                  hintText: '0712345678',
                                ),
                              ),
                              const SizedBox(height: 14),
                              DmsGlowButton(
                                label: _busy
                                    ? 'Sending M-Pesa Prompt...'
                                    : 'Pay KES ${billing.feeKes.toStringAsFixed(0)} with M-Pesa',
                                icon: Icons.payments_rounded,
                                colors: const [
                                  Color(0xFF15803D),
                                  Color(0xFF16A34A),
                                  Color(0xFF22C55E),
                                ],
                                onPressed: _busy ? null : _payWithMpesa,
                              ),
                              const SizedBox(height: 12),
                              OutlinedButton.icon(
                                onPressed: _busy ? null : _verifyPaymentNow,
                                icon: const Icon(Icons.verified_rounded, size: 18),
                                label: const Text('Verify Payment Status'),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: DmsSpacing.md),
                        DmsSectionCard(
                          title: 'Have a Free Access Coupon?',
                          accentColor: DmsColors.neonCyan,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              const Text(
                                'Enter a coupon code to unlock free lifetime protection or bonus trial days immediately.',
                                style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                              ),
                              const SizedBox(height: 12),
                              TextField(
                                controller: _couponCtrl,
                                textCapitalization: TextCapitalization.characters,
                                decoration: const InputDecoration(
                                  labelText: 'Coupon Code',
                                  hintText: 'e.g. MULIKA-VIP-2026',
                                  prefixIcon: Icon(Icons.confirmation_number_outlined),
                                ),
                              ),
                              const SizedBox(height: 12),
                              DmsGlowButton(
                                label: _busy ? 'Verifying Coupon...' : 'Redeem Coupon Code',
                                icon: Icons.redeem_rounded,
                                onPressed: _busy ? null : _redeemCoupon,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: DmsSpacing.md),
                        DmsSectionCard(
                          title: 'Free Trial Period',
                          accentColor: user.licenseStatus == 'TRIAL_ACTIVE'
                              ? DmsColors.neonCyan
                              : DmsColors.warningAmber,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (user.licenseStatus == 'TRIAL_ACTIVE') ...[
                                Text(
                                  'Your free trial is active with ${user.trialDaysRemaining} day${user.trialDaysRemaining == 1 ? '' : 's'} remaining. You can upgrade to lifetime protection anytime using M-Pesa or a coupon code above.',
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: DmsColors.neonCyan,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ] else if (user.licenseStatus == 'TRIAL_REQUESTED') ...[
                                const Text(
                                  'Your free trial request has been submitted and is waiting for administrator approval. Tap below to check if your trial has been activated.',
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    color: DmsColors.warningAmber,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                OutlinedButton.icon(
                                  onPressed: _busy ? null : _verifyPaymentNow,
                                  icon: const Icon(Icons.refresh_rounded, size: 18),
                                  label: const Text('Check Trial Approval Status'),
                                ),
                              ] else ...[
                                Text(
                                  'Try DMS Mulika Mwizi free for ${billing.defaultTrialDays} days before purchasing a lifetime license.',
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: DmsColors.slateGrey,
                                  ),
                                ),
                                const SizedBox(height: 10),
                                TextField(
                                  controller: _trialNoteCtrl,
                                  decoration: const InputDecoration(
                                    labelText: 'Optional Note (e.g. Personal phone / Evaluation)',
                                    prefixIcon: Icon(Icons.notes_rounded),
                                  ),
                                ),
                                const SizedBox(height: 12),
                                OutlinedButton.icon(
                                  onPressed: _busy ? null : _requestTrial,
                                  icon: const Icon(Icons.hourglass_top_rounded, size: 18),
                                  label: Text(
                                    'Request ${billing.defaultTrialDays}-Day Free Trial',
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: DmsSpacing.md),
                      ],
                      OutlinedButton.icon(
                        onPressed: () async {
                          HapticFeedback.mediumImpact();
                          await ref.read(mulikaAccountStateProvider.notifier).signOut();
                          if (context.mounted) {
                            _notifyPopup(context, 'Signed out.');
                            context.go('/auth/login');
                          }
                        },
                        icon: const Icon(Icons.logout_rounded),
                        label: const Text('Sign Out'),
                      ),
                    ],
                  ),
      ),
    );
  }
}

class _MpesaVerificationDialog extends StatefulWidget {
  const _MpesaVerificationDialog({
    required this.phoneNumber,
    required this.amount,
    required this.onPoll,
    required this.onFinished,
  });

  final String phoneNumber;
  final num amount;
  final Future<Map<String, dynamic>> Function() onPoll;
  final void Function(String status, String message, String? receipt) onFinished;

  @override
  State<_MpesaVerificationDialog> createState() => _MpesaVerificationDialogState();
}

class _MpesaVerificationDialogState extends State<_MpesaVerificationDialog> {
  static const int _maxAttempts = 15;
  Timer? _timer;
  int _attempt = 0;
  bool _checking = false;
  bool _completed = false;
  String _statusText = 'Waiting for you to enter your M-Pesa PIN on your phone...';

  @override
  void initState() {
    super.initState();
    // Give the user 5 seconds to enter PIN before first poll, then poll every 4s.
    _timer = Timer(const Duration(seconds: 5), () {
      _runCheck();
      _timer = Timer.periodic(const Duration(seconds: 4), (_) => _runCheck());
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _runCheck() async {
    if (_checking || _completed || !mounted) return;
    _checking = true;
    _attempt += 1;
    if (mounted) {
      setState(() {
        _statusText = 'Checking M-Pesa confirmation ($_attempt/$_maxAttempts)...';
      });
    }
    try {
      final res = await widget.onPoll();
      if (!mounted || _completed) return;
      final status = (res['status'] ?? 'PENDING').toString().toUpperCase();
      final activated = res['activated'] == true;
      final message = (res['message'] ?? '').toString();
      final receipt = res['receipt']?.toString();

      if (status == 'COMPLETED' || activated) {
        _completed = true;
        _timer?.cancel();
        widget.onFinished(
          'COMPLETED',
          message.isNotEmpty ? message : 'Payment confirmed!',
          receipt,
        );
        return;
      }
      if (status == 'FAILED' || status == 'REJECTED') {
        _completed = true;
        _timer?.cancel();
        widget.onFinished(
          status,
          message.isNotEmpty ? message : 'M-Pesa payment was cancelled or failed.',
          null,
        );
        return;
      }

      if (_attempt >= _maxAttempts) {
        _completed = true;
        _timer?.cancel();
        widget.onFinished(
          'PENDING',
          'Still waiting for M-Pesa confirmation. After entering your PIN, tap "Verify Payment Status".',
          null,
        );
        return;
      }

      if (mounted) {
        setState(() {
          _statusText = message.isNotEmpty
              ? message
              : 'Waiting for you to enter your M-Pesa PIN...';
        });
      }
    } catch (_) {
      if (mounted && !_completed) {
        setState(() {
          _statusText = 'Waiting for M-Pesa confirmation...';
        });
      }
    } finally {
      _checking = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Row(
        children: [
          Icon(Icons.phone_android_rounded, color: DmsColors.neonEmerald),
          SizedBox(width: 8),
          Expanded(child: Text('Check Your Phone')),
        ],
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'An M-Pesa payment prompt for KES ${widget.amount.toStringAsFixed(0)} has been sent to ${widget.phoneNumber}.',
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          const Text(
            'Enter your M-Pesa PIN to confirm. Your lifetime protection activates automatically the moment Safaricom confirms.',
            style: TextStyle(fontSize: 13),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              const SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2.5,
                  color: DmsColors.neonEmerald,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  _statusText,
                  style: const TextStyle(fontSize: 12.5, color: DmsColors.neonCyan),
                ),
              ),
            ],
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () {
            HapticFeedback.selectionClick();
            _completed = true;
            _timer?.cancel();
            widget.onFinished(
              'PENDING',
              'You can tap "Verify Payment Status" once you finish entering your M-Pesa PIN.',
              null,
            );
          },
          child: const Text('Close'),
        ),
        FilledButton(
          onPressed: _checking
              ? null
              : () {
                  HapticFeedback.mediumImpact();
                  _runCheck();
                },
          child: const Text('Check Now'),
        ),
      ],
    );
  }
}
