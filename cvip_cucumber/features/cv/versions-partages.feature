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

  Scénario: Une version réécrit le titre et réordonne les compétences et les expériences
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Tech lead Vue", "years_of_experience": 8,
          "summary": "Synthèse **réécrite** pour l’appel d’offres.",
          "skills": [
            { "name": "PostgreSQL", "level": 4, "years": 4 },
            { "name": "Vue.js", "level": 5, "years": 6 },
            { "name": "Kotlin", "level": 2, "years": 1 }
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
    Et les compétences de la version sont, dans l’ordre :
      | PostgreSQL |
      | Vue.js     |
      | Kotlin     |
    Et les expériences de la version sont, dans l’ordre :
      | Autre client  |
      | Client fictif |
    Quand je lis "/versions/{id:version}/preview"
    Alors je reçois le statut 200
    Et la réponse contient le texte "Tech lead Vue"

  Scénario: L'aperçu d'une version montre les modifications non enregistrées sans rien écrire
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Titre enregistré", "years_of_experience": 8,
          "summary": "", "skills": [], "languages": [], "education": [], "certifications": [],
          "experiences": [], "sectors": [], "interests": ""
        } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/versions/{id:version}/preview" avec le corps :
      """
      { "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Titre en cours de saisie", "years_of_experience": 8,
          "summary": "", "skills": [], "languages": [], "education": [], "certifications": [],
          "experiences": [], "sectors": [], "interests": ""
        } }
      """
    Alors je reçois le statut 200
    Et la réponse contient le texte "Titre en cours de saisie"
    Quand j’envoie une requête POST sur "/versions/{id:version}/preview" avec le corps :
      """
      { "name": "Autre" }
      """
    Alors je reçois le statut 400
    Quand je lis "/versions/{id:version}"
    Alors la version a pour titre "Titre enregistré"

  Scénario: Une version porte l'expertise IA, le type des expériences et les catégories en tuiles
    # The category of a skill comes from the referential, through the master CV the version copies.
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et l'élément "front" est créé sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} Front-end" }
      """
    Et l'élément "devops" est créé sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} DevOps" }
      """
    Et l'élément "vue" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Vue.js", "category_id": "{id:front}" }
      """
    Et l'élément "docker" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Docker", "category_id": "{id:devops}" }
      """
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} Vue.js", "level": 5, "years": 6 }, { "name": "{tag} Docker", "level": 4, "years": 4 }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Et je reprends la session "commercial"
    Et l'élément "version-ia" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO IA" }
      """
    Quand j’envoie une requête PATCH sur "/versions/{id:version-ia}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Tech lead", "years_of_experience": 8,
          "summary": "", "ai_expertise": "Revue de code **assistée** par IA.",
          "skills": [
            { "name": "{tag} Vue.js", "level": 5, "years": 6 },
            { "name": "{tag} Docker", "level": 4, "years": 4 }
          ],
          "languages": [], "education": [], "certifications": [],
          "experiences": [
            { "kind": "mission", "company": "Client fictif", "title": "Tech lead", "start_date": "2024-01-01", "end_date": null, "description": "", "skills": [] },
            { "kind": "previous", "company": "Ancienne entreprise", "title": "Développeur", "start_date": "2016-01-01", "end_date": "2019-12-31", "description": "", "skills": [] }
          ],
          "sectors": [], "interests": ""
        },
        "layout": {
          "order": ["summary", "skills", "aiExpertise", "experience"],
          "hidden": [], "featured_categories": ["{tag} DevOps", "{tag} Front-end"], "anonymized": false
        }
      }
      """
    Alors je reçois le statut 200
    Et l’expertise IA de la version vaut "Revue de code **assistée** par IA."
    Et les types des expériences de la version sont, dans l’ordre :
      | mission  |
      | previous |
    Et les catégories mises en avant de la version sont :
      | {tag} DevOps    |
      | {tag} Front-end |
    Quand je lis "/versions/{id:version-ia}/preview"
    Alors la réponse contient le texte "Expertise IA &amp; développement augmenté"
    Et la réponse contient le texte "Revue de code <strong>assistée</strong> par IA."
    Et la réponse contient le texte "Expériences antérieures"
    Et la réponse contient le texte "<strong>8 ans</strong><span>Expérience globale</span>"
    Et la réponse contient le texte "<strong>{tag} DevOps</strong><span>{tag} Docker</span>"

  Scénario: Une version reprend un écart du CV maître en gardant les choix du commercial
    # A category given in the referential after the version was made reaches it once the difference is taken.
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et l'élément "front" est créé sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} Front-end" }
      """
    Et l'élément "full" est créé sur "/skill-categories" avec le corps :
      """
      { "name": "{tag} Full-Stack" }
      """
    Et l'élément "vue" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Vue.js", "category_id": "{id:front}" }
      """
    Et l'élément "node" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Node.js" }
      """
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Synthèse du CV maître.", "skills": [{ "name": "{tag} Vue.js", "level": 5, "years": 6 }, { "name": "{tag} Node.js", "level": 4, "years": 4 }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Et je garde cette session sous le nom "administrateur"
    Et je reprends la session "commercial"
    Et l'élément "version-resync" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO resync" }
      """
    Et j’envoie une requête PATCH sur "/versions/{id:version-resync}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Tech lead", "years_of_experience": null,
          "summary": "Synthèse réécrite.",
          "skills": [
            { "name": "{tag} Vue.js", "level": 5, "years": 6 },
            { "name": "{tag} Node.js", "level": 4, "years": 4 }
          ],
          "languages": [], "education": [], "certifications": [], "experiences": [], "sectors": [], "interests": ""
        },
        "layout": { "order": ["summary", "skills"], "hidden": [], "featured_categories": ["{tag} Front-end"], "anonymized": true }
      }
      """
    Et je reprends la session "administrateur"
    Et j’envoie une requête PATCH sur "/skills/{id:node}" avec le corps :
      """
      { "category_id": "{id:full}" }
      """
    Alors je reçois le statut 200
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version-resync}"
    Alors la version est en écart avec le CV maître
    Quand je lis "/versions/{id:version-resync}/diff"
    Et je mémorise la réponse sous le nom "ecarts"
    Et j’envoie une requête POST sur "/versions/{id:version-resync}/resync" avec le corps :
      """
      { "take": ["{item:ecarts.sections.0.entries.0.id}"] }
      """
    Alors je reçois le statut 200
    Et la synthèse de la version vaut "Synthèse réécrite."
    Et les catégories des compétences de la version sont, dans l’ordre :
      | {tag} Vue.js  | {tag} Front-end  |
      | {tag} Node.js | {tag} Full-Stack |
    Et les catégories mises en avant de la version sont :
      | {tag} Front-end |
    # Nothing is saved yet: the difference still counts until it is settled.
    Quand je lis "/versions/{id:version-resync}"
    Alors la version est en écart avec le CV maître

  Scénario: Un écart gardé ne compte plus, jusqu'au prochain changement du CV maître au même endroit
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et je garde cette session sous le nom "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Première synthèse.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version}/diff"
    Et je mémorise la réponse sous le nom "ecarts"
    Et j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "settled_gaps": ["{item:ecarts.sections.0.entries.0.id}"] }
      """
    Alors je reçois le statut 200
    Et la version n’est plus en écart avec le CV maître
    Et la synthèse de la version vaut ""
    Quand je reprends la session "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Seconde synthèse.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Et je reprends la session "commercial"
    Et je lis "/versions/{id:version}"
    Alors la version est en écart avec le CV maître
    Quand j’envoie une requête POST sur "/versions/{id:version}/resync" avec le corps :
      """
      { "take": ["{item:ecarts.sections.0.entries.0.id}"] }
      """
    Alors je reçois l’erreur "VERSION_GAP_CHANGED" avec le statut 409

  Scénario: Un ajout refusé est proposé à nouveau s'il change, et reste proposé aux autres versions
    Soit l'élément "autre-version" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} Autre AO" }
      """
    Et je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et je garde cette session sous le nom "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "languages": [{ "code": "en", "level": "B2" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version}/diff"
    Et je mémorise la réponse sous le nom "ecarts"
    Et j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "settled_gaps": ["{item:ecarts.sections.0.entries.0.id}"] }
      """
    Alors je reçois le statut 200
    Et la version n’est plus en écart avec le CV maître
    Quand je lis "/versions/{id:autre-version}/diff"
    Alors la rubrique "languages" des écarts a un élément "added"
    Quand je reprends la session "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "languages": [{ "code": "en", "level": "C1" }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Et je reprends la session "commercial"
    Et je lis "/versions/{id:version}/diff"
    Alors la rubrique "languages" des écarts a un élément "added"

  Plan du Scénario: Une compétence masquée le reste une fois <changement> dans le référentiel
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et l'élément "outil" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Outil" }
      """
    Et l'élément "autre" est créé sur "/skills" avec le corps :
      """
      { "name": "{tag} Autre" }
      """
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [{ "name": "{tag} Outil", "level": 3, "years": 2 }], "experiences": [], "sectors": [], "interests": "" } }
      """
    Et je garde cette session sous le nom "administrateur"
    Et je reprends la session "commercial"
    Et l'élément "version-masque" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO masque" }
      """
    Et j’envoie une requête PATCH sur "/versions/{id:version-masque}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": null, "years_of_experience": null, "summary": "",
          "skills": [{ "name": "{tag} Outil", "level": 3, "years": 2, "hidden": true }],
          "languages": [], "education": [], "certifications": [], "experiences": [], "sectors": [], "interests": ""
        }
      }
      """
    Alors je reçois le statut 200
    Quand je reprends la session "administrateur"
    Et j’envoie une requête <méthode> sur "<chemin>" avec le corps :
      """
      <corps>
      """
    Alors je reçois le statut 200
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version-masque}/diff"
    Alors la rubrique "skills" des écarts a un élément "modified"
    Soit je mémorise la réponse sous le nom "ecarts"
    Quand j’envoie une requête POST sur "/versions/{id:version-masque}/resync" avec le corps :
      """
      { "take": ["{item:ecarts.sections.0.entries.0.id}"] }
      """
    Alors je reçois le statut 200
    Et la version a pour seule compétence "{tag} <nom>", masquée

    Exemples:
      | changement | méthode | chemin                   | corps                         | nom      |
      | renommée   | PATCH   | /skills/{id:outil}       | { "name": "{tag} Logiciel" }  | Logiciel |
      | fusionnée  | POST    | /skills/{id:outil}/merge | { "target_id": "{id:autre}" } | Autre    |

  Scénario: Une expérience dont le CV maître corrige la date garde son texte réécrit
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et je garde cette session sous le nom "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "languages": [], "experiences": [{ "kind": "mission", "company": "Enseigne Alpha", "title": "Product Owner", "start_date": "2024-01-01", "end_date": null, "description": "Texte du CV maître.", "skills": [] }], "sectors": [], "interests": "" } }
      """
    Et je reprends la session "commercial"
    Et l'élément "version-texte" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO texte" }
      """
    Et j’envoie une requête PATCH sur "/versions/{id:version-texte}" avec le corps :
      """
      {
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": null, "years_of_experience": null, "summary": "",
          "skills": [], "languages": [], "education": [], "certifications": [], "sectors": [], "interests": "",
          "experiences": [{ "kind": "mission", "company": "Enseigne Alpha", "title": "Product Owner", "start_date": "2024-01-01", "end_date": null, "description": "Texte réécrit.", "skills": [] }]
        }
      }
      """
    Alors je reçois le statut 200
    Quand je reprends la session "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "", "skills": [], "languages": [], "experiences": [{ "kind": "mission", "company": "Enseigne Alpha", "title": "Product Owner", "start_date": "2024-03-01", "end_date": null, "description": "Texte du CV maître.", "skills": [] }], "sectors": [], "interests": "" } }
      """
    Et je reprends la session "commercial"
    Et je lis "/versions/{id:version-texte}/diff"
    Alors la rubrique "experiences" des écarts a un élément "modified"
    Soit je mémorise la réponse sous le nom "ecarts"
    Quand j’envoie une requête POST sur "/versions/{id:version-texte}/resync" avec le corps :
      """
      { "take": ["{item:ecarts.sections.0.entries.0.id}"] }
      """
    Alors je reçois le statut 200
    Et l’expérience de la version chez "Enseigne Alpha" commence le "2024-03-01" avec le texte "Texte réécrit."

  Scénario: Une version garde le client choisi, figé après l'envoi
    Soit l'élément "client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Client" }
      """
    Et l'élément "autre-client" est créé sur "/clients" avec le corps :
      """
      { "name": "{tag} Autre client" }
      """
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "client_id": "{id:client}" }
      """
    Alors je reçois le statut 200
    Et la version est préparée pour le client "{tag} Client"
    Quand j’envoie une requête POST sur "/versions/{id:version}/duplicate" avec le corps :
      """
      { "name": "{tag} Suite", "client_id": "{id:autre-client}" }
      """
    Alors je reçois le statut 201
    Et le champ "name" vaut "{tag} Suite"
    Et la version est préparée pour le client "{tag} Autre client"
    Quand j’envoie une requête POST sur "/clients/{id:autre-client}/archive"
    Et j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "client_id": "{id:autre-client}" }
      """
    Alors je reçois l’erreur "VERSION_INVALID_REFERENCE" avec le statut 400
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "sent" }
      """
    Et j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "client_id": null }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409

  Scénario: Seule une version archivée se supprime, avec ses partages
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Ada Client", "email": "ada-{tag}@client.example" }] }
      """
    Et j’envoie une requête DELETE sur "/versions/{id:version}"
    Alors je reçois l’erreur "VERSION_NOT_ARCHIVED" avec le statut 409
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "archived" }
      """
    Et j’envoie une requête DELETE sur "/versions/{id:version}"
    Alors je reçois le statut 204
    Quand je lis "/versions/{id:version}"
    Alors je reçois l’erreur "VERSION_NOT_FOUND" avec le statut 404
    Quand le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 404

  Scénario: Seul un enregistrement qui change le CV maître met ses versions en écart
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Synthèse du CV maître.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Soit je garde cette session sous le nom "administrateur"
    Et je reprends la session "commercial"
    Et l'élément "version-ecart" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO écart" }
      """
    Quand je reprends la session "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Synthèse du CV maître.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/versions/{id:version-ecart}"
    Alors la version n’est plus en écart avec le CV maître
    Quand j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Synthèse modifiée.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/versions/{id:version-ecart}"
    Alors la version est en écart avec le CV maître

  Scénario: Le détail des écarts d'une version prend le CV maître pour source, sans rien écrire
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Synthèse du CV maître.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Soit je garde cette session sous le nom "administrateur"
    Et je reprends la session "commercial"
    Et l'élément "version-detail" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO détail" }
      """
    Quand je reprends la session "administrateur"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "Synthèse modifiée.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand je lis "/versions/{id:version-detail}/diff"
    Alors je reçois le statut 200
    Et la rubrique "summary" des écarts a un élément "modified" où la version a "Synthèse du CV maître." et le CV maître "Synthèse modifiée."
    Quand je lis "/versions/{id:version-detail}"
    Alors la version est en écart avec le CV maître
    Quand je lis "/versions/00000000-0000-4000-8000-000000000000/diff"
    Alors je reçois l’erreur "VERSION_NOT_FOUND" avec le statut 404

  Scénario: Déclarer le CV maître à jour ne met aucune version en écart, et se réserve à qui peut l'enregistrer
    Soit l'élément "version-confirmee" est créé sur "/consultants/{item:cible.consultant_id}/versions" avec le corps :
      """
      { "name": "{tag} AO confirmée" }
      """
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Et je mémorise la réponse sous le nom "lu"
    Et j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/confirm" avec le corps :
      """
      { "updated_at": "{item:lu.updated_at}" }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403
    Soit je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/confirm" avec le corps :
      """
      { "updated_at": "{item:lu.updated_at}" }
      """
    Alors je reçois le statut 200
    Quand je mémorise la réponse sous le nom "confirmation"
    Et je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors le champ "confirmed_at" vaut "{item:confirmation.confirmed_at}"
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version-confirmee}"
    Alors la version n’est plus en écart avec le CV maître

  Scénario: Un CV maître modifié depuis qu'il a été lu ne se déclare pas à jour
    Soit je suis connecté en tant qu’administrateur
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Et je mémorise la réponse sous le nom "lu"
    Et j’enregistre le CV maître sur "/consultants/{item:cible.consultant_id}/cv" avec le corps :
      """
      { "content": { "summary": "{tag} Modifié par un autre.", "skills": [], "experiences": [], "sectors": [], "interests": "" } }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/confirm" avec le corps :
      """
      { "updated_at": "{item:lu.updated_at}" }
      """
    Alors je reçois l’erreur "CV_CONFLICT" avec le statut 409
    Quand j’envoie une requête POST sur "/consultants/{item:cible.consultant_id}/cv/confirm" avec le corps :
      """
      {}
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Reprendre des écarts refuse un corps invalide et une version envoyée, et un manager n'en reprend pas
    Quand j’envoie une requête POST sur "/versions/{id:version}/resync" avec le corps :
      """
      { "take": "tout" }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "sent" }
      """
    Et j’envoie une requête POST sur "/versions/{id:version}/resync" avec le corps :
      """
      { "take": [] }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409
    Soit je suis connecté en tant que "manager"
    Quand j’envoie une requête POST sur "/versions/{id:version}/resync" avec le corps :
      """
      { "take": [] }
      """
    Alors je reçois l’erreur "FORBIDDEN" avec le statut 403

  Scénario: Une version met en avant 3 catégories de compétences au plus
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "layout": { "featured_categories": ["Front-end", "Back-end", "DevOps", "Data"] } }
      """
    Alors je reçois l’erreur "VALIDATION_ERROR" avec le statut 400

  Scénario: Le CV partagé présente le commercial qui l'envoie comme ingénieur d'affaires
    Quand je lis "/auth/me"
    Et je mémorise la réponse sous le nom "vendeur"
    Et je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et j’envoie une requête PATCH sur "/users/{item:vendeur.id}" avec le corps :
      """
      { "name": "Dominique {tag}", "phone": "03 20 00 00 00" }
      """
    Alors je reçois le statut 200
    Quand je reprends la session "commercial"
    Et l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Ana Client", "email": "ana-{tag}@client.example" }] }
      """
    Et le destinataire 1 de "partage" saisit son mot de passe
    Et le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 200
    Et la page contient "Ingénieur d’affaires : <strong>Dominique {tag}</strong>"
    Et la page contient "03 20 00 00 00"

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

  Scénario: Une version envoyée ou archivée ne se modifie plus, hors son nom et son archivage
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Ari Client", "email": "ari-{tag}@client.example" }] }
      """
    Et j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      {
        "name": "{tag} AO refusé",
        "content": {
          "first_name": "Camille", "last_name": "{tag}", "job_title": "Titre modifié", "years_of_experience": 8,
          "summary": "", "skills": [], "languages": [], "education": [], "certifications": [],
          "experiences": [], "sectors": [], "interests": ""
        }
      }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "layout": { "order": ["summary"], "hidden": [], "featured_categories": [], "anonymized": true } }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "draft" }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409
    Quand je lis "/versions/{id:version}"
    Alors le champ "name" vaut "{tag} AO"
    Et le champ "status" vaut "sent"
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "name": "{tag} AO renommé", "status": "sent" }
      """
    Alors je reçois le statut 200
    Et le champ "name" vaut "{tag} AO renommé"
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "archived" }
      """
    Alors je reçois le statut 200
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "sent" }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "name": "{tag} AO archivé" }
      """
    Alors je reçois le statut 200
    Et le champ "status" vaut "archived"
    Quand j’envoie une requête POST sur "/versions/{id:version}/duplicate"
    Alors je reçois le statut 201
    Et le champ "status" vaut "draft"

  Scénario: Une version envoyée se partage encore, archiver coupe ses liens et une version archivée ne se partage plus
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Ari Client", "email": "ari-{tag}@client.example" }] }
      """
    Et l'élément "autre partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Bo Client", "email": "bo-{tag}@client.example" }] }
      """
    Et le destinataire 1 de "partage" saisit son mot de passe
    Alors la page répond avec le statut 303
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "status": "archived" }
      """
    Alors je reçois le statut 200
    Quand le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 404
    Et la page contient "n’est plus disponible"
    Quand le destinataire 1 de "autre partage" ouvre son lien
    Alors la page répond avec le statut 404
    Et la page contient "n’est plus disponible"
    Quand j’envoie une requête POST sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Cy Client", "email": "cy-{tag}@client.example" }] }
      """
    Alors je reçois l’erreur "VERSION_LOCKED" avec le statut 409

  Scénario: Désactiver un consultant révoque ses partages actifs
    Quand l'élément "partage" est créé sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Ari Client", "email": "ari-{tag}@client.example" }] }
      """
    Et le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 200
    Quand je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et j’envoie une requête PATCH sur "/users/{id:cible}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200
    Quand le destinataire 1 de "partage" ouvre son lien
    Alors la page répond avec le statut 404
    Et la page contient "n’est plus disponible"
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version}/shares"
    Alors je reçois le statut 200

  Scénario: Les versions d'un consultant désactivé se lisent mais ne s'écrivent plus, jusqu'à sa réactivation
    Quand je garde cette session sous le nom "commercial"
    Et je suis connecté en tant qu’administrateur
    Et j’envoie une requête PATCH sur "/users/{id:cible}" avec le corps :
      """
      { "active": false }
      """
    Alors je reçois le statut 200
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version}"
    Alors je reçois le statut 200
    Et le champ "consultant_active" vaut "false"
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors je reçois le statut 200
    Et le champ "consultant_active" vaut "false"
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "name": "{tag} Autre nom" }
      """
    Alors je reçois l’erreur "CONSULTANT_INACTIVE" avec le statut 409
    Quand j’envoie une requête POST sur "/versions/{id:version}/duplicate"
    Alors je reçois l’erreur "CONSULTANT_INACTIVE" avec le statut 409
    Quand j’envoie une requête POST sur "/versions/{id:version}/shares" avec le corps :
      """
      { "recipients": [{ "name": "Cy Client", "email": "cy-{tag}@client.example" }] }
      """
    Alors je reçois l’erreur "CONSULTANT_INACTIVE" avec le statut 409
    Quand je suis connecté en tant qu’administrateur
    Et j’envoie une requête PATCH sur "/users/{id:cible}" avec le corps :
      """
      { "active": true }
      """
    Alors je reçois le statut 200
    Quand je reprends la session "commercial"
    Et je lis "/versions/{id:version}"
    Alors le champ "consultant_active" vaut "true"
    Quand je lis "/consultants/{item:cible.consultant_id}/cv"
    Alors le champ "consultant_active" vaut "true"
    Quand j’envoie une requête PATCH sur "/versions/{id:version}" avec le corps :
      """
      { "name": "{tag} Autre nom" }
      """
    Alors je reçois le statut 200
