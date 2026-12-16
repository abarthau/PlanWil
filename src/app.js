(function () {
'use strict';
const E = window.Engine, S = window.Store, { html, render, useState, useEffect, useLayoutEffect, useRef, Component } = window.htmPreact;
const PAL = ['#0b8076', '#2c68d6', '#e0930f', '#7a55cc', '#a83f8f', '#5a9420', '#8a5f3f', '#2f93bd'], NAMES = ['Sarcelle', 'Bleu', 'Ambre', 'Violet', 'Prune', 'Vert', 'Brun', 'Azur'];
const TXT = ['#fff', '#fff', '#2b1c00', '#fff', '#fff', '#fff', '#fff', '#fff'];
const col = p => PAL[((p.color % 8) + 8) % 8], txt = p => TXT[((p.color % 8) + 8) % 8];
const mix = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k + 255 * (1 - k)).toString(16).padStart(2, '0')).join('');
const MS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], ML = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'], DL = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'], D1 = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const fmt = (d, o) => { const p = E.parts(d); return (o === 'l' ? DL[E.dow(d)] + ' ' : '') + (p.d === 1 ? '1er' : p.d) + ' ' + MS[p.m] + (o === 's' ? '' : ' ' + p.y); };
const num = d => { const p = E.parts(d); return String(p.d).padStart(2, '0') + '/' + String(p.m + 1).padStart(2, '0') + '/' + p.y; };
const pl = (n, w) => n + ' ' + w + (n > 1 ? 's' : ''), wd = n => n + (n > 1 ? ' jours ouvrés' : ' jour ouvré');
const RH = 34, SC = 44;
const meas = (() => { let c; const m = new Map(); return s => { let w = m.get(s); if (w == null) { c = c || Object.assign(document.createElement('canvas').getContext('2d'), {}); c.font = '12px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif'; m.set(s, w = c.measureText(s).width); } return w; }; })();

/* ---------- état ---------- */
let rep = new S.Replica('demo'), share = null, me = '';
const ui = { screen: 'boot', view: 'moyen', sel: null, px: 14, collapsed: new Set(), multi: new Set(), full: true, chain: true, menu: null, dlg: null, toast: null, tip: null, preview: null, drag: null, status: 'demo', r0: null };
let root; const paint = () => root && root.setState({});
const D = () => ui.preview || rep.doc;
const getP = (d, id) => d.projects.find(p => p.id === id);
const find = (d, id) => { for (const p of d.projects) for (const t of p.tasks) if (t.id === id) return { p, t }; return null; };
let tt; const toast = m => { ui.toast = m; clearTimeout(tt); tt = setTimeout(() => { ui.toast = null; paint(); }, 4200); paint(); };
function act(fn, tag) { const ok = rep.commit(fn, tag); if (ok && share) share.touched(); cleanSel(); paint(); return ok; }
function cleanSel() { if (ui.sel && !find(rep.doc, ui.sel.id)) ui.sel = null; if (ui.view !== 'moyen' && ui.view !== 'all' && !getP(rep.doc, ui.view)) ui.view = 'all'; }
function hist(k) { const r = rep[k](); if (r && share) share.touched(); if (r === 'other') toast('Un collègue a modifié cet élément depuis : sa version est conservée.'); cleanSel(); paint(); }
const onTask = (id, f, tag) => act(d => { const x = find(d, id); if (!x) return false; return f(x.t, x.p, d); }, tag);
const select = (id, link) => { ui.sel = id ? { id, link } : null; ui.multi.clear(); paint(); };
/* Sélection multiple : les activités choisies, dans l'ordre du planning (vide s'il n'y en a pas plusieurs) */
function multi() { if (!ui.sel || ui.view === 'moyen' || ui.multi.size < 2 || !ui.multi.has(ui.sel.id)) return []; const l = D().projects.flatMap(p => p.tasks).filter(t => ui.multi.has(t.id)).map(t => t.id); return l.length > 1 ? l : []; }
function selectMore(id, range) {
  if (document.activeElement) document.activeElement.blur(); const m = new Set(multi()); if (!m.size && ui.sel) m.add(ui.sel.id);
  if (range && ui.sel) { const r = rowsOf(D()).filter(q => q.t).map(q => q.t.id), from = ui.anchor && r.includes(ui.anchor) && m.has(ui.anchor) ? ui.anchor : ui.sel.id, i = r.indexOf(from), j = r.indexOf(id); if (i < 0 || j < 0) return select(id); ui.anchor = from; m.clear(); r.slice(Math.min(i, j), Math.max(i, j) + 1).forEach(x => m.add(x)); }
  else { if (m.has(id)) m.delete(id); else m.add(id); ui.anchor = id; }
  if (m.size < 2) return select([...m][0]); ui.multi = m; ui.sel = { id: m.has(id) ? id : [...m].pop() }; paint();
}

/* ---------- photos ---------- */
const IcoPic = ({ s = 16, c = 'currentColor' }) => html`<svg width=${s} height=${s} viewBox="0 0 16 16" fill="none" stroke=${c} stroke-width="1.4" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.4" cy="6" r="1.2"/><path d="M2 12l3.8-3.6 2.4 2.1 2.8-3 3.2 3.3"/></svg>`;
/* Vignette d'un projet : sa photo cerclée de sa couleur, ou à défaut la pastille de couleur */
const Pic = ({ p, s = 22, style }) => p.photo ? html`<img class="pic" src=${p.photo} alt="" width=${s} height=${s} style=${{ borderColor: col(p), ...style }}/>` : html`<span class="chip" style=${{ background: col(p), ...style }}/>`;
const photoOf = (d, t) => t === 'moyen' ? d.resource : getP(d, t);
const setPhoto = (t, v) => act(d => { const o = photoOf(d, t); if (!o) return false; o.photo = v; });
function pickPhoto(target) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.id = 'photofile'; i.hidden = true; document.body.append(i);
  i.oncancel = () => i.remove();
  i.onchange = () => {
    const f = i.files[0]; i.remove(); if (!f) return; const im = new Image(), u = URL.createObjectURL(f);
    im.onload = () => { const w = im.naturalWidth || 300, h = im.naturalHeight || 300; ui.crop = { im, u, w, h, target }; paint(); };
    im.onerror = () => { URL.revokeObjectURL(u); toast('Cette image ne peut pas être lue. Choisissez un fichier JPG, PNG ou WebP.'); }; im.src = u;
  }; i.click();
}
function CropDialog() {
  const { im, u, w, h, target } = ui.crop, B = 240, OUT = 160, ref = useRef(), cover = B / Math.min(w, h), min = Math.min(w, h) / Math.max(w, h);
  const [z, setZ] = useState(1), [o, setO] = useState({ x: 0, y: 0 }); useEffect(() => { ref.current.showModal(); return () => URL.revokeObjectURL(u); }, []);
  const lim = (q, k) => { const a = Math.max(0, (w * cover * k - B) / 2), b = Math.max(0, (h * cover * k - B) / 2); return { x: Math.min(a, Math.max(-a, q.x)), y: Math.min(b, Math.max(-b, q.y)) }; };
  const zoom = k => { k = Math.min(4, Math.max(min, k)); setO(lim({ x: o.x * k / z, y: o.y * k / z }, k)); setZ(k); }, W = w * cover * z, H = h * cover * z, L = (B - W) / 2 + o.x, T = (B - H) / 2 + o.y;
  const close = () => { ui.crop = null; paint(); };
  const down = e => { e.preventDefault(); const x = e.clientX, y = e.clientY, o0 = o, mv = v => setO(lim({ x: o0.x + v.clientX - x, y: o0.y + v.clientY - y }, z)), up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); };
  const save = () => {
    const c = document.createElement('canvas'), k = OUT / B; c.width = c.height = OUT; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, OUT, OUT); g.drawImage(im, L * k, T * k, W * k, H * k);
    const v = c.toDataURL('image/jpeg', .86); close(); setPhoto(target, v);
  };
  const name = (photoOf(rep.doc, target) || {}).name;
  return html`<dialog ref=${ref} class="dlg crop" onCancel=${close}><h2>Photo : ${name}</h2><div class="cropb" onPointerDown=${down} onWheel=${e => { e.preventDefault(); zoom(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }}><img src=${u} alt="" draggable="false" style=${{ width: W + 'px', height: H + 'px', left: L + 'px', top: T + 'px' }}/></div>
    <label class="fld">Taille<input type="range" min=${min} max="4" step="any" value=${z} onInput=${e => zoom(+e.target.value)}/></label><p class="fld">Glissez l’image pour la cadrer.</p><div class="end"><button class="btn" onClick=${close}>Annuler</button><button class="btn pri" onClick=${save}>Enregistrer la photo</button></div></dialog>`;
}

