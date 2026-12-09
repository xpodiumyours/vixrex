-- El yapımı B2B üretici izin tabloları, el yapımı GTIN havuzu ve SQL izin barikatlarının sökümü.
-- Resmi Google Merchant API v1 alt hesap izolasyonu ve Gemini otomatik önbellek (Implicit Caching) mimarisine geçiş.

begin;

-- 1) save_invoice_product içinden yalnızca invoice_image_rights bağımlılığını çıkar;
--    C2, Luna, automaticDraft ve beden/varyant ayrıştırma yamalarının tamamını birebir koru.
do $sokum$
declare
  v_imza regprocedure := 'public.save_invoice_product(uuid,text,uuid,jsonb,jsonb,numeric)'::regprocedure;
  v_fonksiyon text := pg_get_functiondef(v_imza);
  v_once text := $frag$      join public.invoice_image_rights r on r.line_id=v_line.id and r.image_url=g->>'kaynakGorsel'
      where g->>'depoUrl'=image.url and g->>'kaynakSayfa'=v_source and coalesce(r.usage_status,'unknown')<>'denied')$frag$;
  v_sonra text := $frag$      where g->>'depoUrl'=image.url and g->>'kaynakSayfa'=v_source)$frag$;
begin
  if position('invoice_image_rights' in v_fonksiyon) > 0 then
    if position(v_once in v_fonksiyon) = 0 then
      raise exception 'SAVE_INVOICE_PRODUCT_IZIN_BLOGU_BEKLENENDEN_FARKLI';
    end if;
    v_fonksiyon := replace(v_fonksiyon, v_once, v_sonra);
    execute v_fonksiyon;
  end if;

  if position('invoice_image_rights' in pg_get_functiondef(v_imza)) > 0 then
    raise exception 'SAVE_INVOICE_PRODUCT_IZIN_BAGIMLILIGI_KALDI';
  end if;

  if has_function_privilege('anon', v_imza, 'EXECUTE')
    or has_function_privilege('authenticated', v_imza, 'EXECUTE')
    or not has_function_privilege('service_role', v_imza, 'EXECUTE') then
    raise exception 'SAVE_INVOICE_PRODUCT_YETKI_BOZULDU';
  end if;
end;
$sokum$;

