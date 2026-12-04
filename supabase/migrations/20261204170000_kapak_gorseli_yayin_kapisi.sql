create or replace function public.assert_store_publish_ready(p_store jsonb)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_cover text := pg_catalog.btrim(coalesce(p_store ->> 'shelf_image_url', ''));
  v_phone_raw text := pg_catalog.btrim(coalesce(p_store ->> 'whatsapp', ''));
  v_phone_digits text;
  v_phone_canonical text;
begin
  if pg_catalog.btrim(coalesce(p_store ->> 'name', '')) = '' then
    raise exception 'STORE_NAME_REQUIRED';
  end if;

  if v_cover = '' or v_cover !~* '^https?://[^/[:space:]?#]+[^[:space:]]*$' then
    raise exception 'STORE_COVER_IMAGE_REQUIRED';
  end if;

  if v_phone_raw = '' then
    raise exception 'STORE_WHATSAPP_REQUIRED';
  end if;
  if v_phone_raw ~ '[[:alpha:]]' then
    raise exception 'STORE_WHATSAPP_INVALID';
  end if;

  v_phone_digits := pg_catalog.regexp_replace(v_phone_raw, '[^0-9]', '', 'g');
  v_phone_canonical := case
    when v_phone_digits ~ '^05[0-9]{9}$' then '90' || pg_catalog.substr(v_phone_digits, 2)
    when v_phone_digits ~ '^5[0-9]{9}$' then '90' || v_phone_digits
    when v_phone_digits ~ '^905[0-9]{9}$' then v_phone_digits
    else null
  end;
  if v_phone_canonical is null then
    raise exception 'STORE_WHATSAPP_INVALID';
  end if;

  if pg_catalog.btrim(coalesce(p_store ->> 'address', '')) = '' then
    raise exception 'STORE_ADDRESS_REQUIRED';
  end if;
  if pg_catalog.btrim(coalesce(p_store ->> 'province_name', '')) = '' then
    raise exception 'STORE_PROVINCE_REQUIRED';
  end if;
  if pg_catalog.btrim(coalesce(p_store ->> 'district_name', '')) = '' then
    raise exception 'STORE_DISTRICT_REQUIRED';
  end if;
end;
$$;

revoke execute on function public.assert_store_publish_ready(jsonb) from public;
revoke execute on function public.assert_store_publish_ready(jsonb) from anon, authenticated;
