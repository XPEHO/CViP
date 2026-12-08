/** Page asking for the password of a shared CV, in the XPEHO colours, without any script. */
import { logoCss, logoHtml } from './html.ts'
import { COLORS, CV_PAGE_TITLE } from './theme.ts'

/** CSS of the password page; system fonts keep this small page light (the CV font weighs some 500 kB). */
const css = (): string => `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:${COLORS.desk};color:${COLORS.ink};font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5}
main{width:100%;max-width:24rem;padding:2rem 1.5rem;border-radius:.5rem;background:#fff;box-shadow:0 8px 32px rgb(15 23 42/.08);display:grid;gap:.75rem}
${logoCss('logo', '7.5rem')}
.logo{margin-bottom:.5rem}
h1{margin:0;font-size:1.375rem;line-height:1.3}
p{margin:0;color:${COLORS.text}}
form{display:grid;gap:.75rem;margin-top:.5rem}
label{font-weight:600;font-size:.875rem}
input{font:inherit;min-height:2.75rem;padding:0 .75rem;border:1px solid #8a94a6;border-radius:.375rem;color:inherit;background:#fff}
input:focus{outline:2px solid ${COLORS.ink};outline-offset:1px}
button{font:inherit;font-weight:700;min-height:2.75rem;border:0;border-radius:.375rem;background:${COLORS.ink};color:#fff;cursor:pointer}
button:focus-visible{outline:2px solid ${COLORS.ink};outline-offset:3px}
.error{color:#b42318;font-size:.875rem}
@media (prefers-color-scheme:dark){body{background:${COLORS.ink}}}`

/** Page asking for the password of a shared CV; `wrongPassword` announces a refused attempt. */
export const renderPasswordPage = (wrongPassword: boolean): string => {
  const error = wrongPassword ? '<p class="error" id="error">Mot de passe incorrect.</p>' : ''
  const invalid = wrongPassword ? ' aria-invalid="true" aria-describedby="error"' : ''
  return `<!doctype html><html lang="fr-FR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${CV_PAGE_TITLE}</title><style>${css()}</style></head><body><main>${logoHtml('logo')}<h1>CV protégé par un mot de passe</h1><p>Saisissez le mot de passe transmis par votre interlocuteur XPEHO.</p><form method="post"><label for="password">Mot de passe</label><input id="password" name="password" type="password" autocomplete="current-password" minlength="6" maxlength="64" required autofocus${invalid}>${error}<button type="submit">Afficher le CV</button></form></main></body></html>`
}
