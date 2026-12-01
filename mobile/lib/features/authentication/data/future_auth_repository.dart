import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../../config/app_features.dart';
import '../../../core/constants/app_branding.dart';
import '../../../core/errors/app_error.dart';
import '../../../database/dms_database.dart';
import '../../../services/native_bridge_service.dart';
import '../../../shared/providers/dms_providers.dart';
import '../domain/auth_models.dart';

class MulikaAccountRepository {
  MulikaAccountRepository(this._nativeBridge, this._db)
      : _dio = Dio(
          BaseOptions(
            baseUrl: AppFeatures.defaultBackendUrl,
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(seconds: 25),
            headers: const {'Content-Type': 'application/json'},
          ),
        ),
        _storage = const FlutterSecureStorage(
          aOptions: AndroidOptions(encryptedSharedPreferences: true),
        );

  final NativeBridgeService _nativeBridge;
  final DmsDatabase _db;
  final Dio _dio;
  final FlutterSecureStorage _storage;

  static const _kToken = 'mulika_user_access_token';
  static const _kCachedUser = 'mulika_cached_user_json';
  static const _kCachedBilling = 'mulika_cached_billing_json';
  static const _kCachedPayments = 'mulika_cached_payments_json';
  static const _kCachedTotalAlerts = 'mulika_cached_total_alerts';
  static const _kCachedRecoveryPhotos = 'mulika_cached_recovery_photos_json';
  static const _kLastIdentifier = 'mulika_last_identifier';
  static const _kOfflinePassword = 'mulika_keystore_password_mirror';

  Future<String?> _readSecure(String key) async {
    try {
      final v = await _storage.read(key: key);
      if (v != null && v.isNotEmpty) return v;
    } catch (_) {}
    return null;
  }

  Future<void> _writeSecure(String key, String value) async {
    try {
      await _storage.write(key: key, value: value);
    } catch (_) {}
  }

  Future<void> _deleteSecure(String key) async {
    try {
      await _storage.delete(key: key);
    } catch (_) {}
  }

  Future<String?> getToken() async {
    final sec = await _readSecure(_kToken);
    if (sec != null && sec.isNotEmpty) return sec;
    try {
      final dbVal = await _db.getSetting(_kToken);
      if (dbVal != null && dbVal.isNotEmpty) {
        // Re-mirror into secure storage
        await _writeSecure(_kToken, dbVal);
        return dbVal;
      }
    } catch (_) {}
    return null;
  }

  Future<String?> getLastIdentifier() async {
    final sec = await _readSecure(_kLastIdentifier);
    if (sec != null && sec.isNotEmpty) return sec;
    try {
      return await _db.getSetting(_kLastIdentifier);
    } catch (_) {
      return null;
    }
  }

