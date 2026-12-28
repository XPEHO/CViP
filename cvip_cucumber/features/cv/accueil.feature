# language: fr
Fonctionnalité: Listes lues par les accueils et la recherche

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

  Scénario: Les versions de tous les consultants se lisent avec leurs écarts
    Quand je lis "/versions"
    Alors je reçois le statut 200
    Et dans la liste, "version" a pour "gaps" la valeur "0"
    Et dans la liste, "version" a pour "status" la valeur "draft"

  Scénario: La recherche les lit sans comparaison au CV maître
    Quand je lis "/versions?gaps=false"
    Alors je reçois le statut 200
    Et dans la liste, "version" a pour "status" la valeur "draft"

  Scénario: Un lien bloqué par cinq mots de passe faux est signalé
    Étant donné que l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Gamma" }
      """
    Et l'élément "version" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} pour un client", "client_id": "{id:client}" }
      """
    Et l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Alex Client", "email": "alex-{tag}@client.example" }], "expires_in_days": 7 }
      """
    Quand le destinataire 1 de "partage" saisit le mot de passe "faux-1"
    Et le destinataire 1 de "partage" saisit le mot de passe "faux-2"
    Et le destinataire 1 de "partage" saisit le mot de passe "faux-3"
    Et le destinataire 1 de "partage" saisit le mot de passe "faux-4"
    Et le destinataire 1 de "partage" saisit le mot de passe "faux-5"
    Et je lis "/shares/locked"
    Alors je reçois le statut 200
    Et la liste des liens bloqués contient la version "version"
    Et le lien bloqué de la version "version" donne le client "client"

  Plan du scénario: Ces listes sont réservées à qui gère les versions
    Soit je suis connecté en tant que "<rôle>"
    Quand je lis "/versions"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je lis "/shares/locked"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

    Exemples:
      | rôle       |
      | consultant |
      | manager    |
      | RH         |