/* ---------- actions ---------- */
const isMacro = (p, t) => p.tasks.some(x => x.parent === t.id);
const held = (n, by, txt) => toast(`« ${n || 'Activité'} » est retenue par ${by ? `son lien avec « ${by.name} »` : 'un lien'} : ${txt}`);
function setStart(id, day) {
  ui.reveal = id; const x = find(rep.doc, id); if (!x) return; const cal = E.calendar(rep.doc.settings), want = cal.next(day);
  if (isMacro(x.p, x.t)) act(d => nudge(d, id, E.shift(cal, E.S(x.t), want))); else onTask(id, t => { t.start = E.toISO(day); });
  const y = find(rep.doc, id); if (E.S(y.t) > want) held(y.t.name, E.earliest(cal, y.p, y.t).by, `au plus tôt le ${fmt(E.S(y.t))}.`); else paint();
}
/* Cale l'activité sur une date de fin : la durée ne change pas, c'est le début qui bouge. */
function setEnd(id, day) {
  const x = find(rep.doc, id); if (!x) return; const cal = E.calendar(rep.doc.settings), want = cal.prev(day), ns = E.startForEnd(cal, day, x.t.dur), n = x.t.name || 'Activité';
  ui.reveal = id; if (isMacro(x.p, x.t)) act(d => nudge(d, id, E.shift(cal, E.E(cal, x.t), want))); else onTask(id, t => { t.start = E.toISO(ns); }); const y = find(rep.doc, id), end = E.E(cal, y.t);
  if (end > want) held(n, E.earliest(cal, y.p, y.t).by, `elle ne peut pas finir avant le ${fmt(end)}.`);
  else if (want !== day) toast(`Le ${fmt(day, 'l')} n’est pas travaillé : « ${n} » finit le ${fmt(want, 'l')}.`);
  else paint();
}
function addTask(pid, name, model, parent) {
  const id = E.uid(); act(d => {
    const p = getP(d, pid), cal = E.calendar(d.settings), m = parent && p.tasks.find(t => t.id === parent), sib = p.tasks.filter(t => m ? t.parent === parent : !t.parent), last = sib[sib.length - 1];
    const n = { id, name, start: E.toISO(last ? cal.next(E.E(cal, last) + 1) : cal.next(E.today())), dur: model ? model.dur : 5, moyen: !!model && model.moyen, done: 0, notes: model ? model.notes : '', parent: m ? parent : '', preds: last && ui.chain ? [{ id: last.id, type: 'FS', lag: 0 }] : [] };
    if (m && !last) { n.start = m.start; if (!model) Object.assign(n, { dur: m.dur || 5, moyen: m.moyen, done: m.done }); }   // la première sous-activité reprend ce que l'activité réservait
    p.tasks.push(n);
  }); ui.sel = { id }; ui.reveal = id; paint();
}
function delTask(id, keep) {
  const x = find(rep.doc, id); if (!x) return; const k = E.kids(x.p, id).length, n = x.t.name || 'Activité';
  onTask(id, (t, p) => { const out = new Set([id]); if (keep) { E.kids(p, id).forEach(c => { c.parent = ''; }); } else E.kids(p, id).forEach(c => out.add(c.id)); p.tasks = p.tasks.filter(q => !out.has(q.id)); p.tasks.forEach(q => { q.preds = q.preds.filter(l => !out.has(l.id)); }); });
  toast(keep ? `« ${n} » retirée, ses sous-activités sont conservées. Ctrl+Z pour annuler.` : `« ${n} »${k ? ` et ${k > 1 ? `ses ${k} sous-activités` : 'sa sous-activité'}` : ''} supprimée${k ? 's' : ''}. Ctrl+Z pour annuler.`);
}
const nth = (l, one, many) => l.length > 1 ? many : one;
/* Change la macro-activité de plusieurs activités d'un coup. to : identifiant -> macro, ou '' pour sortir */
function reparent(to) {
  const ids = [...to.keys()], fresh = [], keep = ui.multi.size > 1; let loop = false;
  for (const m of new Set(to.values())) { const x = m && find(rep.doc, m); if (x && !isMacro(x.p, x.t)) fresh.push(x.t); }
  const ok = act(d => {
    const ps = new Set();
    for (const [id, par] of to) { const { p, t } = find(d, id); ps.add(p); if (par) { const q = p.tasks.find(y => y.id === par); t.parent = par; t.preds = t.preds.filter(l => l.id !== par); q.preds = q.preds.filter(l => l.id !== id); } }
    for (const p of ps) for (const m of p.tasks.filter(t => isMacro(p, t)).map(t => t.id)) {                // sorties : juste après le groupe, dans le même ordre
      const out = p.tasks.filter(t => t.parent === m && to.get(t.id) === ''); if (!out.length) continue;
      p.tasks = p.tasks.filter(t => !out.includes(t)); let j = p.tasks.findIndex(t => t.id === m); while (p.tasks[j + 1] && p.tasks[j + 1].parent === m) j++;
      out.forEach(t => { t.parent = ''; delete t.ord; }); p.tasks.splice(j + 1, 0, ...out);
    }
    for (const p of ps) if (E.hasLoop(p)) { loop = true; return false; }
  });
  if (loop) return toast('Impossible : les liens formeraient une boucle. Retirez d’abord le lien qui passe par une autre activité.');
  to.forEach(m => ui.collapsed.delete(m)); if (!keep) ui.reveal = ids[0];
  if (ok && fresh.length) { const res = fresh.filter(t => t.moyen); toast(`${fresh.map(t => `« ${t.name || 'Activité'} »`).join(', ')} ${nth(fresh, 'devient une macro-activité : ses dates suivent', 'deviennent des macro-activités : leurs dates suivent')} les sous-activités${res.length ? `, qui doivent maintenant réserver ${rep.doc.resource.name} elles-mêmes` : ''}.`); }
  paint(); return ok;
}
/* Range une activité dans une macro (ou l'en sort si parent est vide) */
function setParent(id, parent) {
  const x = find(rep.doc, id); if (!x || x.t.parent === (parent || '')) return;
  if (parent && isMacro(x.p, x.t)) return toast('Une macro-activité ne peut pas être rangée dans une autre.'); reparent(new Map([[id, parent || '']]));
}
const above = (p, t, skip) => { for (let i = p.tasks.indexOf(t) - 1; i >= 0; i--) if (!p.tasks[i].parent && !(skip && skip.has(p.tasks[i].id))) return p.tasks[i]; return null; };
function indent(ids) {
  ids = [].concat(ids); const xs = ids.map(id => find(rep.doc, id)).filter(Boolean), el = xs.filter(x => !x.t.parent && !isMacro(x.p, x.t)), skip = new Set(el.map(x => x.t.id)), to = new Map(); let top = 0;
  if (!el.length) return toast(xs.some(x => !x.t.parent) ? 'Une macro-activité ne peut pas être rangée dans une autre.' : nth(xs, 'Cette activité est déjà une sous-activité', 'Ces activités sont déjà des sous-activités') + ' : il y a un seul niveau.');
  for (const x of el) { const u = above(x.p, x.t, skip); if (u) to.set(x.t.id, u.id); else top++; }
  if (!to.size) return toast(ids.length > 1 ? 'Il n’y a pas d’activité au-dessus pour les recevoir. Utilisez « Regrouper » pour créer une macro-activité.' : 'Il faut une activité au-dessus pour y ranger celle-ci.'); reparent(to);
}
function outdent(ids) { const to = new Map([].concat(ids).filter(id => { const x = find(rep.doc, id); return x && x.t.parent; }).map(id => [id, ''])); if (to.size) reparent(to); else if ([].concat(ids).length > 1) toast('Aucune de ces activités n’est dans une macro-activité.'); }
/* Crée une macro-activité autour de la sélection */
function groupSel(ids) {
  const xs = ids.map(id => find(rep.doc, id)), p0 = xs[0].p, nid = E.uid(); let loop = false; if (xs.some(x => x.p !== p0)) return toast('Choisissez des activités d’un même projet.');
  if (xs.some(x => isMacro(x.p, x.t))) return toast('La sélection contient déjà une macro-activité. Retirez-la de la sélection, ou rangez les autres dedans.');
  act(d => { const p = getP(d, p0.id), f = p.tasks.find(t => t.id === ids[0]); let i = p.tasks.indexOf(f); if (f.parent) { i = p.tasks.findIndex(t => t.id === f.parent); while (p.tasks[i + 1] && p.tasks[i + 1].parent === f.parent) i++; i++; }
    p.tasks.splice(i, 0, { id: nid, name: 'Nouvelle macro-activité', start: f.start, dur: 1, moyen: false, done: 0, notes: '', parent: '', preds: [] }); p.tasks.forEach(t => { if (ids.includes(t.id)) t.parent = nid; }); if (E.hasLoop(p)) { loop = true; return false; } });
  if (loop) return toast('Impossible : les liens formeraient une boucle.'); ui.focusName = nid; goSel(nid);
}
function nudgeMany(d, ids, n) { const s = new Set(ids), cal = E.calendar(d.settings); d.projects.forEach(p => p.tasks.forEach(t => { if ((s.has(t.id) || s.has(t.parent)) && !isMacro(p, t)) t.start = E.toISO(cal.add(E.S(t), n)); })); }
function delMany(ids) { const s = new Set(ids); let n = 0; act(d => d.projects.forEach(p => { const out = new Set(p.tasks.filter(t => s.has(t.id) || s.has(t.parent)).map(t => t.id)); n += out.size; p.tasks = p.tasks.filter(t => !out.has(t.id)); p.tasks.forEach(t => { t.preds = t.preds.filter(l => !out.has(l.id)); }); })); select(null); toast(`${pl(n, 'activité')} supprimées. Ctrl+Z pour annuler.`); }
const moyenMany = (ids, v) => { const s = new Set(ids); act(d => d.projects.forEach(p => p.tasks.forEach(t => { if ((s.has(t.id) || s.has(t.parent)) && t.dur && !isMacro(p, t)) t.moyen = v; }))); };
const orMulti = id => { const m = multi(); return m.includes(id) ? m : id; };
const setMoyen = (id, v) => onTask(id, (t, p) => { const k = E.kids(p, id); (k.length ? k.filter(c => c.dur) : [t]).forEach(c => { c.moyen = v; }); });
const openAdd = id => { ui.collapsed.delete(id); ui.addTo = id; paint(); };
const saveFold = () => S.idb.set('collapsed', [...ui.collapsed].slice(-2000));
const fold = id => { ui.collapsed.has(id) ? ui.collapsed.delete(id) : ui.collapsed.add(id); saveFold(); paint(); };
const macros = () => (getP(rep.doc, ui.view) ? [getP(rep.doc, ui.view)] : rep.doc.projects).flatMap(p => p.tasks.filter(t => isMacro(p, t)).map(t => t.id));
function foldAll() { const m = macros(), open = m.some(id => !ui.collapsed.has(id)); m.forEach(id => open ? ui.collapsed.add(id) : ui.collapsed.delete(id)); saveFold(); paint(); }
const goSel = id => { ui.reveal = id; select(id); };
function addLink(from, to, type) {
  const a = find(rep.doc, from), b = find(rep.doc, to); if (!a || !b || from === to) return;
  if (a.p.id !== b.p.id) return toast('Un lien relie deux activités d’un même projet.');
  if (b.t.preds.some(l => l.id === from)) return toast('Ces deux activités sont déjà liées.');
  if (E.wouldLoop(a.p, from, to)) return toast('Lien impossible : il formerait une boucle.');
  onTask(to, t => { t.preds.push({ id: from, type: type || 'FS', lag: 0 }); }); select(to, from);
}
const delLink = (to, from) => { onTask(to, t => { t.preds = t.preds.filter(l => l.id !== from); }); if (ui.sel) ui.sel.link = null; paint(); };
function addProject() { if (document.activeElement) document.activeElement.blur(); const id = E.uid(); act(d => { const u = new Set(d.projects.map(p => p.color)); let c = 0; while (u.has(c) && c < 7) c++; d.projects.push({ id, name: 'Nouveau projet', color: c, tasks: [] }); }); ui.view = id; ui.sel = null; ui.focusTitle = true; paint(); }
function dupProject(pid) {
  const nid = E.uid(); act(d => { const p = getP(d, pid), m = new Map(p.tasks.map(t => [t.id, E.uid()])), c = structuredClone(p); c.id = nid; delete c.ord; c.name = p.name + ' (copie)'; c.color = (p.color + 1) % 8;
    c.tasks.forEach(t => { t.id = m.get(t.id); t.parent = m.get(t.parent) || ''; t.done = 0; t.preds.forEach(l => { l.id = m.get(l.id); }); }); d.projects.splice(d.projects.indexOf(p) + 1, 0, c); }); ui.view = nid; paint();
}
function moveProject(pid, k) { act(d => { const i = d.projects.findIndex(p => p.id === pid), j = i + k; if (j < 0 || j >= d.projects.length) return false; const [p] = d.projects.splice(i, 1); delete p.ord; d.projects.splice(j, 0, p); }); }
function delProject(pid) { const p = getP(rep.doc, pid); act(d => { d.projects = d.projects.filter(x => x.id !== pid); }); toast(`Projet « ${p.name} » supprimé. Ctrl+Z pour annuler.`); }
function nudge(d, id, n, chain) { const x = find(d, id), cal = E.calendar(d.settings); if (!x) return false; const ids = chain ? E.successors(x.p, id) : new Set(); ids.add(id); E.kids(x.p, id).forEach(c => ids.add(c.id)); x.p.tasks.forEach(t => { if (ids.has(t.id) && !isMacro(x.p, t)) t.start = E.toISO(cal.add(E.S(t), n)); }); }
const dupTask = id => { const nid = E.uid(); onTask(id, (t, p) => { const src = [t, ...E.kids(p, id)], m = new Map(src.map(c => [c.id, E.uid()])); m.set(id, nid); p.tasks.splice(p.tasks.indexOf(src[src.length - 1]) + 1, 0, ...src.map(s => { const c = structuredClone(s); c.id = m.get(s.id); c.parent = m.get(s.parent) || s.parent; c.preds.forEach(l => { l.id = m.get(l.id) || l.id; }); delete c.ord; c.done = 0; if (s === t) c.name += ' (copie)'; return c; })); }); goSel(nid); };

