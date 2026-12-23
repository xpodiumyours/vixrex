BEGIN;

CREATE TEMP TABLE _vx_gorsel_eslesme (
  sonek text PRIMARY KEY,
  baslik text NOT NULL
) ON COMMIT DROP;

INSERT INTO _vx_gorsel_eslesme (sonek, baslik) VALUES
  ('/giyim/product-1-68eaa9.jpg', 'Desenli Uzun Kollu Erkek Gömlek'),
  ('/giyim/product-2-030a80.jpg', 'Mavi Denim Kot Pantolon'),
  ('/giyim/product-3-40b9e3.jpg', 'Kırmızı Uzun Abiye Elbise'),
  ('/giyim/product-4-0f96d7.jpg', 'Çizgili Yüksek Bel Kumaş Pantolon'),
  ('/giyim/product-5-119484.jpg', 'Güneş Gözlüğü ve Aksesuar Kombin Seti'),
  ('/giyim/product-7-136d04.jpg', 'Kemerli Mavi Mevsimlik Trençkot'),
  ('/giyim/product-8-45dd1d.jpg', 'Ekose Kışlık Yün Ceket'),
  ('/giyim/gallery-6-87f1fd.jpg', 'Lacivert Klasik Takım Elbise'),
  ('/giyim/cover-4-ca6ba1.jpg', 'Deri Bot ve Kemer Kombin Seti'),
  ('/giyim/cover-5-6ab652.jpg', 'Tüvit Mevsimlik Erkek Ceket'),
  ('/giyim/cover-6-be9319.jpg', 'Pamuklu Beyaz ve Çizgili Tişört Seti'),
  ('/butik/product-1-e2382f.jpg', 'Çelik Kordonlu Klasik Kol Saati'),
  ('/butik/product-2-0ec1ae.jpg', 'Krem Örgü Triko Kazak Seti'),
  ('/butik/product-4-d1c245.jpg', 'Metal Çerçeveli Güneş Gözlüğü'),
  ('/butik/product-5-df9c81.jpg', 'Süet Günlük Spor Ayakkabı'),
  ('/butik/product-6-e6695a.jpg', 'Siyah Fermuarlı Deri Ceket'),
  ('/butik/product-7-47f047.jpg', 'Sezonluk Gömlek Seçkisi'),
  ('/butik/product-8-c7d788.jpg', 'Minimalist Askı Koleksiyonu'),
  ('/butik/product-9-8c120b.jpg', 'Pamuklu Günlük Tişört Seçkisi'),
  ('/butik/product-10-0d43ef.jpg', 'Deri Bot ve Kemer Kombin Seti'),
  ('/gida/product-1-c718d1.jpg', 'Mevsim Meyveleri Paketi'),
  ('/gida/product-2-4985ba.jpg', 'Soğuk Kutu İçecek'),
  ('/gida/product-3-f0e6dc.jpg', 'El Yapımı Madlen Çikolata'),
  ('/gida/gallery-1-6c3427.jpg', 'Taze Seçki Mevsim Meyveleri'),
  ('/gida/gallery-2-45457c.jpg', 'Soğuk İçecek Reyonu'),
  ('/gida/gallery-3-7b46e4.jpg', 'Çikolata & Şekerleme'),
  ('/gida/cover-4-5bc8a3.jpg', 'Zengin Kahvaltılık ve Doğal Ürün Paketi'),
  ('/kozmetik/cover-2-fbb6b3.jpg', 'Kişisel Bakım & Makyaj Reyonu'),
  ('/kozmetik/product-1-a0725d.jpg', 'Makyaj Fırça Seti'),
  ('/kozmetik/product-2-fca316.jpg', 'Çiçeksi Kadın Parfümü'),
  ('/kozmetik/product-3-0cdaab.jpg', 'Mat Likit Ruj'),
  ('/kozmetik/gallery-1-d84453.jpg', 'Profesyonel Fırça & Pudra'),
  ('/kozmetik/gallery-2-b25b00.jpg', 'Kalıcı Dudak Makyajı'),
  ('/kozmetik/gallery-3-91e3a4.jpg', 'Özel Parfüm Koleksiyonu'),
  ('/kozmetik/gallery-5-4efac3.jpg', 'Göz Farı ve Makyaj Paleti'),
  ('/dekorasyon/product-1-8f6ceb.jpg', 'Modern Köşe Koltuk Takımı'),
  ('/dekorasyon/product-2-c2edd0.jpg', 'Minimalist Sarkıt Tavan Aydınlatması'),
  ('/dekorasyon/product-3-b041e8.jpg', 'Sarı Kadife Tekli Berjer Koltuk'),
  ('/dekorasyon/product-4-a4c318.jpg', 'Seramik Saksıda Salon Bitkisi'),
  ('/dekorasyon/product-5-6a2a01.jpg', 'Örgü Dokulu Koltuk Şalı ve Kırlent'),
  ('/dekorasyon/gallery-5-e6bd5b.jpg', 'Doğal Ahşap Duvar Saati & Lamba'),
  ('/dekorasyon/gallery-4-740916.jpg', 'Metal Gövdedeli Salon Lambaderi'),
  ('/elektronik/cover-3-3837b6.jpg', 'Kablosuz Ses ve Mobil Aksesuar'),
  ('/elektronik/product-1-c50a72.jpg', 'Telefon Ekran Koruyucu & Kılıf'),
  ('/elektronik/product-2-32129d.jpg', 'Kablosuz TWS Kulaklık'),
  ('/elektronik/product-3-5c50d9.jpg', 'Akıllı Saat'),
  ('/elektronik/product-4-51e153.jpg', 'Oyuncu Monitör & Ekipman'),
  ('/elektronik/product-5-2271c9.jpg', 'Kablosuz Ergonomik Mouse'),
  ('/elektronik/gallery-4-3916e4.jpg', 'Kafa Üstü Bluetooth Kulaklık'),
  ('/elektronik/gallery-5-76d810.jpg', 'Masaüstü All-in-One Monitör'),
  ('/kirtasiye/product-1-ee7f78.jpg', 'Spiralli Proje Defteri ve Kalem Seti'),
  ('/kirtasiye/gallery-5-832a3f.jpg', '24''lü Kuru Boya Kalemi Seti'),
  ('/kirtasiye/product-2-9eec80.jpg', 'Dereceli Karakalem Eskiz Kalemi'),
  ('/kirtasiye/product-3-859d28.jpg', 'Ciltli Akademik Planlayıcı Ajanda'),
  ('/kirtasiye/product-5-d0658f.jpg', 'Klasik Okuma Kitapları Seçkisi'),
  ('/kirtasiye/gallery-4-50fd84.jpg', 'İllüstrasyon Çizim ve Poster Defteri');

