/** HTML page of a CV in the XPEHO template: one column in reading order, printable on A4, without any script. */
import logoPng from '../assets/xpeho-logo.png'
import type { CvContact, CvSectionId } from './cv-document.ts'
import { LABELS } from './cv-view.ts'
import type {
  CvView,
  ExperienceView,
  PeriodView,
  SectionView,
  TrainingCardView,
  TrainingEntryView,
} from './cv-view.ts'
import { CV_FONT_FAMILY, fontFaceCss } from './fonts.ts'
import { blocksToHtml, escapeHtml } from './markdown.ts'
import { COLORS, COMPANY_FOOTER, CV_PAGE_TITLE, LOGO_AREA, SIZES } from './theme.ts'

/** Options of the page: confidentiality notice and PDF link of a shared CV, and whether it carries its fonts. */
export interface HtmlPageOptions {
  notice?: string
  downloadUrl?: string
  /** Address where a colleague of the recipient asks for an access. */
  requestUrl?: string
  fonts?: boolean
}

/** Percentage with three decimals. */
const percent = (value: number): string => `${(value * 100).toFixed(3)}%`

/** CSS showing only the visible area of the logo file in an element of class `name` and width `width`. */
export const logoCss = (name: string, width: string): string =>
  `.${name}{position:relative;overflow:hidden;width:${width};aspect-ratio:${LOGO_AREA.width}/${LOGO_AREA.height}}` +
  `.${name} img{position:absolute;width:${percent(LOGO_AREA.fileSize / LOGO_AREA.width)};height:auto;left:${percent(-LOGO_AREA.left / LOGO_AREA.width)};top:${percent(-LOGO_AREA.top / LOGO_AREA.height)}}`

/** XPEHO logo, the file unchanged, in an element of class `name`. */
export const logoHtml = (name: string): string =>
  `<div class="${name}"><img src="data:image/png;base64,${logoPng}" alt="XPEHO"></div>`

/** CSS length of a size in points of the template: `--pt` is 1 pt (`1rem / 12`), larger on small screens. */
const u = (pt: number): string => `calc(${pt}*var(--pt))`

