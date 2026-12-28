# Déploiement

CViP tourne sur le VPS XPEHO, dans `~/images/cvip`, à partir des images publiées sur GHCR : rien n'est construit sur le serveur. L'installation du serveur est décrite dans la documentation interne.

**Ne saisir que des données fictives** : aucune sauvegarde n'est en place.

## Publier une version

Sur GitHub, _Releases > Draft a new release_ : créer le tag `v0.1.0` sur `main` et décrire le contenu. `cd.yml` relance la CI puis publie les deux images sous le tag `0.1.0`, sans le `v`. Un numéro ne se réutilise jamais : une correction devient `v0.1.1`.

Chaque push sur `main` publie aussi un tag `sha-…` (7 premiers caractères du commit), pour essayer un commit sans version. Aucune publication ne change le serveur, qui reste sur la version écrite dans son `.env`.

## Mettre à jour le serveur

Dans `~/images/cvip`, changer `CVIP_TAG` dans `.env` (par exemple `0.1.1`), puis :

```sh
sudo docker --config "$HOME/images/cvip/.docker" compose pull
sudo docker compose up -d --wait
```

Les images sont privées et `--config` désigne la connexion à GHCR propre à CViP. Ne pas lancer `docker login` sans cette option : il remplacerait celle des autres applications du serveur.

Les migrations de la base sont jouées au démarrage du backend et les données sont conservées. Ne jamais lancer `docker compose down -v`, qui efface la base.

Le certificat HTTPS est renouvelé automatiquement par le serveur.
