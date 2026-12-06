-- Rôle des membres : un admin de la boutique (ou le super-admin) peut nommer d'autres admins
-- et repasser un admin vendeur. Une boutique garde toujours au moins un admin actif.
create or replace function public.set_member_role(p_shop uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_current text;
begin
  if p_role not in ('admin', 'seller') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if not (public.is_shop_admin(p_shop) or public.is_super_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Une boutique suspendue ne gère plus son équipe (le super-admin garde la main)
  if not public.is_super_admin() and exists (
    select 1 from public.shops where id = p_shop and (suspended_at is not null or deleted_at is not null)
  ) then
    raise exception 'shop_suspended' using errcode = '42501';
  end if;

  select role into v_current from public.shop_members where shop_id = p_shop and user_id = p_user for update;
  if v_current is null then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if v_current = p_role then return; end if;

  if v_current = 'admin' and not exists (
    select 1 from public.shop_members m join public.profiles p on p.id = m.user_id
    where m.shop_id = p_shop and m.role = 'admin' and m.user_id <> p_user and p.active
  ) then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;

  update public.shop_members set role = p_role where shop_id = p_shop and user_id = p_user;
end;
$$;

revoke execute on function public.set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
