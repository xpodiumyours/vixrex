update public.legal_documents
set is_active = false
where is_active = true
  and document_type in ('privacy', 'terms', 'consent');

insert into public.legal_documents (
  document_type,
  version,
  title,
  subtitle,
  sections,
  content_hash,
  is_active,
  effective_at
) values
(
  'privacy',
  'privacy-2026-12-11',
  'KVKK Aydınlatma Metni',
  'Son güncelleme: 11 Aralık 2026 · Veri Sorumlusu: Furkan Aksakal — Aksakal Ticaret',
  $json$[
    {
      "title": "1. Veri Sorumlusu ve İletişim Bilgileri",
      "body": "6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu Furkan Aksakal — Aksakal Ticaret gerçek kişi ticari işletmesidir. Adres: Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul · Vergi Dairesi: Ümraniye · Vergi No: 0340472476 · E-posta: destek@vixrex.com · Telefon: 0542 180 25 73."
    },
    {
      "title": "2. Veri Sorumlusu ve Veri İşleyen Rol Ayrımı",
      "body": "Vixrex kullanan işletmelerin kendi vitrinleri, Randevu Al formları, Adıma Ayırt (2 Saat) ürün ayırma formları veya WhatsApp sipariş yönlendirmeleri üzerinden topladığı son tüketici/müşteri verileri (ad-soyad, telefon, randevu veya ayırtma notu) bakımından veri sorumlusu ilgili vitrin işletmesidir; Aksakal Ticaret yalnızca teknik barındırma ve iletim altyapısı sağlayan veri işleyen konumundadır. Vitrin ziyaretçilerinin adları açık randevu takviminde yayınlanmaz."
    },
    {
      "title": "3. İşlenen Kişisel Veriler",
      "body": "Hesap ve oturum bilgileri (kalıcı hesaplarda şifresiz Google OAuth 2.0 girişi openid, email, profile kapsamları ile alınan ad-soyad, e-posta adresi, profil fotoğrafı ve hesap kimliği; ücretsiz vitrin denemesinde cihaz bazlı anonim/misafir oturum kimliği — Vixrex kullanıcı parolası saklamaz), işletme ve vitrin bilgileri (işletme adı, açık adres, il/ilçe, telefon, WhatsApp numarası, çalışma saatleri, ürün ve hizmet katalogları), işletmenin kendi isteğiyle yüklediği fatura/belge görselleri (alış fiyatı, VKN ve ETTN tüketici vitrininde yayınlanmaz), randevu ve 2 saatlik ürün ayırtma kayıtları, abonelik/ödeme işlem kayıtları ve bilgi güvenliği log kayıtları işlenmektedir."
    },
    {
      "title": "4. İşleme Amaçları ve Hukuki Sebepler",
      "body": "Kişisel verileriniz; dijital vitrin yazılım hizmetinin kurulması ve işletme vitrininin yayınlanması (KVKK m. 5/2-c sözleşmenin kurulması ve ifası ile işletmenin kendi vitrin bilgilerini alenileştirmesi m. 5/2-d), fatura görsellerinden işletme talebiyle ürün kartı taslağı çıkarılması (m. 5/2-c), randevu ve ürün ayırtma taleplerinin ilgili işletmeye iletilmesi (m. 5/2-c), abonelik ve muhasebe yükümlülüklerinin yerine getirilmesi (m. 5/2-a ve 5/2-ç), sistem ve bot güvenliğinin sağlanması (m. 5/2-f meşru menfaat) ve yalnızca ayrıca tercih edilmesi hâlinde analitik çerez ölçümü, anlık bildirim veya kampanya duyurularının iletilmesi (m. 5/1 açık rıza) hukuki sebeplerine dayanılarak otomatik veya kısmen otomatik yollarla işlenir."
    },
    {
      "title": "5. Alıcı Grupları ve Yurt Dışına Veri Aktarımı (KVKK Madde 9)",
      "body": "Hizmetin çalıştırılması amacıyla; Supabase (veritabanı ve kimlik doğrulama), Vercel (web sunucu barındırma), Cloudflare R2 ve Cloudflare Turnstile (görsel CDN ve form bot koruması), Google (Google OAuth kimlik doğrulama, yalnızca işletmenin başlattığı fatura/alan çıkarma işlemlerinde Google Gemini API ve Google Arama doğrulaması, Google reCAPTCHA bot koruması, Android ödemelerinde Google Play ve yalnızca analitik çerez onayı verildiğinde IP anonimleştirmeli Google Analytics), OpenStreetMap Nominatim (yalnızca Konumumu Al butonuna basıldığında anlık koordinattan adres çözümleme; arka planda takip yapılmaz), Sentry (uygulama hata kaydı), Meta/Instagram (yalnızca hesap bağlandığında görsel içe aktarma), PayTR (web abonelik ödemesi) ve OneSignal (yalnızca pazarlama/bildirim onayı verildiğinde bildirim iletimi) altyapıları kullanılmaktadır. Yurt dışı merkezli bulut ve yapay zekâ altyapı sağlayıcılarına yapılan aktarımlar, 1 Eylül 2024 sonrası güncel KVKK Madde 9 uyarınca Kurul tarafından öngörülen uygun güvenceler (Standart Sözleşme hükümleri) veya arızi/isteğe bağlı işlemlerde ilgili kişinin açık bilgisi ve onayı çerçevesinde yürütülür. Google OAuth verileri hiçbir yapay zekâ/makine öğrenmesi (AI/ML) modelini eğitmek veya reklam amacıyla kullanılmaz."
    },
    {
      "title": "6. Çerezler ve Saklama Süreleri",
      "body": "Zorunlu oturum, güvenlik, sepet ve tercih kayıtları dışında analitik (Google Analytics) ve pazarlama/bildirim (OneSignal) araçları varsayılan olarak kapalıdır; tüm çerez ve tarayıcı kayıtlarının adı, sağlayıcısı, amacı ve saklama süresi /cerez-politikasi sayfasında tek tek listelenmiştir ve sayfa altındaki Çerez Tercihleri bağlantısından her zaman değiştirilebilir. Hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün, erişim ve güvenlik logları 12 ay, vergi ve faturalandırma kayıtları 5 yıl, Türk Ticaret Kanunu kapsamındaki ticari defter ve belgeler 10 yıl saklanır ve süre sonunda silinir, yok edilir veya anonim hâle getirilir."
    },
    {
      "title": "7. KVKK Madde 11 Haklarınız ve Başvuru Kanalları",
      "body": "KVKK Madde 11 kapsamındaki tüm haklarınıza ilişkin taleplerinizi, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ uyarınca: (1) Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul adresine ıslak imzalı yazılı başvuru ile, (2) sistemimizde kayıtlı e-posta adresinizden destek@vixrex.com adresine e-posta göndererek veya (3) https://vixrex.com/kvkk-basvuru-formu sayfasındaki KVKK İlgili Kişi Başvuru Formu üzerinden iletebilirsiniz (KEP, güvenli elektronik imza ve mobil imza dahil diğer yasal başvuru yolları saklıdır). Başvurular en geç 30 gün içinde ücretsiz olarak sonuçlandırılır; Kurul kararları uyarınca başvurunuzun reddi, cevabın yetersizliği veya süresinde yanıt verilmemesi hâlinde Kişisel Verileri Koruma Kurulu'na şikâyet hakkınız mevcuttur."
    }
  ]$json$::jsonb,
  encode(sha256('privacy-2026-12-11'::bytea), 'hex'),
  true,
  now()
),
(
  'terms',
  'terms-2026-12-11',
  'Kullanım Şartları ve Ticari Koşullar',
  'Son güncelleme: 11 Aralık 2026 · Furkan Aksakal — Aksakal Ticaret',
  $json$[
    {
      "title": "1. Taraflar ve Hizmetin Niteliği",
      "body": "Bu Kullanım Şartları, Esenevler Mah. Lokman Hekim Cad. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul adresinde faaliyet gösteren Furkan Aksakal — Aksakal Ticaret (Vergi Dairesi: Ümraniye · Vergi No: 0340472476 · E-posta: destek@vixrex.com · Telefon: 0542 180 25 73) ile Vixrex platformunu kullanan işletme veya bireysel kullanıcı arasında akdedilmiştir. Vixrex bir dijital vitrin yazılım hizmeti (SaaS) platformudur (vergi levhası NACE kodu: 479114); elektronik ticaret pazaryeri veya satıcı değildir. Kullanıcıların kendi müşterileriyle gerçekleştirdiği satış, tahsilat, kargo, iade veya garanti süreçlerine Vixrex taraf olmaz."
    },
    {
      "title": "2. Hesap, Vitrin Yayınlama ve Sözleşmesel İfa",
      "body": "Kullanıcı hesap oluştururken doğru ve güncel bilgi vermekle yükümlüdür. Her hesap tek bir vitrin için kullanılır. Kullanıcının vitrinine eklediği işletme adı, adres, iletişim/WhatsApp numarası, çalışma saatleri ile ürün ve fiyat kataloglarının seçilen vitrin bağlantısında herkese açık yayınlanması ve arama motorlarında listelenmesi bu sözleşmenin asli konusudur (KVKK m. 5/2-c ve 5/2-d); ayrıca pazarlama veya isteğe bağlı açık rıza şartına bağlanmaz."
    },
    {
      "title": "3. Ücretlendirme, Zam Oranları ve Fiyat Güncelleme Hakkı",
      "body": "Vixrex tarafından sunulan ücretli paketlerde sabit fiyat, ömür boyu fiyat kilidi veya tavan zam oranı taahhüdü yoktur. Aksakal Ticaret; TÜFE/ÜFE oranları, döviz kuru hareketleri, bulut/sunucu/depolama giderleri, yapay zekâ işlem maliyetleri, vergi/KDV/stopaj artışları ve paket kapsamı değişikliklerine göre abonelik ücretlerini güncelleme hakkına sahiptir. Fiyat güncellemeleri en az 30 gün önceden bildirilir; ödenmiş mevcut dönem korunur, yeni döneme geçen kullanıcı güncel fiyatı kabul etmiş sayılır."
    },
    {
      "title": "4. Platform Komisyonları ve Kanal Bazlı Fiyatlandırma",
      "body": "Aksakal Ticaret, Web/PayTR ile Google Play satış kanalları arasında farklı fiyatlandırma uygulama hakkına sahiptir. Uygulama mağazası hizmet komisyonları, ödeme kuruluşu kesintileri ve vergi/harç artışları ilgili satış kanalının fiyatına yansıtılabilir. Kampanya ve lansman indirimleri tek seferliktir."
    },
    {
      "title": "5. Adil Kullanım, Yapay Zekâ ve Altyapı Kota Koruması",
      "body": "Fatura okuma, yapay zekâ destekli vitrin düzenleme, görsel depolama, veri trafiği ve bildirim özellikleri paket bazlı adil kullanım kotalarına tabidir. Kota aşımı, bot/otomasyon kullanımı veya sisteme olağan dışı yüklenme tespitinde Aksakal Ticaret geçici hız sınırlama veya aşımı durdurma hakkını saklı tutar."
    },
    {
      "title": "6. Abonelik Süresi, İptal ve 14 Günlük Deneme Vitrinleri",
      "body": "Web/PayTR aboneliklerinde iptal talebi dönem sonunda hüküm ifade eder ve kullanılmış dönemler için ücret iadesi yapılmaz. Google Play aboneliklerinin yönetim, yenileme, iptal ve iade süreçleri Google Play kurallarına tabidir. Herhangi bir kalıcı hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün sonunda otomatik olarak silinir."
    },
    {
      "title": "7. Fikri Mülkiyet ve İçerik Sorumluluğu",
      "body": "Vixrex adı, logosu, alan adları, yazılım kaynak kodları ve arayüzü münhasıran Aksakal Ticaret'e aittir. Vitrinlerde yayımlanan fiyat, ürün, görsel, marka, telif ve yasal uygunluktan münhasıran kullanıcı sorumludur; yanıltıcı fiyatlandırma, taklit veya yasa dışı ürün paylaşımı yasaktır."
    },
    {
      "title": "8. KVKK Rol Ayrımı ve Rücu Hakkı",
      "body": "İşletmenin kendi vitrini, randevu formu, ürün ayırtma formu veya WhatsApp yönlendirmeleri üzerinden topladığı son müşteri verilerinde veri sorumlusu ilgili işletmedir. Kullanıcının yüklediği içerik, ticari faaliyeti, telif/marka veya KVKK ihlali nedeniyle Aksakal Ticaret aleyhine doğabilecek idari para cezası, tazminat ve yargılama giderleri ilgili kullanıcıya rücu edilir."
    },
    {
      "title": "9. Hizmet Sürekliliği ve Sorumluluğun Sınırı",
      "body": "Hizmetlerin kesintisiz çalışacağına dair garanti verilmez; Google, Supabase, Vercel, Cloudflare, PayTR, OneSignal ve Instagram kaynaklı kesintiler ile mücbir sebep hâllerinde Aksakal Ticaret sorumlu tutulamaz. Aksakal Ticaret'in toplam mali sorumluluğu, zararın doğduğu tarihten önceki son 12 ayda kullanıcının ödediği net hizmet bedeliyle sınırlıdır; kanunen sınırlandırılamayan sorumluluk hâlleri saklıdır."
    },
    {
      "title": "10. Uyuşmazlık, Delil Sözleşmesi ve Uygulanacak Hukuk",
      "body": "Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir. HMK Madde 193 kapsamında Vixrex sistem ve ödeme kayıtları kesin delil niteliğindedir. Tacir ve işletme kullanıcılar bakımından İstanbul Anadolu Mahkemeleri ve İcra Daireleri yetkilidir; tüketici sıfatına sahip kullanıcıların yasal hakları saklıdır. İletişim: destek@vixrex.com · 0542 180 25 73."
    }
  ]$json$::jsonb,
  encode(sha256('terms-2026-12-11'::bytea), 'hex'),
  true,
  now()
),
(
  'consent',
  'consent-2026-12-11',
  'İsteğe Bağlı Açık Rıza Beyanı',
  'Son güncelleme: 11 Aralık 2026 · Bu beyan isteğe bağlıdır; vitrin oluşturma veya yayınlama şartı değildir',
  $json$[
    {
      "title": "1. Yenilik, Kampanya ve Vitrin Geliştirme Bildirimleri (İsteğe Bağlı)",
      "body": "Vixrex platformundaki yeni özellikler, kampanya duyuruları ve işletmeme özel dijital vitrin geliştirme önerileri hakkında tarafıma bilgilendirme ve ticari elektronik ileti / uygulama bildirimi gönderilmesi amacıyla iletişim bilgilerimin 6698 sayılı KVKK Madde 5/1 kapsamında işlenmesine kendi özgür irademle açık rıza veriyorum."
    },
    {
      "title": "2. Hizmet Şartına Bağlanmama ve Geri Çekme Hakkı",
      "body": "Bu açık rızanın tamamen isteğe bağlı olduğunu; rıza vermesem dahi vitrinimi oluşturabileceğimi, yayınlayabileceğimi ve platformun tüm temel özelliklerini kullanabileceğimi; verdiğim rızayı dilediğim zaman Hesap ve Veri Yönetimi ekranından veya destek@vixrex.com adresine tek bir bildirimle hiçbir gerekçe göstermeksizin geri çekebileceğimi biliyorum."
    }
  ]$json$::jsonb,
  encode(sha256('consent-2026-12-11'::bytea), 'hex'),
  true,
  now()
);