/** CSS of the page: the sizes of the PDF (`SIZES`), in `rem` so the text follows the reader's font size. */
const pageCss = (): string => {
  const S = SIZES
  return `:root{--pt:calc(1rem/12);--brand-text:${COLORS.brandText};--brand-bar:${COLORS.brandBar};--brand-rule:${COLORS.brandRule};--ink:${COLORS.ink};--text:${COLORS.text};--muted:${COLORS.muted};--subtle:${COLORS.subtle};--paper:${COLORS.paper};--card:${COLORS.card};--border:${COLORS.border};--chip:${COLORS.chip};--dash:${COLORS.dash};--degree-tint:${COLORS.degreeTint};--degree-border:${COLORS.degreeBorder};--degree-text:${COLORS.degreeText};--language-text:${COLORS.languageText};--desk:${COLORS.desk}}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--desk);color:var(--text);font-family:"${CV_FONT_FAMILY}",system-ui,sans-serif;font-size:1rem;line-height:1.5}
a{color:inherit;text-decoration:underline;text-underline-offset:.15em}
a:focus-visible{outline:2px solid var(--ink);outline-offset:3px;border-radius:2px}
.cvip-bar{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.625rem;padding:.75rem 1rem;background:var(--ink)}
.cvip-bar a{display:inline-flex;align-items:center;min-height:2.75rem;padding:0 1rem;border:1px solid #fff;border-radius:.5rem;color:#fff;font-weight:700;text-decoration:none}
.cvip-bar a:focus-visible{outline-color:#fff}
.cvip-notice{max-width:210mm;margin:1rem auto 0;padding:0 1rem;font-size:.8125rem;color:var(--text)}
.cvip-notice p{margin:0}
.cvip-desk{padding:1rem}
.cv-sheet{max-width:210mm;margin:0 auto;padding:${u(S.page.top)} ${u(S.page.side)} ${u(S.page.bottom)};background:var(--paper);border-radius:.5rem;box-shadow:0 1px 2px rgb(15 23 42/.06),0 8px 32px rgb(15 23 42/.08);font-size:${u(S.body.fontSize)};line-height:${S.body.lineHeight}}
:where(.cv-sheet) :where(p,ul){margin:0}
.cv-head{display:flex;justify-content:space-between;align-items:flex-start;gap:${u(S.head.gap)};padding-bottom:${u(S.head.paddingBottom)};border-bottom:${u(S.head.rule)} solid var(--brand-rule)}
.cv-identity{display:flex;gap:${u(S.photo.gap)};align-items:center;min-width:0}
.cv-photo{width:${u(S.photo.size)};height:${u(S.photo.size)};border-radius:50%;object-fit:cover;flex:none}
.cv-head h1{margin:0;color:var(--ink);font-size:${u(S.name.fontSize)};line-height:${S.name.lineHeight};font-weight:700}
.cv-job{margin-top:${u(S.job.marginTop)};color:var(--brand-text);font-size:${u(S.job.fontSize)};line-height:${S.job.lineHeight};font-weight:700}
.cv-subtitle{margin-top:${u(S.subtitle.marginTop)};color:var(--subtle);font-size:${u(S.subtitle.fontSize)}}
.cv-brand{display:flex;flex-direction:column;align-items:flex-end;gap:${u(S.contact.marginTop)};flex:none}
${logoCss('cv-logo', u(S.logoWidth))}
.cv-contact{padding:${u(S.contact.paddingY)} ${u(S.contact.paddingX)};border:${u(S.card.border)} solid var(--border);border-radius:${u(S.chip.radius)};background:var(--card);color:var(--muted);font-size:${u(S.contact.fontSize)};line-height:${S.contact.lineHeight};text-align:right}
.cv-contact strong{color:var(--ink)}
.cv-profile{margin-top:${u(S.gap)};padding:${u(S.profile.paddingY)} ${u(S.profile.paddingX)};border:${u(S.card.border)} solid var(--border);border-radius:${u(S.card.radius)};background:var(--card);font-size:${u(S.profile.fontSize)};line-height:${S.profile.lineHeight}}
.cv-profile h2{display:inline;margin:0;color:var(--text);font-size:inherit;font-weight:700}
.cv-profile h2+p{display:inline}
.cv-profile p+p,.cv-profile ul{margin-top:${u(S.experience.paragraphGap)}}
.cv-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(${u(100)},1fr));gap:${u(S.tiles.gap)};margin:${u(S.gap)} 0 0;padding:0;list-style:none}
.cv-tiles li{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${u(S.tiles.labelGap)};padding:${u(S.tiles.paddingY)} ${u(S.tiles.paddingX)};border:${u(S.card.border)} solid var(--border);border-radius:${u(S.card.radius)};background:var(--card);text-align:center;line-height:${S.tiles.lineHeight}}
.cv-tiles strong{color:var(--brand-text);font-size:${u(S.tiles.value)}}
.cv-tiles span{color:var(--muted);font-size:${u(S.tiles.label)};font-weight:700}
.cv-section{margin-top:${u(S.sectionGap)}}
.cv-section>h2{margin:0 0 ${u(S.gap)};padding-left:${u(S.sectionTitle.barGap)};border-left:${u(S.sectionTitle.bar)} solid var(--brand-bar);color:var(--ink);font-size:${u(S.sectionTitle.fontSize)};line-height:${S.sectionTitle.lineHeight};font-weight:700;text-transform:uppercase;letter-spacing:${u(S.sectionTitle.letterSpacing)}}
.cv-card{padding:${u(S.card.padding)};border:${u(S.card.border)} solid var(--border);border-radius:${u(S.card.radius)};background:var(--paper);break-inside:avoid}
.cv-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(S.card.gap)}}
.cv-card-title{margin:0 0 ${u(S.cardTitle.marginBottom)};padding-bottom:${u(S.cardTitle.paddingBottom)};border-bottom:${u(S.hairline)} dashed var(--dash);color:var(--brand-text);font-size:${u(S.cardTitle.fontSize)};line-height:1;font-weight:700;text-transform:uppercase;letter-spacing:${u(S.cardTitle.letterSpacing)}}
.cv-prose{padding:${u(S.profile.paddingY)} ${u(S.profile.paddingX)};background:var(--card)}
.cv-prose>p,.cv-exp>p{margin-bottom:${u(S.experience.paragraphGap)}}
.cv-prose>ul,.cv-exp>ul{margin-bottom:${u(S.experience.paragraphGap)};padding-left:${u(S.experience.listIndent)};list-style:disc}
.cv-prose>:last-child,.cv-exp>:last-child{margin-bottom:0}
.cv-prose>ul>li+li,.cv-exp>ul>li+li{margin-top:${u(S.experience.itemGap)}}
.cv-prose strong,.cv-exp strong{color:var(--text)}
.cv-chips{display:flex;flex-wrap:wrap;gap:${u(S.chip.gap)};margin:0;padding:0;list-style:none}
.cv-chips li{padding:${u(S.chip.paddingY)} ${u(S.chip.paddingX)};border:${u(S.card.border)} solid var(--border);border-radius:${u(S.chip.radius)};background:var(--card);color:var(--text);font-size:${u(S.chip.fontSize)};line-height:${S.chip.lineHeight};font-weight:700}
.cv-chips .chip-details{color:var(--muted);font-weight:400}
.cv-list{display:grid;gap:${u(S.experience.gap)};margin:0;padding:0;list-style:none}
.cv-exp{padding:${u(S.card.padding)} ${u(S.card.paddingX)}}
.cv-exp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:${u(S.experience.headGap)};margin-bottom:${u(S.experience.ruleGap)};padding-bottom:${u(S.experience.ruleGap)};border-bottom:${u(S.hairline)} solid var(--chip)}
.cv-exp h3{margin:0;color:var(--ink);font-size:${u(S.experience.title)};line-height:${S.experience.titleLineHeight}}
.cv-company{margin:0;color:var(--brand-text);font-size:${u(S.experience.company)};line-height:${S.experience.companyLineHeight};font-weight:700}
.cv-exp em{color:var(--muted)}
.cv-period{flex:none;margin:0;padding:${u(S.experience.badgePaddingY)} ${u(S.chip.paddingX)};border-radius:${u(S.chip.radius)};background:var(--chip);color:var(--muted);font-size:${u(S.chip.fontSize)};line-height:${S.chip.lineHeight};font-weight:700;white-space:nowrap}
.cv-env{display:flex;align-items:center;gap:${u(S.environment.gap)};margin-top:${u(S.environment.marginTop)};padding-top:${u(S.environment.paddingTop)};border-top:${u(S.hairline)} dashed var(--border)}
.cv-env p{flex:none;margin:0;color:var(--subtle);font-size:${u(S.environment.label)};font-weight:700}
.cv-training{padding:${u(S.card.paddingX)}}
.cv-card-title--solid{border-bottom-style:solid;border-bottom-color:var(--chip);font-size:${u(S.training.title)};line-height:${S.body.lineHeight};letter-spacing:${u(S.training.letterSpacing)}}
.cv-entries{display:grid;gap:${u(S.training.entryGap)};margin:0;padding:0;list-style:none}
.cv-entry-head{display:flex;justify-content:space-between;align-items:flex-start;gap:${u(S.training.headGap)};color:var(--ink);font-size:${u(S.training.entry)};font-weight:700}
.cv-badge{flex:none;padding:${u(S.chip.paddingY)} ${u(S.training.badgePaddingX)};border:${u(S.card.border)} solid var(--border);border-radius:${u(S.chip.radius)};background:var(--card);color:var(--text);font-size:${u(S.training.badge)};line-height:${S.training.badgeLineHeight};font-weight:700}
.cv-badge-degree{border-color:var(--degree-border);background:var(--degree-tint);color:var(--degree-text)}
.cv-badge-language{color:var(--language-text)}
.cv-entries p{margin-top:${u(S.training.detailsGap)};color:var(--muted);font-size:${u(S.training.details)}}
.cv-foot{display:flex;justify-content:space-between;margin-top:${u(24)};padding-top:${u(S.footer.paddingTop)};border-top:${u(S.hairline)} solid var(--border);color:var(--subtle);font-size:${u(S.footer.fontSize)}}
@media (prefers-color-scheme:dark){body{background:${COLORS.ink}}.cvip-notice{color:#e2e8f0}}
@media (max-width:640px){
:root{--pt:calc(1rem/10)}
.cvip-desk{padding:0}
.cv-sheet{padding:${u(20)} ${u(12)};border-radius:0;box-shadow:none}
.cv-head{flex-direction:column}
.cv-brand{align-items:flex-start}
.cv-contact{text-align:left}
.cv-cards{grid-template-columns:minmax(0,1fr)}
.cv-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
.cv-exp-head{flex-direction:column;gap:${u(4)}}
}
@page{size:A4;margin:${S.page.top}pt ${S.page.side}pt ${S.page.bottom}pt}
@media print{
:root{--pt:1pt}
body{background:#fff;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.cvip-bar{display:none}
.cvip-notice{max-width:none;margin:0 0 ${u(6)};padding:0;color:${COLORS.subtle};font-size:${u(S.footer.fontSize)}}
.cvip-desk{padding:0}
.cv-sheet{max-width:none;padding:0;border-radius:0;box-shadow:none}
.cv-section>h2,.cv-exp-head,.cv-card h3{break-after:avoid}
.cv-tiles li,.cv-entries li{break-inside:avoid}
}`
}

