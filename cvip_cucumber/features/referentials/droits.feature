# language: fr
Fonctionnalité: Droits d'accès aux référentiels

  Scénario: Un visiteur sans session est refusé
    Soit je ne suis pas connecté
    Quand je lis "/skills"
    Alors je reçois l’erreur "AUTH_REQUIRED" avec le statut 401

  Scénario: Un consultant lit et propose des compétences, sans les gérer
    Soit je suis connecté en tant que "consultant"
    Quand je lis "/skills/suggest?q=a"
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/skills/resolve" avec le corps :
      """
      { "name": "{tag} Saisie libre" }
      """
    Alors je reçois le statut 201
    Quand j’envoie une requête POST sur "/skills" avec le corps :
      """
      { "name": "{tag} Interdite" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un commercial ne modifie pas les référentiels
    Soit je suis connecté en tant que "commercial"
    Quand j’envoie une requête POST sur "/sectors" avec le corps :
      """
      { "name_fr": "{tag} Interdit" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un RH crée un élément de référentiel
    Soit je suis connecté en tant que "RH"
    Quand j’envoie une requête POST sur "/sectors" avec le corps :
      """
      { "name_fr": "{tag} Assurance" }
      """
    Alors je reçois le statut 201
