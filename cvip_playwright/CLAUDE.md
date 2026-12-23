# cvip_playwright/CLAUDE.md

Règles générales : [../CLAUDE.md](../CLAUDE.md). Ici : les tests E2E de l'**interface** et le contrôle d'**accessibilité**.

## Principe

Playwright pilote le frontend (`BASE_URL`, `http://localhost:5173` par défaut ; `http://localhost:8080` pour la pile Docker/nginx). Deux projets : `desktop-chrome` et `mobile-safari` (iPhone 14, WebKit). `npm run typecheck -w cvip_playwright` vérifie les types et `npm run lint -w cvip_playwright` lance ESLint (règles de commentaires, pas de `networkidle` ni de `waitForTimeout`).

```sh
docker compose up -d --build --wait                                   # pile complète
npm run install:browsers -w cvip_playwright                           # une fois (Chromium + WebKit)
BASE_URL=http://localhost:8080 npm run e2e -w cvip_playwright
```

Sans télécharger Chromium : `PW_CHANNEL=chrome` utilise le Chrome installé (projet `desktop-chrome` seulement : `-- --project=desktop-chrome`). Rapports : `report/html` (`npm run report`) et `report/junit.xml`.

## Accessibilité (RGAA / WCAG 2.1 AA)

- **Importer `test` et `expect` depuis `tests/support/fixtures.ts`**, jamais depuis `@playwright/test` : la fixture `accessibility` est automatique et lance axe-core (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) sur la page ouverte à la fin de **chaque** test. Aucune page n'y échappe.
- Pour un état intermédiaire (modale ouverte, message d'erreur affiché, formulaire invalide), appeler `expectNoA11yViolations(page)` à ce moment.
- axe-core ne détecte qu'une partie des critères du RGAA. À contrôler à la main avant toute page destinée aux clients (cahier des charges, §5) : navigation au clavier complète et ordre de tabulation, focus visible, contrastes réels, zoom 200 % et reflow à 320 px, lecteur d'écran (NVDA ou VoiceOver), titres et repères cohérents, formulaires (étiquettes, erreurs annoncées).
- Locators par rôle et nom accessible (`getByRole`, `getByLabel`) : un locator qui échoue signale souvent un problème d'accessibilité.

## Écrire un test

- `tests/<page>.spec.ts`, tests indépendants et parallèles. Les erreurs réseau se simulent avec `page.route(...)`.
- **API simulée** : les tests d'écran ne se connectent pas pour de vrai. `tests/support/api.ts` répond aux appels `/api/*` d'après une table `"MÉTHODE /chemin"` (`mockApi`) et `openAs(page, utilisateur, routes, chemin)` ouvre une page déjà connectée ; les appels reçus sont renvoyés pour vérifier ce que l'interface a envoyé. Une route non déclarée répond 404 en la nommant. Les données fictives sont dans `tests/support/data.ts` (`user(rôle)` porte les capacités du rôle, calculées par la table des droits du backend importée telle quelle, `cvip_backend/src/services/permissions.ts` ; `account()` est gérable par défaut). Seuls `proxy.spec.ts`, `public-share.spec.ts` et un test de `consultants.spec.ts` (filtre serveur des consultants désactivés) parlent au vrai backend ; pour `public-share.spec.ts` : son état « lien indisponible » n'a besoin de rien, mais les pages du mot de passe et du CV exigent un vrai lien. Il est créé par `tests/support/share.ts` avec l'administrateur de la pile (`E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, créés par `seed:admin` comme en CI) ; sans eux, ces tests sont sautés. L'administrateur se connecte **une seule fois par exécution** (`tests/support/global-setup.ts`, jeton transmis aux workers par `E2E_ADMIN_TOKEN`) : l'API compte chaque essai avant de vérifier le mot de passe, donc une connexion par worker, en même temps, verrouillerait le compte pour l'adresse. axe contrôle donc la page du mot de passe, l'erreur de mot de passe et le CV partagé.
- **WebKit et pile en HTTP** : le serveur demande aux navigateurs de passer en HTTPS (`upgrade-insecure-requests`) ; WebKit envoie alors les formulaires des pages publiques vers `https://localhost`, que la pile de test ne sert pas. Les quatre tests qui en envoient un (mot de passe erroné, bon mot de passe, impression, demande d’accès) sont donc sautés sur `mobile-safari` et jouent sur `desktop-chrome`. Le test du lien d'évitement au clavier est réservé au profil bureau.
- **Limites par adresse** : 20 connexions et 60 pages publiques par 15 minutes. Une pile jetable relancée en boucle les atteint (429) : redémarrer le backend remet les compteurs à zéro.
- Les tests tournent sur la pile **nginx** (`BASE_URL=http://localhost:8080`), pas sur Vite : le serveur de développement injecte la pastille des outils Vue, que axe signale.
- Pas de données réelles de consultant (dépôt public).
- Toute nouvelle page ou nouvel état d'écran : un test qui l'ouvre (donc contrôlé par axe) et vérifie son contenu.
