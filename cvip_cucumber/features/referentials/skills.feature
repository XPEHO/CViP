# language: fr
Fonctionnalité: Référentiel de compétences

  Contexte:
    Soit je suis connecté en tant qu’administrateur

  Scénario: Créer une compétence en normalisant les espaces
    Soit l'élément "front" est créé sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} Front" }
      """
    Quand j’envoie une requête POST sur "/skills" avec le corps :
      """
      { "name": "  {tag}   Vue  3 ", "category_id": "{id:front}" }
      """
    Alors je reçois le statut 201
    Et le champ "name" vaut "{tag} Vue 3"
    Et le champ "kind" vaut "technical"
    Et le champ "category" vaut "{tag} Front"
    Et le champ "active" vaut "true"
    Et le champ "merged_into_id" vaut "null"

  Scénario: Refuser un doublon sans tenir compte de la casse
    Soit l'élément "angular" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Angular" }
      """
    Quand j’envoie une requête POST sur "/skills" avec le corps :
      """
      { "name": "{tag} ANGULAR" }
      """
    Alors je reçois l’erreur "SKILL_DUPLICATE" avec le statut 409

  Plan du Scénario: Refuser une saisie invalide
    Quand j’envoie une requête POST sur "/skills" avec le corps :
      """
      <corps>
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

    Exemples:
      | corps                                    |
      | {}                                       |
      | { "name": "   " }                        |
      | { "name": "{tag} X", "kind": "autre" }   |
      | { "name": "{tag} X", "inconnu": 1 }      |

  Scénario: Un identifiant mal formé est refusé et un identifiant inconnu est introuvable
    Quand je lis "/skills/pas-un-uuid"
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand je lis "/skills/3f2b8c1e-5d4a-4e7b-9c6a-1b2c3d4e5f60"
    Alors je reçois l’erreur "SKILL_NOT_FOUND" avec le statut 404
    Quand j’envoie une requête PATCH sur "/skills/3f2b8c1e-5d4a-4e7b-9c6a-1b2c3d4e5f60" avec le corps :
      """
      { "name": "X" }
      """
    Alors je reçois l’erreur "SKILL_NOT_FOUND" avec le statut 404

  Scénario: Modifier puis désactiver une compétence
    Soit l'élément "cobol" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Cobol" }
      """
    Quand j’envoie une requête PATCH sur "/skills/{id:cobol}" avec le corps :
      """
      { "name": "{tag} COBOL", "kind": "functional" }
      """
    Alors je reçois le statut 200
    Et le champ "name" vaut "{tag} COBOL"
    Et le champ "kind" vaut "functional"
    Quand j’envoie une requête PATCH sur "/skills/{id:cobol}" avec le corps :
      """
      { "active": false }
      """
    Alors le champ "active" vaut "false"
    Quand je lis "/skills?active=false&q={tag}"
    Alors la liste contient "cobol"
    Quand je lis "/skills/suggest?q={tag} COBOL"
    Alors la liste est vide

  Scénario: L'autocomplétion propose d'abord les noms qui commencent par la saisie
    Soit l'élément "javascript" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag}-JavaScript" }
      """
    Et l'élément "java" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag}-Java" }
      """
    Et l'élément "core" est créé sur "/skills" avec le corps :
      """
      { "name": "Core {tag}-Java" }
      """
    Quand je lis "/skills/suggest?q={tag}-java"
    Alors je reçois le statut 200
    Et les valeurs du champ "name" de la liste sont, dans l’ordre :
      | {tag}-Java       |
      | {tag}-JavaScript |
      | Core {tag}-Java  |
    Quand je lis "/skills/suggest?q={tag}-java&limit=1"
    Alors la liste contient 1 élément
    Quand je lis "/skills/suggest?q="
    Alors la liste est vide
    Quand je lis "/skills/suggest?q=a&limit=500"
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: L'autocomplétion donne le nombre de consultants qui ont déclaré la compétence
    Soit l'élément "cible" est créé sur "/users" avec le corps :
      """
      { "email": "{tag}-declarant@example.org", "roles": ["consultant"], "first_name": "Camille", "last_name": "{tag}" }
      """
    Et l'élément "libre" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Compte libre" }
      """
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} Compte declare" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/skills/suggest?q={tag} Compte"
    Alors les valeurs du champ "consultant_count" de la liste sont, dans l’ordre :
      | 1 |
      | 0 |

  Scénario: Fusionner un doublon dans l'élément canonique
    Soit l'élément "react" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} React" }
      """
    Et l'élément "reactjs" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} ReactJS" }
      """
    Quand j’envoie une requête POST sur "/skills/{id:reactjs}/merge" avec le corps :
      """
      { "target_id": "{id:react}" }
      """
    Alors je reçois le statut 200
    Et le champ "id" vaut l’identifiant de "react"
    Quand je lis "/skills/{id:reactjs}"
    Alors le champ "merged_into_id" vaut l’identifiant de "react"
    Et le champ "active" vaut "false"
    Quand je lis "/skills?q={tag} React"
    Alors la liste contient "react"
    Et la liste ne contient pas "reactjs"
    Quand je lis "/skills?q={tag} React&include_merged=true"
    Alors la liste contient 2 éléments
    Quand je lis "/skills/suggest?q={tag} ReactJS"
    Alors la liste contient "react"

  Scénario: Refuser les fusions incohérentes
    Soit l'élément "a" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Merge A" }
      """
    Et l'élément "b" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Merge B" }
      """
    Et l'élément "c" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Merge C" }
      """
    Et l'élément "off" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Merge Off", "active": false }
      """
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      { "target_id": "{id:a}" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      {}
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      { "target_id": "3f2b8c1e-5d4a-4e7b-9c6a-1b2c3d4e5f60" }
      """
    Alors je reçois l’erreur "SKILL_NOT_FOUND" avec le statut 404
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      { "target_id": "{id:off}" }
      """
    Alors je reçois l’erreur "SKILL_TARGET_INACTIVE" avec le statut 409
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      { "target_id": "{id:b}" }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      { "target_id": "{id:c}" }
      """
    Alors je reçois l’erreur "SKILL_ALREADY_MERGED" avec le statut 409
    Quand j’envoie une requête POST sur "/skills/{id:c}/merge" avec le corps :
      """
      { "target_id": "{id:a}" }
      """
    Alors je reçois l’erreur "SKILL_TARGET_MERGED" avec le statut 409
    Quand j’envoie une requête PATCH sur "/skills/{id:a}" avec le corps :
      """
      { "active": true }
      """
    Alors je reçois l’erreur "SKILL_MERGED" avec le statut 409

  Scénario: Les fusions successives sont aplaties
    Soit l'élément "a" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Chain A" }
      """
    Et l'élément "b" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Chain B" }
      """
    Et l'élément "c" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Chain C" }
      """
    Quand j’envoie une requête POST sur "/skills/{id:a}/merge" avec le corps :
      """
      { "target_id": "{id:b}" }
      """
    Et j’envoie une requête POST sur "/skills/{id:b}/merge" avec le corps :
      """
      { "target_id": "{id:c}" }
      """
    Et je lis "/skills/{id:a}"
    Alors le champ "merged_into_id" vaut l’identifiant de "c"

  Scénario: La saisie libre réutilise la compétence existante ou la crée
    Quand j’envoie une requête POST sur "/skills/resolve" avec le corps :
      """
      { "name": "{tag}  Kotlin" }
      """
    Alors je reçois le statut 201
    Et le champ "name" vaut "{tag} Kotlin"
    Soit l'élément "kotlin" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Kotlin/JVM" }
      """
    Quand j’envoie une requête POST sur "/skills/resolve" avec le corps :
      """
      { "name": "{tag} kotlin/jvm" }
      """
    Alors je reçois le statut 200
    Et le champ "id" vaut l’identifiant de "kotlin"

  Scénario: Une compétence désactivée ne peut pas être réutilisée
    Soit l'élément "go" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Go", "active": false }
      """
    Quand j’envoie une requête POST sur "/skills/resolve" avec le corps :
      """
      { "name": "{tag} go" }
      """
    Alors je reçois l’erreur "SKILL_DISABLED" avec le statut 409
    Quand j’envoie une requête POST sur "/skills/resolve" avec le corps :
      """
      { "name": "" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Les RH gèrent les catégories, les autres rôles les lisent
    Soit l'élément "outils" est créé sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} Outils" }
      """
    Et l'élément "git" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Git", "category_id": "{id:outils}" }
      """
    Quand j’envoie une requête DELETE sur "/skill-categories/{id:outils}"
    Alors je reçois l’erreur "SKILL_CATEGORY_NOT_EMPTY" avec le statut 409
    Soit je suis connecté en tant que "commercial"
    Quand je lis "/skill-categories"
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} Refusée" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Un administrateur règle le délai de mise à jour des CV
    Quand j’envoie une requête PATCH sur "/settings" avec le corps :
      """
      { "stale_after_days": 180 }
      """
    Alors je reçois le statut 200
    Et le champ "stale_after_days" vaut "180"
    Quand j’envoie une requête PATCH sur "/settings" avec le corps :
      """
      { "stale_after_days": 0 }
      """
    Alors je reçois le statut 400
