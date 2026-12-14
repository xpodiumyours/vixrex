begin;

create or replace function public.fatura_kok_model_kodu(p_model text, p_size text)
returns text
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_model text := lower(btrim(coalesce(p_model, '')));
  v_size text := lower(btrim(coalesce(p_size, '')));
  v_cands text[] := array[]::text[];
  v_cand text;
  v_len integer;
  v_prefix text;
  v_age text[];
begin
  if v_model = '' then
    return '';
  end if;
  if v_size = '' then
    return v_model;
  end if;
  v_cands := array_append(v_cands, v_size);
  if regexp_replace(v_size, '\s+', '', 'g') <> v_size then
    v_cands := array_append(v_cands, regexp_replace(v_size, '\s+', '', 'g'));
  end if;
  v_age := regexp_match(v_size, '^(\d+)\s*(?:ya[sş]|ay)(?:l[ıi]k)?$');
  if v_age is not null and v_age[1] is not null then
    v_cands := array_append(v_cands, v_age[1]);
  end if;
  foreach v_cand in array v_cands loop
    v_len := char_length(v_cand);
    if v_len > 0
       and char_length(v_model) > v_len + 1
       and right(v_model, v_len) = v_cand
       and substr(v_model, char_length(v_model) - v_len, 1) ~ '[-_/\s.]' then
      v_prefix := regexp_replace(substr(v_model, 1, char_length(v_model) - v_len - 1), '[-_/\s.]+$', '');
      if v_prefix <> '' then
        return v_prefix;
      end if;
    end if;
  end loop;
  return v_model;
end;
$$;

alter function public.fatura_kok_model_kodu(text, text) owner to postgres;

