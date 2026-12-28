# Maquettes – CVthèque XPEHO

Maquettes des écrans de l'application. Base : artefact claude.ai « CVthèque XPEHO – maquettes » (version du 2026-10-26), révisée le 2026-11-18 pour couvrir les écarts avec le cahier des charges.

- `prototype/` : prototype cliquable de la refonte, **référence actuelle pour l'interface** (voir ci-dessous).
- `captures/` : rendu PNG de chaque écran (1440 px de large, page entière).
- `sources/` : fichiers HTML (styles inline) et `canvas.json` (disposition du canevas). Ils s'ouvrent directement dans un navigateur ; la référence à `support.js` (runtime de l'outil de design, non fourni) peut être ignorée.

Le [cahier des charges](../Cahier%20des%20charges%20–%20Application%20de%20gestion%20de%20CV%20(ESN).md) reste la référence fonctionnelle : en cas d'écart, il fait foi.

## Prototype de la refonte, 2026-12-22 (CVIP-141)

Validé le 2026-12-22, il **remplace les captures et les sources** : en cas de différence entre elles et lui, suivre le prototype pour l'apparence, les textes et le comportement. Pour les règles métier, le cahier des charges fait foi.

Pour l'ouvrir : `prototype/index.html` dans un navigateur, avec un accès à Internet (polices et icônes). Le menu « Vous êtes » change de rôle, « Plan des écrans » ouvre directement un écran ou une fenêtre, « Voir sur téléphone » montre la version mobile, « Recommencer » remet les données de départ. Toutes les données sont fictives.

| Fichier | Contenu |
| --- | --- |
| `cv.js`, `cv.css` | Feuille du CV, éditeur de version, « Mon CV », Parcours, Compétences, Formations et langues, Profil |
| `screens.js` | Consultants, appels d'offres, missions, clients et projets, partages, comptes, référentiels, réglages, pages du client externe |
| `nav.js` | Barre latérale, recherche, accueil de chaque rôle et ses tâches « À traiter » |
| `modals.js` | Fenêtres et confirmations, avec leurs textes |
| `data.js` | Données fictives |
| `core.js`, `style.css` | État, glisser-déposer, champs, styles communs |

Ce code est un modèle à regarder, pas à reprendre : l'application est en Vue 3, TypeScript et SCSS. Certains écrans dessinés ne sont pas dans le MVP (appels d'offres, journal, comparaison…) : le périmètre est celui des tickets Jira.

