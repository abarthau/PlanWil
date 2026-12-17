(function () {
'use strict';
const E = window.Engine, S = window.Store, { html, render, useState, useEffect, useLayoutEffect, useRef, Component } = window.htmPreact;
const PAL = ['#1d5fc4', '#8a96a1', '#6bb0ec', '#7a55cc', '#e0930f', '#4a8428', '#8a5f3f', '#a83f8f'], NAMES = ['Bleu', 'Gris acier', 'Bleu clair', 'Violet', 'Ambre', 'Vert', 'Brun', 'Prune']   /* pas de rouge : il est réservé aux conflits */;
const TXT = ['#fff', '#15181b', '#15181b', '#fff', '#15181b', '#fff', '#fff', '#fff'];
const col = p => PAL[((p.color % 8) + 8) % 8], txt = p => TXT[((p.color % 8) + 8) % 8];
const mix = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k + parseInt(K.paper.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
const MS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], ML = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'], DL = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'], D1 = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const fmt = (d, o) => { const p = E.parts(d); return (o === 'l' ? DL[E.dow(d)] + ' ' : '') + (p.d === 1 ? '1er' : p.d) + ' ' + MS[p.m] + (o === 's' ? '' : ' ' + p.y); };
const num = d => { const p = E.parts(d); return String(p.d).padStart(2, '0') + '/' + String(p.m + 1).padStart(2, '0') + '/' + p.y; };
const pl = (n, w) => n + ' ' + w + (n > 1 ? 's' : ''), wd = n => n + (n > 1 ? ' jours ouvrés' : ' jour ouvré');
const RH = 34, SC = 44;
const meas = (() => { let c; const m = new Map(); return s => { let w = m.get(s); if (w == null) { c = c || Object.assign(document.createElement('canvas').getContext('2d'), {}); c.font = '12px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif'; m.set(s, w = c.measureText(s).width); } return w; }; })();

/* ---------- apparences ----------
   K : couleurs en cours. Le dessin du planning les lit directement ; la feuille de style les reçoit en variables. */
const BASE = { ink: '#15181b', soft: '#555d66', faint: '#8a939c', chrome: '#e9ecef', line: '#d5dade', hair: '#e9ecef', paper: '#ffffff', rail: '#15181b', railoff: '#23282d', railnow: '#ffffff', accent: '#1d5fc4', acbg: '#e4edfb', onacc: '#ffffff', bad: '#d3202e', badbg: '#fdecee', rowh: '#f6f8f9', proj: '#f1f3f5', sub: '#fafbfb', ctl: '#b3bbc2', mark: '#15181b', onbg: '#15181b', onfg: '#ffffff', tick: '#bac2c8', off: '#f1f3f5', side: '#e9ecef', sideink: '#15181b', sidesoft: '#555d66', sidehov: '#dde1e5', sideon: '#ffffff', sideacc: '#1d5fc4', crit: '#c2560a', tint: .2 };
const SKINS = {
  clair: { name: 'Clair', ...BASE },
  sombre: { name: 'Sombre', ...BASE, dark: true, ink: '#eceef0', soft: '#adb5bd', faint: '#808a94', chrome: '#2a2f34', line: '#3d444b', hair: '#2a2f34', paper: '#1b1f23', rail: '#08090a', railoff: '#181b1e', accent: '#7fb2ff', acbg: '#22364f', onacc: '#0a1c33', bad: '#ff6f7c', badbg: '#40212a', rowh: '#23282c', proj: '#272c31', sub: '#1f2327', ctl: '#6c757e', mark: '#dfe3e7', onbg: '#5b6772', tick: '#525a62', off: '#131619', side: '#131619', sideink: '#eceef0', sidesoft: '#adb5bd', sidehov: '#21262a', sideon: '#2e343a', sideacc: '#7fb2ff', crit: '#ffb454', tint: .42 },
  marine: { name: 'Marine', ...BASE, ink: '#10233c', soft: '#4d6079', faint: '#8595aa', chrome: '#e8eef6', line: '#d0dae7', hair: '#e6ecf4', rail: '#12304f', railoff: '#0d2641', accent: '#1d5fc4', acbg: '#e1ebfc', rowh: '#f4f7fc', proj: '#edf2f9', sub: '#f9fbfe', ctl: '#a9b8cc', mark: '#12304f', onbg: '#12304f', tick: '#b3c1d3', off: '#eff3f9', side: '#12304f', sideink: '#f2f6fb', sidesoft: '#b3c5da', sidehov: '#1d4269', sideon: '#2a5482', sideacc: '#9ecbff', crit: '#b5179e' },
  sable: { name: 'Sable', ...BASE, ink: '#33291c', soft: '#6f604b', faint: '#a09078', chrome: '#efe7d8', line: '#dfd3be', hair: '#efe8da', paper: '#fffdf8', rail: '#43372a', railoff: '#382d22', railnow: '#f0c987', accent: '#8a4b0f', acbg: '#f8ead3', rowh: '#faf5ea', proj: '#f6efe1', sub: '#fdf9f0', ctl: '#c5b59b', mark: '#43372a', onbg: '#43372a', tick: '#cbbb9f', off: '#f6f0e4', side: '#efe7d8', sideink: '#33291c', sidesoft: '#6f604b', sidehov: '#e4d9c4', sideon: '#fffdf8', sideacc: '#8a4b0f', crit: '#0f766e' },
  contraste: { name: 'Contraste élevé', ...BASE, ink: '#000000', soft: '#262626', faint: '#595959', chrome: '#ececec', line: '#767676', hair: '#b0b0b0', rail: '#000000', railoff: '#2b2b2b', railnow: '#ffe14a', accent: '#0033a8', acbg: '#fff1a6', bad: '#b00014', badbg: '#ffe3e6', rowh: '#f0f0f0', proj: '#e4e4e4', sub: '#ffffff', ctl: '#000000', mark: '#000000', onbg: '#000000', tick: '#000000', off: '#dedede', side: '#ffffff', sideink: '#000000', sidesoft: '#262626', sidehov: '#e0e0e0', sideon: '#fff1a6', sideacc: '#0033a8', crit: '#8a00c2', tint: .25 }
};
let K = SKINS.clair; const darkOS = window.matchMedia('(prefers-color-scheme: dark)');
const skinOf = id => SKINS[id] || (id === 'auto' && darkOS.matches ? SKINS.sombre : SKINS.clair);
function applySkin() { K = skinOf(ui.prefs.skin); const s = document.documentElement.style; for (const k in K) if (typeof K[k] === 'string' && k !== 'name') s.setProperty('--' + k, K[k]); s.colorScheme = K.dark ? 'dark' : 'light'; }
darkOS.addEventListener('change', () => { applySkin(); paint(); });

/* ---------- état ---------- */
let rep = new S.Replica('demo'), share = null, me = '';
const ui = { screen: 'boot', view: 'moyen', sel: null, px: 14, collapsed: new Set(), multi: new Set(), pick: new Set(), det: new Set(), full: true, chain: true, menu: null, dlg: null, toast: null, tip: null, preview: null, drag: null, status: 'demo', r0: null, prefs: { skin: 'clair', hide: false, links: true, start: 'moyen', crit: [], critAll: false, size: {}, exp: null }, sim: null };
/* Préférences d'affichage : propres à ce poste, jamais partagées */
const setPref = (k, v) => { const left = k === 'hide' && scEl && ui.r ? ui.r.at(scEl.scrollLeft) : null; ui.prefs = { ...ui.prefs, [k]: v }; S.idb.set('prefs', ui.prefs); if (k === 'skin') applySkin(); if (left != null) { ui.r0 = null; ui.keep = { day: left, cx: 0 }; } paint(); };
let root; const paint = () => root && root.setState({});
const D = () => ui.preview || rep.doc;
const getP = (d, id) => d.projects.find(p => p.id === id);
const find = (d, id) => { for (const p of d.projects) for (const t of p.tasks) if (t.id === id) return { p, t }; return null; };
let tt; const toast = m => { ui.toast = m; clearTimeout(tt); tt = setTimeout(() => { ui.toast = null; paint(); }, 4200); paint(); };
/* En simulation, rep est une copie : rien ne part vers le dossier partagé. */
const live = () => share && !ui.sim;
function act(fn, tag) { const ok = rep.commit(fn, tag); if (ok && live()) share.touched(); cleanSel(); paint(); return ok; }
function cleanSel() { if (ui.sel && !find(rep.doc, ui.sel.id)) ui.sel = null; if (ui.view === 'some') { for (const id of ui.pick) if (!getP(rep.doc, id)) ui.pick.delete(id); if (!ui.pick.size) ui.view = 'all'; } else if (ui.view !== 'moyen' && ui.view !== 'all' && !getP(rep.doc, ui.view)) ui.view = 'all'; }
/* Projets affichés : un seul, plusieurs cochés (« some »), ou tous */
const isList = () => ui.view === 'all' || ui.view === 'some';
const shown = d => ui.view === 'some' ? d.projects.filter(p => ui.pick.has(p.id)) : getP(d, ui.view) ? [getP(d, ui.view)] : d.projects;
function togglePick(id) {
  const s = new Set(ui.view === 'some' ? ui.pick : getP(rep.doc, ui.view) ? [ui.view] : []); if (s.has(id)) s.delete(id); else s.add(id);
  ui.pick = s; ui.view = s.size ? 'some' : 'all'; if (ui.sel) { const f = find(rep.doc, ui.sel.id); if (!f || !shown(rep.doc).includes(f.p)) ui.sel = null; } paint();
}
function hist(k) { const r = rep[k](); if (r && live()) share.touched(); if (r === 'other') toast('Un collègue a modifié cet élément depuis : sa version est conservée.'); cleanSel(); paint(); }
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
/* Logo : réduit sans être rogné, transparence conservée si l'image reste légère */
function pickLogo() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true; document.body.append(i); i.oncancel = () => i.remove();
  i.onchange = () => {
    const f = i.files[0]; i.remove(); if (!f) return; const im = new Image(), u = URL.createObjectURL(f);
    im.onload = () => {
      const w = im.naturalWidth || 300, h = im.naturalHeight || 150; let v = '';
      for (const m of [1, .75, .5]) {
        const k = Math.min(480 * m / w, 200 * m / h, f.type === 'image/svg+xml' ? 99 : 1), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
        v = [c.toDataURL('image/png'), c.toDataURL('image/webp', .9)].find(x => x.length < 85000) || ''; if (v) break;
      }
      URL.revokeObjectURL(u); if (!v) return toast('Cette image est trop lourde pour servir de logo.'); act(d => { d.resource.logo = v; }); toast(share ? 'Logo enregistré pour tous les utilisateurs de ce planning.' : 'Logo enregistré.');
    };
    im.onerror = () => { URL.revokeObjectURL(u); toast('Cette image ne peut pas être lue. Choisissez un fichier PNG, JPG, SVG ou WebP.'); }; im.src = u;
  }; i.click();
}
const isDark = hex => parseInt(hex.slice(1, 3), 16) * .3 + parseInt(hex.slice(3, 5), 16) * .59 + parseInt(hex.slice(5, 7), 16) * .11 < 110;
/* En-tête : sur fond sombre, le logo reçoit un fond blanc pour rester lisible */
const Brand = ({ d }) => { const { logo, brand } = d.resource; const p = { title: 'Revenir à l’accueil', 'aria-label': 'Revenir à l’accueil', onClick: goHome }; return logo ? html`<button ...${p} class=${'brand own' + (brand ? '' : ' solo')}><img src=${logo} alt="Logo" class=${isDark(K.side) ? 'plate' : ''}/>${brand && html`<span>PlanWil</span>`}</button>` : html`<button ...${p} class="brand"><${Logo} dark=${isDark(K.side)}/></button>`; };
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
/* Nom d'une activité vue depuis un projet : le projet est précisé s'il est différent */
const nameIn = (d, id, p) => { const x = find(d, id); return x ? `« ${x.t.name || 'Sans nom'} »` + (x.p.id !== p.id ? ` (${x.p.name})` : '') : '« ? »'; };
const isMacro = (p, t) => p.tasks.some(x => x.parent === t.id);
const held = (y, by, txt) => toast(`« ${y.t.name || 'Activité'} » est retenue par ${by ? `son lien avec ${nameIn(rep.doc, by.id, y.p)}` : 'un lien'} : ${txt}`);
const badDay = day => { if (day != null) return false; toast('Cette date n’est pas valide.'); return true; };
function setStart(id, day) {
  if (badDay(day)) return;
  ui.reveal = id; const x = find(rep.doc, id); if (!x) return; const cal = E.calendar(rep.doc.settings), want = cal.next(day);
  if (isMacro(x.p, x.t)) act(d => nudge(d, id, E.shift(cal, E.S(x.t), want))); else onTask(id, t => { t.start = E.toISO(day); });
  const y = find(rep.doc, id); if (E.S(y.t) > want) held(y, E.earliest(cal, E.all(rep.doc), y.t).by, `au plus tôt le ${fmt(E.S(y.t))}.`); else paint();
}
/* Cale l'activité sur une date de fin : la durée ne change pas, c'est le début qui bouge. */
function setEnd(id, day) {
  if (badDay(day)) return;
  const x = find(rep.doc, id); if (!x) return; const cal = E.calendar(rep.doc.settings), want = cal.prev(day), ns = E.startForEnd(cal, day, x.t.dur), n = x.t.name || 'Activité';
  ui.reveal = id; if (isMacro(x.p, x.t)) act(d => nudge(d, id, E.shift(cal, E.E(cal, x.t), want))); else onTask(id, t => { t.start = E.toISO(ns); }); const y = find(rep.doc, id), end = E.E(cal, y.t);
  if (end > want) held(y, E.earliest(cal, E.all(rep.doc), y.t).by, `elle ne peut pas finir avant le ${fmt(end)}.`);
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
    if (E.hasLoop(E.all(d))) { loop = true; return false; }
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
    p.tasks.splice(i, 0, { id: nid, name: 'Nouvelle macro-activité', start: f.start, dur: 1, moyen: false, done: 0, notes: '', parent: '', preds: [] }); p.tasks.forEach(t => { if (ids.includes(t.id)) t.parent = nid; }); if (E.hasLoop(E.all(d))) { loop = true; return false; } });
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
const macros = () => shown(rep.doc).flatMap(p => p.tasks.filter(t => isMacro(p, t)).map(t => t.id));
/* Niveaux de hiérarchie affichés. 1 : le plus haut (projets, ou activités dans un projet) ; 2 : activités et macro-activités ; 9 : tout, sous-activités comprises */
function levels() {
  const moy = ui.view === 'moyen', ps = isList() ? shown(D()).map(p => p.id) : [], ms = moy ? D().projects.flatMap(laneMacros).map(t => t.id) : macros(), shut = l => l.length > 0 && l.every(id => moy ? !ui.det.has(id) : ui.collapsed.has(id)), open = l => l.every(id => moy ? ui.det.has(id) : !ui.collapsed.has(id));
  const list = moy ? [[1, 'Macro-activités'], [9, 'Avec leur détail']] : ps.length ? [[1, 'Projets seulement'], ...(ms.length ? [[2, 'Projets, activités et macro-activités']] : []), [9, ms.length ? 'Tout, avec les sous-activités' : 'Projets et activités']] : [[1, 'Activités et macro-activités'], [9, 'Avec les sous-activités']];
  return { moy, ps, ms, list: ps.length || ms.length ? list : [], now: ps.length && shut(ps) ? 1 : open(ps) && open(ms) ? 9 : open(ps) && shut(ms) ? (ps.length ? 2 : 1) : 0 };
}
function setLevel(n) {
  const { moy, ps, ms } = levels(); if (moy) { ms.forEach(id => n === 9 ? ui.det.add(id) : ui.det.delete(id)); return paint(); }
  const put = (l, shut) => l.forEach(id => shut ? ui.collapsed.add(id) : ui.collapsed.delete(id)); put(ps, n === 1); put(ms, n !== 9); saveFold(); paint();
}
const Levels = () => { const { list, now } = levels(); return list.length > 0 && html`<span class="lv" role="group" aria-label="Niveaux affichés">${list.map(([n, t]) => html`<button key=${n} class=${n === now ? 'on' : ''} aria-pressed=${n === now} title=${(n === 9 ? 'Tous les niveaux : ' : `Niveau ${n} : `) + t} aria-label=${n === 9 ? 'Tous les niveaux' : 'Niveau ' + n} onClick=${() => setLevel(n)}>${n === 9 ? 'Tous' : n}</button>`)}</span>`; };
/* Sélectionne une activité ; si son projet n'est pas affiché, l'ajoute à côté de ceux qui le sont */
function goSel(id) { const f = find(D(), id); if (f && ui.view !== 'moyen' && !shown(D()).includes(f.p)) { ui.pick = new Set([...shown(D()).map(p => p.id), f.p.id]); ui.view = 'some'; } if (f && ui.view !== 'moyen' && ui.collapsed.has(f.p.id)) { ui.collapsed.delete(f.p.id); saveFold(); } ui.reveal = id; select(id); }
/* Liens avec d'autres projets : ce que l'activité attend (in), et ce qui l'attend (out) */
let extDoc = null, extMap = null;
function extOf(d) {
  if (extDoc === d) return extMap; const own = new Map(d.projects.flatMap(p => p.tasks.map(t => [t.id, p]))), m = new Map(), add = (id, k, v) => { if (!m.has(id)) m.set(id, { in: [], out: [] }); m.get(id)[k].push({ id: v, p: own.get(v) }); };
  for (const p of d.projects) for (const t of p.tasks) for (const l of t.preds) if (own.get(l.id) !== p) { add(t.id, 'in', l.id); add(l.id, 'out', t.id); } extDoc = d; return extMap = m;
}
function addLink(from, to, type) {
  const a = find(rep.doc, from), b = find(rep.doc, to); if (!a || !b || from === to) return;
  if (b.t.preds.some(l => l.id === from)) return toast('Ces deux activités sont déjà liées.');
  if (E.wouldLoop(E.all(rep.doc), from, to)) return toast('Lien impossible : il formerait une boucle.');
  onTask(to, t => { t.preds.push({ id: from, type: type || 'FS', lag: 0 }); }); select(to, from);
}
const delLink = (to, from) => { onTask(to, t => { t.preds = t.preds.filter(l => l.id !== from); }); if (ui.sel) ui.sel.link = null; paint(); };
function addProject() { if (document.activeElement) document.activeElement.blur(); ui.dlg = 'new'; paint(); }
function dupProject(pid) {
  const nid = E.uid(); act(d => { const p = getP(d, pid), m = new Map(p.tasks.map(t => [t.id, E.uid()])), c = structuredClone(p); c.id = nid; delete c.ord; c.name = p.name + ' (copie)'; c.color = (p.color + 1) % 8;
    c.tasks.forEach(t => { t.id = m.get(t.id); t.parent = m.get(t.parent) || ''; t.done = 0; t.preds = t.preds.filter(l => m.has(l.id)).map(l => ({ ...l, id: m.get(l.id) })); }); d.projects.splice(d.projects.indexOf(p) + 1, 0, c); }); ui.view = nid; paint();
}
function moveProject(pid, k) { act(d => { const i = d.projects.findIndex(p => p.id === pid), j = i + k; if (j < 0 || j >= d.projects.length) return false; const [p] = d.projects.splice(i, 1); delete p.ord; d.projects.splice(j, 0, p); }); }
function delProject(pid) { const p = getP(rep.doc, pid); act(d => { d.projects = d.projects.filter(x => x.id !== pid); }); toast(`Projet « ${p.name} » supprimé. Ctrl+Z pour annuler.`); }
function nudge(d, id, n, chain) { const x = find(d, id), cal = E.calendar(d.settings); if (!x) return false; const ids = chain ? E.successors(E.all(d), id) : new Set(); ids.add(id); E.kids(x.p, id).forEach(c => ids.add(c.id)); d.projects.forEach(p => p.tasks.forEach(t => { if (ids.has(t.id) && !isMacro(p, t)) t.start = E.toISO(cal.add(E.S(t), n)); })); }
const dupTask = id => { const nid = E.uid(); onTask(id, (t, p) => { const src = [t, ...E.kids(p, id)], m = new Map(src.map(c => [c.id, E.uid()])); m.set(id, nid); p.tasks.splice(p.tasks.indexOf(src[src.length - 1]) + 1, 0, ...src.map(s => { const c = structuredClone(s); c.id = m.get(s.id); c.parent = m.get(s.parent) || s.parent; c.preds.forEach(l => { l.id = m.get(l.id) || l.id; }); delete c.ord; c.done = 0; if (s === t) c.name += ' (copie)'; return c; })); }); goSel(nid); };

/* ---------- simulation ---------- */
function startSim() { if (ui.sim) return; ui.sim = { base: rep.doc, real: rep }; rep = rep.fork(); ui.sel = null; paint(); }
const simChanges = () => ui.sim ? rep.changesTo(ui.sim.base, rep.doc) : [];
async function endSim(apply) {
  const { base, real } = ui.sim, ch = simChanges(); ui.dlg = null;
  if (apply && ch.length && share) { try { await share.snapshot(); } catch (e) { console.warn('copie', e); if (!confirm('La copie de sécurité n’a pas pu être écrite dans le dossier partagé. Appliquer quand même ?')) return paint(); } }
  rep = real; ui.sim = null; cleanSel(); if (apply && ch.length) { if (rep.apply(ch, 'Simulation appliquée') && share) share.touched(); cleanSel(); toast(share ? 'Simulation appliquée pour tout le monde. Une copie d’avant est dans les sauvegardes, et Ctrl+Z annule.' : 'Simulation appliquée. Ctrl+Z annule.'); } else if (!apply) toast('Simulation abandonnée : le planning n’a pas changé.'); paint();
}
const askEndSim = apply => { if (!apply && simChanges().length && !confirm('Abandonner la simulation ? Ses changements seront perdus.')) return; endSim(apply); };
const inSim = () => { if (ui.sim) toast('Terminez d’abord la simulation : appliquez-la ou abandonnez-la.'); return !!ui.sim; };
function runResolve(order) {
  startSim(); let n = 0; act(d => { n = E.resolve(E.calendar(d.settings), d, { order }).length; }); ui.dlg = 'cmp'; const left = E.conflicts(E.calendar(rep.doc.settings), rep.doc).length;
  toast(n ? `${pl(n, 'activité')} déplacée${n > 1 ? 's' : ''} dans la simulation.${left ? ` ${pl(left, 'conflit')} : activités déjà commencées ou passées, à régler à la main.` : ''}` : 'Aucun déplacement possible : les conflits restants concernent des activités déjà commencées ou passées.');
}

/* ---------- modèles et chemin critique ---------- */
function createProject(name, m, start) { let id; act(d => { const u = new Set(d.projects.map(p => p.color)); let c = 0; while (u.has(c) && c < 7) c++; const p = m ? E.fromTemplate(E.calendar(d.settings), m, name, start, c) : { id: E.uid(), name, photo: '', color: c, tasks: [] }; id = p.id; d.projects.push(p); }); ui.view = id; ui.sel = null; ui.dlg = null; if (m) ui.scrollDay = start; paint(); }
/* Modèles d'activité ou de macro-activité */
const actTpls = () => rep.doc.templates.filter(m => m.kind === 'act');
const tplMeta = m => { const k = m.tasks.length - 1, n = E.tplDays(m); return { macro: k > 0, days: n, moyen: m.tasks.some(t => t.moyen && t.dur), text: k > 0 ? `${pl(k, 'sous-activité')} : ${m.tasks.slice(1, 5).map(t => t.name).join(', ')}${k > 4 ? '…' : ''}` : 'Activité simple' }; };
function saveActTemplate(id) {
  const x = find(rep.doc, id); if (!x) return; const n = x.t.name.trim(); if (!n) return toast('Donnez d’abord un nom à cette activité.'); let up = false;
  act(d => { const f = find(d, id), old = d.templates.find(m => m.kind === 'act' && E.plain(m.name) === E.plain(n)); up = !!old; d.templates = d.templates.filter(m => m !== old).concat(E.toActTemplate(E.calendar(d.settings), f.p, f.t, old ? old.id : E.uid())); });
  toast(`Modèle « ${n} » ${up ? 'mis à jour' : 'enregistré'}. Retrouvez-le avec le bouton « Modèles », sous les activités d’un projet.`);
}
function addFromTpl(pid, m, parent) {
  if (parent && m.tasks.length > 1) return toast('Une macro-activité ne peut pas être rangée dans une autre.'); let id;
  act(d => {
    const p = getP(d, pid); if (!p) return false; const cal = E.calendar(d.settings), q = parent && p.tasks.find(t => t.id === parent), sib = p.tasks.filter(t => q ? t.parent === parent : !t.parent), last = sib[sib.length - 1];
    const l = E.fromTemplate(cal, m, m.name, last ? cal.next(E.E(cal, last) + 1) : q ? E.S(q) : cal.next(E.today()), 0).tasks; id = l[0].id; if (q) l[0].parent = parent;
    if (last && ui.chain) l[0].preds.push({ id: last.id, type: 'FS', lag: 0 }); p.tasks.push(...l);
  }); if (!id) return; if (ui.view === 'moyen') ui.view = pid; ui.sel = { id }; ui.reveal = id; paint();
}
const openTpl = (pid, parent) => { ui.tplFor = { pid, parent: parent || '' }; ui.dlg = 'tpl'; paint(); };
function saveTemplate(pid) { const p = getP(rep.doc, pid); if (!p.tasks.length) return toast('Ce projet n’a pas encore d’activité.'); let up = false; act(d => { const old = d.templates.find(m => !m.kind && E.plain(m.name) === E.plain(p.name)), m = E.toTemplate(E.calendar(d.settings), getP(d, pid), old ? old.id : E.uid()); up = !!old; d.templates = d.templates.filter(x => x !== old).concat(m); }); toast(`Modèle « ${p.name} » ${up ? 'mis à jour' : 'enregistré'}. Il est proposé à la création d’un projet.`); }
const critMemo = new WeakMap(); let critLast = new Map();
const critOn = p => !!ui.prefs.critAll || ui.prefs.crit.includes(p.id);
const critOf = p => { if (!critOn(p)) return null; if (ui.preview) return critLast.get(p.id) || null; let m = critMemo.get(rep.doc); if (!m) critMemo.set(rep.doc, m = new Map()); if (!m.has(p.id)) m.set(p.id, E.critical(E.calendar(rep.doc.settings), getP(rep.doc, p.id) || p, rep.doc)); critLast = m; return m.get(p.id); };
const slackMemo = new WeakMap(); const slackOf = (p, t) => { let m = slackMemo.get(rep.doc); if (!m) slackMemo.set(rep.doc, m = new Map()); const q = getP(rep.doc, p.id); if (!m.has(t.id) && q && q.tasks.some(x => x.id === t.id)) m.set(t.id, E.slack(E.calendar(rep.doc.settings), q, t.id, rep.doc)); return m.get(t.id) ?? 0; };

