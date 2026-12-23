BEGIN;

CREATE TEMP TABLE _vx_gorsel_eslesme (
  sonek text PRIMARY KEY,
  hedef_sonek text NOT NULL,
  baslik text NOT NULL
) ON COMMIT DROP;

INSERT INTO _vx_gorsel_eslesme (sonek, hedef_sonek, baslik) VALUES
  ('/giyim/product-1-68eaa9.jpg', '/giyim/product-1-68eaa9.jpg', 'Desenli Uzun Kollu Erkek Gömlek'),
  ('/giyim/product-2-030a80.jpg', '/giyim/product-2-030a80.jpg', 'Mavi Denim Kot Pantolon'),
  ('/giyim/product-3-40b9e3.jpg', '/giyim/product-3-40b9e3.jpg', 'Kırmızı Uzun Abiye Elbise'),
  ('/giyim/product-4-0f96d7.jpg', '/giyim/product-4-0f96d7.jpg', 'Çizgili Yüksek Bel Kumaş Pantolon'),
  ('/giyim/product-5-119484.jpg', '/giyim/product-5-119484.jpg', 'Güneş Gözlüğü ve Aksesuar Kombin Seti'),
  ('/giyim/product-7-136d04.jpg', '/giyim/product-7-136d04.jpg', 'Kemerli Mavi Mevsimlik Trençkot'),
  ('/giyim/product-8-45dd1d.jpg', '/giyim/product-8-45dd1d.jpg', 'Ekose Kışlık Yün Ceket'),
  ('/giyim/gallery-6-87f1fd.jpg', '/giyim/gallery-6-87f1fd.jpg', 'Lacivert Klasik Takım Elbise'),
  ('/giyim/cover-4-ca6ba1.jpg', '/giyim/cover-4-ca6ba1.jpg', 'Deri Bot ve Kemer Kombin Seti'),
  ('/giyim/cover-5-6ab652.jpg', '/giyim/cover-5-6ab652.jpg', 'Tüvit Mevsimlik Erkek Ceket'),
  ('/giyim/cover-6-be9319.jpg', '/giyim/cover-6-be9319.jpg', 'Pamuklu Beyaz ve Çizgili Tişört Seti'),
  ('/butik/product-1-e2382f.jpg', '/butik/product-1-e2382f.jpg', 'Çelik Kordonlu Klasik Kol Saati'),
  ('/butik/product-2-0ec1ae.jpg', '/butik/product-2-0ec1ae.jpg', 'Krem Örgü Triko Kazak Seti'),
  ('/butik/product-4-d1c245.jpg', '/butik/product-4-d1c245.jpg', 'Metal Çerçeveli Güneş Gözlüğü'),
  ('/butik/product-5-df9c81.jpg', '/butik/product-5-df9c81.jpg', 'Süet Günlük Spor Ayakkabı'),
  ('/butik/product-6-e6695a.jpg', '/butik/product-6-e6695a.jpg', 'Siyah Fermuarlı Deri Ceket'),
  ('/butik/product-7-47f047.jpg', '/butik/product-7-47f047.jpg', 'Sezonluk Gömlek Seçkisi'),
  ('/butik/product-8-c7d788.jpg', '/butik/product-8-c7d788.jpg', 'Minimalist Askı Koleksiyonu'),
  ('/butik/product-9-8c120b.jpg', '/butik/product-9-8c120b.jpg', 'Pamuklu Günlük Tişört Seçkisi'),
  ('/butik/product-10-0d43ef.jpg', '/butik/product-10-0d43ef.jpg', 'Deri Bot ve Kemer Kombin Seti'),
  ('/gida/product-1-c718d1.jpg', '/gida/gallery-1-6c3427.jpg', 'Taze Seçki Mevsim Meyveleri'),
  ('/gida/product-2-4985ba.jpg', '/gida/product-2-4985ba.jpg', 'Soğuk Kutu İçecek (330 ml)'),
  ('/gida/product-3-f0e6dc.jpg', '/gida/product-3-f0e6dc.jpg', 'Özel Seçki Sütlü Çikolata Kutusu'),
  ('/gida/cover-2-736af8.jpg', '/gida/cover-2-736af8.jpg', 'Günlük Taze Manav Sebze Paketi'),
  ('/gida/gallery-1-6c3427.jpg', '/gida/gallery-1-6c3427.jpg', 'Taze Seçki Mevsim Meyveleri'),
  ('/gida/gallery-2-45457c.jpg', '/gida/gallery-2-45457c.jpg', 'Soğuk Kutu İçecek (6''lı Paket)'),
  ('/gida/gallery-3-7b46e4.jpg', '/gida/gallery-3-7b46e4.jpg', 'Özel Seçki Sütlü Çikolata Kutusu'),
  ('/gida/cover-4-5bc8a3.jpg', '/gida/cover-4-5bc8a3.jpg', 'Zengin Kahvaltılık ve Doğal Ürün Paketi'),
  ('/gida/cover-5-7510f9.jpg', '/gida/cover-5-7510f9.jpg', 'Tereyağlı Taze Kruvasan Paketi'),
  ('/kozmetik/product-1-a0725d.jpg', '/kozmetik/product-1-a0725d.jpg', 'Profesyonel Makyaj Fırça Seti'),
  ('/kozmetik/product-2-fca316.jpg', '/kozmetik/product-2-fca316.jpg', 'Çiçeksi Kadın Parfüm (100 ml)'),
  ('/kozmetik/product-3-0cdaab.jpg', '/kozmetik/gallery-5-4efac3.jpg', 'Çoklu Göz Farı ve Makyaj Paleti'),
  ('/dekorasyon/product-1-8f6ceb.jpg', '/dekorasyon/product-1-8f6ceb.jpg', 'Modern Köşe Koltuk Takımı'),
  ('/dekorasyon/product-2-c2edd0.jpg', '/dekorasyon/product-2-c2edd0.jpg', 'Minimalist Sarkıt Tavan Aydınlatması'),
  ('/dekorasyon/product-3-b041e8.jpg', '/dekorasyon/product-3-b041e8.jpg', 'Sarı Kadife Tekli Berjer Koltuk'),
  ('/dekorasyon/product-4-a4c318.jpg', '/dekorasyon/product-4-a4c318.jpg', 'Seramik Saksıda Salon Bitkisi'),
  ('/dekorasyon/product-5-6a2a01.jpg', '/dekorasyon/product-5-6a2a01.jpg', 'Örgü Dokulu Koltuk Şalı ve Kırlent'),
  ('/elektronik/product-1-c50a72.jpg', '/elektronik/product-1-c50a72.jpg', 'Akıllı Telefon Ekran Koruyucu Cam'),
  ('/elektronik/product-2-32129d.jpg', '/elektronik/product-2-32129d.jpg', 'Şarj Kutulu TWS Kablosuz Kulaklık'),
  ('/elektronik/product-3-5c50d9.jpg', '/elektronik/product-3-5c50d9.jpg', 'Nabız Ölçerli Akıllı Kol Saati'),
  ('/elektronik/product-4-51e153.jpg', '/elektronik/product-4-51e153.jpg', 'Oyuncu Bilgisayar ve Monitör Seti'),
  ('/elektronik/product-5-2271c9.jpg', '/elektronik/product-5-2271c9.jpg', 'Kablosuz Ergonomik Oyuncu Mouse'),
  ('/kirtasiye/product-1-ee7f78.jpg', '/kirtasiye/product-1-ee7f78.jpg', 'Spiralli Çizgili Defter ve Kalem Seti'),
  ('/kirtasiye/product-2-9eec80.jpg', '/kirtasiye/gallery-5-832a3f.jpg', '24''lü Kuru Boya Kalem Seti'),
  ('/kirtasiye/product-3-859d28.jpg', '/kirtasiye/product-3-859d28.jpg', 'Klasik Okuma ve Edebiyat Kitabı'),
  ('/kirtasiye/product-5-d0658f.jpg', '/kirtasiye/product-5-d0658f.jpg', 'Ciltli Kültür Kitapları Seçkisi');