### Écarts de l'éditeur de version livré, 2026-12-23 (CVIP-43, CVIP-44, CVIP-109, CVIP-131, CVIP-140)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| Statut | « Envoyée », là où le prototype dit « Partagée » | Terme du cahier des charges, §3.2.5 |
| Consultations d'un destinataire | « 3 consultations », là où le prototype dit « 3 visites » | Même mot que « Mon CV » et le cahier des charges, §3.3 |
| Liens à transmettre | Mots de passe masqués jusqu'à « Afficher » ; liens encore consultables tant que « J'ai tout transmis » n'est pas cliqué | Un écran partagé ou une fermeture trop rapide ne doit ni montrer ni perdre un mot de passe |
| Écarts avec le CV maître | « Garder ma version partout » à côté de « Reprendre tout » | Le cahier des charges (§3.2.4) permet de trancher tous les écarts à la fois, dans les deux sens |
| Version envoyée ou archivée | Menu « … » (renommer, télécharger, partager à d'autres destinataires, supprimer une version archivée), nombre de pages et écarts avec le CV maître, à reprendre dans une copie | Ces actions existent sans passer par une copie |
| Titre et synthèse, Formations | « Afficher la synthèse », et une case pour les formations, les certifications et les langues | Réglages déjà enregistrés dans les versions existantes |
| Textes | Boutons Gras, Italique et Liste à puces au-dessus des textes longs | Mise en forme déjà présente dans les CV |
| Feuille | Limite estimée de chaque page (« Page 2 ») | Voir ce qui déborde sans produire le PDF |
| Rubrique vide | « Vide » à côté du titre | Une rubrique sans contenu ne figure pas sur le CV |
| Destinataires | « Nom » et « E-mail » écrits au-dessus des champs | RGAA, critère 11.1 : une étiquette visible |
| Confirmations | Le focus va au bouton sans risque, et non à la croix | Entrée ne déclenche rien d'irréversible |
| Client et expériences | Noms sans lien vers leur aperçu | L'aperçu rapide des fiches n'est pas livré |

### Écarts des consultants, des partages et des pages client livrés, 2026-12-23 (CVIP-33, CVIP-46, CVIP-47, CVIP-101, CVIP-113)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| Consultants et fiche | Sans disponibilité, taux de CV complété, cases de comparaison et appels d'offres | CVIP-54, CVIP-20 ou hors MVP |
| Fiche | Badge « CV maître modifié depuis » ; « Modifiée le » aussi pour une version envoyée ; boutons d'un partage au-dessus de ses destinataires | L'écart reste visible sans ouvrir la version ; même carte que « Partages » |
| Statut et consultations | « Envoyée » et « consultations » | Mêmes termes que l'éditeur de version |
| Prolonger, partager | « Autre durée » en plus des durées proposées ; durées trop longues barrées | 90 jours au plus à partir du jour même |
| À traiter | Aussi en haut de « Partages » | Une demande se traite également là où sont les liens |
| Demande d'accès | Nom de la personne dont le lien a servi et du commercial qui a partagé ; refus confirmé, sans « Annuler » | Savoir à qui parler ; les coordonnées sont effacées au refus |
| Donner l'accès | « Jusqu'au 05/01/2027, comme les autres » au lieu de « Jusqu'à la même date que les autres, le 05/01 » | La date reste lisible sur téléphone |
| Liens à transmettre | « Copié » s'affiche sur le bouton lui-même pendant 2,5 s | La confirmation est là où l'on vient de cliquer |
| Qui a reçu mon CV | Nom du consultant absent des titres ; « Qui a reçu » dans la barre du téléphone, là où le prototype dit « Partages » | C'est toujours le sien ; le texte visible doit faire partie du nom accessible (WCAG 2.5.3) |

### Écarts de l'espace du consultant livré, 2026-12-23 (CVIP-120, CVIP-145, CVIP-146)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| Mon CV | La feuille est celle du PDF : tuile « Expérience globale », « Expertise IA » à sa place dans le gabarit ; Délai de mise à jour en jours, réglé dans « Réglages » | Un seul rendu du CV |
| Photo | Absente de la feuille et du « Profil » | CVIP-108, reportée |
| Boutons désactivés de l'en-tête | Fond blanc et bordure visible au lieu du gris du prototype | Sur le fond de page, on ne les voyait pas |
| Expertise IA | Saisie dans « Profil », sous la synthèse ; « Mon CV » ne se saisit plus et montre le CV enregistré | Demandé à la recette : « Mon CV » sert à lire, chaque saisie a sa page |
| Profil | « Ville (facultative) » ajoutée sous « Prénom et nom », son aide derrière une icône « i », proposée parmi les villes déjà saisies ; « Prénom et nom » en lecture seule | La liste des consultants filtre par ville ; le nom vient du compte |
| Profil, secteurs et textes | Pastilles à cocher, avec une aide « i », au lieu d’un texte séparé par des virgules ; boutons Gras, Italique et Liste à puces | Les secteurs sont un référentiel ; mise en forme déjà présente dans les CV |
| Parcours, saisie | Mois et année dans deux champs ; « J'y travaille toujours » sur une mission seulement ; compétences choisies dans le référentiel | Le champ « mois » du navigateur manque à Firefox et à Safari sur ordinateur |
| Compétences | « Dans n expériences » et l'explication du calcul repliés sous « Ce que dit mon parcours » | Usage réel de la compétence, livré avec CVIP-122, sans alourdir les lignes |
| Compétences, niveaux | Libellés des niveaux du référentiel | Les niveaux sont configurables |
| Formations et langues | Date complète des certifications ; langue choisie dans une liste ; « Vide » pour une rubrique sans rien | La date d'expiration se compare au jour près ; une langue est un code, pas un texte libre |
| Champs facultatifs | « (facultatif) » entre parenthèses, là où le prototype met une virgule | Comme dans le reste de l’application |

### Écarts des clients et des projets livrés, 2026-12-24 (CVIP-141)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| Affecter un consultant | Depuis la fiche du projet, ni choix du projet, ni « Disponible » ; les deux sont dans la fenêtre ouverte depuis « Missions » | Le projet est déjà connu |
| Dates d’une mission | Saisies au jour près, affichées « 03/2023 » ; « Fin réelle » proposée aussi en modification | La mission est enregistrée par dates |
| Recherche de clients | Par nom, secteur ou SIRET, sensible aux accents ; pas de filtre de secteur séparé | La recherche le couvre |
| Fiche client | « Client depuis » ; une coordonnée de contact est un lien ; la rubrique choisie reste d’un client à l’autre ; sous 67,5 rem (téléphone, tablette), la fiche se déplie sous la ligne du client et se replie en la retouchant, rien n’étant déplié au départ ; au-dessus, elle reste à l’écran quand la liste défile | Informations et usages déjà présents ; avec beaucoup de clients, la fiche sortait de l’écran ou se retrouvait après toute la liste |
| Textes d’un projet | Zone de texte simple, Markdown affiché sur la fiche | Saisie mise en forme hors de cette étape |
| Suppressions | Confirmées, sans « Annuler » ; « Annuler » après l’archivage d’un client seulement | Une suppression est définitive |
| Contacts | La mention « Données personnelles : à ne conserver que pour les besoins de la relation commerciale. » est gardée | Demandé : RGPD |
| Fenêtres | Un clic à côté, Échap ou la croix quittent ; après une saisie, la fenêtre demande quoi en faire | Demandé : ne rien perdre sans le dire |
| Fiche consultant | « Renommer » au menu d’une version | Demandé |
| Partage | Une version sans client qui change encore propose « Client (facultatif) » ; les contacts du client se cochent, les autres destinataires se saisissent | Demandé : une version envoyée ne change plus de client |
| Icônes | Une icône sur les boutons d’action, selon le verbe ; le tableau des référentiels reste à faire | Le tableau est refait à l’étape des référentiels |

### Écarts des missions livrées, 2026-12-28 (CVIP-60, CVIP-61, CVIP-142)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| « Mes missions » | Écran retiré, son adresse mène à Parcours | Le consultant décrit ses missions dans son CV, comme dans le prototype |
| Mission à venir | Une ligne dans Parcours l'annonce, avec sa date de début | Une mission n'entre au CV qu'à son début ; le consultant sait qu'elle est enregistrée |
| Client saisi librement | Modifiable dans la carte de la mission | Corriger une faute sans supprimer la mission |
| Créer la mission | Un début après aujourd'hui est refusé dans la fenêtre | Une mission à venir quitterait le CV du consultant, avec ses textes |
| Missions, manager | Tous les consultants, sans lien vers les projets | Les équipes n'existent pas encore (CVIP-62) ; les projets sont réservés aux commerciaux et aux administrateurs |
| Missions, barres | Un consultant sans mission est « Disponible » jusqu'au début de la suivante ; une mission dont la fin prévue est dépassée va jusqu'à aujourd'hui et le dit | Ne pas annoncer libre quelqu'un dont la mission n'est pas terminée dans CViP |

### Écarts des comptes, référentiels et réglages livrés, 2026-12-28 (CVIP-139, CVIP-141, CVIP-143, CVIP-144)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| Compte | « Prénom » et « Nom » séparés, pour un consultant seulement ; « C'est l'identifiant de connexion » sous l'e-mail | Les noms viennent de la fiche du consultant ; l'e-mail se modifie |
| Liste des comptes | Badges « Mot de passe provisoire » et « Verrouillé » ; pas de réinitialisation sur son propre compte | Informations déjà présentes ; son mot de passe se change depuis le menu du compte |
| Désactivation | La durée de conservation des réglages est annoncée, avec « rien n'est effacé automatiquement » | La suppression des données n'est pas développée (CVIP-106, CVIP-107) |
| Mot de passe | La règle complète du serveur (trois types de caractères) ; après un mot de passe provisoire, la fenêtre ne se ferme pas et propose « Se déconnecter » | La maquette ne dessine que la longueur et pas la première connexion |
| Rôles et droits | Lignes et « Oui » lus sur le serveur : clients et projets séparés, « Voir qui est en mission », « Changer les réglages » | Le tableau montre les droits réellement appliqués |
| Catégories | « Cet ordre est celui des listes de choix » : un CV garde l'ordre choisi par le consultant | Cahier des charges, §3.1.3 |
| Niveaux | Renommer et désactiver, sans les déplacer | Changer leur ordre changerait le sens des CV |
| Compétences à vérifier | Aussi en haut des « Compétences », avec leur auteur | Elles se traitent également dans le référentiel |
| Réglages | Délai de mise à jour et durée de conservation seulement | Le reste n'est pas dans le périmètre |

Ajoutés à la demande, hors prototype : une légende des couleurs dans « Missions », et sous les rôles d'un compte la raison pour laquelle « Consultant » reste coché.

### Écarts des accueils et de la recherche livrés, 2026-12-28 (CVIP-141)

| Sujet | Écran livré | Raison |
| --- | --- | --- |
| Données absentes | Ni appels d’offres (tâches, boutons « Proposer sur un appel d’offres » et « Importer un appel d’offres »), ni « Derniers évènements » chez l’administrateur, ni équipe du manager, qui voit tous les consultants | Hors MVP, journal (CVIP-10) et équipes (CVIP-62) non développés |
| Complétude du CV | Aucun pourcentage : la carte « Mon CV » donne la date du CV et les rubriques à remplir ; chez le manager, « CV les plus anciens » remplace « CV les moins complets » | CVIP-20 n’est pas développé ; rien n’est inventé |
| Compétences semblables | Les tâches portent sur les compétences à vérifier ou sans catégorie | La détection des doublons n’est pas développée |
| Compte jamais ouvert | « Le mot de passe provisoire de … a expiré » | Le serveur ne sait pas si un compte a été ouvert, il connaît l’expiration |
| Lien bloqué | Signalé 24 heures, et retiré si le destinataire réessaie après le blocage | Le serveur ne garde que le blocage en cours ou le dernier |
| « Me le rappeler demain » | Retenu dans le navigateur, pas sur le compte | Aucune donnée nouvelle à enregistrer sur le serveur |
| Noms dans les tâches | Restent sans lien : la société qu’un demandeur a saisie, un client écrit à la main par un consultant, et le projet d’une mission à décrire | Aucune fiche ne leur est rattachée, ou son identifiant n’est pas lu |
| « À traiter » | Vingt tâches, puis « Afficher plus de tâches » ; le sous-titre et le compteur gardent le total | Le prototype les montre toutes ; avec des centaines, la page ne se lit plus |
| « Disponibles ou bientôt libres » | Trois consultants disponibles au plus, puis les deux prochains libres, et « Voir tous » vers « Missions » | Le prototype les nomme tous ; une ESN en a trop pour un bloc latéral |
| « Reprendre une version » | Cinq versions au plus, et « Voir tous » vers « Consultants » | Aucune page ne liste les versions de tous les consultants ; chacun a les siennes |
| « Créer » et certaines réponses | Mènent à l’écran concerné et y ouvrent la fenêtre ; « Ajouter une compétence » mène à « Compétences » et met le curseur dans la saisie, sans fenêtre | Une seule fenêtre par action, celle de son écran ; la saisie d’une compétence est déjà sur la page |
| Nouvelle version depuis « Créer » | La fenêtre demande le consultant | Elle n’est ouverte depuis aucune fiche |
| Barre du téléphone | « Compétences » en entier, là où le prototype dit « Compét. » | Le texte visible doit faire partie du nom accessible (WCAG 2.5.3) |
| Recherche au téléphone | Un bouton pour fermer | Un téléphone n’a pas de touche Échap |

Le prototype ne dessine qu’un rôle à la fois. Pour un compte à plusieurs rôles, les tâches et les blocs se cumulent sans doublon, et l’en-tête garde un seul bouton : « Nouveau compte » pour qui gère les comptes, « Créer une version » sinon.

## Révision du 2026-12-22 (CVIP-122)

| Écran | Correction | Référence CDC |
| --- | --- | --- |
| 9 · Mes compétences | Marque « Clé » et sa mention en sous-titre retirées : le CV maître liste toutes les compétences, seules les versions mettent en avant ; capture refaite. L'écran livré garde les 5 niveaux (la maquette en montre 4) et les années de pratique saisies par le consultant, ce que dit son panneau « Comment c'est calculé » | §3.1, §3.2 |

## Écarts des écrans livrés, 2026-12-22 (CVIP-58, CVIP-59)

Les captures des écrans 2, 3 et 8 n'ont pas été refaites. Les écrans livrés s'en écartent sur ces points :

| Écran | Écran livré | Référence CDC |
| --- | --- | --- |
| 3 · Fiche projet | Taux d'occupation ajouté à chaque mission ; un seul libellé pour les CV, déduit de la règle de présentation du client (citable, anonymisé, non citable) ; le projet se supprime tant qu'il n'a aucune mission ; carte « Utilisation » absente tant que les missions n'alimentent pas les CV | §3.4.1 à 3.4.4 |
| 8 · Liste des projets | Réservée aux commerciaux et aux administrateurs : le consultant ne propose pas de projet (« Proposer un projet » et « À valider » retirés) et passe par « Mes missions » ; statut « À venir » ajouté ; « Mes projets uniquement » garde les projets des clients que l'on suit | §3.4.2, 3.4.3 |
| 2 · Compléter ma mission | Rôle, taux d'occupation et dates en lecture seule, fixés par le commercial ; le consultant saisit le contexte d'équipe, les réalisations et les technologies | §3.4.3 |

## Révision du 2026-11-23 (CVIP-9)

L'application n'envoie plus aucun e-mail automatique et l'authentification interne est propre à l'application.

| Écran | Correction | Référence CDC |
| --- | --- | --- |
| 5 · Liens de partage | Un lien personnel + mot de passe par destinataire, à transmettre par le commercial ; modes domaine / nominatif par code e-mail et transfert interne retirés ; demandes d'accès traitées dans l'application ; plus de notifications e-mail ; partage visible par le consultant | §3.3.3 à 3.3.7, §5 |
| 6 · CV client | Bouton « Partager avec un collègue » retiré ; renvoi vers la demande d'accès ; filigrane au nom du destinataire | §3.3.2, 3.3.5 |
| 14 · Accès client | Saisie du mot de passe du lien personnel ; formulaire « Demander un accès » ; plus de code e-mail | §3.3.3 à 3.3.5 |
| 10 · Consultants | « Relancer les CV non à jour » remplacé par « Afficher les CV non à jour » | §3.1.4 |
| 16 · Connexion | E-mail + mot de passe ; mot de passe provisoire transmis par les RH ; SSO retiré | §3.5.1, §5 |
| 18 · Comptes et rôles | Réinitialisation du mot de passe par les RH, sans e-mail | §3.5.1, §5 |
| 20 · Journal d'audit | Événements alignés (demande d'accès acceptée, liens personnels) | §3.5.5 |