-- 2) publish_invoice_product: sahiplik, fiyat > 0, stok >= 0, esnaf onayı ve bağlı görsel doğrulamasını koru;
--    el yapımı invoice_image_rights, supplier_permissions ve hakKayitDurumu ('izin_bekliyor') kilitlerini kaldır.
create or replace function public.publish_invoice_product(p_product_id uuid, p_edit_token text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_store uuid;
  v_product public.products%rowtype;
  v_line public.invoice_job_lines%rowtype;
  v_source text;
  v_state jsonb;
  v_price numeric;
  v_stock integer;
  v_ids jsonb;
  v_member public.invoice_job_lines%rowtype;
  v_total integer := 0;
  v_member_count integer := 0;
begin
  select id into v_store from public.stores where edit_token = p_edit_token limit 1;
  if v_store is null or not public._check_store_authorization(v_store, p_edit_token) then
    return jsonb_build_object('success', false, 'hata', 'Vitrin yetkisi geçersiz veya süresi dolmuş.');
  end if;
  select * into v_product from public.products where id = p_product_id and store_id = v_store;
  if not found or v_product.source_type is distinct from 'invoice' then
    return jsonb_build_object('success', false, 'hata', 'Fatura ürünü bulunamadı.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_store::text || ':' || substring(v_product.external_product_id from '^invoice:(.*)$'), 0));
  select l.* into v_line
    from public.invoice_job_lines l
    join public.invoice_jobs j on j.id = l.job_id
   where l.product_id = p_product_id
     and j.store_id = v_store
     and l.id::text = v_product.fatura_kanit->>'satirId'
   for update of l;
  if not found then
    return jsonb_build_object('success', false, 'hata', 'Güncel fatura satırı bulunamadı.');
  end if;
  select * into v_product from public.products where id = p_product_id and store_id = v_store for update;
  if not found or v_line.id::text is distinct from v_product.fatura_kanit->>'satirId' then
    return jsonb_build_object('success', false, 'hata', 'Fatura ürün bağlantısı değişti. Tekrar dene.');
  end if;
  v_source := v_line.catalog_snapshot->>'kaynak';
  if nullif(v_source, '') is null
     or v_source is distinct from v_product.fatura_kanit->>'kaynak'
     or nullif(v_line.catalog_snapshot->>'resmiAd', '') is null then
    return jsonb_build_object('success', false, 'hata', 'Resmî ürün kaynağı doğrulanamadı.');
  end if;
  v_ids := case
    when jsonb_typeof(v_product.fatura_kanit->'satirIdler') = 'array' then v_product.fatura_kanit->'satirIdler'
    else jsonb_build_array(v_line.id::text)
  end;
  if jsonb_array_length(v_ids) < 1 then
    return jsonb_build_object('success', false, 'hata', 'Fatura grubu boş.');
  end if;
  for v_member in
    select * from public.invoice_job_lines
     where job_id = v_line.job_id
       and product_id = p_product_id
       and v_ids ? id::text
     order by id
     for update
  loop
    v_member_count := v_member_count + 1;
    if v_member.catalog_snapshot->>'kaynak' is distinct from v_source
       or v_member.owner_state->>'onayli' is distinct from 'true' then
      return jsonb_build_object('success', false, 'hata', 'Fatura grubundaki kartlar yeniden onaylanmalı.');
    end if;
    begin
      v_stock := case
        when nullif(replace(v_member.owner_state->>'stok', ',', '.'), '')::numeric = trunc(nullif(replace(v_member.owner_state->>'stok', ',', '.'), '')::numeric)
         and nullif(replace(v_member.owner_state->>'stok', ',', '.'), '')::numeric between 0 and 2147483647
        then nullif(replace(v_member.owner_state->>'stok', ',', '.'), '')::numeric::integer
        else null
      end;
      v_price := nullif(
        case
          when strpos(v_member.owner_state->>'satisFiyati', ',') > 0 then replace(replace(v_member.owner_state->>'satisFiyati', '.', ''), ',', '.')
          else v_member.owner_state->>'satisFiyati'
        end,
        ''
      )::numeric;
    exception when invalid_text_representation or numeric_value_out_of_range then
      return jsonb_build_object('success', false, 'hata', 'Grup fiyatı veya stoku geçersiz.');
    end;
    if nullif(replace(v_member.owner_state->>'stok', ',', '.'), '')::numeric < 0
       or v_stock < 0
       or v_price is null
       or v_price <= 0
       or v_price is distinct from v_product.price_amount then
      return jsonb_build_object('success', false, 'hata', 'Grup fiyatı veya stoku değişti.');
    end if;
    v_total := v_total + coalesce(v_stock, 0);
  end loop;
  if v_member_count <> jsonb_array_length(v_ids)
     or v_total is distinct from coalesce(v_product.stock_quantity, 0) then
    return jsonb_build_object('success', false, 'hata', 'Fatura grubu stok toplamı değişti.');
  end if;
  v_state := v_line.owner_state;
  begin
    v_price := nullif(
      case
        when strpos(v_state->>'satisFiyati', ',') > 0 then replace(replace(v_state->>'satisFiyati', '.', ''), ',', '.')
        else v_state->>'satisFiyati'
      end,
      ''
    )::numeric;
    v_stock := case
      when nullif(replace(v_state->>'stok', ',', '.'), '')::numeric = trunc(nullif(replace(v_state->>'stok', ',', '.'), '')::numeric)
       and nullif(replace(v_state->>'stok', ',', '.'), '')::numeric between 0 and 2147483647
      then nullif(replace(v_state->>'stok', ',', '.'), '')::numeric::integer
      else null
    end;
  exception when invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('success', false, 'hata', 'Satış fiyatı veya stok geçersiz.');
  end;
  if v_state is null
     or v_state->>'onayli' is distinct from 'true'
     or v_product.fatura_kanit->>'esnafOnayladi' is distinct from 'true'
     or v_price is null
     or v_price <= 0
     or v_stock < 0
     or nullif(replace(v_state->>'stok', ',', '.'), '')::numeric < 0
     or v_price is distinct from v_product.price_amount then
    return jsonb_build_object('success', false, 'hata', 'Fiyat, stok ve kart onayını yeniden kontrol et.');
  end if;
  if v_product.image_urls is null
     or jsonb_typeof(v_product.image_urls) <> 'array'
     or jsonb_array_length(v_product.image_urls) < 1 then
    return jsonb_build_object('success', false, 'hata', 'En az bir doğru ürün görseli gerekiyor.');
  end if;
  if exists(
    select 1
      from jsonb_array_elements_text(v_product.image_urls) image(url)
     where not exists(
             select 1
               from jsonb_array_elements(
                      case
                        when jsonb_typeof(v_product.fatura_kanit->'gorselKaynaklari') = 'array' then v_product.fatura_kanit->'gorselKaynaklari'
                        else '[]'::jsonb
                      end
                    ) g
              where g->>'depoUrl' = image.url
           )
       and not (
             exists(
               select 1
                 from public.invoice_job_lines l
                where l.job_id = v_line.job_id
                  and l.product_id = p_product_id
                  and v_ids ? l.id::text
                  and coalesce(l.owner_state->'esnafGorselleri', '[]'::jsonb) ? image.url
             )
             and exists(
               select 1
                 from public.stores s
                where s.id = v_store
                  and starts_with(
                        substring(image.url from '^https://[^/]+(/.*)$'),
                        '/storage/v1/object/public/shelf-images/' || s.slug || '/products/'
                      )
             )
           )
  ) then
    return jsonb_build_object('success', false, 'hata', 'Ürün görseli kayıtlı kaynak veya esnaf fotoğrafıyla bağlı değil.');
  end if;
  if exists(
    select 1
      from jsonb_array_elements(
             case
               when jsonb_typeof(v_product.fatura_kanit->'gorselKaynaklari') = 'array' then v_product.fatura_kanit->'gorselKaynaklari'
               else '[]'::jsonb
             end
           ) g
     where g->>'kaynakSayfa' is distinct from v_source
  ) then
    return jsonb_build_object('success', false, 'hata', 'Ürün görselinin güncel kaynak kaydı uygun değil.');
  end if;
  if v_product.is_visible then
    return jsonb_build_object('success', true, 'id', p_product_id, 'zaten_yayinda', true);
  end if;
  perform set_config('vixrex.fatura_yayin_serbest', 'acik', true);
  update public.products
     set is_visible = true,
         updated_at = now()
   where id = p_product_id
     and store_id = v_store;
  return jsonb_build_object('success', true, 'id', p_product_id);
end;
$$;
alter function public.publish_invoice_product(uuid, text) owner to postgres;
revoke execute on function public.publish_invoice_product(uuid, text) from public, anon, authenticated;
grant execute on function public.publish_invoice_product(uuid, text) to service_role;

-- 3) save_invoice_job: invoice_image_rights yazımını kaldır; fatura ve kanıt satırlarını koru.
create or replace function public.save_invoice_job(p_store_id uuid, p_job jsonb, p_lines jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_job_id uuid;
  v_complete boolean;
  v_item jsonb;
  v_line public.invoice_job_lines%rowtype;
  v_source text;
  v_strength text;
  v_expected integer;
begin
  if not exists(select 1 from public.stores where id = p_store_id) then
    raise exception 'FATURA_VITRINI_BULUNAMADI';
  end if;
  if nullif(p_job->>'document_fingerprint', '') is null
     or jsonb_typeof(p_lines) is distinct from 'array'
     or jsonb_array_length(p_lines) < 1 then
    raise exception 'FATURA_ISLEM_GIRDISI_GECERSIZ';
  end if;
  v_expected := jsonb_array_length(p_lines);
  if (select count(distinct (u->>'line_index')::integer) from jsonb_array_elements(p_lines) u) <> v_expected then
    raise exception 'FATURA_SATIRLARI_TEKRARLI';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':' || (p_job->>'document_fingerprint'), 0));
  insert into public.invoice_jobs(
    store_id, document_fingerprint, status, supplier_name, supplier_tax_id, supplier_address, supplier_site,
    supplier_trace, document_adet, document_total, document_warning, document_type, document_no, document_date,
    goods_total, vat_total, discount_total, payable_total, discovery_state
  ) values (
    p_store_id, p_job->>'document_fingerprint', p_job->>'status', coalesce(p_job->>'supplier_name', ''),
    coalesce(p_job->>'supplier_tax_id', ''), coalesce(p_job->>'supplier_address', ''), coalesce(p_job->>'supplier_site', ''),
    p_job->'supplier_trace', (p_job->>'document_adet')::numeric, (p_job->>'document_total')::numeric,
    coalesce(p_job->>'document_warning', ''), coalesce(p_job->>'document_type', ''), coalesce(p_job->>'document_no', ''),
    (p_job->>'document_date')::date, (p_job->>'goods_total')::numeric, (p_job->>'vat_total')::numeric,
    (p_job->>'discount_total')::numeric, (p_job->>'payable_total')::numeric, coalesce(p_job->'discovery_state', '{}'::jsonb)
  ) on conflict(store_id, document_fingerprint) do nothing;
  select id, ingest_complete into v_job_id, v_complete
    from public.invoice_jobs
   where store_id = p_store_id
     and document_fingerprint = p_job->>'document_fingerprint'
   for update;
  if v_complete then
    return jsonb_build_object('success', true, 'id', v_job_id, 'mevcut', true);
  end if;
  for v_item in select u from jsonb_array_elements(p_lines) u order by (u->>'line_index')::integer loop
    insert into public.invoice_job_lines(
      job_id, line_index, raw_line, model, product_name, barcode, variant_name, size_text, qty,
      qty_unit, unit_price, line_total, confidence, outcome, brand, warning, catalog_snapshot, conflict_snapshot
    ) values (
      v_job_id, (v_item->>'line_index')::integer, coalesce(v_item->>'raw_line', ''), coalesce(v_item->>'model', ''),
      coalesce(v_item->>'product_name', ''), coalesce(v_item->>'barcode', ''), coalesce(v_item->>'variant_name', ''),
      coalesce(v_item->>'size_text', ''), (v_item->>'qty')::numeric, coalesce(v_item->>'qty_unit', ''),
      (v_item->>'unit_price')::numeric, (v_item->>'line_total')::numeric, coalesce((v_item->>'confidence')::numeric, 0),
      v_item->>'outcome', coalesce(v_item->>'brand', ''), coalesce(v_item->>'warning', ''),
      nullif(v_item->'catalog_snapshot', 'null'::jsonb), nullif(v_item->'conflict_snapshot', 'null'::jsonb)
    ) on conflict(job_id, line_index) do nothing;
  end loop;
  if (select count(*) from public.invoice_job_lines where job_id = v_job_id) < v_expected then
    raise exception 'FATURA_SATIR_KAYDI_EKSIK';
  end if;
  for v_line in select * from public.invoice_job_lines where job_id = v_job_id order by line_index for update loop
    v_source := coalesce(nullif(v_line.catalog_snapshot->>'kaynak', ''), 'fatura');
    v_strength := case when v_line.catalog_snapshot is not null then 'strong' when v_line.confidence >= 0.6 then 'partial' else 'weak' end;
    insert into public.invoice_line_evidence(line_id, field_name, value_text, source, strength)
    values
      (v_line.id, 'urun_adi', coalesce(nullif(v_line.catalog_snapshot->>'resmiAd', ''), v_line.product_name), v_source, v_strength),
      (v_line.id, 'kod', coalesce(nullif(v_line.model, ''), v_line.barcode), v_source, case when v_line.catalog_snapshot is not null then 'strong' else 'weak' end)
    on conflict(line_id, field_name, source) do update
      set value_text = excluded.value_text,
          strength = excluded.strength,
          checked_at = now();
    if v_line.catalog_snapshot is not null then
      insert into public.invoice_line_candidates(line_id, url, platform)
        values(v_line.id, v_source, coalesce(p_job->'supplier_trace'->>'platform', ''))
        on conflict(line_id, url) do nothing;
    end if;
  end loop;
  update public.invoice_jobs set ingest_complete = true, updated_at = now() where id = v_job_id;
  return jsonb_build_object('success', true, 'id', v_job_id, 'mevcut', false);