UPDATE public.category_image_templates
SET image_url = 'https://cdn.vixrex.com/category-templates/butik/gallery-10-9f8f7b.jpg',
    thumbnail_url = 'https://cdn.vixrex.com/category-templates/butik/gallery-10-9f8f7b.jpg',
    title = 'Kırmızı Deri Omuz Çantası',
    updated_at = now()
WHERE category_key = 'butik'
  AND image_url ILIKE '%unsplash%';

UPDATE public.category_image_templates
SET is_active = false,
    updated_at = now()
WHERE is_active = true
  AND image_url LIKE ANY (ARRAY[
    '%/kozmetik/cover-1-b784d7.jpg',
    '%/kozmetik/cover-3-423ab1.jpg',
    '%/kozmetik/cover-4-e80f64.jpg',
    '%/kozmetik/cover-5-ea3901.jpg',
    '%/kozmetik/gallery-4-98f329.jpg',
    '%/elektronik/cover-1-51a3b5.jpg',
    '%/gida/product-4-9c1593.jpg',
    '%/gida/product-5-e4141f.jpg',
    '%/kirtasiye/gallery-4-50fd84.jpg'
  ]);

UPDATE public.category_image_templates
SET display_order = 1,
    title = 'Kişisel Bakım ve Makyaj Reyonu',
    updated_at = now()