## Révision du 2026-11-18

| Écran | Correction | Référence CDC |
| --- | --- | --- |
| 5 · Liens de partage | Trois modes d'accès (domaine par défaut, nominatif, mot de passe) ; lecteurs nominatifs avec consultations et téléchargements ; révocation par lecteur ; notifications et demandes d'accès hors domaine ; transfert interne activable | §3.3.3 à 3.3.7 |
| 6 · CV client | Mention de confidentialité, filigrane annoncé, « Partager avec un collègue » | §3.3.2, 3.3.5, 3.3.9 |
| 14 · Accès client (nouveau) | Saisie de l'e-mail, code à usage unique valable 10 min, mémorisation de l'appareil, mode mot de passe, lien expiré | §3.3.3, 3.3.4 |
| 2 · Compléter ma mission | La mission est créée par le commercial ; le consultant complète sa contribution ; fin prévue et fin réelle | §3.4.3, 3.4.4 |
| 3 · Fiche projet | Affectation des consultants par le commercial ; dates de fin ; les versions restent figées | §3.2.4, 3.4.2 |
| 1 · Mon CV | Prénom / nom, photo facultative, disponibilité calculée, langues CECRL, expériences antérieures, secteurs et centres d'intérêt, historique | §3.1.1, 3.1.5 |
| 4 · Version de CV | Statut (brouillon, prête, envoyée, archivée), duplication, rubriques masquables et réordonnables, photo masquée ; un seul modèle | §3.2.2, 3.2.5, 3.2.6 |
| 10 · Consultants | Filtres localisation, langue, secteur déjà pratiqué, date de disponibilité | §3.4.6 |
| 12 · Fiche client | Raison sociale, SIRET, adresse, domaine e-mail, contacts avec e-mail et téléphone ; modèle Word retiré | §3.4.1, §6 |
| 13 · Appels d'offre | Statuts du CDC, import et extraction, exigences obligatoires / souhaitables pondérées, score, vue comparative, AO gagné → projet | §3.4 (appels d'offres) |
| 15 · Missions en cours (nouveau) | Vue globale, par client, par consultant ; intercontrats et fins de mission sous N semaines | §3.4.5 |
| 16 · Connexion (nouveau) | SSO Microsoft 365 / Google | §3.5.1, §5 |
| 17 · Mon équipe (nouveau) | Manager : CV et missions de l'équipe, validation (option lot 4) | §2, §3.1.6 |
| 18 à 20 · Administration (nouveaux) | Comptes et rôles, désactivation avec conservation, référentiels, modèles de CV et charte, journal d'audit | §3.5 |

