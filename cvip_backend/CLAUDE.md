# cvip_backend/CLAUDE.md

Règles générales : [../CLAUDE.md](../CLAUDE.md). Ici : ce qui est propre au backend.

## Stack

TypeScript strict, Node 26 (ESM), Express 5, **TypeORM** (entités à décorateurs, `synchronize: false`), `helmet`, node-pg-migrate. Tests d'intégration : `node:test` + **Testcontainers** (un Postgres éphémère par fichier de test, migrations rejouées, requêtes `fetch` sur l'app) ; pas de mock de la base.

**Exécution : `tsc` compile vers `dist/`, Node exécute `dist/`**. Les décorateurs TypeORM exigent cette compilation : Node ne sait pas exécuter des `.ts` avec décorateurs. Conséquences :

- `dev` lance `tsc --watch` et `node --watch dist/server.js` en parallèle (`predev` fait un premier build).
- `test` et `test:coverage` compilent d'abord (`pretest` / `npm run build`), puis exécutent `dist/**/*.test.js`. Les tests sont à côté du code (`foo.ts` + `foo.test.ts`).
- Importer avec l'extension `.ts` (`from './errors.ts'`) ; `tsc` la réécrit en `.js`. Imports de types avec `import type` (`verbatimModuleSyntax`).
- `build` supprime `dist/` avec Node (`fs.rmSync`) et non `rm -rf`, pour fonctionner sous Windows (`cmd.exe`). Même règle pour tout nouveau script npm : pas de `rm`, `mkdir -p`, `VAR=x cmd` ni guillemets simples (utiliser `cross-env` et des guillemets doubles échappés).

## Architecture en couches (`src/`)

`routes → controllers → services → repositories → entities`. Chaque couche n'appelle que celle du dessous.

| Dossier         | Rôle                                                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `routes/`       | Fabriques `create*Router(service)` d'un domaine (`<domaine>.routes.ts`) : reçoivent leur service et le relient aux contrôleurs.               |
| `controllers/`  | Gestionnaires `handle*` : lisent la requête via les mappers, appellent le service, répondent ; n'attrapent pas les erreurs métier.            |
| `services/`     | Règles métier, **sans HTTP ni TypeORM** : le dépôt est injecté, ce qui permet les tests unitaires avec un faux dépôt.                         |
| `repositories/` | Accès aux données. Seule couche qui parle à TypeORM.                                                                                          |
| `entities/`     | Entités TypeORM, miroirs manuels des migrations SQL (propriétés camelCase, colonnes snake_case).                                              |
| `mappers/`      | `http.mapper.ts` et un mapper par domaine : requête ↔ valeurs typées, entités → JSON snake_case. Aucune règle métier.                         |
| `middleware/`   | Garde de session, mot de passe provisoire, capacité d'une route ; `domain-errors.ts` (erreurs métier → codes d'API) ; gestionnaire d'erreurs. |
| `utils/`        | `api-error` (codes), `validation`, `naming`, `pg-error`. `config/env.ts` : variables d'environnement.                                         |
| `db/`           | `data-source.ts` (connexion TypeORM, `withTransaction`).                                                                                      |

