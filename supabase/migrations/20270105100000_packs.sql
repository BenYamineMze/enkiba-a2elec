-- Vente au carton. Le stock et les quantités vendues restent toujours en pièces ;
-- le carton n'est qu'une autre façon de vendre le même article, à son propre prix.
alter table public.products
  add column pack_size integer constraint products_pack_size check (pack_size between 2 and 10000),
  add column pack_price numeric(12,2) constraint products_pack_price check (pack_price >= 0),
  -- « Préparer une fête » : pièces à prévoir pour 100 invités ; null = pas proposé
  add column feast_per_100 numeric(8,2) constraint products_feast check (feast_per_100 > 0),
  add constraint products_pack check ((pack_size is null) = (pack_price is null));
grant update (pack_size, pack_price, feast_per_100) on public.products to authenticated;

-- Copie du carton au moment de la vente, comme list_price. Un carton de 12 à 5 000 fait 416,67 la
-- pièce : total_price garde le montant exact, unit_price n'est qu'un arrondi.
alter table public.sale_items
  add column pack_size integer,
  add column pack_price numeric(12,2),
  add constraint sale_items_pack check (
    (pack_size is null and pack_price is null)
    or (pack_size is not null and pack_price is not null and pack_size >= 2 and pack_price >= 0 and quantity % pack_size = 0));
alter table public.quote_items
  add column pack_size integer,
  add column pack_price numeric(12,2),
  add constraint quote_items_pack check (
    (pack_size is null and pack_price is null)
    or (pack_size is not null and pack_price is not null and pack_size >= 2 and pack_price >= 0 and quantity % pack_size = 0));

-- Site vitrine : le carton et la quantité pour une fête s'ajoutent aux champs publics des articles
create or replace function public.storefront(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'trade', s.trade, 'title', s.storefront_title,
      'address', s.address, 'phone', s.phone, 'hours', s.opening_hours,
      -- Seuls les réseaux renseignés sortent
      'socials', jsonb_strip_nulls(jsonb_build_object('tiktok', s.social_tiktok, 'facebook', s.social_facebook, 'instagram', s.social_instagram)),
      'location', case when s.geo_lat is not null then jsonb_build_object('lat', s.geo_lat, 'lng', s.geo_lng) end,
      -- Dernier jour compris, à l'heure des Comores. Dates comparées en texte : une date impossible ne casse pas la page
      'announcements', coalesce((
        select jsonb_agg(a.value ->> 'text' order by a.ordinality)
        from jsonb_array_elements(s.announcements) with ordinality a
        where a.value ->> 'text' is not null
          and coalesce(a.value ->> 'until', '9999') >= to_char(now() at time zone 'Indian/Comoro', 'YYYY-MM-DD')), '[]'::jsonb),
      -- null = maison d'origine. Seuls les projets affichés sortent, jamais les brouillons
      'house', case when s.house is not null then coalesce((
        select jsonb_agg(h.value order by h.ordinality)
        from jsonb_array_elements(s.house) with ordinality h
        where h.value -> 'on' = 'true'::jsonb), '[]'::jsonb) end),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'category', p.category,
          'description', coalesce(p.description, ''), 'price', p.price, 'image', p.image,
          -- null = la boutique n'affiche pas la disponibilité ; jamais la quantité
          'available', case when s.storefront_show_stock then p.quantity > 0 end,
          'pack', case when p.pack_size is not null then jsonb_build_object('size', p.pack_size, 'price', p.pack_price) end,
          'feast', p.feast_per_100
        ) order by lower(p.name), p.id)
      from public.products p
      where p.shop_id = s.id and p.deleted_at is null and p.storefront_visible), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.storefront_online and s.deleted_at is null and s.suspended_at is null;
$$;
