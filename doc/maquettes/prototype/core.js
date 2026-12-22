/** Prototype engine: state, rendering, pointer and keyboard drag and drop, dialogs, undo. */
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)]
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** Screens, dialogs, actions and drop rules, filled by the other files. */
const VIEW = {}, MODAL = {}, ACT = {}, DROP = {}
let st = {}
const get = (p) => p.split('.').reduce((o, k) => o?.[k], st)
const set = (p, v) => { const k = p.split('.'), l = k.pop(); k.reduce((o, x) => o[x], st)[l] = v }
/* ---------- rendering ---------- */
const key = (n) => n.dataset?.k
/** Makes the live node `a` look like the new node `b`, keeping focus, scroll and typed text. */
function morph(a, b) {
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name)
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  const busy = a === document.activeElement
  if (a.tagName === 'INPUT') { if (/checkbox|radio/.test(a.type)) a.checked = b.checked; else if (!busy) a.value = b.value; return }
  if (a.tagName === 'TEXTAREA') { if (!busy) a.value = b.value; return }
  if (a.isContentEditable && busy) return
  const keyed = new Map([...a.childNodes].filter(key).map((c) => [key(c), c]))
  let cur = a.firstChild
  for (const n of [...b.childNodes]) {
    const m = key(n) ? keyed.get(key(n)) : cur && !key(cur) && cur.nodeName === n.nodeName ? cur : null
    if (!m) { a.insertBefore(n, cur); continue }
    if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur)
    morph(m, n)
  }
  while (cur) { const x = cur; cur = cur.nextSibling; x.remove() }
  if (a.tagName === 'SELECT') a.value = b.value
}
const paint = (el, html, after) => { const t = el.cloneNode(false); t.innerHTML = html; after?.(t); morph(el, t) }
/** The current screen, or a visible message when it fails: a dead button must never be silent. */
const screen = () => { try { return (VIEW[st.view] ?? VIEW.plan)() } catch (e) { console.error(e); return '<main class="wrap"><div class="card empty"><p><b>Cet écran n’a pas pu s’ouvrir.</b></p><p>Relancez le prototype : vos essais seront effacés.</p><p style="margin-top:10px"><button class="b p" data-a="reset">Recommencer</button></p></div></main>' } }
/** Turns every name of a consultant, client, project or version into a link, for the roles that can open it. */
function linkNames(root) {
  const trade = canWrite(); if (!trade && !/^(manager|rh)$/.test(st.role)) return
  const to = new Map(); if (trade) { st.versions.forEach((v) => to.set(esc(v.n), [v.n, `openVer:${v.id}`])); st.projects.forEach((p) => to.set(esc(p.n), [p.n, `openProject:${p.id}`])); st.clients.forEach((c) => (st.view === 'clients' && st.sel.client === c.id) || to.set(esc(c.n), [c.n, `go:clients|client|${c.id}`])) }
  st.people.forEach((p) => (st.view === 'consultant' && st.sel.consultant === p.id) || to.set(esc(p.n), [p.n, `openPerson:${p.id}`]))
  const by = new Map([...to.values()]), names = [...by.keys()].filter(Boolean).sort((a, b) => b.length - a.length); if (!names.length) return
  const re = new RegExp(`(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`), w = document.createTreeWalker(root, 4), l = []; let n
  while ((n = w.nextNode())) if (re.test(n.data) && !n.parentElement.closest('button,a,[data-a],label,select,textarea,h1,nav,.cv-sheet')) l.push(n)
  for (const x of l) x.replaceWith(...x.data.split(re).filter(Boolean).map((s) => { if (!by.has(s)) return s; const b = document.createElement('button'); b.type = 'button'; b.className = 'nl'; b.dataset.a = by.get(s); b.textContent = s; return b }))
}
const calm = matchMedia('(prefers-reduced-motion:reduce)')
/** Redraws everything, and slides the items that changed place. */
function draw() {
  const was = new Map($$('#root [data-flip]').map((e) => [e.dataset.k, e.getBoundingClientRect()])), act = document.activeElement
  paint($('#bar'), protoBar()); $('#frame').classList.toggle('phone', st.phone)
  paint($('#root'), screen(), linkNames); paint($('#layer'), st.modal ? `<div class="ov" data-k="ov">${MODAL[st.modal].draw()}</div>` : st.menu ? menuHtml() : '')
  $('#root').inert = !!st.modal
  if (act?.isConnected && act !== document.activeElement && !act.closest('[inert]')) act.focus({ preventScroll: true })
  if (!calm.matches) for (const e of $$('#root [data-flip]')) { const o = was.get(e.dataset.k), n = e.getBoundingClientRect(); if (o && o.width && (Math.abs(o.top - n.top) > 2 || Math.abs(o.left - n.left) > 2) && Math.abs(o.top - n.top) < 900) e.animate([{ transform: `translate(${o.left - n.left}px,${o.top - n.top}px)` }, { transform: 'none' }], { duration: 190, easing: 'ease-out' }) }
  pages()
}
/** Marks where the pages of the sheet end, from its height. */
function pages() {
  $$('.pb').forEach((e) => e.remove())
  const cv = $('#root .cv-sheet'); if (!cv) return
  const h = cv.offsetWidth * 1.414, n = Math.max(1, Math.ceil((cv.scrollHeight - 30) / h))
  if (cv.offsetWidth > 500) for (let i = 1; i < n; i++) cv.insertAdjacentHTML('beforeend', `<div class="pb" style="top:${h * i}px"><span>Page ${i + 1}</span></div>`)
  $$('[data-pages]').forEach((e) => { e.textContent = cv.offsetWidth > 500 ? `Environ ${n} page${n > 1 ? 's' : ''}` : '' })
}
/* ---------- messages, dialogs, menus ---------- */
function toast(text, undoFn) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${esc(text)}</span>`
  if (undoFn) { const b = document.createElement('button'); b.textContent = 'Annuler'; b.onclick = () => { undoFn(); t.remove(); draw() }; t.append(b) }
  $('#toasts').replaceChildren(t); setTimeout(() => t.remove(), 6500)
}
let opener = null
/** Opens a dialog with its form values. */
function openModal(name, arg) { if (!st.modal && !document.activeElement.closest('.menu')) opener = document.activeElement; st.menu = null; st.arg = arg; st.f = MODAL[name].init?.(arg) ?? {}; st.modal = name; draw(); (($('#layer [data-first]') ?? $('#layer .in') ?? $('#layer button')))?.focus() }
function closeModal() { st.modal = null; draw(); if (opener?.isConnected) opener.focus() }
ACT.modal = (a) => { const [n, ...r] = a.split('|'); openModal(n, r.join('|')) }
ACT.close = closeModal
ACT.menu = (a, el) => { const r = el.getBoundingClientRect(), f = $('#frame').getBoundingClientRect(); opener = el; st.menu = { items: MENUS[a.split('|')[0]](a.split('|').slice(1).join('|')), top: Math.min(r.bottom - f.top + 4, f.height - 260), left: Math.max(8, Math.min(r.left - f.left, f.width - 240)) }; draw(); $('.menu button')?.focus() }
const MENUS = {}
const menuHtml = () => `<div style="position:absolute;inset:0" data-a="closeMenu"></div><div class="menu" role="menu" style="top:${st.menu.top}px;left:${st.menu.left}px">${st.menu.items.map(([l, a, d]) => `<button role="menuitem" class="${d ? 'd' : ''}" data-a="${esc(a)}" data-close>${verb(l)}${l}</button>`).join('')}</div>`
ACT.closeMenu = () => { st.menu = null; draw(); opener?.isConnected && opener.focus() }
/** Goes to a screen, after asking when typing would be lost. */
function go(view, force) {
  if (!force && ((st.view === 'editeur' && dirty('ver')) || (ME.test(st.view) && dirty('me'))) && view !== st.view) return openModal('quitter', view)
  st.view = view; st.modal = st.menu = null; history.replaceState(null, '', `#${view}`); draw(); for (const e of [$('#root'), $('#pane')]) if (e) e.scrollTop = 0; $('#root').focus({ preventScroll: true })
}
ACT.go = (v) => { const [view, k, id] = v.split('|'); if (k) st.sel[k] = id; go(view) }
ACT.set = (a) => { const i = a.indexOf('|'), v = a.slice(i + 1); set(a.slice(0, i), v === 'true' ? true : v === 'false' ? false : v); draw() }
ACT.toast = (t) => { st.menu = null; draw(); toast(t) }
/* ---------- undo and saved state of the two CV editors ---------- */
const hist = { ver: { past: [], next: [] }, me: { past: [], next: [] } }; let lastTyped = ['', 0]
const docKey = () => (ME.test(st.view) ? 'me' : 'ver')
const dirty = (k) => JSON.stringify(st[k]) !== st.saved[k]
/** Changes the open CV and keeps the previous state for « Annuler ». */
function edit(fn, tag = '') {
  const k = docKey(), same = tag && lastTyped[0] === tag && Date.now() - lastTyped[1] < 1200
  if (!same) { hist[k].past.push(JSON.stringify(st[k])); hist[k].next = [] }
  lastTyped = [tag, Date.now()]; fn(st[k]); draw()
}
const step = (from, to) => { const k = docKey(), h = hist[k]; if (!h[from].length) return; h[to].push(JSON.stringify(st[k])); st[k] = JSON.parse(h[from].pop()); lastTyped = ['', 0]; document.activeElement?.isContentEditable && document.activeElement.blur(); draw() }
ACT.undo = () => step('past', 'next'); ACT.redo = () => step('next', 'past')
ACT.save = () => { const k = docKey(); st.saved[k] = JSON.stringify(st[k]); draw(); toast(k === 'me' ? 'CV enregistré' : 'Version enregistrée') }
/* ---------- events ---------- */
let dragged = false
const run = (el, e) => { const s = el.dataset.a, i = s.indexOf(':'); ACT[i < 0 ? s : s.slice(0, i)](i < 0 ? '' : s.slice(i + 1), el, e) }
document.addEventListener('click', (e) => {
  if (dragged) { dragged = false; e.preventDefault(); return }
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return
  if (el.tagName !== 'INPUT') e.preventDefault()
  if (el.dataset.close !== undefined) st.menu = null
  run(el, e)
})
const typed = (e) => {
  const el = e.target, p = el.dataset?.m; if (!p) return
  const v = el.type === 'checkbox' ? el.checked : el.isContentEditable ? el.innerText.replace(/\n+$/, '') : el.value
  if (/^(ver|me)\./.test(p)) edit(() => set(p, v), el.type === 'checkbox' ? '' : p); else { set(p, v); draw() }
}
document.addEventListener('input', typed)
document.addEventListener('submit', (e) => { e.preventDefault(); const a = e.target.dataset.submit; if (a) ACT[a]() })
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (drag) return endDrag(false); if (st.modal) return closeModal(); if (st.menu) return ACT.closeMenu() }
  if ((e.ctrlKey || e.metaKey) && !st.modal && (st.view === 'editeur' || ME.test(st.view))) { const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? ACT.redo() : ACT.undo() } else if (k === 'y') { e.preventDefault(); ACT.redo() } else if (k === 's') { e.preventDefault(); ACT.save() } }
  if (/^(Enter| )$/.test(e.key) && e.target.matches('[data-a]:not(button,input,a)')) { e.preventDefault(); e.target.click() }
  if (st.menu && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const l = $$('.menu button'), i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); return }
  const h = e.target.closest?.('[data-grip],[data-whole]')
  if (h && /^Arrow/.test(e.key)) { e.preventDefault(); shift(h.closest('[data-item]'), /Up|Left/.test(e.key) ? -1 : 1) }
  if (st.modal && e.key === 'Tab') { const l = $$('#layer button:not(:disabled),#layer input,#layer select,#layer textarea,#layer a'), a = document.activeElement; if (e.shiftKey ? a === l[0] : a === l.at(-1)) { e.preventDefault(); (e.shiftKey ? l.at(-1) : l[0]).focus() } }
})
/* ---------- drag and drop ---------- */
const items = (list) => [...list.children].filter((c) => c.dataset.item)
/** Moves an item one place, for the keyboard and the handle menu. */
function shift(it, by) {
  const list = it.parentElement, l = items(list), i = l.indexOf(it), j = by === 'first' ? 0 : by === 'last' ? l.length - 1 : i + by
  if (j < 0 || j >= l.length || i === j) return
  DROP[list.dataset.group.split(':')[0]](it.dataset.item, list.dataset.list, (j > i ? l[j + 1] : l[j])?.dataset.item ?? null, list.dataset.group)
  $('#say').textContent = `Déplacé en position ${j + 1} sur ${l.length}`
}
ACT.grip = (a, el) => { const it = el.closest('[data-item]'), id = `${it.parentElement.dataset.list}|${it.parentElement.dataset.group}|${it.dataset.item}`; ACT.menu(`grip|${id}`, el) }
MENUS.grip = (id) => [['Monter', `shift:-1|${id}`], ['Descendre', `shift:1|${id}`], ['Mettre en premier', `shift:first|${id}`], ['Mettre en dernier', `shift:last|${id}`]]
ACT.shift = (a) => { const [by, list, group, id] = a.split('|'); draw(); const l = $$('#root [data-list]').find((x) => x.dataset.list === list && x.dataset.group === group), it = l && items(l).find((x) => x.dataset.item === id); if (it) { shift(it, /\d/.test(by) ? +by : by); opener?.isConnected && opener.focus() } }
let drag = null
document.addEventListener('pointerdown', (e) => {
  dragged = false
  if (e.button || e.target.closest('[contenteditable]')) return
  const h = e.target.closest(`[data-grip],[data-whole]${e.pointerType === 'mouse' ? ',[data-soft]' : ''}`), it = h?.closest('[data-item]'); if (!it) return
  drag = { it, x: e.clientX, y: e.clientY, group: it.parentElement.dataset.group, on: false }
})
document.addEventListener('pointermove', (e) => {
  if (!drag) return
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return
    const r = drag.it.getBoundingClientRect(); drag.on = true; st.menu = null
    const g = drag.it.cloneNode(true); g.classList.add('ghost'); g.removeAttribute('data-k'); g.style.cssText += `;width:${r.width}px;max-height:170px;overflow:hidden;left:0;top:0`; document.body.append(g)
    Object.assign(drag, { g, dx: Math.min(drag.x - r.left, r.width), dy: Math.min(drag.y - r.top, 150) }); drag.it.classList.add('dragging')
    $$('#root [data-list]').filter((l) => l.dataset.group === drag.group).forEach((l) => l.classList.add('zone'))
  }
  const last = drag.last ?? e.clientY; drag.last = e.clientY
  e.preventDefault(); getSelection()?.removeAllRanges(); drag.g.style.translate = `${e.clientX - drag.dx}px ${e.clientY - drag.dy}px`; aim(e.clientX, e.clientY)
  for (const s of new Set([drag.over?.closest('.work>*'), $('#pane'), $('#root')])) if (s && s.scrollHeight > s.clientHeight) { const r = s.getBoundingClientRect(); if (e.clientY < r.top + 50 && e.clientY <= last) s.scrollTop -= 14; else if (e.clientY > r.bottom - 50 && e.clientY >= last) s.scrollTop += 14 }
}, { passive: false })
/** Finds the list and the place under the pointer, and shows it. */
function aim(x, y) {
  const far = (l) => { const r = l.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) }
  const l = $$('#root [data-list]').filter((q) => q.dataset.group === drag.group && q.offsetParent).sort((a, b) => far(a) - far(b))[0], bar = $('#drop')
  if (!l || far(l) > 70) { drag.over = null; bar.hidden = true; return }
  const li = items(l), flow = l.dataset.flow === 'x'
  const next = li.find((c) => { const r = c.getBoundingClientRect(); if (l.dataset.flow === 'c') return x < r.left || (x <= r.right && y < r.top + r.height / 2); return flow ? y < r.top || (y < r.bottom && x < r.left + r.width / 2) : y < r.top + r.height / 2 })
  drag.over = l; drag.before = next?.dataset.item ?? null
  const ref = next ?? li.at(-1), r = (ref ?? l).getBoundingClientRect(); bar.hidden = false
  Object.assign(bar.style, flow ? { left: `${next ? r.left - 5 : ref ? r.right + 2 : r.left + 4}px`, top: `${r.top}px`, width: '4px', height: `${Math.min(r.height, 34)}px` } : { left: `${r.left}px`, top: `${next ? r.top - 6 : ref ? r.bottom + 3 : r.top + 4}px`, width: `${r.width}px`, height: '4px' })
}
function endDrag(ok) {
  const d = drag; drag = null; if (!d?.on) return
  d.g.remove(); d.it.classList.remove('dragging'); $('#drop').hidden = true; $$('.zone').forEach((z) => z.classList.remove('zone')); dragged = true; setTimeout(() => { dragged = false }, 60)
  if (ok && d.over && d.before !== d.it.dataset.item) DROP[d.group.split(':')[0]](d.it.dataset.item, d.over.dataset.list, d.before, d.group); else draw()
}
document.addEventListener('pointerup', () => endDrag(true)); document.addEventListener('pointercancel', () => endDrag(false))
/** Takes an item out of an array and puts it back before another one. */
const place = (arr, id, before, k = 'id') => { const i = arr.findIndex((x) => x[k] === id), [x] = arr.splice(i, 1), j = before === null || before === id ? -1 : arr.findIndex((y) => y[k] === before); if (before === id) arr.splice(i, 0, x); else if (j < 0) arr.push(x); else arr.splice(j, 0, x); return x }
/* ---------- small building blocks ---------- */
const P = { chev: 'M4 6l4 4 4-4', more: 'M3 8h.01M8 8h.01M13 8h.01', search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM11 11l3 3', x: 'M4 4l8 8M12 4l-8 8', plus: 'M8 3v10M3 8h10', undo: 'M6 3 3 6l3 3M3 6h6a4 4 0 0 1 0 8H7', redo: 'm10 3 3 3-3 3M13 6H7a4 4 0 0 0 0 8h2', eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4', pen: 'M3 13l.6-3L11 2.6 13.4 5 6 12.4 3 13Z', grip: 'M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01' }
let ico = (n, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${/more|grip/.test(n) ? 2.4 : 1.7}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`
let B = (label, a, kind = '', extra = '') => `<button type="button" class="b ${kind}" data-a="${esc(a)}" ${extra}>${label}</button>`
const I = (name, label, a, extra = '') => `<button type="button" class="i" data-a="${esc(a)}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${ico(name)}</button>`
const grip = (label) => `<button type="button" class="grip" data-grip data-a="grip" aria-label="Déplacer ${esc(label)}" title="Glissez pour déplacer, ou cliquez">${ico('grip')}</button>`
const tag = (t, k = '') => `<span class="tag ${k}">${t}</span>`
const fid = (p) => `x-${p.replace(/\W/g, '-')}`
/** A labelled field bound to a path of the state. */
const F = (label, p, o = {}) => { const v = get(p), id = fid(p); return `<div class="f"><label for="${id}">${label}</label>${o.opts ? `<select class="in" id="${id}" data-m="${p}">${o.opts.map((x) => { const [k, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>` }).join('')}</select>` : o.area ? `<textarea class="in" id="${id}" data-m="${p}" rows="${o.area}">${esc(v)}</textarea>` : `<input class="in" id="${id}" data-m="${p}" type="${o.type ?? 'text'}" value="${esc(v)}" placeholder="${esc(o.ph ?? '')}" autocomplete="off">`}${o.hint ? `<p class="hint">${o.hint}</p>` : ''}</div>` }
const K = (label, p) => `<label class="ck"><input type="checkbox" data-m="${p}"${get(p) ? ' checked' : ''}>${label}</label>`
const seg = (label, p, opts, s = '') => `<div class="seg ${s}" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" data-a="${/^(ver|me)\./.test(p) ? 'vset' : 'set'}:${p}|${v}" aria-pressed="${String(get(p)) === String(v)}">${t}</button>`).join('')}</div>`
ACT.vset = (a) => { const [p, v] = a.split('|'); edit(() => set(p, v === 'true' ? true : v === 'false' ? false : v)) }
const find = (p, ph) => `<div style="flex:1 1 240px;max-width:380px"><label class="vh" for="${fid(p)}">${ph}</label><input class="in" type="search" id="${fid(p)}" data-m="${p}" value="${esc(get(p))}" placeholder="${ph}"></div>`
const T = (label, cols, rows, none = 'Aucun résultat. Élargissez la recherche.') => rows.length ? `<div class="tw" tabindex="0" role="region" aria-label="${label}"><table aria-label="${label}"><thead><tr>${cols.map((c) => `<th scope="col">${c || '<span class="vh">Actions</span>'}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="card empty">${none}</div>`
const H = (t, sub, acts = '', crumb = '') => `<div class="head"><div>${crumb}<h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${acts}</div></div>`
const crumb = (...l) => `<nav class="crumb" aria-label="Fil d’Ariane">${l.map(([t, a]) => (a ? `<button class="lk" data-a="go:${a}">${t}</button><span>/</span>` : `<span>${t}</span>`)).join('')}</nav>`
const has = (q, ...t) => !q || t.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim())
/** The application around a screen: menu, then content. */
let shell = (active, body, wide) => { const r = ROLES[st.role]; return `<header class="top"><span class="brand"><img src="icon.png" alt="">CViP</span><nav aria-label="Principal">${r.nav.map(([t, v]) => `<button data-a="go:${v}"${t === active ? ' aria-current="page"' : ''}>${t}${v === 'partages' && todo() ? `<span class="n">${todo()}</span>` : ''}</button>`).join('')}</nav><button class="who" data-a="menu:compte">${r.who} ${ico('chev', 14)}</button></header>${wide ? body : `<main class="wrap">${body}</main>`}<p id="say" class="vh" aria-live="polite"></p>` }
MENUS.compte = () => [['Changer le mot de passe', 'modal:motdepasse'], ['Se déconnecter', 'go:connexion']]
function start() {
  const boot = (d) => { st = initial(); if (d?.rev === st.rev) st = d; else if (ROLES[d?.role]) { st.role = d.role; st.view = VIEW[d.view] ? d.view : ROLES[d.role].home; st.phone = !!d.phone } const h = location.hash.slice(1); if (VIEW[h]) st.view = h; draw() }
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (VIEW[h] && h !== st.view) go(h) }); addEventListener('resize', pages); document.fonts?.ready.then(pages)
  window.claude?.hot?.snapshot?.(() => ({ ...st, f: {}, modal: null }))
  window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data)
}
