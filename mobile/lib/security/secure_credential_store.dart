import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Encrypted secure storage for device synchronization credentials and owner-held portal tokens.
class SecureCredentialStore {
  SecureCredentialStore()
      : _storage = const FlutterSecureStorage(
          aOptions: AndroidOptions(encryptedSharedPreferences: true),
        );

  final FlutterSecureStorage _storage;

  static const _kServerUrl = 'dms_sync_server_url';
  static const _kKeyId = 'dms_sync_key_id';
  static const _kDeviceSecret = 'dms_sync_device_secret';
  static const _kPortalCredentialHint = 'dms_portal_credential_saved_at';

  Future<void> saveEnrollment({
    required String serverUrl,
    required String keyId,
    required String deviceSecret,
  }) async {
    await _storage.write(key: _kServerUrl, value: serverUrl);
    await _storage.write(key: _kKeyId, value: keyId);
    await _storage.write(key: _kDeviceSecret, value: deviceSecret);
    await _storage.write(
      key: _kPortalCredentialHint,
      value: DateTime.now().toIso8601String(),
    );
  }

  Future<({String serverUrl, String keyId, String deviceSecret})?>
      readEnrollment() async {
    final url = await _storage.read(key: _kServerUrl);
    final keyId = await _storage.read(key: _kKeyId);
    final secret = await _storage.read(key: _kDeviceSecret);
    if (url == null || keyId == null || secret == null) return null;
    return (serverUrl: url, keyId: keyId, deviceSecret: secret);
  }

  Future<void> clearEnrollment() async {
    await _storage.delete(key: _kServerUrl);
    await _storage.delete(key: _kKeyId);
    await _storage.delete(key: _kDeviceSecret);
    await _storage.delete(key: _kPortalCredentialHint);
  }
}
