# language: fr
Fonctionnalité: Clients et contacts

  Scénario: Un visiteur sans session est refusé
    Soit je ne suis pas connecté
    Quand je lis "/clients"
    Alors je reçois l’erreur "AUTH_REQUIRED" avec le statut 401

  Plan du Scénario: Seuls les commerciaux et les administrateurs gèrent les clients
    Soit je suis connecté en tant que "<rôle>"
    Quand je lis "/clients"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je lis "/clients/owners"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Interdit" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

    Exemples:
      | rôle       |
      | consultant |
      | manager    |
      | RH         |

  Scénario: Un commercial crée un client et lit sa fiche
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      {
        "name": "  {tag}   Banque Ouest ",
        "siret": "{siret}",
        "address": "1 rue Exemple",
        "postal_code": "44000",
        "city": "Nantes",
        "country": "France",
        "email_domain": "@Banque-Ouest.example"
      }
      """
    Alors je reçois le statut 201
    Et le champ "name" vaut "{tag} Banque Ouest"
    Et le champ "siret" vaut "{siret}"
    Et le champ "email_domain" vaut "banque-ouest.example"
    Et le champ "archived_at" vaut "null"
    Quand je mémorise la réponse sous le nom "banque"
    Et je lis "/clients/{id:banque}"
    Alors je reçois le statut 200
    Et le champ "city" vaut "Nantes"
    Et le champ "owner_id" vaut "{item:banque.owner_id}"
    Et la fiche compte 0 contact

  Scénario: Le secteur d’un client vient du référentiel
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "secteur" est créé sur "/sectors" avec le corps :
      """
      { "name_fr": "{tag} Énergie" }
      """
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Énergie Sud", "sector_id": "{id:secteur}" }
      """
    Alors je reçois le statut 201
    Et le champ "sector_name" vaut "{tag} Énergie"
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Secteur inconnu", "sector_id": "3f2b8c1e-5d4a-4e7b-9c6a-1b2c3d4e5f60" }
      """
    Alors je reçois l’erreur "CLIENT_INVALID_REFERENCE" avec le statut 400

  Scénario: Le responsable d’affaires est un compte actif qui gère les clients
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et je lis "/clients/owners"
    Alors je reçois le statut 200
    Et la liste contient "moi"
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Suivi", "owner_id": "{id:moi}" }
      """
    Alors je reçois le statut 201
    Et le champ "owner_id" vaut l’identifiant de "moi"
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Sans responsable valide", "owner_id": "3f2b8c1e-5d4a-4e7b-9c6a-1b2c3d4e5f60" }
      """
    Alors je reçois l’erreur "CLIENT_INVALID_REFERENCE" avec le statut 400

  Scénario: Un client est unique par sa raison sociale et son SIRET
    Soit je suis connecté en tant que "commercial"
    Et l'élément "banque" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Banque", "siret": "{siret}" }
      """
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} BANQUE" }
      """
    Alors je reçois l’erreur "CLIENT_DUPLICATE" avec le statut 409
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Assurance", "siret": "{siret}" }
      """
    Alors je reçois l’erreur "CLIENT_DUPLICATE" avec le statut 409

  Scénario: Les entrées invalides sont refusées
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "siret": "{siret}" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} SIRET court", "siret": "123456789" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête POST sur "/clients" avec le corps :
      """
      { "name": "{tag} Domaine", "email_domain": "pas un domaine" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un client inconnu est introuvable
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/clients/3f2b8c1e-5d4a-4e7b-9c6a-1b2c3d4e5f60"
    Alors je reçois l’erreur "CLIENT_NOT_FOUND" avec le statut 404

  Scénario: La liste se cherche par nom et laisse de côté les clients archivés
    Soit je suis connecté en tant que "commercial"
    Et l'élément "actif" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Actif" }
      """
    Et l'élément "range" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Rangé" }
      """
    Quand j’envoie une requête POST sur "/clients/{id:range}/archive"
    Alors je reçois le statut 200
    Quand je lis "/clients?q={tag}"
    Alors la liste contient "actif"
    Et la liste ne contient pas "range"
    Quand je lis "/clients?q={tag}&include_archived=true"
    Alors la liste contient "actif"
    Et la liste contient "range"
    Quand je lis "/clients?q={tag}&mine=true"
    Alors la liste contient "actif"
    Quand je lis "/clients?q={tag}&include_archived=true&limit=1"
    Alors la liste contient 1 élément
    Et le champ "total" vaut "2"
    Quand je lis "/clients?q={tag}&include_archived=true&limit=1&offset=1"
    Alors la liste contient 1 élément
    Quand je lis "/clients?limit=0"
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: La liste se cherche aussi par SIRET et compte les projets
    Soit je suis connecté en tant que "commercial"
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Compteurs", "siret": "{siret}" }
      """
    Et l'élément "projet" est créé sur "/projects" avec le corps :
      """
      { "client_id": "{id:client}", "name": "{tag} Relevés", "start_on": "2026-01-05" }
      """
    Quand je lis "/clients?q={siret}"
    Alors la liste contient "client"
    Et le champ "items.0.project_count" vaut "1"
    Quand je lis "/shares?client_id={id:client}"
    Alors je reçois le statut 200
    Et le champ "total" vaut "0"

  Scénario: Les contacts d’un client s’ajoutent, se modifient et se suppriment
    Soit je suis connecté en tant que "commercial"
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Contacts" }
      """
    Quand j’envoie une requête POST sur "/clients/{id:client}/contacts" avec le corps :
      """
      {
        "name": "Alex Exemple",
        "job_title": "Responsable achats",
        "email": "Alex@Client.Example",
        "phone": "+33 1 23 45 67 89"
      }
      """
    Alors je reçois le statut 201
    Et le champ "email" vaut "alex@client.example"
    Quand je mémorise la réponse sous le nom "alex"
    Et j’envoie une requête PATCH sur "/clients/{id:client}/contacts/{id:alex}" avec le corps :
      """
      { "job_title": "DSI", "phone": null }
      """
    Alors je reçois le statut 200
    Et le champ "job_title" vaut "DSI"
    Et le champ "phone" vaut "null"
    Quand je lis "/clients/{id:client}"
    Alors la fiche compte 1 contact
    Quand j’envoie une requête DELETE sur "/clients/{id:client}/contacts/{id:alex}"
    Alors je reçois le statut 204
    Quand je lis "/clients/{id:client}"
    Alors la fiche compte 0 contact
    Quand j’envoie une requête POST sur "/clients/{id:client}/contacts" avec le corps :
      """
      { "name": "Sam Fictif", "email": "pas-un-email" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un client archivé reste lisible mais ne se modifie plus jusqu’à sa restauration
    Soit je suis connecté en tant que "commercial"
    Et l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Archivage" }
      """
    Quand j’envoie une requête POST sur "/clients/{id:client}/archive"
    Alors je reçois le statut 200
    Et le champ "archived_at" est renseigné
    Quand je lis "/clients/{id:client}"
    Alors je reçois le statut 200
    Quand j’envoie une requête PATCH sur "/clients/{id:client}" avec le corps :
      """
      { "city": "Lille" }
      """
    Alors je reçois l’erreur "CLIENT_ARCHIVED" avec le statut 409
    Quand j’envoie une requête POST sur "/clients/{id:client}/contacts" avec le corps :
      """
      { "name": "Alex Exemple" }
      """
    Alors je reçois l’erreur "CLIENT_ARCHIVED" avec le statut 409
    Quand j’envoie une requête POST sur "/clients/{id:client}/restore"
    Alors je reçois le statut 200
    Et le champ "archived_at" vaut "null"
    Quand j’envoie une requête PATCH sur "/clients/{id:client}" avec le corps :
      """
      { "city": "Lille" }
      """
    Alors je reçois le statut 200
    Et le champ "city" vaut "Lille"
