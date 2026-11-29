import 'package:flutter/foundation.dart';

@immutable
class MulikaUser {
  const MulikaUser({
    required this.id,
    required this.fullName,
    required this.email,
    required this.phoneNumber,
    required this.countryCode,
    required this.role,
    required this.licenseStatus,
    required this.hasActiveLicense,
    required this.trialDaysRemaining,
    this.trialExpiresAt,
    this.paidAt,
  });

  final String id;
  final String fullName;
  final String email;
  final String phoneNumber;
  final String countryCode;
  final String role;
  final String licenseStatus;
  final bool hasActiveLicense;
  final int trialDaysRemaining;
  final String? trialExpiresAt;
  final String? paidAt;

  factory MulikaUser.fromJson(Map<String, dynamic> j) {
    return MulikaUser(
      id: (j['id'] ?? '').toString(),
      fullName: (j['fullName'] ?? '').toString(),
      email: (j['email'] ?? '').toString(),
      phoneNumber: (j['phoneNumber'] ?? '').toString(),
      countryCode: (j['countryCode'] ?? 'KE').toString(),
      role: (j['role'] ?? 'USER').toString(),
      licenseStatus: (j['licenseStatus'] ?? 'UNPAID').toString(),
      hasActiveLicense: j['hasActiveLicense'] == true,
      trialDaysRemaining: (j['trialDaysRemaining'] as num?)?.toInt() ?? 0,
      trialExpiresAt: j['trialExpiresAt']?.toString(),
      paidAt: j['paidAt']?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'fullName': fullName,
        'email': email,
        'phoneNumber': phoneNumber,
        'countryCode': countryCode,
        'role': role,
        'licenseStatus': licenseStatus,
        'hasActiveLicense': hasActiveLicense,
        'trialDaysRemaining': trialDaysRemaining,
        'trialExpiresAt': trialExpiresAt,
        'paidAt': paidAt,
      };
}

@immutable
class BillingConfig {
  const BillingConfig({
    this.feeKes = 100,
    this.feeUsd = 1,
    this.defaultTrialDays = 30,
    this.mpesaStkConfigured = false,
    this.mpesaPaybill = '',
    this.mpesaAccountName = 'MULIKA MWIZI',
    this.mpesaInstructions =
        'Pay via M-Pesa STK Push or send the one-time fee to the Paybill/Till shown and enter your M-Pesa confirmation code.',
    this.bankTransferInstructions =
        'International / Direct Transfer (\$1 USD or KES 100): Submit your direct money transfer reference below for admin verification.',
    this.usdPaymentLink = '',
  });

  final double feeKes;
  final double feeUsd;
  final int defaultTrialDays;
  final bool mpesaStkConfigured;
  final String mpesaPaybill;
  final String mpesaAccountName;
  final String mpesaInstructions;
  final String bankTransferInstructions;
  final String usdPaymentLink;

  factory BillingConfig.fromJson(Map<String, dynamic> j) {
    return BillingConfig(
      feeKes: (j['feeKes'] as num?)?.toDouble() ?? 100,
      feeUsd: (j['feeUsd'] as num?)?.toDouble() ?? 1,
      defaultTrialDays: (j['defaultTrialDays'] as num?)?.toInt() ?? 30,
      mpesaStkConfigured: j['mpesaStkConfigured'] == true,
      mpesaPaybill: (j['mpesaPaybill'] ?? '').toString(),
      mpesaAccountName: (j['mpesaAccountName'] ?? 'MULIKA MWIZI').toString(),
      mpesaInstructions: (j['mpesaInstructions'] ?? '').toString(),
      bankTransferInstructions: (j['bankTransferInstructions'] ?? '').toString(),
      usdPaymentLink: (j['usdPaymentLink'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'feeKes': feeKes,
        'feeUsd': feeUsd,
        'defaultTrialDays': defaultTrialDays,
        'mpesaStkConfigured': mpesaStkConfigured,
        'mpesaPaybill': mpesaPaybill,
        'mpesaAccountName': mpesaAccountName,
        'mpesaInstructions': mpesaInstructions,
        'bankTransferInstructions': bankTransferInstructions,
        'usdPaymentLink': usdPaymentLink,
      };
}

@immutable
class UserPaymentRecord {
  const UserPaymentRecord({
    required this.id,
    required this.amount,
    required this.currency,
    required this.method,
    required this.status,
    this.transactionRef,
    required this.createdAt,
  });

  final String id;
  final double amount;
  final String currency;
  final String method;
  final String status;
  final String? transactionRef;
  final String createdAt;

  factory UserPaymentRecord.fromJson(Map<String, dynamic> j) {
    return UserPaymentRecord(
      id: (j['id'] ?? '').toString(),
      amount: (j['amount'] as num?)?.toDouble() ?? 0,
      currency: (j['currency'] ?? 'KES').toString(),
      method: (j['method'] ?? '').toString(),
      status: (j['status'] ?? 'PENDING').toString(),
      transactionRef: j['transactionRef']?.toString(),
      createdAt: (j['createdAt'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'amount': amount,
        'currency': currency,
        'method': method,
        'status': status,
        'transactionRef': transactionRef,
        'createdAt': createdAt,
      };
}
