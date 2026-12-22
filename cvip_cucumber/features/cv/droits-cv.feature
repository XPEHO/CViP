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
    Quand j’envoie une requête PUT sur "/consultants/{item:moi.consultant_id}/cv" avec le corps :
      """
      { "content": { "job_title": "Développeuse", "summary": "Profil **fictif**.", "skills": [{ "name": "{tag} Vue", "level": 3, "years": 2 }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je lis "/consultants"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un commercial lit les CV mais ne modifie pas un CV maître
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors je reçois le statut 200
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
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
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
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
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête PATCH sur "/sectors/{id:secteur}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/preview" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Toujours modifiable.", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête PUT sur "/consultants/{item:autre.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur retiré"], "interests": "" } }
      """
    Alors je reçois l’erreur "CV_SECTOR_UNKNOWN" avec le statut 400

  Scénario: Un CV maître refuse une certification qui expire avant d'avoir été obtenue
    Soit je suis connecté en tant qu’administrateur
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "certifications": [{ "title": "{tag} Certification", "organization": "Organisme fictif", "obtained_on": "2024-03-01", "expires_on": "2024-02-29" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "certifications": [{ "title": "{tag} Certification", "organization": "Organisme fictif", "obtained_on": "2024-03-01", "expires_on": "2025-03-01" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200

  Scénario: Un CV maître ignore la mise en avant, réservée aux versions, sans limite de nombre
    Soit je suis connecté en tant qu’administrateur
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} A", "featured": true }, { "name": "{tag} B", "featured": true }, { "name": "{tag} C", "featured": true }, { "name": "{tag} D", "featured": true }, { "name": "{tag} E", "featured": true }, { "name": "{tag} F", "featured": true }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Et aucune compétence du CV n’est mise en avant

  Scénario: Un CV maître garde ses compétences clés, 5 au plus
    Soit je suis connecté en tant qu’administrateur
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} A", "key": true }, { "name": "{tag} B" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors les compétences clés du CV sont :
      | {tag} A |
    Quand j’envoie une requête PUT sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} A", "key": true }, { "name": "{tag} B", "key": true }, { "name": "{tag} C", "key": true }, { "name": "{tag} D", "key": true }, { "name": "{tag} E", "key": true }, { "name": "{tag} F", "key": true }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un consultant prévisualise son CV en cours de saisie sans l'enregistrer
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et j’envoie une requête PUT sur "/consultants/{item:moi.consultant_id}/cv" avec le corps :
      """
      { "content": { "job_title": "Intitulé enregistré", "summary": "", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/consultants/{item:moi.consultant_id}/cv/preview" avec le corps :
      """
      { "content": { "job_title": "Intitulé en cours de saisie", "summary": "", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Et la réponse contient le texte "Intitulé en cours de saisie"
    Quand je lis "/consultants/{item:moi.consultant_id}/cv"
    Alors le CV a pour titre "Intitulé enregistré"

  Scénario: L'aperçu d'un contenu de CV maître est réservé à qui peut l'enregistrer, et valide ce contenu
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/preview" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je suis connecté en tant qu’administrateur
    Et j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/preview" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [], "sectors": ["{tag} Secteur inexistant"], "interests": "" } }
      """
    Alors je reçois l’erreur "CV_SECTOR_UNKNOWN" avec le statut 400
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/preview" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "experiences": [{ "company": "" }], "sectors": [], "interests": "" } }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
