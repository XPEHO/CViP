---
name: verify
description: "Vérifie un changement de CViP sur l'application réelle : pile Compose jetable, parcours à l'écran et par l'API."
---

Toujours sur une **pile jetable**, jamais sur la pile de développement ou de démonstration déjà lancée (port 8080). N'arrêter que ce qu'on a lancé.

## Démarrer

1. Écrire un fichier d'environnement **hors du dépôt** (valeurs inventées) avec `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` (ex. 5543), `PORT` (ex. 3210), `FRONTEND_PORT` (ex. 8210) et `JWT_SECRET` (long, aléatoire).
2. Depuis la racine :

```sh
docker compose -p cvip-verify --env-file <fichier> up -d --build --wait
MSYS_NO_PATHCONV=1 docker compose -p cvip-verify --env-file <fichier> exec -T -e SEED_ADMIN_PASSWORD="<mot de passe jetable>" backend node dist/scripts/seed-admin.js admin@exemple.fr
```

L'application répond sur `http://localhost:<FRONTEND_PORT>`, l'API sous `/api` à la même adresse. Sous Git Bash, donner les chemins à Compose en `C:/…`.

## Piloter

- La base est vide : créer par l'API (connecté en administrateur) des catégories (`POST /skill-categories`), des compétences (`POST /skills`) et des comptes (`POST /users`). Le mot de passe provisoire n'est donné qu'à la création ; le changer par `PATCH /auth/me/password` avant de se connecter à l'écran.
- Personnes inventées seulement (`@exemple.fr`).
- Une version de CV se crée depuis la fiche d'un consultant ; ses tuiles sont les cases « En haut du CV ». Renommer ou fusionner ensuite une catégorie fait apparaître « Le CV maître a changé ».
- Les compétences créées par un consultant arrivent dans « À vérifier » (Référentiels).
- Dans un script de la page, fermer un menu avant d'en ouvrir un autre : un `[role=menuitem]` resté ouvert serait cliqué à sa place.

## Arrêter

```sh
docker compose -p cvip-verify --env-file <fichier> down -v --rmi local
```