UPDATE public.category_image_templates c
SET title = e.baslik,
    updated_at = now()
FROM _vx_gorsel_eslesme e
WHERE c.image_url LIKE '%' || e.sonek
  AND c.title IS DISTINCT FROM e.baslik;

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
    '%/gida/cover-5-7510f9.jpg'
  ]);

DO $$
DECLARE
  v_kategori text;
  v_satir record;
  v_havuz text[];
  v_kullanilan text[];
  v_hedef text;
  v_ek text[];
BEGIN
  FOREACH v_kategori IN ARRAY ARRAY['giyim', 'butik', 'gida', 'kozmetik', 'dekorasyon', 'elektronik', 'kirtasiye'] LOOP
    v_ek := CASE v_kategori
      WHEN 'giyim' THEN ARRAY['gallery-1-5cf119.jpg', 'gallery-2-74a618.jpg', 'product-5-119484.jpg']
      WHEN 'butik' THEN ARRAY['gallery-1-258715.jpg', 'gallery-2-beff11.jpg', 'product-4-d1c245.jpg']
      WHEN 'gida' THEN ARRAY['product-1-c718d1.jpg', 'gallery-5-35b6e3.jpg', 'cover-4-5bc8a3.jpg']
      WHEN 'kozmetik' THEN ARRAY['gallery-2-b25b00.jpg', 'gallery-3-91e3a4.jpg', 'product-3-0cdaab.jpg']
      WHEN 'dekorasyon' THEN ARRAY['gallery-1-3c3210.jpg', 'gallery-2-fe7faf.jpg', 'product-4-a4c318.jpg']
      WHEN 'elektronik' THEN ARRAY['gallery-1-e028e5.jpg', 'gallery-2-024b62.jpg', 'product-1-c50a72.jpg']
      ELSE ARRAY['gallery-1-49037e.jpg', 'gallery-2-5d4c5e.jpg', 'product-1-ee7f78.jpg']
    END;

    SELECT array_agg(DISTINCT 'https://cdn.vixrex.com/category-templates/' || v_kategori || '/' || x.dosya)
    INTO v_havuz
    FROM (
      SELECT regexp_replace(c.image_url, '^.*/category-templates/[^/]+/', '') AS dosya
      FROM public.category_image_templates c
      WHERE c.category_key = v_kategori
        AND c.image_url LIKE '%/category-templates/' || v_kategori || '/%'
      UNION
      SELECT u
      FROM unnest(v_ek) AS u
    ) x
    WHERE x.dosya ~ '^[^/]+\.(jpg|jpeg|png|webp)$';

    IF v_havuz IS NULL THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % icin R2 havuzu bos', v_kategori;
    END IF;

    FOR v_satir IN
      SELECT c.id, c.category_key, c.image_type, c.image_url
      FROM public.category_image_templates c
      WHERE c.category_key = v_kategori
        AND (c.image_url ILIKE '%unsplash%' OR c.thumbnail_url ILIKE '%unsplash%' OR c.source_url ILIKE '%unsplash%')
      ORDER BY c.image_type, c.display_order, c.id
    LOOP
      SELECT array_agg(DISTINCT c.image_url)
      INTO v_kullanilan
      FROM public.category_image_templates c
      WHERE c.category_key = v_satir.category_key
        AND c.image_type = v_satir.image_type
        AND c.image_url IS NOT NULL
        AND c.id <> v_satir.id;

      IF v_kullanilan IS NULL THEN
        v_kullanilan := ARRAY[]::text[];
      END IF;

      v_hedef := NULL;
      IF v_satir.image_url LIKE 'https://cdn.vixrex.com/category-templates/' || v_kategori || '/%' THEN
        v_hedef := v_satir.image_url;
      ELSIF v_satir.image_url LIKE '%/category-templates/' || v_kategori || '/%' THEN
        v_hedef := 'https://cdn.vixrex.com/category-templates/' || v_kategori || '/' ||
          regexp_replace(v_satir.image_url, '^.*/category-templates/[^/]+/', '');
      END IF;

      IF v_hedef IS NOT NULL AND v_hedef = ANY (v_kullanilan) THEN
        v_hedef := NULL;
      END IF;

      IF v_hedef IS NULL THEN
        SELECT a
        INTO v_hedef
        FROM unnest(v_havuz) AS a
        WHERE NOT (a = ANY (v_kullanilan))
        LIMIT 1;
      END IF;

      IF v_hedef IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM public.category_image_templates dup
        WHERE dup.category_key = v_satir.category_key
          AND dup.image_type = v_satir.image_type
          AND dup.image_url = v_hedef
          AND dup.id <> v_satir.id
      ) THEN
        UPDATE public.category_image_templates
        SET image_url = v_hedef,
            thumbnail_url = NULL,
            source_url = NULL,
            updated_at = now()
        WHERE id = v_satir.id;
      ELSE
        UPDATE public.category_image_templates
        SET is_active = false,
            updated_at = now()
        WHERE id = v_satir.id;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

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
  AND (p.is_visible = false OR p.is_active = false)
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
  v_sebze_mi boolean;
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
    'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg',
    'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg'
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
      AND s.slug <> 'kiralik-gida'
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
      v_sebze_mi := v_urun.name ILIKE ANY (ARRAY[
        '%domates%', '%salatalık%', '%biber%', '%patlıcan%', '%kabak%',
        '%soğan%', '%patates%', '%havuç%', '%ıspanak%', '%marul%',
        '%maydanoz%', '%sebze%'
      ]);

      IF v_magaza.slug = 'kiralik-gida-manav' THEN
        IF v_sebze_mi THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/gida/cover-2-736af8.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-1-cc7904.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg'
          ];
        ELSIF v_urun.name ILIKE '%elma%' OR v_urun.name ILIKE '%muz%' OR v_urun.name ILIKE '%meyve%' THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/gida/gallery-1-6c3427.jpg',
            'https://cdn.vixrex.com/category-templates/gida/product-1-c718d1.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-4-5bc8a3.jpg',
            'https://cdn.vixrex.com/category-templates/gida/cover-3-2dd678.jpg'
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
        ELSIF v_magaza.slug = 'kiralik-giyim-erkek'
          AND (v_urun.name ILIKE '%takım%' OR v_urun.name ILIKE '%elbise%'
            OR v_urun.name ILIKE '%abiye%' OR v_urun.name ILIKE '%midi%'
            OR v_urun.name ILIKE '%tunik%') THEN
          v_adaylar := ARRAY[
            'https://cdn.vixrex.com/category-templates/giyim/cover-5-6ab652.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/product-8-45dd1d.jpg',
            'https://cdn.vixrex.com/category-templates/butik/product-6-e6695a.jpg',
            'https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg',
            'https://cdn.vixrex.com/category-templates/butik/gallery-7-6c3568.jpg'
          ];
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

      IF array_length(v_yeni, 1) < 3 THEN
        RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % urununde 3 tekil gorsel kurulamadi', v_urun.id;
      END IF;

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

