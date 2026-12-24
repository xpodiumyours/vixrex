BEGIN;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS google_merchant_account_id text;

ALTER TABLE public.stores
  DROP CONSTRAINT IF EXISTS stores_google_merchant_account_id_format;

ALTER TABLE public.stores
  ADD CONSTRAINT stores_google_merchant_account_id_format
    CHECK (google_merchant_account_id IS NULL OR google_merchant_account_id ~ '^[0-9]{4,24}$');

REVOKE TRUNCATE, MAINTAIN, REFERENCES, TRIGGER
  ON TABLE public.stores
  FROM anon, authenticated;

do $$
declare
  v_terms record;
  v_privacy record;
  v_new_terms_sections jsonb;
  v_new_privacy_sections jsonb;
  v_new_terms_hash text;
  v_new_privacy_hash text;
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
        and d.version = 'terms-2026-12-24-v2'
    ) then
    select coalesce(
      jsonb_agg(
        case
          when coalesce(bolum->>'title', '') like '6.%'
          then jsonb_build_object(
            'title', '6. Abonelik Süresi, İptal ve 14 Günlük Tanışma Vitrinleri',
            'body', 'Web/PayTR aboneliklerinde iptal talebi dönem sonunda hüküm ifade eder ve kullanılmış dönemler için ücret iadesi yapılmaz. Google Play aboneliklerinin yönetim, yenileme, iptal ve iade süreçleri Google Play kurallarına tabidir. Paket fiyatları KDV dâhil tüm vergiler içinde tek bedelle sunulur ve vitrin satışlarından %0 komisyon uygulanır. Yayına alınan vitrinler 14 günlük ücretsiz tanışma süresi sonunda kapanmaz ve verileri silinmez; ücretli abonelik seçilmemişse mağaza 10 ürünlük ücretsiz Temel Dijital Kartvizit katmanında yayında kalır. Yalnızca şablondan kopyalanıp 14 gün boyunca hiç yayına alınmamış ve ödeme yapılmamış taslak denemeler 14 gün sonunda otomatik olarak silinir.'
          )
          else jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(
              coalesce(bolum->>'body', ''),
              'Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul',
              'Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul'
            )
          )
        end
        order by sira
      ),
      '[]'::jsonb
    )
    into v_new_terms_sections
    from jsonb_array_elements(coalesce(v_terms.sections, '[]'::jsonb)) with ordinality as eleman(bolum, sira);

    v_new_terms_hash := encode(
      sha256(
        convert_to(
          coalesce(v_terms.title, '') || '|' || coalesce(v_new_terms_sections::text, ''),
          'UTF8'
        )
      ),
      'hex'
    );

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
      'terms-2026-12-24-v2',
      v_terms.title,
      'Son güncelleme: 24 Aralık 2026 · Furkan Aksakal — Aksakal Ticaret',
      v_new_terms_sections,
      v_new_terms_hash,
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
        and d.version = 'privacy-2026-12-24-v2'
    ) then
    select coalesce(
      jsonb_agg(
        case
          when coalesce(bolum->>'title', '') like '5.%'
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(
              coalesce(bolum->>'body', ''),
              'Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul',
              'Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul'
            ) || ' Sürekli altyapı sağlayıcılarına yurt dışı veri aktarımları 6698 sayılı KVKK m. 9/4-c uyarınca Standart Sözleşme (imzalanmasından itibaren 5 iş günü içinde Kişisel Verileri Koruma Kurumu bildirimi) güvencesiyle, arızi/isteğe bağlı işlemlerde ise m. 9/6-a kapsamında ön bilgilendirmeye dayalı açık rızayla yürütülür. İşletmenin başlattığı fatura okuma işlemlerinde arka plan işleme kaydı işlem tamamlandığında veya zaman aşımında Google sunucularından silme komutuyla kaldırılır; olası bağlantı kesintilerinde, Google Gemini API ücretli katmanı (Paid Tier) üzerinden yürütülen işlemlerde Google''ın yürürlükteki veri saklama politikası uyarınca model eğitimi amacıyla kullanılmaksızın en fazla 55 gün tutulur ve süre sonunda imha edilir.'
          )
          when coalesce(bolum->>'title', '') like '6.%'
          then jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(
              replace(
                replace(
                  coalesce(bolum->>'body', ''),
                  'Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul',
                  'Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul'
                ),
                'Hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün,',
                'Yayına alınan vitrinler 14 günlük ücretsiz tanışma süresi sonunda silinmez ve 10 ürünlük Temel Dijital Kartvizit katmanında korunur; yalnızca hiç yayına alınmamış kiralık taslak denemeler 14 gün,'
              ),
              'Kalıcı hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün,',
              'Yayına alınan vitrinler 14 günlük ücretsiz tanışma süresi sonunda silinmez ve 10 ürünlük Temel Dijital Kartvizit katmanında korunur; yalnızca hiç yayına alınmamış kiralık taslak denemeler 14 gün,'
            )
          )
          else jsonb_build_object(
            'title', bolum->>'title',
            'body', replace(
              coalesce(bolum->>'body', ''),
              'Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul',
              'Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul'
            )
          )
        end
        order by sira
      ),
      '[]'::jsonb
    )
    into v_new_privacy_sections
    from jsonb_array_elements(coalesce(v_privacy.sections, '[]'::jsonb)) with ordinality as eleman(bolum, sira);

    v_new_privacy_hash := encode(
      sha256(
        convert_to(
          coalesce(v_privacy.title, '') || '|' || coalesce(v_new_privacy_sections::text, ''),
          'UTF8'
        )
      ),
      'hex'
    );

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
      'privacy-2026-12-24-v2',
      v_privacy.title,
      'Son güncelleme: 24 Aralık 2026 · Veri Sorumlusu: Furkan Aksakal — Aksakal Ticaret',
      v_new_privacy_sections,
      v_new_privacy_hash,
      true,
      now()
    )
    on conflict (document_type, version) do nothing;
  end if;
end $$;

notify pgrst, 'reload schema';

COMMIT;
