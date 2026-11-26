import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

/// Normalized local SQLite database containing all 15 DMS persistence models:
/// DeviceIdentity, ApplicationSettings, ProtectionSettings, DeviceCapabilities,
/// PermissionStatus, RecoveryContacts, AlarmProfiles, VoiceRecordings,
/// RecoveryIncidents, LocationRecords, SecurityEvents, ProcessedCommands,
/// SynchronizationQueue, DeviceStatusRecords, ConsentRecords.
///
/// Reusable cryptographic secrets are NEVER stored in plaintext SQLite; they live
/// exclusively in Android Keystore via FlutterSecureStorage and EncryptedSharedPreferences.
class DmsDatabase {
  DmsDatabase._();
  static final DmsDatabase instance = DmsDatabase._();

  static const int _schemaVersion = 1;
  static const String _dbFileName = 'dms_dead_man_switch.db';

  Database? _db;

  Future<Database> get database async {
    if (_db != null) return _db!;
    final dbDir = await getDatabasesPath();
    final path = p.join(dbDir, _dbFileName);
    _db = await openDatabase(
      path,
      version: _schemaVersion,
      onConfigure: (db) async {
        await db.execute('PRAGMA foreign_keys = ON');
      },
      onCreate: _onCreate,
      onUpgrade: _onUpgrade,
    );
    return _db!;
  }

  Future<void> _onCreate(Database db, int version) async {
    await db.transaction((txn) async {
      await txn.execute('''
        CREATE TABLE device_identity (
          app_device_id TEXT PRIMARY KEY,
          nickname TEXT,
          manufacturer TEXT,
          model TEXT,
          android_version TEXT,
          app_version TEXT,
          installed_at_ms INTEGER NOT NULL,
          portal_enrolled INTEGER NOT NULL DEFAULT 0,
          server_base_url TEXT
        )
      ''');

      await txn.execute('''
        CREATE TABLE application_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at_ms INTEGER NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE protection_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          protection_mode TEXT NOT NULL DEFAULT 'UNCONFIGURED',
          sms_control_enabled INTEGER NOT NULL DEFAULT 0,
          location_collection_mode TEXT NOT NULL DEFAULT 'LOST_MODE_ONLY',
          reporting_interval_sec INTEGER NOT NULL DEFAULT 60,
          location_retention_days INTEGER NOT NULL DEFAULT 30,
          event_retention_days INTEGER NOT NULL DEFAULT 90,
          battery_conservation_enabled INTEGER NOT NULL DEFAULT 1,
          last_test_at_ms INTEGER
        )
      ''');

      await txn.execute('''
        CREATE TABLE device_capabilities (
          capability_id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          status TEXT NOT NULL,
          explanation TEXT NOT NULL,
          checked_at_ms INTEGER NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE permission_status (
          permission_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          granted INTEGER NOT NULL,
          required INTEGER NOT NULL,
          purpose TEXT NOT NULL,
          consequence TEXT NOT NULL,
          checked_at_ms INTEGER NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE recovery_contacts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          contact_type TEXT NOT NULL UNIQUE,
          phone_number TEXT NOT NULL,
          display_on_screen INTEGER NOT NULL DEFAULT 1,
          announce_in_voice INTEGER NOT NULL DEFAULT 1,
          updated_at_ms INTEGER NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE alarm_profiles (
          profile_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          asset_path TEXT,
          safe_volume_percent INTEGER NOT NULL DEFAULT 85,
          alarm_duration_sec INTEGER NOT NULL DEFAULT 30,
          pause_duration_sec INTEGER NOT NULL DEFAULT 15,
          voice_every_cycles INTEGER NOT NULL DEFAULT 1,
          is_selected INTEGER NOT NULL DEFAULT 0
        )
      ''');

      await txn.execute('''
        CREATE TABLE voice_recordings (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          file_path TEXT NOT NULL UNIQUE,
          duration_ms INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 0,
          created_at_ms INTEGER NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE recovery_incidents (
          client_incident_id TEXT PRIMARY KEY,
          status TEXT NOT NULL,
          trigger_source TEXT NOT NULL,
          activated_at_ms INTEGER NOT NULL,
          recovered_at_ms INTEGER,
          recovery_method TEXT,
          synced INTEGER NOT NULL DEFAULT 0
        )
      ''');

      await txn.execute('''
        CREATE TABLE location_records (
          client_record_id TEXT PRIMARY KEY,
          client_incident_id TEXT,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          accuracy_meters REAL NOT NULL,
          provider TEXT NOT NULL,
          battery_percent INTEGER,
          connectivity_status TEXT,
          recorded_at_ms INTEGER NOT NULL,
          sync_status TEXT NOT NULL DEFAULT 'PENDING',
          FOREIGN KEY (client_incident_id) REFERENCES recovery_incidents(client_incident_id) ON DELETE SET NULL
        )
      ''');
      await txn.execute(
        'CREATE INDEX idx_location_records_time ON location_records(recorded_at_ms DESC)',
      );
      await txn.execute(
        'CREATE INDEX idx_location_records_sync ON location_records(sync_status)',
      );

      await txn.execute('''
        CREATE TABLE security_events (
          event_id TEXT PRIMARY KEY,
          category TEXT NOT NULL,
          timestamp_ms INTEGER NOT NULL,
          client_incident_id TEXT,
          result TEXT NOT NULL,
          details TEXT NOT NULL
        )
      ''');
      await txn.execute(
        'CREATE INDEX idx_security_events_time ON security_events(timestamp_ms DESC)',
      );

      await txn.execute('''
        CREATE TABLE processed_commands (
          nonce TEXT PRIMARY KEY,
          action TEXT NOT NULL,
          processed_at_ms INTEGER NOT NULL,
          outcome TEXT NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE synchronization_queue (
          queue_id TEXT PRIMARY KEY,
          record_type TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          retry_count INTEGER NOT NULL DEFAULT 0,
          next_retry_at_ms INTEGER NOT NULL,
          created_at_ms INTEGER NOT NULL
        )
      ''');

      await txn.execute('''
        CREATE TABLE device_status_records (
          status_id TEXT PRIMARY KEY,
          protection_state TEXT NOT NULL,
          battery_percent INTEGER,
          is_charging INTEGER,
          connectivity_status TEXT,
          recorded_at_ms INTEGER NOT NULL,
          synced INTEGER NOT NULL DEFAULT 0
        )
      ''');

      await txn.execute('''
        CREATE TABLE consent_records (
          consent_id TEXT PRIMARY KEY,
          consent_type TEXT NOT NULL,
          policy_version TEXT NOT NULL,
          granted INTEGER NOT NULL,
          recorded_at_ms INTEGER NOT NULL
        )
      ''');

      // Seed default protection settings row and bundled offline alarm library
      await txn.insert('protection_settings', {'id': 1});
      final defaults = [
        ('alarm_standard_siren', 'Standard Security Siren', 'assets/audio/alarm_standard_siren.wav', 1),
        ('alarm_electronic_alert', 'Electronic Security Alert', 'assets/audio/alarm_electronic_alert.wav', 0),
        ('alarm_pulsating', 'Pulsating Alarm', 'assets/audio/alarm_pulsating.wav', 0),
        ('alarm_repeating_warning', 'Repeating Warning Tone', 'assets/audio/alarm_repeating_warning.wav', 0),
        ('alarm_alternating', 'Alternating Security Alert', 'assets/audio/alarm_alternating.wav', 0),
        ('custom_voice', 'Custom Recorded Voice', null, 0),
        ('imported_audio', 'Imported Audio', null, 0),
        ('tts_announcement', 'Text-to-Speech Announcement', null, 0),
        ('combined_siren_voice', 'Combined Siren & Voice Announcement', 'assets/audio/alarm_standard_siren.wav', 0),
      ];
      for (final (id, name, asset, selected) in defaults) {
        await txn.insert('alarm_profiles', {
          'profile_id': id,
          'display_name': name,
          'asset_path': asset,
          'is_selected': selected,
        });
      }
    });
  }

