DO $$
DECLARE
  v_perakende text[] := ARRAY['giyim', 'butik', 'gida', 'kozmetik', 'dekorasyon', 'elektronik', 'kirtasiye'];
  v_kategoriler text[] := ARRAY['Giyim', 'Butik', 'Gıda', 'Kozmetik', 'Dekorasyon', 'Elektronik', 'Kırtasiye'];
  v_sayi integer;
  v_kategori text;
BEGIN
  SELECT count(*) INTO v_sayi
  FROM public.category_image_templates
  WHERE is_active = true
    AND category_key = ANY (v_perakende)
    AND (
      image_url ILIKE '%unsplash%'
      OR thumbnail_url ILIKE '%unsplash%'
      OR source_url ILIKE '%unsplash%'
    );

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % satirda Unsplash adresi kaldi', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.category_image_templates
  WHERE is_active = true
    AND category_key = ANY (v_perakende)
    AND (title ILIKE '%Örnek%' OR title ILIKE '%Ornek%');

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % aktif satirda Ornek basligi var', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.category_image_templates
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

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % pasif olmasi gereken sablon gorseli aktif', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.stores
  WHERE is_demo = true
    AND user_id IS NULL
    AND is_published = true
    AND kategori IN ('Kuaför', 'Kafe / Lokanta', 'Teknik Servis', 'kuafor', 'kafe_lokanta', 'teknik_servis');

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % hizmet kiralik sablonu hala yayinda', v_sayi;
  END IF;

  FOREACH v_kategori IN ARRAY v_kategoriler LOOP
    SELECT count(*) INTO v_sayi
    FROM public.stores s
    WHERE s.is_demo = true
      AND s.user_id IS NULL
      AND s.is_published = true
      AND s.kategori = v_kategori;

    IF v_sayi < 1 THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % kategorisinde yayinda demo magaza yok', v_kategori;
    END IF;

    SELECT count(*) INTO v_sayi
    FROM public.stores s
    WHERE s.is_demo = true
      AND s.user_id IS NULL
      AND s.is_published = true
      AND s.kategori = v_kategori
      AND (
        SELECT count(*)
        FROM public.products p
        WHERE p.store_id = s.id
          AND p.is_active = true
          AND p.is_visible = true
      ) < 6;

    IF v_sayi > 0 THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % kategorisinde 6 urunden az gorunur urunlu % magaza var', v_kategori, v_sayi;
    END IF;

    SELECT count(*) INTO v_sayi
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.is_demo = true
      AND s.user_id IS NULL
      AND s.is_published = true
      AND s.kategori = v_kategori
      AND p.is_active = true
      AND (
        jsonb_array_length(CASE WHEN jsonb_typeof(p.image_urls) = 'array' THEN p.image_urls ELSE '[]'::jsonb END) < 3
        OR (SELECT count(DISTINCT x) FROM jsonb_array_elements_text(p.image_urls) x) < 3
        OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(p.image_urls) AS g
          WHERE g NOT LIKE 'https://cdn.vixrex.com/%'
        )
      );

    IF v_sayi > 0 THEN
      RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % kategorisinde % urunun gorsel sozlesmesi bozuk', v_kategori, v_sayi;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.slug = 'kiralik-aymira-giyim'
    AND s.is_demo = true
    AND s.user_id IS NULL
    AND p.is_active = true
    AND p.price_amount IS NOT NULL;

  IF v_sayi < 6 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-aymira-giyim fiyatli urun sayisi %', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.is_demo = true
    AND s.user_id IS NULL
    AND s.slug LIKE 'kiralik-%'
    AND s.is_published = true
    AND p.is_active = true
    AND p.image_urls::text ILIKE '%images.unsplash.com%';

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % urunde Unsplash gorseli var', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.is_demo = true
    AND s.user_id IS NULL
    AND s.slug LIKE 'kiralik-%'
    AND s.is_published = true
    AND p.is_active = true
    AND (
      p.image_urls::text ILIKE '%/gida/product-5-e4141f.jpg%'
      OR p.image_urls::text ILIKE '%/gida/product-4-9c1593.jpg%'
    );

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % urunde CAFE veya latte gorseli var', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.slug = 'kiralik-giyim-erkek'
    AND s.is_demo = true
    AND s.user_id IS NULL
    AND p.is_active = true
    AND p.image_urls::text LIKE ANY (ARRAY[
      '%/giyim/product-3-40b9e3.jpg%',
      '%/giyim/product-4-0f96d7.jpg%',
      '%/giyim/gallery-7-8075d7.jpg%',
      '%/giyim/cover-7-8e7773.jpg%'
    ]);

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % erkek giyim urununde kadin gorseli var', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.stores
  WHERE is_demo = true
    AND user_id IS NULL
    AND slug IN ('kiralik-gida-sarkuteri', 'kiralik-gida-kuruyemis')
    AND is_published = true;

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: R2 karsiligi olmayan % gida alt sablonu hala yayinda', v_sayi;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = 'kiralik-butik'
      AND s.is_demo = true
      AND s.user_id IS NULL
      AND p.is_active = true
      AND p.name = 'Sonbahar Trençkot'
      AND (
        p.image_urls::text ILIKE '%/giyim/product-2-030a80.jpg%'
        OR NOT (
          coalesce(p.image_urls ->> 0, '') LIKE ANY (ARRAY[
            '%/giyim/product-7-136d04.jpg',
            '%/butik/cover-5-897bf0.jpg',
            '%/butik/cover-7-0cc974.jpg'
          ])
        )
      )
  ) THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-butik Sonbahar Trenckot gorseli semantik degil';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = 'kiralik-butik'
      AND s.is_demo = true
      AND s.user_id IS NULL
      AND p.is_active = true
      AND p.name = 'Günlük Keten Gömlek'
      AND (
        p.image_urls::text ILIKE '%/giyim/product-3-40b9e3.jpg%'
        OR NOT (
          coalesce(p.image_urls ->> 0, '') LIKE ANY (ARRAY[
            '%/butik/gallery-5-1ac861.jpg',
            '%/butik/product-7-47f047.jpg',
            '%/giyim/product-1-68eaa9.jpg'
          ])
        )
      )
  ) THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-butik Gunluk Keten Gomlek gorseli semantik degil';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = 'kiralik-butik'
      AND s.is_demo = true
      AND s.user_id IS NULL
      AND p.is_active = true
      AND p.name = 'El Yapımı Deri Çanta'
      AND (
        p.image_urls::text LIKE ANY (ARRAY[
          '%/giyim/product-3-40b9e3.jpg%',
          '%/giyim/product-2-030a80.jpg%',
          '%/giyim/product-4-0f96d7.jpg%'
        ])
        OR NOT (
          coalesce(p.image_urls ->> 0, '') LIKE ANY (ARRAY[
            '%/butik/gallery-10-9f8f7b.jpg',
            '%/giyim/product-5-119484.jpg',
            '%/butik/cover-8-6f5d2a.jpg'
          ])
        )
      )
  ) THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-butik El Yapimi Deri Canta gorseli semantik degil';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = 'kiralik-butik'
      AND s.is_demo = true
      AND s.user_id IS NULL
      AND p.is_active = true
      AND p.name = 'Bambu Pijama Takımı'
      AND (p.image_urls ->> 0) NOT LIKE '%/butik/product-2-0ec1ae.jpg'
  ) THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-butik Bambu Pijama Takimi gorseli semantik degil';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug IN ('kiralik-giyim-erkek', 'kiralik-butik-aksesuar')
      AND s.is_demo = true
      AND s.user_id IS NULL
      AND p.is_active = true
      AND p.name ILIKE '%kartlık%'
      AND coalesce(p.image_urls ->> 0, '') NOT LIKE '%/butik/cover-10-02cc44.jpg'
  ) THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: Kartlik urunu cover-10-02cc44 gorselini tasimiyor';
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.slug = 'kiralik-gida-manav'
    AND s.is_demo = true
    AND s.user_id IS NULL
    AND p.is_active = true
    AND p.image_urls::text LIKE ANY (ARRAY[
      '%/gida/product-2-4985ba.jpg%',
      '%/gida/gallery-2-45457c.jpg%',
      '%/gida/product-3-f0e6dc.jpg%',
      '%/gida/gallery-3-7b46e4.jpg%',
      '%/gida/cover-5-7510f9.jpg%',
      '%/gida/product-4-9c1593.jpg%',
      '%/gida/product-5-e4141f.jpg%'
    ]);

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-gida-manav icinde % alakasiz gorselli urun var', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.slug = 'kiralik-gida-manav'
    AND s.is_demo = true
    AND s.user_id IS NULL
    AND p.is_active = true
    AND (
      p.name ILIKE '%domates%'
      OR p.name ILIKE '%salatalık%'
      OR p.name ILIKE '%sebze%'
    )
    AND p.image_urls::text LIKE ANY (ARRAY[
      '%/gida/product-1-c718d1.jpg%',
      '%/gida/gallery-1-6c3427.jpg%'
    ]);

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-gida-manav icinde % sebze urunune meyve tabagi atanmis', v_sayi;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.slug = 'kiralik-gida-market'
      AND s.is_demo = true
      AND s.user_id IS NULL
      AND p.is_active = true
      AND (p.name ILIKE '%maden suyu%' OR p.name ILIKE '%soğuk çay%')
      AND NOT (
        coalesce(p.image_urls ->> 0, '') LIKE ANY (ARRAY[
          '%/gida/product-2-4985ba.jpg',
          '%/gida/gallery-2-45457c.jpg'
        ])
      )
  ) THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: kiralik-gida-market soguk icecek urunu icecek gorseli tasimiyor';
  END IF;

  SELECT count(*) INTO v_sayi
  FROM (
    SELECT s.id
    FROM public.products p
    JOIN public.stores s ON s.id = p.store_id
    WHERE s.is_demo = true
      AND s.user_id IS NULL
      AND s.is_published = true
      AND s.slug LIKE 'kiralik-%'
      AND p.is_active = true
    GROUP BY s.id, (p.image_urls ->> 0)
    HAVING count(*) > 1
  ) tekrar_ilk;

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % aktif demo magaza icinde tekrar eden ilk fotograf var', v_sayi;
  END IF;

  SELECT count(*) INTO v_sayi
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
  WHERE s.is_demo = true
    AND p.is_active = true
    AND jsonb_array_length(
      CASE WHEN jsonb_typeof(p.image_urls) = 'array' THEN p.image_urls ELSE '[]'::jsonb END
    ) < 3;

  IF v_sayi > 0 THEN
    RAISE EXCEPTION 'PERAKENDE_SABLON_DUSTU: % demo urunde 3 fotograftan az var', v_sayi;
  END IF;
END $$;
