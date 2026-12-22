/** The frame of the application: side bar, phone bar, universal search, « À traiter », quick view, icons. */
const L = { chev: 'ChevronDown', more: 'Ellipsis', search: 'Search', x: 'X', plus: 'Plus', undo: 'Undo2', redo: 'Redo2', eye: 'EyeOff', pen: 'Pencil', grip: 'GripVertical' }
/** An icon of the Lucide set, as markup; empty when the set did not load. */
ico = (n, s = 18) => { const i = window.lucide?.icons?.[L[n] ?? n]; if (!i) return ''; const kids = i[0] === 'svg' ? i[2] : i; return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${kids.map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')}</svg>` }
/** The same verb always carries the same icon. */
const VERB = { Partager: 'Send', Enregistrer: 'Save', Dupliquer: 'CopyPlus', Archiver: 'Archive', Importer: 'FileUp', Comparer: 'Columns3', Proposer: 'Target', Nouveau: 'Plus', Nouvelle: 'Plus', Créer: 'FilePlus', Affecter: 'UserPlus', Prolonger: 'CalendarPlus', Supprimer: 'Trash2', Modifier: 'Pencil', Voir: 'Eye', Fusionner: 'Merge', Télécharger: 'Download', Reprendre: 'FileInput', Réinitialiser: 'KeyRound', Désactiver: 'UserX', Réactiver: 'UserCheck', Renommer: 'PenLine', Retirer: 'CircleMinus', Annuler: 'Undo2', Terminer: 'Flag', Changer: 'ArrowLeftRight', Se: 'LogOut', Rôles: 'ShieldCheck', Monter: 'ArrowUp', Descendre: 'ArrowDown', Réécrire: 'PenLine', Ouvrir: 'ArrowUpRight', Donner: 'UserCheck', Demander: 'UserPlus', Mon: 'Check', Copier: 'Copy', Gagné: 'Trophy', Réponse: 'Send', Perdu: 'CircleX', Marquer: 'CircleCheckBig', Repasser: 'Undo2', Vérifier: 'Check', Restaurer: 'ArchiveRestore' }
const verb = (l, s = 16) => (l.includes('<svg') ? '' : VERB[l.split(' ')[0].replace(',', '')] ? ico(VERB[l.split(' ')[0].replace(',', '')], s) : '')
B = (label, a, kind = '', extra = '') => `<button type="button" class="b ${kind}" data-a="${esc(a)}" ${extra}>${verb(label)}${label}</button>`
const hue = [['#dbe8ff', '#0b4296'], ['#d9f1e1', '#17613a'], ['#ffe9c7', '#7a4700'], ['#eadffc', '#55309a'], ['#fbdde4', '#8e1f3f'], ['#d5eff2', '#0f5561']]
const avatar = (n, s = 36) => { const [b, c] = hue[[...n].reduce((a, x) => a + x.charCodeAt(0), 0) % 6]; return `<span class="av" aria-hidden="true" style="width:${s}px;height:${s}px;background:${b};color:${c};font-size:${Math.round(s * 0.38)}px">${n.split(' ').map((x) => x[0]).join('').slice(0, 2)}</span>` }
/* ---------- side bar ---------- */
const NAVI = { accueil: 'House', parcours: 'Route', competences: 'Sparkles', formations: 'GraduationCap', profil: 'UserRound', consultants: 'Users', ao: 'Target', missions: 'CalendarRange', clients: 'Building2', partages: 'Send', moncv: 'FileUser', mespartages: 'Eye', equipe: 'Users', comptes: 'UserCog', referentiels: 'Library', journal: 'History', reglages: 'Settings2' }
const T0 = {
  commercial: () => [
    ...st.asks.map((d) => ({ id: d.id, i: 'UserPlus', t: `${d.n} demande un accès`, s: `${d.co}, « ${d.v} » de ${d.who}, ${d.d}`, a: [['Donner l’accès', `modal:accepter|${d.id}`, 'p'], ['Refuser', `modal:refuser|${d.id}`]] })),
    ...toFollow().map((e) => ({ id: `s-${e.id}`, i: 'BriefcaseBusiness', t: `${esc(person('camille').n)} a ajouté une mission en cours chez ${esc(e.co)}`, s: `${esc(e.job)}, depuis ${my(e.from)}. Elle est sur son CV, mais pas dans Missions.`, a: [['Créer la mission', `modal:missionDe|${e.id}`, 'p'], ['Ignorer', `skipMis:${e.id}`]] })),
    { id: 't1', i: 'CalendarClock', t: 'Un accès se ferme dans 12 jours', s: 'Banque Gamma, « Product Owner paiement » de Camille Exemple. Bruno Client ne l’a jamais ouvert.', a: [['Prolonger', 'modal:prolonger|s1', 'p'], ['Voir le partage', 'openVer:v2']] },
    { id: 't2', i: 'Target', t: 'Réponse attendue avant le 12/01/2027', s: 'Enseigne Delta, « Product Owner paiement ». Un profil proposé.', a: [['Ouvrir le rapprochement', 'go:aodetail|ao|ao1', 'p']] },
    { id: 't3', i: 'CalendarRange', t: 'La mission d’Inès Modèle finit le 15/01/2027', s: 'Enseigne Alpha, Prévision des ventes. Rien n’est prévu ensuite.', a: [['Proposer sur un appel d’offres', 'positionOne:ines', 'p'], ['Voir les missions', 'go:missions']] },
    ...(st.ver.gaps.length ? [{ id: 't4', i: 'FileDiff', t: 'Le CV de Camille Exemple a changé', s: `La version « ${esc(st.ver.label)} » a ${st.ver.gaps.length} écart${st.ver.gaps.length > 1 ? 's' : ''} avec son CV maître.`, a: [['Voir les écarts', 'gapsOf', 'p']] }] : []),
  ],
  consultant: () => [
    ...todoExp().map((e) => ({ id: e.id, i: 'BriefcaseBusiness', t: `Décrivez votre mission chez ${esc(e.co)}`, s: `${e.project ? `« ${e.project} », ` : ''}${period(e)}. Elle est déjà dans votre parcours, il manque ce que vous y avez fait.`, a: [['Compléter', `openExp:${e.id}`, 'p']] })),
    ...pairs().map(([e]) => ({ id: `r-${e.id}`, i: 'Merge', t: `Votre mission chez ${esc(e.co)} figure deux fois`, s: 'Une fois ajoutée par vous, une fois saisie par votre commercial.', a: [['Réunir', `modal:reunir|${e.id}`, 'p'], ['Garder les deux', `apart:${e.id}`]] })),
    ...(bare().length ? [{ id: 'c1', i: 'Sparkles', t: `${bare().join(', ')} : à ajouter à vos compétences ?`, s: 'Votre parcours en parle, mais les commerciaux ne vous trouvent pas en cherchant cette compétence.', a: [['Ajouter', 'go:competences', 'p']] }] : []),
    ...(!isStale(person('camille')) ? [] : [{ id: 'c2', i: 'CalendarCheck', t: `Votre CV date de ${person('camille').upd}`, s: 'Relisez-le, puis confirmez qu’il est à jour.', a: [['Relire mon CV', 'go:moncv', 'p'], ['Mon CV est à jour', 'confirmCv']] }]),
  ],
  manager: () => [
    { id: 'g1', i: 'UserX', t: 'Hugo Démo et Julien Essai sont sans mission', s: 'Aucune mission prévue pour l’instant.', a: [['Voir les missions', 'go:missions', 'p']] },
    { id: 'g2', i: 'CalendarRange', t: 'La mission d’Inès Modèle finit le 15/01/2027', s: 'Enseigne Alpha, Prévision des ventes. Rien n’est prévu ensuite.', a: [['Ouvrir la fiche', 'openPerson:ines', 'p']] },
    ...st.people.filter(isStale).map((p) => ({ id: `g-${p.id}`, i: 'FileClock', t: `Le CV de ${p.n} date de ${p.upd}`, s: `Il est complet à ${p.done} %. CViP n’envoie pas d’e-mail : voyez cela ensemble.`, a: [['Voir le CV', `modal:cvmaitre|${p.id}`, 'p']] })),
  ],
  rh: () => [
    ...st.skills.filter((s) => s.by).map((s) => ({ id: `n-${s.n}`, i: 'Sparkles', t: `« ${esc(s.n)} » : compétence créée par ${esc(s.by)}`, s: `${s.c ? `Classée dans ${esc(s.c)}` : 'Sans catégorie'}. Validez-la, ou fusionnez-la si elle existe sous un autre nom.`, a: [['Vérifier', `modal:refForm|Compétences|${s.n}`, 'p'], ['Fusionner', `modal:fusionner|Compétences|${s.n}`]] })),
    ...(st.skills.some((s) => s.n === 'Apache Kafka') ? [{ id: 'r1', i: 'Merge', t: '« Kafka » et « Apache Kafka » semblent identiques', s: '14 et 3 consultants. Les commerciaux ratent des profils en cherchant l’une ou l’autre.', a: [['Fusionner', 'modal:fusionner|Compétences|Apache Kafka', 'p']] }] : []),
    ...(st.skills.some((s) => s.on && !s.c && !s.by) ? [{ id: 'r2', i: 'Tags', t: `${st.skills.filter((s) => s.on && !s.c && !s.by).length} compétence sans catégorie`, s: 'Sur les CV, elle tombe dans « Autres compétences ».', a: [['Classer', 'sansCat', 'p']] }] : []),
    { id: 'r3', i: 'KeyRound', t: 'Hugo Démo n’a jamais ouvert son compte', s: 'Compte créé le 08/12/2026. Son mot de passe provisoire est peut-être perdu.', a: [['Réinitialiser le mot de passe', 'modal:confirmer|reinit:u2', 'p']] },
  ],
  admin: () => [{ id: 'a1', i: 'ShieldAlert', t: 'Le lien de Bruno Client a été bloqué 15 minutes', s: 'Cinq mots de passe faux, hier à 18:12. « Product Owner paiement », Banque Gamma.', a: [['Voir le partage', 'openVer:v2', 'p']] }, ...T0.rh(), ...T0.commercial().slice(0, 2)],
}
const tasks = () => (T0[st.role]?.() ?? []).filter((x) => !st.done.includes(x.id))
ACT.sansCat = () => { st.refTab = 'Compétences'; st.q.rs = 'none'; go('referentiels') }
ACT.openVer = (id) => { const v = st.versions.find((x) => x.id === id); st.sel.ver = id; st.sel.consultant = 'camille'; go(v.v) }
todo = () => tasks().length
ACT.positionOne = (id) => { st.cmp = [id]; openModal('positionner') }
ACT.gapsOf = () => { go('editeur'); openModal('ecarts') }
ACT.later = (id) => { st.done.push(id); draw(); toast('Mis de côté jusqu’à demain', () => { st.done = st.done.filter((x) => x !== id) }) }
const countOf = (v) => (v === 'accueil' ? todo() : 0)
const SHORT = { competences: 'Compét.', ao: 'Offres', clients: 'Clients', formations: 'Formations', mespartages: 'Partages' }
const navBtn = ([t, v], active, short) => `<button data-a="go:${v}"${t === active ? ' aria-current="page"' : ''} title="${t}">${ico(NAVI[v], 20)}<span class="tx">${short ? (SHORT[v] ?? t) : t}</span>${countOf(v) ? `<span class="n">${countOf(v)}<span class="vh"> à traiter</span></span>` : ''}</button>`
const MAKE = { commercial: [['Nouvelle version de CV', 'modal:nouvelleVersion|camille'], ['Nouveau client', 'modal:nouveauClient'], ['Nouveau projet', 'modal:nouveauProjet'], ['Importer un appel d’offres', 'modal:importerAO'], ['Affecter un consultant', 'modal:affecter']], rh: [['Nouveau compte', 'modal:compte'], ['Nouvelle compétence', 'modal:refForm|Compétences|']], consultant: [['Ajouter une expérience', 'addExp'], ['Ajouter une compétence', 'go:competences'], ['Ajouter une certification', 'modal:formation|+c']] }
MENUS.creer = () => (st.role === 'admin' ? [...MAKE.commercial, ...MAKE.rh] : MAKE[st.role])
MENUS.tout = () => ROLES[st.role].nav.map(([t, v]) => [t, `go:${v}`])
/** The application around a screen; `wide` screens use the whole width and fold the side bar. */
shell = (active, body, wide) => {
  const r = ROLES[st.role], slim = wide ? !st.wideOpen : st.slim, t = wide ? 'wideOpen' : 'slim'
  return `<div class="app ${slim ? 'slim' : ''}" data-k="app"><aside class="sb"><span class="brand"><img src="icon.png" alt=""><span class="tx">CViP</span></span>
<button class="sfind" data-a="modal:palette" title="Rechercher (Ctrl K)">${ico('search')}<span class="tx">Rechercher</span><kbd class="tx">Ctrl K</kbd></button>${MENUS.creer() ? `<button class="mk" data-a="menu:creer" title="Créer">${ico('plus')}<span class="tx">Créer</span></button>` : ''}
<nav aria-label="Principal">${r.nav.map((x) => (x[2] ? `<p class="tx">${x[2]}</p>` : '') + navBtn(x, active)).join('')}</nav>
${st.role === 'commercial' ? `<div class="rec tx"><p>Récents</p>${st.versions.slice(0, 2).map((v) => `<button data-a="openVer:${v.id}">${ico('FileText', 16)}<span>${esc(v.n)}</span></button>`).join('')}</div>` : ''}
<div class="ft"><button class="who" data-a="menu:compte" title="${r.who}">${avatar(r.who, 32)}<span class="tx">${r.who}<small>${r.l}</small></span></button><button class="fold" data-a="set:${t}|${!st[t]}" aria-label="${slim ? 'Déplier le menu' : 'Replier le menu'}" title="${slim ? 'Déplier le menu' : 'Replier le menu'}">${ico(slim ? 'PanelLeftOpen' : 'PanelLeftClose')}</button></div></aside>
<header class="mt"><span class="brand"><img src="icon.png" alt="">CViP</span><button data-a="modal:palette" aria-label="Rechercher">${ico('search', 22)}</button><button data-a="menu:compte" aria-label="${r.who.split(' ').map((x) => x[0]).join('')}, mon compte">${avatar(r.who, 32)}</button></header>
<div class="pane" id="pane">${wide ? body : `<main class="wrap">${body}</main>`}</div>
<nav class="bb" aria-label="Principal, téléphone">${r.nav.slice(0, r.nav.length > 4 ? 4 : 5).map((x) => navBtn(x, active, true)).join('')}${r.nav.length > 4 ? `<button data-a="menu:tout">${ico('Menu', 20)}<span class="tx">Tout</span></button>` : ''}</nav></div><p id="say" class="vh" aria-live="polite"></p>`
}
/* ---------- home, one per role ---------- */
const box = (t, rows, more = '', none = 'Rien pour l’instant.') => `<section class="card f"><div class="row sp" style="padding:14px 16px 8px"><h2>${t}</h2>${more}</div>${rows.join('') || `<p class="empty">${none}</p>`}</section>`
const line = (t, s, a, end = '') => `<button class="li row sp nw" style="display:flex" data-a="${a}"><span class="gr"><b>${t}</b><small>${s}</small></span>${end}</button>`
const ending = (n) => st.people.filter((p) => p.free).sort((a, b) => a.free.localeCompare(b.free)).slice(0, n)
const ASIDE = {
  commercial: () => box('Reprendre une version', st.versions.filter((v) => /Brouillon|Prête/.test(v.s)).map((v) => line(esc(v.n), `Camille Exemple, pour ${esc(v.client)}`, `openVer:${v.id}`, statusTag(v.s))), '', 'Aucune version en cours.') + box('Disponibles ou bientôt libres', [...st.people.filter((p) => !p.free), ...ending(2)].map((p) => line(p.n, p.job, `openPerson:${p.id}`, freeTag(p)))),
  consultant: () => `<section class="card col"><h2>Mon CV</h2><div><span class="lab">Complet à ${todoExp().length ? 78 : 92} %</span><span class="bar" style="display:block"><i style="width:${todoExp().length ? 78 : 92}%"></i></span></div>${B('Voir mon CV', 'go:moncv')}</section>` + box('Qui l’a reçu', st.shares.filter((s) => s.on && s.who === 'Camille Exemple').map((s) => line(esc(s.client), `« ${esc(s.v)} », jusqu’au ${dfr(s.end)}`, 'go:mespartages')), '', 'Personne en ce moment.'),
  manager: () => box('Prochaines fins de mission', ending(4).map((p) => line(p.n, p.job, `openPerson:${p.id}`, freeTag(p)))) + box('CV les moins complets', [...st.people].sort((a, b) => a.done - b.done).slice(0, 3).map((p) => line(p.n, `Mis à jour il y a ${p.upd}`, `openPerson:${p.id}`, `<b style="display:inline">${p.done} %</b>`))),
  rh: () => box('Comptes', st.accounts.filter(canAcc).slice(0, 3).map((a) => line(esc(a.n), a.rs.join(', '), `modal:compte|${a.id}`, a.on ? tag('Actif', 'green') : tag('Désactivé'))), B('Voir tous', 'go:comptes', 'q')) + box('Référentiels', Object.entries(REFS).filter(([, r]) => r.m).map(([t, r]) => line(t, `${st[r.k].length} éléments`, `openRef:${t}`))),
  admin: () => box('Derniers évènements', st.log.slice(0, 4).map(([d, a, t, o, k]) => line(esc(a), `${d}, ${esc(o)}`, 'go:journal', tag(t, k))), B('Voir le journal', 'go:journal', 'q')) + ASIDE.commercial(),
}
ACT.openRef = (t) => { st.refTab = t; st.q.rs = st.q.rf = ''; st.picked = []; go('referentiels') }
const FIRST = { commercial: ['Créer une version', 'modal:nouvelleVersion|camille'], rh: ['Nouveau compte', 'modal:compte'], admin: ['Nouveau compte', 'modal:compte'] }
VIEW.accueil = () => { const l = tasks(), f = FIRST[st.role]; return shell('Accueil', `${H(`Bonjour ${ROLES[st.role].who.split(' ')[0]}`, `Mardi 22 décembre 2026. ${l.length ? `${l.length} chose${l.length > 1 ? 's' : ''} à traiter` : 'Tout est à jour'}.`, f ? B(f[0], f[1], 'p') : '')}<div class="side"><section class="col"><h2>À traiter</h2>${l.length ? `<ul class="card f">${l.map((x) => `<li class="task" data-k="${x.id}" data-flip><span class="ti">${ico(x.i, 20)}</span><div class="gr"><b>${x.t}</b><p>${x.s}</p></div><div class="row">${x.a.map(([t, a, k], i) => B(t, a, i || !k ? '' : 's')).join('')}${I('Clock', 'Me le rappeler demain', `later:${x.id}`)}</div></li>`).join('')}</ul>` : `<div class="card empty">${ico('CircleCheckBig', 34)}<p><b>Tout est traité.</b></p><p>Ce qui attend une décision de votre part arrivera ici.</p></div>`}</section><div class="col" style="gap:18px">${ASIDE[st.role]()}</div></div>`) }
/* ---------- universal search ---------- */
const palette = () => {
  const q = st.pal, r = st.role, c = canWrite(), out = []
  const add = (g, l) => l.filter((x) => has(q, x[0], x[1])).slice(0, q ? 5 : 3).forEach((x) => out.push([g, ...x]))
  add('Aller à', ROLES[r].nav.map(([t, v]) => [t, '', NAVI[v], `go:${v}`]))
  if (r !== 'consultant') add('Consultants', st.people.map((p) => [p.n, `${p.job}, ${p.skills.join(', ')}`, 'User', `openPerson:${p.id}`]))
  if (c) { add('Versions', st.versions.map((v) => [v.n, `Camille Exemple, ${v.client}`, 'FileText', `openVer:${v.id}`])); add('Clients et projets', [...st.clients.filter((x) => !x.off).map((x) => [x.n, x.sect, 'Building2', `go:clients|client|${x.id}`]), ...st.projects.map((x) => [x.n, client(x.c).n, 'FolderKanban', `openProject:${x.id}`])]); add('Appels d’offres', st.aos.map((a) => [a.n, a.c, 'Target', `go:aodetail|ao|${a.id}`])) }
  add('Actions', [...(MENUS.creer() ?? []), ['Changer le mot de passe', 'modal:motdepasse']].map(([t, a]) => [t, '', 'Zap', a]))
  return out
}
ACT.palRun = (i) => { const a = palette()[+i]?.[4]; if (!a) return; st.modal = null; draw(); const k = a.indexOf(':'); ACT[a.slice(0, k)](a.slice(k + 1)) }
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && ROLES[st.role].nav.length) { e.preventDefault(); return st.modal === 'palette' ? closeModal() : openModal('palette') }
  if (st.modal === 'palette') { const n = palette().length; if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); st.palI = (st.palI + (e.key === 'ArrowDown' ? 1 : n - 1)) % Math.max(1, n); draw(); $('.pi.on')?.scrollIntoView({ block: 'nearest' }) } else if (e.key === 'Enter') { e.preventDefault(); ACT.palRun(st.palI) } return }
  if (st.view === 'consultants' && st.peek && !st.modal && !st.menu && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); ACT.peekBy(e.key === 'ArrowDown' ? 1 : -1) } else if (e.key === 'Escape') ACT.peek('') }
})
/* ---------- consultants with quick view ---------- */
const pList = () => st.people.filter((p) => (!st.q.old || isStale(p)) && has(st.q.c, p.n, p.job, ...p.skills) && (!st.q.city || p.city === st.q.city) && (!st.q.free || (st.q.free === 'now' ? !p.free : !p.free || p.free < '2027-02-20')))
ACT.peek = (id) => { st.peek = st.peek === id ? '' : id; draw() }
ACT.peekBy = (n) => { const l = pList(), i = l.findIndex((p) => p.id === st.peek); st.peek = l[(i + +n + l.length) % l.length].id; draw(); $('.prow[aria-current]')?.scrollIntoView({ block: 'nearest' }) }
ACT.by = (n) => { const l = pList(), i = l.findIndex((p) => p.id === st.sel.consultant); st.sel.consultant = l[(i + +n + l.length) % l.length].id; draw() }
const peek = (p) => `<aside class="card col peek" aria-label="Aperçu, ${p.n}"><div class="row sp"><div class="row">${I('ChevronUp', 'Consultant précédent', 'peekBy:-1')}${I('ChevronDown', 'Consultant suivant', 'peekBy:1')}</div>${I('x', 'Fermer l’aperçu', `peek:${p.id}`)}</div><div class="row nw">${avatar(p.n, 56)}<div><h2>${p.n}</h2><p>${p.job}</p></div></div><p class="row">${ico('MapPin', 16)}${p.city} ${freeTag(p)}</p><p class="row">${ico('Award', 16)}${p.years} ans d’expérience</p><div class="row" style="gap:6px">${p.skills.map((s) => tag(s, st.q.c && has(st.q.c, s) ? 'blue' : '')).join('')}</div><p><span class="lab">CV complet à ${p.done} %, mis à jour il y a ${p.upd}</span>${isStale(p) ? tag('À mettre à jour', 'amber') : ''}<span class="bar" style="display:block"><i style="width:${p.done}%"></i></span></p>${p.id === 'camille' ? `<div><span class="lab">Dernières versions</span>${st.versions.slice(0, 2).map((v) => `<button class="lk" style="display:block;padding:4px 0" data-a="openVer:${v.id}">${esc(v.n)}</button>`).join('')}</div>` : ''}<div class="col" style="gap:8px">${canWrite() ? B('Créer une version', `modal:nouvelleVersion|${p.id}`, 'p') : ''}${B('Ouvrir la fiche', `openPerson:${p.id}`)}${B('Voir le CV maître', `modal:cvmaitre|${p.id}`)}</div><p class="hint">Flèches haut et bas pour passer d’un consultant à l’autre.</p></aside>`
VIEW.consultants = () => {
  const l = pList(), w = canWrite(), p = st.peek && person(st.peek)
  return shell('Consultants', `${H('Consultants', `${l.length} sur ${st.people.length}`)}<div class="row">${find('q.c', 'Nom, métier ou compétence')}<div style="width:215px">${F('<span class="vh">Disponibilité</span>', 'q.free', { opts: [['', 'Toute disponibilité'], ['now', 'Disponible maintenant'], ['soon', 'Libre avant fin février']] })}</div><div style="width:175px">${F('<span class="vh">Ville</span>', 'q.city', { opts: [['', 'Toutes les villes'], 'Lille', 'Nantes', 'Paris'] })}</div>${K('CV à mettre à jour seulement', 'q.old')}</div>
<div class="${p ? 'side' : ''}"><ul class="card f">${l.map((x) => `<li class="prow"${x.id === st.peek ? ' aria-current="true"' : ''}>${w ? `<input class="cb" type="checkbox" aria-label="Choisir ${x.n}" data-a="pick:${x.id}"${st.cmp.includes(x.id) ? ' checked' : ''}>` : ''}<button class="pbtn" data-a="peek:${x.id}" aria-expanded="${x.id === st.peek}">${avatar(x.n, 40)}<span class="pn"><b>${x.n}</b><small>${x.job}, ${x.city}</small></span><span class="ps">${x.skills.slice(0, p ? 2 : 4).map((s) => tag(s, st.q.c && has(st.q.c, s) ? 'blue' : '')).join(' ')}</span>${isStale(x) ? tag('CV à mettre à jour', 'amber') : ''}${freeTag(x)}</button></li>`).join('') || '<li class="empty">Aucun consultant ne correspond. Élargissez la recherche.</li>'}</ul>${p ? peek(p) : ''}</div>
${st.cmp.length && w ? `<div class="float"><b>${st.cmp.length} sélectionné${st.cmp.length > 1 ? 's' : ''}</b>${B('Comparer', 'go:comparer', '', st.cmp.length < 2 ? 'disabled title="Choisissez au moins deux consultants"' : '')}${B('Proposer sur un appel d’offres', 'modal:positionner')}${I('x', 'Tout désélectionner', 'clearPick')}</div>` : ''}`)
}