/* ---------- fichiers ---------- */
function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, ' '); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
const viewName = () => ui.view === 'moyen' ? rep.doc.resource.name : ui.view === 'all' ? 'Tous les projets' : getP(rep.doc, ui.view).name;
const viewProjects = () => ui.view === 'all' || ui.view === 'moyen' ? rep.doc.projects : [getP(rep.doc, ui.view)];
function exportCSV() {
  const cal = E.calendar(rep.doc.settings), q = s => { s = String(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }, L = [['Projet', 'Macro-activité', 'Activité', 'Début', 'Durée (jours ouvrés)', 'Fin', 'Occupe ' + rep.doc.resource.name, 'Avancement (%)', 'Après', 'Notes']];
  for (const p of viewProjects()) for (const t of p.tasks) if (ui.view !== 'moyen' || t.moyen) L.push([p.name, t.parent ? p.tasks.find(x => x.id === t.parent).name : isMacro(p, t) ? t.name : '', t.name, num(E.S(t)), t.dur, num(E.E(cal, t)), t.moyen ? 'oui' : 'non', t.done, t.preds.map(l => p.tasks.find(x => x.id === l.id).name).join(', '), t.notes]);
  download('Planwil ' + viewName() + '.csv', new Blob(['﻿' + L.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv' }));
}
const saveCopy = () => download('Planwil copie ' + E.toISO(E.today()) + '.json', new Blob([JSON.stringify(rep.doc, null, 1)], { type: 'application/json' }));
function restore() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => {
    try { const d = E.normalize(JSON.parse(await i.files[0].text())); act(x => { x.resource = d.resource; x.settings = d.settings; x.projects = d.projects; const k = new Set(x.library.map(E.libKey)); x.library.push(...d.library.filter(b => !k.has(E.libKey(b)))); }); toast('Sauvegarde restaurée pour tout le monde. Ctrl+Z pour revenir en arrière.'); } catch (e) { toast(e instanceof SyntaxError ? 'Ce fichier est illisible : choisissez une sauvegarde Planwil (.json).' : e.message); }
  }; i.click();
}

/* ---------- dossier partagé ---------- */
const canShare = typeof window.showDirectoryPicker === 'function';
const why = e => e.name === 'NotAllowedError' || e.name === 'NoModificationAllowedError' ? 'Planwil n’a pas le droit d’écrire dans ce dossier. Vérifiez vos droits sur le partage, puis autorisez la modification.' : e.name === 'NotFoundError' ? 'Dossier introuvable : le partage réseau est-il accessible ?' : e.message;
/* Plannings déjà ouverts sur ce poste. Le navigateur ne donne pas le chemin complet d'un dossier :
   on retient donc aussi le nom du moyen et les projets, pour distinguer deux dossiers de même nom. */
const recents = () => (ui.spaces || []).filter(s => !s.hidden).slice(0, 8);
const saveSpaces = () => S.idb.set('spaces', ui.spaces);
function remember(sp, r) {
  const title = r.doc.resource.name, photo = r.doc.resource.photo, projects = r.doc.projects.map(p => p.name); if (sp.title === title && sp.photo === photo && JSON.stringify(sp.projects) === JSON.stringify(projects)) return;
  sp.title = title; sp.photo = photo; sp.projects = projects; saveSpaces();
}
const forget = sp => { sp.hidden = true; saveSpaces(); paint(); };      // masqué seulement : des modifications peuvent être en attente
const spaceInfo = s => [`Dossier « ${s.handle.name} »`, s.projects && (s.projects.length ? s.projects.slice(0, 3).join(', ') + (s.projects.length > 3 ? ` et ${pl(s.projects.length - 3, 'autre')}` : '') : 'aucun projet')].filter(Boolean).join(' : ');
function saveUser() { if (!me) return; ui.users = [me, ...(ui.users || []).filter(u => u !== me)].slice(0, 8); S.idb.set('user', me); S.idb.set('users', ui.users); }
async function connect(handle) {
  ui.err = null; ui.busy = true; paint();
  try {
    if (!handle) { try { handle = await window.showDirectoryPicker({ id: 'planwil', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') { ui.busy = false; return paint(); } throw e; } }
    if (handle.queryPermission && await handle.queryPermission({ mode: 'readwrite' }) !== 'granted' && await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw Object.assign(new Error(), { name: 'NotAllowedError' });
    const spaces = ui.spaces = await S.idb.get('spaces') || ui.spaces || []; let sp = null;
    for (const s of spaces) if (s.handle === handle || (s.handle.isSameEntry && await s.handle.isSameEntry(handle))) sp = s;
    if (!sp) sp = { id: E.uid(), client: (E.uid() + E.uid()).slice(0, 14), handle };
    
    const r = new S.Replica(sp.client), fromDemo = ui.screen === 'app' && !share && rep.doc.projects.length ? rep.doc : null;
    const sh = new S.Share({ dir: handle, replica: r, user: me || 'Anonyme', cache: { load: () => S.idb.get('own:' + sp.id), save: d => S.idb.set('own:' + sp.id, d) },
      onChange: who => { if (rep !== r) return; cleanSel(); if (who) toast(`${who} a modifié le planning.`); paint(); }, onStatus: (s, e) => { if (share !== sh) return; ui.status = s; ui.err = e ? why(e) : null; if (s === 'saved') remember(sp, r); paint(); } });
    await sh.open(); if (share) { if (share.dirty) await share.sync(); share.close(); }
    sp.hidden = false; sp.at = Date.now(); ui.spaces = [sp, ...spaces.filter(s => s !== sp)].slice(0, 40); ui.space = sp; sp.title = null; remember(sp, r); saveUser();
    share = sh; rep = r; ui.status = 'saved'; ui.folder = handle.name; ui.screen = 'app'; ui.sel = null; ui.view = r.doc.projects.length ? 'moyen' : 'all'; ui.r0 = null; ui.scrollTo = true;
    if (fromDemo && !r.doc.projects.length) { act(d => { d.resource = fromDemo.resource; d.settings = fromDemo.settings; d.projects = fromDemo.projects; d.library = fromDemo.library; }); ui.view = 'moyen'; }
    if (sh.dirty) sh.touched();
  } catch (e) { console.warn(e); ui.err = why(e); if (ui.screen === 'app') toast(ui.err); }
  ui.busy = false; paint();
}
function demo(withSample) { rep = new S.Replica('demo'); share = null; ui.status = 'demo'; ui.screen = 'app'; if (withSample) { const s = E.sample(); rep.commit(d => { d.resource = s.resource; d.projects = s.projects; }); rep.undoStack = []; } ui.view = 'moyen'; ui.r0 = null; ui.scrollTo = true; paint(); }
async function boot() { me = await S.idb.get('user') || ''; ui.collapsed = new Set(await S.idb.get('collapsed') || []); ui.users = await S.idb.get('users') || (me ? [me] : []); ui.spaces = await S.idb.get('spaces') || []; ui.screen = 'welcome';
  const s = ui.spaces[0]; if (s && me && s.handle.queryPermission) { try { if (await s.handle.queryPermission({ mode: 'readwrite' }) === 'granted') return connect(s.handle); } catch (e) { /* on affichera l'accueil */ } } paint(); }

/* ---------- petits composants ---------- */
class Field extends Component {                  // saisie confirmée en quittant le champ, sur Entrée, ou après une pause
  constructor(p) { super(p); this.state = { v: null }; }
  componentWillUnmount() { clearTimeout(this.t); if (this.state.v != null) this.go(this.state.v); }
  go(v) { clearTimeout(this.t); const p = this.props; if (p.type === 'number') { if (v === '' || !Number.isFinite(+v)) return; v = Math.min(p.max ?? 2000, Math.max(p.min ?? 0, Math.round(+v))); } if (p.type === 'date') { const d = E.fromISO(v); if (d == null || d < 3650 || d > 60000) return; } if (String(v) !== String(p.value)) p.set(v); }
  render(p, s) {
    const { value, set, area, live, ...rest } = p, Tag = area ? 'textarea' : 'input', me = this;
    return html`<${Tag} type=${area ? undefined : 'text'} ...${rest} value=${s.v != null ? s.v : value}
      onKeyDown=${e => { me.kbd = true; if (e.key === 'Enter' && !area) { e.target.blur(); } if (e.key === 'Escape') { me.setState({ v: null }, () => e.target.blur()); e.stopPropagation(); } }}
      onPointerDown=${() => { me.kbd = false; }}
      onInput=${e => { const v = e.target.value; me.setState({ v }); clearTimeout(me.t); if (p.type === 'date' ? !me.kbd : !p.type || area) me.t = setTimeout(() => { me.go(v); if (p.type === 'date') me.setState({ v: null }); }, p.type === 'date' ? 0 : 700); }}
      onBlur=${() => { if (s.v != null || me.state.v != null) me.go(me.state.v); me.setState({ v: null }); }} />`;
  }
}
const Toggle = ({ on, set, label, mix }) => html`<button class=${'tog' + (on ? ' on' : mix ? ' mix' : '')} role="switch" aria-checked=${on} aria-label=${label} title=${label} onClick=${e => { e.stopPropagation(); set(!on); }}><i/></button>`;
const Logo = ({ s = 26 }) => html`<svg width=${s} height=${s} viewBox="0 0 32 32"><rect y="20" width="32" height="5" rx="1" fill="#22343d"/><rect x="2" y="6" width="13" height="12" rx="2" fill="#0b8076"/><rect x="17" y="6" width="13" height="12" rx="2" fill="#e0930f"/></svg>`;
const openMenu = (e, kind, data) => { const r = e.currentTarget.getBoundingClientRect(); ui.menu = { kind, data, x: r.left, y: r.bottom + 4, up: r.top }; paint(); };

/* ---------- dessin du planning (écran et export) ---------- */
function ticks(r, px) {
  const top = [], bot = [], push = (a, s, e, t, k) => a.push({ x: (s - r.a) * px, w: (e - s) * px, t, d: s, k });
  const each = (first, next, f) => { let d = first; while (d <= r.b) { const n = next(d); f(Math.max(d, r.a), Math.min(n, r.b + 1), d); d = n; } };
  const m0 = d => { const p = E.parts(d); return d - p.d + 1; }, mN = d => m0(m0(d) + 32), y0 = d => { const p = E.parts(d); return E.fromISO(p.y + '-01-01'); }, yN = d => y0(y0(d) + 370);
  if (px >= 7) each(m0(r.a), mN, (s, e, d) => { const p = E.parts(d); push(top, s, e, ((e - s) * px > 90 ? ML[p.m] : MS[p.m]) + ((e - s) * px > 60 ? ' ' + p.y : '')); }); else each(y0(r.a), yN, (s, e, d) => push(top, s, e, String(E.parts(d).y)));
  if (px >= 19) each(r.a, d => d + 1, (s, e, d) => push(bot, s, e, px >= 30 ? D1[E.dow(d)] + ' ' + E.parts(d).d : String(E.parts(d).d), 'd'));
  else if (px >= 7) each(r.a - E.dow(r.a), d => d + 7, (s, e, d) => push(bot, s, e, px >= 11 ? 'S' + E.isoWeek(d) + '  ' + E.parts(d).d + '/' + (E.parts(d).m + 1) : 'S' + E.isoWeek(d)));
  else if (px >= 1.6) each(m0(r.a), mN, (s, e, d) => push(bot, s, e, (e - s) * px > 34 ? MS[E.parts(d).m] : ML[E.parts(d).m][0]));
  else each(m0(r.a), d => { let n = mN(d); while (E.parts(n).m % 3) n = mN(n); return n; }, (s, e, d) => push(bot, s, e, (e - s) * px > 20 ? 'T' + (Math.floor(E.parts(d).m / 3) + 1) : ''));
  return { top, bot };
}
const Scale = ({ r, px, cal, win }) => {
  const { top, bot } = ticks(r, px), T = E.today(), vis = k => !win || (k.x + k.w > win[0] && k.x < win[1]);
  return html`<g>${bot.filter(vis).map(k => html`<g key=${'b' + k.d}>${k.k && !cal.isWork(k.d) ? html`<rect x=${k.x} y="22" width=${k.w} height="22" fill="#edf1f3"/>` : ''}${k.d === T && k.k ? html`<rect x=${k.x + 1} y="23" width=${k.w - 2} height="20" rx="3" fill="#0b63a5"/>` : ''}
    <line x1=${k.x + .5} x2=${k.x + .5} y1="22" y2="44" stroke="#d5dde1"/><text class="num" x=${k.k ? k.x + k.w / 2 : k.x + 5} y="38" text-anchor=${k.k ? 'middle' : 'start'} font-size="12" fill=${k.d === T && k.k ? '#fff' : k.k && !cal.isWork(k.d) ? '#8b9aa2' : '#566871'}>${k.t}</text></g>`)}
    ${top.filter(vis).map(k => html`<g key=${'t' + k.d}><line x1=${k.x + .5} x2=${k.x + .5} y1="0" y2="44" stroke="#b9c5cb"/><text class="num" x=${Math.max(k.x + 6, win ? Math.min(win[2] + 6, k.x + k.w - meas(k.t) - 12) : 0)} y="15" font-size="13" font-weight="600" fill="#17252d">${k.t}</text></g>`)}
    <line x1="0" x2=${(r.b - r.a + 1) * px} y1="43.5" y2="43.5" stroke="#d5dde1"/></g>`;
};
const Back = ({ r, px, cal, h, dark, win }) => {
  const out = [], T = (E.today() - r.a) * px; let a = r.a, b = r.b;
  if (win) { a = Math.max(a, r.a + Math.floor(win[0] / px)); b = Math.min(b, r.a + Math.ceil(win[1] / px)); }
  if (px >= 5) for (let d = a; d <= b; d++) if (!cal.isWork(d)) { let n = d; while (n + 1 <= b && !cal.isWork(n + 1)) n++; out.push(html`<rect key=${d} x=${(d - r.a) * px} y="0" width=${(n - d + 1) * px} height=${h} fill=${dark ? '#1b2a32' : '#f1f4f6'}/>`); d = n; }
  if (!dark) ticks(r, px).top.forEach(k => out.push(html`<line key=${'m' + k.d} x1=${k.x + .5} x2=${k.x + .5} y1="0" y2=${h} stroke="#dbe2e6"/>`));
  out.push(html`<rect key="now" x=${T + px / 2 - 1} y="0" width="2" height=${h} fill=${dark ? '#6db4ea' : '#0b63a5'} opacity=".75"/>`); return html`<g pointer-events="none">${out}</g>`;
};
const Defs = () => html`<defs><pattern id="hc" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#fff" opacity=".35"/><rect width="4" height="8" fill="#cf2338"/></pattern><pattern id="hx" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#8b9aa2" opacity=".28"/><rect width="2" height="7" fill="#8b9aa2"/></pattern><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8z" fill="#566871"/></marker><marker id="arh" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8z" fill="#0b63a5"/></marker></defs>`;
const cut = (s, w) => { if (meas(s) <= w) return s; let n = s.length; while (n > 1 && meas(s.slice(0, n) + '…') > w) n--; return n > 1 ? s.slice(0, n) + '…' : ''; };

function Bar({ p, t, r, px, y, cal, bad, sel, inter, label }) {
  const s = E.S(t), x = (s - r.a) * px, c = col(p), hot = sel ? ' sel' : '', tgt = ui.drag && ui.drag.over === t.id ? ' target' : '';
  if (t.dur === 0) { const cx = x + px - Math.min(7, px / 2), cy = y + 17; return html`<g class=${'b' + hot + tgt} data-t=${t.id}><path class="bar shape" data-h="move" d=${`M${cx - 8},${cy}L${cx},${cy - 8}L${cx + 8},${cy}L${cx},${cy + 8}z`} fill=${c} stroke=${sel ? '#0b63a5' : '#17252d'} stroke-width=${sel ? 2.5 : 1}/><text x=${cx + 20} y=${cy + 4} font-size="12" fill="#17252d" pointer-events="none">${(label || t.name) + '  ' + fmt(s, 's')}</text>${inter && html`<circle class="knob" data-h="link" cx=${cx + 12} cy=${cy} r="4.5" fill="#fff" stroke="#0b63a5" stroke-width="2"/>`}</g>`; }
  const w = Math.max(3, (E.E(cal, t) - s + 1) * px), m = t.moyen, L = label || t.name || 'Sans nom', inside = meas(L) + 14 < w;
  return html`<g class=${'b' + hot + tgt} data-t=${t.id}>
    ${m && html`<rect x=${x} y=${y + 27} width=${w} height="3" fill="#22343d" pointer-events="none"/>`}
    <rect class="bar shape" data-h="move" x=${x + .75} y=${y + 6.75} width=${Math.max(2, w - 1.5)} height="19" rx="3" fill=${m ? c : mix(c, .2)} stroke=${bad ? '#cf2338' : sel ? '#0b63a5' : c} stroke-width=${bad || sel ? 2.5 : 1}/>
    ${t.done > 0 && html`<rect x=${x + 2} y=${y + 21.5} width=${Math.max(0, (w - 4) * t.done / 100)} height="3" rx="1" fill=${m ? txt(p) : c} opacity=${m ? .85 : 1} pointer-events="none"/>`}
    <text x=${inside ? x + 7 : x + w + 16} y=${y + (t.done > 0 && inside ? 18 : 20.5)} font-size="12" fill=${inside ? (m ? txt(p) : '#17252d') : '#17252d'} pointer-events="none">${L}</text>
    ${inter && html`<rect class="hz" data-h="size" x=${x + w - Math.min(7, w / 3)} y=${y + 5} width=${Math.min(7, w / 3) + 3} height="22" fill="transparent"/><circle class="knob" data-h="link" cx=${x + w + 8} cy=${y + 16} r="4.5" fill="#fff" stroke="#0b63a5" stroke-width="2"/>`}</g>`;
}
/* Macro-activité : un crochet ; repliée, elle garde la trace de l'occupation du moyen et des conflits */
function Macro({ q, r, px, y, cal, badIds, sel, inter }) {
  const { p, t } = q, x = (E.S(t) - r.a) * px, w = Math.max(6, (E.E(cal, t) - E.S(t) + 1) * px), g = Math.min(6, w / 3), bad = q.folded && q.kids.some(k => badIds.has(k.id)), tgt = ui.drag && ui.drag.over === t.id ? ' target' : '';
  return html`<g class=${'b' + (sel ? ' sel' : '') + tgt} data-t=${t.id}><path class="bar shape" data-h="move" d=${`M${x},${y + 9}h${w}v14l${-g},-6h${-(w - 2 * g)}l${-g},6z`} fill=${mix(col(p), .75)} stroke=${bad ? '#cf2338' : sel ? '#0b63a5' : col(p)} stroke-width=${bad || sel ? 2.5 : 1}/>
    ${q.folded && q.kids.filter(k => k.moyen && k.dur).map(k => html`<rect key=${k.id} x=${(E.S(k) - r.a) * px} y=${y + 27} width=${(E.E(cal, k) - E.S(k) + 1) * px} height="3" fill=${badIds.has(k.id) ? '#cf2338' : '#22343d'} pointer-events="none"/>`)}
    <text x=${x + w + 16} y=${y + 20.5} font-size="12" font-weight="600" fill="#17252d" pointer-events="none">${(t.name || 'Sans nom') + (q.folded ? ` (${q.kids.length})` : '')}</text>${inter && html`<circle class="knob" data-h="link" cx=${x + w + 8} cy=${y + 16} r="4.5" fill="#fff" stroke="#0b63a5" stroke-width="2"/>`}</g>`;
}
function Links({ rows, r, px, cal, inter, hot }) {
  const pos = new Map(); rows.forEach((q, i) => { if (q.t) { const o = { t: q.t, y: i * RH + 16 }; pos.set(q.t.id, o); if (q.folded) q.kids.forEach(k => pos.set(k.id, o)); } }); const out = [], done = new Set(), all = rows.flatMap(q => q.t ? [q.t, ...(q.folded ? q.kids : [])] : []);
  const box = o => { const s = (E.S(o.t) - r.a) * px; if (o.t.dur === 0) { const c = s + px - Math.min(7, px / 2); return [c - 8, c + 8, c]; } return [s, (E.E(cal, o.t) - r.a + 1) * px, null]; };
  for (const bt of all) for (const l of bt.preds) {
    const b = pos.get(bt.id), a = pos.get(l.id); if (!a || a === b) continue; const real = a.t.id === l.id && b.t === bt, dk = a.t.id + '|' + b.t.id + l.type; if (done.has(dk)) continue; done.add(dk); const A = box(a), B = box(b), y1 = a.y, y2 = b.y, dn = y2 > y1, edge = y2 + (dn ? -10 : 11); let d;
    if (l.type === 'SS') { const g = Math.min(A[0], B[0]) - 8; d = `M${A[0]},${y1}H${g}V${y2}H${B[0]}`; }
    else if (B[2] != null && Math.abs(B[2] - A[1]) < 9 && B[2] <= A[1] + 2) d = `M${B[2]},${y1 + (dn ? 10 : -9)}V${edge + (dn ? 2 : -2)}`;
    else if (B[2] != null && B[2] >= A[1] - 2) d = `M${A[1]},${y1}H${B[2]}V${edge + (dn ? 2 : -2)}`;
    else if (B[0] - A[1] >= 12) d = `M${A[1]},${y1}h5V${y2}H${B[0]}`;
    else if (B[0] >= A[1] - 2) d = `M${A[1]},${y1}H${B[0] + 6}V${edge}`;
    else { const m = y1 + (dn ? 17 : -17); d = `M${A[1]},${y1}h6V${m}H${B[0] - 9}V${y2}H${B[0]}`; }
    const h = hot && (hot.link === l.id && hot.id === b.t.id);
    out.push(html`<g key=${b.t.id + l.id} class=${real ? 'lk' : ''} pointer-events=${real ? null : 'none'} data-l=${l.id} data-to=${b.t.id}>${inter && html`<path d=${d} fill="none" stroke="transparent" stroke-width="9"/>`}<path d=${d} fill="none" stroke=${h ? '#0b63a5' : '#566871'} stroke-width=${h ? 2.5 : 1.3} marker-end=${h ? 'url(#arh)' : 'url(#ar)'}/></g>`);
  } return html`<g>${out}</g>`;
}
const zones = conf => { const o = []; for (const c of conf) { const l = o[o.length - 1]; if (l && c.start <= l.end + 1) l.end = Math.max(l.end, c.end); else o.push({ start: c.start, end: c.end }); } return o; };
/* Le rail : qui occupe le moyen, et quand. Présent dans toutes les vues. */
function Rail({ d, cal, conf, r, px, h, focus, sel, inter }) {
  const bk = E.bookings(cal, d), bars = []; let i = 0;
  while (i < bk.length) {                                     // réservations qui se chevauchent : réparties en hauteur
    let j = i, end = bk[i].end, lanes = []; const grp = [];
    while (j < bk.length && bk[j].start <= end) { let k = lanes.findIndex(e => e < bk[j].start); if (k < 0) k = lanes.length; lanes[k] = bk[j].end; grp.push([bk[j], k]); end = Math.max(end, bk[j].end); j++; }
    grp.forEach(([b, k]) => bars.push({ b, y: 5 + k * (h - 10) / lanes.length, h: (h - 10) / lanes.length - (lanes.length > 1 ? 1 : 0) })); i = j;
  }
  return html`<g><rect width=${(r.b - r.a + 1) * px} height=${h} fill="#22343d"/><${Back} r=${r} px=${px} cal=${cal} h=${h} dark/>
    ${E.closuresOf(d).map(c => html`<g key=${c.c.id}><rect x=${(c.start - r.a) * px} y="3" width=${(c.end - c.start + 1) * px} height=${h - 6} fill="url(#hx)"/><text x=${(c.start - r.a) * px + 6} y=${h / 2 + 4} font-size="12" fill="#fff" pointer-events="none">${cut(c.c.label || 'Indisponible', (c.end - c.start + 1) * px - 10)}</text></g>`)}
    ${bars.map(({ b, y, h: bh }) => { const x = (b.start - r.a) * px, w = (b.end - b.start + 1) * px, dim = focus && focus !== b.p.id, L = focus === b.p.id ? b.t.name : b.p.name + (h > 50 ? ' : ' + b.t.name : ''); return html`<g key=${b.t.id} class=${'b' + (sel === b.t.id ? ' sel' : '')} data-t=${b.t.id} opacity=${dim ? .62 : 1}><rect class="bar shape" data-h="move" x=${x + 1} y=${y} width=${Math.max(2, w - 2)} height=${bh} rx="3" fill=${col(b.p)} stroke=${sel === b.t.id ? '#fff' : 'none'} stroke-width="2"/>${bh > 12 && html`<text x=${x + 7} y=${y + bh / 2 + 4} font-size="12" fill=${txt(b.p)} pointer-events="none">${cut(L, w - 12)}</text>`}${inter && html`<rect class="hz" data-h="size" x=${x + w - Math.min(7, w / 3)} y=${y} width=${Math.min(7, w / 3)} height=${bh} fill="transparent"/>`}</g>`; })}
    ${zones(conf).map(c => html`<rect key=${c.start} x=${(c.start - r.a) * px} y="1" width=${(c.end - c.start + 1) * px} height="5" fill="#ff4d63" pointer-events="none"/>`)}
    ${zones(conf).map(c => html`<rect key=${c.start + 'h'} x=${(c.start - r.a) * px + 1} y="5" width=${(c.end - c.start + 1) * px - 2} height=${h - 8} fill="none" stroke="#ff4d63" stroke-width="2" pointer-events="none"/>`)}</g>`;
}
const Summary = ({ p, r, px, y, cal }) => { const s = E.span(cal, p); if (!s) return null; const x = (s.start - r.a) * px, w = (s.end - s.start + 1) * px; return html`<g class="b" data-p=${p.id}><path class="bar" data-h="proj" d=${`M${x},${y + 11}h${w}v12l-5,-5h${-(w - 10)}l-5,5z`} fill=${col(p)}/></g>`; };

function rowsOf(d) {
  if (ui.view === 'moyen') return d.projects.filter(p => p.tasks.some(t => t.moyen && t.dur)).map(p => ({ p, lane: true, key: p.id }));
  const of = p => { const ch = new Map(), out = []; for (const t of p.tasks) if (t.parent) { if (!ch.has(t.parent)) ch.set(t.parent, []); ch.get(t.parent).push(t); }
    for (const t of p.tasks) { const k = ch.get(t.id); if (t.parent && ui.collapsed.has(t.parent)) continue; out.push({ p, t, key: t.id, child: !!t.parent, kids: k, macro: !!k, folded: !!k && ui.collapsed.has(t.id) }); }
    if (ui.addTo) { let i = -1; out.forEach((q, j) => { if (q.t.id === ui.addTo || q.t.parent === ui.addTo) i = j; }); if (i >= 0) out.splice(i + 1, 0, { p, add: ui.addTo, key: 'add' + ui.addTo }); } return out; };
  if (ui.view === 'all') return d.projects.flatMap(p => [{ p, proj: true, key: p.id }, ...(ui.collapsed.has(p.id) ? [] : of(p))]);
  const p = getP(d, ui.view); return p ? of(p) : [];
}
const isSel = id => ui.sel && !ui.sel.link && (ui.sel.id === id || (ui.multi.has(id) && multi().includes(id)));
const Bars = ({ rows, r, px, cal, badIds, inter }) => html`<g>${rows.map((q, i) => q.add ? null : q.macro ? html`<${Macro} key=${q.key} q=${q} r=${r} px=${px} y=${i * RH} cal=${cal} badIds=${badIds} sel=${inter && isSel(q.t.id)} inter=${inter}/>` : q.proj ? html`<${Summary} key=${'s' + q.key} p=${q.p} r=${r} px=${px} y=${i * RH} cal=${cal}/>` : (q.lane ? q.p.tasks.filter(t => t.moyen && t.dur) : [q.t]).map(t => html`<${Bar} key=${t.id} p=${q.p} t=${t} r=${r} px=${px} y=${i * RH} cal=${cal} bad=${badIds.has(t.id)} sel=${inter && isSel(t.id)} inter=${inter}/>`))}</g>`;
const badSet = conf => new Set(conf.flatMap(c => c.b ? [c.a.t.id, c.b.t.id] : [c.a.t.id]));

function extent(d, cal) { let a = Infinity, b = -Infinity; for (const p of d.projects) { const s = E.span(cal, p); if (s) { a = Math.min(a, s.start); b = Math.max(b, s.end); } } for (const c of E.closuresOf(d)) { a = Math.min(a, c.start); b = Math.max(b, c.end); } return a === Infinity ? null : { a, b }; }
function range(d, cal, width) {
  const T = E.today(), x = extent(d, cal) || { a: T, b: T }; let a = Math.min(x.a, T) - 21; a -= E.dow(a); if (ui.r0 != null) a = Math.min(a, ui.r0); 
  let b = Math.max(x.b, T) + 70; b = Math.max(b, a + Math.ceil(width / ui.px)); return { a, b };
}

/* ---------- export image / impression ---------- */
function exportSVG() {
  const d = rep.doc, cal = E.calendar(d.settings), conf = E.conflicts(cal, d), rows = rowsOf(d).filter(q => !q.add); let s = null;
  if (ui.view !== 'moyen' && ui.view !== 'all') s = E.span(cal, getP(d, ui.view)); if (!s) { const x = extent(d, cal) || { a: E.today(), b: E.today() + 30 }; s = { start: x.a, end: x.b }; }
  const px = Math.max(ui.px, 480 / (s.end - s.start + 10)), LW = 270, r = { a: s.start - 3, b: s.end + 5 + Math.ceil(130 / px) }; r.a -= E.dow(r.a);
  const TW = (r.b - r.a + 1) * px, RL = ui.view === 'moyen' ? 64 : 40, H0 = 44, W = LW + TW, H = H0 + SC + RL + rows.length * RH + 14;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const name = q => q.t ? q.t.name + (q.folded ? ` (${q.kids.length})` : '') : q.p.name;
  render(html`<${Defs}/><rect width=${W} height=${H} fill="#fff"/><text x="12" y="28" font-size="19" font-weight="600" class="num" fill="#17252d">${viewName()}</text>${getP(d, ui.view) && getP(d, ui.view).photo && html`<image href=${getP(d, ui.view).photo} x=${LW - 44} y="5" width="34" height="34"/>`}<text x=${W - 12} y="27" font-size="12" text-anchor="end" fill="#566871">${'Planwil, ' + fmt(E.today())}</text>
    <g transform=${`translate(${LW},${H0})`}><${Scale} r=${r} px=${px} cal=${cal}/></g>
    <g transform=${`translate(${LW},${H0 + SC})`}><${Rail} d=${d} cal=${cal} conf=${conf} r=${r} px=${px} h=${RL} focus=${getP(d, ui.view) ? ui.view : null}/></g>
    <g transform=${`translate(${LW},${H0 + SC + RL})`}><${Back} r=${r} px=${px} cal=${cal} h=${rows.length * RH}/><${Links} rows=${rows} r=${r} px=${px} cal=${cal}/><${Bars} rows=${rows} r=${r} px=${px} cal=${cal} badIds=${badSet(conf)}/></g>
    <rect x="0" y=${H0} width=${LW} height=${H} fill="#fff"/><rect x="0" y=${H0 + SC} width=${LW} height=${RL} fill="#22343d"/>${d.resource.photo && html`<image href=${d.resource.photo} x="10" y=${H0 + SC + 5} width=${RL - 10} height=${RL - 10}/>`}<text x=${d.resource.photo ? RL + 10 : 12} y=${H0 + SC + RL / 2 + 5} font-size="14" font-weight="600" fill="#fff">${cut(d.resource.name, LW - 30 - (d.resource.photo ? RL : 0))}</text>
    ${rows.map((q, i) => html`<g transform=${`translate(0,${H0 + SC + RL + i * RH})`}>${!q.t && (q.p.photo ? html`<rect x="8" y="4" width="26" height="26" rx="3" fill=${col(q.p)}/><image href=${q.p.photo} x="10" y="6" width="22" height="22"/>` : html`<rect x="12" y="11" width="11" height="11" rx="2" fill=${col(q.p)}/>`)}<text x=${(q.t ? (ui.view === 'all' ? 40 : 12) : 40) + (q.child ? 16 : 0)} y="21" font-size="13" font-weight=${q.t && !q.macro ? 400 : 600} fill="#17252d">${cut(name(q), LW - 50)}</text><line x1="0" x2=${W} y1="33.5" y2="33.5" stroke="#e8edf0"/></g>`)}
    <line x1=${LW - .5} x2=${LW - .5} y1=${H0} y2=${H} stroke="#b9c5cb"/>`, el);
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H); el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  el.setAttribute('font-family', 'Segoe UI, system-ui, sans-serif'); return { el, W, H };
}
function exportPNG() {
  const { el, W, H } = exportSVG(), k = Math.min(2, 16000 / W, 16000 / H), im = new Image();
  im.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? download('Planwil ' + viewName() + '.png', b) : toast('Image trop grande : réduisez l’échelle puis réessayez.')); };
  im.onerror = () => toast('L’image n’a pas pu être créée.'); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
}
function printView() { const b = document.getElementById('print'); b.replaceChildren(exportSVG().el); setTimeout(() => window.print(), 50); }

/* ---------- planning interactif ---------- */
let scEl = null, tableW = 0;
const zoomTo = (px, cx) => { const a = ui.r, w = scEl.clientWidth - tableW; cx = cx ?? w / 2; const day = (scEl.scrollLeft + cx) / ui.px; ui.px = Math.min(60, Math.max(.8, px)); ui.keep = { day: a.a + day, cx }; paint(); };
const goTo = (day, frac = .25) => { if (!scEl) return; scEl.scrollLeft = (day - ui.r.a) * ui.px - (scEl.clientWidth - tableW) * frac; };
function fitAll() { const d = rep.doc, cal = E.calendar(d.settings), s = getP(d, ui.view) ? E.span(cal, getP(d, ui.view)) : null, x = s ? { a: s.start, b: s.end } : extent(d, cal); if (!x) return; const w = scEl.clientWidth - tableW - 130; ui.px = Math.min(40, Math.max(.8, w / (x.b - x.a + 4))); ui.keep = { day: x.a - 1.5, cx: 0 }; paint(); }

class Gantt extends Component {
  componentDidMount() { this.ro = new ResizeObserver(() => { const w = scEl.clientWidth; if (w !== this.w) { this.w = w; this.forceUpdate(); } }); this.ro.observe(scEl); scEl.addEventListener('wheel', this.wheel = e => { if (!e.ctrlKey) return; e.preventDefault(); zoomTo(ui.px * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX - scEl.getBoundingClientRect().left - tableW); }, { passive: false }); this.after(); this.forceUpdate(); }
  componentWillUnmount() { this.ro.disconnect(); }
  componentDidUpdate() { this.after(); }
  after() {
    if (ui.keep) { scEl.scrollLeft = (ui.keep.day - ui.r.a) * ui.px - ui.keep.cx; ui.keep = null; this.onScroll(); }
    else if (this.lastA != null && this.lastA !== ui.r.a) scEl.scrollLeft += (this.lastA - ui.r.a) * ui.px; this.lastA = ui.r.a;
    if (ui.focusName) { const i = scEl.querySelector(`[data-row="${ui.focusName}"] .name input`); if (i) { ui.focusName = null; i.focus({ preventScroll: true }); i.select(); } }
    if (ui.scrollTo) { ui.scrollTo = false; const x = extent(rep.doc, E.calendar(rep.doc.settings)); goTo(x && (x.a > E.today() + 60 || x.b < E.today()) ? x.a : E.today(), .2); }
    if (ui.reveal) { const id = ui.reveal, f = find(rep.doc, id); if (f && f.t.parent && ui.collapsed.has(f.t.parent) && ui.view !== 'moyen') { ui.collapsed.delete(f.t.parent); saveFold(); return this.forceUpdate(); } ui.reveal = null; const i = rowsOf(rep.doc).findIndex(q => q.t && q.t.id === id); if (f) { const x = (E.S(f.t) - ui.r.a) * ui.px, w = scEl.clientWidth - tableW; if (x < scEl.scrollLeft || x > scEl.scrollLeft + w - 80) goTo(E.S(f.t), .35); } if (i >= 0) { const y = (i + 2) * RH + this.hh, v = scEl.clientHeight; if (y > scEl.scrollTop + v) scEl.scrollTop = y - v; else if (i * RH < scEl.scrollTop) scEl.scrollTop = i * RH; } }
  }
  onScroll = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.forceUpdate(); }); };
  down = e => {
    if (e.button) return; const h = e.target.closest('[data-h]'), lk = e.target.closest('.lk');
    if (lk) { select(lk.dataset.to, lk.dataset.l); return; }
    if (!h) { select(null); return; }
    const g = h.closest('.b'), kind = h.dataset.h, id = g.dataset.t, pid = g.dataset.p, inRail = !!h.closest('.railsvg'), lock = inRail && ui.view !== 'moyen';
    e.preventDefault(); if (document.activeElement) document.activeElement.blur(); ui.tip = null; if (id && e.ctrlKey && !lock) return selectMore(id); ui.press = !ui.sel; const many = id && kind === 'move' && !lock && multi().includes(id) ? multi() : null; if (id && !many) select(id);
    const x0 = e.clientX + scEl.scrollLeft, A0 = ui.r.a; let last = e, moved = false, n = null, timer; const cal = E.calendar(rep.doc.settings), src = id && find(rep.doc, id);
    if (id && !src) { ui.press = false; return; } const s0 = id ? E.S(src.t) : null, e0 = id ? E.E(cal, src.t) : null; let fn = null;
    const upd = () => {
      const dx = last.clientX + scEl.scrollLeft - x0 + (A0 - ui.r.a) * ui.px, k = Math.round(dx / ui.px);
      if (kind === 'link') { const b = scEl.getBoundingClientRect(), o = document.elementFromPoint(last.clientX, last.clientY), og = o && o.closest && o.closest('.b[data-t]'), or = o && o.closest && o.closest('[data-row]'); const over = og ? og.dataset.t : or ? or.dataset.row : null; ui.drag = { kind, from: id, over: over !== id ? over : null, x: last.clientX - b.left + scEl.scrollLeft - tableW, y: last.clientY - b.top + scEl.scrollTop - this.hh }; return paint(); }
      if (k === n) return; n = k; const snap = d => k < 0 ? cal.prev(d) : cal.next(d);
      if (kind === 'move') { const ns = snap(s0 + k), q = ns >= s0 ? cal.count(s0, ns) - 1 : 1 - cal.count(ns, s0); fn = many ? d => nudgeMany(d, many, q) : last.shiftKey || isMacro(src.p, src.t) ? d => nudge(d, id, q, last.shiftKey) : d => { const f = find(d, id); if (!f) return false; f.t.start = E.toISO(ns); }; this.want = ns; }
      else if (kind === 'size') { const dur = Math.max(1, cal.count(s0, Math.max(s0, e0 + k))); fn = d => { const f = find(d, id); if (!f) return false; f.t.dur = dur; }; }
      else { const sp = E.span(cal, getP(rep.doc, pid)), ns = snap(sp.start + k), q = ns >= sp.start ? cal.count(sp.start, ns) - 1 : 1 - cal.count(ns, sp.start); fn = d => { const p = getP(d, pid); if (!p) return false; p.tasks.forEach(t => { t.start = E.toISO(cal.add(E.S(t), q)); }); }; }
      ui.preview = k ? rep.preview(fn) : null; const f = id && find(D(), id), sp = !id && E.span(cal, getP(D(), pid));
      ui.tip = { x: last.clientX, y: last.clientY, b: f ? f.t.name : getP(D(), pid).name, l: f ? (f.t.dur ? `${fmt(E.S(f.t), 'l')} au ${fmt(E.E(cal, f.t), 'l')}, ${wd(f.t.dur)}` : fmt(E.S(f.t), 'l')) : `${fmt(sp.start)} au ${fmt(sp.end)}` }; paint();
    };
    const mv = ev => { last = ev; if (!moved && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 4) return; if (lock) return; if (!moved) { moved = true; document.body.classList.add('dragging'); timer = setInterval(() => { const b = scEl.getBoundingClientRect(), l = b.left + tableW; const v = last.clientX > b.right - 30 ? 14 : last.clientX < l + 20 ? -14 : 0; if (v) { scEl.scrollLeft += v; upd(); } }, 30); } upd(); };
    const stop = ok => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', no); window.removeEventListener('keydown', esc, true); clearInterval(timer); document.body.classList.remove('dragging');
      const dr = ui.drag; ui.drag = null; ui.press = false; ui.preview = null; ui.tip = null; if (ok && !moved && many) return select(id); if (!ok || !moved) return paint();
      if (kind === 'link') { if (dr && dr.over) addLink(id, dr.over); else paint(); return; }
      if (!fn || !n) return paint(); if (kind === 'move' && !last.shiftKey && !many) setStart(id, this.want); else act(fn);
    };
    const up = ev => { last = ev; stop(true); }, no = () => stop(false), esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(false); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', no); window.addEventListener('keydown', esc, true);
  };
  hover = e => { if (ui.drag || document.body.classList.contains('dragging') || e.buttons) return; const g = e.target.closest('.b[data-t]'), f = g && find(rep.doc, g.dataset.t), was = ui.tip; clearTimeout(this.ht);
    if (!f) { if (was) { ui.tip = null; paint(); } return; } const x = e.clientX, y = e.clientY; if (was && was.id === f.t.id) return; if (was) { ui.tip = null; paint(); }
    this.ht = setTimeout(() => { if (ui.preview || ui.drag) return; const cal = E.calendar(rep.doc.settings); ui.tip = { id: f.t.id, x, y, b: f.t.name || 'Sans nom', l: f.p.name, m: f.t.dur ? `${fmt(E.S(f.t), 'l')} au ${fmt(E.E(cal, f.t), 'l')}, ${wd(f.t.dur)}` : 'Jalon, ' + fmt(E.S(f.t), 'l'), n: isMacro(f.p, f.t) ? `Macro-activité, ${pl(E.kids(f.p, f.t.id).length, 'sous-activité')}` : f.t.moyen && f.t.dur ? 'Occupe ' + rep.doc.resource.name : '' }; paint(); }, 450); };
  grip = (e, q) => {
    e.preventDefault(); const p = q.p, all = rowsOf(rep.doc), first = all.findIndex(x => x.t && x.p.id === p.id), R = all.filter(x => x.t && x.p.id === p.id); let to = null; const body = e.currentTarget.closest('.body');
    const mv = ev => { to = Math.max(0, Math.min(R.length, Math.round((ev.clientY - body.getBoundingClientRect().top) / RH) - first)); ui.drop = R[to] ? R[to].t.id : 'end'; paint(); };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); ui.drop = null; if (to == null) return paint();
      let i = to; if (q.macro) while (R[i] && R[i].child) i++;                    // une macro se place entre deux groupes
      const nx = R[i], pv = R[i - 1], par = q.macro ? '' : nx && nx.child ? nx.t.parent : pv && q.t.parent && (pv.t.id === q.t.parent || pv.t.parent === q.t.parent) ? q.t.parent : ''; let loop = false;
      if (nx && (nx.t.id === q.t.id || nx.t.parent === q.t.id)) return paint();
      act(d => { const P = getP(d, p.id), blk = P.tasks.filter(t => t.id === q.t.id || t.parent === q.t.id); P.tasks = P.tasks.filter(t => !blk.includes(t)); const j = nx ? P.tasks.findIndex(t => t.id === nx.t.id) : P.tasks.length; blk.forEach(t => { delete t.ord; }); P.tasks.splice(j, 0, ...blk);
        if (par !== blk[0].parent) { blk[0].parent = par; blk[0].preds = blk[0].preds.filter(l => l.id !== par); const m = P.tasks.find(t => t.id === par); if (m) m.preds = m.preds.filter(l => l.id !== q.t.id); } if (E.hasLoop(P)) { loop = true; return false; } });
      if (loop) toast('Impossible : les liens formeraient une boucle.'); paint();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  render() {
    const d = D(), cal = E.calendar(d.settings), conf = this.props.conf, moy = ui.view === 'moyen', rows = rowsOf(d), single = getP(d, ui.view), bad = badSet(conf), sel = new Set(multi());
    const cw = this.w || 1100, full = ui.full && !moy, wide = innerWidth >= 1280; tableW = moy ? 230 : full ? (wide ? 532 : 420) : 230; const px = ui.px, width = Math.max(200, cw - tableW), r = ui.r = range(d, cal, width); ui.r0 = r.a;
    const TW = (r.b - r.a + 1) * px, RL = moy ? 64 : 40; this.hh = SC + RL; const bodyH = rows.length * RH, sl = scEl ? scEl.scrollLeft : 0, win = [sl - 300, sl + width + 300, sl];
    const ids = new Map(conf.map(c => [c.key, c])), dr = ui.drag; let from = null; if (dr) { const i = rows.findIndex(q => q.t && q.t.id === dr.from); if (i >= 0) from = [(E.E(cal, rows[i].t) - r.a + 1) * px + 8, i * RH + 16]; }
    return html`<div class=${'scroll' + (moy ? ' fit' : '')} ref=${x => { if (x) scEl = x; }} onScroll=${this.onScroll}><div class="canvas" style=${{ width: tableW + TW }}>
      <div class="head" onPointerDown=${e => { if (e.target.closest('.railsvg')) this.down(e); }} onPointerMove=${this.hover} onPointerLeave=${this.hover}>
        <div class="hr"><div class="hl cols" style=${{ width: tableW, height: SC }}>${moy ? html`<div class="c name" style="padding-left:12px">Projet</div><div class="c r" style="width:86px;padding-right:10px">Occupation</div>` : html`<div style="width:22px"/><div class="c name">Activité${macros().length > 0 && html` <button class="linkb fa" onClick=${foldAll}>${macros().some(id => !ui.collapsed.has(id)) ? 'Tout replier' : 'Tout déplier'}</button>`}</div>${full && html`<div class="c" style="width:112px;padding-left:6px">Début</div><div class="c r" style="width:50px;padding-right:7px">Jours</div>${wide && html`<div class="c" style="width:112px;padding-left:6px">Fin</div>`}<div class="c" style="width:48px;text-align:center" title=${'Occupe ' + d.resource.name}>Moyen</div>`}`}</div>
          <svg width=${TW} height=${SC}><${Scale} r=${r} px=${px} cal=${cal} win=${win}/></svg></div>
        <div class="hr"><div class="hl railc" style=${{ width: tableW, height: RL }}>${d.resource.photo && html`<img class="pic" src=${d.resource.photo} alt="" width=${moy ? 46 : 28} height=${moy ? 46 : 28}/>`}<button onClick=${() => { ui.view = 'moyen'; paint(); }} title="Voir le planning du moyen"><b>${d.resource.name}</b>${moy ? html`<small>Occupation, tous projets</small>` : ''}</button>${conf.length ? html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>` : ''}</div>
          <svg class=${'railsvg layer ' + (moy ? '' : 'ro')} style="position:static" width=${TW} height=${RL}><${Defs}/><${Rail} d=${d} cal=${cal} conf=${conf} r=${r} px=${px} h=${RL} focus=${single && single.id} sel=${ui.sel && ui.sel.id} inter=${moy}/></svg></div></div>
      <div class="body" style="position:relative" onPointerMove=${this.hover} onPointerLeave=${this.hover}>
        <svg class="layer" style=${{ left: tableW }} width=${TW} height=${bodyH} onPointerDown=${this.down}><${Back} r=${r} px=${px} cal=${cal} h=${bodyH} win=${win}/>
          ${!moy && html`<${Links} rows=${rows} r=${r} px=${px} cal=${cal} inter hot=${ui.sel}/>`}<${Bars} rows=${rows} r=${r} px=${px} cal=${cal} badIds=${bad} inter/>
          ${from && html`<path d=${`M${from[0]},${from[1]}L${dr.x},${dr.y}`} stroke="#0b63a5" stroke-width="2" stroke-dasharray="5 4" fill="none" pointer-events="none"/>`}</svg>
        ${rows.map(q => { const t = q.t; if (q.add) return html`<${AddRow} key=${q.key} pid=${q.p.id} w=${tableW} parent=${q.add}/>`; if (!t) { const s = E.span(cal, q.p), n = q.lane && q.p.tasks.reduce((a, x) => a + (x.moyen ? x.dur : 0), 0); return html`<div key=${q.key} class="row proj"><div class="cells" style=${{ width: tableW }}>${q.proj ? html`<button class="ico" style="width:26px" aria-label="Plier ou déplier" onClick=${() => fold(q.p.id)}>${ui.collapsed.has(q.p.id) ? '▸' : '▾'}</button>` : html`<span style="width:12px"/>`}<${Pic} p=${q.p} s=${24} style=${{ marginRight: '8px' }}/><button class="linkb c name" style="color:inherit" onClick=${() => { ui.view = q.p.id; ui.sel = null; paint(); }} title="Ouvrir ce projet">${q.p.name}</button>${q.lane ? html`<span class="c r num" style="width:86px;padding-right:10px">${pl(n, 'jour')}</span>` : full && s ? html`<span class="c num" style="width:112px;padding-left:7px">${num(s.start)}</span><span class="c r num" style="width:50px;padding-right:7px">${cal.count(s.start, s.end)}</span>${wide && html`<span class="c num" style="width:112px;padding-left:7px">${num(s.end)}</span>`}<span style="width:48px"/>` : ''}</div><div class="track"/></div>`; }
          return html`<div key=${q.key} data-row=${t.id} class=${'row' + (q.macro ? ' macro' : q.child ? ' child' : '') + (sel.has(t.id) || (ui.sel && ui.sel.id === t.id) ? ' sel' : '') + (ui.drop === t.id ? ' drop' : '')}><div class="cells" style=${{ width: tableW }} onPointerDown=${e => { if (e.button) return; if (e.ctrlKey || e.shiftKey) { e.preventDefault(); return selectMore(t.id, e.shiftKey); } if (e.target.closest('.hov') && sel.has(t.id)) return; if (!ui.sel || ui.sel.id !== t.id || ui.multi.size) { ui.reveal = t.id; select(t.id); } }} onClickCapture=${e => { if (e.ctrlKey || e.shiftKey) { e.preventDefault(); e.stopPropagation(); } }} onfocusin=${e => { if (e.target.matches('input') && (!ui.sel || ui.sel.id !== t.id)) { ui.reveal = t.id; select(t.id); } }}><span class="grip" title="Glisser pour réordonner" onPointerDown=${e => { if (!e.ctrlKey && !e.shiftKey && !e.button) this.grip(e, q); }} style=${ui.view === 'all' ? 'width:26px' : ''}>⠿</span>
            ${q.macro && html`<button class="ico chev" aria-expanded=${!q.folded} aria-label=${(q.folded ? 'Déplier ' : 'Replier ') + t.name} title=${q.folded ? 'Déplier' : 'Replier'} onClick=${() => fold(t.id)}>${q.folded ? '▸' : '▾'}</button>`}
            <div class="c name">${html`<span class="hov">${q.child ? html`<button class="ico" title="Sortir de la macro-activité (Alt + ←)" aria-label="Sortir de la macro-activité" onClick=${() => outdent(orMulti(t.id))}>⇤</button>` : html`${!q.macro && above(q.p, t) && html`<button class="ico" title="Ranger dans l’activité du dessus (Alt + →)" aria-label="Ranger dans l’activité du dessus" onClick=${() => indent(orMulti(t.id))}>⇥</button>`}<button class="ico" title="Ajouter une sous-activité" aria-label=${'Ajouter une sous-activité à ' + t.name} onClick=${() => openAdd(t.id)}>+</button>`}</span>`}<${Field} key="n" value=${t.name} title=${t.name} aria-label="Nom" set=${v => onTask(t.id, x => { x.name = v; }, 'n' + t.id)}/></div>
            ${full && html`<div class="c" style="width:112px"><${Field} key="s" type="date" value=${t.start} aria-label="Début" set=${v => setStart(t.id, E.fromISO(v))}/></div> ${q.macro ? html`<div class="c num r" style="width:50px;padding-right:7px" title="Durée calculée d’après les sous-activités">${t.dur}</div>` : html`<div class="c num" style="width:50px"><${Field} key="d" type="number" min="0" value=${t.dur} aria-label="Durée en jours ouvrés" title="Jours ouvrés (0 = jalon)" set=${v => onTask(t.id, x => { x.dur = v; })}/></div>`}${wide && html`<div class="c" style="width:112px"><${Field} key="e" type="date" value=${E.toISO(E.E(cal, t))} aria-label="Fin" title="Changer la fin décale le début, la durée ne change pas" set=${v => setEnd(t.id, E.fromISO(v))}/></div>`}<div class="c" style="width:48px;text-align:center">${t.dur ? html`<${Toggle} on=${q.macro ? q.kids.every(k => k.moyen || !k.dur) : t.moyen} mix=${q.macro && q.kids.some(k => k.moyen)} label=${q.macro ? 'Toutes les sous-activités occupent ' + d.resource.name : 'Occupe ' + d.resource.name} set=${v => setMoyen(t.id, v)}/>` : ''}</div>`}</div><div class="track"/></div>`; })}
        ${single && html`<${AddRow} key=${'add' + single.id} pid=${single.id} w=${tableW} drop=${ui.drop === 'end'}/>`}
        ${moy && !rows.length && html`<div style="padding:22px 14px;color:var(--soft);position:sticky;left:0;width:520px">Aucune activité n’occupe encore ${d.resource.name}. Dans un projet, activez la colonne « Moyen » sur les activités concernées.</div>`}
      </div></div></div>`;
  }
}
function AddRow({ pid, w, drop, parent }) {
  const [v, set] = useState(''), [i, setI] = useState(null), [shut, setShut] = useState(true), ref = useRef(), box = useRef();
  const list = shut || (!v.trim() && i == null) ? [] : E.suggest(E.library(rep.doc), v, 8), cur = i != null ? Math.min(i, list.length - 1) : list[0] && v.trim() && E.plain(list[0].name) === E.plain(v) ? 0 : -1;   // nom identique : proposé d'office
  const go = m => { const n = m ? m.name : v.trim(); if (n) { addTask(pid, n, m, parent); set(''); setI(null); setShut(true); } };
  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shut) { setShut(false); setI(0); return; } const d = e.key === 'ArrowDown' ? 1 : -1, k = cur + d; setI(k < 0 || k >= list.length ? -1 : k); }
    else if (e.key === 'Enter') { e.preventDefault(); go(cur >= 0 ? list[cur] : null); } else if (e.key === 'Escape') { e.stopPropagation(); if (list.length) { setShut(true); setI(null); } else { set(''); e.target.blur(); if (parent) { ui.addTo = null; paint(); } } }
  }; useEffect(() => { if (parent) ref.current.focus(); }, []);
  useLayoutEffect(() => { const b = box.current; if (!b) return; const r = ref.current.getBoundingClientRect(), h = b.offsetHeight, below = innerHeight - r.bottom - 10; b.style.left = r.left + 'px'; b.style.top = (h <= below || r.top < h ? r.bottom + 3 : r.top - h - 3) + 'px'; });
  return html`<div class=${'addrow row' + (drop ? ' drop' : '') + (parent ? ' sub' : '')}><div class="cells" style=${{ width: w }}><input type="text" id=${parent ? 'addsub' : 'addtask'} ref=${ref} autocomplete="off" role="combobox" aria-expanded=${list.length > 0} aria-controls="sugg" aria-activedescendant=${cur >= 0 ? 'sg' + cur : null} placeholder=${parent ? 'Sous-activité, puis Entrée' : 'Ajouter une activité, puis Entrée'} value=${v} onInput=${e => { set(e.target.value); setI(null); setShut(false); }} onKeyDown=${key} onBlur=${() => { setShut(true); setI(null); if (parent && !ref.current.value.trim()) setTimeout(() => { if (ui.addTo === parent && document.activeElement !== ref.current) { ui.addTo = null; paint(); } }, 150); }}/>${w > 300 && html`<label title="Crée un lien avec la dernière activité de la liste"><input type="checkbox" checked=${ui.chain} onChange=${e => { ui.chain = e.target.checked; paint(); }}/>liée à la précédente</label>`}</div>
    ${list.length > 0 && html`<div class="menu sugg" ref=${box}><div role="listbox" id="sugg" aria-label="Activités enregistrées">${list.map((m, k) => html`<button key=${m.key} id=${'sg' + k} role="option" tabindex="-1" aria-selected=${k === cur} class=${k === cur ? 'on' : ''} onPointerDown=${e => { e.preventDefault(); go(m); }}><span class="nm">${m.name}<small>${m.src.slice(0, 2).join(', ')}${m.src.length > 2 ? ` et ${pl(m.src.length - 2, 'autre')}` : ''}${m.notes ? (m.src.length ? ', ' : '') + 'avec notes' : ''}</small></span><span class="num">${m.dur ? pl(m.dur, 'jour') : 'jalon'}</span><i class=${m.moyen ? 'rl on' : 'rl'} title=${m.moyen ? 'Occupe ' + rep.doc.resource.name : ''}/></button>`)}</div><div class="hint">${cur >= 0 ? 'Entrée pour reprendre cette activité, Échap pour fermer' : '↓ pour choisir, Entrée pour une nouvelle activité'}</div></div>`}</div>`;
}

/* ---------- panneau d'une activité ---------- */
function Inspector({ conf }) {
  const x = find(D(), ui.sel.id); if (!x) return null; const { p, t } = x, sub = E.kids(p, t.id), mac = sub.length > 0, tops = p.tasks.filter(q => !q.parent && q.id !== t.id), d = D(), cal = E.calendar(d.settings), mine = conf.filter(c => c.a.t.id === t.id || (c.b && c.b.t.id === t.id)), suc = p.tasks.filter(q => q.preds.some(l => l.id === t.id)), can = p.tasks.filter(q => q.id !== t.id && !t.preds.some(l => l.id === q.id) && !E.wouldLoop(p, q.id, t.id));
  const free = t.moyen && t.dur && mine.length ? E.nextFree(cal, d, p, t, E.S(t)) : null, pl1 = (id, f) => onTask(t.id, q => { f(q.preds.find(l => l.id === id)); });
  return html`<aside class="insp" key=${t.id}><div class="hd"><${Pic} p=${p}/><span class="grow">${p.name}</span><button class="ico" aria-label="Fermer" onClick=${() => select(null)}>✕</button></div>
    <label>${mac ? 'Macro-activité' : t.parent ? 'Sous-activité' : 'Activité'}<${Field} value=${t.name} set=${v => onTask(t.id, q => { q.name = v; }, 'n' + t.id)}/></label>
    <div><div class="two eq"><label>${t.dur ? 'Début' : 'Date'}<${Field} type="date" value=${t.start} set=${v => setStart(t.id, E.fromISO(v))}/></label>${t.dur > 0 && html`<label title="Changer la fin décale le début, la durée ne change pas">Fin<${Field} type="date" value=${E.toISO(E.E(cal, t))} set=${v => setEnd(t.id, E.fromISO(v))}/></label>`}</div>
      <div class="durl">${mac ? html`<span class="fld" style="align-self:start">${pl(t.dur, "jour")}</span>` : html`<label>Jours ouvrés<${Field} type="number" min="0" value=${t.dur} set=${v => onTask(t.id, q => { q.dur = v; })}/></label>`}<span class="fld">${t.dur ? html`Du ${fmt(E.S(t), 'l')}<br/>au ${fmt(E.E(cal, t), 'l')}` : 'Jalon (durée 0), placé en fin de journée'}</span></div></div>
    ${mac && html`<div><div class="fld">${pl(sub.length, 'sous-activité')}. Les dates et l’avancement en découlent ; déplacer la macro-activité les déplace toutes.</div>${sub.map(q => html`<div key=${q.id} style="padding:3px 0"><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}</button></div>`)}</div>`}
    ${!mac && tops.length > 0 && html`<label>Fait partie de<select value=${t.parent} onChange=${e => setParent(t.id, e.target.value)}><option value="">Aucune macro-activité</option>${tops.map(q => html`<option value=${q.id} selected=${q.id === t.parent}>${q.name || 'Sans nom'}</option>`)}</select></label>`}
    ${t.dur > 0 && html`<label class="ckl"><${Toggle} on=${mac ? sub.every(k => k.moyen || !k.dur) : t.moyen} mix=${mac && sub.some(k => k.moyen)} label=${'Occupe ' + d.resource.name} set=${v => setMoyen(t.id, v)}/>${mac ? 'Toutes occupent' : 'Occupe'} ${d.resource.name}</label>`}
    ${mine.length > 0 && html`<div class="note">${mine.map(c => { const o = c.b ? (c.a.t.id === t.id ? c.b : c.a) : null; return html`<div key=${c.key}>${o ? html`Conflit avec <b>${o.p.name}</b> (${o.t.name})` : html`Moyen indisponible${c.closure.label ? ' : ' + c.closure.label : ''}`}, du ${fmt(c.start, 's')} au ${fmt(c.end)}</div>`; })}<button class="btn small" onClick=${() => { setStart(t.id, free); ui.reveal = t.id; paint(); }}>Placer au prochain créneau libre, le ${fmt(free)}</button></div>`}
    ${t.dur > 0 && html`<label>Avancement : ${t.done} %<input type="range" min="0" max="100" step="5" disabled=${mac} value=${t.done} style="width:100%" onInput=${e => { const v = +e.target.value; onTask(t.id, q => { q.done = v; }, 'a' + t.id); }}/></label>`}
    <div><div class="fld">Vient après</div>${t.preds.map(l => { const q = p.tasks.find(z => z.id === l.id); return q && html`<div key=${l.id} class=${'lnk' + (ui.sel.link === l.id ? ' hot' : '')}><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}</button><button class="ico" aria-label="Retirer ce lien" title="Retirer ce lien" onClick=${() => delLink(t.id, l.id)}>✕</button><div class="r2"><select value=${l.type} onChange=${e => { const v = e.target.value; pl1(l.id, k => { k.type = v; }); }}><option value="FS">quand elle est finie</option><option value="SS">dès qu’elle commence</option></select><${Field} type="number" min="-200" max="500" value=${l.lag} title="Délai en jours ouvrés" aria-label="Délai" set=${v => pl1(l.id, k => { k.lag = v; })}/><span>jours</span></div></div>`; })}
      ${can.length > 0 && html`<select value="" aria-label="Ajouter un lien" onChange=${e => { const v = e.target.value; e.target.value = ''; if (v) { addLink(v, t.id); select(t.id); } }}><option value="">Ajouter un lien…</option>${can.map(q => html`<option value=${q.id}>${q.name || 'Sans nom'}</option>`)}</select>`}</div>
    ${suc.length > 0 && html`<div><div class="fld">Vient avant</div>${suc.map(q => html`<div key=${q.id} style="padding:3px 0"><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}</button></div>`)}</div>`}
    <label>Notes<${Field} area value=${t.notes} set=${v => onTask(t.id, q => { q.notes = v; }, 'o' + t.id)}/></label>
    <div class="acts"><button class="btn small" onClick=${() => dupTask(t.id)}>Dupliquer</button>${!t.parent && html`<button class="btn small" onClick=${() => openAdd(t.id)}>Ajouter une sous-activité</button>`}${mac && html`<button class="btn small" title="Supprime la macro-activité et garde ses sous-activités" onClick=${() => delTask(t.id, true)}>Dégrouper</button>`}<button class="btn small danger" onClick=${() => delTask(t.id)}>${mac ? 'Tout supprimer' : 'Supprimer'}</button></div></aside>`;
}

function MultiPanel({ ids }) {
  const d = D(), cal = E.calendar(d.settings), xs = ids.map(id => find(d, id)), a = Math.min(...xs.map(x => E.S(x.t))), b = Math.max(...xs.map(x => E.E(cal, x.t))), lv = xs.filter(x => x.t.dur), on = lv.filter(x => (isMacro(x.p, x.t) ? E.kids(x.p, x.t.id).every(k => k.moyen || !k.dur) : x.t.moyen)).length;
  return html`<aside class="insp multi"><div class="hd"><b class="grow">${pl(ids.length, 'activité')} sélectionnées</b><button class="ico" aria-label="Fermer" onClick=${() => select(null)}>✕</button></div><div class="fld">Du ${fmt(a, 'l')}<br/>au ${fmt(b, 'l')}</div>
    <div class="stack"><div class="fld">Hiérarchie</div><button class="btn" onClick=${() => indent(ids)}><i>⇥</i>Ranger dans l’activité du dessus</button><button class="btn" disabled=${!xs.some(x => x.t.parent)} onClick=${() => outdent(ids)}><i>⇤</i>Sortir de la macro-activité</button><button class="btn" onClick=${() => groupSel(ids)}><i>▾</i>Regrouper dans une nouvelle macro</button></div>
    ${lv.length > 0 && html`<label class="ckl"><${Toggle} on=${on === lv.length} mix=${on > 0} label=${'Occupent ' + d.resource.name} set=${v => moyenMany(ids, v)}/>Occupent ${d.resource.name}</label>`}
    <div class="fld">Glissez l’une des barres, ou utilisez ← et →, pour les déplacer ensemble.</div><div class="acts"><button class="btn small danger" onClick=${() => delMany(ids)}>Supprimer la sélection</button></div></aside>`;
}

/* ---------- bas de la vue Moyen ---------- */
function Lower({ conf }) {
  const d = D(), cal = E.calendar(d.settings), T = E.today(), bk = E.bookings(cal, d), seq = [...bk.map(b => ({ b, start: b.start, end: b.end })), ...E.closuresOf(d).map(c => ({ c: c.c, start: c.start, end: c.end }))].filter(q => q.end >= T).sort((a, b) => a.start - b.start), rows = []; let cur = cal.next(T);
  for (const q of seq) { if (q.start > cur) { const n = cal.count(cur, q.start - 1); if (n) rows.push({ free: n, s: cur, e: cal.prev(q.start - 1) }); } rows.push(q); cur = Math.max(cur, cal.next(q.end + 1)); }
  const go = t => { ui.sel = { id: t.id }; goTo(E.S(t), .3); paint(); };
  const shift = (b) => { const day = E.nextFree(cal, d, b.p, b.t, b.start); return html`<button class="btn small" onClick=${() => { setStart(b.t.id, day); ui.sel = { id: b.t.id }; goTo(day, .4); }}>${b.p.name} au ${fmt(day, 's')}</button>`; };
  const upC = (id, f) => act(x => { const c = x.resource.closures.find(k => k.id === id); if (!c) return false; f(c); if (c.end < c.start) c.end = c.start; });
  return html`<div class="low"><section><h3>${conf.length ? pl(conf.length, 'conflit') : 'Conflits'}</h3>${!conf.length && html`<p>Aucun : ${d.resource.name} n’est jamais demandé par deux projets le même jour.</p>`}
      ${conf.map(c => html`<div class="conf" key=${c.key}><div class="when">${c.start === c.end ? fmt(c.start, 'l') : `${fmt(c.start, 's')} au ${fmt(c.end)}`}, ${wd(c.days)}</div><div><button class="linkb" onClick=${() => go(c.a.t)}>${c.a.p.name} : ${c.a.t.name}</button></div><div>${c.b ? html`<button class="linkb" onClick=${() => go(c.b.t)}>${c.b.p.name} : ${c.b.t.name}</button>` : html`Indisponible${c.closure.label ? ' : ' + c.closure.label : ''}`}</div><div class="acts" title="Place l’activité sur le premier créneau libre du moyen"><span style="align-self:center;color:var(--soft)">Décaler</span>${shift(c.a)}${c.b && shift(c.b)}</div></div>`)}</section>
    <section><h3>Ordre de passage</h3>${!rows.length && html`<p>Aucune réservation à venir.</p>`}<table class="order"><tbody>${rows.map((q, i) => q.free ? html`<tr class="free" key=${'f' + i}><td class="d">${fmt(q.s, 's')}</td><td>Libre, ${pl(q.free, 'jour')}</td></tr>` : html`<tr key=${q.b ? q.b.t.id : q.c.id}><td class="d">${fmt(q.start, 's')} au ${fmt(q.end, 's')}</td><td>${q.b ? html`<span class="chip" style=${{ background: col(q.b.p) }}/><button class="linkb" style="display:inline;white-space:normal" onClick=${() => go(q.b.t)}>${q.b.p.name}</button> ${q.b.t.name}` : html`Indisponible${q.c.label ? ' : ' + q.c.label : ''}`}</td></tr>`)}<tr class="free"><td class="d">${fmt(cur, 's')}</td><td>Libre ensuite</td></tr></tbody></table></section>
    <section><h3>Indisponibilités</h3>${!d.resource.closures.length && html`<p style="margin-bottom:8px">Maintenance, étalonnage, fermeture : notez ici les périodes où le moyen ne peut pas servir.</p>`}${d.resource.closures.map(c => html`<div class="clos" key=${c.id}><${Field} value=${c.label} placeholder="Motif" aria-label="Motif" set=${v => upC(c.id, k => { k.label = v; })}/><button class="ico" aria-label="Supprimer" onClick=${() => act(x => { x.resource.closures = x.resource.closures.filter(k => k.id !== c.id); })}>✕</button><div class="ds"><${Field} type="date" value=${c.start} aria-label="Du" set=${v => upC(c.id, k => { const n = E.fromISO(k.end) - E.fromISO(k.start); k.start = v; k.end = E.toISO(E.fromISO(v) + n); })}/><${Field} type="date" value=${c.end} aria-label="Au" set=${v => upC(c.id, k => { k.end = v; })}/></div></div>`)}<button class="btn small" style="margin-top:9px" onClick=${() => act(x => { x.resource.closures.push({ id: E.uid(), label: '', start: E.toISO(cal.next(T)), end: E.toISO(cal.next(T)) }); })}>Ajouter une période</button></section></div>`;
}

/* ---------- menus et réglages ---------- */
function Menu() {
  const m = ui.menu, close = () => { ui.menu = null; paint(); }, I = (l, f, o = {}) => html`<button class=${o.c || ''} disabled=${o.off} onClick=${() => { ui.menu = null; f(); paint(); }}>${l}</button>`, p = m.data && getP(rep.doc, m.data); let c;
  if (m.kind === 'export') c = html`${I('Image (PNG)', exportPNG)}${I('Imprimer ou PDF', printView)}${I('Tableau pour Excel (CSV)', exportCSV)}`;
  else if (m.kind === 'photo') c = html`${I('Changer la photo…', () => pickPhoto('moyen'))}${I('Retirer la photo', () => setPhoto('moyen', ''), { c: 'danger' })}`;
  else if (m.kind === 'color') c = html`${I(p.photo ? 'Changer la photo…' : 'Ajouter une photo…', () => pickPhoto(p.id))}${p.photo && I('Retirer la photo', () => setPhoto(p.id, ''), { c: 'danger' })}<hr/><div class="sw">${PAL.map((k, i) => html`<button title=${NAMES[i]} aria-label=${NAMES[i]} style=${{ background: k }} onClick=${() => { act(d => { getP(d, p.id).color = i; }); close(); }}/>`)}</div>`;
  else if (m.kind === 'proj') { const i = rep.doc.projects.indexOf(p); c = html`${I('Dupliquer le projet', () => dupProject(p.id))}${I('Resserrer les activités liées', () => { if (!act(d => { E.propagate(E.calendar(d.settings), getP(d, p.id), true); })) toast('Les activités liées s’enchaînent déjà au plus tôt.'); })}<hr/>${I('Monter dans la liste', () => moveProject(p.id, -1), { off: i === 0 })}${I('Descendre dans la liste', () => moveProject(p.id, 1), { off: i === rep.doc.projects.length - 1 })}<hr/>${I('Supprimer le projet', () => delProject(p.id), { c: 'danger' })}`; }
  else c = html`${I(share ? 'Ouvrir un autre dossier…' : 'Enregistrer dans un dossier partagé…', () => { if (!me) ui.dlg = 'who'; else connect(); }, { off: !canShare })}${share && I('Synchroniser maintenant', () => share.sync())}${recents().some(q => q !== ui.space) && html`<hr/><div class="mh">Plannings récents</div>${recents().filter(q => q !== ui.space).map(q => html`<button key=${q.id} class="rec" title=${spaceInfo(q)} onClick=${() => { ui.menu = null; if (!me) me = ui.users[0] || ''; connect(q.handle); }}>${q.title || q.handle.name}<small>${spaceInfo(q)}</small></button>`)}`}<hr/>${I('Télécharger une copie', saveCopy)}${I('Restaurer une sauvegarde…', restore)}<hr/>${I('Activités enregistrées', () => { ui.dlg = 'lib'; })}${I('Réglages', () => { ui.dlg = 'set'; })}`;
  const up = m.kind === 'file'; return html`<div class="veil" onPointerDown=${close}/><div class="menu" style=${up ? { left: m.x, bottom: innerHeight - m.up + 4 } : { left: Math.min(m.x, innerWidth - 240), top: m.y }}>${c}</div>`;
}
function Dialog() {
  const ref = useRef(); useEffect(() => { ref.current.showModal(); }, []); const close = () => { ui.dlg = null; paint(); }, d = rep.doc, s = d.settings, [n, setN] = useState(me);
  if (ui.dlg === 'who') return html`<dialog ref=${ref} class="dlg" onCancel=${close}><h2>Votre nom</h2><div class="f">Il indique à vos collègues qui a modifié le planning.<input value=${n} list="users2" autocomplete="off" onInput=${e => setN(e.target.value)} style="margin-top:8px"/><datalist id="users2">${(ui.users || []).map(u => html`<option value=${u}/>`)}</datalist></div><div class="end"><button class="btn" onClick=${close}>Annuler</button><button class="btn pri" disabled=${!n.trim()} onClick=${() => { me = n.trim(); close(); connect(); }}>Choisir le dossier</button></div></dialog>`;
  return html`<dialog ref=${ref} class="dlg" onCancel=${close}><h2>Réglages du planning</h2><div class="f">Nom du moyen partagé<${Field} value=${d.resource.name} set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/></div>
    <div class="f">Jours travaillés<div class="days" style="margin-top:5px">${D1.map((l, i) => html`<button class=${s.workdays.includes(i) ? 'on' : ''} aria-pressed=${s.workdays.includes(i)} aria-label=${DL[i]} onClick=${() => act(x => { const w = new Set(x.settings.workdays); w.has(i) ? w.delete(i) : w.add(i); if (!w.size) return false; x.settings.workdays = [...w].sort(); })}>${l}</button>`)}</div></div>
    <label class="ckl"><input type="checkbox" checked=${s.holidays} onChange=${e => { const v = e.target.checked; act(x => { x.settings.holidays = v; }); }}/>Ne pas travailler les jours fériés français</label>
    ${share && html`<div class="f" style="margin-top:14px">Votre nom<${Field} value=${me} set=${v => { if (v.trim()) { me = v.trim(); share.user = me; saveUser(); share.touched(); } }}/></div>`}
    <p style="color:var(--soft)">Changer les jours travaillés recalcule les dates de toutes les activités, pour tout le monde.</p><div class="end"><span class="grow" style="color:var(--soft);align-self:center">Planwil __VERSION__</span><button class="btn pri" onClick=${close}>Fermer</button></div></dialog>`;
}

/* Base d'activités : ce qui est proposé à la saisie */
function LibDialog({ close }) {
  const ref = useRef(), [q, setQ] = useState(''); useEffect(() => { ref.current.showModal(); }, []); const all = E.library(rep.doc), hid = all.filter(m => m.hidden).length, list = E.suggest(all, q, 1000);
  const hide = m => act(d => { const b = d.library.find(x => E.libKey(x) === m.key); if (b) b.hidden = true; else d.library.push({ name: m.name, dur: m.dur, moyen: m.moyen, notes: m.notes, src: m.src[0] || '', hidden: true }); });
  return html`<dialog ref=${ref} class="dlg wide" onCancel=${close}><h2>Activités enregistrées</h2><p style="color:var(--soft);margin:0 0 12px">Planwil les propose quand vous ajoutez une activité. La liste se remplit toute seule et garde les activités supprimées. Elle est commune à tous les utilisateurs de ce planning.</p>
    <input value=${q} placeholder="Rechercher" aria-label="Rechercher" onInput=${e => setQ(e.target.value)}/>
    <div class="libl">${!list.length ? html`<p>${q ? 'Aucune activité ne correspond.' : 'Rien pour l’instant : ajoutez des activités à vos projets.'}</p>` : html`<table class="order"><tbody>${list.map(m => html`<tr key=${m.key}><td><b>${m.name}</b><div class="s">${m.src.join(', ')}</div></td><td class="d">${m.dur ? pl(m.dur, 'jour') : 'jalon'}</td><td>${m.moyen ? 'occupe le moyen' : ''}</td><td class="s">${m.n ? pl(m.n, 'activité') : 'plus utilisée'}</td><td><button class="ico" title="Ne plus proposer" aria-label=${'Ne plus proposer ' + m.name} onClick=${() => hide(m)}>✕</button></td></tr>`)}</tbody></table>`}</div>
    <div class="end">${hid > 0 && html`<button class="btn" style="margin-right:auto" onClick=${() => act(d => { d.library.forEach(b => { b.hidden = false; }); })}>Proposer à nouveau ${hid > 1 ? `les ${hid} masquées` : 'l’activité masquée'}</button>`}<button class="btn pri" onClick=${close}>Fermer</button></div></dialog>`;
}

/* ---------- écrans ---------- */
function Welcome() {
  const [n, setN] = useState(me), list = recents(), last = list[0], ok = n.trim() && !ui.busy, go = h => { me = n.trim(); saveUser(); connect(h); };
  return html`<div class="wel"><div/><div class="w" style="padding-bottom:20px"><h1><${Logo} s=${52}/>Planwil</h1><p>Planifiez vos projets et voyez d’un coup d’œil qui occupe le moyen que vous partagez.</p></div>
    <svg class="railart" width="100%" height="62" aria-hidden="true"><rect width="100%" height="62" fill="#22343d"/>${[[6, 15, 0], [22, 11, 2], [34, 20, 1], [57, 9, 3], [70, 17, 5]].map(([x, w, c]) => html`<rect x=${x + '%'} y="13" width=${w + '%'} height="36" rx="4" fill=${PAL[c]}/>`)}</svg>
    <div class="w" style="padding-top:26px">${canShare ? html`<label>Votre nom, visible par vos collègues<input value=${n} list="users" autocomplete="off" onInput=${e => setN(e.target.value)} onChange=${() => { if (n.trim()) { me = n.trim(); saveUser(); } }} placeholder="Prénom Nom"/><datalist id="users">${ui.users.map(u => html`<option value=${u}/>`)}</datalist></label>
      ${last && html`<h2>Plannings récents</h2><ul class="recl">${list.map(q => html`<li key=${q.id}><button class="open" disabled=${!ok} onClick=${() => go(q.handle)}>${q.photo && html`<img class="pic" src=${q.photo} alt="" width="34" height="34"/>`}<b>${q.title || q.handle.name}</b><span>${spaceInfo(q)}</span></button>${q.at && html`<span class="when">${ago(q.at)}</span>`}<button class="ico" title="Retirer de la liste (le dossier n’est pas supprimé)" aria-label=${'Retirer ' + (q.title || q.handle.name) + ' de la liste'} onClick=${() => forget(q)}>✕</button></li>`)}</ul>`}
      <div class="acts"><button class=${'btn' + (last ? '' : ' pri')} disabled=${!ok} onClick=${() => go()}>${last ? 'Choisir un autre dossier' : 'Choisir le dossier partagé'}</button><button class="btn" onClick=${() => demo(true)}>Essayer avec un exemple</button></div>
      <p style="margin-top:16px;font-size:13px">Tous ceux qui choisissent le même dossier travaillent sur le même planning. Planwil y crée un sous-dossier « ${S.SUB} ». Quand le navigateur demande l’autorisation de modifier ce dossier, acceptez.</p>` : html`<p class="err">Ce navigateur ne sait pas enregistrer dans un dossier partagé. Ouvrez Planwil.html avec Microsoft Edge ou Google Chrome.</p><button class="btn" onClick=${() => demo(true)}>Essayer avec un exemple</button>`}${ui.err && html`<p class="err">${ui.err}</p>`}</div></div>`;
}
function Title({ d, conf, cal }) {
  const p = getP(d, ui.view), ref = useRef(); useLayoutEffect(() => { if (ui.focusTitle && p) { ui.focusTitle = false; const i = ref.current.querySelector('input'); i.focus(); i.select(); } });
  if (!p) return html`<div class="title">${ui.view === 'moyen' ? html`<button class="colorb ph" aria-label="Photo du moyen" title=${d.resource.photo ? 'Photo du moyen' : 'Ajouter une photo'} onClick=${e => d.resource.photo ? openMenu(e, 'photo', 'moyen') : pickPhoto('moyen')}>${d.resource.photo ? html`<img src=${d.resource.photo} alt=""/>` : html`<${IcoPic}/>`}</button><${Field} key="res" value=${d.resource.name} aria-label="Nom du moyen" title="Cliquer pour renommer le moyen" set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/>` : html`<strong>Tous les projets</strong>`}<span class="meta">${pl(d.projects.length, 'projet')}${conf.length ? ', ' + pl(conf.length, 'conflit') : ''}</span></div>`;
  const s = E.span(cal, p); return html`<div class="title" ref=${ref}><button class="colorb" style=${{ background: col(p), color: txt(p) }} aria-label="Photo et couleur du projet" title="Photo et couleur du projet" onClick=${e => openMenu(e, 'color', p.id)}>${p.photo ? html`<img src=${p.photo} alt=""/>` : html`<${IcoPic}/>`}</button><${Field} key=${p.id} value=${p.name} aria-label="Nom du projet" title="Cliquer pour renommer" set=${v => v.trim() && act(x => { getP(x, p.id).name = v.trim(); }, 'p' + p.id)}/><button class="ico" aria-label="Actions du projet" title="Actions du projet" onClick=${e => openMenu(e, 'proj', p.id)}>•••</button><span class="meta">${s ? `${fmt(s.start, 's')} au ${fmt(s.end)}, ${wd(cal.count(s.start, s.end))}, fait à ${E.progress(p)} %` : ''}</span></div>`;
}
const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : 'le ' + fmt(Math.floor(at / 86400000), 's'); };
class App extends Component {
  constructor() { super(); root = this; }
  render() {
    if (ui.screen === 'boot') return null; if (ui.screen === 'welcome') return html`<${Welcome}/>`;
    const d = D(), cal = E.calendar(d.settings), conf = E.conflicts(cal, d), le = share && share.lastEdit(), go = v => { ui.view = v; if (ui.sel && v !== 'moyen' && v !== 'all') { const f = find(d, ui.sel.id); if (!f || f.p.id !== v) ui.sel = null; } paint(); }, cp = p => conf.filter(c => c.a.p === p || (c.b && c.b.p === p)).length, empty = !d.projects.length;
    const st = { demo: ['Non enregistré', canShare ? 'Cliquez pour choisir un dossier' : 'Mode essai'], saving: ['Enregistrement…', ui.folder], saved: ['Enregistré', ui.folder], error: ['Non synchronisé', (ui.err || '') + ' Vos modifications sont gardées sur ce poste.'] }[ui.status];
    return html`<div class="app"><nav class="side"><div class="brand"><${Logo}/>Planwil</div>
      <button class=${'nav' + (ui.view === 'moyen' ? ' on' : '')} onClick=${() => go('moyen')}>${d.resource.photo ? html`<img class="pic" src=${d.resource.photo} alt="" width="24" height="24"/>` : html`<span class="chip rail"/>`}<span class="n">${d.resource.name}</span>${conf.length > 0 && html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>`}</button>
      <button class=${'nav' + (ui.view === 'all' ? ' on' : '')} onClick=${() => go('all')}><span class="chip all"/><span class="n">Tous les projets</span></button>
      <h2>Projets</h2><div class="plist">${d.projects.map(p => html`<button key=${p.id} class=${'nav' + (ui.view === p.id ? ' on' : '')} title=${p.name} onClick=${() => go(p.id)}><${Pic} p=${p} s=${24}/><span class="n">${p.name}</span>${cp(p) > 0 && html`<span class="badge">${cp(p)}</span>`}</button>`)}</div>
      <button class="nav add" onClick=${addProject}>+ Nouveau projet</button><div class="grow"/>
      <button class="sync" onClick=${e => openMenu(e, 'file')}><span class=${'dot ' + ui.status}/><span><b>${st[0]}</b>${st[1]}${le && ui.status === 'saved' ? html`<br/>${le.me ? 'Vous' : le.user}, ${ago(le.at)}` : ''}</span></button></nav>
      <main class="main">${empty ? html`<div class="empty"><h2>Votre planning est vide</h2><p>Créez un premier projet, listez ses activités, puis activez « Moyen » sur celles qui occupent le moyen partagé.</p><label>Nom du moyen partagé <span class="dlg"><${Field} value=${d.resource.name} set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/></span></label><div class="acts"><button class="btn pri" onClick=${addProject}>Créer un projet</button><button class="btn" onClick=${() => { const s = E.sample(); act(x => { x.resource = s.resource; x.projects = s.projects; }); ui.view = 'moyen'; ui.scrollTo = true; paint(); }}>Charger l’exemple</button><button class="btn" onClick=${restore}>Restaurer une sauvegarde…</button>${rep.undoStack.length > 0 && html`<button class="btn" onClick=${() => hist('undo')}>Annuler</button>`}</div></div>` : html`
        <div class="top"><${Title} d=${d} conf=${conf} cal=${cal}/>
          <div class="grp"><button disabled=${!rep.undoStack.length} title="Annuler (Ctrl+Z)" aria-label="Annuler" onClick=${() => hist('undo')}>↶</button><button disabled=${!rep.redoStack.length} title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onClick=${() => hist('redo')}>↷</button></div>
          <div class="grp" title="Échelle (Ctrl + molette)">${[['Jours', 34], ['Semaines', 14], ['Mois', 4]].map(([l, v]) => html`<button class=${Math.abs(ui.px - v) < .01 ? 'on' : ''} onClick=${() => zoomTo(v)}>${l}</button>`)}<button onClick=${fitAll}>Tout voir</button></div>
          <button class="btn" onClick=${() => goTo(E.today(), .2)}>Aujourd’hui</button>
          ${ui.view !== 'moyen' && html`<button class="btn" onClick=${() => { ui.full = !ui.full; ui.keep = { day: ui.r.a + scEl.scrollLeft / ui.px, cx: 0 }; paint(); }}>${ui.full ? 'Masquer les colonnes' : 'Afficher les colonnes'}</button>`}
          <button class="btn" onClick=${e => openMenu(e, 'export')}>Exporter</button></div>
        <div class="work"><div class="col"><${Gantt} conf=${conf}/>${ui.view === 'moyen' && html`<${Lower} conf=${conf}/>`}<div class="foot"><span><i class="k m"/>Occupe ${d.resource.name}</span><span><i class="k t"/>Ne l’occupe pas</span>${!ui.sel && html`<span>Glisser une barre la déplace, son bord droit change la durée${ui.view !== 'moyen' ? ', le rond crée un lien' : ''}. Maj + glisser entraîne la suite.${ui.view !== 'moyen' ? ' Ctrl ou Maj + clic sélectionne plusieurs lignes.' : ''}</span>`}</div></div>${ui.sel && !ui.press && (multi().length ? html`<${MultiPanel} ids=${multi()}/>` : html`<${Inspector} key=${ui.sel.id} conf=${conf}/>`)}</div>`}</main>
      ${ui.menu && html`<${Menu}/>`}${ui.crop && html`<${CropDialog}/>`}${ui.dlg === 'lib' ? html`<${LibDialog} close=${() => { ui.dlg = null; paint(); }}/>` : ui.dlg && html`<${Dialog} key=${ui.dlg}/>`}${ui.toast && html`<div class="toast" role="status">${ui.toast}</div>`}${ui.tip && html`<div class="tip" style=${{ left: Math.min(ui.tip.x + 14, innerWidth - 300), top: Math.min(ui.tip.y + 18, innerHeight - 90) }}><b>${ui.tip.b}</b>${ui.tip.l}${ui.tip.m && html`<br/>${ui.tip.m}`}${ui.tip.n && html`<br/>${ui.tip.n}`}</div>`}</div>`;
  }
}
window.addEventListener('keydown', e => {
  if (ui.screen !== 'app' || ui.dlg || ui.crop) return; const inF = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName), k = e.key.toLowerCase();
  if (e.altKey && ui.sel && ui.view !== 'moyen' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); if (inF) e.target.blur(); const m = orMulti(ui.sel.id); return e.key === 'ArrowRight' ? indent(m) : outdent(m); }
  if (e.key === 'Escape') { if (ui.menu) ui.menu = null; else ui.sel = null; return paint(); }
  if (inF && !/range|checkbox/.test(e.target.type)) return;
  if (e.ctrlKey && k === 'z' && !e.shiftKey) { e.preventDefault(); hist('undo'); } else if (e.ctrlKey && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); hist('redo'); }
  else if (!inF && multi().length) { const m = multi(); if (e.key === 'Delete') delMany(m); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); act(d => nudgeMany(d, m, e.key === 'ArrowLeft' ? -1 : 1)); } }
  else if (ui.sel && !inF) { const id = ui.sel.id; if (e.key === 'Delete') { if (ui.sel.link) delLink(id, ui.sel.link); else delTask(id); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); act(d => nudge(d, id, e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey)); } else if (e.ctrlKey && k === 'd') { e.preventDefault(); dupTask(id); } }
});
window.addEventListener('beforeunload', e => { if (share && share.dirty) { share.sync(); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && share) share.sync(); });
setInterval(() => { if (share && !ui.preview) paint(); }, 60000);
window.__planwil = { ui, get rep() { return rep; }, get share() { return share; } };
render(html`<${App}/>`, document.getElementById('app')); boot();
})();