WHERE image_url LIKE '%/kozmetik/cover-2-fbb6b3.jpg';

UPDATE public.category_image_templates
SET display_order = 1,
    title = 'Kablosuz Ses ve Mobil Aksesuar',
    updated_at = now()
WHERE image_url LIKE '%/elektronik/cover-3-3837b6.jpg';

UPDATE public.category_image_templates c
SET title = e.baslik,
    image_url = left(c.image_url, length(c.image_url) - length(e.sonek)) || e.hedef_sonek,
    thumbnail_url = CASE
      WHEN e.hedef_sonek = e.sonek THEN c.thumbnail_url
      WHEN c.thumbnail_url LIKE '%' || e.sonek
        THEN left(c.thumbnail_url, length(c.thumbnail_url) - length(e.sonek)) || e.hedef_sonek
      ELSE c.thumbnail_url
    END,
    updated_at = now()
FROM _vx_gorsel_eslesme e
WHERE c.image_url LIKE '%' || e.sonek
  AND (
    c.title IS DISTINCT FROM e.baslik
    OR e.hedef_sonek IS DISTINCT FROM e.sonek
  );

WITH sirali AS (
  SELECT id,
         category_label,
         image_type,
         row_number() OVER (
           PARTITION BY category_key, image_type
           ORDER BY display_order, id
         ) AS rn
  FROM public.category_image_templates
  WHERE is_active = true
    AND (title ILIKE '%Örnek%' OR title ILIKE '%Ornek%')
)
UPDATE public.category_image_templates c
SET title = s.category_label
      || CASE WHEN s.image_type = 'cover' THEN ' Vitrin Kapağı ' ELSE ' Reyon Görseli ' END
      || s.rn::text,
    updated_at = now()
FROM sirali s
WHERE c.id = s.id;

DO $$
DECLARE
  v_demo_trigger_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'protect_landing_demo_stores'
      AND tgrelid = 'public.stores'::regclass
      AND NOT tgisinternal
  ) INTO v_demo_trigger_exists;

  IF v_demo_trigger_exists THEN
    EXECUTE 'ALTER TABLE public.stores DISABLE TRIGGER protect_landing_demo_stores';
  END IF;

  BEGIN
    UPDATE public.stores
    SET is_published = false
    WHERE is_demo = true
      AND user_id IS NULL
      AND slug LIKE 'kiralik-%'
      AND slug <> 'demo-teknofix'
      AND is_published = true
      AND (
        kategori IN ('Kuaför', 'Kafe / Lokanta', 'Teknik Servis', 'kuafor', 'kafe_lokanta', 'teknik_servis')
        OR slug IN ('kiralik-gida-sarkuteri', 'kiralik-gida-kuruyemis')
      );
  EXCEPTION WHEN OTHERS THEN
    IF v_demo_trigger_exists THEN
      EXECUTE 'ALTER TABLE public.stores ENABLE TRIGGER protect_landing_demo_stores';
    END IF;
    RAISE;
  END;

  IF v_demo_trigger_exists THEN
    EXECUTE 'ALTER TABLE public.stores ENABLE TRIGGER protect_landing_demo_stores';
  END IF;
END;
$$;

DELETE FROM public.products p
USING public.stores s
WHERE p.store_id = s.id
  AND s.slug = 'kiralik-aymira-giyim'
  AND s.is_demo = true
  AND s.user_id IS NULL
  AND p.price_amount IS NULL
  AND (
    SELECT count(*)
    FROM public.products q
    WHERE q.store_id = s.id
      AND q.price_amount IS NOT NULL
      AND q.is_active = true
  ) >= 6;

