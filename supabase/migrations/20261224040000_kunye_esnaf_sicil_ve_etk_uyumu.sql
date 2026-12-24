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
        and d.version = 'terms-2026-12-24'
    ) then
    select coalesce(
      jsonb_agg(
        case
          when coalesce(bolum->>'title', '') like '1.%'
          then jsonb_build_object(
            'title', '1. Taraflar ve Hizmetin Niteliği',
            'body', 'Bu Kullanım Şartları, Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul adresinde faaliyet gösteren Furkan Aksakal — Aksakal Ticaret (Gerçek kişi esnaf işletmesi · Tescilli işyeri unvanı: XPODIUM YOURS · ESBİS Sicil No: 920510 · Oda Sicil No: 31590 · İSTESOB · Vergi Dairesi: Ümraniye · Vergi No: 0340472476 · D-U-N-S: 751147069 · E-posta: destek@vixrex.com · Telefon: 0542 180 25 73) ile Vixrex platformunu kullanan işletme veya bireysel kullanıcı arasında akdedilmiştir. Vixrex bir dijital vitrin yazılım hizmeti (B2B SaaS) platformudur; elektronik ticaret pazaryeri, aracı hizmet sağlayıcı veya perakende satıcı değildir. Kullanıcıların kendi müşterileriyle gerçekleştirdiği satış, tahsilat, kargo, iade veya garanti süreçlerine Vixrex taraf olmaz.'
          )
          when coalesce(bolum->>'title', '') like '8.%'
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(coalesce(bolum->>'body', ''), 'randevu formu, ', '')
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
      'terms-2026-12-24',
      v_terms.title,
      'Son güncelleme: 24 Aralık 2026 · Furkan Aksakal — Aksakal Ticaret',
      v_new_terms_sections,
      encode(sha256('terms-2026-12-24'::bytea), 'hex'),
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
        and d.version = 'privacy-2026-12-24'
    ) then
    select coalesce(
      jsonb_agg(
        case
          when coalesce(bolum->>'title', '') like '1.%'
          then jsonb_build_object(
            'title', '1. Veri Sorumlusu ve İletişim Bilgileri',
            'body', '6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu Furkan Aksakal — Aksakal Ticaret gerçek kişi esnaf işletmesidir (Tescilli işyeri unvanı: XPODIUM YOURS · ESBİS Sicil No: 920510 · Oda Sicil No: 31590 · İSTESOB · D-U-N-S: 751147069). Adres: Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul · Vergi Dairesi: Ümraniye · Vergi No: 0340472476 · E-posta: destek@vixrex.com · Telefon: 0542 180 25 73.'
          )
          when coalesce(bolum->>'title', '') like '2.%'
          then jsonb_build_object(
            'title', '2. Veri Sorumlusu ve Veri İşleyen Rol Ayrımı',
            'body', 'Vixrex kullanan işletmelerin kendi vitrinleri, Rafta Ayırt ürün ayırma formları veya WhatsApp yönlendirmeleri üzerinden topladığı son tüketici/müşteri verileri (ad-soyad, telefon ve ayırtma notu) bakımından veri sorumlusu ilgili vitrin işletmesidir; Aksakal Ticaret yalnızca teknik barındırma ve iletim altyapısı sağlayan veri işleyen konumundadır. Vitrin ziyaretçilerinin adları herkese açık vitrin sayfalarında yayınlanmaz.'
          )
          when coalesce(bolum->>'title', '') like '3.%'
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(
              replace(coalesce(bolum->>'body', ''), 'ürün ve hizmet katalogları', 'ürün katalogları'),
              'randevu ve 2 saatlik ürün ayırtma kayıtları',
              'rafta ürün ayırtma kayıtları'
            )
          )
          when coalesce(bolum->>'title', '') like '4.%'
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(coalesce(bolum->>'body', ''), 'randevu ve ürün ayırtma taleplerinin', 'rafta ürün ayırtma taleplerinin')
          )
          when coalesce(bolum->>'title', '') like '6.%'
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(
              coalesce(bolum->>'body', ''),
              'erişim ve güvenlik logları 12 ay',
              'erişim ve güvenlik logları ile 5651 sayılı Kanun m. 5/3 kapsamındaki yer sağlayıcı trafik bilgileri 24 ay'
            )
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
      'privacy-2026-12-24',
      v_privacy.title,
      'Son güncelleme: 24 Aralık 2026 · Veri Sorumlusu: Furkan Aksakal — Aksakal Ticaret',
      v_new_privacy_sections,
      encode(sha256('privacy-2026-12-24'::bytea), 'hex'),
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
