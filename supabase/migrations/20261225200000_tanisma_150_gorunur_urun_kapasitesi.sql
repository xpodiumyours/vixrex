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
    when 'tanisma' then 150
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

notify pgrst, 'reload schema';
