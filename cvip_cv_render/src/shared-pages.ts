/** Pages around a shared CV, in the XPEHO colours and without any script: password, access request and messages. */
import { logoCss, logoHtml } from './html.ts'
import { escapeHtml } from './markdown.ts'
import { COLORS, CV_PAGE_TITLE } from './theme.ts'

/** Password page of a link: whom it is for, until when, and where a colleague asks for their own. */
export interface PasswordPageOptions {
  /** Whether the last attempt was refused. */
  wrongPassword: boolean
  /** Initials of the recipient; their name stays behind the password. */
  initials: string
  /** Last day of the access, in words. */
  expiresOn: string
  requestUrl: string
}

/** Fields of an access request. */
export type RequestField = 'name' | 'email' | 'company'

/** Form of an access request: what was typed, and the message of each refused field. */
export interface RequestPageOptions {
  values: Partial<Record<RequestField, string>>
  errors: Partial<Record<RequestField, string>>
}

/** Page that shows a message instead of a CV. */
export interface MessagePageOptions {
  title: string
  text: string
  /** Button under the message. */
  link?: { label: string; url: string }
}

// Lucide `user-round-check` (ISC licence), written out: these pages load no script and no asset.
/** Sign of a link made out to one person. */
const PERSON_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="m16 19 2 2 4-4"/></svg>'

/** CSS of these pages; system fonts keep them light (the CV font weighs some 500 kB). */
const css = (): string => `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;align-content:center;gap:1.125rem;padding:1.5rem;background:${COLORS.desk};color:${COLORS.ink};font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5}
main{width:100%;max-width:24rem;padding:2rem 1.5rem;border-radius:.5rem;background:${COLORS.paper};box-shadow:0 8px 32px rgb(15 23 42/.08);display:grid;gap:.75rem}
${logoCss('logo', '7.5rem')}
.logo{margin-bottom:.5rem}
h1{margin:0;font-size:1.375rem;line-height:1.3}
p{margin:0;color:${COLORS.text}}
form{display:grid;gap:.75rem;margin-top:.5rem}
.field{display:grid;gap:.375rem}
label{font-weight:600;font-size:.875rem}
input{font:inherit;width:100%;min-height:2.75rem;padding:0 .75rem;border:1px solid #8a94a6;border-radius:.375rem;color:inherit;background:${COLORS.paper}}
input:focus{outline:2px solid ${COLORS.ink};outline-offset:1px}
button,.button{display:grid;place-items:center;font:inherit;font-weight:700;min-height:2.75rem;padding:0 1rem;border:0;border-radius:.375rem;background:${COLORS.ink};color:#fff;text-decoration:none;cursor:pointer}
button:hover,.button:hover{background:#26324d}
a:focus-visible,button:focus-visible{outline:2px solid ${COLORS.ink};outline-offset:3px}
.link{justify-self:center;display:inline-flex;align-items:center;min-height:2.75rem;color:${COLORS.ink};font-size:.875rem;font-weight:500;text-align:center}
.owner{display:flex;gap:.5625rem;align-items:flex-start;padding:.625rem .75rem;border:1px solid ${COLORS.border};border-radius:.375rem;background:${COLORS.card};font-size:.875rem}
.owner svg{flex:none;margin-top:.125rem;color:${COLORS.ink}}
.owner strong{color:${COLORS.ink}}
.hint{font-size:.875rem;color:${COLORS.muted}}
.error{color:#b42318;font-size:.875rem}
footer{max-width:24rem;text-align:center;font-size:.8125rem}
footer p{color:${COLORS.muted}}
@media (prefers-color-scheme:dark){body{background:${COLORS.ink}}footer p{color:#e2e8f0}}`

const FOOTER =
  'Document confidentiel. Chaque consultation est enregistrée au nom du destinataire du lien.'

/** Full page: logo, title and `body`, above the confidentiality reminder. */
const page = (heading: string, body: string, title: string = CV_PAGE_TITLE): string =>
  `<!doctype html><html lang="fr-FR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${escapeHtml(title)}</title><style>${css()}</style></head><body><main>${logoHtml('logo')}<h1>${escapeHtml(heading)}</h1>${body}</main><footer><p>${FOOTER}</p></footer></body></html>`

/** Labelled input, with its error announced by the field. */
const field = (id: string, label: string, attributes: string, error?: string): string => {
  const invalid = error ? ` aria-invalid="true" aria-describedby="${id}-error"` : ''
  const message = error ? `<p class="error" id="${id}-error">${escapeHtml(error)}</p>` : ''
  return `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" required ${attributes}${invalid}>${message}</div>`
}

/** Page asking for the password of a shared CV. */
export const renderPasswordPage = (options: PasswordPageOptions): string => {
  const { wrongPassword, initials, expiresOn, requestUrl } = options
  return page(
    'CV protégé par un mot de passe',
    `<p>Saisissez le mot de passe transmis par votre interlocuteur XPEHO.</p><p class="owner">${PERSON_ICON}<span>Lien personnel, réservé à <strong>${escapeHtml(initials)}</strong>, ouvert jusqu’au ${escapeHtml(expiresOn)}</span></p><form method="post">${field(
      'password',
      'Mot de passe',
      'type="password" autocomplete="current-password" minlength="6" maxlength="64" autofocus',
      wrongPassword ? 'Mot de passe incorrect.' : undefined,
    )}<button type="submit">Afficher le CV</button></form><a class="link" href="${escapeHtml(requestUrl)}">Ce lien n’est pas à votre nom ? Demandez un accès</a>`,
  )
}

/** Form by which a colleague of the recipient asks for their own link. */
export const renderRequestPage = ({ values, errors }: RequestPageOptions): string => {
  /** Value typed before, kept when the form comes back. */
  const value = (name: RequestField) => `value="${escapeHtml(values[name] ?? '')}"`
  // `novalidate`: the messages of the page are in French whatever the language of the browser.
  return page(
    'Demander un accès',
    `<p>Chaque lien est personnel. Dites-nous qui vous êtes.</p><form method="post" novalidate>${field(
      'name',
      'Prénom et nom',
      `type="text" autocomplete="name" maxlength="120" ${value('name')}`,
      errors.name,
    )}${field(
      'email',
      'E-mail professionnel',
      `type="email" autocomplete="email" maxlength="254" ${value('email')}`,
      errors.email,
    )}${field(
      'company',
      'Société',
      `type="text" autocomplete="organization" maxlength="120" ${value('company')}`,
      errors.company,
    )}<button type="submit">Envoyer la demande</button></form><p class="hint">Ces informations servent seulement à traiter votre demande.</p>`,
    Object.keys(errors).length > 0 ? 'Erreur : demander un accès' : 'Demander un accès',
  )
}

/** Page with a message and, if given, a button. */
export const renderMessagePage = ({ title, text, link }: MessagePageOptions): string => {
  const button = link
    ? `<a class="button" href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a>`
    : ''
  return page(title, `<p>${escapeHtml(text)}</p>${button}`, title)
}
