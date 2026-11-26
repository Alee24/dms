import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../../shared/providers/dms_providers.dart';

class ActivityScreen extends ConsumerWidget {
  const ActivityScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final events = ref.watch(dmsControllerProvider.select((s) => s.events));

    return DmsGlassScaffold(
      appBar: AppBar(
        title: const Text('Mulika Mwizi Logs'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => ref.read(dmsControllerProvider.notifier).refreshAll(),
          ),
        ],
      ),
      body: SafeArea(
        child: events.isEmpty
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: DmsGlassPanel(
                    child: const Text(
                      'No security events have been recorded yet. Configure your custom DMS key or run a controlled test to see live audit entries.',
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
              )
            : ListView.separated(
                padding: const EdgeInsets.all(DmsSpacing.md),
                itemCount: events.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (context, index) {
                  final evt = events[index];
                  final ts = DateFormat.yMMMd().add_Hms().format(
                    DateTime.fromMillisecondsSinceEpoch(evt.timestampMs),
                  );
                  final isError = evt.result.contains('FAIL') ||
                      evt.result.contains('REJECT') ||
                      evt.result.contains('DENIED');
                  final isWarn = evt.result.contains('DEMO') ||
                      evt.result.contains('DEGRADED');
                  final badgeColor = isError
                      ? DmsColors.alertRed
                      : (isWarn ? DmsColors.warningAmber : DmsColors.neonEmerald);

                  return DmsGlassPanel(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    borderColor: badgeColor.withValues(alpha: 0.4),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 32,
                          height: 32,
                          margin: const EdgeInsets.only(top: 2),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: badgeColor.withValues(alpha: 0.2),
                            border: Border.all(color: badgeColor.withValues(alpha: 0.75)),
                            boxShadow: [
                              BoxShadow(
                                color: badgeColor.withValues(alpha: 0.3),
                                blurRadius: 10,
                              ),
                            ],
                          ),
                          child: Icon(
                            isError
                                ? Icons.close_rounded
                                : (isWarn ? Icons.priority_high_rounded : Icons.check_rounded),
                            size: 18,
                            color: badgeColor,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Text(
                                      evt.category,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14,
                                      ),
                                    ),
                                  ),
                                  DmsStatusChip(label: evt.result, color: badgeColor),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(evt.details, style: const TextStyle(fontSize: 13)),
                              const SizedBox(height: 4),
                              Text(
                                '$ts${evt.incidentId != null ? ' • Incident: ${evt.incidentId}' : ''}',
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: DmsColors.slateGrey,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
      ),
    );
  }
}