end;
$$;
alter function public.save_invoice_job(uuid, jsonb, jsonb) owner to postgres;
revoke execute on function public.save_invoice_job(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_invoice_job(uuid, jsonb, jsonb) to service_role;

-- 4) replace_invoice_line: 8 parametreli imzayı kesintisiz geçiş için koru, invoice_image_rights işlemlerini kaldır.
create or replace function public.replace_invoice_line(
  p_store_id uuid,
  p_job_id uuid,
  p_line_id uuid,
  p_line jsonb,
  p_evidence jsonb,
  p_candidates jsonb,
  p_rights jsonb default '[]'::jsonb,
  p_discovery jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_old public.invoice_job_lines%rowtype;
  v_reset boolean;
begin
  perform 1 from public.invoice_jobs where id = p_job_id and store_id = p_store_id for update;
  if not found then raise exception 'FATURA_ISLEMI_BULUNAMADI'; end if;
  select * into v_old from public.invoice_job_lines where id = p_line_id and job_id = p_job_id for update;
  if not found then raise exception 'FATURA_SATIRI_BULUNAMADI'; end if;
  v_reset := v_old.model is distinct from p_line->>'model'
    or v_old.barcode is distinct from p_line->>'barcode'
    or v_old.brand is distinct from p_line->>'brand'
    or v_old.outcome is distinct from p_line->>'outcome'
    or v_old.catalog_snapshot is distinct from p_line->'catalog_snapshot';
  update public.invoice_job_lines
     set model = p_line->>'model',
         product_name = p_line->>'product_name',
         barcode = p_line->>'barcode',
         brand = p_line->>'brand',
         outcome = p_line->>'outcome',
         warning = p_line->>'warning',
         catalog_snapshot = p_line->'catalog_snapshot',
         conflict_snapshot = p_line->'conflict_snapshot',
         owner_state = case when v_reset and v_old.owner_state is not null then v_old.owner_state || '{"onayli":false,"stokOnaylandi":false}'::jsonb else v_old.owner_state end,
         owner_state_updated_at = case when v_reset then now() else v_old.owner_state_updated_at end
   where id = p_line_id;
  delete from public.invoice_line_evidence where line_id = p_line_id;
  insert into public.invoice_line_evidence(line_id, field_name, value_text, source, strength)
    select p_line_id, u->>'field_name', u->>'value_text', u->>'source', u->>'strength'
      from jsonb_array_elements(coalesce(p_evidence, '[]'::jsonb)) u;
  delete from public.invoice_line_candidates where line_id = p_line_id;
  insert into public.invoice_line_candidates(line_id, url, platform)
    select p_line_id, u->>'url', coalesce(u->>'platform', '')
      from jsonb_array_elements(coalesce(p_candidates, '[]'::jsonb)) u;
  update public.invoice_jobs
     set discovery_state = coalesce(p_discovery, '{}'::jsonb),
         updated_at = now()
   where id = p_job_id;
  return jsonb_build_object(
    'success', true,
    'onaySifirlandi', v_reset,
    'sahipDurumu', case when v_reset and v_old.owner_state is not null then v_old.owner_state || '{"onayli":false,"stokOnaylandi":false}'::jsonb else v_old.owner_state end
  );
end;
$$;
alter function public.replace_invoice_line(uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb) owner to postgres;
revoke execute on function public.replace_invoice_line(uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.replace_invoice_line(uuid, uuid, uuid, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;

-- 5) El yapımı 3 izin RPC fonksiyonunu ve 5 el yapımı tabloyu tamamen düşür
--    (stores.google_store_code ve stores.google_place_id resmi alanları korunur).
drop function if exists public.approve_supplier_permission_request(text);
drop function if exists public.get_supplier_permission_request(text);
drop function if exists public.create_supplier_permission_request(uuid, text, text, text, jsonb, jsonb);

drop table if exists public.supplier_permission_products;
drop table if exists public.supplier_permission_requests;
drop table if exists public.supplier_permissions;
drop table if exists public.invoice_image_rights;
drop table if exists public.manufacturer_gtin_pool;

notify pgrst, 'reload schema';

commit;
