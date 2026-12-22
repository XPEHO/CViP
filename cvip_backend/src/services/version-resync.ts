/** Gap between a commercial version and the master CV, and the resynchronization that closes it (master content, choices of the version kept). */
import type { CvContent, CvDocument, CvExperience, CvSkill } from 'cvip_cv_render/document'

/** Outcome of a resynchronization: the new document and the categories no longer put forward. */
export interface ResyncResult extends CvDocument {
  removedCategories: string[]
}

/** Matching key of a name or company: case and surrounding spaces ignored. */
export const nameKey = (text: string) => text.trim().toLowerCase()

/** Matching key of an experience: the master CV gives no identifier, so kind, company and start date stand for one. */
export const experienceKey = (experience: CvExperience) =>
  `${experience.kind}|${nameKey(experience.company)}|${experience.startDate}`

/** Skills indexed by the matching key of their name. */
export const skillsByName = <S extends Pick<CvSkill, 'name'>>(skills: S[]) =>
  new Map(skills.map((skill) => [nameKey(skill.name), skill]))

/** Master skills, with the masking and putting forward of the same skill in the version. */
const mergeSkills = (master: CvSkill[], version: CvSkill[]): CvSkill[] => {
  const previous = skillsByName(version)
  return master.map((skill) => {
    const kept = previous.get(nameKey(skill.name))
    return {
      ...skill,
      ...(kept?.hidden ? { hidden: true } : {}),
      ...(kept?.featured ? { featured: true } : {}),
    }
  })
}

/**
 * Master experiences in the order of the version, each keeping its masking; a new one follows the matched
 * experience that precedes it in the master CV (at the top when there is none), and one gone from it is dropped.
 */
const mergeExperiences = (master: CvExperience[], version: CvExperience[]): CvExperience[] => {
  const unmatched = new Map<string, number[]>()
  version.forEach((experience, i) => {
    const key = experienceKey(experience)
    unmatched.set(key, [...(unmatched.get(key) ?? []), i])
  })
  const masterOf = new Map<number, CvExperience>()
  const leading: CvExperience[] = []
  const following = new Map<number, CvExperience[]>()
  let anchor: number | undefined
  for (const experience of master) {
    // Two experiences with the same key are matched in order.
    const matched = unmatched.get(experienceKey(experience))?.shift()
    if (matched === undefined) {
      if (anchor === undefined) leading.push(experience)
      else following.set(anchor, [...(following.get(anchor) ?? []), experience])
    } else {
      masterOf.set(matched, experience)
      anchor = matched
    }
  }
  return [
    ...leading,
    ...version.flatMap((experience, i) => {
      const fresh = masterOf.get(i)
      if (!fresh) return []
      return [
        { ...fresh, ...(experience.hidden ? { hidden: true } : {}) },
        ...(following.get(i) ?? []),
      ]
    }),
  ]
}

/** Version brought up to date with the master CV; its rewritten texts are kept unless `includeTexts`. */
export const resyncVersion = (
  master: CvContent,
  version: CvDocument,
  options: { includeTexts?: boolean } = {},
): ResyncResult => {
  const texts = options.includeTexts
    ? {}
    : {
        jobTitle: version.content.jobTitle,
        summary: version.content.summary,
        aiExpertise: version.content.aiExpertise,
      }
  const content: CvContent = {
    ...master,
    ...texts,
    skills: mergeSkills(master.skills, version.content.skills),
    experiences: mergeExperiences(master.experiences, version.content.experiences),
  }
  const shown = new Set(content.skills.filter((skill) => !skill.hidden).map((s) => s.category))
  const { featuredCategories } = version.layout
  return {
    content,
    layout: {
      ...version.layout,
      featuredCategories: featuredCategories.filter((category) => shown.has(category)),
    },
    removedCategories: featuredCategories.filter((category) => !shown.has(category)),
  }
}

/** Name and category of a skill, as a version and the master CV compare them. */
type SkillReference = Pick<CvSkill, 'name' | 'category'>

/**
 * Whether the skills of the version no longer match those of the master CV as the referential now gives them: a
 * skill renamed or merged, or a category given, changed or taken back, leaves the master CV's own date untouched.
 */
const skillsDiffer = (master: SkillReference[], version: SkillReference[]) => {
  const current = skillsByName(master)
  return (
    master.length !== version.length ||
    version.some((skill) => {
      const fresh = current.get(nameKey(skill.name))
      return fresh?.name !== skill.name || (fresh.category ?? null) !== (skill.category ?? null)
    })
  )
}

/** Whether the version no longer matches the master CV: changed since the copy, or its skills changed in the referential. */
export const isOutdated = (
  master: { content: CvContent; updatedAt: Date },
  version: { sourceUpdatedAt: Date; skills: SkillReference[] },
): boolean =>
  master.updatedAt > version.sourceUpdatedAt || skillsDiffer(master.content.skills, version.skills)