DO $$
DECLARE
  v_magaza record;
  v_urun record;
  v_adaylar text[];
  v_yedek text[];
  v_kullanilan text[];
  v_yeni text[];
  v_birincil text;
  v_aday text;
  v_giyim_genel_yedek text[] := ARRAY[
    'https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-2-030a80.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-3-40b9e3.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-4-0f96d7.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-5-119484.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-7-136d04.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-8-45dd1d.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-2-69582d.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-4-ca6ba1.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-5-6ab652.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-6-be9319.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-1-5cf119.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-2-74a618.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-4-8ebb75.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-5-274039.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-6-87f1fd.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-8-1e3bd7.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-3-6ce3d3.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-4-1748b5.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-5-897bf0.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-7-0cc974.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-8-6f5d2a.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-9-e103f9.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-10-02cc44.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-1-258715.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-2-beff11.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-3-cc0698.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-5-1ac861.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-7-6c3568.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-8-c4536e.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-10-9f8f7b.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-1-e2382f.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-2-0ec1ae.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-4-d1c245.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-6-e6695a.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-7-47f047.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-10-0d43ef.jpg'
  ];
  v_erkek_yedek text[] := ARRAY[
    'https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-6-be9319.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-2-030a80.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-10-0d43ef.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-5-6ab652.jpg',
    'https://cdn.vixrex.com/category-templates/butik/cover-10-02cc44.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/cover-4-ca6ba1.jpg',
    'https://cdn.vixrex.com/category-templates/butik/gallery-7-6c3568.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/product-8-45dd1d.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-6-e6695a.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-8-1e3bd7.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-2-74a618.jpg',
    'https://cdn.vixrex.com/category-templates/giyim/gallery-6-87f1fd.jpg',
    'https://cdn.vixrex.com/category-templates/butik/product-1-e2382f.jpg'
  ];
  v_manav_yedek text[] := ARRAY[
    'https://cdn.vixrex.com/category-templates/gida/cover-2-736af8.jpg',
    'https://cdn.vixrex.com/category-templates/gida/gallery-1-6c3427.jpg',
    'https://cdn.vixrex.com/category-templates/gida/product-1-c718d1.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg'
  ];
  v_market_yedek text[] := ARRAY[
    'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg',
    'https://cdn.vixrex.com/category-templates/gida/gallery-3-7b46e4.jpg',
    'https://cdn.vixrex.com/category-templates/gida/product-2-4985ba.jpg',
    'https://cdn.vixrex.com/category-templates/gida/gallery-2-45457c.jpg'
  ];
