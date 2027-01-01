-- « on » d'un projet de la maison : vrai ou faux, rien d'autre. Comparer un texte à un booléen donne
-- « inconnu », que la première règle laissait passer.
alter table public.shops add constraint shops_house_switch check (
  not jsonb_path_exists(house, '$[*].on ? (@.type() != "boolean")'));
