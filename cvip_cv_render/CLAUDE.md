# cvip_cv_render/CLAUDE.md

Règles générales : [../CLAUDE.md](../CLAUDE.md). Ici : ce qui est propre au moteur de rendu des CV.

## Rôle

Transforme un CV CViP (`CvDocument` : contenu du CV maître + mise en page d'une version) en **page HTML** et en **PDF**, au gabarit « Dossier de compétences » de la charte XPEHO. Le backend l'importe (`cvip_cv_render`). Les deux rendus dessinent le même modèle de vue avec les mêmes couleurs et les mêmes tailles (`theme.ts`) : ce qui change dans l'un change dans l'autre.

```
CvDocument + contact ──toCvView()──▶ CvView ──renderHtmlPage()──▶ page HTML
                                         └──renderPdf() (Forme)──▶ PDF
```

| Dossier / fichier       | Contenu                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/cv-document.ts`    | Format CViP échangé avec le backend (stocké en JSONB dans les versions) et `CvContact` (ingénieur d'affaires).   |
| `src/cv-view.ts`        | Modèle de vue : textes prêts, rubriques visibles dans l'ordre, tuiles, compétences par catégorie, anonymisation. |
| `src/html.ts`           | Page HTML (une colonne, repères, titres, listes, `<time>`, impression A4), sans script.                          |
| `src/pdf.tsx`           | Gabarit PDF en composants `@formepdf/react`, rendu par `@formepdf/core` (balisé, `fr-FR`, pied paginé).          |
| `src/shared-pages.ts`   | Pages d'un CV partagé hors du CV lui-même : mot de passe, lien fermé, demande d'accès.                           |
| `src/theme.ts`          | Couleurs et tailles (en points) de la charte, communes aux deux rendus ; cadrage du logo, pied de page.          |
| `src/markdown.ts`       | Markdown limité des textes du CV (gras, italique, listes), lu en blocs pour les deux rendus ; HTML échappé.      |
| `src/fonts.ts`          | Polices embarquées (Roboto 400, 400 italique, 700) : octets pour le PDF et `@font-face` en base64.               |
| `fonts/roboto/`         | Roboto 3 (version web statique de googlefonts/roboto-3-classic) et sa licence SIL OFL 1.1 (`OFL.txt`).           |
| `assets/xpeho-logo.png` | Logo officiel XPEHO, fichier fourni tel quel.                                                                    |
| `src/index.ts`          | API publique : `renderCvPage`, `renderCvPdf`, `renderPasswordPage`, `renderRequestPage`, `renderMessagePage`.    |

## Commandes

```sh
npm run build -w cvip_cv_render      # bundle esbuild dist/index.js + dist/document.js + déclarations dist/types
npm run typecheck -w cvip_cv_render
npm test -w cvip_cv_render           # HTML (structure RGAA, anonymisation, contrastes, impression), PDF < 5 s, mot de passe
npm run test:coverage -w cvip_cv_render  # c8 sur src/ (via les source maps du bundle) : coverage/lcov.info
```

Les tests portent sur le bundle `dist/` ; c8 remonte aux sources par les source maps.

Le backend lance ce build avant le sien (`prebuild`, `pretypecheck`). Le build produit deux points d'entrée : `cvip_cv_render` (moteur complet) et `cvip_cv_render/document` (format du CV seul : types, `CV_SECTION_IDS`, `CEFR_LEVELS`, `DEFAULT_LAYOUT`, `EXPERIENCE_KINDS`…), que le backend importe partout sauf là où il rend un CV, pour ne pas charger le moteur PDF au démarrage. Un troisième, `cvip_cv_render/markdown`, est la source `src/markdown.ts` elle-même, sans build : le frontend (Vite) l'importe pour lire le même Markdown que les CV. Ce fichier ne doit donc rien importer.

## Pièges

- **Format stocké** : les versions gardent leur `CvDocument` en JSONB avec `document_format` (`CV_DOCUMENT_FORMAT`). Tout changement que les documents déjà stockés ne respectent pas (champ ajouté obligatoire, renommé, section retirée…) incrémente `CV_DOCUMENT_FORMAT` et s'accompagne d'une migration du backend qui convertit les lignes `WHERE document_format = <ancien>` (exemple : `1796600000000_cv-charte-xpeho.sql`, format 1 → 2). Le backend refuse de lire une version d'un autre format (erreur 500 journalisée) plutôt que de la rendre à moitié comprise.
- **Logo** : `assets/xpeho-logo.png` est le fichier officiel, jamais redessiné, recadré ni converti. Son cadre transparent est masqué par découpe (`LOGO_AREA` de `theme.ts`, `overflow: hidden` en HTML comme en PDF) ; un test vérifie que les octets embarqués sont ceux du fichier.
- **Charte** : couleurs, police (Roboto) et tailles reprennent le « Dossier de compétences » XPEHO. Le vert des textes (`brandText`, `#82ad24`) est celui de la charte, gardé à l'identique malgré un contraste de 2,6:1 (écart connu, `doc/audit-rgaa-rendu-cv.md` §5) ; les autres couleurs de texte atteignent 4,5:1, un test le vérifie.
- **Tailles** : `SIZES` est en points. Le PDF les prend telles quelles ; la page HTML les écrit `calc(n*var(--pt))`, où `--pt` vaut `1rem/12` (1 pt avec la taille de police par défaut), `1pt` à l'impression et un peu plus sur mobile. Changer une taille se fait dans `theme.ts`, jamais dans un seul des deux rendus.
- **Forme** (moteur PDF en WebAssembly, pas de navigateur) :
  - les titres `H1`–`H6` placent mal leurs marges et leur `padding` : marges à 0 (`headingMargins`) et espace autour porté par une `View` ;
  - un `Text` ne dessine ni fond ni bordure : pastilles et badges sont des `View` ;
  - pas de bordure pointillée : `DashedRule` dessine des segments ;
  - une `UnorderedList` en bas de page laisse une page presque vide : les puces sont des lignes avec un disque ;
  - `wrap={false}` empêche une coupure : chaque carte d'expérience, le titre d'une rubrique avec son premier bloc ;
  - l'en-tête (`Fixed`) est dessiné sous le contenu, le pied par-dessus : le filigrane est donc dans le pied, en un seul dessin transparent. Forme décale ce dessin d'une distance constante, compensée par `WATERMARK_PLACE` (mesurée) ; un test vérifie qu'il couvre chaque page : si une montée de version le fait échouer, mesurer de nouveau ;
  - dans une ligne, une colonne de largeur fixe rétrécit quand le texte voisin passe à la ligne : la colonne des puces porte `flexShrink: 0`.
- **Markdown** : une ligne non vide juste après une puce prolonge cette puce (continuation paresseuse, comme CommonMark). Un texte collé depuis un PDF coupe ses puces là où le PDF passait à la ligne ; sans cette règle, chaque morceau devenait un paragraphe espacé. Une ligne vide sépare une liste du paragraphe qui suit.
- Aucune police ni image n'est téléchargée au rendu : le PDF lit ses polices dans le bundle et la page HTML les embarque en base64 (une page de CV ne contacte aucun hébergeur, RGPD). La photo n'est dessinée dans le PDF que si c'est une URI `data:`.
- La page HTML a un `<title>` identique pour tous les CV (`CV XPEHO`) : il ne nomme jamais le consultant, car une version anonymisée ne doit pas le révéler dans l'onglet ou l'historique.
- L'encart « Ingénieur d'affaires » (`contact`) n'est pas stocké avec le CV : le backend le passe au rendu (le commercial qui a partagé, sinon l'auteur de la version) ; le CV maître n'en a pas.