Restent hors maquettes : import de CV Word/PDF, dossiers multi-CV et statistiques de consultation (lot 3), version mobile.

## Espace consultant & référentiel projets

### 1 · Consultant — Mon CV (CV maître)

![1 · Consultant — Mon CV (CV maître)](captures/Main.png)

Source : [`sources/Main.dc.html`](sources/Main.dc.html)

### 2 · Consultant — Compléter ma mission

![2 · Consultant — Compléter ma mission](captures/Mission.png)

Source : [`sources/Mission.dc.html`](sources/Mission.dc.html)

### 3 · Base projets — Fiche projet

![3 · Base projets — Fiche projet](captures/Projet.png)

Source : [`sources/Projet.dc.html`](sources/Projet.dc.html)

## Espace commercial & partage client

### 4 · Commercial — Version de CV pour un AO

![4 · Commercial — Version de CV pour un AO](captures/Versions.png)

Source : [`sources/Versions.dc.html`](sources/Versions.dc.html)

### 5 · Commercial — Liens de partage

![5 · Commercial — Liens de partage](captures/Partage.png)

Source : [`sources/Partage.dc.html`](sources/Partage.dc.html)

### 6 · Client — CV HTML consultable

![6 · Client — CV HTML consultable](captures/Public.png)

Source : [`sources/Public.dc.html`](sources/Public.dc.html)

