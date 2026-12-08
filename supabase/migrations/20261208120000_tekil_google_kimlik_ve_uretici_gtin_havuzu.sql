BEGIN;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS google_store_code text,
  ADD COLUMN IF NOT EXISTS google_place_id text;

ALTER TABLE public.stores
  DROP CONSTRAINT IF EXISTS stores_google_store_code_format,
  DROP CONSTRAINT IF EXISTS stores_google_place_id_length;

ALTER TABLE public.stores
  ADD CONSTRAINT stores_google_store_code_format
    CHECK (google_store_code IS NULL OR google_store_code ~ '^VIXREX-[0-9A-F]{8}$'),
  ADD CONSTRAINT stores_google_place_id_length
    CHECK (
      google_place_id IS NULL
      OR (pg_catalog.length(pg_catalog.btrim(google_place_id)) BETWEEN 4 AND 256)
    );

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
    SET google_store_code =
      'VIXREX-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(id::text, '-', ''), 1, 8))
    WHERE google_store_code IS NULL
       OR google_store_code !~ '^VIXREX-[0-9A-F]{8}$';

    WITH duplicate_places AS (
      SELECT
        s.id,
        row_number() OVER (
          PARTITION BY pg_catalog.btrim(s.google_place_id)
          ORDER BY s.business_verified_at DESC NULLS LAST, s.created_at ASC NULLS LAST, s.id ASC
        ) AS rn
      FROM public.stores s
      WHERE s.google_place_id IS NOT NULL
        AND pg_catalog.btrim(s.google_place_id) <> ''
    )
    UPDATE public.stores s
    SET google_place_id = NULL
    FROM duplicate_places dp
    WHERE s.id = dp.id
      AND dp.rn > 1;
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

CREATE OR REPLACE FUNCTION public.set_stores_default_google_store_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS NOT NULL AND (
    NEW.google_store_code IS NULL OR NEW.google_store_code !~ '^VIXREX-[0-9A-F]{8}$'
  ) THEN
    NEW.google_store_code :=
      'VIXREX-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 8));
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.set_stores_default_google_store_code() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.set_stores_default_google_store_code() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_set_stores_default_google_store_code ON public.stores;
CREATE TRIGGER trg_set_stores_default_google_store_code
  BEFORE INSERT ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.set_stores_default_google_store_code();

CREATE UNIQUE INDEX IF NOT EXISTS idx_stores_google_store_code_unique
  ON public.stores (google_store_code)
  WHERE google_store_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_stores_google_place_id_unique
  ON public.stores (pg_catalog.btrim(google_place_id))
  WHERE google_place_id IS NOT NULL
    AND pg_catalog.btrim(google_place_id) <> '';

GRANT SELECT (google_store_code, google_place_id)
  ON TABLE public.stores
  TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.enforce_stores_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.is_published IS NOT TRUE
     AND NEW.is_published IS TRUE
     AND NEW.cloned_from_slug IS NOT NULL
     AND (NEW.premium_expires_at IS NULL OR NEW.premium_expires_at <= pg_catalog.now()) THEN
    RAISE EXCEPTION 'PREMIUM_REQUIRED';
  END IF;

  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.is_demo IS DISTINCT FROM OLD.is_demo
       OR NEW.rating_score IS DISTINCT FROM OLD.rating_score
       OR NEW.review_count IS DISTINCT FROM OLD.review_count
       OR NEW.cloned_from_slug IS DISTINCT FROM OLD.cloned_from_slug
       OR NEW.premium_expires_at IS DISTINCT FROM OLD.premium_expires_at
       OR NEW.edit_token IS DISTINCT FROM OLD.edit_token
       OR NEW.edit_token_expires_at IS DISTINCT FROM OLD.edit_token_expires_at
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.google_store_code IS DISTINCT FROM OLD.google_store_code
       OR NEW.google_place_id IS DISTINCT FROM OLD.google_place_id THEN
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

WITH duplicate_barcodes AS (
  SELECT
    p.id,
    row_number() OVER (
      PARTITION BY p.store_id, pg_catalog.btrim(p.barcode)
      ORDER BY p.is_visible DESC, p.updated_at DESC NULLS LAST, p.created_at DESC NULLS LAST, p.id ASC
    ) AS rn
  FROM public.products p
  WHERE p.is_active = true
    AND p.barcode IS NOT NULL
    AND pg_catalog.btrim(p.barcode) <> ''
)
UPDATE public.products p
SET barcode = NULL
FROM duplicate_barcodes d
WHERE p.id = d.id
  AND d.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_store_active_barcode_unique
  ON public.products (store_id, pg_catalog.btrim(barcode))
  WHERE is_active = true
    AND barcode IS NOT NULL
    AND pg_catalog.btrim(barcode) <> '';

CREATE TABLE IF NOT EXISTS public.manufacturer_gtin_pool (
  gtin text PRIMARY KEY CHECK (gtin ~ '^[0-9]{8,14}$'),
  brand text NOT NULL DEFAULT '',
  canonical_name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(canonical_name)) > 0),
  description text NOT NULL DEFAULT '',
  manufacturer_domain text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(manufacturer_domain)) > 0),
  product_page_url text NOT NULL DEFAULT '',
  r2_image_urls jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(r2_image_urls) = 'array'),
  youtube_video_url text,
  attributes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(attributes) = 'array'),
  rights_status text NOT NULL CHECK (
    rights_status IN ('verified_supplier_permission', 'verified_feed_terms')
  ),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_manufacturer_gtin_pool_domain
  ON public.manufacturer_gtin_pool (manufacturer_domain);

ALTER TABLE public.manufacturer_gtin_pool ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.manufacturer_gtin_pool FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.manufacturer_gtin_pool TO service_role;

REVOKE TRUNCATE, MAINTAIN, REFERENCES, TRIGGER
  ON TABLE public.stores, public.products, public.manufacturer_gtin_pool
  FROM anon, authenticated;

COMMIT;
