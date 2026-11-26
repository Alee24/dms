import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../data/future_auth_repository.dart';
import '../domain/auth_models.dart';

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
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(mulikaAccountRepositoryProvider).login(
            identifier: _identifierCtrl.text,
            password: _passwordCtrl.text,
          );
      if (mounted) {
        context.go('/auth/account');
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Sign In — Mulika Mwizi')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Account Sign In',
              accentColor: DmsColors.neonCyan,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Sign in to mulika.kkdes.co.ke to manage your one-time license, trial status, and linked devices. Offline SMS protection always continues working without internet.',
                    style: TextStyle(color: DmsColors.slateGrey, fontSize: 13),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: _identifierCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Email or Phone Number',
                      hintText: 'e.g. +254712345678 or name@example.com',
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
                  OutlinedButton(
                    onPressed: () => context.pushReplacement('/auth/register'),
                    child: const Text('New User? Create Account / Request Trial'),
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
    if (_nameCtrl.text.trim().length < 2 ||
        _emailCtrl.text.trim().isEmpty ||
        _phoneCtrl.text.trim().length < 7 ||
        _passwordCtrl.text.length < 6) {
      setState(() => _error = 'Please fill all fields (password min 6 characters).');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(mulikaAccountRepositoryProvider).register(
            fullName: _nameCtrl.text,
            email: _emailCtrl.text,
            phoneNumber: _phoneCtrl.text,
            countryCode: _countryCode,
            password: _passwordCtrl.text,
            requestTrial: _requestTrial,
            trialNote: _trialNoteCtrl.text,
          );
      if (mounted) {
        context.go('/auth/account');
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final priceLabel = _countryCode == 'KE'
        ? 'KES ${_billing.feeKes.toStringAsFixed(0)} one-time fee (M-Pesa / Transfer)'
        : 'USD \$${_billing.feeUsd.toStringAsFixed(2)} one-time fee (International Transfer)';

    return DmsGlassScaffold(
      appBar: AppBar(title: const Text('Create Account — Mulika Mwizi')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(DmsSpacing.md),
          children: [
            DmsSectionCard(
              title: 'Enroll & Activate Protection',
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
                        color: DmsColors.neonCyan.withValues(alpha: 0.45),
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
                          'Or request a ${_billing.defaultTrialDays}-day free trial for administrator approval.',
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: DmsColors.slateGrey,
                          ),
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
                    decoration: const InputDecoration(labelText: 'Region / Country'),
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
                    decoration: const InputDecoration(
                      labelText: 'Password (min 6 characters)',
                    ),
                  ),
                  const SizedBox(height: 10),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _requestTrial,
                    onChanged: (v) => setState(() => _requestTrial = v ?? false),
                    title: Text(
                      'Request a ${_billing.defaultTrialDays}-day free trial',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: const Text(
                      'Admin will review & activate your trial from mulika.kkdes.co.ke.',
                    ),
                  ),
                  if (_requestTrial) ...[
                    TextField(
                      controller: _trialNoteCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Optional note for Admin',
                        hintText: 'e.g. Testing on my Samsung phone',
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
                    label: _loading ? 'Creating Account...' : 'Create Account & Continue',
                    icon: Icons.person_add_alt_1_rounded,
                    onPressed: _loading ? null : _register,
                  ),
                  const SizedBox(height: 10),
                  TextButton(
                    onPressed: () => context.pushReplacement('/auth/login'),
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

class FutureAccountManagementScreen extends ConsumerStatefulWidget {
  const FutureAccountManagementScreen({super.key});

  @override
  ConsumerState<FutureAccountManagementScreen> createState() =>
      _FutureAccountManagementScreenState();
}

class _FutureAccountManagementScreenState
    extends ConsumerState<FutureAccountManagementScreen> {
  MulikaUser? _user;
  BillingConfig _billing = const BillingConfig();
  List<UserPaymentRecord> _payments = const [];
  int _totalAlerts = 0;
  bool _loading = true;
  bool _busy = false;
  String? _statusMsg;

  final _mpesaPhoneCtrl = TextEditingController();
  final _refCodeCtrl = TextEditingController();
  String _manualMethod = 'MPESA_MANUAL';

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  @override
  void dispose() {
    _mpesaPhoneCtrl.dispose();
    _refCodeCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    final repo = ref.read(mulikaAccountRepositoryProvider);
    final cached = await repo.getCachedUser();
    final cfg = await repo.fetchBillingConfig();
    if (mounted) {
      setState(() {
        _user = cached;
        _billing = cfg;
        if (cached != null && _mpesaPhoneCtrl.text.isEmpty) {
          _mpesaPhoneCtrl.text = cached.phoneNumber;
        }
      });
    }
    try {
      final (freshUser, payments, alerts) = await repo.refreshProfile();
      if (mounted) {
        setState(() {
          _user = freshUser;
          _payments = payments;
          _totalAlerts = alerts;
          if (_mpesaPhoneCtrl.text.isEmpty) {
            _mpesaPhoneCtrl.text = freshUser.phoneNumber;
          }
        });
      }
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _requestTrial() async {
    setState(() {
      _busy = true;
      _statusMsg = null;
    });
    try {
      final msg = await ref.read(mulikaAccountRepositoryProvider).requestTrial();
      setState(() => _statusMsg = msg);
      await _loadAll();
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendMpesaStk() async {
    if (_mpesaPhoneCtrl.text.trim().length < 9) {
      setState(() => _statusMsg = 'Enter a valid Kenyan M-Pesa phone number.');
      return;
    }
    setState(() {
      _busy = true;
      _statusMsg = null;
    });
    try {
      final res = await ref
          .read(mulikaAccountRepositoryProvider)
          .initiateMpesaStkPush(_mpesaPhoneCtrl.text);
      setState(() => _statusMsg = (res['message'] ?? 'M-Pesa request sent.').toString());
      await _loadAll();
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitReference() async {
    if (_refCodeCtrl.text.trim().length < 4) {
      setState(() => _statusMsg = 'Enter your M-Pesa confirmation code or transfer reference.');
      return;
    }
    setState(() {
      _busy = true;
      _statusMsg = null;
    });
    try {
      final isUsd = _manualMethod == 'DIRECT_TRANSFER' && _user?.countryCode != 'KE';
      final msg = await ref.read(mulikaAccountRepositoryProvider).submitManualPayment(
            method: _manualMethod,
            currency: isUsd ? 'USD' : 'KES',
            transactionRef: _refCodeCtrl.text,
            payerPhone: _mpesaPhoneCtrl.text,
          );
      _refCodeCtrl.clear();
      setState(() => _statusMsg = msg);
      await _loadAll();
    } catch (e) {
      setState(() => _statusMsg = e.toString());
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
    return DmsGlassScaffold(
      appBar: AppBar(
        title: const Text('Account, Trial & License'),
        actions: [
          IconButton(
            tooltip: 'Refresh License Status',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: _loadAll,
          ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _user == null
                ? ListView(
                    padding: const EdgeInsets.all(DmsSpacing.md),
                    children: [
                      DmsSectionCard(
                        title: 'Mulika Mwizi Account & One-Time License',
                        accentColor: DmsColors.neonCyan,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(
                              'One-time license: KES ${_billing.feeKes.toStringAsFixed(0)} (Kenya via M-Pesa) or USD \$${_billing.feeUsd.toStringAsFixed(2)} (International).\nYou can also request a ${_billing.defaultTrialDays}-day free trial for administrator approval.',
                            ),
                            const SizedBox(height: 16),
                            DmsGlowButton(
                              label: 'Create Account / Request Trial',
                              icon: Icons.person_add_rounded,
                              onPressed: () => context.push('/auth/register'),
                            ),
                            const SizedBox(height: 10),
                            OutlinedButton.icon(
                              onPressed: () => context.push('/auth/login'),
                              icon: const Icon(Icons.login_rounded),
                              label: const Text('Sign In to Existing Account'),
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
                        title: _user!.fullName,
                        accentColor: _licenseColor(_user!.licenseStatus),
                        trailing: DmsStatusChip(
                          label: _user!.licenseStatus.replaceAll('_', ' '),
                          color: _licenseColor(_user!.licenseStatus),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${_user!.email} • ${_user!.phoneNumber}'),
                            const SizedBox(height: 4),
                            Text(
                              'Country: ${_user!.countryCode} • Alerts recorded: $_totalAlerts',
                              style: const TextStyle(color: DmsColors.slateGrey, fontSize: 12.5),
                            ),
                            if (_user!.licenseStatus == 'TRIAL_ACTIVE') ...[
                              const SizedBox(height: 8),
                              Text(
                                'Free trial active — ${_user!.trialDaysRemaining} day(s) remaining (expires ${_user!.trialExpiresAt?.substring(0, 10) ?? ''}).',
                                style: const TextStyle(
                                  color: DmsColors.neonCyan,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                            if (_statusMsg != null) ...[
                              const SizedBox(height: 10),
                              Container(
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(
                                  color: DmsColors.securityBlue.withValues(alpha: 0.2),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Text(_statusMsg!),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: DmsSpacing.md),
                      if (!_user!.hasActiveLicense || _user!.licenseStatus == 'TRIAL_ACTIVE') ...[
                        DmsSectionCard(
                          title: 'Pay One-Time License Fee',
                          accentColor: DmsColors.neonEmerald,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Kenya: KES ${_billing.feeKes.toStringAsFixed(0)} (M-Pesa)  •  International: USD \$${_billing.feeUsd.toStringAsFixed(2)}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  color: DmsColors.neonEmerald,
                                ),
                              ),
                              const SizedBox(height: 8),
                              if (_billing.mpesaPaybill.isNotEmpty)
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        'M-Pesa Paybill/Till: ${_billing.mpesaPaybill} (${_billing.mpesaAccountName})',
                                        style: const TextStyle(fontWeight: FontWeight.w600),
                                      ),
                                    ),
                                    IconButton(
                                      icon: const Icon(Icons.copy, size: 18),
                                      onPressed: () {
                                        Clipboard.setData(
                                          ClipboardData(text: _billing.mpesaPaybill),
                                        );
                                        ScaffoldMessenger.of(context).showSnackBar(
                                          const SnackBar(content: Text('Copied Paybill/Till')),
                                        );
                                      },
                                    ),
                                  ],
                                ),
                              Text(
                                _billing.mpesaInstructions,
                                style: const TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                              ),
                              const SizedBox(height: 12),
                              TextField(
                                controller: _mpesaPhoneCtrl,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'M-Pesa Phone Number (Kenya)',
                                  hintText: '0712345678',
                                ),
                              ),
                              const SizedBox(height: 10),
                              DmsGlowButton(
                                label: _busy
                                    ? 'Processing...'
                                    : 'Pay KES ${_billing.feeKes.toStringAsFixed(0)} via M-Pesa STK Push',
                                icon: Icons.phone_android_rounded,
                                onPressed: _busy ? null : _sendMpesaStk,
                              ),
                              const Divider(height: 28),
                              const Text(
                                'Submit M-Pesa Code or Direct Money Transfer Reference',
                                style: TextStyle(fontWeight: FontWeight.w700),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                _billing.bankTransferInstructions,
                                style: const TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
                              ),
                              const SizedBox(height: 10),
                              DropdownButtonFormField<String>(
                                value: _manualMethod,
                                decoration: const InputDecoration(labelText: 'Payment Channel'),
                                items: [
                                  DropdownMenuItem(
                                    value: 'MPESA_MANUAL',
                                    child: Text('M-Pesa Confirmation Code (KES ${_billing.feeKes.toStringAsFixed(0)})'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'DIRECT_TRANSFER',
                                    child: Text(
                                      'Direct Money Transfer (${_user!.countryCode == 'KE' ? 'KES ${_billing.feeKes.toStringAsFixed(0)}' : 'USD \$${_billing.feeUsd.toStringAsFixed(2)}'})',
                                    ),
                                  ),
                                ],
                                onChanged: (v) {
                                  if (v != null) setState(() => _manualMethod = v);
                                },
                              ),
                              const SizedBox(height: 10),
                              TextField(
                                controller: _refCodeCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Transaction / M-Pesa Reference Code',
                                  hintText: 'e.g. SLK7H89P2Q or Transfer Ref',
                                ),
                              ),
                              const SizedBox(height: 10),
                              FilledButton.icon(
                                onPressed: _busy ? null : _submitReference,
                                icon: const Icon(Icons.verified_rounded),
                                label: const Text('Submit Payment for Verification'),
                              ),
                              if (_user!.licenseStatus == 'UNPAID') ...[
                                const SizedBox(height: 12),
                                OutlinedButton.icon(
                                  onPressed: _busy ? null : _requestTrial,
                                  icon: const Icon(Icons.hourglass_top_rounded),
                                  label: Text(
                                    'Request ${_billing.defaultTrialDays}-Day Free Trial',
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: DmsSpacing.md),
                      ],
                      if (_payments.isNotEmpty) ...[
                        DmsSectionCard(
                          title: 'Payment History',
                          child: Column(
                            children: _payments
                                .map(
                                  (p) => ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    title: Text('${p.currency} ${p.amount} • ${p.method}'),
                                    subtitle: Text(
                                      'Ref: ${p.transactionRef ?? 'Pending'} • ${p.createdAt.substring(0, 10)}',
                                    ),
                                    trailing: DmsStatusChip(
                                      label: p.status,
                                      color: p.status == 'COMPLETED'
                                          ? DmsColors.neonEmerald
                                          : DmsColors.warningAmber,
                                    ),
                                  ),
                                )
                                .toList(),
                          ),
                        ),
                        const SizedBox(height: DmsSpacing.md),
                      ],
                      OutlinedButton.icon(
                        onPressed: () async {
                          await ref.read(mulikaAccountRepositoryProvider).logout();
                          await _loadAll();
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
