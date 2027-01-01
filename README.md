# Enkiba

Application Android de gestion de stock et point de vente (POS), fonctionnant
hors ligne avec synchronisation Supabase, pour une ou plusieurs boutiques.
Anciennement nommée « GStock ».

## Stack
Kotlin et Java · Jetpack Compose (Material 3) · Room · Retrofit2 · Supabase (PostgreSQL)

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Workflow Git et releases](docs/WORKFLOW.md)

## Lancer le projet
1. Cloner le dépôt
2. Créer `local.properties` (voir `docs/WORKFLOW.md`, section Configuration)
3. Ouvrir dans Android Studio, puis Run

## Site vitrine

Dossier `web/` (React, Vite) : une page publique par boutique (`/a2elec`), sur la même base Supabase.
Seules les fonctions `storefront` et `storefront_shops` sont ouvertes aux visiteurs.

```bash
cd web && npm install && npm run dev   # http://localhost:5180, base de dev
npm test                               # tests
npm run build                          # version de production, base de prod
```

Deux entrées : la page publique de chaque boutique (`/a2elec`) et l'app de l'équipe (`/app/`, PWA installable, `web/src/team`).
Ventes, retours et messages passent par une file d'envoi (`outbox.ts`) : écrits sur l'appareil d'abord, envoyés dans l'ordre, sans doublon.
L'app de l'équipe garde une copie de la boutique sur l'appareil (IndexedDB) et s'ouvre sans réseau (service worker, build seulement).

En ligne (provisoire, VPS partagé) : https://enkiba.vps125300.serveur-vps.net. Mise à jour depuis `develop` :

```bash
web/deploy/deploy.sh root@vps125300.serveur-vps.net tracker_front
```

Le site tourne dans son conteneur (`/opt/enkiba`), sans port ouvert. Le HTTPS passe par le Caddy du projet tracker,
qui doit garder le bloc `web/deploy/public-caddy-block.txt` : le remettre si un déploiement de tracker l'efface.

## Branches
`main` = production · `develop` = intégration · `feature/*`, `hotfix/*`
