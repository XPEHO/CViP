# cvip_cucumber/CLAUDE.md

Règles générales : [../CLAUDE.md](../CLAUDE.md). Ici : les tests E2E de l'**API** (boîte noire, par HTTP).

## Principe

Cucumber (`@cucumber/cucumber`) appelle le backend **directement** (`API_URL`, `http://localhost:3000` par défaut, donc sans préfixe `/api`). Le Gherkin est en **français** (`# language: fr`, `Fonctionnalité`, `Scénario`, `Soit`/`Quand`/`Alors`). Les étapes sont en TypeScript, exécuté nativement par Node 26 (pas de compilation) ; importer avec l'extension `.ts`. `npm run typecheck -w cvip_cucumber` vérifie les types et `npm run lint -w cvip_cucumber` lance ESLint (règles de commentaires incluses).

```sh
docker compose up -d --build --wait        # pile complète (voir le CLAUDE.md racine)
npm run e2e -w cvip_cucumber               # rapport : report/cucumber_report.html
npm run e2e:ci -w cvip_cucumber            # + JUnit (report/cucumber_junit.xml)
```

`API_URL` pointe ailleurs si le backend n'est pas sur le port 3000 (ex. `API_URL=http://localhost:3200`).

Toute route exige une session. Les scénarios se connectent en administrateur avec `E2E_ADMIN_EMAIL` et `E2E_ADMIN_PASSWORD` : créer ce compte avec `SEED_ADMIN_PASSWORD=<mot de passe définitif> docker compose exec -T -e SEED_ADMIN_PASSWORD backend node dist/scripts/seed-admin.js admin@exemple.fr` (mot de passe de 12 caractères, trois types de caractères) et passer ce même mot de passe en `E2E_ADMIN_PASSWORD`. Il n'est pas consommé : la suite se relance sur la même pile. La CI le fait dans l'étape « Seed the E2E administrator ».

## Écrire un scénario

- `features/<domaine>/*.feature` et `features/step_definitions/*.steps.ts` ; `features/support/` : `http.ts` (client), `world.ts` (contexte), `hooks.ts` (attente de `/health`).
- Étapes génériques dans `common.steps.ts` : requêtes (`j’envoie une requête POST sur "/skills" avec le corps :`), création en préparation (`l'élément "nom" est créé sur "/skills" avec le corps :`), vérifications (statut, `l’erreur "CODE" avec le statut N`, champs, listes). Ajouter une étape propre à un domaine dans son propre fichier `*.steps.ts`.
- Connexion : `Soit je suis connecté en tant qu’administrateur` (en `Contexte:` des référentiels), `Soit je suis connecté en tant que "RH"` (consultant, commercial, manager, RH ou administrateur ; le compte est créé pour le scénario) et `Soit je ne suis pas connecté`. `features/support/session.ts` porte la logique.
- Marqueurs remplacés dans les chemins, corps et valeurs attendues : `{tag}` (suffixe unique du scénario), `{siret}` (SIRET unique de 14 chiffres, un SIRET n'appartenant qu'à un client), `{inDays:20}` (date ISO dans 20 jours), `{id:nom}` (identifiant d'un élément créé), `{item:nom.chemin}` (champ d'un élément créé ou mémorisé, ex. `{item:partage.recipients.0.id}`), `{rank}` / `{rank+1}` (rangs élevés pour les niveaux). `je mémorise la réponse sous le nom "x"` range la dernière réponse.
- Pages publiques des liens (`/p/<jeton>`, HTML, cookie d'appareil) : `public-share.steps.ts` (`le destinataire 1 de "partage" saisit son mot de passe`, `la page répond avec le statut`…). Chaque scénario joue un client distinct (`X-Forwarded-For` aléatoire) : l'API compte les connexions et les pages publiques par adresse cliente.
- **Pas de nettoyage** : les référentiels n'ont pas de suppression. Chaque scénario isole ses données avec `{tag}` et ne suppose rien de l'état de la base ; la base est éphémère en CI.
- Vérifier le **code d'erreur** (`SKILL_DUPLICATE`…), pas le texte du message.
- Données : jamais de vraies personnes (dépôt public).
