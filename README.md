# CViP

Gestion des CV des consultants d'une ESN : chaque consultant tient son CV maître, les commerciaux en tirent des versions adaptées à un client et les partagent par un lien personnel protégé par mot de passe, sans envoyer de fichier. L'application sert aussi de référentiel des clients, de leurs projets et des missions : le commercial affecte les consultants aux projets, et chaque mission rejoint le CV du consultant dès son début, où il la décrit. Le périmètre et les règles métier sont dans le [cahier des charges](<doc/Cahier%20des%20charges%20–%20Application%20de%20gestion%20de%20CV%20(ESN).md>).

Monorepo (npm workspaces) :

| Dossier            | Stack                                                        |
| ------------------ | ------------------------------------------------------------ |
| `cvip_backend/`    | Node.js + Express 5, TypeScript, TypeORM, node-pg-migrate    |
| `cvip_frontend/`   | Vue 3 + Vite, TypeScript, Vue Router, Pinia, ESLint          |
| `cvip_cv_render/`  | Rendu HTML et PDF des CV, au gabarit de la charte XPEHO      |
| `cvip_cucumber/`   | Tests E2E de l'API (Cucumber, scénarios en français)         |
| `cvip_playwright/` | Tests E2E de l'interface (Playwright) et accessibilité (axe) |

PostgreSQL 18 est fourni par `docker-compose.yml`.

## Prérequis

- Node.js 26 (`nvm use` lit le `.nvmrc`)
- Docker + Docker Compose

## Démarrage

```sh
nvm use
cp .env.example .env   # puis ajuster si besoin
npm install
npm run db:up          # lance Postgres
npm run db:migrate     # applique les migrations
npm run dev            # backend (http://localhost:3000) + frontend (http://localhost:5173)
```

Le serveur Vite proxifie `/api/*` vers le backend : `http://localhost:5173/api/health` vérifie l'API et la connexion à la base (le proxy retire `/api` : le backend sert `/health`). La documentation (Swagger UI) est sur `http://localhost:3000/api-docs`.

### Stack conteneurisée

```sh
docker compose up -d --build   # Postgres + backend (http://localhost:3000) + frontend (http://localhost:8080)
```

Le frontend est servi par nginx, qui proxifie `/api/*` vers le backend (`BACKEND_URL`) en retirant le préfixe `/api`. Le port exposé se règle avec `FRONTEND_PORT`.

Les ports (base, backend, frontend) ne sont publiés que sur `127.0.0.1`. `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` et `JWT_SECRET` (au moins 32 caractères : `openssl rand -hex 32`) sont obligatoires (voir `.env.example`) : compose refuse de démarrer sans eux. Ne pas lancer `npm run dev:backend` en même temps (même port 3000) ; si le port 5432 est déjà pris sur la machine, changer `POSTGRES_PORT`.

### Premier compte

Toute route exige une session : le premier administrateur se crée avec le script suivant, avec le mot de passe que vous choisissez dans `SEED_ADMIN_PASSWORD` (12 caractères, trois types de caractères). Le script n'affiche jamais de mot de passe. En Docker : `docker compose exec -e SEED_ADMIN_PASSWORD backend node dist/scripts/seed-admin.js admin@exemple.fr`. Le script refuse de s'exécuter si un administrateur actif existe. Les autres comptes se créent dans l'application : les RH créent les comptes consultant, l'administrateur tous les autres et leurs rôles.

```sh
SEED_ADMIN_PASSWORD='<mot de passe>' npm run seed:admin -w cvip_backend -- admin@exemple.fr
```

## Déploiement

CViP tourne sur le VPS XPEHO à partir des images que `cd.yml` publie sur GHCR. Publier une version et mettre à jour le serveur : [doc/deploiement.md](doc/deploiement.md).

## Scripts

