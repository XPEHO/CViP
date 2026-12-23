# language: fr
Fonctionnalité: Droits sur les CV et les versions

  Contexte:
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "cible" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-cible@example.org", "roles": ["consultant"], "first_name": "Camille", "last_name": "{tag}" }
      """

  Scénario: Un consultant lit et enregistre son propre CV, pas celui d'un autre
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et je lis "/consultants/{item:moi.consultant_id}/cv"
    Alors je reçois le statut 200
    Quand j’enregistre le CV maître sur "/consultants/{item:moi.consultant_id}/cv" avec le corps :
      """
      { "content": { "job_title": "Développeuse", "summary": "Profil **fictif**.", "skills": [{ "name": "{tag} Vue", "level": 3, "years": 2 }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je lis "/consultants"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un CV maître modifié depuis sa lecture n'est pas écrasé
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et je lis "/consultants/{item:moi.consultant_id}/cv"
    Et je mémorise la réponse sous le nom "ouvert"
    Et j’enregistre le CV maître sur "/consultants/{item:moi.consultant_id}/cv" avec le corps :
      """
      { "content": { "job_title": "{tag} Saisi ailleurs", "summary": "", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête PUT sur "/consultants/{item:moi.consultant_id}/cv" avec le corps :
      """
      { "updated_at": "{item:ouvert.updated_at}", "content": { "job_title": "{tag} Saisie tardive", "summary": "", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "CV_CONFLICT" avec le statut 409
    Quand je lis "/consultants/{item:moi.consultant_id}/cv"
    Alors le CV a pour titre "{tag} Saisi ailleurs"

  Scénario: Un commercial lit les CV mais ne modifie pas un CV maître
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors je reçois le statut 200
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un manager consulte mais ne crée pas de version
    Soit je suis connecté en tant que "manager"
    Quand je lis "/consultants/{item:cible.consultant_id}/versions"
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} Interdite" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un CV maître refuse un secteur inconnu
    Soit je suis connecté en tant qu’administrateur
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur inexistant"], "interests": "" } }
      """
    Alors je reçois l’erreur "CV_SECTOR_UNKNOWN" avec le statut 400

  Scénario: Un secteur désactivé reste utilisable sur le CV qui le porte, mais ne s'ajoute pas à un autre
    Soit l'élément "secteur" est créé sur "/sectors" avec le corps :
      """
      { "name_fr": "{tag} Secteur retiré" }
      """
    Et l'élément "autre" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-autre@example.org", "roles": ["consultant"], "first_name": "Alex", "last_name": "{tag}" }
      """
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête PATCH sur "/sectors/{id:secteur}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Toujours modifiable.", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’enregistre le CV maître sur "/consultants/{item:autre.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois l’erreur "CV_SECTOR_UNKNOWN" avec le statut 400

  Scénario: Un CV maître refuse une certification qui expire avant d'avoir été obtenue
    Soit je suis connecté en tant qu’administrateur
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "certifications": [{ "title": "{tag} Certification", "organization": "Organisme fictif", "obtained_on": "2024-03-01", "expires_on": "2024-02-29" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "certifications": [{ "title": "{tag} Certification", "organization": "Organisme fictif", "obtained_on": "2024-03-01", "expires_on": "2025-03-01" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200

  Scénario: Une expérience antérieure porte « stage » et a une date de fin
    Soit je suis connecté en tant qu’administrateur
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [{ "kind": "previous", "contract": "internship", "company": "{tag} Société fictive", "title": "Stagiaire", "start_date": "2020-03-01", "end_date": "2020-08-01" }], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/consultants/{item:cible.consultant_id}/cv/preview"
    Alors la réponse contient le texte "{tag} Société fictive (stage)"
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [{ "kind": "previous", "company": "{tag} Autre société", "title": "Testeuse", "start_date": "2021-03-01", "end_date": null }], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: La ville d'un consultant s'enregistre hors du CV, et se propose ensuite à la saisie
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et j’envoie une requête PUT sur "/consultants/{item:moi.consultant_id}/city" avec le corps :
      """
      { "city": "{tag} Ville" }
      """
    Alors je reçois le statut 200
    Quand je lis "/consultants/{item:moi.consultant_id}/cv"
    Alors le champ "city" vaut "{tag} Ville"
    Quand je lis "/consultants/cities"
    Alors les villes proposées contiennent "{tag} Ville"
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/city" avec le corps :
      """
      { "city": "{tag} Ville" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un consultant télécharge le PDF de son CV maître, pas celui d'un autre
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et je lis "/consultants/{item:moi.consultant_id}/cv/pdf"
    Alors je reçois le statut 200
    Et la réponse contient le texte "%PDF"
    Quand je lis "/consultants/{item:cible.consultant_id}/cv/pdf"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
