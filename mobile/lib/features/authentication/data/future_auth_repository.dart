import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../../config/app_features.dart';
import '../../../core/constants/app_branding.dart';
import '../../../core/errors/app_error.dart';
import '../../../services/native_bridge_service.dart';
import '../../../shared/providers/dms_providers.dart';
import '../domain/auth_models.dart';

class MulikaAccountRepository {
  MulikaAccountRepository(this._nativeBridge)
      : _dio = Dio(
          BaseOptions(
            baseUrl: AppFeatures.defaultBackendUrl,
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(seconds: 25),
            headers: const {'Content-Type': 'application/json'},
          ),
        ),
        _storage = const FlutterSecureStorage();

  final NativeBridgeService _nativeBridge;
  final Dio _dio;
  final FlutterSecureStorage _storage;

  static const _kToken = 'mulika_user_access_token';
  static const _kCachedUser = 'mulika_cached_user_json';

  Future<String?> getToken() => _storage.read(key: _kToken);

  Future<MulikaUser?> getCachedUser() async {
    final raw = await _storage.read(key: _kCachedUser);
    if (raw == null || raw.isEmpty) return null;
    try {
      return MulikaUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> _saveSession(String token, MulikaUser user) async {
    await _storage.write(key: _kToken, value: token);
    await _storage.write(key: _kCachedUser, value: jsonEncode(user.toJson()));
  }

  Future<void> _saveCachedUser(MulikaUser user) async {
    await _storage.write(key: _kCachedUser, value: jsonEncode(user.toJson()));
  }

  Future<void> clearSession() async {
    await _storage.delete(key: _kToken);
    await _storage.delete(key: _kCachedUser);
  }

  String _extractError(DioException e, String fallback) {
    final data = e.response?.data;
    if (data is Map) {
      final msg = data['message'] ?? data['error']?['message'];
      if (msg is List && msg.isNotEmpty) return msg.join(', ');
      if (msg != null && msg.toString().isNotEmpty) return msg.toString();
    }
    return e.message ?? fallback;
  }

  Future<BillingConfig> fetchBillingConfig() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>('/api/v1/billing/config');
      if (res.data != null) {
        return BillingConfig.fromJson(res.data!);
      }
      return const BillingConfig();
    } catch (_) {
      return const BillingConfig();
    }
  }

  Future<MulikaUser> register({
    required String fullName,
    required String email,
    required String phoneNumber,
    required String countryCode,
    required String password,
    required bool requestTrial,
    String? trialNote,
  }) async {
    try {
      final status = await _nativeBridge.getDeviceIdentityAndStatus();
      final appDeviceId = status.appDeviceId;
      final res = await _dio.post<Map<String, dynamic>>(
        '/api/v1/auth/register',
        data: {
          'fullName': fullName.trim(),
          'email': email.trim(),
          'phoneNumber': phoneNumber.trim(),
          'countryCode': countryCode.trim().toUpperCase(),
          'password': password,
          'requestTrial': requestTrial,
          if (trialNote != null && trialNote.trim().isNotEmpty)
            'trialRequestNote': trialNote.trim(),
          if (appDeviceId.isNotEmpty && appDeviceId != 'unknown')
            'appDeviceId': appDeviceId,
          'manufacturer': status.manufacturer,
          'model': status.model,
          'androidVersion': status.androidVersion,
          'appVersion': AppBranding.appVersion,
        },
      );
      final data = res.data!;
      final token = data['accessToken'] as String;
      final user = MulikaUser.fromJson(data['user'] as Map<String, dynamic>);
      await _saveSession(token, user);
      await _syncDeviceEnrollmentIfReturned(data['deviceEnrollment']);
      return user;
    } on DioException catch (e) {
      throw AppError(
        code: 'REGISTER_FAILED',
        message: _extractError(e, 'Could not create account. Check your connection.'),
        cause: e,
      );
    }
  }