| Commande                     | Description                                                             |
| ---------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`                | Lance backend et frontend en parallèle                                  |
| `npm run dev:backend`        | Backend seul (rechargement auto)                                        |
| `npm run dev:frontend`       | Frontend seul                                                           |
| `npm run build`              | Build de production du frontend                                         |
| `npm run lint`               | Lint des workspaces                                                     |
| `npm run typecheck`          | Vérifie les types (`tsc` backend, `vue-tsc` frontend)                   |
| `npm run format`             | Formate le dépôt avec Prettier (`format:check` vérifie)                 |
| `npm run test:scripts`       | Tests des scripts du dépôt (`scripts/`)                                 |
| `npm test`                   | Tests des workspaces (le back-end requiert Docker)                      |
| `npm run e2e:api` / `e2e:ui` | E2E Cucumber (API) / Playwright + axe (interface), pile Docker démarrée |
| `npm run db:migrate`         | Applique les migrations en attente                                      |
| `npm run db:up` / `db:down`  | Démarre / arrête Postgres                                               |

## Base de données

Le schéma est versionné par [node-pg-migrate](https://salsita.github.io/node-pg-migrate/) dans `cvip_backend/migrations/` (fichiers SQL avec sections `-- Up Migration` / `-- Down Migration`).

```sh
npm run migrate:create -w cvip_backend -- nom-de-la-migration   # nouvelle migration
npm run db:migrate                                         # applique les migrations
npm run migrate:down -w cvip_backend                            # annule la dernière
```

## Contribuer

- Branches : `type/CVIP-nn` (ex. `feat/CVIP-21`). Types : `feat`, `fix`, `chore`, `docs`, `test`, `refactor`, `style`, `hotfix`, `release`.
- Commits et titre de PR : `type(CVIP-nn): sujet` (ex. `feat(CVIP-21): créer une version commerciale`). Sans ticket : scope `deps`, `repo`, `docs`, `ci` ou `docker` (ex. `chore(repo): ajouter Prettier`). Le squash merge reprend le titre de la PR.
- Les hooks Git (lefthook) sont installés par `npm install` : Prettier, ESLint, nom de branche et message de commit sont vérifiés avant chaque commit, et le nom de branche l'est aussi avant chaque push. Les mêmes contrôles tournent en CI.
- Formatage : `npm run format` avant de pousser.

## Sécurité

- **Secrets** : gitleaks analyse l'historique en CI (job `secrets`, binaire vérifié par somme de contrôle) et les fichiers indexés avant chaque commit (hook, ignoré si gitleaks n'est pas installé). Configuration : `.gitleaks.toml`.
- **Analyse statique** : CodeQL (`.github/workflows/codeql.yml`) sur chaque PR, chaque push sur `main` et chaque semaine, et Semgrep (job `semgrep`, image épinglée par digest, règles `p/typescript` et `p/nodejs`) sur les sources des cinq workspaces.
- **Chaîne d'approvisionnement** : toute action GitHub est épinglée par SHA de commit complet (le tag reste en commentaire) et les images Docker par digest ; Dependabot met les deux à jour. Les versions de gitleaks, d'actionlint et de Semgrep sont dans `env` de `ci.yml` (à relever à la main). Le job `workflows` (actionlint) vérifie les workflows.
- **Droits** : les workflows ont `contents: read` par défaut ; seuls la publication (`packages: write`) et CodeQL (`security-events: write`) élèvent leurs droits.
- **Conteneurs** : ports publiés sur `127.0.0.1` seulement, utilisateur non root, `no-new-privileges`, aucun secret dans l'image ni dans le dépôt (`.env` ignoré).
- **Signaler une faille** : voir [SECURITY.md](SECURITY.md).

### Réglages GitHub à activer (hors dépôt)

À faire une fois dans _Settings_ du dépôt (ils ne peuvent pas être versionnés) :

1. _Code security_ : activer **Secret scanning** et **Push protection**, **Dependabot alerts** et **Dependabot security updates**, **Private vulnerability reporting**. Ne pas activer le _default setup_ de CodeQL : le workflow `codeql.yml` le remplace.
2. _Actions > General_ : _Workflow permissions_ sur **Read repository contents** et décocher _Allow GitHub Actions to create and approve pull requests_, puis cocher **Require actions to be pinned to a full-length commit SHA**.
3. _Rules > Rulesets_ (ou _Branches_) sur `main` : exiger une pull request (squash seul, sans approbation requise tant que l'équipe tient en une personne : `CODEOWNERS` désigne les relecteurs à exiger quand elle grandit), la branche à jour avec `main`, et les contrôles `ci`, `conventions`, `Secrets (gitleaks)`, `Workflows (actionlint)`, `e2e (api)`, `e2e (ui)`, `docker (backend)`, `docker (frontend)`, `Static analysis (Semgrep)` et `CodeQL analysis (TypeScript)` (noms tels qu'une PR les rapporte, sans préfixe `ci /`) ; interdire le force-push et la suppression.
4. _General_ : autoriser uniquement le **squash merge** (le titre de la PR devient le message du commit) et supprimer les branches mergées.

## CI

`.github/workflows/ci.yml` s'exécute sur chaque pull request : lint, typecheck, format, tests avec seuils de couverture (Testcontainers), build, conventions (branche, titre, commits), secrets (gitleaks), workflows (actionlint), analyse Semgrep, construction des images Docker avec contrôle de leur contenu et tests E2E (le job `changes` saute les étapes lourdes d'une PR qui ne touche ni code ni configuration ; les contrôles exigés restent lancés et passent) (job `e2e` : Cucumber sur l'API, Playwright et axe-core sur l’interface, en un job bureau et un job mobile, sur la pile complète démarrée par Docker Compose ; le check `e2e (ui)` résume ces jobs ; les rapports sont publiés en artefacts). Le workflow `cd.yml` le rappelle à chaque push sur `main` avant de publier les images.
