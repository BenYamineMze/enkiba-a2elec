-- Clôture de période : les ventes, retours et devis clos d'avant une date sont archivés
-- (gardés en base, retirés de l'app). Les fichiers de la clôture (Excel et PDF) sont rangés
-- dans le stockage privé « closings ». Seule la dernière clôture peut être rouverte.

create table public.period_closings (
  id uuid primary key,
  shop_id uuid not null references public.shops (id),
  closed_until timestamptz not null,
  sales_count integer not null default 0,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  reopened_at timestamptz,
  reopened_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
create index period_closings_shop_idx on public.period_closings (shop_id, closed_until);
create trigger trg_set_updated_at before insert or update on public.period_closings
  for each row execute function public.set_updated_at();

-- Marque d'archivage (mise à jour par les fonctions ci-dessous : updated_at change,
-- les téléphones reçoivent la ligne et la retirent de leur base locale)
do $$
declare t text;
begin
  foreach t in array array['sales', 'sale_items', 'sale_returns', 'quotes', 'quote_items'] loop
    execute format('alter table public.%I add column archived_at timestamptz, add column archived_by uuid references public.period_closings (id)', t);
  end loop;
end;
$$;

alter table public.period_closings enable row level security;
create policy period_closings_select on public.period_closings for select to authenticated
  using (public.is_shop_admin(shop_id) or public.is_super_admin());
grant select on public.period_closings to authenticated;
grant all on public.period_closings to service_role;

-- Admin de la boutique ou super-admin, boutique active (le super-admin garde la main)
create or replace function public.check_closing_rights(p_shop uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_shop_admin(p_shop) or public.is_super_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.is_super_admin() and exists (
    select 1 from public.shops where id = p_shop and (suspended_at is not null or deleted_at is not null)
  ) then
    raise exception 'shop_suspended' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.close_period(p_id uuid, p_shop uuid, p_until timestamptz)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_last timestamptz;
  v_n integer;
begin
  perform public.check_closing_rights(p_shop);
  if p_until > now() then raise exception 'future_date' using errcode = '22023'; end if;
  select max(closed_until) into v_last from public.period_closings where shop_id = p_shop and reopened_at is null;
  if v_last is not null and p_until <= v_last then raise exception 'already_closed' using errcode = '22023'; end if;

  insert into public.period_closings (id, shop_id, closed_until, created_by) values (p_id, p_shop, p_until, (select auth.uid()));

  update public.sales set archived_at = now(), archived_by = p_id
   where shop_id = p_shop and archived_at is null and sale_date < p_until;
  get diagnostics v_n = row_count;
  update public.sale_items i set archived_at = now(), archived_by = p_id
    from public.sales s where s.id = i.sale_id and s.archived_by = p_id and i.archived_at is null;
  update public.sale_returns r set archived_at = now(), archived_by = p_id
    from public.sales s where s.id = r.sale_id and s.archived_by = p_id and r.archived_at is null;
  -- Devis clos seulement : brouillons et devis envoyés restent ouverts
  update public.quotes set archived_at = now(), archived_by = p_id
   where shop_id = p_shop and archived_at is null and created_at < p_until
     and status in ('accepted', 'rejected', 'converted', 'expired');
  update public.quote_items i set archived_at = now(), archived_by = p_id
    from public.quotes q where q.id = i.quote_id and q.archived_by = p_id and i.archived_at is null;

  update public.period_closings set sales_count = v_n where id = p_id;
  return v_n;
end;
$$;

-- Rouvrir la dernière clôture : tout ce qu'elle avait archivé revient dans l'app
create or replace function public.reopen_period(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
begin
  select shop_id into v_shop from public.period_closings where id = p_id and reopened_at is null for update;
  if v_shop is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public.check_closing_rights(v_shop);
  if exists (select 1 from public.period_closings c where c.shop_id = v_shop and c.reopened_at is null
             and c.closed_until > (select closed_until from public.period_closings where id = p_id)) then
    raise exception 'not_last' using errcode = '22023';
  end if;
  update public.quote_items set archived_at = null, archived_by = null where archived_by = p_id;
  update public.quotes set archived_at = null, archived_by = null where archived_by = p_id;
  update public.sale_returns set archived_at = null, archived_by = null where archived_by = p_id;
  update public.sale_items set archived_at = null, archived_by = null where archived_by = p_id;
  update public.sales set archived_at = null, archived_by = null where archived_by = p_id;
  update public.period_closings set reopened_at = now(), reopened_by = (select auth.uid()) where id = p_id;
end;
$$;

revoke execute on function public.check_closing_rights(uuid), public.close_period(uuid, uuid, timestamptz),
  public.reopen_period(uuid) from public, anon;
revoke execute on function public.check_closing_rights(uuid) from authenticated;
grant execute on function public.close_period(uuid, uuid, timestamptz), public.reopen_period(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Fichiers de clôture : stockage privé, un dossier par boutique (<shop_id>/<clôture>.xlsx)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('closings', 'closings', false)
on conflict (id) do nothing;

create policy closings_read on storage.objects for select to authenticated
  using (bucket_id = 'closings' and (public.is_shop_admin(((storage.foldername(name))[1])::uuid) or public.is_super_admin()));
create policy closings_write on storage.objects for insert to authenticated
  with check (bucket_id = 'closings' and (public.is_shop_admin(((storage.foldername(name))[1])::uuid) or public.is_super_admin()));
