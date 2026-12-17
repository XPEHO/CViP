# cvip_frontend/CLAUDE.md

Règles générales : [../CLAUDE.md](../CLAUDE.md). Ici : ce qui est propre au frontend.

## Stack

Node 26, Vue 3 en TypeScript strict (`<script setup lang="ts">`, `defineProps<{ … }>()`), Vite, Vue Router, Pinia, **SCSS** (`sass`), Vitest + `@vue/test-utils` + jsdom. Lint : oxlint puis ESLint (`eslint.config.ts`, `@vue/eslint-config-typescript`, `eslint-plugin-vue` `flat/recommended` + règles strictes, `@vitest/eslint-plugin`) ; Prettier est à la racine. Types vérifiés par `vue-tsc` (`npm run typecheck`, inclus dans `build`). Les `tsconfig` sont séparés (`app`, `node`, `vitest`), alias `@` = `src/`.

## Structure (`src/`)

| Dossier          | Rôle                                                                                                                                                                                                                                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/core/`      | `http-client.ts` (`request<T>()`, seul point d'appel à `fetch`, préfixe `/api`) et `api-error.ts` (`ApiError`).                                                                                                                                                                                                                  |
| `api/<domaine>/` | Un module par domaine (`auth/auth.api.ts`, `cv/cv.api.ts`) : fonctions typées qui appellent `request`.                                                                                                                                                                                                                           |
| `router/`        | `index.ts` et `route-name.ts` (enum `RouteName` : on ne référence jamais une route par une chaîne).                                                                                                                                                                                                                              |
| `views/`         | Une vue par route (`<Nom>View.vue`) : assemble des composants, charge ses données via un composable.                                                                                                                                                                                                                             |
| `components/`    | Composants réutilisables, sans appel API direct (données et événements par props/emits). Ex. `SharePanel.vue`.                                                                                                                                                                                                                   |
| `composables/`   | Logique réactive partagée (`useXxx`), à créer quand deux vues en ont besoin. `useActionStatus` : message de statut et enveloppe `attempt` de toute action (erreur ou succès, `<output>`). `useClientOptions` : secteurs et responsables d'un formulaire client, chargés une seule fois et seulement quand le formulaire s'ouvre. |
| `stores/`        | Stores Pinia en « setup stores » (`defineStore('nom', () => { … })`), un fichier par store (`session.ts`).                                                                                                                                                                                                                       |
| `services/`      | Logique métier pure côté client (validation de formulaire, calculs), sans Vue ni appel réseau (`list`, `cv-freshness`…).                                                                                                                                                                                                         |
| `utils/`         | Utilitaires purs. `utils/errors/error-message.ts` : `errorMessage(error)` donne le texte à afficher d'après le `code`.                                                                                                                                                                                                           |
| `assets/`        | `main.scss` : variables de thème (`:root`), réinitialisation, focus visible.                                                                                                                                                                                                                                                     |

Les tests sont à côté du code (`foo.ts` + `foo.spec.ts`). Enchaînement attendu : `api/` (appel) → vue ou composable → `errorMessage` pour afficher l'erreur.

- **Droits** : le serveur renvoie les capacités de l'utilisateur (`SessionUser.capabilities`, `GET /auth/me`) ; le frontend ne réécrit jamais la liste des rôles autorisés. Écrans et navigation (`meta.access` des routes, `canOpen`) et actions (`session.can('writeVersions')`, `account.manageable`) s'y réfèrent. Le serveur reste seul juge.
- **Session** : le jeton est dans un cookie `HttpOnly` et `SameSite=Strict` posé par le serveur ; le frontend ne le lit ni ne le stocke jamais (ni `sessionStorage` ni `localStorage`). `restore()` demande `/auth/me` une fois par chargement de page et ne conclut « non connecté » que sur un 401. `session.logout()` ferme les sessions côté serveur (`POST /auth/logout`, qui efface le cookie), puis oublie l'utilisateur même si le serveur est injoignable.
- **Erreurs d'API** : toute réponse d'erreur du backend est `{ code, message, details? }` et devient une `ApiError(code, status, message, details)`. Le frontend **se base sur `code`, jamais sur le texte du message**. `ApiErrorCode` est le miroir du type `ErrorCode` du backend : le mettre à jour avec lui. `NETWORK_ERROR` (statut 0) est produit par le client quand le serveur ne répond pas.
- **Styles : SCSS uniquement**, jamais de CSS (`<style scoped lang="scss">`, fichiers `.scss`). Couleurs et espacements via les variables `:root`, tailles en `rem`.
- **Accessibilité** : lien d'évitement, repères (`header`, `main`), `<output>` pour les messages d'état (rôle `status` implicite, règle Sonar S6819), focus visible. Les écrans doivent respecter RGAA / WCAG 2.1 AA (contrôle axe automatique en fin de chaque test Playwright, voir [cvip_playwright/CLAUDE.md](../cvip_playwright/CLAUDE.md)).
- **Commentaires** : voir « Commentaires (TSDoc) » dans [../CLAUDE.md](../CLAUDE.md). `file-headers.spec.ts` vérifie l'en-tête de chaque fichier ; ESLint (`eslint-plugin-jsdoc`) impose la ligne sur chaque fonction, interface et classe.

## Commandes

```sh
npm run dev -w cvip_frontend           # 5173, /api/* proxifié vers le backend
npm run build -w cvip_frontend         # vue-tsc puis vite build
npm test -w cvip_frontend
npm run lint -w cvip_frontend          # oxlint + ESLint, sans modifier les fichiers
npm run lint:fix -w cvip_frontend      # idem avec --fix
```

## Pièges

- Les tests passent par `cross-env NODE_OPTIONS=--no-experimental-webstorage` : sur Node 26, le `localStorage` natif masque celui de jsdom. Ne pas lancer `vitest` directement.
- `/api-docs` (Swagger du backend) : l'ouvrir directement sur `http://localhost:3000/api-docs`.
- **Fenêtres modales** : `<dialog>` natif ouvert par `showModal()` (Échap, fond inerte). Le focus est rendu explicitement au bouton d'origine à la fermeture : WebKit ne donne pas le focus à un bouton cliqué. jsdom n'a pas de modale : `test-setup.ts` bascule seulement l'attribut `open`, sans événement `close`.
- **Aperçu d'un CV** : `CvPreview` est le cadre intégré à la page (éditeur de version) ; `CvPreviewButton` charge un rendu et l'ouvre en plein écran en un clic : le contenu en cours de saisie sur « Mon CV » (`POST …/cv/preview`, qui n'écrit rien), le rendu enregistré sur une version et pour « Voir le CV maître ». Les deux isolent le HTML du serveur dans un `iframe` `sandbox` sans script.
- **Écarts avec le CV maître** (`VersionView`) : une version périmée (`outdated`) charge `GET /versions/:id/diff` à la première demande seulement : les écarts sont masqués par défaut (bouton « Afficher les écarts » du bandeau, avec « Reporter dans cette version »). Les écarts se dessinent dans les champs mêmes de la version (cadre `.gap-box` par nature : vert ajouté, marron modifié, rouge supprimé) ; ceux des rubriques que l'éditeur ne modifie pas passent par `SectionOrder` sous la ligne de leur rubrique. `diffText` (`services/version-diff.ts`) compare mot à mot, ligne à ligne si le texte a des retours à la ligne, et donne les deux valeurs entières quand le texte est presque réécrit. Une nature d'écart se lit toujours par un mot et un signe, jamais par la seule couleur. Un écart n'apparaît que si sa rubrique figure dans `layout.order` de la version.
- Le rendu des CV partagés (pages publiques) devra être isolé de l'interface interne et respecter RGAA / WCAG 2.1 AA (cahier des charges, §5).
