/** Tests of the CV renderer bundle: XPEHO template in HTML and PDF, accessibility structure, anonymization, password page. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CEFR_LEVELS, CV_DOCUMENT_FORMAT } from '../dist/document.js'
import { DEFAULT_LAYOUT, renderCvPage, renderCvPasswordPage, renderCvPdf } from '../dist/index.js'

const content = {
  firstName: 'Camille',
  lastName: 'Exemple',
  jobTitle: 'Développeuse full-stack',
  yearsOfExperience: 7,
  photoUrl: null,
  summary: 'Développeuse **Vue** et Node.\n\n- Architecture\n- Qualité <script>alert(1)</script>',
  aiExpertise: '- **Développement assisté :** génération de tests',
  skills: [
    { name: 'Vue.js', category: 'Développement & web', level: 5, years: 6 },
    { name: 'Node.js', category: 'Développement & web', level: 4, years: 5 },
    { name: 'Docker', category: 'DevOps', level: 4, years: 3 },
    { name: 'Figma', category: null, level: null, years: null },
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
      kind: 'mission',
      company: 'Client fictif',
      title: 'Tech lead',
      startDate: '2023-01-01',
      endDate: null,
      description: 'Refonte du portail.',
      skills: ['Vue.js', 'PostgreSQL'],
    },
    {
      kind: 'previous',
      company: 'Entreprise fictive',
      title: 'Développeuse (alternance)',
      startDate: '2016-09-01',
      endDate: '2018-08-31',
      description: '',
      skills: [],
    },
  ],
  sectors: ['Banque'],
  interests: 'Course à pied',
}

/** HTML page of the test CV, with layout and options overrides. */
const page = (overrides = {}, layout = {}, options = {}) =>
  renderCvPage(
    { content: { ...content, ...overrides }, layout: { ...DEFAULT_LAYOUT, ...layout } },
    options,
  )

/** Text of the page without its tags and style, spaces collapsed. */
const text = (html) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

/** Headings of the page, as `h2:Title`. */
const headings = (html) =>
  [...html.matchAll(/<(h[1-4])[^>]*>(.*?)<\/\1>/g)].map(([, level, title]) => `${level}:${title}`)

/** WCAG contrast ratio of two `#rrggbb` colours. */
const contrast = (a, b) => {
  const luminance = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

test('le format des documents stockés est le format 2', () => {
  assert.equal(CV_DOCUMENT_FORMAT, 2)
})

test('le rendu HTML contient le CV, la mention de confidentialité et noindex', async () => {
  const html = await page({}, {}, { notice: 'Document confidentiel' })
  assert.match(html, /Camille Exemple/)
  assert.match(html, /Tech lead/)
  assert.match(html, /Document confidentiel/)
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/)
  assert.doesNotMatch(html, /<script/)
})

test('la page a un titre qui ne nomme personne et est en français', async () => {
  const html = await page({}, { anonymized: true })
  assert.match(html, /<title>CV XPEHO<\/title>/)
  assert.match(html, /<html lang="fr-FR">/)
})

test('le plan des titres suit l’ordre de lecture : un h1, un h2 par rubrique, un h3 par entrée', async () => {
  assert.deepEqual(headings(await page()), [
    'h1:Camille Exemple',
    'h2:Profil :',
    'h2:Compétences techniques &amp; méthodologiques',
    'h3:Développement &amp; web',
    'h3:DevOps',
    'h3:Autres compétences',
    'h2:Expertise IA &amp; développement augmenté',
    'h2:Parcours professionnel',
    'h3:Tech lead',
    'h2:Expériences antérieures',
    'h3:Développeuse (alternance)',
    'h2:Formations, certifications &amp; langues',
    'h3:Diplômes &amp; cursus',
    'h3:Formations continues &amp; langues',
    'h2:Secteurs d&#39;activité',
    'h2:Centres d&#39;intérêt',
  ])
})

test('l’ordre des rubriques suit la mise en page, le profil reste sous l’en-tête, une rubrique absente de l’ordre reste affichée', async () => {
  const html = await page({}, { order: ['interests', 'experience', 'summary'] })
  const titles = headings(html).filter((h) => h.startsWith('h2'))
  assert.deepEqual(titles.slice(0, 5), [
    'h2:Profil :',
    'h2:Centres d&#39;intérêt',
    'h2:Parcours professionnel',
    'h2:Expériences antérieures',
    'h2:Compétences techniques &amp; méthodologiques',
  ])
})

