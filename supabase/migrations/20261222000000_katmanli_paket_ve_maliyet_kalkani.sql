alter table public.stores
  add column if not exists plan_tier text not null default 'tanisma',
  add column if not exists billing_cycle text not null default 'aylik',
  add column if not exists extra_invoice_credits integer not null default 0,
  add column if not exists extra_invoice_line_credits integer not null default 0,
  add column if not exists trial_started_at timestamptz not null default now();

alter table public.stores drop constraint if exists stores_plan_tier_check;
alter table public.stores
  add constraint stores_plan_tier_check
  check (plan_tier in ('tanisma', 'pasif_kartvizit', 'esnaf_vitrin', 'buyuyen_magaza', 'pro_magaza'));

alter table public.stores drop constraint if exists stores_billing_cycle_check;
alter table public.stores
  add constraint stores_billing_cycle_check
  check (billing_cycle in ('aylik', 'yillik'));

alter table public.stores drop constraint if exists stores_extra_invoice_credits_check;
alter table public.stores
  add constraint stores_extra_invoice_credits_check
  check (extra_invoice_credits >= 0);

alter table public.stores drop constraint if exists stores_extra_invoice_line_credits_check;
alter table public.stores
  add constraint stores_extra_invoice_line_credits_check
  check (extra_invoice_line_credits >= 0);

alter table public.invoice_jobs
  add column if not exists extra_lines_charged integer not null default 0;

alter table public.invoice_jobs drop constraint if exists invoice_jobs_extra_lines_charged_check;
alter table public.invoice_jobs
  add constraint invoice_jobs_extra_lines_charged_check
  check (extra_lines_charged >= 0);

update public.stores
set plan_tier = 'buyuyen_magaza'
where premium_expires_at is not null
  and premium_expires_at > now()
  and plan_tier = 'tanisma';

revoke select (plan_tier, billing_cycle, extra_invoice_credits, extra_invoice_line_credits)
  on table public.stores from anon, authenticated;

revoke update (trial_started_at) on public.stores from anon, authenticated;

create or replace function public.owner_forbidden_draft_keys()
returns text[]
language sql
immutable
set search_path = pg_catalog, public
as $$
  select array[
    'id', 'slug', 'edit_token', 'user_id',
    'is_published', 'status', 'published_at',
    'is_demo', 'is_premium', 'premium_plan', 'premium_expires_at',
    'version', 'created_at', 'updated_at', 'trial_started_at',
    'rating_score', 'review_count',
    'is_blog_trusted',
    'location_source', 'location_accuracy_meters', 'location_consent_at',
    'privacy_notice_acknowledged', 'privacy_notice_acknowledged_at',
    'privacy_notice_version', 'privacy_notice_hash',
    'terms_accepted', 'terms_accepted_at', 'terms_version', 'terms_hash',
    'publication_consent_accepted', 'publication_consent_accepted_at',
    'publication_consent_withdrawn_at', 'publication_consent_version',
    'publication_consent_hash',
    'product_storage_version',
    'plan_tier', 'billing_cycle', 'extra_invoice_credits', 'extra_invoice_line_credits'
  ]::text[];
$$;

create or replace function public.enforce_stores_privileged_columns()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.is_published is not true
     and new.is_published is true
     and new.cloned_from_slug is not null
     and (new.premium_expires_at is null or new.premium_expires_at <= pg_catalog.now()) then
    raise exception 'PREMIUM_REQUIRED';
  end if;

  if current_user in ('anon', 'authenticated') then
    if new.is_demo is distinct from old.is_demo
       or new.rating_score is distinct from old.rating_score
       or new.review_count is distinct from old.review_count
       or new.cloned_from_slug is distinct from old.cloned_from_slug
       or new.premium_expires_at is distinct from old.premium_expires_at
       or new.edit_token is distinct from old.edit_token
       or new.edit_token_expires_at is distinct from old.edit_token_expires_at
       or new.user_id is distinct from old.user_id
       or new.google_store_code is distinct from old.google_store_code
       or new.google_place_id is distinct from old.google_place_id
       or new.plan_tier is distinct from old.plan_tier
       or new.trial_started_at is distinct from old.trial_started_at
       or new.billing_cycle is distinct from old.billing_cycle
       or new.extra_invoice_credits is distinct from old.extra_invoice_credits
       or new.extra_invoice_line_credits is distinct from old.extra_invoice_line_credits then
      raise exception 'FORBIDDEN_COLUMN_UPDATE';
    end if;

    if old.is_published is not true and new.is_published is true then
      raise exception 'PUBLISH_REQUIRES_RPC';
    end if;
  end if;

  return new;
