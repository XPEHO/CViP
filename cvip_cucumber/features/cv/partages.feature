# language: fr
Fonctionnalité: Partages de toutes les versions et demandes d'accès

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
    Et l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Alex Client", "email": "alex-{tag}@client.example" }], "expires_in_days": 7 }
      """
    Et je retiens le partage de "alex-{tag}@client.example" sous le nom "partage"

  Scénario: Un partage se retrouve par son destinataire, et ne se montre plus une fois terminé
    Quand je lis "/shares?q=alex-{tag}"
    Alors je reçois le statut 200
    Et 1 partage est trouvé
    Quand j’envoie une requête POST sur "/shares/{id:partage}/revoke"
    Et je lis "/shares?q=alex-{tag}"
    Alors 0 partage est trouvé
    Quand je lis "/shares?q=alex-{tag}&include_ended=true"
    Alors 1 partage est trouvé

  Scénario: Un accès se prolonge de 90 jours au plus, sans changer le lien
    Quand j’envoie une requête PATCH sur "/shares/{id:partage}" avec le corps :
      """
      { "expires_at": "{inDays:45}" }
      """
    Alors je reçois le statut 200
    Quand le destinataire 1 de "partage" saisit son mot de passe
    Alors la page répond avec le statut 303
    Quand j’envoie une requête PATCH sur "/shares/{id:partage}" avec le corps :
      """
      { "expires_at": "{inDays:92}" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un destinataire ajouté reçoit son propre lien, tant que le partage est ouvert
    Quand l'élément "ajout" est créé sur "/shares/{id:partage}/recipients" avec le corps :
      """
      { "recipients": [{ "name": "Bo Client", "email": "bo-{tag}@client.example" }] }
      """
    Et le destinataire 1 de "ajout" saisit son mot de passe
    Alors la page répond avec le statut 303
    Quand j’envoie une requête POST sur "/shares/{id:partage}/revoke"
    Et j’envoie une requête POST sur "/shares/{id:partage}/recipients" avec le corps :
      """
      { "recipients": [{ "name": "Cy Client", "email": "cy-{tag}@client.example" }] }
      """
    Alors je reçois l’erreur "SHARE_ENDED" avec le statut 409

  Scénario: Une demande d'accès acceptée donne un lien à son auteur
    Quand depuis le lien 1 de "partage", "Dana Demande" demande un accès avec l’adresse "dana-{tag}@client.example"
    Alors la page répond avec le statut 303
    Quand je retiens la demande de "dana-{tag}@client.example" sous le nom "demande"
    Et l'élément "accès" est créé sur "/access-requests/{id:demande}/accept" avec le corps :
      """
      {}
      """
    Et le destinataire 1 de "accès" saisit son mot de passe
    Alors la page répond avec le statut 303
    Et aucune demande de "dana-{tag}@client.example" n’attend de réponse
    Quand j’envoie une requête POST sur "/access-requests/{id:demande}/refuse"
    Alors je reçois l’erreur "ACCESS_REQUEST_NOT_FOUND" avec le statut 404

  Scénario: Une demande d'accès refusée ne donne rien
    Quand depuis le lien 1 de "partage", "Dana Demande" demande un accès avec l’adresse "dana-{tag}@client.example"
    Et je retiens la demande de "dana-{tag}@client.example" sous le nom "demande"
    Et j’envoie une requête POST sur "/access-requests/{id:demande}/refuse"
    Alors je reçois le statut 204
    Et aucune demande de "dana-{tag}@client.example" n’attend de réponse
    Quand je lis "/shares?q=dana-{tag}&include_ended=true"
    Alors 0 partage est trouvé

  Scénario: Couper le partage refuse les demandes d'accès en attente
    Quand depuis le lien 1 de "partage", "Dana Demande" demande un accès avec l’adresse "dana-{tag}@client.example"
    Et je retiens la demande de "dana-{tag}@client.example" sous le nom "demande"
    Et j’envoie une requête POST sur "/shares/{id:partage}/revoke"
    Alors je reçois le statut 204
    Et aucune demande de "dana-{tag}@client.example" n’attend de réponse
    Quand j’envoie une requête POST sur "/access-requests/{id:demande}/accept"
    Alors je reçois l’erreur "ACCESS_REQUEST_NOT_FOUND" avec le statut 404

  Scénario: Aucun accès ne se demande depuis un lien coupé, ni avec une adresse invalide
    Quand depuis le lien 1 de "partage", "Dana Demande" demande un accès avec l’adresse "dana"
    Alors la page répond avec le statut 400
    Quand j’envoie une requête POST sur "/shares/{id:partage}/revoke"
    Et depuis le lien 1 de "partage", "Dana Demande" demande un accès avec l’adresse "dana-{tag}@client.example"
    Alors la page répond avec le statut 404

  Scénario: Un manager ne prolonge ni ne traite rien
    Quand je suis connecté en tant que "manager"
    Et j’envoie une requête PATCH sur "/shares/{id:partage}" avec le corps :
      """
      { "expires_at": "{inDays:20}" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand je lis "/access-requests"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