  Future<MulikaUser?> getCachedUser() async {
    String? raw = await _readSecure(_kCachedUser);
    if (raw == null || raw.isEmpty) {
      try {
        raw = await _db.getSetting(_kCachedUser);
      } catch (_) {}
    }
    if (raw == null || raw.isEmpty) return null;
    try {
      return MulikaUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<BillingConfig> getCachedBillingConfig() async {
    try {
      final raw = await _db.getSetting(_kCachedBilling);
      if (raw != null && raw.isNotEmpty) {
        return BillingConfig.fromJson(jsonDecode(raw) as Map<String, dynamic>);
      }
    } catch (_) {}
    return const BillingConfig();
  }

  Future<List<UserPaymentRecord>> getCachedPayments() async {
    try {
      final raw = await _db.getSetting(_kCachedPayments);
      if (raw != null && raw.isNotEmpty) {
        final list = jsonDecode(raw) as List;
        return list
            .whereType<Map>()
            .map((m) => UserPaymentRecord.fromJson(Map<String, dynamic>.from(m)))
            .toList();
      }
    } catch (_) {}
    return const [];
  }

  Future<int> getCachedTotalAlerts() async {
    try {
      final raw = await _db.getSetting(_kCachedTotalAlerts);
      if (raw != null) return int.tryParse(raw) ?? 0;
    } catch (_) {}
    return 0;
  }

  Future<List<UserRecoveryPhoto>> getCachedRecoveryPhotos() async {
    try {
      final raw = await _db.getSetting(_kCachedRecoveryPhotos);
      if (raw != null && raw.isNotEmpty) {
        final list = jsonDecode(raw) as List;
        return list
            .whereType<Map>()
            .map((m) => UserRecoveryPhoto.fromJson(Map<String, dynamic>.from(m)))
            .toList();
      }
    } catch (_) {}
    return const [];
  }

  Future<void> _saveCachedRecoveryPhotos(List<UserRecoveryPhoto> photos) async {
    try {
      // Cache up to latest 16 recovery photos locally so the user can view them offline too
      final trimmed = photos.take(16).map((p) => p.toJson()).toList();
      await _db.setSetting(_kCachedRecoveryPhotos, jsonEncode(trimmed));
    } catch (_) {}
  }

  Future<bool> hasPersistedSession() async {
    final token = await getToken();
    if (token != null && token.isNotEmpty) return true;
    final user = await getCachedUser();
    return user != null && user.id.isNotEmpty;
  }

  Future<void> _saveSession(
    String token,
    MulikaUser user, {
    String? identifier,
    String? password,
  }) async {
    final userJson = jsonEncode(user.toJson());
    await _writeSecure(_kToken, token);
    await _writeSecure(_kCachedUser, userJson);
    await _db.setSetting(_kToken, token);
    await _db.setSetting(_kCachedUser, userJson);
    await _db.setSetting('onboarding_seen', 'true');
    if (identifier != null && identifier.trim().isNotEmpty) {
      await _writeSecure(_kLastIdentifier, identifier.trim());
      await _db.setSetting(_kLastIdentifier, identifier.trim());
    }
    if (password != null && password.isNotEmpty) {
      await _writeSecure(_kOfflinePassword, password);
    }
  }

  Future<void> _saveCachedUser(MulikaUser user) async {
    final userJson = jsonEncode(user.toJson());
    await _writeSecure(_kCachedUser, userJson);
    await _db.setSetting(_kCachedUser, userJson);
  }

  Future<void> _saveCachedBilling(BillingConfig cfg) async {
    try {
      await _db.setSetting(_kCachedBilling, jsonEncode(cfg.toJson()));
    } catch (_) {}
  }

  Future<void> _saveCachedPaymentsAndAlerts(
    List<UserPaymentRecord> payments,
    int totalAlerts,
  ) async {
    try {
      await _db.setSetting(
        _kCachedPayments,
        jsonEncode(payments.map((p) => p.toJson()).toList()),
      );
      await _db.setSetting(_kCachedTotalAlerts, totalAlerts.toString());
    } catch (_) {}
  }

  Future<void> clearSession() async {
    await _deleteSecure(_kToken);
    await _deleteSecure(_kCachedUser);
    await _deleteSecure(_kOfflinePassword);
    try {
      await _db.setSetting(_kToken, '');
      await _db.setSetting(_kCachedUser, '');
      await _db.setSetting(_kCachedPayments, '[]');
      await _db.setSetting(_kCachedTotalAlerts, '0');
      await _db.setSetting(_kCachedRecoveryPhotos, '[]');
    } catch (_) {}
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
        final cfg = BillingConfig.fromJson(res.data!);
        await _saveCachedBilling(cfg);
        return cfg;
      }
      return getCachedBillingConfig();
    } catch (_) {
      return getCachedBillingConfig();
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
      await _saveSession(
        token,
        user,
        identifier: email.trim(),
        password: password,
      );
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
      await _saveSession(
        token,
        user,
        identifier: identifier.trim(),
        password: password,
      );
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

  /// Attempts silent token renewal using Keystore-encrypted credentials if a
  /// server session expired or was rotated — so the user never has to re-login.
  Future<bool> _trySilentReLogin() async {
    final ident = await getLastIdentifier();
    final pwd = await _readSecure(_kOfflinePassword);
    if (ident == null || ident.isEmpty || pwd == null || pwd.isEmpty) {
      return false;
    }
    try {
      await login(identifier: ident, password: pwd);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<(MulikaUser, List<UserPaymentRecord>, int)> refreshProfile({
    bool allowSilentReauth = true,
  }) async {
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
      await _saveCachedPaymentsAndAlerts(payments, totalAlerts);
      return (user, payments, totalAlerts);
    } on DioException catch (e) {
      // If token expired on server, silently renew using Keystore credentials
      // instead of logging the user out!
      if (e.response?.statusCode == 401 && allowSilentReauth) {
        final renewed = await _trySilentReLogin();
        if (renewed) {
          return refreshProfile(allowSilentReauth: false);
        }
      }
      throw AppError(
        code: 'PROFILE_SYNC_FAILED',
        message: _extractError(e, 'Could not refresh account status.'),
        cause: e,
      );
    }
  }

  Future<List<UserRecoveryPhoto>> fetchMyRecoveryPhotos({
    int limit = 40,
    bool allowSilentReauth = true,
  }) async {
    final token = await getToken();
    if (token == null || token.isEmpty) {
      return const [];
    }
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/api/v1/auth/my-photos',
        queryParameters: {'limit': limit},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final data = res.data ?? const {};
      final photos = ((data['photos'] as List?) ?? const [])
          .whereType<Map>()
          .map((m) => UserRecoveryPhoto.fromJson(Map<String, dynamic>.from(m)))
          .toList();
      await _saveCachedRecoveryPhotos(photos);
      return photos;
    } on DioException catch (e) {
      if (e.response?.statusCode == 401 && allowSilentReauth) {
        final renewed = await _trySilentReLogin();
        if (renewed) {
          return fetchMyRecoveryPhotos(limit: limit, allowSilentReauth: false);
        }
      }
      return getCachedRecoveryPhotos();
    } catch (_) {
      return getCachedRecoveryPhotos();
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
        message: _extractError(e, 'M-Pesa payment prompt failed.'),
        cause: e,
      );
    }
  }

  Future<Map<String, dynamic>> checkMpesaPaymentStatus(
    String checkoutRequestId,
  ) async {
    final token = await getToken();
    if (token == null) {
      throw const AppError(code: 'NO_SESSION', message: 'Please sign in first.');
    }
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '/api/v1/billing/mpesa/status/${Uri.encodeComponent(checkoutRequestId.trim())}',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final data = res.data ?? const {};
      if (data['user'] is Map) {
        await _saveCachedUser(
          MulikaUser.fromJson(Map<String, dynamic>.from(data['user'] as Map)),
        );
      }
      return data;
    } on DioException catch (e) {
      throw AppError(
        code: 'MPESA_STATUS_FAILED',
        message: _extractError(e, 'Could not verify M-Pesa payment status.'),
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

  Future<String> redeemCoupon(String code) async {
    final token = await getToken();
    if (token == null) {
      throw const AppError(code: 'NO_SESSION', message: 'Please sign in first.');
    }
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/api/v1/billing/redeem-coupon',
        data: {'code': code.trim().toUpperCase()},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      final data = res.data ?? const {};
      if (data['user'] is Map) {
        await _saveCachedUser(
          MulikaUser.fromJson(Map<String, dynamic>.from(data['user'] as Map)),
        );
      }
      return (data['message'] ?? 'Coupon redeemed successfully!').toString();
    } on DioException catch (e) {
      throw AppError(
        code: 'COUPON_REDEEM_FAILED',
        message: _extractError(e, 'Invalid or expired coupon code.'),
        cause: e,
      );
    }
  }

  /// Verifies the user's account password (online via backend, with encrypted
  /// Android Keystore offline fallback) or Local Recovery PIN before disarming
  /// Live Protection Mode.
  Future<bool> verifyUnlockPassword(String input) async {
    final candidate = input.trim();
    if (candidate.isEmpty) return false;

    final token = await getToken();
    if (token != null && token.isNotEmpty) {
      try {
        final res = await _dio.post<Map<String, dynamic>>(
          '/api/v1/auth/verify-password',
          data: {'password': input},
          options: Options(headers: {'Authorization': 'Bearer $token'}),
        );
        if (res.data?['verified'] == true) {
          await _writeSecure(_kOfflinePassword, input);
          return true;
        }
      } catch (_) {
        final storedPwd = await _readSecure(_kOfflinePassword);
        if (storedPwd != null && storedPwd.isNotEmpty && storedPwd == input) {
          return true;
        }
      }
    } else {
      final storedPwd = await _readSecure(_kOfflinePassword);
      if (storedPwd != null && storedPwd.isNotEmpty && storedPwd == input) {
        return true;
      }
    }

    try {
      return await _nativeBridge.verifySetupCredentialOnly(candidate);
    } catch (_) {
      return false;
    }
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
  return MulikaAccountRepository(
    ref.watch(nativeBridgeProvider),
    ref.watch(dmsDatabaseProvider),
  );
});

class MulikaAccountState {
  const MulikaAccountState({
    this.loading = false,
    this.loadingPhotos = false,
    this.user,
    this.billing = const BillingConfig(),
    this.payments = const [],
    this.photos = const [],
    this.totalAlerts = 0,
  });

  final bool loading;
  final bool loadingPhotos;
  final MulikaUser? user;
  final BillingConfig billing;
  final List<UserRecoveryPhoto> photos;
  final List<UserPaymentRecord> payments;
  final int totalAlerts;

  bool get isSignedIn => user != null;
  bool get isSubscribed => user?.hasActiveLicense == true;

  MulikaAccountState copyWith({
    bool? loading,
    bool? loadingPhotos,
    MulikaUser? user,
    bool clearUser = false,
    BillingConfig? billing,
    List<UserPaymentRecord>? payments,
    List<UserRecoveryPhoto>? photos,
    int? totalAlerts,
  }) {
    return MulikaAccountState(
      loading: loading ?? this.loading,
      loadingPhotos: loadingPhotos ?? this.loadingPhotos,
      user: clearUser ? null : (user ?? this.user),
      billing: billing ?? this.billing,
      payments: payments ?? this.payments,
      photos: photos ?? this.photos,
      totalAlerts: totalAlerts ?? this.totalAlerts,
    );
  }
}

class MulikaAccountController extends StateNotifier<MulikaAccountState> {
  MulikaAccountController(this._repo) : super(const MulikaAccountState(loading: true)) {
    refresh();
  }

  final MulikaAccountRepository _repo;

  /// Immediately restores persisted user, subscription, billing, payments & recovery photos from
  /// local storage (instant & works 100% offline).
  Future<bool> hydrateLocal() async {
    final cached = await _repo.getCachedUser();
    final cachedBilling = await _repo.getCachedBillingConfig();
    final cachedPayments = await _repo.getCachedPayments();
    final cachedPhotos = await _repo.getCachedRecoveryPhotos();
    final cachedAlerts = await _repo.getCachedTotalAlerts();
    state = state.copyWith(
      loading: false,
      user: cached,
      clearUser: cached == null,
      billing: cachedBilling,
      payments: cachedPayments,
      photos: cachedPhotos,
      totalAlerts: cachedAlerts,
    );
    return cached != null;
  }

  Future<void> refresh() async {
    // 1. Hydrate local persistent data immediately (never lose data when offline)
    await hydrateLocal();

    // 2. Sync fresh billing config, user profile & saved lost-mode photos in background
    final cfg = await _repo.fetchBillingConfig();
    state = state.copyWith(billing: cfg);

    final token = await _repo.getToken();
    if (token != null && token.isNotEmpty) {
      state = state.copyWith(loadingPhotos: true);
      try {
        final (fresh, payments, alerts) = await _repo.refreshProfile();
        state = state.copyWith(
          loading: false,
          user: fresh,
          payments: payments,
          totalAlerts: alerts,
        );
      } catch (_) {
        // Keep persisted local user & subscription intact when offline/unreachable
      }
      try {
        final photos = await _repo.fetchMyRecoveryPhotos();
        state = state.copyWith(photos: photos, loadingPhotos: false);
      } catch (_) {
        state = state.copyWith(loadingPhotos: false);
      }
    }
  }

  Future<void> refreshPhotos() async {
    state = state.copyWith(loadingPhotos: true);
    try {
      final photos = await _repo.fetchMyRecoveryPhotos();
      state = state.copyWith(photos: photos, loadingPhotos: false);
    } catch (_) {
      state = state.copyWith(loadingPhotos: false);
    }
  }

  void setSignedInUser(MulikaUser user) {
    state = state.copyWith(loading: false, user: user);
    // Immediately load profile, payments, and all saved lost-mode photos after login
    Future.microtask(refresh);
  }

  Future<void> signOut() async {
    await _repo.logout();
    state = state.copyWith(
      loading: false,
      loadingPhotos: false,
      clearUser: true,
      payments: const [],
      photos: const [],
      totalAlerts: 0,
    );
  }
}

final mulikaAccountStateProvider =
    StateNotifierProvider<MulikaAccountController, MulikaAccountState>((ref) {
  return MulikaAccountController(ref.watch(mulikaAccountRepositoryProvider));
});
