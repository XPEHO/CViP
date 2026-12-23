import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, shallowRef } from 'vue'
import { previewVersion, previewVersionDraft } from '@/api/cv/cv.api'
import type { VersionDraft } from '@/services/version-draft'
import { useDraftPreview } from './useDraftPreview'

vi.mock('@/api/cv/cv.api')

/** Draft whose title tells it apart. */
const draft = (title: string, settled: string[] = []) =>
  ({ content: { job_title: title }, layout: {}, settled }) as unknown as VersionDraft

describe('useDraftPreview', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetAllMocks()
    vi.mocked(previewVersion).mockResolvedValue('enregistré')
  })
  afterEach(() => vi.useRealTimers())

  it('ignore la réponse d’un rendu dépassé par un plus récent', async () => {
    const answers: ((html: string) => void)[] = []
    vi.mocked(previewVersionDraft).mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    )
    const current = shallowRef<VersionDraft | null>(draft('a'))
    const { html } = effectScope().run(() => useDraftPreview(() => 'v1', current))!

    current.value = draft('b')
    await vi.runAllTimersAsync()
    current.value = draft('c')
    await vi.runAllTimersAsync()
    answers[1]!('c')
    answers[0]!('b')
    await vi.runAllTimersAsync()

    expect(html.value).toBe('c')
  })

  it('garde les polices de la page, que le rendu d’un brouillon n’apporte pas', async () => {
    vi.mocked(previewVersion).mockResolvedValue('<head>polices</head><body>a</body>')
    vi.mocked(previewVersionDraft).mockResolvedValue('<head></head><body>b</body>')
    const current = shallowRef<VersionDraft | null>(draft('a'))
    const { html, load } = effectScope().run(() => useDraftPreview(() => 'v1', current))!
    await load()
    current.value = draft('b')
    await vi.runAllTimersAsync()

    expect(html.value).toBe('<head>polices</head><body>b</body>')
    expect(previewVersion).toHaveBeenCalledOnce()
  })

  it('ne redemande rien quand seul un écart est tranché', async () => {
    const { content, layout } = draft('a')
    const current = shallowRef<VersionDraft | null>({ content, layout, settled: [] })
    effectScope().run(() => useDraftPreview(() => 'v1', current))

    current.value = { content, layout, settled: ['e1'] }
    await vi.runAllTimersAsync()

    expect(previewVersionDraft).not.toHaveBeenCalled()
  })

  it('lire la version annule le rendu en attente', async () => {
    const current = shallowRef<VersionDraft | null>(draft('a'))
    const { html, load } = effectScope().run(() => useDraftPreview(() => 'v1', current))!
    current.value = draft('b')
    await Promise.resolve()
    await load()
    await vi.runAllTimersAsync()

    expect(html.value).toBe('enregistré')
    expect(previewVersionDraft).not.toHaveBeenCalled()
  })
})
