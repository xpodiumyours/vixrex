\set ON_ERROR_STOP on
begin;
insert into public.stores(
  id, slug, name, edit_token, is_published,
  shelf_image_url, whatsapp, address, province_name, district_name,
  privacy_notice_acknowledged, privacy_notice_version, privacy_notice_hash,
  terms_accepted, terms_version, terms_hash
)
select
  '20000000-0000-4000-8000-000000000001',
  'fatura-varyant-test',
  'Fatura varyant test',
  'fatura-varyant-local-token',
  true,
  'https://depo.example/kapak.webp',
  '905551112233',
  'Alemdağ Caddesi No:84',
  'İstanbul',
  'Ümraniye',
  true, p.version, p.content_hash,
  true, t.version, t.content_hash
from (select version, content_hash from public.legal_documents where document_type = 'privacy' and is_active = true limit 1) p
cross join (select version, content_hash from public.legal_documents where document_type = 'terms' and is_active = true limit 1) t;
do $$
declare
  v_store uuid:='20000000-0000-4000-8000-000000000001';
  v_job uuid;
  v_job2 uuid;
  v_other uuid;
  v_l uuid;
  v_xl uuid;
  v_xxl uuid;
  v_siyah uuid;
  v_328_line uuid;
  v_329_line uuid;
  v_beyaz uuid;
  v_siyah_product uuid;
  v_328_product uuid;
  v_329_product uuid;
  v_fractional uuid;
  v_result jsonb;
  v_beyaz_slug text;
  v_base jsonb:='{"product_name":"Ceylanoğlu Beyaz Atlet","outcome":"kanitli","variant_name":"Beyaz","catalog_snapshot":{"dayanak":"kod","resmiAd":"Ceylanoğlu Beyaz Atlet","kaynakFirma":"Ceylanoğlu","marka":"Ceylanoğlu","kaynak":"https://uretici.example/167-1","gorselAdaylari":["https://uretici.example/beyaz.jpg"]}}';
  v_input jsonb:='{"name":"Ceylanoğlu Beyaz Atlet","priceText":"105,30 TL","priceAmount":105.3,"stockQuantity":3,"stockStatus":"available","imageUrls":["https://depo.example/beyaz.webp"],"metadata":{"luna":"ilk"},"variants":[]}';
  v_proof jsonb:='{"esnafOnayladi":true,"stokOnaylandi":true,"gorselKaynaklari":[{"depoUrl":"https://depo.example/beyaz.webp","kaynakGorsel":"https://uretici.example/beyaz.jpg","kaynakSayfa":"https://uretici.example/167-1"}]}';
  v_siyah_proof jsonb:='{"esnafOnayladi":true,"stokOnaylandi":true,"gorselKaynaklari":[{"depoUrl":"https://depo.example/siyah.webp","kaynakGorsel":"https://uretici.example/siyah.jpg","kaynakSayfa":"https://uretici.example/167-1"}]}';
  v_328_proof jsonb:='{"esnafOnayladi":true,"stokOnaylandi":true,"gorselKaynaklari":[{"depoUrl":"https://depo.example/328.webp","kaynakGorsel":"https://uretici.example/328.jpg","kaynakSayfa":"https://uretici.example/328-1"}]}';
  v_329_proof jsonb:='{"esnafOnayladi":true,"stokOnaylandi":true,"gorselKaynaklari":[{"depoUrl":"https://depo.example/329.webp","kaynakGorsel":"https://uretici.example/329.jpg","kaynakSayfa":"https://uretici.example/329-1"}]}';
  v_failed boolean:=false;
  v_l_stock integer;
  v_xl_stock integer;
  v_xxl_stock integer;