create or replace function public.assert_store_legal_acceptance_ready(p_store jsonb)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if coalesce((p_store ->> 'privacy_notice_acknowledged')::boolean, false) is not true then
    raise exception 'PRIVACY_NOTICE_REQUIRED';
  end if;
  if coalesce((p_store ->> 'terms_accepted')::boolean, false) is not true then
    raise exception 'TERMS_ACCEPTANCE_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.legal_documents d
    where d.document_type = 'privacy'
      and d.is_active = true
      and d.version = p_store ->> 'privacy_notice_version'
      and d.content_hash = p_store ->> 'privacy_notice_hash'
  ) then
    raise exception 'PRIVACY_NOTICE_VERSION_INVALID';
  end if;

  if not exists (
    select 1
    from public.legal_documents d
    where d.document_type = 'terms'
      and d.is_active = true
      and d.version = p_store ->> 'terms_version'
      and d.content_hash = p_store ->> 'terms_hash'
  ) then
    raise exception 'TERMS_VERSION_INVALID';
  end if;

  if coalesce((p_store ->> 'publication_consent_accepted')::boolean, false) is true then
    if not exists (
      select 1
      from public.legal_documents d
      where d.document_type = 'consent'
        and d.is_active = true
        and d.version = p_store ->> 'publication_consent_version'
        and d.content_hash = p_store ->> 'publication_consent_hash'
    ) then
      raise exception 'PUBLICATION_CONSENT_VERSION_INVALID';
    end if;
  end if;
