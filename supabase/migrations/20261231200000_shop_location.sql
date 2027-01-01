-- Position du magasin, pour l'itinéraire du site vitrine. Donnée publique, choisie par un admin ;
-- sans elle, le site cherche l'adresse écrite. Cinq décimales : un mètre environ.
alter table public.shops
  add column geo_lat numeric(7, 5),
  add column geo_lng numeric(8, 5),
  add constraint shops_geo check (
    (geo_lat is null and geo_lng is null)
    or (geo_lat is not null and geo_lng is not null and geo_lat between -90 and 90 and geo_lng between -180 and 180));
grant update (geo_lat, geo_lng) on public.shops to authenticated;

-- Site vitrine : la position s'ajoute aux champs publics de la boutique
create or replace function public.storefront(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'title', s.storefront_title,
      'address', s.address, 'phone', s.phone, 'hours', s.opening_hours,
      'location', case when s.geo_lat is not null then jsonb_build_object('lat', s.geo_lat, 'lng', s.geo_lng) end),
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
