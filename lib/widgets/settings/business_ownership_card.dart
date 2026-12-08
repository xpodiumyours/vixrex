import 'package:flutter/material.dart';
import 'package:vixrex/repositories/business_ownership_repository.dart';
import 'package:vixrex/services/business_ownership_service.dart';
import 'package:vixrex/theme/app_colors.dart';
import 'package:vixrex/theme/app_text_styles.dart';
import 'package:vixrex/widgets/common/app_card.dart';

class BusinessOwnershipCard extends StatefulWidget {
  const BusinessOwnershipCard({
    super.key,
    this.storeSlugOverride,
    this.service,
  });

  final String? storeSlugOverride;
  final BusinessOwnershipService? service;

  @override
  State<BusinessOwnershipCard> createState() => _BusinessOwnershipCardState();
}

class _BusinessOwnershipCardState extends State<BusinessOwnershipCard> {
  late final BusinessOwnershipService _service =
      widget.service ?? BusinessOwnershipService();
  BusinessOwnershipStatus? _status;
  List<GoogleBusinessLocationCandidate> _candidates = const [];
  String? _error;
  bool _loading = true;
  bool _syncing = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final result = await _service.getStatus(
      preferredSlug: widget.storeSlugOverride,
    );
    if (!mounted) return;
    result.when(
      success: (status) => setState(() => _status = status),
      failure: (failure) => setState(() => _error = failure.message),
    );
    setState(() => _loading = false);
  }

  Future<void> _sync({String? locationName}) async {
    final status = _status;
    if (status == null || _syncing) return;
    setState(() => _syncing = true);
    final result = await _service.syncOneClick(
      status,
      locationName: locationName,
    );
    if (!mounted) return;
    setState(() => _syncing = false);
    result.when(
      success: (outcome) {
        if (outcome.requiresSelection && outcome.candidates.isNotEmpty) {
          setState(() => _candidates = outcome.candidates);
          return;
        }
        setState(() => _candidates = const []);
        final title = outcome.matchedLocationTitle;
        final label =
            title != null && title.trim().isNotEmpty
                ? '$title Google Haritalar ile eşitlendi.'
                : 'Google Haritalar ve vitrin tek tıkla eşitlendi.';
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(label)));
        _load();
      },
      failure: (failure) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(failure.message)));
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child:
          _loading
              ? const Center(
                child: SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
              )
              : Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Icon(
                        _status?.isVerified == true
                            ? Icons.verified_rounded
                            : Icons.storefront_rounded,
                        color:
                            _status?.isVerified == true
                                ? AppColors.success
                                : AppColors.primary,
                      ),
                      const SizedBox(width: 10),
                      const Expanded(
                        child: Text(
                          'Google Haritalar & İşletme Profili',
                          style: AppTextStyles.formLabel,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(_description, style: AppTextStyles.caption),
                  const SizedBox(height: 12),
                  if (_candidates.isNotEmpty) ...[
                    for (final branch in _candidates)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: OutlinedButton(
                          onPressed:
                              _syncing
                                  ? null
                                  : () => _sync(locationName: branch.name),
                          child: Text(
                            branch.address.isEmpty
                                ? branch.title
                                : '${branch.title} · ${branch.address}',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                  ] else if (_error != null)
                    OutlinedButton(
                      onPressed: _load,
                      child: const Text('Tekrar dene'),
                    )
                  else if (_status?.hasPublishedStore == true)
                    FilledButton.icon(
                      onPressed: _syncing ? null : () => _sync(),
                      icon:
                          _syncing
                              ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppColors.onPrimary,
                                ),
                              )
                              : const Icon(Icons.sync_rounded),
                      label: Text(
                        _status?.isVerified == true
                            ? 'Google Haritalar ile Yeniden Eşitle'
                            : 'Google Haritalar ile Tek Tık Eşitle',
                      ),
                    ),
                ],
              ),
    );
  }

  String get _description {
    if (_error != null) return _error!;
    if (_candidates.isNotEmpty) {
      return 'Eşitlemek istediğiniz Google İşletme şubesini seçin:';
    }
    if (_status?.isVerified == true) {
      return 'Google İşletme Profili doğrulandı ve Haritalar kartınıza vitrin '
          'bağlantınız eklendi.';
    }
    if (_status?.hasPublishedStore != true) {
      return 'Önce vitrininizi yayınlayın, ardından tek dokunuşla Google '
          'Haritalar kartınıza bağlayın.';
    }
    return 'Adres, çalışma saati ve vitrin bağlantınızı kopyala-yapıştır '
        'yapmadan tek dokunuşla Google Haritalar kartınıza yazar.';
  }
}
