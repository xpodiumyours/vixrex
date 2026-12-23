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
  select * into v_product from public.products where id = p_product_id;
  if not found then
    return jsonb_build_object('success', false, 'hata', 'Fatura ürünü bulunamadı.');
  end if;
  if not public._check_store_authorization(v_product.store_id, p_edit_token) then
    return jsonb_build_object('success', false, 'hata', 'Vitrin yetkisi geçersiz veya süresi dolmuş.');
  end if;
  v_store := v_product.store_id;
  if v_product.source_type is distinct from 'invoice' then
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
  if nullif(btrim(coalesce(v_source, '')), '') is not null then
    if v_source is distinct from v_product.fatura_kanit->>'kaynak'
       or nullif(v_line.catalog_snapshot->>'resmiAd', '') is null then
      return jsonb_build_object('success', false, 'hata', 'Resmî ürün kaynağı doğrulanamadı.');
    end if;
  elsif nullif(btrim(coalesce(v_product.fatura_kanit->>'kaynak', '')), '') is not null
     or jsonb_array_length(case when jsonb_typeof(v_product.fatura_kanit->'gorselKaynaklari') = 'array' then v_product.fatura_kanit->'gorselKaynaklari' else '[]'::jsonb end) <> 0 then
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
    if nullif(btrim(coalesce(v_member.catalog_snapshot->>'kaynak', '')), '') is distinct from nullif(btrim(coalesce(v_source, '')), '')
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
             image.url ~ '^https://[^/@?#\s]+/'
             and image.url !~ '(\.\.|[?#\\])'
             and (
               coalesce(v_state->'esnafGorselleri', '[]'::jsonb) ? image.url
               or exists(
                 select 1
                   from public.invoice_job_lines l
                  where l.job_id = v_line.job_id
                    and l.product_id = p_product_id
                    and v_ids ? l.id::text
                    and coalesce(l.owner_state->'esnafGorselleri', '[]'::jsonb) ? image.url
               )
             )
             and exists(
               select 1
                 from public.stores s
                where s.id = v_store
                  and (
                    starts_with(
                      substring(image.url from '^https://[^/]+(/.*)$'),
                      '/storage/v1/object/public/shelf-images/' || s.slug || '/products/'
                    )
                    or starts_with(
                      substring(image.url from '^https://[^/]+(/.*)$'),
                      '/' || s.slug || '/products/'
                    )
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
revoke all on function public.publish_invoice_product(uuid, text) from public, anon, authenticated;
grant execute on function public.publish_invoice_product(uuid, text) to service_role;
notify pgrst, 'reload schema';