  Future<MulikaUser> login({
    required String identifier,
    required String password,
  }) async {
    try {
      final status = await _nativeBridge.getDeviceIdentityAndStatus();
      final appDeviceId = status.appDeviceId;
      final res = await _dio.post<Map<String, dynamic>>(
        '/api/v1/auth/login',
        data: {
          'identifier': identifier.trim(),
          'password': password,
          if (appDeviceId.isNotEmpty && appDeviceId != 'unknown')
            'appDeviceId': appDeviceId,
        },
      );
      final data = res.data!;
      final token = data['accessToken'] as String;
      final user = MulikaUser.fromJson(data['user'] as Map<String, dynamic>);
      await _saveSession(token, user);
      await _syncDeviceEnrollmentIfReturned(data['deviceEnrollment']);
      return user;
    } on DioException catch (e) {
      throw AppError(
        code: 'LOGIN_FAILED',
        message: _extractError(e, 'Sign in failed. Check credentials and internet.'),
        cause: e,
      );
    }
  }

  Future<(MulikaUser, List<UserPaymentRecord>, int)> refreshProfile() async {
    final token = await getToken();
    if (token == null || token.isEmpty) {
      throw const AppError(code: 'NO_SESSION', message: 'Not signed in.');
    }
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/api/v1/auth/me',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final data = res.data!;
      final user = MulikaUser.fromJson(data['user'] as Map<String, dynamic>);
      await _saveCachedUser(user);
      final payments = ((data['payments'] as List?) ?? const [])
          .whereType<Map>()
          .map((m) => UserPaymentRecord.fromJson(Map<String, dynamic>.from(m)))
          .toList();
      final totalAlerts = (data['totalAlerts'] as num?)?.toInt() ?? 0;
      return (user, payments, totalAlerts);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        await clearSession();
      }
      throw AppError(
        code: 'PROFILE_SYNC_FAILED',
        message: _extractError(e, 'Could not refresh account status.'),
        cause: e,
      );
    }
  }

  Future<String> requestTrial({String? note}) async {
    final token = await getToken();
    if (token == null) {
      throw const AppError(code: 'NO_SESSION', message: 'Please sign in first.');
    }
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/api/v1/auth/request-trial',
        data: {if (note != null && note.trim().isNotEmpty) 'note': note.trim()},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final data = res.data!;
      if (data['user'] is Map) {
        await _saveCachedUser(
          MulikaUser.fromJson(Map<String, dynamic>.from(data['user'] as Map)),
        );
      }
      return (data['message'] ?? 'Trial request submitted.').toString();
    } on DioException catch (e) {
      throw AppError(
        code: 'TRIAL_REQUEST_FAILED',
        message: _extractError(e, 'Could not submit trial request.'),
        cause: e,
      );
    }
  }

  Future<Map<String, dynamic>> initiateMpesaStkPush(String phoneNumber) async {
    final token = await getToken();
    if (token == null) {
      throw const AppError(code: 'NO_SESSION', message: 'Please sign in first.');
    }
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/api/v1/billing/mpesa/stk-push',
        data: {'phoneNumber': phoneNumber.trim()},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      return res.data ?? const {};
    } on DioException catch (e) {
      throw AppError(
        code: 'MPESA_STK_FAILED',
        message: _extractError(e, 'M-Pesa STK Push request failed.'),
        cause: e,
      );
    }
  }

  Future<String> submitManualPayment({
    required String method,
    required String currency,
    required String transactionRef,
    String? payerPhone,
    String? notes,
  }) async {
    final token = await getToken();
    if (token == null) {
      throw const AppError(code: 'NO_SESSION', message: 'Please sign in first.');
    }
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/api/v1/billing/manual-payment',
        data: {
          'method': method,
          'currency': currency,
          'transactionRef': transactionRef.trim(),
          if (payerPhone != null && payerPhone.trim().isNotEmpty)
            'payerPhone': payerPhone.trim(),
          if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
        },
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final data = res.data!;
      if (data['user'] is Map) {
        await _saveCachedUser(
          MulikaUser.fromJson(Map<String, dynamic>.from(data['user'] as Map)),
        );
      }
      return (data['message'] ?? 'Payment submitted for verification.').toString();
    } on DioException catch (e) {
      throw AppError(
        code: 'MANUAL_PAYMENT_FAILED',
        message: _extractError(e, 'Could not submit payment reference.'),
        cause: e,
      );
    }
  }

  Future<void> logout() async {
    final token = await getToken();
    if (token != null) {
      try {
        await _dio.post(
          '/api/v1/auth/logout',
          options: Options(headers: {'Authorization': 'Bearer $token'}),
        );
      } catch (_) {}
    }
    await clearSession();
  }

  Future<void> _syncDeviceEnrollmentIfReturned(dynamic enrollment) async {
    if (enrollment is Map &&
        enrollment['newlyEnrolled'] == true &&
        enrollment['keyId'] != null &&
        enrollment['deviceSecret'] != null) {
      try {
        await _nativeBridge.saveSyncEnrollment(
          serverUrl: AppFeatures.defaultBackendUrl,
          keyId: enrollment['keyId'].toString(),
          secret: enrollment['deviceSecret'].toString(),
        );
      } catch (_) {}
    }
  }
}

