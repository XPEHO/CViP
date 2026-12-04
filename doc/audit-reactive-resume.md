# Audit : idées de reactive-resume à reprendre dans CViP

Décembre 2026. Source examinée : reactive-resume 6.1.0 (licence MIT), dossier `packages/`. Référence fonctionnelle : [cahier des charges](<Cahier%20des%20charges%20–%20Application%20de%20gestion%20de%20CV%20(ESN).md>).

Ce document dit **quoi reprendre, avec quel effort et quels pièges**. Il ne décide rien : les choix à trancher sont listés en fin de document.

## 1. Constat de départ

- Le moteur de rendu est déjà repris : `cvip_cv_render/vendor/reactive-resume/` contient `schema`, `utils`, `resume`, `pdf` et `fonts`. **Le paquet `import` n'y est pas.**
- Conséquence importante : la plupart des modules de `packages/resume` cités plus bas (`word-diff`, `patch`, `proposals`, `ats`, `ats-pdf`, `spill`, `sharing`) **sont déjà dans `vendor/`**. Pour eux, « reprendre » veut dire « décider de s'en servir », pas copier. Seul `import` demande une vraie reprise.
- Ces modules sont écrits pour le format de CV de reactive-resume (`ResumeData`, contenu en HTML). CViP a un autre modèle :
  - CV maître **relationnel** : `master_cv` et ses tables `cv_skill`, `cv_language`, `cv_education`, `cv_certification`, `cv_experience`, avec des colonnes `_fr` (texte français ; la valeur anglaise reste à venir) ;
  - compétences liées au **référentiel** (`skill_id`, `level_id`) ;
  - format d'échange et de rendu `CvDocument` (`cvip_cv_render/src/cv-document.ts`) : texte en Markdown limité, dates `YYYY-MM-DD`, langues en CECRL ;
  - versions stockées en JSONB.
- Le backend n'a ni `zod`, ni `fflate`, ni lecteur de PDF ; sa validation est maison (`utils/validation.ts`) et ses tests sont en `node:test`. Reprendre du code de reactive-resume (zod, vitest) implique soit d'ajouter ces dépendances, soit de réécrire.

## 2. Synthèse

| #   | Idée                                      | Source (reactive-resume)                              | Déjà dans `vendor/` | Lot du cahier | Effort | Recommandation                                  |
| --- | ----------------------------------------- | ----------------------------------------------------- | ------------------- | ------------- | ------ | ----------------------------------------------- |
| 1   | Import de CV Word / PDF                   | `import/` (`docx-text`, `zip`, `pdf-lines`, `plain-text`, `review`) | non        | 3 (§3.1.3)    | L      | Reprendre, avec adaptation française            |
| 2   | Export / import JSON Resume               | `import/json-resume.tsx`                              | non                 | 1 ou 3 (§6)   | S à M  | Reprendre l'import, écrire l'export             |
| 3   | Diff mot à mot                            | `resume/word-diff.ts` (46 lignes)                     | oui                 | 1 (§3.1.5, §3.2.4) | S | Reprendre (réécrire en 40 lignes dans `src/`)   |
| 4   | Contrôles de qualité du CV                | `resume/ats/rules.ts`, `catalog.ts`                   | oui                 | 1 (§3.1.4)    | M      | Reprendre le principe, écrire des règles CViP   |
| 5   | Propositions de modification à accepter   | `resume/proposals.ts`, `structural-proposals.ts`      | oui                 | 4 (IA)        | M à L  | Garder l'idée pour le lot 4                     |
| 6   | Historique en JSON Patch                  | `resume/patch.ts`                                     | oui                 | 1 (§3.1.5)    | M      | Réserver aux versions (JSONB), pas au CV maître |
| 7   | Réparation des réponses d'un LLM          | `ai/resume/sanitize.ts`, `extraction-template.ts`     | non                 | 3-4           | M      | Attendre la décision sur l'IA                   |
| 8   | Pagination du PDF (débordement)           | `resume/spill.ts`, `pdf/page-map.ts`                  | oui                 | 1             | S à M  | À essayer, utile pour limiter à 2 pages         |
| 9   | Statistiques de consultation              | `resume/sharing.ts`                                   | oui                 | 3             | S      | Inspiration seulement                           |
| 10  | Mots-clés d'une offre vs un CV            | `resume/ats-pdf/jd/*`                                 | oui                 | 3 (AO)        | M      | À évaluer pour le rapprochement des appels d'offres |
| 11  | Codes de secours MFA                      | `auth/backup-codes.ts` (30 lignes)                    | non                 | 1 (si MFA)    | S      | Seulement si la MFA est retenue                 |
| 12  | Export Word (`.docx`)                     | `packages/docx`                                       | non                 | hors cahier   | L      | À valider avec les commerciaux d'abord          |

