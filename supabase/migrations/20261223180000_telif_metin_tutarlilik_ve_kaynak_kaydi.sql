BEGIN;

do $$
declare
  v_terms record;
  v_privacy record;
  v_new_terms_sections jsonb;
  v_new_privacy_sections jsonb;
  v_active_terms_version text;
  v_active_terms_hash text;
  v_active_privacy_version text;
  v_active_privacy_hash text;
begin
  select id, version, title, subtitle, sections
  into v_terms
  from public.legal_documents
  where document_type = 'terms'
    and is_active = true
  limit 1;

  if v_terms.id is not null
    and not exists (
      select 1
      from public.legal_documents d
      where d.document_type = 'terms'
        and d.version = 'terms-2026-12-23'
    )
    and (
      coalesce(v_terms.sections::text, '') like '%17. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi%'
      or coalesce(v_terms.sections::text, '') like '%(en geç 48 saat / 3 gün)%'
    ) then
    select coalesce(
      jsonb_agg(
        case
          when coalesce(bolum->>'title', '') in (
            '17. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi',
            '11. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi'
          )
          then jsonb_build_object(
            'title', '11. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi',
            'body', replace(coalesce(bolum->>'body', ''), '(en geç 48 saat / 3 gün)', '(en geç 48 saat)')
          )
          else bolum
        end
        order by sira
      ),
      '[]'::jsonb
    )
    into v_new_terms_sections
    from jsonb_array_elements(coalesce(v_terms.sections, '[]'::jsonb)) with ordinality as eleman(bolum, sira);

    update public.legal_documents
    set is_active = false
    where document_type = 'terms'
      and is_active = true;

    insert into public.legal_documents (
      document_type,
      version,
      title,
      subtitle,
      sections,
      content_hash,
      is_active,
      effective_at
    ) values (
      'terms',
      'terms-2026-12-23',
      v_terms.title,
      'Son güncelleme: 23 Aralık 2026 · Furkan Aksakal — Aksakal Ticaret',
      v_new_terms_sections,
      encode(sha256('terms-2026-12-23'::bytea), 'hex'),
      true,
      now()
    )
    on conflict (document_type, version) do nothing;
  end if;

  select id, version, title, subtitle, sections
  into v_privacy
  from public.legal_documents
  where document_type = 'privacy'
    and is_active = true
  limit 1;

  if v_privacy.id is not null
    and not exists (
      select 1
      from public.legal_documents d
      where d.document_type = 'privacy'
        and d.version = 'privacy-2026-12-23'
    )
    and position('açık kaynak sayfa adresi, alan adı ve kayıt zamanı' in coalesce(v_privacy.sections::text, '')) = 0 then
    select coalesce(
      jsonb_agg(
        case
          when (
            coalesce(bolum->>'title', '') like '3.%'
            or coalesce(bolum->>'title', '') ilike '%İşlenen Kişisel Veriler%'
          )
            and position('açık kaynak sayfa adresi, alan adı ve kayıt zamanı' in coalesce(bolum->>'body', '')) = 0
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', coalesce(bolum->>'body', '') || ' Üreticilerin herkese açık resmî katalog sayfalarından aktarılan ürün görsellerinde, telif ve hak sahipliği doğrulaması amacıyla yalnızca görselin alındığı açık kaynak sayfa adresi, alan adı ve kayıt zamanı sistem kaydı olarak tutulur; işletmenin tedarikçi, alış faturası ve ticari sır niteliğindeki bilgileri hiçbir şekilde kamuya açıklanmaz.'
          )
          else bolum
        end
        order by sira
      ),
      '[]'::jsonb
    )
    into v_new_privacy_sections
    from jsonb_array_elements(coalesce(v_privacy.sections, '[]'::jsonb)) with ordinality as eleman(bolum, sira);

    update public.legal_documents
    set is_active = false
    where document_type = 'privacy'
      and is_active = true;

    insert into public.legal_documents (
      document_type,
      version,
      title,
      subtitle,
      sections,
      content_hash,
      is_active,
      effective_at
    ) values (
      'privacy',
      'privacy-2026-12-23',
      v_privacy.title,
      'Son güncelleme: 23 Aralık 2026 · Veri Sorumlusu: Furkan Aksakal — Aksakal Ticaret',
      v_new_privacy_sections,
      encode(sha256('privacy-2026-12-23'::bytea), 'hex'),
      true,
      now()
    )
    on conflict (document_type, version) do nothing;
  end if;

  select version, content_hash
  into v_active_terms_version, v_active_terms_hash
  from public.legal_documents
  where document_type = 'terms'
    and is_active = true
  limit 1;

  select version, content_hash
  into v_active_privacy_version, v_active_privacy_hash
  from public.legal_documents
  where document_type = 'privacy'
    and is_active = true
  limit 1;

  with guncellenen as (
    update public.stores
    set
      terms_version = case
        when terms_accepted is true and v_active_terms_version is not null and v_active_terms_hash is not null
        then v_active_terms_version
        else terms_version
      end,
      terms_hash = case
        when terms_accepted is true and v_active_terms_version is not null and v_active_terms_hash is not null
        then v_active_terms_hash
        else terms_hash
      end,
      privacy_notice_version = case
        when privacy_notice_acknowledged is true and v_active_privacy_version is not null and v_active_privacy_hash is not null
        then v_active_privacy_version
        else privacy_notice_version
      end,
      privacy_notice_hash = case
        when privacy_notice_acknowledged is true and v_active_privacy_version is not null and v_active_privacy_hash is not null
        then v_active_privacy_hash
        else privacy_notice_hash
      end
    where coalesce(is_demo, false) = false
      and (
        (
          terms_accepted is true
          and v_active_terms_version is not null
          and v_active_terms_hash is not null
          and (terms_version is distinct from v_active_terms_version or terms_hash is distinct from v_active_terms_hash)
        )
        or (
          privacy_notice_acknowledged is true
          and v_active_privacy_version is not null
          and v_active_privacy_hash is not null
          and (privacy_notice_version is distinct from v_active_privacy_version or privacy_notice_hash is distinct from v_active_privacy_hash)
        )
      )
    returning id, version
  )
  update public.store_working_drafts d
  set base_live_version = g.version
  from guncellenen g
  where d.store_id = g.id
    and d.base_live_version = g.version - 1;
end $$;

notify pgrst, 'reload schema';

COMMIT;
