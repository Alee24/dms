import 'dart:convert';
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

@immutable
class UserRecoveryPhoto {
  const UserRecoveryPhoto({
    required this.id,
    required this.clientPhotoId,
    required this.deviceId,
    required this.appDeviceId,
    required this.deviceLabel,
    this.incidentId,
    this.incidentCode,
    this.incidentStatus,
    required this.triggerReason,
    required this.mimeType,
    required this.imageBase64,
    required this.byteSize,
    this.batteryPercent,
    required this.recordedAt,
    required this.uploadedAt,
  });

  final String id;
  final String clientPhotoId;
  final String deviceId;
  final String appDeviceId;
  final String deviceLabel;
  final String? incidentId;
  final String? incidentCode;
  final String? incidentStatus;
  final String triggerReason;
  final String mimeType;
  final String imageBase64;
  final int byteSize;
  final int? batteryPercent;
  final String recordedAt;
  final String uploadedAt;

  Uint8List? decodeBytes() {
    if (imageBase64.isEmpty) return null;
    try {
      final raw = imageBase64.contains(',')
          ? imageBase64.split(',').last
          : imageBase64;
      return base64Decode(raw.trim());
    } catch (_) {
      return null;
    }
  }

  String get readableReason {
    switch (triggerReason) {
      case 'ALERT_ACTIVATED':
        return 'Alert Triggered';
      case 'MOVEMENT_DETECTED':
        return 'Movement Detected';
      case 'SCREEN_INTERACTION':
        return 'Screen Woken';
      case 'PERIODIC_ALERT':
        return 'Periodic Capture';
      default:
        return triggerReason.replaceAll('_', ' ');
    }
  }

  factory UserRecoveryPhoto.fromJson(Map<String, dynamic> j) {
    return UserRecoveryPhoto(
      id: (j['id'] ?? '').toString(),
      clientPhotoId: (j['clientPhotoId'] ?? '').toString(),
      deviceId: (j['deviceId'] ?? '').toString(),
      appDeviceId: (j['appDeviceId'] ?? '').toString(),
      deviceLabel: (j['deviceLabel'] ?? j['appDeviceId'] ?? 'Protected Phone').toString(),
      incidentId: j['incidentId']?.toString(),
      incidentCode: j['incidentCode']?.toString(),
      incidentStatus: j['incidentStatus']?.toString(),
      triggerReason: (j['triggerReason'] ?? 'ALERT_ACTIVATED').toString(),
      mimeType: (j['mimeType'] ?? 'image/jpeg').toString(),
      imageBase64: (j['imageBase64'] ?? '').toString(),
      byteSize: (j['byteSize'] as num?)?.toInt() ?? 0,
      batteryPercent: (j['batteryPercent'] as num?)?.toInt(),
      recordedAt: (j['recordedAt'] ?? '').toString(),
      uploadedAt: (j['uploadedAt'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'clientPhotoId': clientPhotoId,
        'deviceId': deviceId,
        'appDeviceId': appDeviceId,
        'deviceLabel': deviceLabel,
        'incidentId': incidentId,
        'incidentCode': incidentCode,
        'incidentStatus': incidentStatus,
        'triggerReason': triggerReason,
        'mimeType': mimeType,
        'imageBase64': imageBase64,
        'byteSize': byteSize,
        'batteryPercent': batteryPercent,
        'recordedAt': recordedAt,
        'uploadedAt': uploadedAt,
      };
}
