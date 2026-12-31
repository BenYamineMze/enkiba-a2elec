-- Maison interactive du site vitrine, réglée par l'administrateur ; null : la maison d'origine.
-- Forme : [{"id": "prise", "on": true, "title": …, "chip": …, "text": …, "place": …, "icon": …,
--           "lines": [{"auto": "fil"}, {"name": "La prise", "items": [id d'article, …], "first": id}]}, …]
-- Seuls "id" et "on" sont obligatoires : le site garde ses textes et ses listes pour le reste.
alter table public.shops add column house jsonb
  constraint shops_house check (
    jsonb_typeof(house) = 'array' and jsonb_array_length(house) between 1 and 30
    and octet_length(house::text) <= 60000
    -- « is unknown » : valeur d'un autre type que du texte
    and not jsonb_path_exists(house, '$[*] ? ((@.id like_regex "^[a-z0-9-]{1,40}$") is unknown || !(@.id like_regex "^[a-z0-9-]{1,40}$"))')
    and not jsonb_path_exists(house, '$[*] ? (!(@.on == true || @.on == false))')
    and not jsonb_path_exists(house, '$[*].title ? ((@ like_regex "^.{1,40}$") is unknown || !(@ like_regex "^.{1,40}$"))')
    and not jsonb_path_exists(house, '$[*].chip ? ((@ like_regex "^.{1,22}$") is unknown || !(@ like_regex "^.{1,22}$"))')
    and not jsonb_path_exists(house, '$[*].text ? ((@ like_regex "^.{0,80}$") is unknown || !(@ like_regex "^.{0,80}$"))'));
grant update (house) on public.shops to authenticated;

-- Site vitrine : la maison s'ajoute aux champs publics de la boutique
create or replace function public.storefront(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'title', s.storefront_title,
      'address', s.address, 'phone', s.phone, 'hours', s.opening_hours,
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
          'available', case when s.storefront_show_stock then p.quantity > 0 end
        ) order by lower(p.name), p.id)
      from public.products p
      where p.shop_id = s.id and p.deleted_at is null and p.storefront_visible), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.storefront_online and s.deleted_at is null and s.suspended_at is null;
$$;
