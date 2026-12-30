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

## Branches
`main` = production · `develop` = intégration · `feature/*`, `hotfix/*`