/** CSS of the page and of its fonts in base64, built once: they hold only constants. */
const PAGE_CSS = pageCss()
const FONT_CSS = fontFaceCss()

/** `<time>` of an ISO value with its label. */
const time = ({ iso, label }: { iso: string; label: string }): string =>
  `<time datetime="${escapeHtml(iso)}">${escapeHtml(label)}</time>`

/** Period of an experience (`01/2023 – En cours`). */
const period = ({ start, end }: PeriodView): string =>
  `${time(start)} – ${end ? time(end) : LABELS.ongoing}`

/** Details of a chip, in a lighter weight after its name. */
const chipDetails = (details: string | undefined): string =>
  details ? ` <span class="chip-details">${escapeHtml(details)}</span>` : ''

/** Chips of a list of names, each with its details in a lighter weight. */
const chips = (items: { name: string; details?: string }[]): string =>
  `<ul class="cv-chips">${items
    .map(({ name, details }) => `<li>${escapeHtml(name)}${chipDetails(details)}</li>`)
    .join('')}</ul>`

/** Line of the employer or client, left out when the CV must not mention it. */
const companyLine = (company: string): string =>
  company ? `<p class="cv-company">${escapeHtml(company)}</p>` : ''

/** Experience card. */
const experienceCard = (experience: ExperienceView): string =>
  `<li class="cv-card cv-exp"><div class="cv-exp-head"><div><h3>${escapeHtml(experience.title)}</h3>${companyLine(experience.company)}</div><p class="cv-period">${period(experience.period)}</p></div>${blocksToHtml(experience.description)}${
    experience.environment.length
      ? `<div class="cv-env"><p>${LABELS.environment}</p>${chips(experience.environment.map((name) => ({ name })))}</div>`
      : ''
  }</li>`