final mulikaAccountRepositoryProvider = Provider<MulikaAccountRepository>((ref) {
  return MulikaAccountRepository(ref.watch(nativeBridgeProvider));
});

class MulikaAccountState {
  const MulikaAccountState({
    this.loading = false,
    this.user,
    this.billing = const BillingConfig(),
    this.payments = const [],
    this.totalAlerts = 0,
  });

  final bool loading;
  final MulikaUser? user;
  final BillingConfig billing;
  final List<UserPaymentRecord> payments;
  final int totalAlerts;

  bool get isSignedIn => user != null;
  bool get isSubscribed => user?.hasActiveLicense == true;

  MulikaAccountState copyWith({
    bool? loading,
    MulikaUser? user,
    bool clearUser = false,
    BillingConfig? billing,
    List<UserPaymentRecord>? payments,
    int? totalAlerts,
  }) {
    return MulikaAccountState(
      loading: loading ?? this.loading,
      user: clearUser ? null : (user ?? this.user),
      billing: billing ?? this.billing,
      payments: payments ?? this.payments,
      totalAlerts: totalAlerts ?? this.totalAlerts,
    );
  }
}

class MulikaAccountController extends StateNotifier<MulikaAccountState> {
  MulikaAccountController(this._repo) : super(const MulikaAccountState(loading: true)) {
    refresh();
  }

  final MulikaAccountRepository _repo;

  Future<void> refresh() async {
    final cached = await _repo.getCachedUser();
    final cfg = await _repo.fetchBillingConfig();
    state = state.copyWith(
      loading: false,
      user: cached,
      clearUser: cached == null,
      billing: cfg,
    );
    final token = await _repo.getToken();
    if (token != null && token.isNotEmpty) {
      try {
        final (fresh, payments, alerts) = await _repo.refreshProfile();
        state = state.copyWith(
          loading: false,
          user: fresh,
          payments: payments,
          totalAlerts: alerts,
        );
      } catch (_) {}
    }
  }

  void setSignedInUser(MulikaUser user) {
    state = state.copyWith(loading: false, user: user);
  }

  Future<void> signOut() async {
    await _repo.logout();
    state = state.copyWith(
      loading: false,
      clearUser: true,
      payments: const [],
      totalAlerts: 0,
    );
  }
}

final mulikaAccountStateProvider =
    StateNotifierProvider<MulikaAccountController, MulikaAccountState>((ref) {
  return MulikaAccountController(ref.watch(mulikaAccountRepositoryProvider));
});
