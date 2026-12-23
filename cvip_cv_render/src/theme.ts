/** XPEHO template tokens of the CV, shared by the HTML page and the PDF so that both look the same. */

/**
 * Colours of the CV, those of the XPEHO "Dossier de compétences". Text colours keep a contrast of at least 4.5:1 on
 * the backgrounds they are drawn on, except `brandText`: the charter's green, kept exact for brand fidelity (2.6:1, a
 * known gap of `doc/audit-rgaa-rendu-cv.md`), only ever on bold text.
 */
export const COLORS = {
  /** Charter green of the text: job title, clients, tiles, card titles. */
  brandText: '#82ad24',
  /** Green of the section title bars. */
  brandBar: '#9ec93b',
  /** Green of the rule under the header. */
  brandRule: '#b5db52',
  /** Headings, names, strong text. */
  ink: '#0f172a',
  /** Body text. */
  text: '#334155',
  /** Secondary text: contact box, dates, details, experience context. */
  muted: '#475569',
  /** Captions: subtitle, "Environnement", footer (4.5:1 on the card background). */
  subtle: '#64748b',
  /** Sheet and the white cards (skills, experiences, training). */
  paper: '#ffffff',
  /** Grey cards (profile, tiles, AI expertise, contact) and chips. */
  card: '#f8fafc',
  /** Borders of the cards and chips. */
  border: '#e2e8f0',
  /** Date badges and the rule under an experience heading. */
  chip: '#f1f5f9',
  /** Dashed rule under a skill category. */
  dash: '#cbd5e1',
  /** Year badge of a degree: background, border, text. */
  degreeTint: '#f0fdf4',
  degreeBorder: '#a7f3d0',
  degreeText: '#166534',
  /** Level badge of a language. */
  languageText: '#1e40af',
  /** Watermark of a shared PDF, drawn almost transparent over the CV. */
  watermark: '#475569',
  /** Background around the sheet on screen, and around the pages of the shared space. */
  desk: '#eef1f5',
} as const

/**
 * Sizes of the CV in points (1 pt = 1/72 in): the PDF uses them as they are and the HTML page in `rem`
 * (`pt / 12` with the default 16 px root), so that the screen, the print and the PDF have the same proportions.
 */
export const SIZES = {
  /** A4 page margins of the PDF and of the print; the footer sits in the content area, above `bottom`. */
  page: { top: 45, side: 51, bottom: 34.5 },
  body: { fontSize: 8.5, lineHeight: 1.41 },
  name: { fontSize: 18, lineHeight: 1.45 },
  job: { fontSize: 12, lineHeight: 1.3, marginTop: 3 },
  subtitle: { fontSize: 8.5, marginTop: 2.5 },
  /** Text repeated over a shared PDF, on two columns whose rows alternate. */
  watermark: { opacity: 0.2, angle: 28, left: 15, columnGap: 280, top: 60, rowGap: 112, rows: 8 },
  logoWidth: 103.5,
  /** Round photo of the header, and its gap with the name. */
  photo: { size: 52, gap: 10 },
  contact: { fontSize: 8, lineHeight: 1.5, paddingY: 3, paddingX: 6, marginTop: 5 },
  /** Header: space above its green rule, rule width. */
  head: { paddingBottom: 9, rule: 1.5, gap: 16 },
  /** Space between the blocks of the first page (profile, tiles), and between a section title and its content. */
  gap: 12,
  /** Space above a section title. */
  sectionGap: 11,
  profile: { fontSize: 9.5, lineHeight: 1.42, paddingY: 7, paddingX: 9.75 },
  tiles: {
    gap: 6.75,
    paddingY: 4,
    paddingX: 4,
    value: 13,
    label: 7.5,
    labelGap: 4.5,
    lineHeight: 1.2,
  },
  sectionTitle: { fontSize: 11.5, lineHeight: 1.43, bar: 3, barGap: 6, letterSpacing: 0.4 },
  /** Cards: corner radius, border, padding of the skill cards, padding of the other cards, gap between cards. */
  card: { radius: 4.5, border: 0.75, padding: 7.5, paddingX: 8.25, gap: 8.25 },
  cardTitle: { fontSize: 8.5, letterSpacing: 0.3, paddingBottom: 4.5, marginBottom: 5 },
  chip: { fontSize: 8, lineHeight: 1.5, paddingY: 0.75, paddingX: 5.25, gap: 3.75, radius: 3 },
  experience: {
    title: 10.5,
    titleLineHeight: 1.45,
    /** Gap between the heading and the period badge. */
    headGap: 8,
    company: 9,
    companyLineHeight: 1.3,
    ruleGap: 4.5,
    badgePaddingY: 1.5,
    paragraphGap: 5,
    listIndent: 12,
    itemGap: 2,
    gap: 12.75,
  },
  environment: { label: 7.5, gap: 6, paddingTop: 5, marginTop: 1.5 },
  training: {
    title: 9.5,
    letterSpacing: 0.75,
    entry: 9,
    /** Gap between an entry and its badge. */
    headGap: 6,
    details: 8,
    detailsGap: 2,
    entryGap: 5.75,
    badge: 7.5,
    badgeLineHeight: 1.4,
    badgePaddingX: 3.75,
  },
  footer: { fontSize: 8, paddingTop: 9 },
  /** Thin rules: under an experience heading, above the environment, under a card title. */
  hairline: 0.7,
} as const

/**
 * Visible area of the logo file (`assets/xpeho-logo.png`, 500 × 500 px, transparent margins): the file is used
 * unchanged and the templates show only this area, by clipping, so the official artwork is never altered.
 */
export const LOGO_AREA = { fileSize: 500, left: 8, top: 194, width: 484, height: 112 } as const

/** Title of every CV page and PDF: it never names the consultant (an anonymized version must not reveal it). */
export const CV_PAGE_TITLE = 'CV XPEHO'

/** Company line of the footer. */
export const COMPANY_FOOTER = 'XPEHO SAS – 3 rue Louis Néel – Synergie Park – 59260 Lezennes'