end;
$$;

alter function public.enforce_stores_privileged_columns() owner to postgres;
revoke all on function public.enforce_stores_privileged_columns() from public, anon, authenticated;

alter table public.premium_orders
  add column if not exists plan_code text not null default 'buyuyen_magaza_aylik';

alter table public.premium_orders drop constraint if exists premium_orders_plan_code_check;
alter table public.premium_orders
  add constraint premium_orders_plan_code_check
  check (plan_code in (
    'esnaf_vitrin_aylik', 'esnaf_vitrin_yillik',
    'buyuyen_magaza_aylik', 'buyuyen_magaza_yillik',
    'pro_magaza_aylik', 'pro_magaza_yillik',
    'ek_fatura_5', 'ek_fatura_15'
  ));

drop function if exists public.create_premium_order(uuid, text, integer, text);

create or replace function public.create_premium_order(
  p_store_id uuid,
  p_callback_id text,
  p_amount_kurus integer,
  p_currency text default 'TRY'::text,
  p_plan_code text default 'buyuyen_magaza_aylik'::text
)
returns public.premium_orders
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_callback_id text := pg_catalog.btrim(coalesce(p_callback_id, ''));
  v_currency text := pg_catalog.upper(pg_catalog.btrim(coalesce(p_currency, 'TRY')));
  v_plan_code text := pg_catalog.btrim(coalesce(p_plan_code, 'buyuyen_magaza_aylik'));
  v_allowed boolean;
  v_retry_after integer;
begin
  if v_callback_id = '' then
    raise exception 'INVALID_CALLBACK_ID';
  end if;
  if p_amount_kurus is null or p_amount_kurus <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if v_plan_code not in (
    'esnaf_vitrin_aylik', 'esnaf_vitrin_yillik',
    'buyuyen_magaza_aylik', 'buyuyen_magaza_yillik',
    'pro_magaza_aylik', 'pro_magaza_yillik',
    'ek_fatura_5', 'ek_fatura_15'
  ) then
    raise exception 'INVALID_PLAN_CODE';
  end if;
  if v_currency in ('', 'TL') then
    v_currency := 'TRY';
  end if;
  if not exists (select 1 from public.stores where id = p_store_id) then
    raise exception 'STORE_NOT_FOUND';
  end if;

  select allowed, retry_after_seconds
  into v_allowed, v_retry_after
  from public.consume_assistant_request('paytr:order:' || p_store_id::text, 5, 3600);
  if not v_allowed then
    raise exception 'RATE_LIMITED'
      using errcode = 'P0001', detail = v_retry_after::text;
  end if;

  insert into public.premium_orders (
    store_id, callback_id, status, amount_kurus, currency, plan_code
  )
  values (p_store_id, v_callback_id, 'pending', p_amount_kurus, v_currency, v_plan_code)
  on conflict (callback_id) do nothing;

  return (select po from public.premium_orders po
          where po.callback_id = v_callback_id limit 1);
end;
$$;

