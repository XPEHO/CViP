import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as cvApi from '@/api/cv/cv.api'
import type { CvContent, MasterCv } from '@/api/cv/cv.api'
import { ApiError } from '@/api/core/api-error'
import { useSessionStore } from '@/stores/session'
import { useCvDraft } from './useCvDraft'

vi.mock('@/api/cv/cv.api')
vi.mock('@/api/core/http-client', () => ({
  setSessionExpiredHandler: vi.fn<(handler: (() => void) | null) => void>(),
}))

const CONTENT: CvContent = {
  first_name: 'Camille',
  last_name: 'Exemple',
  job_title: 'Développeuse',
  years_of_experience: 5,
  summary: '',
  ai_expertise: '',
  skills: [],
  languages: [],
  education: [],
  certifications: [],
  experiences: [],
  sectors: [],
  interests: '',
}

/** Master CV as the server sends it, last changed at second `second`. */
const cv = (content: Partial<CvContent> = {}, second = 0): MasterCv => ({
  content: { ...structuredClone(CONTENT), ...content },
  updated_at: `2027-01-05T10:00:0${second}.000Z`,
  confirmed_at: null,
})

const conflict = new ApiError('CV_CONFLICT', 409, 'Ce CV a été modifié.')

/** Server that accepts every save, one second after the previous one. */
function acceptingServer() {
  let second = 0
  vi.mocked(cvApi.saveMasterCv).mockImplementation(async (_id, content) => {
    second += 1
    return cv(JSON.parse(JSON.stringify(content)) as CvContent, second)
  })
}

/** Draft of the signed-in consultant, loaded. */
async function open() {
  const draft = useCvDraft()
  await draft.load()
  return draft
}

/** Content with another title. */
const titled = (content: CvContent | null, job_title: string): CvContent => ({
  ...content!,
  job_title,
})

/** What the save calls sent: the title and the date of the CV it was typed on. */
const sent = () =>
  vi.mocked(cvApi.saveMasterCv).mock.calls.map(([, content, date]) => [content.job_title, date])

describe('useCvDraft', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    useSessionStore().user = {
      id: 'u1',
      email: 'camille@example.org',
      name: null,
      roles: ['consultant'],
      consultant_id: 'c1',
      must_change_password: false,
      capabilities: [],
    }
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(cv())
  })

  it('enregistre la saisie avec la date du CV lu, puis avec celle de la réponse', async () => {
    acceptingServer()
    const draft = await open()

    draft.edit(titled(draft.draft.value, 'Architecte'))
    expect(draft.dirty.value).toBe(true)
    expect(await draft.save()).toBe(true)
    draft.edit(titled(draft.draft.value, 'Cheffe de projet'))
    await draft.save()

    expect(sent()).toEqual([
      ['Architecte', '2027-01-05T10:00:00.000Z'],
      ['Cheffe de projet', '2027-01-05T10:00:01.000Z'],
    ])
    expect(draft.dirty.value).toBe(false)
  })

  it('n’envoie qu’un enregistrement à la fois, chacun sur la date du précédent', async () => {
    acceptingServer()
    const draft = await open()

    const first = draft.apply(titled(draft.draft.value, 'Architecte'))
    const second = draft.apply(titled(draft.draft.value, 'Testeuse'))

    expect(await Promise.all([first, second])).toEqual([true, true])
    expect(sent()).toEqual([['Testeuse', '2027-01-05T10:00:00.000Z']])
  })

  it('garde la saisie et la signale quand le CV a été modifié ailleurs', async () => {
    vi.mocked(cvApi.saveMasterCv).mockRejectedValue(conflict)
    const draft = await open()

    draft.edit(titled(draft.draft.value, 'Architecte'))

    expect(await draft.save()).toBe(false)
    expect(draft.conflict.value).toBe(true)
    expect(draft.draft.value?.job_title).toBe('Architecte')
    expect(draft.dirty.value).toBe(true)
  })

  it('au rechargement, repose la saisie sur la dernière version sans rien écrire', async () => {
    vi.mocked(cvApi.saveMasterCv).mockRejectedValueOnce(conflict)
    const draft = await open()
    draft.edit(titled(draft.draft.value, 'Architecte'))
    await draft.save()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(
      cv({ job_title: 'Testeuse', interests: 'Voile' }, 7),
    )

    expect(await draft.reload()).toEqual(['job_title'])

    expect(draft.draft.value).toMatchObject({ job_title: 'Architecte', interests: 'Voile' })
    expect(draft.conflict.value).toBe(false)
    expect(draft.dirty.value).toBe(true)
    expect(cvApi.saveMasterCv).toHaveBeenCalledOnce()
    acceptingServer()
    await draft.save()
    expect(sent().at(-1)).toEqual(['Architecte', '2027-01-05T10:00:07.000Z'])
  })

  it('après un enregistrement immédiat refusé, montre le CV du serveur et dit pourquoi', async () => {
    vi.mocked(cvApi.saveMasterCv).mockRejectedValue(conflict)
    const draft = await open()
    vi.mocked(cvApi.getMasterCv).mockResolvedValue(cv({ job_title: 'Testeuse' }, 7))

    const first = draft.apply(titled(draft.draft.value, 'Architecte'))
    const second = draft.apply(titled(draft.draft.value, 'Consultante'))

    expect(await Promise.all([first, second])).toEqual([false, false])
    expect(cvApi.saveMasterCv).toHaveBeenCalledOnce()
    expect(draft.draft.value?.job_title).toBe('Testeuse')
    expect(draft.dirty.value).toBe(false)
    expect(draft.conflict.value).toBe(false)
    expect(draft.status.value?.text).toBe(
      'Le CV a été modifié ailleurs. Voici sa dernière version : refaites votre changement.',
    )
  })

  it('annule et rétablit un changement immédiat en l’enregistrant', async () => {
    acceptingServer()
    const draft = await open()
    await draft.apply(titled(draft.draft.value, 'Architecte'))

    await draft.stepBack()
    expect(draft.draft.value?.job_title).toBe('Développeuse')
    await draft.stepForth()

    expect(sent().map(([title]) => title)).toEqual(['Architecte', 'Développeuse', 'Architecte'])
  })

  it('revient au dernier enregistrement', async () => {
    const draft = await open()
    draft.edit(titled(draft.draft.value, 'Architecte'))

    draft.revert()

    expect(draft.draft.value?.job_title).toBe('Développeuse')
    expect(draft.dirty.value).toBe(false)
  })
})
