/** Display of a person: full name, initials and colour of their avatar. */

/** Number of colours the avatars are drawn from. */
export const AVATAR_HUES = 6

/** First and last name of a person. */
export const fullName = ({ first_name, last_name }: { first_name: string; last_name: string }) =>
  `${first_name} ${last_name}`

/** Name of an account: its consultant's, else the one given to it, else its e-mail. */
export const accountName = (account: {
  first_name: string | null
  last_name: string | null
  name: string | null
  email: string
}): string =>
  account.first_name !== null && account.last_name !== null
    ? fullName({ first_name: account.first_name, last_name: account.last_name })
    : (account.name ?? account.email)

/** « de » a name, elided before a vowel or an h: « de Camille », « d’Inès ». */
export const ofName = (name: string): string =>
  /^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? `d’${name}` : `de ${name}`

/** Up to two initials of a name, or the first letters of an e-mail address. */
export function initialsOf(name: string): string {
  const words = name
    .split('@')[0]!
    .split(/[\s._-]+/)
    .filter(Boolean)
  const letters =
    words.length > 1 ? words.slice(0, 2).map((word) => word[0]) : [words[0]?.slice(0, 2)]
  return letters.join('').toUpperCase()
}

/** Colour number of a name: the same person keeps the same colour everywhere. */
export function hueOf(name: string): number {
  return [...name].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % AVATAR_HUES
}
