-- Tests de sécurité et de règles métier du schéma v2 (à rejouer après chaque reset).
-- Exécution : supabase db query --linked -f supabase/tests/security_tests.sql
--             (ou --local). Vérifier AVANT le projet lié (supabase projects list).
-- Tout se passe dans un seul bloc annulé à la fin : aucune donnée ne reste.
-- Résultat attendu : une erreur « TESTS OK (n vérifications) ». Toute autre erreur
-- liste les vérifications en échec.
do $$
declare
  ok int := 0;
  failures text[] := '{}';
  v_admin_a uuid := gen_random_uuid();
  v_seller_a uuid := gen_random_uuid();
  v_admin_b uuid := gen_random_uuid();
  v_super uuid := gen_random_uuid();
  v_shop_a uuid := gen_random_uuid();
  v_shop_b uuid := gen_random_uuid();
  v_product uuid := gen_random_uuid();
  v_pack_sale uuid := gen_random_uuid();
  v_product2 uuid := gen_random_uuid();
  v_sale uuid := gen_random_uuid();
  v_item uuid := gen_random_uuid();
  v_quote uuid := gen_random_uuid();
  v_qsale uuid := gen_random_uuid();
  v_inv uuid := gen_random_uuid();
  v_inv2 uuid := gen_random_uuid();
  v_msg uuid := gen_random_uuid();
  v_close uuid := gen_random_uuid();
  v_old_sale uuid := gen_random_uuid();
  v_slug text;
  v_site jsonb;
  v_qty int;
  v_n int;

