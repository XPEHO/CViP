# language: fr
Fonctionnalité: Projets et missions

  Scénario: Un visiteur sans session est refusé
    Soit je ne suis pas connecté
    Quand je lis "/projects"
    Alors je reçois l’erreur "AUTH_REQUIRED" avec le statut 401
    Quand je lis "/missions"
    Alors je reçois l’erreur "AUTH_REQUIRED" avec le statut 401

  Plan du Scénario: Seuls les commerciaux et les administrateurs gèrent les projets
    Soit je suis connecté en tant que "<rôle>"
    Quand je lis "/projects"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

    Exemples:
      | rôle       |
      | consultant |
      | manager    |
      | RH         |

  Scénario: Un commercial crée un projet chez un client et le retrouve dans la liste
    Soit je suis connecté en tant que "commercial"
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      {
        "name": "{tag} Banque",
        "citation_rule": "anonymized",
        "anonymized_label": "Banque régionale"
      }
      """
    Et l'élément "projet" est créé sur "/projects" avec le corps :
      """
      {
        "client_id": "{id:client}",
        "name": "{tag} Portail",
        "start_on": "2020-01-01",
        "skills": ["{tag} Vue"]
      }
      """
    Quand je lis "/projects/{id:projet}"
    Alors je reçois le statut 200
    Et le champ "status" vaut "ongoing"
    Et le champ "cv_label" vaut "Banque régionale — {tag} Portail"
    Et le champ "skills" contient "{tag} Vue"
    Quand je lis "/projects?client_id={id:client}&status=ongoing"
    Alors la liste contient "projet"
    Quand je lis "/projects?client_id={id:client}&status=ended"
    Alors la liste est vide
    Quand j’envoie une requête POST sur "/projects" avec le corps :
      """
      { "client_id": "{id:client}", "name": "{tag} PORTAIL", "start_on": "2020-01-01" }
      """
    Alors je reçois l’erreur "PROJECT_DUPLICATE" avec le statut 409
    Quand j’envoie une requête PATCH sur "/projects/{id:projet}" avec le corps :
      """
      { "end_on": "2019-12-31" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un client anonymisé exige un libellé
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Sans libellé", "citation_rule": "anonymized" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un client archivé n’accueille plus de nouveau projet
    Soit je suis connecté en tant que "commercial"
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Rangé" }
      """
    Quand j’envoie une requête POST sur "/clients/{id:client}/archive"
    Et j’envoie une requête POST sur "/projects" avec le corps :
      """
      { "client_id": "{id:client}", "name": "{tag} Tardif", "start_on": "2026-01-01" }
      """
    Alors je reçois l’erreur "PROJECT_INVALID_REFERENCE" avec le statut 400

  Scénario: Le commercial affecte un consultant, qui décrit lui-même sa mission
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "camille"
    Et je garde cette session sous le nom "camille"
    Soit je suis connecté en tant que "commercial"
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Énergie" }
      """
    Et l'élément "projet" est créé sur "/projects" avec le corps :
      """
      { "client_id": "{id:client}", "name": "{tag} Compteurs", "start_on": "2020-01-01" }
      """
    Et l'élément "affectation" est créé sur "/projects/{id:projet}/missions" avec le corps :
      """
      {
        "consultant_id": "{item:camille.consultant_id}",
        "role": "Développeur",
        "occupancy": 80,
        "start_on": "2020-01-01"
      }
      """
    Quand j’envoie une requête PATCH sur "/missions/{item:affectation.missions.0.id}" avec le corps :
      """
      { "occupancy": 120 }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête DELETE sur "/projects/{id:projet}"
    Alors je reçois l’erreur "PROJECT_NOT_EMPTY" avec le statut 409
    Quand je lis "/projects/{id:projet}"
    Alors le champ "consultants.0.id" vaut "{item:camille.consultant_id}"
    Et le champ "consultant_count" vaut "1"
    Soit je reprends la session "camille"
    Quand je lis "/consultants/{item:camille.consultant_id}/cv"
    Alors le champ "content.experiences.0.company" vaut "{tag} Énergie"
    Et le champ "content.experiences.0.title" vaut "Développeur"
    Et le champ "content.experiences.0.mission.linked" vaut "true"
    Et je mémorise la réponse sous le nom "cv"
    Quand j’envoie une requête PUT sur "/consultants/{item:camille.consultant_id}/cv" avec le corps :
      """
      {
        "updated_at": "{item:cv.updated_at}",
        "content": {
          "summary": "",
          "skills": [],
          "languages": [],
          "experiences": [
            {
              "kind": "mission",
              "title": "Directeur",
              "start_date": "2021-01-01",
              "end_date": null,
              "description": "Collecte des relevés",
              "skills": ["{tag} Kafka"],
              "mission": { "id": "{item:affectation.missions.0.id}", "linked": true }
            }
          ]
        }
      }
      """
    Alors je reçois le statut 200
    Et le champ "content.experiences.0.title" vaut "Développeur"
    Et le champ "content.experiences.0.description" vaut "Collecte des relevés"
    Et le champ "content.experiences.0.skills" contient "{tag} Kafka"
    Quand j’envoie une requête PATCH sur "/missions/{item:affectation.missions.0.id}" avec le corps :
      """
      { "role": "Architecte" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Plan du Scénario: La vue des missions montre qui est en mission
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "camille"
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Transports" }
      """
    Et l'élément "projet" est créé sur "/projects" avec le corps :
      """
      { "client_id": "{id:client}", "name": "{tag} Billetterie", "start_on": "2020-01-01" }
      """
    Et l'élément "affectation" est créé sur "/projects/{id:projet}/missions" avec le corps :
      """
      {
        "consultant_id": "{item:camille.consultant_id}",
        "role": "Testeuse",
        "occupancy": 100,
        "start_on": "2020-01-01"
      }
      """
    Soit je suis connecté en tant que "<rôle>"
    Quand je lis "/missions"
    Alors je reçois le statut 200
    Et la vue des missions montre le consultant "{item:camille.consultant_id}" sur le projet "projet"

    Exemples:
      | rôle       |
      | commercial |
      | manager    |

  Plan du Scénario: La vue des missions est refusée au consultant et aux RH
    Soit je suis connecté en tant que "<rôle>"
    Quand je lis "/missions"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

    Exemples:
      | rôle       |
      | consultant |
      | RH         |

  Scénario: Le consultant ajoute une mission en cours, que le commercial crée
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "camille"
    Et je garde cette session sous le nom "camille"
    Quand je lis "/consultants/{item:camille.consultant_id}/cv"
    Et je mémorise la réponse sous le nom "cv"
    Quand j’envoie une requête PUT sur "/consultants/{item:camille.consultant_id}/cv" avec le corps :
      """
      {
        "updated_at": "{item:cv.updated_at}",
        "content": {
          "summary": "",
          "skills": [],
          "languages": [],
          "experiences": [
            {
              "kind": "mission",
              "company": "{tag} Mutuelle",
              "title": "Testeuse",
              "start_date": "2024-01-01",
              "end_date": null,
              "description": "Recette du portail",
              "skills": [],
              "mission": { "project_name": "Portail" }
            }
          ]
        }
      }
      """
    Alors je reçois le statut 200
    Et je mémorise la réponse sous le nom "saisie"
    Quand je lis "/missions/declared"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/missions/declared/{item:saisie.content.experiences.0.mission.id}/mission" avec le corps :
      """
      { "client_id": null, "project_name": "Portail", "role": "Testeuse", "start_on": "2024-01-01" }
      """
    Alors je reçois le statut 201
    Et le champ "client_name" vaut "{tag} Mutuelle"
    Soit je reprends la session "camille"
    Quand je lis "/consultants/{item:camille.consultant_id}/cv"
    Alors le champ "content.experiences.0.mission.linked" vaut "true"
    Et le champ "content.experiences.0.description" vaut "Recette du portail"
