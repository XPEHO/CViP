/** Converts a CViP CV document into the reactive-resume data format used by its HTML and PDF renderers. */
import { randomUUID } from 'node:crypto'
import type { ResumeData } from '@reactive-resume/schema/resume/data'
import { parseResumeData } from '@reactive-resume/schema/resume/data'
import { defaultResumeData } from '@reactive-resume/schema/resume/default'
import type { CefrLevel, CvDocument, CvSectionId } from './cv-document.ts'
import { CV_FONT_FAMILY } from './fonts.ts'
import { escapeHtml, markdownToHtml } from './markdown.ts'

/** Reactive-resume template used for every CV until the CV templates are managed by the administrator. */
export const DEFAULT_TEMPLATE = 'azurill'

/** XPEHO brand colour (shared CV mockup), in the `rgba()` form the renderer expects. */
const BRAND_PRIMARY = 'rgba(31, 79, 181, 1)'

// Sidebar sections of a two-column template; the others go to the main column.
const SIDEBAR: ReadonlySet<CvSectionId> = new Set([
  'skills',
  'languages',
  'certifications',
  'sectors',
])

const TITLES: Record<CvSectionId, string> = {
  summary: 'Profil',
  experience: 'Expériences',
  skills: 'Compétences',
  languages: 'Langues',
  education: 'Formation',
  certifications: 'Certifications',
  sectors: "Secteurs d'activité",
  interests: "Centres d'intérêt",
}

// Reactive-resume layout keys: CViP has no dedicated section for sectors, they become a custom section.
const SECTORS_SECTION_ID = 'cvip-sectors'

const CEFR_TO_LEVEL: Record<CefrLevel, number> = { A1: 1, A2: 2, B1: 3, B2: 3, C1: 4, C2: 5 }

const languageNames = new Intl.DisplayNames(['fr'], { type: 'language' })