begin
  -- ---------------------------------------------------------------- préparation (propriétaire)
  insert into auth.users (id, email, aud, role, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_admin_a, 'admin.a@test.local', 'authenticated', 'authenticated', '{"username":"Admin","lastname":"A"}', '{}', now(), now()),
         (v_seller_a, 'seller.a@test.local', 'authenticated', 'authenticated', '{"username":"Vendeur","lastname":"A"}', '{}', now(), now()),
         (v_admin_b, 'admin.b@test.local', 'authenticated', 'authenticated', '{}', '{}', now(), now());
  insert into auth.users (id, email, aud, role, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values (v_super, 'super@test.local', 'authenticated', 'authenticated', '{}', '{}', now(), now());
  insert into public.platform_admins (user_id) values (v_super);
  insert into public.shops (id, name) values (v_shop_a, 'Boutique A'), (v_shop_b, 'Boutique B');
  insert into public.shop_members (shop_id, user_id, role) values
    (v_shop_a, v_admin_a, 'admin'), (v_shop_a, v_seller_a, 'seller'), (v_shop_b, v_admin_b, 'admin');

  select count(*) into v_n from public.profiles where id in (v_admin_a, v_seller_a, v_admin_b);
  if v_n = 3 then ok := ok + 1; else failures := failures || 'profil créé par le trigger Auth'; end if;

  -- ---------------------------------------------------------------- anon
  execute 'set local role anon';
  begin
    perform count(*) from public.products;
    failures := failures || 'anon lit products';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  -- ---------------------------------------------------------------- admin A : catalogue et stock
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.products (id, shop_id, name, price, quantity) values (v_product, v_shop_a, 'Câble', 1500, 50);
  select quantity into v_qty from public.products where id = v_product;
  if v_qty = 0 then ok := ok + 1; else failures := failures || 'quantité forcée à 0 à la création'; end if;
  insert into public.stock_movements (shop_id, product_id, delta, reason, created_by)
    values (v_shop_a, v_product, 10, 'initial', v_admin_a);
  select quantity into v_qty from public.products where id = v_product;
  if v_qty = 10 then ok := ok + 1; else failures := failures || 'mouvement initial appliqué'; end if;

  -- Prix d'achat : saisi et relu par l'admin
  insert into public.product_costs (product_id, shop_id, cost_price) values (v_product, v_shop_a, 1000);
  select count(*) into v_n from public.product_costs where product_id = v_product;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'admin enregistre un prix d''achat'; end if;

  -- Coordonnées de la boutique : modifiables par son admin
  update public.shops set address = 'Moroni', phone = '269 000 00 00', email = 'contact@a.km' where id = v_shop_a;
  get diagnostics v_n = row_count;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'admin modifie les coordonnées de sa boutique'; end if;
  update public.shops set name = 'Piratée' where id = v_shop_b;
  get diagnostics v_n = row_count;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin A modifie la boutique B'; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- vendeur A
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into v_n from public.products where shop_id = v_shop_a;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'vendeur lit le catalogue de sa boutique'; end if;
  select count(*) into v_n from public.profiles where id = v_admin_b;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur voit un profil d''une autre boutique'; end if;

  begin
    insert into public.products (id, shop_id, name, price) values (v_product2, v_shop_a, 'Interdit', 10);
    failures := failures || 'vendeur crée un produit';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  update public.products set price = 1 where id = v_product;
  get diagnostics v_n = row_count;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur modifie un prix'; end if;

  begin
    update public.products set quantity = 999 where id = v_product;
    failures := failures || 'quantité modifiable directement';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- Prix d'achat : invisible et non modifiable pour un vendeur
  select count(*) into v_n from public.product_costs;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur lit les prix d''achat'; end if;
  update public.product_costs set cost_price = 1 where product_id = v_product;
  get diagnostics v_n = row_count;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur modifie un prix d''achat'; end if;
  begin
    insert into public.product_costs (product_id, shop_id, cost_price) values (v_product, v_shop_a, 1);
    failures := failures || 'vendeur crée un prix d''achat';
  exception when insufficient_privilege or unique_violation then ok := ok + 1;
  end;

  -- Vente : 3 unités
  insert into public.sales (id, shop_id, seller_id, total_price, payment_method)
    values (v_sale, v_shop_a, v_seller_a, 4500, 'espece');
  insert into public.sale_items (id, shop_id, sale_id, product_id, product_name, quantity, list_price, unit_price, total_price)
    values (v_item, v_shop_a, v_sale, v_product, 'Câble', 3, 1500, 1500, 4500);
  -- Le prix d'achat est figé sur la ligne, mais le vendeur ne le voit pas
  select count(*) into v_n from public.sale_item_costs;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur lit le coût des lignes de vente'; end if;
  begin
    insert into public.sale_item_costs (sale_item_id, shop_id, cost_price) values (v_item, v_shop_a, 0);
    failures := failures || 'vendeur écrit le coût d''une ligne';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  -- Admin A : coût figé à 1000, puis un nouveau prix ne change pas la ligne passée
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.product_costs set cost_price = 1200 where product_id = v_product;
  select count(*) into v_n from public.sale_item_costs where sale_item_id = v_item and cost_price = 1000;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'coût figé à la vente (1000)'; end if;
  begin
    update public.sale_item_costs set cost_price = 0 where sale_item_id = v_item;
    failures := failures || 'admin modifie un coût figé';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  -- Admin B : ne voit pas les prix d'achat de la boutique A
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.product_costs;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin B lit les prix d''achat de A'; end if;
  select count(*) into v_n from public.sale_item_costs;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin B lit les coûts de A'; end if;
  execute 'reset role';
  -- ---------------------------------------------------------------- inventaire
  -- Admin A ouvre (une seule session ouverte par boutique)
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.inventory_sessions (id, shop_id, created_by) values (v_inv, v_shop_a, v_admin_a);
  begin
    insert into public.inventory_sessions (id, shop_id, created_by) values (v_inv2, v_shop_a, v_admin_a);
    failures := failures || 'deux inventaires ouverts';
  exception when unique_violation then ok := ok + 1;
  end;
  execute 'reset role';

  -- Vendeur A compte 5 câbles (7 attendus) ; ne peut ni valider ni compter au nom d'un autre
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.inventory_sessions (id, shop_id, created_by) values (v_inv2, v_shop_a, v_seller_a);
    failures := failures || 'vendeur ouvre un inventaire';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  -- L'app Android envoie la date du comptage dès la création (essai annulé aussitôt)
  begin
    insert into public.inventory_counts (id, shop_id, session_id, product_id, counted, expected, counted_by, counted_at)
      values (gen_random_uuid(), v_shop_a, v_inv, v_product, 1, 1, v_seller_a, now());
    raise exception 'annulé' using errcode = 'ZZ001';
  exception
    when sqlstate 'ZZ001' then ok := ok + 1;
    when others then failures := failures || ('comptage daté à la création : ' || sqlerrm);
  end;
  insert into public.inventory_counts (shop_id, session_id, product_id, counted, expected, counted_by)
    values (v_shop_a, v_inv, v_product, 5, 7, v_seller_a);
  ok := ok + 1;
  begin
    update public.inventory_counts set counted_by = v_admin_a where session_id = v_inv;
    failures := failures || 'vendeur compte au nom d''un autre';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform public.validate_inventory(v_inv);
    failures := failures || 'vendeur valide l''inventaire';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.inventory_sessions set status = 'validated' where id = v_inv;
    failures := failures || 'vendeur clôt l''inventaire directement';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  -- Admin B : ne voit pas l'inventaire de A
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.inventory_counts;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin B lit l''inventaire de A'; end if;
  execute 'reset role';

  -- Admin A valide : stock 7 → 5, une seule fois
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_n := public.validate_inventory(v_inv);
  select quantity into v_qty from public.products where id = v_product;
  if v_n = 1 and v_qty = 5 then ok := ok + 1; else failures := failures || ('validation applique l''écart (' || v_qty || ')'); end if;
  begin
    perform public.validate_inventory(v_inv);
    failures := failures || 'inventaire validé deux fois';
  exception when raise_exception then ok := ok + 1;
  end;
  begin
    insert into public.inventory_counts (shop_id, session_id, product_id, counted, expected, counted_by)
      values (v_shop_a, v_inv, v_product, 1, 5, v_admin_a);
    failures := failures || 'comptage dans un inventaire clos';
  exception when raise_exception or unique_violation then ok := ok + 1;
  end;
  -- Remet le stock attendu par la suite des tests (7)
  insert into public.stock_movements (shop_id, product_id, delta, reason, created_by) values (v_shop_a, v_product, 2, 'adjustment', v_admin_a);
  execute 'reset role';

  -- ---------------------------------------------------------------- discussion
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.chat_messages (id, shop_id, sender_id, body) values (v_msg, v_shop_a, v_seller_a, 'Bonjour');
  ok := ok + 1;
  begin
    insert into public.chat_messages (shop_id, sender_id, body) values (v_shop_a, v_admin_a, 'Usurpé');
    failures := failures || 'message au nom d''un autre';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.chat_messages (shop_id, sender_id, body) values (v_shop_b, v_seller_a, 'Intrus');
    failures := failures || 'message dans une autre boutique';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.chat_messages set body = 'Modifié' where id = v_msg;
    failures := failures || 'texte d''un message modifiable';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.chat_messages;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin B lit la discussion de A'; end if;
  execute 'reset role';

  -- Admin A peut retirer le message d'un vendeur
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.chat_messages set deleted_at = now() where id = v_msg;
  get diagnostics v_n = row_count;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'admin retire un message'; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- rôles des membres
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.set_member_role(v_shop_a, v_seller_a, 'admin');
    failures := failures || 'vendeur se nomme admin';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.shop_members set role = 'admin' where user_id = v_seller_a;
    get diagnostics v_n = row_count;
    if v_n = 0 then ok := ok + 1; else failures := failures || 'rôle modifiable directement'; end if;
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.set_member_role(v_shop_a, v_seller_a, 'admin');
    failures := failures || 'admin B change un rôle dans A';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.set_member_role(v_shop_a, v_admin_a, 'seller');
    failures := failures || 'dernier admin repassé vendeur';
  exception when raise_exception then
    if sqlerrm = 'last_admin' then ok := ok + 1; else failures := failures || ('dernier admin : ' || sqlerrm); end if;
  end;
  perform public.set_member_role(v_shop_a, v_seller_a, 'admin');
  select count(*) into v_n from public.shop_members where shop_id = v_shop_a and role = 'admin';
  if v_n = 2 then ok := ok + 1; else failures := failures || 'admin nomme un deuxième admin'; end if;
  -- Avec deux admins, l'un peut repasser l'autre vendeur
  perform public.set_member_role(v_shop_a, v_seller_a, 'seller');
  select count(*) into v_n from public.shop_members where user_id = v_seller_a and role = 'seller';
  if v_n = 1 then ok := ok + 1; else failures := failures || 'admin repassé vendeur'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.set_member_role(v_shop_a, v_seller_a, 'admin');
  perform public.set_member_role(v_shop_a, v_seller_a, 'seller');
  ok := ok + 1;
  execute 'reset role';

  -- ---------------------------------------------------------------- clôture de période
  -- Une vente d'hier (vendeur A), qui sera archivée
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.sales (id, shop_id, seller_id, total_price, payment_method, sale_date)
    values (v_old_sale, v_shop_a, v_seller_a, 1500, 'espece', now() - interval '1 day');
  begin
    perform public.close_period(v_close, v_shop_a, now() - interval '1 hour');
    failures := failures || 'vendeur clôture une période';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  select count(*) into v_n from public.period_closings;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur voit les clôtures'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.close_period(v_close, v_shop_a, now() - interval '1 hour');
    failures := failures || 'admin B clôture la boutique A';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.close_period(gen_random_uuid(), v_shop_a, now() + interval '1 day');
    failures := failures || 'clôture dans le futur';
  exception when invalid_parameter_value then ok := ok + 1;
  end;
  v_n := public.close_period(v_close, v_shop_a, now() - interval '1 hour');
  select count(*) into v_qty from public.sales where id = v_old_sale and archived_by = v_close;
  if v_n >= 1 and v_qty = 1 then ok := ok + 1; else failures := failures || 'vente d''hier archivée'; end if;
  select count(*) into v_qty from public.sales where id = v_sale and archived_at is null;
  if v_qty = 1 then ok := ok + 1; else failures := failures || 'vente du jour non archivée'; end if;
  begin
    perform public.close_period(gen_random_uuid(), v_shop_a, now() - interval '2 hours');
    failures := failures || 'clôture avant la précédente';
  exception when invalid_parameter_value then ok := ok + 1;
  end;
  perform public.reopen_period(v_close);
  select count(*) into v_qty from public.sales where id = v_old_sale and archived_at is null;
  if v_qty = 1 then ok := ok + 1; else failures := failures || 'réouverture rend la vente'; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- site vitrine (visiteur sans compte)
  select slug into v_slug from public.shops where id = v_shop_a;
  if v_slug like 'boutique-a%' then ok := ok + 1; else failures := failures || ('adresse de la page : ' || coalesce(v_slug, 'vide')); end if;

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  if public.storefront(v_slug) is null then ok := ok + 1; else failures := failures || 'boutique visible sans être en ligne'; end if;
  execute 'reset role';

  -- Un vendeur ne met pas la boutique en ligne ; un admin ne change pas l'adresse
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.shops set storefront_online = true where id = v_shop_a;
  get diagnostics v_n = row_count;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur met la boutique en ligne'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    update public.shops set slug = 'autre' where id = v_shop_a;
    failures := failures || 'admin change l''adresse de la page';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  update public.shops set storefront_online = true where id = v_shop_a;

  -- Position du magasin : l'admin la pose, entière et possible
  begin
    update public.shops set geo_lat = -11.70216, geo_lng = 43.25506 where id = v_shop_a;
    if public.storefront(v_slug) -> 'shop' -> 'location' = '{"lat": -11.70216, "lng": 43.25506}'::jsonb then ok := ok + 1; else failures := failures || 'position absente du site'; end if;
  exception when others then failures := failures || ('admin pose la position : ' || sqlerrm);
  end;
  begin
    update public.shops set geo_lat = null where id = v_shop_a;
    failures := failures || 'position à moitié remplie';
  exception when check_violation then ok := ok + 1;
  end;

  -- Annonces : celles qui sont finies ne sortent pas, et la forme est contrôlée
  begin
    update public.shops set announcements = '[{"text": "En cours", "until": null}, {"text": "Finie", "until": "2020-01-01"}, {"text": "Plus tard", "until": "2999-12-31"}]' where id = v_shop_a;
    if public.storefront(v_slug) -> 'shop' -> 'announcements' = '["En cours", "Plus tard"]'::jsonb then ok := ok + 1; else failures := failures || ('annonces publiques : ' || coalesce((public.storefront(v_slug) -> 'shop' -> 'announcements')::text, 'null')); end if;
  exception when others then failures := failures || ('admin écrit les annonces : ' || sqlerrm);
  end;
  for v_n in 1..6 loop
    begin
      update public.shops set announcements = (array[
        '{"text": "a"}', '[{"text": ""}]', '[{"text": 5}]', '[{"until": null}]', '[{"text": "a", "until": "demain"}]',
        jsonb_build_array(jsonb_build_object('text', repeat('a', 81)))::text])[v_n]::jsonb where id = v_shop_a;
      failures := failures || ('annonce mal formée acceptée, cas ' || v_n);
    exception when check_violation then ok := ok + 1;
    end;
  end loop;

  -- Maison interactive : les projets éteints ne sortent pas, et la forme est contrôlée
  begin
    if public.storefront(v_slug) -> 'shop' -> 'house' = 'null'::jsonb then ok := ok + 1; else failures := failures || 'maison d''origine'; end if;
    update public.shops set house = '[{"id": "prise", "on": true, "lines": [{"auto": "fil"}]}, {"id": "perso-1", "on": false, "title": "Brouillon"}]' where id = v_shop_a;
    if public.storefront(v_slug) -> 'shop' -> 'house' = '[{"id": "prise", "on": true, "lines": [{"auto": "fil"}]}]'::jsonb then ok := ok + 1; else failures := failures || ('maison publique : ' || coalesce((public.storefront(v_slug) -> 'shop' -> 'house')::text, 'null')); end if;
  exception when others then failures := failures || ('admin règle la maison : ' || sqlerrm);
  end;
  for v_n in 1..8 loop
    begin
      update public.shops set house = (array[
        '{"id": "prise", "on": true}', '[]', '[{"on": true}]', '[{"id": 5, "on": true}]', '[{"id": "prise"}]', '[{"id": "prise", "on": "oui"}]',
        '[{"id": "prise", "on": true, "title": ""}]',
        jsonb_build_array(jsonb_build_object('id', 'prise', 'on', true, 'text', repeat('a', 81)))::text])[v_n]::jsonb where id = v_shop_a;
      failures := failures || ('maison mal formée acceptée, cas ' || v_n);
    exception when check_violation then ok := ok + 1;
    end;
  end loop;

  -- Réseaux sociaux : seuls les liens renseignés sortent, et chacun mène bien sur son réseau
  begin
    if public.storefront(v_slug) -> 'shop' -> 'socials' = '{}'::jsonb then ok := ok + 1; else failures := failures || 'réseaux vides'; end if;
    update public.shops set social_tiktok = 'https://www.tiktok.com/@essai', social_facebook = 'https://www.facebook.com/profile.php?id=123' where id = v_shop_a;
    if public.storefront(v_slug) -> 'shop' -> 'socials' = '{"tiktok": "https://www.tiktok.com/@essai", "facebook": "https://www.facebook.com/profile.php?id=123"}'::jsonb then ok := ok + 1; else failures := failures || ('réseaux publics : ' || coalesce((public.storefront(v_slug) -> 'shop' -> 'socials')::text, 'null')); end if;
  exception when others then failures := failures || ('admin règle les réseaux : ' || sqlerrm);
  end;
  for v_n in 1..6 loop
    begin
      update public.shops set social_facebook = (array[
        'javascript:alert(1)', 'http://www.facebook.com/essai', 'https://www.facebook.com.exemple.com/essai',
        'https://www.facebook.com/l.php?u=https://exemple.com', 'https://www.tiktok.com/@essai', ''])[v_n] where id = v_shop_a;
      failures := failures || ('lien de réseau accepté, cas ' || v_n);
    exception when check_violation then ok := ok + 1;
    end;
  end loop;

  -- Métier : neutre par défaut, et l'admin de la boutique ne le change pas
  if public.storefront(v_slug) -> 'shop' ->> 'trade' = 'general' then ok := ok + 1; else failures := failures || 'métier par défaut'; end if;
  begin
    update public.shops set trade = 'food' where id = v_shop_a;
    failures := failures || 'admin change le métier de sa boutique';
  exception when raise_exception then ok := ok + 1;
  end;

  -- Photos : l'admin range dans le dossier de sa boutique, et l'article ne montre que ces fichiers
  begin
    insert into storage.objects (bucket_id, name) values ('products', v_shop_a || '/' || v_product || '.webp');
    update public.products set image = v_shop_a || '/' || v_product || '.webp' where id = v_product;
    ok := ok + 1;
  exception when others then failures := failures || ('admin ajoute une photo : ' || sqlerrm);
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('products', v_shop_b || '/' || v_product || '.webp');
    failures := failures || 'admin A range une photo chez B';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.products set image = v_shop_b || '/' || v_product || '.webp' where id = v_product;
    failures := failures || 'article avec la photo d''une autre boutique';
  exception when check_violation then ok := ok + 1;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into storage.objects (bucket_id, name) values ('products', v_shop_a || '/' || v_product2 || '.webp');
    failures := failures || 'vendeur range une photo';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  v_site := public.storefront(v_slug);
  -- Liste fermée des champs : tout ajout doit être un choix, pas un oubli
  if (select array_agg(k order by k) from jsonb_object_keys(v_site -> 'shop') k) = array['address', 'announcements', 'hours', 'house', 'location', 'name', 'phone', 'slug', 'socials', 'title', 'trade']
     and (select array_agg(k order by k) from jsonb_object_keys(v_site -> 'products' -> 0) k) = array['available', 'category', 'description', 'feast', 'id', 'image', 'name', 'pack', 'price']
  then ok := ok + 1; else failures := failures || ('champs publics inattendus : ' || coalesce(v_site::text, 'null')); end if;
  if v_site -> 'products' -> 0 ->> 'available' = 'true' then ok := ok + 1; else failures := failures || 'disponibilité publique'; end if;
  begin
    perform count(*) from public.shops;
    failures := failures || 'visiteur lit la table shops';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform count(*) from public.product_costs;
    failures := failures || 'visiteur lit les prix d''achat';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';
  -- Seules les deux fonctions du site sont ouvertes aux visiteurs
  select count(*) into v_n from pg_catalog.pg_proc f
   where f.pronamespace = 'public'::regnamespace and has_function_privilege('anon', f.oid, 'execute')
     and f.proname not in ('storefront', 'storefront_shops');
  if v_n = 0 then ok := ok + 1; else failures := failures || (v_n || ' autre(s) fonction(s) ouverte(s) aux visiteurs'); end if;

  -- Vente au carton : réglée par l'admin seulement, toujours un nombre entier de cartons
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.products set pack_size = 12, pack_price = 5000, feast_per_100 = 0.5 where id = v_product;
  begin
    update public.products set pack_price = null where id = v_product;
    failures := failures || 'carton sans prix accepté';
  exception when check_violation then ok := ok + 1;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.products set pack_price = 1 where id = v_product;
  -- Vente annulée à la fin du bloc : le stock vérifié plus loin ne doit pas bouger
  begin
    insert into public.sales (id, shop_id, seller_id, total_price, payment_method) values (v_pack_sale, v_shop_a, v_seller_a, 5000, 'espece');
    insert into public.sale_items (shop_id, sale_id, product_id, product_name, quantity, list_price, unit_price, total_price, pack_size, pack_price)
      values (v_shop_a, v_pack_sale, v_product, 'Câble', 12, 416.67, 416.67, 5000, 12, 5000);
    begin
      insert into public.sale_items (shop_id, sale_id, product_id, product_name, quantity, list_price, unit_price, total_price, pack_size, pack_price)
        values (v_shop_a, v_pack_sale, v_product, 'Câble', 5, 416.67, 416.67, 2083, 12, 5000);
      raise exception 'carton entamé accepté';
    exception when check_violation then null;
    end;
    raise exception 'tout est bon';
  exception when others then
    if sqlerrm = 'tout est bon' then ok := ok + 1; else failures := failures || ('vente au carton : ' || sqlerrm); end if;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  if (select pack_price from public.products where id = v_product) = 5000 then ok := ok + 1; else failures := failures || 'vendeur change le prix du carton'; end if;
  if public.storefront(v_slug) -> 'products' -> 0 -> 'pack' = '{"size": 12, "price": 5000}'::jsonb then ok := ok + 1; else failures := failures || ('carton public : ' || coalesce((public.storefront(v_slug) -> 'products')::text, 'null')); end if;

  -- Article retiré du site, disponibilité masquée, boutique suspendue
  update public.products set storefront_visible = false where shop_id = v_shop_a;
  if jsonb_array_length(public.storefront(v_slug) -> 'products') = 0 then ok := ok + 1; else failures := failures || 'article masqué encore visible'; end if;
  update public.products set storefront_visible = true where shop_id = v_shop_a;
  update public.shops set storefront_show_stock = false where id = v_shop_a;
  if public.storefront(v_slug) -> 'products' -> 0 -> 'available' = 'null'::jsonb then ok := ok + 1; else failures := failures || 'disponibilité affichée malgré le réglage'; end if;
  update public.shops set suspended_at = now() where id = v_shop_a;
  if public.storefront(v_slug) is null then ok := ok + 1; else failures := failures || 'boutique suspendue visible'; end if;
  update public.shops set suspended_at = null, storefront_online = false, storefront_show_stock = true where id = v_shop_a;

  -- La suite des tests reprend avec le vendeur A
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  select quantity into v_qty from public.products where id = v_product;
  if v_qty = 7 then ok := ok + 1; else failures := failures || 'vente décrémente le stock (' || v_qty || ')'; end if;
  execute 'set local role authenticated';

  begin
    insert into public.sales (shop_id, seller_id, total_price, payment_method)
      values (v_shop_a, v_admin_a, 10, 'espece');
    failures := failures || 'vente au nom d''un autre vendeur';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- Retours : 2 puis 2 de trop
  insert into public.sale_returns (shop_id, sale_id, sale_item_id, product_id, quantity, refund_amount, created_by)
    values (v_shop_a, v_sale, v_item, v_product, 2, 3000, v_seller_a);
  begin
    insert into public.sale_returns (shop_id, sale_id, sale_item_id, product_id, quantity, refund_amount, created_by)
      values (v_shop_a, v_sale, v_item, v_product, 2, 3000, v_seller_a);
    failures := failures || 'retour au-delà de la quantité vendue';
  exception when others then
    if sqlerrm = 'return_exceeds_sold' then ok := ok + 1; else failures := failures || ('retour excédentaire : ' || sqlerrm); end if;
  end;

  begin
    delete from public.sales where id = v_sale;
    failures := failures || 'suppression d''une vente';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  begin
    perform public.set_updated_at();
    failures := failures || 'fonction de trigger appelable';
  exception when insufficient_privilege or feature_not_supported then ok := ok + 1;
  end;

  -- Profil : nom modifiable, état actif non
  update public.shops set phone = '000' where id = v_shop_a;
  get diagnostics v_n = row_count;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur modifie les coordonnées de la boutique'; end if;

  update public.profiles set username = 'Ali' where id = v_seller_a;
  get diagnostics v_n = row_count;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'vendeur modifie son prénom'; end if;
  begin
    update public.profiles set active = true where id = v_seller_a;
    failures := failures || 'vendeur modifie son état actif';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- Devis converti une seule fois
  insert into public.quotes (id, shop_id, seller_id, total_price) values (v_quote, v_shop_a, v_seller_a, 1500);
  insert into public.sales (id, shop_id, seller_id, total_price, payment_method, source_quote_id)
    values (v_qsale, v_shop_a, v_seller_a, 1500, 'espece', v_quote);
  update public.quotes set status = 'converted', converted_sale_id = v_qsale where id = v_quote;
  ok := ok + 1;
  begin
    insert into public.sales (shop_id, seller_id, total_price, payment_method, source_quote_id)
      values (v_shop_a, v_seller_a, 1500, 'espece', v_quote);
    failures := failures || 'deuxième vente pour le même devis';
  exception when unique_violation then ok := ok + 1;
  end;
  begin
    update public.quotes set status = 'draft', converted_sale_id = null where id = v_quote;
    failures := failures || 'devis converti remis en brouillon';
  exception when others then
    if sqlerrm = 'quote_already_converted' then ok := ok + 1; else failures := failures || ('devis figé : ' || sqlerrm); end if;
  end;
  execute 'reset role';

  -- ---------------------------------------------------------------- admin A : annulation
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.sales set deleted_at = now() where id = v_sale;
  execute 'reset role';
  select quantity into v_qty from public.products where id = v_product;
  -- 10 - 3 (vente) + 2 (retour) + 1 (annulation du reste) = 10
  if v_qty = 10 then ok := ok + 1; else failures := failures || 'annulation remet le non-retourné (' || v_qty || ')'; end if;

  -- ---------------------------------------------------------------- admin B : cloisonnement
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.sales where shop_id = v_shop_a;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin B voit les ventes de A'; end if;
  begin
    insert into public.stock_movements (shop_id, product_id, delta, reason, created_by)
      values (v_shop_a, v_product, 5, 'restock', v_admin_b);
    failures := failures || 'admin B modifie le stock de A';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  -- ---------------------------------------------------------------- vendeur désactivé
  update public.profiles set active = false where id = v_seller_a;
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.products;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'vendeur désactivé lit encore'; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- super-admin et suspension
  update public.profiles set active = true where id = v_seller_a;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.platform_admins (user_id) values (v_admin_a);
    failures := failures || 'admin se déclare super-admin';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform * from public.shop_overview();
    failures := failures || 'admin lit la vue d''ensemble des boutiques';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.shops set suspended_at = now() where id = v_shop_a;
    failures := failures || 'admin suspend sa boutique';
  exception when others then
    if sqlerrm = 'suspension_reserved_to_super_admin' then ok := ok + 1; else failures := failures || ('suspension par admin : ' || sqlerrm); end if;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.shops where id in (v_shop_a, v_shop_b);
  if v_n = 2 then ok := ok + 1; else failures := failures || 'super-admin voit toutes les boutiques'; end if;
  select count(*) into v_n from public.shop_overview() o where o.shop_id = v_shop_a and o.products = 1 and o.members >= 2;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'indicateurs de la vue d''ensemble'; end if;
  select count(*) into v_n from public.sales where shop_id = v_shop_a;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'super-admin lit le détail des ventes'; end if;
  update public.shops set suspended_at = now(), phone = '269 111 11 11' where id = v_shop_a;
  get diagnostics v_n = row_count;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'super-admin suspend une boutique'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_seller_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.products;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'membre d''une boutique suspendue lit encore'; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.shops set suspended_at = null where id = v_shop_a;
  get diagnostics v_n = row_count;
  if v_n = 0 then ok := ok + 1; else failures := failures || 'admin réactive sa boutique suspendue'; end if;
  begin
    insert into public.products (shop_id, name, price) values (v_shop_a, 'Interdit', 1);
    failures := failures || 'admin d''une boutique suspendue crée un produit';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.shops set suspended_at = null where id = v_shop_a;
  get diagnostics v_n = row_count;
  if v_n = 1 then ok := ok + 1; else failures := failures || 'super-admin réactive une boutique'; end if;
  begin
    update public.shops set trade = 'food' where id = v_shop_a;
    if (select o.trade from public.shop_overview() o where o.shop_id = v_shop_a) = 'food' then ok := ok + 1; else failures := failures || 'super-admin change le métier'; end if;
  exception when others then failures := failures || ('super-admin change le métier : ' || sqlerrm);
  end;
  begin
    update public.shops set trade = 'inconnu' where id = v_shop_a;
    failures := failures || 'métier inconnu accepté';
  exception when check_violation then ok := ok + 1;
  end;
  execute 'reset role';

  -- ---------------------------------------------------------------- rattachement à une boutique
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.join_shop_as_admin(v_shop_b);
    failures := failures || 'admin se rattache à une autre boutique';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.join_shop_as_admin(v_shop_b);
  if public.is_shop_admin(v_shop_b) then ok := ok + 1; else failures := failures || 'super-admin rattaché à une boutique'; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- service_role (Edge Functions)
  execute 'set local role service_role';
  begin
    insert into public.shop_members (shop_id, user_id, role) values (v_shop_b, v_seller_a, 'seller');
    ok := ok + 1;
  exception when others then failures := failures || ('service_role ajoute un membre : ' || sqlerrm);
  end;
  execute 'reset role';

  if cardinality(failures) > 0 then
    raise exception 'ÉCHECS (% ok) : %', ok, array_to_string(failures, ' | ');
  end if;
  raise exception 'TESTS OK (% vérifications)', ok;
end;
$$;