Effort : S = quelques heures, M = quelques jours, L = plus d'une semaine. Estimations de lecture, non chiffrées.

## 3. Import de CV Word / PDF (idée 1)

### 3.1 Ce que fait reactive-resume

Chaîne de traitement :

```
Word : fichier .docx → docx-text.ts → texte ─────────────┐
PDF  : fichier .pdf  → PDF.js (navigateur) → lignes et   │
       positions → pdf-lines.ts → texte ─────────────────┤
                                                         ▼
                              plain-text.ts (parseResumeText) → CV structuré
                                                         ▼
                                      review.ts → écran de relecture
```

| Fichier               | Lignes | Rôle                                                                                                                                       |
| --------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `docx-text.ts`        | 135    | Lit `word/document.xml` en texte brut. Ignore les suppressions suivies et le texte masqué, lit les en-têtes et pieds de page (nom et contact y sont souvent). |
| `zip.ts`              | 61     | Décompresse uniquement les fichiers voulus (`fflate`), avec garde-fous : 2 000 entrées au plus, taille limitée par fichier et au total, arrêt dès que la taille réelle dépasse. Protège des « bombes ZIP ». |
| `pdf-lines.ts`        | 2 065  | Reconstruit des lignes lisibles à partir des positions du texte d'un PDF : colonnes, bandeau d'identité, en-têtes en tableau, dates rattachées à leur poste, puces. |
| `pdf-geometry.ts`     | 68     | Plafonne le coût du calcul géométrique (400 000 visites, 1 million de paires) pour qu'un fichier hostile ne bloque pas le processus.        |
| `plain-text.ts`       | 621    | Du texte aux sections : repère les titres (liste d'alias, majuscules, casse de titre), les périodes, les coordonnées, découpe les postes. |
| `review.ts`           | 204    | Compare le texte d'origine et le CV obtenu : sections trouvées, **lignes non importées**, « aucun contact trouvé ». C'est l'écran de relecture que demande le cahier des charges. |
| `level.ts`            | 31     | Convertit un niveau en texte (« advanced », « B2 »…) en nombre de 0 à 5.                                                                   |

Points forts constatés à la lecture :

- Tout est déterministe, **sans IA** : l'import ne dépend donc pas de la décision (ouverte au §8) sur la confidentialité des documents clients.
- Les limites de taille et de coût sont déjà pensées (ZIP, géométrie, 1 000 caractères par ligne, 100 000 caractères au total).
- `review.ts` calcule ce que l'import a **perdu** : un chiffre ou une date manquants sont signalés. C'est exactement l'« extraction à relire » du cahier.
- Des fichiers de test existent pour `docx-text`, `zip`, `pdf-lines`, `plain-text`, `html`.

### 3.2 Obstacles pour CViP

1. **Titres de sections uniquement en anglais.** Dans `plain-text.ts`, la table des alias (`summary`, `work experience`, `education`, `skills`, `languages`, `certifications`…) ne contient aucun terme français. Un CV français (« Expérience professionnelle », « Compétences techniques », « Formation », « Langues ») ne serait pas découpé en sections. Les alias de `ats/section-aliases.ts` sont eux aussi anglais. **Ajouter le français est un prérequis**, pas une option.
2. **Dates à vérifier.** La détection de période (`PERIOD_CANDIDATE`) accepte les mots anglais `to`, `until`, `through` ; `parsePeriod` (paquet `schema`, déjà dans `vendor/`) n'a pas été lu en détail. À tester avec « depuis janv. 2019 », « 2018 – à ce jour », « 03/2020 – présent ». Les noms de mois sont reconnus comme des mots de 3 lettres ou plus, sans distinction de langue ; leur conversion en numéro de mois est à vérifier.
3. **Extraction PDF côté navigateur.** `pdf-lines.ts` ne lit pas le PDF lui-même : il reçoit un `ExtractedDocument` produit par PDF.js, appelé dans `apps/web/src/features/ats-checker/extract-client.ts` (non repris ; limite de 25 Mo, gestion du mot de passe et des fichiers abîmés). `vendor/` contient la partie « analyse » (`ats-pdf/`) mais pas ce client. Il faut ajouter `pdfjs-dist` au frontend (ou au backend).
4. **Dépendances du paquet.** `import` utilise `zod`, `fflate`, et appelle `schema`, `utils` et `resume/ats-pdf`. Le PDF dépend d'`ats-pdf` (types `ExtractedDocument`, fonction `columnSegments`).
5. **Le résultat n'est pas au format CViP.** Il faut écrire une conversion vers le CV maître, voir §3.3.
6. **Fixtures de test.** Avant de reprendre des tests, vérifier qu'ils ne contiennent pas de vrais CV : le dépôt est public et les CV sont des données personnelles.

### 3.3 Correspondance avec le modèle CViP

| Donnée importée                       | Cible CViP                                          | Difficulté                                                                                                     |
| ------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Nom complet (un seul champ)           | prénom + nom (`Consultant`)                         | Découpage ambigu (« Jean-Pierre De La Tour »). Proposer, faire corriger.                                       |
| Intitulé du poste, résumé             | `job_title_fr`, `summary_fr`                        | Texte HTML dans reactive-resume, Markdown limité dans CViP : conversion nécessaire.                           |
| Compétences (texte libre)             | `cv_skill.skill_id` + `level_id`                    | **Rapprochement avec le référentiel** obligatoire (« ReactJS » → « React »). La résolution par nom existe déjà côté backend ; les inconnues doivent être signalées, pas créées en silence. |
| Niveau d'une compétence               | `level_id` (référentiel de niveaux)                 | reactive-resume convertit en 0–5 par mots-clés ; CViP a ses propres niveaux.                                   |
| Langues et niveau                     | `cv_language` (code ISO 639-1 + CECRL)              | **Perte d'information** : `level.ts` ramène A1 et A2 à 1, et « native » à 5. CViP veut le CECRL exact : écrire une conversion dédiée, laisser vide si le niveau n'est pas lisible. |
| Expériences                           | `cv_experience` (`start_date` obligatoire, type `date`) | Les dates partielles (« 2019 », « 2019-03 ») doivent être complétées (règle à fixer : 1er du mois / 1er janvier) et marquées « à confirmer ». |
| Formations                            | `cv_education` (année seule)                        | Simple.                                                                                                        |
| Certifications                        | `cv_certification` (liée au référentiel si connue)  | Date d'expiration rarement présente dans un CV.                                                                |
| Photo                                 | `photo_key` (objet stocké)                          | Le CV Word peut contenir une image : décider si on l'extrait (minimisation RGPD : plutôt non par défaut).      |
| Parties non reconnues                 | rien                                                | Les afficher dans l'écran de relecture (comme `notImported`) plutôt que de les perdre.                         |

### 3.4 Options de reprise

- **Option A, copier dans un dossier `vendor/`** (comme le moteur de rendu), avec les modifications signalées par `// CViP:`. Rapide et fidèle ; hors lint, hors TSDoc ; n'avance pas la piste « éliminer les traces de reactive-resume ».
- **Option B, nouveau workspace `cvip_cv_import/`** avec du code CViP (TypeScript strict, TSDoc, `node:test`) qui s'inspire du code de reactive-resume. Cohérent avec le dépôt, mais refaire `pdf-lines.ts` (2 065 lignes de heuristiques) coûte cher.
- **Option C, mixte (recommandée)** : réécrire en code CViP les petits modules propres (`docx-text`, `zip`, `level`, `review`, à peu près 430 lignes) et **reprendre tel quel** `pdf-lines.ts` / `pdf-geometry.ts` / `plain-text.ts` dans `vendor/` avec les alias français ajoutés par des commentaires `// CViP:`. Écrire dans `src/` une conversion propre vers le CV maître.

À trancher aussi : où lire le PDF.
- **Dans le navigateur** (comme reactive-resume) : le fichier ne quitte jamais le poste du consultant, rien à supprimer côté serveur ; le cahier prévoit pourtant une « suppression du fichier après une courte période de vérification », ce qui suppose un envoi au serveur.
- **Sur le serveur** : cohérent avec le cahier, mais il faut stocker le fichier, un lecteur PDF dans le backend et une durée de conservation.

### 3.5 Recommandation

Faire un **prototype borné** : un `.docx` et un `.pdf` français synthétiques (jamais de vrai CV), alias français, écran de relecture. Mesurer le taux de sections bien reconnues avant de s'engager sur le lot complet.

## 4. Export et import JSON Resume (idée 2)

Le cahier (§6) demande cet export et cet import pour la portabilité RGPD.

### 4.1 Ce qui existe

`import/src/json-resume.tsx` (397 lignes) :
- schéma `zod` volontairement tolérant (`looseObject` : les champs inconnus sont acceptés) ;
- `""` traité comme « absent » (beaucoup d'exports écrivent une date de fin vide pour un poste en cours) ;
- dates ISO partielles acceptées (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`) ;
- messages d'erreur lisibles (« la date de fin de votre poste chez X n'est pas une date »).

Le fichier ne contient **que l'import** (`parseJSONResume`). Un export existe peut-être dans `resume/export-sections.ts` : non vérifié.

### 4.2 Écarts avec CViP

- **Langues** : `fluency` est un texte libre ; CViP stocke un niveau CECRL. Même problème de conversion qu'au §3.3.
- **Compétences** : `name`, `level` (texte) et `keywords` ; CViP a un référentiel et des niveaux imposés.
- **Expériences** : `work.summary` + `highlights` ; CViP a une description Markdown et des compétences liées à chaque expérience. JSON Resume n'a pas de champ pour ces compétences liées (utiliser `keywords` ou une extension).
- **Anglais** : JSON Resume n'a qu'une valeur par champ ; CViP a prévu `_fr` et, plus tard, l'anglais. Pour une portabilité complète, prévoir une extension (le format admet un bloc `meta`) ou un export par langue. À décider.
- **Droit à la portabilité** : l'export doit contenir **toutes** les données du consultant, pas seulement ce que JSON Resume sait représenter.

### 4.3 Recommandation

- Import : reprendre le schéma tolérant et les messages d'erreur, écrire le mapping vers `CvContent` (ou le CV maître).
- Export : à écrire (probablement 100 à 150 lignes) avec un test d'aller-retour : export, import, comparaison.
- Le faire dans le même chantier que l'import Word/PDF : même conversion vers le modèle CViP, même écran de relecture.

## 5. Diff mot à mot (idée 3)

`resume/word-diff.ts`, 46 lignes, sans dépendance :
- plus longue sous-séquence commune sur les mots, chaque mot gardant l'espace qui le suit (les segments recollés redonnent le texte d'origine) ;
- retourne `null` si les deux textes se ressemblent trop peu (moins de 40 % de mots communs) ou sont trop longs : l'interface affiche alors l'ancien et le nouveau en entier, ce qui est plus lisible qu'un diff illisible ;
- garde-fou de coût : refuse au-delà de 250 000 paires de mots.

Usages dans CViP :
- indicateur d'écart entre une version et le CV maître (§3.2.4) et affichage de ce qui diffère, pour décider de resynchroniser ;
- historique des modifications du CV maître (§3.1.5) : afficher ce qui a changé dans le résumé ou une description.

Les textes de CViP sont en Markdown : le diff peut se faire sur le texte source. Reprise : réécrire dans `src/` avec TSDoc et un test `node:test` (le code est court et ne dépend de rien). Il se placerait dans le frontend, ou dans `cvip_cv_render/document` pour être partagé.

## 6. Contrôles de qualité du CV (idée 4)

`resume/ats/rules.ts` (≈ 440 lignes) et `catalog.ts` :
- une règle est une fonction `(contexte) → liste de constats` ; un constat porte un code stable, une sévérité (définie dans le catalogue) et des paramètres ; le texte affiché est choisi côté interface ;
- règles de dates : période inversée, date de fin dans le futur, dates manquantes ;
- le code des règles est lié au format de reactive-resume et à la logique « lisibilité par les logiciels de recrutement » (ATS) ; c'est la **structure** qui est intéressante, pas les règles elles-mêmes.

Règles qui auraient du sens dans CViP (propositions, à valider) :
- poste dont la fin précède le début ; deux expériences qui se chevauchent sans raison ;
- compétence sans niveau ou sans années ; expérience sans description ;
- **certification expirée** (le modèle a `expires_on`) ou proche de l'expiration ;
- résumé ou intitulé vides ; langue sans niveau ;
- CV non mis à jour depuis X mois (§3.1.4) ;
- version « prête » qui contient des constats bloquants.

Ces constats alimentent l'**indicateur de complétude** et la mention « à mettre à jour » du cahier, **sans e-mail** (affichage dans l'application, comme décidé). Le calcul peut se faire côté backend sur les tables du CV maître.

## 7. Propositions de modification à accepter (idée 5)

`resume/proposals.ts` (791 lignes) :
- une **proposition** remplace un passage d'un champ texte (un paragraphe ou un point de liste) et **n'est jamais appliquée avant acceptation** ; elle a une source (`check`, `assistant`, `improve`) ;
- `unverifiedClaims` compare le texte proposé au CV connu et repère ce qui n'y figure pas : chiffres, employeurs, intitulés, dates, compétences, responsabilités. Garde-fou contre un texte d'IA qui invente.

Pertinence pour CViP :
- **bloc IA sur l'expérience** (note du projet, `doc/notes.md`) et « aide à la rédaction par IA » (lot 4) : le principe « proposer, montrer ce qui change, appliquer seulement si accepté » et la détection d'affirmations non vérifiées sont directement transposables ;
- resynchronisation d'une version avec le CV maître : proposer le changement champ par champ.

Le module est couplé au schéma de reactive-resume : on garde l'**idée et les types de garde-fous**, on n'embarque pas le code. À reprendre au lot 4, **après** la décision sur l'hébergement et la confidentialité de l'IA (§8 du cahier).

## 8. Historique en JSON Patch (idée 6)

`resume/patch.ts` (165 lignes) : opérations RFC 6902 décrites par un schéma `zod` (add, replace, remove, move, copy, test), appliquées avec `fast-json-patch`, puis le résultat est validé.

Limite pour CViP : le CV maître est **relationnel**, pas un document JSON. Un patch JSON ne s'y applique pas directement. En revanche :
- pour les **versions** (JSONB), un patch peut décrire « ce que le commercial a changé par rapport au maître » ;
- pour l'**historique du CV maître**, il vaut mieux un journal de modifications au niveau ligne (table d'historique ou déclencheur SQL, dans l'esprit du déclencheur `touch_master_cv` existant) qu'un patch JSON.

Recommandation : ne pas reprendre pour le CV maître ; réétudier si les versions deviennent éditables par champ.

## 9. Réparation des réponses d'un LLM (idée 7)

`ai/src/resume/sanitize.ts` (318 lignes) + `extraction-template.ts` (114 lignes) :
- répare un JSON abîmé (`jsonrepair`), le complète avec des valeurs par défaut, convertit les types (par exemple « true » en booléen) ;
- valide, retire les éléments inexploitables et **rapporte** ce qu'il a converti ou supprimé (diagnostics) ;
- les prompts d'extraction et de sécurité se trouvent dans `ai/src/prompts/` (`parser-system.md`, `safety-system.md`, `improve-*.md`).

Utile pour l'extraction d'appels d'offres et l'import assisté par IA. **Bloqué** par les points ouverts du cahier : extraction par IA acceptable ou non pour des documents clients confidentiels, et quel hébergement. Ne rien reprendre avant cette décision.

## 10. Pagination du PDF (idée 8)

`resume/spill.ts` (50 lignes) et `pdf/page-map.ts` (déjà dans `vendor/`, avec `extractPageMap` et `measureOverflow`) : le rendu sait dans quelle page tombe chaque section ; `spillingSections` désigne les sections à déplacer sur une nouvelle page quand le contenu déborde.

Pour CViP :
- afficher « ce CV fait N pages » dans l'aperçu d'une version ;
- avertir quand une section est coupée en bas de page ;
- éventuellement imposer 1 ou 2 pages à un modèle.

À vérifier : que le moteur appelé par `renderCvPdf` expose bien le plan des pages sans modifier `vendor/`.

## 11. Statistiques de consultation (idée 9)

`resume/sharing.ts` contient `summarizeViews`, `formatTimeSince`, `DailyStat` (vues et téléchargements par jour). Ces fonctions agrègent par CV public ; CViP trace **par destinataire** (date, téléchargement, appareil). On ne reprend que l'idée d'agrégation par jour pour les « statistiques de consultation » du lot 3. Le reste de ce fichier (adresses publiques par identifiant, domaine `.cv`) ne s'applique pas.

## 12. Mots-clés d'une offre vs un CV (idée 10)

`resume/ats-pdf/jd/` (déjà dans `vendor/`) : normalisation, découpage en mots, racines (stemmer `wink-porter2`), n-grammes, mots vides, alias et appariement. Il sert à comparer une offre d'emploi à un CV.

Intérêt pour les appels d'offres (§3.4) : première version du rapprochement **sans IA**. Limites : racines et mots vides conçus pour l'anglais ; les exigences de CViP doivent surtout être rattachées au **référentiel de compétences** (marquées obligatoire ou souhaitable, avec un poids), ce qui est plus fiable qu'un appariement de mots. À évaluer au lot 3, seulement comme complément.

`import/src/job-posting.ts` (lecture d'une offre depuis une page web, données structurées `JobPosting`) ne s'applique pas : les appels d'offres arrivent en PDF, Word, texte ou e-mail.

## 13. Codes de secours MFA (idée 11)

`auth/src/backup-codes.ts` (30 lignes) : alphabet de 28 caractères sans ambiguïté à l'impression (pas de 0/O, 1/I/L, 8/B), deux groupes de cinq (`K7QXM-4PZR2`), dix codes. Utile **si** la MFA TOTP est retenue (recommandée au cahier, obligatoire ou non à décider). Rien d'autre à prendre côté authentification : CViP a déjà son verrouillage par couple (adresse, compte) et ses mots de passe provisoires.

## 14. Export Word (idée 12, hors cahier)

`packages/docx` (et `odt`) génèrent un `.docx` à partir du CV. Le cahier ne prévoit que HTML et PDF. En pratique, un commercial d'ESN doit souvent livrer un fichier Word modifiable pour répondre à un appel d'offres. **À proposer aux commerciaux avant tout travail** ; si oui, c'est un chantier à part (L) et une évolution du cahier à signaler.

## 15. Écartés

Fonctions de reactive-resume sans objet pour une ESN : import LinkedIn, lettres de motivation, `career-*` (parcours, offres, entretiens), suivi de candidatures, adresses publiques par pseudo et domaine `.cv`, authentification sociale (OAuth), assistant de conversation général.

## 16. Contraintes de reprise

- **Licence MIT** : garder la `LICENSE` de reactive-resume tant qu'une part substantielle du code est conservée (déjà le cas dans `vendor/`). Reprendre un fichier tel quel dans `src/` oblige à y mettre la mention de licence.
- **Dépôt public** : aucune donnée réelle dans les fixtures ; vérifier celles des tests repris.
- **Conventions du dépôt** : TypeScript strict sans `any`, TSDoc en anglais (une ligne par fonction, en-tête de fichier), tests `node:test`, formatage Prettier. `vendor/` est exclu du lint et des règles de commentaires.
- **Piste « éliminer les traces »** : tout ce qu'on utilise depuis `vendor/` ne pourra plus être élagué. Pour les petits modules (diff, codes de secours), réécrire dans `src/` ; pour les gros (PDF, règles), accepter la dépendance.
- **Format stocké** : si une reprise change `CvDocument`, incrémenter `CV_DOCUMENT_FORMAT` et ajouter une migration (voir `cvip_cv_render/CLAUDE.md`).
- **E2E** : tout écran d'import ou d'export passe par un test Playwright (avec contrôle d'accessibilité axe) et un scénario Cucumber si une route est ajoutée.

## 17. Ordre proposé

1. **Diff mot à mot** et **règles de contrôle** : petits, utiles au lot 1 (versions et complétude), sans dépendance nouvelle.
2. **Import JSON Resume + export** : pose la conversion vers le modèle CViP et l'écran de relecture.
3. **Import Word/PDF** (lot 3) : prototype borné, puis lot complet.
4. **Pagination du PDF** : quand l'aperçu des versions est en place.
5. **Propositions IA, réparation des réponses LLM, rapprochement par mots-clés** : lots 3 et 4, après décision sur l'IA.
6. Codes de secours MFA et export Word : seulement si la MFA ou le besoin Word sont confirmés.

## 18. Décisions à prendre

- Où lit-on les PDF : navigateur ou serveur ? (conséquence : conservation du fichier, §3.4)
- Option de reprise de l'import : A, B ou C (§3.4) ?
- L'anglais est-il porté par l'export JSON Resume (extension `meta`) ou par un export par langue ? (§4.2)
- Règle de complétion des dates partielles à l'import (1er du mois ou 1er janvier) ? (§3.3)
- L'import extrait-il la photo ? (§3.3)
- Un export Word est-il souhaité ? (§14)
- L'IA est-elle acceptable pour les documents clients ? (§9, point déjà ouvert au cahier)

## 19. Ce que cet audit n'a pas vérifié

- Aucun code de reactive-resume n'a été exécuté ni testé ; les durées sont des estimations de lecture.
- Lus en détail : `docx-text.ts`, `zip.ts`, `level.ts`, `error.ts`, `pdf-geometry.ts`, début de `plain-text.ts` (jusqu'à la ligne 200) et de `pdf-lines.ts` (en-tête, liste des fonctions), `json-resume.tsx` en entier, début de `review.ts`, `word-diff.ts` (début), `sharing.ts` et `spill.ts` (début), `backup-codes.ts` (début).
- Seulement survolés (en-têtes et noms des fonctions) : `proposals.ts`, `patch.ts`, `ats/rules.ts`, `sanitize.ts`, `ats-pdf/jd/*`.
- Non lus : `schema/resume/period.ts` (analyse des dates), `packages/docx`, les fixtures de test, le corps de `pdf-lines.ts`, la présence d'un export JSON Resume dans `export-sections.ts`.
- Côté CViP : lus `cv-document.ts`, `MasterCv.ts` et le cahier des charges ; pas les services ni les migrations.