/** Name of a language in French, capitalized (`en` → `Anglais`). */
const languageName = (code: string): string => {
  const name = languageNames.of(code) ?? code
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** `YYYY-MM` part of a `YYYY-MM-DD` date, or `null`. */
const yearMonth = (date: string | null): string | null => (date ? date.slice(0, 7) : null)

/** `Jean Dupont` → `J. D.` */
const initials = (firstName: string, lastName: string): string =>
  [firstName, lastName]
    .map((part) => part.trim().charAt(0).toUpperCase())
    .filter(Boolean)
    .map((letter) => `${letter}.`)
    .join(' ')

const NO_WEBSITE = { url: '', label: '', inlineLink: false }

/** Highest skill level of a CV. */
const MAX_SKILL_LEVEL = 5

/** Number of years in words (`1 an`, `6 ans`). */
const yearsLabel = (years: number): string => (years > 1 ? `${years} ans` : `${years} an`)

/**
 * Text under a skill: level and years (`Niveau 4/5 · 6 ans`).
 * The template draws the level as dots too; the text keeps it readable without colour.
 */
const skillDetails = (level: number | null, years: number | null): string =>
  [
    level === null ? '' : `Niveau ${level}/${MAX_SKILL_LEVEL}`,
    years === null ? '' : yearsLabel(years),
  ]
    .filter(Boolean)
    .join(' · ')

/** Reactive-resume data of a CV document, validated by the reactive-resume schema. */
export const toResumeData = (document: CvDocument): ResumeData => {
  const { content, layout } = document
  const hidden = new Set(layout.hidden)
  const base = structuredClone(defaultResumeData)
  /** Default fields of a reactive-resume section, with the CViP title and visibility. */
  const section = <T extends keyof ResumeData['sections']>(key: T, id: CvSectionId) => ({
    ...base.sections[key],
    title: TITLES[id],
    hidden: hidden.has(id),
  })

  // Skills put forward for a client: named under the title and listed first, with no mark on them.
  const featured = content.skills.filter((skill) => skill.featured && !skill.hidden)
  const skills = [...featured, ...content.skills.filter((skill) => !featured.includes(skill))]
  const headline = [
    [
      content.jobTitle,
      content.yearsOfExperience === null ? '' : `${content.yearsOfExperience} ans d'expérience`,
    ]
      .filter(Boolean)
      .join(' · '),
    featured.length ? `Spécialiste ${featured.map((skill) => skill.name).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const visibleOrder = layout.order.filter((id) => !hidden.has(id))
  /** Reactive-resume layout key of a CViP section. */
  const layoutKey = (id: CvSectionId): string => (id === 'sectors' ? SECTORS_SECTION_ID : id)

  const data = {
    ...base,
    picture: {
      ...base.picture,
      url: content.photoUrl ?? '',
      hidden: layout.anonymized || !content.photoUrl,
    },
    basics: {
      ...base.basics,
      name: layout.anonymized
        ? initials(content.firstName, content.lastName)
        : `${content.firstName} ${content.lastName}`,
      headline,
    },
    summary: {
      ...base.summary,
      title: TITLES.summary,
      hidden: hidden.has('summary'),
      content: markdownToHtml(content.summary),
    },
    sections: {
      ...base.sections,
      experience: {
        ...section('experience', 'experience'),
        items: content.experiences.map((experience) => {
          const environment = experience.skills.length
            ? `<p><strong>Environnement :</strong> ${experience.skills.map(escapeHtml).join(', ')}</p>`
            : ''
          return {
            id: randomUUID(),
            hidden: experience.hidden ?? false,
            company: experience.company,
            position: experience.title,
            location: '',
            period: '',
            dates: {
              start: yearMonth(experience.startDate),
              end: yearMonth(experience.endDate),
              present: experience.endDate === null,
            },
            website: NO_WEBSITE,
            description: markdownToHtml(experience.description) + environment,
            roles: [],
          }
        }),
      },
      skills: {
        ...section('skills', 'skills'),
        items: skills.map((skill) => ({
          id: randomUUID(),
          hidden: skill.hidden ?? false,
          icon: '',
          iconColor: '',
          name: skill.name,
          proficiency: skillDetails(skill.level, skill.years),
          level: skill.level ?? 0,
          keywords: [],
        })),
      },
      languages: {
        ...section('languages', 'languages'),
        items: content.languages.map((language) => ({
          id: randomUUID(),
          hidden: false,
          language: languageName(language.code),
          fluency: language.level,
          level: CEFR_TO_LEVEL[language.level],
        })),
      },
      education: {
        ...section('education', 'education'),
        items: content.education.map((education) => ({
          id: randomUUID(),
          hidden: false,
          school: education.school ?? '',
          degree: education.degree,
          area: '',
          grade: '',
          location: '',
          period: '',
          dates: {
            start: education.year === null ? null : String(education.year),
            end: null,
            present: false,
          },
          website: NO_WEBSITE,
          description: '',
        })),
      },
      certifications: {
        ...section('certifications', 'certifications'),
        items: content.certifications.map((certification) => ({
          id: randomUUID(),
          hidden: false,
          title: certification.title,
          issuer: certification.organization ?? '',
          date: '',
          dates: { start: yearMonth(certification.obtainedOn), end: null, present: false },
          website: NO_WEBSITE,
          description: certification.expiresOn
            ? `<p>Valable jusqu'au ${certification.expiresOn.split('-').reverse().join('/')}</p>`
            : '',
        })),
      },
      interests: {
        ...section('interests', 'interests'),
        items: content.interests.trim()
          ? [
              {
                id: randomUUID(),
                hidden: false,
                icon: '',
                iconColor: '',
                name: content.interests.trim(),
                keywords: [],
              },
            ]
          : [],
      },
    },
    customSections: [
      {
        ...base.sections.interests,
        id: SECTORS_SECTION_ID,
        type: 'interests',
        title: TITLES.sectors,
        hidden: hidden.has('sectors'),
        items: content.sectors.map((name) => ({
          id: randomUUID(),
          hidden: false,
          icon: '',
          iconColor: '',
          name,
          keywords: [],
        })),
      },
    ],
    metadata: {
      ...base.metadata,
      template: DEFAULT_TEMPLATE,
      layout: {
        ...base.metadata.layout,
        pages: [
          {
            fullWidth: false,
            main: visibleOrder.filter((id) => !SIDEBAR.has(id)).map(layoutKey),
            sidebar: visibleOrder.filter((id) => SIDEBAR.has(id)).map(layoutKey),
          },
        ],
      },
      page: { ...base.metadata.page, locale: 'fr-FR', hideSectionIcons: true },
      design: {
        ...base.metadata.design,
        colors: { ...base.metadata.design.colors, primary: BRAND_PRIMARY },
      },
      typography: {
        body: {
          ...base.metadata.typography.body,
          fontFamily: CV_FONT_FAMILY,
          fontWeights: ['400', '600'],
        },
        heading: {
          ...base.metadata.typography.heading,
          fontFamily: CV_FONT_FAMILY,
          fontWeights: ['700'],
        },
      },
    },
  }
  // The schema fills the derived fields (`period`, `date`) and rejects anything the renderer could not draw.
  return parseResumeData(data)
}
