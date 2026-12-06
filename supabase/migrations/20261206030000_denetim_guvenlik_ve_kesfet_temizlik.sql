-- 6 Aralık 2026 Denetim Güvenlik Kilitleri ve Keşfet Şablon Temizliği
-- 1) public.stores ve public.store_articles doğrudan sütun kilidi + kiralık vitrin PREMIUM_REQUIRED kapısı
-- 2) public.vitrin_whatsapp_orders negatif tutar kısıtı + sunucu/DB fiyat doğrulaması
-- 3) Keşfet'teki boş/deneme (is_demo = false) vitrinlerin yayından çekilmesi (silmeden)
-- 4) Hazır şablon (is_demo = true) koordinat, cinsiyet etiketi, ürün görseli ve boş kategori düzeltmeleri

BEGIN;

-- ============================================================================
-- 1) public.stores ve public.store_articles Doğrudan Sütun Koruma Tetikleyicileri
-- ============================================================================
CREATE OR REPLACE FUNCTION public.enforce_stores_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Kiralık şablon klonu (cloned_from_slug dolu) aktif abonelik olmadan
  -- hiçbir yoldan (doğrudan UPDATE veya eski token RPC'si) yayına çıkamaz.
  IF OLD.is_published IS NOT TRUE
     AND NEW.is_published IS TRUE
     AND NEW.cloned_from_slug IS NOT NULL
     AND (NEW.premium_expires_at IS NULL OR NEW.premium_expires_at <= pg_catalog.now()) THEN
    RAISE EXCEPTION 'PREMIUM_REQUIRED';
  END IF;

  -- Doğrudan PostgREST tablo güncellemesinde (anon / authenticated) ayrıcalıklı
  -- sütunların ve doğrudan yayına alma bayrağının değiştirilmesi yasaktır.
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.is_demo IS DISTINCT FROM OLD.is_demo
       OR NEW.rating_score IS DISTINCT FROM OLD.rating_score
       OR NEW.review_count IS DISTINCT FROM OLD.review_count
       OR NEW.cloned_from_slug IS DISTINCT FROM OLD.cloned_from_slug
       OR NEW.premium_expires_at IS DISTINCT FROM OLD.premium_expires_at
       OR NEW.edit_token IS DISTINCT FROM OLD.edit_token
       OR NEW.edit_token_expires_at IS DISTINCT FROM OLD.edit_token_expires_at
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'FORBIDDEN_COLUMN_UPDATE';
    END IF;

    IF OLD.is_published IS NOT TRUE AND NEW.is_published IS TRUE THEN
      RAISE EXCEPTION 'PUBLISH_REQUIRES_RPC';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.enforce_stores_privileged_columns() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_stores_privileged_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_stores_privileged_columns ON public.stores;
CREATE TRIGGER trg_enforce_stores_privileged_columns
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_stores_privileged_columns();

CREATE OR REPLACE FUNCTION public.enforce_store_articles_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_blog_trusted := false;
    ELSIF TG_OP = 'UPDATE' AND NEW.is_blog_trusted IS DISTINCT FROM OLD.is_blog_trusted THEN
      RAISE EXCEPTION 'FORBIDDEN_COLUMN_UPDATE';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.enforce_store_articles_privileged_columns() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_store_articles_privileged_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_store_articles_privileged_columns ON public.store_articles;
CREATE TRIGGER trg_enforce_store_articles_privileged_columns
  BEFORE INSERT OR UPDATE ON public.store_articles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_store_articles_privileged_columns();

-- ============================================================================
-- 2) WhatsApp Sipariş Tablosu Negatif Tutar Kısıtı ve DB Fiyat Doğrulaması
-- ============================================================================
UPDATE public.vitrin_whatsapp_orders
SET total_amount = 0
WHERE total_amount IS NOT NULL AND total_amount < 0;

ALTER TABLE public.vitrin_whatsapp_orders
  DROP CONSTRAINT IF EXISTS vitrin_whatsapp_orders_total_amount_non_negative;

ALTER TABLE public.vitrin_whatsapp_orders
  ADD CONSTRAINT vitrin_whatsapp_orders_total_amount_non_negative
  CHECK (total_amount IS NULL OR total_amount >= 0);

