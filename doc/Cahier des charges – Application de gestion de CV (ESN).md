# Cahier des charges – Application de gestion de CV (ESN)

Oct 27, 2026

## 1. Contexte et objectifs

L'ESN a besoin d'un outil unique pour tenir à jour les CV de ses consultants, produire des versions adaptées à chaque appel d'offres et les partager aux clients par lien sécurisé. L'outil sert aussi de référentiel clients / projets / missions pour savoir qui travaille où. L'ESN compte aujourd'hui une cinquantaine de consultants et 2 à 3 commerciaux, sur une seule agence.

**Objectifs mesurables**

- Un CV à jour par consultant, maintenu par le consultant lui-même.
- Réduire le temps de préparation d'un CV adapté à une proposition commerciale (cible à fixer, ex. moins de 15 min).
- Partager un CV à un prospect sans envoi de fichier Word/PDF, avec contrôle d'accès et traçabilité des consultations.
- Alimenter automatiquement la rubrique « Expériences » des CV à partir des missions réalisées dans l'ESN.
- Disposer d'une vue fiable des missions en cours et de la disponibilité (intercontrat) des consultants.

**Hors périmètre (à confirmer)** : facturation, temps passés (CRA), paie, recrutement / ATS, gestion des congés.

**Hors périmètre (décidé)** : envoi d'e-mails automatiques (notifications, relances, rappels). Les informations à porter à l'attention des utilisateurs sont affichées dans l'application.

## 2. Acteurs et rôles

Cinq profils d'utilisateurs internes, plus le client externe qui consulte un CV partagé sans compte dans l'application.

| Rôle | Peut faire | Ne peut pas faire |
| --- | --- | --- |
| Consultant (collaborateur) | Mettre à jour son CV maître ; voir ses missions ; voir les versions commerciales de son CV | Voir les CV des autres ; partager son CV à un client |
| Commercial / Business manager | Rechercher des consultants ; créer et modifier des versions de CV ; générer des liens de partage ; gérer clients, projets, missions | Modifier le CV maître d'un consultant |
| Manager / Responsable d'agence | Voir les CV et missions de son équipe ; valider les CV (si workflow de validation) | Administrer l'application |
| RH | Créer / désactiver les comptes collaborateurs ; voir tous les CV ; gérer les référentiels (compétences, diplômes) | Gérer les clients et missions (à confirmer) |
| Administrateur | Paramétrage, rôles, modèles de CV, charte graphique, journaux d'audit | — |
| Client / prospect (externe) | Consulter un CV partagé via son lien personnel + mot de passe, pendant la durée de validité du lien ; télécharger en PDF (option) | Tout le reste |

## 3. Exigences fonctionnelles

L'application s'articule autour de cinq modules ; le principe central est un **CV maître** par consultant, dont les commerciaux dérivent des **versions** adaptées, qui sont ensuite **partagées** par lien.

### 3.1 CV maître du consultant

