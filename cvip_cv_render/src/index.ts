/** Public API of the CV renderer: HTML page and PDF file of a CViP CV, and the pages around a shared CV, in the XPEHO template. */
import type { CvContact, CvDocument } from './cv-document.ts'
import { toCvView } from './cv-view.ts'
import { renderHtmlPage } from './html.ts'
import { renderPdf } from './pdf.tsx'

export type {
  CefrLevel,
  CvCertification,
  CvContact,
  CvContent,
  CvDocument,
  CvEducation,
  CvExperience,
  CvLanguage,
  CvLayout,
  CvSectionId,
  CvSkill,
  ExperienceKind,
} from './cv-document.ts'
export {
  CEFR_LEVELS,
  CV_SECTION_IDS,
  DEFAULT_LAYOUT,
  EXPERIENCE_KINDS,
  MAX_SKILL_LEVEL,
} from './cv-document.ts'

/** Options of a rendered CV: business engineer who sends it, and for the shared page, notice and links. */
export interface CvPageOptions {
  /** Business engineer shown in the header. */
  contact?: CvContact
  /** Shown above the CV (confidentiality notice of the shared page). */
  notice?: string
  /** Address of the PDF, when downloading is allowed. */
  downloadUrl?: string
  /** Address where a colleague of the recipient asks for an access. */
  requestUrl?: string
  /** `false` leaves out the fonts, some 640 kB, for a page that already holds them. */
  fonts?: boolean
}

/** Full HTML page of a CV (server-rendered, not indexable, without any script). */
export const renderCvPage = (document: CvDocument, options: CvPageOptions = {}): string => {
  const { contact, ...page } = options
  return renderHtmlPage(toCvView(document, contact), page)
}

/** PDF of a CV; `watermark` is a text repeated slantwise over every page. */
export const renderCvPdf = (
  document: CvDocument,
  options: Pick<CvPageOptions, 'contact'> & { watermark?: string } = {},
): Promise<Uint8Array> => renderPdf(toCvView(document, options.contact), options.watermark)

export { renderMessagePage, renderPasswordPage, renderRequestPage } from './shared-pages.ts'
export type {
  MessagePageOptions,
  PasswordPageOptions,
  RequestField,
  RequestPageOptions,
} from './shared-pages.ts'