CREATE OR REPLACE FUNCTION public.record_vitrin_whatsapp_order(
  p_store_slug text,
  p_session_key text,
  p_order_key text,
  p_items jsonb,
  p_total_quantity integer,
  p_total_amount numeric default null
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_store_id uuid;
  v_session_key text := pg_catalog.btrim(coalesce(p_session_key, ''));
  v_order_key text := pg_catalog.btrim(coalesce(p_order_key, ''));
  v_items jsonb := coalesce(p_items, '[]'::jsonb);
  v_clean_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_slug text;
  v_qty integer;
  v_db_price numeric;
  v_client_price numeric;
  v_unit_price numeric;
  v_qty_sum integer := 0;
  v_computed_total numeric := 0;
  v_has_priced_item boolean := false;
  v_final_total numeric := null;
BEGIN
  IF pg_catalog.length(v_session_key) < 16 THEN
    RETURN;
  END IF;

  IF pg_catalog.length(v_order_key) < 8 OR pg_catalog.length(v_order_key) > 64 THEN
    RETURN;
  END IF;

  IF jsonb_typeof(v_items) <> 'array' THEN
    RETURN;
  END IF;

  IF jsonb_array_length(v_items) = 0 OR jsonb_array_length(v_items) > 200 THEN
    RETURN;
  END IF;

  IF pg_column_size(v_items) > 16384 THEN
    RETURN;
  END IF;

  SELECT s.id INTO v_store_id
  FROM public.stores s
  WHERE s.slug = pg_catalog.btrim(coalesce(p_store_slug, ''))
    AND s.is_published = true
  LIMIT 1;

  IF v_store_id IS NULL THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      CONTINUE;
    END IF;

    v_slug := pg_catalog.btrim(coalesce(v_item ->> 'product_slug', ''));
    BEGIN
      v_qty := greatest(1, least(999, coalesce((v_item ->> 'quantity')::integer, 1)));
    EXCEPTION WHEN OTHERS THEN
      v_qty := 1;
    END;

    v_db_price := null;
    IF v_slug <> '' THEN
      SELECT p.price_amount INTO v_db_price
      FROM public.products p
      WHERE p.store_id = v_store_id
        AND p.slug = v_slug
        AND p.is_active = true
      LIMIT 1;
    END IF;

    v_client_price := null;
    IF (v_item ? 'unit_price') AND jsonb_typeof(v_item -> 'unit_price') IN ('number', 'string') THEN
      BEGIN
        v_client_price := (v_item ->> 'unit_price')::numeric;
        IF v_client_price < 0 THEN
          v_client_price := 0;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_client_price := null;
      END;
    END IF;

    v_unit_price := CASE
      WHEN v_db_price IS NOT NULL AND v_db_price >= 0 THEN v_db_price
      ELSE v_client_price
    END;

    IF v_unit_price IS NOT NULL THEN
      v_has_priced_item := true;
      v_computed_total := v_computed_total + (v_unit_price * v_qty);
    END IF;

    v_qty_sum := v_qty_sum + v_qty;
    v_clean_items := v_clean_items || jsonb_build_array(
      jsonb_set(
        jsonb_set(v_item, '{quantity}', to_jsonb(v_qty), true),
        '{unit_price}',
        CASE WHEN v_unit_price IS NULL THEN 'null'::jsonb ELSE to_jsonb(round(v_unit_price, 2)) END,
        true
      )
    );
  END LOOP;

  IF jsonb_array_length(v_clean_items) = 0 THEN
    RETURN;
  END IF;

  IF v_has_priced_item THEN
    v_final_total := round(greatest(0::numeric, v_computed_total), 2);
  ELSIF p_total_amount IS NOT NULL THEN
    v_final_total := round(greatest(0::numeric, p_total_amount), 2);
  ELSE
    v_final_total := null;
  END IF;

  INSERT INTO public.vitrin_whatsapp_orders (
    store_id,
    order_key,
    session_key,
    item_count,
    total_quantity,
    total_amount,
    items
  ) VALUES (
    v_store_id,
    v_order_key,
    v_session_key,
    jsonb_array_length(v_clean_items),
    greatest(1, least(99999, coalesce(nullif(v_qty_sum, 0), p_total_quantity, 1))),
    v_final_total,
    v_clean_items
  )
  ON CONFLICT (store_id, order_key) DO NOTHING;
END;
$$;

ALTER FUNCTION public.record_vitrin_whatsapp_order(text, text, text, jsonb, integer, numeric) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_vitrin_whatsapp_order(text, text, text, jsonb, integer, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_vitrin_whatsapp_order(text, text, text, jsonb, integer, numeric) TO anon, authenticated, service_role;

-- ============================================================================
-- 3) Keşfet'teki Boş ve Deneme Mağazalarını Silmeden Yayından Çekme
--    (30 adet is_demo = true hazır şablona KESİNLİKLE dokunulmaz)
-- ============================================================================
UPDATE public.stores s
SET is_published = false
WHERE coalesce(s.is_demo, false) = false
  AND s.is_published = true
  AND (
    s.slug ~* '(^|-)(deneme|dename|drbrme|deneri|fatura-test|butik-test|market-test|pilot-test|test|taslak)([0-9-]|$)'
    OR s.slug ~* '^taslak-'
    OR s.slug ~* '-mx[a-z0-9]{6,}$'
    OR pg_catalog.lower(coalesce(s.name, '')) ~ '(^|\s)(deneme|fatura test|pilot test|elif market test|elif butik test)(\s|[0-9]|$)'
    OR (
      coalesce(pg_catalog.btrim(s.shelf_image_url), '') = ''
      AND NOT EXISTS (
        SELECT 1
        FROM public.products p
        WHERE p.store_id = s.id
          AND p.is_active = true
          AND p.is_visible = true
      )
    )
  );

-- ============================================================================
-- 4) Hazır Şablon (is_demo = true) Veri, Koordinat ve Görsel Düzeltmeleri
-- ============================================================================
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
    -- TeknoFix: Sultanahmet koordinatını gerçek Şişli koordinatına düzelt (#28)
    UPDATE public.stores
    SET
      latitude = 41.0602,
      longitude = 28.9877,
      province_name = coalesce(nullif(pg_catalog.btrim(province_name), ''), 'İstanbul'),
      district_name = coalesce(nullif(pg_catalog.btrim(district_name), ''), 'Şişli')
    WHERE slug IN ('demo-teknofix', 'kiralik-teknofix')
      AND is_demo = true;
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

-- Erkek, çocuk ve spor giyim şablonlarındaki yanlış "kadin" cinsiyet etiketini düzelt (#25)
UPDATE public.products p
SET metadata = jsonb_set(
  p.metadata,
  '{attributes}',
  (
    SELECT coalesce(
      jsonb_agg(
        CASE
          WHEN elem ->> 'key' = 'gender' THEN jsonb_set(elem, '{value}', to_jsonb(hedef.cinsiyet), true)
          ELSE elem
        END
      ),
      '[]'::jsonb
    )
    FROM jsonb_array_elements(p.metadata -> 'attributes') AS elem
  ),
  true
)
FROM public.stores s
JOIN (VALUES
  ('kiralik-giyim-erkek', 'erkek'),
  ('kiralik-giyim-cocuk', 'cocuk'),
  ('kiralik-giyim-spor', 'unisex')
) AS hedef(slug, cinsiyet) ON hedef.slug = s.slug
WHERE p.store_id = s.id
  AND s.is_demo = true
  AND p.is_active = true
  AND jsonb_typeof(p.metadata -> 'attributes') = 'array';

-- kiralik-gida ürünlerinde alakasız içecek kutusu görselini kendi depomuzdaki
-- gıda şablon görselleriyle (her üründe 3 görsel ve benzersiz ilk görsel) düzelt (#9)
UPDATE public.products p
SET image_urls = eslesme.gorseller
FROM public.stores s,
(VALUES
  ('haftalık-sebze-sepeti', jsonb_build_array(
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/product-1-c718d1.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-2-736af8.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/gallery-1-6c3427.jpg'
  )),
  ('organik-domates', jsonb_build_array(
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-2-736af8.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/product-1-c718d1.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-4-5bc8a3.jpg'
  )),
  ('koy-peyniri', jsonb_build_array(
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/gallery-5-35b6e3.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-1-cc7904.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-4-5bc8a3.jpg'
  )),
  ('yoresel-zeytin-karma', jsonb_build_array(
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/product-3-f0e6dc.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/gallery-3-7b46e4.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/gallery-5-35b6e3.jpg'
  )),
  ('cilek-receli', jsonb_build_array(
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-5-7510f9.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/gallery-1-6c3427.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/product-1-c718d1.jpg'
  )),
  ('kuru-domates-zeytinyagi', jsonb_build_array(
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-4-5bc8a3.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/gallery-5-35b6e3.jpg',
    'https://chfulefxczbgurtgavtp.supabase.co/storage/v1/object/public/category-templates/gida/cover-2-736af8.jpg'
  ))
) AS eslesme(urun_slug, gorseller)
WHERE p.store_id = s.id
  AND s.slug = 'kiralik-gida'
  AND s.is_demo = true
  AND p.slug = eslesme.urun_slug;

-- Demo vitrinlerde hiç ürünü olmayan alakasız boş kategorileri temizle
-- (yalnız mağazada dolu başka en az 1 kategori varsa silinir)
DELETE FROM public.product_categories pc
USING public.stores s
WHERE pc.store_id = s.id
  AND s.is_demo = true
  AND NOT EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.category_id = pc.id
  )
  AND EXISTS (
    SELECT 1 FROM public.products p2
    WHERE p2.store_id = s.id
      AND p2.is_active = true
      AND p2.category_id IS NOT NULL
      AND p2.category_id <> pc.id
  );

-- Tablo seviyesi DDL-bitişik yetki sızıntısı bulunmadığını güvenceye al
REVOKE TRUNCATE, MAINTAIN, REFERENCES, TRIGGER
  ON TABLE public.vitrin_whatsapp_orders, public.stores, public.store_articles
  FROM anon, authenticated;

COMMIT;