CREATE TEMP TABLE _vx_yeni_magazalar (
  slug text PRIMARY KEY,
  ad text NOT NULL,
  isletme_tipi text NOT NULL,
  kategori text NOT NULL,
  aciklama text NOT NULL,
  kurumsal text NOT NULL,
  ilce text NOT NULL,
  kapak text NOT NULL,
  logo text NOT NULL,
  hakkimizda_baslik text NOT NULL,
  galeri text[] NOT NULL
) ON COMMIT DROP;

INSERT INTO _vx_yeni_magazalar (slug, ad, isletme_tipi, kategori, aciklama, kurumsal, ilce, kapak, logo, hakkimizda_baslik, galeri) VALUES
  (
    'kiralik-kozmetik',
    'Duru Kozmetik & Parfümeri',
    'Kozmetik & Parfümeri',
    'Kozmetik',
    'Makyaj, parfüm ve kişisel bakım ürünlerini tek vitrinde sunan hazır kozmetik mağazası.',
    'Duru Kozmetik & Parfümeri; günlük makyajdan özel gün parfümlerine kadar geniş bir seçkiyi düzenli ürün kartlarıyla göstermek isteyen küçük kozmetik işletmeleri için hazırlanmış kiralık vitrin örneğidir.',
    'Kadıköy',
    'https://cdn.vixrex.com/category-templates/kozmetik/cover-2-fbb6b3.jpg',
    'https://cdn.vixrex.com/category-templates/kozmetik/logo_placeholder-1-6f84d1.jpg',
    'Makyaj ve parfüm seçkisi tek vitrinde',
    ARRAY[
      'https://cdn.vixrex.com/category-templates/kozmetik/gallery-1-d84453.jpg',
      'https://cdn.vixrex.com/category-templates/kozmetik/gallery-2-b25b00.jpg',
      'https://cdn.vixrex.com/category-templates/kozmetik/gallery-3-91e3a4.jpg',
      'https://cdn.vixrex.com/category-templates/kozmetik/gallery-5-4efac3.jpg',
      'https://cdn.vixrex.com/category-templates/kozmetik/product-2-fca316.jpg'
    ]
  ),
  (
    'kiralik-dekorasyon',
    'Atölye Ev & Dekorasyon',
    'Ev & Dekorasyon',
    'Dekorasyon',
    'Aydınlatmadan tekstile kadar ev dekorasyon ürünlerini bir arada gösteren hazır vitrin.',
    'Atölye Ev & Dekorasyon; salon, yatak odası ve çalışma köşesi için seçilmiş dekorasyon ürünlerini görsel bütünlüğüyle sergilemek isteyen küçük işletmeler için hazırlanmış kiralık vitrin örneğidir.',
    'Beşiktaş',
    'https://cdn.vixrex.com/category-templates/dekorasyon/cover-1-6d5475.jpg',
    'https://cdn.vixrex.com/category-templates/dekorasyon/logo_placeholder-1-28fb97.jpg',
    'Evini tamamlayan sıcak dekorasyon seçkisi',
    ARRAY[
      'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-1-3c3210.jpg',
      'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-2-fe7faf.jpg',
      'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-3-3b6923.jpg',
      'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-4-740916.jpg',
      'https://cdn.vixrex.com/category-templates/dekorasyon/product-1-8f6ceb.jpg'
    ]
  ),
  (
    'kiralik-elektronik',
    'Merkez Dijital & Aksesuar',
    'Elektronik & Aksesuar',
    'Elektronik',
    'Telefon aksesuarından ses sistemlerine uzanan elektronik ürünleri tek ekranda toplayan hazır vitrin.',
    'Merkez Dijital & Aksesuar; kulaklık, akıllı saat, oyuncu ekipmanı ve telefon aksesuarlarını fiyat ve stok bilgisiyle sunmak isteyen elektronik mağazaları için hazırlanmış kiralık vitrin örneğidir.',
    'Şişli',
    'https://cdn.vixrex.com/category-templates/elektronik/cover-3-3837b6.jpg',
    'https://cdn.vixrex.com/category-templates/elektronik/logo_placeholder-1-383529.jpg',
    'Günlük teknolojiyi anlaşılır ürün kartlarıyla sunar',
    ARRAY[
      'https://cdn.vixrex.com/category-templates/elektronik/gallery-1-e028e5.jpg',
      'https://cdn.vixrex.com/category-templates/elektronik/gallery-2-024b62.jpg',
      'https://cdn.vixrex.com/category-templates/elektronik/gallery-3-73e2fb.jpg',
      'https://cdn.vixrex.com/category-templates/elektronik/gallery-4-3916e4.jpg',
      'https://cdn.vixrex.com/category-templates/elektronik/product-4-51e153.jpg'
    ]
  ),
  (
    'kiralik-kirtasiye',
    'Çizgi Kırtasiye & Kitap',
    'Kırtasiye & Kitap',
    'Kırtasiye',
    'Defter, kalem, boya ve kitap çeşitlerini düzenli bir vitrinde sunan hazır kırtasiye mağazası.',
    'Çizgi Kırtasiye & Kitap; okul dönemi ihtiyaçlarından hobi çizim malzemelerine kadar geniş bir ürün ailesini kategoriler halinde göstermek isteyen kırtasiyeler için hazırlanmış kiralık vitrin örneğidir.',
    'Fatih',
    'https://cdn.vixrex.com/category-templates/kirtasiye/cover-1-91edf5.jpg',
    'https://cdn.vixrex.com/category-templates/kirtasiye/logo_placeholder-1-4e9d01.jpg',
    'Kalemden kitaba uzanan düzenli kırtasiye vitrini',
    ARRAY[
      'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-1-49037e.jpg',
      'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-2-5d4c5e.jpg',
      'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-3-2485df.jpg',
      'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-4-50fd84.jpg',
      'https://cdn.vixrex.com/category-templates/kirtasiye/product-3-859d28.jpg'
    ]
  );