/** Text of a training badge: a `<time>` for a year, the CEFR level as is. */
const badgeText = ({ iso, label }: NonNullable<TrainingEntryView['badge']>): string =>
  iso ? time({ iso, label }) : escapeHtml(label)

/** Card of the training section. */
const trainingCard = (card: TrainingCardView): string =>
  `<div class="cv-card cv-training"><h3 class="cv-card-title cv-card-title--solid">${escapeHtml(card.title)}</h3><ul class="cv-entries">${card.entries
    .map((entry) => {
      const badge = entry.badge
        ? `<span class="cv-badge cv-badge-${entry.badgeTone}">${badgeText(entry.badge)}</span>`
        : ''
      const details = entry.details ? `<p>${escapeHtml(entry.details)}</p>` : ''
      return `<li><div class="cv-entry-head"><span>${escapeHtml(entry.title)}</span>${badge}</div>${details}</li>`
    })
    .join('')}</ul></div>`

/** Inner HTML of a section, after its title. */
const sectionBody = (section: SectionView): string => {
  switch (section.kind) {
    case 'text':
      return `<div class="cv-card cv-prose">${blocksToHtml(section.body)}</div>`
    case 'skills':
      return `<div class="cv-cards">${section.groups
        .map(
          (group) =>
            `<div class="cv-card"><h3 class="cv-card-title">${escapeHtml(group.category)}</h3>${chips(group.skills)}</div>`,
        )
        .join('')}</div>`
    case 'experiences':
      return `<ul class="cv-list">${section.experiences.map(experienceCard).join('')}</ul>`
    case 'training':
      return `<div class="cv-cards">${section.cards.map(trainingCard).join('')}</div>`
    case 'chips':
      return chips(section.items.map((name) => ({ name })))
  }
}

