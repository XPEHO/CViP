# cvip_cv_render/CLAUDE.md

Règles générales : [../CLAUDE.md](../CLAUDE.md). Ici : ce qui est propre au moteur de rendu des CV.

## Rôle

Transforme un CV CViP (`CvDocument` : contenu du CV maître + mise en page d'une version) en **page HTML** et en **PDF**, avec le moteur de [reactive-resume](https://github.com/reactive-resume/reactive-resume) 6.1.0 (licence MIT). Le backend l'importe (`cvip_cv_render`) ; il ne voit que les types CViP, jamais ceux de reactive-resume.

| Dossier / fichier         | Contenu                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/cv-document.ts`      | Format CViP échangé avec le backend (stocké en JSONB dans les versions).                         |
| `src/to-resume-data.ts`   | Conversion vers le format reactive-resume (titres FR, charte XPEHO, sections masquées).          |
| `src/markdown.ts`         | Markdown limité des textes du CV vers HTML sûr.                                                  |
| `src/fonts.ts`            | Polices embarquées (Manrope 400, 600, 700) : lecture pour le PDF et `@font-face` en base64.      |
| `fonts/manrope/`          | Fichiers TTF de Manrope et sa licence SIL OFL 1.1 (`OFL.txt`).                                   |
| `src/index.ts`            | API publique : `renderCvPage`, `renderCvPdf`, `renderCvPasswordPage`.                            |
| `vendor/reactive-resume/` | Code repris de reactive-resume (`schema`, `utils`, `resume`, `pdf`, `fonts`), avec sa `LICENSE`. |

## Code repris (`vendor/`)

- Copié tel quel depuis reactive-resume 6.1.0, sans les tests ; **une seule adaptation** pour TypeScript 6 (`resume/src/stylesheet/values.ts`, cast `as [string, string]`). Toute autre modification se signale par un commentaire `// CViP:` pour faciliter une mise à jour.
- Exclu du lint, de Prettier, des règles de commentaires du projet et de CodeQL (ses alertes sont suivies dans le ticket de son remplacement) ; il est en revanche vérifié par `npm run typecheck`.
- Les imports `@reactive-resume/*` sont résolus par les `paths` du `tsconfig.json` (types et bundle esbuild).

## Commandes

```sh
npm run build -w cvip_cv_render      # bundle esbuild dist/index.js + déclarations dist/types
npm run typecheck -w cvip_cv_render  # inclut le code repris
npm test -w cvip_cv_render           # rendu HTML, anonymisation, PDF < 5 s, page de mot de passe
npm run test:coverage -w cvip_cv_render  # c8 sur src/ (via les source maps du bundle) : coverage/lcov.info
```

Les tests portent sur le bundle `dist/` ; c8 remonte aux sources par les source maps et exclut `vendor/` après cette remontée (`.c8rc.json`, `exclude-after-remap`), sinon le bundle entier serait compté.

Le backend lance ce build avant le sien (`prebuild`, `pretypecheck`). Le build produit deux points d'entrée : `cvip_cv_render` (moteur complet) et `cvip_cv_render/document` (format du CV seul : types, `CV_SECTION_IDS`, `CEFR_LEVELS`, `DEFAULT_LAYOUT`), que le backend importe partout sauf là où il rend un CV, pour ne pas charger le moteur PDF au démarrage.

## Pièges

- **Format stocké** : les versions gardent leur `CvDocument` en JSONB avec `document_format` (`CV_DOCUMENT_FORMAT`). Tout changement que les documents déjà stockés ne respectent pas (champ renommé ou devenu obligatoire, section retirée…) incrémente `CV_DOCUMENT_FORMAT` et s'accompagne d'une migration du backend qui convertit les lignes `WHERE document_format = <ancien>`. Le backend refuse de lire une version d'un autre format (erreur 500 journalisée) plutôt que de la rendre à moitié comprise.

- Aucune police n'est téléchargée au rendu : le PDF lit ses polices dans le bundle (`configureFontReader`) et la page HTML les embarque en base64 (une page de CV ne contacte donc aucun hébergeur de polices, RGPD). Une autre police que Manrope exige d'ajouter ses fichiers dans `fonts/` et dans `src/fonts.ts`, sinon le PDF la remplace par une police intégrée à Forme.
- La page HTML a un `<title>` identique pour tous les CV (`CV XPEHO`) : il ne nomme jamais le consultant, car une version anonymisée ne doit pas le révéler dans l'onglet ou l'historique.
- Le rendu PDF est fait par Forme (moteur WebAssembly), pas par un navigateur headless.