1. Rubriques du CV :
   1. Identité et titre (prénom, nom ou initiales, titre du CV, années d'expérience, photo optionnelle).
   2. Synthèse (accroche).
   3. Compétences techniques et fonctionnelles, avec niveau (ex. 1 à 5) et années de pratique ; leur catégorie vient de la liste du référentiel (§3.5.2) et regroupe les compétences sur le CV. Le consultant ordonne ses compétences et ses catégories.
   4. Expertise IA : usage professionnel de l'IA par le consultant (outils, pratiques, gains obtenus en mission), rubrique propre du CV.
   5. Langues avec niveau (CECRL A1–C2).
   6. Formation initiale (diplôme, établissement, année).
   7. Formations continues et certifications (organisme, date d'obtention, date d'expiration).
   8. Expériences : missions ESN (alimentées depuis le module Missions, §3.4.4) et expériences antérieures saisies librement ; chaque expérience porte son type (mission ESN ou expérience antérieure), présenté dans deux rubriques distinctes du CV, que le consultant ordonne. Une expérience antérieure a une date de fin et peut porter la mention « Alternance » ou « Stage ». Le consultant peut ajouter une mission ESN absente du module Missions, passée ou en cours.
   9. Secteurs d'activité, centres d'intérêt (option).
2. Saisie assistée : référentiel de compétences avec autocomplétion pour éviter les doublons (« React » / « ReactJS ») ; la recherche indique les compétences déjà présentes dans le CV. Une compétence introuvable se crée à la volée : elle rejoint le CV tout de suite, et les RH la vérifient ou la fusionnent ensuite. Le consultant lui choisit une catégorie dans la liste, ou indique qu'il ne sait pas ; il ne crée pas de catégorie.
3. Import d'un CV existant (Word / PDF) pour l'amorçage, avec extraction automatique à relire (option, lot 2).
4. Indicateur de complétude et date de dernière mise à jour ; un CV ni modifié ni confirmé pendant un délai en jours, réglé par l'administrateur (180 jours au départ), est signalé comme à mettre à jour dans l'application (pas de relance par e-mail).
5. Historique des modifications du CV maître.
6. Workflow de validation par le manager avant publication (à confirmer).

### 3.2 Versions commerciales du CV

1. Un commercial crée une version à partir du CV maître d'un consultant, éventuellement rattachée à un client choisi dans la liste des clients (non archivés). Ce client se change tant que la version n'est pas envoyée ; le consultant en voit le nom, le CV partagé ne le montre jamais.
2. Dans une version, il peut : masquer ou réordonner des rubriques et des expériences, réécrire le titre, la synthèse, l'expertise IA, le texte des expériences, les secteurs d'activité et les centres d'intérêt, choisir et ordonner les compétences et leurs catégories, choisir jusqu'à 3 catégories de compétences adaptées à l'appel d'offres (présentées en tuiles chiffrées sous le profil, après l'expérience globale déduite des années d'expérience), anonymiser (initiales à la place du nom, pas de photo).
3. Choix de la langue (FR / EN) et du modèle de mise en page.
4. Une version est un instantané : si le CV maître change ensuite, la version n'est pas modifiée automatiquement ; un indicateur signale les écarts (CV maître modifié, ou compétence renommée, fusionnée ou recatégorisée dans le référentiel). Un écart est ce que le CV maître a changé, pas ce que le commercial a réécrit, masqué ou réordonné dans la version. Le commercial les tranche un par un, ou tous à la fois : « reprendre » met la valeur du CV maître dans la version, « garder ma version » écarte ce changement, qui ne revient que si le CV maître change de nouveau au même endroit. Un ajout écarté est donc proposé à nouveau, en entier, s'il est ensuite modifié dans le CV maître. Ce choix ne vaut que pour la version où il est fait : les autres versions gardent leur proposition. Les autres choix du commercial ne bougent pas : textes réécrits, rubriques et expériences masquées ou réordonnées, choix et ordre des compétences et des catégories, catégories présentées en tuiles, anonymisation.
5. Statuts d'une version : brouillon, prête, envoyée, archivée. Une version envoyée ou archivée ne se modifie plus et ne se resynchronise pas : le client garde ce qu'il a reçu ; pour envoyer une version corrigée, le commercial la duplique (la copie repart en brouillon), puis la partage. Une version envoyée peut encore être renommée, archivée et partagée à d'autres destinataires. Archiver une version révoque ses liens, et une version archivée ne se partage plus. Seule une version archivée se supprime, après confirmation : la suppression est définitive et efface aussi ses partages, leurs destinataires et l'historique des consultations.
6. Duplication d'une version existante, sous un nom et pour un client au choix.

### 3.3 Génération HTML et partage client

1. Rendu HTML du CV (maître ou version) selon un modèle à la charte de l'ESN, responsive, imprimable.
2. Export PDF depuis le rendu HTML ; téléchargement activable ou non pour chaque lien ; sur un lien partagé, filigrane portant le nom et l'e-mail du destinataire et la date, répété en biais par-dessus tout le contenu de chaque page. Le consultant télécharge le PDF de son CV maître, sans filigrane.
3. Création d'un partage rattaché à un client : le commercial saisit un ou plusieurs destinataires nommés (nom, e-mail). L'application génère pour chacun un **lien personnel** (URL unique non devinable) et un **mot de passe**. Le commercial transmet lui-même le lien et le mot de passe par le canal de son choix (sa messagerie, téléphone, plateforme d'achat) ; l'application n'envoie aucun e-mail. Le lien et le mot de passe peuvent être transmis par deux canaux distincts. Avant la saisie du mot de passe, la page ne montre du partage que les initiales du destinataire et la date de fin de l'accès.
4. Durées : accès maintenu quelques jours sur le même appareil après saisie du mot de passe ; expiration du partage à la date fixée par le commercial (30 jours par défaut, 90 au plus). Un partage encore ouvert se prolonge de 7, 15, 30 jours ou d'une durée au choix, jusqu'à 90 jours à partir du jour même, et reçoit de nouveaux destinataires ; les liens et mots de passe déjà transmis ne changent pas.
5. Transfert interne chez le client : un lien personnel ne doit pas être retransmis. Un collègue qui a besoin du CV utilise « Demander un accès » sur la page (nom, e-mail, société) ; le commercial valide ou refuse la demande dans l'application, et transmet lui-même le nouveau lien personnel s'il la valide. La demande est possible depuis un lien valide ou expiré, pas depuis un accès retiré ; tous les commerciaux et administrateurs peuvent la traiter. Retirer un accès refuse automatiquement les demandes en attente faites depuis cet accès ; couper le partage, archiver la version ou désactiver le consultant refuse toutes les leurs. D'une demande refusée, l'application ne garde que la date, qui l'a refusée et la version concernée : le nom, l'e-mail et la société du demandeur sont effacés.
6. Révocation globale du partage ou ciblée sur un destinataire.
7. Traçabilité : chaque consultation est rattachée au destinataire du lien personnel utilisé (date, téléchargement, appareil). Le commercial suit dans l'application, sur chaque partage, les consultations et les demandes d'accès en attente ; aucune notification ne lui est envoyée par e-mail.
8. Possibilité de partager plusieurs CV dans un même lien (dossier de candidature pour un appel d'offres) — à confirmer.
9. Mention de confidentialité sur le rendu partagé.
10. Encart « Ingénieur d'affaires » sur le CV envoyé à un client : nom, e-mail et téléphone du commercial qui l'a partagé (à défaut, de l'auteur de la version), saisis sur son compte ; jamais sur le CV maître.

### 3.4 Clients, projets et missions

1. **Clients** : raison sociale, SIRET, secteur (référentiel des secteurs des CV), adresse (adresse, code postal, ville, pays), domaine e-mail, responsable d'affaires (le commercial qui suit le client, par défaut celui qui l'a créé), règle de présentation sur les CV et contacts (nom, fonction, e-mail, téléphone). La règle vaut « citable » (le nom du client apparaît), « anonymisé » (un libellé le remplace, par exemple « Banque régionale », obligatoire dans ce cas) ou « non citable » (le client n'est pas mentionné) ; elle s'applique à toutes les missions chez ce client. Liste et fiche réservées aux commerciaux et aux administrateurs ; un consultant qui ajoute une mission absente (§3.4.4) choisit le client par son nom, sans accès au reste de sa fiche. Un client ne se supprime pas : il s'archive (il quitte la liste, sa fiche et ses contacts ne se modifient plus, son nom et son SIRET restent réservés) et se restaure. Les contacts sont des données personnelles : supprimés avec leur fiche.
2. **Projets** : rattachés à un client ; intitulé (unique chez ce client), description, contexte technique (compétences du référentiel), dates. Un projet est à venir, en cours ou terminé d'après ses dates. Créés et modifiés par les commerciaux et les administrateurs ; un projet ne se supprime que s'il n'a aucune mission.
3. **Missions** : une mission est la participation d'un consultant à un projet ; affecter un consultant à un projet crée sa mission, et un projet à plusieurs consultants a donc plusieurs missions. Le commercial saisit le rôle, le taux d'occupation (de 1 à 100 %), la date de début et la date de fin (prévue et réelle) ; le consultant complète le contexte de l'équipe, les tâches réalisées et l'environnement technique. Un consultant peut avoir plusieurs missions en même temps. Aucune donnée financière (TJM) n'est gérée.
4. Une mission alimente automatiquement l'expérience correspondante dans le CV maître du consultant dès sa date de début, avec la mention « En cours » ; sa fin réelle remplace cette mention. Le poste, le client et les dates suivent la mission, le consultant complète le reste. Si un consultant ajoute lui-même à son CV une mission en cours absente du module, les commerciaux en sont prévenus dans l'application et peuvent la créer ; elle est alors reliée à l'expérience, sans doublon et sans perdre les textes du consultant.
5. Vue « missions en cours » par consultant, par client et globale ; vue des consultants en intercontrat ou dont la mission se termine dans les N semaines.
6. Recherche multicritère de consultants : compétences, niveau, disponibilité, localisation, langues, secteur déjà pratiqué.

#### Import d'appels d'offres et rapprochement avec les profils

1. Import d'un appel d'offres rattaché à un client (et, le cas échéant, à un projet) : PDF, Word, texte collé ou e-mail — format à définir.
2. Extraction des exigences : compétences techniques et fonctionnelles, niveau ou années d'expérience attendus, certifications, langues, secteur, localisation, date de démarrage, durée, nombre de profils. Extraction assistée (analyse automatique, éventuellement par IA), puis relecture et correction par le commercial.
3. Chaque exigence est rattachée au référentiel de compétences et marquée obligatoire ou souhaitable, avec un poids.
4. Rapprochement : score d'adéquation par consultant (couverture des exigences obligatoires, puis souhaitables), filtrable par disponibilité à la date de démarrage.
5. Vue comparative exigences × consultants présélectionnés : exigence couverte, partielle ou manquante, avec l'écart (ex. 2 ans demandés, 1 an déclaré).
6. Depuis un consultant retenu, création directe d'une version de CV adaptée à l'appel d'offres (compétences demandées choisies et placées en premier), puis partage au client.
7. Suivi : statut (en analyse, répondu, gagné, perdu) et consultants proposés ; un appel d'offres gagné se transforme en projet et missions.

### 3.5 Administration

1. Gestion des comptes et des rôles ; authentification propre à l'application (e-mail + mot de passe), indépendante du SSO de l'entreprise : le compte est créé par un RH ou un administrateur, qui obtient un mot de passe provisoire généré par l'application et le transmet lui-même à l'utilisateur ; celui-ci doit le changer à la première connexion. En cas d'oubli, un RH ou un administrateur réinitialise le mot de passe de la même façon. L'application n'envoie aucun e-mail. Un RH ou un administrateur peut corriger l'e-mail, qui est l'identifiant de connexion.
2. Gestion des référentiels : compétences, catégories de compétences, niveaux, certifications, secteurs. Les catégories forment une liste gérée par les RH et les administrateurs ; elles se renomment et se fusionnent, et ne se suppriment que vides.
3. Gestion des modèles de CV (HTML/CSS) et de la charte graphique.
4. Désactivation d'un consultant qui quitte l'ESN, avec règles de conservation et d'anonymisation. La durée de conservation, en jours, est réglée par l'administrateur (30 jours au départ) et annoncée à la désactivation ; aucune suppression n'est automatique.
5. Journal d'audit des actions sensibles (partages, consultations, exports, suppressions).

## 4. Modèle de données

Le CV maître est l'entité pivot : il appartient à un consultant, se décompose en rubriques et sert de source aux versions commerciales, elles-mêmes partagées par des liens dont chaque consultation est tracée.

&#91;embedded content: modèle de données · 14 entités\]

La mission relie un consultant à un projet : un projet a plusieurs consultants par autant de missions, et un consultant plusieurs missions (successives ou simultanées). Un lien de partage contenant plusieurs CV impliquerait une relation n – n entre liens et versions (voir points à éclaircir).

Un appel d'offres, rattaché à un client, porte ses exigences, chacune liée au référentiel de compétences. Une proposition associe un consultant à un appel d'offres, avec son score d'adéquation et la version de CV envoyée ; un appel d'offres gagné donne naissance à un projet.

## 5. Exigences non fonctionnelles

Les CV sont des données personnelles : la sécurité des liens de partage et la conformité RGPD sont les deux exigences structurantes.

**Sécurité**

- Authentification des utilisateurs internes gérée par l'application, sans dépendance au fournisseur d'identité de l'entreprise : identifiant e-mail + mot de passe haché (Argon2id ou bcrypt), politique de robustesse des mots de passe, limitation des tentatives et verrouillage temporaire, réinitialisation par un RH ou un administrateur avec mot de passe provisoire à durée limitée et changement obligatoire à la première connexion, expiration de session et déconnexion ; MFA (TOTP) recommandée.
- Seuls les comptes actifs peuvent se connecter ; la désactivation d'un compte invalide ses sessions en cours et, pour un consultant, désactive aussi sa fiche et révoque les partages actifs de ses versions (les liens répondent « n'est plus disponible » ; la réactivation ne les rouvre pas). Un consultant désactivé quitte la liste par défaut (les RH et l'administrateur le retrouvent avec un filtre) ; ses versions restent lisibles mais ne se créent, ne se modifient, ne se dupliquent ni ne se partagent plus, jusqu'à la réactivation du compte.
- Contrôle d'accès par rôle (RBAC) appliqué côté serveur sur chaque requête.
- Liens de partage : un jeton aléatoire d'au moins 128 bits par destinataire, mot de passe généré et haché, limitation des tentatives, expiration par défaut (ex. 30 jours), pas d'indexation par les moteurs de recherche (`noindex`).
- HTTPS partout, chiffrement des données au repos, sauvegardes quotidiennes chiffrées.

**RGPD**

- Base légale du traitement et information des collaborateurs (mention dans la politique de confidentialité interne, registre des traitements).
- Minimisation : pas de date de naissance, d'adresse personnelle ni de situation familiale dans le CV par défaut ; photo facultative.
- Le consultant voit dans l'application à qui son CV a été partagé (client, date, destinataires), sans notification par e-mail ; droits d'accès, de rectification et de suppression.
- Durées de conservation définies : CV d'un collaborateur parti, liens expirés, journaux de consultation.
- Hébergement en UE.

**Performance et disponibilité**

- Affichage d'un CV partagé en moins de 2 s ; génération PDF en moins de 5 s.
- Disponibilité cible 99,5 % en heures ouvrées.
- Volumétrie de référence : environ 50 consultants, 2 à 3 commerciaux, 1 agence ; nombre de versions et de partages par mois à confirmer. Ce volume ne pose aucune contrainte de performance particulière.

**Ergonomie et accessibilité**

- Interface en français, CV générés en français et en anglais.
- Utilisable sur mobile pour la mise à jour du CV par le consultant.
- Rendu partagé conforme RGAA / WCAG 2.1 AA pour la lecture.

## 6. Architecture technique proposée

Une application web classique suffit : une API unique, une interface interne derrière l'authentification de l'application et des pages de CV partagés rendues côté serveur, isolées du reste.

&#91;embedded content: architecture cible · web interne, page publique, API, 4 services\]

- **Stack indicative** : front React ou Vue ; back-end Node.js (NestJS), Java (Spring) ou PHP (Symfony) selon les compétences internes ; PostgreSQL ; stockage objet S3-compatible ; génération PDF par navigateur headless (Playwright / Puppeteer).
- **Modèles de CV** : gabarits HTML/CSS versionnés, un même gabarit sert au rendu web et au PDF.
- **Pages partagées** : sous-domaine dédié, sans accès à l'interface interne, en-tête `noindex`, limitation de débit.
- **Hébergement** : cloud en UE (OVHcloud, Scaleway, Azure France…), environnements recette et production séparés.

### Format de stockage du CV maître

Le CV maître est stocké en données structurées dans la base ; aucun fichier Word ou PDF n'est conservé comme source. Le HTML et le PDF sont des sorties générées à la demande à partir des gabarits.

| Donnée | Format de stockage | Raison |
| --- | --- | --- |
| Consultant, compétences (liées au référentiel, avec niveau), langues, formations, certifications, expériences | Tables relationnelles PostgreSQL | Recherche multicritère, liens avec les missions, cohérence du référentiel |
| Versions commerciales | Instantané en JSONB (sélection, ordre, textes réécrits) | Version figée, comparable au maître pour signaler un écart |
| Textes libres (synthèse, description de mission) | Markdown simple ou texte enrichi limité (gras, listes) | Pas de HTML libre, qui casserait les gabarits |
| Champs traduisibles | Une valeur FR et une valeur EN par champ | CV bilingues sans dupliquer le CV |
| Échange et portabilité | Export / import au format JSON Resume | Droit à la portabilité RGPD, intégrations futures |

Les CV Word / PDF existants servent uniquement à l'amorçage : import, extraction, relecture par le consultant, puis suppression du fichier après une courte période de vérification (durée à fixer).

## 7. Lotissement proposé

Un MVP centré sur le CV maître, les versions et le partage permet de mettre l'outil entre les mains des commerciaux rapidement ; les missions et la recherche avancée viennent ensuite. Les durées ci-dessous sont indicatives pour une petite équipe (2 développeurs) et à recaler après chiffrage.

| Lot | Contenu | Durée indicative |
| --- | --- | --- |
| Lot 1 – MVP | Comptes et rôles, authentification (connexion, mot de passe provisoire, réinitialisation par RH / administrateur) ; CV maître ; versions commerciales ; rendu HTML + PDF ; liens de partage (lien personnel + mot de passe par destinataire, demande d'accès, révocation) ; un modèle de CV | 9 à 11 semaines |
| Lot 2 – Missions | Clients, projets, missions multi-consultants ; alimentation automatique des expériences ; vue missions en cours et intercontrats | 4 à 6 semaines |
| Lot 3 – Productivité | Recherche multicritère ; import d'appels d'offres et rapprochement avec les profils ; import de CV Word/PDF ; CV en anglais ; plusieurs modèles ; dossiers multi-CV ; statistiques de consultation | 9 à 12 semaines |
| Lot 4 – Options | Workflow de validation ; intégrations (CRM, SIRH) ; aide à la rédaction par IA | À définir |

## 8. Points à éclaircir

Ces questions conditionnent le modèle de données ou le chiffrage ; les cocher au fur et à mesure qu'une décision est prise.

**Périmètre et volumétrie**

- [ ] Croissance attendue sur 3 ans (aujourd'hui une cinquantaine de consultants, 2 à 3 commerciaux, 1 agence) ? Ouverture d'autres agences envisagée ? pas de croissance à prendre en compte (pas d'ouverture d'agence)
- [x] Construire en interne ou évaluer d'abord les solutions du marché (logiciels de dossiers de compétences pour ESN) ? **Décision : développement en interne.**
- [ ] Budget et date de mise en service souhaitée ?
- [ ] Faut-il reprendre les CV existants (format, nombre) ?

**CV maître**

- [ ] Le consultant peut-il tout modifier seul, ou faut-il une validation manager / RH avant usage commercial ?
- [ ] Liste définitive des rubriques ; photo autorisée ou non ?
- [x] Référentiel de compétences imposé (liste fermée) ou saisie libre normalisée a posteriori ? **Décision : saisie libre, vérifiée ensuite par les RH ; seules les catégories forment une liste fermée (§3.1.2, §3.5.2).**
- [ ] Échelle des niveaux de compétence (1–5, débutant / confirmé / expert…) ?
- [ ] CV bilingue FR/EN : traduction saisie par le consultant, par le commercial, ou assistée ?

**Versions commerciales**

- [ ] Un commercial peut-il modifier le contenu factuel (dates, compétences) ou seulement sélectionner, réordonner et reformuler ?
- [ ] Le consultant doit-il voir, voire valider, les versions faites à partir de son CV ?
- [x] Une version doit-elle se mettre à jour quand le CV maître change, ou rester figée (instantané) ? **Décision : figée ; le commercial reprend ou garde chaque écart, tant qu'elle n'est pas envoyée (§3.2.4).**
- [x] Une version déjà partagée peut-elle encore être modifiée ? **Décision : non ; une version envoyée ou archivée se duplique pour être corrigée et renvoyée par un nouveau lien. Archiver une version révoque ses liens et empêche de la partager (§3.2.5).**
- [ ] Faut-il rattacher une version à une opportunité / un appel d'offres ? Existe-t-il un CRM à connecter ?

**Partage client**

- [x] Mode d'accès des lecteurs clients ? **Décision : pas d'envoi de code par e-mail ; lien personnel + mot de passe par destinataire, transmis par le commercial.**
- [ ] Durée de validité par défaut et maximale d'un lien, durée de maintien de l'accès sur un appareil, durée de conservation des journaux de consultation ?
- [ ] Le client peut-il télécharger le PDF, ou seulement consulter en ligne ?
- [ ] Anonymisation par défaut pour les prospects (initiales, sans photo) ?
- [ ] Partager plusieurs CV dans un même lien (dossier de réponse) ?
- [x] Quelles notifications le commercial veut-il recevoir (première consultation, nouveau lecteur, demande hors domaine) ? **Décision : aucune notification par e-mail ; ces événements sont consultables dans l'application.**

**Clients, projets, missions**

- [ ] Ces données existent-elles déjà ailleurs (CRM, ERP, outil de CRA) ? Si oui, laquelle fait foi et faut-il synchroniser ?
- [x] Une mission = un bon de commande, ou une affectation d'un consultant ? Un consultant peut-il être sur deux missions en même temps (temps partiel) ? **Décision : une mission est l'affectation d'un consultant à un projet ; un consultant peut être sur plusieurs missions en même temps (§3.4.3).**
- [x] Faut-il gérer le taux d'occupation (%), le TJM ou d'autres données financières ? (sensibles : à cloisonner) **Décision : le taux d'occupation seulement, par mission ; aucune donnée financière.**
- [x] Les missions d'un client confidentiel doivent-elles être anonymisées dans les CV (« grand compte bancaire ») ? **Décision : règle par client (citable, anonymisé avec un libellé, non citable), saisie sur sa fiche (§3.4.1).**
- [ ] Faut-il gérer les sous-traitants / freelances en plus des salariés ?
- [ ] Appels d'offres : sous quels formats arrivent-ils (PDF, Word, plateformes d'achat public, portails clients) et en quel volume par mois ?
- [ ] Une extraction automatique par IA est-elle acceptable au regard de la confidentialité des documents clients ? Si oui, avec quel hébergement ?
- [ ] Règles du score d'adéquation : poids des exigences obligatoires et souhaitables, prise en compte des formations en cours et de l'auto-évaluation du consultant ?

**Technique et conformité**

- [ ] MFA obligatoire pour tous les utilisateurs internes, ou seulement pour les rôles à privilèges (administrateur, RH) ?
- [ ] Contraintes d'hébergement (cloud UE, on-premise, SecNumCloud) ?
- [ ] Charte graphique et modèles de CV existants à reproduire ?
- [ ] Durées de conservation des CV des collaborateurs partis et des journaux de consultation ? Avis du DPO ?
- [ ] Qui maintiendra l'application après livraison (équipe interne, prestataire) ?