test('repères : bandeau, mention de confidentialité hors du contenu principal, CV dans main', async () => {
  const html = await page({}, {}, { notice: 'Document confidentiel', downloadUrl: 'cv/pdf' })
  const main = html.indexOf('<main')
  assert.ok(html.indexOf('<header class="cvip-bar">') < main)
  assert.match(
    html.slice(0, main),
    /<aside class="cvip-notice" aria-label="Confidentialité"><p role="note">/,
  )
  assert.match(html, /<a href="cv\/pdf" download>Télécharger le PDF<\/a>/)
  assert.match(
    html,
    /<section class="cv-section" aria-labelledby="s-missions"><h2 id="s-missions">/,
  )
})

test('les listes sont de vraies listes et les dates des éléments time', async () => {
  const html = await page()
  assert.match(html, /<ul><li>Architecture<\/li>/)
  assert.match(html, /<ul class="cv-chips"><li>Vue\.js<\/li><li>PostgreSQL<\/li><\/ul>/)
  assert.match(html, /<time datetime="2023-01">01\/2023<\/time> – En cours/)
  assert.match(
    html,
    /<time datetime="2016-09">09\/2016<\/time> – <time datetime="2018-08">08\/2018<\/time>/,
  )
})

test('le logo XPEHO est le fichier officiel inchangé, avec un texte de remplacement', async () => {
  const html = await page()
  const logo = readFileSync(new URL('../assets/xpeho-logo.png', import.meta.url)).toString('base64')
  assert.ok(html.includes(`<img src="data:image/png;base64,${logo}" alt="XPEHO">`))
})

test('les compétences sont groupées par catégorie, les compétences mises en avant en tête et sans marque', async () => {
  const html = await page({
    skills: [
      { name: 'Vue.js', category: 'Web', level: 5, years: 6 },
      { name: 'Node.js', category: 'Web', level: 4, years: 5, featured: true },
      { name: 'Kotlin', category: 'Mobile', level: 3, years: 2, featured: true, hidden: true },
      { name: 'PostgreSQL', category: 'Data', level: 4, years: 4, featured: true },
    ],
  })
  assert.match(html, /7 ans d&#39;expérience • Spécialiste Node\.js, PostgreSQL/)
  assert.doesNotMatch(html, /Kotlin|Mobile/)
  const skills = text(html.slice(html.indexOf('id="s-skills"')))
  assert.ok(skills.indexOf('Web') < skills.indexOf('Node.js'))
  assert.ok(skills.indexOf('Node.js') < skills.indexOf('Vue.js'))
  assert.ok(skills.indexOf('Vue.js') < skills.indexOf('Data'))
  assert.doesNotMatch(html, /featured|mise en avant/i)
})

test('les compétences clés ouvrent la rubrique, après celles que la version met en avant', async () => {
  const html = await page({
    skills: [
      { name: 'Vue.js', category: 'Web', level: null, years: null },
      { name: 'Node.js', category: 'Web', level: null, years: null, key: true },
      { name: 'Kotlin', category: 'Mobile', level: null, years: null },
      { name: 'PostgreSQL', category: 'Data', level: null, years: null, key: true },
      { name: 'Kafka', category: 'Data', level: null, years: null, featured: true },
    ],
  })
  const skills = text(html.slice(html.indexOf('id="s-skills"')))
  // Kafka (featured), then Node.js and PostgreSQL (key), then the others: the groups follow.
  const names = ['Data', 'Kafka', 'PostgreSQL', 'Web', 'Node.js', 'Vue.js', 'Mobile', 'Kotlin']
  const positions = names.map((name) => skills.indexOf(name))
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b),
  )
  // The mark orders the list, it does not name the skills under the title.
  assert.match(html, /Spécialiste Kafka</)
})

test('sans compétence mise en avant, pas de ligne « Spécialiste »', async () => {
  assert.doesNotMatch(await page(), /Spécialiste/)
})

test('le niveau d’une compétence est écrit en texte', async () => {
  const html = await page({
    skills: [
      { name: 'Vue.js', category: null, level: 5, years: 6 },
      { name: 'Kafka', category: null, level: 3, years: null },
      { name: 'Scrum', category: null, level: null, years: 1 },
    ],
  })
  assert.match(html, /Vue\.js <span class="chip-details">Niveau 5\/5 · 6 ans<\/span>/)
  assert.match(html, /Kafka <span class="chip-details">Niveau 3\/5<\/span>/)
  assert.match(html, /Scrum <span class="chip-details">1 an<\/span>/)
})

test('les tuiles : expérience globale, puis les catégories choisies par le commercial (3 au plus)', async () => {
  const html = await page(
    {},
    { featuredCategories: ['DevOps', 'Inconnue', 'Développement & web', 'Autre', 'En trop'] },
  )
  const tiles = /<ul class="cv-tiles" aria-label="Chiffres clés">(.*?)<\/ul>/.exec(html)?.[1] ?? ''
  assert.equal(
    text(tiles).trim(),
    '7 ans Expérience globale DevOps Docker Développement &amp; web Vue.js / Node.js',
  )
})

