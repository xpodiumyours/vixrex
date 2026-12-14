\set ON_ERROR_STOP on
begin;
do $kimlik$
declare
  v_func text := pg_get_functiondef('public.save_invoice_product(uuid,text,uuid,jsonb,jsonb,numeric)'::regprocedure);
  v_imza regprocedure := 'public.save_invoice_product(uuid,text,uuid,jsonb,jsonb,numeric)'::regprocedure;
  v_pub_imza regprocedure := 'public.publish_invoice_product(uuid,text)'::regprocedure;
  v_hold_imza regprocedure := 'public.create_product_hold(text,text,text,text,text,text,integer)'::regprocedure;
  v_l_siyah text;
  v_xl_siyah text;
  v_l_mavi text;
  v_bos_siyah text;
  v_328 text;
  v_329 text;
  v_tekrar text;
begin
  if public.fatura_kok_model_kodu('167-1-XXL', 'XXL') <> '167-1'
     or public.fatura_kok_model_kodu('328-1-6', '6 Yaş') <> '328-1'
     or public.fatura_kok_model_kodu('329-1-9', '9 Yaş') <> '329-1'
     or public.fatura_kok_model_kodu('167-1-XL', 'L') <> '167-1-xl'
  then raise exception 'FATURA_KOK_MODEL_KODU_HATALI'; end if;

  if position($frag$v_identity := case$frag$ in v_func) = 0
     or position('fatura_kok_model_kodu' in v_func) = 0
     or position('v_root_code' in v_func) = 0
     or position('variant_name' in v_func) = 0
  then raise exception 'FATURA_KIMLIK_KOK_MODEL_RENK_EKSIK'; end if;
  if position('pg_advisory_xact_lock' in v_func) = 0
     or position('||v_identity' in v_func) = 0
  then raise exception 'FATURA_KIMLIK_KILIDI_KAYIP'; end if;

  v_l_siyah := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('167-1-L','L'),lower(btrim('Siyah')))::text);
  v_xl_siyah := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('167-1-XL','XL'),lower(btrim('Siyah')))::text);
  v_l_mavi := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('167-1-L','L'),lower(btrim('Mavi')))::text);
  v_bos_siyah := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('167-1-L','L'),lower(btrim('')))::text);
  v_328 := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('328-1-6','6 Yaş'),lower(btrim('Pembe')))::text);
  v_329 := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('329-1-9','9 Yaş'),lower(btrim('Pembe')))::text);
  v_tekrar := md5(jsonb_build_array('marka','resmi-sayfa',public.fatura_kok_model_kodu('167-1-L','L'),lower(btrim(' SIYAH ')))::text);

  if v_l_siyah <> v_xl_siyah then raise exception 'FATURA_AYNI_KOK_MODEL_RENK_BIRLESMEDI'; end if;
  if v_l_siyah = v_l_mavi or v_l_siyah = v_bos_siyah or v_328 = v_329
  then raise exception 'FATURA_FARKLI_RENK_VEYA_MODEL_BIRLESTI'; end if;
  if v_l_siyah <> v_tekrar then raise exception 'FATURA_AYNI_VARYANT_KIMLIK_DEGISTI'; end if;

  if has_function_privilege('anon',v_imza,'EXECUTE')
     or has_function_privilege('authenticated',v_imza,'EXECUTE')
     or not has_function_privilege('service_role',v_imza,'EXECUTE')
     or has_function_privilege('anon',v_pub_imza,'EXECUTE')
     or has_function_privilege('authenticated',v_pub_imza,'EXECUTE')
     or not has_function_privilege('service_role',v_pub_imza,'EXECUTE')
     or has_function_privilege('anon',v_hold_imza,'EXECUTE')
     or has_function_privilege('authenticated',v_hold_imza,'EXECUTE')
     or not has_function_privilege('service_role',v_hold_imza,'EXECUTE')
  then raise exception 'FATURA_RPC_YETKISI_DEGISTI'; end if;
  raise notice 'PASS: kok model, beden birlestirme, renk ayrimi, 328/329 ayrimi, advisory lock, RPC yetkileri';
end;
$kimlik$;
rollback;
