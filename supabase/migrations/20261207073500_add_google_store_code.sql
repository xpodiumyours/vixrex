-- Google Satıcı Merkezi yerel envanter eşleşmesi için mağaza kodu (store_code).
-- Yalnızca sunucu (service_role) okuyup yazar; fatura motoruna veya vitrin sorgularına dokunmaz.

alter table public.stores
  add column if not exists google_store_code text;

alter table public.stores
  drop constraint if exists stores_google_store_code_format;

alter table public.stores
  add constraint stores_google_store_code_format check (
    google_store_code is null
    or (
      pg_catalog.length(pg_catalog.btrim(google_store_code)) between 1 and 64
      and google_store_code = pg_catalog.btrim(google_store_code)
    )
  );

create unique index if not exists stores_google_store_code_unique
  on public.stores (google_store_code)
  where google_store_code is not null;

create or replace function public.protect_store_business_verification()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      if new.business_verified_at is not null
        or new.business_verification_method is not null
        or new.google_business_location_name is not null
        or new.google_store_code is not null then
        raise exception 'business_verification_fields_protected'
          using errcode = '42501';
      end if;
    elsif row(
      new.business_verified_at,
      new.business_verification_method,
      new.google_business_location_name,
      new.google_store_code
    ) is distinct from row(
      old.business_verified_at,
      old.business_verification_method,
      old.google_business_location_name,
      old.google_store_code
    ) then
      raise exception 'business_verification_fields_protected'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_store_business_verification()
  from public, anon, authenticated;

drop trigger if exists stores_protect_business_verification on public.stores;

create trigger stores_protect_business_verification
before insert or update of
  business_verified_at,
  business_verification_method,
  google_business_location_name,
  google_store_code
on public.stores
for each row execute function public.protect_store_business_verification();

revoke select ("google_store_code"), insert ("google_store_code"), update ("google_store_code")
  on table public.stores from anon, authenticated;

grant select ("google_store_code"), insert ("google_store_code"), update ("google_store_code")
  on table public.stores to service_role;

comment on column public.stores.google_store_code is
  'Google İşletme Profili ile Google Satıcı Merkezi yerel envanterini eşleştiren tekil mağaza kodu.';

notify pgrst, 'reload schema';
