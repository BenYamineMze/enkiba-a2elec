-- Comptages d'inventaire : l'app Android envoie la date du comptage dès la création de la ligne.
-- Cette colonne n'était permise qu'en modification : chaque nouveau comptage était donc refusé.
-- La date reste celle de l'appareil, comme pour une modification ; les règles d'accès ne changent pas.
grant insert (counted_at) on public.inventory_counts to authenticated;
