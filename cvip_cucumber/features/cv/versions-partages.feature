# language: fr
Fonctionnalité: Versions commerciales et partage au client

  Contexte:
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "cible" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-cible@example.org", "roles": ["consultant"], "first_name": "Camille", "last_name": "{tag}" }
      """
    Et je suis connecté en tant que "commercial"
    Et l'élément "version" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO" }
      """

  Scénario: Une version se renomme, se duplique et se liste sans son contenu
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "name": "{tag} Œuvre énergie", "status": "ready" }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/versions/{id:version}/duplicate"
    Alors je reçois le statut 201
    Et le champ "name" vaut "{tag} Œuvre énergie (copie)"
    Quand je lis "/consultants/{item:cible.consultant_id}/versions"
    Alors la liste contient 2 éléments

  Scénario: Une version réécrit le titre, met des compétences en avant et réordonne les expériences
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Tech lead Vue", "years_of_experience": 8,
          "summary": "Synthèse **réécrite** pour l’appel d’offres.",
          "skills": [
            { "name": "Vue.js", "level": 5, "years": 6 },
            { "name": "PostgreSQL", "level": 4, "years": 4, "featured": true },
            { "name": "Kotlin", "level": 2, "years": 1, "featured": false }
          ],
          "languages": [], "education": [], "certifications": [],
          "experiences": [
            { "company": "Autre client", "title": "Tech lead", "start_date": "2024-01-01", "end_date": null, "description": "", "skills": [] },
            { "company": "Client fictif", "title": "Développeur", "start_date": "2020-01-01", "end_date": "2023-12-31", "description": "", "skills": [] }
          ],
          "sectors": [], "interests": ""
        }
      }
      """
    Alors je reçois le statut 200
    Et la version a pour titre "Tech lead Vue"
    Et les compétences mises en avant de la version sont :
      | PostgreSQL |
    Et les expériences de la version sont, dans l’ordre :
      | Autre client  |
      | Client fictif |
    Quand je lis "/versions/{id:version}/preview"
    Alors je reçois le statut 200
    Et la réponse contient le texte "Tech lead Vue"
    Et la réponse contient le texte "Spécialiste PostgreSQL"

  Scénario: Une version met en avant 5 compétences au plus
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Tech lead", "years_of_experience": 8, "summary": "",
          "skills": [
            { "name": "Vue.js", "featured": true }, { "name": "Node.js", "featured": true },
            { "name": "PostgreSQL", "featured": true }, { "name": "Docker", "featured": true },
            { "name": "Kotlin", "featured": true }, { "name": "Scrum", "featured": true }
          ],
          "languages": [], "education": [], "certifications": [], "experiences": [], "sectors": [], "interests": ""
        }
      }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Le PDF d'une version garde un nom accentué
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "name": "Œuvre énergie" }
      """
    Et je lis "/versions/{id:version}/pdf"
    Alors je reçois le statut 200

  Scénario: Le parcours du client, du lien au PDF
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Alex Client", "email": "alex-{tag}@client.example" }], "allow_download": true }
      """
    Quand le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 200
    Et la page contient "mot de passe"
    Et la page ne contient pas "Alex Client"
    Quand le destinataire 1 de "partage" saisit le mot de passe "Mauvais-mot-de-passe-1"
    Alors la page répond avec le statut 401
    Quand le destinataire 1 de "partage" saisit son mot de passe
    Alors la page répond avec le statut 303
    Quand le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 200
    Et la page contient "Alex Client"
    Quand le destinataire 1 de "partage" ouvre le PDF de son lien
    Alors la page est un PDF

  Scénario: Sans téléchargement autorisé, le PDF est refusé
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Sam Client", "email": "sam-{tag}@client.example" }], "allow_download": false }
      """
    Et le destinataire 1 de "partage" saisit son mot de passe
    Et le destinataire 1 de "partage" ouvre le PDF de son lien
    Alors la page répond avec le statut 403

  Scénario: Cinq mots de passe faux bloquent le lien pour l'appareil qui les saisit, seulement
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Lou Client", "email": "lou-{tag}@client.example" }] }
      """
    Et le destinataire 1 de "partage" saisit le mot de passe "Faux-mot-de-passe-1"
    Et le destinataire 1 de "partage" saisit le mot de passe "Faux-mot-de-passe-2"
    Et le destinataire 1 de "partage" saisit le mot de passe "Faux-mot-de-passe-3"
    Et le destinataire 1 de "partage" saisit le mot de passe "Faux-mot-de-passe-4"
    Et le destinataire 1 de "partage" saisit le mot de passe "Faux-mot-de-passe-5"
    Et le destinataire 1 de "partage" saisit son mot de passe
    Alors la page répond avec le statut 429
    Quand le destinataire 1 de "partage" saisit son mot de passe depuis un autre appareil
    Alors la page répond avec le statut 303

  Scénario: Un partage compte au plus 20 destinataires
    Quand j’envoie une requête POST sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [
        { "name": "C1", "email": "c1-{tag}@client.example" }, { "name": "C2", "email": "c2-{tag}@client.example" },
        { "name": "C3", "email": "c3-{tag}@client.example" }, { "name": "C4", "email": "c4-{tag}@client.example" },
        { "name": "C5", "email": "c5-{tag}@client.example" }, { "name": "C6", "email": "c6-{tag}@client.example" },
        { "name": "C7", "email": "c7-{tag}@client.example" }, { "name": "C8", "email": "c8-{tag}@client.example" },
        { "name": "C9", "email": "c9-{tag}@client.example" }, { "name": "C10", "email": "c10-{tag}@client.example" },
        { "name": "C11", "email": "c11-{tag}@client.example" }, { "name": "C12", "email": "c12-{tag}@client.example" },
        { "name": "C13", "email": "c13-{tag}@client.example" }, { "name": "C14", "email": "c14-{tag}@client.example" },
        { "name": "C15", "email": "c15-{tag}@client.example" }, { "name": "C16", "email": "c16-{tag}@client.example" },
        { "name": "C17", "email": "c17-{tag}@client.example" }, { "name": "C18", "email": "c18-{tag}@client.example" },
        { "name": "C19", "email": "c19-{tag}@client.example" }, { "name": "C20", "email": "c20-{tag}@client.example" },
        { "name": "C21", "email": "c21-{tag}@client.example" }
      ] }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: La révocation ferme le lien
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Eli Client", "email": "eli-{tag}@client.example" }] }
      """
    Et j’envoie une requête POST sur "/share-recipients/{item:partage.recipients.0.id}/revoke"
    Alors je reçois le statut 204
    Quand le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 404
    Et la page contient "n’est plus disponible"

  Scénario: Un lien inconnu ou mal formé répond la page indisponible
    Quand quelqu’un ouvre la page "/p/court"
    Alors la page répond avec le statut 404
    Quand quelqu’un ouvre la page "/p/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    Alors la page répond avec le statut 404

  Scénario: Un consultant voit à qui son CV a été partagé, pas les partages d'un autre
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Zoé Client", "email": "zoe-{tag}@client.example" }] }
      """
    Et je garde cette session sous le nom "commercial"
    Et je suis connecté en tant que "consultant"
    Et je lis "/auth/me"
    Et je mémorise la réponse sous le nom "moi"
    Et je garde cette session sous le nom "consultant"
    Et je lis "/versions/{id:version}/shares"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je reprends la session "commercial"
    Et l'élément "mienne" est créé sur "/consultants/{item:moi.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO mienne" }
      """
    Et l'élément "partage mien" est créé sur "/versions/{id:mienne}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Noé Client", "email": "noe-{tag}@client.example" }] }
      """
    Et je reprends la session "consultant"
    Et je lis "/versions/{id:mienne}/shares"
    Alors je reçois le statut 200
    Et la liste contient 1 élément