CREATE TEMP TABLE _vx_yeni_kategoriler (
  magaza_slug text NOT NULL,
  ad text NOT NULL,
  slug text NOT NULL,
  sira integer NOT NULL,
  sablon text NOT NULL,
  PRIMARY KEY (magaza_slug, slug)
) ON COMMIT DROP;

INSERT INTO _vx_yeni_kategoriler (magaza_slug, ad, slug, sira, sablon) VALUES
  ('kiralik-kozmetik', 'Makyaj & Fırça', 'makyaj-firca', 0, 'beauty'),
  ('kiralik-kozmetik', 'Parfüm', 'parfum', 1, 'beauty'),
  ('kiralik-kozmetik', 'Dudak & Yüz', 'dudak-yuz', 2, 'beauty'),
  ('kiralik-dekorasyon', 'Aydınlatma', 'aydinlatma', 0, 'home'),
  ('kiralik-dekorasyon', 'Ev Aksesuarı', 'ev-aksesuari', 1, 'home'),
  ('kiralik-dekorasyon', 'Mobilya & Bitki', 'mobilya-bitki', 2, 'home'),
  ('kiralik-elektronik', 'Ses & Kulaklık', 'ses-kulaklik', 0, 'electronics'),
  ('kiralik-elektronik', 'Telefon & Giyilebilir', 'telefon-giyilebilir', 1, 'electronics'),
  ('kiralik-elektronik', 'Bilgisayar & Oyuncu', 'bilgisayar-oyuncu', 2, 'electronics'),
  ('kiralik-kirtasiye', 'Defter & Ajanda', 'defter-ajanda', 0, 'generic'),
  ('kiralik-kirtasiye', 'Kalem & Boya', 'kalem-boya', 1, 'generic'),
  ('kiralik-kirtasiye', 'Kitap & Çizim', 'kitap-cizim', 2, 'generic');

CREATE TEMP TABLE _vx_yeni_urunler (
  magaza_slug text NOT NULL,
  kategori_slug text NOT NULL,
  sira integer NOT NULL,
  ad text NOT NULL,
  slug text NOT NULL,
  aciklama text NOT NULL,
  fiyat numeric NOT NULL,
  stok integer NOT NULL,
  oran integer NOT NULL,
  varyant jsonb NOT NULL,
  gorseller text[] NOT NULL,
  PRIMARY KEY (magaza_slug, slug)
) ON COMMIT DROP;

