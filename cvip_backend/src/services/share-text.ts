/** Words of the shared pages and of the watermark that come from a recipient or a date. */

/** Initials of the first and last words of a name (« A. C. »), which do not reveal it before the password. */
export const initialsOf = (name: string): string => {
  const words = name.split(/\s+/).filter(Boolean)
  const kept = words.length > 1 ? [words[0], words.at(-1)] : words
  return kept.map((word) => `${[...(word ?? '')][0]?.toLocaleUpperCase('fr-FR') ?? ''}.`).join(' ')
}

const LONG_DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' })

/** Day of a date in French words, on the French clock whatever the server's. */
export const frenchDate = (date: Date): string => LONG_DATE.format(date)