## Espace consultant — listes & référentiels

### 7 · Consultant — Formations & certifications

![7 · Consultant — Formations & certifications](captures/Formations.png)

Source : [`sources/Formations.dc.html`](sources/Formations.dc.html)

### 8 · Référentiel — Liste des projets

![8 · Référentiel — Liste des projets](captures/Projets.png)

Source : [`sources/Projets.dc.html`](sources/Projets.dc.html)

### 9 · Consultant — Mes compétences

![9 · Consultant — Mes compétences](captures/Competences.png)

Source : [`sources/Competences.dc.html`](sources/Competences.dc.html)

## Espace commercial — consultants, clients, appels d'offre

### 10 · Commercial — Liste des consultants

![10 · Commercial — Liste des consultants](captures/Consultants.png)

Source : [`sources/Consultants.dc.html`](sources/Consultants.dc.html)

### 11 · Commercial — Liste des clients

![11 · Commercial — Liste des clients](captures/Clients.png)

Source : [`sources/Clients.dc.html`](sources/Clients.dc.html)

### 12 · Commercial — Fiche client

![12 · Commercial — Fiche client](captures/ClientFiche.png)

Source : [`sources/ClientFiche.dc.html`](sources/ClientFiche.dc.html)

### 13 · Commercial — Appels d'offre : exigences et rapprochement