  Future<void> _onUpgrade(Database db, int oldVersion, int newVersion) async {
    // Forward migration hook for schema v2+
  }

  Future<void> upsertDeviceIdentity({
    required String appDeviceId,
    String? nickname,
    String? manufacturer,
    String? model,
    String? androidVersion,
    String? appVersion,
    bool? portalEnrolled,
    String? serverBaseUrl,
  }) async {
    final db = await database;
    final existing = await db.query(
      'device_identity',
      where: 'app_device_id = ?',
      whereArgs: [appDeviceId],
    );
    if (existing.isEmpty) {
      await db.insert('device_identity', {
        'app_device_id': appDeviceId,
        'nickname': nickname,
        'manufacturer': manufacturer,
        'model': model,
        'android_version': androidVersion,
        'app_version': appVersion,
        'installed_at_ms': DateTime.now().millisecondsSinceEpoch,
        'portal_enrolled': (portalEnrolled ?? false) ? 1 : 0,
        'server_base_url': serverBaseUrl,
      });
    } else {
      final updates = <String, Object?>{};
      if (nickname != null) updates['nickname'] = nickname;
      if (manufacturer != null) updates['manufacturer'] = manufacturer;
      if (model != null) updates['model'] = model;
      if (androidVersion != null) updates['android_version'] = androidVersion;
      if (appVersion != null) updates['app_version'] = appVersion;
      if (portalEnrolled != null) updates['portal_enrolled'] = portalEnrolled ? 1 : 0;
      if (serverBaseUrl != null) updates['server_base_url'] = serverBaseUrl;
      if (updates.isNotEmpty) {
        await db.update(
          'device_identity',
          updates,
          where: 'app_device_id = ?',
          whereArgs: [appDeviceId],
        );
      }
    }
  }

  Future<Map<String, Object?>?> getDeviceIdentity() async {
    final db = await database;
    final rows = await db.query('device_identity', limit: 1);
    return rows.isEmpty ? null : rows.first;
  }

  Future<void> setSetting(String key, String value) async {
    final db = await database;
    await db.insert(
      'application_settings',
      {
        'key': key,
        'value': value,
        'updated_at_ms': DateTime.now().millisecondsSinceEpoch,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<String?> getSetting(String key) async {
    final db = await database;
    final rows = await db.query(
      'application_settings',
      where: 'key = ?',
      whereArgs: [key],
      limit: 1,
    );
    return rows.isEmpty ? null : rows.first['value'] as String?;
  }

  Future<void> purgeExpiredRecords({
    int locationRetentionDays = 30,
    int eventRetentionDays = 90,
  }) async {
    final db = await database;
    final now = DateTime.now().millisecondsSinceEpoch;
    final locCutoff = now - (locationRetentionDays * 86400 * 1000);
    final evtCutoff = now - (eventRetentionDays * 86400 * 1000);
    await db.delete(
      'location_records',
      where: 'recorded_at_ms < ? AND sync_status = ?',
      whereArgs: [locCutoff, 'SYNCED'],
    );
    await db.delete(
      'security_events',
      where: 'timestamp_ms < ?',
      whereArgs: [evtCutoff],
    );
  }

  Future<void> wipeLocalRecoveryData() async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('location_records');
      await txn.delete('recovery_incidents');
      await txn.delete('security_events');
      await txn.delete('synchronization_queue');
      await txn.delete('device_status_records');
    });
  }
}
