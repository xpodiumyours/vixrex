class StorePublishSlugGenerator {
  const StorePublishSlugGenerator();

  String generateSlug(String name) {
    var slug = name.trim();
    if (slug.isEmpty) return 'magazaniz';

    const replacements = {
      'İ': 'i',
      'I': 'i',
      'Ç': 'c',
      'Ğ': 'g',
      'Ö': 'o',
      'Ş': 's',
      'Ü': 'u',
      'ç': 'c',
      'ğ': 'g',
      'ı': 'i',
      'ö': 'o',
      'ş': 's',
      'ü': 'u',
      'Â': 'a',
      'â': 'a',
      'Î': 'i',
      'î': 'i',
      'Û': 'u',
      'û': 'u',
    };

    replacements.forEach((source, target) {
      slug = slug.replaceAll(source, target);
    });

    slug = slug.replaceAll('\u0307', '').toLowerCase();
    slug = slug.replaceAll(RegExp(r'[^a-z0-9\s-]'), '');
    slug = slug.replaceAll(RegExp(r'\s+'), '-');
    slug = slug.replaceAll(RegExp(r'-+'), '-');
    slug = slug.replaceAll(RegExp(r'^-|-$'), '');

    return slug.isEmpty ? 'magazaniz' : slug;
  }
}
