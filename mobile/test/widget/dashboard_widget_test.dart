import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dms_mobile/app/dms_app.dart';

void main() {
  testWidgets('App opens directly to Home Dashboard without login or onboarding', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: DmsApp()));
    await tester.pump();

    expect(find.text('DMS'), findsOneWidget);
    expect(find.text('Dead Man Switch'), findsOneWidget);
    expect(find.text('Protection Readiness'), findsOneWidget);
    expect(find.text('Sign In'), findsNothing);
    expect(find.text('Register'), findsNothing);

    // Confirm 5 primary bottom navigation destinations exist
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('Protection'), findsOneWidget);
    expect(find.text('Alarm'), findsOneWidget);
    expect(find.text('Locate'), findsOneWidget);
    expect(find.text('Settings'), findsOneWidget);
  });
}