create or replace function public.save_invoice_product(
  p_store_id uuid,
  p_edit_token text,
  p_line_id uuid,
  p_product jsonb,
  p_evidence jsonb,
  p_purchase_price numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_line public.invoice_job_lines%rowtype;
  v_current public.products%rowtype;
  v_result jsonb;
  v_id uuid;
  v_created boolean := false;
  v_mode text;
  v_source text;
  v_identity text;
  v_root_code text;
  v_state jsonb;
  v_price numeric;
  v_stock integer;
  v_quantity numeric;
  v_ids jsonb;
  v_member_count integer := 0;
  v_job_total integer := 0;
  v_has_fractional boolean := false;
  v_all_null_stock boolean := true;
  v_group_price numeric;
  v_group_purchase_max numeric;
  v_other_total integer := 0;
  v_final_stock integer;
  v_job_variants_obj jsonb := '{}'::jsonb;
  v_prev_islem_map jsonb := '{}'::jsonb;
  v_new_islem_map jsonb := '{}'::jsonb;
  v_variants jsonb := '[]'::jsonb;
  v_images jsonb;
  v_proofs jsonb;
  v_authoritative_job uuid;
  v_product_name text;
  v_purchase numeric;
begin
  if not public._check_store_authorization(p_store_id, p_edit_token) then
    raise exception 'UNAUTHORIZED';
  end if;

  select l.* into v_line
    from public.invoice_job_lines l
    join public.invoice_jobs j on j.id = l.job_id
   where l.id = p_line_id
     and j.store_id = p_store_id;
  if not found then
    raise exception 'FATURA_SATIRI_BULUNAMADI';
  end if;

  if v_line.outcome = 'kanitli'
     and (v_line.catalog_snapshot is null or nullif(v_line.catalog_snapshot->>'kaynak', '') is null) then
    raise exception 'FATURA_KAYNAK_KANITI_EKSIK';
  end if;

  v_source := v_line.catalog_snapshot->>'kaynak';
  v_root_code := coalesce(
    nullif(public.fatura_kok_model_kodu(v_line.model, v_line.size_text), ''),
    case
      when v_line.catalog_snapshot->>'dayanak' = 'barkod' and btrim(coalesce(v_line.size_text, '')) = ''
        then lower(btrim(nullif(v_line.barcode, '')))
      else nullif(lower(btrim(coalesce(p_product->>'kokModelKodu', ''))), '')
    end
  );
  v_identity := case
    when v_line.outcome = 'kanitli' and v_source is not null and v_root_code is not null
      then md5(jsonb_build_array(
        lower(btrim(coalesce(v_line.catalog_snapshot->>'kaynakFirma', v_line.catalog_snapshot->>'marka', ''))),
        v_source,
        v_root_code,
        lower(btrim(coalesce(v_line.variant_name, '')))
      )::text)
    else v_line.id::text
  end;

  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text||':'||v_identity, 0));

  select * into v_line from public.invoice_job_lines where id = p_line_id for update;

  if p_evidence->>'automaticDraft' = 'true' and v_line.product_id is not null then
    select * into v_current from public.products where id = v_line.product_id and store_id = p_store_id;
    if not found then
      raise exception 'FATURA_BAGLI_URUN_BULUNAMADI';
    end if;
    return jsonb_build_object('success', true, 'id', v_current.id, 'slug', v_current.slug, 'created', false, 'kayit', 'mevcut');
  end if;

  v_state := v_line.owner_state;
  v_price := nullif(
    case
      when strpos(v_state->>'satisFiyati', ',') > 0 then replace(replace(v_state->>'satisFiyati', '.', ''), ',', '.')
      else v_state->>'satisFiyati'
    end,
    ''
  )::numeric;
  v_quantity := nullif(replace(v_state->>'stok', ',', '.'), '')::numeric;
  v_stock := case
    when v_quantity = trunc(v_quantity) and v_quantity between 0 and 2147483647
      then v_quantity::integer
    else null
  end;

  if v_state is null
     or v_price is distinct from (p_product->>'priceAmount')::numeric
     or v_quantity < 0
     or v_stock::numeric is distinct from nullif(p_product->>'stockQuantity', '')::numeric
     or coalesce(v_state->>'onayli', 'false') is distinct from coalesce(p_evidence->>'esnafOnayladi', 'false')
     or coalesce(v_state->>'stokOnaylandi', 'false') is distinct from coalesce(p_evidence->>'stokOnaylandi', 'false') then
    raise exception 'FATURA_ONAY_DURUMU_DEGISTI';
  end if;

  if exists(
    select 1
      from jsonb_array_elements_text(coalesce(p_product->'imageUrls', '[]'::jsonb)) image(url)
     where not exists(
             select 1
               from jsonb_array_elements(coalesce(p_evidence->'gorselKaynaklari', '[]'::jsonb)) g
              where g->>'depoUrl' = image.url
                and g->>'kaynakSayfa' = v_source
           )
       and not (
             coalesce(v_state->'esnafGorselleri', '[]'::jsonb) ? image.url
             and exists(
                   select 1
                     from public.stores s
                    where s.id = p_store_id
                      and starts_with(
                            substring(image.url from '^https://[^/]+(/.*)$'),
                            '/storage/v1/object/public/shelf-images/' || s.slug || '/products/'
                          )
                 )
           )
  ) then
    raise exception 'FATURA_GORSEL_KAYNAK_EKSIK';
  end if;

  if v_line.product_id is not null then
    select * into v_current from public.products where id = v_line.product_id and store_id = p_store_id for update;
    if not found then
      raise exception 'FATURA_BAGLI_URUN_BULUNAMADI';
    end if;
    if v_current.external_product_id is not distinct from 'invoice:' || v_identity then
      v_id := v_current.id;
      v_created := false;
    elsif v_current.fatura_kanit->>'satirId' = v_line.id::text then
      v_id := v_current.id;
      v_created := false;
      update public.products set external_product_id = 'invoice:' || v_identity where id = v_id and store_id = p_store_id;
    end if;
  end if;

  if v_id is null then
    v_result := public.create_store_product_v3(
      p_store_id => p_store_id,
      p_edit_token => p_edit_token,
      p_name => coalesce(v_line.catalog_snapshot->>'resmiAd', p_product->>'name'),
      p_description => coalesce(v_line.catalog_snapshot->>'aciklama', p_product->>'description', ''),
      p_price_text => p_product->>'priceText',
      p_price_amount => (p_product->>'priceAmount')::numeric,
      p_image_urls => p_product->'imageUrls',
      p_category_id => nullif(p_product->>'categoryId', '')::uuid,
      p_source_type => 'invoice',
      p_external_product_id => 'invoice:' || v_identity,
      p_is_visible => false,
      p_sort_order => coalesce((p_product->>'sortOrder')::integer, 0),
      p_brand => coalesce(v_line.catalog_snapshot->>'marka', v_line.brand),
      p_barcode => nullif(v_line.barcode, ''),
      p_stock_quantity => (p_product->>'stockQuantity')::integer,
      p_stock_status => p_product->>'stockStatus',
      p_metadata => p_product->'metadata',
      p_variants => coalesce(p_product->'variants', '[]'::jsonb)
    );
    if v_result->>'success' is distinct from 'true' then
      raise exception 'FATURA_URUN_YAZILAMADI';
    end if;
    v_id := (v_result->>'id')::uuid;
    v_created := coalesce((v_result->>'created')::boolean, true);
    select * into v_current from public.products where id = v_id and store_id = p_store_id for update;
    if not found then
      raise exception 'FATURA_BAGLI_URUN_BULUNAMADI';
    end if;
  end if;

  update public.invoice_job_lines set product_id = v_id, product_linked_at = now() where id = p_line_id;

  perform 1 from public.invoice_job_lines where job_id = v_line.job_id and product_id = v_id order by id for update;

  select
    jsonb_agg(id::text order by line_index),
    count(*)::integer,
    coalesce(sum(
      case
        when nullif(replace(owner_state->>'stok', ',', '.'), '')::numeric = trunc(nullif(replace(owner_state->>'stok', ',', '.'), '')::numeric)
         and nullif(replace(owner_state->>'stok', ',', '.'), '')::numeric between 0 and 2147483647
        then nullif(replace(owner_state->>'stok', ',', '.'), '')::numeric::integer
        else 0
      end
    ), 0)::integer,
    coalesce(bool_or(
      nullif(replace(owner_state->>'stok', ',', '.'), '') is not null
      and nullif(replace(owner_state->>'stok', ',', '.'), '')::numeric <> trunc(nullif(replace(owner_state->>'stok', ',', '.'), '')::numeric)
    ), false),
    coalesce(bool_and(nullif(btrim(coalesce(owner_state->>'stok', '')), '') is null), true),
    max(nullif(
      case
        when strpos(owner_state->>'satisFiyati', ',') > 0 then replace(replace(owner_state->>'satisFiyati', '.', ''), ',', '.')
        else owner_state->>'satisFiyati'
      end,
      ''
    )::numeric),
    max(case when unit_price is not null and unit_price > 0 then unit_price else null end)
  into
    v_ids,
    v_member_count,
    v_job_total,
    v_has_fractional,
    v_all_null_stock,
    v_group_price,
    v_group_purchase_max
  from public.invoice_job_lines
  where job_id = v_line.job_id and product_id = v_id;

  with job_lines as (
    select
      l.line_index,
      btrim(coalesce(l.variant_name, '')) as color,
      btrim(coalesce(l.size_text, '')) as size,
      nullif(btrim(coalesce(l.model, '')), '') as sku,
      nullif(btrim(coalesce(l.barcode, '')), '') as barcode,
      case
        when nullif(replace(l.owner_state->>'stok', ',', '.'), '')::numeric = trunc(nullif(replace(l.owner_state->>'stok', ',', '.'), '')::numeric)
         and nullif(replace(l.owner_state->>'stok', ',', '.'), '')::numeric between 0 and 2147483647
        then nullif(replace(l.owner_state->>'stok', ',', '.'), '')::numeric::integer
        else null
      end as qty,
      nullif(
        case
          when strpos(l.owner_state->>'satisFiyati', ',') > 0 then replace(replace(l.owner_state->>'satisFiyati', '.', ''), ',', '.')
          else l.owner_state->>'satisFiyati'
        end,
        ''
      )::numeric as price_amount
    from public.invoice_job_lines l
    where l.job_id = v_line.job_id
      and l.product_id = v_id
  ), keyed as (
    select
      *,
      'iv-' || coalesce(nullif(array_to_string(
        array_remove(array[
          nullif(btrim(regexp_replace(lower(translate(color, 'IİŞĞÜÖÇşığüöçÂÎÛâîû', 'iisguocsiguocaiuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), ''),
          nullif(btrim(regexp_replace(lower(translate(size, 'IİŞĞÜÖÇşığüöçÂÎÛâîû', 'iisguocsiguocaiuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), '')
        ], null),
        '-'
      ), ''), 'standart') as var_id
    from job_lines
    where color <> '' or size <> ''
  ), grouped as (
    select
      var_id,
      min(line_index) as first_idx,
      max(nullif(color, '')) as color,
      max(nullif(size, '')) as size,
      max(sku) as sku,
      max(barcode) as barcode,
      sum(qty) filter (where qty is not null) as qty_sum,
      bool_or(qty is not null) as has_qty,
      max(price_amount) filter (where price_amount is not null and price_amount > 0) as price_amount
    from keyed
    group by var_id
  )
  select coalesce(
    jsonb_object_agg(
      var_id,
      jsonb_strip_nulls(jsonb_build_object(
        'id', var_id,
        'firstIdx', first_idx,
        'options', jsonb_strip_nulls(jsonb_build_object('color', color, 'size', size)),
        'sku', sku,
        'barcode', barcode,
        'stockQuantity', case when has_qty then qty_sum else null end,
        'priceAmount', price_amount
      ))
    ),
    '{}'::jsonb
  )
  into v_job_variants_obj
  from grouped;

  v_prev_islem_map := case
    when jsonb_typeof(v_current.fatura_kanit->'islemVaryantStoklari') = 'object'
      then v_current.fatura_kanit->'islemVaryantStoklari'
    else '{}'::jsonb
  end;

  select coalesce(sum(coalesce((e.value->>'toplam')::integer, 0)), 0)::integer
    into v_other_total
    from jsonb_each(v_prev_islem_map) e
   where e.key <> v_line.job_id::text;

  if v_prev_islem_map = '{}'::jsonb
     and not v_created
     and nullif(v_current.fatura_kanit->>'satirId', '') is not null then
    select job_id into v_authoritative_job
      from public.invoice_job_lines
     where id = nullif(v_current.fatura_kanit->>'satirId', '')::uuid;
    if v_authoritative_job is not null and v_authoritative_job <> v_line.job_id then
      v_other_total := coalesce(v_current.stock_quantity, 0);
    end if;
  end if;

  v_new_islem_map := v_prev_islem_map || jsonb_build_object(
    v_line.job_id::text,
    jsonb_build_object(
      'toplam', v_job_total,
      'varyantlar', v_job_variants_obj
    )
  );

  if v_member_count = 1
     and v_other_total = 0
     and (v_prev_islem_map - v_line.job_id::text) = '{}'::jsonb
     and jsonb_typeof(p_product->'variants') = 'array'
     and jsonb_array_length(p_product->'variants') > 0
     and not exists(
       select 1
         from jsonb_array_elements(p_product->'variants') el
        where coalesce(el->>'id', '') like 'iv-%'
     ) then
    v_variants := p_product->'variants';
  else
    with all_entries as (
      select
        v.key as var_id,
        v.value as obj,
        coalesce((v.value->>'firstIdx')::integer, 0) as first_idx
      from jsonb_each(v_new_islem_map) j
      cross join lateral jsonb_each(coalesce(j.value->'varyantlar', '{}'::jsonb)) v
    ), merged as (
      select
        var_id,
        min(first_idx) as first_idx,
        (array_agg(obj->'options' order by first_idx))[1] as options,
        max(nullif(obj->>'sku', '')) as sku,
        max(nullif(obj->>'barcode', '')) as barcode,
        sum((obj->>'stockQuantity')::integer) filter (where nullif(obj->>'stockQuantity', '') is not null) as stock_sum,
        bool_or(nullif(obj->>'stockQuantity', '') is not null) as has_stock,
        max((obj->>'priceAmount')::numeric) filter (where nullif(obj->>'priceAmount', '') is not null) as price_amount
      from all_entries
      group by var_id
    )
    select coalesce(
      jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object(
          'id', var_id,
          'options', options,
          'sku', sku,
          'barcode', barcode,
          'stockQuantity', case when has_stock then stock_sum else null end,
          'priceAmount', price_amount
        ))
        order by first_idx, var_id
      ),
      '[]'::jsonb
    )
    into v_variants
    from merged;
    if v_variants = '[]'::jsonb
       and jsonb_typeof(p_product->'variants') = 'array'
       and jsonb_array_length(p_product->'variants') > 0 then
      v_variants := p_product->'variants';
    end if;
  end if;

  if v_other_total = 0 and ((v_member_count = 1 and v_has_fractional) or v_all_null_stock) then
    v_final_stock := null;
  else
    v_final_stock := v_other_total + v_job_total;
  end if;

  v_product_name := case
    when jsonb_array_length(v_ids) > 1 then coalesce(nullif(p_product->>'name', ''), v_line.catalog_snapshot->>'resmiAd')
    else coalesce(v_line.catalog_snapshot->>'resmiAd', p_product->>'name')
  end;

  if v_member_count > 1 or v_other_total > 0 then
    select coalesce(jsonb_agg(distinct u), '[]'::jsonb) into v_images
      from jsonb_array_elements(coalesce(v_current.image_urls, '[]'::jsonb) || coalesce(p_product->'imageUrls', '[]'::jsonb)) u;
    select coalesce(jsonb_agg(distinct g), '[]'::jsonb) into v_proofs
      from jsonb_array_elements(coalesce(v_current.fatura_kanit->'gorselKaynaklari', '[]'::jsonb) || coalesce(p_evidence->'gorselKaynaklari', '[]'::jsonb)) g;
  else
    v_images := coalesce(p_product->'imageUrls', '[]'::jsonb);
    v_proofs := coalesce(p_evidence->'gorselKaynaklari', '[]'::jsonb);
  end if;

  v_mode := case when v_created then 'yeni' else 'guncellendi' end;

  v_result := public.update_store_product_v2(
    p_product_id => v_id,
    p_edit_token => p_edit_token,
    p_name => v_product_name,
    p_description => coalesce(v_line.catalog_snapshot->>'aciklama', p_product->>'description', ''),
    p_price_text => p_product->>'priceText',
    p_price_amount => coalesce(v_group_price, v_price, v_current.price_amount),
    p_image_urls => v_images,
    p_category_id => nullif(p_product->>'categoryId', '')::uuid,
    p_stock_quantity => v_final_stock,
    p_stock_status => p_product->>'stockStatus',
    p_brand => coalesce(v_line.catalog_snapshot->>'marka', v_line.brand),
    p_barcode => nullif(v_line.barcode, ''),
    p_metadata => coalesce(p_product->'metadata', v_current.metadata),
    p_variants => v_variants,
    p_clear_category => nullif(p_product->>'categoryId', '') is null,
    p_clear_stock_quantity => v_final_stock is null,
    p_clear_price_amount => coalesce(v_group_price, v_price, v_current.price_amount) is null
  );

  if v_result->>'success' is distinct from 'true' or v_id is null then
    raise exception 'FATURA_URUN_YAZILAMADI';
  end if;

  update public.products
     set fatura_kanit = p_evidence || jsonb_build_object(
           'kartDurumu', v_line.outcome,
           'satirId', v_line.id,
           'kaynak', v_source,
           'satirIdler', v_ids,
           'gorselKaynaklari', v_proofs,
           'oncekiStokToplami', v_other_total,
           'islemVaryantStoklari', v_new_islem_map,
           'esnafOnayladi', coalesce(v_state->>'onayli', 'false') = 'true',
           'stokOnaylandi', coalesce(v_state->>'stokOnaylandi', 'false') = 'true'
         )
   where id = v_id and store_id = p_store_id;

  v_purchase := greatest(coalesce(v_group_purchase_max, 0), coalesce(p_purchase_price, 0));
  if v_purchase > 0 then
    insert into public.product_purchase_prices(product_id, store_id, amount, updated_at)
    values(v_id, p_store_id, v_purchase, now())
    on conflict(product_id) do update
      set amount = greatest(public.product_purchase_prices.amount, excluded.amount),
          updated_at = excluded.updated_at;
  end if;

  return jsonb_build_object('success', true, 'id', v_id, 'slug', coalesce(v_result->>'slug', v_current.slug), 'created', v_created, 'kayit', v_mode);
end;
$$;

alter function public.save_invoice_product(uuid, text, uuid, jsonb, jsonb, numeric) owner to postgres;
revoke execute on function public.save_invoice_product(uuid, text, uuid, jsonb, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.save_invoice_product(uuid, text, uuid, jsonb, jsonb, numeric) to service_role;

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
  v_member_var_id text;
  v_line_var_id text;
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
    v_member_var_id := null;
    if btrim(coalesce(v_member.size_text, '')) <> '' or btrim(coalesce(v_member.variant_name, '')) <> '' then
      v_member_var_id := 'iv-' || coalesce(nullif(array_to_string(
        array_remove(array[
          nullif(btrim(regexp_replace(lower(translate(coalesce(v_member.variant_name, ''), 'IİŞĞÜÖÇşığüöçÂÎÛâîû', 'iisguocsiguocaiuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), ''),
          nullif(btrim(regexp_replace(lower(translate(coalesce(v_member.size_text, ''), 'IİŞĞÜÖÇşığüöçÂÎÛâîû', 'iisguocsiguocaiuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), '')
        ], null),
        '-'
      ), ''), 'standart');
    end if;
    if nullif(replace(v_member.owner_state->>'stok', ',', '.'), '')::numeric < 0
       or v_stock < 0
       or v_price is null
       or v_price <= 0
       or (
         v_price is distinct from v_product.price_amount
         and not exists(
           select 1
             from jsonb_array_elements(
                    case when jsonb_typeof(v_product.variants) = 'array' then v_product.variants else '[]'::jsonb end
                  ) vv
            where (
                    (v_member_var_id is not null and vv->>'id' = v_member_var_id)
                    or (
                      lower(btrim(coalesce(vv->'options'->>'color', ''))) = lower(btrim(coalesce(v_member.variant_name, '')))
                      and lower(btrim(coalesce(vv->'options'->>'size', ''))) = lower(btrim(coalesce(v_member.size_text, '')))
                    )
                  )
              and nullif(vv->>'priceAmount', '')::numeric is not null
              and v_price = (vv->>'priceAmount')::numeric
         )
       ) then
      return jsonb_build_object('success', false, 'hata', 'Grup fiyatı veya stoku değişti.');
    end if;
    v_total := v_total + coalesce(v_stock, 0);
  end loop;
  if v_member_count <> jsonb_array_length(v_ids)
     or (
       v_product.stock_quantity is not null
       and (coalesce((v_product.fatura_kanit->>'oncekiStokToplami')::integer, 0) + v_total) is distinct from v_product.stock_quantity
     )
     or (v_product.stock_quantity is null and v_total <> 0) then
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
  v_line_var_id := null;
  if btrim(coalesce(v_line.size_text, '')) <> '' or btrim(coalesce(v_line.variant_name, '')) <> '' then
    v_line_var_id := 'iv-' || coalesce(nullif(array_to_string(
      array_remove(array[
        nullif(btrim(regexp_replace(lower(translate(coalesce(v_line.variant_name, ''), 'IİŞĞÜÖÇşığüöçÂÎÛâîû', 'iisguocsiguocaiuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), ''),
        nullif(btrim(regexp_replace(lower(translate(coalesce(v_line.size_text, ''), 'IİŞĞÜÖÇşığüöçÂÎÛâîû', 'iisguocsiguocaiuaiu')), '[^a-z0-9]+', '-', 'g'), '-'), '')
      ], null),
      '-'
    ), ''), 'standart');
  end if;
  if v_state is null
     or v_state->>'onayli' is distinct from 'true'
     or v_product.fatura_kanit->>'esnafOnayladi' is distinct from 'true'
     or v_price is null
     or v_price <= 0
     or v_stock < 0
     or nullif(replace(v_state->>'stok', ',', '.'), '')::numeric < 0
     or (
       v_price is distinct from v_product.price_amount
       and not exists(
         select 1
           from jsonb_array_elements(
                  case when jsonb_typeof(v_product.variants) = 'array' then v_product.variants else '[]'::jsonb end
                ) vv
          where (
                  (v_line_var_id is not null and vv->>'id' = v_line_var_id)
                  or (
                    lower(btrim(coalesce(vv->'options'->>'color', ''))) = lower(btrim(coalesce(v_line.variant_name, '')))
                    and lower(btrim(coalesce(vv->'options'->>'size', ''))) = lower(btrim(coalesce(v_line.size_text, '')))
                  )
                )
            and nullif(vv->>'priceAmount', '')::numeric is not null
            and v_price = (vv->>'priceAmount')::numeric
       )
     ) then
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

create or replace function public.create_product_hold(
  p_store_slug text,
  p_product_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_customer_notes text default '',
  p_variant_key text default null,
  p_quantity integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_store_slug text := pg_catalog.btrim(coalesce(p_store_slug, ''));
  v_product_slug text := pg_catalog.btrim(coalesce(p_product_slug, ''));
  v_customer_name text := pg_catalog.btrim(coalesce(p_customer_name, ''));
  v_customer_phone text := pg_catalog.btrim(coalesce(p_customer_phone, ''));
  v_customer_notes text := pg_catalog.btrim(coalesce(p_customer_notes, ''));
  v_variant_key text := nullif(pg_catalog.btrim(coalesce(p_variant_key, '')), '');
  v_daily_count integer;
  v_product record;
  v_variant jsonb;
  v_variant_stock integer;
  v_variant_holds integer := 0;
  v_store_user_id uuid;
  v_active_holds integer := 0;
  v_plaintext_token text;
  v_token_hash text;
  v_appt_id uuid;
  v_expires_at timestamptz;
  v_service_title text;
begin
  if p_quantity is null
    or p_quantity < 1
    or p_quantity > 10
    or v_store_slug = ''
    or v_product_slug = ''
    or char_length(v_customer_name) not between 2 and 120
    or char_length(v_customer_phone) not between 7 and 32
    or char_length(v_customer_notes) > 240
  then
    raise exception 'INVALID_HOLD_INPUT';
  end if;

  select count(*)::integer into v_daily_count
  from public.appointments
  where customer_phone = v_customer_phone
    and reservation_kind = 'product_hold'
    and created_at > now() - interval '24 hours';

  if v_daily_count >= 5 then
    raise exception 'DAILY_LIMIT_EXCEEDED';
  end if;

  select p.id, p.name, p.price_text, p.stock_quantity, p.variants, s.user_id as store_user_id, s.name as store_name
  into v_product
  from public.products p
  join public.stores s on s.id = p.store_id
  where s.slug = v_store_slug
    and s.is_published = true
    and p.slug = v_product_slug
    and p.is_active = true
    and p.is_visible = true
  for update of p;

  if not found then
    raise exception 'PRODUCT_NOT_FOUND';
  end if;

  v_store_user_id := v_product.store_user_id;

  update public.appointments
  set status = 'expired'
  where product_id = v_product.id
    and reservation_kind = 'product_hold'
    and status = 'pending'
    and expires_at <= now();

  if v_product.variants is not null
     and jsonb_typeof(v_product.variants) = 'array'
     and jsonb_array_length(v_product.variants) > 0 then
    if v_variant_key is null then
      raise exception 'VARIANT_REQUIRED';
    end if;

    select elem
      into v_variant
      from jsonb_array_elements(v_product.variants) elem
     where elem->>'id' = v_variant_key
     limit 1;

    if not found then
      raise exception 'VARIANT_NOT_FOUND';
    end if;

    if lower(coalesce(v_variant->>'stockStatus', '')) like '%tükendi%'
       or lower(coalesce(v_variant->>'stockStatus', '')) like '%tukendi%' then
      raise exception 'STOCK_UNAVAILABLE';
    end if;

    if (v_variant ? 'stockQuantity')
       and nullif(btrim(coalesce(v_variant->>'stockQuantity', '')), '') is not null then
      v_variant_stock := (v_variant->>'stockQuantity')::integer;
      if v_variant_stock <= 0 then
        raise exception 'STOCK_UNAVAILABLE';
      end if;

      select coalesce(sum(coalesce(a.quantity, 1)), 0)::integer
        into v_variant_holds
        from public.appointments a
       where a.product_id = v_product.id
         and a.variant_key = v_variant_key
         and a.reservation_kind = 'product_hold'
         and a.status in ('pending', 'confirmed')
         and a.expires_at > now();

      if (v_variant_stock - v_variant_holds) < p_quantity then
        raise exception 'STOCK_UNAVAILABLE';
      end if;
    end if;
  end if;

  if v_product.stock_quantity is not null then
    select coalesce(sum(coalesce(a.quantity, 1)), 0)::integer
    into v_active_holds
    from public.appointments a
    where a.product_id = v_product.id
      and a.reservation_kind = 'product_hold'
      and a.status in ('pending', 'confirmed')
      and a.expires_at > now();

    if (v_product.stock_quantity - v_active_holds) < p_quantity then
      raise exception 'STOCK_UNAVAILABLE';
    end if;
  end if;

  v_plaintext_token := encode(gen_random_bytes(16), 'hex');
  v_token_hash := encode(sha256(v_plaintext_token::bytea), 'hex');
  v_appt_id := gen_random_uuid();
  v_expires_at := now() + interval '2 hours';
  v_service_title := case
    when v_variant_key is not null then v_product.name || ' (' || v_variant_key || ') · ' || p_quantity || ' adet'
    else v_product.name || ' · ' || p_quantity || ' adet'
  end;

  insert into public.appointments (
    id,
    store_slug,
    customer_name,
    customer_phone,
    customer_notes,
    service_title,
    service_price,
    service_duration,
    appointment_time,
    status,
    token,
    token_hash,
    expires_at,
    reservation_kind,
    product_id,
    variant_key,
    quantity
  ) values (
    v_appt_id,
    v_store_slug,
    v_customer_name,
    v_customer_phone,
    v_customer_notes,
    v_service_title,
    coalesce(v_product.price_text, ''),
    120,
    now(),
    'pending',
    v_token_hash,
    v_token_hash,
    v_expires_at,
    'product_hold',
    v_product.id,
    v_variant_key,
    p_quantity
  );

  if v_store_user_id is not null then
    insert into public.notification_inbox (user_id, id, title, body, store_slug, type)
    values (
      v_store_user_id,
      'product_hold:' || v_appt_id::text,
      left('Yeni urun ayirtma: ' || v_product.name, 160),
      left(v_customer_name || ' (' || v_customer_phone || ') - ' || v_service_title, 1000),
      v_store_slug,
      'product_hold'
    )
    on conflict (user_id, id) do nothing;
  end if;

  return jsonb_build_object(
    'appointment_id', v_appt_id,
    'token', v_plaintext_token,
    'expires_at', v_expires_at
  );
end;
$$;

alter function public.create_product_hold(text, text, text, text, text, text, integer) owner to postgres;
revoke all on function public.create_product_hold(text, text, text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.create_product_hold(text, text, text, text, text, text, integer) to service_role;

notify pgrst, 'reload schema';

commit;