test('sans années d’expérience ni catégorie choisie, pas de tuiles', async () => {
  assert.doesNotMatch(await page({ yearsOfExperience: null }), /cv-tiles"/)
})

test('l’anonymisation remplace le nom par les initiales, sans photo, et une rubrique masquée disparaît', async () => {
  const html = await page(
    { photoUrl: 'https://example.test/photo.jpg' },
    { anonymized: true, hidden: ['languages', 'aiExpertise'] },
  )
  assert.doesNotMatch(html, /Camille|Exemple/)
  assert.match(html, /<h1 id="cv-name">C\. E\.<\/h1>/)
  assert.doesNotMatch(html, /photo\.jpg/)
  assert.doesNotMatch(html, /Anglais|Expertise IA/)
})

test('une rubrique vide n’a pas de titre', async () => {
  const html = await page({
    aiExpertise: '',
    sectors: [],
    interests: ' ',
    education: [],
    certifications: [],
    languages: [],
    experiences: [],
  })
  assert.doesNotMatch(html, /Expertise IA|Secteurs|Centres|Formations|Parcours|antérieures/)
})

test('l’encart de l’ingénieur d’affaires montre le commercial, s’il est donné', async () => {
  const contact = {
    name: 'Alex Commercial',
    email: 'alex@example.test',
    phone: '+33 6 00 00 00 00',
  }
  const html = await page({}, {}, { contact })
  assert.match(
    html,
    /Ingénieur d’affaires : <strong>Alex Commercial<\/strong><br><a href="mailto:alex@example\.test">alex@example\.test<\/a> • \+33 6 00 00 00 00/,
  )
  assert.doesNotMatch(await page(), /Ingénieur d’affaires/)
  assert.match(
    await page({}, {}, { contact: { name: null, email: 'b@example.test', phone: null } }),
    /Ingénieur d’affaires :<br><a href="mailto:b@example\.test">b@example\.test<\/a><\/p>/,
  )
})

test('les textes saisis sont échappés, Markdown compris', async () => {
  const html = await page({
    jobTitle: '<b>Titre</b>',
    experiences: [{ ...content.experiences[0], skills: ['<img src=x onerror=alert(1)>'] }],
  })
  assert.doesNotMatch(html, /<img src=x|<b>Titre/)
  assert.match(html, /&lt;img src=x/)
  assert.match(html, /Qualité &lt;script&gt;alert\(1\)&lt;\/script&gt;/)
})

test('une puce coupée sur plusieurs lignes, collée depuis un PDF, reste une seule puce', async () => {
  const html = await page({
    aiExpertise:
      'Pratique quotidienne :\n- **Codage assisté (outil** **fictif) :** génération de code et du\nrefactoring\n- **Analyse :** synthèse',
  })
  assert.match(
    html,
    /<p>Pratique quotidienne :<\/p><ul><li><strong>Codage assisté \(outil<\/strong> <strong>fictif\) :<\/strong> génération de code et du refactoring<\/li><li><strong>Analyse :<\/strong> synthèse<\/li><\/ul>/,
  )
})

test('la page embarque ses polices et ne contacte aucun hébergeur', async () => {
  const html = await page()
  assert.match(
    html,
    /@font-face\{font-family:"Roboto";font-style:normal;font-weight:400;[^}]*url\("data:font\/ttf;base64,/,
  )
  assert.match(html, /@font-face\{font-family:"Roboto";font-style:italic;font-weight:400;/)
  assert.match(html, /@font-face\{font-family:"Roboto";font-style:normal;font-weight:700;/)
  assert.doesNotMatch(html, /https?:\/\//)
})

test('les couleurs de texte respectent le contraste AA, hors vert de la charte', async () => {
  const html = await page()
  const tokens = Object.fromEntries(
    [...html.matchAll(/--([a-z-]+):(#[0-9a-f]{6})/g)].map(([, name, value]) => [name, value]),
  )
  // The charter's green text (brand-text) is kept as is on request: a known gap of the RGAA audit.
  for (const name of ['ink', 'text', 'muted', 'subtle']) {
    // Captions (subtle) are never drawn on the chip grey of the date badges.
    for (const background of name === 'subtle' ? ['paper', 'card'] : ['paper', 'card', 'chip']) {
      assert.ok(contrast(tokens[name], tokens[background]) >= 4.5, `${name} sur ${background}`)
    }
  }
  assert.ok(contrast(tokens['degree-text'], tokens['degree-tint']) >= 4.5)
  assert.ok(contrast(tokens['language-text'], tokens.card) >= 4.5)
  assert.equal(tokens['brand-text'], '#82ad24')
  // The notice is drawn on the desk, which turns dark with the system theme.
  const dark =
    /@media \(prefers-color-scheme:dark\)\{body\{background:(#[0-9a-f]{6})\}\.cvip-notice\{color:(#[0-9a-f]{6})\}\}/.exec(
      html,
    )
  assert.ok(dark, 'règle sombre absente')
  assert.ok(contrast(dark[2], dark[1]) >= 4.5)
})

test('formations : diplômes à part, certifications et langues dans une même carte titrée selon son contenu', async () => {
  const cardTitles = (html) =>
    headings(html.slice(html.indexOf('id="s-training"'))).filter((h) => h.startsWith('h3'))
  assert.deepEqual(cardTitles(await page({}, { hidden: ['languages'] })), [
    'h3:Diplômes &amp; cursus',
    'h3:Formations continues &amp; certifications',
  ])
  assert.deepEqual(cardTitles(await page({ education: [] }, { hidden: ['certifications'] })), [
    'h3:Langues',
  ])
  const html = await page()
  assert.match(html, /<span class="cv-badge cv-badge-degree"><time datetime="\d{4}">/)
  assert.match(html, /<span class="cv-badge cv-badge-language">C1<\/span>/)
})

test('à l’impression : A4, bandeau masqué, couleurs gardées, cartes non coupées', async () => {
  const html = await page({}, {}, { downloadUrl: 'cv/pdf' })
  assert.match(html, /@page\{size:A4;/)
  assert.match(html, /@media print\{[^@]*\.cvip-bar\{display:none\}/)
  assert.match(html, /print-color-adjust:exact/)
  assert.match(html, /\.cv-card\{[^}]*break-inside:avoid/)
})

test('le PDF est généré en moins de 5 s, balisé, en français, avec la police embarquée et sans réseau', async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = () => Promise.reject(new Error('accès réseau interdit pendant le rendu'))
  try {
    const start = performance.now()
    const pdf = await renderCvPdf(
      { content, layout: DEFAULT_LAYOUT },
      { contact: { name: 'Alex', email: 'a@example.test', phone: null } },
    )
    const ms = performance.now() - start
    const raw = Buffer.from(pdf).toString('latin1')
    assert.equal(raw.slice(0, 5), '%PDF-')
    assert.ok(ms < 5000, `${Math.round(ms)} ms`)
    assert.match(raw, /Roboto/)
    assert.match(raw, /\/Lang\s*\(fr-FR\)/)
    assert.match(raw, /\/StructTreeRoot/)
    console.log(`PDF : ${pdf.length} octets en ${Math.round(ms)} ms`)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('le PDF d’un long CV tient sur plusieurs pages numérotées', async () => {
  const experiences = Array.from({ length: 12 }, (_, i) => ({
    ...content.experiences[0],
    title: `Mission ${i}`,
    description: '- Une tâche\n- Une autre tâche\n- Encore une tâche',
  }))
  const pdf = await renderCvPdf({ content: { ...content, experiences }, layout: DEFAULT_LAYOUT })
  const pages =
    Buffer.from(pdf)
      .toString('latin1')
      .match(/\/Type\s*\/Page\b/g) ?? []
  assert.ok(pages.length >= 2, `${pages.length} page(s)`)
})

test('le bundle ne garde aucune trace du moteur repris', () => {
  const bundle = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8')
  assert.doesNotMatch(bundle, /reactive.?resume/i)
})

test('les niveaux CECRL vont de A1 à C2', () => {
  assert.deepEqual(CEFR_LEVELS, ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
})

test('la page de mot de passe est en français, non indexable, et annonce l’erreur au champ', () => {
  const html = renderCvPasswordPage(true)
  assert.match(html, /<html lang="fr-FR">/)
  assert.match(html, /noindex/)
  assert.match(html, /aria-invalid="true" aria-describedby="error"/)
  assert.match(html, /<p class="error" id="error">Mot de passe incorrect\.<\/p>/)
  assert.doesNotMatch(renderCvPasswordPage(false), /Mot de passe incorrect|aria-invalid/)
})

test('le bouton de la page de mot de passe respecte le contraste AA', () => {
  const button = /button\{[^}]*background:(#[0-9a-f]{6});color:(#[0-9a-f]{3,6})/.exec(
    renderCvPasswordPage(false),
  )
  assert.ok(button, 'règle du bouton absente')
  const color = button[2].length === 4 ? '#ffffff' : button[2]
  assert.ok(contrast(color, button[1]) >= 4.5)
})