/* ---------- fichiers ---------- */
function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, ' '); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
const viewName = () => ui.view === 'moyen' ? rep.doc.resource.name : ui.view === 'all' ? 'Tous les projets' : (l => l.slice(0, 3).map(p => p.name).join(', ') + (l.length > 3 ? ` et ${pl(l.length - 3, 'autre')}` : ''))(shown(rep.doc));
const viewProjects = () => ui.view === 'moyen' ? rep.doc.projects : shown(rep.doc);
const inSpan = (o, a, b) => { const s = expSpan(o); return (s.a == null || b >= s.a) && (s.b == null || a <= s.b); };
/* Une cellule qui commence par = + - @ serait prise pour une formule par Excel : elle est neutralisée */
const csvCell = s => { s = String(s).replace(/\r\n?/g, '\n'); if (/^\s*[=+\-@]/.test(s) || /^[\t\n]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csvHead = name => ['Projet', 'Macro-activité', 'Activité', 'Début', 'Durée (jours ouvrés)', 'Fin', 'Occupe ' + name, 'Avancement (%)', 'Après', 'Notes'];
/* Lignes communes au CSV et à Excel. Dates en numéro de jour. Détail « Projets seulement » : une ligne par projet */
const actRows = o => withView(o, () => {
  const cal = E.calendar(rep.doc.settings), L = [], m = ui.view === 'moyen';
  for (const p of viewProjects()) {
    if (o.detail === 'projets' && !m) { const s = E.span(cal, p); if (s && inSpan(o, s.start, s.end)) L.push([p.name, '', '', s.start, cal.count(s.start, s.end), s.end, p.tasks.some(t => t.moyen && t.dur) ? 'oui' : 'non', Math.round(E.progress(p)), '', '']); continue; }
    for (const t of p.tasks) { const mac = isMacro(p, t), occ = t.moyen || (mac && E.kids(p, t.id).some(k => k.moyen)); if (o.detail === 'macros' ? t.parent || (m && !occ) : m && !t.moyen) continue; if (!inSpan(o, E.S(t), E.E(cal, t))) continue;
      L.push([p.name, t.parent ? p.tasks.find(x => x.id === t.parent).name : mac ? t.name : '', t.name, E.S(t), t.dur, E.E(cal, t), occ ? 'oui' : 'non', t.done, t.preds.map(l => { const x = find(rep.doc, l.id); return (x.p !== p ? x.p.name + ' : ' : '') + x.t.name; }).join(', '), t.notes]); }
  } return L;
});
const csvRows = o => actRows(o).map(r => r.map((v, i) => i === 3 || i === 5 ? num(v) : v));
const csvSave = (name, L) => download(name + '.csv', new Blob(['\ufeff' + L.map(r => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv' }));
const exportCSV = o => csvSave(expName(o), [csvHead(rep.doc.resource.name), ...csvRows(o)]);
const exportICS = o => withView(o, () => { const m = ui.view === 'moyen', d = m ? rep.doc : { ...rep.doc, projects: viewProjects() }, ev = E.agenda(E.calendar(d.settings), d).filter(e => (m ? e.moyen : e.project) && inSpan(o, E.fromISO(e.start), E.fromISO(e.end) - 1)); download(expName(o) + '.ics', new Blob([E.ics(ev, expName(o), new Date())], { type: 'text/calendar' })); });
const saveCopy = () => download('PlanWil copie ' + E.toISO(E.today()) + '.json', new Blob([JSON.stringify(rep.doc, null, 1)], { type: 'application/json' }));
function restore() {
  if (inSim()) return;
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => {
    try { const d = E.normalize(JSON.parse(await i.files[0].text())); act(x => { x.resource = d.resource; x.settings = d.settings; x.projects = d.projects; x.templates = d.templates.concat(x.templates.filter(m => !d.templates.some(y => y.id === m.id))); const k = new Set(x.library.map(E.libKey)); x.library.push(...d.library.filter(b => !k.has(E.libKey(b)))); }); toast('Sauvegarde restaurée pour tout le monde. Ctrl+Z pour revenir en arrière.'); } catch (e) { toast(e instanceof SyntaxError ? 'Ce fichier est illisible : choisissez une sauvegarde PlanWil (.json).' : e.message); }
  }; i.click();
}

/* ---------- dossier partagé ---------- */
const canShare = typeof window.showDirectoryPicker === 'function';
const why = e => e.name === 'NotAllowedError' || e.name === 'NoModificationAllowedError' ? 'PlanWil n’a pas le droit d’écrire dans ce dossier. Vérifiez vos droits sur le partage, puis autorisez la modification.' : e.name === 'NotFoundError' ? 'Dossier introuvable : le partage réseau est-il accessible ?' : e.message;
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
function openView(d) {
  const l = ui.prefs.start === 'last' && ui.space && ui.space.last; ui.view = !d.projects.length || ui.prefs.start === 'all' ? 'all' : 'moyen'; if (!l || !d.projects.length) return;
  if (l.view === 'some') { const p = l.pick.filter(id => getP(d, id)); if (p.length) { ui.pick = new Set(p); ui.view = 'some'; } } else if (l.view === 'all' || l.view === 'moyen' || getP(d, l.view)) ui.view = l.view;
}
function rememberView() { if (!share || !ui.space || ui.screen !== 'app') return; const v = JSON.stringify([ui.view, ui.view === 'some' ? [...ui.pick] : []]); if (ui.space.lastKey === v) return; ui.space.lastKey = v; ui.space.last = { view: ui.view, pick: [...ui.pick] }; saveSpaces(); }
async function connect(handle) {
  if (inSim()) return;
  ui.err = null; ui.busy = true; paint();
  try {
    if (!handle) { try { handle = await window.showDirectoryPicker({ id: 'planwil', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') { ui.busy = false; return paint(); } throw e; } }
    if (handle.queryPermission && await handle.queryPermission({ mode: 'readwrite' }) !== 'granted' && await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw Object.assign(new Error(), { name: 'NotAllowedError' });
    const spaces = ui.spaces = await S.idb.get('spaces') || ui.spaces || []; let sp = null;
    for (const s of spaces) if (s.handle === handle || (s.handle.isSameEntry && await s.handle.isSameEntry(handle))) sp = s;
    if (!sp) sp = { id: E.uid(), client: (E.uid() + E.uid()).slice(0, 14), handle };
    
    const r = new S.Replica(sp.client), fromDemo = ui.screen === 'app' && !share && rep.doc.projects.length ? rep.doc : null;
    const sh = new S.Share({ dir: handle, replica: r, user: me || 'Anonyme', cache: { load: () => S.idb.get('own:' + sp.id), save: d => S.idb.set('own:' + sp.id, d) },
      agenda: d => ({ name: d.resource.name, events: E.agenda(E.calendar(d.settings), d) }),
      onChange: who => { if ((ui.sim ? ui.sim.real : rep) !== r) return; cleanSel(); if (who) toast(`${who} a modifié le planning.`); paint(); }, onStatus: (s, e) => { if (share !== sh) return; ui.status = s; ui.err = e ? why(e) : null; if (s === 'saved') remember(sp, r); paint(); }, onPresence: () => { if (share === sh) { tellHere(sh); paint(); } } });
    await sh.open(); if (share) { if (share.dirty) await share.sync(); await share.close(); sh.beatAt = 0; }
    sp.hidden = false; sp.at = Date.now(); ui.spaces = [sp, ...spaces.filter(s => s !== sp)].slice(0, 40); ui.space = sp; sp.title = null; remember(sp, r); saveUser();
    share = sh; rep = r; ui.status = 'saved'; ui.folder = handle.name; ui.screen = 'app'; ui.sel = null; openView(r.doc); ui.r0 = null; ui.scrollTo = true;
    if (fromDemo && !r.doc.projects.length) { act(d => { d.resource = fromDemo.resource; d.settings = fromDemo.settings; d.projects = fromDemo.projects; d.library = fromDemo.library; d.templates = fromDemo.templates; }); ui.view = 'moyen'; }
    if (sh.dirty) sh.touched(); tellHere(sh);
  } catch (e) { console.warn(e); ui.err = why(e); if (ui.screen === 'app') toast(ui.err); }
  ui.busy = false; paint();
}
/* Personnes qui ont le planning ouvert en ce moment, sans doublon ; un autre de mes postes porte mon nom */
const MOI = 'vous, sur un autre poste';
const hereNames = sh => { const o = new Map(); for (const q of sh.here || []) { const k = E.plain(q.user); if (!o.has(k)) o.set(k, q.user); } const moi = o.delete(E.plain(me)); return moi ? [...o.values(), MOI] : [...o.values()]; };
const listFr = (l, n = 9) => { const a = l.length > n ? [...l.slice(0, n - 1), `${l.length - n + 1} autres`] : l; return a.length > 1 ? a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1] : a[0] || ''; };
function tellHere(sh) {
  if (!sh.here) return; const l = hereNames(sh), old = sh.told, n = l.filter(x => x !== MOI && !(old && old.includes(x))); sh.told = l; if (!n.length || ui.toast) return;
  toast(old ? `${listFr(n, 3)} ${n.length > 1 ? 'viennent' : 'vient'} d’ouvrir ce planning.` : `Planning aussi ouvert par ${listFr(n, 3)}. Vous pouvez le modifier en même temps.`);
}
/* Retour à l'accueil : le planning est d'abord enregistré, puis fermé */
async function goHome() {
  if (ui.busy || inSim()) return; if (document.activeElement) document.activeElement.blur(); await new Promise(r => setTimeout(r, 0));
  if (!share && rep.undoStack.length && !confirm('Ce planning n’est enregistré dans aucun dossier. Revenir à l’accueil et perdre vos changements ?')) return;
  if (share) { const s = share; if (s.dirty) { ui.busy = true; paint(); await s.sync(); if (s.dirty && !s.error) await s.sync(); ui.busy = false; } const left = s.dirty; s.close(); if (share === s) share = null; if (left) toast('Le dossier ne répond pas : vos derniers changements sont gardés sur ce poste et partiront à la prochaine ouverture.'); }
  rep = new S.Replica('demo'); Object.assign(ui, { screen: 'welcome', view: 'moyen', sel: null, menu: null, dlg: null, tip: null, preview: null, addTo: null, space: null, status: 'demo', err: null, r0: null }); ui.multi.clear(); ui.pick.clear(); ui.spaces = await S.idb.get('spaces') || ui.spaces || []; paint();
}
function demo(withSample) { rep = new S.Replica('demo'); rep.user = me || 'Vous'; share = null; ui.status = 'demo'; ui.screen = 'app'; if (withSample) { const s = E.sample(); rep.commit(d => { d.resource = s.resource; d.projects = s.projects; }); rep.undoStack = []; } ui.view = 'moyen'; ui.r0 = null; ui.scrollTo = true; paint(); }
async function boot() { Object.assign(ui.prefs, await S.idb.get('prefs')); applySkin(); me = await S.idb.get('user') || ''; ui.collapsed = new Set(await S.idb.get('collapsed') || []); ui.users = await S.idb.get('users') || (me ? [me] : []); ui.spaces = await S.idb.get('spaces') || []; ui.screen = 'welcome';
  const s = ui.spaces[0]; if (s && me && s.handle.queryPermission) { try { if (await s.handle.queryPermission({ mode: 'readwrite' }) === 'granted') return connect(s.handle); } catch (e) { /* on affichera l'accueil */ } } paint(); }

/* ---------- tailles réglables ----------
   Une poignée entre deux zones : glisser, flèches du clavier, ou double-clic pour revenir à la taille d'origine. */
const sz = (k, def) => ui.prefs.size[k] || def;
function setSize(k, v, save) { const z = { ...ui.prefs.size }; if (v == null) delete z[k]; else z[k] = Math.round(v); ui.prefs = { ...ui.prefs, size: z }; if (save) S.idb.set('prefs', ui.prefs); paint(); }
function Split({ k, now, min, max, h, inv, label, style }) {
  const lim = v => Math.max(min, Math.min(Math.max(min, max()), v)), dir = inv ? -1 : 1;
  const down = e => {
    if (e.button) return; e.preventDefault(); e.stopPropagation(); const a = h ? e.clientY : e.clientX, v0 = now(), cls = h ? 'sizing-h' : 'sizing-v'; let v = v0, moved = false; document.body.classList.add(cls);
    const mv = x => { v = lim(v0 + ((h ? x.clientY : x.clientX) - a) * dir); if (!moved && Math.abs(v - v0) < 2) return; moved = true; setSize(k, v); }, up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); document.body.classList.remove(cls); if (moved) setSize(k, v, true); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const key = e => { const d = e.key === (h ? 'ArrowDown' : 'ArrowRight') ? 1 : e.key === (h ? 'ArrowUp' : 'ArrowLeft') ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); setSize(k, lim(now() + d * dir * 10), true); };
  return html`<div class=${'split ' + (h ? 'h' : 'v')} data-split=${k} style=${style} role="separator" tabindex="0" aria-orientation=${h ? 'horizontal' : 'vertical'} aria-label=${label} title=${label + ' : glisser, ou double-clic pour la taille d’origine'} onPointerDown=${down} onDblClick=${e => { e.stopPropagation(); setSize(k, null, true); }} onKeyDown=${key}/>`;
}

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
/* Logo : tuile noire, ou claire sur fond sombre. Trois tâches et le trait d'aujourd'hui. */
const tile = dark => html`<rect width="64" height="64" rx="14" fill=${dark ? '#f2f4f6' : '#15181b'}/><rect x="10" y="14" width="26" height="9" rx="2" fill="#aeb7bf"/><rect x="20" y="27.5" width="32" height="9" rx="2" fill="#d3202e"/><rect x="30" y="41" width="24" height="9" rx="2" fill="#1d5fc4"/><rect x="31" y="8" width="3" height="48" fill=${dark ? '#15181b' : '#fff'}/>`;
const WORD = 'M80 49V15H97.7Q101.4 15 103.8 16.4Q106.3 17.7 107.5 20.2Q108.8 22.6 108.8 26Q108.8 29.4 107.5 31.9Q106.2 34.4 103.6 35.8Q101.1 37.2 97.4 37.2H87.4V49ZM87.4 31.1H96.5Q98.8 31.1 100 29.8Q101.3 28.4 101.3 26.1Q101.3 24.4 100.8 23.3Q100.2 22.2 99.2 21.6Q98.1 21 96.5 21H87.4ZM113.2 49V13.2H120V49ZM133.3 49.6Q132 49.6 130.5 49.3Q129.1 49 127.8 48.2Q126.5 47.5 125.7 46Q124.9 44.5 124.9 42.3Q124.9 39.5 126 37.7Q127.2 36 129.4 34.9Q131.6 33.9 134.7 33.5Q137.8 33.1 141.5 33.1V31.2Q141.5 30.1 141.1 29.2Q140.8 28.4 139.8 27.9Q138.9 27.4 137.3 27.4Q135.7 27.4 134.6 27.8Q133.6 28.2 133.2 28.8Q132.8 29.4 132.8 30.2V30.8H126.1Q126 30.5 126 30.3Q126 30.1 126 29.7Q126 27.4 127.4 25.8Q128.8 24.1 131.3 23.2Q133.9 22.3 137.2 22.3Q140.9 22.3 143.3 23.3Q145.8 24.2 147.1 26.1Q148.4 27.9 148.4 30.7V42.5Q148.4 43.4 148.9 43.8Q149.4 44.2 150.1 44.2H151.7V48.8Q151.2 49 150.2 49.3Q149.1 49.5 147.7 49.5Q146.2 49.5 145.1 49.1Q144 48.7 143.2 47.9Q142.5 47.2 142.2 46.1H141.9Q141 47.1 139.8 47.9Q138.6 48.7 137 49.1Q135.4 49.6 133.3 49.6ZM135.6 44.4Q137 44.4 138.1 44Q139.2 43.5 139.9 42.8Q140.7 42.1 141.1 41.1Q141.5 40 141.5 38.8V37.4Q138.7 37.4 136.6 37.8Q134.4 38.1 133.1 39Q131.8 39.9 131.8 41.5Q131.8 42.4 132.3 43.1Q132.7 43.7 133.6 44Q134.4 44.4 135.6 44.4ZM155.1 49V22.9H160.8L161.4 26.5H161.7Q162.6 25.2 163.9 24.3Q165.1 23.3 166.7 22.8Q168.3 22.3 170.2 22.3Q172.8 22.3 174.7 23.3Q176.6 24.2 177.7 26.3Q178.8 28.3 178.8 31.6V49H171.9V32.6Q171.9 31.4 171.6 30.5Q171.3 29.7 170.7 29.1Q170.2 28.5 169.3 28.3Q168.5 28 167.4 28Q165.9 28 164.7 28.8Q163.4 29.5 162.7 30.8Q162 32.1 162 33.8V49ZM191.2 49 182.2 15H190.1L195 35.3Q195.2 35.7 195.3 36.6Q195.5 37.5 195.6 38.4Q195.8 39.3 195.9 40.1H196.1Q196.2 39.5 196.3 38.8Q196.4 38.1 196.5 37.5Q196.6 36.8 196.7 36.2Q196.9 35.6 196.9 35.3L201.5 15H210.3L215.1 35.3Q215.2 35.8 215.4 36.6Q215.5 37.5 215.7 38.4Q215.8 39.3 215.9 40.1H216.1Q216.2 39.5 216.4 38.9Q216.5 38.2 216.6 37.6Q216.7 36.9 216.9 36.3Q217 35.7 217.1 35.3L222 15H229.1L220.2 49H211.7L206.7 28.1Q206.6 27.4 206.4 26.5Q206.2 25.6 206.1 24.7Q205.9 23.8 205.8 23.1H205.6Q205.5 23.8 205.4 24.7Q205.3 25.7 205.1 26.5Q204.9 27.4 204.8 28.1L199.8 49ZM232.8 19.1V13.2H239.6V19.1ZM232.8 49V22.9H239.6V49ZM246 49V13.2H252.9V49Z';
const Logo = ({ h = 30, dark }) => html`<svg width=${h * 253 / 64} height=${h} viewBox="0 0 253 64" role="img" aria-label="PlanWil">${tile(dark)}<path d=${WORD} fill="currentColor"/></svg>`;
const openMenu = (e, kind, data) => { const r = e.currentTarget.getBoundingClientRect(); ui.menu = { kind, data, x: r.left, y: r.bottom + 4, up: r.top }; paint(); };

/* ---------- dessin du planning (écran et export) ---------- */
/* Axe du temps. Les jours de semaine non travaillés peuvent être masqués : les positions se comptent alors en jours visibles. */
function axis(a, b, px, days) {
  const n = days.length, pre = [0, 1, 2, 3, 4, 5, 6, 7].map(k => days.filter(x => x < k).length), I = d => Math.floor((d + 3) / 7) * n + pre[E.dow(d)], i0 = I(a);
  const day = i => { i = Math.floor(i); const w = Math.floor(i / n); return w * 7 - 3 + days[i - w * n]; };
  return { a, b, px, n, i0, x: d => (I(d) - i0) * px, w: (s, e) => (I(e + 1) - I(s)) * px, W: (I(b + 1) - i0) * px, at: x => day(x / px + i0), shift: (d, k) => k ? day(I(d) + k) : d, plus: (d, k) => day(I(d) + k) };
}
const ALL7 = [0, 1, 2, 3, 4, 5, 6], visDays = d => ui.prefs.hide ? [...d.settings.workdays].sort() : ALL7;
function ticks(r, px) {
  const top = [], bot = [], push = (a, s, e, t, k) => { const w = r.w(s, e - 1); if (w > 0) a.push({ x: r.x(s), w, t, d: s, k }); };
  const each = (first, next, f) => { let d = first; while (d <= r.b) { const n = next(d); f(Math.max(d, r.a), Math.min(n, r.b + 1), d); d = n; } };
  const m0 = d => { const p = E.parts(d); return d - p.d + 1; }, mN = d => m0(m0(d) + 32), y0 = d => { const p = E.parts(d); return E.fromISO(p.y + '-01-01'); }, yN = d => y0(y0(d) + 370);
  if (px >= 7) each(m0(r.a), mN, (s, e, d) => { const p = E.parts(d); push(top, s, e, (r.w(s, e - 1) > 90 ? ML[p.m] : MS[p.m]) + (r.w(s, e - 1) > 60 ? ' ' + p.y : '')); }); else each(y0(r.a), yN, (s, e, d) => push(top, s, e, String(E.parts(d).y)));
  if (px >= 19) each(r.a, d => d + 1, (s, e, d) => push(bot, s, e, px >= 30 ? D1[E.dow(d)] + ' ' + E.parts(d).d : String(E.parts(d).d), 'd'));
  else if (px >= 7) each(r.a - E.dow(r.a), d => d + 7, (s, e, d) => push(bot, s, e, px >= 11 ? 'S' + E.isoWeek(d) + '  ' + E.parts(d).d + '/' + (E.parts(d).m + 1) : 'S' + E.isoWeek(d)));
  else if (px >= 1.6) each(m0(r.a), mN, (s, e, d) => push(bot, s, e, r.w(s, e - 1) > 34 ? MS[E.parts(d).m] : ML[E.parts(d).m][0]));
  else each(m0(r.a), d => { let n = mN(d); while (E.parts(n).m % 3) n = mN(n); return n; }, (s, e, d) => push(bot, s, e, r.w(s, e - 1) > 20 ? 'T' + (Math.floor(E.parts(d).m / 3) + 1) : ''));
  return { top, bot };
}
const Scale = ({ r, px, cal, win }) => {
  const { top, bot } = ticks(r, px), T = E.today(), vis = k => !win || (k.x + k.w > win[0] && k.x < win[1]);
  return html`<g>${bot.filter(vis).map(k => html`<g key=${'b' + k.d}>${k.k && !cal.isWork(k.d) ? html`<rect x=${k.x} y="22" width=${k.w} height="22" fill=${K.off}/>` : ''}${k.d === T && k.k ? html`<rect x=${k.x + 1} y="23" width=${k.w - 2} height="20" rx="3" fill=${K.accent}/>` : ''}
    <line x1=${k.x + .5} x2=${k.x + .5} y1="22" y2="44" stroke=${K.line}/><text class="num" x=${k.k ? k.x + k.w / 2 : k.x + 5} y="38" text-anchor=${k.k ? 'middle' : 'start'} font-size="12" fill=${k.d === T && k.k ? K.onacc : k.k && !cal.isWork(k.d) ? K.faint : K.soft}>${k.t}</text></g>`)}
    ${top.filter(vis).map(k => html`<g key=${'t' + k.d}><line x1=${k.x + .5} x2=${k.x + .5} y1="0" y2="44" stroke=${K.tick}/><text class="num" x=${Math.max(k.x + 6, win ? Math.min(win[2] + 6, k.x + k.w - meas(k.t) - 12) : 0)} y="15" font-size="13" font-weight="600" fill=${K.ink}>${k.t}</text></g>`)}
    <line x1="0" x2=${r.W} y1="43.5" y2="43.5" stroke=${K.line}/></g>`;
};
const Back = ({ r, px, cal, h, dark, win }) => {
  const out = [], T = r.x(E.today()), half = r.w(E.today(), E.today()) / 2; let a = r.a, b = r.b;
  if (win) { a = Math.max(a, r.at(win[0])); b = Math.min(b, r.at(win[1])); }
  if (px >= 5) for (let d = a; d <= b; d++) if (!cal.isWork(d)) { let n = d; while (n + 1 <= b && !cal.isWork(n + 1)) n++; if (r.w(d, n) > 0) out.push(html`<rect key=${d} x=${r.x(d)} y="0" width=${r.w(d, n)} height=${h} fill=${dark ? K.railoff : K.off}/>`); d = n; }
  if (r.n < 7 && px >= 5) for (let d = a - E.dow(a) + 7; d <= b; d += 7) out.push(html`<line key=${'w' + d} x1=${r.x(d) + .5} x2=${r.x(d) + .5} y1="0" y2=${h} stroke=${dark ? K.railoff : K.line}/>`);
  if (!dark) ticks(r, px).top.forEach(k => out.push(html`<line key=${'m' + k.d} x1=${k.x + .5} x2=${k.x + .5} y1="0" y2=${h} stroke=${K.line}/>`));
  out.push(html`<rect key="now" x=${T + half - 1} y="0" width="2" height=${h} fill=${dark ? K.railnow : K.ink} opacity=${dark ? .9 : .7}/>`); return html`<g pointer-events="none">${out}</g>`;
};
const Defs = () => html`<defs><pattern id="hc" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#fff" opacity=".35"/><rect width="4" height="8" fill=${K.bad}/></pattern><pattern id="hx" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill=${K.faint} opacity=".28"/><rect width="2" height="7" fill=${K.faint}/></pattern><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" fill=${K.soft}/></marker><marker id="arh" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" fill=${K.accent}/></marker><marker id="arc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" fill=${K.crit}/></marker></defs>`;
const cut = (s, w) => { if (meas(s) <= w) return s; let n = s.length; while (n > 1 && meas(s.slice(0, n) + '…') > w) n--; return n > 1 ? s.slice(0, n) + '…' : ''; };

function Bar({ p, t, r, px, y, cal, bad, sel, inter, label, next, crit }) {
  const s = E.S(t), x = r.x(s), c = col(p), hot = sel ? ' sel' : '', tgt = ui.drag && ui.drag.over === t.id ? ' target' : '';
  if (t.dur === 0) { const cx = x + px - Math.min(7, px / 2), cy = y + 17; return html`<g class=${'b' + hot + tgt} data-t=${t.id}><path class="bar shape" data-h="move" d=${`M${cx - 8},${cy}L${cx},${cy - 8}L${cx + 8},${cy}L${cx},${cy + 8}z`} fill=${c} stroke=${K.ink} stroke-width=${sel ? 2.5 : 1}/><text x=${cx + 20} y=${cy + 4} font-size="12" fill=${K.ink} pointer-events="none">${(label || t.name) + '  ' + fmt(s, 's')}</text>${inter && html`<circle class="knob" data-h="link" cx=${cx + 12} cy=${cy} r="4.5" fill=${K.paper} stroke=${K.accent} stroke-width="2"/>`}</g>`; }
  const w = Math.max(3, r.w(s, E.E(cal, t))), m = t.moyen, full = label || t.name || 'Sans nom', tight = next != null && meas(full) + 14 >= w && x + w + 22 + meas(full) > r.x(next), L = tight ? cut(full, w - 12) : full, inside = tight || meas(L) + 14 < w;   // next : début de la barre suivante sur la même ligne
  return html`<g class=${'b' + hot + tgt} data-t=${t.id}>
    ${crit && html`<rect x=${x} y=${y + 2} width=${w} height="4" rx="1" fill=${K.crit} pointer-events="none"/>`}${m && html`<rect x=${x} y=${y + 27} width=${w} height="3" fill=${K.mark} pointer-events="none"/>`}
    <rect class="bar shape" data-h="move" x=${x + .75} y=${y + 6.75} width=${Math.max(2, w - 1.5)} height="19" rx="3" fill=${m ? c : mix(c, K.tint)} stroke=${bad ? K.bad : sel ? K.ink : c} stroke-width=${bad || sel ? 2.5 : 1}/>
    ${t.done > 0 && html`<rect x=${x + 2} y=${y + 21.5} width=${Math.max(0, (w - 4) * t.done / 100)} height="3" rx="1" fill=${m ? txt(p) : c} opacity=${m ? .85 : 1} pointer-events="none"/>`}
    <text x=${inside ? x + 7 : x + w + 16} y=${y + (t.done > 0 && inside ? 18 : 20.5)} font-size="12" fill=${inside ? (m ? txt(p) : K.ink) : K.ink} pointer-events="none">${L}</text>
    ${inter && html`<rect class="hz" data-h="size" x=${x + w - Math.min(7, w / 3)} y=${y + 5} width=${Math.min(7, w / 3) + 3} height="22" fill="transparent"/><circle class="knob" data-h="link" cx=${x + w + 8} cy=${y + 16} r="4.5" fill=${K.paper} stroke=${K.accent} stroke-width="2"/>`}</g>`;
}
/* Macro-activité : un crochet ; repliée, elle garde la trace de l'occupation du moyen et des conflits */
function Macro({ q, r, px, y, cal, badIds, sel, inter, crit }) {
  const { p, t } = q, x = r.x(E.S(t)), w = Math.max(6, r.w(E.S(t), E.E(cal, t))), g = Math.min(6, w / 3), bad = q.folded && q.kids.some(k => badIds.has(k.id)), tgt = ui.drag && ui.drag.over === t.id ? ' target' : '';
  return html`<g class=${'b' + (sel ? ' sel' : '') + tgt} data-t=${t.id}><path class="bar shape" data-h="move" d=${`M${x},${y + 9}h${w}v14l${-g},-6h${-(w - 2 * g)}l${-g},6z`} fill=${mix(col(p), .75)} stroke=${bad ? K.bad : sel ? K.ink : col(p)} stroke-width=${bad || sel ? 2.5 : 1}/>
    ${crit && html`<rect x=${x} y=${y + 4} width=${w} height="4" rx="1" fill=${K.crit} pointer-events="none"/>`}${q.folded && q.kids.filter(k => k.moyen && k.dur).map(k => html`<rect key=${k.id} x=${r.x(E.S(k))} y=${y + 27} width=${r.w(E.S(k), E.E(cal, k))} height="3" fill=${badIds.has(k.id) ? K.bad : K.mark} pointer-events="none"/>`)}
    <text x=${x + w + 16} y=${y + 20.5} font-size="12" font-weight="600" fill=${K.ink} pointer-events="none">${(t.name || 'Sans nom') + (q.folded ? ` (${q.kids.length})` : '')}</text>${inter && html`<circle class="knob" data-h="link" cx=${x + w + 8} cy=${y + 16} r="4.5" fill=${K.paper} stroke=${K.accent} stroke-width="2"/>`}</g>`;
}
function Links({ rows, r, px, cal, inter, hot }) {
  const pos = new Map(); rows.forEach((q, i) => { if (q.t) { const o = { t: q.t, y: i * RH + 16 }; pos.set(q.t.id, o); if (q.folded) q.kids.forEach(k => pos.set(k.id, o)); } }); const out = [], done = new Set(), all = rows.flatMap(q => q.t ? [q.t, ...(q.folded ? q.kids : [])] : []), rowP = new Map(rows.flatMap(q => q.t ? [q.t, ...(q.folded ? q.kids : [])].map(t => [t.id, q.p]) : []));
  const box = o => { const s = r.x(E.S(o.t)); if (o.t.dur === 0) { const c = s + px - Math.min(7, px / 2); return [c - 8, c + 8, c]; } return [s, r.x(E.E(cal, o.t) + 1), null]; };
  for (const bt of all) for (const l of bt.preds) {
    const b = pos.get(bt.id), a = pos.get(l.id); if (!a || a === b) continue; const real = a.t.id === l.id && b.t === bt, dk = a.t.id + '|' + b.t.id + l.type; if (done.has(dk)) continue; done.add(dk); const cs = critOf(rowP.get(bt.id)), ck = cs && cs.has(bt.id) && cs.has(l.id); const A = box(a), B = box(b), y1 = a.y, y2 = b.y, dn = y2 > y1, mil = b.t.dur === 0, edge = y2 + (dn ? (cs && cs.has(b.t.id) && !mil ? -15 : -10) : 11); let d;
    if (l.type === 'SS') { const g = Math.min(A[0], B[0]) - 8; d = `M${A[0]},${y1}H${g}V${y2}H${B[0]}`; }
    else if (B[2] != null && Math.abs(B[2] - A[1]) < 9 && B[2] <= A[1] + 2) d = `M${B[2]},${y1 + (dn ? 10 : -9)}V${edge + (dn ? 2 : -2)}`;
    else if (B[2] != null && B[2] >= A[1] - 2) d = `M${A[1]},${y1}H${B[2]}V${edge + (dn ? 2 : -2)}`;
    else if (B[0] - A[1] >= 12) d = `M${A[1]},${y1}h5V${y2}H${B[0]}`;
    else if (B[0] >= A[1] - 2) d = `M${A[1]},${y1}H${B[0] + 6}V${edge}`;
    else { const m = y1 + (dn ? 17 : -17); d = `M${A[1]},${y1}h6V${m}H${B[0] - 9}V${y2}H${B[0]}`; }
    const h = hot && (hot.link === l.id && hot.id === b.t.id);
    out.push(html`<g key=${b.t.id + l.id} class=${real ? 'lk' : ''} pointer-events=${real ? null : 'none'} data-l=${l.id} data-to=${b.t.id}>${inter && html`<path d=${d} fill="none" stroke="transparent" stroke-width="9"/>`}<path d=${d} fill="none" stroke=${h ? K.accent : ck ? K.crit : K.soft} stroke-width=${h || ck ? 2.5 : 1.3} marker-end=${h ? 'url(#arh)' : ck ? 'url(#arc)' : 'url(#ar)'}/></g>`);
  } return html`<g>${out}</g>`;
}
/* Repères de liens vers un projet qui n'est pas affiché : à gauche ce qu'on attend, à droite ce qui nous attend */
function ExtMarks({ rows, r, px, cal, d }) {
  const ext = extOf(d), vis = new Set(rows.flatMap(q => q.t ? [q.t.id, ...(q.kids || []).map(k => k.id)] : [])), out = [];
  rows.forEach((q, i) => { if (!q.t) return; const ts = q.folded ? [q.t, ...q.kids] : [q.t], x0 = r.x(E.S(q.t)), x1 = r.x(E.E(cal, q.t) + 1), mil = q.t.dur === 0 ? x1 - Math.min(7, px / 2) : null;
    [['in', mil != null ? mil - 9 : x0, -1], ['out', mil != null ? mil + 9 : x1, 1]].forEach(([k, x, s]) => { const m = new Map(); ts.forEach(t => ((ext.get(t.id) || {})[k] || []).forEach(o => { if (!vis.has(o.id)) m.set(o.id, o); })); [...m.values()].slice(0, 4).forEach((o, n) => out.push(html`<rect key=${q.t.id + k + o.id} class="xl" data-go=${o.id} data-k=${k} x=${x - 6 + s * n * 10} y=${i * RH + 2} width="12" height="12" rx="3.5" fill=${col(o.p)} stroke=${K.paper} stroke-width="2"/>`)); }); });
  return html`<g>${out}</g>`;
}
const zones = conf => { const o = []; for (const c of conf) { const l = o[o.length - 1]; if (l && c.start <= l.end + 1) l.end = Math.max(l.end, c.end); else o.push({ start: c.start, end: c.end }); } return o; };
/* Texte d'une barre de la bande, vue du moyen : projet et nom si possible, sinon le nom seul, sur plusieurs lignes ou à côté */
function bandText(b, w, n, room) {
  const wrap = s => { const o = []; for (const m of s.split(' ')) { const l = o.length ? o[o.length - 1] + ' ' + m : m; if (o.length && meas(l) <= w) o[o.length - 1] = l; else o.push(m); } return o.every(x => meas(x) <= w) && o.length <= n ? o : null; };
  const t = b.t.name || 'Sans nom', full = b.p.name + ' : ' + t; if (n < 1) return { l: [] };
  if (meas(full) <= w) return { l: [full] }; if (n > 1) { const x = wrap(t); if (x && x.length < n && meas(b.p.name) <= w) return { l: [b.p.name, ...x] }; if (x) return { l: x }; }
  return meas(t) <= w ? { l: [t] } : meas(t) + 10 < room ? { l: [t], out: true } : { l: [cut(t, w)] };
}
/* Vue du moyen : les sous-activités sont réunies sous leur macro-activité, sauf si son détail est ouvert (ui.det).
   Des jours ouvrés qui se suivent forment un seul bloc ; un trou dans l'occupation reste visible. */
const macOf = (p, t) => t.parent && !ui.det.has(t.parent) ? p.tasks.find(x => x.id === t.parent) || null : null;
function byMacro(cal, bk) { const out = [], last = new Map(); for (const b of bk) { const m = macOf(b.p, b.t), l = m && last.get(m.id); if (!m) out.push(b); else if (l && b.start <= cal.next(l.end + 1)) { l.end = Math.max(l.end, b.end); l.kids.push(b.t); } else { const n = { p: b.p, t: m, kids: [b.t], start: b.start, end: b.end, grp: true }; last.set(m.id, n); out.push(n); } } return out; }
const laneMacros = p => { const s = new Set(p.tasks.filter(t => t.moyen && t.dur && t.parent).map(t => t.parent)); return p.tasks.filter(t => s.has(t.id)); };
const detail = (...ids) => { const open = ids.some(i => !ui.det.has(i)); ids.forEach(i => open ? ui.det.add(i) : ui.det.delete(i)); paint(); };
function laneItems(cal, p) {
  const ms = laneMacros(p).map(t => { const kids = p.tasks.filter(k => k.parent === t.id && k.moyen && k.dur).sort((x, y) => E.S(x) - E.S(y)); return { t, kids, start: E.S(kids[0]), end: Math.max(...kids.map(k => E.E(cal, k))) }; });
  return [...ms, ...p.tasks.filter(t => t.moyen && t.dur && !ms.some(m => m.t.id === t.parent)).map(t => ({ t, start: E.S(t) }))].sort((x, y) => x.start - y.start);
}
/* Répartit les barres d'un projet sur autant de lignes qu'il faut pour que tous les noms soient lisibles.
   Pendant un glisser, la répartition ne change pas : les lignes ne sautent pas sous la souris. */
const packMemo = new Map();
const grpName = t => (ui.det.has(t.id) ? '▾ ' : '▸ ') + (t.name || 'Sans nom'), boldW = s => meas(s) * 1.08;
function laneRows(d, cal, p) {
  const l = laneItems(cal, p); if (!l.length) return [[]]; const r = axis(l[0].start, Math.max(...l.map(g => g.kids ? g.end : E.E(cal, g.t))), ui.px, visDays(d)), rows = [], ends = [], old = ui.preview && packMemo.get(p.id), now = new Map();
  for (const g of l) {
    const x = r.x(g.start), w = r.w(g.start, g.kids ? g.end : E.E(cal, g.t)), w0 = g.kids ? r.w(E.S(g.kids[0]), E.E(cal, g.kids[0])) : w, t = g.kids ? boldW(grpName(g.t)) : meas(g.t.name || 'Sans nom'), end = x + w + (t + 14 < w0 ? 0 : t + 24);
    let i = old && old.has(g.t.id) ? old.get(g.t.id) : ends.findIndex(e => e <= x); if (i < 0) i = rows.length; while (rows.length <= i) { rows.push([]); ends.push(-1e9); }
    rows[i].push(g); ends[i] = Math.max(ends[i], end); now.set(g.t.id, i);
  }
  if (!ui.preview) packMemo.set(p.id, now); return rows;
}
function Grp({ p, g, r, y, cal, badIds }) {
  const runs = []; for (const k of g.kids) { const l = runs[runs.length - 1], s = E.S(k), e = E.E(cal, k), b = badIds.has(k.id); if (l && s <= cal.next(l.e + 1)) { l.e = Math.max(l.e, e); l.b = l.b || b; } else runs.push({ s, e, b }); }
  const c = col(p), x = r.x(g.start), w = r.w(g.start, g.end), w0 = r.w(runs[0].s, runs[0].e), full = grpName(g.t), inside = boldW(full) + 14 < w0;
  return html`<g class="b mg" data-t=${g.t.id} data-g="1">${runs.length > 1 && html`<line x1=${x} x2=${x + w} y1=${y + 16} y2=${y + 16} stroke=${c} stroke-width="2" stroke-dasharray="3 3"/>`}<rect data-h="move" x=${x} y=${y + 6} width=${w} height="20" fill="transparent"/>
    ${runs.map(u => html`<g key=${u.s}><rect x=${r.x(u.s)} y=${y + 27} width=${r.w(u.s, u.e)} height="3" fill=${K.mark} pointer-events="none"/><rect class="bar shape" data-h="move" x=${r.x(u.s) + .75} y=${y + 6.75} width=${Math.max(2, r.w(u.s, u.e) - 1.5)} height="19" rx="3" fill=${c} stroke=${u.b ? K.bad : c} stroke-width=${u.b ? 2.5 : 1}/></g>`)}
    <text x=${inside ? x + 7 : x + w + 12} y=${y + 20.5} font-size="12" font-weight="600" fill=${inside ? txt(p) : K.ink} pointer-events="none">${full}</text></g>`;
}
/* Le rail : qui occupe le moyen, et quand. Présent dans toutes les vues. */
function Rail({ d, cal, conf, r, px, h, focus, sel, inter }) {
  const bk = ui.view === 'moyen' ? byMacro(cal, E.bookings(cal, d)) : E.bookings(cal, d), bars = []; let i = 0;
  while (i < bk.length) {                                     // réservations qui se chevauchent : réparties en hauteur
    let j = i, end = bk[i].end, lanes = []; const grp = [];
    while (j < bk.length && bk[j].start <= end) { let k = lanes.findIndex(e => e < bk[j].start); if (k < 0) k = lanes.length; lanes[k] = bk[j].end; grp.push([bk[j], k]); end = Math.max(end, bk[j].end); j++; }
    grp.forEach(([b, k]) => bars.push({ b, y: 5 + k * (h - 10) / lanes.length, h: (h - 10) / lanes.length - (lanes.length > 1 ? 1 : 0) })); i = j;
  }
  return html`<g><rect width=${r.W} height=${h} fill=${K.rail}/><${Back} r=${r} px=${px} cal=${cal} h=${h} dark/>
    ${E.closuresOf(d).map(c => html`<g key=${c.c.id}><rect x=${r.x(c.start)} y="3" width=${r.w(c.start, c.end)} height=${h - 6} fill="url(#hx)"/><text x=${r.x(c.start) + 6} y=${h / 2 + 4} font-size="12" fill="#fff" pointer-events="none">${cut(c.c.label || 'Indisponible', r.w(c.start, c.end) - 10)}</text></g>`)}
    ${bars.map(({ b, y, h: bh }) => { const x = r.x(b.start), w = r.w(b.start, b.end), dim = focus && !focus.includes(b.p.id), L = focus && focus.length === 1 && !dim ? b.t.name : b.p.name + (h > 50 ? ' : ' + b.t.name : ''), lab = h > 50 && !focus ? bandText(b, w - 12, Math.floor((bh - 4) / 14), (bars.filter(q => q.b !== b && q.b.start > b.end && q.y < y + bh && q.y + q.h > y).map(q => q.b.start).concat(E.closuresOf(d).filter(c => c.end > b.end).map(c => c.start)).reduce((m, s) => Math.min(m, r.x(s)), 1e9)) - x - w) : null; return html`<g key=${b.t.id + '-' + b.start} class=${'b' + (sel === b.t.id ? ' sel' : '') + (b.grp ? ' mg' : '')} data-t=${b.t.id} data-g=${b.grp ? 1 : null} opacity=${dim ? .62 : 1}><rect class="bar shape" data-h="move" x=${x + 1} y=${y} width=${Math.max(2, w - 2)} height=${bh} rx="3" fill=${col(b.p)} stroke=${sel === b.t.id ? '#fff' : 'none'} stroke-width="2"/>${lab ? lab.l.map((s, k) => html`<text key=${'l' + k} x=${lab.out ? x + w + 5 : x + 7} y=${y + bh / 2 + 4 + (k - (lab.l.length - 1) / 2) * 14} font-size="12" fill=${lab.out ? '#fff' : txt(b.p)} pointer-events="none">${s}</text>`) : bh > 12 && html`<text x=${x + 7} y=${y + bh / 2 + 4} font-size="12" fill=${txt(b.p)} pointer-events="none">${cut(L, w - 12)}</text>`}${inter && !b.grp && html`<rect class="hz" data-h="size" x=${x + w - Math.min(7, w / 3)} y=${y} width=${Math.min(7, w / 3)} height=${bh} fill="transparent"/>`}</g>`; })}
    ${zones(conf).map(c => html`<rect key=${c.start} x=${r.x(c.start)} y="1" width=${r.w(c.start, c.end)} height="5" fill="#ff4a59" pointer-events="none"/>`)}
    ${zones(conf).map(c => html`<rect key=${c.start + 'h'} x=${r.x(c.start) + 1} y="5" width=${Math.max(0, r.w(c.start, c.end) - 2)} height=${h - 8} fill="none" stroke="#ff4a59" stroke-width="2" pointer-events="none"/>`)}</g>`;
}
const Summary = ({ p, r, px, y, cal }) => { const s = E.span(cal, p); if (!s) return null; const x = r.x(s.start), w = r.w(s.start, s.end); return html`<g class="b" data-p=${p.id}><path class="bar" data-h="proj" d=${`M${x},${y + 11}h${w}v12l-5,-5h${-(w - 10)}l-5,5z`} fill=${col(p)}/></g>`; };

function rowsOf(d) {
  if (ui.view === 'moyen') { const cal = E.calendar(d.settings), l = d.projects.filter(p => p.tasks.some(t => t.moyen && t.dur)).flatMap(p => [...laneRows(d, cal, p).map((items, i) => ({ p, lane: true, items, more: i > 0, key: p.id + (i ? '~' + i : '') })), ...laneMacros(p).filter(m => ui.det.has(m.id)).flatMap((m, i, o) => p.tasks.filter(t => t.parent === m.id).map(t => ({ p, t, sub: o.length > 1 ? m.name : ' ', child: true, key: t.id })))]); return l.length ? [...l, { rate: true, key: 'rate' }] : l; }
  const of = p => { const ch = new Map(), out = []; for (const t of p.tasks) if (t.parent) { if (!ch.has(t.parent)) ch.set(t.parent, []); ch.get(t.parent).push(t); }
    for (const t of p.tasks) { const k = ch.get(t.id); if (t.parent && ui.collapsed.has(t.parent)) continue; out.push({ p, t, key: t.id, child: !!t.parent, kids: k, macro: !!k, folded: !!k && ui.collapsed.has(t.id) }); }
    if (ui.addTo === p.id) out.push({ p, add: p.id, key: 'add' + p.id }); else if (ui.addTo) { let i = -1; out.forEach((q, j) => { if (q.t.id === ui.addTo || q.t.parent === ui.addTo) i = j; }); if (i >= 0) out.splice(i + 1, 0, { p, add: ui.addTo, key: 'add' + ui.addTo }); } return out; };
  if (isList()) return shown(d).flatMap(p => [{ p, proj: true, key: p.id }, ...(ui.collapsed.has(p.id) ? [] : of(p))]);
  const p = getP(d, ui.view); return p ? of(p) : [];
}
/* Simulation : position d'origine des activités déplacées */
function Ghosts({ rows, r, cal }) {
  if (!ui.sim) return null; const b = new Map(ui.sim.base.projects.flatMap(p => p.tasks.map(t => [t.id, t]))), out = [];
  rows.forEach((q, i) => { if (q.add || q.rate || q.proj) return; for (const t of q.lane ? q.items.flatMap(g => g.kids || [g.t]) : [q.t]) { const o = b.get(t.id); if (!o || !o.dur || (o.start === t.start && o.dur === t.dur)) continue; out.push(html`<rect key=${t.id} x=${r.x(E.S(o)) + 1} y=${i * RH + 5} width=${Math.max(2, r.w(E.S(o), E.E(cal, o)) - 2)} height="22" rx="3" fill="none" stroke=${K.soft} stroke-width="1.5" stroke-dasharray="4 3"/>`); } });
  return html`<g pointer-events="none">${out}</g>`;
}
/* Part des jours ouvrés disponibles où le moyen est occupé, par semaine ou par mois */
let rateKey = [], rateVal = null;
function rates(d, cal, r, px) {
  const wk = px >= 7, k = [d, wk, r.a, r.b]; if (k.every((x, i) => x === rateKey[i])) return rateVal; const P = [];
  if (wk) for (let m = r.a - E.dow(r.a); m <= r.b; m += 7) P.push([m, m + 6]); else for (let m = r.a - E.parts(r.a).d + 1; m <= r.b;) { let n = m + 32; n -= E.parts(n).d - 1; P.push([m, n - 1]); m = n; }
  rateKey = k; return rateVal = E.usage(cal, d, P).filter(u => u.rate != null);
}
const Rate = ({ d, r, px, y, cal }) => html`<g pointer-events="none">${rates(d, cal, r, px).map(u => { const a = Math.max(u.a, r.a), b = Math.min(u.b, r.b), x = r.x(a), w = r.w(a, b), h = Math.round(26 * u.rate), s = Math.round(u.rate * 100) + ' %'; return w > 2 && html`<g key=${u.a}><rect x=${x + 1} y=${y + 4} width=${w - 2} height="26" fill=${K.off}/>${h > 0 && html`<rect x=${x + 1} y=${y + 30 - h} width=${w - 2} height=${h} fill=${K.accent} opacity=".38"/>`}${w > meas(s) + 4 && html`<text class="num" x=${x + w / 2} y=${y + 21.5} text-anchor="middle" font-size="12" fill=${u.used ? K.ink : K.soft}>${s}</text>`}</g>`; })}</g>`;
const isSel = id => ui.sel && !ui.sel.link && (ui.sel.id === id || (ui.multi.has(id) && multi().includes(id)));
const Bars = ({ rows, r, px, cal, badIds, inter, d }) => html`<g>${rows.map((q, i) => q.add ? null : q.rate ? html`<${Rate} key="rate" d=${d} r=${r} px=${px} y=${i * RH} cal=${cal}/>` : q.macro ? html`<${Macro} key=${q.key} crit=${critHas(q.p, q.t)} q=${q} r=${r} px=${px} y=${i * RH} cal=${cal} badIds=${badIds} sel=${inter && isSel(q.t.id)} inter=${inter}/>` : q.proj ? html`<${Summary} key=${'s' + q.key} p=${q.p} r=${r} px=${px} y=${i * RH} cal=${cal}/>` : q.lane ? q.items.map(g => g.kids ? html`<${Grp} key=${g.t.id} p=${q.p} g=${g} r=${r} y=${i * RH} cal=${cal} badIds=${badIds}/>` : html`<${Bar} key=${g.t.id} crit=${critHas(q.p, g.t)} p=${q.p} t=${g.t} r=${r} px=${px} y=${i * RH} cal=${cal} bad=${badIds.has(g.t.id)} sel=${inter && isSel(g.t.id)} inter=${inter}/>`) : html`<${Bar} key=${q.t.id} crit=${critHas(q.p, q.t)} p=${q.p} t=${q.t} r=${r} px=${px} y=${i * RH} cal=${cal} bad=${badIds.has(q.t.id)} sel=${inter && isSel(q.t.id)} inter=${inter}/>`)}</g>`;
const critHas = (p, t) => { const c = critOf(p); return !!c && c.has(t.id); };
const badSet = conf => new Set(conf.flatMap(c => c.b ? [c.a.t.id, c.b.t.id] : [c.a.t.id]));

const spanOf = (cal, ps) => { const l = ps.map(p => E.span(cal, p)).filter(Boolean); return l.length ? { start: Math.min(...l.map(s => s.start)), end: Math.max(...l.map(s => s.end)) } : null; };
const focusIds = d => ui.view === 'moyen' || ui.view === 'all' ? null : shown(d).map(p => p.id);
function extent(d, cal) { let a = Infinity, b = -Infinity; for (const p of d.projects) { const s = E.span(cal, p); if (s) { a = Math.min(a, s.start); b = Math.max(b, s.end); } } for (const c of E.closuresOf(d)) { a = Math.min(a, c.start); b = Math.max(b, c.end); } return a === Infinity ? null : { a, b }; }
function range(d, cal, width) {
  const T = E.today(), x = extent(d, cal) || { a: T, b: T }; let a = Math.min(x.a, T) - 21; a -= E.dow(a); if (ui.r0 != null) a = Math.min(a, ui.r0); 
  let b = Math.max(x.b, T) + 70; const days = visDays(d); b = Math.max(b, axis(a, b, ui.px, days).plus(a, Math.ceil(width / ui.px))); return axis(a, b, ui.px, days);
}

/* ---------- export image / impression ---------- */
/* ---------- export ----------
   Les choix par défaut viennent des Réglages (propres au poste) ; la fenêtre Exporter permet de les changer pour une fois. */
const EXP0 = { logo: true, date: true, user: true, links: true, crit: false, legend: true, detail: 'ecran', scale: 'ecran', paper: 'A4 landscape', foot: '' };
const expPrefs = () => ({ ...EXP0, ...(ui.prefs.exp || {}) });
const PAPERS = { 'A4 landscape': ['A4 paysage', 281, 188], 'A4 portrait': ['A4 portrait', 194, 275], 'A3 landscape': ['A3 paysage', 404, 275], 'A3 portrait': ['A3 portrait', 281, 398] };
/* Le dernier export est retenu : contenu et mise en page pour tous les plannings (exp) ; vue, période, titre et nom pour chaque planning (expLast) */
const expKey = () => ui.space ? ui.space.id : 'demo';
function expStart(key = expKey()) {
  const p = expPrefs(), v = ui.view, l = (ui.prefs.expLast || {})[key] || {}, known = l.view === 'moyen' || l.view === 'all' || (l.view === 'some' && v === 'some') || !!getP(rep.doc, l.view);
  return { ...p, ...(ui.prefs.exp ? {} : { links: ui.prefs.links, crit: shown(rep.doc).some(critOn) }), view: known ? l.view : v, from: l.from || '', to: l.to || '', title: known && l.title || '', name: l.name || me || '', common: l.common !== false };
}
function expSave(o, k = expKey()) {
  const last = { ...(ui.prefs.expLast || {}) }; delete last[k]; last[k] = { view: o.view, from: o.from, to: o.to, title: o.title.trim(), name: o.name.trim() === (me || '') ? '' : o.name.trim(), common: o.common };
  ui.prefs = { ...ui.prefs, expLast: Object.fromEntries(Object.entries(last).slice(-40)) }; setPref('exp', Object.fromEntries(Object.keys(EXP0).map(x => [x, o[x]])));
}
function expReset(k = expKey()) { const last = { ...(ui.prefs.expLast || {}) }; delete last[k]; ui.prefs = { ...ui.prefs, expLast: last }; setPref('exp', null); }
/* Le dessin lit l'état de l'écran : on le règle le temps de l'export, puis on le remet */
function withView(o, fn) {
  const keep = { view: ui.view, collapsed: ui.collapsed, det: ui.det, px: ui.px, addTo: ui.addTo, prefs: ui.prefs }, d = rep.doc;
  try {
    ui.addTo = null; ui.view = o.view; ui.prefs = { ...ui.prefs, links: o.links, critAll: o.crit && (ui.prefs.critAll || !shown(d).some(critOn)), crit: o.crit ? ui.prefs.crit : [] };
    if (o.detail !== 'ecran') { const ms = d.projects.flatMap(p => p.tasks.filter(t => isMacro(p, t)).map(t => t.id)); ui.collapsed = new Set(o.detail === 'projets' ? d.projects.map(p => p.id) : o.detail === 'macros' ? ms : []); ui.det = new Set(o.detail === 'tout' ? ms : []); }
    ui.px = { jours: 34, semaines: 14, mois: 4 }[o.scale] || ui.px; return fn();
  } finally { Object.assign(ui, keep); }
}
const expSpan = o => { const a = o.from ? E.fromISO(o.from) : null, b = o.to ? E.fromISO(o.to) : null; return { a, b: a != null && b != null && b < a ? a : b }; };
const exportSVG = o => withView(o, () => drawSkinned(o));
/* PowerPoint : une diapositive reste lisible jusqu'à PPR lignes ; au-delà, le planning continue sur la suivante */
const PPR = 16;
function paginate(rows) {
  if (rows.length <= PPR + 3) return [rows]; const out = []; let i = 0;
  while (i < rows.length) { let n = Math.min(rows.length, i + PPR); if (n < rows.length) { const z = n; while (n > i + 6 && !(rows[n].proj || (rows[n].lane && !rows[n].more))) n--; if (n <= i + 6) for (n = z; n > i + 1 && (rows[n - 1].proj || rows[n].more || rows[n].rate || rows[n].child);) n--; if (n <= i + 1) n = z; } const l = rows.slice(i, n); if (i && isList() && l[0].t) l.unshift({ p: l[0].p, proj: true, suite: true, key: 'suite' }); out.push(l); i = n; } return out;      // on coupe de préférence entre deux projets
}
/* ---------- Excel ----------
   Une feuille « Planning » par moyen, dessinée avec les cellules, et une feuille « Activités » à filtrer et à trier. */
async function logoImage(src) {                   // votre logo, ou celui de PlanWil, en 34 px de haut
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="506" height="128" viewBox="0 0 253 64">${(() => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); render(html`${tile(false)}<path d=${WORD} fill="#15181b"/>`, g); return g.innerHTML; })()}</svg>`, i = new Image();
  i.src = src || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); try { await i.decode(); } catch (e) { return null; } const z = Math.min(34 / i.naturalHeight, 190 / i.naturalWidth), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * z * 3)); c.height = Math.max(1, Math.round(i.naturalHeight * z * 3));
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/png')); return { ext: 'png', w: i.naturalWidth * z, h: i.naturalHeight * z, data: new Uint8Array(await b.arrayBuffer()) };
}
function planSheet(o) {
  const keep = K; K = SKINS.clair; try { return withView(o, () => {
    const d = rep.doc, cal = E.calendar(d.settings), moy = ui.view === 'moyen', conf = E.conflicts(cal, d), x0 = moy || ui.view === 'all' ? extent(d, cal) : spanOf(cal, shown(d)), sp = expSpan(o), a = sp.a ?? (x0 ? x0.a ?? x0.start : E.today()), b = Math.max(a, sp.b ?? (x0 ? x0.b ?? x0.end : E.today() + 30)), days = b - a + 1;
    let unit = { jours: 'j', semaines: 's', mois: 'm' }[o.scale] || (days <= 120 ? 'j' : days <= 800 ? 's' : 'm'); if (unit === 'j' && days > 1100) unit = 's'; if (unit === 's' && days > 7000) unit = 'm';
    const first = unit === 's' ? a - E.dow(a) : unit === 'm' ? a - E.parts(a).d + 1 : a, step = s => unit === 'j' ? s + 1 : unit === 's' ? s + 7 : s + 32 - E.parts(s + 31).d, U = []; for (let s = first; s <= b; s = step(s)) U.push([s, step(s) - 1]);
    const F = 5, off = ([s, e]) => { for (let i = s; i <= e; i++) if (cal.isWork(i)) return false; return true; }, G = K.hair, today = E.today(), now = U.findIndex(([s, e]) => today >= s && today <= e), H = { fill: K.rail, color: '#ffffff', bold: true, mid: 1 }, rows = [], merges = [], title = (o.title.trim() || viewName()) + (ui.sim ? ' (simulation)' : '');
    const push = (cells, x = {}) => rows.push({ cells, ...x }) - 1; push([], { h: 34 }); push([{ v: title, s: { bold: true, sz: 16, mid: 1 } }], { h: 25 });
    push([{ v: [o.date ? 'Exporté le ' + fmt(today) : '', o.user && o.name.trim() ? 'par ' + o.name.trim() : '', sp.a != null || sp.b != null ? `du ${fmt(a)} au ${fmt(b)}` : ''].filter(Boolean).join(' '), s: { color: K.soft, mid: 1 } }], { h: 18 }); push([], { h: 8 });
    // en-tête : mois (ou années), puis jours, semaines ou mois
    const top = [...['Activité', 'Début', 'Fin', 'Jours', 'Fait'].map((v, i) => ({ v, s: { ...H, align: i ? 'center' : 'left' } }))], bot = top.map(c => ({ s: c.s })), hd = rows.length; let last = null, from = 0; for (let i = 0; i < F; i++) merges.push([i, hd, i, hd + 1]);
    const label = ([s]) => { const q = E.parts(unit === 's' ? s + 3 : s); return unit === 'm' ? String(q.y) : (unit === 's' ? MS : ML)[q.m] + ' ' + q.y; }; U.forEach((u, i) => { const l = label(u); if (l !== last) { if (last != null && F + i - 1 > from) merges.push([from, hd, F + i - 1, hd]); from = F + i; last = l; } top.push({ v: from === F + i ? l : '', s: { ...H, left: '#555d66' } }); const q = E.parts(u[0]); bot.push({ v: unit === 'j' ? q.d : unit === 's' ? E.isoWeek(u[0]) : MS[q.m], s: { fill: i === now ? K.accent : off(u) ? '#3a4148' : K.rail, color: '#ffffff', bold: i === now, sz: 8, align: 'center', mid: 1 } }); });
    if (F + U.length - 1 > from) merges.push([from, hd, F + U.length - 1, hd]); push(top, { h: 18 }); push(bot, { h: 16 });
    const hit = (u, s, e) => s <= u[1] && e >= u[0], base = u => ({ fill: off(u) ? K.off : K.paper, bottom: G });
    const line = (name, s, e, n, done, st, paint, lvl) => push([{ v: name, s: { mid: 1, bottom: G, ...st, indent: lvl || 0 } }, ...[[s, 'date'], [e, 'date'], [n, 'int'], [done == null ? null : done / 100, 'pct']].map(([v, f]) => ({ v, s: { fmt: f, align: 'center', mid: 1, bottom: G, ...st } })), ...U.map(u => { const z = paint(u); return { v: z && z.v, s: z ? { ...base(u), ...z.s } : base(u) }; })], { h: 18, lvl });
    // bande du moyen : qui l'occupe ; en rouge, les conflits
    const bk = E.bookings(cal, d), cl = E.closuresOf(d); push([{ v: d.resource.name, s: H }, ...[0, 0, 0, 0].map(() => ({ s: H })), ...U.map(u => { const c = conf.some(x => hit(u, x.start, x.end)), q = bk.find(x => hit(u, x.start, x.end)), k = cl.some(x => hit(u, x.start, x.end)); return { v: c ? '!' : '', s: { fill: c ? K.bad : q ? col(q.p) : k ? '#6b7680' : off(u) ? '#3a4148' : K.rail, color: '#ffffff', bold: true, align: 'center', mid: 1 } }; })], { h: 22 });
    const badOf = t => conf.filter(x => x.a.t.id === t.id || (x.b && x.b.t.id === t.id));
    for (const p of viewProjects()) {
      const ts = p.tasks.filter(t => { const mac = isMacro(p, t), occ = (t.moyen && t.dur) || (mac && E.kids(p, t.id).some(k => k.moyen && k.dur)); return !(o.detail === 'macros' && t.parent) && !(moy && !occ) && inSpan(o, E.S(t), E.E(cal, t)); }); if (moy ? !ts.length : !p.tasks.length) continue;
      const s = moy ? { start: Math.min(...ts.map(E.S)), end: Math.max(...ts.map(t => E.E(cal, t))) } : E.span(cal, p); if (!inSpan(o, s.start, s.end)) continue; const c = col(p);
      line(p.name, s.start, s.end, cal.count(s.start, s.end), Math.round(E.progress(p)), { bold: true, fill: K.proj }, u => hit(u, s.start, s.end) ? { s: { fill: mix(c, .45) } } : { s: { fill: K.proj } });
      if (o.detail !== 'projets' || moy) for (const t of ts) { const mac = isMacro(p, t), A = E.S(t), B = E.E(cal, t), bad = badOf(t), up = t.parent && ts.some(q => q.id === t.parent);
        line(t.name || 'Sans nom', A, B, t.dur, t.done, mac ? { bold: true } : {}, u => !hit(u, A, B) ? null : t.dur === 0 ? { v: '◆', s: { color: c === '#6bb0ec' ? '#1d5fc4' : c, align: 'center', mid: 1, bold: true } } : bad.some(x => hit(u, x.start, x.end)) ? { v: '!', s: { fill: K.bad, color: '#ffffff', align: 'center', mid: 1, bold: true } } : { s: { fill: mac ? mix(c, .7) : t.moyen ? c : mix(c, .3) } }, up ? 2 : 1); }
    }
    if (o.legend) { push([]); push([{ v: `Légende : couleur pleine, occupe ${d.resource.name} ; couleur claire, ne l’occupe pas ; rouge avec « ! », conflit ; ◆, jalon.`, s: { color: K.soft } }]); } if (o.foot.trim()) push([{ v: o.foot.trim(), s: { color: K.soft } }]);
    return { name: title, sheet: { cols: [34, 11.5, 11.5, 7, 7, ...U.map(() => unit === 'j' ? 3.2 : unit === 's' ? 4 : 6)], rows, merges, freeze: [1, hd + 3], paper: o.paper, titles: [hd + 1, hd + 2] }, logo: o.logo ? d.resource.logo || '' : null };
  }); } finally { K = keep; }
}
function listSheet(L, head, multi, paper) {
  const H = { fill: '#15181b', color: '#ffffff', bold: true, mid: 1, wrap: 1 }, k = multi ? 1 : 0, G = { bottom: '#e9ecef', wrap: 1 }, W = [24, 26, 34, 12, 10, 12, 12, 12, 34, 50];
  return { name: 'Activités', cols: multi ? [22, ...W] : W, freeze: [0, 1], filter: `A1:${Xlsx.colName(head.length - 1)}${L.length + 1}`, paper, titles: [1, 1], rows: [{ h: 32, cells: head.map(v => ({ v, s: H })) }, ...L.map(r => ({ cells: r.map((v, i) => { const q = i - k; return q === 3 || q === 5 ? { v, s: { ...G, fmt: 'date', align: 'center' } } : q === 7 ? { v: v / 100, s: { ...G, fmt: 'pct', align: 'center' } } : q === 4 || q === 6 ? { v, s: { ...G, align: 'center' } } : { v, s: G }; }) }))] };
}
/* l : [{ r, o }], un élément par planning */
async function exportXLSX(l, name) {
  try {
    const multi = l.length > 1, P = l.map(q => withRep(q.r, () => planSheet(q.o), ui.sim)), one = l[0], head = csvHead(multi ? 'le moyen' : one.r.doc.resource.name).map(x => x.replace(' (%)', '')), A = l.flatMap(q => withRep(q.r, () => actRows(q.o).map(r => multi ? [rep.doc.resource.name, ...r] : r)));
    const sheets = []; for (const p of P) sheets.push({ ...p.sheet, name: multi ? p.name : 'Planning', image: p.logo != null ? await logoImage(p.logo) : null });
    download(name + '.xlsx', Xlsx.build([...sheets, listSheet(A, multi ? ['Moyen', ...head] : head, multi, one.o.paper)], { title: name, author: one.o.user ? one.o.name.trim() : '' }));
  } catch (e) { console.error(e); toast('Le classeur Excel n’a pas pu être créé.'); }
}
const slidesOf = o => { const q = { ...o, scale: o.scale === 'ecran' ? 'page' : o.scale }, first = exportSVG({ ...q, page: 0 }), l = [first]; for (let i = 1; i < first.pages; i++) l.push(exportSVG({ ...q, page: i })); return l; };
function exportPPTX(o, l = slidesOf(o), name = expName(o)) {
  Pptx.build(l, { title: name, author: o.user ? o.name.trim() : '', widthOf: meas }).then(b => download(name + '.pptx', b), e => { console.error(e); toast('La présentation n’a pas pu être créée.'); });
}
function drawSkinned(o) { const k = K; K = SKINS.clair; try { return drawExport(o); } finally { K = k; } }      // sur papier ou dans un document : toujours l'apparence claire
function drawExport(o) {
  const d = rep.doc, cal = E.calendar(d.settings), conf = E.conflicts(cal, d), rw = () => rowsOf(d).filter(q => !q.add); let rows = rw(), s = null;
  if (ui.view !== 'moyen' && ui.view !== 'all') s = spanOf(cal, shown(d)); if (!s) { const x = extent(d, cal) || { a: E.today(), b: E.today() + 30 }; s = { start: x.a, end: x.b }; }
  { const q = expSpan(o); s = { start: q.a ?? s.start, end: q.b ?? s.end }; if (s.end < s.start) s.end = s.start; }
  const LW = 270, LM = o.align ? o.align.room : labelRoom(cal, d), nr = Math.max(rows.length, o.align ? o.align.n : 0), nd = s.end - s.start + 10, [, pw, ph] = o.page != null ? [0, 16, 9] : PAPERS[o.paper] || PAPERS['A4 landscape'], px = Math.max(o.scale === 'page' ? Math.min(60, (pw / ph * ((o.page != null ? Math.max(9, Math.min(PPR, nr)) : nr) * RH + 210) - LW - LM) / nd) : ui.px, 480 / nd), a0 = s.start - 3, days = visDays(d), r = axis(a0 - E.dow(a0), axis(a0, a0, px, days).plus(s.end, 5 + Math.ceil(LM / px)), px, days);
  if (px !== ui.px) { ui.px = px; rows = rw(); } let pages = 1; if (o.page != null) { const l = paginate(rows); pages = l.length; rows = l[o.page]; }
  const TW = r.W, RL = ui.view === 'moyen' ? 64 : 40, H0 = 62, W = LW + TW, HB = H0 + SC + RL + rows.length * RH, leg = o.legend ? [[k => html`<rect width="24" height="9" y="1" rx="2" fill="#6b7680"/><rect width="24" height="3" y="10" fill=${k.mark}/>`, 'Occupe ' + cut(d.resource.name, 150)], [k => html`<rect x=".5" y="1.5" width="23" height="10" rx="2" fill=${k.line} stroke="#6b7680"/>`, 'Ne l’occupe pas'], [k => html`<rect x="1" y="2" width="22" height="9" rx="2" fill="none" stroke=${k.bad} stroke-width="2.5"/>`, 'Conflit'], ...(o.crit ? [[k => html`<rect width="24" height="4" y="4" rx="1" fill=${k.crit}/>`, 'Chemin critique']] : [])] : [], foot = o.foot.trim(), lw = leg.reduce((n, x) => n + 30 + meas(x[1]) + 22, 12), two = leg.length && foot && lw + meas(foot) + 24 > W, HF = leg.length || foot ? (two ? 54 : 34) : 14, H = HB + HF;
  const own = d.resource.logo, LGW = o.logo ? (own ? 140 : 127) : 0, stamp = [o.date ? 'Exporté le ' + fmt(E.today()) : '', o.user && o.name.trim() ? 'par ' + cut(o.name.trim(), 190) : ''].filter(Boolean), sw = Math.max(0, ...stamp.map(meas)), xr = W - 12 - (LGW ? LGW + 18 : 0), ph0 = getP(d, ui.view) && getP(d, ui.view).photo, title = (o.title.trim() || viewName()) + (ui.sim ? ' (simulation)' : '') + (pages > 1 ? ` (${o.page + 1}/${pages})` : ''), sub = expSpan(o), period = sub.a != null || sub.b != null ? `Du ${fmt(s.start)} au ${fmt(s.end)}` : '', tw = Math.max(80, xr - sw - 30 - (ph0 ? 54 : 12));
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const name = q => q.more ? '' : q.rate ? 'Taux d’occupation' : q.t ? q.t.name + (q.folded ? ` (${q.kids.length})` : '') : q.p.name + (q.suite ? ' (suite)' : '');
  render(html`<${Defs}/><rect width=${W} height=${H} fill=${K.paper}/>${ph0 && html`<image href=${ph0} x="10" y="13" width="36" height="36"/>`}<text x=${ph0 ? 54 : 12} y=${period ? 30 : 37} font-size="19" font-weight="600" class="num" fill=${K.ink}>${cut(title, tw / 1.7)}</text>${period && html`<text x=${ph0 ? 54 : 12} y="48" font-size="12" fill=${K.soft}>${period}</text>`}${LGW > 0 && (own ? html`<image href=${own} x=${W - 152} y="13" width="140" height="36" preserveAspectRatio="xMaxYMid meet"/>` : html`<g transform=${`translate(${W - 139},15) scale(.5)`}>${tile(false)}<path d=${WORD} fill=${K.ink}/></g>`)}${stamp.map((x, i) => html`<text key=${'st' + i} x=${xr} y=${(stamp.length > 1 ? 28 : 36) + i * 17} font-size="12" text-anchor="end" fill=${K.soft}>${x}</text>`)}
    <g transform=${`translate(${LW},${H0})`}><${Scale} r=${r} px=${px} cal=${cal}/></g>
    <g transform=${`translate(${LW},${H0 + SC})`}><${Rail} d=${d} cal=${cal} conf=${conf} r=${r} px=${px} h=${RL} focus=${focusIds(d)}/></g>
    <g transform=${`translate(${LW},${H0 + SC + RL})`}><${Back} r=${r} px=${px} cal=${cal} h=${rows.length * RH}/>${ui.prefs.links && html`<${Links} rows=${rows} r=${r} px=${px} cal=${cal}/>`}<${Bars} rows=${rows} r=${r} px=${px} cal=${cal} badIds=${badSet(conf)} d=${d}/>${ui.view !== 'moyen' && ui.prefs.links && html`<${ExtMarks} rows=${rows} r=${r} px=${px} cal=${cal} d=${d}/>`}</g>
    <rect x="0" y=${H0} width=${LW} height=${HB - H0} fill=${K.paper}/><rect x="0" y=${H0 + SC} width=${LW} height=${RL} fill=${K.rail}/>${d.resource.photo && html`<image href=${d.resource.photo} x="10" y=${H0 + SC + 5} width=${RL - 10} height=${RL - 10}/>`}<text x=${d.resource.photo ? RL + 10 : 12} y=${H0 + SC + RL / 2 + 5} font-size="14" font-weight="600" fill="#fff">${cut(d.resource.name, LW - 30 - (d.resource.photo ? RL : 0))}</text>
    ${rows.map((q, i) => html`<g transform=${`translate(0,${H0 + SC + RL + i * RH})`}>${!q.t && !q.rate && !q.more && (q.p.photo ? html`<rect x="8" y="4" width="26" height="26" rx="3" fill=${col(q.p)}/><image href=${q.p.photo} x="10" y="6" width="22" height="22"/>` : html`<rect x="12" y="11" width="11" height="11" rx="2" fill=${col(q.p)}/>`)}<text x=${(q.t ? (isList() || q.sub ? 40 : 12) : 40) + (q.child ? 16 : 0)} y="21" font-size="13" font-weight=${q.t && !q.macro ? 400 : 600} fill=${K.ink}>${cut(name(q), LW - 50)}</text><line x1="0" x2=${W} y1="33.5" y2="33.5" stroke=${K.hair}/></g>`)}
    <line x1=${LW - .5} x2=${LW - .5} y1=${H0} y2=${HB} stroke=${K.tick}/>
    ${leg.length > 0 && (() => { let x = 12; return leg.map(([f, t]) => { const g = html`<g key=${t} transform=${`translate(${x},${HB + 12})`}>${f(K)}<text x="30" y="11" font-size="12" fill=${K.soft}>${t}</text></g>`; x += 30 + meas(t) + 22; return g; }); })()}${foot && html`<text x=${two || !leg.length ? 12 : W - 12} y=${HB + (two ? 43 : 23)} font-size="12" text-anchor=${two || !leg.length ? 'start' : 'end'} fill=${K.soft}>${cut(foot, W - 24)}</text>`}`, el);
  el.innerHTML = el.innerHTML.replace(/url\(#/g, 'url(#x-').replace(/ id="/g, ' id="x-');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H); el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  el.setAttribute('font-family', 'Segoe UI, system-ui, sans-serif'); return { el, W, H, pages };
}
const expName = o => withView(o, () => 'PlanWil ' + (o.title.trim() || viewName()));
function exportPNG(o) {
  const { el, W, H } = exportSVG(o), k = Math.min(2, 16000 / W, 16000 / H), im = new Image();
  im.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? download(expName(o) + '.png', b) : toast('Image trop grande : réduisez l’échelle puis réessayez.')); };
  im.onerror = () => toast('L’image n’a pas pu être créée.'); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
}
function printView(o, els, name) {
  const b = document.getElementById('print'), s = document.createElement('style'), p = PAPERS[o.paper] ? o.paper : 'A4 landscape'; s.textContent = `@page{size:${p};margin:8mm}@media print{#print svg{max-height:${PAPERS[p][2]}mm}}`;
  b.replaceChildren(s, ...(els || [exportSVG(o).el]).map(el => { const q = document.createElement('div'); q.className = 'pg'; q.append(el); return q; })); const t = document.title; document.title = name || expName(o); setTimeout(() => { window.print(); document.title = t; }, 50);       // le titre sert de nom au PDF
}

/* ---------- planning interactif ---------- */
let scEl = null, tableW = 0;
const zoomTo = (px, cx) => { const a = ui.r, w = scEl.clientWidth - tableW; cx = cx ?? w / 2; const i = a.i0 + (scEl.scrollLeft + cx) / ui.px; ui.px = Math.min(60, Math.max(.8, px)); ui.keep = { i, cx }; paint(); };
const goTo = (day, frac = .25) => { if (!scEl) return; scEl.scrollLeft = ui.r.x(day) - (scEl.clientWidth - tableW) * frac; };
/* Place à garder à droite pour le nom des dernières activités */
const labelRoom = (cal, d) => { const ps = ui.view === 'moyen' ? d.projects : shown(d), l = ps.flatMap(p => p.tasks).filter(t => ui.view !== 'moyen' || t.moyen || d.projects.some(p => isMacro(p, t))), e = Math.max(0, ...l.map(t => E.E(cal, t))); return Math.min(360, Math.max(130, ...l.filter(t => E.E(cal, t) > e - 14).map(t => boldW(t.name || '') + 60))); };
function fitAll() { const d = rep.doc, cal = E.calendar(d.settings), s = focusIds(d) ? spanOf(cal, shown(d)) : null, x = s ? { a: s.start, b: s.end } : extent(d, cal); if (!x) return; const w = scEl.clientWidth - tableW - labelRoom(cal, d); ui.px = Math.min(40, Math.max(.8, w / (axis(x.a, x.b, 1, visDays(d)).W + 3))); ui.keep = { day: x.a, cx: ui.px * 1.5 }; paint(); }

class Gantt extends Component {
  componentDidMount() { this.ro = new ResizeObserver(() => { const w = scEl.clientWidth; if (w !== this.w) { this.w = w; this.forceUpdate(); } }); this.ro.observe(scEl); scEl.addEventListener('wheel', this.wheel = e => { if (!e.ctrlKey) return; e.preventDefault(); zoomTo(ui.px * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX - scEl.getBoundingClientRect().left - tableW); }, { passive: false }); this.after(); this.forceUpdate(); }
  componentWillUnmount() { this.ro.disconnect(); }
  componentDidUpdate() { this.after(); }
  after() {
    if (ui.keep) { scEl.scrollLeft = (ui.keep.day != null ? ui.r.x(ui.keep.day) : (ui.keep.i - ui.r.i0) * ui.px) - ui.keep.cx; ui.keep = null; this.onScroll(); }
    else if (this.lastN && this.lastN !== ui.r.n) scEl.scrollLeft = ui.r.x(this.left); else if (this.lastA != null && this.lastA !== ui.r.i0) scEl.scrollLeft += (this.lastA - ui.r.i0) * ui.px; this.lastA = ui.r.i0; this.lastN = ui.r.n; this.left = ui.r.at(scEl.scrollLeft);
    if (ui.focusName) { const i = scEl.querySelector(`[data-row="${ui.focusName}"] .name input`); if (i) { ui.focusName = null; i.focus({ preventScroll: true }); i.select(); } }
    if (ui.scrollDay != null) { goTo(ui.scrollDay, .08); ui.scrollDay = null; }
    if (ui.scrollTo) { ui.scrollTo = false; const x = extent(rep.doc, E.calendar(rep.doc.settings)); goTo(x && (x.a > E.today() + 60 || x.b < E.today()) ? x.a : E.today(), .2); }
    if (ui.reveal) { const id = ui.reveal, f = find(rep.doc, id); if (f && f.t.parent && ui.view === 'moyen' && !ui.det.has(f.t.parent)) { ui.det.add(f.t.parent); return paint(); } if (f && f.t.parent && ui.collapsed.has(f.t.parent) && ui.view !== 'moyen') { ui.collapsed.delete(f.t.parent); saveFold(); return this.forceUpdate(); } ui.reveal = null; const i = rowsOf(rep.doc).findIndex(q => q.t && q.t.id === id); if (f) { const x = ui.r.x(E.S(f.t)), w = scEl.clientWidth - tableW; if (x < scEl.scrollLeft || x > scEl.scrollLeft + w - 80) goTo(E.S(f.t), .35); } if (i >= 0) { const y = (i + 2) * RH + this.hh, v = scEl.clientHeight; if (y > scEl.scrollTop + v) scEl.scrollTop = y - v; else if (i * RH < scEl.scrollTop) scEl.scrollTop = i * RH; } }
  }
  onScroll = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.forceUpdate(); }); };
  down = e => {
    if (e.button) return; const h = e.target.closest('[data-h]'), lk = e.target.closest('.lk'), xl = e.target.closest('.xl');
    if (xl) { e.preventDefault(); ui.tip = null; return goSel(xl.dataset.go); }
    if (lk) { select(lk.dataset.to, lk.dataset.l); return; }
    if (!h) { select(null); return; }
    const g = h.closest('.b'), kind = h.dataset.h, id = g.dataset.t, pid = g.dataset.p, inRail = !!h.closest('.railsvg'), lock = inRail && ui.view !== 'moyen', grp = !!g.dataset.g;
    e.preventDefault(); if (document.activeElement) document.activeElement.blur(); ui.tip = null; if (id && e.ctrlKey && !lock && !grp) return selectMore(id); ui.press = !ui.sel; const many = id && kind === 'move' && !lock && multi().includes(id) ? multi() : null; if (id && !many && !grp) select(id);
    const x0 = e.clientX + scEl.scrollLeft, A0 = ui.r.i0; let last = e, moved = false, n = null, timer; const cal = E.calendar(rep.doc.settings), src = id && find(rep.doc, id);
    if (id && !src) { ui.press = false; return; } const s0 = id ? E.S(src.t) : null, e0 = id ? E.E(cal, src.t) : null; let fn = null;
    const upd = () => {
      const dx = last.clientX + scEl.scrollLeft - x0 + (A0 - ui.r.i0) * ui.px, k = Math.round(dx / ui.px);
      if (kind === 'link') { const b = scEl.getBoundingClientRect(), o = document.elementFromPoint(last.clientX, last.clientY), og = o && o.closest && o.closest('.b[data-t]'), or = o && o.closest && o.closest('[data-row]'); const over = og ? og.dataset.t : or ? or.dataset.row : null; ui.drag = { kind, from: id, over: over !== id ? over : null, x: last.clientX - b.left + scEl.scrollLeft - tableW, y: last.clientY - b.top + scEl.scrollTop - this.hh }; return paint(); }
      if (k === n) return; n = k; const snap = d => k < 0 ? cal.prev(d) : cal.next(d);
      if (kind === 'move') { const ns = snap(ui.r.shift(s0, k)), q = ns >= s0 ? cal.count(s0, ns) - 1 : 1 - cal.count(ns, s0); fn = many ? d => nudgeMany(d, many, q) : last.shiftKey || isMacro(src.p, src.t) ? d => nudge(d, id, q, last.shiftKey) : d => { const f = find(d, id); if (!f) return false; f.t.start = E.toISO(ns); }; this.want = ns; }
      else if (kind === 'size') { const dur = Math.max(1, cal.count(s0, Math.max(s0, ui.r.shift(e0, k)))); fn = d => { const f = find(d, id); if (!f) return false; f.t.dur = dur; }; }
      else { const sp = E.span(cal, getP(rep.doc, pid)), ns = snap(ui.r.shift(sp.start, k)), q = ns >= sp.start ? cal.count(sp.start, ns) - 1 : 1 - cal.count(ns, sp.start); fn = d => { const p = getP(d, pid); if (!p) return false; p.tasks.forEach(t => { t.start = E.toISO(cal.add(E.S(t), q)); }); }; }
      ui.preview = k ? rep.preview(fn) : null; const f = id && find(D(), id), sp = !id && E.span(cal, getP(D(), pid));
      ui.tip = { x: last.clientX, y: last.clientY, b: f ? f.t.name : getP(D(), pid).name, l: f ? (f.t.dur ? `${fmt(E.S(f.t), 'l')} au ${fmt(E.E(cal, f.t), 'l')}, ${wd(f.t.dur)}` : fmt(E.S(f.t), 'l')) : `${fmt(sp.start)} au ${fmt(sp.end)}` }; paint();
    };
    const mv = ev => { last = ev; if (!moved && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 4) return; if (lock) return; if (!moved) { moved = true; document.body.classList.add('dragging'); timer = setInterval(() => { const b = scEl.getBoundingClientRect(), l = b.left + tableW; const v = last.clientX > b.right - 30 ? 14 : last.clientX < l + 20 ? -14 : 0; if (v) { scEl.scrollLeft += v; upd(); } }, 30); } upd(); };
    const stop = ok => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', no); window.removeEventListener('keydown', esc, true); clearInterval(timer); document.body.classList.remove('dragging');
      const dr = ui.drag; ui.drag = null; ui.press = false; ui.preview = null; ui.tip = null; if (ok && !moved && many) return select(id); if (ok && !moved && grp) return detail(id); if (!ok || !moved) return paint();
      if (kind === 'link') { if (dr && dr.over) addLink(id, dr.over); else paint(); return; }
      if (!fn || !n) return paint(); if (kind === 'move' && !last.shiftKey && !many) setStart(id, this.want); else act(fn);
    };
    const up = ev => { last = ev; stop(true); }, no = () => stop(false), esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(false); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', no); window.addEventListener('keydown', esc, true);
  };
  hover = e => { if (ui.drag || document.body.classList.contains('dragging') || e.buttons) return;
    const xl = e.target.closest('.xl'); if (xl) { clearTimeout(this.ht); const o = find(rep.doc, xl.dataset.go), id = 'x' + xl.dataset.go + xl.dataset.k; if (o && (!ui.tip || ui.tip.id !== id)) { ui.tip = { id, x: e.clientX, y: e.clientY, b: (xl.dataset.k === 'in' ? 'Vient après : ' : 'Vient avant : ') + (o.t.name || 'Sans nom'), l: o.p.name, m: 'Cliquer pour afficher les deux projets' }; paint(); } return; }
    const g = e.target.closest('.b[data-t]'), f = g && find(rep.doc, g.dataset.t), was = ui.tip; clearTimeout(this.ht);
    if (!f) { if (was) { ui.tip = null; paint(); } return; } const x = e.clientX, y = e.clientY; if (was && was.id === f.t.id) return; if (was) { ui.tip = null; paint(); }
    this.ht = setTimeout(() => { if (ui.preview || ui.drag) return; const cal = E.calendar(rep.doc.settings); ui.tip = { id: f.t.id, x, y, b: f.t.name || 'Sans nom', l: f.p.name, m: f.t.dur ? `${fmt(E.S(f.t), 'l')} au ${fmt(E.E(cal, f.t), 'l')}, ${wd(f.t.dur)}` : 'Jalon, ' + fmt(E.S(f.t), 'l'), n: isMacro(f.p, f.t) ? `Macro-activité, ${pl(E.kids(f.p, f.t.id).length, 'sous-activité')}${g.dataset.g ? (ui.det.has(f.t.id) ? '. Cliquer pour replier' : '. Cliquer pour le détail') : ''}` : f.t.moyen && f.t.dur ? 'Occupe ' + rep.doc.resource.name : '' }; paint(); }, 450); };
  grip = (e, q) => {
    e.preventDefault(); const p = q.p, all = rowsOf(rep.doc), first = all.findIndex(x => x.t && x.p.id === p.id), R = all.filter(x => x.t && x.p.id === p.id); let to = null; const body = e.currentTarget.closest('.body');
    const mv = ev => { to = Math.max(0, Math.min(R.length, Math.round((ev.clientY - body.getBoundingClientRect().top) / RH) - first)); ui.drop = R[to] ? R[to].t.id : 'end'; paint(); };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); ui.drop = null; if (to == null) return paint();
      let i = to; if (q.macro) while (R[i] && R[i].child) i++;                    // une macro se place entre deux groupes
      const nx = R[i], pv = R[i - 1], par = q.macro ? '' : nx && nx.child ? nx.t.parent : pv && q.t.parent && (pv.t.id === q.t.parent || pv.t.parent === q.t.parent) ? q.t.parent : ''; let loop = false;
      if (nx && (nx.t.id === q.t.id || nx.t.parent === q.t.id)) return paint();
      act(d => { const P = getP(d, p.id), blk = P.tasks.filter(t => t.id === q.t.id || t.parent === q.t.id); P.tasks = P.tasks.filter(t => !blk.includes(t)); const j = nx ? P.tasks.findIndex(t => t.id === nx.t.id) : P.tasks.length; blk.forEach(t => { delete t.ord; }); P.tasks.splice(j, 0, ...blk);
        if (par !== blk[0].parent) { blk[0].parent = par; blk[0].preds = blk[0].preds.filter(l => l.id !== par); const m = P.tasks.find(t => t.id === par); if (m) m.preds = m.preds.filter(l => l.id !== q.t.id); } if (E.hasLoop(E.all(d))) { loop = true; return false; } });
      if (loop) toast('Impossible : les liens formeraient une boucle.'); paint();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  render() {
    const d = D(), cal = E.calendar(d.settings), conf = this.props.conf, moy = ui.view === 'moyen', rows = rowsOf(d), single = getP(d, ui.view), bad = badSet(conf), sel = new Set(multi());
    const cw = this.w || 1100, full = ui.full && !moy, wide = innerWidth >= 1280; const tk = moy ? 'tMoyen' : full ? (wide ? 'tLarge' : 'tMoyenne') : 'tNom', t0 = { tMoyen: [260, 170], tLarge: [532, 430], tMoyenne: [420, 320], tNom: [230, 120] }[tk], tmax = Math.max(t0[1], cw - 160); tableW = Math.max(t0[1], Math.min(tmax, sz(tk, t0[0]))); const px = ui.px, width = Math.max(200, cw - tableW), r = ui.r = range(d, cal, width); ui.r0 = r.a;
    const TW = r.W, rk = moy ? 'bandeMoyen' : 'bande', RL = sz(rk, moy ? 64 : 40); this.hh = SC + RL; const bodyH = rows.length * RH, sl = scEl ? scEl.scrollLeft : 0, win = [sl - 300, sl + width + 300, sl];
    const ids = new Map(conf.map(c => [c.key, c])), dr = ui.drag; let from = null; if (dr) { const i = rows.findIndex(q => q.t && q.t.id === dr.from); if (i >= 0) from = [r.x(E.E(cal, rows[i].t) + 1) + 8, i * RH + 16]; }
    return html`<div class=${'scroll' + (moy ? ' fit' : '') + (moy && ui.prefs.size.bas ? ' free' : '')} ref=${x => { if (x) scEl = x; }} onScroll=${this.onScroll}><div class="canvas" style=${{ width: tableW + TW }}>
      <div class="head" onPointerDown=${e => { if (e.target.closest('.railsvg')) this.down(e); }} onPointerMove=${this.hover} onPointerLeave=${this.hover}>
        <div class="hr"><div class="hl cols" style=${{ width: tableW, height: SC }}>${moy ? html`<div class="c name" style="padding-left:12px">Projet<${Levels}/></div><div class="c r" style="width:86px;padding-right:10px">Occupation</div>` : html`<div style="width:22px"/><div class="c name">Activité<${Levels}/></div>${full && html`<div class="c" style="width:112px;padding-left:6px">Début</div><div class="c r" style="width:50px;padding-right:7px">Jours</div>${wide && html`<div class="c" style="width:112px;padding-left:6px">Fin</div>`}<div class="c" style="width:48px;text-align:center" title=${'Occupe ' + d.resource.name}>Moyen</div>`}`}<${Split} k=${tk} now=${() => tableW} min=${t0[1]} max=${() => tmax} label="Largeur du tableau" style=${{ height: (scEl ? scEl.clientHeight : 200) + 'px' }}/></div>
          <svg width=${TW} height=${SC}><${Scale} r=${r} px=${px} cal=${cal} win=${win}/></svg></div>
        <div class="hr"><div class="hl railc" style=${{ width: tableW, height: RL }}>${d.resource.photo && html`<img class="pic" src=${d.resource.photo} alt="" width=${Math.min(RL - 12, 90)} height=${Math.min(RL - 12, 90)}/>`}<button onClick=${() => { ui.view = 'moyen'; paint(); }} title="Voir le planning du moyen"><b>${d.resource.name}</b>${moy ? html`<small>Occupation, tous projets</small>` : ''}</button>${conf.length ? html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>` : ''}</div>
          <svg class=${'railsvg layer ' + (moy ? '' : 'ro')} style="position:static" width=${TW} height=${RL}><${Defs}/><${Rail} d=${d} cal=${cal} conf=${conf} r=${r} px=${px} h=${RL} focus=${focusIds(d)} sel=${ui.sel && ui.sel.id} inter=${moy}/></svg><${Split} k=${rk} h now=${() => RL} min=${moy ? 44 : 28} max=${() => 180} label="Hauteur de la bande du moyen"/></div></div>
      <div class="body" style="position:relative" onPointerMove=${this.hover} onPointerLeave=${this.hover}>
        <svg class="layer" style=${{ left: tableW }} width=${TW} height=${bodyH} onPointerDown=${this.down}><${Back} r=${r} px=${px} cal=${cal} h=${bodyH} win=${win}/>
          ${!moy && ui.prefs.links && html`<${Links} rows=${rows} r=${r} px=${px} cal=${cal} inter hot=${ui.sel}/>`}<${Bars} rows=${rows} r=${r} px=${px} cal=${cal} badIds=${bad} inter d=${d}/>${!moy && ui.prefs.links && html`<${ExtMarks} rows=${rows} r=${r} px=${px} cal=${cal} d=${d}/>`}<${Ghosts} rows=${rows} r=${r} cal=${cal}/>
          ${from && html`<path d=${`M${from[0]},${from[1]}L${dr.x},${dr.y}`} stroke=${K.accent} stroke-width="2" stroke-dasharray="5 4" fill="none" pointer-events="none"/>`}</svg>
        ${rows.map(q => { const t = q.t; if (q.add) return html`<${AddRow} key=${q.key} pid=${q.p.id} w=${tableW} parent=${q.add === q.p.id ? '' : q.add} inline=${q.add}/>`; if (q.rate) return html`<div key="rate" class="row rate"><div class="cells" style=${{ width: tableW }}><span style="width:12px"/><span class="c name">Taux d’occupation</span><button class="btn small" style="margin-right:8px" onClick=${() => { ui.dlg = 'use'; paint(); }}>Détail</button></div><div class="track"/></div>`; if (q.more) return html`<div key=${q.key} class="row proj"><div class="cells" style=${{ width: tableW }}/><div class="track"/></div>`; if (!t) { const s = E.span(cal, q.p), n = q.lane && q.p.tasks.reduce((a, x) => a + (x.moyen ? x.dur : 0), 0); return html`<div key=${q.key} class="row proj"><div class="cells" style=${{ width: tableW }}>${q.proj ? html`<button class="ico" style="width:26px" aria-label="Plier ou déplier" onClick=${() => fold(q.p.id)}>${ui.collapsed.has(q.p.id) ? '▸' : '▾'}</button>` : html`${q.lane && laneMacros(q.p).length ? html`<button class="ico" style="width:26px" aria-expanded=${laneMacros(q.p).every(m => ui.det.has(m.id))} title="Voir ou masquer le détail" aria-label=${'Détail de ' + q.p.name} onClick=${() => detail(...laneMacros(q.p).map(m => m.id))}>${laneMacros(q.p).every(m => ui.det.has(m.id)) ? '▾' : '▸'}</button>` : html`<span style="width:26px"/>`}`}<${Pic} p=${q.p} s=${24} style=${{ marginRight: '8px' }}/><button class="linkb c name" style="color:inherit" onClick=${() => { ui.view = q.p.id; ui.sel = null; paint(); }} title="Ouvrir ce projet">${q.p.name}</button>${q.proj && html`<button class="ico padd" title="Ajouter une activité" aria-label=${'Ajouter une activité à ' + q.p.name} onClick=${() => openAdd(q.p.id)}>+</button>`}${q.proj && html`<button class="ico" title="Options du projet" aria-label=${'Options de ' + q.p.name} onClick=${e => openMenu(e, 'proj', q.p.id)}>•••</button>`}${q.lane ? html`<span class="c r num" style="width:86px;padding-right:10px">${pl(n, 'jour')}</span>` : full && s ? html`<span class="c num" style="width:112px;padding-left:7px">${num(s.start)}</span><span class="c r num" style="width:50px;padding-right:7px">${cal.count(s.start, s.end)}</span>${wide && html`<span class="c num" style="width:112px;padding-left:7px">${num(s.end)}</span>`}<span style="width:48px"/>` : ''}</div><div class="track"/></div>`; }
          if (q.sub) return html`<div key=${q.key} data-row=${t.id} class=${'row' + (ui.sel && ui.sel.id === t.id ? ' sel' : '')}><div class="cells" style=${{ width: tableW }}><button class="linkb c name" style="color:inherit;padding-left:40px" title=${(q.sub.trim() ? q.sub + ' : ' : '') + t.name} onClick=${() => goSel(t.id)}>${t.name || 'Sans nom'}${q.sub.trim() && html`<small class="fld"> ${q.sub}</small>`}</button><span class="c r num" style="width:86px;padding-right:10px">${t.moyen && t.dur ? pl(t.dur, 'jour') : ''}</span></div><div class="track"/></div>`;
          return html`<div key=${q.key} data-row=${t.id} class=${'row' + (q.macro ? ' macro' : q.child ? ' child' : '') + (sel.has(t.id) || (ui.sel && ui.sel.id === t.id) ? ' sel' : '') + (ui.drop === t.id ? ' drop' : '')}><div class="cells" style=${{ width: tableW }} onPointerDown=${e => { if (e.button) return; if (e.ctrlKey || e.shiftKey) { e.preventDefault(); return selectMore(t.id, e.shiftKey); } if (e.target.closest('.hov') && sel.has(t.id)) return; if (!ui.sel || ui.sel.id !== t.id || ui.multi.size) { ui.reveal = t.id; select(t.id); } }} onClickCapture=${e => { if (e.ctrlKey || e.shiftKey) { e.preventDefault(); e.stopPropagation(); } }} onfocusin=${e => { if (e.target.matches('input') && (!ui.sel || ui.sel.id !== t.id)) { ui.reveal = t.id; select(t.id); } }}><span class="grip" title="Glisser pour réordonner" onPointerDown=${e => { if (!e.ctrlKey && !e.shiftKey && !e.button) this.grip(e, q); }} style=${isList() ? 'width:26px' : ''}>⠿</span>
            ${q.macro && html`<button class="ico chev" aria-expanded=${!q.folded} aria-label=${(q.folded ? 'Déplier ' : 'Replier ') + t.name} title=${q.folded ? 'Déplier' : 'Replier'} onClick=${() => fold(t.id)}>${q.folded ? '▸' : '▾'}</button>`}
            <div class="c name">${html`<span class="hov">${q.child ? html`<button class="ico" title="Sortir de la macro-activité (Alt + ←)" aria-label="Sortir de la macro-activité" onClick=${() => outdent(orMulti(t.id))}>⇤</button>` : html`${!q.macro && above(q.p, t) && html`<button class="ico" title="Ranger dans l’activité du dessus (Alt + →)" aria-label="Ranger dans l’activité du dessus" onClick=${() => indent(orMulti(t.id))}>⇥</button>`}<button class="ico" title="Ajouter une sous-activité" aria-label=${'Ajouter une sous-activité à ' + t.name} onClick=${() => openAdd(t.id)}>+</button>`}</span>`}<${Field} key="n" value=${t.name} title=${t.name} aria-label="Nom" set=${v => onTask(t.id, x => { x.name = v; }, 'n' + t.id)}/></div>
            ${full && html`<div class="c" style="width:112px"><${Field} key="s" type="date" value=${t.start} aria-label="Début" set=${v => setStart(t.id, E.fromISO(v))}/></div> ${q.macro ? html`<div class="c num r" style="width:50px;padding-right:7px" title="Durée calculée d’après les sous-activités">${t.dur}</div>` : html`<div class="c num" style="width:50px"><${Field} key="d" type="number" min="0" value=${t.dur} aria-label="Durée en jours ouvrés" title="Jours ouvrés (0 = jalon)" set=${v => onTask(t.id, x => { x.dur = v; })}/></div>`}${wide && html`<div class="c" style="width:112px"><${Field} key="e" type="date" value=${E.toISO(E.E(cal, t))} aria-label="Fin" title="Changer la fin décale le début, la durée ne change pas" set=${v => setEnd(t.id, E.fromISO(v))}/></div>`}<div class="c" style="width:48px;text-align:center">${t.dur ? html`<${Toggle} on=${q.macro ? q.kids.every(k => k.moyen || !k.dur) : t.moyen} mix=${q.macro && q.kids.some(k => k.moyen)} label=${q.macro ? 'Toutes les sous-activités occupent ' + d.resource.name : 'Occupe ' + d.resource.name} set=${v => setMoyen(t.id, v)}/>` : ''}</div>`}</div><div class="track"/></div>`; })}
        ${single && html`<${AddRow} key=${'add' + single.id} pid=${single.id} w=${tableW} drop=${ui.drop === 'end'}/>`}
        ${moy && !rows.length && html`<div style="padding:22px 14px;color:var(--soft);position:sticky;left:0;width:520px">Aucune activité n’occupe encore ${d.resource.name}. Dans un projet, activez la colonne « Moyen » sur les activités concernées.</div>`}
      </div></div></div>`;
  }
}
function AddRow({ pid, w, drop, parent, inline }) {
  const [v, set] = useState(''), [i, setI] = useState(null), [shut, setShut] = useState(true), ref = useRef(), box = useRef();
  const list = shut || (!v.trim() && i == null) ? [] : [...E.suggest(actTpls().filter(m => !parent || m.tasks.length === 1), v, 4).map(m => { const x = tplMeta(m); return { key: 'm' + m.id, name: m.name, tpl: m, dur: x.days, moyen: x.moyen, src: ['Modèle, ' + (x.macro ? x.text : 'activité simple')], notes: '' }; }), ...E.suggest(E.library(rep.doc), v, 8)].slice(0, 9), cur = i != null ? Math.min(i, list.length - 1) : list[0] && v.trim() && E.plain(list[0].name) === E.plain(v) ? 0 : -1;   // nom identique : proposé d'office
  const go = m => { const n = m ? m.name : v.trim(); if (n) { if (m && m.tpl) addFromTpl(pid, m.tpl, parent); else addTask(pid, n, m, parent); set(''); setI(null); setShut(true); } };
  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shut) { setShut(false); setI(0); return; } const d = e.key === 'ArrowDown' ? 1 : -1, k = cur + d; setI(k < 0 || k >= list.length ? -1 : k); }
    else if (e.key === 'Enter') { e.preventDefault(); go(cur >= 0 ? list[cur] : null); } else if (e.key === 'Escape') { e.stopPropagation(); if (list.length) { setShut(true); setI(null); } else { set(''); e.target.blur(); if (inline) { ui.addTo = null; paint(); } } }
  }; useLayoutEffect(() => { if (inline) ref.current.focus(); }, []);
  useLayoutEffect(() => { const b = box.current; if (!b) return; const r = ref.current.getBoundingClientRect(), h = b.offsetHeight, below = innerHeight - r.bottom - 10; b.style.left = r.left + 'px'; b.style.top = (h <= below || r.top < h ? r.bottom + 3 : r.top - h - 3) + 'px'; });
  return html`<div class=${'addrow row' + (drop ? ' drop' : '') + (inline ? ' sub' : '')}><div class="cells" style=${{ width: w }}><input type="text" id=${inline ? 'addsub' : 'addtask'} ref=${ref} autocomplete="off" role="combobox" aria-expanded=${list.length > 0} aria-controls="sugg" aria-activedescendant=${cur >= 0 ? 'sg' + cur : null} placeholder=${parent ? 'Sous-activité, puis Entrée' : 'Ajouter une activité, puis Entrée'} value=${v} onInput=${e => { set(e.target.value); setI(null); setShut(false); }} onKeyDown=${key} onBlur=${() => { setShut(true); setI(null); if (inline && !ref.current.value.trim()) setTimeout(() => { if (ui.addTo === inline && document.activeElement !== ref.current) { ui.addTo = null; paint(); } }, 150); }}/>${w > 300 && html`<button class="btn small" style="flex:none" title="Ajouter une activité ou une macro-activité depuis un modèle" onPointerDown=${e => e.preventDefault()} onClick=${() => openTpl(pid, parent)}>Modèles</button><label title="Crée un lien avec la dernière activité de la liste"><input type="checkbox" checked=${ui.chain} onChange=${e => { ui.chain = e.target.checked; paint(); }}/>liée à la précédente</label>`}</div>
    ${list.length > 0 && html`<div class="menu sugg" ref=${box}><div role="listbox" id="sugg" aria-label="Activités enregistrées">${list.map((m, k) => html`<button key=${m.key} id=${'sg' + k} role="option" tabindex="-1" aria-selected=${k === cur} class=${k === cur ? 'on' : ''} onPointerDown=${e => { e.preventDefault(); go(m); }}><span class="nm">${m.name}<small>${m.src.slice(0, 2).join(', ')}${m.src.length > 2 ? ` et ${pl(m.src.length - 2, 'autre')}` : ''}${m.notes ? (m.src.length ? ', ' : '') + 'avec notes' : ''}</small></span><span class="num">${m.dur ? pl(m.dur, 'jour') : 'jalon'}</span><i class=${m.moyen ? 'rl on' : 'rl'} title=${m.moyen ? 'Occupe ' + rep.doc.resource.name : ''}/></button>`)}</div><div class="hint">${cur >= 0 ? 'Entrée pour reprendre cette activité, Échap pour fermer' : '↓ pour choisir, Entrée pour une nouvelle activité'}</div></div>`}</div>`;
}

/* ---------- panneau d'une activité ---------- */
const inspW = () => ui.prefs.size.droite ? { width: ui.prefs.size.droite + 'px' } : {};
function Inspector({ conf }) {
  const x = find(D(), ui.sel.id); if (!x) return null; const { p, t } = x, sub = E.kids(p, t.id), mac = sub.length > 0, tops = p.tasks.filter(q => !q.parent && q.id !== t.id), d = D(), cal = E.calendar(d.settings), mine = conf.filter(c => c.a.t.id === t.id || (c.b && c.b.t.id === t.id)), suc = d.projects.flatMap(o => o.tasks.filter(q => q.preds.some(l => l.id === t.id)).map(q => [o, q])), no = E.blocked(E.all(d), t.id), can = [p, ...d.projects.filter(o => o !== p)].map(o => [o, o.tasks.filter(q => !no.has(q.id) && !t.preds.some(l => l.id === q.id))]).filter(o => o[1].length);
  const free = t.moyen && t.dur && mine.length ? E.nextFree(cal, d, p, t, E.S(t)) : null, pl1 = (id, f) => onTask(t.id, q => { f(q.preds.find(l => l.id === id)); });
  return html`<aside class="insp" style=${inspW()} key=${t.id}><div class="hd"><${Pic} p=${p}/><span class="grow">${p.name}</span><button class="ico" aria-label="Fermer" onClick=${() => select(null)}>✕</button></div>
    <label>${mac ? 'Macro-activité' : t.parent ? 'Sous-activité' : 'Activité'}<${Field} value=${t.name} set=${v => onTask(t.id, q => { q.name = v; }, 'n' + t.id)}/></label>
    <div><div class="two eq"><label>${t.dur ? 'Début' : 'Date'}<${Field} type="date" value=${t.start} set=${v => setStart(t.id, E.fromISO(v))}/></label>${t.dur > 0 && html`<label title="Changer la fin décale le début, la durée ne change pas">Fin<${Field} type="date" value=${E.toISO(E.E(cal, t))} set=${v => setEnd(t.id, E.fromISO(v))}/></label>`}</div>
      <div class="durl">${mac ? html`<span class="fld" style="align-self:start">${pl(t.dur, "jour")}</span>` : html`<label>Jours ouvrés<${Field} type="number" min="0" value=${t.dur} set=${v => onTask(t.id, q => { q.dur = v; })}/></label>`}<span class="fld">${t.dur ? html`Du ${fmt(E.S(t), 'l')}<br/>au ${fmt(E.E(cal, t), 'l')}` : 'Jalon (durée 0), placé en fin de journée'}</span></div></div>
    ${mac && html`<div><div class="fld">${pl(sub.length, 'sous-activité')}. Les dates et l’avancement en découlent ; déplacer la macro-activité les déplace toutes.</div>${sub.map(q => html`<div key=${q.id} style="padding:3px 0"><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}</button></div>`)}</div>`}
    ${!mac && tops.length > 0 && html`<label>Fait partie de<select value=${t.parent} onChange=${e => setParent(t.id, e.target.value)}><option value="">Aucune macro-activité</option>${tops.map(q => html`<option value=${q.id} selected=${q.id === t.parent}>${q.name || 'Sans nom'}</option>`)}</select></label>`}
    ${t.dur > 0 && html`<label class="ckl"><${Toggle} on=${mac ? sub.every(k => k.moyen || !k.dur) : t.moyen} mix=${mac && sub.some(k => k.moyen)} label=${'Occupe ' + d.resource.name} set=${v => setMoyen(t.id, v)}/>${mac ? 'Toutes occupent' : 'Occupe'} ${d.resource.name}</label>`}
    ${mine.length > 0 && html`<div class="note">${mine.map(c => { const o = c.b ? (c.a.t.id === t.id ? c.b : c.a) : null; return html`<div key=${c.key}>${o ? html`Conflit avec <b>${o.p.name}</b> (${o.t.name})` : html`Moyen indisponible${c.closure.label ? ' : ' + c.closure.label : ''}`}, du ${fmt(c.start, 's')} au ${fmt(c.end)}</div>`; })}<button class="btn small" onClick=${() => { setStart(t.id, free); ui.reveal = t.id; paint(); }}>Placer au prochain créneau libre, le ${fmt(free)}</button></div>`}
    ${t.dur > 0 && html`<label>Avancement : ${t.done} %<input type="range" min="0" max="100" step="5" disabled=${mac} value=${t.done} style="width:100%" onInput=${e => { const v = +e.target.value; onTask(t.id, q => { q.done = v; }, 'a' + t.id); }}/></label>`}
    ${!ui.preview && html`<div class="fld">${(k => k ? `Marge : ${k >= 250 ? 'plus de 250 jours ouvrés' : wd(k)} avant de retarder la fin du projet.` : 'Aucune marge : tout retard décale la fin du projet.')(slackOf(p, t))}</div>`}
    <div><div class="fld">Vient après</div>${t.preds.map(l => { const o = find(d, l.id), q = o && o.t; return q && html`<div key=${l.id} class=${'lnk' + (ui.sel.link === l.id ? ' hot' : '')}><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}${o.p !== p && html`<small><${Pic} p=${o.p} s=${16}/>${o.p.name}</small>`}</button><button class="ico" aria-label="Retirer ce lien" title="Retirer ce lien" onClick=${() => delLink(t.id, l.id)}>✕</button><div class="r2"><select value=${l.type} onChange=${e => { const v = e.target.value; pl1(l.id, k => { k.type = v; }); }}><option value="FS">quand elle est finie</option><option value="SS">dès qu’elle commence</option></select><${Field} type="number" min="-200" max="500" value=${l.lag} title="Délai en jours ouvrés" aria-label="Délai" set=${v => pl1(l.id, k => { k.lag = v; })}/><span>jours</span></div></div>`; })}
      ${can.length > 0 && html`<select value="" aria-label="Ajouter un lien" onChange=${e => { const v = e.target.value; e.target.value = ''; if (v) { addLink(v, t.id); select(t.id); } }}><option value="">Ajouter un lien…</option>${can.map(([o, l]) => html`<optgroup key=${o.id} label=${o === p ? 'Ce projet' : o.name}>${l.map(q => html`<option value=${q.id}>${q.name || 'Sans nom'}</option>`)}</optgroup>`)}</select>`}</div>
    ${suc.length > 0 && html`<div><div class="fld">Vient avant</div>${suc.map(([o, q]) => html`<div key=${q.id} style="padding:3px 0"><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}${o !== p && html`<small><${Pic} p=${o} s=${16}/>${o.name}</small>`}</button></div>`)}</div>`}
    <label>Notes<${Field} area value=${t.notes} set=${v => onTask(t.id, q => { q.notes = v; }, 'o' + t.id)}/></label>
    <div class="acts"><button class="btn small" onClick=${() => dupTask(t.id)}>Dupliquer</button><button class="btn small" title=${mac ? 'Garde la macro-activité, ses sous-activités et leurs liens' : 'Garde la durée, l’occupation du moyen et les notes'} onClick=${() => saveActTemplate(t.id)}>Enregistrer comme modèle</button>${!t.parent && html`<button class="btn small" onClick=${() => openAdd(t.id)}>Ajouter une sous-activité</button>`}${mac && html`<button class="btn small" title="Supprime la macro-activité et garde ses sous-activités" onClick=${() => delTask(t.id, true)}>Dégrouper</button>`}<button class="btn small danger" onClick=${() => delTask(t.id)}>${mac ? 'Tout supprimer' : 'Supprimer'}</button></div></aside>`;
}

function MultiPanel({ ids }) {
  const d = D(), cal = E.calendar(d.settings), xs = ids.map(id => find(d, id)), a = Math.min(...xs.map(x => E.S(x.t))), b = Math.max(...xs.map(x => E.E(cal, x.t))), lv = xs.filter(x => x.t.dur), on = lv.filter(x => (isMacro(x.p, x.t) ? E.kids(x.p, x.t.id).every(k => k.moyen || !k.dur) : x.t.moyen)).length;
  return html`<aside class="insp multi" style=${inspW()}><div class="hd"><b class="grow">${pl(ids.length, 'activité')} sélectionnées</b><button class="ico" aria-label="Fermer" onClick=${() => select(null)}>✕</button></div><div class="fld">Du ${fmt(a, 'l')}<br/>au ${fmt(b, 'l')}</div>
    <div class="stack"><div class="fld">Hiérarchie</div><button class="btn" onClick=${() => indent(ids)}><i>⇥</i>Ranger dans l’activité du dessus</button><button class="btn" disabled=${!xs.some(x => x.t.parent)} onClick=${() => outdent(ids)}><i>⇤</i>Sortir de la macro-activité</button><button class="btn" onClick=${() => groupSel(ids)}><i>▾</i>Regrouper dans une nouvelle macro</button></div>
    ${lv.length > 0 && html`<label class="ckl"><${Toggle} on=${on === lv.length} mix=${on > 0} label=${'Occupent ' + d.resource.name} set=${v => moyenMany(ids, v)}/>Occupent ${d.resource.name}</label>`}
    <div class="fld">Glissez l’une des barres, ou utilisez ← et →, pour les déplacer ensemble.</div><div class="acts"><button class="btn small danger" onClick=${() => delMany(ids)}>Supprimer la sélection</button></div></aside>`;
}

/* ---------- bas de la vue Moyen ---------- */
function Lower({ conf }) {
  const d = D(), cal = E.calendar(d.settings), T = E.today(), bk = E.bookings(cal, d), seq = [...byMacro(cal, bk).map(b => ({ b, start: b.start, end: b.end })), ...E.closuresOf(d).map(c => ({ c: c.c, start: c.start, end: c.end }))].filter(q => q.end >= T).sort((a, b) => a.start - b.start), rows = []; let cur = cal.next(T);
  for (const q of seq) { if (q.start > cur) { const n = cal.count(cur, q.start - 1); if (n) rows.push({ free: n, s: cur, e: cal.prev(q.start - 1) }); } rows.push(q); cur = Math.max(cur, cal.next(q.end + 1)); }
  const go = t => { goTo(E.S(t), .3); ui.reveal = t.id; ui.sel = { id: t.id }; paint(); }, nm = b => (macOf(b.p, b.t) || b.t).name;
  const shift = (b) => { const day = E.nextFree(cal, d, b.p, b.t, b.start); return html`<button class="btn small" onClick=${() => { setStart(b.t.id, day); ui.sel = { id: b.t.id }; goTo(day, .4); }}>${b.p.name} au ${fmt(day, 's')}</button>`; };
  const upC = (id, f) => act(x => { const c = x.resource.closures.find(k => k.id === id); if (!c) return false; const o = { ...c }; f(c); if (E.fromISO(c.start) == null || E.fromISO(c.end) == null) { Object.assign(c, o); return false; } if (c.end < c.start) c.end = c.start; });
  return html`<${Split} k="bas" h inv now=${() => document.querySelector('.low').offsetHeight} min=${110} max=${() => document.querySelector('.col').offsetHeight - 200} label="Hauteur des listes"/><div class="low" style=${ui.prefs.size.bas ? { flex: 'none', height: ui.prefs.size.bas + 'px', maxHeight: 'calc(100% - 190px)' } : {}}><section><h3>${conf.length ? pl(conf.length, 'conflit') : 'Conflits'}</h3>${!conf.length && html`<p>Aucun : ${d.resource.name} n’est jamais demandé par deux projets le même jour.</p>`}${conf.length > 0 && html`<button class="btn small pri" style="margin-bottom:12px" onClick=${() => { ui.dlg = 'res'; paint(); }}>Résoudre automatiquement…</button>`}
      ${conf.map(c => html`<div class="conf" key=${c.key}><div class="when">${c.start === c.end ? fmt(c.start, 'l') : `${fmt(c.start, 's')} au ${fmt(c.end)}`}, ${wd(c.days)}</div><div><button class="linkb" onClick=${() => go(c.a.t)}>${c.a.p.name} : ${nm(c.a)}</button></div><div>${c.b ? html`<button class="linkb" onClick=${() => go(c.b.t)}>${c.b.p.name} : ${nm(c.b)}</button>` : html`Indisponible${c.closure.label ? ' : ' + c.closure.label : ''}`}</div><div class="acts" title="Place l’activité sur le premier créneau libre du moyen"><span style="align-self:center;color:var(--soft)">Décaler</span>${shift(c.a)}${c.b && shift(c.b)}</div></div>`)}</section>
    <section><h3>Ordre de passage</h3>${!rows.length && html`<p>Aucune réservation à venir.</p>`}<table class="order"><tbody>${rows.map((q, i) => q.free ? html`<tr class="free" key=${'f' + i}><td class="d">${fmt(q.s, 's')}</td><td>Libre, ${pl(q.free, 'jour')}</td></tr>` : html`<tr key=${q.b ? q.b.t.id + q.start : q.c.id}><td class="d">${fmt(q.start, 's')} au ${fmt(q.end, 's')}</td><td>${q.b ? html`<span class="chip" style=${{ background: col(q.b.p) }}/><button class="linkb" style="display:inline;white-space:normal" onClick=${() => q.b.grp ? goTo(q.b.start, .3) : go(q.b.t)}>${q.b.p.name}</button> ${q.b.grp ? html`<button class="linkb" style="display:inline;white-space:normal;color:inherit" title="Voir le détail" onClick=${() => detail(q.b.t.id)}>${q.b.t.name} ▸</button>` : q.b.t.name}` : html`Indisponible${q.c.label ? ' : ' + q.c.label : ''}`}</td></tr>`)}<tr class="free"><td class="d">${fmt(cur, 's')}</td><td>Libre ensuite</td></tr></tbody></table></section>
    <section><h3>Indisponibilités</h3>${!d.resource.closures.length && html`<p style="margin-bottom:8px">Maintenance, étalonnage, fermeture : notez ici les périodes où le moyen ne peut pas servir.</p>`}${d.resource.closures.map(c => html`<div class="clos" key=${c.id}><${Field} value=${c.label} placeholder="Motif" aria-label="Motif" set=${v => upC(c.id, k => { k.label = v; })}/><button class="ico" aria-label="Supprimer" onClick=${() => act(x => { x.resource.closures = x.resource.closures.filter(k => k.id !== c.id); })}>✕</button><div class="ds"><${Field} type="date" value=${c.start} aria-label="Du" set=${v => upC(c.id, k => { const n = E.fromISO(k.end) - E.fromISO(k.start); k.start = v; k.end = E.toISO(E.fromISO(v) + n); })}/><${Field} type="date" value=${c.end} aria-label="Au" set=${v => upC(c.id, k => { k.end = v; })}/></div></div>`)}<button class="btn small" style="margin-top:9px" onClick=${() => act(x => { x.resource.closures.push({ id: E.uid(), label: '', start: E.toISO(cal.next(T)), end: E.toISO(cal.next(T)) }); })}>Ajouter une période</button></section></div>`;
}

/* ---------- mise à jour ----------
   Uniquement à la demande : PlanWil lit le numéro de la dernière version sur GitHub et n'envoie rien du planning. */
const VERSION = '__VERSION__', REPO = 'abarthau/PlanWil', SITE = 'https://github.com/' + REPO;
const verNum = s => { const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?$/.exec(String(s).trim()); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
const newer = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
async function latestVersion() {
  const get = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 10000); try { const r = await fetch(u, { cache: 'no-store', credentials: 'omit', signal: c.signal }); return r.ok ? await r.json() : { status: r.status }; } catch (e) { return { status: 0 }; } finally { clearTimeout(t); } };
  const a = await get(`https://api.github.com/repos/${REPO}/releases/latest`), va = verNum(a.tag_name); if (va) return { v: va, url: SITE + '/releases/latest' };
  const b = await get(`https://raw.githubusercontent.com/${REPO}/main/package.json`), vb = verNum(b.version); if (vb) return { v: vb, url: SITE + '/blob/main/PlanWil.html' };   // aucune version publiée : celle du dépôt
  return { error: a.status === 0 && b.status === 0 ? 'GitHub est injoignable depuis ce poste. Vérifiez la connexion ; certaines entreprises bloquent ce site.' : b.status === 404 ? 'Aucune version n’est publiée sur GitHub.' : 'GitHub n’a pas répondu correctement. Réessayez dans quelques minutes.' };
}
function Update() {
  const [s, set] = useState(null), cur = verNum(VERSION), on = useRef(true); useEffect(() => () => { on.current = false; }, []);
  const go = async () => { set('wait'); const r = await latestVersion(); if (on.current) set(r); }, up = s && s.v && newer(s.v, cur);
  return html`<div class="upd"><div class="upl"><b>PlanWil ${VERSION}</b><button class="btn small" disabled=${s === 'wait'} onClick=${go}>${s === 'wait' ? 'Recherche…' : 'Rechercher une mise à jour'}</button></div>
    <div role="status">${s && s.error ? html`<p class="err">${s.error} <a href=${SITE} target="_blank" rel="noopener noreferrer">Ouvrir la page du projet</a></p>` : up ? html`<p><b>La version ${s.v.join('.')} est disponible.</b> Téléchargez le nouveau PlanWil.html et remplacez celui que vous utilisez. Le planning n’est pas touché.</p><a class="btn pri" href=${s.url} target="_blank" rel="noopener noreferrer">Voir la version ${s.v.join('.')} sur GitHub</a>` : s && s.v ? html`<p>PlanWil est à jour.</p>` : ''}</div></div>`;
}

/* ---------- menus et réglages ---------- */
function Menu() {
  const m = ui.menu, close = () => { ui.menu = null; paint(); }, I = (l, f, o = {}) => html`<button class=${o.c || ''} disabled=${o.off} onClick=${() => { ui.menu = null; f(); paint(); }}>${l}</button>`, p = m.data && getP(rep.doc, m.data); let c;
  if (m.kind === 'photo') c = html`${I('Changer la photo…', () => pickPhoto('moyen'))}${I('Retirer la photo', () => setPhoto('moyen', ''), { c: 'danger' })}`;
  else if (m.kind === 'color') c = html`${I(p.photo ? 'Changer la photo…' : 'Ajouter une photo…', () => pickPhoto(p.id))}${p.photo && I('Retirer la photo', () => setPhoto(p.id, ''), { c: 'danger' })}<hr/><div class="sw">${PAL.map((k, i) => html`<button title=${NAMES[i]} aria-label=${NAMES[i]} style=${{ background: k }} onClick=${() => { act(d => { getP(d, p.id).color = i; }); close(); }}/>`)}</div>`;
  else if (m.kind === 'proj') { const i = rep.doc.projects.indexOf(p); c = html`${I('Dupliquer le projet', () => dupProject(p.id))}${I('Enregistrer comme modèle', () => saveTemplate(p.id))}${I('Ajouter un modèle d’activité…', () => openTpl(p.id))}${I(critOn(p) ? 'Masquer le chemin critique' : 'Afficher le chemin critique', () => { if (ui.prefs.critAll) { setPref('critAll', false); return setPref('crit', rep.doc.projects.map(x => x.id).filter(x => x !== p.id).slice(-200)); } const c = ui.prefs.crit; setPref('crit', c.includes(p.id) ? c.filter(x => x !== p.id) : [...c, p.id].slice(-200)); })}${I('Resserrer les activités liées', () => { if (!act(d => { E.propagate(E.calendar(d.settings), E.all(d), new Set(getP(d, p.id).tasks.map(t => t.id))); })) toast('Les activités liées s’enchaînent déjà au plus tôt.'); })}<hr/>${I('Monter dans la liste', () => moveProject(p.id, -1), { off: i === 0 })}${I('Descendre dans la liste', () => moveProject(p.id, 1), { off: i === rep.doc.projects.length - 1 })}<hr/>${I('Supprimer le projet', () => delProject(p.id), { c: 'danger' })}`; }
  else c = html`${I(share ? 'Ouvrir un autre dossier…' : 'Enregistrer dans un dossier partagé…', () => { if (!me) ui.dlg = 'who'; else connect(); }, { off: !canShare })}${share && I('Synchroniser maintenant', () => share.sync())}${recents().some(q => q !== ui.space) && html`<hr/><div class="mh">Plannings récents</div>${recents().filter(q => q !== ui.space).map(q => html`<button key=${q.id} class="rec" title=${spaceInfo(q)} onClick=${() => { ui.menu = null; if (!me) me = ui.users[0] || ''; connect(q.handle); }}>${q.title || q.handle.name}<small>${spaceInfo(q)}</small></button>`)}`}<hr/>${I('Télécharger une copie', saveCopy)}${I('Restaurer une sauvegarde…', restore)}<hr/>${I('Activités enregistrées', () => { ui.dlg = 'lib'; })}`;
  const up = m.kind === 'file'; return html`<div class="veil" onPointerDown=${close}/><div class="menu" style=${up ? { left: m.x, bottom: innerHeight - m.up + 4 } : { left: Math.min(m.x, innerWidth - 240), top: m.y }}>${c}</div>`;
}
function Dialog() {
  const ref = useRef(); useEffect(() => { ref.current.showModal(); }, []); const close = () => { ui.dlg = null; paint(); }, [n, setN] = useState(me);
  return html`<dialog ref=${ref} class="dlg" onCancel=${close}><h2>Votre nom</h2><div class="f">Il indique à vos collègues qui a modifié le planning.<input value=${n} list="users2" autocomplete="off" onInput=${e => setN(e.target.value)} style="margin-top:8px"/><datalist id="users2">${(ui.users || []).map(u => html`<option value=${u}/>`)}</datalist></div><div class="end"><button class="btn" onClick=${close}>Annuler</button><button class="btn pri" disabled=${!n.trim()} onClick=${() => { me = n.trim(); close(); connect(); }}>Choisir le dossier</button></div></dialog>`;
}
const SkinArt = ({ k }) => html`<svg viewBox="0 0 120 66" width="100%" aria-hidden="true"><rect width="120" height="66" fill=${k.paper}/><rect width="28" height="66" fill=${k.side}/><rect x="5" y="8" width="16" height="3" rx="1" fill=${k.sideink}/><rect x="4" y="16" width="20" height="7" rx="2" fill=${k.sideon}/><rect x="7" y="18.5" width="11" height="2" fill=${k.sideink}/><rect x="7" y="28" width="11" height="2" fill=${k.sidesoft}/><rect x="28" y="10" width="92" height="12" fill=${k.rail}/><rect x="46" y="12.5" width="24" height="7" rx="1.5" fill=${PAL[1]}/><rect x="74" y="12.5" width="30" height="7" rx="1.5" fill=${PAL[0]}/><rect x="92" y="22" width="12" height="44" fill=${k.off}/><rect x="36" y="28" width="22" height="7" rx="1.5" fill=${k.ink} opacity=".28"/><rect x="60" y="40" width="26" height="7" rx="1.5" fill=${PAL[2]}/><rect x="60" y="48.5" width="26" height="1.5" fill=${k.mark}/><path d="M58 31.5h6v7" fill="none" stroke=${k.soft}/><rect x="34" y="4" width="26" height="2.5" fill=${k.ink}/></svg>`;
const Check = ({ on, set, children, help }) => html`<label class="ckl opt"><input type="checkbox" checked=${on} onChange=${e => set(e.target.checked)}/><span>${children}${help && html`<small>${help}</small>`}</span></label>`;
const DETAILS = [['ecran', 'Comme à l’écran'], ['projets', 'Projets seulement'], ['macros', 'Macro-activités'], ['tout', 'Toutes les activités']], SCALES = [['ecran', 'Comme à l’écran'], ['page', 'Ajustée à la page'], ['jours', 'Jours'], ['semaines', 'Semaines'], ['mois', 'Mois']];
const Pick = ({ label, v, set, list }) => html`<label class="line"><span>${label}</span><select value=${v} onChange=${e => set(e.target.value)}>${list.map(([k, l]) => html`<option key=${k} value=${k} selected=${k === v}>${l}</option>`)}</select></label>`;
const ExpChecks = ({ o, set, logo }) => html`<div class="chk2">${[['logo', logo || (rep.doc.resource.logo ? 'Votre logo' : 'Logo PlanWil')], ['date', 'Date du jour'], ['user', 'Nom de la personne'], ['legend', 'Légende'], ['links', 'Liens entre activités'], ['crit', 'Chemin critique']].map(([k, l]) => html`<${Check} key=${k} on=${o[k]} set=${v => set(k, v)}>${l}<//>`)}</div>`;
/* Aperçu : le même dessin que l'export */
function Preview({ o }) {
  const ref = useRef(), key = JSON.stringify(o); useEffect(() => { const t = setTimeout(() => { const { el, W, H } = exportSVG(o); el.style.width = '100%'; el.style.height = 'auto'; el.setAttribute('aria-label', `Aperçu, ${W} sur ${H}`); if (ref.current) ref.current.replaceChildren(el); }, 60); return () => clearTimeout(t); }, [key]);
  return html`<div class="prev" ref=${ref}/>`;
}
function ExportDialog({ close }) {
  const [o, setO] = useState(expStart), set = (k, v) => setO(x => ({ ...x, [k]: v })), d = rep.doc, some = ui.view === 'some', moy = o.view === 'moyen', one = !!getP(d, o.view), run = f => { f(o); expSave(o); close(); };
  const dets = DETAILS.filter(([k]) => k !== 'projets' || !(moy || one)), det = dets.some(x => x[0] === o.detail) ? o.detail : 'macros', O = { ...o, detail: det };
  return html`<${Dlg} close=${close} cls="set expo" title="Exporter"><div class="expg"><div class="expo1">
      <${Pick} label="Vue" v=${o.view} set=${v => set('view', v)} list=${[['moyen', 'Le moyen : ' + d.resource.name], ['all', 'Tous les projets'], ...(some ? [['some', 'Projets cochés (' + ui.pick.size + ')']] : []), ...d.projects.map(p => [p.id, 'Projet ' + p.name])]}/>
      <${Pick} label="Détail" v=${det} set=${v => set('detail', v)} list=${dets}/>
      <${Pick} label="Échelle" v=${o.scale} set=${v => set('scale', v)} list=${SCALES}/>
      <${Pick} label="Papier (PDF)" v=${o.paper} set=${v => set('paper', v)} list=${Object.entries(PAPERS).map(([k, x]) => [k, x[0]])}/>
      <div class="line"><span>Période</span><span class="per"><input type="date" aria-label="Du" value=${o.from} onInput=${e => set('from', e.target.value)}/><input type="date" aria-label="Au" value=${o.to} onInput=${e => set('to', e.target.value)}/></span></div>
      <label class="line"><span>Titre</span><input value=${o.title} maxlength="120" placeholder=${withView(O, viewName)} onInput=${e => set('title', e.target.value)}/></label>
      <label class="line"><span>Nom</span><input value=${o.name} maxlength="80" disabled=${!o.user} placeholder="Votre nom" onInput=${e => set('name', e.target.value)}/></label>
      <label class="line"><span>Pied de page</span><input value=${o.foot} maxlength="200" placeholder="Facultatif" onInput=${e => set('foot', e.target.value)}/></label>
      <${ExpChecks} o=${o} set=${set}/><p class="who">${o.from || o.to ? html`Période limitée. <button type="button" class="linkb inl" onClick=${() => setO(x => ({ ...x, from: '', to: '' }))}>Exporter toute la durée</button>` : 'Période vide : toute la durée.'}<br/>Ces choix seront repris au prochain export. <button type="button" class="linkb inl" onClick=${() => { expReset(); setO(expStart()); }}>Réinitialiser</button></p></div>
    <div class="expo2"><div class="lab">Aperçu</div><${Preview} o=${O}/></div></div>
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><span class="grow"/><button type="button" class="btn" title="Vue, détail et période s’appliquent" onClick=${() => run(() => exportICS(O))}>Agenda (.ics)</button><button type="button" class="btn" title="Vue, détail et période s’appliquent" onClick=${() => run(() => exportCSV(O))}>Tableau (CSV)</button><button type="button" class="btn pri" title="Le planning en couleurs et la liste des activités" onClick=${() => run(() => exportXLSX([{ r: rep, o: O }], expName(O)))}>Excel</button><button type="button" class="btn pri" onClick=${() => run(() => printView(O))}>Imprimer ou PDF</button><button type="button" class="btn pri" title="Formes modifiables, sur une ou plusieurs diapositives" onClick=${() => run(() => exportPPTX(O))}>PowerPoint</button><button type="button" class="btn pri" onClick=${() => run(() => exportPNG(O))}>Image (PNG)</button></div><//>`;
}
/* Aide et À propos : lisibles sans connexion ; les liens ouvrent le wiki ou GitHub dans un autre onglet */
const Ext = ({ to, children }) => html`<a class="ext" href=${SITE + to} target="_blank" rel="noopener noreferrer">${children}</a>`;
const Sec = ({ t, children }) => html`<section class="pcard"><h3>${t}</h3>${children}</section>`;
const KEYS = [['Entrée', 'Ajouter l’activité saisie'], ['← →', 'Avancer ou reculer la sélection d’un jour ouvré'], ['Maj + ← →', 'Même chose, avec la suite'], ['Alt + →', 'Ranger dans l’activité du dessus'], ['Alt + ←', 'Sortir de la macro-activité'], ['Ctrl + D', 'Dupliquer'], ['Suppr', 'Supprimer'], ['Ctrl + Z, Ctrl + Y', 'Annuler, rétablir'], ['Échap', 'Fermer, annuler la sélection']];
const MOUSE = [['Glisser une barre', 'Déplacer l’activité'], ['Glisser le bord droit', 'Changer la durée'], ['Glisser le rond à droite', 'Créer un lien'], ['Maj + glisser', 'Entraîner la suite'], ['Ctrl ou Maj + clic sur des lignes', 'Sélectionner plusieurs activités'], ['Ctrl + clic sur un projet', 'Afficher plusieurs projets'], ['Ctrl + molette', 'Changer l’échelle']];
const Keys = ({ l, kbd }) => html`<table class="keys"><tbody>${l.map(([k, v]) => html`<tr key=${k}><th scope="row">${kbd ? html`<kbd>${k}</kbd>` : k}</th><td>${v}</td></tr>`)}</tbody></table>`;
const QA = [
  ['Comment travailler à plusieurs ?', 'Chacun ouvre PlanWil et choisit le même dossier partagé. Vous pouvez modifier le planning en même temps : les changements arrivent en quelques secondes. En bas à gauche, « Aussi ouvert par » indique qui est présent.'],
  ['Une activité refuse de reculer', 'Elle est retenue par un lien avec une autre activité. Cliquez sur l’activité : le panneau de droite liste ses liens, que vous pouvez supprimer.'],
  ['Comment régler un conflit ?', 'Ouvrez la vue du moyen : chaque conflit propose de décaler une activité. « Résoudre automatiquement » prépare une simulation, que vous pouvez vérifier avant de l’appliquer.'],
  ['J’ai fait une erreur', 'Ctrl + Z annule vos dernières modifications. Le Journal montre qui a changé quoi. Une copie du planning est gardée chaque jour dans le dossier partagé.'],
  ['« Non enregistré » ou « Dossier injoignable »', 'Dans l’exemple, rien n’est enregistré : cliquez en bas à gauche pour choisir un dossier. Si le dossier partagé ne répond plus, vos modifications restent sur votre poste et partent dès son retour.']];
const Help = () => html`<${Sec} t="Bien démarrer"><ol class="steps"><li><b>Créez un projet</b> avec « + Nouveau projet », vide ou à partir d’un modèle.</li><li><b>Tapez le nom d’une activité</b> sous la liste, puis Entrée. Indiquez sa durée en jours ouvrés.</li><li><b>Cochez « Moyen »</b> si elle occupe ${rep.doc.resource.name}.</li><li><b>Liez les activités</b> en glissant le rond à droite d’une barre vers une autre.</li><li><b>Ouvrez « ${rep.doc.resource.name} »</b>, en haut à gauche, pour voir qui l’occupe et régler les conflits.</li></ol><//>
  <${Sec} t="Lire le planning"><ul class="legend"><li><i class="k full"/>Occupe ${rep.doc.resource.name}</li><li><i class="k lite"/>Ne l’occupe pas</li><li><i class="k confl"/>Conflit</li><li><i class="critk"/>Chemin critique</li><li><i class="k jal"/>Jalon, sans durée</li><li><i class="k auj"/>Aujourd’hui</li></ul><//>
  <${Sec} t="Questions fréquentes">${QA.map(([q, a]) => html`<details key=${q}><summary>${q}</summary><p>${a}</p></details>`)}<//>
  <${Sec} t="Clavier"><${Keys} l=${KEYS} kbd/><//><${Sec} t="Souris"><${Keys} l=${MOUSE}/><//>
  <${Sec} t="Mode d’emploi complet"><p class="links"><${Ext} to="/wiki/Exemple-complet">Exemple guidé, en dix minutes<//><${Ext} to="/wiki">Tout le mode d’emploi<//><${Ext} to="/wiki/FAQ">Toutes les questions<//></p><p class="who">Ces liens s’ouvrent sur GitHub et demandent une connexion à Internet.</p><//>`;
const About = () => html`<section class="pcard about"><${Logo} h=${46} dark=${K.dark}/><p>Planning de type Gantt pour plusieurs projets qui partagent un même moyen.</p><${Update}/></section>
  <${Sec} t="Vos données"><dl class="facts"><dt>Planning ouvert</dt><dd>${share ? html`Dossier « ${share.dir.name} »` : 'Exemple, non enregistré'}</dd><dt>Votre nom</dt><dd>${me || 'Non renseigné'}</dd></dl><p>Le planning reste dans votre dossier partagé, avec une copie de travail dans ce navigateur. Il n’y a ni serveur, ni compte, ni statistiques. PlanWil ne contacte Internet que si vous cherchez une mise à jour.</p><p class="links"><${Ext} to="/wiki/Securite">Sécurité : protections et limites<//></p><//>
  <${Sec} t="Licence"><p>PlanWil est un logiciel libre sous licence MIT, © 2026 abarthau. Vous pouvez l’utiliser, le copier et le modifier, y compris en entreprise, en conservant la mention de licence. Il est fourni sans garantie.</p><p>Il contient Preact (licence MIT) et HTM (licence Apache 2.0).</p><p class="links"><${Ext} to="/blob/main/LICENSE">Texte de la licence<//></p><//>
  <${Sec} t="Le projet"><p class="links"><${Ext} to="">Page du projet sur GitHub<//><${Ext} to="/blob/main/CHANGELOG.md">Nouveautés<//><${Ext} to="/issues">Signaler un problème<//></p><//>`;
/* Plusieurs plannings dans un même fichier, depuis l'accueil. Chaque dossier est lu sans être ouvert, puis dessiné comme s'il l'était. */
function withRep(r, fn, sim = null) { const k = { rep, sim: ui.sim }; try { rep = r; ui.sim = sim; return fn(); } finally { rep = k.rep; ui.sim = k.sim; } }
function multiOpts(l, o) {                        // une série d'options par planning ; même période pour tous si demandé, pour pouvoir comparer
  let { from, to } = o; if (o.common && l.length > 1) { const x = l.map(q => extent(q.r.doc, E.calendar(q.r.doc.settings))).filter(Boolean); if (x.length) { from = from || E.toISO(Math.min(...x.map(e => e.a))); to = to || E.toISO(Math.max(...x.map(e => e.b))); } }
  const out = l.map(q => ({ r: q.r, o: { ...o, from, to, title: q.r.doc.resource.name + (o.view === 'all' ? ' : tous les projets' : '') } }));
  if (o.common && out.length > 1) { const m = out.map(q => withRep(q.r, () => withView(q.o, () => [labelRoom(E.calendar(rep.doc.settings), rep.doc), rowsOf(rep.doc).length]))), align = { room: Math.max(...m.map(x => x[0])), n: Math.max(...m.map(x => x[1])) }; for (const q of out) q.o.align = align; }      // mêmes dates au même endroit sur chaque page
  return out;
}
function MultiDialog({ close }) {
  const K0 = 'multi', [l, setL] = useState(() => (ui.spaces || []).filter(s => !s.hidden).map(s => ({ id: s.id, sp: s, handle: s.handle, name: s.title || s.handle.name, info: spaceInfo(s) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))), [o, setO] = useState(() => expStart(K0)), [err, setErr] = useState(''), on = useRef(true), prev = useRef();
  const set = (k, v) => setO(x => ({ ...x, [k]: v })), put = (id, x) => on.current && setL(q => q.map(e => e.id === id ? { ...e, ...x } : e)), moy = o.view !== 'all', dets = DETAILS.filter(([k]) => k !== 'ecran' && (k !== 'projets' || !moy)), det = dets.some(x => x[0] === o.detail) ? o.detail : 'macros', O = { ...o, view: moy ? 'moyen' : 'all', detail: det, scale: o.scale === 'ecran' ? 'page' : o.scale };
  const load = async e => {
    put(e.id, { wait: true, on: true, msg: '' });
    try { const r = await S.readOnly(e.handle, e.sp && e.sp.client, e.sp && await S.idb.get('own:' + e.sp.id)); put(e.id, { r, wait: false, name: r.doc.resource.name, info: spaceInfo({ handle: e.handle, projects: r.doc.projects.map(p => p.name) }) }); }
    catch (x) { put(e.id, { wait: false, on: false, msg: x.name === 'NotAllowedError' ? 'Lecture non autorisée. Cochez de nouveau, puis acceptez la demande du navigateur.' : x.name === 'NotFoundError' ? 'Dossier introuvable : le partage réseau est-il accessible ?' : x.message }); }
  };
  const tick = async e => { if (e.on) return put(e.id, { on: false }); if (e.r) return put(e.id, { on: true }); try { if (e.handle.requestPermission && await e.handle.queryPermission({ mode: 'read' }) !== 'granted' && await e.handle.requestPermission({ mode: 'read' }) !== 'granted') throw Object.assign(new Error(), { name: 'NotAllowedError' }); } catch (x) { return put(e.id, { on: false, msg: 'Lecture non autorisée. Cochez de nouveau, puis acceptez la demande du navigateur.' }); } load(e); };
  const add = async () => {
    setErr(''); let h; try { h = await window.showDirectoryPicker({ id: 'planwil', mode: 'read' }); } catch (x) { if (x.name !== 'AbortError') setErr(x.message); return; }
    for (const e of l) if (e.handle === h || (e.handle.isSameEntry && await e.handle.isSameEntry(h))) return e.on ? undefined : load(e); const e = { id: E.uid(), handle: h, name: h.name, info: `Dossier « ${h.name} »` }; setL(q => [...q, e]); load(e);
  };
  useEffect(() => { (async () => { for (const e of l) { try { if (!e.handle.queryPermission || await e.handle.queryPermission({ mode: 'read' }) === 'granted') await load(e); } catch (x) { /* il faudra cocher */ } } })(); return () => { on.current = false; }; }, []);
  const sel = l.filter(e => e.on && e.r), busy = l.some(e => e.wait), key = JSON.stringify([O, sel.map(e => e.id)]), draws = f => multiOpts(sel, O).flatMap(q => withRep(q.r, () => f(q.o)));
  useEffect(() => { const t = setTimeout(() => { if (prev.current) prev.current.replaceChildren(...draws(x => [exportSVG(x).el]).map(el => { el.style.width = '100%'; el.style.height = 'auto'; return el; })); }, 60); return () => clearTimeout(t); }, [key]);
  const run = f => { const n = sel.map(e => e.name); f('PlanWil ' + listFr(n, 4)); expSave(O, K0); close(); }, no = !sel.length || busy;
  return html`<${Dlg} close=${close} cls="set expo" title="Exporter plusieurs plannings"><div class="expg"><div class="expo1">
      <div class="lab">Plannings à réunir</div><ul class="mlist">${l.map(e => html`<li key=${e.id}><label><input type="checkbox" checked=${!!e.on} disabled=${e.wait} onChange=${() => tick(e)}/><span><b>${e.name}</b><small>${e.wait ? 'Lecture…' : e.info}</small>${e.msg && html`<small class="err">${e.msg}</small>`}</span></label></li>`)}</ul><button type="button" class="btn small" onClick=${add}>Ajouter un dossier…</button>${err && html`<p class="err">${err}</p>`}
      <${Pick} label="Vue" v=${O.view} set=${v => set('view', v)} list=${[['moyen', 'Planning du moyen'], ['all', 'Tous les projets']]}/>
      <${Pick} label="Détail" v=${det} set=${v => set('detail', v)} list=${dets}/>
      <${Pick} label="Échelle" v=${o.scale === 'ecran' ? 'page' : o.scale} set=${v => set('scale', v)} list=${SCALES.filter(x => x[0] !== 'ecran')}/>
      <${Pick} label="Papier (PDF)" v=${o.paper} set=${v => set('paper', v)} list=${Object.entries(PAPERS).map(([k, x]) => [k, x[0]])}/>
      <div class="line"><span>Période</span><span class="per"><input type="date" aria-label="Du" value=${o.from} onInput=${e => set('from', e.target.value)}/><input type="date" aria-label="Au" value=${o.to} onInput=${e => set('to', e.target.value)}/></span></div>
      <label class="line"><span>Nom</span><input value=${o.name} maxlength="80" disabled=${!o.user} placeholder="Votre nom" onInput=${e => set('name', e.target.value)}/></label>
      <label class="line"><span>Pied de page</span><input value=${o.foot} maxlength="200" placeholder="Facultatif" onInput=${e => set('foot', e.target.value)}/></label>
      <${ExpChecks} o=${o} set=${set} logo="Logo"/><${Check} on=${o.common} set=${v => set('common', v)} help="Les dates tombent au même endroit sur chaque page, pour comparer.">Même période pour tous<//>
      <p class="who">Ces choix seront repris au prochain export. <button type="button" class="linkb inl" onClick=${() => { expReset(K0); setO(expStart(K0)); }}>Réinitialiser</button></p></div>
    <div class="expo2"><div class="lab">Aperçu${sel.length > 1 ? `, ${sel.length} plannings` : ''}</div><div class="prev multi" ref=${prev}/>${!sel.length && html`<p class="who">Cochez les plannings à réunir. Le navigateur peut demander l’autorisation de lire chaque dossier.</p>`}</div></div>
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><span class="grow"/><button type="button" class="btn" disabled=${no} onClick=${() => run(n => csvSave(n, [['Moyen', ...csvHead('le moyen')], ...draws(x => csvRows(x).map(r => [rep.doc.resource.name, ...r]))]))}>Tableau (CSV)</button><button type="button" class="btn pri" disabled=${no} title="Une feuille par moyen, et la liste de toutes les activités" onClick=${() => run(n => exportXLSX(multiOpts(sel, O), n))}>Excel</button><button type="button" class="btn pri" disabled=${no} onClick=${() => run(n => printView(O, draws(x => [exportSVG(x).el]), n))}>Imprimer ou PDF</button><button type="button" class="btn pri" disabled=${no} onClick=${() => run(n => exportPPTX(O, draws(slidesOf), n))}>PowerPoint</button></div><//>`;
}
function Settings({ close }) {
  const ref = useRef(), [tab, setTab] = useState(ui.setTab || 'aff'), d = rep.doc, s = d.settings, P = ui.prefs; useEffect(() => { ref.current.showModal(); }, []);
  const go = t => { ui.setTab = t; setTab(t); }, days = w => act(x => { if (!w.length) return false; x.settings.workdays = w; }), same = w => w.join() === [...s.workdays].sort().join();
  const Card = ({ t, who, children }) => html`<section class="pcard"><h3>${t}<span class=${'scope' + (who ? ' all' : '')}>${who ? 'Tous les utilisateurs' : 'Votre écran'}</span></h3>${children}</section>`;
  return html`<dialog ref=${ref} class="dlg set prefs" onCancel=${close} onPointerDown=${e => { if (e.target !== ref.current) return; const b = ref.current.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close(); }}><h2><span class="grow">Réglages</span><button class="ico" aria-label="Fermer les réglages" title="Fermer (Échap)" onClick=${close}>✕</button></h2>
    <div class="pgrid"><div class="ptabs" role="tablist" aria-orientation="vertical">${[['aff', 'Affichage', 'Apparence, vue d’ouverture'], ['sem', 'Semaine de travail', 'Jours travaillés et fériés'], ['pla', 'Planning', 'Chemin critique, moyen, logo'], ['exp', 'Exports', 'Contenu et mise en page'], ['aid', 'Aide', 'Démarrer, raccourcis, questions'], ['pro', 'À propos', 'Version, mise à jour, licence']].map(([k, l, s]) => html`<button role="tab" aria-selected=${tab === k} class=${(tab === k ? 'on' : '') + (k === 'aid' ? ' cutl' : '')} onClick=${() => go(k)}>${l}<small>${s}</small></button>`)}</div>
    <div class="tabp" role="tabpanel" key=${tab}>${tab === 'aff' ? html`<${Card} t="Apparence"><div class="skins" role="radiogroup" aria-label="Apparence">${[['auto', { ...skinOf('auto'), name: 'Comme Windows' }], ...Object.entries(SKINS)].map(([id, k]) => html`<button key=${id} role="radio" aria-checked=${P.skin === id} class=${P.skin === id ? 'on' : ''} onClick=${() => setPref('skin', id)}><${SkinArt} k=${k}/><span>${k.name}</span></button>`)}</div><//>
      <${Card} t="Planning à l’écran"><${Check} on=${P.links} set=${v => setPref('links', v)}>Afficher les liens entre activités<//>
      <label class="line"><span>À l’ouverture d’un planning</span><select value=${P.start} onChange=${e => setPref('start', e.target.value)}><option value="moyen">Planning du moyen</option><option value="all">Tous les projets</option><option value="last">Dernière vue utilisée</option></select></label>
      ${Object.keys(P.size).length > 0 && html`<div class="line"><span>Taille des zones modifiée à la souris</span><button class="btn small" onClick=${() => { setPref('size', {}); }}>Rétablir les tailles d’origine</button></div>`}<//>`
    : tab === 'sem' ? html`<${Card} t="Jours travaillés" who><p class="who">Les changer recalcule les dates de toutes les activités.</p><div class="wkl"><div class="days">${D1.map((l, i) => html`<button class=${s.workdays.includes(i) ? 'on' : ''} aria-pressed=${s.workdays.includes(i)} aria-label=${DL[i]} title=${DL[i]} onClick=${() => days(ALL7.filter(k => k === i ? !s.workdays.includes(i) : s.workdays.includes(k)))}>${l}</button>`)}</div>
        <div class="acts">${[['Lundi à vendredi', [0, 1, 2, 3, 4]], ['Lundi à samedi', [0, 1, 2, 3, 4, 5]], ['7 jours sur 7', ALL7]].map(([l, w]) => html`<button class=${'btn small' + (same(w) ? ' cur' : '')} aria-pressed=${same(w)} onClick=${() => days(w)}>${l}</button>`)}</div></div>
      <${Check} on=${s.holidays} set=${v => act(x => { x.settings.holidays = v; })}>Ne pas travailler les jours fériés français<//><//>
      <${Card} t="Jours affichés"><${Check} on=${P.hide} set=${v => setPref('hide', v)} help=${s.workdays.length === 7 ? 'Sans effet ici : tous les jours sont travaillés.' : `Chaque semaine occupe ${s.workdays.length} colonne${s.workdays.length > 1 ? 's' : ''} au lieu de 7. Les jours fériés restent visibles, en grisé.`}>N’afficher que les jours travaillés<//><//>`
    : tab === 'aid' ? html`<${Help}/>` : tab === 'pro' ? html`<${About}/>` : tab === 'exp' ? (x => { const up = (k, v) => setPref('exp', { ...x, [k]: v }); return html`<${Card} t="Contenu des images et des PDF"><${ExpChecks} o=${x} set=${up}/><label class="line"><span>Pied de page</span><${Field} value=${x.foot} placeholder="Par exemple : Document interne" set=${v => up('foot', v.slice(0, 200))}/></label><p class="who" style="margin:8px 0 0">Le logo se change dans l’onglet Planning.</p><//>
      <${Card} t="Mise en page"><${Pick} label="Détail" v=${x.detail} set=${v => up('detail', v)} list=${DETAILS}/><${Pick} label="Échelle" v=${x.scale} set=${v => up('scale', v)} list=${SCALES}/><${Pick} label="Papier (PDF)" v=${x.paper} set=${v => up('paper', v)} list=${Object.entries(PAPERS).map(([k, y]) => [k, y[0]])}/><p class="who" style="margin:8px 0 0">PlanWil reprend ici les choix de votre dernier export.</p>
      ${ui.prefs.exp && html`<div class="line"><span/><button class="btn small" onClick=${() => setPref('exp', null)}>Rétablir les choix d’origine</button></div>`}<//>`; })(expPrefs())
    : html`<${Card} t="Chemin critique"><${Check} on=${P.critAll} set=${v => setPref('critAll', v)} help="Un trait de couleur marque les activités dont le moindre retard décale la fin de leur projet. Pour un seul projet : ouvrez-le, puis « Options »."><span>Afficher pour tous les projets <i class="critk"/></span><//><//>
      <${Card} t="Moyen partagé" who><label class="line"><span>Nom du moyen</span><${Field} value=${d.resource.name} set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/></label><//>
      <${Card} t="Logo" who><div class="logob"><span class="logop">${d.resource.logo ? html`<img src=${d.resource.logo} alt="Logo actuel"/>` : html`<${Logo} h=${34}/>`}</span><div><div class="acts" style="margin:0"><button class="btn small" onClick=${pickLogo}>${d.resource.logo ? 'Changer le logo…' : 'Remplacer le logo…'}</button>${d.resource.logo && html`<button class="btn small" onClick=${() => act(x => { x.resource.logo = ''; x.resource.brand = true; })}>Rétablir le logo PlanWil</button>`}</div><small>Il apparaît en haut à gauche et dans les exports PNG et PDF.</small></div></div>
        ${d.resource.logo && html`<${Check} on=${d.resource.brand} set=${v => act(x => { x.resource.brand = v; })}>Afficher « PlanWil » à côté du logo<//>`}<//>
      ${share ? html`<${Card} t="Votre nom" who><label class="line"><span>Visible par vos collègues</span><${Field} value=${me} set=${v => { if (v.trim()) { me = v.trim(); share.user = share.r.user = me; share.beatAt = 0; saveUser(); share.touched(); } }}/></label><//>` : ''}`}</div></div>
    <div class="pfoot"><div class="end"><button class="btn pri" onClick=${close}>Fermer</button></div></div></dialog>`;
}

const Dlg = ({ close, cls, title, children }) => { const ref = useRef(); useLayoutEffect(() => { ref.current.showModal(); }, []); return html`<dialog ref=${ref} class=${'dlg ' + (cls || '')} onCancel=${close}><h2>${title}</h2>${children}</dialog>`; };
function NewProject({ close }) {
  const [n, setN] = useState(''), [m, setM] = useState(''), [s, setS] = useState(E.toISO(E.calendar(rep.doc.settings).next(E.today()))), inp = useRef(); useLayoutEffect(() => { inp.current.focus(); }, []);
  const mine = rep.doc.templates.filter(x => !x.kind), std = E.builtin(), all = [...mine, ...std], cur = all.find(x => x.id === m), st = E.fromISO(s), ok = !m || st != null, go = () => { if (ok) createProject(n.trim() || (cur ? cur.name : 'Nouveau projet'), cur, st); };
  const Card = ({ x }) => html`<button type="button" role="radio" aria-checked=${m === x.id} class=${m === x.id ? 'on' : ''} onClick=${() => setM(x.id)}><b>${x.name}</b><small>${x.tasks ? `${pl(x.tasks.length, 'activité')} : ${x.tasks.filter(t => !t.parent).slice(0, 4).map(t => t.name).join(', ')}…` : 'Vous ajoutez les activités vous-même.'}</small></button>`;
  return html`<${Dlg} close=${close} cls="set newp" title="Nouveau projet"><form onSubmit=${e => { e.preventDefault(); go(); }}><div class="f">Nom du projet<input ref=${inp} id="newname" value=${n} autocomplete="off" placeholder=${cur ? cur.name : 'Nouveau projet'} onInput=${e => setN(e.target.value)}/></div>
    <div class="cards" role="radiogroup" aria-label="Modèle"><${Card} x=${{ id: '', name: 'Projet vide' }}/>${mine.length > 0 && html`<div class="lab">Vos modèles</div>${mine.map(x => html`<div class="cardx" key=${x.id}><${Card} x=${x}/><button type="button" class="ico" title="Supprimer ce modèle" aria-label=${'Supprimer le modèle ' + x.name} onClick=${() => { if (m === x.id) setM(''); act(d => { d.templates = d.templates.filter(y => y.id !== x.id); }); }}>✕</button></div>`)}`}<div class="lab">Modèles fournis</div>${std.map(x => html`<${Card} key=${x.id} x=${x}/>`)}</div>
    ${m && html`<label class="line"><span>Début du projet</span><input type="date" style="width:180px" value=${s} onInput=${e => setS(e.target.value)}/></label>`}${!mine.length && html`<p class="who" style="margin-top:12px">Pour créer vos propres modèles : ouvrez un projet, cliquez sur « Options », puis « Enregistrer comme modèle ».</p>`}
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><button class="btn pri" disabled=${!ok}>Créer le projet</button></div></form><//>`;
}
function TplDialog({ close }) {
  const { pid, parent } = ui.tplFor, p = getP(rep.doc, pid), q = parent && p && p.tasks.find(t => t.id === parent), all = actTpls(), l = all.filter(m => !q || m.tasks.length === 1), [c, setC] = useState(l[0] ? l[0].id : ''), cur = l.find(m => m.id === c), go = m => { close(); addFromTpl(pid, m, parent); }; if (!p) return null;
  const Row = ({ m }) => { const x = tplMeta(m); return html`<div class="cardx"><button type="button" role="radio" aria-checked=${c === m.id} class=${c === m.id ? 'on' : ''} onClick=${() => setC(m.id)} onDblClick=${() => go(m)}><b>${m.name}</b><small>${x.text}</small><small>${x.days ? wd(x.days) : 'Jalon'}${x.moyen ? ', occupe ' + rep.doc.resource.name : ''}</small></button><button type="button" class="ico" title="Supprimer ce modèle" aria-label=${'Supprimer le modèle ' + m.name} onClick=${() => act(d => { d.templates = d.templates.filter(y => y.id !== m.id); })}>✕</button></div>`; }, mac = l.filter(m => m.tasks.length > 1), one = l.filter(m => m.tasks.length === 1);
  return html`<${Dlg} close=${close} cls="set newp" title="Modèles d’activité"><p class="who">${q ? html`Ajouter une sous-activité à <b>${q.name}</b>.` : html`Ajouter au projet <b>${p.name}</b>.`}</p>
    ${l.length > 0 && html`<div class="cards" role="radiogroup" aria-label="Modèles">${mac.length > 0 && html`<div class="lab">Macro-activités</div>${mac.map(m => html`<${Row} key=${m.id} m=${m}/>`)}`}${one.length > 0 && html`<div class="lab">Activités</div>${one.map(m => html`<${Row} key=${m.id} m=${m}/>`)}`}</div><label class="ckl" style="margin-top:12px"><input type="checkbox" checked=${ui.chain} onChange=${e => { ui.chain = e.target.checked; paint(); }}/>Commence après la dernière activité</label>`}
    ${!l.length && html`<p>${all.length ? 'Vos modèles sont tous des macro-activités : elles ne peuvent pas être rangées dans une autre.' : 'Aucun modèle pour l’instant.'}</p>`}<p class="who" style="margin-top:12px">Pour créer un modèle : cliquez sur une activité ou une macro-activité, puis sur « Enregistrer comme modèle » dans le panneau de droite.</p>
    <div class="end"><button type="button" class="btn" onClick=${close}>${l.length ? 'Annuler' : 'Fermer'}</button>${l.length > 0 && html`<button type="button" class="btn pri" disabled=${!cur} onClick=${() => go(cur)}>Ajouter</button>`}</div><//>`;
}
function ResolveDialog({ close }) {
  const ps = rep.doc.projects.filter(p => p.tasks.some(t => t.moyen && t.dur)), [mode, setMode] = useState('date'), [o, setO] = useState(ps.map(p => p.id)), mv = (i, k) => { const l = [...o], [x] = l.splice(i, 1); l.splice(i + k, 0, x); setO(l); };
  return html`<${Dlg} close=${close} title="Résoudre les conflits"><p class="who">PlanWil décale les activités jusqu’à ce que ${rep.doc.resource.name} ne soit plus demandé par deux projets en même temps. Il n’avance aucune activité et ne touche pas à celles déjà commencées ou passées.</p>
    <label class="ckl opt"><input type="radio" name="md" checked=${mode === 'date'} onChange=${() => setMode('date')}/><span>Garder l’ordre actuel<small>Le premier prévu passe en premier.</small></span></label>
    <label class="ckl opt"><input type="radio" name="md" checked=${mode === 'prio'} onChange=${() => setMode('prio')}/><span>Selon la priorité des projets<small>Le premier de la liste bouge le moins possible.</small></span></label>
    ${mode === 'prio' && html`<ol class="prio">${o.map((id, i) => { const p = getP(rep.doc, id); return p && html`<li key=${id}><span class="num">${i + 1}</span><${Pic} p=${p} s=${22}/><span class="grow">${p.name}</span><button class="ico" disabled=${!i} aria-label=${'Monter ' + p.name} onClick=${() => mv(i, -1)}>▲</button><button class="ico" disabled=${i === o.length - 1} aria-label=${'Descendre ' + p.name} onClick=${() => mv(i, 1)}>▼</button></li>`; })}</ol>`}
    <p class="who" style="margin-top:14px">Le résultat s’ouvre dans une simulation : vous comparez, puis vous appliquez ou vous abandonnez. Rien ne change pour vos collègues d’ici là.</p>
    <div class="end"><button class="btn" onClick=${close}>Annuler</button><button class="btn pri" onClick=${() => runResolve(mode === 'prio' ? o : null)}>Calculer une solution</button></div><//>`;
}
function CompareDialog({ close }) {
  if (!ui.sim) return null; const A = ui.sim.base, B = rep.doc, ca = E.calendar(A.settings), cb = E.calendar(B.settings), na = E.conflicts(ca, A).length, nb = E.conflicts(cb, B).length, ch = simChanges(), was = new Map(A.projects.flatMap(p => p.tasks.map(t => [t.id, t])));
  const real = ui.sim.real, clash = ch.filter(c => { const e = real.map.get(c[0]), v = JSON.stringify(e ? e[1] : null); return v !== JSON.stringify(c[1]) && v !== JSON.stringify(c[2]); }).length;
  const sg = n => n ? html`<b class=${n > 0 ? 'late' : 'early'}>${n > 0 ? '+' : '−'}${pl(Math.abs(n), 'jour')}</b>` : 'inchangé', moved = B.projects.flatMap(p => p.tasks.filter(t => { const o = was.get(t.id); return o && !isMacro(p, t) && (o.start !== t.start || o.dur !== t.dur); }).map(t => [p, t, was.get(t.id)]));
  return html`<${Dlg} close=${close} cls="wide" title="Simulation et planning actuel"><div class="libl">${!ch.length ? html`<p>Aucun changement pour l’instant.</p>` : html`<table class="order"><thead><tr><th>Projet</th><th>Fin actuelle</th><th>Fin simulée</th><th>Écart (jours ouvrés)</th></tr></thead><tbody>${B.projects.map(p => { const o = getP(A, p.id), x = o && E.span(ca, o), y = E.span(cb, p); return html`<tr key=${p.id}><td><span class="chip" style=${{ background: col(p) }}/>${p.name}</td><td class="d">${x ? fmt(x.end) : '–'}</td><td class="d">${y ? fmt(y.end) : '–'}</td><td>${x && y ? sg(E.shift(cb, cb.prev(x.end), cb.prev(y.end))) : ''}</td></tr>`; })}${A.projects.filter(p => !getP(B, p.id)).map(p => html`<tr><td>${p.name}</td><td colspan="3">supprimé dans la simulation</td></tr>`)}<tr><td>Conflits sur ${B.resource.name}</td><td class="d">${na}</td><td class="d">${nb}</td><td>${nb < na ? html`<b class="early">${na - nb} en moins</b>` : nb > na ? html`<b class="late">${nb - na} en plus</b>` : 'inchangé'}</td></tr></tbody></table>
      ${moved.length > 0 && html`<h3>${pl(moved.length, 'activité')} déplacée${moved.length > 1 ? 's' : ''}</h3><table class="order"><tbody>${moved.slice(0, 200).map(([p, t, o]) => html`<tr key=${t.id}><td><span class="chip" style=${{ background: col(p) }}/>${p.name} : ${t.name}</td><td class="d">${fmt(E.S(o), 's')} → ${fmt(E.S(t), 's')}</td><td>${o.dur !== t.dur ? `${o.dur} → ${pl(t.dur, 'jour')}` : ''}</td></tr>`)}</tbody></table>`}`}</div>
    ${clash > 0 && html`<div class="note" style="margin-top:12px">Des collègues ont modifié entre-temps ${pl(clash, 'valeur')} que votre simulation change aussi. En appliquant, votre version les remplace.</div>`}
    <div class="end"><button class="btn danger" style="margin-right:auto" onClick=${() => askEndSim(false)}>Abandonner</button><button class="btn" onClick=${close}>Continuer la simulation</button><button class="btn pri" disabled=${!ch.length} onClick=${() => endSim(true)}>Appliquer au planning</button></div><//>`;
}
function UsageDialog({ close }) {
  const d = rep.doc, cal = E.calendar(d.settings), bk = E.bookings(cal, d), m0 = x => x - E.parts(x).d + 1, P = []; let m = m0(Math.min(E.today(), bk.length ? bk[0].start : E.today())); const last = Math.max(E.today(), ...bk.map(b => b.end)); while (m <= last && P.length < 36) { const n = m0(m + 32); P.push([m, n - 1]); m = n; }
  const U = E.usage(cal, d, P), tot = U.reduce((s, u) => [s[0] + u.free, s[1] + u.used], [0, 0]), pc = r => r == null ? '–' : Math.round(r * 100) + ' %', ps = d.projects.filter(p => U.some(u => u.by.get(p.id)));
  const csv = () => { const q = s => '"' + String(s).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"', L = [['Mois', 'Jours disponibles', 'Jours occupés', 'Taux (%)', ...ps.map(p => p.name)], ...U.map(u => [ML[E.parts(u.a).m] + ' ' + E.parts(u.a).y, u.free, u.used, u.rate == null ? '' : Math.round(u.rate * 100), ...ps.map(p => u.by.get(p.id) || 0)])]; download('PlanWil occupation ' + d.resource.name + '.csv', new Blob(['\ufeff' + L.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv' })); };
  return html`<${Dlg} close=${close} cls="wide" title=${'Taux d’occupation : ' + d.resource.name}><p class="who">Part des jours ouvrés où ${d.resource.name} est occupé, hors indisponibilités. Un jour demandé par deux projets compte une fois.</p><div class="libl"><table class="order"><thead><tr><th>Mois</th><th colspan="2">Taux</th><th>Jours occupés</th><th>Par projet</th></tr></thead><tbody>${U.map(u => html`<tr key=${u.a}><td>${ML[E.parts(u.a).m]} ${E.parts(u.a).y}</td><td class="d" style="width:44px">${pc(u.rate)}</td><td style="width:130px"><span class="gauge"><i style=${{ width: (u.rate || 0) * 100 + '%' }}/></span></td><td class="d">${u.used} sur ${u.free}</td><td>${ps.filter(p => u.by.get(p.id)).map(p => html`<span class="byp"><span class="chip" style=${{ background: col(p) }}/>${p.name} ${u.by.get(p.id)}</span>`)}</td></tr>`)}<tr><td><b>Total</b></td><td class="d"><b>${pc(tot[0] ? tot[1] / tot[0] : null)}</b></td><td/><td class="d">${tot[1]} sur ${tot[0]}</td><td/></tr></tbody></table></div><div class="end"><button class="btn" onClick=${csv}>Exporter (CSV)</button><button class="btn pri" onClick=${close}>Fermer</button></div><//>`;
}
function JournalDialog({ close }) {
  const [q, setQ] = useState(''), r = ui.sim ? ui.sim.real : rep, all = share ? share.journal() : [...r.log].reverse(), w = E.plain(q).split(' ').filter(Boolean), list = all.filter(e => { const s = E.plain(e.user + ' ' + e.text); return w.every(x => s.includes(x)); }).slice(0, 400); let day = '';
  const go = e => { const f = e.t && find(rep.doc, e.t), p = f ? f.p : getP(rep.doc, e.p); if (!p) return; close(); ui.view = p.id; if (f) goSel(e.t); else paint(); }, D0 = at => { const x = new Date(at); return Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000); };
  return html`<${Dlg} close=${close} cls="wide" title="Journal des modifications"><input value=${q} placeholder="Rechercher un nom, une activité, un projet" aria-label="Rechercher" onInput=${e => setQ(e.target.value)}/><div class="libl jr">${!list.length && html`<p>${all.length ? 'Rien ne correspond.' : 'Aucune modification enregistrée pour l’instant.'}</p>`}${list.map(e => { const d = D0(e.at), k = d === E.today() ? 'Aujourd’hui' : d === E.today() - 1 ? 'Hier' : fmt(d, 'l'), h = k !== day; day = k; const x = new Date(e.at), can = (e.t && find(rep.doc, e.t)) || getP(rep.doc, e.p); return html`${h && html`<h3>${k}</h3>`}<div class="je" key=${e.id}><span class="num">${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}</span><b>${e.user || 'Anonyme'}</b>${can ? html`<button class="linkb" onClick=${() => go(e)}>${e.text}</button>` : html`<span>${e.text}</span>`}</div>`; })}</div><p class="who" style="margin:10px 0 0">Chaque poste garde ses 300 dernières modifications.</p><div class="end"><button class="btn pri" onClick=${close}>Fermer</button></div><//>`;
}

/* Base d'activités : ce qui est proposé à la saisie */
function LibDialog({ close }) {
  const ref = useRef(), [q, setQ] = useState(''); useEffect(() => { ref.current.showModal(); }, []); const all = E.library(rep.doc), hid = all.filter(m => m.hidden).length, list = E.suggest(all, q, 1000);
  const hide = m => act(d => { const b = d.library.find(x => E.libKey(x) === m.key); if (b) b.hidden = true; else d.library.push({ name: m.name, dur: m.dur, moyen: m.moyen, notes: m.notes, src: m.src[0] || '', hidden: true }); });
  return html`<dialog ref=${ref} class="dlg wide" onCancel=${close}><h2>Activités enregistrées</h2><p style="color:var(--soft);margin:0 0 12px">PlanWil les propose quand vous ajoutez une activité. La liste se remplit toute seule et garde les activités supprimées. Elle est commune à tous les utilisateurs de ce planning.</p>
    <input value=${q} placeholder="Rechercher" aria-label="Rechercher" onInput=${e => setQ(e.target.value)}/>
    <div class="libl">${!list.length ? html`<p>${q ? 'Aucune activité ne correspond.' : 'Rien pour l’instant : ajoutez des activités à vos projets.'}</p>` : html`<table class="order"><tbody>${list.map(m => html`<tr key=${m.key}><td><b>${m.name}</b><div class="s">${m.src.join(', ')}</div></td><td class="d">${m.dur ? pl(m.dur, 'jour') : 'jalon'}</td><td>${m.moyen ? 'occupe le moyen' : ''}</td><td class="s">${m.n ? pl(m.n, 'activité') : 'plus utilisée'}</td><td><button class="ico" title="Ne plus proposer" aria-label=${'Ne plus proposer ' + m.name} onClick=${() => hide(m)}>✕</button></td></tr>`)}</tbody></table>`}</div>
    <div class="end">${hid > 0 && html`<button class="btn" style="margin-right:auto" onClick=${() => act(d => { d.library.forEach(b => { b.hidden = false; }); })}>Proposer à nouveau ${hid > 1 ? `les ${hid} masquées` : 'l’activité masquée'}</button>`}<button class="btn pri" onClick=${close}>Fermer</button></div></dialog>`;
}

/* ---------- écrans ---------- */
function Welcome() {
  const [n, setN] = useState(me), list = recents(), last = list[0], ok = n.trim() && !ui.busy, go = h => { me = n.trim(); saveUser(); connect(h); };
  return html`<div class="wel">${ui.toast && html`<div class="toast" role="status">${ui.toast}</div>`}<div/><div class="w" style="padding-bottom:20px"><h1><${Logo} h=${60} dark=${K.dark}/></h1><p>Planifiez vos projets et voyez d’un coup d’œil qui occupe le moyen que vous partagez.</p></div>
    <svg class="railart" width="100%" height="62" aria-hidden="true"><rect width="100%" height="62" fill=${K.rail}/>${[[6, 15, 0], [22, 11, 1], [34, 20, 2], [57, 9, 1], [70, 17, 0]].map(([x, w, c]) => html`<rect x=${x + '%'} y="13" width=${w + '%'} height="36" rx="4" fill=${PAL[c]}/>`)}</svg>
    <div class="w" style="padding-top:26px">${canShare ? html`<label>Votre nom, visible par vos collègues<input value=${n} list="users" autocomplete="off" onInput=${e => setN(e.target.value)} onChange=${() => { if (n.trim()) { me = n.trim(); saveUser(); } }} placeholder="Prénom Nom"/><datalist id="users">${ui.users.map(u => html`<option value=${u}/>`)}</datalist></label>
      ${last && html`<h2>Plannings récents</h2><ul class="recl">${list.map(q => html`<li key=${q.id}><button class="open" disabled=${!ok} onClick=${() => go(q.handle)}>${q.photo && html`<img class="pic" src=${q.photo} alt="" width="34" height="34"/>`}<b>${q.title || q.handle.name}</b><span>${spaceInfo(q)}</span></button>${q.at && html`<span class="when">${ago(q.at)}</span>`}<button class="ico" title="Retirer de la liste (le dossier n’est pas supprimé)" aria-label=${'Retirer ' + (q.title || q.handle.name) + ' de la liste'} onClick=${() => forget(q)}>✕</button></li>`)}</ul>`}
      <div class="acts"><button class=${'btn' + (last ? '' : ' pri')} disabled=${!ok} onClick=${() => go()}>${last ? 'Choisir un autre dossier' : 'Choisir le dossier partagé'}</button><button class="btn" onClick=${() => demo(true)}>Essayer avec un exemple</button>${last && html`<button class="btn" disabled=${ui.busy} onClick=${() => { ui.dlg = 'multi'; paint(); }}>Exporter plusieurs plannings…</button>`}</div>
      <p style="margin-top:16px;font-size:13px">Tous ceux qui choisissent le même dossier travaillent sur le même planning. PlanWil y crée un sous-dossier « ${S.SUB} ». Quand le navigateur demande l’autorisation de modifier ce dossier, acceptez.</p>` : html`<p class="err">Ce navigateur ne sait pas enregistrer dans un dossier partagé. Ouvrez PlanWil.html avec Microsoft Edge ou Google Chrome.</p><button class="btn" onClick=${() => demo(true)}>Essayer avec un exemple</button>`}${ui.err && html`<p class="err">${ui.err}</p>`}</div>${ui.dlg === 'multi' && html`<${MultiDialog} close=${() => { ui.dlg = null; paint(); }}/>`}</div>`;
}
function Title({ d, conf, cal }) {
  const p = getP(d, ui.view), vis = shown(d), cn = conf.filter(c => vis.includes(c.a.p) || (c.b && vis.includes(c.b.p))).length, ref = useRef(); useLayoutEffect(() => { if (ui.focusTitle && p) { ui.focusTitle = false; const i = ref.current.querySelector('input'); i.focus(); i.select(); } });
  if (!p) return html`<div class="title">${ui.view === 'moyen' ? html`<button class="colorb ph" aria-label="Photo du moyen" title=${d.resource.photo ? 'Photo du moyen' : 'Ajouter une photo'} onClick=${e => d.resource.photo ? openMenu(e, 'photo', 'moyen') : pickPhoto('moyen')}>${d.resource.photo ? html`<img src=${d.resource.photo} alt=""/>` : html`<${IcoPic}/>`}</button><${Field} key="res" value=${d.resource.name} aria-label="Nom du moyen" title="Cliquer pour renommer le moyen" set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/>` : html`<strong>${ui.view === 'some' ? pl(shown(d).length, 'projet') : 'Tous les projets'}</strong>`}<span class="meta">${ui.view === 'some' ? viewName() : pl(d.projects.length, 'projet')}${cn ? ', ' + pl(cn, 'conflit') : ''}</span></div>`;
  const s = E.span(cal, p); return html`<div class="title" ref=${ref}><button class="colorb" style=${{ background: col(p), color: txt(p) }} aria-label="Photo et couleur du projet" title="Photo et couleur du projet" onClick=${e => openMenu(e, 'color', p.id)}>${p.photo ? html`<img src=${p.photo} alt=""/>` : html`<${IcoPic}/>`}</button><${Field} key=${p.id} value=${p.name} aria-label="Nom du projet" title="Cliquer pour renommer" set=${v => v.trim() && act(x => { getP(x, p.id).name = v.trim(); }, 'p' + p.id)}/><button class="btn small opts" aria-label="Options du projet" title="Chemin critique, dupliquer, modèle, supprimer…" onClick=${e => openMenu(e, 'proj', p.id)}>Options ▾</button><span class="meta">${s ? `${fmt(s.start, 's')} au ${fmt(s.end)}, ${wd(cal.count(s.start, s.end))}, fait à ${E.progress(p)} %` : ''}</span></div>`;
}
const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : 'le ' + fmt(Math.floor(at / 86400000), 's'); };
const DLGS = { set: Settings, exp: ExportDialog, new: NewProject, tpl: TplDialog, res: ResolveDialog, cmp: CompareDialog, use: UsageDialog, jou: JournalDialog };
class App extends Component {
  constructor() { super(); root = this; }
  componentDidUpdate() { rememberView(); }
  render() {
    if (ui.screen === 'boot') return null; if (ui.screen === 'welcome') return html`<${Welcome}/>`;
    const d = D(), cal = E.calendar(d.settings), conf = E.conflicts(cal, d), le = share && share.lastEdit(), go = v => { ui.view = v; if (ui.sel && v !== 'moyen' && v !== 'all') { const f = find(d, ui.sel.id); if (!f || f.p.id !== v) ui.sel = null; } paint(); }, cp = p => conf.filter(c => c.a.p === p || (c.b && c.b.p === p)).length, empty = !d.projects.length;
    const st = { demo: ['Non enregistré', canShare ? 'Cliquez pour choisir un dossier' : 'Mode essai'], saving: ['Enregistrement…', ui.folder], saved: ['Enregistré', ui.folder], error: ['Non synchronisé', (ui.err || '') + ' Vos modifications sont gardées sur ce poste.'] }[ui.status];
    return html`<div class="app"><nav class="side" style=${ui.prefs.size.gauche ? { width: ui.prefs.size.gauche + 'px' } : {}}><${Brand} d=${d}/>
      <button class=${'nav' + (ui.view === 'moyen' ? ' on' : '')} onClick=${() => go('moyen')}>${d.resource.photo ? html`<img class="pic" src=${d.resource.photo} alt="" width="24" height="24"/>` : html`<span class="chip rail"/>`}<span class="n">${d.resource.name}</span>${conf.length > 0 && html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>`}</button>
      <button class=${'nav' + (ui.view === 'all' ? ' on' : '')} onClick=${() => go('all')}><span class="chip all"/><span class="n">Tous les projets</span></button>
      <h2>Projets</h2><div class="plist">${d.projects.map(p => html`<div key=${p.id} class=${'pr' + (ui.view === 'some' ? ' picking' : '')}><button class=${'nav' + (ui.view === p.id || (ui.view === 'some' && ui.pick.has(p.id)) ? ' on' : '')} title=${p.name} onClick=${e => e.ctrlKey || e.shiftKey ? togglePick(p.id) : go(p.id)}><${Pic} p=${p} s=${24}/><span class="n">${p.name}</span>${cp(p) > 0 && html`<span class="badge">${cp(p)}</span>`}</button>${d.projects.length > 1 && html`<input type="checkbox" checked=${ui.view === 'some' ? ui.pick.has(p.id) : ui.view === p.id} title="Afficher avec les autres projets cochés" aria-label=${'Afficher ' + p.name + ' avec les autres projets cochés'} onChange=${() => togglePick(p.id)}/>`}</div>`)}</div>
      <button class="nav add" onClick=${addProject}>+ Nouveau projet</button><div class="grow"/>
      <button class="nav" title="Revenir à l’accueil pour ouvrir un autre dossier" onClick=${goHome}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 13V3.5h4.5l1.5 2h7V13z"/></svg><span class="n">Changer de planning</span></button>
      <button class=${'nav' + (ui.sim ? ' on' : '')} title="Essayer des changements sans toucher au planning partagé" onClick=${() => { if (ui.sim) { ui.dlg = 'cmp'; paint(); } else startSim(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 2v12M3 8c5 0 3-5 10-5M3 8c5 0 3 5 10 5"/></svg><span class="n">${ui.sim ? 'Simulation en cours' : 'Simuler'}</span></button>
      <button class="nav" onClick=${() => { ui.dlg = 'jou'; paint(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg><span class="n">Journal</span></button>
      <button class="nav" onClick=${() => { ui.dlg = 'set'; paint(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.5 4.5h6M11.5 4.5h3M1.5 11.5h3M8.5 11.5h6"/><circle cx="9.5" cy="4.5" r="2"/><circle cx="6.5" cy="11.5" r="2"/></svg><span class="n">Réglages</span></button>
      ${share && (l => html`<div class=${'here' + (l.length && ui.status !== 'error' ? ' some' : '')} title=${ui.status === 'error' ? '' : l.length ? 'Ont aussi ce planning ouvert : ' + listFr(l, 99) : 'Personne d’autre n’a ce planning ouvert'}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="5" r="2.5"/><path d="M1.5 13.5c0-2.6 2-4.3 4.5-4.3s4.5 1.700 4.500 4.300M10.500 2.700a2.500 2.500 0 0 1 0 4.600M12.200 9.700c1.500.600 2.300 1.900 2.300 3.800"/></svg><span><b>${ui.status === 'error' ? 'Présence inconnue' : !share.here ? 'Présence' : l.length ? 'Aussi ouvert par' : 'Ouvert par vous seul'}</b><span class="who1">${ui.status === 'error' ? 'Dossier injoignable' : !share.here ? 'Vérification…' : l.length ? listFr(l, 3) : 'Modifiable à plusieurs'}</span></span></div>`)(share.here ? hereNames(share) : [])}
      <button class="sync" onClick=${e => openMenu(e, 'file')}><span class=${'dot ' + ui.status}/><span><b>${st[0]}</b>${st[1]}${le && (ui.status === 'saved' || ui.status === 'saving') ? html`<br/>${le.me ? 'Vous' : le.user}, ${ago(le.at)}` : ''}</span></button></nav>
      <${Split} k="gauche" now=${() => document.querySelector('.side').offsetWidth} min=${140} max=${() => Math.min(460, innerWidth * .4)} label="Largeur de la liste des projets"/><main class="main">${ui.sim && html`<div class="simb" role="status"><b>Simulation</b><span class="grow">Vos changements ne sont visibles que de vous. En pointillés : le planning actuel.</span><button class="btn small" onClick=${() => { ui.dlg = 'cmp'; paint(); }}>Comparer</button><button class="btn small" onClick=${() => askEndSim(false)}>Abandonner</button><button class="btn small pri" onClick=${() => endSim(true)}>Appliquer</button></div>`}${empty ? html`<div class="empty"><h2>Votre planning est vide</h2><p>Créez un premier projet, listez ses activités, puis activez « Moyen » sur celles qui occupent le moyen partagé.</p><label>Nom du moyen partagé <span class="dlg"><${Field} value=${d.resource.name} set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/></span></label><div class="acts"><button class="btn pri" onClick=${addProject}>Créer un projet</button><button class="btn" onClick=${() => { const s = E.sample(); act(x => { x.resource = s.resource; x.projects = s.projects; }); ui.view = 'moyen'; ui.scrollTo = true; paint(); }}>Charger l’exemple</button><button class="btn" onClick=${restore}>Restaurer une sauvegarde…</button>${rep.undoStack.length > 0 && html`<button class="btn" onClick=${() => hist('undo')}>Annuler</button>`}</div></div>` : html`
        <div class="top"><${Title} d=${d} conf=${conf} cal=${cal}/>
          <div class="grp"><button disabled=${!rep.undoStack.length} title="Annuler (Ctrl+Z)" aria-label="Annuler" onClick=${() => hist('undo')}>↶</button><button disabled=${!rep.redoStack.length} title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onClick=${() => hist('redo')}>↷</button></div>
          <div class="grp" title="Échelle (Ctrl + molette)">${[['Jours', 34], ['Semaines', 14], ['Mois', 4]].map(([l, v]) => html`<button class=${Math.abs(ui.px - v) < .01 ? 'on' : ''} onClick=${() => zoomTo(v)}>${l}</button>`)}<button onClick=${fitAll}>Tout voir</button></div>
          <button class="btn" onClick=${() => goTo(E.today(), .2)}>Aujourd’hui</button>
          ${ui.view !== 'moyen' && html`<button class="btn" onClick=${() => { ui.full = !ui.full; ui.keep = { i: ui.r.i0 + scEl.scrollLeft / ui.px, cx: 0 }; paint(); }}>${ui.full ? 'Masquer les colonnes' : 'Afficher les colonnes'}</button>`}
          <button class="btn" onClick=${() => { ui.dlg = 'exp'; paint(); }}>Exporter</button></div>
        <div class="work"><div class="col"><${Gantt} conf=${conf}/>${ui.view === 'moyen' && html`<${Lower} conf=${conf}/>`}<div class="foot"><span><i class="k m"/>Occupe ${d.resource.name}</span><span><i class="k t"/>Ne l’occupe pas</span>${shown(d).some(critOn) && html`<span><i class="k cr"/>Chemin critique</span>`}${!ui.sel && html`<span>Glisser une barre la déplace, son bord droit change la durée${ui.view !== 'moyen' ? ', le rond crée un lien' : ''}. Maj + glisser entraîne la suite.${ui.view === 'moyen' && d.projects.some(p => laneMacros(p).length) ? ' Cliquer sur une macro-activité (▸) montre son détail.' : ''}${ui.view !== 'moyen' ? ' Ctrl ou Maj + clic sélectionne plusieurs lignes.' : ''}</span>`}</div></div>${ui.sel && !ui.press && html`<${Split} k="droite" inv now=${() => document.querySelector('.insp').offsetWidth} min=${220} max=${() => Math.min(720, innerWidth * .5)} label="Largeur du panneau"/>`}${ui.sel && !ui.press && (multi().length ? html`<${MultiPanel} ids=${multi()}/>` : html`<${Inspector} key=${ui.sel.id} conf=${conf}/>`)}</div>`}</main>
      ${ui.menu && html`<${Menu}/>`}${ui.crop && html`<${CropDialog}/>`}${ui.dlg === 'lib' ? html`<${LibDialog} close=${() => { ui.dlg = null; paint(); }}/>` : DLGS[ui.dlg] ? html`<${DLGS[ui.dlg]} key=${ui.dlg} close=${() => { ui.dlg = null; paint(); }}/>` : ui.dlg && html`<${Dialog} key=${ui.dlg}/>`}${ui.toast && html`<div class="toast" role="status">${ui.toast}</div>`}${ui.tip && html`<div class="tip" style=${{ left: Math.min(ui.tip.x + 14, innerWidth - 300), top: Math.min(ui.tip.y + 18, innerHeight - 90) }}><b>${ui.tip.b}</b>${ui.tip.l}${ui.tip.m && html`<br/>${ui.tip.m}`}${ui.tip.n && html`<br/>${ui.tip.n}`}</div>`}</div>`;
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
window.addEventListener('beforeunload', e => { if (share && share.dirty) { share.sync(); e.preventDefault(); } if (ui.sim && simChanges().length) e.preventDefault(); });
window.addEventListener('pagehide', () => { if (share) share.leave(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && share) share.sync(); });
setInterval(() => { if (share && !ui.preview) paint(); }, 60000);
window.__planwil = { ui, get rep() { return rep; }, get share() { return share; } };
render(html`<${App}/>`, document.getElementById('app')); boot();
})();
