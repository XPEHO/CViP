# language: fr
Fonctionnalité: Rôles des comptes

  Scénario: Un RH ne crée que des comptes consultant
    Soit je suis connecté en tant que "RH"
    Quand j’envoie une requête POST sur "/users" avec le corps :
      """
      { "email": "{tag}-refus@example.org", "roles": ["admin"] }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand j’envoie une requête POST sur "/users" avec le corps :
      """
      { "email": "{tag}-refus@example.org", "roles": ["commercial"] }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand j’envoie une requête POST sur "/users" avec le corps :
      """
      { "email": "{tag}-colleague@example.org", "roles": ["consultant"], "first_name": "Ada", "last_name": "{tag}" }
      """
    Alors je reçois le statut 201

  Scénario: Un administrateur crée un compte à plusieurs rôles
    Soit je suis connecté en tant qu’administrateur
    Quand j’envoie une requête POST sur "/users" avec le corps :
      """
      { "email": "{tag}-cumul@example.org", "roles": ["hr", "admin"] }
      """
    Alors je reçois le statut 201

  Scénario: Un administrateur change les rôles d'un compte
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-vente@example.org", "roles": ["commercial"] }
      """
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "roles": ["commercial", "manager"] }
      """
    Alors je reçois le statut 200
    Et le champ "roles" contient "manager"

  Scénario: Un RH ne change aucun rôle et ne touche pas aux autres comptes
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-promo@example.org", "roles": ["commercial"] }
      """
    Et je suis connecté en tant que "RH"
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "roles": ["commercial", "admin"] }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand j’envoie une requête POST sur "/users/{id:compte}/reset-password"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un RH gère un compte consultant
    Soit je suis connecté en tant que "RH"
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-collab@example.org", "roles": ["consultant"], "first_name": "Ada", "last_name": "{tag}" }
      """
    Quand j’envoie une requête POST sur "/users/{id:compte}/reset-password"
    Alors je reçois le statut 200
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200

  Scénario: Un administrateur renseigne le nom et le téléphone d'un commercial
    Soit je suis connecté en tant qu’administrateur
    Quand l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-ventes@example.org", "roles": ["commercial"], "name": "Dominique {tag}" }
      """
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "phone": "+33 3 20 00 00 00" }
      """
    Alors je reçois le statut 200
    Et le champ "name" vaut "Dominique {tag}"
    Et le champ "phone" vaut "+33 3 20 00 00 00"
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "phone": "joignable le matin" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Un RH corrige l'e-mail et le nom d'un consultant
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-avant@example.org", "roles": ["consultant"], "first_name": "Ada", "last_name": "{tag}" }
      """
    Et l'élément "autre" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-pris@example.org", "roles": ["consultant"], "first_name": "Alix", "last_name": "{tag}" }
      """
    Et je suis connecté en tant que "RH"
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "email": "{tag}-apres@example.org", "first_name": "Alex" }
      """
    Alors je reçois le statut 200
    Et le champ "first_name" vaut "Alex"
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "email": "{tag}-pris@example.org" }
      """
    Alors je reçois l’erreur "USER_DUPLICATE" avec le statut 409

  Scénario: Les droits de chaque rôle se lisent tels que le serveur les applique
    Soit je suis connecté en tant que "RH"
    Quand je lis "/users/permissions"
    Alors je reçois le statut 200
    Et la liste contient 11 éléments
