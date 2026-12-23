# language: fr
Fonctionnalité: Liste des consultants

  Contexte:
    Soit je suis connecté en tant qu’administrateur
    Et l'élément "cible" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-cible@example.org", "roles": ["consultant"], "first_name": "Camille", "last_name": "{tag}" }
      """

  Scénario: Un commercial voit toutes les compétences d'un consultant, dans l'ordre du CV
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} Vue", "level": 4, "years": 3 }, { "name": "{tag} Angular", "level": null, "years": null }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/consultants?q={tag}"
    Alors je reçois le statut 200
    Et la liste contient 1 élément
    Et dans la liste, le consultant "cible" a pour compétences, dans l’ordre :
      | {tag} Vue     |
      | {tag} Angular |

  Scénario: Un consultant dont le CV n'a pas encore de compétence apparaît sans compétence
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/consultants?q={tag}"
    Alors je reçois le statut 200
    Et dans la liste, le consultant "cible" n’a aucune compétence

  Scénario: Un consultant désactivé quitte la liste, seuls les RH et l'administrateur le retrouvent
    Quand j’envoie une requête PATCH sur "/users/{id:cible}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/consultants?q={tag}"
    Alors je reçois le statut 200
    Et la liste contient 0 élément
    Quand je lis "/consultants?q={tag}&include_inactive=true"
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Soit je suis connecté en tant que "RH"
    Quand je lis "/consultants?q={tag}&include_inactive=true"
    Alors je reçois le statut 200
    Et la liste contient 1 élément
