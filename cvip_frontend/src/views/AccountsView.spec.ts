import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import * as authApi from '@/api/auth/auth.api'
import type { Account, Capability } from '@/api/auth/auth.api'
import { ApiError } from '@/api/core/api-error'
import { useSessionStore } from '@/stores/session'
import AccountsView from './AccountsView.vue'

vi.mock('@/api/auth/auth.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/auth/auth.api')>()),
  listAccounts: vi.fn<() => Promise<unknown>>(),
  createAccount: vi.fn<() => Promise<unknown>>(),
  resetPassword: vi.fn<() => Promise<unknown>>(),
  setAccountActive: vi.fn<() => Promise<unknown>>(),
  updateAccountRoles: vi.fn<() => Promise<unknown>>(),
  updateAccountContact: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

/** Fictitious account; consultant by default and manageable. */
function account(values: Partial<Account> = {}): Account {
  return {
    id: 'a1',
    email: 'camille@example.org',
    name: null,
    phone: null,
    roles: ['consultant'],
    consultant_id: 'c1',
    active: true,
    must_change_password: false,
    temporary_password_expires_at: null,
    locked_until: null,
    created_at: '2027-01-01T00:00:00Z',
    manageable: true,
    ...values,
  }
}

const ADMIN_RIGHTS: Capability[] = ['manageAccounts', 'assignRoles']
const HR_RIGHTS: Capability[] = ['manageAccounts']