- `composition.ts` : `createServices(dataSource)` construit tous les services (`AppServices`) et branche le moteur de rendu (chargé à la première utilisation). `server.ts`, le script `seed-admin` et les tests d'intégration l'appellent, puis passent les services à `createApp(services)` ; aucune route ne construit de service ni n'importe la base.
- **Sécurisé par défaut** : `app.ts` monte d'abord les routes publiques (`/health`, `/p`, `/auth/login`, `/api-docs`), puis le garde de session, puis tout le reste, route inconnue comprise (401 sans session). Une nouvelle route est donc protégée sans rien déclarer ; avec un mot de passe provisoire, seules `/auth/me`, `/auth/me/password` et `/auth/logout` répondent.
- **Droits** : une seule table, `services/permissions.ts` (capacité → rôles). Les **services** vérifient les droits (`assertCan`, `can`, `mayManageAccount`) ; seuls les référentiels génériques, dont les services ne connaissent pas l'utilisateur, les vérifient par route (`requireCapability`). `/auth/me` renvoie les capacités de l'utilisateur, que le frontend utilise pour afficher ou masquer ses écrans, et la spec OpenAPI les lit dans la même table.
- `trust proxy` vaut 1 : l'adresse cliente est celle que le proxy (nginx, Vite) ajoute à `X-Forwarded-For`, et c'est elle que comptent les limites de connexion et de pages publiques. Le port du backend ne doit être joignable que par ce proxy.
- **Écritures sur les versions** : le service passe au dépôt un garde (`VersionGuard`, `ConsultantGuard`) que le dépôt rejoue **sous verrou**, dans la transaction de l'écriture, sur la version (`FOR UPDATE`) et sur le consultant (`FOR SHARE`, `lockConsultant`). Le garde est obligatoire sur `create`, `update`, `remove` et `createShare`. La désactivation d'un compte (`updateAccount`) écrit la fiche du consultant d'abord, puis révoque ses partages, dans une seule transaction : une écriture lancée pendant la désactivation attend, relit le consultant désactivé et est refusée (`CONSULTANT_INACTIVE`). Un consultant désactivé garde ses versions lisibles, mais elles ne se créent, ne se modifient, ne se dupliquent ni ne se partagent plus ; `GET` et `PATCH /versions/:id` et `GET /consultants/:id/cv` renvoient `consultant_active` (faux une fois désactivé), d’après lequel le frontend masque ces écritures ; `GET /consultants` ne le liste que pour les RH et administrateurs (`include_inactive`).
- **Écarts d'une version** : un écart est ce que le CV maître a changé depuis la dernière comparaison et que la version n'a ni repris ni gardé. `cv_version.source_content` garde le CV maître tel qu'il a été comparé : `services/version-diff.ts` (fonctions pures) confronte cette source, le CV maître courant et la version. Un texte réécrit, un masquage ou un ordre propres à la version ne sont donc pas des écarts, ni un simple réordonnancement du CV maître. `GET /versions/:id/diff` donne à chaque écart un `id`, empreinte de ce que le maître a changé : un nouveau changement au même endroit en donne un autre. `POST /versions/:id/resync` (`take`) renvoie le contenu une fois ces écarts repris et **n'écrit rien** ; on enregistre par `PATCH /versions/:id`, avec dans `settled_gaps` les écarts tranchés, repris ou gardés, que `settleGaps` (`version-resync.ts`) reporte dans la source. Une expérience dont le maître a corrigé la société ou la date de début est un seul écart « modified » (`alignedItems` la rapproche : même type, et même début ou même société sur des périodes qui se recoupent) : texte réécrit, place et masquage restent. Il en va de même d'une compétence renommée ou fusionnée dans le référentiel, reconnue à ses `referentialIds` : gardés dans les contenus stockés, rattachés par le service à chaque enregistrement et jamais renvoyés par l'API ; une compétence ancienne sans identifiant se rapproche par son nom. Un élément absent de la version, refusé ou retiré, est reproposé en entier (« added ») dès que le maître le modifie. Une compétence recatégorisée rejoint sa catégorie sans la déplacer. Un `id` périmé est refusé à la reprise (`VERSION_GAP_CHANGED`) et ignoré à l'enregistrement. Rubriques, natures et champs viennent des constantes `DIFF_SECTION_IDS`, `DIFF_KINDS` et `DIFF_FIELDS`, reprises par l'OpenAPI et reflétées dans `api/cv/cv.api.ts` du frontend.
- **Client d'une version** (`client_id`, facultatif) : seul un client **changé** est contrôlé, sous verrou (`requireActiveClient`, refus `VERSION_INVALID_REFERENCE` s'il est inconnu ou archivé) ; il est figé avec la version envoyée. Il ne figure jamais sur les pages publiques.
- **Clients** (`/clients`, capacité `manageClients` : commerciaux et administrateurs ; le service vérifie, pas la route). Un client ne se supprime pas : `POST /clients/:id/archive` et `/restore` posent ou lèvent `archived_at` (sans effet si déjà dans l'état demandé). Comme les versions, les écritures sur la fiche et sur ses contacts passent au dépôt un garde (`ClientGuard`) rejoué **sous verrou** sur la ligne du client (`FOR UPDATE` pour la fiche, `FOR SHARE` pour les contacts) : une écriture lancée pendant un archivage attend, relit le client archivé et est refusée (`CLIENT_ARCHIVED`). Raison sociale (à la casse près) et SIRET sont uniques, archivés compris : on restaure plutôt que de recréer. Le secteur vient du référentiel des secteurs (actif et non fusionné) et le responsable est un compte actif qui gère les clients (`CLIENT_INVALID_REFERENCE`) : le garde reçoit la ligne verrouillée et un `ReferenceLookup` qui relit ces deux lignes sous `FOR SHARE` dans la même transaction, donc une désactivation en cours attend puis est vue ; seule une valeur **changée** est contrôlée, pour qu'une fiche dont le secteur a été désactivé reste modifiable. `GET /clients` répond une page `{ items, total }` (`limit` 50 par défaut et 200 au plus, `offset`) ; la fusion de deux secteurs reporte aussi leurs clients. Les contacts sont des données personnelles supprimées avec leur client (`ON DELETE CASCADE`).
- **Projets et missions** (`/projects`, `/missions`, capacité `manageProjects`) : client > projet > mission, une mission étant la participation **d'un** consultant à un projet. Le commercial fixe consultant, rôle, taux d'occupation et dates ; le consultant ne modifie que sa contribution (`PATCH /missions/:id/contribution` : contexte d'équipe, réalisations, compétences) et ne voit que ses missions (`MISSION_NOT_FOUND` pour celle d'un autre). Les écritures du commercial sur une mission renvoient la fiche du projet entière. L'état (`upcoming`, `ongoing`, `ended`) n'est pas stocké : il est calculé en SQL d'après les dates. Le client d'un projet et le consultant d'une mission ne changent jamais ; un projet qui a des missions ne se supprime pas (`PROJECT_NOT_EMPTY`), et un client archivé ou un consultant désactivé, relu sous verrou, est refusé à la création (`*_INVALID_REFERENCE`). Les compétences se saisissent par nom, résolu dans le référentiel comme sur le CV (`skill-links.ts` pour les deux tables de liaison).
- **Règle de citation** : `client.citation_rule` dit si les CV peuvent nommer le client ; `services/cv-citation.ts` est le seul endroit qui en déduit le nom ou le libellé affichable.
- Essais de mot de passe (connexion et liens clients) : comptés **par couple (adresse cliente, compte ou destinataire)** dans `login_attempt` et `share_attempt`, pour que personne ne puisse bloquer un compte ou un lien pour tout le monde. `repositories/attempts.ts` : un seul `UPDATE` compte l'essai et pose le blocage (5 échecs en 15 min, blocage de 15 min, `services/attempts.ts`) ; seule l'empreinte SHA-256 de l'adresse est stockée, et une ligne sans essai depuis un jour est effacée. La réponse d'un compte verrouillé est celle d'un compte inconnu ; une réinitialisation du mot de passe lève tous les verrous du compte.
- `app.ts` exporte `createApp(services)` (sans effet de bord, ne lit ni la base ni l'environnement : des faux services suffisent pour lister ou tester des routes, voir `routes/documented-routes.test.ts`) ; `server.ts` joue les migrations (**échec = arrêt du processus**), initialise TypeORM puis écoute. `migrations/` est hors de `src/`.
- Le contrat JSON reste en **snake_case** (`merged_into_id`, `include_merged`, `target_id`) ; les entités sont en camelCase, la conversion est faite par `toResponse` / `getBody`.
- **Pas de SQL brut hors des repositories**, et seulement dans ces exceptions documentées : l'autocomplétion (jointure sur l'élément canonique), le report de références `cv_*`, `client`, `project_skill` et `mission_skill` lors des fusions, la résolution d'une compétence par nom et la permutation des rangs d'un niveau (`unnest`). Seule requête hors des repositories : la sonde de `/health` (`SELECT 1`, dans `composition.ts`). Tout le reste passe par le dépôt TypeORM / QueryBuilder.
- Les quatre référentiels (compétences, niveaux, certifications, secteurs) partagent un dépôt, un service, un contrôleur et un routeur génériques (`referential.*`) ; chaque domaine n'ajoute que sa spécification (colonnes, tri) et ses particularités.
- **Commentaires** : voir « Commentaires (TSDoc) » dans [../CLAUDE.md](../CLAUDE.md). `file-headers.test.ts` vérifie l'en-tête de chaque fichier et un `/** */` sur chaque export ; ESLint (`eslint-plugin-jsdoc`) impose la ligne sur chaque fonction, interface et classe.

## Erreurs de l'API

Toute erreur renvoie `{ code, message, details? }`. `code` est stable et c'est lui que le frontend utilise ; `message` est en français et n'est pas un contrat.

- Codes globaux : `VALIDATION_ERROR` (400), `BAD_REQUEST` (400), `PAYLOAD_TOO_LARGE` (413), `NOT_FOUND` (route inconnue, 404), `REFERENCED_OR_MISSING` (409), `INTERNAL_ERROR` (500).
- Codes par domaine, `<DOMAINE>_<NATURE>` (type `ErrorCode` dans `utils/api-error.ts`) : `*_NOT_FOUND` (404), `*_DUPLICATE`, `*_MERGED`, `*_ALREADY_MERGED`, `*_TARGET_MERGED`, `*_TARGET_INACTIVE` (409), `SKILL_DISABLED` (409), `VERSION_LOCKED` (409, version envoyée ou archivée), `VERSION_GAP_CHANGED` (409, écart qui n'existe plus), `VERSION_NOT_ARCHIVED` (409, suppression d'une version non archivée), `VERSION_INVALID_REFERENCE` (400), `CONSULTANT_INACTIVE` (409, version d'un consultant désactivé). Domaines : `SKILL`, `SKILL_LEVEL`, `SECTOR`, `CERTIFICATION`. Clients : `CLIENT_NOT_FOUND`, `CLIENT_CONTACT_NOT_FOUND`, `CLIENT_DUPLICATE`, `CLIENT_ARCHIVED`, `CLIENT_INVALID_REFERENCE` (400). Projets et missions : `PROJECT_NOT_FOUND`, `PROJECT_DUPLICATE`, `PROJECT_NOT_EMPTY`, `PROJECT_INVALID_REFERENCE` (400), `MISSION_NOT_FOUND`, `MISSION_DUPLICATE`, `MISSION_INVALID_REFERENCE` (400). Leurs cas sont décrits plus haut.
- Les **services** lèvent une classe d'erreur par cas (`ReferentialNotFoundError`, `SkillDisabledError`… dans `services/*.errors.ts`, indépendantes de HTTP). Un seul endroit les traduit en codes d'API, `handleError` : `middleware/domain-errors.ts` pour les comptes, CV, versions, partages, clients, projets et missions (table classe → code → message), et `withReferentialErrors` pour les référentiels, qui ajoute le préfixe `<DOMAINE>_` puis relance. Les contrôleurs n'attrapent donc rien : un oubli ne peut pas produire un 500. Les **mappers** lèvent `ApiError` / `validationError` (400). Les erreurs PostgreSQL attendues (`23503`, `23514`, `22P02`) sont traduites, le reste est journalisé et renvoie `INTERNAL_ERROR` sans détail.
- Une violation d'unicité (`23505`) est traduite en `*_DUPLICATE` par le dépôt (`translateUniqueViolation`).
- Ajouter un code : l'ajouter au type `ErrorCode`, documenter la route dans `config/openapi.ts`, ajouter un test.
- `/health` (servi en `/api/health` derrière le proxy) garde son propre format (`{ status: 'ok'|'degraded', db: 'connected'|'unavailable' }`), ce n'est pas une erreur d'API. Il n'expose jamais le message d'erreur de la base (endpoint public) : la cause est écrite dans les logs.

## Documentation OpenAPI

`GET /api-docs` (Swagger UI) et `GET /api-docs.json`. En production, nginx retirant `/api`, elles sont joignables en `/api/api-docs` ; en dev, directement sur `localhost:3000/api-docs`. La spec est **générée** dans `config/openapi.ts` : les référentiels à partir de leur description (leurs routeurs sont génériques), les autres domaines opération par opération avec leur accès (`withAccess`), dont les 401 et 403 viennent de la table `services/permissions.ts`. Toute route ajoutée ou modifiée doit y figurer : `routes/documented-routes.test.ts` parcourt l'application montée et échoue sur une route absente de la spec. Pas de `swagger-jsdoc` ni de blocs `@openapi` : ils dupliqueraient quatre fois les mêmes blocs.

## Commandes

```sh
npm run dev -w cvip_backend            # tsc --watch + node --watch
npm run build -w cvip_backend          # dist/
npm run lint -w cvip_backend
npm run typecheck -w cvip_backend
npm test -w cvip_backend               # requiert Docker (Postgres jetable par Testcontainers)
npm run test:coverage -w cvip_backend  # c8 : coverage/lcov.info
npm run migrate:create -w cvip_backend -- nom-de-la-migration
npm run seed:admin -w cvip_backend -- admin@exemple.fr   # premier administrateur, mot de passe dans SEED_ADMIN_PASSWORD (voir le README)
```

## Pièges

- `dev` et `start` chargent `../.env` avec `--env-file-if-exists` ; sans `DATABASE_URL`, `config/env.ts` lève une erreur au démarrage. Les tests n'ont pas besoin de `.env`.
- Si le port 5432 est déjà pris sur la machine, changer `POSTGRES_PORT` et le port de `DATABASE_URL` dans `.env` (pour `dev` seulement : les conteneurs de test prennent un port libre).
- Pas de CORS : le frontend appelle `/api` en même origine ; le proxy (Vite en dev, nginx en prod) **retire le préfixe `/api`** : les routes du backend n’en ont pas (`/health`, `/skills`…).
- La couverture est mesurée par `c8` sur `dist/` avec les source maps : les chemins du `lcov.info` sont ceux des `.ts` (`src/…`). Les motifs d'exclusion de `.c8rc.json` doivent être indépendants du dossier (`**/server.ts`), car c8 les applique au chemin compilé.
- Données de test : jamais de vraies personnes (voir le CLAUDE.md racine, dépôt public).
- Une migration mergée ne se modifie pas : on en ajoute une. Les entités sont à mettre à jour à la main avec elle.

## Écrire un test d'intégration

Utiliser `src/test-utils/integration.ts` (le fichier de test démarre sa propre base, donc pas de nettoyage) :

- `before` : `startTestDatabase()` (Postgres 18 jetable, migrations rejouées, pose `DATABASE_URL`, fournit `database.pool` pour les fixtures SQL), puis `startTestServer()` : il initialise TypeORM et démarre l'app. Les imports de `composition` et de `db/data-source` sont **dynamiques** dans le helper : `config/env.ts` lit `DATABASE_URL` à l'import, un `import` statique en haut du fichier échouerait.
- `server.api` : `get`, `post`, `patch`, `put`, `delete`, `postRaw`, `as(jeton)` ; renvoie `{ status, body }`. Chaque requête porte une adresse cliente distincte (`X-Forwarded-For`) : les limites par adresse ne se mélangent pas d'un test à l'autre.
- Comptes de test : `createAccount(database, email, roles, consultantId?)`, `insertConsultant(database, email)` et `signIn(api, email)` (mot de passe `TEST_PASSWORD`), jamais d'`INSERT INTO app_user` recopié dans un test.
- Pages publiques et partages : `visit(server, path)` (page publique depuis sa propre adresse cliente), `shareVersion(client, consultantId, tag)` (crée une version et la partage) et `assertUnavailable(server, path)` (la page « n'est plus disponible »).
- `after` : `server.close()` (ferme aussi TypeORM) puis `database.stop()`.
- Rejouer une migration : `migrateBefore(url, '<nom de la migration>')` annule celle-ci et toutes les suivantes, puis `migrate(url, 'up')` les rejoue. Jamais un nombre de pas (`migrate(url, 'down', N)`) : il casse à chaque nouvelle migration.
- Chaque fichier a sa base ; les fichiers tournent en parallèle, donc ne pas supposer d'état partagé.
- Tests unitaires de services, mappers et contrôleurs : faux dépôt injecté et faux `req`/`res` (`src/test-utils/http.ts`), sans Docker.
