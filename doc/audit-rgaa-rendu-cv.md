# Audit RGAA du rendu des CV

Décembre 2026. Objet : la page HTML d'un CV (page publique d'un lien personnel et aperçu interne), produite par `cvip_cv_render`. Référentiel : RGAA 4.1 / WCAG 2.1 AA, exigé par le cahier des charges (§5, « Rendu partagé conforme RGAA / WCAG 2.1 AA pour la lecture »).

axe-core contrôle déjà la page publique en fin de test Playwright (`cvip_playwright/tests/public-share.spec.ts`) et ne signale rien. Ce document consigne ce qu'axe ne voit pas : structure, ordre de lecture, contrastes réels, impression.

## 1. Méthode

- Rendu d'un CV fictif complet (5 expériences, compétences avec niveau, langues, formation, certification, secteurs, mention de confidentialité, lien de téléchargement) par le bundle `cvip_cv_render`.
- Contrôles dans Chromium (Playwright) : plan des titres, repères, éléments focalisables, ordre du DOM et ordre visuel à 320 px, défilement horizontal à 320 px et au zoom 200 % (640 px CSS), espacement du texte (critère 10.12), contrastes en thème clair et sombre, impression A4 (`page.pdf`).
- Non fait : lecteur d'écran (NVDA, VoiceOver) et navigation réelle au clavier sur WebKit. À faire au contrôle manuel transverse de l'interface.

## 2. Ce qui est conforme

| Critère                                | Constat                                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 8.3 / 8.5 / 8.6 Langue et titre        | `<html lang="fr-FR">` ; titre `CV XPEHO`, identique pour tous les CV pour ne pas nommer une personne anonymisée.          |
| 9.1 Un seul titre de niveau 1          | `h1` = nom (ou initiales), puis un `h2` par rubrique ; aucune rubrique vide n'a de titre.                                 |
| 12.6 Repère principal                  | Le CV est dans `<main>`.                                                                                                 |
| 10.11 Reflow à 320 px                  | Aucun défilement horizontal à 320 px ni au zoom 200 %.                                                                   |
| 10.12 Espacement du texte              | Aucun texte coupé avec l'interligne 1,5 et les espacements de lettres et de mots augmentés.                              |
| 3.2 Contrastes du CV                   | Titres `#1f4fb5` sur blanc : 7,4:1 ; texte noir sur blanc : 21:1. La feuille reste blanche en thème sombre.             |
| 1.2 Images décoratives                 | Photo `alt=""` (le nom est à côté), icônes SVG `aria-hidden="true"`.                                                    |
| 10.7 Focus visible                     | Le seul élément focalisable (« Télécharger le PDF ») a un contour de 2 px, contraste 5,3:1 sur le fond clair.            |

## 3. Écarts corrigés

| Écart                                                                                         | Critère  | Correction (`cvip_cv_render/src/`)                                                         |
| --------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------ |
| Niveau d'une compétence donné par des pastilles seulement, sans texte.                         | 1.x, 3.1 | `to-resume-data.ts` : « Niveau 4/5 · 6 ans » sous la compétence ; les pastilles restent.    |
| Mention de confidentialité illisible en thème sombre (`#3a3f47` sur `#100f0c`, 1,8:1).         | 3.2      | `index.ts` : couleur `#d6d3cc` en thème sombre (12,8:1).                                   |
| Compétences de l'environnement d'une expérience non échappées : « C<T> » s'affichait « C ». | (contenu)| `to-resume-data.ts` : échappement avant insertion dans le HTML.                            |

Chaque correction a son test dans `cvip_cv_render/test/render.test.mjs`.

## 4. Écarts restants

Tous viennent du moteur repris (`vendor/reactive-resume/`), voué à disparaître : ils sont reportés dans CVIP-118 (remplacement du moteur), la mise en forme cible dans CVIP-102 (charte XPEHO).

| #   | Écart                                                                                                                                  | Critère   | Gravité | Piste                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------- | ------------------------------------------------------------- |
| 1   | Aucune liste : les puces du Markdown et les listes de compétences sont des `div` avec un caractère « • ».                              | 9.3       | Moyenne | `ul`/`li` dans le nouveau gabarit.                            |
| 2   | Ordre du DOM : colonne latérale (compétences, langues…) avant la colonne principale ; sous 640 px, le CSS inverse l'ordre visuel.      | 10.3      | Moyenne | Un seul ordre, celui de la lecture, dans le DOM.              |
| 3   | Intitulés d'expérience, de formation et de certification qui ne sont pas des titres (pas de `h3`).                                     | 9.1       | Moyenne | `h3` par entrée.                                              |
| 4   | Dates en texte simple (pas de `<time>`).                                                                                               | —         | Faible  | `<time datetime>` (bonne pratique, pas un critère bloquant). |
| 5   | Le lien « Télécharger le PDF » est hors de tout repère ; les rubriques (`section`) n'ont pas de nom accessible.                          | 12.6      | Faible  | Lien dans `main` ou un repère nommé.                          |
| 6   | Liens du CV sans soulignement (`.rr a{text-decoration:none}`). Aucun lien de contenu aujourd'hui, mais un futur lien serait invisible. | 10.6      | Faible  | Soulignement par défaut.                                      |
| 7   | Tailles en `pt` et `px` : le texte suit le zoom, pas la taille de police choisie par l'utilisateur.                                    | 10.4      | Faible  | Tailles en `rem` hors PDF.                                    |
| 8   | La mention de confidentialité est dans `main`, avant le `h1`.                                                                          | 9.1, 12.6 | Faible  | La placer dans un repère distinct (`role="note"` conservé).   |

## 5. Impression (A4)

Contrôle : test Playwright `à l’impression, le CV tient sur une feuille A4 blanche, sans les boutons` (`public-share.spec.ts`) et mesures dans Chromium.

Conforme : fond blanc, ombre de la feuille retirée, boutons masqués, largeur de la feuille A4 (210 mm).

Écarts, reportés dans CVIP-118 (aucun correctif dans `vendor/`) :

- aucune règle `@page` : format et marges dépendent du navigateur ;
- la feuille a une hauteur minimale A4 : un CV court s'imprime sur 1 page sans la mention de confidentialité et sur **2 pages avec elle** (cas de la page publique) ;
- `print-color-adjust` vaut `economy` : sans l'option « graphiques d'arrière-plan », les pastilles de niveau disparaissent (le texte « Niveau n/5 » reste) ;
- aucune règle de saut de page (`break-inside`) : une expérience peut être coupée entre deux pages.

## 6. Modèle cible

La mise en forme attendue (en-tête avec accroche et encart de l'ingénieur d'affaires, tuiles, compétences par catégorie, cartes d'expérience, pied de page paginé) est décrite dans CVIP-102. Le nouveau gabarit devra repasser ce contrôle.
