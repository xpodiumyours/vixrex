alter table public.stores
  add column if not exists vitrin_template text not null default '1'
    check (vitrin_template in ('1', '2', '3', '4', '5')),
  add column if not exists product_card_size text not null default 'kucuk'
    check (product_card_size in ('kucuk', 'buyuk'));

update public.stores
set
  vitrin_template = case
    when section_visibility ->> '__vitrin_template' in ('1', '2', '3', '4', '5')
      then section_visibility ->> '__vitrin_template'
    else vitrin_template
  end,
  product_card_size = case
    when section_visibility ->> '__product_card_size' in ('kucuk', 'buyuk')
      then section_visibility ->> '__product_card_size'
    else product_card_size
  end
where section_visibility is not null
  and (
    (section_visibility ->> '__vitrin_template') in ('1', '2', '3', '4', '5')
    or (section_visibility ->> '__product_card_size') in ('kucuk', 'buyuk')
  );

update public.store_working_drafts
set draft_data = jsonb_set(
  draft_data,
  '{vitrin_template}',
  to_jsonb(draft_data #>> '{section_visibility,__vitrin_template}'),
  true
)
where draft_data is not null
  and (draft_data #>> '{section_visibility,__vitrin_template}') in ('1', '2', '3', '4', '5');

update public.store_working_drafts
set draft_data = jsonb_set(
  draft_data,
  '{product_card_size}',
  to_jsonb(draft_data #>> '{section_visibility,__product_card_size}'),
  true
)
where draft_data is not null
  and (draft_data #>> '{section_visibility,__product_card_size}') in ('kucuk', 'buyuk');

grant select (vitrin_template, product_card_size)
  on table public.stores to anon, authenticated;

notify pgrst, 'reload schema';
