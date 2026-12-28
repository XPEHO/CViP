import { openAs } from './support/api'
import type { MockRoutes } from './support/api'
import {
  accessRequest,
  account,
  cvContent,
  inDays,
  share,
  skill,
  SKILL_LEVELS,
  user,
} from './support/data'
import { expect, expectNoA11yViolations, test } from './support/fixtures'

/** Calendar date `days` days from now. */
const dayIn = (days: number) => inDays(days).slice(0, 10)

/** Mission running for Inès, with nothing after it. */
const OVERVIEW = {
  consultants: [
    { id: 'ines', name: 'Inès Modèle', job_title: 'Testeuse' },
    { id: 'hugo', name: 'Hugo Démo', job_title: 'Développeur Java' },
  ],
  missions: [
    {
      id: 'm1',
      consultant_id: 'ines',
      project_id: 'p1',
      project_name: 'Prévision des ventes',
      client_id: 'cl1',
      client_name: 'Enseigne Alpha',
      role: 'Testeuse',
      start_on: dayIn(-200),
      planned_end_on: dayIn(20),
      actual_end_on: null,
      status: 'ongoing',
    },
  ],
}

/** Draft version whose master CV changed. */
const DRAFT = {
  id: 'v2',
  name: 'Data engineer',
  status: 'draft',
  updated_at: inDays(-2),
  client: null,
  consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
  gaps: 2,
}

/** Everything a home page can read, empty. */
const EMPTY: MockRoutes = {
  'GET /shares': { json: { items: [], total: 0 } },
  'GET /shares/locked': { json: [] },
  'GET /versions': { json: [] },
  'GET /missions': { json: { consultants: [], missions: [] } },
  'GET /consultants': { json: [] },
  'GET /users': { json: [] },
  'GET /skills': { json: [] },
  'GET /certifications': { json: [] },
  'GET /sectors': { json: [] },
}

/** Home of a commercial with one of each thing waiting. */
const COMMERCIAL: MockRoutes = {
  ...EMPTY,
  'GET /access-requests': { json: [accessRequest()] },
  'GET /shares': { json: { items: [share({ expires_at: inDays(5) })], total: 1 } },
  'GET /missions': { json: OVERVIEW },
  'GET /versions': { json: [DRAFT] },
}

/** Mission a consultant added to their CV. */
const DECLARED = {
  id: 'e1',
  consultant_id: 'k1',
  consultant_name: 'Camille Exemple',
  client_id: null,
  client_name: 'Groupe Fictif',
  project_name: null,
  role: 'Testeuse',
  start_on: dayIn(-20),
}

/** Home of a consultant: a mission to describe and a CV not confirmed for a year. */
const CONSULTANT: MockRoutes = {
  ...EMPTY,
  'GET /consultants/c1/cv': {
    json: {
      content: {
        ...cvContent(),
        experiences: [{ ...cvContent().experiences[0]!, description: '', skills: [] }],
      },
      updated_at: inDays(-400),
      confirmed_at: null,
    },
  },
  'GET /shares': { json: { items: [share()], total: 1 } },
}

