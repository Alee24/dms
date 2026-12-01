import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:share_plus/share_plus.dart';
import '../../../design_system/tokens/dms_colors.dart';
import '../../../design_system/widgets/dms_glass_scaffold.dart';
import '../../../design_system/widgets/dms_section_card.dart';
import '../../authentication/data/future_auth_repository.dart';
import '../../authentication/domain/auth_models.dart';

String _formatPhotoTime(String iso) {
  final parsed = DateTime.tryParse(iso)?.toLocal();
  if (parsed == null) return iso;
  return DateFormat('dd MMM yyyy, HH:mm').format(parsed);
}

Future<void> showRecoveryPhotoViewerDialog(
  BuildContext context,
  UserRecoveryPhoto photo,
) async {
  final bytes = photo.decodeBytes();
  if (bytes == null) return;
  HapticFeedback.selectionClick();
  await showDialog<void>(
    context: context,
    barrierColor: Colors.black.withValues(alpha: 0.88),
    builder: (ctx) => Dialog(
      backgroundColor: const Color(0xFF0A162C),
      insetPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 24),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: DmsColors.neonCyan.withValues(alpha: 0.35)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
            child: Row(
              children: [
                const Icon(Icons.camera_front_rounded,
                    color: DmsColors.neonCyan, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        photo.readableReason,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 15,
                          color: Colors.white,
                        ),
                      ),
                      Text(
                        '${photo.deviceLabel} • ${_formatPhotoTime(photo.recordedAt)}',
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: DmsColors.slateGrey,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Close',
                  icon: const Icon(Icons.close_rounded, color: Colors.white70),
                  onPressed: () => Navigator.pop(ctx),
                ),
              ],
            ),
          ),
          ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(ctx).height * 0.56,
            ),
            child: Container(
              color: Colors.black,
              child: InteractiveViewer(
                minScale: 1.0,
                maxScale: 4.0,
                child: Image.memory(
                  bytes,
                  fit: BoxFit.contain,
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    DmsStatusChip(
                      label: photo.incidentCode != null
                          ? 'Incident ${photo.incidentCode}'
                          : 'Lost Mode Capture',
                      color: DmsColors.alertRed,
                    ),
                    if (photo.batteryPercent != null)
                      DmsStatusChip(
                        label: 'Battery ${photo.batteryPercent}%',
                        color: DmsColors.neonEmerald,
                      ),
                    DmsStatusChip(
                      label: '${(photo.byteSize / 1024).clamp(1, 9999).round()} KB',
                      color: DmsColors.neonCyan,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: () async {
                    HapticFeedback.mediumImpact();
                    final ext = photo.mimeType.contains('png') ? 'png' : 'jpg';
                    final xFile = XFile.fromData(
                      bytes,
                      mimeType: photo.mimeType,
                      name: 'mulika-recovery-${photo.clientPhotoId}.$ext',
                    );
                    await Share.shareXFiles(
                      [xFile],
                      text:
                          'Mulika Mwizi Alert Mode recovery photo (${photo.readableReason}) from ${photo.deviceLabel} at ${_formatPhotoTime(photo.recordedAt)}.',
                    );
                  },
                  icon: const Icon(Icons.share_rounded, size: 18),
                  label: const Text('Save / Share Recovery Photo'),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

/// Compact, always-accessible preview card embedded on Home & Locate screens so
/// logged-in users immediately see all photos captured while their phone was lost.
class RecoveryPhotosStripCard extends ConsumerWidget {
  const RecoveryPhotosStripCard({
    super.key,
    this.maxPreview = 8,
  });

  final int maxPreview;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final acc = ref.watch(mulikaAccountStateProvider);
    final photos = acc.photos;

    return DmsSectionCard(
      title: 'Lost-Mode Recovery Photos',
      accentColor: photos.isNotEmpty ? DmsColors.alertRed : DmsColors.neonCyan,
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          DmsStatusChip(
            label: '${photos.length} saved',
            color: photos.isNotEmpty ? DmsColors.alertRed : DmsColors.slateGrey,
          ),
          const SizedBox(width: 6),
          InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: () {
              HapticFeedback.selectionClick();
              ref.read(mulikaAccountStateProvider.notifier).refreshPhotos();
            },
            child: Padding(
              padding: const EdgeInsets.all(4),
              child: acc.loadingPhotos
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: DmsColors.neonCyan,
                      ),
                    )
                  : const Icon(Icons.refresh_rounded,
                      size: 18, color: DmsColors.neonCyan),
            ),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (!acc.isSignedIn) ...[
            const Text(
              'Sign in to your Mulika Mwizi account to view photos captured while your phone was lost.',
              style: TextStyle(fontSize: 12.5, color: DmsColors.slateGrey),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () => context.push('/auth/login'),
              icon: const Icon(Icons.login_rounded, size: 17),
              label: const Text('Sign In to View Saved Photos'),
            ),
          ] else if (photos.isEmpty) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: DmsColors.securityBlue.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: DmsColors.neonCyan.withValues(alpha: 0.25),
                ),
              ),
              child: Row(
                children: [
                  const Icon(Icons.photo_camera_front_outlined,
                      color: DmsColors.neonCyan, size: 22),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      acc.loadingPhotos
                          ? 'Checking cloud recovery vault for saved Alert Mode photos...'
                          : 'No Alert Mode photos saved yet. Whenever your phone is triggered while lost, front-camera photos automatically appear here.',
                      style: const TextStyle(fontSize: 12, height: 1.4),
                    ),
                  ),
                ],
              ),
            ),
          ] else ...[
            SizedBox(
              height: 152,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: photos.length > maxPreview ? maxPreview : photos.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (ctx, i) {
                  final photo = photos[i];
                  return _PhotoThumbnailTile(
                    photo: photo,
                    width: 126,
                    onTap: () => showRecoveryPhotoViewerDialog(context, photo),
                  );
                },
              ),
            ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () {
                  HapticFeedback.selectionClick();
                  context.push('/photos');
                },
                icon: const Icon(Icons.photo_library_rounded,
                    size: 17, color: DmsColors.neonCyan),
                label: Text('Open Full Photo Gallery (${photos.length})'),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _PhotoThumbnailTile extends StatelessWidget {
  const _PhotoThumbnailTile({
    required this.photo,
    required this.onTap,
    this.width,
  });

  final UserRecoveryPhoto photo;
  final VoidCallback onTap;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final Uint8List? bytes = photo.decodeBytes();

    return SizedBox(
      width: width,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              color: const Color(0xFF0A1730),
              border: Border.all(
                color: DmsColors.neonCyan.withValues(alpha: 0.35),
              ),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: bytes != null
                      ? Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.memory(
                              bytes,
                              fit: BoxFit.cover,
                              gaplessPlayback: true,
                            ),
                            Positioned(
                              top: 6,
                              left: 6,
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: Colors.black.withValues(alpha: 0.72),
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  photo.readableReason,
                                  style: const TextStyle(
                                    fontSize: 9.5,
                                    fontWeight: FontWeight.w700,
                                    color: DmsColors.neonCyan,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        )
                      : const Center(
                          child: Icon(Icons.broken_image_outlined,
                              color: DmsColors.slateGrey),
                        ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(8, 6, 8, 7),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        photo.deviceLabel,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        _formatPhotoTime(photo.recordedAt),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 9.5,
                          color: DmsColors.slateGrey,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Full-Screen Saved Lost-Mode Photos Gallery (/photos).
class RecoveryPhotosScreen extends ConsumerStatefulWidget {
  const RecoveryPhotosScreen({super.key});

  @override
  ConsumerState<RecoveryPhotosScreen> createState() => _RecoveryPhotosScreenState();
}

class _RecoveryPhotosScreenState extends ConsumerState<RecoveryPhotosScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      ref.read(mulikaAccountStateProvider.notifier).refreshPhotos();
    });
  }

  @override
  Widget build(BuildContext context) {
    final acc = ref.watch(mulikaAccountStateProvider);
    final photos = acc.photos;

    return DmsGlassScaffold(
      appBar: AppBar(
        title: Text('Saved Lost-Mode Photos (${photos.length})'),
        actions: [
          IconButton(
            tooltip: 'Refresh Photos',
            icon: acc.loadingPhotos
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: DmsColors.neonCyan,
                    ),
                  )
                : const Icon(Icons.refresh_rounded),
            onPressed: () {
              HapticFeedback.selectionClick();
              ref.read(mulikaAccountStateProvider.notifier).refreshPhotos();
            },
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          color: DmsColors.neonCyan,
          onRefresh: () =>
              ref.read(mulikaAccountStateProvider.notifier).refreshPhotos(),
          child: photos.isEmpty
              ? ListView(
                  padding: const EdgeInsets.all(DmsSpacing.lg),
                  children: [
                    const SizedBox(height: 48),
                    DmsGlassPanel(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        children: [
                          const Icon(
                            Icons.photo_camera_front_rounded,
                            size: 54,
                            color: DmsColors.neonCyan,
                          ),
                          const SizedBox(height: 14),
                          Text(
                            acc.loadingPhotos
                                ? 'Loading your saved Alert Mode photos...'
                                : 'No Lost-Mode Photos Yet',
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Photos are ONLY captured when your phone is triggered into Alert Mode (on trigger, movement, or screen interaction). Once uploaded, every photo appears right here whenever you log in.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 13,
                              height: 1.45,
                              color: DmsColors.slateGrey,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                )
              : GridView.builder(
                  padding: const EdgeInsets.all(DmsSpacing.md),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 0.78,
                  ),
                  itemCount: photos.length,
                  itemBuilder: (ctx, idx) {
                    final photo = photos[idx];
                    return _PhotoThumbnailTile(
                      photo: photo,
                      onTap: () => showRecoveryPhotoViewerDialog(context, photo),
                    );
                  },
                ),
        ),
      ),
    );
  }
}
