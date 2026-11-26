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
  final _mpesaPhoneCtrl = TextEditingController();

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
    super.dispose();
  }

  Future<void> _payWithMpesa() async {
    HapticFeedback.mediumImpact();
    if (_mpesaPhoneCtrl.text.trim().length < 9) {
      _notifyPopup(context, 'Enter a valid Kenyan M-Pesa phone number.', isError: true);
      return;
    }
    setState(() => _busy = true);
    try {
      final res = await ref
          .read(mulikaAccountRepositoryProvider)
          .initiateMpesaStkPush(_mpesaPhoneCtrl.text);
      await ref.read(mulikaAccountStateProvider.notifier).refresh();
      final sent = res['stkSent'] == true;
      if (mounted) {
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: Text(sent ? 'Check Your Phone' : 'M-Pesa Payment Notice'),
            content: Text(
              sent
                  ? 'An M-Pesa payment prompt has been sent to ${_mpesaPhoneCtrl.text.trim()}. Enter your M-Pesa PIN — Mulika Mwizi will automatically confirm your payment and unlock arming.'
                  : 'Automated M-Pesa prompt is being finalized on the server. Please tap "Check Payment Status" shortly or request a free trial while we finish setup.',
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

  Future<void> _requestTrial() async {
    HapticFeedback.mediumImpact();
    setState(() => _busy = true);
    try {
      final msg = await ref.read(mulikaAccountRepositoryProvider).requestTrial();
      await ref.read(mulikaAccountStateProvider.notifier).refresh();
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
                                onPressed: _busy
                                    ? null
                                    : () async {
                                        HapticFeedback.mediumImpact();
                                        await ref
                                            .read(mulikaAccountStateProvider.notifier)
                                            .refresh();
                                        if (context.mounted) {
                                          final ok = ref
                                              .read(mulikaAccountStateProvider)
                                              .isSubscribed;
                                          _notifyPopup(
                                            context,
                                            ok
                                                ? 'Payment confirmed! Protection can now be armed.'
                                                : 'Payment still pending confirmation.',
                                            isError: !ok,
                                          );
                                        }
                                      },
                                icon: const Icon(Icons.verified_rounded, size: 18),
                                label: const Text('Verify Payment Status'),
                              ),
                              if (user.licenseStatus == 'UNPAID') ...[
                                const SizedBox(height: 10),
                                OutlinedButton.icon(
                                  onPressed: _busy ? null : _requestTrial,
                                  icon: const Icon(Icons.hourglass_top_rounded, size: 18),
                                  label: Text('Request ${billing.defaultTrialDays}-Day Free Trial'),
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