BEGIN
  FOR v_magaza IN
    SELECT s.id, s.slug, s.kategori
    FROM public.stores s
    WHERE s.is_demo = true
      AND s.user_id IS NULL
      AND s.is_published = true
      AND s.slug LIKE 'kiralik-%'
      AND s.slug NOT IN ('demo-teknofix', 'kiralik-gida')
      AND (
        s.kategori IN ('Giyim', 'Butik', 'giyim', 'butik')
        OR s.slug IN ('kiralik-gida-manav', 'kiralik-gida-market')
      )
    ORDER BY s.slug
  LOOP
    v_kullanilan := ARRAY[]::text[];

    IF v_magaza.slug = 'kiralik-gida-manav' THEN
      v_yedek := v_manav_yedek;
    ELSIF v_magaza.slug = 'kiralik-gida-market' THEN
      v_yedek := v_market_yedek;
    ELSIF v_magaza.slug = 'kiralik-giyim-erkek' THEN
      v_yedek := v_erkek_yedek;
    ELSE
      v_yedek := v_giyim_genel_yedek;
    END IF;

    FOR v_urun IN
      SELECT p.id, p.name, p.image_urls
      FROM public.products p
      WHERE p.store_id = v_magaza.id
        AND p.is_active = true
      ORDER BY p.sort_order NULLS LAST, p.slug, p.id
    LOOP
      IF v_magaza.slug = 'kiralik-gida-manav' THEN
        IF v_urun.name ILIKE '%domates%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/gida/cover-2-736af8.jpg',
            'https://cdn.vixrex.com/category-templates/gida/product-1-c718d1.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg'
          ];
        ELSIF v_urun.name ILIKE '%elma%' OR v_urun.name ILIKE '%muz%' OR v_urun.name ILIKE '%meyve%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/gida/gallery-1-6c3427.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg',
            'https://cdn.vixrex.com/category-templates/gida/product-1-c718d1.jpg'
          ];
        ELSE
          v_adaylar := v_manav_yedek;
        END IF;
      ELSIF v_magaza.slug = 'kiralik-gida-market' THEN
        IF v_urun.name ILIKE '%maden suyu%'
          OR v_urun.name ILIKE '%soğuk çay%'
          OR v_urun.name ILIKE '%içecek%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/gida/product-2-4985ba.jpg',
            'https://cdn.vixrex.com/category-templates/gida/gallery-2-45457c.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg'
          ];
        ELSE
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg',
            'https://cdn.vixrex.com/category-templates/gida/gallery-3-7b46e4.jpg'
          ];
        END IF;
      ELSE
        IF v_urun.name ILIKE '%kartlık%' OR v_urun.name ILIKE '%cüzdan%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/butik/cover-10-02cc44.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/cover-4-ca6ba1.jpg',
            'https://cdn.vixrex.com/category-templates/butik/product-10-0d43ef.jpg'
          ];
        ELSIF v_urun.name ILIKE '%sırt çantası%' OR v_urun.name ILIKE '%spor çantası%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/butik/cover-8-6f5d2a.jpg',
            'https://cdn.vixrex.com/category-templates/butik/gallery-10-9f8f7b.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/product-5-119484.jpg'
          ];
        ELSIF v_urun.name ILIKE '%çanta%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/butik/gallery-10-9f8f7b.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/product-5-119484.jpg',
            'https://cdn.vixrex.com/category-templates/butik/cover-8-6f5d2a.jpg'
          ];
        ELSIF v_urun.name ILIKE '%trenç%' OR v_urun.name ILIKE '%yağmurluk%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/giyim/product-7-136d04.jpg',
            'https://cdn.vixrex.com/category-templates/butik/cover-5-897bf0.jpg',
            'https://cdn.vixrex.com/category-templates/butik/cover-7-0cc974.jpg'
          ];
        ELSIF v_urun.name ILIKE '%ceket%' AND v_urun.name NOT ILIKE '%takım%' THEN
          IF v_magaza.slug = 'kiralik-giyim-erkek' THEN
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/cover-5-6ab652.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/product-8-45dd1d.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-6-e6695a.jpg'
            ];
          ELSE
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/product-8-45dd1d.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-6-e6695a.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/cover-5-6ab652.jpg'
            ];
          END IF;
        ELSIF v_urun.name ILIKE '%triko%' OR v_urun.name ILIKE '%hırka%' OR v_urun.name ILIKE '%pijama%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/butik/product-2-0ec1ae.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/gallery-4-8ebb75.jpg',
            'https://cdn.vixrex.com/category-templates/butik/gallery-5-1ac861.jpg'
          ];
        ELSIF v_urun.name ILIKE '%salopet%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/giyim/cover-2-69582d.jpg',
            'https://cdn.vixrex.com/category-templates/butik/gallery-3-cc0698.jpg',
            'https://cdn.vixrex.com/category-templates/butik/cover-3-6ce3d3.jpg'
          ];
        ELSIF v_urun.name ILIKE '%elbise%'
          OR v_urun.name ILIKE '%abiye%'
          OR v_urun.name ILIKE '%midi%'
          OR v_urun.name ILIKE '%takım%'
          OR v_urun.name ILIKE '%tunik%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/giyim/product-3-40b9e3.jpg',
            'https://cdn.vixrex.com/category-templates/butik/gallery-1-258715.jpg',
            'https://cdn.vixrex.com/category-templates/butik/gallery-3-cc0698.jpg',
            'https://cdn.vixrex.com/category-templates/butik/cover-3-6ce3d3.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/cover-2-69582d.jpg'
          ];
        ELSIF v_urun.name ILIKE '%gömlek%' AND v_urun.name NOT ILIKE '%elbise%' THEN
          IF v_magaza.slug = 'kiralik-giyim-erkek' THEN
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg',
              'https://cdn.vixrex.com/category-templates/butik/gallery-7-6c3568.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/cover-5-6ab652.jpg'
            ];
          ELSE
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/butik/gallery-5-1ac861.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-7-47f047.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg'
            ];
          END IF;
        ELSIF v_urun.name ILIKE '%pantolon%'
          OR v_urun.name ILIKE '%jean%'
          OR v_urun.name ILIKE '%chino%'
          OR v_urun.name ILIKE '%eşofman%'
          OR v_urun.name ILIKE '%tayt%' THEN
          IF v_magaza.slug = 'kiralik-giyim-erkek' THEN
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/product-2-030a80.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-10-0d43ef.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/cover-4-ca6ba1.jpg'
            ];
          ELSIF v_magaza.slug IN ('kiralik-giyim-spor', 'kiralik-giyim-cocuk') THEN
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/gallery-5-274039.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/product-4-0f96d7.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/product-2-030a80.jpg'
            ];
          ELSE
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/product-4-0f96d7.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/product-2-030a80.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-10-0d43ef.jpg'
            ];
          END IF;
        ELSIF v_urun.name ILIKE '%tişört%' OR v_urun.name ILIKE '%sweatshirt%' OR v_urun.name ILIKE '%hoodie%' THEN
          IF v_magaza.slug = 'kiralik-giyim-erkek' THEN
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/cover-6-be9319.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/gallery-8-1e3bd7.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/gallery-2-74a618.jpg'
            ];
          ELSE
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/giyim/gallery-8-1e3bd7.jpg',
              'https://cdn.vixrex.com/category-templates/butik/gallery-8-c4536e.jpg',
              'https://cdn.vixrex.com/category-templates/butik/cover-9-e103f9.jpg',
              'https://cdn.vixrex.com/category-templates/butik/cover-4-1748b5.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/gallery-2-74a618.jpg'
            ];
          END IF;
        ELSIF v_urun.name ILIKE '%fular%'
          OR v_urun.name ILIKE '%şal%'
          OR v_urun.name ILIKE '%kemer%'
          OR v_urun.name ILIKE '%kolye%'
          OR v_urun.name ILIKE '%küpe%'
          OR v_urun.name ILIKE '%şapka%'
          OR v_urun.name ILIKE '%havlu%' THEN
          IF v_magaza.slug = 'kiralik-giyim-erkek' THEN
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/butik/gallery-2-beff11.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-4-d1c245.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-1-e2382f.jpg'
            ];
          ELSE
            v_adaylar := ARRAY[
              'https://cdn.vixrex.com/category-templates/butik/gallery-2-beff11.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-4-d1c245.jpg',
              'https://cdn.vixrex.com/category-templates/butik/product-1-e2382f.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/cover-7-8e7773.jpg',
              'https://cdn.vixrex.com/category-templates/giyim/gallery-1-5cf119.jpg'
            ];
          END IF;
        ELSE
          v_adaylar := v_yedek;
        END IF;
      END IF;

      v_birincil := NULL;
      FOREACH v_aday IN ARRAY v_adaylar LOOP
        IF NOT (v_aday = ANY (v_kullanilan)) THEN
          v_birincil := v_aday;
          EXIT;
        END IF;
      END LOOP;

      IF v_birincil IS NULL THEN
        FOREACH v_aday IN ARRAY v_yedek LOOP
          IF NOT (v_aday = ANY (v_kullanilan)) THEN
            v_birincil := v_aday;
            EXIT;
          END IF;
        END LOOP;
      END IF;

      IF v_birincil IS NULL THEN
        v_birincil := v_adaylar[1];
      END IF;

      v_yeni := ARRAY[v_birincil];

      FOREACH v_aday IN ARRAY v_adaylar LOOP
        IF array_length(v_yeni, 1) >= 3 THEN
          EXIT;
        END IF;
        IF NOT (v_aday = ANY (v_yeni)) THEN
          v_yeni := v_yeni || v_aday;
        END IF;
      END LOOP;

      FOREACH v_aday IN ARRAY v_yedek LOOP
        IF array_length(v_yeni, 1) >= 3 THEN
          EXIT;
        END IF;
        IF NOT (v_aday = ANY (v_yeni)) THEN
          v_yeni := v_yeni || v_aday;
        END IF;
      END LOOP;

      IF v_urun.image_urls IS DISTINCT FROM to_jsonb(v_yeni) THEN
        UPDATE public.products
        SET image_urls = to_jsonb(v_yeni)
        WHERE id = v_urun.id;
      END IF;

      v_kullanilan := v_kullanilan || v_yeni[1];
    END LOOP;
  END LOOP;
END;
$$;

COMMIT;
