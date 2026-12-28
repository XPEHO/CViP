import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as authApi from '@/api/auth/auth.api'
import type { Account, Capability } from '@/api/auth/auth.api'
import { ApiError } from '@/api/core/api-error'
import { useSessionStore } from '@/stores/session'
import * as settingsApi from '@/api/settings/settings.api'
import { useToast } from '@/composables/useToast'
import AccountsView from './AccountsView.vue'

vi.mock('@/api/settings/settings.api')
enableAutoUnmount(afterEach)

vi.mock('@/api/auth/auth.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/auth/auth.api')>()),
  listAccounts: vi.fn<() => Promise<unknown>>(),
  createAccount: vi.fn<() => Promise<unknown>>(),
  resetPassword: vi.fn<() => Promise<unknown>>(),
  updateAccount: vi.fn<() => Promise<unknown>>(),
  getMe: vi.fn<() => Promise<unknown>>(),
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
    first_name: 'Camille',
    last_name: 'Exemple',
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

/** Router of a page alone, which reads what the address asks of it. */
const newRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<p />' } }],
  })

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
  const wrapper = mount(AccountsView, {
    global: { plugins: [newRouter(), pinia], stubs: { RouterLink: true } },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPage>>

/** Button of the page by its text. */
const textButton = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((button) => button.text() === text)!

/** Actions of the menu of an account, opened. */
async function menuOf(wrapper: Wrapper, name: string) {
  await wrapper.get(`button[aria-label="Actions sur ${name}"]`).trigger('click')
  await flushPromises()
  return wrapper.findAll('[role="menuitem"]')
}

/** Runs an action of the menu of an account. */
async function act(wrapper: Wrapper, name: string, action: string): Promise<void> {
  const items = await menuOf(wrapper, name)
  await items.find((item) => item.text() === action)!.trigger('click')
  await flushPromises()
}

/** Sends the form of the open window. */
async function send(wrapper: Wrapper): Promise<void> {
  await wrapper.get('dialog[open] form').trigger('submit')
  await flushPromises()
}

/** Account without a consultant record, shown by the name given to it. */
const commercial = (values: Partial<Account> = {}) =>
  account({
    email: 'dominique@example.org',
    roles: ['commercial'],
    consultant_id: null,
    first_name: null,
    last_name: null,
    name: 'Dominique Commerce',
    ...values,
  })

describe('AccountsView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    useToast().dismiss()
    vi.mocked(settingsApi.getSettings).mockResolvedValue({
      stale_after_days: 180,
      retention_days: 30,
    })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('liste les comptes, qu’on cherche par nom ou e-mail et filtre par rôle', async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const wrapper = await mountPage(ADMIN_RIGHTS, [
      account({ must_change_password: true, locked_until: future }),
      commercial({ id: 'a2', active: false }),
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('Camille Exemple')
    expect(rows[0]!.text()).toContain('Mot de passe provisoire')
    expect(rows[0]!.text()).toContain('Verrouillé')
    expect(rows[1]!.text()).toContain('Désactivé')
    expect(wrapper.text()).toContain('2 sur 2')

    await wrapper.get('#account-search').setValue('dominique@')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    await wrapper.get('#account-search').setValue('')
    await wrapper.get('#account-role').setValue('consultant')
    expect(wrapper.get('tbody tr').text()).toContain('Camille Exemple')
    expect(wrapper.text()).toContain('1 sur 2')
  })

  it('ne propose rien sur un compte hors périmètre, ni de désactiver le sien', async () => {
    const wrapper = await mountPage(HR_RIGHTS, [
      account({ id: 'me' }),
      commercial({ id: 'a2', manageable: false }),
    ])

    expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('Géré par un administrateur')
    expect(wrapper.findAll('tbody tr')[1]!.find('button').exists()).toBe(false)
    const items = await menuOf(wrapper, 'Camille Exemple')
    expect(items.map((item) => item.text())).toEqual(['Modifier'])
  })

  it('crée un consultant pour les RH, sans choix de rôle, et montre le mot de passe une fois', async () => {
    vi.mocked(authApi.createAccount).mockResolvedValue({
      ...account(),
      temporary_password: 'Provisoire-fictif-1',
    })
    const wrapper = await mountPage(HR_RIGHTS, [])
    await textButton(wrapper, 'Nouveau compte').trigger('click')
    await flushPromises()
    expect(wrapper.find('dialog[open] fieldset').exists()).toBe(false)

    await wrapper.get('#account-first-name').setValue('Camille')
    await wrapper.get('#account-last-name').setValue('Exemple')
    await wrapper.get('#account-email').setValue('neuf@example.org')
    await send(wrapper)

    expect(authApi.createAccount).toHaveBeenCalledWith({
      email: 'neuf@example.org',
      roles: ['consultant'],
      first_name: 'Camille',
      last_name: 'Exemple',
    })
    expect(wrapper.get('dialog[open] code').text()).toBe('Provisoire-fictif-1')
    await textButton(wrapper, 'J’ai transmis le mot de passe').trigger('click')
    expect(wrapper.find('code').exists()).toBe(false)
  })

  it('dit pourquoi le rôle consultant ne se retire pas d’un compte qui a un CV', async () => {
    const wrapper = await mountPage(ADMIN_RIGHTS, [account()])

    await act(wrapper, 'Camille Exemple', 'Modifier')

    expect(wrapper.find('#account-consultant-hint').text()).toContain('ce compte a un CV')
  })

  it('n’enregistre que ce qui a changé, l’e-mail compris', async () => {
    const wrapper = await mountPage(ADMIN_RIGHTS, [account()])
    await act(wrapper, 'Camille Exemple', 'Modifier')

    await wrapper.get('#account-email').setValue('camille.neuve@example.org')
    await wrapper.get('#account-last-name').setValue('Durand')
    await send(wrapper)

    expect(authApi.updateAccount).toHaveBeenCalledWith('a1', {
      email: 'camille.neuve@example.org',
      last_name: 'Durand',
    })
  })

  it('garde la fenêtre ouverte et dit pourquoi un e-mail déjà pris est refusé', async () => {
    vi.mocked(authApi.updateAccount).mockRejectedValue(
      new ApiError('USER_DUPLICATE', 409, 'Un compte existe déjà avec cet e-mail.'),
    )
    const wrapper = await mountPage(HR_RIGHTS, [account()])
    await act(wrapper, 'Camille Exemple', 'Modifier')
    await wrapper.get('#account-email').setValue('pris@example.org')
    await send(wrapper)

    expect(wrapper.get('dialog[open] [role="alert"]').text()).toContain('existe déjà')
  })

  it('réinitialise le mot de passe après confirmation', async () => {
    vi.mocked(authApi.resetPassword).mockResolvedValue({
      ...account(),
      temporary_password: 'Autre-provisoire-1',
    })
    const wrapper = await mountPage(HR_RIGHTS, [account()])

    await act(wrapper, 'Camille Exemple', 'Réinitialiser le mot de passe')
    expect(authApi.resetPassword).not.toHaveBeenCalled()
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()

    expect(authApi.resetPassword).toHaveBeenCalledWith('a1')
    expect(wrapper.get('dialog[open] code').text()).toBe('Autre-provisoire-1')
  })

  it('désactive après confirmation, en annonçant la durée de conservation, et réactive', async () => {
    const wrapper = await mountPage(HR_RIGHTS, [
      account(),
      account({ id: 'a2', first_name: 'Claude', active: false }),
    ])

    await act(wrapper, 'Camille Exemple', 'Désactiver')
    expect(wrapper.get('dialog[open]').text()).toContain('30 jours')
    expect(authApi.updateAccount).not.toHaveBeenCalled()
    await wrapper.get('dialog[open] .btn--destructive').trigger('click')
    await flushPromises()
    expect(authApi.updateAccount).toHaveBeenLastCalledWith('a1', { active: false })

    await act(wrapper, 'Claude Exemple', 'Réactiver')
    expect(authApi.updateAccount).toHaveBeenLastCalledWith('a2', { active: true })
  })

  it('dit que rien n’est effacé, même quand la durée n’a pas pu être lue', async () => {
    vi.mocked(settingsApi.getSettings).mockRejectedValue(
      new ApiError('INTERNAL_ERROR', 500, 'Erreur interne.'),
    )
    const wrapper = await mountPage(HR_RIGHTS, [account()])

    await act(wrapper, 'Camille Exemple', 'Désactiver')

    const text = wrapper.get('dialog[open]').text()
    expect(text).toContain('Rien n’est effacé automatiquement.')
    expect(text).not.toContain('jours')
  })

  it('affiche l’erreur de chargement des comptes', async () => {
    vi.mocked(authApi.listAccounts).mockRejectedValue(
      new ApiError('FORBIDDEN', 403, 'Action non autorisée pour votre rôle.'),
    )
    setActivePinia(createPinia())
    const wrapper = mount(AccountsView, {
      global: { plugins: [newRouter()], stubs: { RouterLink: true } },
    })
    await flushPromises()

    expect(wrapper.get('output').text()).toBe('Action non autorisée pour votre rôle.')
  })

  it('reprend dans la session le changement fait sur son propre compte', async () => {
    const mine = account({ id: 'me' })
    const wrapper = await mountPage(ADMIN_RIGHTS, [mine])
    vi.mocked(authApi.updateAccount).mockResolvedValue(mine)
    vi.mocked(authApi.getMe).mockResolvedValue({
      ...useSessionStore().user!,
      email: 'nouvelle@example.org',
    })

    await act(wrapper, 'Camille Exemple', 'Modifier')
    await wrapper.get('#account-email').setValue('nouvelle@example.org')
    await send(wrapper)

    expect(useSessionStore().user?.email).toBe('nouvelle@example.org')
  })
})
