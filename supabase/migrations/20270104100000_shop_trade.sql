-- Métier de la boutique : il choisit l'apparence du site vitrine (et, plus tard, les outils de vente).
-- Les boutiques déjà créées vendent de l'électricité ; une nouvelle est « générale » sauf choix contraire.
alter table public.shops
  add column trade text not null default 'electrical' constraint shops_trade check (trade in ('general', 'electrical', 'food', 'clothing'));
alter table public.shops alter column trade set default 'general';
grant update (trade) on public.shops to authenticated;

-- Choisi dans « Toutes les boutiques » : comme la suspension, réservé au super-admin
create or replace function public.check_shop_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.suspended_at is distinct from old.suspended_at or new.trade is distinct from old.trade) and not public.is_super_admin()
     and coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') = 'authenticated' then
    if new.trade is distinct from old.trade then
      raise exception 'trade_reserved_to_super_admin' using errcode = 'P0001';
    end if;
    raise exception 'suspension_reserved_to_super_admin' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Site vitrine : le métier s'ajoute aux champs publics de la boutique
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
          'available', case when s.storefront_show_stock then p.quantity > 0 end
        ) order by lower(p.name), p.id)
      from public.products p
      where p.shop_id = s.id and p.deleted_at is null and p.storefront_visible), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.storefront_online and s.deleted_at is null and s.suspended_at is null;
$$;

-- Une colonne de plus : PostgreSQL demande de recréer la fonction, donc de redonner les droits
drop function public.shop_overview();
create function public.shop_overview()
returns table (
  shop_id uuid, name text, address text, phone text, email text,
  suspended_at timestamptz, created_at timestamptz,
  members integer, admins integer, products integer,
  sales_month integer, revenue_month numeric, last_sale_at timestamptz,
  trade text
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select s.id, s.name, s.address, s.phone, s.email, s.suspended_at, s.created_at,
    (select count(*)::int from public.shop_members m where m.shop_id = s.id),
    (select count(*)::int from public.shop_members m where m.shop_id = s.id and m.role = 'admin'),
    (select count(*)::int from public.products p where p.shop_id = s.id and p.deleted_at is null),
    (select count(*)::int from public.sales v where v.shop_id = s.id and v.deleted_at is null
       and v.sale_date >= date_trunc('month', now())),
    (select coalesce(sum(v.total_price - coalesce((select sum(r.refund_amount) from public.sale_returns r where r.sale_id = v.id), 0)), 0)
       from public.sales v where v.shop_id = s.id and v.deleted_at is null and v.sale_date >= date_trunc('month', now())),
    (select max(v.sale_date) from public.sales v where v.shop_id = s.id and v.deleted_at is null),
    s.trade
  from public.shops s
  where s.deleted_at is null
  order by s.name;
end;
$$;
revoke execute on function public.shop_overview() from public, anon;
grant execute on function public.shop_overview() to authenticated, service_role;
