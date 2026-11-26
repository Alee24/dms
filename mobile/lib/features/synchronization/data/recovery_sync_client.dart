import 'package:dio/dio.dart';
import '../../../core/constants/app_branding.dart';
import '../../../core/errors/app_error.dart';

class EnrollmentResult {
  const EnrollmentResult({
    required this.appDeviceId,
    required this.keyId,
    required this.deviceSecret,
    required this.recoveryPortalCredential,
  });

  final String appDeviceId;
  final String keyId;
  final String deviceSecret;
  final String recoveryPortalCredential;
}

/// HTTPS synchronization client for optional recovery portal enrollment and one-way sync.
/// Never accepts or executes remote device-control commands.
class RecoverySyncClient {
  RecoverySyncClient()
      : _dio = Dio(
          BaseOptions(
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(seconds: 20),
            headers: const {'Content-Type': 'application/json'},
          ),
        );

  final Dio _dio;

  void _requireHttps(String baseUrl) {
    if (!baseUrl.trim().toLowerCase().startsWith('https://')) {
      throw const AppError(
        code: 'TLS_REQUIRED',
        message: 'Recovery server URL must use HTTPS (TLS encryption).',
      );
    }
  }

  Future<bool> checkHealth(String serverBaseUrl) async {
    _requireHttps(serverBaseUrl);
    final url = '${serverBaseUrl.replaceAll(RegExp(r'/$'), '')}/api/v1/health';
    try {
      final res = await _dio.get<Map<String, dynamic>>(url);
      return res.statusCode == 200 && res.data?['status'] == 'ok';
    } catch (_) {
      return false;
    }
  }

  Future<EnrollmentResult> enrollDevice({
    required String serverBaseUrl,
    required String appDeviceId,
    String? nickname,
    String? manufacturer,
    String? model,
    String? androidVersion,
  }) async {
    _requireHttps(serverBaseUrl);
    final url =
        '${serverBaseUrl.replaceAll(RegExp(r'/$'), '')}/api/v1/devices/enroll';
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        url,
        data: {
          'appDeviceId': appDeviceId,
          if (nickname != null && nickname.isNotEmpty) 'nickname': nickname,
          if (manufacturer != null) 'manufacturer': manufacturer,
          if (model != null) 'model': model,
          if (androidVersion != null) 'androidVersion': androidVersion,
          'appVersion': AppBranding.appVersion,
          'consentGranted': true,
          'policyVersion': AppBranding.policyVersion,
        },
      );
      final data = res.data!;
      final devCred = data['deviceCredential'] as Map<String, dynamic>;
      return EnrollmentResult(
        appDeviceId: data['appDeviceId'] as String,
        keyId: devCred['keyId'] as String,
        deviceSecret: devCred['secret'] as String,
        recoveryPortalCredential: data['recoveryPortalCredential'] as String,
      );
    } on DioException catch (e) {
      throw AppError(
        code: 'ENROLLMENT_FAILED',
        message: e.response?.data?['error']?['message']?.toString() ??
            e.message ??
            'Failed to enroll device with recovery server.',
        cause: e,
      );
    }
  }

  Future<void> unenrollDevice({
    required String serverBaseUrl,
    required String appDeviceId,
    required String keyId,
    required String deviceSecret,
    bool purge = true,
  }) async {
    _requireHttps(serverBaseUrl);
    final url =
        '${serverBaseUrl.replaceAll(RegExp(r'/$'), '')}/api/v1/devices/$appDeviceId/unenroll?purge=$purge';
    await _dio.delete(
      url,
      options: Options(
        headers: {
          'Authorization': 'Bearer $deviceSecret',
          'X-DMS-Device-Id': appDeviceId,
          'X-DMS-Key-Id': keyId,
        },
      ),
    );
  }
}