INSERT INTO _vx_yeni_urunler (magaza_slug, kategori_slug, sira, ad, slug, aciklama, fiyat, stok, oran, varyant, gorseller) VALUES
  ('kiralik-kozmetik', 'makyaj-firca', 0, 'Profesyonel Makyaj Fırça Seti', 'urun-1', 'Yumuşak sentetik uçlu fırçalarla fondöten, allık ve göz makyajını pratikleştiren sekiz parça set.', 349.90, 18, 20,
    '[{"id":"renk-pudra","options":{"Renk":"Pudra"}},{"id":"renk-bej","options":{"Renk":"Bej"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kozmetik/product-1-a0725d.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-1-d84453.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-2-b25b00.jpg']),
  ('kiralik-kozmetik', 'parfum', 1, 'Çiçeksi Kadın Eau de Parfum 50 ml', 'urun-2', 'Gül, yasemin ve beyaz misk notalarını birleştiren kalıcı çiçeksi kadın parfümü.', 899.90, 12, 20,
    '[{"id":"hacim-30","options":{"Hacim":"30 ml"}},{"id":"hacim-50","options":{"Hacim":"50 ml"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kozmetik/product-2-fca316.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-3-91e3a4.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/cover-2-fbb6b3.jpg']),
  ('kiralik-kozmetik', 'dudak-yuz', 2, 'Kadife Mat Likit Ruj', 'urun-3', 'Yoğun pigmentli mat formülüyle gün boyu kalıcı, dudakları kurutmayan likit ruj.', 249.90, 32, 20,
    '[{"id":"ton-kirmizi","options":{"Ton":"Kırmızı"}},{"id":"ton-nude","options":{"Ton":"Nude"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kozmetik/product-3-0cdaab.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-5-4efac3.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-2-b25b00.jpg']),
  ('kiralik-kozmetik', 'makyaj-firca', 3, '12''li Doğal Göz Farı Paleti', 'urun-4', 'Toprak ve pudra tonlarını bir araya getiren, günlük ve davet makyajına uygun on iki renkli palet.', 429.90, 15, 20,
    '[{"id":"palet-toprak","options":{"Palet":"Toprak"}},{"id":"palet-pudra","options":{"Palet":"Pudra"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kozmetik/gallery-5-4efac3.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/product-3-0cdaab.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-1-d84453.jpg']),
  ('kiralik-kozmetik', 'makyaj-firca', 4, 'Pudra ve Allık Uygulama Seti', 'urun-5', 'Yumuşak dokulu pudra ve allık fırçalarıyla doğal bir bitiş sağlayan uygulama seti.', 199.90, 24, 20,
    '[{"id":"set-2","options":{"Parça":"2 Parça"}},{"id":"set-4","options":{"Parça":"4 Parça"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kozmetik/gallery-1-d84453.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/gallery-2-b25b00.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/product-1-a0725d.jpg']),
  ('kiralik-kozmetik', 'parfum', 5, 'Narenciye Özlü Yaz Parfümü', 'urun-6', 'Bergamot ve mandalina notalarıyla ferah bir yaz günü hissi veren hafif parfüm.', 749.90, 9, 20,
    '[{"id":"hacim-50","options":{"Hacim":"50 ml"}},{"id":"hacim-100","options":{"Hacim":"100 ml"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kozmetik/gallery-3-91e3a4.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/product-2-fca316.jpg', 'https://cdn.vixrex.com/category-templates/kozmetik/cover-2-fbb6b3.jpg']),
  ('kiralik-dekorasyon', 'aydinlatma', 0, 'Minimalist Sarkıt Tavan Avizesi', 'urun-1', 'Sade hatlarıyla salon ve yemek masası üzerinde dengeli bir ışık veren sarkıt avize.', 1299.90, 7, 20,
    '[{"id":"renk-siyah","options":{"Renk":"Siyah"}},{"id":"renk-pirinc","options":{"Renk":"Pirinç"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/dekorasyon/product-2-c2edd0.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-5-e6bd5b.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/cover-2-9bc5b2.jpg']),
  ('kiralik-dekorasyon', 'mobilya-bitki', 1, 'Seramik Saksıda Salon Bitkisi', 'urun-2', 'Seramik saksısı ve dayanıklı yapraklarıyla iç mekâna canlılık katan salon bitkisi.', 349.90, 20, 20,
    '[{"id":"boy-kucuk","options":{"Boy":"Küçük"}},{"id":"boy-buyuk","options":{"Boy":"Büyük"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/dekorasyon/product-4-a4c318.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-1-3c3210.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/cover-1-6d5475.jpg']),
  ('kiralik-dekorasyon', 'ev-aksesuari', 2, 'Doğal Ahşap Duvar Saati & Lamba', 'urun-3', 'Ahşap dokusunu sıcak ışıkla birleştiren, duvara monte edilebilen ikili aksesuar.', 899.90, 11, 20,
    '[{"id":"renk-dogal","options":{"Renk":"Doğal Ahşap"}},{"id":"renk-ceviz","options":{"Renk":"Ceviz"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/dekorasyon/gallery-5-e6bd5b.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/product-2-c2edd0.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-3-3b6923.jpg']),
  ('kiralik-dekorasyon', 'ev-aksesuari', 3, 'Keten Dokulu Kırlent Seti', 'urun-4', 'Koltuk ve kanepelere rahat bir doku kazandıran keten kılıflı iki parça kırlent seti.', 279.90, 26, 20,
    '[{"id":"renk-krem","options":{"Renk":"Krem"}},{"id":"renk-gri","options":{"Renk":"Gri"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/dekorasyon/product-1-8f6ceb.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-2-fe7faf.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/cover-4-19f45d.jpg']),
  ('kiralik-dekorasyon', 'mobilya-bitki', 4, 'Modern Berjer & Çerçeveli Tablo', 'urun-5', 'Sarı kadife berjer ile çerçeveli tabloyu bir araya getiren hazır köşe kombinasyonu.', 3299.90, 4, 20,
    '[{"id":"kumas-kadife","options":{"Kumaş":"Kadife"}},{"id":"kumas-keten","options":{"Kumaş":"Keten"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/dekorasyon/product-3-b041e8.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/product-5-6a2a01.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/gallery-4-740916.jpg']),
  ('kiralik-dekorasyon', 'aydinlatma', 5, 'Metal Gövdeli Salon Lambaderi', 'urun-6', 'Ayarlanabilir başlığı ve metal gövdesiyle okuma köşelerini tamamlayan lambader.', 1599.90, 8, 20,
    '[{"id":"renk-siyah","options":{"Renk":"Siyah"}},{"id":"renk-altin","options":{"Renk":"Altın"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/dekorasyon/gallery-4-740916.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/cover-3-7bdece.jpg', 'https://cdn.vixrex.com/category-templates/dekorasyon/product-2-c2edd0.jpg']),
  ('kiralik-elektronik', 'ses-kulaklik', 0, 'Gürültü Önleyici Kablosuz TWS Kulaklık', 'urun-1', 'Aktif gürültü önleme ve şarj kutusuyla yolculukta net ses sunan TWS kulaklık.', 1499.90, 14, 20,
    '[{"id":"renk-siyah","options":{"Renk":"Siyah"}},{"id":"renk-beyaz","options":{"Renk":"Beyaz"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/elektronik/product-2-32129d.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/gallery-1-e028e5.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/cover-2-08374c.jpg']),
  ('kiralik-elektronik', 'telefon-giyilebilir', 1, 'Silikon Kordonlu Akıllı Saat', 'urun-2', 'Nabız ve adım takibiyle günlük aktiviteleri izleyen, silikon kordonlu akıllı saat.', 2499.90, 10, 20,
    '[{"id":"kordon-siyah","options":{"Kordon":"Siyah"}},{"id":"kordon-pembe","options":{"Kordon":"Pembe"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/elektronik/product-3-5c50d9.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/gallery-2-024b62.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/cover-3-3837b6.jpg']),
  ('kiralik-elektronik', 'ses-kulaklik', 2, 'Kafa Üstü Kablosuz Bluetooth Kulaklık', 'urun-3', 'Yumuşak kulak yastıkları ve uzun pil ömrüyle müzik ve toplantılar için kafa üstü kulaklık.', 1899.90, 13, 20,
    '[{"id":"renk-siyah","options":{"Renk":"Siyah"}},{"id":"renk-gri","options":{"Renk":"Gri"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/elektronik/gallery-4-3916e4.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/product-2-32129d.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/gallery-3-73e2fb.jpg']),
  ('kiralik-elektronik', 'bilgisayar-oyuncu', 3, 'Kablosuz Ergonomik Oyuncu Mouse', 'urun-4', 'Hassas sensörü ve ergonomik gövdesiyle uzun oyun oturumlarına uygun kablosuz mouse.', 899.90, 22, 20,
    '[{"id":"renk-siyah","options":{"Renk":"Siyah"}},{"id":"renk-beyaz","options":{"Renk":"Beyaz"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/elektronik/product-5-2271c9.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/product-4-51e153.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/cover-4-7b1024.jpg']),
  ('kiralik-elektronik', 'telefon-giyilebilir', 4, 'Temperli Cam Ekran Koruyucu & Kılıf', 'urun-5', 'Darbelere dayanıklı temperli cam ve uyumlu kılıfla telefonunuzu günlük kullanımda korur.', 199.90, 40, 20,
    '[{"id":"model-standart","options":{"Model":"Standart"}},{"id":"model-plus","options":{"Model":"Plus"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/elektronik/product-1-c50a72.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/gallery-3-73e2fb.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/cover-5-6ed232.jpg']),
  ('kiralik-elektronik', 'bilgisayar-oyuncu', 5, '27 İnç İnce Çerçeveli Masaüstü Monitör', 'urun-6', 'İnce çerçeveli 27 inç paneliyle çalışma ve eğlenceyi geniş bir alanda birleştiren monitör.', 5499.90, 6, 20,
    '[{"id":"panel-ips","options":{"Panel":"IPS"}},{"id":"panel-va","options":{"Panel":"VA"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/elektronik/gallery-5-76d810.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/product-4-51e153.jpg', 'https://cdn.vixrex.com/category-templates/elektronik/gallery-2-024b62.jpg']),
  ('kiralik-kirtasiye', 'defter-ajanda', 0, 'Spiralli Proje Defteri ve Kalem Seti', 'urun-1', 'Proje notlarınızı düzenli tutan spiralli defter ve refill kalem seti.', 149.90, 35, 10,
    '[{"id":"beden-a5","options":{"Beden":"A5"}},{"id":"beden-a4","options":{"Beden":"A4"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kirtasiye/product-1-ee7f78.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/cover-2-8f7218.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-1-49037e.jpg']),
  ('kiralik-kirtasiye', 'kalem-boya', 1, '24''lü Kuru Boya Kalemi Seti', 'urun-2', 'Canlı renkleriyle çizim ve boyama için ideal yirmi dörtlü kuru boya kalemi seti.', 189.90, 30, 10,
    '[{"id":"set-12","options":{"Adet":"12''li"}},{"id":"set-24","options":{"Adet":"24''lü"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kirtasiye/gallery-5-832a3f.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/product-2-9eec80.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-2-5d4c5e.jpg']),
  ('kiralik-kirtasiye', 'kalem-boya', 2, 'Dereceli Karakalem Eskiz Kalemi', 'urun-3', 'Farklı sertlik dereceleriyle gölgeleme ve eskiz çalışmalarına uygun karakalem seti.', 89.90, 42, 10,
    '[{"id":"set-6","options":{"Adet":"6''lı"}},{"id":"set-12","options":{"Adet":"12''li"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kirtasiye/product-2-9eec80.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-3-2485df.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/cover-3-5f972b.jpg']),
  ('kiralik-kirtasiye', 'defter-ajanda', 3, 'Ciltli Akademik Planlayıcı Ajanda', 'urun-4', 'Haftalık planlama sayfaları ve ciltli kapağıyla ders ve proje takibini kolaylaştıran ajanda.', 199.90, 28, 10,
    '[{"id":"renk-lacivert","options":{"Renk":"Lacivert"}},{"id":"renk-bordo","options":{"Renk":"Bordo"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kirtasiye/product-3-859d28.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-4-50fd84.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/cover-1-91edf5.jpg']),
  ('kiralik-kirtasiye', 'kitap-cizim', 4, 'Klasik Okuma Kitapları Seçkisi', 'urun-5', 'Türk ve dünya edebiyatından seçilmiş klasikleri bir araya getiren okuma seti.', 349.90, 16, 10,
    '[{"id":"set-3","options":{"Adet":"3 Kitap"}},{"id":"set-5","options":{"Adet":"5 Kitap"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kirtasiye/product-5-d0658f.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/cover-2-8f7218.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-1-49037e.jpg']),
  ('kiralik-kirtasiye', 'kitap-cizim', 5, 'İllüstrasyon Çizim ve Poster Defteri', 'urun-6', 'Sulu boya ve kalem çalışmalarına uygun kalın sayfalı illüstrasyon defteri.', 129.90, 33, 10,
    '[{"id":"beden-a4","options":{"Beden":"A4"}},{"id":"beden-a3","options":{"Beden":"A3"}}]'::jsonb,
    ARRAY['https://cdn.vixrex.com/category-templates/kirtasiye/gallery-4-50fd84.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/product-1-ee7f78.jpg', 'https://cdn.vixrex.com/category-templates/kirtasiye/gallery-3-2485df.jpg']);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'protect_landing_demo_stores'
      AND tgrelid = 'public.stores'::regclass
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'ALTER TABLE public.stores DISABLE TRIGGER protect_landing_demo_stores';
  END IF;
