-- Site vitrine : une page publique par boutique.
-- Le rôle anon n'obtient AUCUN droit sur les tables : il ne peut appeler que les deux
-- fonctions ci-dessous, qui renvoient une liste fermée de champs. Ne jamais y ajouter
-- quantity, prix d'achat, e-mail, vendeurs, clients ou ventes.

alter table public.shops
  add column slug text,
  -- Rien n'est public tant que l'admin n'a pas mis sa boutique en ligne
  add column storefront_online boolean not null default false,
  add column storefront_title text not null default '' check (char_length(storefront_title) <= 60),
  add column opening_hours text not null default '' check (char_length(opening_hours) <= 300),
  -- false : le site n'affiche ni « disponible » ni « en rupture » (stock pas encore saisi)
  add column storefront_show_stock boolean not null default true;

-- Un article peut être retiré du site sans être supprimé
alter table public.products add column storefront_visible boolean not null default true;

-- Adresse de la page (« Ma Boutique » → « ma-boutique »), attribuée une fois pour toutes :
-- un lien déjà partagé ne doit pas casser quand la boutique change de nom.
create or replace function public.set_shop_slug()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_base text;
  v_slug text;
  v_i int := 1;
begin
  if new.slug is not null then return new; end if;
  v_base := trim(both '-' from regexp_replace(
    translate(lower(new.name), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaaceeeeiiiinooooouuuuyyoa'),
    '[^a-z0-9]+', '-', 'g'));
  v_base := left(coalesce(nullif(v_base, ''), 'boutique'), 40);
  v_slug := v_base;
  while exists (select 1 from public.shops where slug = v_slug) loop
    v_i := v_i + 1;
    v_slug := v_base || '-' || v_i;
  end loop;
  new.slug := v_slug;
  return new;
end;
$$;
revoke execute on function public.set_shop_slug() from public, anon, authenticated;
create trigger trg_set_shop_slug before insert or update on public.shops
  for each row execute function public.set_shop_slug();

-- Boutiques existantes, une par une (deux boutiques de même nom : -2, -3…)
do $$
declare r record;
begin
  for r in select id from public.shops where slug is null order by created_at loop
    update public.shops set slug = null where id = r.id;
  end loop;
end;
$$;
alter table public.shops alter column slug set not null;
create unique index shops_slug_uniq on public.shops (slug);

-- Réglages modifiables par l'admin de la boutique (policies existantes) ; jamais slug
grant update (storefront_online, storefront_title, opening_hours, storefront_show_stock)
  on public.shops to authenticated;
grant update (storefront_visible) on public.products to authenticated;

-- ---------------------------------------------------------------------------
-- Lecture publique
-- ---------------------------------------------------------------------------
create or replace function public.storefront(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'title', s.storefront_title,
      'address', s.address, 'phone', s.phone, 'hours', s.opening_hours),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'category', p.category,
          'description', coalesce(p.description, ''), 'price', p.price,
          -- null = la boutique n'affiche pas la disponibilité ; jamais la quantité
          'available', case when s.storefront_show_stock then p.quantity > 0 end
        ) order by lower(p.name), p.id)
      from public.products p
      where p.shop_id = s.id and p.deleted_at is null and p.storefront_visible), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.storefront_online and s.deleted_at is null and s.suspended_at is null;
$$;

create or replace function public.storefront_shops()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'slug', s.slug) order by lower(s.name)), '[]'::jsonb)
  from public.shops s
  where s.storefront_online and s.deleted_at is null and s.suspended_at is null;
$$;

revoke execute on function public.storefront(text), public.storefront_shops() from public;
grant usage on schema public to anon;
grant execute on function public.storefront(text), public.storefront_shops() to anon, authenticated;
