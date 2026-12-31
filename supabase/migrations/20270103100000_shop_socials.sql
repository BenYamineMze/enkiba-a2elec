-- Réseaux sociaux de la boutique, affichés en bas du site vitrine ; null : pas de lien.
-- Adresse complète exigée : un lien ne peut mener que sur le réseau annoncé. Pas de « ? », donc pas de
-- redirection cachée, sauf pour les profils Facebook sans nom (profile.php?id=…).
alter table public.shops
  add column social_tiktok text constraint shops_social_tiktok
    check (social_tiktok ~ '^https://(www|vm|vt)\.tiktok\.com/[A-Za-z0-9@._/-]{1,100}$'),
  add column social_facebook text constraint shops_social_facebook
    check (social_facebook ~ '^https://www\.facebook\.com/(profile\.php\?id=[0-9]{1,20}|[A-Za-z0-9%._/-]{1,150})$'),
  add column social_instagram text constraint shops_social_instagram
    check (social_instagram ~ '^https://www\.instagram\.com/[A-Za-z0-9._/]{1,60}$');
grant update (social_tiktok, social_facebook, social_instagram) on public.shops to authenticated;

-- Site vitrine : les réseaux s'ajoutent aux champs publics de la boutique
create or replace function public.storefront(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'title', s.storefront_title,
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
          'available', case when s.storefront_show_stock then p.quantity > 0 end
        ) order by lower(p.name), p.id)
      from public.products p
      where p.shop_id = s.id and p.deleted_at is null and p.storefront_visible), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.storefront_online and s.deleted_at is null and s.suspended_at is null;
$$;