END;
$$;

WITH
privacy AS (
  SELECT version, content_hash FROM public.legal_documents
  WHERE document_type = 'privacy' AND is_active = true LIMIT 1
),
terms AS (
  SELECT version, content_hash FROM public.legal_documents
  WHERE document_type = 'terms' AND is_active = true LIMIT 1
),
consent AS (
  SELECT version, content_hash FROM public.legal_documents
  WHERE document_type = 'consent' AND is_active = true LIMIT 1
)
INSERT INTO public.stores (
  slug, name, business_type, description, corporate_bio, whatsapp, instagram, website, address, kategori, status,
  shelf_image_url, logo_url, working_hours, is_published, is_demo, is_store, user_id, province_name, district_name,
  theme_preset, hero_badge, faq_items, about_kicker, about_title, about_image_url, about_image_caption, about_values,
  gallery_section_kicker, gallery_section_title, gallery_items, blog_section_kicker, blog_section_title,
  category_section_title, product_section_title, show_storefront_rating, show_directions_link, product_storage_version,
  privacy_notice_acknowledged, privacy_notice_acknowledged_at, privacy_notice_version, privacy_notice_hash,
  terms_accepted, terms_accepted_at, terms_version, terms_hash, publication_consent_accepted,
  publication_consent_accepted_at, publication_consent_version, publication_consent_hash, publication_consent_withdrawn_at
)
SELECT
  v.slug, v.ad, v.isletme_tipi, v.aciklama, v.kurumsal, '05551234567', '', '',
  v.ilce || ' Merkez, ' || v.ilce || ', İstanbul', v.kategori, 'açık',
  v.kapak, v.logo,
  '{"monday":"10:00-20:00","tuesday":"10:00-20:00","wednesday":"10:00-20:00","thursday":"10:00-20:00","friday":"10:00-21:00","saturday":"10:00-21:00","sunday":"11:00-19:00"}',
  false, true, true, null, 'İstanbul', v.ilce,
  'atmosfer', 'Hazır Vitrin · ' || v.isletme_tipi,
  '[{"id":"1","question":"Sipariş nasıl verilir?","answer":"Ürünleri seçip WhatsApp üzerinden kiracı işletmeye iletebilirsiniz."},{"id":"2","question":"Ürünler orijinal mi?","answer":"Tüm ürünler resmi tedarik kanallarından temin edilir; fatura ve garanti bilgisi işletme kanalından alınır."},{"id":"3","question":"Değişim ve iade koşulları nelerdir?","answer":"Kiracı işletme kendi değişim ve iade politikasını vitrin açıklamasında belirtir."},{"id":"4","question":"Stok ve fiyat bilgisi güncel mi?","answer":"Stok ve fiyatlar işletme tarafından düzenli olarak güncellenir."}]'::jsonb,
  'Hakkımızda', v.hakkimizda_baslik, v.kapak, v.isletme_tipi || ' için örnek vitrin görseli',
  '[{"id":"1","title":"Tek Vitrin","description":"Ürünler, kategoriler ve mağaza bilgisi tek vitrinde toplanır."},{"id":"2","title":"Görsel Bütünlük","description":"Kapak, galeri ve ürün görselleri aynı katalog dilini kullanır."},{"id":"3","title":"Hızlı Güncelleme","description":"Kiracı işletme ürün ve fiyatları kendi kataloğundan yenileyebilir."}]'::jsonb,
  'Galeriden', 'Vitrin Görselleri',
  (SELECT jsonb_agg(jsonb_build_object('id', 'gallery-' || (x.sira - 1)::text, 'imageUrl', x.url, 'title', v.isletme_tipi || ' vitrin görseli ' || x.sira::text) ORDER BY x.sira)
   FROM unnest(v.galeri) WITH ORDINALITY AS x(url, sira)),
  'İşletme Rehberi', v.isletme_tipi || ' İçin Kısa Rehberler',
  'Ürün Kategorileri', 'Ürünler', false, false, 2,
  true, now(), p.version, p.content_hash,
  true, now(), t.version, t.content_hash,
  true, now(), c.version, c.content_hash, null
