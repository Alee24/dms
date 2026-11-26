-keep class ke.co.kkdes.dms.** { *; }

# AndroidX WorkManager & Room (prevents InitializationProvider WorkDatabase_Impl crash)
-keep class androidx.work.** { *; }
-keep class * extends androidx.work.Worker
-keep class * extends androidx.work.CoroutineWorker
-keep class * extends androidx.work.ListenableWorker
-keep class * extends androidx.room.RoomDatabase
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class * extends androidx.startup.Initializer { *; }

# AndroidX Security Crypto & Google Tink (prevents EncryptedSharedPreferences crash)
-keep class androidx.security.** { *; }
-keep class com.google.crypto.tink.** { *; }
-keep class com.it_nomads.fluttersecurestorage.** { *; }

# AndroidX Biometric, Fragment & Flutter
-keep class androidx.biometric.** { *; }
-keep class androidx.fragment.** { *; }
-keep class io.flutter.** { *; }

-dontwarn okhttp3.**
-dontwarn com.google.crypto.tink.**
