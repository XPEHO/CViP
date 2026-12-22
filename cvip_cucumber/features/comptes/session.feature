# language: fr
Fonctionnalité: Connexion, session et mot de passe

  Scénario: Une route de l'API exige une session, même inconnue
    Soit je ne suis pas connecté
    Quand je lis "/consultants"
    Alors je reçois l’erreur "AUTH_REQUIRED" avec le statut 401
    Quand je lis "/inconnue"
    Alors je reçois l’erreur "AUTH_REQUIRED" avec le statut 401

  Scénario: Un compte inconnu et un mauvais mot de passe répondent la même erreur
    Soit je ne suis pas connecté
    Quand j’envoie une requête POST sur "/auth/login" avec le corps :
      """
      { "email": "{tag}-inconnu@example.org", "password": "Mot-de-passe-faux-1" }
      """
    Alors je reçois l’erreur "INVALID_CREDENTIALS" avec le statut 401

  Scénario: La session est un cookie que les scripts de la page ne peuvent pas lire
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-cookie@example.org", "roles": ["commercial"] }
      """
    Quand je me connecte avec le mot de passe provisoire de "compte"
    Alors je reçois le statut 200
    Et la session est posée dans un cookie HttpOnly et SameSite=Strict, absent du corps

  Scénario: Une connexion envoyée depuis un autre site est refusée
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-csrf@example.org", "roles": ["commercial"] }
      """
    Quand un autre site fait envoyer au navigateur la connexion de "compte"
    Alors je reçois l’erreur "CROSS_SITE_REQUEST" avec le statut 403

  Scénario: L'utilisateur connecté voit ses droits
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/auth/me"
    Alors je reçois le statut 200
    Et le champ "capabilities" contient "writeVersions"
    Et le champ "capabilities" ne contient pas "manageAccounts"

  Scénario: La session d'un consultant porte le nom de sa fiche
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/auth/me"
    Alors je reçois le statut 200
    Et le champ "name" vaut "Test {tag}"

  Scénario: Un mot de passe provisoire doit être changé avant tout accès
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-provisoire@example.org", "roles": ["manager"] }
      """
    Quand je me connecte avec le mot de passe provisoire de "compte"
    Alors je reçois le statut 200
    Quand je lis "/consultants"
    Alors je reçois l’erreur "PASSWORD_CHANGE_REQUIRED" avec le statut 403
    Quand j’envoie une requête PATCH sur "/auth/me/password" avec le corps :
      """
      { "current_password": "{item:compte.temporary_password}", "new_password": "court" }
      """
    Alors je reçois l’erreur "WEAK_PASSWORD" avec le statut 400
    Quand j’envoie une requête PATCH sur "/auth/me/password" avec le corps :
      """
      { "current_password": "{item:compte.temporary_password}", "new_password": "{item:compte.temporary_password}" }
      """
    Alors je reçois l’erreur "WEAK_PASSWORD" avec le statut 400
    Quand j’envoie une requête PATCH sur "/auth/me/password" avec le corps :
      """
      { "current_password": "mauvais", "new_password": "Nouveau-Mdp-{tag}-1" }
      """
    Alors je reçois l’erreur "INVALID_CURRENT_PASSWORD" avec le statut 401

  Scénario: Cinq échecs bloquent l'adresse qui les fait, pas le compte
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-verrou@example.org", "roles": ["manager"] }
      """
    Quand je me trompe 5 fois de mot de passe pour "compte"
    Et je me connecte avec le mot de passe provisoire de "compte"
    Alors je reçois l’erreur "INVALID_CREDENTIALS" avec le statut 401
    Quand je me connecte avec le mot de passe provisoire de "compte" depuis une autre adresse
    Alors je reçois le statut 200

  Scénario: La déconnexion ferme la session sur le serveur
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/auth/logout"
    Alors je reçois le statut 204
    Quand je lis "/auth/me"
    Alors je reçois l’erreur "INVALID_TOKEN" avec le statut 401

  Scénario: Un compte désactivé perd sa session
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "compte" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-sortant@example.org", "roles": ["manager"] }
      """
    Quand j’envoie une requête PATCH sur "/users/{id:compte}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200
    Quand je me connecte avec le mot de passe provisoire de "compte"
    Alors je reçois l’erreur "INVALID_CREDENTIALS" avec le statut 401
