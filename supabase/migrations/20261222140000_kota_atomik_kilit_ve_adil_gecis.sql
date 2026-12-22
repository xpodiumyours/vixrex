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
declare
  v_adet integer := pg_catalog.greatest(0, coalesce(p_adet, 0));
  v_satir integer := pg_catalog.greatest(0, coalesce(p_satir, 0));
  v_kilit public.stores%rowtype;
begin
  select s.* into v_kilit
  from public.stores s
  where s.id = p_store_id
  for update;

  if not found then
    raise exception 'STORE_NOT_FOUND';
  end if;

  if (v_adet > 0 and v_kilit.extra_invoice_credits < v_adet)
     or (v_satir > 0 and v_kilit.extra_invoice_line_credits < v_satir) then
    raise exception 'INSUFFICIENT_EXTRA_CREDITS';
  end if;

  return query
  update public.stores s
  set extra_invoice_credits = s.extra_invoice_credits - v_adet,
      extra_invoice_line_credits = s.extra_invoice_line_credits - v_satir
  where s.id = p_store_id
  returning s.extra_invoice_credits, s.extra_invoice_line_credits;
end;
$$;

revoke all on function public.consume_store_extra_invoice_credit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_store_extra_invoice_credit(uuid, integer, integer) to service_role;

create or replace function public.refund_store_extra_invoice_credit(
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
  set extra_invoice_credits = s.extra_invoice_credits + pg_catalog.greatest(0, coalesce(p_adet, 0)),
      extra_invoice_line_credits = s.extra_invoice_line_credits + pg_catalog.greatest(0, coalesce(p_satir, 0))
  where s.id = p_store_id
  returning s.extra_invoice_credits, s.extra_invoice_line_credits;
end;
$$;

revoke all on function public.refund_store_extra_invoice_credit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.refund_store_extra_invoice_credit(uuid, integer, integer) to service_role;

create or replace function public.refund_assistant_request(
  p_scope text,
  p_key text,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_kapsam text := pg_catalog.btrim(coalesce(p_scope, ''));
  v_anahtar text := pg_catalog.btrim(coalesce(p_key, ''));
  v_client_key text;
begin
  if v_kapsam = '' then
    return;
  end if;

  v_client_key := case
    when v_anahtar = '' then v_kapsam
    else v_kapsam || ':' || v_anahtar
  end;

  update public.assistant_rate_limits arl
  set request_count = pg_catalog.greatest(0, arl.request_count - 1),
      updated_at = pg_catalog.now()
  where arl.client_key = v_client_key
    and arl.window_started_at >
      pg_catalog.now() - pg_catalog.make_interval(secs => pg_catalog.greatest(0, coalesce(p_window_seconds, 0)));
end;
$$;

revoke all on function public.refund_assistant_request(text, text, integer) from public, anon, authenticated;
grant execute on function public.refund_assistant_request(text, text, integer) to service_role;

create or replace function public.enforce_store_visible_product_capacity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_plan_tier text;
  v_premium_expires_at timestamptz;
  v_trial_started_at timestamptz;
  v_created_at timestamptz;
  v_cloned_from_slug text;
  v_deneme_baslangic timestamptz;
  v_katman text;
  v_tavan integer;
  v_mevcut integer;
begin
  if coalesce(new.is_visible, false) is not true then
    return new;
  end if;

  if tg_op = 'UPDATE' and coalesce(old.is_visible, false) is true then
    return new;
  end if;

  select s.plan_tier, s.premium_expires_at, s.trial_started_at, s.created_at, s.cloned_from_slug
  into v_plan_tier, v_premium_expires_at, v_trial_started_at, v_created_at, v_cloned_from_slug
  from public.stores s
  where s.id = new.store_id
  for update;

  if not found then
    raise exception 'STORE_NOT_FOUND';
  end if;

  if v_premium_expires_at is not null and v_premium_expires_at > pg_catalog.now() then
    v_katman := case
      when v_plan_tier in ('esnaf_vitrin', 'buyuyen_magaza', 'pro_magaza') then v_plan_tier
      else 'buyuyen_magaza'
    end;
  elsif v_plan_tier = 'pasif_kartvizit' then
    v_katman := 'pasif_kartvizit';
  elsif v_premium_expires_at is not null then
    if pg_catalog.now() - v_premium_expires_at <= interval '3 days' then
      v_katman := case
        when v_plan_tier in ('esnaf_vitrin', 'buyuyen_magaza', 'pro_magaza') then v_plan_tier
        else 'buyuyen_magaza'
      end;
    else
      v_katman := 'pasif_kartvizit';
    end if;
  else
    v_deneme_baslangic := coalesce(v_trial_started_at, v_created_at);
    if v_deneme_baslangic is null
       or pg_catalog.now() - v_deneme_baslangic > interval '14 days' then
      v_katman := 'pasif_kartvizit';
    else
      v_katman := 'tanisma';
    end if;
  end if;

  v_tavan := case v_katman
    when 'pro_magaza' then 3000
    when 'buyuyen_magaza' then 750
    when 'esnaf_vitrin' then 150
    when 'tanisma' then 25
    else 10
  end;

  select count(*) into v_mevcut
  from public.products p
  where p.store_id = new.store_id
    and p.is_visible = true;

  if v_mevcut >= v_tavan then
    raise exception 'PRODUCT_CAPACITY_EXCEEDED';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_store_visible_product_capacity() from public, anon, authenticated;

drop trigger if exists enforce_store_visible_product_capacity on public.products;
create trigger enforce_store_visible_product_capacity
  before insert or update of is_visible on public.products
  for each row execute function public.enforce_store_visible_product_capacity();

create table if not exists public.user_trial_ledger (
  user_id uuid primary key,
  first_trial_started_at timestamptz not null default now()
);

alter table public.user_trial_ledger enable row level security;

revoke all on table public.user_trial_ledger from public, anon, authenticated;
grant all on table public.user_trial_ledger to service_role;

insert into public.user_trial_ledger (user_id, first_trial_started_at)
select s.user_id, min(coalesce(s.trial_started_at, s.created_at))
from public.stores s
where s.user_id is not null
group by s.user_id
on conflict (user_id) do nothing;

create or replace function public.enforce_store_trial_ledger()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_ilk timestamptz;
begin
  if new.user_id is null then
    return new;
  end if;

  select l.first_trial_started_at into v_ilk
  from public.user_trial_ledger l
  where l.user_id = new.user_id
  for update;

  if found then
    new.trial_started_at := least(coalesce(new.trial_started_at, pg_catalog.now()), v_ilk);
  else
    insert into public.user_trial_ledger (user_id, first_trial_started_at)
    values (new.user_id, coalesce(new.trial_started_at, pg_catalog.now()))
    on conflict (user_id) do nothing;

    select l.first_trial_started_at into v_ilk
    from public.user_trial_ledger l
    where l.user_id = new.user_id;

    new.trial_started_at := least(coalesce(new.trial_started_at, pg_catalog.now()), v_ilk);
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_store_trial_ledger() from public, anon, authenticated;

drop trigger if exists enforce_store_trial_ledger on public.stores;
create trigger enforce_store_trial_ledger
  before insert or update of user_id on public.stores
  for each row execute function public.enforce_store_trial_ledger();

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
  v_mevcut_tier text;
  v_mevcut_donem text;
  v_mevcut_bitis timestamptz;
  v_eski_gunluk numeric;
  v_yeni_gunluk numeric;
  v_cevrilen_saniye numeric;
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
    select s.plan_tier, s.billing_cycle, s.premium_expires_at
    into v_mevcut_tier, v_mevcut_donem, v_mevcut_bitis
    from public.stores s
    where s.id = v_order.store_id
    for update;

    if v_mevcut_bitis is not null
       and v_mevcut_bitis > pg_catalog.now()
       and v_tier is not null
       and v_tier is distinct from v_mevcut_tier then
      v_eski_gunluk := case v_mevcut_tier
        when 'esnaf_vitrin' then case when v_mevcut_donem = 'yillik' then 1990000::numeric / 365 else 199000::numeric / 30 end
        when 'buyuyen_magaza' then case when v_mevcut_donem = 'yillik' then 3290000::numeric / 365 else 329000::numeric / 30 end
        when 'pro_magaza' then case when v_mevcut_donem = 'yillik' then 5490000::numeric / 365 else 549000::numeric / 30 end
        else case when v_mevcut_donem = 'yillik' then 3290000::numeric / 365 else 329000::numeric / 30 end
      end;
      v_yeni_gunluk := case v_tier
        when 'esnaf_vitrin' then case when v_order.plan_code like '%_yillik' then 1990000::numeric / 365 else 199000::numeric / 30 end
        when 'buyuyen_magaza' then case when v_order.plan_code like '%_yillik' then 3290000::numeric / 365 else 329000::numeric / 30 end
        when 'pro_magaza' then case when v_order.plan_code like '%_yillik' then 5490000::numeric / 365 else 549000::numeric / 30 end
        else 1
      end;
      v_cevrilen_saniye := pg_catalog.round(
        extract(epoch from (v_mevcut_bitis - pg_catalog.now()))
        * v_eski_gunluk / v_yeni_gunluk
      );
      v_new_expiry := pg_catalog.now()
        + pg_catalog.make_interval(secs => v_cevrilen_saniye::double precision)
        + case
            when v_order.plan_code like '%_yillik' then interval '365 days'
            else interval '30 days'
          end;
    else
      v_new_expiry := pg_catalog.greatest(coalesce(v_mevcut_bitis, pg_catalog.now()), pg_catalog.now())
        + case
            when v_order.plan_code like '%_yillik' then interval '365 days'
            else interval '30 days'
          end;
    end if;

    update public.stores
    set plan_tier = coalesce(v_tier, plan_tier),
        billing_cycle = case
          when v_order.plan_code like '%_yillik' then 'yillik'
          else 'aylik'
        end,
        premium_expires_at = v_new_expiry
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

notify pgrst, 'reload schema';
