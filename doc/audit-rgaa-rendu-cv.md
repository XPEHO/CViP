# Audit RGAA du rendu des CV

Décembre 2026, mis à jour avec le gabarit à la charte XPEHO (CVIP-102). Objet : la page HTML d'un CV (page publique d'un lien personnel et aperçu interne), produite par `cvip_cv_render`. Référentiel : RGAA 4.1 / WCAG 2.1 AA, exigé par le cahier des charges (§5, « Rendu partagé conforme RGAA / WCAG 2.1 AA pour la lecture »).

axe-core contrôle déjà la page publique en fin de test Playwright (`cvip_playwright/tests/public-share.spec.ts`) et ne signale rien. Ce document consigne ce qu'axe ne voit pas : structure, ordre de lecture, contrastes réels, impression.

## 1. Méthode

- Rendu d'un CV fictif complet (5 expériences, compétences avec niveau, langues, formation, certification, secteurs, mention de confidentialité, lien de téléchargement) par le bundle `cvip_cv_render`.
- Contrôles dans Chromium (Playwright) : plan des titres, repères, éléments focalisables, ordre du DOM et ordre visuel à 320 px, défilement horizontal à 320 px et au zoom 200 % (640 px CSS), espacement du texte (critère 10.12), contrastes en thème clair et sombre, impression A4 (`page.pdf`).
- Non fait : lecteur d'écran (NVDA, VoiceOver) et navigation réelle au clavier sur WebKit. À faire au contrôle manuel transverse de l'interface.

## 2. Ce qui est conforme

| Critère                                 | Constat                                                                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 8.3 / 8.5 / 8.6 Langue et titre         | `<html lang="fr-FR">` ; titre `CV XPEHO`, identique pour tous les CV pour ne pas nommer une personne anonymisée. Le PDF est balisé, en `fr-FR`. |
| 9.1 Structure des titres                | `h1` = nom (ou initiales), un `h2` par rubrique, un `h3` par entrée (expérience, carte de formation) ; aucune rubrique vide n'a de titre.       |
| 9.3 Listes                              | Puces du Markdown, compétences, environnement, tuiles, formations : `ul` / `li`.                                                                |
| 10.3 Ordre de lecture                   | Une seule colonne : l'ordre du DOM est celui de la lecture, à toutes les largeurs.                                                              |
| 12.6 Repères                            | Bandeau (`header`, lien « Télécharger le PDF »), mention de confidentialité dans son propre repère (`aside` nommé, `role="note"`), CV dans `main` ; chaque rubrique est une `section` nommée par son titre. |
| 10.4 Agrandissement du texte            | Tailles en `rem` à l'écran (`calc(n*var(--pt))`, `--pt` = `1rem/12`) : le texte suit la taille de police choisie par l'utilisateur.            |
| 10.6 Liens                              | Liens du contenu soulignés (e-mail de l'ingénieur d'affaires) ; le lien de téléchargement a l'aspect d'un bouton bordé.                         |
| 10.11 Reflow à 320 px                   | Une colonne, tuiles sur deux colonnes sous 640 px.                                                                                              |
| 3.1 Information non portée par la couleur | Niveau d'une compétence écrit en texte (« Niveau 4/5 · 6 ans »).                                                                              |
| 3.2 Contrastes (hors vert de la charte, voir §5) | Texte `#334155` sur blanc 10,4:1 ; titres `#0f172a` 17,9:1 ; texte secondaire `#475569` 7,6:1 ; légendes `#64748b` sur les cartes 4,5:1 ; badges de diplôme `#166534` sur `#f0fdf4` 6,8:1 et de langue `#1e40af` 8,3:1 ; mention en thème sombre `#e2e8f0` sur `#0f172a` 14,5:1. Les verts des filets et barres (`#9ec93b`, `#b5db52`) ne servent qu'au décor. Un test vérifie ces contrastes. |
| 1.1 / 1.2 Images                        | Logo `alt="XPEHO"` ; photo `alt=""` (le nom est à côté).                                                                                        |
| 10.7 Focus visible                      | Contour de 2 px sur les liens.                                                                                                                  |
| (contenu) Échappement                   | Tout texte saisi est échappé, Markdown compris (« C<T> » reste « C<T> »).                                                                       |

Chaque point a son test dans `cvip_cv_render/test/render.test.mjs` ; axe contrôle en plus la page publique (`cvip_playwright/tests/public-share.spec.ts`).

## 3. Écarts du moteur précédent, corrigés

Le gabarit du CV (`cvip_cv_render/src/html.ts` et `pdf.tsx`) corrige les écarts relevés sur le moteur précédent :