![13 · Commercial — Appels d'offre : exigences et rapprochement](captures/AppelsOffre.png)

Source : [`sources/AppelsOffre.dc.html`](sources/AppelsOffre.dc.html)

## Accès client, missions, connexion

### 14 · Client — Accès au CV (lien personnel, mot de passe)

![14 · Client — Accès au CV (lien personnel, mot de passe)](captures/Acces.png)

Source : [`sources/Acces.dc.html`](sources/Acces.dc.html)

### 15 · Commercial — Missions en cours et intercontrats

![15 · Commercial — Missions en cours et intercontrats](captures/MissionsEnCours.png)

Source : [`sources/MissionsEnCours.dc.html`](sources/MissionsEnCours.dc.html)

### 16 · Tous — Connexion

![16 · Tous — Connexion](captures/Connexion.png)

Source : [`sources/Connexion.dc.html`](sources/Connexion.dc.html)

## Manager, RH et administration

### 17 · Manager — Mon équipe

![17 · Manager — Mon équipe](captures/Equipe.png)

Source : [`sources/Equipe.dc.html`](sources/Equipe.dc.html)

### 18 · RH / Admin — Comptes & rôles

![18 · RH / Admin — Comptes & rôles](captures/Admin.png)

Source : [`sources/Admin.dc.html`](sources/Admin.dc.html)

### 19 · RH / Admin — Référentiels & modèles de CV

![19 · RH / Admin — Référentiels & modèles de CV](captures/Referentiels.png)

Source : [`sources/Referentiels.dc.html`](sources/Referentiels.dc.html)

### 20 · Admin — Journal d'audit

![20 · Admin — Journal d'audit](captures/Audit.png)

Source : [`sources/Audit.dc.html`](sources/Audit.dc.html)