test.describe('accueil', () => {
  test('le commercial voit ce qui attend, le compte du menu et ses listes', async ({ page }) => {
    await openAs(page, user('commercial'), COMMERCIAL, '/')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bonjour Dominique')
    const tasks = page.getByRole('region', { name: 'À traiter' })
    await expect(tasks.getByRole('listitem')).toHaveCount(4)
    await expect(tasks).toContainText('Dana Demande demande un accès')
    await expect(tasks).toContainText('Un accès se ferme dans 5 jours')
    await expect(tasks).toContainText('La mission d’Inès Modèle finit le')
    await expect(tasks).toContainText('La version « Data engineer » a 2 écarts avec son CV maître.')
    await expect(page.getByText('4 choses à traiter.')).toBeVisible()
    await expect(
      page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', {
        name: /Accueil.*4 à traiter/,
      }),
    ).toBeVisible()
    const resume = page.getByRole('region', { name: 'Reprendre une version' })
    await expect(resume).toContainText('Data engineer')
    await expect(resume.getByRole('link', { name: 'Voir tous' })).toHaveAttribute(
      'href',
      '/consultants',
    )
    const free = page.getByRole('region', { name: 'Disponibles ou bientôt libres' })
    await expect(free).toContainText('Hugo Démo')
    await expect(free.getByRole('link', { name: 'Voir tous' })).toHaveAttribute('href', '/missions')
    await expect(page.getByRole('button', { name: 'Créer une version' })).toBeVisible()
  })

  test('les noms d’une tâche mènent à leur fiche', async ({ page }) => {
    await openAs(page, user('commercial'), COMMERCIAL, '/')
    const tasks = page.getByRole('region', { name: 'À traiter' })
    const version = tasks.getByRole('link', { name: 'AO fictif — Client exemple' }).first()

    await expect(version).toBeVisible()
    await expect(tasks.getByRole('link', { name: 'Camille Exemple' }).first()).toHaveAttribute(
      'href',
      '/consultants/c1',
    )
    await version.click()
    await expect(page).toHaveURL(/\/versions\/v1$/)
    await page.goBack()
    await expect(tasks).toBeVisible()
  })

  test('une demande d’accès traitée depuis l’accueil en sort', async ({ page }) => {
    let waiting = [accessRequest()]
    await openAs(
      page,
      user('commercial'),
      {
        ...EMPTY,
        'GET /access-requests': () => ({ json: waiting }),
        'POST /access-requests/q1/refuse': () => {
          waiting = []
          return { json: {} }
        },
      },
      '/',
    )

    await page.getByRole('button', { name: /^Refuser : Dana Demande/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Refuser cette demande ?' })
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Refuser' }).click()

    await expect(page.getByText('Demande refusée')).toBeVisible()
    await expect(page.getByRole('region', { name: 'À traiter' })).toContainText('Tout est traité.')
    await expect(page.getByText('Tout est à jour.')).toBeVisible()
  })

  test('« Me le rappeler demain » met une tâche de côté, et s’annule', async ({ page }) => {
    await openAs(
      page,
      user('commercial'),
      { ...EMPTY, 'GET /access-requests': { json: [accessRequest()] } },
      '/',
    )
    const tasks = page.getByRole('region', { name: 'À traiter' })

    await tasks.getByRole('button', { name: /^Me le rappeler demain/ }).click()

    await expect(tasks).toContainText('Tout est traité.')
    await page.reload()
    await expect(tasks).toContainText('Tout est traité.')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await tasks.getByRole('button', { name: /^Me le rappeler demain/ }).click()
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(tasks).toContainText('Dana Demande demande un accès')
  })

  test('le consultant ne voit que son CV et ses partages', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), CONSULTANT, '/')

    const tasks = page.getByRole('region', { name: 'À traiter' })
    await expect(tasks).toContainText('Décrivez votre mission chez Client A')
    await expect(tasks).toContainText('Votre CV date de')
    await expect(page.getByRole('region', { name: 'Mon CV' })).toContainText('Mis à jour il y a')
    await expect(page.getByRole('region', { name: 'Qui l’a reçu' })).toContainText('Enseigne Alpha')
    await expect(
      page.getByRole('button', { name: /Créer une version|Nouveau compte/ }),
    ).toHaveCount(0)
    const read = calls.map(({ path }) => path)
    for (const path of ['/consultants', '/versions', '/users', '/missions', '/shares/locked']) {
      expect(read).not.toContain(path)
    }

    await tasks.getByRole('button', { name: /^Compléter/ }).click()
    await expect(page).toHaveURL(/\/mon-cv\/parcours\?experience=0$/)
  })

  test('le consultant confirme son CV depuis l’accueil', async ({ page }) => {
    const calls = await openAs(
      page,
      user('consultant'),
      {
        ...CONSULTANT,
        'POST /consultants/c1/cv/confirm': {
          json: { content: cvContent(), updated_at: inDays(-400), confirmed_at: inDays(0) },
        },
      },
      '/',
    )

    await page.getByRole('button', { name: /^Mon CV est à jour/ }).click()

    await expect(
      page.getByText('Merci. La date de votre CV est celle d’aujourd’hui.'),
    ).toBeVisible()
    expect(calls.some(({ path }) => path.startsWith('/consultants/c1/cv/confirm'))).toBe(true)
  })

  test('les RH voient les référentiels et les comptes, et y agissent', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      {
        ...EMPTY,
        'GET /skills/to-review': {
          json: [{ id: 'r1', name: 'Kafka', author_name: 'Camille', author_consultant_id: null }],
        },
        'GET /skills': {
          json: [
            skill({ name: 'Kafka', needs_review: true }),
            skill({ id: 'r2', name: 'Postman', category_id: null, category: null }),
          ],
        },
        'GET /users': {
          json: [
            account({
              first_name: 'Hugo',
              last_name: 'Démo',
              must_change_password: true,
              temporary_password_expires_at: inDays(-2),
            }),
          ],
        },
      },
      '/',
    )
    const tasks = page.getByRole('region', { name: 'À traiter' })
    await expect(tasks).toContainText('« Kafka » : compétence créée par Camille')
    await expect(tasks).toContainText('1 compétence sans catégorie')
    await expect(tasks).toContainText('Le mot de passe provisoire d’Hugo Démo a expiré')
    await expect(page.getByRole('region', { name: 'Référentiels' })).toContainText('2 éléments')
    await expect(page.getByRole('button', { name: 'Nouveau compte' })).toBeVisible()
    await expectNoA11yViolations(page)

    await tasks.getByRole('button', { name: /^Réinitialiser le mot de passe/ }).click()

    await expect(page).toHaveURL(/\/comptes$/)
    await expect(page.getByRole('dialog', { name: /mot de passe/i })).toBeVisible()
  })

  test('« À traiter » montre vingt tâches, puis la suite à la demande', async ({ page }) => {
    const drafts = Array.from({ length: 45 }, (_, n) => ({
      ...DRAFT,
      id: `v${n}`,
      consultant: { id: `c${n}`, first_name: 'Camille', last_name: `Exemple ${n}` },
    }))
    await openAs(
      page,
      user('commercial'),
      { ...EMPTY, 'GET /access-requests': { json: [] }, 'GET /versions': { json: drafts } },
      '/',
    )

    const tasks = page.getByRole('region', { name: 'À traiter' }).getByRole('listitem')
    await expect(tasks).toHaveCount(20)
    await expect(page.getByText('45 choses à traiter.')).toBeVisible()

    const more = page.getByRole('button', { name: 'Afficher plus de tâches' })
    await more.click()
    await expect(tasks).toHaveCount(40)
    await expect(tasks.nth(20).getByRole('button', { name: 'Voir les écarts' })).toBeFocused()

    await more.click()
    await expect(tasks).toHaveCount(45)
    await expect(more).toHaveCount(0)
  })

  test('crée la mission ajoutée par un consultant, avec son client', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...EMPTY,
        'GET /access-requests': { json: [] },
        'GET /missions/declared': { json: [DECLARED] },
        'GET /clients/names': { json: [] },
        'GET /projects': { json: { items: [], total: 0 } },
        'POST /missions/declared/:id/mission': { status: 201, json: { id: 'j1' } },
      },
      '/',
    )
    await expect(page.getByText('Elle est sur son CV, mais pas dans Missions.')).toBeVisible()

    await page.getByRole('button', { name: /^Créer la mission : Camille/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer la mission' })
    await expect(dialog.getByText(/Ce client sera créé avec ce seul nom/)).toBeVisible()
    await dialog.getByLabel('Nom du projet').fill('Socle')
    await expectNoA11yViolations(page)
    await dialog.getByRole('button', { name: 'Créer la mission' }).click()

    await expect(page.getByText('Mission créée et reliée au CV du consultant')).toBeVisible()
    expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      client_id: null,
      project_id: null,
      project_name: 'Socle',
      role: 'Testeuse',
    })
  })

  test('ignore une mission ajoutée, puis revient sur ce choix', async ({ page }) => {
    let dismissed = false
    await openAs(
      page,
      user('commercial'),
      {
        ...EMPTY,
        'GET /access-requests': { json: [] },
        'GET /missions/declared': () => ({ json: dismissed ? [] : [DECLARED] }),
        'PATCH /missions/declared/:id': ({ body }) => {
          dismissed = (body as { dismissed: boolean }).dismissed
          return { status: 200 }
        },
      },
      '/',
    )
    const task = page.getByRole('button', { name: /^Ignorer : Camille/ })

    await task.click()

    await expect(task).toHaveCount(0)
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(task).toBeVisible()
  })

  test('une liste des référentiels en panne est signalée à côté des autres', async ({ page }) => {
    await openAs(
      page,
      user('hr'),
      {
        ...EMPTY,
        'GET /skills/to-review': { json: [] },
        'GET /sectors': {
          status: 500,
          json: { code: 'INTERNAL_ERROR', message: 'Erreur interne.' },
        },
      },
      '/',
    )

    const box = page.getByRole('region', { name: 'Référentiels' })
    await expect(box).toContainText('Certifications')
    await expect(box).toContainText('Chargement impossible.')
  })

  test('le manager voit les consultants sans mission et les CV anciens', async ({ page }) => {
    await openAs(
      page,
      user('manager'),
      {
        ...EMPTY,
        'GET /missions': { json: OVERVIEW },
        'GET /consultants': {
          json: [
            {
              id: 'hugo',
              first_name: 'Hugo',
              last_name: 'Démo',
              job_title: null,
              years_of_experience: null,
              cv_updated_at: inDays(-400),
              cv_confirmed_at: null,
              skills: [],
              city: null,
            },
          ],
        },
      },
      '/',
    )

    const tasks = page.getByRole('region', { name: 'À traiter' })
    await expect(tasks).toContainText('Hugo Démo est sans mission')
    await expect(tasks).toContainText('Le CV d’Hugo Démo date de')
    await expect(tasks.getByRole('button', { name: /^Voir le CV/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Prochaines fins de mission' })).toContainText(
      'Inès Modèle',
    )
    await expect(page.getByRole('region', { name: 'CV les plus anciens' })).toContainText(
      'Hugo Démo',
    )
    await expect(page.getByRole('button', { name: 'Créer', exact: true })).toHaveCount(0)
  })

  test('l’administrateur voit les liens bloqués en tête', async ({ page }) => {
    await openAs(
      page,
      user('admin'),
      {
        ...COMMERCIAL,
        'GET /shares/locked': {
          json: [
            {
              recipient_id: 'r1',
              recipient_name: 'Alex Lecteur',
              client: { id: 'cl1', name: 'Enseigne Alpha' },
              locked_at: inDays(0),
              version: { id: 'v1', name: 'AO fictif', status: 'sent' },
              consultant: { id: 'c1', first_name: 'Camille', last_name: 'Exemple' },
            },
          ],
        },
      },
      '/',
    )

    await expect(
      page.getByRole('region', { name: 'À traiter' }).getByRole('listitem').first(),
    ).toContainText('Le lien d’Alex Lecteur a été bloqué 15 minutes')
    await expect(page.getByRole('region', { name: 'Comptes' })).toBeVisible()
  })

  test('qui cumule deux rôles voit les tâches des deux', async ({ page }) => {
    await openAs(
      page,
      user('commercial', { roles: ['commercial', 'consultant'] }),
      { ...CONSULTANT, 'GET /access-requests': { json: [accessRequest()] } },
      '/',
    )

    const tasks = page.getByRole('region', { name: 'À traiter' })
    await expect(tasks).toContainText('Décrivez votre mission chez Client A')
    await expect(tasks).toContainText('Dana Demande demande un accès')
    await expect(page.getByRole('region', { name: 'Mon CV' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Reprendre une version' })).toBeVisible()
  })

  test('une lecture en panne laisse le reste de la page, et se réessaie', async ({ page }) => {
    let down = true
    await openAs(
      page,
      user('commercial'),
      {
        ...COMMERCIAL,
        'GET /missions': () =>
          down
            ? { status: 500, json: { code: 'INTERNAL_ERROR', message: 'Erreur interne.' } }
            : { json: OVERVIEW },
      },
      '/',
    )
    const tasks = page.getByRole('region', { name: 'À traiter' })
    await expect(tasks.getByRole('alert')).toContainText('n’a pas pu être lue')
    await expect(tasks).toContainText('Dana Demande demande un accès')
    await expect(page.getByRole('region', { name: 'Disponibles ou bientôt libres' })).toContainText(
      'Chargement impossible.',
    )
    await expectNoA11yViolations(page)

    down = false
    await tasks.getByRole('button', { name: 'Réessayer' }).click()

    await expect(tasks).toContainText('La mission d’Inès Modèle finit le')
    await expect(tasks.getByRole('alert')).toHaveCount(0)
  })
})

/** What the search of a commercial reads. */
const SEARCHED: MockRoutes = {
  ...EMPTY,
  'GET /consultants': {
    json: [
      {
        id: 'ines',
        first_name: 'Inès',
        last_name: 'Modèle',
        job_title: 'Testeuse',
        years_of_experience: 4,
        cv_updated_at: inDays(-3),
        cv_confirmed_at: null,
        skills: ['Cypress'],
        city: null,
      },
    ],
  },
  'GET /versions': { json: [DRAFT] },
  'GET /clients': {
    json: { items: [{ id: 'cl1', name: 'Enseigne Alpha', sector_name: 'Commerce' }], total: 1 },
  },
  'GET /projects': {
    json: {
      items: [{ id: 'p1', name: 'Prévision des ventes', client_name: 'Enseigne Alpha' }],
      total: 1,
    },
  },
}

test.describe('rechercher et créer', () => {
  test('Ctrl K ouvre la recherche, les flèches choisissent, Entrée ouvre', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Raccourci clavier : profil bureau seulement.')
    await openAs(page, user('commercial'), SEARCHED, '/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour')

    await page.keyboard.press('Control+k')

    const dialog = page.getByRole('dialog', { name: 'Rechercher' })
    const field = dialog.getByRole('combobox', { name: 'Rechercher' })
    await expect(field).toBeFocused()
    await expect(dialog.getByRole('group', { name: 'Consultants' })).toContainText('Inès Modèle')
    await expect(dialog.getByRole('group', { name: 'Clients et projets' })).toContainText(
      'Enseigne Alpha',
    )
    await expectNoA11yViolations(page)

    await field.fill('ines')
    await expect(dialog.getByRole('option')).toHaveCount(1)
    await field.fill('rien de tel')
    await expect(dialog.getByText('Rien ne correspond.').first()).toBeVisible()
    await field.fill('enseigne')
    await page.keyboard.press('ArrowDown')
    await expect(dialog.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowUp')
    // Enter opens from the list too, not only from the field.
    await dialog.getByRole('listbox').focus()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/clients\/cl1$/)
    await expect(dialog).toHaveCount(0)
  })

  test('au téléphone, Entrée sur « Fermer » ferme la recherche sans rien ouvrir', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, '« Fermer » n’est montré qu’au téléphone.')
    await openAs(page, user('commercial'), SEARCHED, '/')
    await page.getByRole('button', { name: 'Rechercher' }).click()
    const dialog = page.getByRole('dialog', { name: 'Rechercher' })
    // An action that opens its window at once, would Enter run the result instead of the button.
    await dialog.getByRole('combobox').fill('mot de passe')
    await expect(dialog.getByRole('option')).toHaveText(['Changer le mot de passe'])

    await dialog.getByRole('button', { name: 'Fermer' }).press('Enter')

    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('Échap ferme la recherche et rend le focus', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Raccourci clavier : profil bureau seulement.')
    await openAs(page, user('commercial'), SEARCHED, '/')
    const button = page.getByRole('button', { name: 'Rechercher' })
    await button.click()
    await expect(page.getByRole('combobox', { name: 'Rechercher' })).toBeFocused()

    await page.keyboard.press('Escape')

    await expect(page.getByRole('dialog', { name: 'Rechercher' })).toHaveCount(0)
    await expect(button).toBeFocused()
  })

  test('un consultant ne cherche que des pages et des actions', async ({ page }) => {
    const calls = await openAs(page, user('consultant'), CONSULTANT, '/')

    await page.getByRole('button', { name: 'Rechercher' }).click()

    const dialog = page.getByRole('dialog', { name: 'Rechercher' })
    await expect(dialog.getByRole('group')).toHaveCount(2)
    await dialog.getByRole('combobox').fill('expérience')
    await expect(dialog.getByRole('option')).toHaveText(['Ajouter une expérience'])
    await expectNoA11yViolations(page)
    const read = calls.map(({ path }) => path)
    for (const path of ['/consultants', '/versions', '/clients', '/projects', '/users']) {
      expect(read).not.toContain(path)
    }
  })

  test('sur ordinateur, « Créer » ouvre la fenêtre d’un nouveau client', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '« Créer » est dans la barre latérale.')
    await openAs(
      page,
      user('commercial'),
      {
        ...SEARCHED,
        'GET /clients/owners': { json: [{ id: 'u-commercial', name: 'Dominique Fictif' }] },
      },
      '/',
    )

    await page.getByRole('button', { name: 'Créer', exact: true }).click()
    await expectNoA11yViolations(page)
    await page.getByRole('menuitem', { name: 'Nouveau client' }).click()

    await expect(page.getByRole('dialog', { name: 'Nouveau client' })).toBeVisible()
    await expect(page).toHaveURL(/\/clients$/)
  })

  test('sur ordinateur, le menu « Créer » est plus large que son bouton', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '« Créer » est dans la barre latérale.')
    await openAs(page, user('commercial'), COMMERCIAL, '/')
    await page.getByRole('button', { name: 'Créer', exact: true }).click()

    const menu = await page.getByRole('menu').boundingBox()

    expect(Math.round(menu!.width)).toBe(245)
  })

  test('sur ordinateur, le contour du clavier se voit dans le menu « Créer »', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '« Créer » est dans la barre latérale.')
    await openAs(page, user('commercial'), SEARCHED, '/')

    const create = page.getByRole('button', { name: 'Créer', exact: true })
    await create.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(create).toHaveCSS('outline-color', 'rgb(255, 255, 255)')

    await create.press('Enter')

    const first = page.getByRole('menuitem').first()
    await expect(first).toBeFocused()
    // The bar draws it white, which the white menu would hide.
    await expect(first).toHaveCSS('outline-color', 'rgb(10, 88, 202)')
  })

  test('sur ordinateur, « Créer » agit aussi depuis la liste des projets', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '« Créer » est dans la barre latérale.')
    await openAs(
      page,
      user('commercial'),
      {
        ...SEARCHED,
        'GET /projects': { json: { items: [], total: 0 } },
        'GET /clients/owners': { json: [{ id: 'u-commercial', name: 'Dominique Fictif' }] },
      },
      '/projets',
    )

    await page.getByRole('button', { name: 'Créer', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Nouveau client' }).click()

    await expect(page.getByRole('dialog', { name: 'Nouveau client' })).toBeVisible()
    await expect(page).toHaveURL(/\/clients$/)
  })

  test('sur ordinateur, « Ajouter une compétence » mène à sa saisie, même depuis la page', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '« Créer » est dans la barre latérale.')
    await openAs(
      page,
      user('consultant'),
      { ...CONSULTANT, 'GET /skill-levels': { json: SKILL_LEVELS } },
      '/mon-cv/competences',
    )
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compétences')

    await page.getByRole('button', { name: 'Créer', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Ajouter une compétence' }).click()

    await expect(page.locator('#skill-search')).toBeFocused()
    await expect(page).toHaveURL(/\/mon-cv\/competences$/)
  })

  test('« Créer une version » demande le consultant puis ouvre la version', async ({ page }) => {
    const calls = await openAs(
      page,
      user('commercial'),
      {
        ...SEARCHED,
        'GET /consultants/ines/versions': { json: [] },
        'POST /consultants/ines/versions': { status: 201, json: { id: 'v9' } },
      },
      '/',
    )

    await page.getByRole('button', { name: 'Créer une version' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouvelle version de CV' })
    await expectNoA11yViolations(page)
    await dialog.getByLabel('Consultant').selectOption('ines')
    await dialog.getByLabel('Nom de la version').fill('Version d’essai')
    await dialog.getByRole('button', { name: 'Créer et composer' }).click()

    await expect(page).toHaveURL(/\/versions\/v9$/)
    expect(calls.find(({ method }) => method === 'POST')?.path).toBe('/consultants/ines/versions')
  })

  test('« Récents » mène aux dernières versions du commercial', async ({ page, isMobile }) => {
    test.skip(isMobile, '« Récents » est dans la barre latérale.')
    await openAs(page, user('commercial'), SEARCHED, '/')

    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Data engineer' }),
    ).toHaveAttribute('href', '/versions/v2')
  })

  test('un nom trop long de « Récents » reste dans la barre latérale', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, '« Récents » est dans la barre latérale.')
    const name = 'Product Owner, réponse à l’appel d’offres de la banque'
    await openAs(
      page,
      user('commercial'),
      { ...SEARCHED, 'GET /versions': { json: [{ ...DRAFT, name }] } },
      '/',
    )

    const banner = page.getByRole('banner')
    const link = banner.getByRole('link', { name })
    await expect(link).toBeVisible()
    const bar = (await banner.boundingBox())!
    const box = (await link.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width)
  })
})
