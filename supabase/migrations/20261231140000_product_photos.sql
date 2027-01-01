-- Photo d'un article. L'image est un fichier du stockage ; la base ne garde que son nom.
-- Elle est réduite sur l'appareil avant l'envoi (480 × 480, 30 Ko environ), et le serveur
-- refuse tout fichier de plus de 40 Ko : une erreur ne peut pas remplir le stockage.

-- « <boutique>/<photo>.webp » ; null : dessin choisi d'après le nom. Toujours dans le dossier de sa boutique
alter table public.products add column image text
  constraint products_image_path check (image ~ ('^' || shop_id::text || '/[0-9a-f-]{36}\.(webp|jpg)$'));
grant update (image) on public.products to authenticated;

-- Lecture publique, comme le site vitrine ; le nom des fichiers est tiré au hasard
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 40960, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

-- Un admin range et retire les photos de sa boutique seulement (retirer demande aussi de les voir)
create policy product_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'products' and public.is_shop_admin(((storage.foldername(name))[1])::uuid));
create policy product_photos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'products' and public.is_shop_admin(((storage.foldername(name))[1])::uuid));
create policy product_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'products' and public.is_shop_admin(((storage.foldername(name))[1])::uuid));

-- Site vitrine : la photo s'ajoute aux champs publics de l'article
create or replace function public.storefront(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'title', s.storefront_title,
      'address', s.address, 'phone', s.phone, 'hours', s.opening_hours),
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