/** Business engineer box of the header. */
const contactBox = (contact: CvContact): string => {
  const name = contact.name ? ` <strong>${escapeHtml(contact.name)}</strong>` : ''
  const phone = contact.phone ? ` • ${escapeHtml(contact.phone)}` : ''
  return `<p class="cv-contact">${LABELS.contact}${name}<br><a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a>${phone}</p>`
}

/**
 * Section of the layout a block comes from, written in its `data-section` for the page that shows the CV: the
 * two blocks of experiences name the same one, and the training block the first of its three.
 */
const sectionNameOf = ({ kind, id }: SectionView): string => {
  if (kind === 'experiences') return 'experience' satisfies CvSectionId
  return kind === 'training' ? ('education' satisfies CvSectionId) : id
}

/** Full HTML page of a CV view. */
export const renderHtmlPage = (view: CvView, options: HtmlPageOptions = {}): string => {
  const photo = view.photoUrl
    ? `<img class="cv-photo" src="${escapeHtml(view.photoUrl)}" alt="">`
    : ''
  const head = `<header class="cv-head" data-section="summary"><div class="cv-identity">${photo}<div><h1 id="cv-name">${escapeHtml(view.name)}</h1>${
    view.jobTitle ? `<p class="cv-job">${escapeHtml(view.jobTitle)}</p>` : ''
  }${view.subtitle ? `<p class="cv-subtitle">${escapeHtml(view.subtitle)}</p>` : ''}</div></div><div class="cv-brand">${logoHtml('cv-logo')}${
    view.contact ? contactBox(view.contact) : ''
  }</div></header>`
  const summary = view.summary.length
    ? `<section class="cv-profile" data-section="summary" aria-labelledby="s-summary"><h2 id="s-summary">${LABELS.summary}</h2> ${blocksToHtml(view.summary)}</section>`
    : ''
  const tiles = view.tiles.length
    ? `<ul class="cv-tiles" data-section="summary" aria-label="Chiffres clés">${view.tiles
        .map(
          (tile) =>
            `<li><strong>${escapeHtml(tile.value)}</strong><span>${escapeHtml(tile.label)}</span></li>`,
        )
        .join('')}</ul>`
    : ''
  const sections = view.sections
    .map(
      (section) =>
        `<section class="cv-section" data-section="${sectionNameOf(section)}" aria-labelledby="s-${section.id}"><h2 id="s-${section.id}">${escapeHtml(section.title)}</h2>${sectionBody(section)}</section>`,
    )
    .join('')
  const request = options.requestUrl
    ? `<a href="${escapeHtml(options.requestUrl)}">Demander un accès pour un collègue</a>`
    : ''
  const download = options.downloadUrl
    ? `<a href="${escapeHtml(options.downloadUrl)}" download>Télécharger le PDF</a>`
    : ''
  const bar = request || download ? `<header class="cvip-bar">${request}${download}</header>` : ''
  const notice = options.notice
    ? `<aside class="cvip-notice" aria-label="Confidentialité"><p role="note">${escapeHtml(options.notice)}</p></aside>`
    : ''
  return `<!doctype html><html lang="fr-FR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${CV_PAGE_TITLE}</title><style>${options.fonts === false ? '' : FONT_CSS}${PAGE_CSS}</style></head><body>${bar}${notice}<main class="cvip-desk"><article class="cv-sheet" aria-labelledby="cv-name">${head}${summary}${tiles}${sections}<footer class="cv-foot"><p>${escapeHtml(COMPANY_FOOTER)}</p></footer></article></main></body></html>`
}
