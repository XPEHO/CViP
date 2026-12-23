/** Languages a CV can name, and the words of the European levels. */
import type { CefrLevel } from '@/api/cv/cv.api'
import { languageName } from '@/services/version-diff'

/** Word that goes with each level, from beginner to mastery. */
export const CEFR_WORDS: Record<CefrLevel, string> = {
  A1: 'découverte',
  A2: 'intermédiaire',
  B1: 'seuil',
  B2: 'avancé',
  C1: 'autonome',
  C2: 'maîtrise',
}

/** ISO 639-1 codes offered: the languages spoken in Europe and the most spoken ones. */
const CODES = (
  'af am ar bg bn br ca co cs cy da de el en eo es et eu fa fi fr ga gd gl he hi hr ht hu hy ' +
  'id is it ja ka km ko ku la lb ln lt lv mg mk ms mt nl no oc pa pl ps pt ro ru sk sl so sq ' +
  'sr sv sw ta te th tl tr uk ur uz vi wo yo zh'
).split(' ')

/** Languages by their name in French, without those of `taken`; `kept` is offered even out of the list. */
export function languageChoices(
  taken: readonly string[],
  kept?: string,
): { code: string; name: string }[] {
  const codes = kept && !CODES.includes(kept) ? [...CODES, kept] : CODES
  return codes
    .filter((code) => code === kept || !taken.includes(code))
    .map((code) => ({ code, name: languageName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}
