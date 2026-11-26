import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:dms_mobile/app/dms_app.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Test A: Fresh launch opens directly to Home and navigates all 5 destinations', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: DmsApp()));
    await tester.pumpAndSettle();

    expect(find.text('DMS'), findsOneWidget);

    for (final tab in ['Protection', 'Alarm', 'Locate', 'Settings', 'Home']) {
      await tester.tap(find.text(tab));
      await tester.pumpAndSettle();
    }
  });
}
