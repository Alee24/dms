import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants/app_branding.dart';
import '../design_system/theme/dms_theme.dart';
import '../shared/providers/dms_providers.dart';
import 'app_router.dart';

class DmsApp extends ConsumerStatefulWidget {
  const DmsApp({super.key});

  @override
  ConsumerState<DmsApp> createState() => _DmsAppState();
}

class _DmsAppState extends ConsumerState<DmsApp> {
  late final _router = createDmsRouter();

  @override
  Widget build(BuildContext context) {
    final themeMode = ref.watch(dmsControllerProvider.select((s) => s.themeMode));

    return MaterialApp.router(
      title: AppBranding.displayTitle,
      debugShowCheckedModeBanner: false,
      theme: DmsTheme.light(),
      darkTheme: DmsTheme.dark(),
      themeMode: themeMode,
      routerConfig: _router,
    );
  }
}