| #   | Écart relevé                                                                                     | Critère   | Correction                                   |
| --- | ------------------------------------------------------------------------------------------------ | --------- | -------------------------------------------- |
| 1   | Aucune liste (`div` avec « • »).                                                                 | 9.3       | `ul` / `li` partout.                         |
| 2   | Colonne latérale avant la colonne principale dans le DOM, ordre inversé sous 640 px.             | 10.3      | Une seule colonne, ordre de lecture.         |
| 3   | Intitulés d'entrée sans titre.                                                                   | 9.1       | `h3` par entrée.                             |
| 4   | Dates en texte simple.                                                                           | —         | `<time datetime>`.                           |
| 5   | Lien de téléchargement hors repère, rubriques sans nom accessible.                               | 12.6      | Lien dans le `header`, `section` nommées.     |
| 6   | Liens sans soulignement.                                                                         | 10.6      | Soulignés par défaut.                        |
| 7   | Tailles en `pt` et `px`.                                                                         | 10.4      | `rem` à l'écran (`pt` à l'impression seulement). |
| 8   | Mention de confidentialité dans `main`, avant le `h1`.                                           | 9.1, 12.6 | Repère `aside` distinct, avant `main`.       |

## 4. Impression (A4)

Contrôle : test Playwright `à l’impression, le CV tient sur une feuille A4 blanche, sans les boutons` (`public-share.spec.ts`) et test du rendu (`à l’impression : A4, bandeau masqué, couleurs gardées, cartes non coupées`).

- `@page { size: A4; margin: 45pt 51pt 34.5pt }`, les marges du PDF : format et marges ne dépendent plus du navigateur ;
- pas de hauteur minimale de feuille : un CV court avec la mention de confidentialité tient sur une page ;
- `print-color-adjust: exact` : cartes, tuiles et filets gardent leurs couleurs sans l'option « graphiques d'arrière-plan » ;
- `break-inside: avoid` sur les cartes et les tuiles, `break-after: avoid` sur les titres : une expérience n'est pas coupée entre deux pages ;
- bandeau masqué, fond blanc, ombre retirée.

Le PDF, produit par Forme et non par le navigateur, porte en plus le pied de page « Page n / N ».

## 5. Écart connu : le vert des textes de la charte

Le vert des textes du « Dossier de compétences » XPEHO (`#82ad24`) est repris à l'identique, à la demande, pour l'intitulé de poste, le nom des clients, les tuiles et les titres de cartes. Son contraste sur blanc est de 2,6:1, sous les 4,5:1 du critère 3.2 (et sous les 3:1 du grand texte). Ces textes sont en gras, mais l'écart reste réel pour un lecteur malvoyant. Correction possible sans changer la teinte : `#5e7d1a` (4,75:1, `brandText` de `cvip_cv_render/src/theme.ts`), à décider avec la charte.

## 6. Aperçu dans l'application

Le même HTML s'affiche dans l'interface interne : dans l'éditeur de version (cadre intégré, `CvPreview`) et en plein écran (`CvPreviewButton` : « Prévisualiser en HTML » sur « Mon CV » et la version, « Voir le CV maître » sur la fiche d'un consultant).

| Critère                         | Constat                                                                                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 / 2.2 Cadres                | Chaque `iframe` a un titre (« Aperçu de la version », « Aperçu de mon CV », « CV maître ») ; `sandbox` sans script, le CV n'agit pas sur l'application. |
| 10.7 Focus visible              | Un cadre dont le document a le focus ne déclenche pas `:focus` dans Chromium : la page lui ajoute un contour de 3 px quand le focus y entre.             |
| 7.1 / 12.8 Fenêtre plein écran  | `<dialog>` natif ouvert par `showModal()`, nommé par son titre : le reste de la page est inerte, le focus ne peut pas en sortir.                          |
| 7.3 / 12.9 Fermeture au clavier | Échap ou le bouton « Fermer l'aperçu » referment la fenêtre ; le focus revient au bouton qui l'a ouverte (rendu explicitement, pour WebKit).            |
| 3.2 Contrastes                  | Fond voilé `--color-backdrop` derrière la fenêtre ; textes et boutons reprennent les couleurs de l'interface.                                           |

axe contrôle la fenêtre ouverte : les tests Playwright `my-cv.spec.ts`, `version.spec.ts` et `consultant-versions.spec.ts` la laissent ouverte en fin de test, et le contrôle automatique de la fixture la couvre.

## 7. Reste à faire

- Contrôle manuel au lecteur d'écran (NVDA, VoiceOver) et au clavier sur WebKit, avec le contrôle transverse de l'interface.
- Le PDF n'est pas audité au-delà de son balisage (`/StructTreeRoot`) et de sa langue : un contrôle PAC 2024 reste à faire.
