/** Tests of the CV renderer bundle: HTML page, anonymization, PDF and password page. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CEFR_LEVELS } from '../dist/document.js'
import { DEFAULT_LAYOUT, renderCvPage, renderCvPasswordPage, renderCvPdf } from '../dist/index.js'

const content = {
  firstName: 'Camille',
  lastName: 'Exemple',
  jobTitle: 'Développeuse full-stack',
  yearsOfExperience: 7,
  photoUrl: null,
  summary: 'Développeuse **Vue** et Node.\n\n- Architecture\n- Qualité <script>alert(1)</script>',
  skills: [
    { name: 'Vue.js', level: 5, years: 6 },
    { name: 'Node.js', level: 4, years: 5 },
  ],
  languages: [{ code: 'en', level: 'C1' }],
  education: [{ degree: "Diplôme d'ingénieur", school: 'École fictive', year: 2018 }],
  certifications: [
    {
      title: 'Certification fictive',
      organization: 'Organisme',
      obtainedOn: '2024-03-01',
      expiresOn: '2027-03-01',
    },
  ],
  experiences: [
    {
      company: 'Client fictif',
      title: 'Tech lead',
      startDate: '2023-01-01',
      endDate: null,
      description: 'Refonte du portail.',
      skills: ['Vue.js', 'PostgreSQL'],
    },
  ],
  sectors: ['Banque'],
  interests: 'Course à pied',
}

test('le rendu HTML contient le CV, la mention de confidentialité et noindex', async () => {
  const html = await renderCvPage(
    { content, layout: DEFAULT_LAYOUT },
    { notice: 'Document confidentiel' },
  )
  assert.match(html, /Camille Exemple/)
  assert.match(html, /Tech lead/)
  assert.match(html, /Document confidentiel/)
  assert.match(html, /noindex/)
  assert.doesNotMatch(html, /<script>alert/)
})

test('la page a un titre qui ne nomme personne', async () => {
  const html = await renderCvPage({
    content,
    layout: { ...DEFAULT_LAYOUT, anonymized: true },
  })
  assert.match(html, /<title>CV XPEHO<\/title>/)
})

test('l’anonymisation remplace le nom par les initiales et une section masquée disparaît', async () => {
  const html = await renderCvPage({
    content,
    layout: { ...DEFAULT_LAYOUT, anonymized: true, hidden: ['languages'] },
  })
  assert.doesNotMatch(html, /Camille Exemple/)
  assert.match(html, /C\. E\./)
  assert.doesNotMatch(html, /Anglais/)
})

test('le PDF est généré en moins de 5 s', async () => {
  const start = performance.now()
  const pdf = await renderCvPdf({ content, layout: DEFAULT_LAYOUT })
  const ms = performance.now() - start
  assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), '%PDF-')
  assert.ok(ms < 5000, `${Math.round(ms)} ms`)
  console.log(`PDF : ${pdf.length} octets en ${Math.round(ms)} ms`)
})

test('la page embarque ses polices et ne contacte aucun hébergeur de polices', async () => {
  const html = await renderCvPage({ content, layout: DEFAULT_LAYOUT })
  assert.match(html, /@font-face\{font-family:"Manrope"[^}]*url\("data:font\/ttf;base64,/)
  assert.doesNotMatch(html, /fonts\.gstatic|fonts\.googleapis|jsdelivr/)
})

test('le PDF utilise la police embarquée sans accès réseau', async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = () => Promise.reject(new Error('accès réseau interdit pendant le rendu'))
  try {
    const pdf = await renderCvPdf({
      content: { ...content, firstName: 'Ondine' },
      layout: DEFAULT_LAYOUT,
    })
    assert.match(Buffer.from(pdf).toString('latin1'), /Manrope/)
  } finally {
    globalThis.fetch = realFetch
  }
})

/** WCAG contrast ratio of two `#rrggbb` colours. */
const contrast = (a, b) => {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

test('l’environnement d’une expérience est échappé', async () => {
  const html = await renderCvPage({
    content: {
      ...content,
      experiences: [{ ...content.experiences[0], skills: ['<img src=x onerror=alert(1)>'] }],
    },
    layout: DEFAULT_LAYOUT,
  })
  assert.doesNotMatch(html, /<img src=x/)
  assert.match(html, /&lt;img src=x/)
})

test('le niveau d’une compétence est écrit en texte, pas seulement en pastilles', async () => {
  const html = await renderCvPage({
    content: {
      ...content,
      skills: [
        { name: 'Vue.js', level: 5, years: 6 },
        { name: 'Kafka', level: 3, years: null },
        { name: 'Scrum', level: null, years: 1 },
      ],
    },
    layout: DEFAULT_LAYOUT,
  })
  assert.match(html, /Niveau 5\/5 · 6 ans/)
  assert.match(html, /Niveau 3\/5/)
  assert.match(html, />1 an</)
})

test('la mention de confidentialité reste lisible en mode sombre', async () => {
  const html = await renderCvPage(
    { content, layout: DEFAULT_LAYOUT },
    { notice: 'Document confidentiel' },
  )
  const dark = /@media \(prefers-color-scheme:dark\)\{\.cvip-notice\{color:(#[0-9a-f]{6})\}\}/.exec(
    html,
  )
  assert.ok(dark, 'règle sombre de la mention absente')
  // Desk colour of the shell in dark mode.
  assert.ok(contrast(dark[1], '#100f0c') >= 4.5)
})

test('à l’impression, les boutons sont masqués', async () => {
  const html = await renderCvPage({ content, layout: DEFAULT_LAYOUT }, { downloadUrl: 'cv/pdf' })
  assert.match(html, /@media print\{[^@]*\.rr-actions[^}]*\{display:none\}/)
})

test('les niveaux CECRL vont de A1 à C2', () => {
  assert.deepEqual(CEFR_LEVELS, ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
})

test('la page de mot de passe est en français et non indexable', () => {
  const html = renderCvPasswordPage(true)
  assert.match(html, /Mot de passe incorrect/)
  assert.match(html, /noindex/)
})

test('les compétences mises en avant forment la ligne « Spécialiste » et passent en tête, sans marque', async () => {
  const html = await renderCvPage({
    content: {
      ...content,
      skills: [
        { name: 'Vue.js', level: 5, years: 6 },
        { name: 'Node.js', level: 4, years: 5, featured: true },
        { name: 'Kotlin', level: 3, years: 2, featured: true, hidden: true },
        { name: 'PostgreSQL', level: 4, years: 4, featured: true },
      ],
    },
    layout: DEFAULT_LAYOUT,
  })
  assert.match(html, /Spécialiste Node\.js, PostgreSQL/)
  assert.doesNotMatch(html, /Kotlin/)
  const skills = html.slice(html.indexOf('Compétences'))
  assert.ok(skills.indexOf('Node.js') < skills.indexOf('PostgreSQL'))
  assert.ok(skills.indexOf('PostgreSQL') < skills.indexOf('Vue.js'))
  assert.doesNotMatch(html, /featured|mise en avant/i)
})

test('sans compétence mise en avant, pas de ligne « Spécialiste »', async () => {
  const html = await renderCvPage({ content, layout: DEFAULT_LAYOUT })
  assert.doesNotMatch(html, /Spécialiste/)
})
