-- Annonces du site vitrine : cinq messages courts au plus, chacun avec une date de fin facultative.
-- Forme : [{"text": "Arrivage de câbles", "until": "2027-01-31" ou null}, …]
alter table public.shops add column announcements jsonb not null default '[]'::jsonb
  constraint shops_announcements check (
    jsonb_typeof(announcements) = 'array' and jsonb_array_length(announcements) <= 5
    and octet_length(announcements::text) <= 4000
    -- « is unknown » : valeur d'un autre type que du texte
    and not jsonb_path_exists(announcements, '$[*] ? ((@.text like_regex "^.{1,80}$") is unknown || !(@.text like_regex "^.{1,80}$"))')
    and not jsonb_path_exists(announcements, '$[*].until ? (@ != null && ((@ like_regex "^[0-9]{4}-[0-9]{2}-[0-9]{2}$") is unknown || !(@ like_regex "^[0-9]{4}-[0-9]{2}-[0-9]{2}$")))'));
grant update (announcements) on public.shops to authenticated;

-- Site vitrine : les annonces en cours s'ajoutent aux champs publics de la boutique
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
          and coalesce(a.value ->> 'until', '9999') >= to_char(now() at time zone 'Indian/Comoro', 'YYYY-MM-DD')), '[]'::jsonb)),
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
