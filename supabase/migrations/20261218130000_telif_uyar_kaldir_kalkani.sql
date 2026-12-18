BEGIN;

create table if not exists public.copyright_takedown_requests (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null unique,
  requester_name text not null,
  requester_role text not null check (requester_role in ('brand_owner', 'authorized_representative')),
  requester_email text not null,
  requester_phone text not null,
  brand_name text not null,
  ownership_proof text not null,
  scope text not null check (scope in ('single_image', 'entire_domain')),
  target_url text not null,
  target_domain text,
  target_r2_key text,
  good_faith_declared boolean not null check (good_faith_declared is true),
  reporter_ip_hash text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text,
  resolved_by_email text,
  affected_product_count integer not null default 0,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.copyright_blocked_sources (
  id uuid primary key default gen_random_uuid(),
  block_type text not null check (block_type in ('domain', 'image_hash', 'image_url')),
  block_value text not null,
  brand_name text,
  request_id uuid references public.copyright_takedown_requests(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (block_type, block_value)
);

create index if not exists idx_copyright_takedown_status_created
  on public.copyright_takedown_requests (status, created_at desc);

create index if not exists idx_copyright_blocked_lookup
  on public.copyright_blocked_sources (block_type, block_value);

alter table public.copyright_takedown_requests enable row level security;
alter table public.copyright_blocked_sources enable row level security;

revoke all on table public.copyright_takedown_requests from public, anon, authenticated;
revoke all on table public.copyright_blocked_sources from public, anon, authenticated;

grant all on table public.copyright_takedown_requests to service_role;
grant all on table public.copyright_blocked_sources to service_role;

with mevcut as (
  select id, version, title, subtitle, sections
  from public.legal_documents
  where document_type = 'terms'
    and is_active = true
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(sections, '[]'::jsonb)) as bolum
      where coalesce(bolum->>'title', '') ilike '%Telif%'
        or coalesce(bolum->>'body', '') ilike '%/telif-bildirimi%'
    )
), pasife_al as (
  update public.legal_documents as ld
  set is_active = false
  from mevcut as m
  where ld.id = m.id
  returning ld.id
)
insert into public.legal_documents (
  document_type,
  version,
  title,
  subtitle,
  sections,
  content_hash,
  is_active,
  effective_at
)
select
  'terms',
  m.version || '-telif-20261218',
  m.title,
  m.subtitle,
  coalesce(m.sections, '[]'::jsonb) || jsonb_build_array(
    jsonb_build_object(
      'title', '17. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi',
      'body', 'Vixrex, 5846 sayılı Fikir ve Sanat Eserleri Kanunu Ek Madde 4 ve 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun m. 9 kapsamında telif ve katalog görseli uyar-kaldır başvurularını /telif-bildirimi sayfası üzerinden takip numarası vererek kabul eder; başvuruyu kayıt altına alır, yasal süresi içinde (en geç 48 saat / 3 gün) değerlendirir ve sonuçlandırır. 6769 sayılı Sınai Mülkiyet Kanunu m. 152 uyarınca faturalı orijinal ürün satış hakkı korunurken, hak sahibine ait katalog görselleri talep ve doğrulama üzerine yayından kaldırılır; aynı kaynaktan yeni görsel çekimi engellenir. Ürün adı, fiyat, stok ve barkod kayıtları silinmez; hak sahibinin görseli kaldırılan ürün esnafın kendi fotoğrafı yüklenene kadar taslağa alınır.'
    )
  ),
  encode(sha256((m.version || '-telif-20261218')::bytea), 'hex'),
  true,
  now()
from mevcut as m
where exists (select 1 from pasife_al)
on conflict (document_type, version) do nothing;

notify pgrst, 'reload schema';

COMMIT;