revoke all on function public.create_premium_order(uuid, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.create_premium_order(uuid, text, integer, text, text) to service_role;

create or replace function public.record_premium_payment(
  p_callback_id text,
  p_merchant_oid text,
  p_amount_kurus integer,
  p_currency text default 'TRY'::text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_callback_id text := pg_catalog.btrim(coalesce(p_callback_id, ''));
  v_merchant_oid text := pg_catalog.btrim(coalesce(p_merchant_oid, ''));
  v_currency text := pg_catalog.upper(pg_catalog.btrim(coalesce(p_currency, 'TRY')));
  v_order public.premium_orders;
  v_new_expiry timestamptz;
  v_tier text;
begin
  if v_callback_id = '' then
    raise exception 'INVALID_CALLBACK_ID';
  end if;
  if v_merchant_oid = '' then
    raise exception 'INVALID_MERCHANT_OID';
  end if;
  if v_currency in ('', 'TL') then
    v_currency := 'TRY';
  end if;

  perform 1
  from public.premium_orders po
  where po.callback_id = v_callback_id
  limit 1
  for update;

  v_order := (
    select po from public.premium_orders po
    where po.callback_id = v_callback_id
    limit 1
  );

  if v_order.callback_id is null then
    raise exception 'UNKNOWN_ORDER';
  end if;

  if v_order.status = 'paid' then
    select premium_expires_at into v_new_expiry
    from public.stores where id = v_order.store_id;
    return jsonb_build_object(
      'already_paid', true,
      'store_id', v_order.store_id,
      'premium_expires_at', v_new_expiry,
      'plan_code', v_order.plan_code
    );
  end if;

  if p_amount_kurus is null or p_amount_kurus <> v_order.amount_kurus then
    raise exception 'AMOUNT_MISMATCH'
      using errcode = 'P0001',
            detail = 'beklenen=' || v_order.amount_kurus ||
                     ', gelen=' || coalesce(p_amount_kurus, 0);
  end if;

  if v_currency <> v_order.currency then
    raise exception 'CURRENCY_MISMATCH';
  end if;

  update public.premium_orders
  set status = 'paid', paid_at = now(), merchant_oid = v_merchant_oid
  where callback_id = v_callback_id
    and status = 'pending';

  v_tier := case v_order.plan_code
    when 'esnaf_vitrin_aylik' then 'esnaf_vitrin'
    when 'esnaf_vitrin_yillik' then 'esnaf_vitrin'
    when 'buyuyen_magaza_aylik' then 'buyuyen_magaza'
    when 'buyuyen_magaza_yillik' then 'buyuyen_magaza'
    when 'pro_magaza_aylik' then 'pro_magaza'
    when 'pro_magaza_yillik' then 'pro_magaza'
    else null
  end;

  if v_order.plan_code in ('ek_fatura_5', 'ek_fatura_15') then
    update public.stores
    set extra_invoice_credits = extra_invoice_credits
          + case v_order.plan_code when 'ek_fatura_5' then 5 else 15 end,
        extra_invoice_line_credits = extra_invoice_line_credits
          + case v_order.plan_code when 'ek_fatura_5' then 175 else 500 end
    where id = v_order.store_id
    returning premium_expires_at into v_new_expiry;
  else
    update public.stores
    set plan_tier = coalesce(v_tier, plan_tier),
        billing_cycle = case
          when v_order.plan_code like '%_yillik' then 'yillik'
          else 'aylik'
        end,
        premium_expires_at =
          greatest(coalesce(premium_expires_at, now()), now())
          + case
              when v_order.plan_code like '%_yillik' then interval '365 days'
              else interval '30 days'
            end
    where id = v_order.store_id
    returning premium_expires_at into v_new_expiry;
  end if;

  return jsonb_build_object(
    'already_paid', false,
    'store_id', v_order.store_id,
    'premium_expires_at', v_new_expiry,
    'plan_code', v_order.plan_code
  );
end;
$$;

revoke all on function public.record_premium_payment(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.record_premium_payment(text, text, integer, text) to service_role;

create or replace function public.consume_store_extra_invoice_credit(
  p_store_id uuid,
  p_adet integer default 0,
  p_satir integer default 0
)
returns table(extra_invoice_credits integer, extra_invoice_line_credits integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  return query
  update public.stores s
  set extra_invoice_credits = pg_catalog.greatest(0, s.extra_invoice_credits - pg_catalog.greatest(0, coalesce(p_adet, 0))),
      extra_invoice_line_credits = pg_catalog.greatest(0, s.extra_invoice_line_credits - pg_catalog.greatest(0, coalesce(p_satir, 0)))
  where s.id = p_store_id
  returning s.extra_invoice_credits, s.extra_invoice_line_credits;
end;
$$;

revoke all on function public.consume_store_extra_invoice_credit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_store_extra_invoice_credit(uuid, integer, integer) to service_role;

notify pgrst, 'reload schema';