FROM _vx_yeni_magazalar v
CROSS JOIN privacy p
CROSS JOIN terms t
CROSS JOIN consent c
ON CONFLICT (slug) DO UPDATE SET
  name = excluded.name,
  business_type = excluded.business_type,
  description = excluded.description,
  corporate_bio = excluded.corporate_bio,
  whatsapp = excluded.whatsapp,
  address = excluded.address,
  kategori = excluded.kategori,
  status = excluded.status,
  shelf_image_url = excluded.shelf_image_url,
  logo_url = excluded.logo_url,
  working_hours = excluded.working_hours,
  is_published = excluded.is_published,
  is_demo = excluded.is_demo,
  is_store = excluded.is_store,
  user_id = excluded.user_id,
  province_name = excluded.province_name,
  district_name = excluded.district_name,
  theme_preset = excluded.theme_preset,
  hero_badge = excluded.hero_badge,
  faq_items = excluded.faq_items,
  about_kicker = excluded.about_kicker,
  about_title = excluded.about_title,
  about_image_url = excluded.about_image_url,
  about_image_caption = excluded.about_image_caption,
  about_values = excluded.about_values,
  gallery_section_kicker = excluded.gallery_section_kicker,
  gallery_section_title = excluded.gallery_section_title,
  gallery_items = excluded.gallery_items,
  blog_section_kicker = excluded.blog_section_kicker,
  blog_section_title = excluded.blog_section_title,
  category_section_title = excluded.category_section_title,
  product_section_title = excluded.product_section_title,
  show_storefront_rating = excluded.show_storefront_rating,
  show_directions_link = excluded.show_directions_link,
  product_storage_version = excluded.product_storage_version,
  privacy_notice_acknowledged = excluded.privacy_notice_acknowledged,
  privacy_notice_acknowledged_at = excluded.privacy_notice_acknowledged_at,
  privacy_notice_version = excluded.privacy_notice_version,
  privacy_notice_hash = excluded.privacy_notice_hash,
  terms_accepted = excluded.terms_accepted,
  terms_accepted_at = excluded.terms_accepted_at,
  terms_version = excluded.terms_version,
  terms_hash = excluded.terms_hash,
  publication_consent_accepted = excluded.publication_consent_accepted,
  publication_consent_accepted_at = excluded.publication_consent_accepted_at,
  publication_consent_version = excluded.publication_consent_version,
  publication_consent_hash = excluded.publication_consent_hash,
  publication_consent_withdrawn_at = excluded.publication_consent_withdrawn_at,
  updated_at = now();