end;
$$;

revoke execute on function public.assert_store_legal_acceptance_ready(jsonb) from public;
revoke execute on function public.assert_store_legal_acceptance_ready(jsonb) from anon, authenticated;

drop function if exists public.accept_store_legal_consent(text);

create or replace function public.accept_store_legal_consent(
  p_session_token text,
  p_publication_consent boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_token_hash text;
  v_store_id uuid;
  v_slug text;
  v_is_demo boolean;
  v_privacy_version text;
  v_privacy_hash text;
  v_terms_version text;
  v_terms_hash text;
  v_consent_version text;
  v_consent_hash text;
  v_consent_accepted boolean := coalesce(p_publication_consent, false);
  v_new_live_version bigint;
begin
  if p_session_token is null or pg_catalog.length(pg_catalog.btrim(p_session_token)) <> 64 then
    raise exception 'INVALID_SESSION_TOKEN';
  end if;

  v_token_hash := encode(sha256(pg_catalog.btrim(p_session_token)::bytea), 'hex');

  select s.store_id, st.slug, st.is_demo
  into v_store_id, v_slug, v_is_demo
  from public.owner_sessions s
  join public.stores st on st.id = s.store_id
  where s.session_token_hash = v_token_hash
    and s.consumed_at is not null
    and s.expires_at > now();

  if v_store_id is null then
    raise exception 'INVALID_SESSION_TOKEN';
  end if;

  if v_is_demo then
    raise exception 'DEMO_STORE_IMMUTABLE';
  end if;

  select version, content_hash into v_privacy_version, v_privacy_hash
  from public.legal_documents
  where document_type = 'privacy' and is_active = true
  limit 1;

  select version, content_hash into v_terms_version, v_terms_hash
  from public.legal_documents
  where document_type = 'terms' and is_active = true
  limit 1;

  if v_consent_accepted then
    select version, content_hash into v_consent_version, v_consent_hash
    from public.legal_documents
    where document_type = 'consent' and is_active = true
    limit 1;
  end if;

  if v_privacy_version is null or v_terms_version is null or (v_consent_accepted and v_consent_version is null) then
    raise exception 'LEGAL_DOCUMENT_MISSING';
  end if;

  update public.stores
  set privacy_notice_acknowledged = true,
      privacy_notice_acknowledged_at = now(),
      privacy_notice_version = v_privacy_version,
      privacy_notice_hash = v_privacy_hash,
      terms_accepted = true,
      terms_accepted_at = now(),
      terms_version = v_terms_version,
      terms_hash = v_terms_hash,
      publication_consent_accepted = v_consent_accepted,
      publication_consent_accepted_at = case when v_consent_accepted then now() else null end,
      publication_consent_withdrawn_at = case when v_consent_accepted then null else publication_consent_withdrawn_at end,
      publication_consent_version = case when v_consent_accepted then v_consent_version else null end,
      publication_consent_hash = case when v_consent_accepted then v_consent_hash else null end
  where id = v_store_id
  returning version into v_new_live_version;

  update public.store_working_drafts
  set draft_data = draft_data || jsonb_build_object(
        'privacy_notice_acknowledged', true,
        'terms_accepted', true,
        'publication_consent_accepted', v_consent_accepted
      ),
      base_live_version = coalesce(v_new_live_version, base_live_version),
      updated_at = now()
  where store_id = v_store_id;

  return jsonb_build_object(
    'store_id', v_store_id,
    'slug', v_slug,
    'accepted', true,
    'publication_consent_accepted', v_consent_accepted
  );
end;
$$;

revoke all on function public.accept_store_legal_consent(text, boolean) from public;
grant execute on function public.accept_store_legal_consent(text, boolean) to anon, authenticated;

create or replace function public.get_public_booking_slots(p_store_slug text, p_date date)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_settings public.booking_settings%rowtype;
  v_dow text;
  v_hours jsonb;
  v_start_str text;
  v_end_str text;
  v_lunch_active boolean;
  v_slot timestamptz;
  v_end_limit timestamptz;
  v_capacity int;
  v_slot_time_str text;
  v_lunch_start time;
  v_lunch_end time;
  v_slot_time time;
  v_blocked boolean;
  v_active_appts_count int;
  v_appt record;
  v_has_pending boolean;
  v_slots_result jsonb := '[]'::jsonb;
  v_slot_obj jsonb;
begin
  select * into v_settings from public.booking_settings where store_slug = p_store_slug;
  if not found or not v_settings.is_enabled then
    return '[]'::jsonb;
  end if;

  v_capacity := v_settings.capacity;
  v_dow := extract(isodow from p_date)::text;
  v_hours := v_settings.working_hours->v_dow;

  if v_hours is null or not (v_hours->>'active')::boolean then
    return '[]'::jsonb;
  end if;

  v_start_str := v_hours->>'start';
  v_end_str := v_hours->>'end';

  v_lunch_active := (v_settings.lunch_break->>'active')::boolean;
  if v_lunch_active then
    v_lunch_start := (v_settings.lunch_break->>'start')::time;
    v_lunch_end := (v_settings.lunch_break->>'end')::time;
  end if;

  v_slot := (p_date::text || ' ' || v_start_str)::timestamp with time zone;
  v_end_limit := (p_date::text || ' ' || v_end_str)::timestamp with time zone;

  while v_slot < v_end_limit loop
    v_slot_time := v_slot::time;
    v_slot_time_str := to_char(v_slot_time, 'HH24:MI');

    if v_lunch_active and v_slot_time >= v_lunch_start and v_slot_time < v_lunch_end then
      v_blocked := true;
    else
      select exists (
        select 1 from public.booking_blocks
        where store_slug = p_store_slug
          and block_date = p_date
          and (
            (start_time is null and end_time is null) or
            (v_slot_time >= start_time and v_slot_time < end_time)
          )
      ) into v_blocked;
    end if;

    if not v_blocked then
      v_active_appts_count := 0;
      v_has_pending := false;

      for v_appt in (
        select status, service_duration, appointment_time
        from public.appointments
        where store_slug = p_store_slug
          and status in ('pending', 'confirmed')
          and (status = 'confirmed' or expires_at > now())
          and appointment_time <= v_slot
          and v_slot < appointment_time + (service_duration || ' minutes')::interval
      ) loop
        v_active_appts_count := v_active_appts_count + 1;
        if v_appt.status <> 'confirmed' then
          v_has_pending := true;
        end if;
      end loop;

      v_slot_obj := jsonb_build_object(
        'time', v_slot_time_str,
        'capacity_total', v_capacity,
        'capacity_used', v_active_appts_count,
        'slots_left', greatest(0, v_capacity - v_active_appts_count),
        'confirmed_names', '[]'::jsonb,
        'has_pending', v_has_pending
      );

      v_slots_result := v_slots_result || jsonb_build_array(v_slot_obj);
    end if;

    v_slot := v_slot + interval '15 minutes';
  end loop;

  return v_slots_result;
end;
$$;

revoke execute on function public.get_public_booking_slots(text, date) from public;
grant execute on function public.get_public_booking_slots(text, date) to anon, authenticated;

notify pgrst, 'reload schema';
