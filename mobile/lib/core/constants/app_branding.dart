class AppBranding {
  static const String appName = 'DMS Mulika Mwizi';
  static const String shortName = 'Mulika Mwizi';
  static const String fullName = 'Alert & Immediate Recovery Companion';
  static const String displayTitle = 'DMS Mulika Mwizi — Alert & Recovery';
  static const String tagline = 'One secret alert. Immediate local awareness.';
  static const String developer = 'KK Dynamic Enterprise Solutions Ltd.';
  static const String packageId = 'ke.co.kkdes.dms';
  static const String appVersion = '1.0.1';
  static const String policyVersion = '2026.2';
  static const String defaultServerUrl = 'https://mulika.kkdes.co.ke';

  static const String defaultAnnouncementEn =
      'Security alert. This device is protected by DMS Mulika Mwizi and has been reported missing. Please return it to its rightful owner.';
  static const String defaultAnnouncementSw =
      'Tahadhari ya usalama. Simu hii inalindwa na DMS Mulika Mwizi na imeripotiwa kupotea. Tafadhali irudishe kwa mwenyewe.';

  static const String termsOfServiceText =
      'DMS Mulika Mwizi — Terms of Service\n'
      'Provider: KK Dynamic Enterprise Solutions Ltd.\n\n'
      '1. Alert & Recovery Assistance Only (No Guarantee of Recovery)\n'
      'DMS Mulika Mwizi is designed strictly as an emergency alert and device recovery assistance tool. It must NOT be taken as a guarantee that your phone will be recovered. DMS Mulika Mwizi is most effective when a device has just been misplaced or taken immediately and is still within the nearby premises where the loud alarm can draw immediate attention.\n\n'
      '2. Responsible Secret Alert Word Selection\n'
      'Because triggering DMS Mulika Mwizi sounds a very loud alarm at maximum volume and disables volume buttons, you are responsible for choosing a unique, clever alert word, sentence, or series of numbers that nobody could ever send to you accidentally, so you do not disturb the peace.\n\n'
      '3. Authorized Use Only\n'
      'You may install and use DMS Mulika Mwizi only on Android devices you personally own or have documented legal authority to manage. Covert surveillance, stalking, or unauthorized tracking is strictly prohibited.\n\n'
      '4. Android Platform Limits\n'
      'Delivery of remote triggers depends on cellular SMS/network reception, battery level, and Android permissions. While DMS Mulika Mwizi resumes its alert after a device restart (Direct Boot), standard Android restrictions apply to depleted batteries, SIM removal, or hardware-level factory resets. Emergency calls (112/999/911) are never blocked.\n\n'
      '5. Limitation of Liability\n'
      'To the maximum extent permitted by Kenyan and applicable law, KK Dynamic Enterprise Solutions Ltd. provides DMS Mulika Mwizi "as-is" and does not guarantee physical recovery of any lost or stolen device.';

  static const String privacyPolicyText =
      'DMS Mulika Mwizi — Privacy Policy\n'
      'Data Controller: KK Dynamic Enterprise Solutions Ltd.\n'
      'Framework: Kenya Data Protection Act, 2019 (Policy v2026.2)\n\n'
      '1. Zero Continuous Tracking\n'
      'DMS Mulika Mwizi does NOT continuously track your location, messages, or audio. While idle, only the lightweight local trigger listener checks incoming messages in memory for your hashed secret alert word. GPS location, loud alarm, vibration, and recovery uploads activate ONLY after your secret alert code is received.\n\n'
      '2. Local-First Processing & Security\n'
      '• Your secret alert word/phrase and Recovery PIN are stored strictly as one-way salted PBKDF2-HMAC-SHA256 hashes inside Android Keystore — never in plaintext.\n'
      '• Unrelated personal SMS messages, WhatsApp chats, emails, contacts, call logs, photos, and browser history are NEVER read, stored, logged, or uploaded.\n\n'
      '3. Account & Optional Recovery Portal Data\n'
      '• Account details (name, email/phone) and payment/trial status are used strictly to manage your DMS Mulika Mwizi subscription.\n'
      '• If you opt in to the Recovery Portal (mulika.kkdes.co.ke), GPS coordinates, accuracy, battery percentage, and incident timestamps are transmitted over HTTPS ONLY during active Alert Mode.\n\n'
      '4. Permissions Transparency\n'
      '• SMS & Notification Access: Listen locally for your secret alert word.\n'
      '• Location (GPS): Activated only when triggered to help locate the device.\n'
      '• Device Admin & Display Over Apps: Lock screen and keep the alert screen visible while preventing volume lowering.\n'
      '• Unrestricted Battery: Ensures the alert does not pause during active recovery.\n\n'
      '5. Your Rights\n'
      'You may delete local recovery history anytime under Settings > Privacy & Data Protection, unenroll from cloud sync, or uninstall DMS Mulika Mwizi to remove all on-device data.';
}