INSERT INTO public.product_categories (store_id, name, slug, sort_order, is_active, product_template_key)
SELECT s.id, k.ad, k.slug, k.sira, true, k.sablon
FROM _vx_yeni_kategoriler k
JOIN public.stores s ON s.slug = k.magaza_slug
ON CONFLICT (store_id, slug) DO UPDATE SET
  name = excluded.name,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  product_template_key = excluded.product_template_key;

INSERT INTO public.products (
  store_id, category_id, source_type, name, slug, description, price_amount, price_text, currency,
  stock_quantity, stock_status, image_urls, seo_title, seo_description, is_visible, is_active, sort_order, brand, vat_rate, variants
)
SELECT
  s.id, pc.id, 'manual', u.ad, u.slug, u.aciklama, u.fiyat,
  replace(u.fiyat::text, '.', ',') || ' TL', 'TRY', u.stok, 'Mevcut', to_jsonb(u.gorseller),
  u.ad || ' | ' || s.name, left(u.aciklama, 155), true, true, u.sira, s.name, u.oran, u.varyant
FROM _vx_yeni_urunler u
JOIN public.stores s ON s.slug = u.magaza_slug
JOIN public.product_categories pc ON pc.store_id = s.id AND pc.slug = u.kategori_slug
ON CONFLICT (store_id, slug) DO UPDATE SET
  category_id = excluded.category_id,
  name = excluded.name,
  description = excluded.description,
  price_amount = excluded.price_amount,
  price_text = excluded.price_text,
  currency = excluded.currency,
  stock_quantity = excluded.stock_quantity,
  stock_status = excluded.stock_status,
  image_urls = excluded.image_urls,
  seo_title = excluded.seo_title,
  seo_description = excluded.seo_description,
  is_visible = excluded.is_visible,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order,
  brand = excluded.brand,
  vat_rate = excluded.vat_rate,
  variants = excluded.variants,
  updated_at = now();

UPDATE public.stores
SET is_published = true
WHERE slug IN ('kiralik-kozmetik', 'kiralik-dekorasyon', 'kiralik-elektronik', 'kiralik-kirtasiye')
  AND is_demo = true
  AND user_id IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'protect_landing_demo_stores'
      AND tgrelid = 'public.stores'::regclass
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'ALTER TABLE public.stores ENABLE TRIGGER protect_landing_demo_stores';
  END IF;
END;
$$;

DO $$
DECLARE
  v_slug text;
  v_urun integer;
  v_kotu integer;
BEGIN
  FOREACH v_slug IN ARRAY ARRAY['kiralik-kozmetik', 'kiralik-dekorasyon', 'kiralik-elektronik', 'kiralik-kirtasiye'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.slug = v_slug
        AND s.is_demo = true
        AND s.is_published = true
        AND s.user_id IS NULL
    ) THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % yayinda degil', v_slug;
    END IF;

    SELECT count(*) INTO v_urun
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = v_slug
      AND p.is_active = true
      AND p.is_visible = true;

    IF v_urun < 6 THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % gorunur urun=%', v_slug, v_urun;
    END IF;

    SELECT count(*) INTO v_kotu
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = v_slug
      AND p.is_active = true
      AND (
        jsonb_array_length(CASE WHEN jsonb_typeof(p.image_urls) = 'array' THEN p.image_urls ELSE '[]'::jsonb END) <> 3
        OR (SELECT count(DISTINCT x) FROM jsonb_array_elements_text(p.image_urls) x) <> 3
        OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(p.image_urls) g WHERE g NOT LIKE 'https://cdn.vixrex.com/%')
      );

    IF v_kotu > 0 THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % gorsel sozlesmesi bozuk urun=%', v_slug, v_kotu;
    END IF;
  END LOOP;
END;
$$;

COMMIT;