/** Mounts the page for the current user, attached to the document so that focus can be checked. */
async function mountPage(rights: Capability[], accounts: Account[]) {
  vi.mocked(authApi.listAccounts).mockResolvedValue(accounts)
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = {
    id: 'me',
    email: 'moi@example.org',
    name: null,
    roles: ['admin'],
    consultant_id: null,
    must_change_password: false,
    capabilities: rights,
  }
  const wrapper = mount(AccountsView, { global: { plugins: [pinia] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

/** Button of the page by its accessible name. */
const button = (wrapper: Awaited<ReturnType<typeof mountPage>>, name: string) =>
  wrapper.get(`button[aria-label="${name}"]`)

describe('AccountsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste les comptes avec leurs rôles et leur statut', async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const wrapper = await mountPage(ADMIN_RIGHTS, [
      account(),
      account({ id: 'a2', email: 'rh@example.org', roles: ['hr', 'manager'], active: false }),
      account({
        id: 'a3',
        email: 'neuf@example.org',
        must_change_password: true,
        locked_until: future,
      }),
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.text()).toContain('Consultant')
    expect(rows[0]!.text()).toContain('Actif')
    expect(rows[1]!.text()).toContain('RH, Manager')
    expect(rows[1]!.text()).toContain('Désactivé')
    expect(rows[2]!.text()).toContain('Mot de passe provisoire')
    expect(rows[2]!.text()).toContain('Verrouillé')
  })

  it('ne propose rien sur un compte hors périmètre ni sur son propre compte', async () => {
    const wrapper = await mountPage(HR_RIGHTS, [
      account({ id: 'me', email: 'moi@example.org' }),
      account({ id: 'a2', email: 'admin@example.org', roles: ['admin'], manageable: false }),
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.findAll('button')).toHaveLength(1)
    expect(rows[1]!.findAll('button')).toHaveLength(0)
    expect(rows[1]!.text()).toContain('Réservé aux administrateurs')
  })

  it('crée un consultant pour les RH, sans choix de rôle, et montre le mot de passe provisoire', async () => {
    vi.mocked(authApi.createAccount).mockResolvedValue({
      ...account({ email: 'neuf@example.org' }),
      temporary_password: 'Provisoire-fictif-1',
    })
    const wrapper = await mountPage(HR_RIGHTS, [])
    expect(wrapper.find('fieldset.roles').exists()).toBe(false)
    expect(wrapper.get('#create-title').text()).toBe('Nouveau consultant')

    await wrapper.get('#email').setValue('neuf@example.org')
    await wrapper.get('#first-name').setValue('Camille')
    await wrapper.get('#last-name').setValue('Exemple')
    await wrapper.get('form[aria-labelledby="create-title"]').trigger('submit')
    await flushPromises()

    expect(authApi.createAccount).toHaveBeenCalledWith({
      email: 'neuf@example.org',
      roles: ['consultant'],
      first_name: 'Camille',
      last_name: 'Exemple',
    })
    const issued = wrapper.get('[aria-label="Mot de passe provisoire"]')
    expect(issued.text()).toContain('Provisoire-fictif-1')
    expect(document.activeElement).toBe(issued.element)
    expect((wrapper.get('#email').element as HTMLInputElement).value).toBe('')
  })

  it('laisse l’administrateur choisir les rôles, sans nom pour un compte non consultant', async () => {
    vi.mocked(authApi.createAccount).mockResolvedValue({
      ...account(),
      temporary_password: 'Provisoire-fictif-1',
    })
    const wrapper = await mountPage(ADMIN_RIGHTS, [])
    expect(wrapper.get('#create-title').text()).toBe('Nouveau compte')

    const form = wrapper.get('form[aria-labelledby="create-title"]')
    const consultant = form.findAll('input[type="checkbox"]')[0]!
    await consultant.setValue(false)
    await form.findAll('input[type="checkbox"]')[3]!.setValue(true)
    await wrapper.get('#email').setValue('rh@example.org')
    await form.trigger('submit')
    await flushPromises()

    expect(authApi.createAccount).toHaveBeenCalledWith({ email: 'rh@example.org', roles: ['hr'] })
  })

  it('l’administrateur donne un nom et un téléphone au compte d’un commercial', async () => {
    vi.mocked(authApi.createAccount).mockResolvedValue({
      ...account(),
      temporary_password: 'Provisoire-fictif-1',
    })
    const wrapper = await mountPage(ADMIN_RIGHTS, [])
    const form = wrapper.get('form[aria-labelledby="create-title"]')
    await form.findAll('input[type="checkbox"]')[0]!.setValue(false)
    await form.findAll('input[type="checkbox"]')[1]!.setValue(true)
    await wrapper.get('#email').setValue('dominique@example.org')
    await wrapper.get('#name').setValue(' Dominique Commerce ')
    await wrapper.get('#phone').setValue('03 20 00 00 00')
    await form.trigger('submit')
    await flushPromises()

    expect(authApi.createAccount).toHaveBeenCalledWith({
      email: 'dominique@example.org',
      roles: ['commercial'],
      name: 'Dominique Commerce',
      phone: '03 20 00 00 00',
    })
  })

  it('les RH ne saisissent pas de coordonnées à la création d’un consultant', async () => {
    const wrapper = await mountPage(HR_RIGHTS, [])
    expect(wrapper.find('#name').exists()).toBe(false)
    expect(wrapper.find('#phone').exists()).toBe(false)
  })

  it('modifie les coordonnées d’un compte, vides = effacées, et les affiche dans la liste', async () => {
    vi.mocked(authApi.updateAccountContact).mockResolvedValue(account())
    const commercial = account({
      roles: ['commercial'],
      consultant_id: null,
      name: 'Dominique Commerce',
      phone: '03 20 00 00 00',
    })
    const wrapper = await mountPage(ADMIN_RIGHTS, [commercial])
    expect(wrapper.get('.contact').text()).toBe('Dominique Commerce · 03 20 00 00 00')
    const opener = button(wrapper, 'Modifier les coordonnées de camille@example.org')

    await opener.trigger('click')
    await flushPromises()
    const editor = wrapper.get('form[aria-labelledby="edit-contact-title"]')
    expect(document.activeElement).toBe(editor.get('#edit-contact-title').element)
    expect((editor.get('#contact-name').element as HTMLInputElement).value).toBe(
      'Dominique Commerce',
    )
    await editor.get('#contact-name').setValue('Dominique Exemple')
    await editor.get('#contact-phone').setValue('  ')
    await editor.trigger('submit')
    await flushPromises()

    expect(authApi.updateAccountContact).toHaveBeenCalledWith('a1', {
      name: 'Dominique Exemple',
      phone: null,
    })
    expect(wrapper.get('output').text()).toBe('Coordonnées mises à jour.')
    expect(wrapper.find('form[aria-labelledby="edit-contact-title"]').exists()).toBe(false)
    expect(document.activeElement).toBe(opener.element)
  })

  it('exige au moins un rôle à la création', async () => {
    const wrapper = await mountPage(ADMIN_RIGHTS, [])
    const form = wrapper.get('form[aria-labelledby="create-title"]')
    await form.findAll('input[type="checkbox"]')[0]!.setValue(false)

    await form.trigger('submit')
    await flushPromises()

    expect(authApi.createAccount).not.toHaveBeenCalled()
    expect(wrapper.get('output').text()).toBe('Choisissez au moins un rôle.')
  })

  it('affiche l’erreur du serveur à la création', async () => {
    vi.mocked(authApi.createAccount).mockRejectedValue(
      new ApiError('USER_DUPLICATE', 409, 'Cette adresse est déjà utilisée.'),
    )
    const wrapper = await mountPage(HR_RIGHTS, [])

    await wrapper.get('form[aria-labelledby="create-title"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Cette adresse est déjà utilisée.')
  })

  it('réinitialise un mot de passe et le montre une seule fois', async () => {
    vi.mocked(authApi.resetPassword).mockResolvedValue({
      ...account(),
      temporary_password: 'Autre-provisoire-1',
    })
    const wrapper = await mountPage(HR_RIGHTS, [account()])

    await button(wrapper, 'Réinitialiser le mot de passe de camille@example.org').trigger('click')
    await flushPromises()

    expect(authApi.resetPassword).toHaveBeenCalledWith('a1')
    expect(wrapper.get('[aria-label="Mot de passe provisoire"]').text()).toContain(
      'Autre-provisoire-1',
    )
  })

  it('désactive puis réactive un compte', async () => {
    vi.mocked(authApi.setAccountActive).mockResolvedValue(account())
    const wrapper = await mountPage(HR_RIGHTS, [
      account(),
      account({ id: 'a2', email: 'b@example.org', active: false }),
    ])

    await button(wrapper, 'Désactiver camille@example.org').trigger('click')
    await flushPromises()
    expect(authApi.setAccountActive).toHaveBeenLastCalledWith('a1', false)
    expect(wrapper.get('output').text()).toBe('Compte désactivé.')

    await button(wrapper, 'Réactiver b@example.org').trigger('click')
    await flushPromises()
    expect(authApi.setAccountActive).toHaveBeenLastCalledWith('a2', true)
    expect(wrapper.get('output').text()).toBe('Compte réactivé.')
  })

  it('modifie les rôles : le focus va à l’éditeur puis revient au bouton', async () => {
    vi.mocked(authApi.updateAccountRoles).mockResolvedValue(account())
    const wrapper = await mountPage(ADMIN_RIGHTS, [account()])
    const opener = button(wrapper, 'Modifier les rôles de camille@example.org')

    await opener.trigger('click')
    await flushPromises()
    const editor = wrapper.get('form[aria-labelledby="edit-roles-title"]')
    expect(document.activeElement).toBe(editor.get('#edit-roles-title').element)
    // The consultant role cannot be removed from an account that already has a CV.
    expect(editor.findAll('input[type="checkbox"]')[0]!.attributes('disabled')).toBeDefined()

    await editor.findAll('input[type="checkbox"]')[2]!.setValue(true)
    await editor.trigger('submit')
    await flushPromises()

    expect(authApi.updateAccountRoles).toHaveBeenCalledWith('a1', ['consultant', 'manager'], {})
    expect(wrapper.find('form[aria-labelledby="edit-roles-title"]').exists()).toBe(false)
    expect(document.activeElement).toBe(opener.element)
  })

  it('demande le nom quand le rôle consultant est ajouté à un compte sans CV', async () => {
    vi.mocked(authApi.updateAccountRoles).mockResolvedValue(account())
    const wrapper = await mountPage(ADMIN_RIGHTS, [account({ roles: ['hr'], consultant_id: null })])

    await button(wrapper, 'Modifier les rôles de camille@example.org').trigger('click')
    const editor = wrapper.get('form[aria-labelledby="edit-roles-title"]')
    expect(editor.find('#edit-first-name').exists()).toBe(false)
    await editor.findAll('input[type="checkbox"]')[0]!.setValue(true)
    await editor.get('#edit-first-name').setValue('Camille')
    await editor.get('#edit-last-name').setValue('Exemple')
    await editor.trigger('submit')
    await flushPromises()

    expect(authApi.updateAccountRoles).toHaveBeenCalledWith('a1', ['hr', 'consultant'], {
      first_name: 'Camille',
      last_name: 'Exemple',
    })
  })

  it('exige au moins un rôle à la modification et peut annuler', async () => {
    const wrapper = await mountPage(ADMIN_RIGHTS, [account({ roles: ['hr'], consultant_id: null })])
    await button(wrapper, 'Modifier les rôles de camille@example.org').trigger('click')
    const editor = wrapper.get('form[aria-labelledby="edit-roles-title"]')
    await editor.findAll('input[type="checkbox"]')[3]!.setValue(false)

    await editor.trigger('submit')
    await flushPromises()

    expect(authApi.updateAccountRoles).not.toHaveBeenCalled()
    expect(wrapper.get('output').text()).toBe('Choisissez au moins un rôle.')

    await editor
      .findAll('button')
      .find((b) => b.text() === 'Annuler')!
      .trigger('click')
    expect(wrapper.find('form[aria-labelledby="edit-roles-title"]').exists()).toBe(false)
  })

  it('garde l’éditeur ouvert si l’enregistrement des rôles échoue', async () => {
    vi.mocked(authApi.updateAccountRoles).mockRejectedValue(
      new ApiError('FORBIDDEN', 403, 'Action non autorisée pour votre rôle.'),
    )
    const wrapper = await mountPage(ADMIN_RIGHTS, [account()])
    await button(wrapper, 'Modifier les rôles de camille@example.org').trigger('click')

    await wrapper.get('form[aria-labelledby="edit-roles-title"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Action non autorisée pour votre rôle.')
    expect(wrapper.find('form[aria-labelledby="edit-roles-title"]').exists()).toBe(true)
  })

  it('affiche l’erreur de chargement des comptes', async () => {
    vi.mocked(authApi.listAccounts).mockRejectedValue(
      new ApiError('FORBIDDEN', 403, 'Action non autorisée pour votre rôle.'),
    )
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(AccountsView, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Action non autorisée pour votre rôle.')
  })
})
