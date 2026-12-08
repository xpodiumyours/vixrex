import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:vixrex/theme/app_colors.dart';

class OcrScannerWidget extends StatelessWidget {
  final Function(Uint8List imageBytes) onImageSelected;
  final void Function(Uint8List fileBytes, String fileName)? onDocumentSelected;
  final String scanMode;

  const OcrScannerWidget({
    super.key,
    required this.onImageSelected,
    this.onDocumentSelected,
    this.scanMode = 'receipt',
  });

  @override
  Widget build(BuildContext context) {
    final isShelf = scanMode == 'shelf_label';
    final isInvoice = scanMode == 'invoice';
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppColors.radius16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          Icon(
            isShelf ? Icons.label_outline_rounded : Icons.receipt_long_rounded,
            size: 48,
            color: AppColors.primary,
          ),
          const SizedBox(height: 12),
          Text(
            isShelf
                ? 'Raf veya Fiyat Etiketi Çekin'
                : 'Fatura Fotoğrafı Çekin veya PDF Seçin',
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: AppColors.darkText,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 8),
          Text(
            isShelf
                ? 'Sarı/beyaz etiketler ve ürünler eşleştirilecek'
                : 'WhatsApp\'tan "Paylaş - Vixrex" diyebilir, fotoğraf '
                    'çekebilir veya PDF e-fatura yükleyebilirsiniz',
            style: const TextStyle(fontSize: 13, color: AppColors.mutedText),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _buildButton(
                  icon: Icons.camera_alt_rounded,
                  label: 'Fotoğraf Çek',
                  onTap: () => _pickImage(context, ImageSource.camera),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _buildButton(
                  icon: Icons.photo_library_rounded,
                  label: 'Galeriden Seç',
                  onTap: () => _pickImage(context, ImageSource.gallery),
                ),
              ),
            ],
          ),
          if (isInvoice) ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => _pickDocument(context),
                icon: const Icon(
                  Icons.picture_as_pdf_rounded,
                  size: 20,
                  color: AppColors.primary,
                ),
                label: const Text('PDF E-Fatura / Belge Seç'),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildButton({
    required IconData icon,
    required String label,
    required VoidCallback onTap,
  }) {
    return ElevatedButton.icon(
      onPressed: onTap,
      icon: Icon(icon, size: 20),
      label: Text(label),
      style: ElevatedButton.styleFrom(
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        padding: const EdgeInsets.symmetric(vertical: 14),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppColors.radius12),
        ),
      ),
    );
  }

  Future<void> _pickImage(BuildContext context, ImageSource source) async {
    try {
      final picker = ImagePicker();
      final pickedFile = await picker.pickImage(
        source: source,
        maxWidth: 2000,
        maxHeight: 2000,
        imageQuality: 85,
      );

      if (pickedFile != null) {
        final bytes = await pickedFile.readAsBytes();
        onImageSelected(bytes);
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Fotoğraf seçilirken hata oluştu: $e'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  Future<void> _pickDocument(BuildContext context) async {
    try {
      final picked = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
        withData: true,
      );
      if (picked == null || picked.files.isEmpty) return;
      final file = picked.files.first;
      final bytes = file.bytes;
      if (bytes == null || bytes.isEmpty) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Seçilen PDF dosyası okunamadı.'),
              backgroundColor: AppColors.error,
            ),
          );
        }
        return;
      }
      if (bytes.length > 4 * 1024 * 1024) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Fatura dosyası en fazla 4 MB olabilir.'),
              backgroundColor: AppColors.error,
            ),
          );
        }
        return;
      }
      final name = file.name.trim().isEmpty ? 'fatura.pdf' : file.name.trim();
      if (onDocumentSelected != null) {
        onDocumentSelected!(bytes, name);
      } else {
        onImageSelected(bytes);
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Belge seçilirken hata oluştu: $e'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }
}