begin
  v_result:=public.save_invoice_job(
    v_store,
    '{"document_fingerprint":"variant-group-v2","supplier_name":"Ceylanoğlu","status":"eslestirme"}',
    jsonb_build_array(
      v_base||'{"line_index":0,"model":"167-1-L","size_text":"L","unit_price":73}',
      v_base||'{"line_index":1,"model":"167-1-XL","size_text":"XL","unit_price":77}',
      v_base||'{"line_index":2,"model":"167-1-XXL","size_text":"XXL","unit_price":81}',
      '{"line_index":3,"model":"167-1-XXL","product_name":"Ceylanoğlu Siyah Atlet XXL","outcome":"kanitli","variant_name":"Siyah","size_text":"XXL","unit_price":81,"catalog_snapshot":{"dayanak":"kod","resmiAd":"Ceylanoğlu Siyah Atlet XXL","kaynakFirma":"Ceylanoğlu","marka":"Ceylanoğlu","kaynak":"https://uretici.example/167-1","gorselAdaylari":["https://uretici.example/siyah.jpg"]}}'::jsonb,
      '{"line_index":4,"model":"328-1-6","product_name":"Ceylanoğlu Kız Takım 6 Yaş","outcome":"kanitli","variant_name":"Pembe","size_text":"6 Yaş","unit_price":120,"catalog_snapshot":{"dayanak":"kod","resmiAd":"Ceylanoğlu Kız Takım 6 Yaş","kaynakFirma":"Ceylanoğlu","marka":"Ceylanoğlu","kaynak":"https://uretici.example/328-1","gorselAdaylari":["https://uretici.example/328.jpg"]}}'::jsonb,
      '{"line_index":5,"model":"329-1-9","product_name":"Ceylanoğlu Erkek Takım 9 Yaş","outcome":"kanitli","variant_name":"Pembe","size_text":"9 Yaş","unit_price":130,"catalog_snapshot":{"dayanak":"kod","resmiAd":"Ceylanoğlu Erkek Takım 9 Yaş","kaynakFirma":"Ceylanoğlu","marka":"Ceylanoğlu","kaynak":"https://uretici.example/329-1","gorselAdaylari":["https://uretici.example/329.jpg"]}}'::jsonb
    )
  );
  v_job:=(v_result->>'id')::uuid;
  select id into v_l from public.invoice_job_lines where job_id=v_job and line_index=0;
  select id into v_xl from public.invoice_job_lines where job_id=v_job and line_index=1;
  select id into v_xxl from public.invoice_job_lines where job_id=v_job and line_index=2;
  select id into v_siyah from public.invoice_job_lines where job_id=v_job and line_index=3;
  select id into v_328_line from public.invoice_job_lines where job_id=v_job and line_index=4;
  select id into v_329_line from public.invoice_job_lines where job_id=v_job and line_index=5;

  perform public.save_invoice_owner_state(
    v_store,
    v_job,
    '[{"satirSirasi":0,"sahipDurumu":{"satisFiyati":"105,30","stok":"3","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}},{"satirSirasi":1,"sahipDurumu":{"satisFiyati":"105,30","stok":"3","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}},{"satirSirasi":2,"sahipDurumu":{"satisFiyati":"105,30","stok":"3","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}},{"satirSirasi":3,"sahipDurumu":{"satisFiyati":"105,30","stok":"1","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}},{"satirSirasi":4,"sahipDurumu":{"satisFiyati":"180","stok":"2","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}},{"satirSirasi":5,"sahipDurumu":{"satisFiyati":"190","stok":"2","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}}]'
  );

  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_l,v_input,v_proof,73);
  v_beyaz:=(v_result->>'id')::uuid;
  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_xl,v_input,v_proof,77);
  if (v_result->>'id')::uuid <> v_beyaz then raise exception 'XL size failed to merge into Beyaz product'; end if;
  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_xxl,v_input,v_proof,81);
  if (v_result->>'id')::uuid <> v_beyaz then raise exception 'XXL size failed to merge into Beyaz product'; end if;

  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_siyah,v_input||'{"name":"Ceylanoğlu Siyah Atlet XXL","stockQuantity":1,"imageUrls":["https://depo.example/siyah.webp"]}',v_siyah_proof,81);
  v_siyah_product:=(v_result->>'id')::uuid;
  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_328_line,v_input||'{"name":"Ceylanoğlu Kız Takım 6 Yaş","priceText":"180 TL","priceAmount":180,"stockQuantity":2,"imageUrls":["https://depo.example/328.webp"]}',v_328_proof,120);
  v_328_product:=(v_result->>'id')::uuid;
  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_329_line,v_input||'{"name":"Ceylanoğlu Erkek Takım 9 Yaş","priceText":"190 TL","priceAmount":190,"stockQuantity":2,"imageUrls":["https://depo.example/329.webp"]}',v_329_proof,130);
  v_329_product:=(v_result->>'id')::uuid;

  if v_siyah_product = v_beyaz then raise exception 'different color Siyah merged into Beyaz'; end if;
  if v_328_product = v_329_product then raise exception 'different models 328-1 and 329-1 merged'; end if;
  if (select count(*) from public.products where store_id=v_store) <> 4 then raise exception 'expected 4 distinct products from 6 lines'; end if;
  if (select stock_quantity from public.products where id=v_beyaz) <> 9 then raise exception 'grouped stock should be 9'; end if;
  if (select jsonb_array_length(variants) from public.products where id=v_beyaz) <> 3 then raise exception 'expected 3 size variants on Beyaz product'; end if;
  if (select jsonb_array_length(fatura_kanit->'satirIdler') from public.products where id=v_beyaz) <> 3 then raise exception 'expected 3 linked line ids'; end if;
  if (select amount from public.product_purchase_prices where product_id=v_beyaz) <> 81 then raise exception 'purchase price should be max(73,77,81)=81'; end if;
  if exists(select 1 from public.products where store_id=v_store and is_visible) then raise exception 'automatic publication'; end if;

  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_l,v_input,v_proof,73);
  if (v_result->>'id')::uuid <> v_beyaz or (select stock_quantity from public.products where id=v_beyaz) <> 9 then
    raise exception 'retry changed merged product id or stock';
  end if;

  if public.publish_invoice_product(v_beyaz,'fatura-varyant-local-token')->>'success' <> 'true' then
    raise exception 'publish failed for merged multi-size product';
  end if;

  v_result:=public.save_invoice_job(
    v_store,
    '{"document_fingerprint":"variant-group-month2","supplier_name":"Ceylanoğlu","status":"eslestirme"}',
    jsonb_build_array(
      v_base||'{"line_index":0,"model":"167-1-XL","size_text":"XL","unit_price":75}',
      v_base||'{"line_index":1,"model":"167-1-L","size_text":"L","unit_price":70}'
    )
  );
  v_job2:=(v_result->>'id')::uuid;
  select id into v_xl from public.invoice_job_lines where job_id=v_job2 and line_index=0;
  select id into v_l from public.invoice_job_lines where job_id=v_job2 and line_index=1;
  perform public.save_invoice_owner_state(
    v_store,
    v_job2,
    '[{"satirSirasi":0,"sahipDurumu":{"satisFiyati":"105,30","stok":"4","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}},{"satirSirasi":1,"sahipDurumu":{"satisFiyati":"105,30","stok":"2","onayli":true,"stokOnaylandi":true,"esnafGorselleri":[]}}]'
  );

  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_xl,v_input||'{"stockQuantity":4}',v_proof,75);
  if (v_result->>'id')::uuid <> v_beyaz then raise exception 'second invoice XL did not link to existing Beyaz card'; end if;
  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_l,v_input||'{"stockQuantity":2}',v_proof,70);
  if (v_result->>'id')::uuid <> v_beyaz then raise exception 'second invoice L did not link to existing Beyaz card'; end if;

  if (select stock_quantity from public.products where id=v_beyaz) <> 15 then raise exception 'cross-invoice stock should be 15'; end if;
  select (v->>'stockQuantity')::integer into v_l_stock from public.products p, jsonb_array_elements(p.variants) v where p.id=v_beyaz and v->>'id'='iv-beyaz-l';
  select (v->>'stockQuantity')::integer into v_xl_stock from public.products p, jsonb_array_elements(p.variants) v where p.id=v_beyaz and v->>'id'='iv-beyaz-xl';
  select (v->>'stockQuantity')::integer into v_xxl_stock from public.products p, jsonb_array_elements(p.variants) v where p.id=v_beyaz and v->>'id'='iv-beyaz-xxl';
  if v_l_stock <> 5 or v_xl_stock <> 7 or v_xxl_stock <> 3 then raise exception 'variant stock mismatch after month2: L=%, XL=%, XXL=%', v_l_stock, v_xl_stock, v_xxl_stock; end if;
  if (select amount from public.product_purchase_prices where product_id=v_beyaz) <> 81 then raise exception 'max purchase price lowered by month2'; end if;

  select slug into v_beyaz_slug from public.products where id=v_beyaz;
  v_failed:=false;
  begin
    perform public.create_product_hold('fatura-varyant-test',v_beyaz_slug,'Ayşe Demir','05551112233','',null,1);
  exception when raise_exception then
    if sqlerrm<>'VARIANT_REQUIRED' then raise; end if;
    v_failed:=true;
  end;
  if not v_failed then raise exception 'hold allowed without variant key'; end if;

  v_failed:=false;
  begin
    perform public.create_product_hold('fatura-varyant-test',v_beyaz_slug,'Ayşe Demir','05551112233','','iv-beyaz-olmayan',1);
  exception when raise_exception then
    if sqlerrm<>'VARIANT_NOT_FOUND' then raise; end if;
    v_failed:=true;
  end;
  if not v_failed then raise exception 'hold allowed for nonexistent variant'; end if;

  v_failed:=false;
  begin
    perform public.create_product_hold('fatura-varyant-test',v_beyaz_slug,'Ayşe Demir','05551112233','','iv-beyaz-xxl',4);
  exception when raise_exception then
    if sqlerrm<>'STOCK_UNAVAILABLE' then raise; end if;
    v_failed:=true;
  end;
  if not v_failed then raise exception 'hold allowed over variant stock'; end if;

  v_result:=public.create_product_hold('fatura-varyant-test',v_beyaz_slug,'Ayşe Demir','05551112233','','iv-beyaz-xxl',2);
  if (v_result->>'appointment_id') is null then raise exception 'valid variant hold failed'; end if;

  v_failed:=false;
  begin
    perform public.create_product_hold('fatura-varyant-test',v_beyaz_slug,'Mehmet Kaya','05551112244','','iv-beyaz-xxl',2);
  exception when raise_exception then
    if sqlerrm<>'STOCK_UNAVAILABLE' then raise; end if;
    v_failed:=true;
  end;
  if not v_failed then raise exception 'overlapping variant hold exceeded remaining variant stock'; end if;

  v_result:=public.save_invoice_job(v_store,'{"document_fingerprint":"variant-other","supplier_name":"Üretici","status":"eslestirme"}',jsonb_build_array('{"line_index":0,"model":"ONDALIK-1","product_name":"Kumaş","outcome":"kanitli","unit_price":40,"qty":2.5,"catalog_snapshot":{"dayanak":"kod","resmiAd":"Kumaş","kaynakFirma":"Üretici","marka":"Üretici","kaynak":"https://uretici.example/kumas","gorselAdaylari":["https://uretici.example/kumas.jpg"]}}'::jsonb));
  v_other:=(v_result->>'id')::uuid;
  select id into v_fractional from public.invoice_job_lines where job_id=v_other;
  perform public.save_invoice_owner_state(v_store,v_other,'[{"satirSirasi":0,"sahipDurumu":{"satisFiyati":"200","stok":"2,5","onayli":true,"stokOnaylandi":false,"esnafGorselleri":[]}}]');
  update public.invoice_job_lines set product_id=v_beyaz where id=v_fractional;
  v_result:=public.save_invoice_product(v_store,'fatura-varyant-local-token',v_fractional,'{"name":"Kumaş","priceText":"200 TL","priceAmount":200,"stockQuantity":null,"stockStatus":"available","imageUrls":["https://depo.example/kumas.webp"],"metadata":{"luna":"ondalik"},"variants":[]}'::jsonb,'{"esnafOnayladi":true,"stokOnaylandi":false,"gorselKaynaklari":[{"depoUrl":"https://depo.example/kumas.webp","kaynakGorsel":"https://uretici.example/kumas.jpg","kaynakSayfa":"https://uretici.example/kumas"}]}'::jsonb,40);
  v_fractional:=(v_result->>'id')::uuid;
  if v_fractional in(v_beyaz,v_siyah_product,v_328_product,v_329_product) or (select count(*) from public.products where store_id=v_store)<>5 then raise exception 'legacy link card overwritten'; end if;
  if (select stock_quantity from public.products where id=v_fractional) is not null then raise exception 'fractional quantity rounded'; end if;
  if (select is_visible from public.products where id=v_fractional) then raise exception 'fractional automatic publish'; end if;
  if public.publish_invoice_product(v_fractional,'fatura-varyant-local-token')->>'success'<>'true' then raise exception 'fractional explicit approval publish failed'; end if;
  select id into v_l from public.invoice_job_lines where job_id=v_other;
  v_failed:=false;
  begin
    perform public.save_invoice_product(v_store,'fatura-varyant-local-token',v_l,'{"name":"Kumaş","priceText":"200 TL","priceAmount":200,"stockQuantity":2,"stockStatus":"available","imageUrls":["https://depo.example/kumas.webp"],"metadata":{},"variants":[]}'::jsonb,'{"esnafOnayladi":true,"stokOnaylandi":false,"gorselKaynaklari":[{"depoUrl":"https://depo.example/kumas.webp","kaynakGorsel":"https://uretici.example/kumas.jpg","kaynakSayfa":"https://uretici.example/kumas"}]}'::jsonb,40);
  exception when raise_exception then
    if sqlerrm<>'FATURA_ONAY_DURUMU_DEGISTI' then raise; end if;
    v_failed:=true;
  end;
  if not v_failed then raise exception 'invented fractional inventory accepted'; end if;
  v_failed:=false;
  begin
    perform public.save_invoice_product(v_store,'wrong-token',v_l,v_input,v_proof,40);
  exception when raise_exception then
    if sqlerrm<>'UNAUTHORIZED' then raise; end if;
    v_failed:=true;
  end;
  if not v_failed then raise exception 'authorization bypass'; end if;
  perform public.save_invoice_owner_state(v_store,v_other,'[{"satirSirasi":0,"sahipDurumu":{"satisFiyati":"200","stok":"-2,5","onayli":true,"stokOnaylandi":false,"esnafGorselleri":[]}}]');
  if public.publish_invoice_product(v_fractional,'fatura-varyant-local-token')->>'success'<>'false' then raise exception 'negative fractional amount accepted'; end if;
  perform public.save_invoice_owner_state(v_store,v_other,'[{"satirSirasi":0,"sahipDurumu":{"satisFiyati":"200","stok":"2,5","onayli":false,"stokOnaylandi":false,"esnafGorselleri":[]}}]');
  if public.publish_invoice_product(v_fractional,'fatura-varyant-local-token')->>'success'<>'false' then raise exception 'withdrawn owner approval ignored'; end if;
  if has_function_privilege('anon','public.save_invoice_product(uuid,text,uuid,jsonb,jsonb,numeric)','EXECUTE')
     or has_function_privilege('authenticated','public.publish_invoice_product(uuid,text)','EXECUTE')
     or has_function_privilege('authenticated','public.create_product_hold(text,text,text,text,text,text,integer)','EXECUTE') then
    raise exception 'RPC privilege widened';
  end if;
  raise notice 'PASS: multi-size single card merge, color separation, 328/329 separation, month2 delta stock, max purchase price, create_product_hold variant stock guard, fractional quantity, legacy split, authorization';
end;
$$;
rollback;
