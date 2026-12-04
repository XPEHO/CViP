/** Public API of the CV renderer: HTML page, PDF file and password page of a CViP CV, drawn by reactive-resume. */
import * as forme from '@formepdf/core'
import {
  renderPasswordDocument,
  renderWebPageDocument,
  webPageMessages,
} from '@reactive-resume/pdf/web-page-document'
import { renderResumeWebPage } from '@reactive-resume/pdf/web-page'
import { configureFontReader } from '../vendor/reactive-resume/packages/pdf/src/forme/fonts.ts'
import { renderResume } from '../vendor/reactive-resume/packages/pdf/src/forme/render.ts'
import type { CvDocument } from './cv-document.ts'
import { inlineFontFaces, readBundledFont } from './fonts.ts'
import { escapeHtml } from './markdown.ts'
import { toResumeData } from './to-resume-data.ts'

// The PDF reads its fonts from the bundle, never from the internet.
configureFontReader(readBundledFont)

export type {
  CefrLevel,
  CvCertification,
  CvContent,
  CvDocument,
  CvEducation,
  CvExperience,
  CvLanguage,
  CvLayout,
  CvSectionId,
  CvSkill,
} from './cv-document.ts'
export { CEFR_LEVELS, CV_SECTION_IDS, DEFAULT_LAYOUT } from './cv-document.ts'

/** Options of the shared page: confidentiality notice and PDF link. */
export interface CvPageOptions {
  /** Shown above the CV (confidentiality notice of the shared page). */
  notice?: string
  /** Address of the PDF, when downloading is allowed. */
  downloadUrl?: string
}

/** Interface texts of the page, in French, without the reactive-resume credit. */
const messages = () => ({
  ...webPageMessages('fr-FR'),
  downloadPdf: 'Télécharger le PDF',
  download: 'Télécharger',
  share: 'Copier le lien',
  linkCopied: 'Lien copié',
  passwordTitle: 'CV protégé par un mot de passe',
  passwordHint: 'Saisissez le mot de passe transmis par votre interlocuteur XPEHO.',
  password: 'Mot de passe',
  unlock: 'Afficher le CV',
  wrongPassword: 'Mot de passe incorrect.',
})

/** Title of the CV page, the same for every CV. */
const CV_PAGE_TITLE = 'CV XPEHO'

/** Script elements of the engine's page, with their content. */
const SCRIPT_ELEMENT = /<script\b[^>]*>[\s\S]*?<\/script[^>]*>/gi

/** HTML without any script element. */
const withoutScripts = (html: string): string => {
  // Repeated until nothing changes: one pass could join two halves of a tag into a new `<script`.
  let previous: string
  let current = html
  do {
    previous = current
    current = previous.replaceAll(SCRIPT_ELEMENT, '')
  } while (current !== previous)
  return current
}

/** Full HTML page of a CV (server-rendered, not indexable). */
export const renderCvPage = async (
  document: CvDocument,
  options: CvPageOptions = {},
): Promise<string> => {
  const page = await renderResumeWebPage({
    data: toResumeData(document),
    imageUrl: (source) => source,
  })
  const html = renderWebPageDocument({
    page,
    messages: messages(),
    downloadUrl: options.downloadUrl,
  })
  const notice = options.notice
    ? `<p class="cvip-notice" role="note">${escapeHtml(options.notice)}</p>`
    : ''
  return (
    withoutScripts(inlineFontFaces(html))
      // The title names no one: an anonymized CV must not reveal the consultant in the tab or the history.
      .replace(
        '<head>',
        `<head><meta name="robots" content="noindex, nofollow"><title>${CV_PAGE_TITLE}</title>`,
      )
      // A personal link must not be passed on: no "share" button, and no inline script for the CSP to block.
      .replace(/<button type="button" data-share>.*?<\/button>/, '')
      .replace(/<div class="rr-toast"[^>]*>.*?<\/div>/, '')
      // The desk turns dark with the system theme: the notice follows, or it falls below the contrast threshold.
      .replace(
        '</style>',
        '.cvip-notice{max-width:794px;margin:0 auto 16px;font:500 13px/1.4 system-ui,sans-serif;color:#3a3f47}' +
          '@media (prefers-color-scheme:dark){.cvip-notice{color:#d6d3cc}}</style>',
      )
      .replace('class="rr rr-desk">', `class="rr rr-desk">${notice}`)
  )
}

/** PDF of a CV. */
export const renderCvPdf = async (document: CvDocument): Promise<Uint8Array> => {
  const data = toResumeData(document)
  const result = await renderResume(forme, { data, template: data.metadata.template })
  return result.pdf
}

/** Page asking for the password of a shared CV. */
export const renderCvPasswordPage = (wrongPassword: boolean): string =>
  renderPasswordDocument({ lang: 'fr', messages: messages(), wrongPassword })
