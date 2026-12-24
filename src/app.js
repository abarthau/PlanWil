/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   PlanWil – interface (Preact + HTM, sans étape de compilation).
   Chargé en dernier, après Preact et HTM (vendor-htm-preact.js), texte.js, engine.js (window.Engine), store.js (window.Store), pptx.js, xlsx.js, le dictionnaire et ortho.js.

   Principes
   - Tout l'état de l'interface est dans l'objet ui ; paint() redessine toute l'application.
   - Le planning n'est modifié que par act(fn) : fn reçoit une copie, la modifie, et la réplique (rep) enregistre et partage la différence.
     rep.doc est le planning en cours ; D() renvoie l'aperçu à afficher s'il y en a un (simulation, comparaison).
   - Un nouveau champ d'activité ou de projet se déclare dans engine.js (normalize) ET dans store.js (flatten, PA/TA), sinon il est perdu.
   - Sécurité : jamais de HTML en texte ni d'évaluation de code (Trusted Types, voir la grille ANSSI du wiki) ; aucun envoi en ligne.

   Plan du fichier (sections « ---------- … ---------- »)
     apparences · état · photos · actions (activités, sélection, configurations, responsables, liens, projets)
     simulation · modèles et chemin critique · fichiers (exports CSV, agenda, sauvegardes) · dossier partagé
     dossiers de travail partagés · tailles réglables · petits composants
     dessin du planning (écran et export) · export (image, PDF, PowerPoint, Excel) · planning interactif (Gantt)
     panneau d'une activité · jalons · bas de la vue Moyen (conflits, indisponibilités, configurations) · mise à jour
     menus et réglages · éléments communs à plusieurs moyens · à faire · texte mis en forme · revue et reporting
     recherche (Ctrl + F) · coller une liste · premiers créneaux libres · tous les moyens · exports favoris · écrans (App) */
(function () {
'use strict';
// Correcteur du navigateur toujours coupé : certains l'envoient en ligne. Le réglage de la page ne suffit pas pour toutes les versions de Chromium, il est donc reposé sur chaque champ qui reçoit la main.
document.addEventListener('focusin', e => { const t = e.target; if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.spellcheck !== false) { t.spellcheck = false; t.setAttribute('writingsuggestions', 'false'); } }, true);
// Trusted Types : la page refuse de transformer un texte en HTML ou en code. Seule exception, cette règle, pour le texte collé dans un commentaire : il est lu dans un document inerte (rien ne s'y exécute), puis seul ce que PlanWil reconnaît est recréé, élément par élément.
const TT = window.trustedTypes ? trustedTypes.createPolicy('planwil-colle', { createHTML: s => s }) : { createHTML: s => s };
// Moteur (engine.js), partage (store.js) et Preact/HTM : html`…` décrit l'interface, render l'affiche.
const E = window.Engine, S = window.Store, { html, render, useState, useEffect, useLayoutEffect, useRef, Component } = window.htmPreact;
// Couleurs des projets et leurs noms. Le rouge n'y figure pas : il est réservé aux conflits.
const PAL = ['#1d5fc4', '#8a96a1', '#6bb0ec', '#7a55cc', '#e0930f', '#4a8428', '#8a5f3f', '#a83f8f'], NAMES = ['Bleu', 'Gris acier', 'Bleu clair', 'Violet', 'Ambre', 'Vert', 'Brun', 'Prune']   /* pas de rouge : il est réservé aux conflits */;
// Couleur du texte lisible sur chaque couleur de projet.
const TXT = ['#fff', '#15181b', '#15181b', '#fff', '#15181b', '#fff', '#fff', '#fff'];
// Couleur d'un projet, et couleur de texte qui va dessus.
const col = p => PAL[((p.color % 8) + 8) % 8], txt = p => TXT[((p.color % 8) + 8) % 8];
// Couleur éclaircie vers le fond de l'apparence (k = 1 : couleur pleine, 0 : fond).
const mix = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k + parseInt(K.paper.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
// Mélange de deux couleurs (k : part de la première).
const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
// Noms des mois (courts, longs) et des jours, pour l'affichage des dates.
const MS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], ML = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'], DL = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'], D1 = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
// Date lisible : « 12 janv. 2027 » ; o = 'l' ajoute le jour, o = 's' retire l'année.
const fmt = (d, o) => { const p = E.parts(d); return (o === 'l' ? DL[E.dow(d)] + ' ' : '') + (p.d === 1 ? '1er' : p.d) + ' ' + MS[p.m] + (o === 's' ? '' : ' ' + p.y); };
// Date au format JJ/MM/AAAA.
const num = d => { const p = E.parts(d); return String(p.d).padStart(2, '0') + '/' + String(p.m + 1).padStart(2, '0') + '/' + p.y; };
// Pluriel simple (« 3 activités ») ; wd : durée en jours ouvrés.
const pl = (n, w) => n + ' ' + w + (n > 1 ? 's' : ''), wd = n => n + (n > 1 ? ' jours ouvrés' : ' jour ouvré');
// Hauteur d'une ligne du planning (RH) et de l'échelle des dates (SC), en pixels.
const RH = 34, SC = 44;
// Largeur d'un texte à l'écran, mesurée une fois puis gardée en mémoire (placement des noms).
const meas = (() => { let c; const m = new Map(); return s => { let w = m.get(s); if (w == null) { c = c || Object.assign(document.createElement('canvas').getContext('2d'), {}); c.font = '12px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif'; m.set(s, w = c.measureText(s).width); } return w; }; })();

/* ---------- apparences ----------
   K : couleurs en cours. Le dessin du planning les lit directement ; la feuille de style les reçoit en variables. */
const BASE = { ink: '#15181b', soft: '#555d66', faint: '#8a939c', chrome: '#e9ecef', line: '#d5dade', hair: '#e9ecef', paper: '#ffffff', rail: '#15181b', railoff: '#23282d', railnow: '#ffffff', accent: '#1d5fc4', acbg: '#e4edfb', onacc: '#ffffff', bad: '#d3202e', badbg: '#fdecee', rowh: '#f6f8f9', proj: '#f1f3f5', sub: '#fafbfb', ctl: '#b3bbc2', mark: '#15181b', onbg: '#15181b', onfg: '#ffffff', tick: '#bac2c8', off: '#f1f3f5', side: '#e9ecef', sideink: '#15181b', sidesoft: '#555d66', sidehov: '#dde1e5', sideon: '#ffffff', sideacc: '#1d5fc4', crit: '#c2560a', lv: '#5b86b8', mil: '#0a7d70', tint: .2 };
// Apparences (skins) : couleurs de l'interface et du dessin.
const SKINS = {
  clair: { name: 'Clair', ...BASE },
  sombre: { name: 'Sombre', ...BASE, dark: true, ink: '#eceef0', soft: '#adb5bd', faint: '#808a94', chrome: '#2a2f34', line: '#3d444b', hair: '#2a2f34', paper: '#1b1f23', rail: '#08090a', railoff: '#181b1e', accent: '#7fb2ff', acbg: '#22364f', onacc: '#0a1c33', bad: '#ff6f7c', badbg: '#40212a', rowh: '#23282c', proj: '#272c31', sub: '#1f2327', ctl: '#6c757e', mark: '#dfe3e7', onbg: '#5b6772', tick: '#525a62', off: '#131619', side: '#131619', sideink: '#eceef0', sidesoft: '#adb5bd', sidehov: '#21262a', sideon: '#2e343a', sideacc: '#7fb2ff', crit: '#ffb454', lv: '#8fb4dd', mil: '#4fd1c1', tint: .42 },
  marine: { name: 'Marine', ...BASE, ink: '#10233c', soft: '#4d6079', faint: '#8595aa', chrome: '#e8eef6', line: '#d0dae7', hair: '#e6ecf4', rail: '#12304f', railoff: '#0d2641', accent: '#1d5fc4', acbg: '#e1ebfc', rowh: '#f4f7fc', proj: '#edf2f9', sub: '#f9fbfe', ctl: '#a9b8cc', mark: '#12304f', onbg: '#12304f', tick: '#b3c1d3', off: '#eff3f9', side: '#12304f', sideink: '#f2f6fb', sidesoft: '#b3c5da', sidehov: '#1d4269', sideon: '#2a5482', sideacc: '#9ecbff', crit: '#b5179e', lv: '#4a7fc0' },
  sable: { name: 'Sable', ...BASE, ink: '#33291c', soft: '#6f604b', faint: '#a09078', chrome: '#efe7d8', line: '#dfd3be', hair: '#efe8da', paper: '#fffdf8', rail: '#43372a', railoff: '#382d22', railnow: '#f0c987', accent: '#8a4b0f', acbg: '#f8ead3', rowh: '#faf5ea', proj: '#f6efe1', sub: '#fdf9f0', ctl: '#c5b59b', mark: '#43372a', onbg: '#43372a', tick: '#cbbb9f', off: '#f6f0e4', side: '#efe7d8', sideink: '#33291c', sidesoft: '#6f604b', sidehov: '#e4d9c4', sideon: '#fffdf8', sideacc: '#8a4b0f', crit: '#0f766e', lv: '#a87b36', mil: '#6a3fa0' },
  contraste: { name: 'Contraste élevé', ...BASE, ink: '#000000', soft: '#262626', faint: '#595959', chrome: '#ececec', line: '#767676', hair: '#b0b0b0', rail: '#000000', railoff: '#2b2b2b', railnow: '#ffe14a', accent: '#0033a8', acbg: '#fff1a6', bad: '#b00014', badbg: '#ffe3e6', rowh: '#f0f0f0', proj: '#e4e4e4', sub: '#ffffff', ctl: '#000000', mark: '#000000', onbg: '#000000', tick: '#000000', off: '#dedede', side: '#ffffff', sideink: '#000000', sidesoft: '#262626', sidehov: '#e0e0e0', sideon: '#fff1a6', sideacc: '#0033a8', crit: '#8a00c2', lv: '#33639c', mil: '#00695c', tint: .25 }
};
// Apparence en cours (K) ; darkOS suit le mode sombre de Windows pour l'apparence « Automatique ».
let K = SKINS.clair; const darkOS = window.matchMedia('(prefers-color-scheme: dark)');
// Apparence choisie, ou celle qui suit Windows.
const skinOf = id => SKINS[id] || (id === 'auto' && darkOS.matches ? SKINS.sombre : SKINS.clair);
/* Teinte d'une ligne selon son niveau (0 : le plus haut, sans teinte). Même règle dans toutes les apparences et dans les exports */
const LVK = [0, .08, .135, .19, .245], lvl = n => n > 0 ? mix(K.lv, LVK[Math.min(n, 4)]) : K.paper;
/* Crochet d'une macro-activité : de plus en plus clair en descendant */
const MACK = [.8, .66, .54, .44], macol = (p, n) => mix(col(p), MACK[Math.min(n, 3)]);
// Applique l'apparence : variables CSS de l'interface (--ink, --paper, --lv1…).
function applySkin() { K = skinOf(ui.prefs.skin); const s = document.documentElement.style; for (let n = 1; n < 5; n++) s.setProperty('--lv' + n, lvl(n)); s.setProperty('--proj2', mix(K.proj, .5)); for (const k in K) if (typeof K[k] === 'string' && k !== 'name') s.setProperty('--' + k, K[k]); s.colorScheme = K.dark ? 'dark' : 'light'; }
darkOS.addEventListener('change', () => { applySkin(); paint(); });

/* ---------- état ---------- */
let rep = new S.Replica('demo'), share = null, me = '';
// État de l'interface : écran, vue, sélection, zoom, replis, dialogues ouverts, préférences… Tout l'affichage en découle ; paint() redessine.
const ui = { screen: 'boot', view: 'moyen', sel: null, px: 14, folds: new Set(), foldConf: new Set(), confKeep: new Set(), multi: new Set(), pick: new Set(), det: new Set(), full: true, chain: { top: false, sub: true }, fresh: new Set(), fixS: null, menu: null, dlg: null, toast: null, tip: null, preview: null, drag: null, status: 'demo', r0: null, prefs: { skin: 'clair', hide: false, links: true, start: 'moyen', crit: [], critAll: false, size: {}, exp: null, mil: { in: true, out: true } }, sim: null };
// Le planning contient-il des réservations à confirmer ?
const hasProv = d => d.projects.some(p => p.tasks.some(t => t.prov && t.moyen && t.dur));
/* Pages à part, à la place du planning (ui.page) : « jal » les jalons, « todo » ce qui est à faire, « rev » la revue et son reporting. Choisir une vue les ferme. */
{ let v = ui.view, pg = ''; Object.defineProperties(ui, { view: { get: () => v, set: x => { v = x; pg = ''; }, enumerable: true }, page: { get: () => pg, set: x => { pg = x; } }, jal: { get: () => pg === 'jal', set: x => { pg = x ? 'jal' : ''; } } }); }
/* Jalons affichés dans les vues : d'entrée, de sortie, ou aucun */
const milOn = t => t.dur > 0 || !!ui.prefs.mil[E.milKind(t)], MIL = { in: 'Jalon d’entrée', out: 'Jalon de sortie' };
// Rend visible le type de jalon d'une activité s'il était masqué dans les préférences.
const showMil = t => { if (t && !milOn(t)) { ui.prefs = { ...ui.prefs, mil: { ...ui.prefs.mil, [E.milKind(t)]: true } }; S.idb.set('prefs', ui.prefs); } };
// Ouvre la page des jalons.
const openJal = () => { ui.sel = null; ui.multi.clear(); ui.jal = true; paint(); };
/* Préférences d'affichage : propres à ce poste, jamais partagées */
const setPref = (k, v) => { const left = k === 'hide' && scEl && ui.r ? ui.r.at(scEl.scrollLeft) : null; ui.prefs = { ...ui.prefs, [k]: v }; S.idb.set('prefs', ui.prefs); if (k === 'skin') applySkin(); if (left != null) { ui.r0 = null; ui.keep = { day: left, cx: 0 }; } paint(); };
// Composant racine ; paint() redessine toute l'interface.
let root; const paint = () => root && root.setState({});
// Planning affiché : l'aperçu en cours (simulation, comparaison) ou le planning réel.
const D = () => ui.preview || rep.doc;
// Projet d'après son identifiant.
const getP = (d, id) => d.projects.find(p => p.id === id);
// Activité d'après son identifiant, avec son projet : { p, t }.
const find = (d, id) => { for (const p of d.projects) for (const t of p.tasks) if (t.id === id) return { p, t }; return null; };
// Message bref en bas de l'écran, effacé après 4 secondes.
let tt; const toast = m => { ui.toast = m; clearTimeout(tt); tt = setTimeout(() => { ui.toast = null; paint(); }, 4200); paint(); };
/* En simulation, rep est une copie : rien ne part vers le dossier partagé. */
const live = () => share && !ui.sim;
/* Comme act, mais si un jalon bouge et repousse d'autres activités, demande d'abord quoi faire. after : suite, une fois la réponse donnée */
function actAsk(fn, after) {
  const A = rep.preview(fn), B = A && rep.preview(fn, true), list = [], mils = [];
  if (A) { const b = new Map(E.all(B).tasks.map(t => [t.id, t.start])), o = new Map(E.all(rep.doc).tasks.map(t => [t.id, t.start])); for (const p of A.projects) for (const t of p.tasks) { if (b.get(t.id) !== t.start && !isMacro(p, t)) list.push({ p, t, from: b.get(t.id) }); if (!t.dur && o.get(t.id) !== t.start && b.get(t.id) === t.start) mils.push({ p, t, from: o.get(t.id) }); } }
  if (!list.length) { act(fn); if (after) after(); return; } list.sort((x, y) => x.from < y.from ? -1 : 1); ui.imp = { fn, after, list, mils }; ui.dlg = 'imp'; paint();
}
// Applique une modification au planning (fn reçoit une copie à modifier), la partage, puis redessine. C'est le seul chemin pour modifier le planning.
function act(fn, tag, hold) { const ok = rep.commit(fn, tag, hold); if (ok && live()) share.touched(); cleanSel(); paint(); return ok; }
/* Projets et macros repliés : la vue des conflits a ses propres replis, non enregistrés */
Object.defineProperty(ui, 'collapsed', { get: () => ui.view === 'conf' ? ui.foldConf : ui.folds, set: v => { ui[ui.view === 'conf' ? 'foldConf' : 'folds'] = v; } });
// Après une modification : retire de la sélection et des projets cochés ce qui n'existe plus.
function cleanSel() { if (ui.sel && !find(rep.doc, ui.sel.id)) ui.sel = null; if (ui.view === 'some') { for (const id of ui.pick) if (!getP(rep.doc, id)) ui.pick.delete(id); if (!ui.pick.size) ui.view = 'all'; } else if (ui.view !== 'moyen' && ui.view !== 'all' && ui.view !== 'conf' && !getP(rep.doc, ui.view)) ui.view = 'all'; }
/* Projets affichés : un seul, plusieurs cochés (« some »), ou tous */
const isList = () => ui.view === 'all' || ui.view === 'conf' || ui.view === 'some' || rep.doc.projects.some(p => p.parent && p.parent === ui.view);      // un projet avec ses sous-projets s'affiche comme une liste
// Projets affichés selon la vue : ceux des conflits, ceux cochés, un projet et ses sous-projets, ou tous.
const shown = d => ui.view === 'conf' ? (x => d.projects.filter(p => x.has(p.id)))(confSet().ps) : ui.view === 'some' ? d.projects.filter(p => ui.pick.has(p.id)) : getP(d, ui.view) ? E.fam(d, getP(d, ui.view)) : d.projects;
/* Vue des conflits : activités en conflit (hot), et leur contexte : macro-activités, activités liées, projets (all, ps).
   Une activité réglée reste affichée (confKeep) jusqu'à ce qu'on la retire, pour ne pas perdre le fil. */
let confDoc = null, confVal = null;
// Contenu de la vue des conflits (gardé en mémoire tant que le planning ne change pas).
function confSet() {
  const d = rep.doc; if (confDoc === d && confVal.keep === ui.confKeep && confVal.n === ui.confKeep.size) return confVal; const cal = E.calendar(d.settings), bad = new Set(E.conflicts(cal, d).flatMap(c => c.b ? [c.a.t.id, c.b.t.id] : [c.a.t.id])); bad.forEach(id => ui.confKeep.add(id));
  const own = new Map(d.projects.flatMap(p => p.tasks.map(t => [t.id, { p, t }]))), hot = new Set([...ui.confKeep].filter(id => own.has(id))), all = new Set(), ps = new Set(), out = new Map(); for (const { t } of own.values()) for (const l of t.preds) { if (!out.has(l.id)) out.set(l.id, []); out.get(l.id).push(t.id); }
  const put = id => { const x = own.get(id); if (!x) return; all.add(id); ps.add(x.p.id); if (x.p.parent) ps.add(x.p.parent); ixOf(x.p).ups(x.t).forEach(u => all.add(u.id)); };
  for (const id of hot) { const x = own.get(id); put(id); for (const u of [x.t, ...ixOf(x.p).ups(x.t)]) { u.preds.forEach(l => put(l.id)); (out.get(u.id) || []).forEach(put); } }
  confDoc = d; return confVal = { bad, hot, all, ps, keep: ui.confKeep, n: ui.confKeep.size, done: [...hot].filter(id => !bad.has(id)).length };
}
// Ouvre la vue des conflits, sur le premier conflit à venir.
function openConf() {
  const d = rep.doc, cal = E.calendar(d.settings), l = E.conflicts(cal, d), c = l.find(x => x.end >= E.today()) || l[0]; ui.confKeep = new Set(); ui.foldConf = new Set(); ui.view = 'conf'; ui.page = ''; ui.sel = null; ui.addTo = null; if (c) ui.scrollDay = Math.min(E.S(c.a.t), c.b ? E.S(c.b.t) : Infinity); paint();
}
// Sous-projet affiché sous son projet ?
const isSub = (d, p) => !!p.parent && shown(d).some(q => q.id === p.parent);      // sous-projet affiché sous son projet
// Coche ou décoche un projet (avec ses sous-projets) dans la liste des projets affichés.
function togglePick(id) {
  const d = rep.doc, ids = p => E.fam(d, p).map(q => q.id), s = new Set(ui.view === 'some' ? ui.pick : getP(d, ui.view) ? ids(getP(d, ui.view)) : []), on = s.has(id); ids(getP(d, id)).forEach(x => on ? s.delete(x) : s.add(x));
  ui.pick = s; ui.view = s.size ? 'some' : 'all'; if (ui.sel) { const f = find(rep.doc, ui.sel.id); if (!f || !shown(rep.doc).includes(f.p)) ui.sel = null; } paint();
}
// Annuler ou rétablir (k : 'undo' ou 'redo'), avec un message si un collègue a modifié l'élément entre-temps.
function hist(k) { ui.fixS = ui.tick = null; const r = rep[k](); if (r && live()) share.touched(); if (r === 'other') toast('Un collègue a modifié cet élément depuis : sa version est conservée.'); cleanSel(); paint(); }
// Modifie une activité d'après son identifiant ; onTaskAsk demande d'abord quoi faire si un jalon repousse d'autres activités.
const onTask = (id, f, tag) => act(d => { const x = find(d, id); if (!x) return false; return f(x.t, x.p, d); }, tag), onTaskAsk = (id, f, after) => actAsk(d => { const x = find(d, id); if (!x) return false; return f(x.t, x.p, d); }, after);
// Sélectionne une activité (link : lien choisi), ou rien.
const select = (id, link) => { if (ui.fixS !== id) ui.fixS = null; ui.sel = id ? { id, link } : null; ui.multi.clear(); paint(); };
/* Sélection multiple : les activités choisies, dans l'ordre du planning (vide s'il n'y en a pas plusieurs) */
function multi() { if (!ui.sel || ui.view === 'moyen' || ui.multi.size < 2 || !ui.multi.has(ui.sel.id)) return []; const l = D().projects.flatMap(p => p.tasks).filter(t => ui.multi.has(t.id)).map(t => t.id); return l.length > 1 ? l : []; }
// Ajoute une activité à la sélection multiple (Ctrl), ou toute une plage (Maj).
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
// Objet qui porte la photo : le moyen ou un projet.
const photoOf = (d, t) => t === 'moyen' ? d.resource : getP(d, t);
// Change la photo du moyen ou d'un projet.
const setPhoto = (t, v) => act(d => { const o = photoOf(d, t); if (!o) return false; o.photo = v; });
// Choisit une photo sur le PC, puis ouvre le recadrage.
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
// Couleur foncée ? (luminance perçue)
const isDark = hex => parseInt(hex.slice(1, 3), 16) * .3 + parseInt(hex.slice(3, 5), 16) * .59 + parseInt(hex.slice(5, 7), 16) * .11 < 110;
/* En-tête : sur fond sombre, le logo reçoit un fond blanc pour rester lisible */
const Brand = ({ d }) => { const { logo, brand } = d.resource; const p = { title: 'Revenir à l’accueil', 'aria-label': 'Revenir à l’accueil', onClick: goHome }; return logo ? html`<button ...${p} class=${'brand own' + (brand ? '' : ' solo')}><img src=${logo} alt="Logo" class=${isDark(K.side) ? 'plate' : ''}/>${brand && html`<span>PlanWil</span>`}</button>` : html`<button ...${p} class="brand"><${Logo} dark=${isDark(K.side)}/></button>`; };
// Dialogue de recadrage d'une photo : glisser pour déplacer, molette pour zoomer, enregistrée en 160 × 160.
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
// L'activité est-elle une macro-activité (a-t-elle des sous-activités) ?
const isMacro = (p, t) => p.tasks.some(x => x.parent === t.id);
const ixMemo = new WeakMap(), ixOf = p => { let x = ixMemo.get(p); if (!x) ixMemo.set(p, x = E.index(p)); return x; };      // pour le dessin : les projets affichés ne sont jamais modifiés sur place
// Message : l'activité ne peut pas aller plus tôt, à cause d'un lien.
const held = (y, by, txt) => toast(`« ${y.t.name || 'Activité'} » est retenue par ${by ? `son lien avec ${nameIn(rep.doc, by.id, y.p)}` : 'un lien'} : ${txt}`);
// Message si la date saisie n'est pas valide.
const badDay = day => { if (day != null) return false; toast('Cette date n’est pas valide.'); return true; };
// Change le début d'une activité ; une macro déplace tout son contenu ; un lien peut l'empêcher d'aller plus tôt.
function setStart(id, day) {
  if (badDay(day)) return;
  ui.reveal = id; const x = find(rep.doc, id); if (!x) return; ui.fresh.delete(id); const cal = E.calendar(rep.doc.settings), want = cal.next(day);
  const after = () => { const y = find(rep.doc, id); if (E.S(y.t) > want) held(y, E.earliest(cal, E.all(rep.doc), y.t).by, `au plus tôt le ${fmt(E.S(y.t))}.`); else paint(); };
  if (isMacro(x.p, x.t)) actAsk(d => nudge(d, id, E.shift(cal, E.S(x.t), want)), after); else onTaskAsk(id, t => { t.start = E.toISO(day); }, after);
}
/* Début saisi à la main : si la fin est saisie juste après, c'est la durée qui change (voir setEnd) */
const editStart = (id, day) => { setStart(id, day); const x = find(rep.doc, id); ui.fixS = x && !isMacro(x.p, x.t) ? id : null; };
/* Cale l'activité sur une date de fin : la durée ne change pas, c'est le début qui bouge. Sauf si le début vient d'être saisi : il reste, et la durée s'ajuste. */
function setEnd(id, day) {
  if (badDay(day)) return;
  const x = find(rep.doc, id); if (!x) return; const cal = E.calendar(rep.doc.settings), want = cal.prev(day), ns = E.startForEnd(cal, day, x.t.dur), n = x.t.name || 'Activité'; ui.fresh.delete(id);
  if (ui.fixS === id) {
    const s0 = E.S(x.t); if (want < s0) return toast(`La fin ne peut pas être avant le début, le ${fmt(s0)}. Rien n’a changé.`);
    const dur = Math.max(1, cal.count(s0, want)); return onTaskAsk(id, t => { t.dur = dur; }, () => toast(`« ${n} » : ${wd(dur)}, du ${fmt(s0, 's')} au ${fmt(want)}.${want !== day ? ` Le ${fmt(day, 'l')} n’est pas travaillé.` : ''}`));
  }
  ui.reveal = id; const after = () => {
    const y = find(rep.doc, id), end = E.E(cal, y.t);
    if (end > want) held(y, E.earliest(cal, E.all(rep.doc), y.t).by, `elle ne peut pas finir avant le ${fmt(end)}.`);
    else if (want !== day) toast(`Le ${fmt(day, 'l')} n’est pas travaillé : « ${n} » finit le ${fmt(want, 'l')}.`);
    else paint();
  };
  if (isMacro(x.p, x.t)) actAsk(d => nudge(d, id, E.shift(cal, E.E(cal, x.t), want)), after); else onTaskAsk(id, t => { t.start = E.toISO(ns); }, after);
}
// Change la durée d'une activité.
const setDur = (id, v) => { ui.fixS = null; onTaskAsk(id, t => { t.dur = v; }, () => { const x = find(rep.doc, id); if (x) showMil(x.t); paint(); }); };
/* « Liée à la précédente » : décochée au plus haut niveau, cochée pour les sous-activités, jusqu'à ce qu'on la change */
const chainOf = parent => ui.chain[parent ? 'sub' : 'top'], setChain = (parent, v) => { ui.chain[parent ? 'sub' : 'top'] = v; };
// Dernière activité affichée d'un projet.
const lastRow = pid => { const l = rowsOf(D()).filter(q => q.t && !q.lane && q.p.id === pid); return l.length ? l[l.length - 1].t : null; };
/* Cocher la case, sans nom en cours de saisie, lie l'activité choisie (ou la dernière) à celle du dessus. La décocher aussitôt retire ce lien. */
function tickChain(pid, parent, v, typing) {
  setChain(parent, v); const k = ui.tick; ui.tick = null; if (typing) return paint();
  if (!v) { const x = k && find(rep.doc, k.id); if (x && x.t.preds.some(l => l.id === k.from)) { onTask(k.id, t => { t.preds = t.preds.filter(l => l.id !== k.from); if (k.start) t.start = k.start; }); } return paint(); }
  const f = ui.sel && find(rep.doc, ui.sel.id), t = f && f.p.id === pid ? f.t : lastRow(pid), p = getP(rep.doc, pid); if (!t) return paint(); const u = above(p, t), n = `« ${t.name || 'Activité'} »`;
  if (!u) return toast(`${n} est la première de son niveau : il n’y a rien au-dessus à lier.`); if (t.preds.some(l => l.id === u.id)) return paint();
  if (E.wouldLoop(E.all(rep.doc), u.id, t.id)) return toast('Lien impossible : il formerait une boucle.');
  // l'activité garde ses dates et le délai du lien s'adapte, sauf si elle vient d'être créée et que ses dates n'ont pas été choisies : elle se place alors juste après
  const cal = E.calendar(rep.doc.settings), mac = isMacro(p, t), first = E.linkMin(cal, u, t, { type: 'FS', lag: 0 }), s0 = E.S(t), keep = mac || !ui.fresh.has(t.id), lag = keep && s0 < first ? E.shift(cal, first, s0) : 0;
  onTask(t.id, x => { x.preds.push({ id: u.id, type: 'FS', lag }); if (!keep) x.start = E.toISO(first); }); ui.tick = { id: t.id, from: u.id, start: mac ? null : t.start };
  if (!ui.prefs.links) setPref('links', true); ui.reveal = t.id; toast(`${n} vient après « ${u.name || 'Activité'} ».${lag ? ` Ses dates ne changent pas : délai de ${lag} ${lag < -1 ? 'jours' : 'jour'}.` : ''}`);
}
// Ajoute une activité à un projet, à la suite (ou dans une macro), éventuellement d'après un modèle de la base.
function addTask(pid, name, model, parent, after) {
  const id = E.uid(); act(d => {
    const p = getP(d, pid), cal = E.calendar(d.settings), m = parent && p.tasks.find(t => t.id === parent), sib = p.tasks.filter(t => m ? t.parent === parent : !t.parent), a = after && p.tasks.find(t => t.id === after), last = a || sib[sib.length - 1];
    const n = { id, name, start: E.toISO(last ? cal.next(E.E(cal, last) + 1) : cal.next(E.today())), dur: model ? model.dur : 5, moyen: !!model && model.moyen, done: 0, notes: model ? model.notes : '', parent: m ? parent : '', preds: last && chainOf(m ? parent : '') ? [{ id: last.id, type: 'FS', lag: 0 }] : [] };
    if (m && !last) { n.start = m.start; if (!model) Object.assign(n, { dur: m.dur || 5, moyen: m.moyen, done: m.done }); }   // la première sous-activité reprend ce que l'activité réservait
    if (a) insertAfter(p, a, [n], chainOf(m ? parent : '')); else p.tasks.push(n);
  }); if (after && ui.addAfter === after) ui.addAfter = id; showMil(find(rep.doc, id).t); ui.fresh.add(id); ui.fixS = ui.tick = null; ui.sel = { id }; ui.reveal = id; paint();
}
// Insère des activités (l : la première, puis son contenu) juste sous a et ce qu'elle contient. Si une activité attendait a (ou si chain), la nouvelle suit a et l'activité qui attendait a l'attend désormais.
function insertAfter(p, a, l, chain) {
  const inn = new Set([a.id, ...E.desc(p, a.id).map(q => q.id)]); let i = p.tasks.indexOf(a); while (i + 1 < p.tasks.length && inn.has(p.tasks[i + 1].id)) i++;
  if (chain || p.tasks.some(q => q.parent === a.parent && q.preds.some(k => k.id === a.id && k.type === 'FS'))) { p.tasks.forEach(q => { if (q.parent === a.parent && q !== a) q.preds.forEach(k => { if (k.id === a.id && k.type === 'FS') k.id = l[0].id; }); }); if (!l[0].preds.some(k => k.id === a.id)) l[0].preds.push({ id: a.id, type: 'FS', lag: 0 }); }
  p.tasks.splice(i + 1, 0, ...l);
}
// Ouvre la ligne d'insertion d'une activité juste sous une autre, au même niveau. Depuis la vue des conflits, on passe au projet, où la nouvelle activité sera visible.
const openIns = id => { const f = find(rep.doc, id); if (!f) return; if (ui.view === 'conf' || ui.view === 'moyen') ui.view = f.p.id; ui.addTo = null; ui.addAfter = id; ui.sel = null; paint(); };
// Supprime une activité ; keep garde ses sous-activités (elles remontent d'un niveau).
function delTask(id, keep) {
  const x = find(rep.doc, id); if (!x) return; const k = E.desc(x.p, id).length, n = x.t.name || 'Activité';
  onTask(id, (t, p) => { const out = new Set([id]); if (keep) E.kids(p, id).forEach(c => { c.parent = t.parent; }); else E.desc(p, id).forEach(c => out.add(c.id)); p.tasks = p.tasks.filter(q => !out.has(q.id)); p.tasks.forEach(q => { q.preds = q.preds.filter(l => !out.has(l.id)); }); });
  toast(keep ? `« ${n} » retirée, ses sous-activités sont conservées. Ctrl+Z pour annuler.` : `« ${n} »${k ? ` et ${k > 1 ? `ses ${k} sous-activités` : 'sa sous-activité'}` : ''} supprimée${k ? 's' : ''}. Ctrl+Z pour annuler.`);
}
// Choisit le texte au singulier ou au pluriel selon la longueur de la liste.
const nth = (l, one, many) => l.length > 1 ? many : one;
// Messages de refus : trop de niveaux, boucle de liens.
const TOP = `Impossible : il y a ${E.MAXL} niveaux au maximum.`, LOOP = 'Impossible : les liens formeraient une boucle. Retirez d’abord le lien qui passe par une autre activité.';
/* Place disponible : une activité et tout ce qu'elle contient tiennent-ils dans cette macro ? */
const fits = (p, id, par) => (par ? E.level(p, p.tasks.find(t => t.id === par)) : 0) + E.height(p, id) <= E.MAXL;
/* Les plus hautes activités d'une sélection : ce qu'elles contiennent suit */
const topOf = ids => { const s = new Set(ids); return ids.map(id => find(rep.doc, id)).filter(x => x && !E.ups(x.p, x.t).some(u => s.has(u.id))); };
/* Retire de la liste une activité et ce qu'elle contient ; after : identifiant dont le bloc doit la précéder */
function placeAfter(p, blocks, after) { const mv = blocks.flatMap(t => [t, ...E.desc(p, t.id)]); p.tasks = p.tasks.filter(t => !mv.includes(t)); const end = [after, ...E.desc(p, after).map(t => t.id)]; let j = -1; p.tasks.forEach((t, i) => { if (end.includes(t.id)) j = i; }); mv.forEach(t => { delete t.ord; }); p.tasks.splice(j + 1, 0, ...mv); }
/* Change la macro-activité de plusieurs activités d'un coup. to : identifiant -> macro, ou '' pour le plus haut niveau */
function reparent(to) {
  const ids = [...to.keys()], fresh = [], keep = ui.multi.size > 1; let loop = false;
  for (const [id, m] of to) if (!fits(find(rep.doc, id).p, id, m)) return toast(TOP);
  for (const m of new Set(to.values())) { const x = m && find(rep.doc, m); if (x && !isMacro(x.p, x.t)) fresh.push(x.t); }
  const ok = act(d => {
    const outs = new Map();
    for (const [id, par] of to) { const { p, t } = find(d, id), u = E.ups(p, t), i = par ? u.findIndex(x => x.id === par) : u.length; if (i > 0) { const a = u[i - 1].id; if (!outs.has(a)) outs.set(a, { p, l: [], par }); outs.get(a).l.push(t); } else t.parent = par; }
    for (const [a, { p, l, par }] of outs) { const b = p.tasks.filter(t => l.includes(t)); placeAfter(p, b, a); b.forEach(t => { t.parent = par; }); }       // sorties : juste après le groupe, dans le même ordre
    E.cleanLinks(d); if (E.hasLoop(E.all(d))) { loop = true; return false; }
  });
  if (loop) return toast(LOOP);
  to.forEach(m => ui.collapsed.delete(m)); if (!keep) ui.reveal = ids[0];
  if (ok && fresh.length) { const res = fresh.filter(t => t.moyen); toast(`${fresh.map(t => `« ${t.name || 'Activité'} »`).join(', ')} ${nth(fresh, 'devient une macro-activité : ses dates suivent', 'deviennent des macro-activités : leurs dates suivent')} les sous-activités${res.length ? `, qui doivent maintenant réserver ${rep.doc.resource.name} elles-mêmes` : ''}.`); }
  paint(); return ok;
}
/* Range une activité dans une macro (ou l'en sort si parent est vide) */
function setParent(id, parent) { const x = find(rep.doc, id); if (x && x.t.parent !== (parent || '')) reparent(new Map([[id, parent || '']])); }
/* Activité du même niveau, juste au-dessus */
const above = (p, t, skip) => { for (let i = p.tasks.indexOf(t) - 1; i >= 0; i--) if (p.tasks[i].parent === t.parent && !(skip && skip.has(p.tasks[i].id))) return p.tasks[i]; return null; };
// Range les activités choisies dans l'activité du dessus (un niveau plus bas).
function indent(ids) {
  ids = [].concat(ids); const skip = new Set(), to = new Map();
  for (const x of topOf(ids)) { const u = above(x.p, x.t, skip); if (u) { to.set(x.t.id, u.id); skip.add(x.t.id); } else if (!isMacro(x.p, x.t)) skip.add(x.t.id); }
  if (!to.size) return toast(ids.length > 1 ? 'Il n’y a pas d’activité au-dessus pour les recevoir. Utilisez « Regrouper » pour créer une macro-activité.' : 'Il faut une activité du même niveau au-dessus pour y ranger celle-ci.'); reparent(to);
}
/* Remonte d'un niveau */
function outdent(ids) { ids = [].concat(ids); const to = new Map(topOf(ids).filter(x => x.t.parent).map(x => [x.t.id, x.p.tasks.find(t => t.id === x.t.parent).parent])); if (to.size) reparent(to); else if (ids.length > 1) toast('Aucune de ces activités n’est dans une macro-activité.'); }
/* Crée une macro-activité autour de la sélection */
function groupSel(ids) {
  const xs = topOf(ids), p0 = xs[0].p, nid = E.uid(); let loop = false; if (xs.some(x => x.p !== p0)) return toast('Choisissez des activités d’un même projet.');
  const paths = xs.map(x => E.ups(p0, x.t).map(u => u.id)), par = paths[0].find(id => paths.every(l => l.includes(id))) || ''; if ((par ? E.level(p0, find(rep.doc, par).t) : 0) + 1 + Math.max(...xs.map(x => E.height(p0, x.t.id))) > E.MAXL) return toast(TOP);
  act(d => { const p = getP(d, p0.id), f = p.tasks.find(t => t.id === xs[0].t.id), top = [f, ...E.ups(p, f)].find(t => t.parent === par), i = p.tasks.indexOf(top), set = new Set(xs.map(x => x.t.id));
    p.tasks.splice(i, 0, { id: nid, name: 'Nouvelle macro-activité', start: f.start, dur: 1, moyen: false, done: 0, notes: '', parent: par, preds: [] }); p.tasks.forEach(t => { if (set.has(t.id)) t.parent = nid; }); E.cleanLinks(d); if (E.hasLoop(E.all(d))) { loop = true; return false; } });
  if (loop) return toast(LOOP); ui.focusName = nid; goSel(nid);
}
/* Identifiants donnés, et tout ce que contiennent les macros parmi eux */
const within = (p, s) => { const out = new Set(); for (const t of p.tasks) if (s.has(t.id) || out.has(t.parent)) out.add(t.id); return out; };
/* Déplace des activités, avec ce qu'elles contiennent, à la fin d'un autre projet. Leurs liens sont gardés. */
function moveToProject(ids, pid) {
  const xs = topOf(ids).filter(x => x.p.id !== pid); if (!xs.length) return; const to = getP(rep.doc, pid); let n = 0;
  act(d => { const q = getP(d, pid); for (const x of xs) { const p = getP(d, x.p.id), w = within(p, new Set([x.t.id])), l = p.tasks.filter(t => w.has(t.id)); n += l.length; p.tasks = p.tasks.filter(t => !w.has(t.id)); l.forEach(t => { delete t.ord; if (t.id === x.t.id) t.parent = ''; }); q.tasks.push(...l); } });
  if (ui.view !== 'moyen' && !shown(rep.doc).some(p => p.id === pid)) { ui.sel = null; ui.multi.clear(); } else ui.reveal = xs[0].t.id;
  toast(`${n > 1 ? `${n} activités déplacées` : `« ${xs[0].t.name || 'Activité'} » déplacée`} vers « ${to.name} ». Ctrl+Z pour annuler.`);
}
// Menu « Déplacer vers un projet » pour la sélection.
const MoveTo = ({ ids }) => { const d = rep.doc, src = new Set(ids.map(id => find(d, id)).filter(Boolean).map(x => x.p.id)), l = d.projects.filter(p => src.size > 1 || !src.has(p.id)); return l.length > 0 && html`<label>Changer de projet<select value="" aria-label="Changer de projet" onChange=${e => { const v = e.target.value; e.target.value = ''; if (v) moveToProject(ids, v); }}><option value="">Choisir un projet…</option>${l.map(p => html`<option key=${p.id} value=${p.id}>${(p.parent ? '\u00a0\u00a0\u00a0' : '') + p.name}</option>`)}</select></label>`; };
// Décale de n jours ouvrés les activités choisies et ce qu'elles contiennent.
function nudgeMany(d, ids, n) { ids.forEach(id => ui.fresh.delete(id)); const s = new Set(ids), cal = E.calendar(d.settings); d.projects.forEach(p => { const w = within(p, s); p.tasks.forEach(t => { if (w.has(t.id) && !isMacro(p, t)) t.start = E.toISO(cal.add(E.S(t), n)); }); }); }
// Supprime les activités choisies et ce qu'elles contiennent.
function delMany(ids) { const s = new Set(ids); let n = 0; act(d => d.projects.forEach(p => { const out = within(p, s); n += out.size; p.tasks = p.tasks.filter(t => !out.has(t.id)); p.tasks.forEach(t => { t.preds = t.preds.filter(l => !out.has(l.id)); }); })); select(null); toast(`${pl(n, 'activité')} supprimées. Ctrl+Z pour annuler.`); }
// Coche ou décoche « Occupe le moyen » sur les activités choisies.
const moyenMany = (ids, v) => { const s = new Set(ids); act(d => d.projects.forEach(p => { const w = within(p, s); p.tasks.forEach(t => { if (w.has(t.id) && t.dur && !isMacro(p, t)) t.moyen = v; }); })); };
/* Réservation à confirmer : en pointillés, sans conflit ferme */
const setProv = (ids, v) => { const s = new Set(ids); act(d => d.projects.forEach(p => { const w = within(p, s); p.tasks.forEach(t => { if (w.has(t.id) && t.dur && t.moyen && !isMacro(p, t)) { if (v) t.prov = true; else delete t.prov; } }); })); };
// La sélection multiple si l'activité en fait partie, sinon l'activité seule.
const orMulti = id => { const m = multi(); return m.includes(id) ? m : id; };
// Change la configuration demandée par une activité (ou par toutes les activités d'une macro).
const setConf = (id, v) => onTask(id, (t, p) => { const k = E.leaves(p, id); (k.length ? k.filter(c => c.dur && c.moyen && !c.cfrom) : [t]).forEach(c => { if (v) c.conf = v; else delete c.conf; }); });
// Donne une configuration à tout un projet (vide : au choix par activité).
const setProjConf = (pid, v) => { const n = (getP(rep.doc, pid) || { tasks: [] }).tasks.filter(t => t.moyen && t.dur && !t.cfrom && t.conf !== v).length; if (act(d => { const p = getP(d, pid); if (v) p.conf = v; else delete p.conf; }) && v) toast(`Toutes les activités de ce projet qui occupent ${rep.doc.resource.name} sont en configuration ${confN(v)}${n ? ` (${pl(n, 'activité')} modifiée${n > 1 ? 's' : ''})` : ''}. Les nouvelles le seront aussi.`); };
// Nom d'une configuration ; hasConfs : le moyen a-t-il des configurations ?
const confN = id => E.confName(rep.doc, id), hasConfs = () => (rep.doc.resource.confs || []).length > 0;
/* Texte d'un conflit de changement de configuration */
const chgTxt = c => c.kind === 'overlap' ? `${confN(c.from)} et ${confN(c.to)} le même jour : une seule configuration à la fois` : c.kind === 'wrong' ? `La tâche de changement part de ${confN(c.b.t.cfrom)}, mais ${rep.doc.resource.name} est alors en ${confN(c.from)}` : `Passage de ${confN(c.from)} à ${confN(c.to)} sans tâche de changement (${pl(c.need, 'jour')} prévu${c.need > 1 ? 's' : ''})`;
// Change le passage d'une tâche de changement (de from à to). Le nom et la durée suivent le tableau, s'ils n'avaient pas été modifiés à la main.
function setChg(id, from, to) {
  if (!from || !to || from === to) return toast('Choisissez deux configurations différentes.');
  onTask(id, t => { const d = rep.doc, auto = (a, b) => `Passage ${confN(a)} → ${confN(b)}`, od = E.chgDays(d, t.cfrom, t.conf), nd = E.chgDays(d, from, to);
    if (!t.name.trim() || t.name === auto(t.cfrom, t.conf)) t.name = auto(from, to); if (nd > 0 && (!t.dur || t.dur === od)) t.dur = nd; t.cfrom = from; t.conf = to; });
}
// Pastille de couleur et nom d'une configuration.
const ConfTag = ({ id }) => html`<span class="ctag"><span class="chip" style=${{ background: confCol(id) }}/>${confN(id)}</span>`;
// Bouton qui règle un passage de configuration : ajouter la tâche de changement, ou corriger celle qui part de la mauvaise configuration.
const ChgFix = ({ c, inl }) => c.kind === 'missing' ? html`<button class=${inl ? 'linkb inl' : 'btn small'} onClick=${() => addChg(c)}>Ajouter la tâche de changement</button>` : c.kind === 'wrong' ? html`<button class=${inl ? 'linkb inl' : 'btn small'} onClick=${() => setChg(c.b.t.id, c.from, c.b.t.conf)}>Partir de ${confN(c.from)}</button>` : null;
/* Ajoute la tâche de changement qui manque, juste après la configuration précédente, dans le projet de l'activité qui suit. Le lien qui les unit repousse l'activité s'il le faut */
function addChg(c) { let id; act(d => { const f = find(d, c.b.t.id); if (!f) return false; const cal = E.calendar(d.settings), x = E.chgTask(d, c.from, c.to, cal.next(c.a.end + 1), { parent: f.t.parent || '' }); id = x.id; f.p.tasks.splice(f.p.tasks.indexOf(f.t), 0, x); f.t.preds.push({ id: x.id, type: 'FS', lag: 0 }); }); if (id) { ui.sel = { id }; ui.reveal = id; paint(); toast('Tâche de changement ajoutée. L’activité suivante a été repoussée s’il le fallait : vérifiez qu’aucun autre conflit n’apparaît.'); } }
// Couleurs des configurations, dans l'ordre de leur déclaration.
const CONFC = ['#f2c14e', '#7cc6a6', '#c79ad6', '#f08a5d', '#8fb8e8', '#b5d36b', '#e8a0b4', '#6fc2c8', '#d6b48a', '#9e9ad6', '#e6d85c', '#b9b9b9'], confCol = id => CONFC[Math.max(0, (rep.doc.resource.confs || []).findIndex(c => c.id === id)) % CONFC.length];
/* Responsables : noms déjà utilisés dans le planning, puis le vôtre */
const whoList = (d = rep.doc) => [...new Set([...d.projects.flatMap(p => p.tasks.map(t => t.who)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')), ...(me ? [me] : [])])];
// Change le responsable des activités choisies.
const setWho = (ids, v) => { const s = new Set(ids), w = String(v).replace(/\s+/g, ' ').trim().slice(0, 80); act(d => d.projects.forEach(p => p.tasks.forEach(t => { if (s.has(t.id)) { if (w) t.who = w; else delete t.who; } }))); };
// Coche ou décoche « Occupe le moyen » (pour une macro : ses activités).
const setMoyen = (id, v) => onTask(id, (t, p) => { const k = E.leaves(p, id); (k.length ? k.filter(c => c.dur) : [t]).forEach(c => { c.moyen = v; }); });
// Ouvre la ligne d'ajout d'une activité dans un projet.
const openAdd = id => { if (ui.view === 'conf') { const f = find(rep.doc, id); ui.view = f ? f.p.id : id; } ui.collapsed.delete(id); ui.addTo = id; ui.addAfter = null; paint(); };
// Mémorise les replis sur ce poste (pas dans la vue des conflits).
const saveFold = () => ui.view !== 'conf' && S.idb.set('collapsed', [...ui.collapsed].slice(-2000));
// Replie ou déplie un projet ou une macro-activité.
const fold = id => { ui.collapsed.has(id) ? ui.collapsed.delete(id) : ui.collapsed.add(id); saveFold(); paint(); };
// Macro-activités des projets affichés.
const macros = () => shown(rep.doc).flatMap(p => p.tasks.filter(t => isMacro(p, t)).map(t => t.id));
/* Niveaux de hiérarchie affichés : 1 montre le plus haut, 2 ajoute le suivant, etc. ; 9 : tout.
   Dans une liste de projets, le niveau 1 est celui des projets. foldables : ce qui se replie, avec sa profondeur et ce qui le contient */
function foldables() {
  const d = D(), out = [], list = isList(); let deep = 0;
  for (const p of shown(d)) { const b = list ? (isSub(d, p) ? 2 : 1) : 0, ix = ixOf(p); if (list) { out.push({ id: p.id, at: b - 1, in: isSub(d, p) ? [p.parent] : [] }); deep = Math.max(deep, b - 1); }
    for (const t of p.tasks) { const u = ix.ups(t), at = b + u.length; deep = Math.max(deep, at); if (ix.ch.has(t.id)) out.push({ id: t.id, at, in: [...u.map(x => x.id), ...(list ? [p.id, ...(isSub(d, p) ? [p.parent] : [])] : [])] }); } }
  return { l: out, deep };
}
// Niveaux de hiérarchie proposés et niveau affiché.
function levels() {
  if (ui.view === 'moyen') { const ms = D().projects.flatMap(laneMacros).map(t => t.id); return { ms, list: ms.length ? [[1, 'Macro-activités'], [9, 'Avec leur détail']] : [], now: ms.every(id => ui.det.has(id)) ? 9 : ms.every(id => !ui.det.has(id)) ? 1 : 0 }; }
  const { l, deep } = foldables(), shut = new Set(l.filter(x => ui.collapsed.has(x.id)).map(x => x.id)), vis = l.filter(x => !x.in.some(i => shut.has(i))), what = (n) => isList() ? n === 1 ? 'projets seulement' : `projets et ${pl(n - 1, 'niveau').replace('niveaus', 'niveaux')} en dessous` : n === 1 ? 'activités et macro-activités' : `${n} niveaux d’activités`;
  const list = deep ? [...Array.from({ length: deep }, (_, i) => [i + 1, what(i + 1)]), [9, 'tout déplié']] : []; let now = shut.size ? 0 : 9; for (let n = deep; n && now !== 9; n--) if (vis.every(x => shut.has(x.id) === x.at >= n - 1)) now = n; return { l, list, now };
}
// Affiche jusqu'au niveau n (9 : tout).
function setLevel(n) {
  const { ms, l } = levels(); if (ms) { ms.forEach(id => n === 9 ? ui.det.add(id) : ui.det.delete(id)); return paint(); }
  l.forEach(x => x.at >= n - 1 ? ui.collapsed.add(x.id) : ui.collapsed.delete(x.id)); saveFold(); paint();
}
// Boutons des niveaux affichés (1, 2, 3… tout).
const Levels = () => { const { list, now } = levels(); return list.length > 0 && html`<span class=${'lv' + (list.length > 4 ? ' many' : '')} role="group" aria-label="Niveaux affichés">${list.map(([n, t]) => html`<button key=${n} class=${n === now ? 'on' : ''} aria-pressed=${n === now} title=${(n === 9 ? 'Tous les niveaux : ' : `Niveau ${n} : `) + t} aria-label=${n === 9 ? 'Tous les niveaux' : 'Niveau ' + n} onClick=${() => setLevel(n)}>${n === 9 ? 'Tous' : n}</button>`)}</span>`; };
/* Sélectionne une activité ; si son projet n'est pas affiché, l'ajoute à côté de ceux qui le sont */
function goSel(id) { const f = find(D(), id); if (f) showMil(f.t); if (f && (ui.page || (ui.view === 'conf' && !confSet().all.has(id)))) ui.view = f.p.id; if (f && ui.view !== 'moyen' && !shown(D()).includes(f.p)) { ui.pick = new Set([...shown(D()).map(p => p.id), f.p.id]); ui.view = 'some'; } if (f && ui.view !== 'moyen' && (ui.collapsed.has(f.p.id) || ui.collapsed.has(f.p.parent))) { ui.collapsed.delete(f.p.id); ui.collapsed.delete(f.p.parent); saveFold(); } ui.reveal = id; select(id); }
/* Liens avec d'autres projets : ce que l'activité attend (in), et ce qui l'attend (out) */
let extDoc = null, extMap = null;
// Liens entre projets, par activité : ce qu'elle attend (in) et ce qui l'attend (out). Gardé en mémoire tant que le planning ne change pas.
function extOf(d) {
  if (extDoc === d) return extMap; const own = new Map(d.projects.flatMap(p => p.tasks.map(t => [t.id, p]))), m = new Map(), add = (id, k, v) => { if (!m.has(id)) m.set(id, { in: [], out: [] }); m.get(id)[k].push({ id: v, p: own.get(v) }); };
  for (const p of d.projects) for (const t of p.tasks) for (const l of t.preds) if (own.get(l.id) !== p) { add(t.id, 'in', l.id); add(l.id, 'out', t.id); } extDoc = d; return extMap = m;
}
// Ajoute un lien entre deux activités, si cela ne crée pas de boucle.
function addLink(from, to, type) {
  const a = find(rep.doc, from), b = find(rep.doc, to); if (!a || !b || from === to) return;
  if (b.t.preds.some(l => l.id === from)) return toast('Ces deux activités sont déjà liées.');
  if (E.wouldLoop(E.all(rep.doc), from, to)) return toast('Lien impossible : il formerait une boucle.');
  onTask(to, t => { t.preds.push({ id: from, type: type || 'FS', lag: 0 }); }); select(to, from);
}
// Retire un lien.
const delLink = (to, from) => { onTask(to, t => { t.preds = t.preds.filter(l => l.id !== from); }); if (ui.sel) ui.sel.link = null; paint(); };
// Ouvre le dialogue « Nouveau projet » (parent : pour un sous-projet).
const addProject = parent => { if (document.activeElement) document.activeElement.blur(); ui.newIn = typeof parent === 'string' ? parent : ''; ui.dlg = 'new'; paint(); };
// Duplique un projet, ses activités et leurs liens internes, avec de nouveaux identifiants.
function dupProject(pid) {
  const nid = E.uid(); act(d => { const l = E.fam(d, getP(d, pid)), m = new Map([...l.map(p => [p.id, p.id === pid ? nid : E.uid()]), ...l.flatMap(p => p.tasks.map(t => [t.id, E.uid()]))]);
    const cs = l.map(p => { const c = structuredClone(p); c.id = m.get(p.id); c.parent = m.get(p.parent) || p.parent; delete c.ord; if (p.id === pid) { c.name += ' (copie)'; c.color = (p.color + 1) % 8; } c.tasks.forEach(t => { t.id = m.get(t.id); t.parent = m.get(t.parent) || ''; t.done = 0; delete t.pt; delete t.ign; t.preds = t.preds.filter(k => m.has(k.id)).map(k => ({ ...k, id: m.get(k.id) })); }); return c; }); d.projects.splice(d.projects.indexOf(l[l.length - 1]) + 1, 0, ...cs); }); ui.view = nid; paint();
}
/* Change de place avec le projet voisin de même niveau ; les sous-projets suivent */
const mates = p => rep.doc.projects.filter(q => q.parent === p.parent);
// Monte (k = -1) ou descend (k = 1) un projet parmi ceux de même niveau.
function moveProject(pid, k) { const p0 = getP(rep.doc, pid), l = mates(p0), o = l[l.indexOf(p0) + k]; if (o) act(d => { const b = E.fam(d, getP(d, pid)), to = E.fam(d, getP(d, o.id)); d.projects = d.projects.filter(p => !b.includes(p)); d.projects.splice(d.projects.indexOf(k < 0 ? to[0] : to[to.length - 1]) + (k < 0 ? 0 : 1), 0, ...b); b.forEach(p => { delete p.ord; }); }); }
// Range un projet sous un autre (parent), ou au premier niveau.
function putProject(pid, parent) { act(d => { const p = getP(d, pid), old = getP(d, p.parent); p.parent = parent; delete p.ord; d.projects = d.projects.filter(q => q !== p); const a = getP(d, parent) || old, f = a ? E.fam(d, a) : []; d.projects.splice(a ? d.projects.indexOf(f[f.length - 1]) + 1 : d.projects.length, 0, p); }); ui.collapsed.delete(parent); toast(parent ? `« ${getP(rep.doc, pid).name} » est maintenant un sous-projet de « ${getP(rep.doc, parent).name} ».` : `« ${getP(rep.doc, pid).name} » est de nouveau un projet à part.`); }
// Supprime un projet et ses sous-projets (annulable).
function delProject(pid) { const p = getP(rep.doc, pid), n = E.subs(rep.doc, p).length; act(d => { d.projects = d.projects.filter(x => x.id !== pid && x.parent !== pid); }); toast(`${p.parent ? 'Sous-projet' : 'Projet'} « ${p.name} »${n ? ` et ${n > 1 ? `ses ${n} sous-projets supprimés` : 'son sous-projet supprimés'}` : ' supprimé'}. Ctrl+Z pour annuler.`); }
// Décale une activité de n jours ouvrés ; chain : ses successeurs suivent.
function nudge(d, id, n, chain) { const x = find(d, id), cal = E.calendar(d.settings); if (!x) return false; ui.fresh.delete(id); const ids = chain ? E.successors(E.all(d), id) : new Set(); ids.add(id); E.desc(x.p, id).forEach(c => ids.add(c.id)); d.projects.forEach(p => p.tasks.forEach(t => { if (ids.has(t.id) && !isMacro(p, t)) t.start = E.toISO(cal.add(E.S(t), n)); })); }
// Duplique une activité et ce qu'elle contient, juste en dessous.
const dupTask = id => { const nid = E.uid(); onTask(id, (t, p) => { const src = [t, ...E.desc(p, id)], m = new Map(src.map(c => [c.id, E.uid()])); m.set(id, nid); p.tasks.splice(p.tasks.indexOf(src[src.length - 1]) + 1, 0, ...src.map(s => { const c = structuredClone(s); c.id = m.get(s.id); c.parent = m.get(s.parent) || s.parent; c.preds.forEach(l => { l.id = m.get(l.id) || l.id; }); delete c.ord; delete c.pt; delete c.ign; c.done = 0; if (s === t) c.name += ' (copie)'; return c; })); }); goSel(nid); };

/* ---------- simulation ---------- */
function startSim() { if (ui.sim) return; ui.sim = { base: rep.doc, real: rep }; rep = rep.fork(); ui.sel = null; paint(); }
// Changements faits depuis le début de la simulation.
const simChanges = () => ui.sim ? rep.changesTo(ui.sim.base, rep.doc) : [];
// Termine la simulation : appliquer (avec une sauvegarde avant) ou abandonner.
async function endSim(apply) {
  const { base, real } = ui.sim, ch = simChanges(); ui.dlg = null;
  if (apply && ch.length && share) { try { await share.snapshot(); } catch (e) { console.warn('copie', e); if (!confirm('La copie de sécurité n’a pas pu être écrite dans le dossier partagé. Appliquer quand même ?')) return paint(); } }
  rep = real; ui.sim = null; cleanSel(); if (apply && ch.length) { if (rep.apply(ch, 'Simulation appliquée') && share) share.touched(); cleanSel(); toast(share ? 'Simulation appliquée pour tout le monde. Une copie d’avant est dans les sauvegardes, et Ctrl+Z annule.' : 'Simulation appliquée. Ctrl+Z annule.'); } else if (!apply) toast('Simulation abandonnée : le planning n’a pas changé.'); paint();
}
// Demande confirmation avant d'abandonner une simulation qui contient des changements.
const askEndSim = apply => { if (!apply && simChanges().length && !confirm('Abandonner la simulation ? Ses changements seront perdus.')) return; endSim(apply); };
// Bloque une action pendant une simulation, avec un message.
const inSim = () => { if (ui.sim) toast('Terminez d’abord la simulation : appliquez-la ou abandonnez-la.'); return !!ui.sim; };
// Lance l'aide à la planification (résolution des conflits) dans l'ordre de passage choisi, en regroupant ou non les configurations.
function runResolve(order, group) {
  startSim(); let n = 0, k = 0; act(d => { const m = E.resolve(E.calendar(d.settings), d, { order, group }); n = m.length; k = m.added || 0; }); ui.dlg = 'cmp'; const left = E.conflicts(E.calendar(rep.doc.settings), rep.doc).length;
  toast(n || k ? `${pl(n, 'activité')} déplacée${n > 1 ? 's' : ''}${k ? `, ${pl(k, 'tâche')} de changement de configuration` : ''} dans la simulation.${left ? ` ${pl(left, 'conflit')} : activités déjà commencées ou passées, à régler à la main.` : ''}` : 'Aucun déplacement possible : les conflits restants concernent des activités déjà commencées ou passées.');
}

/* ---------- modèles et chemin critique ---------- */
function createProject(name, m, start, parent = '') { let id; act(d => { const u = new Set(d.projects.map(p => p.color)); let c = 0; while (u.has(c) && c < 7) c++; const p = m ? E.fromTemplate(E.calendar(d.settings), m, name, start, c) : { id: E.uid(), name, photo: '', color: c, tasks: [] }; p.parent = parent; id = p.id; d.projects.push(p); }); ui.view = id; ui.sel = null; ui.dlg = null; if (m) ui.scrollDay = start; paint(); }
/* Modèles d'activité ou de macro-activité */
const actTpls = () => rep.doc.templates.filter(m => m.kind === 'act');
/* Tâches de changement de configuration : des modèles tenus à jour d'après le tableau des temps de changement */
const chgTpls = () => { const d = rep.doc, cs = d.resource.confs || []; return cs.flatMap(a => cs.filter(b => b.id !== a.id && E.chgDays(d, a.id, b.id) > 0).map(b => ({ id: 'chg:' + a.id + '>' + b.id, chg: [a.id, b.id], kind: 'act', name: `Passage ${a.name} → ${b.name}`, tasks: [{ id: 'k0', name: `Passage ${a.name} → ${b.name}`, dur: E.chgDays(d, a.id, b.id), moyen: true, off: 0, parent: '', preds: [], notes: '' }] }))); };
// Résumé d'un modèle : macro ou non, durée, occupation du moyen, texte affiché.
const tplMeta = m => { const k = m.tasks.length - 1, n = E.tplDays(m); return { macro: k > 0, days: n, moyen: m.tasks.some(t => t.moyen && t.dur), text: k > 0 ? `${pl(k, 'sous-activité')} : ${m.tasks.slice(1, 5).map(t => t.name).join(', ')}${k > 4 ? '…' : ''}` : 'Activité simple' }; };
// Enregistre une activité (et son contenu) comme modèle.
function saveActTemplate(id) {
  const x = find(rep.doc, id); if (!x) return; const n = x.t.name.trim(); if (!n) return toast('Donnez d’abord un nom à cette activité.'); let up = false;
  act(d => { const f = find(d, id), old = d.templates.find(m => m.kind === 'act' && E.plain(m.name) === E.plain(n)); up = !!old; d.templates = d.templates.filter(m => m !== old).concat(E.toActTemplate(E.calendar(d.settings), f.p, f.t, old ? old.id : E.uid())); });
  toast(`Modèle « ${n} » ${up ? 'mis à jour' : 'enregistré'}. Retrouvez-le avec le bouton « Modèles », sous les activités d’un projet.`);
}
// Le modèle tient-il dans cette macro sans dépasser le nombre de niveaux maximal ?
const tplFits = (pid, m, parent) => !parent || E.level(getP(rep.doc, pid), find(rep.doc, parent).t) + E.height(m, m.tasks[0].id) <= E.MAXL;
// Ajoute des activités d'après un modèle, dans un projet ou une macro.
function addFromTpl(pid, m, parent, after) {
  if (parent && !tplFits(pid, m, parent)) return toast(TOP); let id;
  act(d => {
    const p = getP(d, pid); if (!p) return false; const cal = E.calendar(d.settings), q = parent && p.tasks.find(t => t.id === parent), sib = p.tasks.filter(t => q ? t.parent === parent : !t.parent), a = after && p.tasks.find(t => t.id === after), last = a || sib[sib.length - 1];
    const l = E.fromTemplate(cal, m, m.name, last ? cal.next(E.E(cal, last) + 1) : q ? E.S(q) : cal.next(E.today()), 0).tasks; id = l[0].id; if (q) l[0].parent = parent;
    if (m.chg) { l[0].cfrom = m.chg[0]; l[0].conf = m.chg[1]; } if (a) insertAfter(p, a, l, chainOf(q ? parent : '')); else { if (last && chainOf(q ? parent : '')) l[0].preds.push({ id: last.id, type: 'FS', lag: 0 }); p.tasks.push(...l); }
  }); if (!id) return; if (after && ui.addAfter === after) ui.addAfter = id; if (ui.view === 'moyen') ui.view = pid; ui.sel = { id }; ui.reveal = id; paint();
}
// Ouvre le dialogue des modèles pour un projet (et une macro).
const openTpl = (pid, parent, replace) => { ui.tplFor = { pid, parent: parent || '', replace: replace || '' }; ui.dlg = 'tpl'; paint(); };
// Le modèle peut-il remplacer cette activité sans dépasser le nombre de niveaux maximal ?
const tplFitsAt = (pid, m, id) => { const p = getP(rep.doc, pid), x = p && p.tasks.find(t => t.id === id); return !!x && E.level(p, x) - 1 + E.height(m, m.tasks[0].id) <= E.MAXL; };
// Remplace une activité par un modèle. Elle garde sa place, sa date de début, ce qui la précède et la suit, son responsable et sa configuration ; le nom, la durée, l'occupation du moyen et les sous-activités viennent du modèle.
function replaceByTpl(id, m) {
  const x = find(rep.doc, id); if (!x) return; const old = E.desc(x.p, id);
  if (old.length && !confirm(`« ${x.t.name || 'Sans nom'} » contient ${pl(old.length, 'sous-activité')}. ${old.length > 1 ? 'Elles seront remplacées' : 'Elle sera remplacée'} par le contenu du modèle. Continuer ?`)) return;
  act(d => {
    const f = find(d, id); if (!f) return false; const { p, t } = f, cal = E.calendar(d.settings), gone = new Set(E.desc(p, id).map(q => q.id)), l = E.fromTemplate(cal, m, m.name, E.S(t), 0).tasks, r = l[0], ren = k => k === r.id ? t.id : k;
    l.slice(1).forEach(q => { q.parent = ren(q.parent); q.preds = q.preds.map(k => ({ ...k, id: ren(k.id) })); });
    d.projects.forEach(o => { o.tasks = o.tasks.filter(q => !gone.has(q.id)); o.tasks.forEach(q => { q.preds = q.preds.filter(k => !gone.has(k.id)); }); });
    Object.assign(t, { name: r.name, dur: r.dur, moyen: r.moyen, notes: r.notes || t.notes }); ['mil', 'sym', 'prob'].forEach(k => { if (r[k] != null) t[k] = r[k]; else delete t[k]; });
    if (m.chg) { t.cfrom = m.chg[0]; t.conf = m.chg[1]; } else { delete t.cfrom; if (l.length > 1 || !r.moyen) delete t.conf; }
    const q = find(d, id); q.p.tasks.splice(q.p.tasks.indexOf(q.t) + 1, 0, ...l.slice(1));
  }); ui.sel = { id }; ui.reveal = id; paint(); toast(`« ${x.t.name || 'Sans nom'} » remplacée par le modèle « ${m.name} ». Sa date de début et ses liens sont gardés.`);
}
// Enregistre un projet comme modèle de projet (remplace celui du même nom).
function saveTemplate(pid) { const p = getP(rep.doc, pid); if (!p.tasks.length) return toast('Ce projet n’a pas encore d’activité.'); let up = false; act(d => { const old = d.templates.find(m => !m.kind && E.plain(m.name) === E.plain(p.name)), m = E.toTemplate(E.calendar(d.settings), getP(d, pid), old ? old.id : E.uid()); up = !!old; d.templates = d.templates.filter(x => x !== old).concat(m); }); toast(`Modèle « ${p.name} » ${up ? 'mis à jour' : 'enregistré'}${E.subs(rep.doc, p).length ? ', sans ses sous-projets' : ''}. Il est proposé à la création d’un projet.`); }
// Chemin critique gardé en mémoire par état du planning ; critLast sert pendant un aperçu.
const critMemo = new WeakMap(); let critLast = new Map();
// Le chemin critique est-il affiché pour ce projet ?
const critOn = p => !!ui.prefs.critAll || ui.prefs.crit.includes(p.id);
// Activités critiques d'un projet (null si l'option est coupée).
const critOf = p => { if (!critOn(p)) return null; if (ui.preview) return critLast.get(p.id) || null; let m = critMemo.get(rep.doc); if (!m) critMemo.set(rep.doc, m = new Map()); if (!m.has(p.id)) m.set(p.id, E.critical(E.calendar(rep.doc.settings), getP(rep.doc, p.id) || p, rep.doc)); critLast = m; return m.get(p.id); };
// Marge d'une activité, gardée en mémoire par état du planning.
const slackMemo = new WeakMap(); const slackOf = (p, t) => { let m = slackMemo.get(rep.doc); if (!m) slackMemo.set(rep.doc, m = new Map()); const q = getP(rep.doc, p.id); if (!m.has(t.id) && q && q.tasks.some(x => x.id === t.id)) m.set(t.id, E.slack(E.calendar(rep.doc.settings), q, t.id, rep.doc)); return m.get(t.id) ?? 0; };

/* ---------- fichiers ---------- */
function dlFile(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
/* Exports : dans le dossier de travail, sauf choix contraire (prefs.exTo = 'dl') ou sans dossier ouvert. Un fichier existant n'est jamais remplacé */
const outDir = () => share && ui.prefs.exTo !== 'dl' ? share.dir : null;
// Télécharge un fichier, ou l'écrit dans le dossier de travail (voir outDir).
async function download(name, blob) {
  const m = /^(.*)(\.\w+)$/s.exec(name), dir = outDir(); name = m[1].replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').slice(0, 150).trim() + m[2]; if (!dir) return dlFile(name, blob);
  // « Ouvrir après l'export » (prefs.exOpen) : le navigateur ne peut pas ouvrir un fichier du dossier ; il en reçoit une copie, qu'Edge propose d'ouvrir
  try { const n = await S.writeNew(dir, name, blob), open = ui.prefs.exOpen && /\.(xlsx|pptx|ics)$/i.test(n); if (open) dlFile(n, blob); toast(`Enregistré dans le dossier « ${dir.name} » : ${n}${open ? '. Une copie s’ouvre depuis vos téléchargements.' : ''}`); } catch (e) { console.warn(e); dlFile(name, blob); toast(`Le dossier « ${dir.name} » n’est pas accessible : le fichier est dans vos téléchargements.`); }
}
// Indique où iront les fichiers exportés.
const OutTo = () => share ? html`<p class="who outto">${outDir() ? `Les fichiers vont dans le dossier « ${share.dir.name} », visible par vos collègues.` : 'Les fichiers vont dans vos téléchargements.'} <button type="button" class="linkb inl" onClick=${() => setPref('exTo', outDir() ? 'dl' : 'dir')}>${outDir() ? 'Plutôt dans mes téléchargements' : `Plutôt dans le dossier « ${share.dir.name} »`}</button></p>${outDir() && html`<${OpenAfter}/>`}` : '';
// Case « Ouvrir après l'export ».
const OpenAfter = () => html`<${Check} on=${!!ui.prefs.exOpen} set=${v => setPref('exOpen', v)} help="Excel, PowerPoint et agenda. Une copie va aussi dans vos téléchargements">Ouvrir après l’export<//>`;
// Nom de la vue, pour le titre des exports.
const viewName = () => ui.view === 'moyen' ? rep.doc.resource.name : ui.view === 'all' ? 'Tous les projets' : ui.view === 'conf' ? 'Conflits' : getP(rep.doc, ui.view) ? getP(rep.doc, ui.view).name : (l => l.slice(0, 3).map(p => p.name).join(', ') + (l.length > 3 ? ` et ${pl(l.length - 3, 'autre')}` : ''))(shown(rep.doc));
// Projets à exporter selon la vue.
const viewProjects = () => ui.view === 'moyen' ? rep.doc.projects.filter(p => !ui.oneP || p.id === ui.oneP) : shown(rep.doc);
// L'intervalle a–b recoupe-t-il la période d'export choisie ?
const inSpan = (o, a, b) => { const s = expSpan(o); return (s.a == null || b >= s.a) && (s.b == null || a <= s.b); };
/* Une cellule qui commence par = + - @ serait prise pour une formule par Excel : elle est neutralisée */
const csvCell = s => { s = String(s).replace(/\r\n?/g, '\n'); if (/^\s*[=+\-@]/.test(s) || /^[\t\n]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
// En-têtes des colonnes du CSV et de l'Excel « liste ».
const csvHead = name => ['Projet', 'Macro-activité', 'Activité', 'Début', 'Durée (jours ouvrés)', 'Fin', 'Occupe ' + name, 'Avancement (%)', 'Après', 'Notes', 'Responsable'];
/* Lignes communes au CSV et à Excel. Dates en numéro de jour. Détail « Projets seulement » : une ligne par projet */
const projPath = p => { const u = p.parent && getP(rep.doc, p.parent); return (u ? u.name + ' › ' : '') + p.name; }, famSpan = (cal, d, p) => spanOf(cal, E.fam(d, p)), famDone = (d, p) => Math.round(E.progress({ tasks: E.fam(d, p).flatMap(q => q.tasks) }));
// Lignes du CSV et de l'Excel : une par activité (ou par projet), dans l'ordre du planning.
const actRows = o => withView(o, () => {
  const cal = E.calendar(rep.doc.settings), L = [], m = ui.view === 'moyen';
  for (const p of viewProjects()) {
    if (o.detail === 'projets' && !m) { const s = famSpan(cal, rep.doc, p); if (s && inSpan(o, s.start, s.end)) L.push([projPath(p), '', '', s.start, cal.count(s.start, s.end), s.end, E.fam(rep.doc, p).some(q => q.tasks.some(t => t.moyen && t.dur)) ? 'oui' : 'non', famDone(rep.doc, p), '', '', '']); continue; }
    const ix = ixOf(p), N = detLevel(o); for (const t of p.tasks) { if (!milOn(t)) continue; const mac = ix.ch.has(t.id), u = ix.ups(t), occ = t.moyen || ix.leaves(t).some(k => k.moyen); if (u.length >= N || (m && (!occ || (mac && u.length + 1 < N)))) continue; if (!inSpan(o, E.S(t), E.E(cal, t))) continue;
      L.push([projPath(p), u.length ? u.map(x => x.name).reverse().join(' › ') : mac ? t.name : '', t.name, E.S(t), t.dur, E.E(cal, t), occ ? (mac ? ix.leaves(t).filter(k => k.moyen).every(k => k.prov) : t.prov) ? 'à confirmer' : 'oui' : 'non', t.done, t.preds.map(l => { const x = find(rep.doc, l.id); return (x.p !== p ? x.p.name + ' : ' : '') + x.t.name; }).join(', '), t.notes, t.who || '']); }
  } return L;
});
// Lignes du CSV, dates au format JJ/MM/AAAA.
const csvRows = o => actRows(o).map(r => r.map((v, i) => i === 3 || i === 5 ? num(v) : v));
// Enregistre un CSV lisible par Excel (UTF-8 avec BOM, point-virgule).
const csvSave = (name, L) => download(name + '.csv', new Blob(['\ufeff' + L.map(r => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv' }));
// Export CSV.
const exportCSV = o => csvSave(expName(o), [csvHead(rep.doc.resource.name), ...csvRows(o)]);
// Export agenda .ics des activités qui occupent le moyen.
const exportICS = o => withView(o, () => { const m = ui.view === 'moyen', d = m ? rep.doc : { ...rep.doc, projects: viewProjects() }, ev = E.agenda(E.calendar(d.settings), d).filter(e => (m ? e.moyen : e.project) && inSpan(o, E.fromISO(e.start), E.fromISO(e.end) - 1)); download(expName(o) + '.ics', new Blob([E.ics(ev, expName(o), new Date())], { type: 'text/calendar' })); });
// Télécharge une copie complète du planning (.json).
const saveCopy = () => dlFile('PlanWil copie ' + E.toISO(E.today()) + '.json', new Blob([JSON.stringify(rep.doc, null, 1)], { type: 'application/json' }));
/* Remplace le planning par une copie. Les réglages de sauvegarde automatique restent ceux du moment. */
const useBackup = d => act(x => { x.resource = d.resource; x.settings = { ...d.settings, auto: x.settings.auto }; x.projects = d.projects; x.templates = d.templates.concat(x.templates.filter(m => !d.templates.some(y => y.id === m.id))); const k = new Set(x.library.map(E.libKey)); x.library.push(...d.library.filter(b => !k.has(E.libKey(b)))); });
// Restaure le planning depuis une copie choisie sur le PC.
function restoreFile() {
  if (inSim()) return;
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => {
    try { const d = E.normalize(JSON.parse(await i.files[0].text())); if (ui.dlg === 'bak') ui.dlg = null; useBackup(d); toast('Sauvegarde restaurée pour tout le monde. Ctrl+Z pour revenir en arrière.'); } catch (e) { toast(e instanceof SyntaxError ? 'Ce fichier est illisible : choisissez une sauvegarde PlanWil (.json).' : e.message); }
  }; i.click();
}
/* Dans un dossier partagé : la liste des copies ; sinon, un fichier de ce PC */
const restore = () => { if (inSim()) return; if (!share) return restoreFile(); ui.dlg = 'bak'; paint(); };
// Libellés des sortes de sauvegardes.
const BKIND = { auto: 'Automatique', day: 'Du jour', simulation: 'Avant une simulation', reprise: 'Avant une copie depuis un autre moyen', 'mise-a-jour': 'Avant une mise à jour', rechargement: 'Avant un rechargement' };
// Dialogue des sauvegardes : liste, restauration, copie, réglage des sauvegardes automatiques.
function BackupDialog({ close }) {
  const [l, setL] = useState(null), [f, setF] = useState('auto'), [c, setC] = useState(null), [v, setV] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), on = useRef(true), auto = rep.doc.settings.auto, sh = share;
  const load = () => sh.backups().then(x => { if (on.current) { setL(x); if (!x.some(b => b.kind === 'auto') && x.length) setF('all'); } }, e => on.current && setErr(why(e))); useEffect(() => { load(); return () => { on.current = false; }; }, []);
  const pick = async b => { setC(b); setV(null); setErr(''); try { const r = await sh.readBackup(b); if (on.current) setV({ name: b.name, ...r }); } catch (e) { if (on.current) setErr('Cette copie est illisible. Choisissez-en une autre.'); } }, at = x => { const d = new Date(x), day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), T = E.today(); return [day === T ? 'Aujourd’hui' : day === T - 1 ? 'Hier' : fmt(day, 'l'), `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, day]; };
  const list = (l || []).filter(b => f === 'all' || b.kind === 'auto'), cur = v && c && v.name === c.name ? v : null, same = cur && JSON.stringify({ ...cur.doc, settings: { ...cur.doc.settings, auto: 0 } }) === JSON.stringify({ ...rep.doc, settings: { ...rep.doc.settings, auto: 0 } }), what = cur && !same ? E.describe(rep.doc, { ...cur.doc, settings: { ...cur.doc.settings, auto } }).text.split(' ; ') : []; let day = null;
  const go = async () => { setBusy(true); setErr(''); try { await sh.snapshot('rechargement'); useBackup(cur.doc); const t = at(c.at); close(); toast(`Planning rechargé tel qu’il était ${t[0].toLowerCase()} à ${t[1]}. Ctrl+Z pour revenir en arrière.`); } catch (e) { setBusy(false); setErr('La copie de sécurité du planning actuel n’a pas pu être faite. Rien n’a été rechargé.'); } };
  const now = async () => { setBusy(true); setErr(''); try { const r = await sh.autosave(true); toast(r === 'same' ? 'Rien n’a changé depuis la dernière copie.' : 'Copie enregistrée.'); await load(); } catch (e) { setErr(why(e)); } setBusy(false); };
  return html`<${Dlg} close=${close} cls="set bakd" title="Sauvegardes du planning"><p class="who">${auto.min ? `Copie automatique toutes les ${auto.min > 1 ? auto.min + ' minutes' : 'minutes'}, si le planning a changé. Les ${auto.keep} dernières sont gardées.` : 'La copie automatique est arrêtée.'} <button type="button" class="linkb inl" onClick=${() => { ui.setTab = 'bak'; ui.dlg = 'set'; paint(); }}>Régler…</button></p>
    <div class="bakt"><span class="seg" role="group" aria-label="Copies affichées">${[['auto', 'Automatiques'], ['all', 'Toutes']].map(([k, t]) => html`<button type="button" key=${k} class=${f === k ? 'on' : ''} aria-pressed=${f === k} onClick=${() => setF(k)}>${t}</button>`)}</span><span class="grow"/><button type="button" class="btn small" disabled=${busy} onClick=${now}>Faire une copie maintenant</button></div>
    <div class="bakg"><div class="bakl" role="radiogroup" aria-label="Sauvegardes">${!l && !err && html`<p>Lecture…</p>`}${l && !list.length && html`<p>${auto.min ? `Aucune copie pour l’instant. La première sera faite ${auto.min} minute${auto.min > 1 ? 's' : ''} après l’ouverture, si le planning a changé.` : 'Aucune copie.'}</p>`}${list.map(b => { const [dd, hh, n] = at(b.at), h = n !== day; day = n; return html`${h && html`<h3 key=${'d' + n}>${dd}</h3>`}<button type="button" role="radio" key=${b.name} aria-checked=${c && c.name === b.name} class=${c && c.name === b.name ? 'on' : ''} onClick=${() => pick(b)}><b>${hh}</b><span>${f === 'auto' ? ago(b.at) : BKIND[b.kind] || 'Copie'}</span></button>`; })}</div>
      <div class="bakv">${!c ? html`<p>Choisissez une copie pour voir ce qu’elle contient.</p>` : !cur ? !err && html`<p>Lecture…</p>` : html`<h3>${at(c.at).slice(0, 2).join(', ')}</h3><p>${pl(cur.doc.projects.length, 'projet')}, ${pl(cur.doc.projects.reduce((a, p) => a + p.tasks.length, 0), 'activité')}${cur.by ? `. Copie faite par le poste de ${cur.by}` : ''}.</p>${same ? html`<p><b>Identique au planning actuel.</b></p>` : html`<p><b>En la rechargeant :</b></p><ul>${what.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul>`}`}</div></div>
    ${err && html`<p class="err" role="status">${err}</p>`}<p class="who" style="margin:12px 0 0">Recharger remplace le planning pour tous les utilisateurs. Une copie du planning actuel est faite avant, et Ctrl+Z annule.</p>
    <div class="end"><button type="button" class="btn" style="margin-right:auto" onClick=${restoreFile}>Depuis un fichier…</button><button type="button" class="btn" onClick=${close}>Fermer</button><button type="button" class="btn pri" disabled=${busy || !cur || same} onClick=${go}>Recharger cette copie</button></div><//>`;
}

/* ---------- dossier partagé ---------- */
const canShare = typeof window.showDirectoryPicker === 'function';
// Message clair pour une erreur d'écriture (droits, disque plein, fichier verrouillé…).
const why = e => e.name === 'NotAllowedError' || e.name === 'NoModificationAllowedError' ? 'PlanWil n’a pas le droit d’écrire dans ce dossier. Vérifiez vos droits sur le partage, puis autorisez la modification.' : e.name === 'NotFoundError' ? 'Dossier introuvable : le partage réseau est-il accessible ?' : S.passing(e) ? 'Le dossier partagé est occupé ou répond mal pour le moment.' : e.message;
/* Plannings déjà ouverts sur ce poste. Le navigateur ne donne pas le chemin complet d'un dossier :
   on retient donc aussi le nom du moyen et les projets, pour distinguer deux dossiers de même nom. */
const recents = () => (ui.spaces || []).filter(s => !s.hidden).slice(0, 8);
// Mémorise la liste des plannings récents sur ce poste.
const saveSpaces = () => S.idb.set('spaces', ui.spaces);
// Ajoute ou met à jour un planning dans la liste des récents.
function remember(sp, r) {
  const title = r.doc.resource.name, photo = r.doc.resource.photo, projects = r.doc.projects.map(p => p.name); if (sp.title === title && sp.photo === photo && JSON.stringify(sp.projects) === JSON.stringify(projects)) return;
  sp.title = title; sp.photo = photo; sp.projects = projects; saveSpaces();
}
// Retire un planning de la liste des récents (masqué seulement : des modifications peuvent être en attente).
const forget = sp => { sp.hidden = true; saveSpaces(); paint(); };      // masqué seulement : des modifications peuvent être en attente
// Texte qui décrit un planning récent : dossier, projets, moyen.
const spaceInfo = s => [`Dossier « ${s.handle.name} »`, s.projects && (s.projects.length ? s.projects.slice(0, 3).join(', ') + (s.projects.length > 3 ? ` et ${pl(s.projects.length - 3, 'autre')}` : '') : 'aucun projet')].filter(Boolean).join(' : ');
// Mémorise le nom de l'utilisateur et les derniers noms utilisés sur ce poste.
function saveUser() { if (!me) return; ui.users = [me, ...(ui.users || []).filter(u => u !== me)].slice(0, 8); S.idb.set('user', me); S.idb.set('users', ui.users); }
// Rouvre la vue où l'on était la dernière fois dans ce planning.
function openView(d) {
  const l = ui.prefs.start === 'last' && ui.space && ui.space.last; ui.view = !d.projects.length || ui.prefs.start === 'all' ? 'all' : 'moyen'; if (!l || !d.projects.length) return;
  if (l.view === 'some') { const p = l.pick.filter(id => getP(d, id)); if (p.length) { ui.pick = new Set(p); ui.view = 'some'; } } else if (l.view === 'all' || l.view === 'moyen' || getP(d, l.view)) ui.view = l.view;
}
// Mémorise la vue en cours pour ce planning.
function rememberView() { if (!share || !ui.space || ui.screen !== 'app') return; const v = JSON.stringify([ui.view, ui.view === 'some' ? [...ui.pick] : []]); if (ui.space.lastKey === v) return; ui.space.lastKey = v; ui.space.last = { view: ui.view, pick: [...ui.pick] }; saveSpaces(); }
// Ouvre un dossier partagé : autorisation, lecture des fichiers de tous les postes, puis affichage.
async function connect(handle, pub) {
  if (inSim()) return;
  ui.err = null; ui.busy = true; paint();
  try {
    if (!handle) { try { handle = await window.showDirectoryPicker({ id: 'planwil', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') { ui.busy = false; return paint(); } throw e; } }
    if (!await askWrite(handle)) throw Object.assign(new Error(), { name: 'NotAllowedError' });
    const spaces = ui.spaces = await S.idb.get('spaces') || ui.spaces || []; let sp = null;
    for (const s of spaces) if (s.handle === handle || (s.handle.isSameEntry && await s.handle.isSameEntry(handle))) sp = s;
    if (!sp) sp = { id: E.uid(), client: (E.uid() + E.uid()).slice(0, 14), handle };
    
    const r = new S.Replica(sp.client), fromDemo = ui.screen === 'app' && !share && rep.doc.projects.length ? rep.doc : null;
    const sh = new S.Share({ dir: handle, replica: r, user: me || 'Anonyme', cache: { load: () => S.idb.get('own:' + sp.id), save: d => S.idb.set('own:' + sp.id, d) },
      agenda: d => ({ name: d.resource.name, events: E.agenda(E.calendar(d.settings), d) }),
      onChange: who => { if ((ui.sim ? ui.sim.real : rep) !== r) return; cleanSel(); if (who) toast(`${who} a modifié le planning.`); paint(); }, onStatus: (s, e) => { if (share !== sh) return; ui.status = s; ui.err = e ? why(e) : null; if (s === 'saved') remember(sp, r); paint(); }, onPresence: () => { if (share === sh) { tellHere(sh); paint(); } } });
    await sh.open(); if (share) { await share.flush(); await share.close(); sh.beatAt = 0; }
    sp.hidden = false; sp.at = Date.now(); if (pub) { sp.pub = pub.id; sp.pubPath = pub.path; } ui.spaces = [sp, ...spaces.filter(s => s !== sp)].slice(0, 40); ui.space = sp; sp.title = null; remember(sp, r); saveUser();
    share = sh; rep = r; ui.status = 'saved'; ui.folder = handle.name; ui.screen = 'app'; ui.sel = null; openView(r.doc); ui.r0 = null; ui.scrollTo = true;
    if (fromDemo && !r.doc.projects.length) { act(d => { d.resource = fromDemo.resource; d.settings = fromDemo.settings; d.projects = fromDemo.projects; d.library = fromDemo.library; d.templates = fromDemo.templates; }); ui.view = 'moyen'; }
    if (sh.dirty) sh.touched(); tellHere(sh);
  } catch (e) { console.warn(e); ui.err = why(e); if (ui.screen === 'app') toast(ui.err); }
  ui.busy = false; paint();
}
/* Ouvert depuis un lecteur réseau (file://serveur/…), Edge n'affiche pas sa demande d'accès à un dossier : la demande reste sans réponse */
const NETPAGE = location.protocol === 'file:' && !!location.host, NETMSG = `PlanWil est ouvert depuis un lecteur réseau (${location.host}). Edge n’y affiche pas sa demande d’accès aux dossiers. Copiez PlanWil.html sur votre poste, par exemple sur le Bureau, et ouvrez cette copie. Vos plannings peuvent rester sur le réseau.`;
// Demande au navigateur le droit d'écrire dans un dossier ; détecte le blocage d'une page ouverte depuis le réseau.
async function askWrite(h) {
  if (!h.queryPermission || await h.queryPermission({ mode: 'readwrite' }) === 'granted') return true;
  const t = setTimeout(() => { ui.err = NETPAGE ? NETMSG : 'Le navigateur attend votre accord pour ce dossier. Cherchez sa demande près de la barre d’adresse, ou rechargez la page.'; ui.busy = false; paint(); }, 6000);
  try { return await h.requestPermission({ mode: 'readwrite' }) === 'granted'; } finally { clearTimeout(t); }
}
/* Personnes qui ont le planning ouvert en ce moment, sans doublon ; un autre de mes postes porte mon nom */
const MOI = 'vous, sur un autre poste';
// Noms des personnes présentes, sans doublon ; le mien est retiré.
const hereNames = sh => { const o = new Map(); for (const q of sh.here || []) { const k = E.plain(q.user); if (!o.has(k)) o.set(k, q.user); } const moi = o.delete(E.plain(me)); return moi ? [...o.values(), MOI] : [...o.values()]; };
// Liste en français : « A, B et C », limitée à n noms.
const listFr = (l, n = 9) => { const a = l.length > n ? [...l.slice(0, n - 1), `${l.length - n + 1} autres`] : l; return a.length > 1 ? a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1] : a[0] || ''; };
// Annonce qui a le planning ouvert en ce moment.
function tellHere(sh) {
  if (!sh.here) return; const l = hereNames(sh), old = sh.told, n = l.filter(x => x !== MOI && !(old && old.includes(x))); sh.told = l; if (!n.length || ui.toast) return;
  toast(old ? `${listFr(n, 3)} ${n.length > 1 ? 'viennent' : 'vient'} d’ouvrir ce planning.` : `Planning aussi ouvert par ${listFr(n, 3)}. Vous pouvez le modifier en même temps.`);
}
/* Retour à l'accueil : le planning est d'abord enregistré, puis fermé */
async function goHome() {
  if (ui.busy || inSim()) return; if (document.activeElement) document.activeElement.blur(); await new Promise(r => setTimeout(r, 0));
  if (!share && rep.undoStack.length && !confirm('Ce planning n’est enregistré dans aucun dossier. Revenir à l’accueil et perdre vos changements ?')) return;
  if (share) { const s = share; if (s.dirty) { ui.busy = true; paint(); await s.flush(); ui.busy = false; } const left = s.dirty; s.close(); if (share === s) share = null; if (left) toast('Le dossier ne répond pas : vos derniers changements sont gardés sur ce poste et partiront à la prochaine ouverture.'); }
  rep = new S.Replica('demo'); Object.assign(ui, { screen: 'welcome', view: 'moyen', sel: null, menu: null, dlg: null, tip: null, preview: null, addTo: null, space: null, status: 'demo', err: null, r0: null }); ui.multi.clear(); ui.pick.clear(); ui.spaces = await S.idb.get('spaces') || ui.spaces || []; paint(); pubRefresh();
}
// Mode essai, sans dossier : planning vide ou exemple, rien n'est enregistré.
function demo(withSample) { rep = new S.Replica('demo'); rep.user = me || 'Vous'; share = null; ui.status = 'demo'; ui.screen = 'app'; if (withSample) { const s = E.sample(); rep.commit(d => { d.resource = s.resource; d.projects = s.projects; }); rep.undoStack = []; } ui.view = 'moyen'; ui.r0 = null; ui.scrollTo = true; paint(); }
// Démarrage : préférences, nom, plannings récents, puis l'accueil.
async function boot() { Object.assign(ui.prefs, await S.idb.get('prefs')); applySkin(); me = await S.idb.get('user') || ''; ui.collapsed = new Set(await S.idb.get('collapsed') || []); ui.users = await S.idb.get('users') || (me ? [me] : []); ui.spaces = await S.idb.get('spaces') || []; ui.screen = 'welcome'; checkAtStart(); ui.roots = await S.idb.get('racines') || []; pubRefresh();
  const s = ui.spaces[0]; if (s && me && s.handle.queryPermission) { try { if (await s.handle.queryPermission({ mode: 'readwrite' }) === 'granted') return connect(s.handle); } catch (e) { /* on affichera l'accueil */ } } paint(); }

/* ---------- dossiers de travail partagés ----------
   ui.pubs : la liste posée à côté de PlanWil.html. Le navigateur exige que chacun désigne lui-même un dossier la première fois ;
   ensuite, un clic suffit. ui.roots : dossiers parents autorisés en une fois, avec leur chemin. */
const pubRefresh = async () => { ui.pubs = await S.pubLoad(); paint(); };
// Chemin Windows du dossier où se trouve PlanWil.html (vide hors d'un fichier).
const herePath = () => { if (location.protocol !== 'file:') return ''; try { const p = decodeURIComponent(location.pathname).replace(/\/[^/]*$/, ''); return S.winPath(location.host ? '//' + location.host + p : p.replace(/^\//, '')) || ''; } catch (e) { return ''; } };
// pubPath : chemin d'un dossier de travail partagé, vu d'ici ; lastName et dirName découpent un chemin Windows.
const pubPath = e => S.seenFrom(e.path, e.base, herePath()), lastName = p => p.split('\\').pop(), dirName = p => p.slice(0, p.lastIndexOf('\\'));
// Planning récent ou dossier autorisé qui correspond à un dossier de travail partagé.
const pubSpace = e => (ui.spaces || []).find(s => s.pub === e.id && s.pubPath === e.path), pubRoot = e => (ui.roots || []).find(r => (S.under(pubPath(e), r.path) || []).length);
// Ce dossier de travail partagé est-il déjà accessible ?
const pubKnown = e => !!(pubSpace(e) || pubRoot(e));
// Descend depuis un dossier autorisé jusqu'au dossier de travail partagé.
async function pubDir(root, path) { const h = root.handle; if (!await askWrite(h)) throw Object.assign(new Error(), { name: 'NotAllowedError' }); let d = h; for (const n of S.under(path, root.path)) d = await d.getDirectoryHandle(n); return d; }
// Ouvre un dossier de travail partagé par un collègue.
async function openPub(e) {
  const sp = pubSpace(e), r = pubRoot(e); if (sp) return connect(sp.handle, e); if (!r) { ui.pubOpen = e; ui.dlg = 'join'; return paint(); }
  try { const d = await pubDir(r, pubPath(e)); if (!await S.hasPlan(d)) throw Object.assign(new Error(), { name: 'NotFoundError' }); return connect(d, e); } catch (x) { console.warn(x); if (x.name === 'NotAllowedError') { ui.err = why(x); return paint(); } ui.pubOpen = e; ui.dlg = 'join'; paint(); }
}
// Copie un texte dans le presse-papiers (sans passer par l'API du presse-papiers, refusée en file://).
function copyText(t) { let ok = false; const f = e => { e.preventDefault(); e.stopImmediatePropagation(); e.clipboardData.setData('text/plain', t); ok = true; }; document.addEventListener('copy', f, true); try { document.execCommand('copy'); } finally { document.removeEventListener('copy', f, true); } return ok; }
/* Première ouverture d'un dossier partagé par un collègue */
function JoinDialog({ close }) {
  const e = ui.pubOpen, path = pubPath(e), up = dirName(path), sib = (ui.pubs || []).filter(x => { const k = S.under(pubPath(x), up); return k && k.length; }), can = sib.length > 1 && /[^\\]\\[^\\]/.test(up.replace(/^\\\\/, '')), [all, setAll] = useState(can), [st, setSt] = useState({}), want = all ? up : path;
  const finish = async (h, d) => { close(); if (all) { ui.roots = [{ handle: h, path: up }, ...(ui.roots || []).filter(r => r.path !== up)].slice(0, 20); S.idb.set('racines', ui.roots); } connect(d, e); };
  const go = async () => {
    copyText(want); setSt({}); try {
      const h = await window.showDirectoryPicker({ id: 'planwil', mode: 'readwrite' }); let d = h; if (!await askWrite(h)) throw Object.assign(new Error(), { name: 'NotAllowedError' });
      if (all) { try { d = await h.getDirectoryHandle(lastName(path)); } catch (x) { return setSt({ err: `« ${h.name} » ne contient pas le dossier « ${lastName(path)} ». Vérifiez l’emplacement ci-dessus, puis recommencez.` }); } }
      if (!await S.hasPlan(d)) return setSt({ err: `« ${d.name} » ne contient pas de planning PlanWil. Vérifiez l’emplacement ci-dessus, puis recommencez.` });
      if (!all && h.name.toLowerCase() !== lastName(path).toLowerCase() && h.name !== S.SUB) return setSt({ odd: h, err: `Vous avez choisi « ${h.name} », et non « ${lastName(path)} ». Ce dossier contient un autre planning.` });
      await finish(h, d);
    } catch (x) { if (x.name !== 'AbortError') { console.warn(x); setSt({ err: why(x) }); } }
  };
  return html`<${Dlg} close=${close} cls="set pubd" title=${'Ouvrir « ' + e.name + ' »'}><p>Pour votre sécurité, le navigateur demande que vous désigniez vous-même le dossier. C’est à faire une seule fois.</p>
    ${can && html`<label class="ckl opt"><input type="radio" name="jw" checked=${all} onChange=${() => { setAll(true); setSt({}); }}/><span>Autoriser le dossier « ${lastName(up)} »<small>Ses ${sib.length} plannings partagés s’ouvriront ensuite d’un clic.</small></span></label><label class="ckl opt"><input type="radio" name="jw" checked=${!all} onChange=${() => { setAll(false); setSt({}); }}/><span>Autoriser seulement « ${lastName(path)} »</span></label>`}
    <div class="pathb"><code>${want}</code><button type="button" class="btn small" onClick=${() => setSt(copyText(want) ? { copied: want } : { err: 'La copie a été refusée par le navigateur. Sélectionnez l’emplacement, puis Ctrl + C.' })}>${st.copied === want ? 'Copié' : 'Copier'}</button></div>
    <ol class="steps"><li>Cliquez sur <b>Choisir le dossier</b> : l’emplacement est copié, et une fenêtre Windows s’ouvre.</li><li>Dans le champ <b>Dossier</b>, en bas, collez-le (Ctrl + V), puis cliquez sur <b>Sélectionner un dossier</b>.</li><li>Acceptez l’autorisation demandée par le navigateur.</li></ol>
    ${st.err && html`<p class="err" role="alert">${st.err}</p>`}<div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button>${st.odd && html`<button type="button" class="btn" onClick=${() => finish(st.odd, st.odd)}>Ouvrir « ${st.odd.name} » quand même</button>`}<button type="button" class="btn pri" onClick=${go}>Choisir le dossier</button></div><//>`;
}
/* Partager un dossier de travail, et gérer la liste. ui.pubFor : le planning à partager */
function PubDialog({ close }) {
  const sp = ui.pubFor, cur = sp && (ui.pubs || []).find(e => e.id === sp.pub), [n, setN] = useState(cur ? cur.name : sp ? (sp === ui.space && share ? rep.doc.resource.name : sp.title) || sp.handle.name : ''), [v, setV] = useState(cur ? pubPath(cur) : ''), [st, setSt] = useState({}), path = S.winPath(v), alive = useRef(true), list = ui.pubs || []; useEffect(() => () => { alive.current = false; }, []);
  // si le planning est rangé sous le dossier de PlanWil.html, son emplacement se déduit
  useEffect(() => { if (!sp || cur || !herePath()) return; (async () => { try { const t = await S.idb.get('outil'), r = t && t.resolve && await t.resolve(sp.handle); if (r && alive.current) setV(x => x || [herePath(), ...r].join('\\')); } catch (e) { /* l'emplacement sera saisi */ } })(); }, []);
  const edit = async (fn, done) => { setSt({ busy: true }); try { const { dir } = await pickTool(); ui.pubs = await S.pubEdit(dir, fn); done(); if (alive.current) setSt({}); paint(); } catch (e) { if (e.name !== 'AbortError') console.warn(e); if (alive.current) setSt(e.name === 'AbortError' ? {} : { err: e.name === 'NotAllowedError' || e.name === 'NoModificationAllowedError' ? 'Vous n’avez pas le droit de modifier le dossier où se trouve PlanWil.html. Demandez à la personne qui l’a installé de partager ce planning.' : e.message }); } };
  const odd = path && sp && lastName(path).toLowerCase() !== sp.handle.name.toLowerCase() && !/^[a-z]:$/i.test(path), twin = path && list.find(e => e !== cur && pubPath(e).toLowerCase() === path.toLowerCase());
  const add = e => { e.preventDefault(); if (!path || odd || twin || !n.trim() || st.busy) return; const x = { id: cur ? cur.id : E.uid(), name: n.trim(), path, base: herePath(), by: me || '', at: Date.now() }; edit(l => [...l.filter(q => q.id !== x.id), x], () => { sp.pub = x.id; sp.pubPath = S.winPath(x.path); saveSpaces(); toast(`« ${x.name} » est proposé à tous ceux qui ouvrent ce PlanWil.`); close(); }); };
  return html`<${Dlg} close=${close} cls="set pubd" title=${sp ? 'Partager ce dossier de travail' : 'Dossiers de travail partagés'}>${sp && html`<form onSubmit=${add}><p>Vos collègues le verront sur la page d’accueil, s’ils ouvrent le même fichier PlanWil que vous. Ils doivent aussi avoir accès au dossier : ce partage ne donne aucun droit Windows.</p>
      <label class="fld2">Nom affiché<input value=${n} maxlength="120" onInput=${e => setN(e.target.value)}/></label><label class="fld2">Emplacement du dossier « ${sp.handle.name} »<input value=${v} spellcheck="false" placeholder=${'\\\\serveur\\partage\\' + sp.handle.name} onInput=${e => setV(e.target.value)}/></label>
      <p class="who">Dans l’Explorateur Windows : clic droit sur le dossier, <b>Copier en tant que chemin d’accès</b>, puis collez ici. Le navigateur ne communique pas cet emplacement à PlanWil.</p>
      ${v.trim() && !path && html`<p class="err">Saisissez l’emplacement complet, par exemple ${'\\\\serveur\\partage\\' + sp.handle.name} ou ${'T:\\' + sp.handle.name}.</p>`}${odd && html`<p class="err">Cet emplacement se termine par « ${lastName(path)} », mais le planning est dans « ${sp.handle.name} ».</p>`}${twin && html`<p class="err">Ce dossier est déjà partagé sous le nom « ${twin.name} ».</p>`}${path && !odd && /^[a-z]:/i.test(path) && !(herePath() && S.under(path, herePath().split('\\')[0])) && html`<p class="who">La lettre ${path[0].toUpperCase()}: doit désigner le même lecteur chez vos collègues. Sinon, utilisez le chemin réseau, qui commence par ${'\\\\'}</p>`}
      <p class="who">PlanWil peut ensuite vous demander de choisir le dossier où se trouve <b>${toolName()}</b> : la liste y est rangée, dans « ${S.PUB} ».</p>
      <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><button class="btn pri" disabled=${!path || odd || !!twin || !n.trim() || st.busy}>${cur ? 'Enregistrer' : 'Partager'}</button></div></form>`}
    ${st.err && html`<p class="err" role="alert">${st.err}</p>`}
    ${list.length > 0 && html`${sp && html`<h3>Déjà partagés</h3>`}<ul class="recl">${list.map(e => html`<li key=${e.id}><div class="open"><b>${e.name}</b><span title=${pubPath(e)}>${pubPath(e)}</span><span>${e.by ? 'Partagé par ' + e.by : ''}</span></div><button type="button" class="btn small" disabled=${st.busy} title="Le dossier et le planning ne sont pas touchés" aria-label=${'Ne plus partager ' + e.name} onClick=${() => edit(l => l.filter(q => q.id !== e.id), () => toast(`« ${e.name} » n’est plus proposé. Le planning n’est pas touché.`))}>Ne plus partager</button></li>`)}</ul>`}
    ${!sp && html`${!list.length && html`<p>Aucun dossier partagé.</p>`}<div class="end"><button type="button" class="btn pri" onClick=${close}>Fermer</button></div>`}<//>`;
}
// Ouvre le dialogue de partage d'un dossier de travail.
const openPubFor = sp => { ui.pubFor = sp; ui.dlg = 'pub'; paint(); };

/* ---------- tailles réglables ----------
   Une poignée entre deux zones : glisser, flèches du clavier, ou double-clic pour revenir à la taille d'origine. */
const sz = (k, def) => ui.prefs.size[k] || def;
// Règle la taille d'une zone (k) ; save : la mémorise.
function setSize(k, v, save) { const z = { ...ui.prefs.size }; if (v == null) delete z[k]; else z[k] = Math.round(v); ui.prefs = { ...ui.prefs, size: z }; if (save) S.idb.set('prefs', ui.prefs); paint(); }
// Poignée pour redimensionner une zone, à la souris ou au clavier.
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
// Interrupteur marche/arrêt ; mix : état mélangé (sélection multiple).
const Toggle = ({ on, set, label, mix }) => html`<button class=${'tog' + (on ? ' on' : mix ? ' mix' : '')} role="switch" aria-checked=${on} aria-label=${label} title=${label} onClick=${e => { e.stopPropagation(); set(!on); }}><i/></button>`;
/* Logo : tuile noire, ou claire sur fond sombre. Trois tâches et le trait d'aujourd'hui. */
const tile = dark => html`<rect width="64" height="64" rx="14" fill=${dark ? '#f2f4f6' : '#15181b'}/><rect x="10" y="14" width="26" height="9" rx="2" fill="#1d5fc4"/><rect x="20" y="27.5" width="32" height="9" rx="2" fill="#ffffff" stroke=${dark ? '#aeb7bf' : 'none'} stroke-width="1.2"/><rect x="30" y="41" width="24" height="9" rx="2" fill="#d3202e"/><rect x="31" y="8" width="3" height="48" fill=${dark ? '#15181b' : '#fff'}/>`;
// Tracé du mot « PlanWil » du logo.
const WORD = 'M80 49V15H97.7Q101.4 15 103.8 16.4Q106.3 17.7 107.5 20.2Q108.8 22.6 108.8 26Q108.8 29.4 107.5 31.9Q106.2 34.4 103.6 35.8Q101.1 37.2 97.4 37.2H87.4V49ZM87.4 31.1H96.5Q98.8 31.1 100 29.8Q101.3 28.4 101.3 26.1Q101.3 24.4 100.8 23.3Q100.2 22.2 99.2 21.6Q98.1 21 96.5 21H87.4ZM113.2 49V13.2H120V49ZM133.3 49.6Q132 49.6 130.5 49.3Q129.1 49 127.8 48.2Q126.5 47.5 125.7 46Q124.9 44.5 124.9 42.3Q124.9 39.5 126 37.7Q127.2 36 129.4 34.9Q131.6 33.9 134.7 33.5Q137.8 33.1 141.5 33.1V31.2Q141.5 30.1 141.1 29.2Q140.8 28.4 139.8 27.9Q138.9 27.4 137.3 27.4Q135.7 27.4 134.6 27.8Q133.6 28.2 133.2 28.8Q132.8 29.4 132.8 30.2V30.8H126.1Q126 30.5 126 30.3Q126 30.1 126 29.7Q126 27.4 127.4 25.8Q128.8 24.1 131.3 23.2Q133.9 22.3 137.2 22.3Q140.9 22.3 143.3 23.3Q145.8 24.2 147.1 26.1Q148.4 27.9 148.4 30.7V42.5Q148.4 43.4 148.9 43.8Q149.4 44.2 150.1 44.2H151.7V48.8Q151.2 49 150.2 49.3Q149.1 49.5 147.7 49.5Q146.2 49.5 145.1 49.1Q144 48.7 143.2 47.9Q142.5 47.2 142.2 46.1H141.9Q141 47.1 139.8 47.9Q138.6 48.7 137 49.1Q135.4 49.6 133.3 49.6ZM135.6 44.4Q137 44.4 138.1 44Q139.2 43.5 139.9 42.8Q140.7 42.1 141.1 41.1Q141.5 40 141.5 38.8V37.4Q138.7 37.4 136.6 37.8Q134.4 38.1 133.1 39Q131.8 39.9 131.8 41.5Q131.8 42.4 132.3 43.1Q132.7 43.7 133.6 44Q134.4 44.4 135.6 44.4ZM155.1 49V22.9H160.8L161.4 26.5H161.7Q162.6 25.2 163.9 24.3Q165.1 23.3 166.7 22.8Q168.3 22.3 170.2 22.3Q172.8 22.3 174.7 23.3Q176.6 24.2 177.7 26.3Q178.8 28.3 178.8 31.6V49H171.9V32.6Q171.9 31.4 171.6 30.5Q171.3 29.7 170.7 29.1Q170.2 28.5 169.3 28.3Q168.5 28 167.4 28Q165.9 28 164.7 28.8Q163.4 29.5 162.7 30.8Q162 32.1 162 33.8V49ZM191.2 49 182.2 15H190.1L195 35.3Q195.2 35.7 195.3 36.6Q195.5 37.5 195.6 38.4Q195.8 39.3 195.9 40.1H196.1Q196.2 39.5 196.3 38.8Q196.4 38.1 196.5 37.5Q196.6 36.8 196.7 36.2Q196.9 35.6 196.9 35.3L201.5 15H210.3L215.1 35.3Q215.2 35.8 215.4 36.6Q215.5 37.5 215.7 38.4Q215.8 39.3 215.9 40.1H216.1Q216.2 39.5 216.4 38.9Q216.5 38.2 216.6 37.6Q216.7 36.9 216.9 36.3Q217 35.7 217.1 35.3L222 15H229.1L220.2 49H211.7L206.7 28.1Q206.6 27.4 206.4 26.5Q206.2 25.6 206.1 24.7Q205.9 23.8 205.8 23.1H205.6Q205.5 23.8 205.4 24.7Q205.3 25.7 205.1 26.5Q204.9 27.4 204.8 28.1L199.8 49ZM232.8 19.1V13.2H239.6V19.1ZM232.8 49V22.9H239.6V49ZM246 49V13.2H252.9V49Z';
// Logo PlanWil (tuile et mot).
const Logo = ({ h = 30, dark }) => html`<svg width=${h * 253 / 64} height=${h} viewBox="0 0 253 64" role="img" aria-label="PlanWil">${tile(dark)}<path d=${WORD} fill="currentColor"/></svg>`;
// Ouvre un menu contextuel sous le bouton cliqué.
const openMenu = (e, kind, data) => { const r = e.currentTarget.getBoundingClientRect(); ui.menu = { kind, data, x: r.left, y: r.bottom + 4, up: r.top }; paint(); };

/* ---------- dessin du planning (écran et export) ---------- */
/* Axe du temps. Les jours de semaine non travaillés peuvent être masqués : les positions se comptent alors en jours visibles. */
function axis(a, b, px, days) {
  const n = days.length, pre = [0, 1, 2, 3, 4, 5, 6, 7].map(k => days.filter(x => x < k).length), I = d => Math.floor((d + 3) / 7) * n + pre[E.dow(d)], i0 = I(a);
  const day = i => { i = Math.floor(i); const w = Math.floor(i / n); return w * 7 - 3 + days[i - w * n]; };
  return { a, b, px, n, i0, x: d => (I(d) - i0) * px, w: (s, e) => (I(e + 1) - I(s)) * px, W: (I(b + 1) - i0) * px, at: x => day(x / px + i0), shift: (d, k) => k ? day(I(d) + k) : d, plus: (d, k) => day(I(d) + k) };
}
// Jours de la semaine affichés : tous, ou seulement les jours travaillés si l'option est cochée.
const ALL7 = [0, 1, 2, 3, 4, 5, 6], visDays = d => ui.prefs.hide ? [...d.settings.workdays].sort() : ALL7;
// Graduations de l'échelle des dates selon le zoom : jours, semaines ou mois.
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
// Échelle des dates en haut du planning.
const Scale = ({ r, px, cal, win }) => {
  const { top, bot } = ticks(r, px), T = E.today(), vis = k => !win || (k.x + k.w > win[0] && k.x < win[1]);
  return html`<g>${bot.filter(vis).map(k => html`<g key=${'b' + k.d}>${k.k && !cal.isWork(k.d) ? html`<rect x=${k.x} y="22" width=${k.w} height="22" fill=${K.off}/>` : ''}${k.d === T && k.k ? html`<rect x=${k.x + 1} y="23" width=${k.w - 2} height="20" rx="3" fill=${K.accent}/>` : ''}
    <line x1=${k.x + .5} x2=${k.x + .5} y1="22" y2="44" stroke=${K.line}/><text class="num" x=${k.k ? k.x + k.w / 2 : k.x + 5} y="38" text-anchor=${k.k ? 'middle' : 'start'} font-size="12" fill=${k.d === T && k.k ? K.onacc : k.k && !cal.isWork(k.d) ? K.faint : K.soft}>${k.t}</text></g>`)}
    ${top.filter(vis).map(k => html`<g key=${'t' + k.d}><line x1=${k.x + .5} x2=${k.x + .5} y1="0" y2="44" stroke=${K.tick}/><text class="num" x=${Math.max(k.x + 6, win ? Math.min(win[2] + 6, k.x + k.w - meas(k.t) - 12) : 0)} y="15" font-size="13" font-weight="600" fill=${K.ink}>${k.t}</text></g>`)}
    <line x1="0" x2=${r.W} y1="43.5" y2="43.5" stroke=${K.line}/></g>`;
};
/* Moyen indisponible : les mêmes rayures que sur la bande, en gris. [fond, rayure] */
const shutCol = () => K.dark ? [mix(K.faint, .2), mix(K.faint, .5)] : [mix(K.faint, .13), mix(K.faint, .48)], shutBg = () => { const [a, b] = shutCol(); return `repeating-linear-gradient(135deg, ${b} 0 2px, ${a} 2px 7px)`; };
// Fond du planning : week-ends, fériés, indisponibilités, trait d'aujourd'hui.
/* Info-bulle d'un jour du planning, au survol du fond (hors barres) : pourquoi il n'est pas travaillé (week-end, férié, pont,
   jour ajouté dans les réglages) et si le moyen est indisponible. Rien pour un jour ordinaire. */
function dayTip(e) {
  if (!scEl || !ui.r || e.target.closest('.cells,.hl,.tip')) return null; const bx = scEl.getBoundingClientRect(), x = e.clientX - bx.left - tableW; if (x < 0) return null;
  const d = rep.doc, cal = E.calendar(d.settings), day = ui.r.at(x + scEl.scrollLeft), h = cal.hol(day), iso = E.toISO(day), xt = (d.settings.extra || []).find(k => k.d === iso), shut = E.closuresOf(d).filter(c => c.start <= day && day <= c.end), l = [];
  if (h === 'Pont') l.push('Pont : jour travaillé seul entre un jour férié et un jour non travaillé (option des réglages)');
  else if (xt) l.push((xt.label || 'Jour non travaillé') + ' : jour non travaillé ajouté dans les réglages');
  else if (h) l.push(h + ' : jour férié' + (d.settings.hcal && d.settings.hcal !== 'fr' ? ' (' + E.HCALS[d.settings.hcal] + ')' : ''));
  else if (!cal.isWork(day)) l.push('Jour non travaillé chaque semaine (Réglages, Semaine de travail)');
  for (const c of shut) l.push(`${d.resource.name} indisponible : ${c.c.label || 'sans motif'}, du ${fmt(c.start)} au ${fmt(c.end)}`);
  return l.length ? { id: 'j' + day, b: fmt(day, 'l'), l: l[0], m: l.slice(1).join(' ; ') } : null;
}
const Back = ({ r, px, cal, h, dark, win }) => {
  const out = [], T = r.x(E.today()), half = r.w(E.today(), E.today()) / 2; let a = r.a, b = r.b;
  if (win) { a = Math.max(a, r.at(win[0])); b = Math.min(b, r.at(win[1])); }
  if (px >= 5) for (let d = a; d <= b; d++) if (!cal.isWork(d)) { let n = d; while (n + 1 <= b && !cal.isWork(n + 1)) n++; if (r.w(d, n) > 0) out.push(html`<rect key=${d} x=${r.x(d)} y="0" width=${r.w(d, n)} height=${h} fill=${dark ? K.railoff : K.off}/>`); d = n; }
  if (!dark) for (const c of E.closuresOf(D())) { const s = Math.max(a, c.start), e = Math.min(b, c.end); if (e >= s && r.w(s, e) > 0) out.push(html`<rect key=${'c' + c.c.id} class="indis" x=${r.x(s)} y="0" width=${r.w(s, e)} height=${h} fill="url(#hg)"/>`); }      // le moyen est indisponible
  if (r.n < 7 && px >= 5) for (let d = a - E.dow(a) + 7; d <= b; d += 7) out.push(html`<line key=${'w' + d} x1=${r.x(d) + .5} x2=${r.x(d) + .5} y1="0" y2=${h} stroke=${dark ? K.railoff : K.line}/>`);
  if (!dark) ticks(r, px).top.forEach(k => out.push(html`<line key=${'m' + k.d} x1=${k.x + .5} x2=${k.x + .5} y1="0" y2=${h} stroke=${K.line}/>`));
  out.push(html`<rect key="now" x=${T + half - 1} y="0" width="2" height=${h} fill=${dark ? K.railnow : K.ink} opacity=${dark ? .9 : .7}/>`); return html`<g pointer-events="none">${out}</g>`;
};
// Motifs SVG communs (hachures des indisponibilités et des réservations à confirmer).
const Defs = () => html`<defs><pattern id="hc" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#fff" opacity=".35"/><rect width="4" height="8" fill=${K.bad}/></pattern><pattern id="hg" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill=${shutCol()[0]}/><rect width="2" height="7" fill=${shutCol()[1]}/></pattern><pattern id="hx" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill=${K.faint} opacity=".28"/><rect width="2" height="7" fill=${K.faint}/></pattern><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" fill=${K.soft}/></marker><marker id="arh" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" fill=${K.accent}/></marker><marker id="arc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L8,4L0,8z" fill=${K.crit}/></marker></defs>`;
// Coupe un texte avec « … » pour qu'il tienne dans une largeur.
const cut = (s, w) => { if (meas(s) <= w) return s; let n = s.length; while (n > 1 && meas(s.slice(0, n) + '…') > w) n--; return n > 1 ? s.slice(0, n) + '…' : ''; };

/* Sans la colonne des noms : place d'un nom qui déborderait à droite. À gauche de la barre, sinon dessus, sinon coupé */
const nameAt = (r, x, w, tw, gap, on = true) => !r.nb || (on && tw + 14 < w) || x + w + gap + tw <= r.W ? null : x - 10 - tw >= 0 ? { x: x - 10, a: 'end' } : w > 44 ? { x: x + 7, n: w - 12, on: true } : { x: x + w + gap, n: Math.max(0, r.W - x - w - gap) };
// Barre d'une activité : couleur, avancement, conflit, sélection, chemin critique, poignées de déplacement et de durée.
function Bar({ p, t, r, px, y, cal, bad, sel, inter, label, next, crit }) {
  if (!alive(r, E.E(cal, t), E.S(t))) return null; const s = E.S(t), x = r.x(s), c = col(p), hot = sel ? ' sel' : '', tgt = ui.drag && ui.drag.over === t.id ? ' target' : '';
  if (t.dur === 0) { const cx = x + px - Math.min(7, px / 2), cy = y + 17; const ent = E.milKind(t) === 'in', ml = (label || t.name) + '  ' + fmt(s, 's'), at = nameAt(r, cx, 0, meas(ml), 20, false) || { x: cx + 20 }; return html`<g class=${'b' + hot + tgt} data-t=${t.id}>${milDraw(t, ent ? 'in' : 'out', cx, cy, 8, { cls: 'bar shape', h: 'move', stroke: sel ? K.ink : null, sw: sel ? 2.5 : null })}<text x=${at.a ? at.x - 6 : at.x} y=${cy + 4} font-size="12" text-anchor=${at.a} fill=${K.ink} pointer-events="none">${at.n != null ? cut(ml, at.n) : ml}</text>${inter && html`<circle class="knob" data-h="link" cx=${cx + 12} cy=${cy} r="4.5" fill=${K.paper} stroke=${K.accent} stroke-width="2"/>`}</g>`; }
  const w = Math.max(3, r.w(s, E.E(cal, t))), m = t.moyen, pv = m && !!t.prov, full = label || t.name || 'Sans nom', tight = next != null && meas(full) + 14 >= w && x + w + 22 + meas(full) > r.x(next), at = nameAt(r, x, w, meas(full), 16), L = at && at.n != null ? cut(full, at.n) : tight ? cut(full, w - 12) : full, inside = at ? !!at.on : tight || meas(L) + 14 < w;   // next : début de la barre suivante sur la même ligne
  return html`<g class=${'b' + hot + tgt} data-t=${t.id}>
    ${crit && html`<rect x=${x} y=${y + 2} width=${w} height="4" rx="1" fill=${K.crit} pointer-events="none"/>`}${m && html`<rect x=${x} y=${y + 27} width=${w} height="3" fill=${K.mark} opacity=${pv ? .35 : null} pointer-events="none"/>`}
    <rect class="bar shape" data-h="move" x=${x + .75} y=${y + 6.75} width=${Math.max(2, w - 1.5)} height="19" rx="3" fill=${pv ? mix(c, K.tint * .6) : m ? c : mix(c, K.tint)} stroke=${bad ? K.bad : sel ? K.ink : c} stroke-width=${bad || sel ? 2.5 : pv ? 1.5 : 1} stroke-dasharray=${pv ? '5 3' : null}/>
    ${t.done > 0 && html`<rect x=${x + 2} y=${y + 21.5} width=${r.lo ? Math.max(0, Math.min(x + w - 2, r.raw.x(s) + 2 + (r.raw.w(s, E.E(cal, t)) - 4) * t.done / 100) - x - 2) : Math.max(0, (w - 4) * t.done / 100)} height="3" rx="1" fill=${m && !pv ? txt(p) : c} opacity=${m && !pv ? .85 : 1} pointer-events="none"/>`}
    <text x=${at ? at.x : inside ? x + 7 : x + w + 16} y=${y + (t.done > 0 && inside ? 18 : 20.5)} font-size="12" text-anchor=${at && at.a} fill=${inside && m && !pv ? txt(p) : K.ink} pointer-events="none">${L}</text>
    ${inter && html`<rect class="hz" data-h="size" x=${x + w - Math.min(7, w / 3)} y=${y + 5} width=${Math.min(7, w / 3) + 3} height="22" fill="transparent"/><circle class="knob" data-h="link" cx=${x + w + 8} cy=${y + 16} r="4.5" fill=${K.paper} stroke=${K.accent} stroke-width="2"/>`}</g>`;
}
/* Macro-activité : un crochet ; repliée, elle garde la trace de l'occupation du moyen et des conflits */
function Macro({ q, r, px, y, cal, badIds, sel, inter, crit }) {
  if (!alive(r, E.E(cal, q.t), E.S(q.t))) return null; const { p, t } = q, n = q.lvl || 0, x = r.x(E.S(t)), w = Math.max(6, r.w(E.S(t), E.E(cal, t))), g = Math.min(6, w / 3), bad = q.folded && q.kids.some(k => badIds.has(k.id)), tgt = ui.drag && ui.drag.over === t.id ? ' target' : '', full = (t.name || 'Sans nom') + (q.folded ? ` (${q.desc.length})` : ''), at = nameAt(r, x, w, boldW(full), 16, false);
  return html`<g class=${'b' + (sel ? ' sel' : '') + tgt} data-t=${t.id}><path class="bar shape" data-h="move" d=${`M${x},${y + 9}h${w}v14l${-g},-6h${-(w - 2 * g)}l${-g},6z`} fill=${macol(p, n)} stroke=${bad ? K.bad : sel ? K.ink : col(p)} stroke-width=${bad || sel ? 2.5 : 1}/>
    ${crit && html`<rect x=${x} y=${y + 4} width=${w} height="4" rx="1" fill=${K.crit} pointer-events="none"/>`}${q.folded && q.kids.filter(k => k.moyen && k.dur).map(k => html`<rect key=${k.id} x=${r.x(E.S(k))} y=${y + 27} width=${r.w(E.S(k), E.E(cal, k))} height="3" fill=${badIds.has(k.id) ? K.bad : K.mark} pointer-events="none"/>`)}
    <text x=${at ? at.x : x + w + 16} y=${y + (at && at.on ? 27 : 20.5)} font-size="12" font-weight="600" text-anchor=${at && at.a} fill=${K.ink} pointer-events="none">${at && at.n != null ? cut(full, at.n / 1.08) : full}</text>${inter && html`<circle class="knob" data-h="link" cx=${x + w + 8} cy=${y + 16} r="4.5" fill=${K.paper} stroke=${K.accent} stroke-width="2"/>`}</g>`;
}
// Liens entre activités (flèches), dessinés selon leur type.
function Links({ rows, r, px, cal, inter, hot }) {
  const pos = new Map(); rows.forEach((q, i) => { if (q.t) { const o = { t: q.t, y: i * RH + 16 }; pos.set(q.t.id, o); if (q.folded) q.desc.forEach(k => pos.set(k.id, o)); } }); const out = [], done = new Set(), all = rows.flatMap(q => q.t ? [q.t, ...(q.folded ? q.desc : [])] : []), rowP = new Map(rows.flatMap(q => q.t ? [q.t, ...(q.folded ? q.desc : [])].map(t => [t.id, q.p]) : []));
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
    out.push(html`<g key=${b.t.id + l.id} class=${real ? 'lk' : ''} pointer-events=${real ? null : 'none'} data-l=${l.id} data-to=${b.t.id}>${inter && html`<path d=${d} fill="none" stroke="transparent" stroke-width="9"/>`}<path d=${d} fill="none" stroke=${h ? K.accent : ck || l.off ? K.crit : K.soft} stroke-width=${h || ck ? 2.5 : l.off ? 2 : 1.3} stroke-dasharray=${l.off ? '5 4' : null} marker-end=${h ? 'url(#arh)' : ck || l.off ? 'url(#arc)' : 'url(#ar)'}/></g>`);
  } return html`<g>${out}</g>`;
}
/* Repères de liens vers un projet qui n'est pas affiché : à gauche ce qu'on attend, à droite ce qui nous attend */
function ExtMarks({ rows, r, px, cal, d }) {
  const ext = extOf(d), vis = new Set(rows.flatMap(q => q.t ? [q.t.id, ...(q.desc || []).map(k => k.id)] : [])), out = [];
  rows.forEach((q, i) => { if (!q.t) return; const ts = q.folded ? [q.t, ...q.desc] : [q.t], x0 = r.x(E.S(q.t)), x1 = r.x(E.E(cal, q.t) + 1), mil = q.t.dur === 0 ? x1 - Math.min(7, px / 2) : null;
    [['in', mil != null ? mil - 9 : x0, -1], ['out', mil != null ? mil + 9 : x1, 1]].forEach(([k, x, s]) => { const m = new Map(); ts.forEach(t => ((ext.get(t.id) || {})[k] || []).forEach(o => { if (!vis.has(o.id)) m.set(o.id, o); })); [...m.values()].slice(0, 4).forEach((o, n) => out.push(html`<rect key=${q.t.id + k + o.id} class="xl" data-go=${o.id} data-k=${k} x=${x - 6 + s * n * 10} y=${i * RH + 2} width="12" height="12" rx="3.5" fill=${col(o.p)} stroke=${K.paper} stroke-width="2"/>`)); }); });
  return html`<g>${out}</g>`;
}
// Réunit les périodes de conflit qui se touchent ou se chevauchent.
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
const macOf = (p, t) => t.parent && ixOf(p).ups(t).reverse().find(u => !ui.det.has(u.id)) || null;      // la plus haute macro dont le détail est fermé
// Vue du moyen : réunit les réservations d'une même macro-activité qui se suivent en une seule barre.
function byMacro(cal, bk) { const out = [], last = new Map(); for (const b of bk) { const m = macOf(b.p, b.t), l = m && last.get(m.id); if (!m) out.push(b); else if (l && l.prov === b.prov && b.start <= cal.next(l.end + 1)) { l.end = Math.max(l.end, b.end); l.kids.push(b.t); } else { const n = { p: b.p, t: m, kids: [b.t], start: b.start, end: b.end, prov: b.prov, grp: true }; last.set(m.id, n); out.push(n); } } return out; }
// Macro-activités qui contiennent des activités occupant le moyen.
const laneMacros = p => { const ix = ixOf(p), s = new Set(p.tasks.filter(t => t.moyen && t.dur).flatMap(ix.ups)); return p.tasks.filter(t => s.has(t)); };
// Ouvre ou ferme le détail de macro-activités dans la vue du moyen.
const detail = (...ids) => { const open = ids.some(i => !ui.det.has(i)); ids.forEach(i => open ? ui.det.add(i) : ui.det.delete(i)); paint(); };
// Barres d'un projet dans la vue du moyen : activités seules, ou réunies sous leur macro.
function laneItems(cal, p) {
  const ix = ixOf(p), ms = laneMacros(p).filter(t => !t.parent).map(t => { const kids = ix.leaves(t).filter(k => k.moyen && k.dur).sort((x, y) => E.S(x) - E.S(y)); return { t, kids, start: E.S(kids[0]), end: Math.max(...kids.map(k => E.E(cal, k))) }; });
  return [...ms, ...p.tasks.filter(t => t.moyen && t.dur && !t.parent).map(t => ({ t, start: E.S(t) }))].sort((x, y) => x.start - y.start);
}
/* Répartit les barres d'un projet sur autant de lignes qu'il faut pour que tous les noms soient lisibles.
   Pendant un glisser, la répartition ne change pas : les lignes ne sautent pas sous la souris. */
const packMemo = new Map();
// Nom d'une macro dans la vue du moyen (avec ▸ ou ▾) ; boldW : largeur approchée d'un texte en gras.
const grpName = t => (ui.det.has(t.id) ? '▾ ' : '▸ ') + (t.name || 'Sans nom'), boldW = s => meas(s) * 1.08;
// Répartit les barres d'un projet de la vue du moyen sur plusieurs lignes pour que les noms restent lisibles.
function laneRows(d, cal, p) {
  const l = laneItems(cal, p); if (!l.length) return [[]]; const r = axis(l[0].start, Math.max(...l.map(g => g.kids ? g.end : E.E(cal, g.t))), ui.px, visDays(d)), rows = [], ends = [], old = ui.preview && packMemo.get(p.id), now = new Map();
  for (const g of l) {
    const x = r.x(g.start), w = r.w(g.start, g.kids ? g.end : E.E(cal, g.t)), w0 = g.kids ? r.w(E.S(g.kids[0]), E.E(cal, g.kids[0])) : w, t = g.kids ? boldW(grpName(g.t)) : meas(g.t.name || 'Sans nom'), end = x + w + (t + 14 < w0 ? 0 : t + 24);
    let i = old && old.has(g.t.id) ? old.get(g.t.id) : ends.findIndex(e => e <= x); if (i < 0) i = rows.length; while (rows.length <= i) { rows.push([]); ends.push(-1e9); }
    rows[i].push(g); ends[i] = Math.max(ends[i], end); now.set(g.t.id, i);
  }
  if (!ui.preview) packMemo.set(p.id, now); return rows;
}
// Barre d'une macro-activité réunie dans la vue du moyen ; un clic ouvre son détail.
function Grp({ p, g, r, y, cal, badIds }) {
  const runs = []; for (const k of g.kids) { const l = runs[runs.length - 1], s = E.S(k), e = E.E(cal, k), b = badIds.has(k.id); if (l && l.v === !!k.prov && s <= cal.next(l.e + 1)) { l.e = Math.max(l.e, e); l.b = l.b || b; } else runs.push({ s, e, b, v: !!k.prov }); }
  while (runs.length && !alive(r, runs[0].e)) runs.shift(); while (runs.length && !alive(r, runs[runs.length - 1].e, runs[runs.length - 1].s)) runs.pop(); if (!runs.length) return null; const c = col(p), x = r.x(g.start), w = r.w(g.start, g.end), w0 = r.w(runs[0].s, runs[0].e), full = r.nb ? g.t.name || 'Sans nom' : grpName(g.t), in0 = boldW(full) + 14 < w0, at = in0 ? null : nameAt(r, x, w, boldW(full), 12, false), inside = at ? !!at.on : in0;
  return html`<g class="b mg" data-t=${g.t.id} data-g="1">${runs.length > 1 && html`<line x1=${x} x2=${x + w} y1=${y + 16} y2=${y + 16} stroke=${c} stroke-width="2" stroke-dasharray="3 3"/>`}<rect data-h="move" x=${x} y=${y + 6} width=${w} height="20" fill="transparent"/>
    ${runs.map(u => html`<g key=${u.s}><rect x=${r.x(u.s)} y=${y + 27} width=${r.w(u.s, u.e)} height="3" fill=${K.mark} pointer-events="none"/><rect class="bar shape" data-h="move" x=${r.x(u.s) + .75} y=${y + 6.75} width=${Math.max(2, r.w(u.s, u.e) - 1.5)} height="19" rx="3" fill=${u.v ? mix(c, K.tint * .6) : c} stroke=${u.b ? K.bad : c} stroke-width=${u.b ? 2.5 : u.v ? 1.5 : 1} stroke-dasharray=${u.v ? '5 3' : null}/></g>`)}
    <text x=${at ? at.x : inside ? x + 7 : x + w + 12} y=${y + 20.5} font-size="12" font-weight="600" text-anchor=${at && at.a} fill=${inside && !runs[0].v ? txt(p) : K.ink} pointer-events="none">${at && at.n != null ? cut(full, (at.on ? w0 - 12 : at.n) / 1.08) : full}</text></g>`;
}
/* Configuration du moyen au fil du temps, sous le rail de la vue du moyen : il reste dans une configuration jusqu'à la suivante ; une tâche de changement est rayée */
const laneOn = d => (d.resource.confs || []).length > 0 && d.projects.some(p => p.tasks.some(t => t.moyen && t.dur && t.conf));      // bande des configurations sous la frise du moyen
// Bande des configurations sous la frise du moyen : une couleur par configuration, tâches de changement rayées.
function ConfLane({ d, cal, r, y, h }) {
  const seg = confSegs(d, cal);
  return html`<g class="clane" aria-label="Configuration du moyen">${seg.filter(q => alive(r, q.e, q.s)).map(q => { const x = r.x(q.s), w = Math.max(2, r.x(q.e + 1) - x), c = confCol(q.k); return html`<g key=${q.s + q.k}><rect x=${x} y=${y + 1} width=${w} height=${h - 3} rx="2" fill=${c} opacity=${q.f ? .55 : 1}/>${q.f && html`<rect x=${x} y=${y + 1} width=${w} height=${h - 3} fill="url(#hg)" opacity=".7"/>`}<text x=${x + 5} y=${y + h - 5} font-size="11" font-weight="600" fill="#15181b" pointer-events="none">${cut(q.f ? `${confN(q.f)} → ${confN(q.k)}` : confN(q.k), w - 8)}</text><title>${q.f ? `Changement : ${confN(q.f)} → ${confN(q.k)}` : `En configuration ${confN(q.k)}`}</title></g>`; })}</g>`;
}
/* Le rail : qui occupe le moyen, et quand. Présent dans toutes les vues. */
function Rail({ d, cal, conf, r, px, h: H, focus, sel, inter }) {
  const lane = laneOn(d), h = lane ? H - 17 : H;
  const bk = ui.view === 'moyen' ? byMacro(cal, E.bookings(cal, d)) : E.bookings(cal, d), bars = []; let i = 0;
  while (i < bk.length) {                                     // réservations qui se chevauchent : réparties en hauteur
    let j = i, end = bk[i].end, lanes = []; const grp = [];
    while (j < bk.length && bk[j].start <= end) { let k = lanes.findIndex(e => e < bk[j].start); if (k < 0) k = lanes.length; lanes[k] = bk[j].end; grp.push([bk[j], k]); end = Math.max(end, bk[j].end); j++; }
    grp.forEach(([b, k]) => bars.push({ b, y: 5 + k * (h - 10) / lanes.length, h: (h - 10) / lanes.length - (lanes.length > 1 ? 1 : 0) })); i = j;
  }
  return html`<g><rect width=${r.W} height=${H} fill=${K.rail}/><${Back} r=${r} px=${px} cal=${cal} h=${H} dark/>${lane && html`<${ConfLane} d=${d} cal=${cal} r=${r} y=${h} h=${H - h}/>`}
    ${E.closuresOf(d).filter(c => alive(r, c.end, c.start)).map(c => html`<g key=${c.c.id}><rect x=${r.x(c.start)} y="3" width=${r.w(c.start, c.end)} height=${h - 6} fill="url(#hx)"/><text x=${r.x(c.start) + 6} y=${h / 2 + 4} font-size="12" fill="#fff" pointer-events="none">${cut(c.c.label || 'Indisponible', r.w(c.start, c.end) - 10)}</text></g>`)}
    ${bars.filter(q => alive(r, q.b.end, q.b.start)).map(({ b, y, h: bh }) => { const x = r.x(b.start), w = r.w(b.start, b.end), dim = focus && !focus.includes(b.p.id), L = focus && focus.length === 1 && !dim ? b.t.name : b.p.name + (h > 50 ? ' : ' + b.t.name : ''), lab = h > 50 && !focus ? bandText(b, w - 12, Math.floor((bh - 4) / 14), (bars.filter(q => q.b !== b && q.b.start > b.end && q.y < y + bh && q.y + q.h > y).map(q => q.b.start).concat(E.closuresOf(d).filter(c => c.end > b.end).map(c => c.start)).reduce((m, s) => Math.min(m, r.x(s)), 1e9)) - x - w) : null; return html`<g key=${b.t.id + '-' + b.start} class=${'b' + (sel === b.t.id ? ' sel' : '') + (b.grp ? ' mg' : '')} data-t=${b.t.id} data-g=${b.grp ? 1 : null} opacity=${dim ? .62 : 1}><rect class="bar shape" data-h="move" x=${x + 1} y=${y} width=${Math.max(2, w - 2)} height=${bh} rx="3" fill=${b.prov ? blend(col(b.p), K.rail, .3) : col(b.p)} stroke=${sel === b.t.id ? '#fff' : b.prov ? blend(col(b.p), '#ffffff', .6) : 'none'} stroke-width=${b.prov ? 1.5 : 2} stroke-dasharray=${b.prov ? '5 3' : null}/>${lab ? lab.l.map((s, k) => html`<text key=${'l' + k} x=${lab.out ? x + w + 5 : x + 7} y=${y + bh / 2 + 4 + (k - (lab.l.length - 1) / 2) * 14} font-size="12" fill=${lab.out || b.prov ? '#fff' : txt(b.p)} pointer-events="none">${s}</text>`) : bh > 12 && html`<text x=${x + 7} y=${y + bh / 2 + 4} font-size="12" fill=${b.prov ? '#fff' : txt(b.p)} pointer-events="none">${cut(L, w - 12)}</text>`}${inter && !b.grp && html`<rect class="hz" data-h="size" x=${x + w - Math.min(7, w / 3)} y=${y} width=${Math.min(7, w / 3)} height=${bh} fill="transparent"/>`}</g>`; })}
    ${zones(conf).filter(c => alive(r, c.end, c.start)).map(c => html`<rect key=${c.start} x=${r.x(c.start)} y="1" width=${r.w(c.start, c.end)} height="5" fill="#ff4a59" pointer-events="none"/>`)}
    ${zones(conf).filter(c => alive(r, c.end, c.start)).map(c => html`<rect key=${c.start + 'h'} x=${r.x(c.start) + 1} y="5" width=${Math.max(0, r.w(c.start, c.end) - 2)} height=${h - 8} fill="none" stroke="#ff4a59" stroke-width="2" pointer-events="none"/>`)}</g>`;
}
// Barre de résumé d'un projet (du début à la fin de ses activités).
const Summary = ({ p, r, px, y, cal, d }) => { const s = isSub(d, p) ? E.span(cal, p) : spanOf(cal, shown(d).filter(q => q === p || q.parent === p.id)); if (!s || !alive(r, s.end, s.start)) return null; const x = r.x(s.start), w = r.w(s.start, s.end); return html`<g class="b" data-p=${p.id}><path class="bar" data-h="proj" d=${`M${x},${y + 11}h${w}v12l-5,-5h${-(w - 10)}l-5,5z`} fill=${col(p)}/></g>`; };

// Lignes du planning à dessiner : projets, macros, activités, lignes d'ajout, selon les replis et la vue.
function rowsOf(d) {
  if (ui.view === 'moyen') { const cal = E.calendar(d.settings), l = d.projects.filter(p => (!ui.oneP || p.id === ui.oneP) && p.tasks.some(t => t.moyen && t.dur)).flatMap(p => [...laneRows(d, cal, p).map((items, i) => ({ p, lane: true, items, more: i > 0, key: p.id + (i ? '~' + i : '') })), ...laneMacros(p).filter(m => !m.parent && ui.det.has(m.id)).flatMap((m, i, o) => { const ix = ixOf(p), lm = new Set(laneMacros(p)), out = [], add = u => ix.ch.get(u.id).filter(milOn).forEach(t => { const mac = ix.ch.has(t.id), folded = mac && !ui.det.has(t.id); out.push({ p, t, sub: o.length > 1 && u === m ? m.name : ' ', child: true, lvl: ix.ups(t).length, key: t.id, macro: mac, folded, kids: mac ? ix.leaves(t) : null, desc: mac ? E.desc(p, t.id) : null, det: lm.has(t) }); if (mac && !folded) add(t); }); add(m); return out; })]); return l.length && !ui.oneP ? [...l, { rate: true, key: 'rate' }] : l; }
  const cf = ui.view === 'conf' ? confSet() : null, of = (p, b = 0) => { const ix = ixOf(p), out = [];
    for (const t of p.tasks) { const u = ix.ups(t); if (u.some(x => ui.collapsed.has(x.id)) || (cf ? !cf.all.has(t.id) : !milOn(t))) continue; const macro = ix.ch.has(t.id); out.push({ p, t, key: t.id, lvl: u.length, base: b, child: !!t.parent, macro, kids: macro ? ix.leaves(t) : null, desc: macro ? E.desc(p, t.id) : null, folded: macro && ui.collapsed.has(t.id), ...(cf ? { ctx: !cf.hot.has(t.id), ok: cf.hot.has(t.id) && !cf.bad.has(t.id) } : {}) }); }
    if (ui.addAfter) { let i = -1, a = null; out.forEach((q, j) => { if (q.t.id === ui.addAfter) { i = j; a = q; } else if (a && ix.ups(q.t).some(u => u.id === ui.addAfter)) i = j; }); if (a) out.splice(i + 1, 0, { p, add: a.t.parent || p.id, after: a.t.id, base: b, lvl: a.lvl, key: 'ins' + a.t.id }); }
    if (ui.addTo === p.id) out.push({ p, add: p.id, base: b, lvl: 0, key: 'add' + p.id }); else if (ui.addTo) { let i = -1, n = 0; out.forEach((q, j) => { if (q.t.id === ui.addTo) n = q.lvl + 1; if (q.t.id === ui.addTo || ix.ups(q.t).some(u => u.id === ui.addTo)) i = j; }); if (i >= 0) out.splice(i + 1, 0, { p, add: ui.addTo, base: b, lvl: n, key: 'add' + ui.addTo }); } return out; };
  if (isList()) return shown(d).flatMap(p => { const s = isSub(d, p), b = s ? 1 : 0; if (s && ui.collapsed.has(p.parent)) return []; return [{ p, proj: true, base: b, key: p.id }, ...(ui.onlyP || ui.collapsed.has(p.id) ? [] : of(p, b)), ...(p.id === ui.view && !ui.onlyP && !ui.collapsed.has(p.id) && ui.addTo !== p.id ? [{ p, add: p.id, stay: true, base: b, lvl: 0, key: 'stay' + p.id }] : [])]; });
  const p = getP(d, ui.view); return p ? of(p) : [];
}
/* Simulation : position d'origine des activités déplacées */
function Ghosts({ rows, r, cal }) {
  if (!ui.sim) return null; const b = new Map(ui.sim.base.projects.flatMap(p => p.tasks.map(t => [t.id, t]))), out = [];
  rows.forEach((q, i) => { if (q.add || q.rate || q.proj || q.macro) return; for (const t of q.lane ? q.items.flatMap(g => g.kids || [g.t]) : [q.t]) { const o = b.get(t.id); if (!o || !o.dur || (o.start === t.start && o.dur === t.dur)) continue; out.push(html`<rect key=${t.id} x=${r.x(E.S(o)) + 1} y=${i * RH + 5} width=${Math.max(2, r.w(E.S(o), E.E(cal, o)) - 2)} height="22" rx="3" fill="none" stroke=${K.soft} stroke-width="1.5" stroke-dasharray="4 3"/>`); } });
  return html`<g pointer-events="none">${out}</g>`;
}
/* Part des jours ouvrés disponibles où le moyen est occupé, par semaine ou par mois */
let rateKey = [], rateVal = null;
// Taux d'occupation du moyen par semaine ou par mois.
function rates(d, cal, r, px) {
  const wk = px >= 7, k = [d, wk, r.a, r.b]; if (k.every((x, i) => x === rateKey[i])) return rateVal; const P = [];
  if (wk) for (let m = r.a - E.dow(r.a); m <= r.b; m += 7) P.push([m, m + 6]); else for (let m = r.a - E.parts(r.a).d + 1; m <= r.b;) { let n = m + 32; n -= E.parts(n).d - 1; P.push([m, n - 1]); m = n; }
  rateKey = k; return rateVal = E.usage(cal, d, P).filter(u => u.rate != null);
}
// Ligne du taux d'occupation.
const Rate = ({ d, r, px, y, cal }) => html`<g pointer-events="none">${rates(d, cal, r, px).map(u => { const a = Math.max(u.a, r.a), b = Math.min(u.b, r.b), x = r.x(a), w = r.w(a, b), h = Math.round(26 * u.rate), s = Math.round(u.rate * 100) + ' %'; return w > 2 && html`<g key=${u.a}><rect x=${x + 1} y=${y + 4} width=${w - 2} height="26" fill=${K.off}/>${h > 0 && html`<rect x=${x + 1} y=${y + 30 - h} width=${w - 2} height=${h} fill=${K.accent} opacity=".38"/>`}${w > meas(s) + 4 && html`<text class="num" x=${x + w / 2} y=${y + 21.5} text-anchor="middle" font-size="12" fill=${u.used ? K.ink : K.soft}>${s}</text>`}</g>`; })}</g>`;
// L'activité est-elle sélectionnée (seule ou dans la sélection multiple) ?
const isSel = id => ui.sel && !ui.sel.link && (ui.sel.id === id || (ui.multi.has(id) && multi().includes(id)));
// Toutes les barres du planning, ligne par ligne.
const Bars = ({ rows, r, px, cal, badIds, inter, d }) => { const one = (q, i) => q.add ? null : q.rate ? html`<${Rate} key="rate" d=${d} r=${r} px=${px} y=${i * RH} cal=${cal}/>` : q.macro ? html`<${Macro} key=${q.key} crit=${critHas(q.p, q.t)} q=${q} r=${r} px=${px} y=${i * RH} cal=${cal} badIds=${badIds} sel=${inter && isSel(q.t.id)} inter=${inter}/>` : q.proj ? html`<${Summary} key=${'s' + q.key} p=${q.p} r=${r} px=${px} y=${i * RH} cal=${cal} d=${d}/>` : q.lane ? q.items.map(g => g.kids ? html`<${Grp} key=${g.t.id} p=${q.p} g=${g} r=${r} y=${i * RH} cal=${cal} badIds=${badIds}/>` : html`<${Bar} key=${g.t.id} crit=${critHas(q.p, g.t)} p=${q.p} t=${g.t} r=${r} px=${px} y=${i * RH} cal=${cal} bad=${badIds.has(g.t.id)} sel=${inter && isSel(g.t.id)} inter=${inter}/>`) : html`<${Bar} key=${q.t.id} crit=${critHas(q.p, q.t)} p=${q.p} t=${q.t} r=${r} px=${px} y=${i * RH} cal=${cal} bad=${badIds.has(q.t.id)} sel=${inter && isSel(q.t.id)} inter=${inter}/>`; return html`<g>${rows.map((q, i) => q.ctx ? html`<g key=${'x' + q.key} opacity=".42">${one(q, i)}</g>` : one(q, i))}</g>`; };
// L'activité est-elle sur le chemin critique de son projet ?
const critHas = (p, t) => { const c = critOf(p); return !!c && c.has(t.id); };
/* Symboles d'un jalon, tracés autour de 0 dans un carré de 16 ; que des segments, pour passer dans tous les exports. [nom, tracé, signe pour Excel : entrée, sortie] */
const poly = (n, r, r2 = r, a0 = -90) => 'M' + Array.from({ length: n }, (_, i) => { const a = (a0 + i * 360 / n) * Math.PI / 180, q = i % 2 ? r2 : r; return (q * Math.cos(a)).toFixed(2) + ',' + (q * Math.sin(a)).toFixed(2); }).join('L') + 'z', dot = (x, y, r) => 'M' + Array.from({ length: 10 }, (_, i) => (x + r * Math.cos(i * Math.PI / 5)).toFixed(2) + ',' + (y + r * Math.sin(i * Math.PI / 5)).toFixed(2)).join('L') + 'z';
// Symboles de jalon disponibles.
const SYMS = {
  losange: ['Losange', 'M-8,0L0,-8L8,0L0,8z', '◇', '◆'], rond: ['Rond', poly(24, 7.2), '○', '●'], carre: ['Carré', 'M-6.5,-6.5L6.5,-6.5L6.5,6.5L-6.5,6.5z', '□', '■'], triangle: ['Triangle', 'M0,-7.5L8,6.5L-8,6.5z', '△', '▲'], bas: ['Triangle vers le bas', 'M0,7.5L8,-6.5L-8,-6.5z', '▽', '▼'], hexagone: ['Hexagone', poly(6, 8), '⬡', '⬢'], etoile: ['Étoile', poly(10, 8.8, 3.8), '☆', '★'],
  drapeau: ['Drapeau', 'M-6,-8L7.5,-4L-3.5,0L-3.5,8L-6,8z', '⚐', '⚑'], fleche: ['Flèche', 'M-8,-3L1,-3L1,-7.5L8.5,0L1,7.5L1,3L-8,3z', '➔', '➔'], entree: ['Arrivée', 'M-2.5,-8L2.5,-8L2.5,-2.5L6.5,-2.5L0,4L-6.5,-2.5L-2.5,-2.5zM-8,5.5L8,5.5L8,8L-8,8z', '⤓', '⤓'], sortie: ['Départ', 'M0,-8L6.5,-1.5L2.5,-1.5L2.5,4L-2.5,4L-2.5,-1.5L-6.5,-1.5zM-8,5.5L8,5.5L8,8L-8,8z', '⤒', '⤒'],
  camion: ['Camion', 'M-8.5,-6L1.5,-6L1.5,3L-8.5,3zM2.8,-3L6,-3L8.5,0L8.5,3L2.8,3z' + dot(-5, 5, 2.3) + dot(5, 5, 2.3), '⛟', '⛟'], colis: ['Colis', 'M-7.5,-7L7.5,-7L7.5,-3L-7.5,-3zM-6.5,-1.6L6.5,-1.6L6.5,7L-6.5,7z', '▣', '▣'], porte: ['Passage (gate)', 'M-8,-7L-5,-7L-5,8L-8,8zM5,-7L8,-7L8,8L5,8zM-4,-5L4,-5L4,-2L-4,-2zM-4,1L4,1L4,4L-4,4z', '⌗', '⌗'], document: ['Document', 'M-6,-8L2,-8L6,-4L6,8L-6,8z', '▯', '▮'], usine: ['Usine', 'M-8,8L-8,-1.5L-3,-5.5L-3,-1.5L2,-5.5L2,-1.5L4,-1.5L4,-8L7,-8L7,8z', '⌂', '⌂'],
  coche: ['Coche', 'M-8,0L-5,-3L-2,0L5,-7L8,-4L-2,6z', '✓', '✔'], plus: ['Croix', 'M-2.5,-8L2.5,-8L2.5,-2.5L8,-2.5L8,2.5L2.5,2.5L2.5,8L-2.5,8L-2.5,2.5L-8,2.5L-8,-2.5L-2.5,-2.5z', '✚', '✚'], eclair: ['Éclair', 'M2,-8.5L-6,1.5L-1,1.5L-2,8.5L6,-2L1,-2z', '↯', '↯'], sablier: ['Sablier', 'M-6,-8L6,-8L1.5,0L6,8L-6,8L-1.5,0z', '⧖', '⧗']
}, EMOJIS = ['📦', '🚚', '✈️', '🚢', '🏭', '🔧', '🧪', '🔬', '📄', '📐', '🤝', '📝', '✅', '🏁', '🚩', '🎯', '🔒', '🔔', '⚠️', '💶', '📅', '🚀', '🏆', '❄️'];
// Symbole d'un jalon : un tracé de SYMS, ou un texte court (emoji, « G2 »).
const symKey = t => t.sym && t.sym[0] === ':' && SYMS[t.sym.slice(1)] ? t.sym.slice(1) : 'losange', symText = t => t.sym && t.sym[0] !== ':' ? t.sym : '', isWord = x => /^[\p{L}\p{N}]+$/u.test(x), milChar = t => symText(t) || SYMS[symKey(t)][E.milKind(t) === 'in' ? 2 : 3];
/* Un emoji, ou deux lettres ou chiffres (« G2 ») */
const symIn = x => { const g = [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(x.trim())].map(q => q.segment), w = g.slice(0, 2).join(''); return isWord(w) ? w : g[0] && g[0].length <= 24 ? g[0] : ''; };
/* Dessin centré en (cx, cy), de demi-taille s : vide pour une entrée, plein pour une sortie */
function milDraw(t, k, cx, cy, s, { cls, h, stroke, sw, op } = {}) {
  const x = symText(t), z = s / 8, ent = k === 'in'; if (x) return html`${cls && html`<rect class=${cls} data-h=${h} x=${cx - s - 2} y=${cy - s - 2} width=${2 * s + 4} height=${2 * s + 4} rx="4" fill="transparent" stroke=${stroke || 'transparent'} stroke-width="2"/>`}<text x=${cx} y=${cy + s * (isWord(x) ? .55 : .7)} font-size=${s * (isWord(x) ? (x.length > 1 ? 1.5 : 1.8) : 1.9)} font-weight=${isWord(x) ? 700 : 400} text-anchor="middle" fill=${K.mil} opacity=${op} pointer-events="none">${x}</text>`;
  const key = symKey(t), fine = !['losange', 'rond', 'carre', 'triangle', 'bas', 'hexagone'].includes(key), d = SYMS[key][1].replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${+(cx + a * z).toFixed(2)},${+(cy + b * z).toFixed(2)}`); return html`<path class=${cls} data-h=${h} d=${d} fill=${ent ? K.paper : K.mil} stroke=${stroke || (ent ? K.mil : K.ink)} stroke-width=${sw || (ent ? (fine ? 1.6 : 3) * Math.min(1, z + .1) : fine ? .6 : 1)} stroke-linejoin="round" opacity=${op}/>`;
}
/* Petit symbole devant le nom d'un jalon : vide pour une entrée, plein pour une sortie */
const IcoMil = ({ t, k = t ? E.milKind(t) : 'out' }) => html`<svg class="mili" width="15" height="15" viewBox="0 0 18 18" role="img" aria-label=${MIL[k]}><title>${MIL[k]}</title>${milDraw(t || {}, k, 9, 9, 7.5, { stroke: K.mil })}</svg>`;
// Identifiants des activités en conflit.
const badSet = conf => new Set(conf.flatMap(c => c.b ? [c.a.t.id, c.b.t.id] : [c.a.t.id]));

// Premier et dernier jour d'un ensemble de projets.
const spanOf = (cal, ps) => { const l = ps.map(p => E.span(cal, p)).filter(Boolean); return l.length ? { start: Math.min(...l.map(s => s.start)), end: Math.max(...l.map(s => s.end)) } : null; };
// Projets à mettre en avant pour cadrer la vue (null : tous).
const focusIds = d => ui.oneP ? [ui.oneP] : ui.view === 'conf' || ui.view === 'moyen' || ui.view === 'all' ? null : shown(d).map(p => p.id);
// Premier et dernier jour de tout le planning.
function extent(d, cal) { let a = Infinity, b = -Infinity; for (const p of d.projects) { const s = E.span(cal, p); if (s) { a = Math.min(a, s.start); b = Math.max(b, s.end); } } for (const c of E.closuresOf(d)) { a = Math.min(a, c.start); b = Math.max(b, c.end); } return a === Infinity ? null : { a, b }; }
// Fenêtre de temps affichée et conversion jour ↔ position (r.x, r.w).
function range(d, cal, width) {
  const T = E.today(), x = extent(d, cal) || { a: T, b: T }; let a = Math.min(x.a, T) - 21; a -= E.dow(a); if (ui.r0 != null) a = Math.min(a, ui.r0); 
  let b = Math.max(x.b, T) + 70; const days = visDays(d); b = Math.max(b, axis(a, b, ui.px, days).plus(a, Math.ceil(width / ui.px))); return axis(a, b, ui.px, days);
}

/* ---------- export image / impression ---------- */
/* ---------- export ----------
   Les choix par défaut viennent des Réglages (propres au poste) ; la fenêtre Exporter permet de les changer pour une fois. */
const EXP0 = { logo: true, date: true, user: true, links: true, crit: false, legend: true, mil: true, today: false, split: true, band: false, tpl: '', lay: '', tplKeep: false, detail: 'ecran', scale: 'ecran', paper: 'A4 landscape', foot: '' };
/* Nom écrit dans les fichiers exportés : seulement si l'option « Nom de la personne » est cochée */
const sign = () => expPrefs().user ? me : '';
// Réglages d'export : valeurs par défaut complétées par les préférences.
const expPrefs = () => ({ ...EXP0, ...(ui.prefs.exp || {}) });
// Formats de papier : nom et zone imprimable en millimètres.
const PAPERS = { 'A4 landscape': ['A4 paysage', 281, 188], 'A4 portrait': ['A4 portrait', 194, 275], 'A3 landscape': ['A3 paysage', 404, 275], 'A3 portrait': ['A3 portrait', 281, 398] };
/* Le dernier export est retenu : contenu et mise en page pour tous les plannings (exp) ; vue, période, titre et nom pour chaque planning (expLast) */
const expKey = () => ui.space ? ui.space.id : 'demo';
// Réglages proposés à l'ouverture d'un export : ceux du dernier export de ce type, adaptés à la vue.
function expStart(key = expKey()) {
  const p = expPrefs(), v = ui.view === 'conf' ? 'all' : ui.view, l = (ui.prefs.expLast || {})[key] || {}, lp = (l.pick || []).filter(id => getP(rep.doc, id)), known = l.view === 'moyen' || l.view === 'all' || (l.view === 'some' && (lp.length || v === 'some')) || !!getP(rep.doc, l.view);
  return { ...p, ...(ui.prefs.exp ? {} : { links: ui.prefs.links, crit: shown(rep.doc).some(critOn), mil: ui.prefs.mil.in || ui.prefs.mil.out }), view: known ? l.view : v, pick: known && l.view === 'some' && lp.length ? lp : v === 'some' ? [...ui.pick] : rep.doc.projects.map(p => p.id), from: l.from || '', to: l.to || '', title: known && l.title || '', name: l.name || me || '', common: l.common !== false, ...(key === 'multi' ? { split: !!l.split } : {}) };
}
// Mémorise les réglages d'un export pour la prochaine fois.
function expSave(o, k = expKey()) {
  const last = { ...(ui.prefs.expLast || {}) }; delete last[k]; last[k] = { view: o.view, ...(o.view === 'some' && o.pick ? { pick: o.pick } : {}), from: o.from, to: o.to, title: o.title.trim(), name: o.name.trim() === (me || '') ? '' : o.name.trim(), common: o.common, ...(k === 'multi' ? { split: o.split } : {}) }; const p0 = expPrefs();
  ui.prefs = { ...ui.prefs, expLast: Object.fromEntries(Object.entries(last).slice(-40)) }; setPref('exp', Object.fromEntries(Object.keys(EXP0).map(x => [x, k === 'multi' && x === 'split' ? p0[x] : o[x]])));
}
// Revient aux réglages d'export par défaut.
function expReset(k = expKey()) { const last = { ...(ui.prefs.expLast || {}) }; delete last[k]; ui.prefs = { ...ui.prefs, expLast: last }; setPref('exp', null); }
/* Le dessin lit l'état de l'écran : on le règle le temps de l'export, puis on le remet */
function withView(o, fn) {
  const keep = { view: ui.view, folds: ui.folds, foldConf: ui.foldConf, det: ui.det, px: ui.px, addTo: ui.addTo, prefs: ui.prefs, onlyP: false, oneP: null, pick: ui.pick, page: ui.page }, d = rep.doc;
  try {
    ui.addTo = null; ui.view = o.view; ui.oneP = o.one || null; if (o.pick) ui.pick = new Set(o.pick); ui.prefs = { ...ui.prefs, mil: o.mil === false ? { in: false, out: false } : ui.prefs.mil.in || ui.prefs.mil.out ? ui.prefs.mil : { in: true, out: true }, links: o.links, critAll: o.crit && (ui.prefs.critAll || !shown(d).some(critOn)), crit: o.crit ? ui.prefs.crit : [] };
    if (o.detail !== 'ecran') { const N = detLevel(o), ms = d.projects.flatMap(p => { const ix = ixOf(p); return p.tasks.filter(t => ix.ch.has(t.id)).map(t => [t.id, ix.ups(t).length + 1]); }); ui.onlyP = o.detail === 'projets'; ui.collapsed = new Set(ms.filter(x => x[1] >= N).map(x => x[0])); ui.det = new Set(ms.filter(x => x[1] < N).map(x => x[0])); }
    ui.px = { jours: 34, semaines: 14, mois: 4 }[o.scale] || ui.px; return fn();
  } finally { Object.assign(ui, keep); }
}
/* Nombre de niveaux d'activités gardés par un export */
const detLevel = o => o.detail === 'projets' ? 0 : o.detail === 'macros' ? 1 : /^n[2-4]$/.test(o.detail) ? +o.detail[1] : 9;
/* today : l'export commence aujourd'hui, quelle que soit la période choisie */
const expSpan = o => { const a = o.today ? E.today() : o.from ? E.fromISO(o.from) : null, b = o.to ? E.fromISO(o.to) : null; return { a, b: a != null && b != null && b < a ? a : b }; };
// Export SVG (toujours dans l'apparence claire).
const exportSVG = o => withView(o, () => drawSkinned(o));
/* Une page par projet : une série d'options par projet (avec ses sous-projets) qui a quelque chose à montrer */
const splits = o => withView(o, () => o.view === 'moyen' ? rep.doc.projects.filter(p => p.tasks.some(t => t.moyen && t.dur)).length > 1 : !ui.onlyP && (o.view === 'all' || o.view === 'some') && tops(shown(rep.doc)).length > 1);
// Projets de premier niveau d'une liste (leurs sous-projets en sont retirés).
const tops = l => l.filter(p => !l.some(q => q.id === p.parent));
// Découpe un export en parties : une par projet si demandé, sinon une seule.
function parts(o) {
  if (!o.split || !splits(o)) return [o]; const d = rep.doc, T = p => (o.title.trim() ? o.title.trim() + ' : ' : o.view === 'moyen' ? d.resource.name + ' : ' : '') + p.name;
  const l = (o.view === 'moyen' ? d.projects.map(p => ({ ...o, one: p.id, title: T(p) })) : withView(o, () => { const s = shown(d); return tops(s).map(p => { const sub = s.filter(q => q.parent === p.id); return { ...o, title: T(p), ...(sub.length === E.subs(d, p).length ? { view: p.id } : { view: 'some', pick: [p, ...sub].map(q => q.id) }) }; }); })).filter(q => withView(q, () => expRows(q).some(x => x.t || x.lane)));
  return l.length ? l : [o];
}
/* PowerPoint : une diapositive montre n lignes au plus, pour rester lisible ; au-delà, le planning continue sur la suivante */
function paginate(rows, PPR) {
  const top = n => rows[n].proj || rows[n].head || (rows[n].lane && !rows[n].more && !(n && rows[n - 1].head)); if (rows.length <= PPR) return [rows]; const out = []; let i = 0;
  while (i < rows.length) { let n = Math.min(rows.length, i + PPR); if (n < rows.length) { const z = n; while (n > i + 5 && !top(n)) n--; if (n <= i + 5) for (n = z; n > i + 1 && (rows[n - 1].proj || rows[n - 1].head || rows[n].more || rows[n].rate || rows[n].child);) n--; if (n <= i + 1) n = z; } const l = rows.slice(i, n); if (i && isList() && l[0].t) l.unshift({ p: l[0].p, proj: true, suite: true, key: 'suite' }); out.push(l); i = n; } return out;      // on coupe de préférence entre deux projets
}
/* ---------- Excel ----------
   Une feuille « Planning » par moyen, dessinée avec les cellules, et une feuille « Activités » à filtrer et à trier. */
async function logoImage(src) {                   // votre logo, ou celui de PlanWil, en 34 px de haut
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="506" height="128" viewBox="0 0 253 64">${(() => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); render(html`${tile(false)}<path d=${WORD} fill="#15181b"/>`, g); return g.innerHTML; })()}</svg>`, i = new Image();
  i.src = src || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); try { await i.decode(); } catch (e) { return null; } const z = Math.min(34 / i.naturalHeight, 190 / i.naturalWidth), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * z * 3)); c.height = Math.max(1, Math.round(i.naturalHeight * z * 3));
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/png')); return { ext: 'png', w: i.naturalWidth * z, h: i.naturalHeight * z, data: new Uint8Array(await b.arrayBuffer()) };
}
// Feuille Excel « Planning » : barres dessinées par des cellules colorées, une colonne par jour, semaine ou mois.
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
    const hit = (u, s, e) => s <= u[1] && e >= u[0], gone = u => E.closuresOf(d).some(c => c.start <= u[0] && c.end >= u[1]), base = u => ({ ...(gone(u) ? { fill: shutCol()[0], hatch: shutCol()[1] } : { fill: off(u) ? K.off : K.paper }), bottom: G });
    const line = (name, s, e, n, done, st, paint, lvl) => push([{ v: name, s: { mid: 1, bottom: G, ...st, indent: lvl || 0 } }, ...[[s, 'date'], [e, 'date'], [n, 'int'], [done == null ? null : done / 100, 'pct']].map(([v, f]) => ({ v, s: { fmt: f, align: 'center', mid: 1, bottom: G, ...st } })), ...U.map(u => { const z = paint(u); return { v: z && z.v, s: z ? { ...base(u), ...(z.s.fill ? { hatch: null } : {}), ...z.s } : base(u) }; })], { h: 18, lvl });
    // bande du moyen : qui l'occupe ; en rouge, les conflits
    const bk = E.bookings(cal, d), cl = E.closuresOf(d); push([{ v: d.resource.name, s: H }, ...[0, 0, 0, 0].map(() => ({ s: H })), ...U.map(u => { const c = conf.some(x => hit(u, x.start, x.end)), q = bk.find(x => !x.prov && hit(u, x.start, x.end)) || bk.find(x => hit(u, x.start, x.end)), k = cl.some(x => hit(u, x.start, x.end)); return { v: c ? '!' : q && q.prov ? '?' : '', s: { fill: c ? K.bad : q ? (q.prov ? blend(col(q.p), K.rail, .45) : col(q.p)) : k ? '#6b7680' : off(u) ? '#3a4148' : K.rail, color: '#ffffff', bold: true, align: 'center', mid: 1 } }; })], { h: 22 });
    const badOf = t => conf.filter(x => x.a.t.id === t.id || (x.b && x.b.t.id === t.id));
    for (const p of viewProjects()) {
      const ix = ixOf(p), N = detLevel(o) || 9, sb = isSub(d, p) ? 1 : 0, ts = p.tasks.filter(t => { const occ = (t.moyen && t.dur) || ix.leaves(t).some(k => k.moyen && k.dur); return ix.ups(t).length < N && milOn(t) && !(moy && !occ) && inSpan(o, E.S(t), E.E(cal, t)); }); const s = moy ? ts.length && { start: Math.min(...ts.map(E.S)), end: Math.max(...ts.map(t => E.E(cal, t))) } : famSpan(cal, d, p); if (!s) continue;
      if (!inSpan(o, s.start, s.end)) continue; const c = col(p);
      line(p.name, s.start, s.end, cal.count(s.start, s.end), moy ? Math.round(E.progress(p)) : famDone(d, p), { bold: true, fill: sb ? mix(K.proj, .5) : K.proj }, u => hit(u, s.start, s.end) ? { s: { fill: mix(c, .45) } } : { s: { fill: sb ? mix(K.proj, .5) : K.proj } }, sb);
      if (o.detail !== 'projets' || moy) for (const t of ts) { const mac = ix.ch.has(t.id), A = E.S(t), B = E.E(cal, t), bad = badOf(t), n = ix.ups(t).length, bg = n ? { fill: lvl(n) } : {};
        line((t.dur ? '' : milChar(t) + ' ') + (t.name || 'Sans nom'), A, B, t.dur, t.done, { ...bg, ...(mac ? { bold: true } : {}), ...(t.dur ? {} : { color: K.mil }) }, u => !hit(u, A, B) ? null : t.dur === 0 ? { v: milChar(t), s: { color: K.mil, align: 'center', mid: 1, bold: true } } : bad.some(x => hit(u, x.start, x.end)) ? { v: '!', s: { fill: K.bad, color: '#ffffff', align: 'center', mid: 1, bold: true } } : t.prov && t.moyen ? { v: '?', s: { fill: mix(c, .3), color: K.ink, align: 'center', mid: 1 } } : { s: { fill: mac ? macol(p, n) : t.moyen ? c : mix(c, .3) } }, sb + n + 1); }
    }
    if (o.legend) { push([]); push([{ v: `Légende : couleur pleine, occupe ${d.resource.name} ; couleur claire, ne l’occupe pas ; rouge avec « ! », conflit${hasProv(d) ? ' ; « ? », à confirmer' : ''}${E.closuresOf(d).length ? ` ; rayures grises, ${d.resource.name} indisponible` : ''}${o.mil === false ? '' : ' ; ◇, jalon d’entrée ; ◆, jalon de sortie'}.`, s: { color: K.soft } }]); } if (o.foot.trim()) push([{ v: o.foot.trim(), s: { color: K.soft } }]);
    return { name: title, sheet: { cols: [34, 11.5, 11.5, 7, 7, ...U.map(() => unit === 'j' ? 3.2 : unit === 's' ? 4 : 6)], rows, merges, freeze: [1, hd + 3], paper: o.paper, titles: [hd + 1, hd + 2] }, logo: o.logo ? d.resource.logo || '' : null };
  }); } finally { K = keep; }
}
// Feuille Excel « Liste » : une ligne par activité, avec filtres et groupes repliables.
function listSheet(L, head, multi, paper) {
  const H = { fill: '#15181b', color: '#ffffff', bold: true, mid: 1, wrap: 1 }, k = multi ? 1 : 0, G = { bottom: '#e9ecef', wrap: 1 }, W = [24, 26, 34, 12, 10, 12, 12, 12, 34, 50, 20];
  return { name: 'Activités', cols: multi ? [22, ...W] : W, freeze: [0, 1], filter: `A1:${Xlsx.colName(head.length - 1)}${L.length + 1}`, paper, titles: [1, 1], rows: [{ h: 32, cells: head.map(v => ({ v, s: H })) }, ...L.map(r => ({ cells: r.map((v, i) => { const q = i - k; return q === 3 || q === 5 ? { v, s: { ...G, fmt: 'date', align: 'center' } } : q === 7 ? { v: v / 100, s: { ...G, fmt: 'pct', align: 'center' } } : q === 4 || q === 6 ? { v, s: { ...G, align: 'center' } } : { v, s: G }; }) }))] };
}
/* l : [{ r, o }], un élément par planning */
async function exportXLSX(l, name) {
  try {
    const multi = l.length > 1, P = l.flatMap(q => withRep(q.r, () => parts(q.o).map(x => planSheet(x)), ui.sim)), one = l[0], head = csvHead(multi ? 'le moyen' : one.r.doc.resource.name).map(x => x.replace(' (%)', '')), A = l.flatMap(q => withRep(q.r, () => actRows(q.o).map(r => multi ? [rep.doc.resource.name, ...r] : r)));
    const sheets = []; for (const p of P) sheets.push({ ...p.sheet, name: P.length > 1 ? p.name : 'Planning', image: p.logo != null ? await logoImage(p.logo) : null });
    download(name + '.xlsx', Xlsx.build([...sheets, listSheet(A, multi ? ['Moyen', ...head] : head, multi, one.o.paper)], { title: name, author: one.o.user ? one.o.name.trim() : '' }));
  } catch (e) { console.error(e); toast('Le classeur Excel n’a pas pu être créé.'); }
}
/* Une diapositive : g dit où vont le titre et le planning (Pptx.BASE, ou une disposition du modèle). Le planning est toujours ajusté à la place disponible. */
const slidesOf = (o, g = Pptx.BASE) => parts(o).flatMap(p => { const q = { ...p, scale: 'page', box: g.area, foot: g.foot ? '' : p.foot }, first = exportSVG({ ...q, page: 0 }), l = [first]; for (let i = 1; i < first.pages; i++) l.push(exportSVG({ ...q, page: i })); return l; });
// Logo en SVG pour les exports, ou le logo PlanWil à défaut.
const logoDraw = src => { const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); render(src ? html`<image href=${src} width="140" height="36" preserveAspectRatio="xMaxYMid meet"/>` : html`<g transform="scale(.5)">${tile(false)}<path d=${WORD} fill="#15181b"/></g>`, el); return { el, W: src ? 140 : 127, H: src ? 36 : 32 }; };
// Export PowerPoint : diapositives dessinées, éventuellement dans un modèle de l'entreprise.
async function exportPPTX(o, draw = g => slidesOf(o, g), name = expName(o), logo = rep && rep.doc.resource.logo) {
  try { const tpl = o.tpl ? await tplGet(o.tpl) : null, g = tpl ? Pptx.layoutOf(tpl, o.lay) : Pptx.BASE; download(name + '.pptx', await Pptx.build(draw(g), { title: name, author: o.user ? o.name.trim() : '', widthOf: meas, logo: o.logo && !tpl ? logoDraw(logo) : null, tpl, lay: o.lay, keep: o.tplKeep, foot: o.foot.trim() })); }
  catch (e) { console.error(e); toast(o.tpl ? `La présentation n’a pas pu être créée avec le modèle « ${o.tpl} » : ${e.message}` : 'La présentation n’a pas pu être créée.'); }
}
/* Modèles PowerPoint : ceux du dossier partagé, et ceux ajoutés pour cette séance. ui.tpls : nom -> { file(), doc } */
const tplGet = async n => { const t = ui.tpls && ui.tpls.get(n); if (!t) throw new Error('modèle introuvable.'); return t.doc || (t.doc = await Pptx.template(await (await t.file()).arrayBuffer(), n)); };
// Cherche les modèles PowerPoint dans les dossiers donnés.
async function tplScan(dirs) { const m = new Map([...(ui.tpls || new Map())].filter(x => x[1].mine)); for (const h of dirs) try { for (const t of await S.templates(h)) if (!m.has(t.name)) { const old = ui.tpls && ui.tpls.get(t.name); m.set(t.name, old && old.doc ? { ...t, doc: old.doc } : t); } } catch (e) { console.warn('modèles', e); } ui.tpls = m; return m; }
// Ajoute un modèle PowerPoint choisi sur le PC (contrôlé avant d'être gardé).
async function tplAdd(file) {
  if (!S.isTpl(file.name)) throw new Error('Choisissez un fichier PowerPoint : .potx ou .pptx.'); if (file.size > 1e8) throw new Error('Ce modèle est trop volumineux (100 Mo au plus).');
  const buf = await file.arrayBuffer(), doc = await Pptx.template(buf, file.name); let shared = false; if (live()) { await S.addTemplate(share.dir, file.name, buf); shared = true; } (ui.tpls = ui.tpls || new Map()).set(file.name, { name: file.name, mine: true, file: async () => file, doc }); return { name: file.name, shared };
}
/* Fond d'une ligne : projet, sous-projet, puis une teinte par niveau d'activité */
const rowFill = q => q.proj || q.lane ? (q.base ? mix(K.proj, .5) : K.proj) : q.t ? lvl(q.lvl || 0) : K.paper;
/* Dans un export : une barre qui dépasse la période est coupée au bord (r.lo ; r.raw garde les vraies positions). r.nb : pas de colonne des noms */
const cutAxis = (r, nb) => { const x = d => Math.min(r.W, Math.max(0, r.x(d))); return { ...r, x, w: (s, e) => x(e + 1) - x(s), lo: true, raw: r, nb }; }, alive = (r, end, start = end) => !r.lo || (end >= r.a && r.raw.x(start) < r.W);
/* Lignes exportées : celles qui touchent la période */
function expRows(o) {
  const d = rep.doc, l = rowsOf(d).filter(q => !q.add), sp = expSpan(o); if (sp.a == null && sp.b == null) return l; const cal = E.calendar(d.settings), In = (s, e) => (sp.a == null || e >= sp.a) && (sp.b == null || s <= sp.b), on = t => In(E.S(t), E.E(cal, t)), m = l.map(q => q.lane ? { ...q, items: q.items.filter(g => g.kids ? In(g.start, g.end) : on(g.t)) } : q);
  return m.filter(q => q.rate || (q.lane ? q.items.length || (!q.more && m.some(z => z.p === q.p && z.lane && z.items.length)) : q.t ? on(q.t) : (s => !s || In(s.start, s.end))(famSpan(cal, d, q.p))));
}
function drawSkinned(o) { const k = K; K = SKINS.clair; try { return drawExport(o); } finally { K = k; } }      // sur papier ou dans un document : toujours l'apparence claire
// Dessin d'export : en-tête, échelle, rail du moyen, lignes et barres, légende ; une page par partie.
function drawExport(o) {
  const d = rep.doc, cal = E.calendar(d.settings), conf = E.conflicts(cal, d), nb = !o.band, box = o.box || null, rw = () => { const l = expRows(o); return nb && ui.view === 'moyen' && !ui.oneP ? l.flatMap(q => q.lane && !q.more ? [{ p: q.p, add: true, head: true, key: 'h' + q.p.id }, q] : [q]) : l; }; let rows = rw(), s = null;
  if (ui.oneP) { const ts = getP(d, ui.oneP).tasks.filter(t => t.moyen && t.dur); s = { start: Math.min(...ts.map(E.S)), end: Math.max(...ts.map(t => E.E(cal, t))) }; }
  else if (ui.view !== 'moyen' && ui.view !== 'all') s = spanOf(cal, shown(d)); if (!s) { const x = extent(d, cal) || { a: E.today(), b: E.today() + 30 }; s = { start: x.a, end: x.b }; }
  { const q = expSpan(o); s = { start: q.a ?? s.start, end: q.b ?? s.end }; if (s.end < s.start) s.end = s.start; }
  const stamp = [o.date ? 'Exporté le ' + fmt(E.today()) : '', o.user && o.name.trim() ? 'par ' + cut(o.name.trim(), 190) : ''].filter(Boolean), sub = expSpan(o), period = sub.a != null || sub.b != null ? `Du ${fmt(s.start)} au ${fmt(s.end)}` : '', foot = o.foot.trim();
  const ph0 = getP(d, ui.oneP || ui.view) && getP(d, ui.oneP || ui.view).photo, H0 = box ? (period || stamp.length || ph0 ? 26 : 6) : 62, RN = nb ? 19 : 0, RL = ui.view === 'moyen' ? 64 : 40 + (laneOn(d) ? 17 : 0), fix = H0 + SC + RN + RL + 34;       // RN : le nom du moyen, au-dessus de sa bande
  const LW = nb ? 0 : 270, LM = Math.min(box ? 220 : 360, Math.max(o.align ? o.align.room : labelRoom(cal, d), nb && isList() ? Math.max(0, ...shown(d).map(p => boldW(p.name) + 60)) : 0)), nr = Math.max(rows.length, o.align ? o.align.n : 0), nd = s.end - s.start + 10, [, pw, ph] = PAPERS[o.paper] || PAPERS['A4 landscape'], PPR = box ? Math.max(6, Math.floor((1200 * box.h / box.w - fix) / RH)) : 0;
  const W0 = box ? Math.max(900, Math.min(1200, (Math.min(PPR, nr) * RH + fix) * box.w / box.h)) : 0, px = box ? Math.min(60, (W0 - LW - LM) / nd) : Math.max(o.scale === 'page' ? Math.min(60, (pw / ph * (nr * RH + 210) - LW - LM) / nd) : ui.px, (750 - LW) / nd), a0 = o.today ? s.start : s.start - 3 - E.dow(s.start - 3), days = visDays(d), r0 = axis(a0, axis(a0, a0, px, days).plus(s.end, 5 + Math.ceil(LM / px)), px, days), r = nb || sub.a != null || sub.b != null ? cutAxis(r0, nb) : r0;
  if (px !== ui.px) { ui.px = px; rows = rw(); } let pages = 1; if (o.page != null) { const l = paginate(rows, PPR); pages = l.length; rows = l[o.page]; }
  const TW = r.W, Y0 = H0 + SC + RN, W = LW + TW, HB = Y0 + RL + rows.length * RH, rated = nb && rows.some(q => q.rate), leg = o.legend ? [[k => html`<rect width="24" height="9" y="1" rx="2" fill="#6b7680"/><rect width="24" height="3" y="10" fill=${k.mark}/>`, 'Occupe ' + cut(d.resource.name, 150)], [k => html`<rect x=".5" y="1.5" width="23" height="10" rx="2" fill=${k.line} stroke="#6b7680"/>`, 'Ne l’occupe pas'], [k => html`<rect x="1" y="2" width="22" height="9" rx="2" fill="none" stroke=${k.bad} stroke-width="2.5"/>`, 'Conflit'], ...(rows.some(q => q.rate) || (ui.view === 'moyen' ? hasProv(d) : true) && rows.some(q => (q.kids || (q.lane ? q.items.flatMap(g => g.kids || [g.t]) : q.t ? [q.t] : [])).some(t => t.prov && t.moyen)) ? (hasProv(d) ? [[k => html`<rect x="1" y="2" width="22" height="10" rx="2" fill=${k.off} stroke="#6b7680" stroke-width="1.5" stroke-dasharray="4 2.5"/>`, 'À confirmer']] : []) : []), ...(E.closuresOf(d).some(c => c.end >= s.start && c.start <= s.end) ? [[() => html`<rect width="24" height="13" fill="url(#hg)"/>`, 'Indisponible']] : []), ...['in', 'out'].filter(x => rows.some(q => q.t && q.t.dur === 0 && E.milKind(q.t) === x)).map(x => [k => html`<path d="M4,6.500L12,-1.500L20,6.500L12,14.500z" fill=${x === 'in' ? k.paper : k.mil} stroke=${x === 'in' ? k.mil : k.ink} stroke-width=${x === 'in' ? 3 : 1}/>`, MIL[x]]), ...(o.crit ? [[k => html`<rect width="24" height="4" y="4" rx="1" fill=${k.crit}/>`, 'Chemin critique']] : []), ...(rated ? [[k => html`<rect width="24" height="13" fill=${k.off}/><rect y="5" width="24" height="8" fill=${k.accent} opacity=".38"/>`, 'Taux d’occupation']] : [])] : [], lw = leg.reduce((n, x) => n + 30 + meas(x[1]) + 22, 12), two = leg.length && foot && lw + meas(foot) + 24 > W, HF = leg.length || foot ? (two ? 54 : 34) : 14, H = HB + HF;
  const own = d.resource.logo, LGW = o.logo ? (own ? 140 : 127) : 0, sw = Math.max(0, ...stamp.map(meas)), xr = W - 12 - (LGW ? LGW + 18 : 0), title = (o.title.trim() || viewName()) + (ui.sim ? ' (simulation)' : '') + (pages > 1 ? ` (${o.page + 1}/${pages})` : ''), tw = Math.max(80, xr - sw - 30 - (ph0 ? 54 : 12));
  const nameX = q => (q.t ? (isList() || q.sub ? 40 : 12) : 40) + ((q.base || 0) + (q.lvl || 0)) * 16;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const name = q => q.more ? '' : q.rate ? 'Taux d’occupation' : q.t ? q.t.name + (q.folded ? ` (${q.desc.length})` : '') : q.p.name + (q.suite ? ' (suite)' : '');
  render(html`<${Defs}/><rect width=${W} height=${H} fill=${K.paper}/>${box ? html`${ph0 && html`<image href=${ph0} x="0" y="0" width="22" height="22"/>`}${period && html`<text x=${ph0 ? 30 : 0} y="15" font-size="12" fill=${K.soft}>${period}</text>`}${stamp.length > 0 && html`<text x=${W} y="15" font-size="12" text-anchor="end" fill=${K.soft}>${stamp.join(' ')}</text>`}` : html`${ph0 && html`<image href=${ph0} x="10" y="13" width="36" height="36"/>`}<text x=${ph0 ? 54 : 12} y=${period ? 30 : 37} font-size="19" font-weight="600" class="num" fill=${K.ink}>${cut(title, tw / 1.7)}</text>${period && html`<text x=${ph0 ? 54 : 12} y="48" font-size="12" fill=${K.soft}>${period}</text>`}${LGW > 0 && (own ? html`<image href=${own} x=${W - 152} y="13" width="140" height="36" preserveAspectRatio="xMaxYMid meet"/>` : html`<g transform=${`translate(${W - 139},15) scale(.5)`}>${tile(false)}<path d=${WORD} fill=${K.ink}/></g>`)}${stamp.map((x, i) => html`<text key=${'st' + i} x=${xr} y=${(stamp.length > 1 ? 28 : 36) + i * 17} font-size="12" text-anchor="end" fill=${K.soft}>${x}</text>`)}`}
    <g transform=${`translate(${LW},${H0})`}><${Scale} r=${r} px=${px} cal=${cal}/></g>
    ${nb && html`<rect y=${H0 + SC} width=${W} height=${RN + 1} fill=${K.rail}/>${d.resource.photo && html`<image href=${d.resource.photo} x="7" y=${H0 + SC + 2} width="16" height="16"/>`}<text x=${d.resource.photo ? 29 : 8} y=${H0 + SC + 14} font-size="12" font-weight="600" fill="#fff">${cut(d.resource.name, W - 20)}</text>`}<g transform=${`translate(${LW},${Y0})`}><${Rail} d=${d} cal=${cal} conf=${conf} r=${r} px=${px} h=${RL} focus=${focusIds(d)}/></g>
    <g transform=${`translate(${LW},${Y0 + RL})`}>${nb && rows.map((q, i) => (q.proj || q.head) && html`<rect y=${i * RH} width=${W} height=${RH} fill=${rowFill({ ...q, proj: true })}/>`)}<${Back} r=${r} px=${px} cal=${cal} h=${rows.length * RH}/>${nb && rows.map((_, i) => html`<line x1="0" x2=${W} y1=${i * RH + 33.5} y2=${i * RH + 33.5} stroke=${K.hair}/>`)}${ui.prefs.links && html`<${Links} rows=${rows} r=${r} px=${px} cal=${cal}/>`}<${Bars} rows=${rows} r=${r} px=${px} cal=${cal} badIds=${badSet(conf)} d=${d}/>${nb && rows.map((q, i) => { if (!q.proj && !q.head) return null; const z = q.proj && (isSub(d, q.p) ? E.span(cal, q.p) : famSpan(cal, d, q.p)), x = z ? r.x(z.start) : 0, w = z ? r.w(z.start, z.end) : 0, n = name(q), f = q.p.photo ? 26 : 0, at = z ? nameAt(r, x, w, boldW(n) * 1.09 + f, 14, false) || { x: x + w + 14 } : { x: 30 }, fx = !z ? 4 : at.a ? at.x - boldW(n) * 1.09 - f : at.x, fo = !f || at.n != null; return html`<g key=${'n' + q.key}>${!fo ? html`<image href=${q.p.photo} x=${fx} y=${i * RH + 6} width="22" height="22"/>` : !z && html`<rect x="10" y=${i * RH + 11} width="11" height="11" rx="2" fill=${col(q.p)}/>`}<text x=${at.x + (z && !fo && !at.a ? f : 0)} y=${i * RH + (at.on ? 30 : 21)} font-size="13" font-weight="600" text-anchor=${at.a} fill=${K.ink}>${at.n != null ? cut(n, at.n / 1.18) : n}</text></g>`; })}${ui.view !== 'moyen' && ui.prefs.links && html`<${ExtMarks} rows=${rows} r=${r} px=${px} cal=${cal} d=${d}/>`}</g>
    ${!nb && html`<rect x="0" y=${H0} width=${LW} height=${HB - H0} fill=${K.paper}/><rect x="0" y=${H0 + SC} width=${LW} height=${RL} fill=${K.rail}/>${d.resource.photo && html`<image href=${d.resource.photo} x="10" y=${H0 + SC + 5} width=${RL - 10} height=${RL - 10}/>`}<text x=${d.resource.photo ? RL + 10 : 12} y=${H0 + SC + RL / 2 + 5} font-size="14" font-weight="600" fill="#fff">${cut(d.resource.name, LW - 30 - (d.resource.photo ? RL : 0))}</text>
    ${rows.map((q, i) => html`<g transform=${`translate(0,${H0 + SC + RL + i * RH})`}>${rowFill(q) !== K.paper && html`<rect width=${LW} height=${RH} fill=${rowFill(q)}/>`}${q.t && q.t.dur === 0 && milDraw(q.t, E.milKind(q.t), nameX(q) + 5, 17, 5.5, { stroke: K.mil })}${!q.t && !q.rate && !q.more && (q.p.photo ? html`<rect x=${8 + (q.base || 0) * 16} y="4" width="26" height="26" rx="3" fill=${col(q.p)}/><image href=${q.p.photo} x=${10 + (q.base || 0) * 16} y="6" width="22" height="22"/>` : html`<rect x=${12 + (q.base || 0) * 16} y="11" width="11" height="11" rx="2" fill=${col(q.p)}/>`)}<text x=${nameX(q) + (q.t && q.t.dur === 0 ? 15 : 0)} y="21" font-size="13" font-weight=${q.t && !q.macro ? 400 : 600} fill=${q.t && q.t.dur === 0 ? K.mil : K.ink}>${cut(name(q), LW - 10 - nameX(q) - (q.t && q.t.dur === 0 ? 15 : 0))}</text><line x1="0" x2=${W} y1="33.5" y2="33.5" stroke=${K.hair}/></g>`)}
    <line x1=${LW - .5} x2=${LW - .5} y1=${H0} y2=${HB} stroke=${K.tick}/>`}
    ${leg.length > 0 && (() => { let x = 12; return leg.map(([f, t]) => { const g = html`<g key=${t} transform=${`translate(${x},${HB + 12})`}>${f(K)}<text x="30" y="11" font-size="12" fill=${K.soft}>${t}</text></g>`; x += 30 + meas(t) + 22; return g; }); })()}${foot && html`<text x=${two || !leg.length ? 12 : W - 12} y=${HB + (two ? 43 : 23)} font-size="12" text-anchor=${two || !leg.length ? 'start' : 'end'} fill=${K.soft}>${cut(foot, W - 24)}</text>`}`, el);
  for (const e of el.querySelectorAll('*')) for (const a of [...e.attributes]) if (a.name === 'id') e.id = 'x-' + a.value; else if (a.value.startsWith('url(#')) e.setAttribute(a.name, 'url(#x-' + a.value.slice(5));      // identifiants distincts de ceux de l'écran
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H); el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  el.setAttribute('font-family', 'Segoe UI, system-ui, sans-serif'); return { el, W, H, pages, title };
}
// Nom de fichier d'un export.
const expName = o => withView(o, () => 'PlanWil ' + (o.title.trim() || viewName()));
// Export image PNG.
function exportPNG(o) {
  const { el, W, H } = exportSVG(o), k = Math.min(2, 16000 / W, 16000 / H), im = new Image();
  im.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? download(expName(o) + '.png', b) : toast('Image trop grande : réduisez l’échelle puis réessayez.')); };
  im.onerror = () => toast('L’image n’a pas pu être créée.'); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
}
// Imprime les éléments donnés, dans une page dédiée à l'impression.
let printSheet = null;
function printView(o, els, name) {
  const P = { ...PAPERS, ...CALPAP }, b = document.getElementById('print'), p = P[o.paper] ? o.paper : 'A4 landscape', css = `@page{size:${P[p][3] || p};margin:8mm}@media print{#print svg{max-height:${P[p][2]}mm}}`;
  // Format du papier : feuille de style construite (CSSOM), qu'accepte la politique de sécurité ; un élément <style> ajouté serait refusé
  if (!printSheet) { printSheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, printSheet]; } printSheet.replaceSync(css); b.dataset.css = css;
  b.replaceChildren(...(els || parts(o).map(q => exportSVG(q).el)).map(el => { const q = document.createElement('div'); q.className = 'pg'; q.append(el); return q; })); const t = document.title; document.title = name || expName(o); setTimeout(() => { window.print(); document.title = t; }, 50);       // le titre sert de nom au PDF
}

/* ---------- calendrier annuel ----------
   Une année sur une seule feuille, comme un calendrier cartonné : un mois par colonne, un jour par ligne.
   Pour chaque projet choisi, une colonne fine de sa couleur porte ses activités de premier niveau (macro-activités
   comprises) ; leur nom s'écrit à côté, le jour où elles commencent. À gauche de chaque jour : la configuration du moyen.
   Week-ends, jours fériés, ponts, arrêts du moyen, conflits et aujourd'hui sont marqués. Même dessin à l'écran et à l'export. */
// Configuration du moyen au fil du temps : { s, e, k, f } (f : tâche de changement, de f vers k). Même règle que la bande du planning.
function confSegs(d, cal, till = 400) {
  const l = E.bookings(cal, d).filter(b => b.t.conf && !b.prov), seg = [];
  l.forEach((b, i) => { const nx = l.slice(i + 1).find(x => x.start > b.start), e = nx ? nx.start - 1 : b.end + till, last = seg[seg.length - 1]; if (b.t.cfrom) seg.push({ s: b.start, e: b.end, k: b.t.conf, f: b.t.cfrom }), b.end < e && seg.push({ s: b.end + 1, e, k: b.t.conf }); else if (last && last.k === b.t.conf && !last.f) last.e = Math.max(last.e, e); else seg.push({ s: b.start, e, k: b.t.conf }); });
  return seg;
}
// Formats de papier du calendrier (paysage), en mm utiles : [nom, largeur, hauteur]
// (A2 n'a pas de nom en CSS : sa taille est donnée en mm)
const CALPAP = { 'A2 landscape': ['A2 paysage', 578, 404, '594mm 420mm'], 'A3 landscape': ['A3 paysage', 404, 281], 'A4 landscape': ['A4 paysage', 281, 194] };
// Projets affichés dans le calendrier : tous, sauf ceux décochés (préférence de ce poste)
const calShown = d => { const off = new Set(ui.prefs.calOff || []); return d.projects.filter(p => !off.has(p.id)); };
const calYear = () => ui.calY || E.parts(E.today()).y;
// Activités de premier niveau d'un projet (ce qui n'est rangé sous aucune macro-activité)
const topTasks = p => { const ids = new Set(p.tasks.map(t => t.id)); return p.tasks.filter(t => !t.parent || !ids.has(t.parent)); };
const WDL = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
// Texte sur deux lignes au plus, dans la largeur w, pour une taille de police fs (la mesure se fait en 12 px)
const wrap2 = (s, w, fs) => { const W = w * 12 / fs; if (meas(s) <= W) return [s]; const l = s.split(' '); let a = ''; while (l.length && meas((a ? a + ' ' : '') + l[0]) <= W) a = (a ? a + ' ' : '') + l.shift(); if (!a) return [cut(s, W)]; return l.length ? [a, cut(l.join(' '), W)] : [a]; };
// Libellé d'un jour du calendrier : une ou deux lignes, centrées dans la hauteur de la ligne
const calText = (x, y, rh, s, w, fs, o = {}) => { const l = wrap2(s, w, fs); return l.map((t, i) => html`<text x=${x} y=${y + rh / 2 + fs * .36 + (l.length > 1 ? (i - .5) * (fs + 1.5) : 0)} font-size=${fs} font-weight=${o.b ? 600 : 400} fill=${o.f || '#15181b'}>${t}</text>`); };
/* Dessin du calendrier (toujours en apparence claire, comme sur papier). o : { y, ps, head (titre et logo), screen (info-bulles, clics) }.
   Rend { el (si o.el), node, W, H, title } ; W × H suit le rapport d'une feuille A (racine de 2). */
function yearDraw(o) {
  const k0 = K; K = SKINS.clair;
  try {
    const d = rep.doc, cal = E.calendar(d.settings), y = o.y, ps = o.ps, n = ps.length, W = Math.max(1684, o.W || 0), H = 1191, M = 28, G = 6, TH = o.head ? 76 : 8, MH = 34, LG = 86;
    const CW = (W - 2 * M - 11 * G) / 12, RHc = (H - TH - MH - LG - M) / 31, DZ = 30, CB = 5, LW = n <= 4 ? 6 : Math.max(2.5, 24 / n), LX = DZ + CB + 3, TX = LX + n * LW + (n ? 4 : 0), FS = 10.5;
    const first = m => E.fromISO(`${y}-${String(m + 1).padStart(2, '0')}-01`), mlen = m => (m === 11 ? E.fromISO(`${y + 1}-01-01`) : first(m + 1)) - first(m), y0 = first(0), y1 = E.fromISO(`${y}-12-31`);
    const cx = m => M + m * (CW + G), ry = i => TH + MH + i * RHc, T = E.today(), conf = E.conflicts(cal, d), bad = new Set(), shapes = [], texts = [], used = Array.from({ length: 12 }, () => new Array(31).fill(false));
    for (const c of conf) for (let x = Math.max(c.start, y0); x <= Math.min(c.end, y1); x++) bad.add(x);
    const clo = E.closuresOf(d), closed = x => clo.find(k => k.start <= x && x <= k.end);
    // libellé posé sur la première ligne libre entre r0 et r1 du mois m
    const label = (m, r0, r1, f) => { for (let r = r0; r <= r1; r++) if (!used[m][r]) { used[m][r] = true; texts.push(f(r)); return true; } return false; };
    // fonds des jours : week-end, férié ou pont, arrêt du moyen ; libellés des fériés et des arrêts
    const cells = [], marks = [];
    for (let m = 0; m < 12; m++) for (let i = 0; i < 31; i++) {
      const x = cx(m), yy = ry(i);
      if (i >= mlen(m)) { cells.push(html`<rect x=${x} y=${yy} width=${CW} height=${RHc} fill="#f6f7f8"/>`); continue; }
      const day = first(m) + i, h = cal.hol(day), we = !cal.isWork(day) && !h, k = closed(day), fill = k ? '#d3d9df' : h ? '#e2e6ea' : we ? '#eff1f3' : '#ffffff';
      cells.push(html`<rect x=${x} y=${yy} width=${CW} height=${RHc} fill=${fill}>${o.screen && html`<title>${fmt(day, 'l') + (h ? ' : ' + h : '') + (k ? ' : ' + (k.c.label || 'Moyen indisponible') : '')}</title>`}</rect>`);
      if (k) marks.push(html`<rect x=${x} y=${yy} width="3" height=${RHc} fill="#6b7680"/>`);
      const dw = E.dow(day);
      texts.push(html`<text x=${x + 18} y=${yy + 13} font-size="12" font-weight="600" text-anchor="end" fill=${cal.isWork(day) ? '#15181b' : '#6b7680'}>${i + 1}</text><text x=${x + 21} y=${yy + 13} font-size="9" fill="#6b7680">${WDL[dw]}</text>${dw === 0 && html`<text x=${x + 18} y=${yy + RHc - 5} font-size="8.5" text-anchor="end" fill="#8a939c">S${E.isoWeek(day)}</text>`}`);
      if (h) label(m, i, i, r => calText(x + TX, ry(r), RHc, h, CW - TX - 4, FS - 1, { f: '#555d66' }));
      if (k && (day === k.start || i === 0)) label(m, i, Math.min(mlen(m) - 1, i + (Math.min(k.end, y1) - day)), r => calText(x + TX, ry(r), RHc, k.c.label || 'Moyen indisponible', CW - TX - 4, FS - 1, { f: '#555d66' }));
      if (bad.has(day)) marks.push(html`<rect x=${x + CW - 3} y=${yy} width="3" height=${RHc} fill="#d3202f"><title>Conflit ce jour-là</title></rect>`);
    }
    // configuration du moyen, jour par jour
    const cs = (d.resource.confs || []).length ? confSegs(d, cal) : [];
    for (const q of cs) for (let m = 0; m < 12; m++) { const a = Math.max(q.s, first(m)), b = Math.min(q.e, first(m) + mlen(m) - 1); if (a > b) continue; shapes.push(html`<rect x=${cx(m) + DZ} y=${ry(a - first(m)) + .5} width=${CB} height=${(b - a + 1) * RHc - 1} fill=${confCol(q.k)} opacity=${q.f ? .5 : 1}>${o.screen && html`<title>${q.f ? `Changement de configuration : ${confN(q.f)} → ${confN(q.k)}` : 'Configuration ' + confN(q.k)}</title>`}</rect>`); }
    // activités de premier niveau, projet par projet (une colonne fine chacun) ; noms écrits le premier jour, ou en haut du mois pour une suite
    const items = ps.flatMap((p, li) => topTasks(p).map(t => ({ p, li, t, s: E.S(t), e: t.dur ? E.E(cal, t) : E.S(t) }))).filter(z => z.e >= y0 && z.s <= y1).sort((a, b) => a.s - b.s || a.li - b.li);
    for (const z of items) for (let m = 0; m < 12; m++) {
      const a = Math.max(z.s, first(m)), b = Math.min(z.e, first(m) + mlen(m) - 1); if (a > b) continue; const x = cx(m), r0 = a - first(m), r1 = b - first(m), lx = x + LX + z.li * LW, cl = col(z.p), tip = o.screen && html`<title>${z.p.name + ' : ' + (z.t.name || 'Sans nom') + '\n' + (z.t.dur ? `Du ${fmt(z.s)} au ${fmt(z.e)}` : 'Jalon le ' + fmt(z.s))}</title>`;
      if (!z.t.dur) shapes.push(html`<path d=${`M${lx + LW / 2} ${ry(r0) + RHc / 2 - 5}l5 5l-5 5l-5-5z`} fill=${cl} stroke="#15181b" stroke-width=".8" data-t=${o.screen ? z.t.id : null}>${tip}</path>`);
      else shapes.push(html`<rect x=${lx + .5} y=${ry(r0) + 1} width=${Math.max(1.5, LW - 1)} height=${(r1 - r0 + 1) * RHc - 2} rx="1.5" fill=${cl} stroke="#ffffff" stroke-width=".8" data-t=${o.screen ? z.t.id : null}>${tip}</rect>`);
      const suite = a > z.s, nm = (z.t.dur ? '' : '◆\u00a0') + (z.t.name || 'Sans nom');
      label(m, r0, r1, r => html`<g data-t=${o.screen ? z.t.id : null}><rect x=${x + TX} y=${ry(r) + RHc / 2 - 2.5} width="5" height="5" rx="1" fill=${cl}/>${calText(x + TX + 8, ry(r), RHc, nm, CW - TX - 12, suite ? FS - .5 : FS, { b: !suite, f: suite ? '#6b7680' : '#15181b' })}${tip}</g>`);
    }
    // aujourd'hui
    const tp = E.parts(T), today = tp.y === y && html`<rect x=${cx(tp.m) + 1} y=${ry(tp.d - 1) + 1} width=${CW - 2} height=${RHc - 2} fill="none" stroke="#1d5fc4" stroke-width="2"/>`;
    // lignes, en-têtes des mois, cadre de chaque mois
    const grid = []; for (let m = 0; m < 12; m++) { const x = cx(m); grid.push(html`<rect x=${x} y=${TH} width=${CW} height=${MH} rx="3" fill="#15181b"/><text x=${x + CW / 2} y=${TH + 22} font-size="15" font-weight="700" text-anchor="middle" fill="#ffffff">${ML[m]}</text>`); for (let i = 1; i < 31; i++) grid.push(html`<line x1=${x} x2=${x + CW} y1=${ry(i)} y2=${ry(i)} stroke=${i < mlen(m) ? '#dde1e5' : '#eceef0'} stroke-width=".8"/>`); grid.push(html`<rect x=${x + .4} y=${ry(0)} width=${CW - .8} height=${31 * RHc} fill="none" stroke="#b9c0c7" stroke-width=".8"/>`); }
    // légende : projets, configurations, repères
    const leg = [], L0 = H - LG + 14; let lx = M, ly = L0; const put = (w, f) => { if (lx + w > W - M) { lx = M; ly += 22; } leg.push(f(lx, ly)); lx += w + 22; };
    const head = (t, w) => put(w, (x, yy) => html`<text x=${x} y=${yy + 10} font-size="12" font-weight="700" fill="#15181b">${t}</text>`);
    if (n) { head('Projets', 52); for (const p of ps) put(16 + meas(p.name), (x, yy) => html`<rect x=${x} y=${yy} width="11" height="11" rx="2" fill=${col(p)}/><text x=${x + 16} y=${yy + 10} font-size="12" fill="#15181b">${p.name}</text>`); }
    if (cs.length) { lx = Math.max(lx, M); head('Configurations', 98); for (const c of d.resource.confs) put(16 + meas(c.name), (x, yy) => html`<rect x=${x + 3} y=${yy - 1} width="5" height="13" fill=${confCol(c.id)}/><text x=${x + 16} y=${yy + 10} font-size="12" fill="#15181b">${c.name}</text>`); }
    lx = W; head('Repères', 60);
    for (const [t, f] of [['Week-end', (x, yy) => html`<rect x=${x} y=${yy} width="18" height="11" fill="#eff1f3" stroke="#b9c0c7" stroke-width=".6"/>`], ['Férié, pont ou jour non travaillé', (x, yy) => html`<rect x=${x} y=${yy} width="18" height="11" fill="#e2e6ea" stroke="#b9c0c7" stroke-width=".6"/>`], ['Moyen indisponible', (x, yy) => html`<rect x=${x} y=${yy} width="18" height="11" fill="#d3d9df"/><rect x=${x} y=${yy} width="3" height="11" fill="#6b7680"/>`], ['Conflit', (x, yy) => html`<rect x=${x} y=${yy} width="18" height="11" fill="#ffffff" stroke="#b9c0c7" stroke-width=".6"/><rect x=${x + 15} y=${yy} width="3" height="11" fill="#d3202f"/>`], ['Jalon', (x, yy) => html`<path d=${`M${x + 9} ${yy}l5.5 5.5l-5.5 5.5l-5.5-5.5z`} fill="#8a96a1" stroke="#15181b" stroke-width=".8"/>`], ['Aujourd’hui', (x, yy) => html`<rect x=${x + 1} y=${yy} width="17" height="11" fill="none" stroke="#1d5fc4" stroke-width="2"/>`]]) put(24 + meas(t), (x, yy) => html`${f(x, yy)}<text x=${x + 24} y=${yy + 10} font-size="12" fill="#555d66">${t}</text>`);
    const title = o.title || `Calendrier ${y}`, sub = d.resource.name + (n ? ' : ' + (n === d.projects.length ? (n > 1 ? `les ${n} projets` : '1 projet') : pl(n, 'projet') + ` sur ${d.projects.length}`) : ''), own = d.resource.logo;
    const top = o.head && html`<text x=${M} y="38" font-size="28" font-weight="700" fill="#15181b">${title}</text><text x=${M} y="60" font-size="14" fill="#555d66">${cut(sub, W / 2)}</text><text x=${W - M} y="62" font-size="11" text-anchor="end" fill="#8a939c">${'Édité le ' + fmt(T)}</text>${own ? html`<image href=${own} x=${W - M - 140} y="10" width="140" height="36" preserveAspectRatio="xMaxYMid meet"/>` : html`<g transform=${`translate(${W - M - 127},12) scale(.5)`}>${tile(false)}<path d=${WORD} fill="#15181b"/></g>`}`;
    const node = html`<rect width=${W} height=${H} fill="#ffffff"/>${top}${cells}${grid}${marks}${shapes}${texts}${today}${leg}`;
    let el = null; if (o.el) { el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); render(node, el); el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H); el.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); el.setAttribute('font-family', 'Segoe UI, system-ui, sans-serif'); }
    return { el, node, W, H, title };
  } finally { K = k0; }
}
// Exports du calendrier : PDF (impression), image PNG, PowerPoint
const calName = () => `PlanWil Calendrier ${calYear()} ${rep.doc.resource.name}`;
function calExport(kind) {
  const d = rep.doc, o = { y: calYear(), ps: calShown(d), el: true };
  if (kind === 'png') { const { el, W, H } = yearDraw({ ...o, head: true }), k = 2, im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? download(calName() + '.png', b) : toast('L’image n’a pas pu être créée.')); }; im.onerror = () => toast('L’image n’a pas pu être créée.'); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el)); return; }
  if (kind === 'ppt') return exportPPTX({ tpl: '', lay: null, user: false, name: '', logo: true, foot: '' }, g => [{ ...yearDraw({ ...o, head: false, W: Math.round(1191 * g.area.w / g.area.h) }), title: `Calendrier ${o.y} : ${d.resource.name}` }], calName());
  printView({ paper: kind }, [yearDraw({ ...o, head: true }).el], calName());
}
// Choix des projets du calendrier ; un projet décoché l'est avec ses sous-projets
function toggleCal(p) { const d = rep.doc, off = new Set(ui.prefs.calOff || []), on = !off.has(p.id); E.fam(d, p).forEach(q => on ? off.add(q.id) : off.delete(q.id)); setPref('calOff', [...off]); paint(); }
// Page « Calendrier »
function Annee({ cal }) {
  const d = rep.doc, y = calYear(), ps = calShown(d), r = yearDraw({ y, ps, head: true, screen: true }), z = ui.calZ || 1, setY = v => { ui.calY = v; paint(); };
  const click = e => { const g = e.target.closest && e.target.closest('[data-t]'); if (g) goSel(g.getAttribute('data-t')); };
  return html`<div class="top"><div class="title"><strong>Calendrier ${y}</strong><span class="meta">${d.resource.name}</span></div>
      <div class="grp"><button title="Année précédente" aria-label="Année précédente" onClick=${() => setY(y - 1)}>◀</button><button class=${y === E.parts(E.today()).y ? 'on' : ''} title="Revenir à l’année en cours" onClick=${() => setY(0)}>${E.parts(E.today()).y}</button><button title="Année suivante" aria-label="Année suivante" onClick=${() => setY(y + 1)}>▶</button></div>
      <button class="btn" aria-haspopup="menu" title="Choisir les projets du calendrier" onClick=${e => openMenu(e, 'calp')}>${ps.length === d.projects.length ? 'Tous les projets' : pl(ps.length, 'projet') + ` sur ${d.projects.length}`} ▾</button>
      <div class="grp" title="Taille à l’écran"><button aria-label="Réduire" title="Réduire" disabled=${z <= .6} onClick=${() => { ui.calZ = Math.max(.6, z - .2); paint(); }}>−</button><button class=${z === 1 ? 'on' : ''} title="Toute la largeur de l’écran" onClick=${() => { ui.calZ = 1; paint(); }}>Ajuster</button><button aria-label="Agrandir" title="Agrandir" disabled=${z >= 2.4} onClick=${() => { ui.calZ = Math.min(2.4, z + .2); paint(); }}>+</button></div>
      <span class="grow"/><button class="btn" aria-haspopup="menu" title="PDF A2, A3 ou A4, image PNG ou PowerPoint" onClick=${e => openMenu(e, 'calx')}>Exporter ▾</button></div>
    <div class="yearcal" onClick=${click}><svg class="yearsvg" viewBox=${`0 0 ${r.W} ${r.H}`} style=${{ width: z * 100 + '%' }} font-family="Segoe UI Variable Text, Segoe UI, system-ui, sans-serif" role="img" aria-label=${`Calendrier ${y} : ${pl(ps.length, 'projet')}`}>${r.node}</svg></div>`;
}

/* ---------- planning interactif ---------- */
let scEl = null, tableW = 0;
// Zoom en gardant le jour sous la souris (cx) au même endroit.
const zoomTo = (px, cx) => { const a = ui.r, w = scEl.clientWidth - tableW; cx = cx ?? w / 2; const i = a.i0 + (scEl.scrollLeft + cx) / ui.px; ui.px = Math.min(60, Math.max(.8, px)); ui.keep = { i, cx }; paint(); };
// Fait défiler le planning jusqu'à un jour (frac : sa place dans la largeur visible).
const goTo = (day, frac = .25) => { if (!scEl) return; scEl.scrollLeft = ui.r.x(day) - (scEl.clientWidth - tableW) * frac; };
/* Place à garder à droite pour le nom des dernières activités */
const labelRoom = (cal, d) => { const ps = ui.view === 'moyen' ? d.projects : shown(d), l = ps.flatMap(p => p.tasks).filter(t => ui.view !== 'moyen' || t.moyen || d.projects.some(p => isMacro(p, t))), e = Math.max(0, ...l.map(t => E.E(cal, t))); return Math.min(360, Math.max(130, ...l.filter(t => E.E(cal, t) > e - 14).map(t => boldW(t.name || '') + 60))); };
// Cadre le planning pour voir toutes les activités de la vue.
function fitAll() { const d = rep.doc, cal = E.calendar(d.settings), s = ui.view === 'conf' ? (l => l.length ? { start: Math.min(...l.map(t => E.S(t))), end: Math.max(...l.map(t => E.E(cal, t))) } : null)([...confSet().hot].map(id => find(d, id).t)) : focusIds(d) ? spanOf(cal, shown(d)) : null, x = s ? { a: s.start, b: s.end } : extent(d, cal); if (!x) return; const w = scEl.clientWidth - tableW - labelRoom(cal, d); ui.px = Math.min(40, Math.max(.8, w / (axis(x.a, x.b, 1, visDays(d)).W + 3))); ui.keep = { day: x.a, cx: ui.px * 1.5 }; paint(); }

/* Suite de l'info-bulle : avancement, liens, conflits, début des notes */
function tipMore({ p, t }, cal) {
  const d = rep.doc, nm = (o, q) => `« ${q.name || 'Sans nom'} »` + (o !== p ? ` (${o.name})` : ''), some = l => l.slice(0, 3).join(', ') + (l.length > 3 ? ` et ${pl(l.length - 3, 'autre')}` : ''), out = [], T = E.today(), e = E.E(cal, t);
  if (t.dur) out.push(['', `Fait à ${t.done} %${t.done < 100 && e < T ? ', en retard' : ''}`]); else if (t.done >= 100) out.push(['', 'Atteint']); else if (e < T) out.push(['bad', 'En retard']);
  if (t.who) out.push(['', 'Responsable : ' + t.who]);
  if (t.dur && t.moyen && t.conf) out.push(['', 'Configuration : ' + confN(t.conf)]);
  if (!t.dur && t.prob != null && t.done < 100) out.push([t.prob < 50 ? 'bad' : '', `Probabilité : ${t.prob} %`]);
  const pre = t.preds.map(l => find(d, l.id)).filter(Boolean).map(x => nm(x.p, x.t)), suc = d.projects.flatMap(o => o.tasks.filter(q => q.preds.some(l => l.id === t.id)).map(q => nm(o, q))); if (pre.length) out.push(['', 'Après ' + some(pre)]); if (suc.length) out.push(['', 'Avant ' + some(suc)]);
  const inn = new Set([t.id, ...E.desc(p, t.id).map(x => x.id)]), cf = [...new Set(E.conflicts(cal, d).filter(c => inn.has(c.a.t.id) || (c.b && inn.has(c.b.t.id))).map(c => c.b ? (inn.has(c.a.t.id) ? c.b : c.a).p.name : 'indisponibilité'))]; if (cf.length) out.push(['bad', 'Conflit : ' + some(cf)]);
  const n = t.notes.trim().replace(/\s+/g, ' '); if (n) out.push(['nt', n.length > 140 ? n.slice(0, 139) + '…' : n]); return out;
}
// Le planning : colonne des noms, échelle, rail du moyen, barres et liens ; glisser, étirer et lier à la souris.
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
    if (ui.reveal) { const id = ui.reveal, f = find(rep.doc, id); const u = f ? E.ups(f.p, f.t).map(x => x.id) : []; if (ui.view === 'moyen' && u.some(x => !ui.det.has(x))) { u.forEach(x => ui.det.add(x)); return paint(); } if (ui.view !== 'moyen' && u.some(x => ui.collapsed.has(x))) { u.forEach(x => ui.collapsed.delete(x)); saveFold(); return this.forceUpdate(); } ui.reveal = null; const i = rowsOf(rep.doc).findIndex(q => q.t && q.t.id === id); if (f) { const x = ui.r.x(E.S(f.t)), w = scEl.clientWidth - tableW; if (x < scEl.scrollLeft || x > scEl.scrollLeft + w - 80) goTo(E.S(f.t), .35); } if (i >= 0) { const y = (i + 2) * RH + this.hh, v = scEl.clientHeight; if (y > scEl.scrollTop + v) scEl.scrollTop = y - v; else if (i * RH < scEl.scrollTop) scEl.scrollTop = i * RH; } }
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
      else { const sp = famSpan(cal, rep.doc, getP(rep.doc, pid)), ns = snap(ui.r.shift(sp.start, k)), q = ns >= sp.start ? cal.count(sp.start, ns) - 1 : 1 - cal.count(ns, sp.start); fn = d => { const p = getP(d, pid); if (!p) return false; E.fam(d, p).forEach(x => x.tasks.forEach(t => { t.start = E.toISO(cal.add(E.S(t), q)); })); }; }
      ui.preview = k ? rep.preview(fn) : null; const f = id && find(D(), id), sp = !id && famSpan(cal, D(), getP(D(), pid));
      ui.tip = { x: last.clientX, y: last.clientY, b: f ? f.t.name : getP(D(), pid).name, l: f ? (f.t.dur ? `${fmt(E.S(f.t), 'l')} au ${fmt(E.E(cal, f.t), 'l')}, ${wd(f.t.dur)}` : fmt(E.S(f.t), 'l')) : `${fmt(sp.start)} au ${fmt(sp.end)}` }; paint();
    };
    const mv = ev => { last = ev; if (!moved && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 4) return; if (lock) return; if (!moved) { moved = true; document.body.classList.add('dragging'); timer = setInterval(() => { const b = scEl.getBoundingClientRect(), l = b.left + tableW; const v = last.clientX > b.right - 30 ? 14 : last.clientX < l + 20 ? -14 : 0; if (v) { scEl.scrollLeft += v; upd(); } }, 30); } upd(); };
    const stop = ok => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', no); window.removeEventListener('keydown', esc, true); clearInterval(timer); document.body.classList.remove('dragging');
      const dr = ui.drag; ui.drag = null; ui.press = false; ui.preview = null; ui.tip = null; if (ok && !moved && many) return select(id); if (ok && !moved && grp) return detail(id); if (!ok || !moved) return paint();
      if (kind === 'link') { if (dr && dr.over) addLink(id, dr.over); else paint(); return; }
      if (!fn || !n) return paint(); if (kind === 'move' && !last.shiftKey && !many) setStart(id, this.want); else actAsk(fn);
    };
    const up = ev => { last = ev; stop(true); }, no = () => stop(false), esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(false); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', no); window.addEventListener('keydown', esc, true);
  };
  hover = e => { if (ui.drag || document.body.classList.contains('dragging') || e.buttons) return;
    const xl = e.target.closest('.xl'); if (xl) { clearTimeout(this.ht); const o = find(rep.doc, xl.dataset.go), id = 'x' + xl.dataset.go + xl.dataset.k; if (o && (!ui.tip || ui.tip.id !== id)) { ui.tip = { id, x: e.clientX, y: e.clientY, b: (xl.dataset.k === 'in' ? 'Vient après : ' : 'Vient avant : ') + (o.t.name || 'Sans nom'), l: o.p.name, m: 'Cliquer pour afficher les deux projets' }; paint(); } return; }
    const g = e.target.closest('.b[data-t]'), f = g && find(rep.doc, g.dataset.t), was = ui.tip; clearTimeout(this.ht);
    if (!f) { const dt = dayTip(e); if (dt) { if (was && was.id === dt.id) return; if (was) { ui.tip = null; paint(); } const x = e.clientX, y = e.clientY; this.ht = setTimeout(() => { if (ui.preview || ui.drag) return; ui.tip = { ...dt, x, y }; paint(); }, 450); return; } if (was) { ui.tip = null; paint(); } return; } const x = e.clientX, y = e.clientY; if (was && was.id === f.t.id) return; if (was) { ui.tip = null; paint(); }
    this.ht = setTimeout(() => { if (ui.preview || ui.drag) return; const cal = E.calendar(rep.doc.settings); ui.tip = { id: f.t.id, x, y, b: f.t.name || 'Sans nom', l: projPath(f.p), more: tipMore(f, cal), m: f.t.dur ? `${fmt(E.S(f.t), 'l')} au ${fmt(E.E(cal, f.t), 'l')}, ${wd(f.t.dur)}` : MIL[E.milKind(f.t)] + ', ' + fmt(E.S(f.t), 'l'), n: isMacro(f.p, f.t) ? `Macro-activité, ${pl(E.desc(f.p, f.t.id).length, 'sous-activité')}${g.dataset.g ? (ui.det.has(f.t.id) ? '. Cliquer pour replier' : '. Cliquer pour le détail') : ''}` : f.t.moyen && f.t.dur ? (f.t.prov ? 'Réservation à confirmer sur ' : 'Occupe ') + rep.doc.resource.name : '' }; paint(); }, 450); };
  grip = (e, q) => {
    e.preventDefault(); const p = q.p, all = rowsOf(rep.doc), first = all.findIndex(x => x.t && x.p.id === p.id), R = all.filter(x => x.t && x.p.id === p.id); let to = null; const body = e.currentTarget.closest('.body');
    const mv = ev => { to = Math.max(0, Math.min(R.length, Math.round((ev.clientY - body.getBoundingClientRect().top) / RH) - first)); ui.drop = R[to] ? R[to].t.id : 'end'; paint(); };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); ui.drop = null; if (to == null) return paint();
      const nx = R[to], pv = R[to - 1], own = new Set([q.t.id, ...E.desc(p, q.t.id).map(t => t.id)]); if (nx && own.has(nx.t.id)) return paint();
      const anc = pv ? [pv.t.id, ...E.ups(p, pv.t).map(t => t.id)] : [], par = q.t.parent && anc.includes(q.t.parent) ? q.t.parent : nx ? nx.t.parent : ''; let loop = false;      // reste dans sa macro tant qu'on la dépose dedans ou juste à la fin
      if (!fits(p, q.t.id, par)) return toast(TOP);
      act(d => { const P = getP(d, p.id), blk = P.tasks.filter(t => own.has(t.id)); P.tasks = P.tasks.filter(t => !own.has(t.id)); const j = nx ? P.tasks.findIndex(t => t.id === nx.t.id) : P.tasks.length; blk.forEach(t => { delete t.ord; }); blk.find(t => t.id === q.t.id).parent = par; P.tasks.splice(j, 0, ...blk); E.cleanLinks(d); if (E.hasLoop(E.all(d))) { loop = true; return false; } });
      if (loop) toast('Impossible : les liens formeraient une boucle.'); paint();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  render() {
    const d = D(), cal = E.calendar(d.settings), conf = this.props.conf, moy = ui.view === 'moyen', rows = rowsOf(d), single = getP(d, ui.view), bad = badSet(conf), sel = new Set(multi());
    const cw = this.w || 1100, full = ui.full && !moy, wide = innerWidth >= 1280; const tk = moy ? 'tMoyen' : full ? (wide ? 'tLarge' : 'tMoyenne') : 'tNom', t0 = { tMoyen: [260, 170], tLarge: [532, 430], tMoyenne: [420, 320], tNom: [230, 120] }[tk].map((v, i) => i ? v : v + Math.max(0, Math.max(0, ...rows.map(q => (q.lvl || 0) + (q.base || 0))) - 1) * 20), tmax = Math.max(t0[1], cw - 160); tableW = Math.max(t0[1], Math.min(tmax, sz(tk, t0[0]))); const px = ui.px, width = Math.max(200, cw - tableW), r = ui.r = range(d, cal, width); ui.r0 = r.a;
    const TW = r.W, rk = moy ? 'bandeMoyen' : 'bande', RL = sz(rk, moy ? 64 : 40) + (!moy && laneOn(d) ? 17 : 0); this.hh = SC + RL; const bodyH = rows.length * RH, sl = scEl ? scEl.scrollLeft : 0, win = [sl - 300, sl + width + 300, sl];
    const ids = new Map(conf.map(c => [c.key, c])), dr = ui.drag; let from = null; if (dr) { const i = rows.findIndex(q => q.t && q.t.id === dr.from); if (i >= 0) from = [r.x(E.E(cal, rows[i].t) + 1) + 8, i * RH + 16]; }
    return html`<div class=${'scroll' + (moy ? ' fit' : '') + (moy && ui.prefs.size.bas ? ' free' : '')} ref=${x => { if (x) scEl = x; }} onScroll=${this.onScroll}><div class="canvas" style=${{ width: tableW + TW }}>
      <div class="head" onPointerDown=${e => { if (e.target.closest('.railsvg')) this.down(e); }} onPointerMove=${this.hover} onPointerLeave=${this.hover}>
        <div class="hr"><div class="hl cols" style=${{ width: tableW, height: SC }}>${moy ? html`<div class="c name" style="padding-left:12px" title="Projets qui occupent le moyen, avec leurs macro-activités">Projet<${Levels}/></div><div class="c r" style="width:86px;padding-right:10px" title="Taux d’occupation du moyen par ce projet">Occupation</div>` : html`<button class="colt" aria-expanded=${full} title=${full ? 'Ne garder que les noms, pour laisser plus de place aux barres' : 'Afficher les dates, les durées et l’occupation du moyen'} onClick=${() => { ui.full = !ui.full; ui.keep = { i: ui.r.i0 + scEl.scrollLeft / ui.px, cx: 0 }; paint(); }}>${full ? '◂ Masquer les colonnes' : 'Afficher les colonnes ▸'}</button><div style="width:22px"/><div class="c name" title="Nom de l’activité. Glisser une ligne par sa poignée la déplace">Activité<${Levels}/></div>${full && html`<div class="c" style="width:112px;padding-left:6px" title="Date de début ; les activités liées suivent">Début</div><div class="c r" style="width:50px;padding-right:7px" title="Durée en jours travaillés ; 0 en fait un jalon">Jours</div>${wide && html`<div class="c" style="width:112px;padding-left:6px" title="Date de fin ; la changer change la durée">Fin</div>`}<div class="c" style="width:48px;text-align:center" title=${'Occupe ' + d.resource.name}>Moyen</div>`}`}<${Split} k=${tk} now=${() => tableW} min=${t0[1]} max=${() => tmax} label="Largeur du tableau" style=${{ height: (scEl ? scEl.clientHeight : 200) + 'px' }}/></div>
          <svg width=${TW} height=${SC}><${Scale} r=${r} px=${px} cal=${cal} win=${win}/></svg></div>
        <div class="hr"><div class="hl railc" style=${{ width: tableW, height: RL }}>${d.resource.photo && html`<img class="pic" src=${d.resource.photo} alt="" width=${Math.min(RL - 12, 90)} height=${Math.min(RL - 12, 90)}/>`}<button onClick=${() => { ui.view = 'moyen'; paint(); }} title="Voir le planning du moyen"><b>${d.resource.name}</b>${moy ? html`<small>Occupation, tous projets</small>` : ''}</button>${conf.length ? html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>` : ''}</div>
          <svg class=${'railsvg layer ' + (moy ? '' : 'ro')} style="position:static" width=${TW} height=${RL}><${Defs}/><${Rail} d=${d} cal=${cal} conf=${conf} r=${r} px=${px} h=${RL} focus=${focusIds(d)} sel=${ui.sel && ui.sel.id} inter=${moy}/></svg><${Split} k=${rk} h now=${() => RL} min=${moy ? 44 : 28} max=${() => 180} label="Hauteur de la bande du moyen"/></div></div>
      <div class="body" style="position:relative" onPointerMove=${this.hover} onPointerLeave=${this.hover}>
        <svg class="layer" style=${{ left: tableW }} width=${TW} height=${bodyH} onPointerDown=${this.down}><${Back} r=${r} px=${px} cal=${cal} h=${bodyH} win=${win}/>
          ${!moy && ui.prefs.links && html`<${Links} rows=${rows} r=${r} px=${px} cal=${cal} inter hot=${ui.sel}/>`}<${Bars} rows=${rows} r=${r} px=${px} cal=${cal} badIds=${bad} inter d=${d}/>${!moy && ui.prefs.links && html`<${ExtMarks} rows=${rows} r=${r} px=${px} cal=${cal} d=${d}/>`}<${Ghosts} rows=${rows} r=${r} cal=${cal}/>
          ${from && html`<path d=${`M${from[0]},${from[1]}L${dr.x},${dr.y}`} stroke=${K.accent} stroke-width="2" stroke-dasharray="5 4" fill="none" pointer-events="none"/>`}</svg>
        ${rows.map(q => { const t = q.t; if (q.add) return html`<${AddRow} key=${q.key} pid=${q.p.id} w=${tableW} parent=${q.add === q.p.id ? '' : q.add} after=${q.after} inline=${!q.stay && q.add} stay=${q.stay} pad=${18 + (q.base + q.lvl) * 16}/>`; if (q.rate) return html`<div key="rate" class="row rate"><div class="cells" style=${{ width: tableW }}><span style="width:12px"/><span class="c name">Taux d’occupation</span><button class="btn small" style="margin-right:8px" onClick=${() => { ui.dlg = 'use'; paint(); }}>Détail</button></div><div class="track"/></div>`; if (q.more) return html`<div key=${q.key} class="row proj"><div class="cells" style=${{ width: tableW }}/><div class="track"/></div>`; if (!t) { const s = q.base ? E.span(cal, q.p) : spanOf(cal, shown(d).filter(x => x === q.p || x.parent === q.p.id)), n = q.lane && q.p.tasks.reduce((a, x) => a + (x.moyen ? x.dur : 0), 0); return html`<div key=${q.key} class=${'row proj' + (q.base ? ' subp' : '')}><div class="cells" style=${{ width: tableW }}>${q.proj ? html`<button class="ico" style=${`width:26px;flex:none;margin-left:${(q.base || 0) * 16}px`} aria-label="Plier ou déplier" onClick=${() => fold(q.p.id)}>${ui.collapsed.has(q.p.id) ? '▸' : '▾'}</button>` : html`${q.lane && laneMacros(q.p).length ? html`<button class="ico" style="width:26px" aria-expanded=${laneMacros(q.p).every(m => ui.det.has(m.id))} title="Voir ou masquer le détail" aria-label=${'Détail de ' + q.p.name} onClick=${() => detail(...laneMacros(q.p).map(m => m.id))}>${laneMacros(q.p).every(m => ui.det.has(m.id)) ? '▾' : '▸'}</button>` : html`<span style="width:26px"/>`}`}<${Pic} p=${q.p} s=${24} style=${{ marginRight: '8px' }}/><button class="linkb c name" style="color:inherit" onClick=${() => { ui.view = q.p.id; ui.sel = null; paint(); }} title=${q.p.parent && getP(d, q.p.parent) ? 'Sous-projet de ' + getP(d, q.p.parent).name : 'Ouvrir ce projet'}>${q.p.name}</button>${q.proj && html`<button class="ico padd" title="Ajouter une activité" aria-label=${'Ajouter une activité à ' + q.p.name} onClick=${() => openAdd(q.p.id)}>+</button>`}${q.proj && html`<button class="ico" title="Options du projet" aria-label=${'Options de ' + q.p.name} onClick=${e => openMenu(e, 'proj', q.p.id)}>•••</button>`}${q.lane ? html`<span class="c r num" style="width:86px;padding-right:10px">${pl(n, 'jour')}</span>` : full && s ? html`<span class="c num" style="width:112px;padding-left:7px">${num(s.start)}</span><span class="c r num" style="width:50px;padding-right:7px">${cal.count(s.start, s.end)}</span>${wide && html`<span class="c num" style="width:112px;padding-left:7px">${num(s.end)}</span>`}<span style="width:48px"/>` : ''}</div><div class="track"/></div>`; }
          if (q.sub) return html`<div key=${q.key} data-row=${t.id} class=${'row lv' + q.lvl + (ui.sel && ui.sel.id === t.id ? ' sel' : '')}><div class="cells" style=${{ width: tableW }}>${q.macro && q.det && html`<button class="ico chev" style=${{ marginLeft: q.lvl * 16 + 'px' }} aria-expanded=${!q.folded} aria-label=${(q.folded ? 'Déplier ' : 'Replier ') + t.name} onClick=${() => detail(t.id)}>${q.folded ? '▸' : '▾'}</button>`}<button class="linkb c name" style=${`color:inherit;padding-left:${q.macro && q.det ? 4 : 24 + q.lvl * 16}px` + (q.macro ? ';font-weight:600' : '') + (t.dur ? '' : ';color:var(--mil)')} title=${(q.sub.trim() ? q.sub + ' : ' : '') + t.name} onClick=${() => goSel(t.id)}>${!t.dur && html`<${IcoMil} t=${t}/>`}${t.name || 'Sans nom'}${q.sub.trim() && html`<small class="fld"> ${q.sub}</small>`}</button><span class="c r num" style="width:86px;padding-right:10px">${t.moyen && t.dur ? pl(t.dur, 'jour') : ''}</span></div><div class="track"/></div>`;
          return html`<div key=${q.key} data-row=${t.id} class=${'row lv' + q.lvl + (q.macro ? ' macro' : q.child ? ' child' : '') + (t.dur ? '' : ' mil') + (sel.has(t.id) || (ui.sel && ui.sel.id === t.id) ? ' sel' : '') + (ui.drop === t.id ? ' drop' : '') + (q.ctx ? ' ctx' : '') + (bad.has(t.id) ? ' bad' : q.macro && q.desc && q.desc.some(k => bad.has(k.id)) ? ' badin' : '')}><div class="cells" style=${{ width: tableW }} onPointerDown=${e => { if (e.button) return; if (e.ctrlKey || e.shiftKey) { e.preventDefault(); return selectMore(t.id, e.shiftKey); } if (e.target.closest('.hov') && sel.has(t.id)) return; if (!ui.sel || ui.sel.id !== t.id || ui.multi.size) { ui.reveal = t.id; select(t.id); } }} onClickCapture=${e => { if (e.ctrlKey || e.shiftKey) { e.preventDefault(); e.stopPropagation(); } }} onfocusin=${e => { if (e.target.matches('input') && (!ui.sel || ui.sel.id !== t.id)) { ui.reveal = t.id; select(t.id); } }}><span class="grip" title=${bad.has(t.id) ? 'En conflit : cliquez sur l’activité pour voir pourquoi. Glisser pour réordonner.' : q.macro && q.desc && q.desc.some(k => bad.has(k.id)) ? 'Une sous-activité est en conflit. Glisser pour réordonner.' : 'Glisser pour réordonner'} onPointerDown=${e => { if (!e.ctrlKey && !e.shiftKey && !e.button && ui.view !== 'conf') this.grip(e, q); }} style=${isList() ? 'width:26px' : ''}>${bad.has(t.id) ? html`<i class="cfx" aria-label="En conflit">!</i>` : q.macro && q.desc && q.desc.some(k => bad.has(k.id)) ? html`<i class="cfx in" aria-label="Sous-activité en conflit">!</i>` : '⠿'}</span>
            ${q.macro && html`<button class="ico chev" style=${{ marginLeft: (q.base + q.lvl) * 16 + 'px' }} aria-expanded=${!q.folded} aria-label=${(q.folded ? 'Déplier ' : 'Replier ') + t.name} title=${q.folded ? 'Déplier' : 'Replier'} onClick=${() => fold(t.id)}>${q.folded ? '▸' : '▾'}</button>`}
            <div class="c name" style=${q.macro ? {} : { paddingLeft: (q.base + q.lvl) * 16 + (q.lvl ? 8 : 2) + 'px' }}><span class="hov">${q.child && html`<button class="ico" title="Remonter d’un niveau (Alt + ←)" aria-label="Remonter d’un niveau" onClick=${() => outdent(orMulti(t.id))}>⇤</button>`}${above(q.p, t) && (multi().includes(t.id) || fits(q.p, t.id, above(q.p, t).id)) && html`<button class="ico" title="Ranger dans l’activité du dessus (Alt + →)" aria-label="Ranger dans l’activité du dessus" onClick=${() => indent(orMulti(t.id))}>⇥</button>`}${q.lvl < E.MAXL - 1 && html`<button class="ico" title="Ajouter une sous-activité" aria-label=${'Ajouter une sous-activité à ' + t.name} onClick=${() => openAdd(t.id)}>+</button>`}<button class="ico" title="Insérer une activité en dessous" aria-label=${'Insérer une activité sous ' + t.name} onClick=${() => openIns(t.id)}>↧</button></span>${!t.dur && html`<${IcoMil} t=${t}/>`}<${Field} key="n" value=${t.name} title=${t.name} aria-label="Nom" set=${v => onTask(t.id, x => { x.name = v; }, 'n' + t.id)}/>${q.ok && html`<small class="okc" title="N’est plus en conflit">réglé</small>`}</div>
            ${full && html`<div class="c" style="width:112px"><${Field} key="s" type="date" value=${t.start} aria-label="Début" set=${v => editStart(t.id, E.fromISO(v))}/></div> ${q.macro ? html`<div class="c num r" style="width:50px;padding-right:7px" title="Durée calculée d’après les sous-activités">${t.dur}</div>` : html`<div class="c num" style="width:50px"><${Field} key="d" type="number" min="0" value=${t.dur} aria-label="Durée en jours ouvrés" title="Jours ouvrés (0 = jalon)" set=${v => setDur(t.id, v)}/></div>`}${wide && html`<div class="c" style="width:112px"><${Field} key="e" type="date" value=${E.toISO(E.E(cal, t))} aria-label="Fin" title=${FINT} set=${v => setEnd(t.id, E.fromISO(v))}/></div>`}<div class="c" style="width:48px;text-align:center">${t.dur ? html`<${Toggle} on=${q.macro ? q.kids.every(k => k.moyen || !k.dur) : t.moyen} mix=${q.macro && q.kids.some(k => k.moyen)} label=${q.macro ? 'Toutes les sous-activités occupent ' + d.resource.name : 'Occupe ' + d.resource.name} set=${v => setMoyen(t.id, v)}/>` : ''}</div>`}</div><div class="track"/></div>`; })}
        ${single && !isList() && html`<${AddRow} key=${'add' + single.id} pid=${single.id} w=${tableW} drop=${ui.drop === 'end'}/>`}
        ${ui.view === 'conf' && !rows.length && html`<div style="padding:22px 14px;color:var(--soft);position:sticky;left:0;width:520px">Aucun conflit : ${d.resource.name} n’est jamais demandé par deux projets le même jour, ni pendant une indisponibilité.</div>`}
        ${moy && !rows.length && html`<div style="padding:22px 14px;color:var(--soft);position:sticky;left:0;width:520px">Aucune activité n’occupe encore ${d.resource.name}. Dans un projet, activez la colonne « Moyen » sur les activités concernées.</div>`}
      </div></div></div>`;
  }
}
// Ligne d'ajout d'une activité, avec propositions de la base et des modèles.
function AddRow({ pid, w, drop, parent: into, after, inline, stay, pad }) {
  const [up, setUp] = useState(0), pp = getP(D(), pid), lr = into || after || !pp ? null : lastRow(pid), chn = lr ? E.ups(pp, lr).map(t => t.id) : [], parent = into || (after ? '' : chn[up]) || '', aT = after && pp && pp.tasks.find(t => t.id === after), inT = parent && pp && pp.tasks.find(t => t.id === parent);      // up : niveaux remontés avec ⇤
  const [v, set] = useState(''), [i, setI] = useState(null), [shut, setShut] = useState(true), ref = useRef(), box = useRef();
  const list = shut || (!v.trim() && i == null) ? [] : [...E.suggest(actTpls().filter(m => tplFits(pid, m, parent)), v, 4).map(m => { const x = tplMeta(m); return { key: 'm' + m.id, name: m.name, tpl: m, dur: x.days, moyen: x.moyen, src: ['Modèle, ' + (x.macro ? x.text : 'activité simple')], notes: '' }; }), ...E.suggest(E.library(rep.doc), v, 8)].slice(0, 9), cur = i != null ? Math.min(i, list.length - 1) : list[0] && v.trim() && E.plain(list[0].name) === E.plain(v) ? 0 : -1;   // nom identique : proposé d'office
  const go = m => { const n = m ? m.name : v.trim(); if (n) { if (m && m.tpl) addFromTpl(pid, m.tpl, parent, after); else addTask(pid, n, m, parent, after); setUp(0); set(''); setI(null); setShut(true); } };
  const key = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shut) { setShut(false); setI(0); return; } const d = e.key === 'ArrowDown' ? 1 : -1, k = cur + d; setI(k < 0 || k >= list.length ? -1 : k); }
    else if (e.key === 'Enter') { e.preventDefault(); go(cur >= 0 ? list[cur] : null); } else if (e.key === 'Escape') { e.stopPropagation(); if (list.length) { setShut(true); setI(null); } else { set(''); e.target.blur(); if (inline) { ui.addTo = ui.addAfter = null; paint(); } } }
  }; useLayoutEffect(() => { if (inline) ref.current.focus(); }, []);
  useLayoutEffect(() => { const b = box.current; if (!b) return; const r = ref.current.getBoundingClientRect(), h = b.offsetHeight, below = innerHeight - r.bottom - 10; b.style.left = r.left + 'px'; b.style.top = (h <= below || r.top < h ? r.bottom + 3 : r.top - h - 3) + 'px'; });
  return html`<div class=${'addrow row' + (drop ? ' drop' : '') + (inline || stay ? ' sub' : '')}><div class="cells" style=${{ width: w, ...(pad != null || parent ? { paddingLeft: (pad ?? 18) + (into ? 0 : (chn.length - Math.min(up, chn.length)) * 16) + 'px' } : {}) }}>${!into && !after && parent && html`<button class="ico" style="flex:none;margin-right:-4px" title="Saisir un niveau plus haut" aria-label="Saisir un niveau plus haut" onPointerDown=${e => e.preventDefault()} onClick=${() => setUp(up + 1)}>⇤</button>`}<input type="text" id=${inline ? 'addsub' : 'addtask'} ref=${ref} autocomplete="off" role="combobox" aria-expanded=${list.length > 0} aria-controls="sugg" aria-activedescendant=${cur >= 0 ? 'sg' + cur : null} placeholder=${aT ? `Insérer sous « ${aT.name || 'Sans nom'} », puis Entrée` : into ? 'Sous-activité, puis Entrée' : inT ? `Ajouter dans « ${inT.name || 'Sans nom'} », puis Entrée` : 'Ajouter une activité, puis Entrée'} value=${v} onPaste=${e => { const x = e.clipboardData && e.clipboardData.getData('text/plain'); if (x && /\n[\s\S]*\S/.test(x.trim())) { e.preventDefault(); openPaste(pid, parent, x); } }} onInput=${e => { set(e.target.value); setI(null); setShut(false); }} onKeyDown=${key} onBlur=${() => { setShut(true); setI(null); if (inline && ref.current && !ref.current.value.trim()) setTimeout(() => { if (document.activeElement === ref.current) return; if (after ? ui.addAfter === after : ui.addTo === inline) { ui.addTo = ui.addAfter = null; paint(); } }, 150); }}/>${w > 300 && html`<button class="btn small" style="flex:none" title="Ajouter une activité ou une macro-activité depuis un modèle" onPointerDown=${e => e.preventDefault()} onClick=${() => openTpl(pid, parent)}>Modèles</button><label title="Lie la prochaine activité saisie à celle du dessus. Sans nom en cours de saisie, cocher lie tout de suite l’activité choisie, ou la dernière."><input type="checkbox" checked=${chainOf(parent)} onPointerDown=${e => e.preventDefault()} onChange=${e => tickChain(pid, parent, e.target.checked, !!v.trim())}/>liée à la précédente</label>`}</div>
    ${list.length > 0 && html`<div class="menu sugg" ref=${box}><div role="listbox" id="sugg" aria-label="Activités enregistrées">${list.map((m, k) => html`<button key=${m.key} id=${'sg' + k} role="option" tabindex="-1" aria-selected=${k === cur} class=${k === cur ? 'on' : ''} onPointerDown=${e => { e.preventDefault(); go(m); }}><span class="nm">${m.name}<small>${m.src.slice(0, 2).join(', ')}${m.src.length > 2 ? ` et ${pl(m.src.length - 2, 'autre')}` : ''}${m.notes ? (m.src.length ? ', ' : '') + 'avec notes' : ''}</small></span><span class="num">${m.dur ? pl(m.dur, 'jour') : 'jalon'}</span><i class=${m.moyen ? 'rl on' : 'rl'} title=${m.moyen ? 'Occupe ' + rep.doc.resource.name : ''}/></button>`)}</div><div class="hint">${cur >= 0 ? 'Entrée pour reprendre cette activité, Échap pour fermer' : '↓ pour choisir, Entrée pour une nouvelle activité'}</div></div>`}</div>`;
}

// Aide du champ de fin.
const FINT = 'Changer la fin décale le début, la durée ne change pas. Si vous venez de saisir le début, c’est la durée qui change.';
/* ---------- panneau d'une activité ---------- */
const inspW = () => ui.prefs.size.droite ? { width: ui.prefs.size.droite + 'px' } : {};
// Panneau de l'activité sélectionnée : dates, durée, moyen, configuration, responsable, liens, avancement, notes.
function Inspector({ conf }) {
  const x = find(D(), ui.sel.id); if (!x) return null; const { p, t } = x, sub = E.kids(p, t.id), lv = E.leaves(p, t.id), mac = sub.length > 0, inn = new Set([t.id, ...E.desc(p, t.id).map(q => q.id)]), path = E.ups(p, t).reverse(), tops = p.tasks.filter(q => !inn.has(q.id) && fits(p, t.id, q.id)), d = D(), cal = E.calendar(d.settings), mine = conf.filter(c => c.a.t.id === t.id || (c.b && c.b.t.id === t.id)), suc = d.projects.flatMap(o => o.tasks.filter(q => q.preds.some(l => l.id === t.id)).map(q => [o, q])), no = E.blocked(E.all(d), t.id), can = [p, ...d.projects.filter(o => o !== p)].map(o => [o, o.tasks.filter(q => !no.has(q.id) && !t.preds.some(l => l.id === q.id))]).filter(o => o[1].length);
  const free = t.moyen && t.dur && mine.some(c => !c.chg) ? E.nextFree(cal, d, p, t, E.S(t)) : null, pl1 = (id, f) => onTask(t.id, q => { f(q.preds.find(l => l.id === id)); });
  return html`<aside class="insp" style=${inspW()} key=${t.id}><div class="hd"><${Pic} p=${p}/><span class="grow">${p.name}</span><button class="ico" aria-label="Fermer" onClick=${() => select(null)}>✕</button></div>
    ${path.length > 0 && html`<div class="fld path">${path.map(u => html`<button key=${u.id} class="linkb" onClick=${() => goSel(u.id)}>${u.name || 'Sans nom'}</button><span>›</span>`)}niveau ${path.length + 1}</div>`}
    <label>${mac ? 'Macro-activité' : !t.dur ? html`<${IcoMil} t=${t}/> Jalon` : t.parent ? 'Sous-activité' : 'Activité'}<${Field} value=${t.name} set=${v => onTask(t.id, q => { q.name = v; }, 'n' + t.id)}/></label>
    <div><div class="two eq"><label>${t.dur ? 'Début' : 'Date'}<${Field} type="date" value=${t.start} set=${v => editStart(t.id, E.fromISO(v))}/></label>${t.dur > 0 && html`<label title=${FINT}>Fin<${Field} type="date" value=${E.toISO(E.E(cal, t))} set=${v => setEnd(t.id, E.fromISO(v))}/></label>`}</div>
      <div class="durl">${mac ? html`<span class="fld" style="align-self:start">${pl(t.dur, "jour")}</span>` : html`<label>Jours ouvrés<${Field} type="number" min="0" value=${t.dur} set=${v => setDur(t.id, v)}/></label>`}<span class="fld">${t.dur ? html`Du ${fmt(E.S(t), 'l')}<br/>au ${fmt(E.E(cal, t), 'l')}` : 'Jalon (durée 0), placé en fin de journée'}</span></div></div>
    ${!t.dur && html`<div class="milb"><${SymBtn} t=${t}/><${MilPick} t=${t}/><label class="ckl"><input type="checkbox" checked=${t.done >= 100} onChange=${e => setMilDone(t.id, e.target.checked)}/>Atteint</label><label class="pbl">Probabilité<${ProbPick} v=${t.prob} set=${v => setProb(t.id, v)} label="Probabilité de tenir la date"/></label></div>`}
    ${mac && html`<div><div class="fld">${pl(sub.length, 'sous-activité')}. Les dates et l’avancement en découlent ; déplacer la macro-activité les déplace toutes.</div>${sub.map(q => html`<div key=${q.id} style="padding:3px 0"><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}</button></div>`)}</div>`}
    <label>Responsable<${Field} value=${t.who || ''} list="whol" placeholder="Personne qui en répond" maxlength="80" set=${v => setWho([t.id], v)}/><datalist id="whol">${whoList(d).map(w => html`<option key=${w} value=${w}/>`)}</datalist></label>
    ${(tops.length > 0 || t.parent) && html`<label>Fait partie de<select value=${t.parent} onChange=${e => setParent(t.id, e.target.value)}><option value="">Aucune macro-activité</option>${tops.map(q => html`<option value=${q.id} selected=${q.id === t.parent}>${'\u00a0\u00a0\u00a0'.repeat(E.level(p, q) - 1) + (q.name || 'Sans nom')}</option>`)}</select></label>`}
    <${MoveTo} ids=${[t.id]}/>
    ${t.dur > 0 && html`<label class="ckl"><${Toggle} on=${mac ? lv.every(k => k.moyen || !k.dur) : t.moyen} mix=${mac && lv.some(k => k.moyen)} label=${'Occupe ' + d.resource.name} set=${v => setMoyen(t.id, v)}/>${mac ? 'Toutes occupent' : 'Occupe'} ${d.resource.name}</label>${t.moyen || (mac && lv.some(k => k.moyen)) ? html`<div class="provl"><label class="ckl"><input type="checkbox" checked=${mac ? lv.filter(k => k.moyen && k.dur).every(k => k.prov) : !!t.prov} onChange=${e => setProv([t.id], e.target.checked)}/>Réservation à confirmer</label>${!mac && html`<button class="linkb inl" onClick=${() => openSlots(t.id)}>Trouver un créneau…</button>`}</div>${hasConfs() && (!mac && t.cfrom ? html`<div class="fld confl chgsel"><span>Changement de configuration</span><select aria-label="De" value=${t.cfrom} onChange=${e => { const v = e.target.value; setChg(t.id, v, v === t.conf ? t.cfrom : t.conf); }}>${d.resource.confs.map(c => html`<option key=${c.id} value=${c.id}>${c.name}</option>`)}</select><span>→</span><select aria-label="Vers" value=${t.conf} onChange=${e => { const v = e.target.value; setChg(t.id, v === t.cfrom ? t.conf : t.cfrom, v); }}>${d.resource.confs.map(c => html`<option key=${c.id} value=${c.id}>${c.name}</option>`)}</select><button class="ico" title="Inverser le sens du changement" aria-label="Inverser le sens du changement" onClick=${() => setChg(t.id, t.conf, t.cfrom)}>⇄</button><small class="hint">Le nom et la durée suivent le tableau des temps de changement, sauf si vous les avez modifiés.</small></div>` : (cs => html`<label class="fld confl"><span>Configuration${E.projConf(d, p) ? ' (imposée par le projet)' : ''}</span><select value=${cs.length === 1 ? cs[0] : ''} disabled=${!!E.projConf(d, p)} title=${E.projConf(d, p) ? 'Configuration imposée par le projet : modifiable dans ses options' : null} onChange=${e => setConf(t.id, e.target.value)}>${cs.length > 1 && html`<option value="" disabled>Plusieurs</option>`}<option value="">Indifférente</option>${d.resource.confs.map(c => html`<option key=${c.id} value=${c.id}>${c.name}</option>`)}</select></label>`)([...new Set((mac ? lv.filter(k => k.moyen && k.dur && !k.cfrom) : [t]).map(k => k.conf || ''))]))}` : ''}`}
    ${mine.length > 0 && html`<div class="note">${mine.map(c => { const o = c.b ? (c.a.t.id === t.id ? c.b : c.a) : null; return html`<div key=${c.key}>${c.chg ? (c.chg.b.t.id === t.id ? html`Avant cette activité : « ${c.chg.a.t.name} » (${c.chg.a.p.name}), en ${confN(c.chg.from)}. ${chgTxt(c.chg)}. <${ChgFix} c=${c.chg} inl/>` : html`Après cette activité : « ${c.chg.b.t.name} » (${c.chg.b.p.name}), en ${confN(c.chg.to)}. ${chgTxt(c.chg)}. <button class="linkb inl" onClick=${() => { ui.sel = { id: c.chg.b.t.id }; ui.reveal = c.chg.b.t.id; paint(); }}>Voir cette activité</button>`) : html`${o ? html`Conflit avec <b>${o.p.name}</b> (${o.t.name})` : html`Moyen indisponible${c.closure.label ? ' : ' + c.closure.label : ''}`}, du ${fmt(c.start, 's')} au ${fmt(c.end)}`}${c.closure && html`. <button class="linkb inl" title=${IGNT} onClick=${() => ignoreConf([c], true)}>Ignorer ce conflit</button>`}</div>`; })}${free != null && html`<button class="btn small" onClick=${() => { setStart(t.id, free); ui.reveal = t.id; paint(); }}>Placer au prochain créneau libre, le ${fmt(free)}</button>`}</div>`}
    ${!mac && t.ign && E.conflicts(cal, d, false, true).filter(c => c.a.t.id === t.id).map(c => html`<div class="fld" key=${c.key}>Conflit ignoré avec l’indisponibilité${c.closure.label ? ` « ${c.closure.label} »` : ''}, du ${fmt(c.start, 's')} au ${fmt(c.end)}. <button class="linkb inl" onClick=${() => ignoreConf([c], false)}>Ne plus ignorer</button></div>`)}
    ${t.dur > 0 && html`<label>Avancement : ${t.done} %<input type="range" min="0" max="100" step="5" disabled=${mac} value=${t.done} style="width:100%" onInput=${e => { const v = +e.target.value; onTask(t.id, q => { q.done = v; }, 'a' + t.id); }}/></label>`}
    ${!ui.preview && html`<div class="fld">${(k => k ? `Marge : ${k >= 250 ? 'plus de 250 jours ouvrés' : wd(k)} avant de retarder la fin du projet.` : 'Aucune marge : tout retard décale la fin du projet.')(slackOf(p, t))}</div>`}
    <div><div class="fld">Vient après</div>${t.preds.map(l => { const o = find(d, l.id), q = o && o.t; return q && html`<div key=${l.id} class=${'lnk' + (ui.sel.link === l.id ? ' hot' : '')}><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}${o.p !== p && html`<small><${Pic} p=${o.p} s=${16}/>${o.p.name}</small>`}</button><button class="ico" aria-label="Retirer ce lien" title="Retirer ce lien" onClick=${() => delLink(t.id, l.id)}>✕</button><div class="r2"><select value=${l.type} onChange=${e => { const v = e.target.value; pl1(l.id, k => { k.type = v; }); }}><option value="FS">quand elle est finie</option><option value="SS">dès qu’elle commence</option></select><${Field} type="number" min="-200" max="500" value=${l.lag} title="Délai en jours ouvrés" aria-label="Délai" set=${v => pl1(l.id, k => { k.lag = v; })}/><span>jours</span></div>${l.off && html`<div class="offl">Lien à régler : cette activité commence trop tôt. Déplacez-la, changez le délai, ou <button class="linkb inl" onClick=${() => pl1(l.id, k => { delete k.off; })}>décalez-la maintenant</button>.</div>`}</div>`; })}
      ${can.length > 0 && html`<select value="" aria-label="Ajouter un lien" onChange=${e => { const v = e.target.value; e.target.value = ''; if (v) { addLink(v, t.id); select(t.id); } }}><option value="">Ajouter un lien…</option>${can.map(([o, l]) => html`<optgroup key=${o.id} label=${o === p ? 'Ce projet' : o.name}>${l.map(q => html`<option value=${q.id}>${q.name || 'Sans nom'}</option>`)}</optgroup>`)}</select>`}</div>
    ${suc.length > 0 && html`<div><div class="fld">Vient avant</div>${suc.map(([o, q]) => html`<div key=${q.id} style="padding:3px 0"><button class="linkb" onClick=${() => goSel(q.id)}>${q.name || 'Sans nom'}${o !== p && html`<small><${Pic} p=${o} s=${16}/>${o.name}</small>`}</button></div>`)}</div>`}
    ${canPoint(t) && html`<div><div class="fld">Commentaire d’avancement${t.pt && (t.pt.t || t.pt.d) ? `, le ${fmt(E.fromISO(t.pt.d))}` : ''}</div><${RichField} key=${'c' + t.id} value=${t.pt} placeholder="Où en est-on ? Repris dans le reporting." set=${v => putPoint(t.id, v)}/></div>`}
    <label>Notes<${Field} area value=${t.notes} set=${v => onTask(t.id, q => { q.notes = v; }, 'o' + t.id)}/></label>
    <div class="acts"><button class="btn small" onClick=${() => dupTask(t.id)}>Dupliquer</button><button class="btn small" title=${mac ? 'Garde la macro-activité, ses sous-activités et leurs liens' : 'Garde la durée, l’occupation du moyen et les notes'} onClick=${() => saveActTemplate(t.id)}>Enregistrer comme modèle</button><button class="btn small" title="Avec sa durée, sa place et ses liens ; garde sa date de début et ce qui la précède" onClick=${() => openTpl(p.id, t.parent, t.id)}>Remplacer par un modèle…</button><button class="btn small" onClick=${() => openIns(t.id)}>Insérer une activité en dessous</button>${path.length < E.MAXL - 1 && html`<button class="btn small" onClick=${() => openAdd(t.id)}>Ajouter une sous-activité</button>`}${mac && html`<button class="btn small" title="Supprime la macro-activité et garde ses sous-activités" onClick=${() => delTask(t.id, true)}>Dégrouper</button>`}<button class="btn small danger" onClick=${() => delTask(t.id)}>${mac ? 'Tout supprimer' : 'Supprimer'}</button></div></aside>`;
}

/* ---------- jalons ----------
   Synthèse de tous les jalons : dates, type, état. Un jalon atteint a un avancement de 100 %. */
const setMil = (id, k) => { onTask(id, t => { t.mil = k; }); const x = find(rep.doc, id); if (x && !ui.page) showMil(x.t); paint(); };
// Change le symbole d'un jalon ; symAll : pour tous les jalons d'un type.
const setSym = (id, v) => { onTask(id, t => { if (v) t.sym = v; else delete t.sym; }); paint(); }, symAll = (k, v) => act(d => d.projects.forEach(p => { const ix = E.index(p); p.tasks.forEach(t => { if (!t.dur && !ix.ch.has(t.id) && E.milKind(t) === k) { if (v) t.sym = v; else delete t.sym; } }); }));
// Bouton du symbole d'un jalon.
const SymBtn = ({ t }) => html`<button class="symb" title="Changer le symbole" aria-label=${'Symbole de ' + (t.name || 'ce jalon')} onClick=${e => { e.stopPropagation(); openMenu(e, 'sym', t.id); }}><${IcoMil} t=${t}/><i>▾</i></button>`;
// Menu des symboles de jalon.
function SymMenu({ id }) {
  const f = find(rep.doc, id), [v, setV] = useState(''), w = symIn(v); if (!f) return null; const t = f.t, k = E.milKind(t), cur = t.sym || ':losange';
  return html`<div class="symm"><div class="mh">Formes</div><div class="symg">${Object.entries(SYMS).map(([q, x]) => html`<button key=${q} class=${cur === ':' + q ? 'on' : ''} title=${x[0]} aria-label=${x[0]} onClick=${() => setSym(id, q === 'losange' ? '' : ':' + q)}><${IcoMil} t=${{ sym: ':' + q }} k=${k}/></button>`)}</div>
    <div class="mh">Emojis</div><div class="symg em">${EMOJIS.map(q => html`<button key=${q} class=${cur === q ? 'on' : ''} aria-label=${'Emoji ' + q} onClick=${() => setSym(id, q)}>${q}</button>`)}</div>
    <form onSubmit=${e => { e.preventDefault(); if (w) { setSym(id, w); setV(''); } }}><input value=${v} aria-label="Votre emoji, ou deux lettres" placeholder="Votre emoji, ou « G2 »" onInput=${e => setV(e.target.value)}/><button class="btn small" disabled=${!w}>Utiliser${w ? ' ' + w : ''}</button></form><p class="who">Windows + ; ouvre la liste des emojis.</p>
    <hr/><button onClick=${() => { symAll(k, t.sym || ''); ui.menu = null; toast(`Symbole appliqué à tous les jalons ${k === 'in' ? 'd’entrée' : 'de sortie'}. Ctrl+Z pour annuler.`); }}>Utiliser pour tous les jalons ${k === 'in' ? 'd’entrée' : 'de sortie'}</button></div>`;
}
// Probabilité de tenir la date d'un jalon (vide : non renseignée).
const setProb = (id, v) => onTask(id, t => { if (v == null) delete t.prob; else t.prob = v; });
/* Probabilité de tenir la date, en pour cent. Vide : non renseignée */
const PROBS = [100, 90, 75, 50, 25, 10, 0], probCls = v => v == null ? '' : v < 50 ? 'lo' : v < 80 ? 'md' : 'hi';
// Choix de la probabilité d'un jalon.
const ProbPick = ({ v, set, label }) => html`<span class=${'prob ' + probCls(v)}><select value=${v == null ? '' : v} aria-label=${label} title="Probabilité de tenir cette date" onChange=${e => set(e.target.value === '' ? null : +e.target.value)}><option value="" selected=${v == null}>–</option>${[...new Set([...PROBS, ...(v == null ? [] : [v])])].sort((a, b) => b - a).map(x => html`<option key=${x} value=${x} selected=${x === v}>${x} %</option>`)}</select><i><b style=${{ width: (v || 0) + '%' }}/></i></span>`;
// Marque un jalon atteint ou non.
const setMilDone = (id, v) => onTask(id, t => { t.done = v ? 100 : 0; });
// Choix du type de jalon : entrée ou sortie.
const MilPick = ({ t }) => html`<span class="seg" role="group" aria-label="Type de jalon">${[['in', 'Entrée'], ['out', 'Sortie']].map(([k, l]) => { const on = E.milKind(t) === k; return html`<button key=${k} class=${on ? 'on' : ''} aria-pressed=${on} title=${MIL[k]} onClick=${e => { e.stopPropagation(); setMil(t.id, k); }}><${IcoMil} k=${k}/>${l}</button>`; })}</span>`;
// État d'un jalon : atteint, en retard, à venir.
const milState = (cal, t) => { const d = E.S(t), T = E.today(); return t.done >= 100 ? ['ok', 'Atteint'] : d < T ? ['late', `En retard de ${wd(Math.max(1, cal.count(d, T) - (cal.isWork(T) ? 1 : 0)))}`] : d === T ? ['now', 'Aujourd’hui'] : ['next', `Dans ${wd(Math.max(1, cal.count(T, d) - (cal.isWork(T) ? 1 : 0)))}`]; };
// Tous les jalons du planning, avec leur projet, leur date et leur type.
const milList = (d, cal) => d.projects.flatMap(p => { const ix = ixOf(p); return p.tasks.filter(t => !t.dur && !ix.ch.has(t.id)).map(t => ({ p, t, d: E.S(t), k: E.milKind(t), st: milState(cal, t), path: ix.ups(t).map(u => u.name).reverse().join(' › ') })); }).sort((a, b) => a.d - b.d);
// Export Excel de la page des jalons.
async function exportJal(l, sub) {
  const H = { fill: '#15181b', color: '#ffffff', bold: true, mid: 1 }, G = { bottom: '#e9ecef', mid: 1 }, mil = SKINS.clair.mil, C = { late: '#d3202e', ok: '#555d66' };
  const rows = [{ h: 25, cells: [{ v: `Jalons : ${rep.doc.resource.name}${ui.sim ? ' (simulation)' : ''}`, s: { bold: true, sz: 16, mid: 1 } }] }, { h: 18, cells: [{ v: `Exporté le ${fmt(E.today())}${sign() ? ' par ' + sign() : ''}${sub}`, s: { color: '#555d66', mid: 1 } }] }, { h: 24, cells: ['Date', 'Type', 'Jalon', 'Projet', 'Macro-activité', 'Probabilité', 'État', 'Notes'].map(v => ({ v, s: H })) },
    ...l.map(x => ({ h: 18, cells: [{ v: x.d, s: { ...G, fmt: 'date', align: 'center' } }, { v: milChar(x.t) + (x.k === 'in' ? ' Entrée' : ' Sortie'), s: { ...G, color: mil, bold: true } }, { v: x.t.name || 'Sans nom', s: { ...G, bold: true } }, { v: projPath(x.p), s: G }, { v: x.path, s: G }, { v: x.t.prob == null ? null : x.t.prob / 100, s: { ...G, fmt: 'pct', align: 'center', ...(x.t.prob < 50 ? { color: C.late, bold: true } : {}) } }, { v: x.st[1], s: { ...G, ...(C[x.st[0]] ? { color: C[x.st[0]] } : {}) } }, { v: x.t.notes, s: { ...G, wrap: 1 } }] }))];
  try { download(`PlanWil Jalons ${rep.doc.resource.name}.xlsx`, Xlsx.build([{ name: 'Jalons', cols: [12, 12, 36, 28, 34, 13, 20, 50], rows, freeze: [0, 3], filter: `A3:H${rows.length}`, paper: 'A4 landscape', titles: [3, 3] }], { title: 'Jalons', author: sign() })); } catch (e) { console.error(e); toast('Le classeur Excel n’a pas pu être créé.'); }
}
/* Frise : une ligne par projet, un losange par jalon */
function MilLine({ l, cal }) {
  const ref = useRef(), [w, setW] = useState(900); useLayoutEffect(() => { const o = new ResizeObserver(() => setW(Math.max(320, ref.current.clientWidth))); o.observe(ref.current); return () => o.disconnect(); }, []);
  const ps = rep.doc.projects.filter(p => l.some(x => x.p === p)), NW = 170, T = E.today(), a0 = Math.min(T, ...l.map(x => x.d)) - 5, b0 = Math.max(T, ...l.map(x => x.d)) + 5, room = 110, px = Math.max(.3, (w - NW - room) / (b0 - a0 + 1)), r = axis(a0, b0 + Math.ceil(room / px), px, ALL7), H = 30, TW = w - NW;
  return html`<div class="milline" ref=${ref}><svg width=${w} height=${SC + ps.length * H} role="img" aria-label="Frise des jalons"><defs><clipPath id="mlc"><rect x="0" y="0" width=${TW} height=${SC + ps.length * H}/></clipPath></defs><g transform=${`translate(${NW},0)`} clip-path="url(#mlc)"><${Scale} r=${r} px=${px} cal=${cal}/><line x1=${r.x(T)} x2=${r.x(T)} y1="22" y2=${SC + ps.length * H} stroke=${K.ink} stroke-width="2" opacity=".7"/></g>
    ${ps.map((p, i) => { const y = SC + i * H, m = l.filter(x => x.p === p), sb = p.parent && ps.some(q => q.id === p.parent) ? 14 : 0; return html`<g key=${p.id}><line x1="0" x2=${w} y1=${y + H - .5} y2=${y + H - .5} stroke=${K.hair}/><rect x=${2 + sb} y=${y + 10} width="10" height="10" rx="2" fill=${col(p)}/><text x=${19 + sb} y=${y + 19.5} font-size="13" font-weight="600" fill=${K.ink}>${cut(p.name, NW - 34 - sb)}</text>
      ${m.map((x, j) => { const cx = NW + r.x(x.d) + px / 2, nx = m[j + 1] ? NW + r.x(m[j + 1].d) + px / 2 : w, tx = cut(x.t.name || 'Sans nom', nx - cx - 24), ent = x.k === 'in'; return html`<g key=${x.t.id} class="mlm" data-t=${x.t.id} tabindex="0" role="button" onClick=${() => goSel(x.t.id)} onKeyDown=${e => { if (e.key === 'Enter') goSel(x.t.id); }}><title>${`${MIL[x.k]} : ${x.t.name || 'Sans nom'}, ${fmt(x.d, 'l')}. ${x.st[1]}`}</title>${milDraw(x.t, x.k, cx, y + 15, 8, { stroke: x.st[0] === 'late' ? K.crit : null, sw: x.st[0] === 'late' ? 3 : null, op: x.t.done >= 100 ? .45 : 1 })}${tx && html`<text x=${cx + 13} y=${y + 19.5} font-size="12" fill=${x.t.done >= 100 ? K.soft : K.ink}>${tx}</text>`}</g>`; })}</g>`; })}</svg></div>`;
}
// Filtres par défaut de la page des jalons.
const JF0 = { k: '', st: '', p: '', by: 'p' };
// Page des jalons : liste filtrable et triable, état, probabilité, export.
function Jalons({ cal }) {
  const d = rep.doc, f = ui.jf || (ui.jf = JF0), set = (k, v) => { ui.jf = { ...ui.jf, [k]: v }; paint(); }, all = milList(d, cal), pr = getP(d, f.p), fam = pr && new Set(E.fam(d, pr).map(p => p.id)), base = all.filter(x => (!fam || fam.has(x.p.id)) && (!f.st || (f.st === 'ok' ? x.st[0] === 'ok' : f.st === 'late' ? x.st[0] === 'late' : x.st[0] === 'next' || x.st[0] === 'now'))), l = base.filter(x => !f.k || x.k === f.k), n = k => base.filter(x => x.k === k).length, late = all.filter(x => x.st[0] === 'late').length;
  const byP = f.by === 'p'; if (byP) { const o = new Map(d.projects.map((p, i) => [p.id, i])); l.sort((a, b) => o.get(a.p.id) - o.get(b.p.id) || a.d - b.d); }
  const [v, setV] = useState({ n: '', p: '', d: E.toISO(cal.next(E.today())), k: 'in', o: '', pb: null }), up = (k, x) => setV(q => ({ ...q, [k]: x })), pid = getP(d, v.p) ? v.p : pr ? pr.id : d.projects[0].id;
  const add = e => { e.preventDefault(); const day = E.fromISO(v.d); if (!v.n.trim() || badDay(day)) return; const id = E.uid(); act(x => { getP(x, pid).tasks.push({ id, name: v.n.trim(), start: E.toISO(day), dur: 0, moyen: false, done: 0, notes: v.o.trim(), parent: '', mil: v.k, preds: [], ...(v.pb == null ? {} : { prob: v.pb }) }); }); ui.jf = { ...ui.jf, st: '', k: f.k && f.k !== v.k ? '' : f.k, p: fam && !fam.has(pid) ? '' : f.p }; if (shut.has(pid)) fold([pid], false); setV(q => ({ ...q, n: '', o: '', pb: null })); paint(); };
  // projets repliés dans ce tableau : propre à chaque utilisateur
  const shut = new Set(ui.prefs.jalFold || []), gs = byP ? [...new Set(l.map(x => x.p.id))] : [], fold = (ids, on) => { const s = new Set((ui.prefs.jalFold || []).filter(id => getP(d, id))); for (const id of ids) on ? s.add(id) : s.delete(id); setPref('jalFold', [...s]); paint(); };
  const sum = q => { const nx = q.find(x => x.t.done < 100 && x.d >= E.today()), k = q.filter(x => x.st[0] === 'late').length; return html`<small>${nx ? `Prochain : ${nx.t.name || 'Sans nom'}, ${fmt(nx.d)}` : q.every(x => x.t.done >= 100) ? 'Tous atteints' : ''}</small>${k > 0 && html`<small class="err">${k} en retard</small>`}`; };
  const Name = ({ p }) => { const u = p.parent && getP(d, p.parent); return html`<span class="chip" style=${{ background: col(p) }}/>${u && html`<small>${u.name} › </small>`}${p.name}`; }; let grp = null;
  return html`<div class="top"><div class="title"><strong>Jalons</strong><span class="meta">${pl(all.length, 'jalon')}${late ? `, ${late} en retard` : ''}</span></div>
      <div class="grp"><button disabled=${!rep.undoStack.length} title="Annuler (Ctrl+Z)" aria-label="Annuler" onClick=${() => hist('undo')}>↶</button><button disabled=${!rep.redoStack.length} title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onClick=${() => hist('redo')}>↷</button></div>
      <div class="grp" role="group" aria-label="Type">${[['', 'Tous', base.length], ['in', 'Entrée', n('in')], ['out', 'Sortie', n('out')]].map(([k, t, c]) => html`<button key=${k} class=${f.k === k ? 'on' : ''} aria-pressed=${f.k === k} onClick=${() => set('k', k)}>${t} (${c})</button>`)}</div>
      <select class="btn" aria-label="État" value=${f.st} onChange=${e => set('st', e.target.value)}><option value="">Tous les états</option><option value="next">À venir</option><option value="late">En retard</option><option value="ok">Atteints</option></select>
      <select class="btn" aria-label="Projet" value=${pr ? f.p : ''} onChange=${e => set('p', e.target.value)}><option value="">Tous les projets</option>${d.projects.map(p => html`<option key=${p.id} value=${p.id}>${(p.parent ? '\u00a0\u00a0\u00a0' : '') + p.name}</option>`)}</select>
      <button class="btn" disabled=${!l.length} title="La liste affichée, dans un classeur Excel" onClick=${() => exportJal(l, pr ? ', projet ' + pr.name : '')}>Exporter (Excel)</button><button class="btn" title="Revenir au planning" onClick=${() => { ui.page = ''; paint(); }}>Fermer</button></div>
    <div class="jalw">
      <form class="jalf" onSubmit=${add}><input aria-label="Nom du jalon" placeholder="Nouveau jalon : livraison, expédition, revue…" value=${v.n} onInput=${e => up('n', e.target.value)}/><select aria-label="Type du nouveau jalon" value=${v.k} onChange=${e => up('k', e.target.value)}><option value="in">Entrée</option><option value="out">Sortie</option></select><select aria-label="Projet du nouveau jalon" value=${pid} onChange=${e => up('p', e.target.value)}>${d.projects.map(p => html`<option key=${p.id} value=${p.id}>${(p.parent ? '\u00a0\u00a0\u00a0' : '') + p.name}</option>`)}</select><input type="date" aria-label="Date du nouveau jalon" value=${v.d} onInput=${e => up('d', e.target.value)}/><label class="pbl">Probabilité<${ProbPick} v=${v.pb} set=${x => up('pb', x)} label="Probabilité du nouveau jalon"/></label><input class="nt" aria-label="Note du nouveau jalon" placeholder="Note (facultatif)" value=${v.o} onInput=${e => up('o', e.target.value)}/><button class="btn pri" disabled=${!v.n.trim()}>Ajouter</button></form>
      ${l.length > 0 && html`<div class="jalo"><span class="seg" role="group" aria-label="Présentation">${[['p', 'Par projet'], ['date', 'Par date']].map(([k, t]) => html`<button key=${k} class=${f.by === k ? 'on' : ''} aria-pressed=${f.by === k} onClick=${() => set('by', k)}>${t}</button>`)}</span><label class="ckl"><input type="checkbox" checked=${!!ui.prefs.jalFrise} onChange=${e => setPref('jalFrise', e.target.checked)}/>Afficher la frise</label>${gs.length > 1 && html`<span class="jfs"><button class="linkb inl" disabled=${gs.every(id => shut.has(id))} onClick=${() => fold(gs, true)}>Tout replier</button><button class="linkb inl" disabled=${!gs.some(id => shut.has(id))} onClick=${() => fold(gs, false)}>Tout déplier</button></span>`}</div>${ui.prefs.jalFrise && html`<${MilLine} l=${l} cal=${cal}/>`}`}
      ${!l.length ? html`<p class="who" style="padding:16px 2px">${all.length ? 'Aucun jalon ne correspond à ces filtres.' : 'Aucun jalon pour l’instant. Ajoutez-en un ci-dessus, ou donnez une durée de 0 à une activité.'}</p>` : html`<table class="jalt"><thead><tr>${['Jalon', 'Date', 'Type', ...(byP ? [] : ['Projet']), 'Probabilité', 'Atteint', 'État', 'Note', ''].map(t => html`<th key=${t}>${t}</th>`)}</tr></thead><tbody>
        ${l.map(x => { const { t, p } = x, g = byP ? p.id : E.parts(x.d).y * 12 + E.parts(x.d).m, h = g !== grp, no = byP && shut.has(p.id); grp = g; if (no && !h) return null; return html`${h && html`<tr class="jg" key=${'g' + g}><td colspan="9">${byP ? html`<button class="jfo" aria-expanded=${!no} title=${no ? 'Afficher ses jalons' : 'Replier ses jalons'} aria-label=${(no ? 'Afficher les jalons de ' : 'Replier les jalons de ') + p.name} onClick=${() => fold([p.id], !no)}>${no ? '▸' : '▾'}</button><button class="linkb" title="Ouvrir ce projet" onClick=${() => { ui.view = p.id; ui.sel = null; paint(); }}><${Name} p=${p}/></button><small> ${pl(l.filter(q => q.p === p).length, 'jalon')}</small>${no && sum(l.filter(q => q.p === p))}` : ML[E.parts(x.d).m] + ' ' + E.parts(x.d).y}</td></tr>`}${!no && html`<tr key=${t.id} data-jal=${t.id} class=${x.st[0]}><td><div class="jn"><${SymBtn} t=${t}/><div class="grow"><${Field} class="nm" value=${t.name} title=${t.name} placeholder="Sans nom" aria-label="Nom du jalon" set=${v => onTask(t.id, q => { q.name = v; }, 'n' + t.id)}/>${x.path && html`<small title="Macro-activité">${x.path}</small>`}</div></div></td><td><${Field} type="date" value=${t.start} aria-label=${'Date de ' + t.name} set=${v => { setStart(t.id, E.fromISO(v)); ui.reveal = null; }}/></td><td><${MilPick} t=${t}/></td>${!byP && html`<td><span class="jp"><span class="chip" style=${{ background: col(p) }}/><select value=${p.id} aria-label=${'Projet de ' + t.name} title="Changer de projet" onChange=${e => { moveToProject([t.id], e.target.value); ui.page = 'jal'; ui.reveal = null; paint(); }}>${d.projects.map(q => html`<option key=${q.id} value=${q.id} selected=${q.id === p.id}>${(q.parent ? '\u00a0\u00a0\u00a0' : '') + q.name}</option>`)}</select></span></td>`}<td><${ProbPick} v=${t.prob} set=${v => setProb(t.id, v)} label=${'Probabilité de ' + t.name}/></td><td><input type="checkbox" checked=${t.done >= 100} aria-label=${t.name + ' est atteint'} onChange=${e => setMilDone(t.id, e.target.checked)}/></td><td class="st" title=${x.st[1]}>${x.st[1].replace(/ ouvrés?$/, '')}</td><td class="no"><${Field} area rows="1" value=${t.notes} placeholder="Ajouter une note" aria-label=${'Note de ' + t.name} set=${v => onTask(t.id, q => { q.notes = v; }, 'o' + t.id)}/></td><td class="ac"><button class="ico" title="Voir ce jalon dans son projet" aria-label=${'Ouvrir ' + t.name} onClick=${() => goSel(t.id)}>↗</button><button class="ico" title="Supprimer ce jalon" aria-label=${'Supprimer ' + t.name} onClick=${() => delTask(t.id)}>✕</button></td></tr>`}`; })}</tbody></table>`}</div>`;
}

// Panneau de la sélection multiple : décaler, déplacer, moyen, responsable, supprimer.
function MultiPanel({ ids }) {
  const d = D(), cal = E.calendar(d.settings), xs = ids.map(id => find(d, id)), a = Math.min(...xs.map(x => E.S(x.t))), b = Math.max(...xs.map(x => E.E(cal, x.t))), lv = xs.filter(x => x.t.dur), on = lv.filter(x => (isMacro(x.p, x.t) ? E.leaves(x.p, x.t.id).every(k => k.moyen || !k.dur) : x.t.moyen)).length;
  return html`<aside class="insp multi" style=${inspW()}><div class="hd"><b class="grow">${pl(ids.length, 'activité')} sélectionnées</b><button class="ico" aria-label="Fermer" onClick=${() => select(null)}>✕</button></div><div class="fld">Du ${fmt(a, 'l')}<br/>au ${fmt(b, 'l')}</div>
    <div class="stack"><div class="fld">Hiérarchie</div><button class="btn" onClick=${() => indent(ids)}><i>⇥</i>Ranger dans l’activité du dessus</button><button class="btn" disabled=${!xs.some(x => x.t.parent)} onClick=${() => outdent(ids)}><i>⇤</i>Remonter d’un niveau</button><button class="btn" onClick=${() => groupSel(ids)}><i>▾</i>Regrouper dans une nouvelle macro</button></div>
    <${MoveTo} ids=${ids}/>
    ${lv.length > 0 && html`<label class="ckl"><${Toggle} on=${on === lv.length} mix=${on > 0} label=${'Occupent ' + d.resource.name} set=${v => moyenMany(ids, v)}/>Occupent ${d.resource.name}</label>`}${(r => r.length > 0 && html`<label class="ckl"><input type="checkbox" checked=${r.every(q => q.prov)} onChange=${e => setProv(ids, e.target.checked)}/>Réservations à confirmer</label>`)(xs.flatMap(x => isMacro(x.p, x.t) ? E.leaves(x.p, x.t.id) : [x.t]).filter(q => q.moyen && q.dur))}
    <div class="fld">Glissez l’une des barres, ou utilisez ← et →, pour les déplacer ensemble.</div><div class="acts"><button class="btn small danger" onClick=${() => delMany(ids)}>Supprimer la sélection</button></div></aside>`;
}

/* ---------- bas de la vue Moyen ---------- */
/* Ignorer le conflit entre une activité et une indisponibilité du moyen, ou le signaler de nouveau */
const ignoreConf = (l, on) => { act(d => { for (const c of l) { const f = find(d, c.a.t.id), k = d.resource.closures.find(x => x.id === c.closure.id); if (f && k) E.setIgnore(d, f.t, k, on); } }); toast(on ? `${l.length > 1 ? `${l.length} conflits ignorés` : 'Conflit ignoré'}. Ctrl+Z pour annuler.` : 'Le conflit est de nouveau signalé.'); };
// Aide de « Ignorer cette indisponibilité ».
const IGNT = 'L’activité garde ses dates et peut occuper le moyen pendant cette période';
// Zone du bas : conflits, indisponibilités, configurations du moyen.
function Lower({ conf, only }) {
  const d = D(), cal = E.calendar(d.settings), T = E.today(), bk = E.bookings(cal, d), seq = [...byMacro(cal, bk).map(b => ({ b, start: b.start, end: b.end })), ...E.closuresOf(d).map(c => ({ c: c.c, start: c.start, end: c.end }))].filter(q => q.end >= T).sort((a, b) => a.start - b.start), rows = []; let cur = cal.next(T);
  for (const q of seq) { if (q.start > cur) { const n = cal.count(cur, q.start - 1); if (n) rows.push({ free: n, s: cur, e: cal.prev(q.start - 1) }); } rows.push(q); cur = Math.max(cur, cal.next(q.end + 1)); }
  const go = t => { goTo(E.S(t), .3); ui.reveal = t.id; ui.sel = { id: t.id }; paint(); }, nm = b => (macOf(b.p, b.t) || b.t).name;
  const shift = (b) => { const day = E.nextFree(cal, d, b.p, b.t, b.start); return html`<button class="btn small" onClick=${() => { setStart(b.t.id, day); ui.sel = { id: b.t.id }; goTo(day, .4); }}>${b.p.name} au ${fmt(day, 's')}</button>`; };
  const upC = (id, f) => act(x => { const c = x.resource.closures.find(k => k.id === id); if (!c) return false; const o = { ...c }; f(c); if (E.fromISO(c.start) == null || E.fromISO(c.end) == null) { Object.assign(c, o); return false; } if (c.end < c.start) c.end = c.start; });
  const same = c => conf.filter(x => x.closure && c.closure && x.closure.id === c.closure.id), ign = E.conflicts(cal, d, false, true), many = new Set();
  return html`<${Split} k="bas" h inv now=${() => document.querySelector('.low').offsetHeight} min=${110} max=${() => document.querySelector('.col').offsetHeight - 200} label="Hauteur des listes"/><div class=${'low' + (only ? ' one' : '')} style=${ui.prefs.size.bas ? { flex: 'none', height: ui.prefs.size.bas + 'px', maxHeight: 'calc(100% - 190px)' } : {}}><section><h3>${conf.length ? pl(conf.length, 'conflit') : 'Conflits'}</h3>${!conf.length && html`<p>Aucun : ${d.resource.name} n’est jamais demandé par deux projets le même jour.</p>`}${conf.length > 0 && html`<button class="btn small pri" style="margin-bottom:12px" onClick=${() => { ui.dlg = 'res'; paint(); }}>Résoudre automatiquement…</button>${!only && html` <button class="btn small" style="margin-bottom:12px" title="Seulement ces activités, avec leurs macro-activités et les activités liées" onClick=${openConf}>Voir seulement ces activités</button>`}`}
      <div class="cfl">${conf.map(c => c.chg ? html`<div class="conf" key=${c.key}><div class="when">${fmt(c.chg.b.start, 'l')} : changement de configuration</div><div><button class="linkb" onClick=${() => go(c.chg.a.t)}>${c.chg.a.p.name} : ${c.chg.a.t.name}</button> <${ConfTag} id=${c.chg.from}/></div><div>puis <button class="linkb" onClick=${() => go(c.chg.b.t)}>${c.chg.b.p.name} : ${c.chg.b.t.name}</button> <${ConfTag} id=${c.chg.to}/></div><div class="chgw">${chgTxt(c.chg)} <${ChgFix} c=${c.chg}/></div></div>` : html`<div class="conf" key=${c.key}><div class="when">${c.start === c.end ? fmt(c.start, 'l') : `${fmt(c.start, 's')} au ${fmt(c.end)}`}, ${wd(c.days)}</div><div><button class="linkb" onClick=${() => go(c.a.t)}>${c.a.p.name} : ${nm(c.a)}</button></div><div>${c.b ? html`<button class="linkb" onClick=${() => go(c.b.t)}>${c.b.p.name} : ${nm(c.b)}</button>` : html`Indisponible${c.closure.label ? ' : ' + c.closure.label : ''}`}</div><div class="acts" title="Décaler place l’activité sur le premier créneau libre du moyen"><span style="align-self:center;color:var(--soft)">Décaler</span>${shift(c.a)}${c.b && shift(c.b)}${c.closure && html`<button class="btn small" title=${IGNT} onClick=${() => ignoreConf([c], true)}>Ignorer</button>${same(c).length > 1 && !many.has(c.closure.id) && many.add(c.closure.id) && html`<button class="btn small" title="Toutes les activités en conflit avec cette indisponibilité" onClick=${() => ignoreConf(same(c), true)}>Ignorer pour les ${same(c).length}</button>`}`}</div></div>`)}</div>${ign.length > 0 && html`<h3 class="tent">Ignorés</h3><div class="cfl">${ign.map(c => html`<div class="conf soft" key=${c.key}><div class="when">${c.start === c.end ? fmt(c.start, 'l') : `${fmt(c.start, 's')} au ${fmt(c.end)}`}</div><div><button class="linkb" onClick=${() => go(c.a.t)}>${c.a.p.name} : ${nm(c.a)}</button></div><div>Pendant : ${c.closure.label || 'indisponibilité'}</div><div class="acts"><button class="btn small" onClick=${() => ignoreConf([c], false)}>Ne plus ignorer</button></div></div>`)}</div>`}${!only && (l => l.length > 0 && html`<h3 class="tent">À confirmer</h3><p style="margin-bottom:8px">Ces réservations provisoires en croisent d’autres. Ce ne sont pas encore des conflits.</p>${l.map(c => html`<div class="conf soft" key=${c.key}><div class="when">${c.start === c.end ? fmt(c.start, 'l') : `${fmt(c.start, 's')} au ${fmt(c.end)}`}, ${wd(c.days)}</div>${[c.a, c.b].filter(Boolean).map(q => html`<div key=${q.t.id}><button class="linkb" onClick=${() => go(q.t)}>${q.p.name} : ${q.t.name}</button>${q.prov && html`<button class="btn small" style="margin-left:8px" onClick=${() => setProv([q.t.id], false)}>Confirmer</button>`}</div>`)}${!c.b && html`<div>Indisponible${c.closure.label ? ' : ' + c.closure.label : ''}</div>`}</div>`)}`)(E.conflicts(cal, d, true).filter(c => c.end >= T))}</section>
    ${!only && html`<section><h3>Ordre de passage</h3><button class="btn small" style="margin-bottom:8px" onClick=${() => openSlots()}>Trouver un créneau…</button>${!rows.length && html`<p>Aucune réservation à venir.</p>`}<table class="order"><tbody>${rows.map((q, i) => q.free ? html`<tr class="free" key=${'f' + i}><td class="d">${fmt(q.s, 's')}</td><td>Libre, ${pl(q.free, 'jour')}</td></tr>` : html`<tr key=${q.b ? q.b.t.id + q.start : q.c.id}><td class="d">${fmt(q.start, 's')} au ${fmt(q.end, 's')}</td><td>${q.b ? html`<span class="chip" style=${{ background: col(q.b.p) }}/><button class="linkb" style="display:inline;white-space:normal" onClick=${() => q.b.grp ? goTo(q.b.start, .3) : go(q.b.t)}>${q.b.p.name}</button> ${q.b.grp ? html`<button class="linkb" style="display:inline;white-space:normal;color:inherit" title="Voir le détail" onClick=${() => detail(q.b.t.id)}>${q.b.t.name} ▸</button>` : q.b.t.name}${q.b.prov && html` <small class="s">à confirmer</small>`}${!q.b.grp && q.b.t.conf && html` <small class="s">${confN(q.b.t.conf)}</small>`}` : html`Indisponible${q.c.label ? ' : ' + q.c.label : ''}`}</td></tr>`)}<tr class="free"><td class="d">${fmt(cur, 's')}</td><td>Libre ensuite</td></tr></tbody></table></section>
    <section><h3>Indisponibilités</h3>${!d.resource.closures.length && html`<p style="margin-bottom:8px">Maintenance, étalonnage, fermeture : notez ici les périodes où le moyen ne peut pas servir.</p>`}${d.resource.closures.map(c => html`<div class="clos" key=${c.id}><${Field} value=${c.label} placeholder="Motif" aria-label="Motif" set=${v => upC(c.id, k => { k.label = v; })}/><button class="ico" aria-label="Supprimer" onClick=${() => act(x => { x.resource.closures = x.resource.closures.filter(k => k.id !== c.id); })}>✕</button><div class="ds"><${Field} type="date" value=${c.start} aria-label="Du" set=${v => upC(c.id, k => { const n = E.fromISO(k.end) - E.fromISO(k.start); k.start = v; k.end = E.toISO(E.fromISO(v) + n); })}/><${Field} type="date" value=${c.end} aria-label="Au" set=${v => upC(c.id, k => { k.end = v; })}/></div></div>`)}<button class="btn small" style="margin-top:9px" onClick=${() => act(x => { x.resource.closures.push({ id: E.uid(), label: '', start: E.toISO(cal.next(T)), end: E.toISO(cal.next(T)) }); })}>Ajouter une période</button>${canShare && html`<div class="comb"><button class="linkb inl" title="Copier ici les périodes d’arrêt d’un autre moyen" onClick=${() => openShare('in')}>Reprendre d’un autre moyen…</button>${d.resource.closures.length > 0 && html`<button class="linkb inl" title="Copier ces périodes d’arrêt vers d’autres moyens" onClick=${() => openShare('out')}>Appliquer à d’autres moyens…</button>`}</div>`}<${Confs} d=${d} cal=${cal}/></section>`}</div>`;
}
/* Configurations du moyen et temps pour passer de l'une à l'autre */
function Confs({ d, cal }) {
  const R = d.resource, cs = R.confs || [], T = E.today(), ch = E.confChanges(cal, d).filter(c => c.b.start >= T && c.kind !== 'free' || c.b.start >= T && c.kind === 'free'), up = f => act(x => { x.resource.confs = x.resource.confs || []; x.resource.chg = x.resource.chg || []; return f(x.resource); });
  const setD = (a, b, v) => up(r => { const n = Math.min(250, Math.max(0, Math.round(+v) || 0)), k = r.chg.find(x => x.a === a && x.b === b); if (k) k.d = n; else r.chg.push({ a, b, d: n }); });
  const del = c => { const n = d.projects.reduce((s, p) => s + p.tasks.filter(t => t.conf === c.id).length, 0); if (n && !confirm(`${pl(n, 'activité')} demande${n > 1 ? 'nt' : ''} la configuration « ${c.name} ». La supprimer quand même ? Ces activités n’en demanderont plus aucune.`)) return; act(x => { x.resource.confs = x.resource.confs.filter(k => k.id !== c.id); x.resource.chg = x.resource.chg.filter(k => k.a !== c.id && k.b !== c.id); x.projects.forEach(p => { if (p.conf === c.id) delete p.conf; p.tasks.forEach(t => { if (t.conf === c.id) delete t.conf; }); }); }); };
  return html`<div class="confs"><h3>Configurations</h3>${!cs.length && html`<p style="margin-bottom:8px">Réunion, formation, réception… Si ${R.name} doit être réaménagé d’un usage à l’autre, listez ici ses configurations et le temps pour passer de l’une à l’autre. Chaque passage de l’une à l’autre demande alors une tâche de changement ; l’aide à la planification les ajoute et peut regrouper les configurations.</p>`}
    ${cs.map(c => html`<div class="clos" key=${c.id}><${Field} value=${c.name} placeholder="Nom" aria-label="Nom de la configuration" set=${v => up(r => { const k = r.confs.find(x => x.id === c.id); if (!k || !v.trim()) return false; k.name = v.trim().slice(0, 60); })}/><button class="ico" aria-label=${'Supprimer la configuration ' + c.name} onClick=${() => del(c)}>✕</button></div>`)}
    ${cs.length < E.MAXC && html`<button class="btn small" style="margin-top:9px" onClick=${() => up(r => { r.confs.push({ id: E.uid(), name: `Configuration ${r.confs.length + 1}` }); })}>Ajouter une configuration</button>`}
    ${cs.length > 1 && html`<h3 style="margin-top:14px">Temps de changement</h3><p class="who" style="margin:0 0 6px">Durée de la tâche de changement, en jours ouvrés, de la ligne vers la colonne. 0 : le changement se fait dans la journée, sans tâche. Ces tâches sont proposées dans les modèles d’activité.</p><div class="chgt"><table><thead><tr><th>De ↓ vers →</th>${cs.map(c => html`<th key=${c.id} title=${c.name}>${c.name}</th>`)}</tr></thead><tbody>${cs.map(a => html`<tr key=${a.id}><th title=${a.name}>${a.name}</th>${cs.map(b => html`<td key=${b.id}>${a.id === b.id ? '–' : html`<input type="number" min="0" max="250" step="1" aria-label=${`Jours pour passer de ${a.name} à ${b.name}`} value=${E.chgDays(d, a.id, b.id)} onChange=${e => setD(a.id, b.id, e.target.value)}/>`}</td>`)}</tr>`)}</tbody></table></div>
      <p style="margin-top:10px">${ch.length ? html`<b>${pl(ch.length, 'changement')}</b> de configuration à venir${ch.some(c => c.bad) ? html`, dont <b class="late">${ch.filter(c => c.bad).length} sans tâche de changement</b>` : ''}.` : 'Aucun changement de configuration à venir.'}</p>${ch.length > 0 && html`<button class="btn small" style="margin-top:6px" onClick=${() => { ui.dlg = 'res'; ui.resGroup = true; paint(); }}>Regrouper les configurations…</button>`}`}</div>`;
}

/* ---------- mise à jour ----------
   À l'ouverture, une fois par jour au plus (réglage « maj »), et à la demande : PlanWil lit le numéro de la dernière version sur GitHub et n'envoie rien du planning. */
const VERSION = '__VERSION__', REPO = 'abarthau/PlanWil', SITE = 'https://github.com/' + REPO;
// Lit un numéro de version « 1.2.3 ».
const verNum = s => { const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?$/.exec(String(s).trim()); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
// La version a est-elle plus récente que b ?
const newer = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
async function latestVersion(published) {       // published : seulement les versions publiées, sans message d'erreur
  const get = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 10000); try { const r = await fetch(u, { cache: 'no-store', credentials: 'omit', signal: c.signal }); return r.ok ? await r.json() : { status: r.status }; } catch (e) { return { status: 0 }; } finally { clearTimeout(t); } };
  const a = await get(`https://api.github.com/repos/${REPO}/releases/latest`), va = verNum(a.tag_name); if (va) return { v: va, url: SITE + '/releases/latest' };
  if (published) return null;
  const b = await get(`https://raw.githubusercontent.com/${REPO}/main/package.json`), vb = verNum(b.version); if (vb) return { v: vb, url: SITE + '/blob/main/PlanWil.html' };   // aucune version publiée : celle du dépôt
  return { error: a.status === 0 && b.status === 0 ? 'GitHub est injoignable depuis ce poste. Vérifiez la connexion ; certaines entreprises bloquent ce site.' : b.status === 404 ? 'Aucune version n’est publiée sur GitHub.' : 'GitHub n’a pas répondu correctement. Réessayez dans quelques minutes.' };
}
// Recherche de mise à jour à l'ouverture (une fois par jour au plus, si l'option est cochée).
async function checkAtStart() {
  if (ui.prefs.maj === false) return; let k = await S.idb.get('maj'); const day = E.today();
  if (!k || k.day !== day || !Array.isArray(k.v)) { const r = await latestVersion(true); if (!r) return; k = { day, v: r.v }; S.idb.set('maj', k); }       // hors connexion : on réessaiera à la prochaine ouverture
  if (ui.prefs.maj !== false && newer(k.v, verNum(VERSION))) { ui.maj = k.v.join('.'); paint(); }
}
// Bandeau « Mise à jour disponible ».
const UpdBar = () => ui.maj ? html`<div class="simb updb" role="status"><b>Mise à jour disponible</b><span class="grow">La version ${ui.maj} de PlanWil est publiée. Vous utilisez la ${VERSION}.</span><button class="btn small pri" onClick=${() => openUpd('go')}>Mettre à jour…</button><button class="btn small" onClick=${() => openUpd('news')}>Voir les nouveautés</button><button class="btn small" onClick=${() => { ui.maj = null; paint(); }}>Plus tard</button></div>` : null;
// Ouvre le dialogue de mise à jour à une étape donnée.
const openUpd = (step, v) => { if (v) ui.maj = v; ui.updStep = step; ui.dlg = 'maj'; paint(); };
/* Remplacement du fichier PlanWil.html par celui d'une version publiée.
   Le navigateur ne dit pas où est rangé le fichier ouvert : l'utilisateur désigne son dossier, retenu pour la fois suivante. */
const RAW = v => `https://raw.githubusercontent.com/${REPO}/v${v}/`;
// Nom du fichier PlanWil ouvert (pour le remplacer à l'identique).
const toolName = () => { const n = location.protocol === 'file:' ? decodeURIComponent(location.pathname.split('/').pop() || '') : ''; return /\.html?$/i.test(n) ? n : 'PlanWil.html'; };
// Empreinte SHA-256 d'un fichier, en hexadécimal.
const sha256 = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
// Version écrite en tête d'un fichier PlanWil.html.
const headOf = b => { const m = /^<!DOCTYPE html>\s*<!--\s*PlanWil (\d+\.\d+\.\d+) /.exec(new TextDecoder().decode(b.slice(0, 200))); return m ? m[1] : null; };
async function fetchTool(v) {                     // téléchargé, puis comparé à l'empreinte que GitHub a calculée pour le fichier publié
  const net = async (u, f) => { let r; try { r = await fetch(u, { cache: 'no-store', credentials: 'omit' }); } catch (e) { throw new Error('GitHub est injoignable depuis ce poste. Rien n’a été modifié.'); } if (!r.ok) throw new Error(`GitHub n’a pas répondu correctement (erreur ${r.status}). Rien n’a été modifié.`); return f(r); };
  const rel = await net(`https://api.github.com/repos/${REPO}/releases/tags/v${v}`, r => r.json()), a = (Array.isArray(rel.assets) ? rel.assets : []).find(x => x && x.name === 'PlanWil.html'), want = a && /^sha256:([0-9a-f]{64})$/.exec(a.digest || ''); if (!want) throw new Error('GitHub ne donne pas l’empreinte de cette version : impossible de la vérifier. Rien n’a été modifié.');
  const b = await net(RAW(v) + 'PlanWil.html', r => r.arrayBuffer()); if (await sha256(b) !== want[1] || headOf(b) !== v) throw new Error('Le fichier téléchargé ne correspond pas à la version publiée. Rien n’a été modifié.'); return b;
}
// Choisit le dossier où se trouve PlanWil.html, pour la mise à jour.
async function pickTool() {
  const name = toolName(); let dir = await S.idb.get('outil');
  const ours = async d => { try { const b = await (await (await d.getFileHandle(name)).getFile()).arrayBuffer(); return headOf(b) === VERSION ? b : null; } catch (e) { if (e.name === 'NotFoundError' || e.name === 'TypeError') return null; throw e; } }, ask = async d => { if (d.queryPermission && await d.queryPermission({ mode: 'readwrite' }) !== 'granted' && await d.requestPermission({ mode: 'readwrite' }) !== 'granted') throw Object.assign(new Error(), { name: 'NotAllowedError' }); };
  if (dir) { try { await ask(dir); const old = await ours(dir); if (old) return { dir, name, old }; } catch (e) { if (e.name === 'NotAllowedError') throw e; } }
  dir = await window.showDirectoryPicker({ id: 'planwil-outil', mode: 'readwrite' }); await ask(dir); const old = await ours(dir); if (!old) throw new Error(`Ce dossier ne contient pas le fichier « ${name} » en version ${VERSION}, celui que vous utilisez. Rien n’a été modifié.`);
  S.idb.set('outil', dir); return { dir, name, old };
}
/* Étapes : choisir le dossier, télécharger et vérifier, sauvegarder le planning et l'ancien fichier, remplacer, relire */
async function installTool(v, say) {
  const { dir, name, old } = await pickTool(); say('Téléchargement et vérification…'); const b = await fetchTool(v), read = async n => (await (await dir.getFileHandle(n)).getFile()).arrayBuffer();
  say('Sauvegarde…'); if (share) { if (share.dirty) await share.sync(); if (share.dirty) throw new Error('Vos derniers changements ne sont pas encore enregistrés dans le dossier partagé. Réessayez quand il répond. Rien n’a été modifié.'); await share.snapshot('mise-a-jour'); }
  const bak = name.replace(/\.html?$/i, '') + `-sauvegarde-${VERSION}.html`; await S.writeText(dir, bak, old); if (await sha256(await read(bak)) !== await sha256(old)) throw new Error('La sauvegarde de l’ancien fichier a échoué. Rien n’a été modifié.');
  say('Remplacement…'); const want = await sha256(b); let ok = false; try { await S.writeText(dir, name, b); ok = await sha256(await read(name)) === want; } catch (e) { if (await sha256(await read(name)) === await sha256(old)) throw e; }
  if (!ok) { await S.writeText(dir, name, old); throw new Error('Le nouveau fichier n’a pas pu être écrit correctement. L’ancien a été remis en place.'); }
  S.idb.set('maj', null); return { bak, dir: dir.name, plan: !!share };
}
/* CHANGELOG.md de la version publiée : les rubriques plus récentes que la version utilisée */
const newsOf = (text, cur) => { const out = []; let k = null; for (const l of String(text).slice(0, 200000).split(/\r?\n/)) { const h = /^##\s+(\S+)/.exec(l); if (h) { const v = verNum(h[1]); k = v && newer(v, cur) ? { v: h[1], l: [] } : null; if (k) out.push(k); } else if (k && l.trim()) { const i = /^\s*[-*]\s+(.*)/.exec(l); k.l.push((i ? i[1] : l.trim()).replace(/\*\*|`/g, '')); } } return out; };
// Dialogue de mise à jour : télécharger la nouvelle version, vérifier son empreinte, remplacer PlanWil.html.
function UpdateDialog({ close }) {
  const v = ui.maj || VERSION, [step, setStep] = useState(ui.updStep || 'go'), [st, setSt] = useState({}), [news, setNews] = useState(null), busy = !!st.say, on = useRef(true), link = html`<a class="btn" href=${SITE + '/releases/tag/v' + v} target="_blank" rel="noopener noreferrer">Voir sur GitHub</a>`; useEffect(() => () => { on.current = false; }, []);
  useEffect(() => { if (step !== 'news' || news) return; fetch(RAW(v) + 'CHANGELOG.md', { credentials: 'omit' }).then(r => r.ok ? r.text() : Promise.reject()).then(t => { const l = newsOf(t, verNum(VERSION)); if (on.current) setNews(l.length ? l : 'none'); }).catch(() => on.current && setNews('err')); }, [step]);
  const go = async () => {
    if (inSim()) return; setSt({ say: 'Choix du dossier…' }); try { const r = await installTool(v, say => on.current && setSt({ say })); ui.maj = null; setSt({ done: r }); paint(); } catch (e) { if (e.name === 'AbortError') return setSt({}); console.warn(e); setSt({ err: e.name === 'NotAllowedError' || e.name === 'NoModificationAllowedError' ? 'Vous n’avez pas le droit de modifier ce dossier. Demandez à la personne qui gère PlanWil de faire la mise à jour. Rien n’a été modifié.' : e.message || String(e) }); }
  }, done = st.done, vDone = useRef(v); if (!done) vDone.current = v;
  return html`<${Dlg} close=${busy ? e => e && e.preventDefault && e.preventDefault() : close} cls="set upddlg" title=${done ? 'PlanWil est à jour' : step === 'news' ? 'Nouveautés' : `Passer à la version ${v}`}>
    ${done ? html`<p><b>La version ${vDone.current} est installée</b> dans le dossier « ${done.dir} ». Relancez PlanWil pour l’utiliser.</p><p class="who">L’ancienne version est gardée à côté, sous le nom « ${done.bak} ».${done.plan ? ' Une copie du planning est dans ses sauvegardes.' : ''} Vos collègues auront la nouvelle version en rouvrant PlanWil.</p>`
    : step === 'news' ? html`<div class="news">${!news ? html`<p>Chargement…</p>` : news === 'err' ? html`<p>Les nouveautés n’ont pas pu être chargées. Vous pouvez les lire sur GitHub.</p>` : news === 'none' ? html`<p>Aucun détail n’est donné pour cette version.</p>` : news.map(k => html`<h3 key=${k.v}>Version ${k.v}</h3><ul>${k.l.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul>`)}</div>`
    : html`<p>PlanWil va remplacer le fichier « ${toolName()} » que vous utilisez (version ${VERSION}). Dans l’ordre :</p><ol class="steps"><li>Vous choisissez le dossier où se trouve ce fichier.</li><li>La version ${v} est téléchargée depuis GitHub et vérifiée.</li><li>${share ? 'Le planning ouvert et l’ancien fichier sont sauvegardés.' : 'L’ancien fichier est sauvegardé à côté.'}</li><li>Le fichier est remplacé, puis vous relancez PlanWil.</li></ol><p class="who">Si ce fichier est partagé, la mise à jour vaut pour tous ceux qui l’utilisent. Le contenu des plannings ne change pas.</p>${!canShare && html`<p class="err">Ce navigateur ne permet pas la mise à jour directe. Utilisez Edge ou Chrome, ou téléchargez le fichier sur GitHub.</p>`}`}
    <div role="status">${st.say && html`<p><b>${st.say}</b></p>`}${st.err && html`<p class="err">${st.err}</p>`}</div>
    <div class="end">${done ? html`<button type="button" class="btn" onClick=${close}>Plus tard</button><button type="button" class="btn pri" onClick=${() => location.reload()}>Relancer PlanWil</button>` : html`${link}<span class="grow"/><button type="button" class="btn" disabled=${busy} onClick=${close}>${step === 'news' ? 'Fermer' : 'Annuler'}</button>${step === 'news' ? html`<button type="button" class="btn pri" onClick=${() => setStep('go')}>Mettre à jour…</button>` : html`<button type="button" class="btn" disabled=${busy} onClick=${() => setStep('news')}>Voir les nouveautés</button><button type="button" class="btn pri" disabled=${busy || !canShare} onClick=${go}>${st.err ? 'Réessayer' : 'Choisir le dossier et mettre à jour'}</button>`}`}</div><//>`;
}
// Bloc « Rechercher une mise à jour » des réglages.
function Update() {
  const [s, set] = useState(null), cur = verNum(VERSION), on = useRef(true); useEffect(() => () => { on.current = false; }, []);
  const go = async () => { set('wait'); const r = await latestVersion(); if (on.current) set(r); }, up = s && s.v && newer(s.v, cur);
  return html`<div class="upd"><div class="upl"><b>PlanWil ${VERSION}</b><button class="btn small" disabled=${s === 'wait'} onClick=${go}>${s === 'wait' ? 'Recherche…' : 'Rechercher une mise à jour'}</button></div>
    <div role="status">${s && s.error ? html`<p class="err">${s.error} <a href=${SITE} target="_blank" rel="noopener noreferrer">Ouvrir la page du projet</a></p>` : up ? html`<p><b>La version ${s.v.join('.')} est disponible.</b> Le planning n’est pas touché.</p><div class="acts">${s.url.endsWith('/latest') && html`<button class="btn pri" onClick=${() => openUpd('go', s.v.join('.'))}>Mettre à jour…</button><button class="btn" onClick=${() => openUpd('news', s.v.join('.'))}>Voir les nouveautés</button>`}<a class="btn" href=${s.url} target="_blank" rel="noopener noreferrer">Voir la version ${s.v.join('.')} sur GitHub</a></div>` : s && s.v ? html`<p>PlanWil est à jour.</p>` : ''}</div><${Check} on=${ui.prefs.maj !== false} set=${v => { setPref('maj', v); if (!v) ui.maj = null; else checkAtStart(); }} help="Une fois par jour au plus. Rien de votre planning n’est envoyé.">Vérifier à l’ouverture de PlanWil<//></div>`;
}

/* ---------- menus et réglages ---------- */
function Menu() {
  const m = ui.menu, close = () => { ui.menu = null; paint(); }, I = (l, f, o = {}) => html`<button class=${o.c || ''} disabled=${o.off} onClick=${() => { ui.menu = null; f(); paint(); }}>${l}</button>`, p = m.data && getP(rep.doc, m.data); let c;
  if (m.kind === 'more') c = html`<button title="Essayer des changements sans toucher au planning partagé" onClick=${() => { ui.menu = null; if (ui.sim) { ui.dlg = 'cmp'; paint(); } else startSim(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 2v12M3 8c5 0 3-5 10-5M3 8c5 0 3 5 10 5"/></svg>${ui.sim ? 'Simulation en cours' : 'Simuler'}</button>${canShare && html`<button title="L’occupation de tous les moyens, sur un seul écran" onClick=${() => { ui.menu = null; ui.dlg = 'moy'; paint(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.500 4h7M5 8h9.500M2.500 12h6M11 12h3" stroke="currentColor" stroke-width="2.400" fill="none"/></svg>Tous les moyens</button>`}<hr/><button title="Qui a changé quoi, et quand" onClick=${() => { ui.menu = null; ui.dlg = 'jou'; paint(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>Journal</button>${share && html`<button title="Recharger une copie du planning" onClick=${() => { ui.menu = null; restore(); paint(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 8a5.500 5.500 0 1 0 1.700-4M2.500 1.800V4.500H5.200M8 5v3.200l2 1.300"/></svg>Sauvegardes</button>`}<button title="Apparence, semaine de travail, logo, exports, aide" onClick=${() => { ui.menu = null; ui.dlg = 'set'; paint(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M1.5 4.5h6M11.5 4.5h3M1.5 11.5h3M8.5 11.5h6"/><circle cx="9.5" cy="4.5" r="2"/><circle cx="6.5" cy="11.5" r="2"/></svg>Réglages</button><hr/>${share && ui.space && html`<button title="Le proposer à vos collègues sur la page d’accueil" onClick=${() => { ui.menu = null; openPubFor(ui.space); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="4" cy="8" r="2"/><circle cx="12" cy="3.500" r="2"/><circle cx="12" cy="12.500" r="2"/><path d="M5.800 7l4.400-2.500M5.800 9l4.400 2.500"/></svg>Partager ce dossier…</button>`}<button title="Revenir à l’accueil pour ouvrir un autre dossier" onClick=${() => { ui.menu = null; paint(); goHome(); }}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 13V3.5h4.5l1.5 2h7V13z"/></svg>Changer de planning</button>`;
  else if (m.kind === 'photo') c = html`${I('Changer la photo…', () => pickPhoto('moyen'))}${I('Retirer la photo', () => setPhoto('moyen', ''), { c: 'danger' })}`;
  else if (m.kind === 'color') c = html`${I(p.photo ? 'Changer la photo…' : 'Ajouter une photo…', () => pickPhoto(p.id))}${p.photo && I('Retirer la photo', () => setPhoto(p.id, ''), { c: 'danger' })}<hr/><div class="sw">${PAL.map((k, i) => html`<button title=${NAMES[i]} aria-label=${NAMES[i]} style=${{ background: k }} onClick=${() => { act(d => { getP(d, p.id).color = i; }); close(); }}/>`)}</div>`;
  else if (m.kind === 'sym') return html`<div class="veil" onPointerDown=${close}/><div class="menu" style=${{ left: Math.min(m.x, innerWidth - 330), top: Math.max(8, Math.min(m.y, innerHeight - 440)) }}><${SymMenu} id=${m.data}/></div>`;
  else if (m.kind === 'fav') c = html`<div class="mh">Exports favoris</div>${favs().map(f => html`<button key=${f.id} class="rec" onClick=${() => { ui.menu = null; paint(); runFav(f); }}>${f.name}<small>${EXPF[f.fmt][0]}</small></button>`)}<hr/>${I('Gérer dans la fenêtre d’export…', () => { ui.dlg = 'exp'; })}`;
  else if (m.kind === 'calx') c = html`<div class="mh">Imprimer ou PDF</div>${Object.entries(CALPAP).map(([k, x]) => I(x[0], () => calExport(k)))}<hr/>${I('Image (PNG)', () => calExport('png'))}${I('PowerPoint', () => calExport('ppt'))}`;
  else if (m.kind === 'calp') { const off = new Set(ui.prefs.calOff || []); c = html`<label class="ckl mk"><input type="checkbox" checked=${!off.size} ref=${e => { if (e) e.indeterminate = off.size > 0 && off.size < rep.doc.projects.length; }} onChange=${() => { setPref('calOff', off.size ? [] : rep.doc.projects.map(q => q.id)); paint(); }}/><b>Tous les projets</b></label><hr/><div class="rvl">${rep.doc.projects.map(q => html`<label key=${q.id} class=${'ckl mk' + (q.parent ? ' subp' : '')}><input type="checkbox" checked=${!off.has(q.id)} onChange=${() => toggleCal(q)}/><span class="chip" style=${{ background: col(q) }}/>${q.name}</label>`)}</div>`; }
  else if (m.kind === 'mil') c = html`${I('Gérer les jalons…', openJal, { c: 'main1' })}<hr/><div class="mh">Jalons à afficher dans le planning</div>${[['in', 'D’entrée'], ['out', 'De sortie']].map(([k, l]) => html`<label key=${k} class="ckl mk"><input type="checkbox" checked=${ui.prefs.mil[k]} onChange=${e => setPref('mil', { ...ui.prefs.mil, [k]: e.target.checked })}/><${IcoMil} k=${k}/>${l}</label>`)}`;
  else if (m.kind === 'rvp') { const pk = revPick(), on = q => !pk || pk.has(q.id); c = html`<label class="ckl mk"><input type="checkbox" checked=${!pk} ref=${e => { if (e) e.indeterminate = !!pk && pk.size > 0; }} onChange=${() => setRev(pk ? null : [])}/><b>Tous les projets</b></label><hr/><div class="rvl">${rep.doc.projects.map(q => html`<label key=${q.id} class=${'ckl mk' + (q.parent ? ' subp' : '')}><input type="checkbox" checked=${on(q)} onChange=${() => toggleRev(q)}/><span class="chip" style=${{ background: col(q) }}/>${q.name}</label>`)}</div>`; }
  else if (m.kind === 'proj') { const l = mates(p), i = l.indexOf(p), ns = E.subs(rep.doc, p).length, tops = rep.doc.projects.filter(q => q !== p && !q.parent); c = html`${!p.parent && I('Ajouter un sous-projet…', () => addProject(p.id))}${!ns && tops.length > 0 && html`<label class="mh">Sous-projet de<select value=${p.parent} onChange=${e => { const v = e.target.value; ui.menu = null; putProject(p.id, v); }}><option value="">Aucun : projet à part</option>${tops.map(q => html`<option key=${q.id} value=${q.id} selected=${q.id === p.parent}>${q.name}</option>`)}</select></label>`}${hasConfs() && html`<label class="mh">Configuration du moyen<select aria-label="Configuration du projet" value=${p.conf || ''} onChange=${e => { const v = e.target.value; ui.menu = null; setProjConf(p.id, v); }}><option value="">${p.parent && E.projConf(rep.doc, getP(rep.doc, p.parent)) ? `Comme le projet parent (${confN(E.projConf(rep.doc, getP(rep.doc, p.parent)))})` : 'Au choix, activité par activité'}</option>${rep.doc.resource.confs.map(c => html`<option key=${c.id} value=${c.id} selected=${c.id === p.conf}>${c.name}</option>`)}</select></label>`}<hr/>${I(ns ? 'Dupliquer avec ses sous-projets' : 'Dupliquer le projet', () => dupProject(p.id))}${I('Enregistrer comme modèle', () => saveTemplate(p.id))}${I('Ajouter un modèle d’activité…', () => openTpl(p.id))}${I('Coller une liste depuis Excel…', () => openPaste(p.id))}${I('Voir ses jalons', () => { ui.jf = { ...JF0, p: p.id }; openJal(); })}${I(critOn(p) ? 'Masquer le chemin critique' : 'Afficher le chemin critique', () => { if (ui.prefs.critAll) { setPref('critAll', false); return setPref('crit', rep.doc.projects.map(x => x.id).filter(x => x !== p.id).slice(-200)); } const c = ui.prefs.crit; setPref('crit', c.includes(p.id) ? c.filter(x => x !== p.id) : [...c, p.id].slice(-200)); })}${I('Resserrer les activités liées', () => { if (!act(d => { E.propagate(E.calendar(d.settings), E.all(d), new Set(getP(d, p.id).tasks.map(t => t.id))); })) toast('Les activités liées s’enchaînent déjà au plus tôt.'); })}<hr/>${I('Monter dans la liste', () => moveProject(p.id, -1), { off: i === 0 })}${I('Descendre dans la liste', () => moveProject(p.id, 1), { off: i === l.length - 1 })}<hr/>${I(ns ? `Supprimer avec ${ns > 1 ? `ses ${ns} sous-projets` : 'son sous-projet'}` : 'Supprimer le projet', () => delProject(p.id), { c: 'danger' })}`; }
  else c = html`${I(share ? 'Ouvrir un autre dossier…' : 'Enregistrer dans un dossier partagé…', () => { if (!me) ui.dlg = 'who'; else connect(); }, { off: !canShare })}${share && I('Synchroniser maintenant', () => share.sync())}${recents().some(q => q !== ui.space) && html`<hr/><div class="mh">Plannings récents</div>${recents().filter(q => q !== ui.space).map(q => html`<button key=${q.id} class="rec" title=${spaceInfo(q)} onClick=${() => { ui.menu = null; if (!me) me = ui.users[0] || ''; connect(q.handle); }}>${q.title || q.handle.name}<small>${spaceInfo(q)}</small></button>`)}`}<hr/>${I('Télécharger une copie', saveCopy)}${I('Restaurer une sauvegarde…', restore)}<hr/>${I('Activités enregistrées', () => { ui.dlg = 'lib'; })}`;
  const up = m.kind === 'file' || m.kind === 'more'; return html`<div class="veil" onPointerDown=${close}/><div class=${'menu' + (m.kind === 'more' ? ' more' : '')} style=${up ? { left: m.x, bottom: innerHeight - m.up + 4 } : { left: Math.min(m.x, innerWidth - 240), top: m.y }}>${c}</div>`;
}
// Dialogue « Votre nom » : nom affiché dans le journal et pour la présence.
function Dialog() {
  const ref = useRef(); useEffect(() => { ref.current.showModal(); }, []); const close = () => { ui.dlg = null; paint(); }, [n, setN] = useState(me);
  return html`<dialog ref=${ref} class="dlg" onCancel=${close}><h2>Votre nom</h2><div class="f">Il indique à vos collègues qui a modifié le planning.<input value=${n} list="users2" autocomplete="off" onInput=${e => setN(e.target.value)} style="margin-top:8px"/><datalist id="users2">${(ui.users || []).map(u => html`<option value=${u}/>`)}</datalist></div><div class="end"><button class="btn" onClick=${close}>Annuler</button><button class="btn pri" disabled=${!n.trim()} onClick=${() => { me = n.trim(); close(); connect(); }}>Choisir le dossier</button></div></dialog>`;
}
// Jours fériés et ponts de l'année et de la suivante, pour vérifier le calendrier choisi.
function HolList({ s }) {
  const cal = E.calendar(s), y = E.parts(E.today()).y, days = k => { const out = []; for (let d = E.fromISO(k + '-01-01'), b = E.fromISO(k + '-12-31'); d <= b; d++) { const h = cal.hol(d); if (h) out.push([d, h]); } return out; };
  return html`<details class="holl" open=${!!ui.holOpen} onToggle=${e => { ui.holOpen = e.target.open; }}><summary>Voir les jours fériés${s.bridges ? ' et les ponts' : ''} de ${y} et ${y + 1}</summary><div class="cols">${[y, y + 1].map(k => html`<table key=${k}><caption>${k}</caption><tbody>${days(k).map(([d, h]) => html`<tr key=${d} class=${h === 'Pont' ? 'pont' : ''}><td>${fmt(d, 'l')}</td><td>${h}</td></tr>`)}</tbody></table>`)}</div>${s.holidays !== false && (s.hcal === 'be' || s.hcal === 'lu' || s.hcal === 'ch-ge') && html`<p class="who">Un jour férié tombé un week-end peut être remplacé par un autre jour, fixé par l’employeur : ajoutez-le ci-dessous.</p>`}</details>`;
}
// Autres jours non travaillés (fermeture de l'entreprise, jour de remplacement d'un férié…), communs à tout le planning.
function ExtraDays({ s }) {
  const [d, setD] = useState(''), [l, setL] = useState(''), list = s.extra || [];
  const add = () => { if (E.fromISO(d) == null) return toast('Choisissez une date.'); act(x => { const e = (x.settings.extra || []).filter(k => k.d !== d); e.push({ d, label: l.trim().slice(0, 60) }); e.sort((a, b) => a.d < b.d ? -1 : 1); x.settings.extra = e; }); setD(''); setL(''); };
  return html`<div class="xdays"><div class="lab">Autres jours non travaillés</div><p class="who">Fermeture de l’entreprise, jour de remplacement d’un férié… Comme les jours fériés, ils décalent les activités.</p>
    ${list.map(k => html`<div class="xd" key=${k.d}><span class="dt">${fmt(E.fromISO(k.d), 'l')}</span><span class="grow">${k.label || 'Jour non travaillé'}</span><button class="ico" aria-label=${'Retirer le ' + fmt(E.fromISO(k.d))} onClick=${() => act(x => { x.settings.extra = (x.settings.extra || []).filter(q => q.d !== k.d); })}>✕</button></div>`)}
    <div class="xd add"><input type="date" aria-label="Jour non travaillé" value=${d} onInput=${e => setD(e.target.value)}/><input type="text" aria-label="Motif" placeholder="Motif (facultatif)" maxlength="60" value=${l} onInput=${e => setL(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') add(); }}/><button class="btn small" onClick=${add}>Ajouter</button></div></div>`;
}
// Petit aperçu d'une apparence, dans les réglages.
const SkinArt = ({ k }) => html`<svg viewBox="0 0 120 66" width="100%" aria-hidden="true"><rect width="120" height="66" fill=${k.paper}/><rect width="28" height="66" fill=${k.side}/><rect x="5" y="8" width="16" height="3" rx="1" fill=${k.sideink}/><rect x="4" y="16" width="20" height="7" rx="2" fill=${k.sideon}/><rect x="7" y="18.5" width="11" height="2" fill=${k.sideink}/><rect x="7" y="28" width="11" height="2" fill=${k.sidesoft}/><rect x="28" y="10" width="92" height="12" fill=${k.rail}/><rect x="46" y="12.5" width="24" height="7" rx="1.5" fill=${PAL[1]}/><rect x="74" y="12.5" width="30" height="7" rx="1.5" fill=${PAL[0]}/><rect x="92" y="22" width="12" height="44" fill=${k.off}/><rect x="36" y="28" width="22" height="7" rx="1.5" fill=${k.ink} opacity=".28"/><rect x="60" y="40" width="26" height="7" rx="1.5" fill=${PAL[2]}/><rect x="60" y="48.5" width="26" height="1.5" fill=${k.mark}/><path d="M58 31.5h6v7" fill="none" stroke=${k.soft}/><rect x="34" y="4" width="26" height="2.5" fill=${k.ink}/></svg>`;
// Case à cocher avec texte d'aide.
const Check = ({ on, set, children, help }) => html`<label class="ckl opt"><input type="checkbox" checked=${on !== false && !!on} onChange=${e => set(e.target.checked)}/><span>${children}${help && html`<small>${help}</small>`}</span></label>`;
// Niveaux de détail proposés à l'export.
const DETAILS = [['ecran', 'Comme à l’écran'], ['projets', 'Projets seulement'], ['macros', 'Macro-activités'], ['n2', 'Jusqu’au niveau 2'], ['n3', 'Jusqu’au niveau 3'], ['n4', 'Jusqu’au niveau 4'], ['tout', 'Toutes les activités']], SCALES = [['ecran', 'Comme à l’écran'], ['page', 'Ajustée à la page'], ['jours', 'Jours'], ['semaines', 'Semaines'], ['mois', 'Mois']];
// Liste déroulante avec son libellé.
const Pick = ({ label, v, set, list }) => html`<label class="line"><span>${label}</span><select value=${v} onChange=${e => set(e.target.value)}>${list.map(([k, l]) => html`<option key=${k} value=${k} selected=${k === v}>${l}</option>`)}</select></label>`;
// Cases des éléments à faire figurer dans un export (logo, date, légende…).
const ExpChecks = ({ o, set, logo, keys }) => html`<div class="chk2">${[['logo', logo || (rep.doc.resource.logo ? 'Votre logo' : 'Logo PlanWil')], ['date', 'Date du jour'], ['user', 'Nom de la personne'], ['legend', 'Légende'], ['links', 'Liens entre activités'], ['mil', 'Jalons'], ['crit', 'Chemin critique'], ['today', 'Commencer à aujourd’hui'], ['band', 'Colonne des noms'], ['split', 'Une page par projet']].filter(x => !keys || keys.includes(x[0])).map(([k, l]) => html`<${Check} key=${k} on=${k === 'mil' ? o.mil !== false : o[k]} set=${v => set(k, v)}>${l}<//>`)}</div>`;
// Niveau le plus profond d'un planning ; detOk : ce niveau de détail a-t-il un sens pour ces plannings ?
const deepest = d => Math.max(1, ...d.projects.flatMap(p => p.tasks.map(t => ixOf(p).ups(t).length + 1))), detOk = (k, ds) => !/^n\d$/.test(k) || ds.some(d => deepest(d) > +k[1]);      // niveaux proposés : seulement ceux qui existent
/* Aperçu : le même dessin que l'export. Une diapositive montre le titre et le planning à leur place ; le décor du modèle n'est pas dessiné. */
function slideArt(q, g, logo) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), z = 12700, put = (x, b, right) => { const k = Math.min(b.w / x.W, b.h / x.H) / z, w = x.W * k, h = x.H * k; x.el.setAttribute('x', (b.x + (right ? b.w : 0)) / z - (right ? w : 0)); x.el.setAttribute('y', b.y / z); x.el.setAttribute('width', w); x.el.setAttribute('height', h); x.el.setAttribute('viewBox', `0 0 ${x.W} ${x.H}`); el.append(x.el); };
  el.setAttribute('viewBox', `0 0 ${g.w / z} ${g.h / z}`); el.setAttribute('font-family', 'Segoe UI, system-ui, sans-serif'); const t = document.createElementNS('http://www.w3.org/2000/svg', 'text'), fs = Math.min(20, g.title.h / z * .8); t.setAttribute('x', g.title.x / z); t.setAttribute('y', (g.title.y + g.title.h / 2) / z + fs * .35); t.setAttribute('font-size', fs); t.setAttribute('font-weight', 600); t.setAttribute('fill', '#15181b'); t.textContent = cut(q.title, g.title.w / z * 12 / fs / 1.1); el.append(t);
  put(q, g.area); if (logo) put(logo, g.logo, true); return { el };
}
// Donne la géométrie du modèle PowerPoint choisi.
const withTpl = (T, f) => f(T.geo);
// Affiche les pages d'un aperçu dans leur cadre.
const showPrev = (box, l) => { if (box) box.replaceChildren(...l.map(q => { q.el.style.width = '100%'; q.el.style.height = 'auto'; return q.el; })); };
/* Choix du modèle : ceux des dossiers (dirs) et ceux ajoutés ici. Renvoie aussi la disposition à utiliser pour l'aperçu. */
function useTpl(o, set, dirs) {
  const [, up] = useState(0), [st, setSt] = useState({}), inp = useRef(), on = useRef(true), key = dirs.map(d => d.id).join(); useEffect(() => () => { on.current = false; }, []); const go = () => on.current && up(n => n + 1);
  useEffect(() => { tplScan(dirs.map(d => d.h)).then(go); }, [key]);
  const list = [...(ui.tpls || new Map()).keys()].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })), has = !!o.tpl && list.includes(o.tpl), doc = has ? ui.tpls.get(o.tpl).doc : null;
  useEffect(() => { if (!has || doc) return; setSt({ wait: true }); tplGet(o.tpl).then(() => { if (on.current) setSt({}); }, e => { console.warn(e); if (on.current) setSt({ err: `${o.tpl} : ${e.message}` }); }); }, [o.tpl, has, !!doc]);   // !!doc : relire si une nouvelle recherche des modèles l'a oublié
  const add = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setSt({ wait: true }); try { const r = await tplAdd(f); if (!on.current) return; set('tpl', r.name, { lay: '' }); setSt({ ok: r.shared ? 'Modèle copié dans le dossier partagé : vos collègues pourront aussi le choisir.' : 'Modèle ajouté pour cette séance.' }); } catch (x) { if (on.current) setSt({ err: x.message }); } };
  const geo = has && doc ? Pptx.layoutOf(doc, o.lay) : Pptx.BASE, names = doc ? [...new Set(doc.layouts.map(l => l.name))] : [];
  const view = html`<label class="line"><span>Modèle (PPT)</span><select value=${has ? o.tpl : ''} onChange=${e => { const v = e.target.value; if (v === '+') { e.target.value = has ? o.tpl : ''; inp.current.click(); } else { setSt({}); set('tpl', v, { lay: '' }); } }}><option value="" selected=${!has}>Présentation PlanWil</option>${list.map(n => html`<option key=${n} value=${n} selected=${has && n === o.tpl}>${n.replace(/\.\w+$/, '')}</option>`)}<option value="+">Ajouter un modèle…</option></select><input type="file" ref=${inp} style="display:none" accept=".potx,.pptx,.potm,.pptm" aria-label="Fichier modèle" onChange=${add}/></label>
    ${doc && names.length > 1 && html`<${Pick} label="Disposition" v=${geo.name} set=${v => set('lay', v)} list=${names.map(n => [n, n])}/>`}${doc && doc.slides > 0 && html`<${Check} on=${o.tplKeep} set=${v => set('tplKeep', v)}>Garder ${doc.slides > 1 ? `les ${doc.slides} diapositives` : 'la diapositive'} du modèle, avant le planning<//>`}
    <div role="status">${st.wait ? html`<p class="who">Lecture du modèle…</p>` : st.err ? html`<p class="err">${st.err}</p>` : st.ok ? html`<p class="who">${st.ok}</p>` : ''}</div>`;
  return { view, geo, out: has ? o.tpl : '', tpl: !!doc, busy: !!st.wait || (has && !doc && !st.err), bad: has && !doc && !!st.err };
}
// Choix de l'aperçu : image et PDF, ou PowerPoint.
const ModePick = ({ m, set }) => html`<span class="grp pmode" role="group" aria-label="Aperçu">${[['doc', 'Image et PDF'], ['ppt', 'PowerPoint']].map(([k, l]) => html`<button type="button" class=${m === k ? 'on' : ''} aria-pressed=${m === k} onClick=${() => set(k)}>${l}</button>`)}</span>`;
// Aperçu d'un export, page par page.
function Preview({ o, mode, T }) {
  const ref = useRef(), key = JSON.stringify([o, mode, T.geo.key, T.tpl]); useEffect(() => { const t = setTimeout(() => showPrev(ref.current, mode === 'ppt' ? slidesOf(o, T.geo).map(q => slideArt(q, T.geo, o.logo && !T.tpl && logoDraw(rep.doc.resource.logo))) : parts(o).map(exportSVG)), 60); return () => clearTimeout(t); }, [key]);
  return html`<div class="prev multi" ref=${ref}/>`;
}
/* Cases toujours visibles, et celles du volet replié */
const EXK1 = ['today', 'split', 'band'], EXK2 = ['logo', 'date', 'user', 'legend', 'links', 'mil', 'crit'];
// Dialogue d'export : vue, projets, période, détail, papier, format, aperçu.
function ExportDialog({ close }) {
  const [o, setO] = useState(expStart), [mode, setMode] = useState(() => o.tpl ? 'ppt' : 'doc'), set = (k, v, more) => { if (k === 'tpl' && v) setMode('ppt'); setO(x => ({ ...x, [k]: v, ...more })); }, T = useTpl(o, set, share ? [{ id: 'ici', h: share.dir }] : []), d = rep.doc, moy = o.view === 'moyen', one = !!getP(d, o.view), run = k => { EXPF[k][1](O); expSave(o); close(); }, [fv, setFv] = useState(null), fl = favs();
  const dets = DETAILS.filter(([k]) => (k !== 'projets' || !(moy || one)) && detOk(k, [d])), det = dets.some(x => x[0] === o.detail) ? o.detail : 'macros', O = { ...o, detail: det, tpl: T.out, pick: o.view === 'some' ? (o.pick || []).filter(id => getP(d, id)) : undefined }, none = o.view === 'some' && !O.pick.length;
  return html`<${Dlg} close=${close} cls="set expo" title="Exporter"><div class="favl"><span class="favs">${fl.length > 0 && html`<b>Favoris</b>`}${fl.map(f => html`<span key=${f.id} class="fav"><button type="button" title=${'Reprendre ces réglages. Format : ' + EXPF[f.fmt][0]} onClick=${() => { const q = favO(f); if (q.pick) q.pick = q.pick.filter(id => getP(d, id)); setO(x => ({ ...x, ...q, name: x.name })); setMode(f.fmt === 'ppt' ? 'ppt' : 'doc'); }}>${f.name}</button><button type="button" class="ico" title=${'Exporter maintenant : ' + EXPF[f.fmt][0]} aria-label=${'Exporter ' + f.name} onClick=${() => { close(); runFav(f); }}>↓</button><button type="button" class="ico" title="Retirer ce favori" aria-label=${'Retirer le favori ' + f.name} onClick=${() => setPref('expFav', ui.prefs.expFav.filter(x => x.id !== f.id))}>✕</button></span>`)}</span>${fv ? html`<form class="favf" onSubmit=${e => { e.preventDefault(); const n = fv.n.trim(); if (!n) return; const { name, common, one: _o, ...q } = O; setPref('expFav', [...(Array.isArray(ui.prefs.expFav) ? ui.prefs.expFav : []).filter(x => !(x.name === n && x.key === expKey())), { id: E.uid(), key: expKey(), name: n, fmt: fv.f, o: q }].slice(-40)); setFv(null); toast(`Favori « ${n} » enregistré. Retrouvez-le avec la flèche à côté d’« Exporter ».`); }}><input aria-label="Nom du favori" placeholder="Nom : revue mensuelle…" maxlength="60" value=${fv.n} ref=${e => { if (e && !fv.seen) { fv.seen = true; e.focus(); } }} onInput=${e => setFv({ ...fv, n: e.target.value })}/><select aria-label="Format du favori" value=${fv.f} onChange=${e => setFv({ ...fv, f: e.target.value })}>${Object.entries(EXPF).map(([k, x]) => html`<option key=${k} value=${k} selected=${k === fv.f}>${x[0]}</option>`)}</select><button class="btn small pri" disabled=${!fv.n.trim()}>Enregistrer</button><button type="button" class="btn small" onClick=${() => setFv(null)}>Annuler</button></form>` : html`<button type="button" class="linkb inl" onClick=${() => setFv({ n: '', f: mode === 'ppt' ? 'ppt' : 'pdf' })}>☆ Enregistrer comme favori…</button>`}</div><div class="expg"><div class="expo1">
      <${Pick} label="Vue" v=${o.view} set=${v => set('view', v)} list=${[['moyen', 'Le moyen : ' + d.resource.name], ['all', 'Tous les projets'], ['some', 'Projets au choix'], ...d.projects.map(p => [p.id, 'Projet ' + p.name])]}/>${o.view === 'some' && html`<${ProjPick} l=${o.pick} set=${v => set('pick', v)}/>`}
      <${Pick} label="Détail" v=${det} set=${v => set('detail', v)} list=${dets}/>
      <div class="line"><span>Période</span><span class="per"><input type="date" aria-label="Du" disabled=${!!o.today} title=${o.today ? 'L’export commence aujourd’hui : décochez « Commencer à aujourd’hui » pour choisir une autre date.' : ''} value=${o.today ? E.toISO(E.today()) : o.from} onInput=${e => set('from', e.target.value)}/><input type="date" aria-label="Au" value=${o.to} onInput=${e => set('to', e.target.value)}/></span></div>${T.view}
      <${ExpChecks} o=${o} set=${set} keys=${EXK1}/>
      <details class="more" open=${!!ui.prefs.expMore} onToggle=${e => { if (e.target.open !== !!ui.prefs.expMore) setPref('expMore', e.target.open); }}><summary>Mise en page et contenu</summary>
      <${Pick} label="Échelle" v=${o.scale} set=${v => set('scale', v)} list=${SCALES}/>
      <${Pick} label="Papier (PDF)" v=${o.paper} set=${v => set('paper', v)} list=${Object.entries(PAPERS).map(([k, x]) => [k, x[0]])}/>
      <label class="line"><span>Titre</span><input value=${o.title} maxlength="120" placeholder=${withView(O, viewName)} onInput=${e => set('title', e.target.value)}/></label>
      <label class="line"><span>Nom</span><input value=${o.name} maxlength="80" disabled=${!o.user} placeholder="Votre nom" onInput=${e => set('name', e.target.value)}/></label>
      <label class="line"><span>Pied de page</span><input value=${o.foot} maxlength="200" placeholder="Facultatif" onInput=${e => set('foot', e.target.value)}/></label>
      <${ExpChecks} o=${o} set=${set} keys=${EXK2}/></details><p class="who">${o.today ? 'Le planning commence aujourd’hui ; ce qui est terminé n’y figure pas.' : o.from || o.to ? html`Période limitée. <button type="button" class="linkb inl" onClick=${() => setO(x => ({ ...x, from: '', to: '' }))}>Exporter toute la durée</button>` : 'Période vide : toute la durée.'}<br/>Ces choix seront repris au prochain export. <button type="button" class="linkb inl" onClick=${() => { expReset(); setO(expStart()); }}>Réinitialiser</button></p><${OutTo}/></div>
    <div class="expo2"><div class="lab plab">Aperçu<${ModePick} m=${mode} set=${setMode}/></div><${Preview} o=${O} mode=${mode} T=${T}/>${mode === 'doc' && o.split && splits(O) && html`<p class="who">Au format PNG, tous les projets restent sur la même image.</p>`}${mode === 'ppt' && T.tpl && html`<p class="who">Le décor du modèle n’est pas dessiné dans l’aperçu.</p>`}</div></div>
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><span class="grow"/><button disabled=${none} type="button" class="btn" title="Vue, détail et période s’appliquent" onClick=${() => run('ics')}>Agenda (.ics)</button><button disabled=${none} type="button" class="btn" title="Vue, détail et période s’appliquent" onClick=${() => run('csv')}>Tableau (CSV)</button><button disabled=${none} type="button" class="btn pri" title="Le planning en couleurs et la liste des activités" onClick=${() => run('xlsx')}>Excel</button><button disabled=${none} type="button" class="btn pri" onClick=${() => run('pdf')}>Imprimer ou PDF</button><button type="button" class="btn pri" disabled=${none || T.busy || T.bad} title="Formes modifiables, sur une ou plusieurs diapositives" onClick=${() => run('ppt')}>PowerPoint</button><button disabled=${none} type="button" class="btn pri" onClick=${() => run('png')}>Image (PNG)</button></div><//>`;
}
/* Choix des projets d'un export : cocher un projet coche ses sous-projets */
function ProjPick({ l, set }) {
  const d = rep.doc, on = new Set(l || []), tog = p => { const s = new Set(on), v = !s.has(p.id); E.fam(d, p).forEach(q => v ? s.add(q.id) : s.delete(q.id)); set(d.projects.map(q => q.id).filter(id => s.has(id))); };
  return html`<div class="ppick" role="group" aria-label="Projets à exporter"><div class="ppick-h"><span>${on.size ? `${on.size} sur ${pl(d.projects.length, 'projet')}` : 'Aucun projet coché'}</span><button type="button" class="linkb inl" onClick=${() => set(d.projects.map(p => p.id))}>Tous</button><button type="button" class="linkb inl" onClick=${() => set([])}>Aucun</button></div><div class="ppick-l">${d.projects.map(p => html`<label key=${p.id} class=${'ckl mk' + (p.parent ? ' subp' : '')}><input type="checkbox" checked=${on.has(p.id)} onChange=${() => tog(p)}/><span class="chip" style=${{ background: col(p) }}/>${p.name}</label>`)}</div></div>`;
}
/* Aide et À propos : lisibles sans connexion ; les liens ouvrent le wiki ou GitHub dans un autre onglet */
const Ext = ({ to, children }) => html`<a class="ext" href=${SITE + to} target="_blank" rel="noopener noreferrer">${children}</a>`;
// Carte de section dans les réglages.
const Sec = ({ t, children }) => html`<section class="pcard"><h3>${t}</h3>${children}</section>`;
// Raccourcis clavier, pour l'aide.
const KEYS = [['Ctrl + F', 'Rechercher une activité ou un projet'], ['Ctrl + Entrée', 'Dans la revue : valider et passer au suivant'], ['Entrée', 'Ajouter l’activité saisie'], ['← →', 'Avancer ou reculer la sélection d’un jour ouvré'], ['Maj + ← →', 'Même chose, avec la suite'], ['Alt + →', 'Ranger dans l’activité du dessus'], ['Alt + ←', 'Remonter d’un niveau'], ['Ctrl + D', 'Dupliquer'], ['Suppr', 'Supprimer'], ['Ctrl + Z, Ctrl + Y', 'Annuler, rétablir'], ['Échap', 'Fermer, annuler la sélection']];
// Gestes à la souris, pour l'aide.
const MOUSE = [['Glisser une barre', 'Déplacer l’activité'], ['Glisser le bord droit', 'Changer la durée'], ['Glisser le rond à droite', 'Créer un lien'], ['Maj + glisser', 'Entraîner la suite'], ['Ctrl ou Maj + clic sur des lignes', 'Sélectionner plusieurs activités'], ['Ctrl + clic sur un projet', 'Afficher plusieurs projets'], ['Ctrl + molette', 'Changer l’échelle']];
// Tableau de raccourcis ou de gestes.
const Keys = ({ l, kbd }) => html`<table class="keys"><tbody>${l.map(([k, v]) => html`<tr key=${k}><th scope="row">${kbd ? html`<kbd>${k}</kbd>` : k}</th><td>${v}</td></tr>`)}</tbody></table>`;
// Questions fréquentes de l'aide.
const QA = [
  ['Comment ajouter une liste préparée dans Excel ?', 'Copiez les cellules dans Excel, puis collez-les dans la case « Ajouter une activité » du projet. PlanWil montre ce qu’il a compris avant d’ajouter.'],
  ['Comment réserver le moyen sans être sûr ?', 'Cliquez sur l’activité et cochez « Réservation à confirmer ». Elle s’affiche en pointillés et ne crée pas de conflit. Décochez la case quand c’est confirmé.'],
  ['Qu’est-ce qu’un jalon d’entrée ou de sortie ?', 'Une activité de durée 0 est un jalon. D’entrée : ce que le projet reçoit, comme une livraison de matériel. De sortie : ce qu’il livre, comme une expédition ou une revue. Le panneau de droite permet de choisir, et le bouton « Jalons », en haut, permet de tous les gérer.'],
  ['Comment ranger les activités sur plusieurs niveaux ?', 'Survolez une activité : « + » lui ajoute une sous-activité, « ⇥ » la range dans celle du dessus, « ⇤ » la remonte. Il y a cinq niveaux au maximum, et une teinte par niveau. Les boutons 1, 2, 3… en tête de colonne choisissent jusqu’où déplier.'],
  ['Comment créer un sous-projet ?', 'Cliquez sur « Options » dans le projet, puis « Ajouter un sous-projet… ». Pour un projet qui existe déjà, choisissez « Sous-projet de » dans ses options.'],
  ['Comment mettre une fermeture sur plusieurs moyens ?', 'Notez-la dans les indisponibilités d’un moyen, puis cliquez sur « Appliquer à d’autres moyens… » et cochez les plannings. Si ses dates changent, recommencez : elle est mise à jour, sans doublon.'],
  ['Comment travailler à plusieurs ?', 'Chacun ouvre PlanWil et choisit le même dossier partagé. Vous pouvez modifier le planning en même temps : les changements arrivent en quelques secondes. À gauche, « Aussi ouvert par » indique qui est présent.'],
  ['Une activité refuse de reculer', 'Elle est retenue par un lien avec une autre activité. Cliquez sur l’activité : le panneau de droite liste ses liens, que vous pouvez supprimer.'],
  ['Comment régler un conflit ?', 'Ouvrez la vue du moyen : chaque conflit propose de décaler une activité. « Résoudre automatiquement » prépare une simulation, que vous pouvez vérifier avant de l’appliquer.'],
  ['J’ai fait une erreur', 'Ctrl + Z annule vos dernières modifications. Le Journal montre qui a changé quoi. Une copie du planning est gardée chaque jour dans le dossier partagé.'],
  ['« Non enregistré » ou « Dossier injoignable »', 'Dans l’exemple, rien n’est enregistré : cliquez sur « Non enregistré », en bas à gauche, pour choisir un dossier. Si le dossier partagé ne répond plus, vos modifications restent sur votre poste et partent dès son retour.']];
// Page d'aide des réglages.
const Help = () => html`<${Sec} t="Bien démarrer"><ol class="steps"><li><b>Créez un projet</b> avec « + Nouveau projet », vide ou à partir d’un modèle.</li><li><b>Tapez le nom d’une activité</b> sous la liste, puis Entrée. Indiquez sa durée en jours ouvrés.</li><li><b>Cochez « Moyen »</b> si elle occupe ${rep.doc.resource.name}.</li><li><b>Liez les activités</b> en glissant le rond à droite d’une barre vers une autre.</li><li><b>Ouvrez « ${rep.doc.resource.name} »</b>, en haut à gauche, pour voir qui l’occupe et régler les conflits.</li></ol><//>
  <${Sec} t="Lire le planning"><ul class="legend"><li><i class="k full"/>Occupe ${rep.doc.resource.name}</li><li><i class="k lite"/>Ne l’occupe pas</li><li><i class="k pv"/>Réservation à confirmer</li><li><i class="k confl"/>Conflit</li><li><i class="k" style=${{ width: '30px', height: '13px', background: shutBg() }}/>${rep.doc.resource.name} indisponible</li><li><i class="critk"/>Chemin critique</li><li><${IcoMil} k="in"/>Jalon d’entrée</li><li><${IcoMil} k="out"/>Jalon de sortie</li><li><i class="k auj"/>Aujourd’hui</li></ul><//>
  <${Sec} t="Questions fréquentes">${QA.map(([q, a]) => html`<details key=${q}><summary>${q}</summary><p>${a}</p></details>`)}<//>
  <${Sec} t="Clavier"><${Keys} l=${KEYS} kbd/><//><${Sec} t="Souris"><${Keys} l=${MOUSE}/><//>
  <${Sec} t="Mode d’emploi complet"><p class="links"><${Ext} to="/wiki/Exemple-complet">Exemple guidé, en dix minutes<//><${Ext} to="/wiki">Tout le mode d’emploi<//><${Ext} to="/wiki/FAQ">Toutes les questions<//></p><p class="who">Ces liens s’ouvrent sur GitHub et demandent une connexion à Internet.</p><//>`;
/* Efface ce que ce navigateur garde : nom, préférences, plannings récents, copie de travail. Le dossier partagé n'est pas touché. */
function Wipe() {
  const [ask, setAsk] = useState(false), [err, setErr] = useState('');
  const go = async () => { if (share) { await share.flush(); if (share.dirty) return setErr('Le dossier ne répond pas, et des modifications n’y sont pas encore enregistrées. Réessayez quand il sera accessible.'); await share.close(); share.dirty = false; } ui.sim = null; if (!await S.idb.wipe()) return setErr('L’effacement a échoué. Fermez les autres onglets de PlanWil, puis réessayez.'); location.reload(); };
  return !ask ? html`<button type="button" class="btn small" onClick=${() => setAsk(true)}>Effacer mes données de ce navigateur…</button>` : html`<div class="note"><p style="margin:0 0 6px">Ce navigateur oubliera votre nom, vos préférences, vos exports favoris et la liste de vos plannings. Les plannings restent dans leur dossier. Des modifications faites hors connexion sur un autre planning, et jamais envoyées, seraient perdues.</p>${err && html`<p class="err">${err}</p>`}<button type="button" class="btn small danger" onClick=${go}>Effacer</button> <button type="button" class="btn small" onClick=${() => setAsk(false)}>Annuler</button></div>`;
}
// Page « À propos » : version, mise à jour, vos données, sécurité, licence.
const About = () => html`<section class="pcard about"><${Logo} h=${46} dark=${K.dark}/><p>Planning de type Gantt pour plusieurs projets qui partagent un même moyen.</p><${Update}/></section>
  <${Sec} t="Vos données"><dl class="facts"><dt>Planning ouvert</dt><dd>${share ? html`Dossier « ${share.dir.name} »` : 'Exemple, non enregistré'}</dd><dt>Votre nom</dt><dd>${me || 'Non renseigné'}</dd></dl><p>Le planning reste dans votre dossier partagé, avec une copie de travail dans ce navigateur. Il n’y a ni serveur, ni compte, ni statistiques. PlanWil ne contacte Internet que pour chercher une mise à jour, et n’envoie rien de votre planning.</p><${Wipe}/><p class="cyber"><b>Sécurité et tests.</b> La page n’exécute que le code de PlanWil, reconnu à son empreinte : un texte, un fichier ou un script ajouté ne peut pas devenir du code. Les recommandations de l’ANSSI pour la sécurité dans le navigateur sont suivies une à une. Avant chaque version, GitHub la reconstruit à partir du code public et la soumet à plus d’un millier de vérifications, dont des plannings piégés et des tentatives d’injection ; une seule erreur, et rien n’est publié. Ce n’est pas une certification.</p><p class="links"><${Ext} to="/wiki/Protection-des-donnees">Où sont vos données<//><${Ext} to="/wiki/Securite">Sécurité : protections et limites<//><${Ext} to="/wiki/Grille-ANSSI">Grille ANSSI<//><${Ext} to="/wiki/Tests-avant-publication">Tests avant publication<//></p><//>
  <${Sec} t="Licence"><p>PlanWil est un logiciel libre sous licence GNU GPL version 3 ou ultérieure, © 2026 abarthau. Vous pouvez l’utiliser, y compris en entreprise, le copier, le modifier et le redistribuer. Toute version redistribuée, modifiée ou non, doit rester sous cette licence et être accompagnée de son code source. Il est fourni sans garantie.</p><p>Il contient Preact (licence MIT), HTM (licence Apache 2.0) et le dictionnaire français « Classique » d’Olivier R. et de ses contributeurs (licence MPL 2.0, grammalecte.net).</p><p class="links"><${Ext} to="/blob/main/LICENSE">Texte de la licence<//></p><//>
  <${Sec} t="Le projet"><p class="links"><${Ext} to="">Page du projet sur GitHub<//><${Ext} to="/blob/main/CHANGELOG.md">Nouveautés<//><${Ext} to="/issues">Signaler un problème<//></p><//>`;
/* Plusieurs plannings dans un même fichier, depuis l'accueil. Chaque dossier est lu sans être ouvert, puis dessiné comme s'il l'était. */
function withRep(r, fn, sim = null) { const k = { rep, sim: ui.sim }; try { rep = r; ui.sim = sim; return fn(); } finally { rep = k.rep; ui.sim = k.sim; } }
function multiOpts(l, o) {                        // une série d'options par planning ; même période pour tous si demandé, pour pouvoir comparer
  let { from, to } = o; if (o.common && l.length > 1) { const x = l.map(q => extent(q.r.doc, E.calendar(q.r.doc.settings))).filter(Boolean); if (x.length) { from = from || E.toISO(Math.min(...x.map(e => e.a))); to = to || E.toISO(Math.max(...x.map(e => e.b))); } }
  const out = l.map(q => ({ r: q.r, o: { ...o, from, to, title: q.r.doc.resource.name + (o.view === 'all' ? ' : tous les projets' : '') } }));
  if (o.common && out.length > 1) { const m = out.map(q => withRep(q.r, () => withView(q.o, () => [labelRoom(E.calendar(rep.doc.settings), rep.doc), expRows(q.o).length]))), align = { room: Math.max(...m.map(x => x[0])), n: Math.max(...m.map(x => x[1])) }; for (const q of out) q.o.align = align; }      // mêmes dates au même endroit sur chaque page
  return out;
}
/* Liste de plannings à cocher (ou à choisir, si one), lus sans être ouverts. mode : droit demandé au navigateur ; not : planning à ne pas proposer */
function useFolders({ mode = 'read', one = false, not = null } = {}) {
  const [l, setL] = useState(() => (ui.spaces || []).filter(s => !s.hidden && s !== not).map(s => ({ id: s.id, sp: s, handle: s.handle, name: s.title || s.handle.name, info: spaceInfo(s) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))), [err, setErr] = useState(''), on = useRef(true), no = mode === 'read' ? 'Lecture non autorisée.' : 'Modification non autorisée.';
  const put = (id, x, only) => on.current && setL(q => q.map(e => e.id === id ? { ...e, ...x } : only ? { ...e, on: false } : e)); useEffect(() => () => { on.current = false; }, []);
  const load = async e => {
    put(e.id, { wait: true, on: true, msg: '' }, one);
    try { const r = await S.readOnly(e.handle, e.sp && e.sp.client, e.sp && await S.idb.get('own:' + e.sp.id)); put(e.id, { r, wait: false, name: r.doc.resource.name, info: spaceInfo({ handle: e.handle, projects: r.doc.projects.map(p => p.name) }) }); }
    catch (x) { put(e.id, { wait: false, on: false, msg: x.name === 'NotAllowedError' ? no + ' Cochez de nouveau, puis acceptez la demande du navigateur.' : x.name === 'NotFoundError' ? 'Dossier introuvable : le partage réseau est-il accessible ?' : x.message }); }
  };
  const tick = async e => { if (e.on && !one) return put(e.id, { on: false }); if (e.r && !e.msg) return put(e.id, { on: true }, one); try { if (e.handle.requestPermission && await e.handle.queryPermission({ mode }) !== 'granted' && await e.handle.requestPermission({ mode }) !== 'granted') throw Object.assign(new Error(), { name: 'NotAllowedError' }); } catch (x) { return put(e.id, { on: false, msg: no + ' Cochez de nouveau, puis acceptez la demande du navigateur.' }); } load(e); };
  const add = async () => {
    setErr(''); let h; try { h = await window.showDirectoryPicker({ id: 'planwil', mode }); } catch (x) { if (x.name !== 'AbortError') setErr(x.message); return; }
    if (not && (not.handle === h || (not.handle.isSameEntry && await not.handle.isSameEntry(h)))) return setErr('Ce dossier est celui du planning ouvert.'); for (const e of l) if (e.handle === h || (e.handle.isSameEntry && await e.handle.isSameEntry(h))) return e.on ? undefined : load(e); const e = { id: E.uid(), handle: h, name: h.name, info: `Dossier « ${h.name} »` }; setL(q => [...q, e]); load(e);
  };
  return { l, put, load, tick, add, err };
}
// Liste de plannings à cocher (export de plusieurs plannings).
const Folders = ({ l, tick, add, err, one, info }) => html`${l.length > 0 && html`<ul class="mlist" role=${one ? 'radiogroup' : undefined}>${l.map(e => html`<li key=${e.id}><label><input type=${one ? 'radio' : 'checkbox'} name=${one ? 'fold' : undefined} checked=${!!e.on} disabled=${e.wait} onChange=${() => tick(e)}/><span><b>${e.name}</b><small>${e.wait ? 'Lecture…' : e.info}</small>${!e.msg && !e.wait && e.on && info && info(e)}${e.msg && html`<small class="err">${e.msg}</small>`}</span></label></li>`)}</ul>`}<button type="button" class="btn small" onClick=${add}>${l.length ? 'Ajouter un dossier…' : 'Choisir un dossier…'}</button>${err && html`<p class="err">${err}</p>`}`;
// Dialogue d'export de plusieurs plannings dans un même fichier.
function MultiDialog({ close }) {
  const K0 = 'multi', { l, load, tick, add, err } = useFolders(), [o, setO] = useState(() => expStart(K0)), [mode, setMode] = useState(() => o.tpl ? 'ppt' : 'doc'), prev = useRef();
  const set = (k, v, more) => { if (k === 'tpl' && v) setMode('ppt'); setO(x => ({ ...x, [k]: v, ...more })); }, T = useTpl(o, set, l.filter(e => e.on && e.r).map(e => ({ id: e.id, h: e.handle }))), moy = o.view !== 'all', dets = DETAILS.filter(([k]) => k !== 'ecran' && (k !== 'projets' || !moy) && detOk(k, l.filter(e => e.on && e.r).map(e => e.r.doc))), det = dets.some(x => x[0] === o.detail) ? o.detail : 'macros', O = { ...o, view: moy ? 'moyen' : 'all', detail: det, scale: o.scale === 'ecran' ? 'page' : o.scale, tpl: T.out };
  useEffect(() => { (async () => { for (const e of l) { try { if (!e.handle.queryPermission || await e.handle.queryPermission({ mode: 'read' }) === 'granted') await load(e); } catch (x) { /* il faudra cocher */ } } })(); }, []);
  const sel = l.filter(e => e.on && e.r), busy = l.some(e => e.wait), key = JSON.stringify([O, mode, T.geo.key, T.tpl, sel.map(e => e.id)]), draws = f => multiOpts(sel, O).flatMap(q => withRep(q.r, () => f(q.o)));
  useEffect(() => { const t = setTimeout(() => { showPrev(prev.current, draws(x => mode === 'ppt' ? slidesOf(x, T.geo).map(q => slideArt(q, T.geo, o.logo && !T.tpl && logoDraw(rep.doc.resource.logo))) : parts(x).map(exportSVG))); }, 60); return () => clearTimeout(t); }, [key]);
  const run = f => { const n = sel.map(e => e.name); f('PlanWil ' + listFr(n, 4)); expSave(O, K0); close(); }, no = !sel.length || busy;
  return html`<${Dlg} close=${close} cls="set expo" title="Exporter plusieurs plannings"><div class="expg"><div class="expo1">
      <div class="lab">Plannings à réunir</div><${Folders} l=${l} tick=${tick} add=${add} err=${err}/>
      <${Pick} label="Vue" v=${O.view} set=${v => set('view', v)} list=${[['moyen', 'Planning du moyen'], ['all', 'Tous les projets']]}/>
      <${Pick} label="Détail" v=${det} set=${v => set('detail', v)} list=${dets}/>
      <${Pick} label="Échelle" v=${o.scale === 'ecran' ? 'page' : o.scale} set=${v => set('scale', v)} list=${SCALES.filter(x => x[0] !== 'ecran')}/>
      <${Pick} label="Papier (PDF)" v=${o.paper} set=${v => set('paper', v)} list=${Object.entries(PAPERS).map(([k, x]) => [k, x[0]])}/>${T.view}
      <div class="line"><span>Période</span><span class="per"><input type="date" aria-label="Du" disabled=${!!o.today} title=${o.today ? 'L’export commence aujourd’hui : décochez « Commencer à aujourd’hui » pour choisir une autre date.' : ''} value=${o.today ? E.toISO(E.today()) : o.from} onInput=${e => set('from', e.target.value)}/><input type="date" aria-label="Au" value=${o.to} onInput=${e => set('to', e.target.value)}/></span></div>
      <label class="line"><span>Nom</span><input value=${o.name} maxlength="80" disabled=${!o.user} placeholder="Votre nom" onInput=${e => set('name', e.target.value)}/></label>
      <label class="line"><span>Pied de page</span><input value=${o.foot} maxlength="200" placeholder="Facultatif" onInput=${e => set('foot', e.target.value)}/></label>
      <${ExpChecks} o=${o} set=${set} logo="Logo"/><${Check} on=${o.common} set=${v => set('common', v)} help="Les dates tombent au même endroit sur chaque page, pour comparer.">Même période pour tous<//>
      <p class="who">Ces choix seront repris au prochain export. <button type="button" class="linkb inl" onClick=${() => { expReset(K0); setO(expStart(K0)); }}>Réinitialiser</button></p></div>
    <div class="expo2"><div class="lab plab"><span>Aperçu${sel.length > 1 ? `, ${sel.length} plannings` : ''}</span><${ModePick} m=${mode} set=${setMode}/></div><div class="prev multi" ref=${prev}/>${!sel.length && html`<p class="who">Cochez les plannings à réunir. Le navigateur peut demander l’autorisation de lire chaque dossier.</p>`}</div></div>
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><span class="grow"/><button type="button" class="btn" disabled=${no} onClick=${() => run(n => csvSave(n, [['Moyen', ...csvHead('le moyen')], ...draws(x => csvRows(x).map(r => [rep.doc.resource.name, ...r]))]))}>Tableau (CSV)</button><button type="button" class="btn pri" disabled=${no} title="Une feuille par moyen, et la liste de toutes les activités" onClick=${() => run(n => exportXLSX(multiOpts(sel, O), n))}>Excel</button><button type="button" class="btn pri" disabled=${no} onClick=${() => run(n => printView(O, draws(x => parts(x).map(q => exportSVG(q).el)), n))}>Imprimer ou PDF</button><button type="button" class="btn pri" disabled=${no || T.busy || T.bad} onClick=${() => run(n => { const logos = new Set(sel.map(e => e.r.doc.resource.logo || '')); exportPPTX(O, g => multiOpts(sel, O).flatMap(q => withRep(q.r, () => slidesOf(q.o, g))), n, logos.size === 1 ? [...logos][0] : ''); })}>PowerPoint</button></div><//>`;
}
/* ---------- éléments communs à plusieurs moyens ----------
   ui.com : { way: 'in' reprendre d'un autre planning | 'out' appliquer à d'autres } */
const openShare = way => { if (inSim()) return; ui.com = { way }; ui.dlg = 'com'; paint(); };
/* Écrit dans un autre planning comme si on l'ouvrait : même fichier de poste, même journal */
async function applyTo(e, src, pick) {
  let sp = e.sp; if (!sp) { sp = { id: E.uid(), client: (E.uid() + E.uid()).slice(0, 14), handle: e.handle, hidden: false, at: 0 }; e.sp = sp; const l = ui.spaces || []; ui.spaces = [...l.slice(0, 1), sp, ...l.slice(1)].slice(0, 40); saveSpaces(); }
  const r = new S.Replica(sp.client), sh = new S.Share({ dir: e.handle, replica: r, user: me || 'Anonyme', cache: { load: () => S.idb.get('own:' + sp.id), save: d => S.idb.set('own:' + sp.id, d) }, agenda: d => ({ name: d.resource.name, events: E.agenda(E.calendar(d.settings), d) }), onChange() {}, onStatus() {} });
  try {
    await sh.open(); let what = []; const f = d => { what = S.copyShared(src, d, pick); return what.length > 0; };
    if (r.preview(f)) {
      await sh.snapshot('reprise'); r.commit(f);
      r.log[r.log.length - 1].text = `Repris de ${src.doc.resource.name} : ${what.join(', ')}`; sh.dirty = true; sh.rev++; await sh.cache.save({ data: r.ownData(), log: r.log }); await sh.flush();
      if (sh.dirty) throw new Error('Le dossier ne répond plus : le changement partira à la prochaine ouverture de ce planning.');
    }
    remember(sp, r); return what;
  } finally { await sh.close(); }
}
// Dialogue de partage du dossier de travail avec des collègues (lien ou chemin).
function ShareDialog({ close }) {
  const { way } = ui.com, inn = way === 'in', last = (!inn && ui.space && ui.space.com) || {}, F = useFolders({ mode: inn ? 'read' : 'readwrite', one: inn, not: ui.space }), [o, setO] = useState({ logo: false, week: false, templates: false, library: false, gone: true, ...last.o }), [per, setPer] = useState(last.per || []), [busy, setBusy] = useState(false);
  const sel = F.l.filter(e => e.on && e.r), src = inn ? (sel[0] ? sel[0].r : null) : rep, s = src && src.doc, T = E.today(), cl = s ? s.resource.closures.filter(c => E.fromISO(c.end) >= T) : [], ids = cl.map(c => c.id).filter(id => per.includes(id)), set = (k, v) => setO(x => ({ ...x, [k]: v }));
  useEffect(() => { if (last.to) (async () => { for (const e of F.l) if (last.to.includes(e.id)) { try { if (!e.handle.queryPermission || await e.handle.queryPermission({ mode: 'readwrite' }) === 'granted') await F.load(e); } catch (x) { /* il faudra cocher */ } } })(); }, []);
  const pick = { ...o, closures: ids, logo: o.logo && !!(s && s.resource.logo) }, targets = inn ? (s ? [rep] : []) : sel.map(e => e.r), gone = s ? Math.max(0, ...targets.map(r => S.goneFrom(src, r.doc).length)) : 0; pick.gone = o.gone && gone > 0;
  const test = r => { let w = []; const d = r.preview(x => { w = S.copyShared(src, x, pick); }), nc = y => E.conflicts(E.calendar(y.settings), y).length, k = w.length ? nc(d) - nc(r.doc) : 0; return { w, k }; }, some = ids.length > 0 || pick.logo || o.week || o.templates || o.library || pick.gone;
  const Res = ({ r }) => { if (!some) return null; const { w, k } = test(r); return html`<small class="res">${w.length ? w.join(', ') : 'Déjà à jour'}${k > 0 && html`<b class="late"> ${pl(k, 'conflit')} en plus</b>`}</small>`; }, works = targets.some(r => some && test(r).w.length);
  const go = async () => {
    if (inn) { let w = []; const ok = act(d => { w = S.copyShared(src, d, pick); return w.length > 0; }); if (ok) { const e = rep.log[rep.log.length - 1]; e.text = `Repris de ${s.resource.name} : ${w.join(', ')}`; if (live()) share.touched(); } close(); return toast(`Repris de ${s.resource.name} : ${w.join(', ')}. Ctrl+Z pour annuler.`); }
    setBusy(true); const ok = [], ko = []; for (const e of sel) { try { await applyTo(e, rep, pick); ok.push(e.name); } catch (x) { console.warn(x); ko.push(e); F.put(e.id, { msg: why(x), on: false, r: null }); } }
    if (ui.space) { ui.space.com = { o, per: ids, to: sel.map(e => e.sp ? e.sp.id : e.id) }; saveSpaces(); } setBusy(false); if (ok.length) toast(`Appliqué à ${listFr(ok, 4)}.`); if (!ko.length) close();
  };
  const CK = [['logo', 'Logo', s && !s.resource.logo && 'Aucun logo personnalisé dans ce planning.'], ['week', 'Semaine de travail', null, 'Jours travaillés et jours fériés. Les dates des activités sont recalculées.'], ['templates', 'Modèles de projet et d’activité', s && !s.templates.length && 'Aucun modèle dans ce planning.', 'Un modèle du même nom est remplacé.'], ['library', 'Activités enregistrées', s && !E.library(s).some(b => !b.hidden) && 'Aucune activité enregistrée.', 'Celles qui manquent sont ajoutées.']];
  const What = html`<div class="lab">${inn ? 'Ce que vous reprenez' : `Ce que ${rep.doc.resource.name} transmet`}</div>${!s ? html`<p class="who">Choisissez d’abord un planning.</p>` : html`<div class="pers"><div class="perh"><b>Périodes d’arrêt à venir</b>${cl.length > 1 && html`<button type="button" class="linkb inl" onClick=${() => setPer(ids.length === cl.length ? [] : cl.map(c => c.id))}>${ids.length === cl.length ? 'Tout décocher' : 'Tout cocher'}</button>`}</div>${cl.map(c => html`<label class="ckl" key=${c.id}><input type="checkbox" checked=${ids.includes(c.id)} onChange=${() => setPer(ids.includes(c.id) ? ids.filter(x => x !== c.id) : [...ids, c.id])}/><span>${c.label || 'Sans motif'}<small>${c.start === c.end ? fmt(E.fromISO(c.start)) : `${fmt(E.fromISO(c.start))} au ${fmt(E.fromISO(c.end))}`}</small></span></label>`)}${!cl.length && html`<p class="who">Aucune période d’arrêt à venir.</p>`}</div>
      ${gone > 0 && html`<${Check} on=${o.gone} set=${v => set('gone', v)}>Retirer aussi les arrêts supprimés dans ${s.resource.name}<//>`}
      ${CK.map(([k, t, off, help]) => html`<label class="ckl opt" key=${k}><input type="checkbox" disabled=${!!off} checked=${o[k] && !off} onChange=${e => set(k, e.target.checked)}/><span>${t}<small>${off || help || 'Avec le choix d’afficher ou non « PlanWil » à côté.'}</small></span></label>`)}`}`;
  const Where = html`<div class="lab">${inn ? 'Planning à copier' : 'Plannings à mettre à jour'}</div><${Folders} ...${F} one=${inn} info=${inn ? null : e => e.r && html`<${Res} r=${e.r}/>`}/>${inn && s && some && html`<div class="after"><b>Changements dans ${rep.doc.resource.name}</b><${Res} r=${rep}/></div>`}`;
  return html`<${Dlg} close=${busy ? e => e && e.preventDefault && e.preventDefault() : close} cls="set com" title=${inn ? 'Reprendre d’un autre planning' : 'Appliquer à d’autres plannings'}><p class="who">${inn ? 'Rien ne change dans le planning copié.' : 'Le changement vaut pour tous les utilisateurs de ces plannings. Une copie de chacun est faite avant.'}</p>
    <div class="comg"><div>${inn ? Where : What}</div><div>${inn ? What : Where}</div></div>
    <div class="end"><button type="button" class="btn" disabled=${busy} onClick=${close}>Annuler</button><button type="button" class="btn pri" disabled=${busy || !works || F.l.some(e => e.wait)} onClick=${go}>${busy ? 'Application…' : inn ? 'Reprendre' : sel.length > 1 ? `Appliquer aux ${sel.length} plannings` : 'Appliquer'}</button></div><//>`;
}
// Dialogue des réglages : affichage, semaine de travail, planning, autres moyens, sauvegardes, exports, aide, à propos.
function Settings({ close }) {
  const ref = useRef(), [tab, setTab] = useState(ui.setTab || 'aff'), d = rep.doc, s = d.settings, P = ui.prefs; useEffect(() => { ref.current.showModal(); }, []);
  const go = t => { ui.setTab = t; setTab(t); }, days = w => act(x => { if (!w.length) return false; x.settings.workdays = w; }), same = w => w.join() === [...s.workdays].sort().join();
  const Card = ({ t, who, children }) => html`<section class="pcard"><h3>${t}<span class=${'scope' + (who ? ' all' : '')}>${who ? 'Tous les utilisateurs' : 'Votre écran'}</span></h3>${children}</section>`;
  return html`<dialog ref=${ref} class="dlg set prefs" onCancel=${close} onPointerDown=${e => { if (e.target !== ref.current) return; const b = ref.current.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close(); }}><h2><span class="grow">Réglages</span><button class="ico" aria-label="Fermer les réglages" title="Fermer (Échap)" onClick=${close}>✕</button></h2>
    <div class="pgrid"><div class="ptabs" role="tablist" aria-orientation="vertical">${[['aff', 'Affichage', 'Apparence, vue d’ouverture'], ['sem', 'Semaine de travail', 'Jours travaillés et fériés'], ['pla', 'Planning', 'Chemin critique, logo'], ['com', 'Autres moyens', 'Arrêts et logo en commun'], ['bak', 'Sauvegardes', 'Copie automatique'], ['exp', 'Exports', 'Contenu et mise en page'], ['aid', 'Aide', 'Démarrer, raccourcis'], ['pro', 'À propos', 'Version, mise à jour, licence']].map(([k, l, s]) => html`<button role="tab" aria-selected=${tab === k} class=${(tab === k ? 'on' : '') + (k === 'aid' ? ' cutl' : '')} onClick=${() => go(k)}>${l}<small>${s}</small></button>`)}</div>
    <div class="tabp" role="tabpanel" key=${tab}>${tab === 'aff' ? html`<${Card} t="Apparence"><div class="skins" role="radiogroup" aria-label="Apparence">${[['auto', { ...skinOf('auto'), name: 'Comme Windows' }], ...Object.entries(SKINS)].map(([id, k]) => html`<button key=${id} role="radio" aria-checked=${P.skin === id} class=${P.skin === id ? 'on' : ''} onClick=${() => setPref('skin', id)}><${SkinArt} k=${k}/><span>${k.name}</span></button>`)}</div><//>
      <${Card} t="Planning à l’écran"><${Check} on=${P.links} set=${v => setPref('links', v)}>Afficher les liens entre activités<//>
      <label class="line"><span>À l’ouverture d’un planning</span><select value=${P.start} onChange=${e => setPref('start', e.target.value)}><option value="moyen">Planning du moyen</option><option value="all">Tous les projets</option><option value="last">Dernière vue utilisée</option></select></label>
      ${Object.keys(P.size).length > 0 && html`<div class="line"><span>Taille des zones modifiée à la souris</span><button class="btn small" onClick=${() => { setPref('size', {}); }}>Rétablir les tailles d’origine</button></div>`}<//>`
    : tab === 'sem' ? html`<${Card} t="Jours travaillés" who><p class="who">Les changer recalcule les dates de toutes les activités.</p><div class="wkl"><div class="days">${D1.map((l, i) => html`<button class=${s.workdays.includes(i) ? 'on' : ''} aria-pressed=${s.workdays.includes(i)} aria-label=${DL[i]} title=${DL[i]} onClick=${() => days(ALL7.filter(k => k === i ? !s.workdays.includes(i) : s.workdays.includes(k)))}>${l}</button>`)}</div>
        <div class="acts">${[['Lundi à vendredi', [0, 1, 2, 3, 4]], ['Lundi à samedi', [0, 1, 2, 3, 4, 5]], ['7 jours sur 7', ALL7]].map(([l, w]) => html`<button class=${'btn small' + (same(w) ? ' cur' : '')} aria-pressed=${same(w)} onClick=${() => days(w)}>${l}</button>`)}</div></div>
      <label class="line"><span>Jours fériés non travaillés</span><select aria-label="Calendrier des jours fériés" value=${s.holidays === false ? '' : s.hcal || 'fr'} onChange=${e => { const v = e.target.value; act(x => { x.settings.holidays = !!v; if (v) x.settings.hcal = v; }); }}><option value="">Aucun</option>${Object.entries(E.HCALS).map(([k, n]) => html`<option key=${k} value=${k}>${n}</option>`)}</select></label>
      <${Check} on=${!!s.bridges} set=${v => act(x => { x.settings.bridges = v; })} help="Un jour travaillé seul entre un jour férié et un jour non travaillé n’est pas travaillé : le vendredi après l’Ascension, par exemple.">Faire le pont automatiquement<//>
      <${HolList} s=${s}/><${ExtraDays} s=${s}/><//>
      <${Card} t="Jours affichés"><${Check} on=${P.hide} set=${v => setPref('hide', v)} help=${s.workdays.length === 7 ? 'Sans effet ici : tous les jours sont travaillés.' : `Chaque semaine occupe ${s.workdays.length} colonne${s.workdays.length > 1 ? 's' : ''} au lieu de 7. Les jours fériés restent visibles, en grisé.`}>N’afficher que les jours travaillés<//><//>`
    : tab === 'com' ? html`<${Card} t="Mettre en commun avec d’autres moyens" who><p>Chaque moyen a son planning. Copiez de l’un à l’autre les périodes d’arrêt, le logo, la semaine de travail, les modèles et les activités enregistrées.</p>${canShare ? html`<div class="two"><button class="btn" onClick=${() => openShare('in')}><b>Reprendre d’un autre planning…</b><small>Copier ses éléments ici</small></button><button class="btn" onClick=${() => openShare('out')}><b>Appliquer à d’autres plannings…</b><small>Copier d’ici vers un ou plusieurs moyens</small></button></div>` : html`<p class="err">Ce navigateur ne sait pas ouvrir d’autres plannings. Utilisez Edge ou Chrome.</p>`}<p class="who">La copie n’est pas permanente : après un changement, appliquez-le de nouveau. Les arrêts déjà transmis sont mis à jour, sans doublon.</p><//>
      <${Card} t="Déjà commun à tous vos plannings"><p class="who">L’apparence, les liens, les jours affichés, la vue d’ouverture, la taille des zones et les choix d’export suivent votre poste : ils sont les mêmes quel que soit le planning ouvert.</p><//>`
    : tab === 'bak' ? html`<${Card} t="Copie automatique" who><${Check} on=${s.auto.min > 0} set=${v => act(x => { x.settings.auto.min = v ? 10 : 0; })}>Copier le planning à intervalles réguliers<//>
      ${s.auto.min > 0 && html`<label class="line"><span>Une copie toutes les</span><span class="nb"><${Field} type="number" min="1" max="480" value=${s.auto.min} aria-label="Intervalle en minutes" set=${v => act(x => { x.settings.auto.min = v; })}/>minutes</span></label>`}<label class="line"><span>Nombre de copies gardées</span><span class="nb"><${Field} type="number" min="1" max="200" value=${s.auto.keep} aria-label="Nombre de copies gardées" set=${v => act(x => { x.settings.auto.keep = v; })}/>copies</span></label>
      ${s.auto.min > 0 && html`<p class="who" style="margin:10px 0 0">De quoi revenir en arrière sur environ ${(m => m < 60 ? pl(m, 'minute') : pl(Math.round(m / 60), 'heure'))(s.auto.min * s.auto.keep)} de travail. Une copie n’est faite que si le planning a changé ; les plus anciennes sont effacées.</p>`}<//>
      <${Sec} t="Recharger une copie"><p class="who">Les copies sont dans le dossier partagé, sous « ${S.SUB} », « sauvegardes ». PlanWil y garde aussi une copie par jour, et une avant chaque opération importante.</p>${share ? html`<button class="btn" onClick=${restore}>Voir les sauvegardes…</button>` : html`<p>Enregistrez d’abord ce planning dans un dossier partagé : l’exemple n’est pas copié.</p>`}<//>`
    : tab === 'aid' ? html`<${Help}/>` : tab === 'pro' ? html`<${About}/>` : tab === 'exp' ? (x => { const up = (k, v) => setPref('exp', { ...x, [k]: v }); return html`<${Card} t="Enregistrer les fichiers"><label class="line"><span>Emplacement</span><select value=${P.exTo === 'dl' ? 'dl' : 'dir'} onChange=${e => setPref('exTo', e.target.value)}><option value="dir">Dossier de travail${share ? ` (${share.dir.name})` : ''}</option><option value="dl">Mes téléchargements</option></select></label><p class="who" style="margin:8px 0 0">Excel, PowerPoint, agenda, image et CSV. Un fichier du même nom n’est jamais remplacé. Pour un PDF, l’emplacement se choisit dans la fenêtre d’impression.</p>${P.exTo !== 'dl' && html`<${OpenAfter}/>`}<//>
      <${Card} t="Contenu des images et des PDF"><${ExpChecks} o=${x} set=${up}/><label class="line"><span>Pied de page</span><${Field} value=${x.foot} placeholder="Par exemple : Document interne" set=${v => up('foot', v.slice(0, 200))}/></label><p class="who" style="margin:8px 0 0">Le logo se change dans l’onglet Planning.</p><//>
      <${Card} t="Mise en page"><${Pick} label="Détail" v=${x.detail} set=${v => up('detail', v)} list=${DETAILS}/><${Pick} label="Échelle" v=${x.scale} set=${v => up('scale', v)} list=${SCALES}/><${Pick} label="Papier (PDF)" v=${x.paper} set=${v => up('paper', v)} list=${Object.entries(PAPERS).map(([k, y]) => [k, y[0]])}/><p class="who" style="margin:8px 0 0">PlanWil reprend ici les choix de votre dernier export.</p>
      ${ui.prefs.exp && html`<div class="line"><span/><button class="btn small" onClick=${() => setPref('exp', null)}>Rétablir les choix d’origine</button></div>`}<//>`; })(expPrefs())
    : html`<${Card} t="Chemin critique"><${Check} on=${P.critAll} set=${v => setPref('critAll', v)} help="Un trait de couleur marque les activités dont le moindre retard décale la fin de leur projet. Pour un seul projet : ouvrez-le, puis « Options »."><span>Afficher pour tous les projets <i class="critk"/></span><//><//>
      <${Card} t="Moyen partagé" who><label class="line"><span>Nom du moyen</span><${Field} value=${d.resource.name} set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/></label><//>
      <${Card} t="Logo" who><div class="logob"><span class="logop">${d.resource.logo ? html`<img src=${d.resource.logo} alt="Logo actuel"/>` : html`<${Logo} h=${34}/>`}</span><div><div class="acts" style="margin:0"><button class="btn small" onClick=${pickLogo}>${d.resource.logo ? 'Changer le logo…' : 'Remplacer le logo…'}</button>${d.resource.logo && html`<button class="btn small" onClick=${() => act(x => { x.resource.logo = ''; x.resource.brand = true; })}>Rétablir le logo PlanWil</button>`}</div><small>Il apparaît en haut à gauche et dans les exports PNG et PDF.</small></div></div>
        ${d.resource.logo && html`<${Check} on=${d.resource.brand} set=${v => act(x => { x.resource.brand = v; })}>Afficher « PlanWil » à côté du logo<//>`}<//>
      ${share ? html`<${Card} t="Votre nom" who><label class="line"><span>Visible par vos collègues</span><${Field} value=${me} set=${v => { if (v.trim()) { me = v.trim(); share.user = share.r.user = me; share.beatAt = 0; saveUser(); share.touched(); } }}/></label><//>` : ''}`}</div></div>
    <div class="pfoot"><div class="end"><button class="btn pri" onClick=${close}>Fermer</button></div></div></dialog>`;
}

// Cadre commun des dialogues (fenêtre modale fermée par Échap).
const Dlg = ({ close, cls, title, children }) => { const ref = useRef(); useLayoutEffect(() => { ref.current.showModal(); }, []); return html`<dialog ref=${ref} class=${'dlg ' + (cls || '')} onCancel=${close}><h2>${title}</h2>${children}</dialog>`; };
// Dialogue « Nouveau projet » : vide ou d'après un modèle.
function NewProject({ close }) {
  const tops = rep.doc.projects.filter(p => !p.parent), [par, setPar] = useState(ui.newIn || ''), [n, setN] = useState(''), [m, setM] = useState(''), [s, setS] = useState(E.toISO(E.calendar(rep.doc.settings).next(E.today()))), inp = useRef(); useLayoutEffect(() => { inp.current.focus(); }, []);
  const mine = rep.doc.templates.filter(x => !x.kind), std = E.builtin(), all = [...mine, ...std], cur = all.find(x => x.id === m), st = E.fromISO(s), ok = !m || st != null, go = () => { if (ok) createProject(n.trim() || (cur ? cur.name : par ? 'Nouveau sous-projet' : 'Nouveau projet'), cur, st, par); };
  const Card = ({ x }) => html`<button type="button" role="radio" aria-checked=${m === x.id} class=${m === x.id ? 'on' : ''} onClick=${() => setM(x.id)}><b>${x.name}</b><small>${x.tasks ? `${pl(x.tasks.length, 'activité')} : ${x.tasks.filter(t => !t.parent).slice(0, 4).map(t => t.name).join(', ')}…` : 'Vous ajoutez les activités vous-même.'}</small></button>`;
  return html`<${Dlg} close=${close} cls="set newp" title=${par ? 'Nouveau sous-projet' : 'Nouveau projet'}><form onSubmit=${e => { e.preventDefault(); go(); }}><div class="f">Nom du projet<input ref=${inp} id="newname" value=${n} autocomplete="off" placeholder=${cur ? cur.name : 'Nouveau projet'} onInput=${e => setN(e.target.value)}/></div>${tops.length > 0 && html`<${Pick} label="Sous-projet de" v=${par} set=${setPar} list=${[['', 'Aucun : projet à part'], ...tops.map(p => [p.id, p.name])]}/><div style="height:12px"/>`}
    <div class="cards" role="radiogroup" aria-label="Modèle"><${Card} x=${{ id: '', name: 'Projet vide' }}/>${mine.length > 0 && html`<div class="lab">Vos modèles</div>${mine.map(x => html`<div class="cardx" key=${x.id}><${Card} x=${x}/><button type="button" class="ico" title="Supprimer ce modèle" aria-label=${'Supprimer le modèle ' + x.name} onClick=${() => { if (m === x.id) setM(''); act(d => { d.templates = d.templates.filter(y => y.id !== x.id); }); }}>✕</button></div>`)}`}<div class="lab">Modèles fournis</div>${std.map(x => html`<${Card} key=${x.id} x=${x}/>`)}</div>
    ${m && html`<label class="line"><span>Début du projet</span><input type="date" style="width:180px" value=${s} onInput=${e => setS(e.target.value)}/></label>`}${!mine.length && html`<p class="who" style="margin-top:12px">Pour créer vos propres modèles : ouvrez un projet, cliquez sur « Options », puis « Enregistrer comme modèle ».</p>`}
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><button class="btn pri" disabled=${!ok}>Créer le projet</button></div></form><//>`;
}
// Dialogue des modèles : projets, activités, changements de configuration.
function TplDialog({ close }) {
  const { pid, parent, replace } = ui.tplFor, p = getP(rep.doc, pid), q = parent && p && p.tasks.find(t => t.id === parent), rt = replace && p && p.tasks.find(t => t.id === replace), chs = chgTpls(), all = [...actTpls(), ...chs], l = all.filter(m => rt ? tplFitsAt(pid, m, replace) : tplFits(pid, m, parent)), [c, setC] = useState(l[0] ? l[0].id : ''), cur = l.find(m => m.id === c), go = m => { close(); if (rt) replaceByTpl(replace, m); else addFromTpl(pid, m, parent); }; if (!p) return null;
  const Row = ({ m }) => { const x = tplMeta(m); return html`<div class="cardx"><button type="button" role="radio" aria-checked=${c === m.id} class=${c === m.id ? 'on' : ''} onClick=${() => setC(m.id)} onDblClick=${() => go(m)}><b>${m.name}</b><small>${m.chg ? 'D’après le tableau des temps de changement' : x.text}</small><small>${x.days ? wd(x.days) : 'Jalon'}${x.moyen ? ', occupe ' + rep.doc.resource.name : ''}</small></button>${!m.chg && html`<button type="button" class="ico" title="Supprimer ce modèle" aria-label=${'Supprimer le modèle ' + m.name} onClick=${() => act(d => { d.templates = d.templates.filter(y => y.id !== m.id); })}>✕</button>`}</div>`; }, mac = l.filter(m => m.tasks.length > 1), one = l.filter(m => m.tasks.length === 1 && !m.chg), cl = l.filter(m => m.chg);
  return html`<${Dlg} close=${close} cls="set newp" title=${rt ? 'Remplacer par un modèle' : 'Modèles d’activité'}><p class="who">${rt ? html`Remplacer <b>${rt.name || 'Sans nom'}</b> par un modèle. Sa date de début, ce qui la précède et la suit, son responsable et sa place sont gardés.` : q ? html`Ajouter une sous-activité à <b>${q.name}</b>.` : html`Ajouter au projet <b>${p.name}</b>.`}</p>
    ${l.length > 0 && html`<div class="cards" role="radiogroup" aria-label="Modèles">${mac.length > 0 && html`<div class="lab">Macro-activités</div>${mac.map(m => html`<${Row} key=${m.id} m=${m}/>`)}`}${one.length > 0 && html`<div class="lab">Activités</div>${one.map(m => html`<${Row} key=${m.id} m=${m}/>`)}`}${cl.length > 0 && html`<div class="lab">Changements de configuration</div>${cl.map(m => html`<${Row} key=${m.id} m=${m}/>`)}`}</div>${!rt && html`<label class="ckl" style="margin-top:12px"><input type="checkbox" checked=${chainOf(parent)} onChange=${e => { setChain(parent, e.target.checked); paint(); }}/>Commence après la dernière activité</label>`}`}
    ${!l.length && html`<p>${all.length ? `Vos modèles ont trop de niveaux pour tenir ici : il y en a ${E.MAXL} au maximum.` : 'Aucun modèle pour l’instant.'}</p>`}<p class="who" style="margin-top:12px">Pour créer un modèle : cliquez sur une activité ou une macro-activité, puis sur « Enregistrer comme modèle » dans le panneau de droite.</p>
    <div class="end"><button type="button" class="btn" onClick=${close}>${l.length ? 'Annuler' : 'Fermer'}</button>${l.length > 0 && html`<button type="button" class="btn pri" disabled=${!cur} onClick=${() => go(cur)}>${rt ? 'Remplacer' : 'Ajouter'}</button>`}</div><//>`;
}
/* Un jalon a bougé : décaler ce qui en dépend, ou laisser l'utilisateur s'en occuper */
function ImpactDialog({ close }) {
  const { fn, after, list, mils } = ui.imp, n = list.length, L = t => `« ${t.name || 'Sans nom'} »`, go = hold => { close(); act(fn, undefined, hold); if (after) after(); const k = hold ? pending(rep.doc).length : 0; if (hold) toast(`Le reste du planning n’a pas bougé. ${k > 1 ? `${k} liens sont` : 'Un lien est'} à régler, en pointillés orange.`); };
  return html`<${Dlg} close=${close} cls="set" title="Ce jalon a des conséquences"><p>${mils.slice(0, 3).map(m => html`<span key=${m.t.id}><${IcoMil} t=${m.t}/> <b>${L(m.t)}</b> passe du ${fmt(E.fromISO(m.from))} au ${fmt(E.S(m.t))}.<br/></span>`)}${mils.length > 3 ? `${pl(mils.length - 3, 'autre')} ${mils.length > 4 ? 'jalons bougent' : 'jalon bouge'} aussi. ` : ''}${n > 1 ? `${n} activités liées devraient être décalées :` : 'Une activité liée devrait être décalée :'}</p>
    <div class="libl"><table class="order"><tbody>${list.slice(0, 100).map(x => html`<tr key=${x.t.id}><td><span class="chip" style=${{ background: col(x.p) }}/>${x.p.name} : ${x.t.name || 'Sans nom'}</td><td class="d" style="width:auto">${fmt(E.fromISO(x.from), 's')} → ${fmt(E.S(x.t))}</td></tr>`)}</tbody></table></div>
    <p class="who" style="margin-top:12px">« Je m’en occupe » déplace seulement ce jalon. Les autres activités gardent leurs dates, et les liens qui ne sont plus respectés sont signalés.</p>
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><button type="button" class="btn" onClick=${() => go(true)}>Je m’en occupe</button><button type="button" class="btn pri" onClick=${() => go(false)}>${n > 1 ? `Décaler les ${n} activités` : 'Décaler l’activité'}</button></div><//>`;
}
/* Liens en attente : [activité, lien] */
const pending = d => d.projects.flatMap(p => p.tasks.flatMap(t => t.preds.filter(l => l.off).map(l => [t, l])));
// Sélectionne le lien suivant à confirmer.
const nextPending = () => { const l = pending(rep.doc); if (!l.length) return; const i = ui.sel && ui.sel.link ? l.findIndex(([t, k]) => t.id === ui.sel.id && k.id === ui.sel.link) : -1, [t, k] = l[(i + 1) % l.length]; goSel(t.id); select(t.id, k.id); };
// Dialogue de l'aide à la planification : ordre de passage, regroupement des configurations, simulation du résultat.
function ResolveDialog({ close }) {
  const d = rep.doc, cal = E.calendar(d.settings), ps = d.projects.filter(p => p.tasks.some(t => t.moyen && t.dur)), [mode, setMode] = useState('date'), [o, setO] = useState(ps.map(p => p.id)), mv = (i, k) => { const l = [...o], [x] = l.splice(i, 1); l.splice(i + k, 0, x); setO(l); };
  const cf = hasConfs() && d.projects.some(p => p.tasks.some(t => t.moyen && t.dur && t.conf)), [grp, setGrp] = useState(!!ui.resGroup && cf), [w, setW] = useState(ui.prefs.grpDays ?? 10), n0 = cf ? E.confChanges(cal, d).filter(c => c.b.start >= E.today()).length : 0;
  useEffect(() => () => { ui.resGroup = false; }, []);
  return html`<${Dlg} close=${close} title=${grp ? 'Regrouper les configurations' : 'Résoudre les conflits'}><p class="who">PlanWil décale les activités jusqu’à ce que ${d.resource.name} ne soit plus demandé par deux projets en même temps${cf ? '. Il place les tâches de changement de configuration nécessaires, et recalcule celles pas encore commencées' : ''}. Il n’avance aucune activité et ne touche pas à celles déjà commencées ou passées.</p>
    <label class="ckl opt"><input type="radio" name="md" checked=${mode === 'date'} onChange=${() => setMode('date')}/><span>Garder l’ordre actuel<small>Le premier prévu passe en premier.</small></span></label>
    <label class="ckl opt"><input type="radio" name="md" checked=${mode === 'prio'} onChange=${() => setMode('prio')}/><span>Selon la priorité des projets<small>Le premier de la liste bouge le moins possible.</small></span></label>
    ${mode === 'prio' && html`<ol class="prio">${o.map((id, i) => { const p = getP(d, id); return p && html`<li key=${id}><span class="num">${i + 1}</span><${Pic} p=${p} s=${22}/><span class="grow">${p.name}</span><button class="ico" disabled=${!i} aria-label=${'Monter ' + p.name} onClick=${() => mv(i, -1)}>▲</button><button class="ico" disabled=${i === o.length - 1} aria-label=${'Descendre ' + p.name} onClick=${() => mv(i, 1)}>▼</button></li>`; })}</ol>`}
    ${cf && html`<label class="ckl opt grpo"><input type="checkbox" checked=${grp} onChange=${e => setGrp(e.target.checked)}/><span>Regrouper les configurations<small>Faire à la suite les activités d’une même configuration, pour changer moins souvent. Aujourd’hui : ${pl(n0, "changement")} à venir.</small></span></label>
      ${grp && html`<label class="grpw" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span>Regrouper ce qui est prévu à moins de</span><input type="number" style="width:70px;flex:none" min="0" max="250" value=${w} aria-label="Écart pour regrouper, en jours ouvrés" onInput=${e => setW(Math.min(250, Math.max(0, Math.round(+e.target.value) || 0)))}/><span>jours ouvrés d’écart</span></label>`}`}
    <p class="who" style="margin-top:14px">Le résultat s’ouvre dans une simulation : vous comparez, puis vous appliquez ou vous abandonnez. Rien ne change pour vos collègues d’ici là.</p>
    <div class="end"><button class="btn" onClick=${close}>Annuler</button><button class="btn pri" onClick=${() => { if (grp) setPref('grpDays', w); runResolve(mode === 'prio' ? o : null, grp ? w : undefined); }}>Calculer une solution</button></div><//>`;
}
// Dialogue de comparaison entre la simulation et le planning réel.
function CompareDialog({ close }) {
  if (!ui.sim) return null; const A = ui.sim.base, B = rep.doc, ca = E.calendar(A.settings), cb = E.calendar(B.settings), na = E.conflicts(ca, A).length, nb = E.conflicts(cb, B).length, ch = simChanges(), was = new Map(A.projects.flatMap(p => p.tasks.map(t => [t.id, t])));
  const real = ui.sim.real, clash = ch.filter(c => { const e = real.map.get(c[0]), v = JSON.stringify(e ? e[1] : null); return v !== JSON.stringify(c[1]) && v !== JSON.stringify(c[2]); }).length;
  const sg = n => n ? html`<b class=${n > 0 ? 'late' : 'early'}>${n > 0 ? '+' : '−'}${pl(Math.abs(n), 'jour')}</b>` : 'inchangé', moved = B.projects.flatMap(p => p.tasks.filter(t => { const o = was.get(t.id); return o && !isMacro(p, t) && (o.start !== t.start || o.dur !== t.dur); }).map(t => [p, t, was.get(t.id)]));
  return html`<${Dlg} close=${close} cls="wide" title="Simulation et planning actuel"><div class="libl">${!ch.length ? html`<p>Aucun changement pour l’instant.</p>` : html`<table class="order"><thead><tr><th>Projet</th><th>Fin actuelle</th><th>Fin simulée</th><th>Écart (jours ouvrés)</th></tr></thead><tbody>${B.projects.map(p => { const o = getP(A, p.id), x = o && E.span(ca, o), y = E.span(cb, p); return html`<tr key=${p.id}><td><span class="chip" style=${{ background: col(p) }}/>${p.name}</td><td class="d">${x ? fmt(x.end) : '–'}</td><td class="d">${y ? fmt(y.end) : '–'}</td><td>${x && y ? sg(E.shift(cb, cb.prev(x.end), cb.prev(y.end))) : ''}</td></tr>`; })}${A.projects.filter(p => !getP(B, p.id)).map(p => html`<tr><td>${p.name}</td><td colspan="3">supprimé dans la simulation</td></tr>`)}${(B.resource.confs || []).length > 0 && (([x, y]) => html`<tr><td>Changements de configuration à venir</td><td class="d">${x}</td><td class="d">${y}</td><td>${y < x ? html`<b class="early">${x - y} en moins</b>` : y > x ? html`<b class="late">${y - x} en plus</b>` : 'inchangé'}</td></tr>`)([[A, ca], [B, cb]].map(([D, c]) => E.confChanges(c, D).filter(k => k.b.start >= E.today()).length))}<tr><td>Conflits sur ${B.resource.name}</td><td class="d">${na}</td><td class="d">${nb}</td><td>${nb < na ? html`<b class="early">${na - nb} en moins</b>` : nb > na ? html`<b class="late">${nb - na} en plus</b>` : 'inchangé'}</td></tr></tbody></table>
      ${(([x, y]) => (x || y) ? html`<p class="who" style="margin-top:10px">Tâches de changement de configuration : ${y} dans la simulation, ${x} aujourd’hui. Celles pas encore commencées sont recalculées.</p>` : '')([A, B].map(D => D.projects.reduce((n, p) => n + p.tasks.filter(t => t.cfrom).length, 0)))}
      ${moved.length > 0 && html`<h3>${pl(moved.length, 'activité')} déplacée${moved.length > 1 ? 's' : ''}</h3><table class="order"><tbody>${moved.slice(0, 200).map(([p, t, o]) => html`<tr key=${t.id}><td><span class="chip" style=${{ background: col(p) }}/>${p.name} : ${t.name}</td><td class="d">${fmt(E.S(o), 's')} → ${fmt(E.S(t), 's')}</td><td>${o.dur !== t.dur ? `${o.dur} → ${pl(t.dur, 'jour')}` : ''}</td></tr>`)}</tbody></table>`}`}</div>
    ${clash > 0 && html`<div class="note" style="margin-top:12px">Des collègues ont modifié entre-temps ${pl(clash, 'valeur')} que votre simulation change aussi. En appliquant, votre version les remplace.</div>`}
    <div class="end"><button class="btn danger" style="margin-right:auto" onClick=${() => askEndSim(false)}>Abandonner</button><button class="btn" onClick=${close}>Continuer la simulation</button><button class="btn pri" disabled=${!ch.length} onClick=${() => endSim(true)}>Appliquer au planning</button></div><//>`;
}
// Dialogue de l'occupation du moyen, mois par mois.
function UsageDialog({ close }) {
  const d = rep.doc, cal = E.calendar(d.settings), bk = E.bookings(cal, d), m0 = x => x - E.parts(x).d + 1, P = []; let m = m0(Math.min(E.today(), bk.length ? bk[0].start : E.today())); const last = Math.max(E.today(), ...bk.map(b => b.end)); while (m <= last && P.length < 36) { const n = m0(m + 32); P.push([m, n - 1]); m = n; }
  const U = E.usage(cal, d, P), tot = U.reduce((s, u) => [s[0] + u.free, s[1] + u.used], [0, 0]), pc = r => r == null ? '–' : Math.round(r * 100) + ' %', ps = d.projects.filter(p => U.some(u => u.by.get(p.id)));
  const csv = () => { const q = s => '"' + String(s).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"', L = [['Mois', 'Jours disponibles', 'Jours occupés', 'Taux (%)', ...ps.map(p => p.name)], ...U.map(u => [ML[E.parts(u.a).m] + ' ' + E.parts(u.a).y, u.free, u.used, u.rate == null ? '' : Math.round(u.rate * 100), ...ps.map(p => u.by.get(p.id) || 0)])]; download('PlanWil occupation ' + d.resource.name + '.csv', new Blob(['\ufeff' + L.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv' })); };
  return html`<${Dlg} close=${close} cls="wide" title=${'Taux d’occupation : ' + d.resource.name}><p class="who">Part des jours ouvrés où ${d.resource.name} est occupé, hors indisponibilités. Un jour demandé par deux projets compte une fois.</p><div class="libl"><table class="order"><thead><tr><th>Mois</th><th colspan="2">Taux</th><th>Jours occupés</th><th>Par projet</th></tr></thead><tbody>${U.map(u => html`<tr key=${u.a}><td>${ML[E.parts(u.a).m]} ${E.parts(u.a).y}</td><td class="d" style="width:44px">${pc(u.rate)}</td><td style="width:130px"><span class="gauge"><i style=${{ width: (u.rate || 0) * 100 + '%' }}/></span></td><td class="d">${u.used} sur ${u.free}</td><td>${ps.filter(p => u.by.get(p.id)).map(p => html`<span class="byp"><span class="chip" style=${{ background: col(p) }}/>${p.name} ${u.by.get(p.id)}</span>`)}</td></tr>`)}<tr><td><b>Total</b></td><td class="d"><b>${pc(tot[0] ? tot[1] / tot[0] : null)}</b></td><td/><td class="d">${tot[1]} sur ${tot[0]}</td><td/></tr></tbody></table></div><div class="end"><button class="btn" onClick=${csv}>Exporter (CSV)</button><button class="btn pri" onClick=${close}>Fermer</button></div><//>`;
}
// Noms des champs, pour les phrases du journal.
const FIELDS = { name: 'nom', start: 'dates', dur: 'durée', moyen: 'occupation du moyen', done: 'avancement', notes: 'notes', parent: 'place dans la liste', p: 'projet', mil: 'type', sym: 'symbole', prov: 'réservation à confirmer', prob: 'probabilité', pt: 'commentaire d’avancement', ign: 'conflit ignoré', photo: 'photo', color: 'couleur' };
/* Valeurs gardées lors du suppression d'une action, en clair : « Conception » (dates, durée) */
function keptText(d, keys) {
  const m = new Map(); for (const k of keys) { const i = k.lastIndexOf('.'), id = k[0] === 'l' ? k.split(':')[1] : k.slice(2, i), o = k[0] === 't' || k[0] === 'l' ? (find(d, id) || {}).t : k[0] === 'p' ? getP(d, id) : null; if ((k[0] === 't' || k[0] === 'l' || k[0] === 'p') && !o) continue; const n = o ? `« ${o.name || 'Sans nom'} »` : 'réglages communs'; if (!m.has(n)) m.set(n, new Set()); if (o) m.get(n).add(k[0] === 'l' ? 'liens' : FIELDS[k.slice(i + 1)] || 'autre'); }
  const l = [...m].map(([n, f]) => n + (f.size ? ` (${[...f].join(', ')})` : '')); return l.slice(0, 6).join(' ; ') + (l.length > 6 ? ` ; et ${pl(l.length - 6, 'autre')}` : '');
}
// Confirmation du retrait (ou de la remise) d'une action du journal, avec ce qu'elle change.
function RemoveAction({ e, all, done, cancel }) {
  const x = rep.removal(e, all), back = !!e.rm, lines = x ? x.list : [], keep = x ? keptText(rep.doc, x.kept) : '', when = new Date(e.at), dt = `${when.getDate()}/${String(when.getMonth() + 1).padStart(2, '0')} à ${hm(when)}`;
  const go = () => { const ok = rep.remove(e, all, (back ? 'Suppression annulée : ' : `Action supprimée (${e.user || 'Anonyme'}, ${dt}) : `) + e.text.replace(/^Action supprimée \([^)]*\) : /, '')); if (ok && live()) share.touched(); cleanSel(); done(); paint(); toast(ok === 'line' ? 'Ligne supprimée du journal.' : back ? 'L’action est rétablie. Ctrl+Z pour annuler.' : 'Action supprimée. Ctrl+Z pour annuler.'); };
  return html`<div class="jrm" role="group" aria-label="Supprimer cette action">${lines.length ? html`<b>${back ? 'En rétablissant cette action' : 'En supprimant cette action'} :</b><ul>${lines.slice(0, 12).map((l, i) => html`<li key=${i}>${l}</li>`)}${lines.length > 12 && html`<li>et ${pl(lines.length - 12, 'autre')} ${lines.length > 13 ? 'changements' : 'changement'}</li>`}</ul>` : html`<p>Le planning ne changera pas : cette action n’a plus d’effet. Seule la ligne sera supprimée du journal.</p>`}
    ${x && x.lost > 0 && html`<p class="err">${x.lost > 1 ? `${x.lost} activités ajoutées depuis seront supprimées avec` : '1 activité ajoutée depuis sera supprimée avec'}.</p>`}${keep && html`<p class="who">Gardé, car modifié depuis : ${keep}.</p>`}
    <button type="button" class=${'btn small ' + (back ? 'pri' : 'danger')} onClick=${go}>${back ? 'Rétablir l’action' : 'Supprimer cette action'}</button> <button type="button" class="btn small" onClick=${cancel}>Annuler</button></div>`;
}
// Heure au format HH:MM.
const hm = x => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
// Dialogue du journal : qui a fait quoi, filtres, retrait d'une action.
function JournalDialog({ close }) {
  const [q, setQ] = useState(''), [ask, setAsk] = useState(null), r = ui.sim ? ui.sim.real : rep, raw = share ? share.journal() : [...r.log].reverse(), all = S.activeLog(raw), w = E.plain(q).split(' ').filter(Boolean), list = all.filter(e => { const s = E.plain(e.user + ' ' + e.text); return w.every(x => s.includes(x)); }).slice(0, 400), old = list.some(e => !e.ch && !e.rm); let day = '';
  const go = e => { const f = e.t && find(rep.doc, e.t), p = f ? f.p : getP(rep.doc, e.p); if (!p) return; close(); ui.view = p.id; if (f) goSel(e.t); else paint(); }, D0 = at => { const x = new Date(at); return Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000); };
  return html`<${Dlg} close=${close} cls="wide" title="Journal des modifications"><input value=${q} placeholder="Rechercher un nom, une activité, un projet" aria-label="Rechercher" onInput=${e => setQ(e.target.value)}/><div class="libl jr">${!list.length && html`<p>${all.length ? 'Rien ne correspond.' : 'Aucune modification enregistrée pour l’instant.'}</p>`}${list.map(e => { const d = D0(e.at), k = d === E.today() ? 'Aujourd’hui' : d === E.today() - 1 ? 'Hier' : fmt(d, 'l'), h = k !== day; day = k; const can = (e.t && find(rep.doc, e.t)) || getP(rep.doc, e.p), L = e.rm ? 'Rétablir' : 'Supprimer'; return html`${h && html`<h3>${k}</h3>`}<div class="je" key=${e.id}><span class="num">${hm(new Date(e.at))}</span><b>${e.user || 'Anonyme'}</b>${can ? html`<button class="linkb" onClick=${() => go(e)}>${e.text}</button>` : html`<span>${e.text}</span>`}${e.ch && !(e.rm && /^(Annulation|Rétablissement) : /.test(e.text)) ? html`<button type="button" class="linkb jx" aria-expanded=${ask === e.id} aria-label=${L + ' : ' + e.text} title=${e.rm ? 'Remettre l’action supprimée' : 'Supprimer cette action et ses conséquences'} onClick=${() => { if (inSim()) return; setAsk(ask === e.id ? null : e.id); }}>${L}…</button>` : html`<span/>`}${ask === e.id && !ui.sim && html`<${RemoveAction} e=${e} all=${raw} done=${() => setAsk(null)} cancel=${() => setAsk(null)}/>`}</div>`; })}</div><p class="who" style="margin:10px 0 0">Chaque poste garde ses 300 dernières modifications.${old ? ' Celles sans « Supprimer » sont trop anciennes, ou faites avec une version précédente de PlanWil.' : ''}</p><div class="end"><button class="btn pri" onClick=${close}>Fermer</button></div><//>`;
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

/* ---------- à faire ----------
   Ce qui est en retard, puis ce qui commence, se termine ou se poursuit, semaine par semaine. */
const openPage = k => { ui.sel = null; ui.multi.clear(); ui.page = k; paint(); };
// Filtres par défaut de la page À faire (projet, semaines, moyen seulement, responsable).
const TF0 = { p: '', n: 2, m: false, w: '' };
// Activités à faire sur la période choisie, filtrées.
function todoList(d, cal, f) {
  const T = E.today(), W = T - E.dow(T), pr = getP(d, f.p), fam = pr && new Set(E.fam(d, pr).map(p => p.id)), all = [];
  for (const p of d.projects) { if (fam && !fam.has(p.id)) continue; const ix = ixOf(p); for (const t of p.tasks) if (!ix.ch.has(t.id) && (!f.m || (t.moyen && t.dur)) && (!f.w || (f.w === '-' ? !t.who : t.who === f.w))) all.push({ p, t, s: E.S(t), e: E.E(cal, t), path: ix.ups(t).map(u => u.name).reverse().join(' › ') }); }
  const left = all.filter(x => x.t.done < 100), by = (a, b) => a.s - b.s || a.e - b.e, late = left.filter(x => x.e < T).sort((a, b) => a.e - b.e).map(x => ({ ...x, k: 'late', what: `${x.t.dur ? 'Devait finir' : 'Était prévu'} ${fmt(x.e, 'l')}`, sub: `${wd(Math.max(1, cal.count(x.e + 1, T) - (cal.isWork(T) ? 1 : 0)))} de retard` })), out = [];
  if (late.length) out.push({ id: 'late', t: 'En retard', l: late }); const seen = new Set();
  for (let i = 0; i < f.n; i++) {
    const a = W + i * 7, b = a + 6, from = i ? a : T, l = left.filter(x => x.e >= from && x.s <= b).sort(by).map(x => { const st = x.s >= a, en = x.e <= b, k = !x.t.dur ? 'mil' : st && en ? 'both' : st ? 'start' : en ? 'end' : 'on'; return { ...x, k, what: k === 'mil' ? `${MIL[E.milKind(x.t)]}, ${fmt(x.s, 'l')}` : k === 'both' ? (x.s === x.e ? `Le ${fmt(x.s, 'l')}` : `Du ${fmt(x.s, 'l')} au ${fmt(x.e, 'l')}`) : k === 'start' ? `Commence ${fmt(x.s, 'l')}` : k === 'end' ? `Se termine ${fmt(x.e, 'l')}` : `Se poursuit jusqu’au ${fmt(x.e, 'l')}`, sub: x.t.done === 0 && x.s < T && x.t.dur ? 'Pas encore commencée' : !x.t.dur && x.t.prob != null ? `Probabilité : ${x.t.prob} %` : '' }; });
    const m = l.filter(x => x.k !== 'on' || !seen.has(x.t.id)); l.forEach(x => seen.add(x.t.id)); m.sort((x, y) => (x.k === 'on') - (y.k === 'on') || by(x, y)); out.push({ id: 'w' + i, t: i === 0 ? 'Cette semaine' : i === 1 ? 'Semaine prochaine' : 'Dans ' + i + ' semaines', d: `du ${fmt(a, 's')} au ${fmt(b)}`, l: m });
  } return out;
}
// Titre de la page À faire selon les filtres ; occTxt : occupation du moyen d'une activité.
const todoTitle = f => 'À faire' + (getP(rep.doc, f.p) ? ' : ' + getP(rep.doc, f.p).name : '') + (f.w === '-' ? ', sans responsable' : f.w ? ', ' + f.w : ''), occTxt = t => t.moyen && t.dur ? (t.prov ? 'à confirmer' : 'oui') : '';
// Export Excel de la page À faire.
function exportTodo(S2, f) {
  const H = { fill: '#15181b', color: '#ffffff', bold: true, mid: 1 }, G = { bottom: '#e9ecef', mid: 1, wrap: 1 }, rows = [{ h: 25, cells: [{ v: todoTitle(f), s: { bold: true, sz: 16, mid: 1 } }] }, { h: 18, cells: [{ v: `${rep.doc.resource.name}. Exporté le ${fmt(E.today())}${sign() ? ' par ' + sign() : ''}${ui.sim ? ' (simulation)' : ''}`, s: { color: '#555d66', mid: 1 } }] }, { h: 24, cells: ['Quand', 'Activité', 'Projet', 'Macro-activité', 'Début', 'Fin', 'Occupe ' + rep.doc.resource.name, 'Fait', 'Remarque', 'Responsable'].map(v => ({ v, s: H })) }];
  for (const g of S2) { rows.push({ h: 20, cells: [{ v: g.t + (g.d ? ', ' + g.d : ''), s: { bold: true, fill: '#f1f3f5', mid: 1, color: g.id === 'late' ? '#d3202e' : '#15181b' } }, ...Array(9).fill({ s: { fill: '#f1f3f5' } })] }); for (const x of g.l) rows.push({ cells: [{ v: x.what, s: G }, { v: x.t.name || 'Sans nom', s: { ...G, bold: true } }, { v: projPath(x.p), s: G }, { v: x.path, s: G }, { v: x.s, s: { ...G, fmt: 'date', align: 'center' } }, { v: x.e, s: { ...G, fmt: 'date', align: 'center' } }, { v: occTxt(x.t), s: { ...G, align: 'center' } }, { v: x.t.done / 100, s: { ...G, fmt: 'pct', align: 'center' } }, { v: x.sub, s: G }, { v: x.t.who || '', s: G }] }); }
  try { download(`PlanWil ${todoTitle(f)}.xlsx`, Xlsx.build([{ name: 'À faire', cols: [30, 36, 28, 30, 12, 12, 16, 8, 24, 20], rows, freeze: [0, 3], paper: 'A4 landscape', titles: [3, 3] }], { title: todoTitle(f), author: sign() })); } catch (e) { console.error(e); toast('Le classeur Excel n’a pas pu être créé.'); }
}
// Impression de la page À faire.
function printTodo(S2, f) {
  const el = document.createElement('div'); el.className = 'ptodo';
  render(html`<h1>${todoTitle(f)}</h1><p>${rep.doc.resource.name}. Imprimé le ${fmt(E.today())}${sign() ? ' par ' + sign() : ''}${ui.sim ? ' (simulation)' : ''}</p><table><thead><tr>${['', 'Activité', 'Projet', 'Quand', 'Occupe ' + rep.doc.resource.name, 'Fait'].map(h => html`<th>${h}</th>`)}</tr></thead>${S2.map(g => html`<tbody><tr class="g"><td colspan="6">${g.t}${g.d ? ', ' + g.d : ''}</td></tr>${g.l.map(x => html`<tr><td><i/></td><td><b>${x.t.name || 'Sans nom'}</b>${(x.path || x.t.who) && html`<small>${[x.path, x.t.who && 'Responsable : ' + x.t.who].filter(Boolean).join('. ')}</small>`}</td><td>${projPath(x.p)}</td><td>${x.what}${x.sub && html`<small>${x.sub}</small>`}</td><td>${occTxt(x.t)}</td><td>${x.t.done} %</td></tr>`)}${!g.l.length && html`<tr><td/><td colspan="5">Rien de prévu.</td></tr>`}</tbody>`)}</table>`, el);
  printView({ paper: 'A4 landscape' }, [el], 'PlanWil ' + todoTitle(f));
}
// Page À faire : activités en cours et à venir, filtres, export, impression.
function Todo({ cal }) {
  const d = rep.doc, f = ui.tf || (ui.tf = TF0), set = (k, v) => { ui.tf = { ...ui.tf, [k]: v }; paint(); }, G = todoList(d, cal, f), late = G[0] && G[0].id === 'late' ? G[0].l.length : 0, [fin, setFin] = useState(null);
  const done = (id, v) => { const x = find(rep.doc, id); setFin(v >= 100 ? { id, was: x.t.done, name: x.t.name } : null); onTask(id, t => { t.done = v; }); };
  return html`<div class="top"><div class="title"><strong>À faire</strong><span class="meta">${late ? html`<b class="late">${late} en retard</b>` : 'Aucun retard'}</span></div>
      <div class="grp"><button disabled=${!rep.undoStack.length} title="Annuler (Ctrl+Z)" aria-label="Annuler" onClick=${() => hist('undo')}>↶</button><button disabled=${!rep.redoStack.length} title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onClick=${() => hist('redo')}>↷</button></div>
      <select class="btn" aria-label="Période" value=${f.n} onChange=${e => set('n', +e.target.value)}>${[[1, 'Cette semaine'], [2, '2 semaines'], [4, '4 semaines'], [8, '8 semaines']].map(([v, l]) => html`<option key=${v} value=${v} selected=${v === f.n}>${l}</option>`)}</select>
      <select class="btn" aria-label="Projet" value=${getP(d, f.p) ? f.p : ''} onChange=${e => set('p', e.target.value)}><option value="">Tous les projets</option>${d.projects.map(p => html`<option key=${p.id} value=${p.id}>${(p.parent ? '\u00a0\u00a0\u00a0' : '') + p.name}</option>`)}</select>
      ${(w => (w.length > 0 || f.w) && html`<select class="btn" aria-label="Responsable" value=${f.w} onChange=${e => set('w', e.target.value)}><option value="">Tous les responsables</option>${w.map(n => html`<option key=${n} value=${n}>${n}${n === me ? ' (vous)' : ''}</option>`)}<option value="-">Sans responsable</option></select>`)(whoList(d).filter(n => n !== me || d.projects.some(p => p.tasks.some(t => t.who === me))))}
      <label class="ckl"><input type="checkbox" checked=${f.m} onChange=${e => set('m', e.target.checked)}/>Occupe ${d.resource.name}</label>
      <button class="btn" onClick=${() => printTodo(G, f)}>Imprimer ou PDF</button><button class="btn" onClick=${() => exportTodo(G, f)}>Excel</button></div>
    <div class="jalw todo">${G.map(g => html`<section key=${g.id} class=${g.id}><h3>${g.t}${g.d && html`<small>${g.d}</small>`}</h3>${!g.l.length ? html`<p class="who">Rien de prévu.</p>` : html`<table class="jalt"><tbody>${g.l.map(x => html`<tr key=${x.t.id} data-todo=${x.t.id} class=${x.k}><td class="ck"><input type="checkbox" checked=${x.t.done >= 100} title="Marquer comme faite" aria-label=${(x.t.name || 'Sans nom') + ' est faite'} onChange=${e => done(x.t.id, e.target.checked ? 100 : 0)}/></td><td class="nmc"><button class="linkb nm" title="Ouvrir dans son projet" onClick=${() => goSel(x.t.id)}>${!x.t.dur && html`<${IcoMil} t=${x.t}/>`}${x.t.name || 'Sans nom'}</button>${(x.path || x.t.who) && html`<small>${[x.path, x.t.who && 'Responsable : ' + x.t.who].filter(Boolean).join('. ')}</small>`}</td><td class="pj"><span class="chip" style=${{ background: col(x.p) }}/>${projPath(x.p)}</td><td class="wh">${x.what}${x.sub && html`<small class=${x.k === 'late' ? 'late' : ''}>${x.sub}</small>`}</td><td class="oc">${x.t.moyen && x.t.dur > 0 && html`<span class=${'occ' + (x.t.prov ? ' pv' : '')}>${x.t.prov ? 'À confirmer' : d.resource.name}</span>`}</td><td class="dn">${x.t.dur > 0 && html`<${Field} type="number" min="0" max="100" value=${x.t.done} aria-label=${'Avancement de ' + x.t.name} set=${v => done(x.t.id, v)}/> %`}</td></tr>`)}</tbody></table>`}</section>`)}</div>
    ${fin && find(d, fin.id) && find(d, fin.id).t.done >= 100 && html`<div class="finb" role="status">« ${fin.name || 'Sans nom'} » est faite. <button class="linkb inl" onClick=${() => { onTask(fin.id, t => { t.done = fin.was; }); setFin(null); }}>Remettre dans la liste</button><button class="ico" aria-label="Fermer" onClick=${() => setFin(null)}>✕</button></div>`}`;
}

/* ---------- texte mis en forme ----------
   L'éditeur est une zone modifiable du navigateur ; seul son contenu relu par Rich.fromDom est enregistré. */
const runView = (r, flat) => { let x = r.t; if (r.u) x = html`<u>${x}</u>`; if (r.i) x = html`<i>${x}</i>`; if (r.b) x = html`<b>${x}</b>`; return r.r ? html`<span class="rr" style=${flat ? { color: Rich.RED } : {}}>${x}</span>` : x; };
/* flat : styles dans les balises, pour l'impression et la copie */
function richView(p, flat) {
  const runs = l => l.length ? l.map(r => runView(r, flat)) : html`<br/>`, li = i => html`<li style=${flat ? { margin: 0 } : {}}>${runs(i.runs)}${i.kids.map(list)}</li>`, st = flat ? { margin: 0, paddingLeft: '20px' } : {}, list = l => l.list === 'o' ? html`<ol style=${st}>${l.items.map(li)}</ol>` : html`<ul style=${st}>${l.items.map(li)}</ul>`;
  return html`<div class="richv">${Rich.tree(p).map(x => x.list ? list(x) : html`<div>${runs(x.runs)}</div>`)}</div>`;
}
// Texte mis en forme → morceaux de texte enrichi pour une cellule Excel.
const richCell = p => p && p.f ? Rich.blocks(p).flatMap((b, i) => [{ t: (i ? '\n' : '') + '   '.repeat(b.lv) + Rich.mark(b) }, ...b.runs]).filter(r => r.t) : null;
// Surlignage des fautes dans l'éditeur (API CSS Highlights, sans toucher au texte).
const faultHL = () => { try { if (!CSS.highlights) return null; let h = CSS.highlights.get('faute'); if (!h) CSS.highlights.set('faute', h = new Highlight()); return h; } catch (e) { return null; } };
/* Les noms du planning et les mots ajoutés ne sont pas signalés */
const knownWords = () => { const d = rep.doc; Ortho.learn([d.resource.name, me, 'PlanWil Gantt reporting weekend', ...(ui.prefs.mots || []), ...d.projects.flatMap(p => [p.name, ...p.tasks.map(t => t.name)]), ...d.resource.closures.map(c => c.label)].join(' ; ')); };
// Éditeur de commentaire : gras, italique, souligné, rouge, listes, correcteur local, collage nettoyé.
class RichField extends Component {
  constructor(p) { super(p); this.state = { on: '', bad: [], pop: null, left: Rich.MAX }; this.el = { current: null }; this.sel = () => this.look(); }
  componentDidMount() { this.put(); document.addEventListener('selectionchange', this.sel); if (this.spell()) Ortho.load().then(() => { if (this.el.current) this.check(); }); }
  componentDidUpdate() { if (!this.t && !Rich.same(this.val, this.props.value)) this.put(); }
  componentWillUnmount() { document.removeEventListener('selectionchange', this.sel); clearTimeout(this.ct); if (this.t) this.save(); const h = faultHL(); if (h) h.clear(); }
  spell() { return ui.prefs.ortho !== false && !!faultHL(); }
  put() { const v = this.props.value; this.val = Rich.make(v && v.t || '', v && v.f); this.el.current.replaceChildren(Rich.toDom(this.val)); this.empty(this.val); this.check(); }
  empty(v) { this.el.current.classList.toggle('vide', !v.t && !(v.f && v.f.l) && !this.el.current.querySelector('li')); }
  save() { clearTimeout(this.t); this.t = null; const v = Rich.fromDom(this.el.current); if (!Rich.same(v, this.val)) { this.val = v; this.props.set(v); } }
  input() { const v = Rich.fromDom(this.el.current), left = Rich.MAX - this.el.current.textContent.length; this.empty(v); if (left !== this.state.left) this.setState({ left }); clearTimeout(this.t); this.t = setTimeout(() => this.save(), 700); clearTimeout(this.ct); this.ct = setTimeout(() => this.check(), 350); this.look(); }
  node() { const s = getSelection(), n = s.rangeCount && s.anchorNode, e = this.el.current; return n && e && e.contains(n) ? (n.nodeType === 1 ? n : n.parentNode) : null; }
  look() { const n = this.node(); let on = ''; if (n) { try { on = [['b', 'bold'], ['i', 'italic'], ['u', 'underline']].filter(x => document.queryCommandState(x[1])).map(x => x[0]).join(''); } catch (e) { /* sans importance */ } const f = n.closest('font'); if (f && this.el.current.contains(f) && (f.getAttribute('color') || '').toLowerCase() === Rich.RED) on += 'r'; const l = n.closest('ul,ol'); if (l && this.el.current.contains(l)) on += l.tagName === 'UL' ? 'P' : 'N'; } if (on !== this.state.on) this.setState({ on }); }
  cmd(c, v) { const e = this.el.current; if (!this.node()) { e.focus(); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } document.execCommand('styleWithCSS', false, false); document.execCommand('defaultParagraphSeparator', false, 'div'); document.execCommand(c, false, v); this.input(); }
  red() { const e = this.el.current; if (!this.state.on.includes('r')) return this.cmd('foreColor', Rich.RED); const m = getComputedStyle(e).color.match(/\d+/g).slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join(''); this.cmd('foreColor', '#' + m); }
  inList() { return /[PN]/.test(this.state.on); }
  shift(k) { if (!this.inList()) return; let n = this.node(), d = 0; while (n && n !== this.el.current) { if (/^[UO]L$/.test(n.tagName)) d++; n = n.parentNode; } if (k > 0 ? d < 3 : d > 1) this.cmd(k > 0 ? 'indent' : 'outdent'); }
  wipe() { const k = this.state.on; this.cmd('removeFormat'); if (k.includes('P')) this.cmd('insertUnorderedList'); if (k.includes('N')) this.cmd('insertOrderedList'); }
  key(e) {
    if (e.key === 'Escape') { e.stopPropagation(); if (this.state.pop) return this.setState({ pop: null }); this.el.current.blur(); return; }
    if (e.key === 'Tab' && this.inList()) { e.preventDefault(); return this.shift(e.shiftKey ? -1 : 1); }
    if (e.key === ' ' && !e.ctrlKey && !this.inList()) { const s = getSelection(), n = s.anchorNode; const first = x => { for (; x !== this.el.current && !/^(DIV|P)$/.test(x.nodeName); x = x.parentNode) if (x.previousSibling) return false; return true; }; if (s.isCollapsed && n && n.nodeType === 3 && first(n)) { const m = /^([-*•]|1[.)])$/.exec(n.data.slice(0, s.anchorOffset)); if (m) { e.preventDefault(); for (let i = 0; i < m[1].length; i++) document.execCommand('delete'); this.cmd(m[1][0] === '1' ? 'insertOrderedList' : 'insertUnorderedList'); } } }
  }
  paste(e) {
    e.preventDefault(); const c = e.clipboardData, h = c.getData('text/html').slice(0, 2e6), t = c.getData('text/plain'); let p = h ? Rich.fromDom(new DOMParser().parseFromString(TT.createHTML(h), 'text/html').body, true) : Rich.fromText(t); if (!p.t) p = Rich.fromText(t); if (!p.t) return;
    if (!p.t.includes('\n') && !p.f) document.execCommand('insertText', false, p.t); else { const d = document.createElement('div'); d.append(Rich.toDom(p)); if (!p.t.includes('\n') && !p.f.l) d.replaceChildren(...d.firstChild.childNodes); document.execCommand('insertHTML', false, TT.createHTML(d.innerHTML)); } this.input();
  }
  /* Orthographe : les mots inconnus sont soulignés sans toucher au texte */
  check() {
    const h = faultHL(), e = this.el.current; if (!h || !e) return; h.clear(); if (!this.spell() || !Ortho.ready()) { if (this.state.bad.length) this.setState({ bad: [] }); return; } knownWords(); const s = getSelection(), here = document.activeElement === e && s.isCollapsed ? s.anchorNode : null, bad = [], w = document.createTreeWalker(e, 5); let group = [], box = null;
    const flush = () => { const line = group.map(n => n.data).join(''); for (const m of Ortho.scan(line)) { const at = k => { let a = 0; for (const n of group) { if (k <= a + n.length) return [n, k - a]; a += n.length; } }, a = at(m.s + 0), b = at(m.e), r = document.createRange(); r.setStart(...a); r.setEnd(...b); if (here === b[0] && s.anchorOffset === b[1]) continue; h.add(r); bad.push({ r, w: m.w }); } group = []; };
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 1) { if (n.tagName === 'BR') flush(); continue; } const b = n.parentNode.closest('div,li,p'); if (b !== box) { flush(); box = b; } group.push(n); } flush(); this.setState({ bad });
  }
  popup(x) { const b = x.r.getBoundingClientRect(), o = this.el.current.parentNode.getBoundingClientRect(); this.setState({ pop: { ...x, x: Math.max(0, Math.min(b.left - o.left, o.width - 230)), y: b.bottom - o.top + 4, l: Ortho.suggest(x.w) } }); }
  click(e) { const c = document.caretRangeFromPoint && document.caretRangeFromPoint(e.clientX, e.clientY), x = c && this.state.bad.find(q => q.r.comparePoint(c.startContainer, c.startOffset) === 0); if (x) { if (e.type === 'contextmenu') e.preventDefault(); this.popup(x); } else if (this.state.pop) this.setState({ pop: null }); }
  next() { const l = this.state.bad; if (!l.length) return; const i = this.state.pop ? l.findIndex(q => q.r === this.state.pop.r) + 1 : 0, x = l[i % l.length]; const n = x.r.startContainer.parentNode; if (n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); this.popup(x); }
  fix(v) { const s = getSelection(), { r } = this.state.pop; this.el.current.focus(); s.removeAllRanges(); s.addRange(r); document.execCommand('insertText', false, v); this.setState({ pop: null }); this.input(); this.check(); }
  know(keep) { const w = this.state.pop.w; if (keep) setPref('mots', [...new Set([...(ui.prefs.mots || []), w])].slice(-1000)); Ortho.learn(w); this.setState({ pop: null }); this.check(); }
  render({ placeholder }, { on, bad, pop, left }) {
    const B = (k, t, l, f) => html`<button type="button" class=${k && on.includes(k) ? 'on' : ''} aria-pressed=${k ? on.includes(k) : null} title=${t} aria-label=${t} onMouseDown=${e => e.preventDefault()} onClick=${f}>${l}</button>`, sp = this.spell(), ico = (...d) => html`<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${d.map(x => html`<path d=${x}/>`)}</svg>`;
    return html`<div class="rich"><div class="rtb" role="toolbar" aria-label="Mise en forme"><span>${B('b', 'Gras (Ctrl + B)', html`<b>G</b>`, () => this.cmd('bold'))}${B('i', 'Italique (Ctrl + I)', html`<i>I</i>`, () => this.cmd('italic'))}${B('u', 'Souligné (Ctrl + U)', html`<u>S</u>`, () => this.cmd('underline'))}${B('r', 'Rouge, pour un point d’attention', html`<b class="rr">A</b>`, () => this.red())}</span><span>${B('P', 'Liste à puces : ou tapez « - » puis Espace', ico('M6 4h8M6 8h8M6 12h8', 'M2.500 4h.01M2.500 8h.01M2.500 12h.01'), () => this.cmd('insertUnorderedList'))}${B('N', 'Liste numérotée : ou tapez « 1. » puis Espace', ico('M7 4h7M7 8h7M7 12h7', 'M2 3l1-.7V6M2 10c.3-1 2-.8 1.800.200C3.700 11 2 12 2 13h2'), () => this.cmd('insertOrderedList'))}${B('', 'Diminuer le retrait (Maj + Tab)', ico('M2 3h12M8 8h6M2 13h12', 'M5 6L2.500 8L5 10'), () => this.shift(-1))}${B('', 'Augmenter le retrait (Tab)', ico('M2 3h12M8 8h6M2 13h12', 'M2.500 6L5 8l-2.500 2'), () => this.shift(1))}</span><span>${B('', 'Effacer la mise en forme', ico('M3 3h8M7 3L5.500 13', 'M10 9l4 4M14 9l-4 4'), () => this.wipe())}</span>
      ${faultHL() && html`<label class="ckl" title="Dictionnaire intégré : aucun texte n’est envoyé"><input type="checkbox" checked=${sp} onChange=${e => { setPref('ortho', e.target.checked); Ortho.load().then(() => this.check()); }}/>Orthographe</label>`}</div>
      <div class="red" ref=${this.el} contenteditable="true" spellcheck="false" autocorrect="off" autocapitalize="off" writingsuggestions="false" role="textbox" aria-multiline="true" aria-label="Commentaire d’avancement" data-ph=${placeholder} onInput=${() => this.input()} onBlur=${() => { if (this.t) this.save(); this.check(); }} onKeyDown=${e => this.key(e)} onPaste=${e => this.paste(e)} onDrop=${e => e.preventDefault()} onClick=${e => this.click(e)} onContextMenu=${e => this.click(e)}/>
      ${pop && html`<div class="rpop menu" style=${{ left: pop.x + 'px', top: pop.y + 'px' }} role="dialog" aria-label=${'Orthographe de ' + pop.w} onMouseDown=${e => e.preventDefault()}><div class="mh">« ${pop.w} »</div>${pop.l.length ? pop.l.map(v => html`<button type="button" key=${v} class="sg" onClick=${() => this.fix(v)}>${v}</button>`) : html`<p class="who">Aucune proposition</p>`}<hr/><button type="button" onClick=${() => this.know(true)}>Ajouter au dictionnaire</button><button type="button" onClick=${() => this.know(false)}>Ignorer</button></div>`}
      ${(sp && bad.length > 0 || left < 300) && html`<div class="rinfo">${sp && bad.length > 0 && html`<button type="button" class="linkb inl" onMouseDown=${e => e.preventDefault()} onClick=${() => this.next()}>${bad.length > 1 ? `${bad.length} mots à vérifier` : '1 mot à vérifier'}</button>`}<span class="grow"/>${left < 300 && html`<span class=${left < 0 ? 'err' : ''}>${left < 0 ? `${-left} caractères de trop : la fin ne sera pas enregistrée` : `${left} caractères restants`}</span>`}</div>`}</div>`;
  }
}

/* ---------- revue et reporting ----------
   On passe en revue, projet par projet, les jalons puis les activités de premier niveau : dates, avancement, commentaire. Le reporting reprend le tout. */
const canPoint = t => !t.parent || !t.dur || !!t.pt, isoNow = () => E.toISO(E.today());
// Enregistre le point d'avancement d'une activité.
const putPoint = (id, v) => onTask(id, t => { if (Rich.same(t.pt, v)) return false; E.setPoint(t, v, isoNow()); }, 'r' + id);
// Marque l'activité comme vue aujourd'hui, sans changer son commentaire.
const seeNow = id => { const x = find(rep.doc, id); if (x && !(x.t.pt && x.t.pt.d === isoNow())) onTask(id, t => { E.setPoint(t, t.pt || '', isoNow()); }, 'r' + id); };
// État d'une activité : terminée, en retard, en cours, à venir.
const actState = (cal, t, s, e) => { const T = E.today(); return t.done >= 100 ? ['ok', 'Terminée'] : e < T ? ['late', `En retard de ${wd(Math.max(1, cal.count(e + 1, T) - (cal.isWork(T) ? 1 : 0)))}`] : t.done > 0 ? ['now', 'En cours'] : s > T ? ['next', 'À venir'] : s < T ? ['late', 'Pas commencée'] : ['now', 'Commence aujourd’hui']; };
// Revue : activités et jalons par projet, ceux déjà vus à part.
function revGroups(d, cal, open) {
  const fam = revPick(), T = isoNow(), mils = milList(d, cal), keep = x => !open || x.t.done < 100 || x.seen;
  return d.projects.filter(p => !fam || fam.has(p.id)).map(p => { const ix = ixOf(p), row = (t, mil, st, s, e, path) => ({ p, t, mil, st, s, e, path, mac: ix.ch.has(t.id), seen: !!(t.pt && t.pt.d === T) });
    return { p, m: mils.filter(x => x.p === p).map(x => row(x.t, true, x.st, x.d, x.d, x.path)).filter(keep), a: p.tasks.filter(t => !t.parent && (t.dur || ix.ch.has(t.id))).map(t => { const s = E.S(t), e = E.E(cal, t); return row(t, false, actState(cal, t, s, e), s, e, ''); }).filter(keep) }; }).filter(g => g.m.length || g.a.length);
}
/* Projets choisis pour la revue et le reporting (ui.rv.ps) : null pour tous, sinon une liste d'identifiants */
const revPick = () => { const l = ui.rv && ui.rv.ps; return l ? new Set(l.filter(id => getP(rep.doc, id))) : null; };
// Choisit les projets de la revue (null : tous).
const setRev = ps => { const d = rep.doc; ui.fixS = null; ui.rv = { ...ui.rv, ps: ps && d.projects.every(p => ps.includes(p.id)) ? null : ps, id: null }; paint(); };
// Coche ou décoche un projet de la revue.
function toggleRev(p) { const d = rep.doc, s = revPick() || new Set(d.projects.map(q => q.id)), on = s.has(p.id); E.fam(d, p).forEach(q => on ? s.delete(q.id) : s.add(q.id)); setRev([...s]); }
/* Un bloc par projet, avec ceux de ses sous-projets qui sont choisis : son planning, puis sa synthèse */
function revBlocks(G) {
  const d = rep.doc, pk = revPick(), out = []; for (const g of G) { const up = g.p.parent && (!pk || pk.has(g.p.parent)) && getP(d, g.p.parent), p = up || g.p, z = out.find(b => b.p === p); if (z) z.G.push(g); else out.push({ p, G: [g] }); }
  for (const b of out) { const fam = E.fam(d, b.p), l = fam.filter(q => !pk || pk.has(q.id)).map(q => q.id); b.view = l.length === fam.length ? { view: b.p.id } : { view: 'some', pick: l }; } return out;
}
// Titre de la revue selon les projets choisis.
const revTitle = () => { const d = rep.doc, pk = revPick(); if (!pk) return 'Tous les projets'; const t = d.projects.filter(p => pk.has(p.id) && !(p.parent && pk.has(p.parent))); return !t.length ? 'Aucun projet' : t.length > 3 ? pl(pk.size, 'projet') : listFr(t.map(p => p.name), 3); }, revName = () => `PlanWil Reporting ${revTitle()} ${isoNow()}`;
// Textes du reporting : avancement, dates.
const doneTxt = x => x.mil ? (x.t.done >= 100 ? 'Atteint' : x.t.prob != null ? `Probabilité ${x.t.prob} %` : '') : x.t.done + ' %', dateTxt = x => x.mil || x.s === x.e ? fmt(x.e) : `${fmt(x.s, E.parts(x.s).y === E.parts(x.e).y ? 's' : '')} au ${fmt(x.e)}`;
/* Réglages du reporting, propres à chaque utilisateur (ui.prefs.rep) */
const repO = () => ({ pfrom: '', pto: '', ptoday: false, plegend: true, plinks: expPrefs().links, pmil: true, pcrit: expPrefs().crit, pband: false, logo: true, mil: true, act: true, rows: '', due: '', order: '', dates: true, done: true, who: false, etat: true, com: true, cdate: true, prev: false, size: 'n', paper: 'A4 landscape', date: true, user: expPrefs().user, title: '', ...(ui.prefs.rep || {}) }), setRep = (k, v) => setPref('rep', { ...(ui.prefs.rep || {}), [k]: v });
// Tailles de police du reporting (petit, normal, grand) ; papier ; l'activité a-t-elle un commentaire ?
const REPPX = { p: 11, n: 13, g: 15 }, REPPT = { p: 9, n: 11, g: 13 }, repPaper = () => PAPERS[repO().paper] || PAPERS['A4 landscape'], hasCom = x => !!(x.t.pt && x.t.pt.t);
// Filtre les lignes du reporting selon ses réglages (échéance, commentées, en retard, vues).
function repFilter(G) {
  const o = repO(), lim = +o.due ? E.today() + +o.due : Infinity, ok = x => x.e <= lim && (o.rows === 'com' ? hasCom(x) : o.rows === 'late' ? x.st[0] === 'late' : o.rows === 'vu' ? x.seen : true), f = (on, l) => { const r = on ? l.filter(ok) : []; return o.order ? r.sort((a, b) => a.e - b.e) : r; };
  return G.map(g => ({ p: g.p, m: f(o.mil, g.m), a: f(o.act, g.a) })).filter(g => g.m.length || g.a.length);
}
/* Les parties d'un projet : jalons puis activités, ou tout mêlé par date */
const repParts = g => (repO().order === 'mix' ? [['', [...g.m, ...g.a].sort((a, b) => a.e - b.e)]] : [['Jalons', g.m], ['Activités', g.a]]).filter(x => x[1].length);
// Nom d'une ligne du reporting, avec le symbole du jalon.
const repName = x => (x.mil ? milChar(x.t) + ' ' : '') + (x.t.name || 'Sans nom');
// Titre et sous-titre du reporting.
const repHead = title => { const o = repO(), t = o.title.trim(); return t ? t + (title ? ' : ' + title : '') : 'Reporting : ' + (title || revTitle()); }, repSub = () => { const o = repO(), by = o.user ? me : ''; return `${rep.doc.resource.name}.${o.date ? ` Situation au ${fmt(E.today())}${by ? ', par ' + by : ''}` : by ? ' Par ' + by : ''}${ui.sim ? ' (simulation)' : ''}`; };
/* Coupe un texte dans une largeur : [début, fin] de chaque ligne */
const foldTxt = (s, w, b) => { const out = [], m = t => meas(t) * (b ? 1.1 : 1); let a = 0, z = 0; const re = /\S+/g; for (let x; (x = re.exec(s));) { const e = x.index + x[0].length; if (z > a && m(s.slice(a, e)) > w) { out.push([a, z]); a = x.index; } while (m(s.slice(a, e)) > w && e - a > 1) { let n = e - 1; while (n > a + 1 && m(s.slice(a, n)) > w) n--; out.push([a, n]); a = n; } z = e; } out.push([a, s.length]); return out; };
/* Colonnes choisies et leur largeur utile (texte en 12 px) : nom et dates sur une ligne, avancement et état sur deux au plus ; le commentaire prend tout le reste (w : null) */
function repCols(L, tot = repPaper()[1] * 3.78 * 12 / (REPPX[repO().size] || 13)) {
  const o = repO(), two = (s, b) => { const q = s.split(' '), m = t => meas(t) * (b ? 1.1 : 1); let w = m(s); for (let i = 1; i < q.length; i++) w = Math.min(w, Math.max(m(q.slice(0, i).join(' ')), m(q.slice(i).join(' ')))); return w; }, big = l => l.reduce((a, b) => Math.max(a, b), 0);
  const c = [{ k: 'nom', h: 'Élément', w: big(L.map(x => Math.max(meas(repName(x)) * 1.1, x.path ? Math.min(200, meas(x.path)) : 0))), of: repName }];
  if (o.dates) c.push({ k: 'dates', h: 'Dates', w: big(L.map(x => meas(dateTxt(x)))), of: dateTxt }); if (o.done) c.push({ k: 'done', h: 'Avancement', w: big(L.map(x => two(doneTxt(x)))), of: doneTxt }); if (o.who && L.some(x => x.t.who)) c.push({ k: 'who', h: 'Responsable', w: Math.min(150, big(L.map(x => meas(x.t.who || '')))), of: x => x.t.who || '' }); if (o.etat) c.push({ k: 'etat', h: 'État', w: Math.min(120, big(L.map(x => two(x.st[1], true)))), of: x => x.st[1] });
  for (const x of c) x.w = Math.max(x.w, meas(x.h) * 1.1) * 1.06;   // en-tête en gras // un nom ne passe à la ligne que s'il est très long ; page étroite ou grand texte : l'état se resserre d'abord, puis le nom, pour laisser un quart de la page au commentaire
  if (o.com) {
    const x = c[0], e = c.find(y => y.k === 'etat'), left = (y, part) => tot * part - c.reduce((a, b) => a + 16 + (b === y ? 0 : b.w), 0);
    x.w = Math.min(x.w, Math.max(240, left(x, .62)));
    if (e) e.w = Math.min(e.w, Math.max(1.12 * big(L.flatMap(y => e.of(y).split(' ').map(meas))), left(e, .75)));
    x.w = Math.min(x.w, Math.max(105, left(x, .75))); const j = c.find(y => y.k === 'dates'); if (j && left(j, .76) < j.w) j.w = Math.max(meas(j.h), big(L.map(y => two(dateTxt(y))))) * 1.06; // en dernier recours, les dates
  }
  if (o.com) c.push({ k: 'com', h: 'Commentaire', w: null }); else c[0].w = null; return c;
}
/* Le document : écran, impression et copie. Styles dans les balises, pour les garder en le collant dans un message */
function RepDoc({ G, title, cs }) {
  const o = repO(), px = REPPX[o.size] || 13, n = cs.length, wOf = c => c.w == null ? null : Math.ceil(c.w * px / 12) + 17, C = { late: '#c01f2b', ok: '#555d66' }, td = { padding: '5px 8px', borderBottom: '1px solid #d5dade', verticalAlign: 'top', textAlign: 'left' }, soft = { color: '#555d66', fontSize: px - 1 + 'px' }, d = rep.doc, une = { whiteSpace: 'nowrap' }, tient = x => cs[0].w == null || meas(repName(x)) * 1.1 <= cs[0].w;
  const cell = { nom: x => html`<td style=${{ ...td, fontWeight: 600, overflowWrap: 'anywhere' }}><span style=${tient(x) ? une : {}}>${x.mil ? html`<span style=${{ color: SKINS.clair.mil }}>${milChar(x.t)} </span>` : ''}${x.t.name || 'Sans nom'}</span>${x.path && html`<br/><span style=${{ ...soft, fontWeight: 400 }}>${x.path}</span>`}</td>`, dates: x => html`<td style=${{ ...td, ...(meas(dateTxt(x)) <= cs.find(c => c.k === 'dates').w ? une : {}) }}>${dateTxt(x)}</td>`, done: x => html`<td style=${td}>${doneTxt(x)}</td>`, who: x => html`<td style=${td}>${x.t.who || ''}</td>`, etat: x => html`<td style=${{ ...td, ...(C[x.st[0]] ? { color: C[x.st[0]] } : {}), ...(x.st[0] === 'late' ? { fontWeight: 600 } : {}) }}>${x.st[1]}</td>`,
    com: x => { const q = x.t.pt; return html`<td style=${{ ...td, overflowWrap: 'anywhere' }}>${hasCom(x) ? html`${richView(q, true)}${o.cdate && !x.seen && html`<span style=${soft}>Commentaire du ${fmt(E.fromISO(q.d))}</span>`}` : ''}${o.prev && q && q.p && q.p.t ? html`<div style=${{ ...soft, marginTop: '4px' }}>Précédent, le ${fmt(E.fromISO(q.p.d))} :${richView(q.p, true)}</div>` : ''}</td>`; } };
  return html`<div style=${{ fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: px + 'px', lineHeight: 1.4, color: '#15181b', background: '#ffffff' }}><p style=${{ fontSize: '20px', fontWeight: 600, margin: '0 0 2px' }}>${repHead(title)}</p><p style=${{ ...soft, margin: '0 0 10px' }}>${repSub()}</p>
    <table cellspacing="0" style=${{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}><colgroup>${cs.map(c => html`<col width=${wOf(c)} style=${c.w == null ? {} : { width: wOf(c) + 'px' }}/>`)}</colgroup><thead><tr>${cs.map(c => html`<th width=${wOf(c)} style=${{ ...td, ...soft, fontWeight: 400, borderBottom: '2px solid #15181b' }}>${c.h}</th>`)}</tr></thead>
    ${G.map(g => html`<tbody key=${g.p.id}><tr style=${{ breakAfter: 'avoid' }}><td colspan=${n} style=${{ ...td, background: '#e9ecef', fontWeight: 600, fontSize: px + 1 + 'px', borderLeft: `5px solid ${col(g.p)}`, printColorAdjust: 'exact' }}>${projPath(g.p)} <span style=${{ ...soft, fontWeight: 400 }}>fait à ${famDone(d, g.p)} %</span></td></tr>${repParts(g).map(([k, l]) => html`${k && html`<tr style=${{ breakAfter: 'avoid' }}><td colspan=${n} style=${{ ...td, ...soft, paddingTop: '8px' }}>${k}</td></tr>`}${l.map(x => html`<tr key=${x.t.id} style=${{ breakInside: 'avoid' }}>${cs.map(c => cell[c.k](x))}</tr>`)}`)}</tbody>`)}</table></div>`;
}
// Reporting → élément HTML pour l'impression, le PDF ou la copie.
const repEl = (G, title, cs = repCols(revRows(G))) => { const el = document.createElement('div'); el.className = 'prep'; render(html`<${RepDoc} G=${G} title=${title} cs=${cs}/>`, el); return el; };
// Toutes les lignes d'une revue, ou du reporting.
const revRows = G => G.flatMap(g => [...g.m, ...g.a]), repRows = G => G.flatMap(g => repParts(g).flatMap(x => x[1]));
// Copie le reporting dans le presse-papiers (tableau collable dans Word ou Outlook).
function copyRep(G, title, cs) {
  const el = repEl(G, title, cs), o = repO(), txt = repRows(G).map(x => [projPath(x.p), x.t.name || 'Sans nom', ...(o.dates ? [dateTxt(x)] : []), ...(o.done ? [doneTxt(x)] : []), ...(o.who ? [x.t.who || ''] : []), ...(o.etat ? [x.st[1]] : []), ...(o.com ? [x.t.pt ? Rich.plain(x.t.pt).replace(/\s+/g, ' ') : ''] : [])].join('\t')).join('\r\n'); let ok = false;
  const f = e => { e.preventDefault(); e.clipboardData.setData('text/html', el.firstChild.outerHTML); e.clipboardData.setData('text/plain', txt); ok = true; }; document.addEventListener('copy', f); try { document.execCommand('copy'); } finally { document.removeEventListener('copy', f); }
  toast(ok ? 'Reporting copié : collez-le dans un message ou un document.' : 'La copie a été refusée par le navigateur.');
}
// Export Excel du reporting.
function repXLSX(G) {
  const H = { fill: '#15181b', color: '#ffffff', bold: true, mid: 1 }, S0 = { bottom: '#e9ecef', wrap: 1 }, C = { ...S0, align: 'center' }, D1 = { ...C, fmt: 'date' }, o = repO(), R = repRows(G), q = x => x.t.pt || {}, wide = (l, a, b) => Math.min(b, Math.max(a, ...l.map(s => Math.ceil(meas(s) / 6) + 2)));
  // [colonne, largeur, cellule] : largeurs calées sur le contenu, la plus grande pour le commentaire
  const K = [['Projet', wide(R.map(x => projPath(x.p)), 11, 26), x => ({ v: projPath(x.p), s: S0 })], ['Nature', 16, x => ({ v: x.mil ? 'Jalon ' + (E.milKind(x.t) === 'in' ? 'd’entrée' : 'de sortie') : 'Activité', s: S0 })], ['Élément', wide(R.map(x => x.t.name || ''), 14, 60), x => ({ v: x.t.name || 'Sans nom', s: { ...S0, bold: true } })],
    ...(o.dates ? [['Début', 12, x => ({ v: x.s, s: D1 })], ['Fin', 12, x => ({ v: x.e, s: D1 })]] : []), ...(o.done ? [['Avancement', 14, x => ({ v: x.t.done / 100, s: { ...C, fmt: 'pct' } })], ...(R.some(x => x.mil && x.t.prob != null) ? [['Probabilité', 13, x => ({ v: x.mil && x.t.prob != null ? x.t.prob / 100 : null, s: { ...C, fmt: 'pct' } })]] : [])] : []), ...(o.who ? [['Responsable', wide(R.map(x => x.t.who || ''), 12, 24), x => ({ v: x.t.who || '', s: S0 })]] : []), ...(o.etat ? [['État', wide(R.map(x => x.st[1]), 11, 20), x => ({ v: x.st[1], s: { ...S0, ...(x.st[0] === 'late' ? { color: '#d3202e', bold: true } : {}) } })]] : []),
    ...(o.com ? [['Commentaire', 80, x => ({ v: Rich.plain(q(x)), rich: richCell(q(x)), s: S0 })], ['Commentaire du', 18, x => ({ v: q(x).t ? E.fromISO(q(x).d) : null, s: D1 })], ...(R.some(x => q(x).p) ? [['Commentaire précédent', 40, x => ({ v: q(x).p ? `${fmt(E.fromISO(q(x).p.d))} : ${Rich.plain(q(x).p)}` : '', s: { ...S0, color: '#555d66' } })]] : [])] : [])];
  const rows = [{ h: 25, cells: [{ v: repHead(), s: { bold: true, sz: 16, mid: 1 } }] }, { h: 18, cells: [{ v: repSub(), s: { color: '#555d66', mid: 1 } }] }, { h: 24, cells: K.map(k => ({ v: k[0], s: H })) }, ...R.map(x => ({ cells: K.map(k => k[2](x)) }))];
  try { download(revName() + '.xlsx', Xlsx.build([{ name: 'Reporting', cols: K.map(k => k[1]), rows, freeze: [0, 3], filter: `A3:${String.fromCharCode(64 + K.length)}${rows.length}`, paper: o.paper, titles: [3, 3] }, ...(revPlan() ? [{ ...planSheet({ ...planOpts(revView()), title: 'Planning : ' + revTitle() }).sheet, name: 'Planning' }] : [])], { title: 'Reporting', author: o.user ? me : '' })); } catch (e) { console.error(e); toast('Le classeur Excel n’a pas pu être créé.'); }
}
/* Le planning joint au reporting : mêmes projets, au niveau de détail choisi (ui.prefs.revPlan ; vide : sans planning) */
const PLANS = () => [['', 'Sans planning'], ...DETAILS.filter(([k]) => k !== 'ecran' && k !== 'projets' && detOk(k, [rep.doc])).map(([k, l]) => [k, k === 'macros' ? 'Activités de niveau 1' : l])], revPlan = () => { const v = ui.prefs.revPlan ?? 'macros'; return PLANS().some(x => x[0] === v) ? v : 'macros'; };
// Réglages du planning joint au reporting.
const planOpts = v => { const R = repO(); return { ...EXP0, name: '', ...v, detail: revPlan(), scale: 'page', title: '', from: R.ptoday ? '' : R.pfrom, to: R.pto, today: R.ptoday, legend: R.plegend, links: R.plinks, mil: R.pmil, crit: R.pcrit, band: R.pband, split: false, date: false, user: false, logo: false, foot: '' }; }, revView = () => { const pk = revPick(); return pk ? { view: 'some', pick: [...pk] } : { view: 'all' }; };
// Pages du planning joint, au format du papier.
const planEls = b => slidesOf(planOpts(b.view), { area: { w: repPaper()[1], h: repPaper()[2] - 20 }, foot: true }).map((q, i, l) => { const d = document.createElement('div'), h = document.createElement('p'); d.className = 'prep pplan'; q.el.style.maxHeight = repPaper()[2] - 16 + 'mm'; h.textContent = `${projPath(b.p)} : planning${l.length > 1 ? ` (${i + 1}/${l.length})` : ''}`; d.append(h, q.el); return d; });
// Largeur du reporting à l'écran, d'après le papier.
const repW = () => ({ maxWidth: Math.round(Math.min(1120, repPaper()[1] * 3.78 + 54)) + 'px' });
// Planning joint au reporting, dessiné après l'affichage.
function PlanArt({ b }) { const ref = useRef(); useEffect(() => { const t = setTimeout(() => { if (ref.current) ref.current.replaceChildren(...planEls(b)); }, 30); return () => clearTimeout(t); }, [JSON.stringify(b.view), revPlan(), JSON.stringify(repO()), rep.doc]); return html`<div class="sheet plans" style=${repW()} ref=${ref} role="img" aria-label=${'Planning de ' + b.p.name}/>`; }
// Copie le planning dans le presse-papiers, en image.
async function copyPlan(v) {
  try { const { el, W, H } = exportSVG(planOpts(v)), k = Math.min(2, 16000 / W, 16000 / H), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el)); const png = im.decode().then(() => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise((ok, ko) => c.toBlob(b => b ? ok(b) : ko(new Error('image')), 'image/png')); }); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); toast('Planning copié : collez-le dans votre message ou votre document.'); } catch (e) { console.warn(e); toast('L’image n’a pas pu être copiée. Utilisez « Imprimer ou PDF », ou PowerPoint.'); }
}
/* Diapositives : pour chaque projet, son planning puis sa synthèse, sur plusieurs diapositives si le tableau est trop haut */
function repSlides(G, g) {
  const o = repO(), W = g.area.w, SZ = REPPT[o.size] || 11, cs = repCols(revRows(G), W / 9525 * 12 / (SZ * 4 / 3)), cols = cs.map(c => c.w == null ? 0 : Math.ceil(c.w * (SZ * 4 / 3) / 12 * 9525 * 1.02) + 2 * Pptx.CELL.x), sum = () => cols.reduce((a, b) => a + b, 0); if (sum() > W * .75) { const k = W * .75 / sum(); cols.forEach((v, i) => { cols[i] = Math.floor(v * k); }); } cols[cs.findIndex(c => c.w == null)] = W - sum(); const ic = cs.findIndex(c => c.k === 'com'), LH = SZ * 1.36 * 12700, pad = 2 * Pptx.CELL.y, per = w => (w - 2 * Pptx.CELL.x) / 9525 * 12 / (SZ * 4 / 3) / 1.06;
  const lines = (s, w, b) => String(s).split('\n').flatMap(q => foldTxt(q, w, b));
  const head = { h: Math.round(LH + pad), cells: cs.map(c => ({ t: c.h, sz: SZ, b: 1, c: '#ffffff', fill: '#15181b' })) }, el = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg'), out = [];
  for (const b of revBlocks(G)) for (const q of b.G) {
    if (revPlan() && q === b.G[0]) slidesOf(planOpts(b.view), g).forEach((y, i, l) => out.push({ ...y, title: `${projPath(b.p)} : planning${ui.sim ? ' (simulation)' : ''}${l.length > 1 ? ` (${i + 1}/${l.length})` : ''}` }));
    const pages = []; let rows = [], h = head.h; const flush = () => { if (rows.length) pages.push(rows); rows = []; h = head.h; };
    const sub = t => ({ h: Math.round(LH + pad), sub: 1, cells: [{ t, sz: SZ, b: 1, span: cs.length, fill: '#e9ecef' }] });
    for (const [n, l] of repParts(q)) l.forEach((x, i) => {
      const c = cs.filter(y => y.k !== 'com').map(y => y.of(x) + (y.k === 'nom' && x.path ? '\n' + x.path : '')), late = x.st[0] === 'late', pt = x.t.pt, B = ic >= 0 && hasCom(x) ? Rich.blocks(pt) : []; if (B.length && o.cdate && !x.seen) B.push({ k: '', lv: 0, runs: [{ t: `Commentaire du ${fmt(E.fromISO(x.t.pt.d))}`, soft: 1 }] }); if (ic >= 0 && o.prev && pt && pt.p && pt.p.t) B.push({ k: '', lv: 0, runs: [{ t: `Précédent, le ${fmt(E.fromISO(pt.p.d))} :`, soft: 1 }] }, ...Rich.blocks(pt.p).map(y => ({ ...y, runs: y.runs.map(r => ({ ...r, soft: 1 })) }))); if (!B.length) B.push({ k: '', lv: 0, runs: [] });
      const L = B.flatMap(q => foldTxt(q.runs.map(r => r.t).join(''), per(cols[Math.max(0, ic)] - (q.k ? (q.lv + 1) * Pptx.LIST : 0)), q.runs.some(r => r.b)).map(([a, z]) => ({ q, a, z }))), n0 = Math.max(...c.map((s, k) => lines(s, per(cols[k]), k === 0 || cs[k].k === 'etat').length));
      for (let k = 0, lead = i === 0 && n ? sub(n) : null; k < L.length;) {      // un long commentaire remplit la diapositive, puis continue sur la suivante
        const left = Math.floor((g.area.h - h - pad - (lead ? lead.h : 0)) / LH), min = k ? 1 : n0, rest = L.length - k; let m = rest; if (Math.max(rest, min) > left) { if (rest > left && left >= Math.max(min, 6)) m = left; else if (rows.length) { flush(); continue; } else m = Math.min(rest, Math.max(1, left)); }
        const paras = []; for (const y of L.slice(k, k + m)) { const z = paras[paras.length - 1]; if (z && z.q === y.q) z.z = y.z; else paras.push({ ...y }); } if (lead) { rows.push(lead); h += lead.h; lead = null; }
        const r = { h: Math.round(Math.max(m, min) * LH + pad), cells: [...c.map((s, j) => ({ t: k ? (j ? '' : '(suite)') : s, sz: SZ, b: (j === 0 && !k) || (cs[j].k === 'etat' && late), c: cs[j].k === 'etat' && late ? '#c01f2b' : j === 0 && k ? '#555d66' : null })), ...(ic < 0 ? [] : [{ sz: SZ, paras: paras.map(y => ({ ...y.q, cont: y.a > 0, runs: Rich.cut(y.q.runs, y.a, y.z) })) }])] }; rows.push(r); h += r.h; k += m;
      }
    }); flush();
    pages.forEach((r, i) => out.push({ el: el(), W: 100, H: 100, title: `${projPath(q.p)} : situation${o.date ? ' au ' + fmt(E.today()) : ''}${ui.sim ? ' (simulation)' : ''}${pages.length > 1 ? ` (${i + 1}/${pages.length})` : ''}`, table: { cols, rows: [head, ...r] } }));
  } return out;
}
// Réglages du reporting (« Personnaliser »).
function RepSet() {
  const o = repO(), ck = (k, l, help) => html`<${Check} on=${o[k]} help=${help} set=${v => setRep(k, v)}>${l}<//>`, pk = (k, label, list) => html`<${Pick} label=${label} v=${o[k]} set=${v => setRep(k, v)} list=${list}/>`;
  return html`<div class="repset" role="group" aria-label="Réglages du reporting"><section><h3>Lignes</h3>${ck('mil', 'Jalons')}${ck('act', 'Activités')}${pk('rows', 'Garder', [['', 'Toutes les lignes'], ['com', 'Avec un commentaire'], ['late', 'En retard'], ['vu', 'Vues aujourd’hui']])}${pk('due', 'Échéance', [['', 'Toutes'], ['14', 'D’ici 2 semaines'], ['31', 'D’ici 1 mois'], ['92', 'D’ici 3 mois']])}${pk('order', 'Ordre', [['', 'Celui du planning'], ['date', 'Par date de fin'], ['mix', 'Par date, jalons mêlés']])}</section>
    <section><h3>Colonnes</h3>${ck('dates', 'Dates')}${ck('done', 'Avancement et probabilité')}${ck('who', 'Responsable')}${ck('etat', 'État')}${ck('com', 'Commentaire')}${o.com && html`<div class="sub">${ck('cdate', 'Date, s’il n’est pas du jour')}${ck('prev', 'Commentaire précédent')}</div>`}</section>
    <section><h3>Présentation</h3><label class="line"><span>Titre</span><${Field} value=${o.title} placeholder="Reporting" maxlength="120" set=${v => setRep('title', v)}/></label>${pk('size', 'Texte', [['p', 'Petit'], ['n', 'Normal'], ['g', 'Grand']])}${pk('paper', 'Papier (PDF)', Object.entries(PAPERS).map(([k, v]) => [k, v[0]]))}${ck('date', 'Date du jour')}${ck('user', 'Nom de la personne')}${ck('logo', rep.doc.resource.logo ? 'Votre logo (PowerPoint)' : 'Logo PlanWil (PowerPoint)')}${outDir() && html`<${OpenAfter}/>`}</section>
    ${revPlan() && html`<section><h3>Planning joint</h3><div class="line"><span>Période</span><span class="per"><input type="date" aria-label="Du" disabled=${o.ptoday} value=${o.ptoday ? E.toISO(E.today()) : o.pfrom} onInput=${e => setRep('pfrom', e.target.value)}/><input type="date" aria-label="Au" value=${o.pto} onInput=${e => setRep('pto', e.target.value)}/></span></div>${ck('ptoday', 'Commencer à aujourd’hui')}${ck('plegend', 'Légende')}${ck('plinks', 'Liens entre activités')}${ck('pmil', 'Jalons sur le planning')}${ck('pcrit', 'Chemin critique')}${ck('pband', 'Colonne des noms')}</section>`}
    <p class="who">Ces réglages valent pour tous les formats et restent sur votre poste. ${ui.prefs.rep && html`<button type="button" class="linkb inl" onClick=${() => setPref('rep', undefined)}>Réinitialiser</button>`}</p></div>`;
}
/* Favoris du reporting (prefs.repFav) : réglages, planning joint, projets choisis, modèle PowerPoint */
const repFavs = () => (Array.isArray(ui.prefs.repFav) ? ui.prefs.repFav : []).filter(f => f && f.o && f.name);
// Réglages actuels du reporting, pour un favori.
const repFavNow = () => ({ rep: ui.prefs.rep ? { ...ui.prefs.rep } : null, plan: revPlan(), open: !!ui.prefs.revOpen, ps: ui.rv && ui.rv.ps ? [...ui.rv.ps] : null });
// Applique un favori du reporting.
function useRepFav(f) {
  const o = f.o, ps = o.ps && o.ps.filter(id => getP(rep.doc, id)); ui.prefs = { ...ui.prefs, rep: o.rep || undefined, revPlan: o.plan, revOpen: !!o.open }; S.idb.set('prefs', ui.prefs); ui.fixS = null;
  ui.rv = { ...ui.rv, ps: ps && ps.length ? ps : null, id: null }; paint(); toast(o.ps && !(ps && ps.length) ? `Favori « ${f.name} » appliqué. Ses projets ne sont pas dans ce planning : tous les projets sont affichés.` : `Favori « ${f.name} » appliqué.`);
}
// Favoris du reporting : enregistrer, appliquer, supprimer.
function RepFavs() {
  const [fv, setFv] = useState(null), l = repFavs(), save = e => { e.preventDefault(); const n = fv.trim(); if (!n) return; setPref('repFav', [...l.filter(x => x.name !== n), { id: E.uid(), name: n, o: repFavNow() }].slice(-30)); setFv(null); toast(`Favori « ${n} » enregistré.`); };
  return html`<div class="favl repfav"><span class="favs">${l.length > 0 && html`<b>Favoris</b>`}${l.map(f => html`<span key=${f.id} class="fav"><button type="button" title="Reprendre ces réglages : lignes, colonnes, présentation, planning, projets et modèle PowerPoint" onClick=${() => useRepFav(f)}>${f.name}</button><button type="button" class="ico" title="Retirer ce favori" aria-label=${'Retirer le favori ' + f.name} onClick=${() => setPref('repFav', l.filter(x => x.id !== f.id))}>✕</button></span>`)}</span>
    ${fv != null ? html`<form class="favf" onSubmit=${save}><input aria-label="Nom du favori" placeholder="Nom : point hebdo client…" maxlength="60" value=${fv} ref=${e => { if (e && !e.dataset.f) { e.dataset.f = 1; e.focus(); } }} onInput=${e => setFv(e.target.value)} onKeyDown=${e => { if (e.key === 'Escape') { e.stopPropagation(); setFv(null); } }}/><button class="btn small pri" disabled=${!fv.trim()}>${l.some(x => x.name === fv.trim()) ? 'Remplacer' : 'Enregistrer'}</button><button type="button" class="btn small" onClick=${() => setFv(null)}>Annuler</button></form>` : html`<button type="button" class="linkb" title="Retrouver plus tard les mêmes réglages, planning, projets et modèle PowerPoint" onClick=${() => setFv('')}>☆ Enregistrer comme favori…</button>`}</div>`;
}
/* Aperçu d'un tableau de diapositive (voir Pptx.table) : mêmes largeurs, hauteurs et coupures de lignes. Mesures en points ; foldTxt compte en pixels d'un texte de 12 px */
function tblArt({ cols, rows }) {
  const z = 12700, NS = 'http://www.w3.org/2000/svg', mk = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; }, W = cols.reduce((a, b) => a + b, 0) / z, H = rows.reduce((a, r) => a + r.h, 0) / z, el = mk('svg', { viewBox: `0 0 ${W} ${H}` }), px = Pptx.CELL.x / z, py = Pptx.CELL.y / z;
  let y = 0; for (const r of rows) {
    let i = 0; for (const c of r.cells) {
      const span = c.span || 1, x = cols.slice(0, i).reduce((a, b) => a + b, 0) / z, w = cols.slice(i, i + span).reduce((a, b) => a + b, 0) / z, sz = c.sz || 11, lh = sz * 1.36, fit = (s, b, ind = 0) => foldTxt(s, (w - 2 * px - ind) * 12 / sz / 1.06, b); i += span;
      if (c.fill) el.append(mk('rect', { x, y, width: w, height: r.h / z, fill: c.fill })); el.append(mk('line', { x1: x, x2: x + w, y1: y + r.h / z, y2: y + r.h / z, stroke: '#c9cfd4', 'stroke-width': .5 }));
      const L = c.paras ? c.paras.flatMap(q => { const ind = q.k ? ((q.lv || 0) + 1) * Pptx.LIST / z : 0, t = q.runs.map(u => u.t).join(''); return fit(t, q.runs.some(u => u.b), ind).map(([a, b], j) => ({ runs: Rich.cut(q.runs, a, b), ind, bu: q.k && !q.cont && !j ? (q.k === 'o' ? (q.n || 1) + '.' : q.lv ? '–' : '•') : '' })); })
        : String(c.t ?? '').split('\n').flatMap(s => fit(s, c.b).map(([a, b]) => ({ runs: [{ t: s.slice(a, b), b: c.b }], ind: 0, c: c.c })));
      L.forEach((q, j) => { const by = y + py + sz * .95 + j * lh; if (q.bu) el.append(mk('text', { x: x + px + q.ind - Pptx.LIST / z, y: by, 'font-size': sz, fill: '#15181b' }, q.bu)); const t = mk('text', { x: x + px + q.ind, y: by, 'font-size': sz }); for (const u of q.runs) t.append(mk('tspan', { fill: q.c || (u.r ? Rich.RED : u.soft ? '#555d66' : '#15181b'), 'font-weight': u.b ? 700 : 400, 'font-style': u.i ? 'italic' : 'normal', 'text-decoration': u.u ? 'underline' : 'none' }, u.t)); el.append(t); });
    } y += r.h / z;
  } return { el, W, H };
}
// Aperçu du reporting avant export.
function RepPrev({ close, mode: m0, T, slides, pages, run, logo }) {
  const [m, setM] = useState(m0), ref = useRef(), R = repO(), P = repPaper(), [list, setList] = useState(null); useEffect(() => { setList(m === "ppt" ? slides() : pages()); }, [m]);
  useLayoutEffect(() => { const b = ref.current; if (!b || !list) return; if (m === "ppt") showPrev(b, list.map(q => slideArt(q.table ? { ...q, ...tblArt(q.table) } : q, T.geo, logo && !T.tpl && logoDraw(rep.doc.resource.logo)))); else { const k = Math.min(1, (b.clientWidth - 40) / ((P[1] + 16) * 3.78 + 30)); b.replaceChildren(...list.map(el => { const pg = document.createElement('div'); pg.className = 'rpg'; pg.style.cssText = `width:${P[1] + 16}mm;min-height:${P[2] + 22}mm;zoom:${k}`; pg.append(el); return pg; })); } }, [list]);
  return html`<${Dlg} close=${close} cls="set repprev" title="Aperçu avant l’export"><div class="plab"><span class="who">${!list ? "" : m === "ppt" ? `${pl(list.length, 'diapositive')}${T.tpl ? '. Le fond et les couleurs du modèle n’apparaissent qu’à l’ouverture dans PowerPoint' : ''}.` : `PDF, ${P[0]}. Chaque partie commence sur une nouvelle page ; un tableau long continue sur les suivantes.`}</span><span class="grp pmode" role="group" aria-label="Aperçu">${[['pdf', 'Imprimer ou PDF'], ['ppt', 'PowerPoint']].map(([k, l]) => html`<button type="button" key=${k} class=${m === k ? 'on' : ''} aria-pressed=${m === k} onClick=${() => setM(k)}>${l}</button>`)}</span></div>
    <div class="prev multi rprev" ref=${ref}/>
    <div class="end"><button type="button" class="btn" onClick=${close}>Fermer</button><span class="grow"/><button type="button" class="btn pri" disabled=${m === 'ppt' && !!T.why} title=${m === 'ppt' ? T.why || '' : ''} onClick=${() => { close(); run(m); }}>${m === 'ppt' ? 'Créer le PowerPoint' : 'Imprimer ou PDF'}</button></div><//>`;
}
// Volet du reporting : boutons d'export et réglages.
function RepPane({ G: all }) {
  const R = repO(), [E0] = useState(expStart), o = { ...E0, ...(R.tpl !== undefined ? { tpl: R.tpl, lay: R.lay || '', tplKeep: !!R.tplKeep } : {}) }, set = (k, v, more) => setPref('rep', { ...(ui.prefs.rep || {}), [k]: v, ...more }), T = useTpl(o, set, share ? [{ id: 'ici', h: share.dir }] : []), [pv, setPv] = useState(null);
  const G = repFilter(all), l = revRows(G), cs = repCols(l), n = l.filter(x => !hasCom(x)).length, vide = !l.length, B = vide ? [] : revPlan() ? revBlocks(G) : [{ p: G[0].p, G }], many = B.length > 1, nm = b => many ? projPath(b.p) : '';
  // pourquoi le bouton PowerPoint est grisé
  T.why = vide ? 'Aucune ligne à exporter' : T.busy ? 'Lecture du modèle PowerPoint en cours…' : T.bad ? 'Le modèle PowerPoint n’a pas pu être lu : choisissez-en un autre, à droite' : '';
  const els = () => B.flatMap(b => [...(revPlan() ? planEls(b) : []), repEl(b.G, nm(b), cs)]), ppo = () => ({ ...o, date: R.date, user: R.user, logo: R.logo, tpl: T.out, title: '', name: me || '' });
  const run = k => k === 'ppt' ? exportPPTX(ppo(), g => repSlides(G, g), revName()) : printView({ paper: R.paper }, els(), revName());
  return html`<div class="jalw repw"><${RepFavs}/><div class="repo"><button class="btn pri" disabled=${vide} title="À coller dans un message ou un document, mise en forme comprise" onClick=${() => copyRep(G, '', cs)}>Copier</button>${!vide && revPlan() && html`<button class="btn" title="Une image de tous les projets choisis" onClick=${() => copyPlan(revView())}>Copier le planning</button>`}<button class="btn" disabled=${vide} title="Voir le PDF ou le PowerPoint avant de les créer" onClick=${() => setPv(T.out ? 'ppt' : 'pdf')}>Aperçu</button><button class="btn" disabled=${vide} onClick=${() => run('pdf')}>Imprimer ou PDF</button><button class="btn" disabled=${vide} onClick=${() => repXLSX(G)}>Excel</button><button class="btn" disabled=${!!T.why} title=${T.why || 'Un tableau modifiable, une diapositive ou plus par projet'} onClick=${() => run('ppt')}>PowerPoint</button><button title="Lignes, colonnes, titre, texte et papier" class=${'btn' + (ui.prefs.repOpen ? ' on' : '')} aria-expanded=${!!ui.prefs.repOpen} onClick=${() => setPref('repOpen', !ui.prefs.repOpen)}>Personnaliser ${ui.prefs.repOpen ? '▴' : '▾'}</button><div class="rept"><${Pick} label="Planning" v=${revPlan()} set=${v => { setPref('revPlan', v); paint(); }} list=${PLANS()}/>${T.view}</div></div>${!vide && T.why && html`<p class="who" role="status">PowerPoint : ${T.why.toLowerCase()}.</p>`}${ui.prefs.repOpen && html`<${RepSet}/>`}
    ${pv && html`<${RepPrev} close=${() => setPv(null)} mode=${pv} T=${T} slides=${() => withTpl(T, g => repSlides(G, g))} pages=${els} run=${run} logo=${R.logo}/>`}
    ${vide && html`<p class="who">Aucune ligne ne correspond aux réglages du reporting. ${ui.prefs.rep && html`<button class="linkb inl" onClick=${() => setPref('rep', undefined)}>Réinitialiser</button>`}</p>`}${n > 0 && R.com && html`<p class="who">${n === l.length ? 'Aucun commentaire pour l’instant.' : pl(n, 'ligne') + ' sans commentaire.'} <button class="linkb inl" onClick=${() => { ui.rv = { ...ui.rv, tab: 'rev', id: l.find(x => !hasCom(x)).t.id }; paint(); }}>Compléter</button></p>`}${B.map(b => html`<section class="repb" key=${b.p.id}>${many && html`<div class="rephd"><span class="chip" style=${{ background: col(b.p) }}/><b class="grow">${projPath(b.p)}</b>${revPlan() && html`<button class="linkb inl" onClick=${() => copyPlan(b.view)}>Copier son planning</button>`}<button class="linkb inl" onClick=${() => copyRep(b.G, nm(b), cs)}>Copier sa synthèse</button></div>`}${revPlan() && html`<${PlanArt} b=${b}/>`}<div class="sheet" style=${repW()}><${RepDoc} G=${b.G} title=${nm(b)} cs=${cs}/></div></section>`)}</div>`;
}
// Page de revue : point d'avancement activité par activité, puis reporting.
function Revue({ cal }) {
  const d = rep.doc, f = ui.rv || (ui.rv = { ps: null, tab: 'rev', id: null }), open = !!ui.prefs.revOpen, G = revGroups(d, cal, open), L = revRows(G), seen = L.filter(x => x.seen).length, tab = f.tab === 'rep' ? 'rep' : 'rev', i = Math.max(0, f.id ? L.findIndex(x => x.t.id === f.id) : L.findIndex(x => !x.seen)), x = L[i], box = useRef();
  const set = o => { ui.fixS = null; ui.rv = { ...ui.rv, ...o }; paint(); }, to = k => { if (k >= L.length) set({ tab: 'rep' }); else if (k >= 0) set({ id: L[k].t.id }); }, ok = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); seeNow(x.t.id); to(i + 1); };
  if (x && !f.id) f.id = x.t.id;       // la fiche ouverte ne change pas pendant qu'on la modifie
  useLayoutEffect(() => { const e = box.current && box.current.querySelector('.on'); if (e) e.scrollIntoView({ block: 'nearest' }); }, [f.id, tab]);
  const t = x && x.t, q = t && t.pt, card = () => html`<div class="revc" key=${t.id} onKeyDown=${e => { if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ok(); } }}><div class="revp"><span class="chip" style=${{ background: col(x.p) }}/>${projPath(x.p)}${x.path && ' › ' + x.path}<span class="grow"/>${i + 1} sur ${L.length}</div>
      <h2>${x.mil && html`<${IcoMil} t=${t}/>`}${t.name || 'Sans nom'}</h2><p class=${'revs ' + x.st[0]}>${x.mil ? MIL[E.milKind(t)] : x.mac ? 'Macro-activité' : 'Activité'}. ${x.st[1]}.</p>
      <div class="revf">${x.mil ? html`<label>Date<${Field} type="date" value=${t.start} set=${v => { setStart(t.id, E.fromISO(v)); ui.reveal = null; }}/></label><label>Probabilité<${ProbPick} v=${t.prob} set=${v => setProb(t.id, v)} label="Probabilité de tenir la date"/></label><label class="ckl"><input type="checkbox" checked=${t.done >= 100} onChange=${e => setMilDone(t.id, e.target.checked)}/>Atteint</label>`
        : html`<label>Début<${Field} type="date" value=${t.start} set=${v => { editStart(t.id, E.fromISO(v)); ui.reveal = null; }}/></label><label title=${FINT}>Fin<${Field} type="date" value=${E.toISO(x.e)} set=${v => { setEnd(t.id, E.fromISO(v)); ui.reveal = null; }}/></label><label>Jours ouvrés<${Field} type="number" min="1" disabled=${x.mac} value=${t.dur} set=${v => setDur(t.id, v)}/></label><label>Avancement (%)<${Field} type="number" min="0" max="100" disabled=${x.mac} value=${t.done} set=${v => onTask(t.id, k => { k.done = v; })}/></label>`}</div>
      ${x.mac && html`<p class="who">Changer une date déplace toutes ses sous-activités. La durée et l’avancement viennent d’elles : <button class="linkb inl" onClick=${() => goSel(t.id)}>les ouvrir</button>.</p>`}
      <div class="revt">Commentaire d’avancement${q && q.t ? `, écrit ou confirmé le ${fmt(E.fromISO(q.d))}` : ''}<${RichField} value=${q} placeholder="Où en est-on ? Ce qui est fait, ce qui bloque, la suite." set=${v => putPoint(t.id, v)}/></div>
      ${q && q.p && html`<div class="revo"><b>Précédent, le ${fmt(E.fromISO(q.p.d))}</b>${richView(q.p)}</div>`}${t.notes && html`<div class="revo"><b>Notes</b><p>${t.notes}</p></div>`}
      <div class="revn"><button class="btn" disabled=${i === 0} onClick=${() => to(i - 1)}>Précédent</button><span class="grow"/><button class="btn" title="Sans marquer comme vu" onClick=${() => to(i + 1)}>Passer</button><button class="btn pri" title="Marque comme vu aujourd’hui, même sans changement (Ctrl + Entrée)" onClick=${ok}>${i === L.length - 1 ? 'Valider et voir le reporting' : 'Valider et suivant'}</button></div></div>`;
  return html`<div class="top"><div class="title"><strong>Revue</strong><span class="meta">${L.length ? `${seen} sur ${L.length} vus aujourd’hui` : ''}</span></div>
      <div class="grp"><button disabled=${!rep.undoStack.length} title="Annuler (Ctrl+Z)" aria-label="Annuler" onClick=${() => hist('undo')}>↶</button><button disabled=${!rep.redoStack.length} title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onClick=${() => hist('redo')}>↷</button></div>
      <div class="grp" role="group" aria-label="Étape">${[['rev', 'Passer en revue'], ['rep', 'Reporting']].map(([k, n]) => html`<button key=${k} class=${tab === k ? 'on' : ''} aria-pressed=${tab === k} onClick=${() => set({ tab: k })}>${n}</button>`)}</div>
      <button class="btn rvp" aria-label="Projets à passer en revue" aria-haspopup="menu" title=${revTitle()} onClick=${e => openMenu(e, 'rvp')}><span>${revTitle()}</span>▾</button>
      <label class="ckl"><input type="checkbox" checked=${open} onChange=${e => { setPref('revOpen', e.target.checked); paint(); }}/>Sans ce qui est terminé</label></div>
    ${!L.length ? html`<div class="jalw"><p class="who" style="padding:16px 2px">${revPick() && !revPick().size ? 'Choisissez au moins un projet, en haut de la page.' : `Rien à passer en revue : ni jalon, ni activité de premier niveau${open ? ' en cours' : ''}.`}</p></div>` : tab === 'rep' ? html`<${RepPane} G=${G}/>` : html`<div class="revw"><nav class="revl" ref=${box} aria-label="À passer en revue">${G.map(g => html`<section key=${g.p.id}><h3><span class="chip" style=${{ background: col(g.p) }}/>${projPath(g.p)}</h3>${[['Jalons', g.m], ['Activités', g.a]].filter(y => y[1].length).map(([n, l]) => html`<small>${n}</small>${l.map(y => html`<button key=${y.t.id} data-rev=${y.t.id} class=${(y === x ? 'on ' : '') + (y.seen ? 'ok' : '')} aria-current=${y === x ? 'true' : null} title=${y.seen ? 'Vu aujourd’hui' : 'Pas encore vu aujourd’hui'} onClick=${() => set({ id: y.t.id })}><i aria-hidden="true">${y.seen ? '✓' : ''}</i>${y.mil && html`<${IcoMil} t=${y.t}/>`}<span>${y.t.name || 'Sans nom'}</span></button>`)}`)}</section>`)}</nav><div class="revm">${card()}</div></div>`}`;
}

/* ---------- recherche (Ctrl + F) ---------- */
function searchAll(d, q) {
  const w = E.plain(q).split(' ').filter(Boolean); if (!w.length) return []; const out = [], cal = E.calendar(d.settings), full = E.plain(q);
  const rank = (n, rest) => { const s = E.plain(n), all = s + ' ' + E.plain(rest); if (!w.every(x => all.includes(x))) return -1; return s === full ? 0 : s.startsWith(full) ? 1 : w.every(x => (' ' + s).includes(' ' + x)) ? 2 : w.every(x => s.includes(x)) ? 3 : 4; };
  for (const p of d.projects) { const r0 = rank(p.name, ''); if (r0 >= 0) out.push({ r: r0, p, name: p.name, sub: p.parent ? 'Sous-projet' : 'Projet' }); const ix = ixOf(p);
    for (const t of p.tasks) { const path = ix.ups(t).map(u => u.name).reverse().join(' › '), r = rank(t.name, [p.name, path, t.notes].join(' ')); if (r < 0) continue; const s = E.S(t), n = E.plain(t.notes), hit = r === 4 && w.find(x => n.includes(x)); let note = ''; if (hit) { const raw = t.notes.replace(/\s+/g, ' '), i = Math.max(0, E.plain(raw).indexOf(hit) - 20); note = (i ? '…' : '') + raw.slice(i, i + 70) + (raw.length > i + 70 ? '…' : ''); } out.push({ r: r + .5, p, t, s, name: t.name || 'Sans nom', sub: [projPath(p) + (path ? ' › ' + path : ''), t.dur ? `${fmt(s, 's')} au ${fmt(E.E(cal, t))}` : fmt(s)].join(', '), note }); } }
  return out.map((x, i) => [x, i]).sort((a, b) => a[0].r - b[0].r || a[1] - b[1]).map(x => x[0]);
}
// Dialogue de recherche d'une activité ou d'un projet (Ctrl + F).
function FindDialog({ close }) {
  const [q, setQ] = useState(ui.lastQ || ''), [i, setI] = useState(0), box = useRef(), inp = useRef(), all = searchAll(rep.doc, q), list = all.slice(0, 60), cur = Math.min(i, list.length - 1); useLayoutEffect(() => { inp.current.focus(); inp.current.select(); }, []); useLayoutEffect(() => { const e = box.current && box.current.querySelector('.on'); if (e) e.scrollIntoView({ block: 'nearest' }); });
  const go = x => { ui.lastQ = q; close(); if (!x.t) { ui.view = x.p.id; ui.sel = null; return paint(); } if (ui.view === 'moyen' || ui.page) { const mac = isMacro(x.p, x.t); if (ui.page || !(x.t.moyen && x.t.dur) || mac) ui.view = x.p.id; } goSel(x.t.id); };
  return html`<${Dlg} close=${close} cls="set find" title="Rechercher"><input ref=${inp} value=${q} autocomplete="off" role="combobox" aria-expanded="true" aria-controls="fres" aria-activedescendant=${list.length ? 'fr' + cur : null} aria-label="Rechercher une activité ou un projet" placeholder="Activité, projet ou mot d’une note" onInput=${e => { setQ(e.target.value); setI(0); }} onKeyDown=${e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, Math.min(list.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1)))); } else if (e.key === 'Enter' && list[cur]) { e.preventDefault(); go(list[cur]); } }}/>
    <div class="fres" id="fres" ref=${box} role="listbox" aria-label="Résultats">${list.map((x, k) => html`<button type="button" key=${x.t ? x.t.id : 'p' + x.p.id} id=${'fr' + k} role="option" tabindex="-1" aria-selected=${k === cur} class=${k === cur ? 'on' : ''} onMouseMove=${() => { if (k !== cur) setI(k); }} onClick=${() => go(x)}><${Pic} p=${x.p} s=${22}/><span><b>${x.t && !x.t.dur && html`<${IcoMil} t=${x.t}/>`}${x.name}</b><small>${x.sub}</small>${x.note && html`<small>Note : ${x.note}</small>`}</span></button>`)}${q.trim() && !list.length && html`<p>Rien ne correspond à « ${q.trim()} ».</p>`}</div>
    <p class="who" role="status">${all.length > 60 ? `${all.length} résultats, les 60 premiers sont affichés. ` : all.length ? pl(all.length, 'résultat') + '. ' : ''}↑ ↓ pour choisir, Entrée pour ouvrir.</p><//>`;
}

/* ---------- coller une liste depuis un tableur ---------- */
const openPaste = (pid, parent = '', text = '') => { ui.paste = { pid, parent, text }; ui.dlg = 'paste'; paint(); };
// Dialogue « Coller une liste » : activités collées depuis Excel ou un texte, colonnes reconnues, aperçu avant ajout.
function PasteDialog({ close }) {
  const { pid, parent } = ui.paste, p = getP(rep.doc, pid), cal = E.calendar(rep.doc.settings), mac = parent && p && p.tasks.find(t => t.id === parent), sib = p ? p.tasks.filter(t => t.parent === (mac ? parent : '')) : [], last = sib[sib.length - 1];
  const [v, setV] = useState(ui.paste.text), L = E.parseList(v), dated = L.rows.some(r => r.start != null || r.end != null), [o, setO] = useState({ chain: null, moyen: false, from: E.toISO(last ? cal.next(E.E(cal, last) + 1) : mac ? E.S(mac) : cal.next(E.today())), dur: 5 }), set = (k, x) => setO(q => ({ ...q, [k]: x })), chain = o.chain ?? !dated, from = E.fromISO(o.from) ?? E.today();
  if (!p) return null; const top = mac ? E.level(p, mac) : 0, res = E.fromList(cal, L.rows, { from, chain, parent: mac ? parent : '', top, moyen: o.moyen, dur: o.dur }), kids = new Set(res.map(t => t.parent)), lv = L.rows.map(r => Math.min(r.level, E.MAXL - 1 - top));
  const add = () => { const ids = res.map(t => t.id); act(d => { const q = getP(d, pid); if (!q) return false; if (mac && !E.kids(q, parent).length) q.tasks.find(t => t.id === parent).moyen = false; q.tasks.push(...res); }); close(); if (ui.view === 'moyen' || ui.page || !shown(rep.doc).some(q => q.id === pid)) ui.view = pid; ui.collapsed.delete(pid); ui.sel = null; ui.reveal = ids[0]; if (res.some(t => t.dur === 0)) showMil(res.find(t => t.dur === 0)); toast(`${pl(ids.length, 'activité')} ajoutée${ids.length > 1 ? 's' : ''}. Ctrl+Z pour annuler.`); };
  const COL = { name: 'nom', dur: 'durée', start: 'début', end: 'fin', done: 'avancement', notes: 'notes', moyen: 'moyen', level: 'niveau' };
  return html`<${Dlg} close=${close} cls="set pasted" title="Coller une liste d’activités"><p class="who">Copiez les cellules dans Excel, puis collez-les ici. Une ligne par activité : le nom suffit ; la durée, le début, la fin, l’avancement et les notes sont reconnus. Un retrait devant le nom, ou une colonne de décalage, crée des sous-activités.</p>
    <textarea value=${v} rows="5" spellcheck="false" aria-label="Liste à coller" placeholder="Collez ici (Ctrl + V)" onInput=${e => setV(e.target.value)}/>
    ${v.trim() && !L.rows.length && html`<p class="err">Aucun nom d’activité n’a été trouvé dans ce texte.</p>`}
    ${L.rows.length > 0 && html`<div class="pasto"><label class="ckl"><input type="checkbox" checked=${chain} onChange=${e => set('chain', e.target.checked)}/>Chacune suit la précédente</label><label class="ckl"><input type="checkbox" checked=${o.moyen} onChange=${e => set('moyen', e.target.checked)}/>Elles occupent ${rep.doc.resource.name}</label><label>Début de la première<input type="date" value=${o.from} onInput=${e => set('from', e.target.value)}/></label><label>Durée si absente (jours)<input type="number" min="1" max="500" value=${o.dur} onInput=${e => set('dur', Math.min(500, Math.max(1, Math.round(+e.target.value) || 1)))}/></label></div>
      <p class="who">Colonnes reconnues : ${Object.keys(L.cols).map(k => COL[k]).join(', ')}.${L.cut ? ` Seules les 500 premières lignes seront ajoutées (${L.cut} laissées de côté).` : ''}</p>
      <div class="libl"><table class="order"><thead><tr><th>Activité</th><th>Début</th><th>Jours</th><th>Fin</th></tr></thead><tbody>${res.slice(0, 200).map((t, i) => html`<tr key=${i}><td style=${{ paddingLeft: lv[i] * 18 + 'px' }}>${kids.has(t.id) ? html`<b>${t.name}</b>` : t.name}</td>${kids.has(t.id) ? html`<td colspan="3" class="s">Macro-activité</td>` : html`<td class="d">${fmt(E.S(t))}</td><td class="d">${t.dur || 'jalon'}</td><td class="d">${fmt(E.E(cal, t))}</td>`}</tr>`)}</tbody></table>${res.length > 200 && html`<p class="who">… et ${res.length - 200} autres</p>`}</div>`}
    <div class="end"><button type="button" class="btn" onClick=${close}>Annuler</button><button type="button" class="btn pri" disabled=${!res.length || E.fromISO(o.from) == null} onClick=${add}>${res.length ? `Ajouter ${pl(res.length, 'activité')}` : 'Ajouter'}</button></div><//>`;
}

/* ---------- premiers créneaux libres du moyen ---------- */
const openSlots = id => { ui.slot = { id: id || '' }; ui.dlg = 'slot'; paint(); };
// Texte d'un créneau proposé : « Le lundi 12 janv. » ou « Du … au … ».
const slotTxt = (cal, s, dur) => { const e = cal.end(s.start, dur); return s.start === e ? `Le ${fmt(e, 'l')} ${E.parts(e).y}` : `Du ${fmt(s.start, 'l')} au ${fmt(e, 'l')}`; };
// Dialogue « Trouver un créneau » : premières périodes où le moyen est libre pour une durée donnée.
function SlotDialog({ close }) {
  const d = rep.doc, cal = E.calendar(d.settings), T = E.today(), x = ui.slot.id && find(d, ui.slot.id), t = x && x.t, min = t ? E.earliest(cal, E.all(d), t).min : null, [o, setO] = useState({ dur: t ? t.dur : 5, from: E.toISO(cal.next(Math.max(T, min ?? T))), firm: false, name: '', p: (getP(d, ui.view) || d.projects[0] || {}).id, prov: false }), set = (k, v) => setO(q => ({ ...q, [k]: v }));
  const from = E.fromISO(o.from), dur = t ? t.dur : o.dur, l = from == null ? [] : E.slots(cal, d, dur, from, { n: 6, but: t && t.id, firm: o.firm }), soft = s => { const e = cal.end(s.start, dur); return E.bookings(cal, d).filter(b => b.prov && b.start <= e && s.start <= b.end && !(t && b.t.id === t.id)); };
  const put = s => {
    if (t) { close(); setStart(t.id, s.start); if (ui.dlg !== 'imp') ui.sel = { id: t.id }; return paint(); }
    const id = E.uid(), n = o.name.trim() || 'Nouvelle activité'; act(q => { const p = getP(q, o.p); if (!p) return false; p.tasks.push({ id, name: n, start: E.toISO(s.start), dur, moyen: true, done: 0, notes: '', parent: '', preds: [], ...(o.prov ? { prov: true } : {}) }); });
    close(); ui.sel = { id }; ui.reveal = id; if (ui.view !== 'moyen' && !shown(rep.doc).some(p => p.id === o.p)) ui.view = o.p; toast(`« ${n} » est placée ${slotTxt(cal, s, dur).replace(/^./, c => c.toLowerCase())}. Ctrl+Z pour annuler.`); paint();
  };
  return html`<${Dlg} close=${close} cls="set slotd" title=${'Quand ' + d.resource.name + ' est-il libre ?'}>${t ? html`<p>Créneaux où <b>${t.name || 'cette activité'}</b> (${x.p.name}, ${wd(t.dur)}) tient sans gêner personne.</p>` : html`<div class="slotf"><label>Durée (jours ouvrés)<input type="number" min="1" max="500" value=${o.dur} onInput=${e => set('dur', Math.min(500, Math.max(1, Math.round(+e.target.value) || 1)))}/></label><label class="w">Activité à placer<input value=${o.name} maxlength="200" placeholder="Nouvelle activité" onInput=${e => set('name', e.target.value)}/></label><label class="w">Projet<select value=${o.p} onChange=${e => set('p', e.target.value)}>${d.projects.map(p => html`<option key=${p.id} value=${p.id} selected=${p.id === o.p}>${(p.parent ? '\u00a0\u00a0\u00a0' : '') + p.name}</option>`)}</select></label></div>`}
    <div class="slotf"><label>À partir du<input type="date" value=${o.from} onInput=${e => set('from', e.target.value)}/></label><div class="w">${d.projects.some(p => p.tasks.some(q => q.prov && q.moyen)) && html`<${Check} on=${o.firm} set=${v => set('firm', v)}>Ignorer les réservations à confirmer<//>`}${!t && html`<${Check} on=${o.prov} set=${v => set('prov', v)}>Placer « à confirmer »<//>`}</div></div>
    ${t && min != null && from != null && from < min && html`<p class="who">Ses liens l’empêchent de commencer avant le ${fmt(min, 'l')}.</p>`}
    <ul class="slots">${l.map((s, i) => { const w = soft(s); return html`<li key=${s.start}><div><b>${slotTxt(cal, s, dur)}</b><small>${s.days == null ? 'Libre ensuite, sans limite' : s.days === dur ? 'Juste la place' : `${wd(s.days)} libres d’affilée`}${w.length ? `. Chevauche « ${w[0].t.name} » (${w[0].p.name}), à confirmer` : ''}</small></div><button type="button" class=${'btn small' + (i ? '' : ' pri')} disabled=${!t && !getP(d, o.p)} onClick=${() => put(s)}>Placer ici</button></li>`; })}</ul>
    <div class="end"><button type="button" class="btn" onClick=${close}>Fermer</button></div><//>`;
}

/* ---------- tous les moyens ----------
   L'occupation de chaque planning connu, sur la même échelle. Les autres dossiers sont seulement lus. */
function resArt(r, a, b, w) {
  return withRep(r, () => withView({ view: 'moyen', detail: 'macros', links: false, crit: false, scale: '' }, () => { const d = rep.doc, cal = E.calendar(d.settings), px = w / (b - a + 1), ax = cutAxis(axis(a, b, px, ALL7)), el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); render(html`<${Defs}/><${Rail} d=${d} cal=${cal} conf=${E.conflicts(cal, d)} r=${ax} px=${px} h=${56} focus=${null}/>`, el); el.setAttribute('width', w); el.setAttribute('height', 56); return el; }), r === rep ? ui.sim : null);
}
// Frise d'occupation d'un moyen, dans le dialogue de recherche sur tous les moyens.
const ResRail = ({ r, rev, a, b, w }) => { const ref = useRef(); useLayoutEffect(() => { ref.current.replaceChildren(resArt(r, a, b, w)); }, [r, rev, a, b, w, ui.prefs.skin]); return html`<div ref=${ref}/>`; };
// Dialogue de recherche d'un créneau libre sur plusieurs moyens (plusieurs plannings).
function AllDialog({ close }) {
  const F = useFolders(), { l, load, tick, add, err } = F, [n, setN] = useState(6), [dur, setDur2] = useState(5), [w, setW] = useState(700), box = useRef(), lr = useRef(l); lr.current = l; const here = e => !!(share && e.sp && e.sp === ui.space), R = e => here(e) ? rep : e.r;
  const go = async quiet => { for (const e of lr.current) { if (here(e)) continue; try { if (!quiet || e.r) if (!e.handle.queryPermission || await e.handle.queryPermission({ mode: 'read' }) === 'granted') await load(e); } catch (x) { /* il faudra autoriser */ } } };
  useEffect(() => { go(); const t = setInterval(() => go(true), 60000); return () => clearInterval(t); }, []); useLayoutEffect(() => { const o = new ResizeObserver(() => setW(Math.max(260, box.current.clientWidth))); o.observe(box.current); return () => o.disconnect(); }, []);
  const T = E.today(), a = T - E.dow(T), b = a + Math.round(n * 30.4), px = w / (b - a + 1), ax = axis(a, b, px, ALL7), cal0 = E.calendar({ workdays: [0, 1, 2, 3, 4], holidays: true });
  const open = e => { if (here(e)) { close(); ui.view = 'moyen'; return paint(); } if (inSim()) return; close(); connect(e.handle); };
  return html`<${Dlg} close=${close} cls="set allr" title="Tous les moyens"><div class="allo"><label>Période<select value=${n} onChange=${e => setN(+e.target.value)}>${[[3, '3 mois'], [6, '6 mois'], [12, '12 mois']].map(([v, t]) => html`<option key=${v} value=${v} selected=${v === n}>${t}</option>`)}</select></label><label>Premier créneau de<input type="number" min="1" max="500" value=${dur} onInput=${e => setDur2(Math.min(500, Math.max(1, Math.round(+e.target.value) || 1)))}/>jours ouvrés</label><span class="grow"/><button type="button" class="btn small" onClick=${() => go()}>Actualiser</button><button type="button" class="btn small" onClick=${add}>Ajouter un dossier…</button></div>${err && html`<p class="err">${err}</p>`}
    <div class="allg"><div class="allh"><span/><div ref=${box}><svg width=${w} height=${SC}><${Scale} r=${ax} px=${px} cal=${cal0}/></svg></div></div>
      <div class="alll">${l.map(e => { const r = R(e), d = r && r.doc, cal = d && E.calendar(d.settings), c = d ? E.conflicts(cal, d).filter(k => k.end >= T).length : 0, u = d && E.usage(cal, d, [[T, b]])[0], s = d && E.slots(cal, d, dur, T, { n: 1 })[0]; return html`<div class="allr1" key=${e.id}><div class="alln"><button type="button" class="linkb" title="Ouvrir ce planning" onClick=${() => open(e)}>${d ? d.resource.name : e.name}</button>${here(e) && html`<small>Planning ouvert</small>`}${d ? html`<small>${u.rate == null ? '' : `Occupé à ${Math.round(u.rate * 100)} %`}${c ? html`, <b class="late">${pl(c, 'conflit')}</b>` : ''}</small><small class="sl">${s.start === T || s.start === cal.next(T) ? 'Libre maintenant' : `Libre le ${fmt(s.start, 'l')}`}</small>` : html`<small>${e.wait ? 'Lecture…' : e.msg || e.info}</small>`}</div>${d ? html`<${ResRail} r=${r} rev=${d} a=${a} b=${b} w=${w}/>` : html`<div class="allx">${!e.wait && html`<button type="button" class="btn small" onClick=${() => tick(e)}>Afficher ce planning</button>`}</div>`}</div>`; })}${!l.length && html`<p class="who">Aucun planning connu sur ce poste. Ajoutez le dossier de chaque moyen.</p>`}</div></div>
    <p class="who" style="margin:12px 0 0">Les plannings sont lus sans être modifiés, et relus chaque minute. Cliquez sur un nom pour ouvrir le planning.</p><div class="end"><button type="button" class="btn pri" onClick=${close}>Fermer</button></div><//>`;
}

/* ---------- exports favoris : un réglage complet et son format, propres à ce poste ---------- */
const EXPF = { ppt: ['PowerPoint', o => exportPPTX(o)], pdf: ['Imprimer ou PDF', o => printView(o)], xlsx: ['Excel', o => exportXLSX([{ r: rep, o }], expName(o))], png: ['Image (PNG)', o => exportPNG(o)], csv: ['Tableau (CSV)', o => exportCSV(o)], ics: ['Agenda (.ics)', o => exportICS(o)] };
// Favoris d'export utilisables dans la vue actuelle.
const favs = () => (Array.isArray(ui.prefs.expFav) ? ui.prefs.expFav : []).filter(f => f && f.o && EXPF[f.fmt] && (f.o.view === 'moyen' || f.o.view === 'all' || (f.key === expKey() && (f.o.view === 'some' ? (f.o.pick || []).some(id => getP(rep.doc, id)) : getP(rep.doc, f.o.view)))));
// Réglages d'export d'un favori.
const favO = f => ({ ...EXP0, title: '', from: '', to: '', ...f.o, name: me || '' });
// Lance un export favori en un clic.
async function runFav(f) { const o = favO(f); if (o.tpl && f.fmt === 'ppt') { if (share) await tplScan([share.dir]); if (!ui.tpls || !ui.tpls.has(o.tpl)) { toast(`Le modèle « ${o.tpl} » n’est plus disponible : présentation PlanWil utilisée.`); o.tpl = ''; } } EXPF[f.fmt][1](o); }

/* ---------- écrans ---------- */
function Welcome() {
  const [n, setN] = useState(me), pubs = ui.pubs || [], list = recents().filter(q => !pubs.some(e => pubSpace(e) === q)), last = list[0] || pubs.length > 0, ok = n.trim() && !ui.busy, go = h => { me = n.trim(); saveUser(); connect(h); }, join = e => { me = n.trim(); saveUser(); ui.err = null; openPub(e); };
  return html`<div class="wel"><${UpdBar}/>${ui.toast && html`<div class="toast" role="status">${ui.toast}</div>`}<div/><div class="w" style="padding-bottom:20px"><h1><${Logo} h=${60} dark=${K.dark}/></h1><p>Planifiez vos projets et voyez d’un coup d’œil qui occupe le moyen que vous partagez.</p></div>
    <svg class="railart" width="100%" height="62" aria-hidden="true"><rect width="100%" height="62" fill=${K.rail}/>${[[6, 15, 0], [22, 11, 1], [34, 20, 2], [57, 9, 1], [70, 17, 0]].map(([x, w, c]) => html`<rect x=${x + '%'} y="13" width=${w + '%'} height="36" rx="4" fill=${PAL[c]}/>`)}</svg>
    <div class="w" style="padding-top:26px">${NETPAGE && canShare && html`<p class="err" role="note">${NETMSG}</p>`}${canShare ? html`<label>Votre nom, visible par vos collègues<input value=${n} list="users" autocomplete="off" onInput=${e => setN(e.target.value)} onChange=${() => { if (n.trim()) { me = n.trim(); saveUser(); } }} placeholder="Prénom Nom"/><datalist id="users">${ui.users.map(u => html`<option value=${u}/>`)}</datalist></label>
      ${pubs.length > 0 && html`<h2>Dossiers de travail partagés</h2><ul class="recl pubs">${pubs.map(e => { const q = pubSpace(e), k = pubKnown(e); return html`<li key=${e.id}><button class="open" disabled=${!ok} title=${pubPath(e)} onClick=${() => join(e)}>${q && q.photo && html`<img class="pic" src=${q.photo} alt="" width="34" height="34"/>`}<b>${e.name}</b><span>${[e.by && 'Partagé par ' + e.by, pubPath(e)].filter(Boolean).join(' : ')}</span></button><span class="when">${q && q.at ? ago(q.at) : k ? '' : 'Première ouverture'}</span></li>`; })}</ul>${!n.trim() && html`<p class="who">Saisissez votre nom pour ouvrir un planning.</p>`}`}
      ${list.length > 0 && html`<h2>${pubs.length ? 'Vos autres plannings' : 'Plannings récents'}</h2><ul class="recl">${list.map(q => html`<li key=${q.id}><button class="open" disabled=${!ok} onClick=${() => go(q.handle)}>${q.photo && html`<img class="pic" src=${q.photo} alt="" width="34" height="34"/>`}<b>${q.title || q.handle.name}</b><span>${spaceInfo(q)}</span></button>${q.at && html`<span class="when">${ago(q.at)}</span>`}<button class="btn small" title="Le proposer à vos collègues sur cette page" aria-label=${'Partager ' + (q.title || q.handle.name)} onClick=${() => { if (!me && n.trim()) { me = n.trim(); saveUser(); } openPubFor(q); }}>Partager…</button><button class="ico" title="Retirer de la liste (le dossier n’est pas supprimé)" aria-label=${'Retirer ' + (q.title || q.handle.name) + ' de la liste'} onClick=${() => forget(q)}>✕</button></li>`)}</ul>`}
      <div class="acts"><button class=${'btn' + (last ? '' : ' pri')} disabled=${!ok} onClick=${() => go()}>${last ? 'Choisir un autre dossier' : 'Choisir le dossier partagé'}</button><button class="btn" onClick=${() => demo(true)}>Essayer avec un exemple</button>${last && html`<button class="btn" disabled=${ui.busy} onClick=${() => { ui.dlg = 'multi'; paint(); }}>Exporter plusieurs plannings…</button><button class="btn" disabled=${ui.busy} onClick=${() => { ui.dlg = 'moy'; paint(); }}>Tous les moyens…</button>`}${pubs.length > 0 && html`<button class="btn" disabled=${ui.busy} onClick=${() => openPubFor(null)}>Gérer les dossiers partagés…</button>`}</div>
      <p style="margin-top:16px;font-size:13px">Tous ceux qui choisissent le même dossier travaillent sur le même planning. PlanWil y crée un sous-dossier « ${S.SUB} ». Quand le navigateur demande l’autorisation de modifier ce dossier, acceptez.</p>` : html`<p class="err">Ce navigateur ne sait pas enregistrer dans un dossier partagé. Ouvrez PlanWil.html avec Microsoft Edge ou Google Chrome.</p><button class="btn" onClick=${() => demo(true)}>Essayer avec un exemple</button>`}${ui.err && html`<p class="err">${ui.err}</p>`}</div>${ui.dlg === 'maj' && html`<${UpdateDialog} close=${() => { ui.dlg = null; paint(); }}/>`}${ui.dlg === 'multi' && html`<${MultiDialog} close=${() => { ui.dlg = null; paint(); }}/>`}${ui.dlg === 'moy' && html`<${AllDialog} close=${() => { ui.dlg = null; paint(); }}/>`}${ui.dlg === 'pub' && html`<${PubDialog} close=${() => { ui.dlg = null; paint(); }}/>`}${ui.dlg === 'join' && html`<${JoinDialog} close=${() => { ui.dlg = null; paint(); }}/>`}</div>`;
}
// Titre de la vue en haut du planning : nom (modifiable pour un projet), nombre de conflits, actions.
function Title({ d, conf, cal }) {
  const p = getP(d, ui.view), vis = shown(d), cn = conf.filter(c => vis.includes(c.a.p) || (c.b && vis.includes(c.b.p))).length, ref = useRef(); useLayoutEffect(() => { if (ui.focusTitle && p) { ui.focusTitle = false; const i = ref.current.querySelector('input'); i.focus(); i.select(); } });
  if (!p) return html`<div class="title">${ui.view === 'moyen' ? html`<button class="colorb ph" aria-label="Photo du moyen" title=${d.resource.photo ? 'Photo du moyen' : 'Ajouter une photo'} onClick=${e => d.resource.photo ? openMenu(e, 'photo', 'moyen') : pickPhoto('moyen')}>${d.resource.photo ? html`<img src=${d.resource.photo} alt=""/>` : html`<${IcoPic}/>`}</button><${Field} key="res" value=${d.resource.name} aria-label="Nom du moyen" title="Cliquer pour renommer le moyen" set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/>` : html`<strong>${ui.view === 'some' ? pl(shown(d).length, 'projet') : ui.view === 'conf' ? 'Conflits' : 'Tous les projets'}</strong>`}<span class="meta">${ui.view === 'conf' ? (conf.length ? pl(conf.length, 'conflit') : 'Aucun conflit') + '. Estompé : le contexte' : ui.view === 'some' ? viewName() : pl(d.projects.length, 'projet')}${cn && ui.view !== 'conf' ? ', ' + pl(cn, 'conflit') : ''}</span>${ui.view === 'conf' && confSet().done > 0 && html`<button class="btn small" title="Ne garder que ce qui est encore en conflit" onClick=${() => { ui.confKeep = new Set(); cleanSel(); paint(); }}>Retirer ${confSet().done > 1 ? `les ${confSet().done} activités réglées` : 'l’activité réglée'}</button>`}</div>`;
  const s = famSpan(cal, d, p), up = getP(d, p.parent), ns = E.subs(d, p).length; return html`<div class="title" ref=${ref}>${up && html`<button class="linkb upp" title="Ouvrir le projet" onClick=${() => { ui.view = up.id; ui.sel = null; paint(); }}>${up.name}</button><span class="meta">›</span>`}<button class="colorb" style=${{ background: col(p), color: txt(p) }} aria-label="Photo et couleur du projet" title="Photo et couleur du projet" onClick=${e => openMenu(e, 'color', p.id)}>${p.photo ? html`<img src=${p.photo} alt=""/>` : html`<${IcoPic}/>`}</button><${Field} key=${p.id} value=${p.name} aria-label="Nom du projet" title="Cliquer pour renommer" set=${v => v.trim() && act(x => { getP(x, p.id).name = v.trim(); }, 'p' + p.id)}/><button class="btn small opts" aria-label="Options du projet" title="Chemin critique, dupliquer, modèle, supprimer…" onClick=${e => openMenu(e, 'proj', p.id)}>Options ▾</button><span class="meta">${s ? `${fmt(s.start, 's')} au ${fmt(s.end)}, ${wd(cal.count(s.start, s.end))}, fait à ${famDone(d, p)} %` : ''}${ns ? (s ? ', ' : '') + pl(ns, 'sous-projet') : ''}</span></div>`;
}
// Durée écoulée en français : « il y a 5 min ».
const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : 'le ' + fmt(Math.floor(at / 86400000), 's'); };
// Dialogues par code (ui.dlg) : 'bak' sauvegardes, 'exp' export, 'set' réglages…
const DLGS = { bak: BackupDialog, imp: ImpactDialog, maj: UpdateDialog, com: ShareDialog, set: Settings, exp: ExportDialog, new: NewProject, tpl: TplDialog, res: ResolveDialog, cmp: CompareDialog, use: UsageDialog, jou: JournalDialog, find: FindDialog, paste: PasteDialog, slot: SlotDialog, moy: AllDialog, pub: PubDialog };
/* Activités en retard : finies avant aujourd'hui, et pas faites */
const lateMemo = new WeakMap(); const lateN = (d, cal) => { const T = E.today(), m = lateMemo.get(d); if (m && m.T === T) return m.n; let n = 0; for (const p of d.projects) { const ix = ixOf(p); for (const t of p.tasks) if (t.done < 100 && !ix.ch.has(t.id) && E.E(cal, t) < T) n++; } lateMemo.set(d, { T, n }); return n; };
// Application : accueil, planning ou pages à part, barre latérale, dialogues, raccourcis clavier.
class App extends Component {
  constructor() { super(); root = this; }
  componentDidUpdate() { rememberView(); }
  render() {
    if (ui.screen === 'boot') return null; if (ui.screen === 'welcome') return html`<${Welcome}/>`;
    const d = D(), cal = E.calendar(d.settings), conf = E.conflicts(cal, d), le = share && share.lastEdit(), go = v => { ui.view = v; if (ui.sel && v !== 'moyen' && v !== 'all') { const f = find(d, ui.sel.id); if (!f || f.p.id !== v) ui.sel = null; } paint(); }, cp = p => conf.filter(c => c.a.p === p || (c.b && c.b.p === p)).length, empty = !d.projects.length;
    const st = { demo: ['Non enregistré', canShare ? 'Cliquez pour choisir un dossier' : 'Mode essai'], saving: ['Enregistrement…', ui.folder], saved: ['Enregistré', share && share.stuckUser ? `Les changements de ${share.stuckUser} n’arrivent plus : son fichier est illisible.` : ui.folder], error: ['Non synchronisé', (ui.err || '') + ' Vos modifications sont gardées sur ce poste.'] }[ui.status];
    return html`<div class="app"><nav class="side" style=${ui.prefs.size.gauche ? { width: ui.prefs.size.gauche + 'px' } : {}}><${Brand} d=${d}/><div class=${'ver' + (d.resource.logo ? ' own' : '')} title="Version de PlanWil">version ${VERSION}</div>
      <button class=${'nav' + (ui.view === 'moyen' && !ui.page ? ' on' : '')} title=${'Le planning de ' + d.resource.name + ' : qui l’occupe et quand, conflits, indisponibilités, configurations'} onClick=${() => go('moyen')}>${d.resource.photo ? html`<img class="pic" src=${d.resource.photo} alt="" width="24" height="24"/>` : html`<span class="chip rail"/>`}<span class="n">${d.resource.name}</span>${conf.length > 0 && html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>`}</button>
      <button class=${'nav' + (ui.view === 'all' && !ui.page ? ' on' : '')} title="Tous les projets à la suite, avec toutes leurs activités" onClick=${() => go('all')}><span class="chip all"/><span class="n">Tous les projets</span></button>
      ${(conf.length > 0 || ui.view === 'conf') && html`<button class=${'nav' + (ui.view === 'conf' && !ui.page ? ' on' : '')} title="Seulement les activités en conflit, avec leurs macro-activités et les activités liées" onClick=${openConf}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2L14.500 13.500H1.500zM8 6.500v3.200M8 11.600v.01"/></svg><span class="n">Conflits</span>${conf.length > 0 && html`<span class="badge" title=${pl(conf.length, 'conflit')}>${conf.length}</span>`}</button>`}
      ${!empty && html`<button class=${'nav' + (ui.page === 'todo' ? ' on' : '')} title="Ce qui est en retard, commence ou se termine" onClick=${() => openPage('todo')}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.500 4l1.300 1.300L5 3M1.500 11l1.300 1.300L5 10M8 4.500h6.500M8 11.500h6.500"/></svg><span class="n">À faire</span>${(k => k > 0 && html`<span class="badge" title=${pl(k, 'activité') + ' en retard'}>${k}</span>`)(lateN(d, cal))}</button><button class=${'nav' + (ui.page === 'rev' ? ' on' : '')} title="Passer en revue les jalons et les activités de premier niveau, puis sortir un reporting" onClick=${() => openPage('rev')}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 1.500h11v13h-11zM5.500 5h5M5.500 8h5M5.500 11h2.500"/></svg><span class="n">Revue</span></button><button class=${'nav' + (ui.page === 'an' ? ' on' : '')} title="Toute l’année sur une feuille, comme un calendrier de bureau : activités de premier niveau, configurations, fériés et arrêts" onClick=${() => openPage('an')}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3.500h12v10.500H2zM2 6.500h12M5 1.500v3M11 1.500v3M6.300 6.500v7.500M9.700 6.500v7.500"/></svg><span class="n">Calendrier</span></button>`}
      <h2 class="ph">Projets${!empty && html`<button class="ico" title="Rechercher une activité ou un projet (Ctrl + F)" aria-label="Rechercher" onClick=${() => { ui.dlg = 'find'; paint(); }}><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.500"/><path d="M10.500 10.500L14 14"/></svg></button>`}</h2><div class="plist">${d.projects.map(p => html`<div key=${p.id} class=${'pr' + (p.parent ? ' subp' : '') + (ui.view === 'some' ? ' picking' : '')}><button class=${'nav' + (!ui.page && (ui.view === p.id || (ui.view === 'some' && ui.pick.has(p.id))) ? ' on' : '')} title=${p.name} onClick=${e => e.ctrlKey || e.shiftKey ? togglePick(p.id) : go(p.id)}><${Pic} p=${p} s=${24}/><span class="n">${p.name}</span>${cp(p) > 0 && html`<span class="badge">${cp(p)}</span>`}</button>${d.projects.length > 1 && html`<input type="checkbox" checked=${ui.view === 'some' ? ui.pick.has(p.id) : ui.view === p.id} title="Afficher avec les autres projets cochés" aria-label=${'Afficher ' + p.name + ' avec les autres projets cochés'} onChange=${() => togglePick(p.id)}/>`}</div>`)}</div>
      <button class="nav add" title="Créer un projet vide, ou à partir d’un modèle" onClick=${() => addProject()}>+ Nouveau projet</button><div class="grow"/>
      <button class=${'nav plus' + (ui.menu && ui.menu.kind === 'more' ? ' on' : '')} aria-haspopup="menu" aria-expanded=${!!(ui.menu && ui.menu.kind === 'more')} title="Simuler, tous les moyens, journal, sauvegardes, réglages…" onClick=${e => openMenu(e, 'more')}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12"/></svg><span class="n">Menu</span><span aria-hidden="true">▸</span></button>
      ${share && (l => html`<div class=${'here' + (l.length && ui.status !== 'error' ? ' some' : '')} title=${ui.status === 'error' ? '' : l.length ? 'Ont aussi ce planning ouvert : ' + listFr(l, 99) : 'Personne d’autre n’a ce planning ouvert'}><svg class="gear" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="5" r="2.5"/><path d="M1.5 13.5c0-2.6 2-4.3 4.5-4.3s4.5 1.700 4.500 4.300M10.500 2.700a2.500 2.500 0 0 1 0 4.600M12.200 9.700c1.500.600 2.300 1.900 2.300 3.800"/></svg><span><b>${ui.status === 'error' ? 'Présence inconnue' : !share.here ? 'Présence' : l.length ? 'Aussi ouvert par' : 'Ouvert par vous seul'}</b><span class="who1">${ui.status === 'error' ? 'Dossier injoignable' : !share.here ? 'Vérification…' : l.length ? listFr(l, 3) : 'Modifiable à plusieurs'}</span></span></div>`)(share.here ? hereNames(share) : [])}
      <button class="sync" title="État de l’enregistrement. Cliquez pour choisir le dossier partagé, télécharger une copie ou restaurer une sauvegarde" onClick=${e => openMenu(e, 'file')}><span class=${'dot ' + ui.status}/><span><b>${st[0]}</b>${st[1]}${le && (ui.status === 'saved' || ui.status === 'saving') ? html`<br/>${le.me ? 'Vous' : le.user}, ${ago(le.at)}` : ''}</span></button></nav>
      <${Split} k="gauche" now=${() => document.querySelector('.side').offsetWidth} min=${140} max=${() => Math.min(460, innerWidth * .4)} label="Largeur de la liste des projets"/><main class="main"><${UpdBar}/>${ui.sim && html`<div class="simb" role="status"><b>Simulation</b><span class="grow">Vos changements ne sont visibles que de vous. En pointillés : le planning actuel.</span><button class="btn small" onClick=${() => { ui.dlg = 'cmp'; paint(); }}>Comparer</button><button class="btn small" onClick=${() => askEndSim(false)}>Abandonner</button><button class="btn small pri" onClick=${() => endSim(true)}>Appliquer</button></div>`}${empty ? html`<div class="empty"><h2>Votre planning est vide</h2><p>Créez un premier projet, listez ses activités, puis activez « Moyen » sur celles qui occupent le moyen partagé.</p><label>Nom du moyen partagé <span class="dlg"><${Field} value=${d.resource.name} set=${v => v.trim() && act(x => { x.resource.name = v.trim(); })}/></span></label><div class="acts"><button class="btn pri" onClick=${() => addProject()}>Créer un projet</button><button class="btn" onClick=${() => { const s = E.sample(); act(x => { x.resource = s.resource; x.projects = s.projects; }); ui.view = 'moyen'; ui.scrollTo = true; paint(); }}>Charger l’exemple</button><button class="btn" onClick=${restore}>Restaurer une sauvegarde…</button>${canShare && html`<button class="btn" title="Périodes d’arrêt, logo, semaine de travail, modèles" onClick=${() => openShare('in')}>Reprendre les réglages d’un autre moyen…</button>`}${rep.undoStack.length > 0 && html`<button class="btn" onClick=${() => hist('undo')}>Annuler</button>`}</div></div>` : ui.jal ? html`<${Jalons} cal=${cal}/>` : ui.page === 'todo' ? html`<${Todo} cal=${cal}/>` : ui.page === 'rev' ? html`<${Revue} cal=${cal}/>` : ui.page === 'an' ? html`<${Annee} cal=${cal}/>` : html`
        <div class="top"><${Title} d=${d} conf=${conf} cal=${cal}/>
          <div class="grp"><button disabled=${!rep.undoStack.length} title="Annuler (Ctrl+Z)" aria-label="Annuler" onClick=${() => hist('undo')}>↶</button><button disabled=${!rep.redoStack.length} title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onClick=${() => hist('redo')}>↷</button></div>
          <div class="grp" title="Échelle (Ctrl + molette)">${[['Jours', 34], ['Semaines', 14], ['Mois', 4]].map(([l, v]) => html`<button class=${Math.abs(ui.px - v) < .01 ? 'on' : ''} onClick=${() => zoomTo(v)}>${l}</button>`)}<button onClick=${fitAll}>Tout voir</button></div>
          <button class="btn" onClick=${() => goTo(E.today(), .2)}>Aujourd’hui</button>
          <button class=${'btn milbt' + (ui.prefs.mil.in && ui.prefs.mil.out ? '' : ' cut')} title=${'Jalons affichés : ' + (ui.prefs.mil.in && ui.prefs.mil.out ? 'tous' : ui.prefs.mil.in ? 'entrées' : ui.prefs.mil.out ? 'sorties' : 'aucun')} aria-label="Jalons à afficher" onClick=${e => openMenu(e, 'mil')}><${IcoMil}/><span>Jalons</span>▾</button>
          <span class="expb"><button class="btn" onClick=${() => { ui.dlg = 'exp'; paint(); }}>Exporter</button>${favs().length > 0 && html`<button class="btn" title="Exports favoris" aria-label="Vos favoris" onClick=${e => openMenu(e, 'fav')}>▾</button>`}</span></div>
        <div class="work"><div class="col"><${Gantt} conf=${conf}/>${(ui.view === 'moyen' || ui.view === 'conf') && html`<${Lower} key=${ui.view} conf=${conf} only=${ui.view === 'conf'}/>`}<div class="foot"><span><i class="k m"/>Occupe ${d.resource.name}</span><span><i class="k t"/>Ne l’occupe pas</span>${hasProv(d) && html`<span><i class="k pv"/>À confirmer</span>`}${d.resource.closures.length > 0 && html`<span><i class="k" style=${{ background: shutBg() }}/>Indisponible</span>`}${ui.view !== 'moyen' && ['in', 'out'].map(k => shown(d).some(p => p.tasks.some(t => !t.dur && milOn(t) && E.milKind(t) === k)) && html`<span key=${k}><${IcoMil} k=${k}/>${MIL[k]}</span>`)}${shown(d).some(critOn) && html`<span><i class="k cr"/>Chemin critique</span>`}${(k => k > 0 && html`<button class="linkb pend" title="Liens laissés de côté après le déplacement d’un jalon. Cliquer pour aller au suivant." onClick=${nextPending}>${pl(k, 'lien')} à régler</button>`)(pending(d).length)}${!ui.sel && html`<span>Glisser une barre la déplace, son bord droit change la durée${ui.view !== 'moyen' ? ', le rond crée un lien' : ''}. Maj + glisser entraîne la suite.${ui.view === 'moyen' && d.projects.some(p => laneMacros(p).length) ? ' Cliquer sur une macro-activité (▸) montre son détail.' : ''}${ui.view !== 'moyen' ? ' Ctrl ou Maj + clic sélectionne plusieurs lignes.' : ''}</span>`}</div></div>${ui.sel && !ui.press && html`<${Split} k="droite" inv now=${() => document.querySelector('.insp').offsetWidth} min=${220} max=${() => Math.min(720, innerWidth * .5)} label="Largeur du panneau"/>`}${ui.sel && !ui.press && (multi().length ? html`<${MultiPanel} ids=${multi()}/>` : html`<${Inspector} key=${ui.sel.id} conf=${conf}/>`)}</div>`}</main>
      ${ui.menu && html`<${Menu}/>`}${ui.crop && html`<${CropDialog}/>`}${ui.dlg === 'lib' ? html`<${LibDialog} close=${() => { ui.dlg = null; paint(); }}/>` : DLGS[ui.dlg] ? html`<${DLGS[ui.dlg]} key=${ui.dlg} close=${() => { ui.dlg = null; paint(); }}/>` : ui.dlg && html`<${Dialog} key=${ui.dlg}/>`}${ui.toast && html`<div class="toast" role="status">${ui.toast}</div>`}${ui.tip && html`<div class="tip" style=${{ left: Math.min(ui.tip.x + 14, innerWidth - 300), ...(ui.tip.y > innerHeight - 200 ? { bottom: innerHeight - ui.tip.y + 10 } : { top: ui.tip.y + 18 }) }}><b>${ui.tip.b}</b>${ui.tip.l}${ui.tip.m && html`<br/>${ui.tip.m}`}${ui.tip.n && html`<br/>${ui.tip.n}`}${ui.tip.more && ui.tip.more.map(([k, x]) => html`<div class=${'tm ' + k}>${x}</div>`)}</div>`}</div>`;
  }
}
/* ---------- aide au survol ----------
   Les éléments qui n'ont pas d'info-bulle à eux en prennent une ici, d'après leur texte (ou leur libellé),
   puis d'après leur place dans l'écran. Calculée au survol ou au passage du clavier : rien n'est ajouté au rendu. */
const HELP = {
  // barre du planning
  'Jours': 'Échelle : une colonne large par jour', 'Semaines': 'Échelle : quelques semaines à l’écran', 'Mois': 'Échelle : plusieurs mois à l’écran', 'Tout voir': 'Ajuster l’échelle pour voir toutes les activités de la vue',
  'Aujourd’hui': 'Revenir à la date du jour', 'Exporter': 'PowerPoint, PDF, image, Excel ou agenda, pour cette vue',
  // vue du moyen
  'Détail': 'Taux d’occupation du moyen, semaine par semaine et mois par mois', 'Résoudre automatiquement…': 'PlanWil propose une solution à tous les conflits, dans une simulation : vous comparez avant d’appliquer',
  'Trouver un créneau…': 'Chercher quand le moyen est libre assez longtemps pour une activité', 'Ajouter une période': 'Arrêt, maintenance, étalonnage… : le moyen n’est pas utilisable pendant cette période',
  'Ajouter une configuration': 'Un état du moyen (réglage, outillage…) ; les activités disent lesquelles elles demandent',
  // panneau d'une activité
  'Fermer': 'Fermer (Échap)', 'Activité': 'Nom de l’activité', 'Début': 'Date de début ; les activités liées suivent', 'Jours ouvrés': 'Durée en jours travaillés ; 0 en fait un jalon', 'Fin': 'Date de fin ; change la durée',
  'Responsable': 'Personne chargée de l’activité ; elle peut servir de filtre dans À faire et la revue', 'Fait partie de': 'Ranger l’activité sous une macro-activité du même projet',
  'Changer de projet': 'Déplacer l’activité, avec ses sous-activités, dans un autre projet', 'Réservation à confirmer': 'La réservation du moyen n’est pas encore sûre ; elle reste signalée jusqu’à ce que vous la confirmiez',
  'Ajouter un lien': 'Faire attendre cette activité après une autre', 'Notes': 'Texte libre, gardé avec l’activité et repris dans les exports qui le demandent',
  'Dupliquer': 'Créer une copie de l’activité, juste en dessous', 'Insérer une activité en dessous': 'Nouvelle activité placée juste sous celle-ci et prise dans l’enchaînement', 'Ajouter une sous-activité': 'Détailler l’activité : elle devient une macro-activité',
  'Remplacer par un modèle…': 'Mettre à la place le contenu d’un modèle ; la place, la date de début et les liens restent', 'Configuration': 'L’état du moyen que demande cette activité',
  // revue et à faire
  'Passer en revue': 'Les jalons et les activités de premier niveau, un par un', 'Reporting': 'Préparer le document de reporting à partir de la revue', 'Sans ce qui est terminé': 'Masquer ce qui est fini ou atteint',
  'Date': 'Date prévue ; la changer décale les activités liées', 'Probabilité': 'Chance d’atteindre le jalon à la date prévue', 'Atteint': 'Le jalon est passé', 'Précédent': 'Élément précédent de la revue', 'Suivant': 'Élément suivant de la revue',
  'Période': 'Jusqu’où regarder', 'Projet': 'Limiter la liste à un projet', 'Excel': 'Exporter la liste affichée dans un classeur Excel',
  // simulation
  'Comparer': 'Voir l’effet de la simulation sur la fin des projets et sur les conflits', 'Abandonner': 'Oublier la simulation ; le planning reste tel quel', 'Appliquer': 'Reporter les changements de la simulation dans le planning partagé',
  // menus
  'Enregistrer dans un dossier partagé…': 'Choisir le dossier réseau où ranger le planning ; vos collègues y travaillent avec vous', 'Ouvrir un autre dossier…': 'Travailler sur le planning d’un autre dossier partagé',
  'Télécharger une copie': 'Enregistrer une copie du planning sur ce poste', 'Restaurer une sauvegarde…': 'Revenir à une copie enregistrée plus tôt', 'Activités enregistrées': 'Les activités prêtes à réutiliser, proposées pendant la saisie',
  'Gérer les jalons…': 'Tous les jalons, à filtrer, revoir et exporter', 'D’entrée': 'Jalons d’entrée : ce que le projet attend', 'De sortie': 'Jalons de sortie : ce que le projet livre',
  // exports
  '☆ Enregistrer comme favori…': 'Garder ces choix pour relancer cet export en un clic', 'Vue': 'Ce que l’export montre', 'Modèle': 'Présentation PowerPoint dont reprendre l’habillage', 'Papier (PDF)': 'Format de page pour l’impression et le PDF',
  'Échelle': 'Largeur d’un jour dans l’export', 'Commencer à aujourd’hui': 'Ne pas montrer ce qui est déjà passé', 'Colonne des noms': 'Garder les noms des activités dans une colonne à gauche', 'Une page par projet': 'Une page ou une diapositive pour chaque projet',
  'Réinitialiser': 'Revenir aux choix par défaut des Réglages', 'Image et PDF': 'Imprimer, PDF ou image PNG', 'PowerPoint': 'Une présentation, éventuellement dans le modèle de l’entreprise', 'Annuler': 'Fermer sans rien faire',
  'Imprimer ou PDF': 'Ouvre la fenêtre d’impression : choisissez « Enregistrer au format PDF » pour un fichier', 'Image (PNG)': 'Une image à coller dans un mail ou un document',
  // réglages
  'Comme Windows': 'Clair ou sombre, comme Windows', 'Clair': 'Fond blanc', 'Sombre': 'Fond sombre, moins éblouissant', 'Marine': 'Bleu nuit', 'Sable': 'Fond chaud, moins blanc', 'Contraste élevé': 'Couleurs et traits renforcés, pour mieux lire',
  'Lundi à vendredi': 'Semaine de 5 jours', 'Lundi à samedi': 'Semaine de 6 jours', '7 jours sur 7': 'Tous les jours sont travaillés', 'Ajouter': 'Ajouter ce jour à la liste',
  'Remplacer le logo…': 'Logo repris dans les exports à la place de celui de PlanWil', 'Rechercher une mise à jour': 'Comparer cette version à la dernière publiée sur GitHub ; rien de vos données n’est envoyé',
  'Effacer mes données de ce navigateur…': 'Oublier vos préférences et vos dossiers récents sur ce poste ; les plannings ne sont pas touchés',
  'Logo PlanWil': 'Mettre un logo en haut à droite des exports', 'Date du jour': 'Écrire la date de l’export', 'Nom de la personne': 'Écrire le nom de la personne qui exporte', 'Légende': 'Ajouter la légende des couleurs et des symboles',
  'Liens entre activités': 'Dessiner les flèches entre activités liées', 'Jalons': 'Montrer les jalons', 'Chemin critique': 'Marquer les activités qui décident de la date de fin', 'Afficher les liens entre activités': 'Dessiner les flèches entre activités liées',
  'Calendrier des jours fériés': 'Jours fériés à ne pas travailler ; changer de calendrier recalcule toutes les dates', 'Plier ou déplier': 'Masquer ou montrer les activités de ce projet', 'Modèle (PPT)': 'Présentation PowerPoint de l’entreprise dont reprendre l’habillage', 'À l’ouverture d’un planning': 'Ce que PlanWil montre en ouvrant un planning', 'Emplacement': 'Où ranger les fichiers exportés', 'Vue à l’ouverture': 'Ce que PlanWil montre en ouvrant un planning', 'Dossier des exports': 'Où ranger les fichiers exportés',
};
// Selon la place dans l'écran : [sélecteur, texte (ou fonction du texte)]
const HELPAT = [
  ['.cfl .linkb', 'Ouvrir cette activité dans son projet'], ['.cfl .acts .btn', k => (m => m ? `Décaler ${m[1]} au premier créneau libre (${m[2]}) ; les activités qui en dépendent suivent` : '')(/^(.+) au (.+)$/.exec(k))],
  ['td .linkb', 'Ouvrir ce projet'], ['.clos .ico', 'Supprimer cette période d’indisponibilité'], ['.lnk select', 'Type de lien : après la fin de l’autre activité, ou dès qu’elle commence'],
  ['.insp .note .btn', 'Décaler l’activité à la première date où le moyen est libre assez longtemps'], ['.insp .linkb', 'Aller à cette activité'], ['.insp .danger', 'Supprimer l’activité (Ctrl + Z pour annuler)'], ['button.danger', 'Supprimer (Ctrl + Z pour annuler)'],
  ['[role=tab]', ''], ['.dlg summary', 'Afficher ou masquer'],
];
const HELPRX = [[/^Occupe /, 'L’activité occupe le moyen partagé : elle compte dans les conflits'], [/^Avancement/, 'Part de l’activité déjà faite'], [/^Placer au prochain créneau libre/, 'Décaler l’activité à la première date où le moyen est libre assez longtemps']];
// Texte qui sert de clé : libellé d'accessibilité, sinon nom du champ (liste déroulante dans une étiquette), sinon première ligne du texte visible
const helpKey = e => (e.getAttribute('aria-label') || (e.matches('select') && e.closest('label') ? (l => (l.innerText || '').split('\n')[0] || (l.firstElementChild && l.firstElementChild !== e ? l.firstElementChild.textContent : ''))(e.closest('label')) : (e.innerText || e.textContent || '').split('\n')[0]) || '').replace(/\s+/g, ' ').trim();
function helpFor(e) {
  const k = helpKey(e); if (HELP[k] != null) return HELP[k]; const r = HELPRX.find(x => x[0].test(k)); if (r) return r[1];
  for (const [s, h] of HELPAT) if (e.matches(s)) return typeof h === 'function' ? h(k) : h; return '';
}
// Pose (ou retire) l'info-bulle de l'élément survolé ; celles écrites dans le code ne sont pas touchées (pas de data-hk).
function helpOn(ev) {
  const t = ev.target; if (!t || !t.closest) return; const e = t.closest('button,[role=tab],[role=menuitem],select,summary,label,a[href]'); if (!e || (e.hasAttribute('title') && !e.dataset.hk)) return;
  const h = helpFor(e); if (h) { if (e.title !== h) e.title = h; e.dataset.hk = '1'; } else if (e.dataset.hk) { e.removeAttribute('title'); delete e.dataset.hk; }
}
document.addEventListener('pointerover', helpOn); document.addEventListener('focusin', helpOn);
window.addEventListener('keydown', e => {
  if (ui.screen !== 'app' || ui.dlg || ui.crop) return; const inF = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable, k = e.key.toLowerCase();
  if (e.ctrlKey && !e.altKey && !e.shiftKey && k === 'f' && rep.doc.projects.length) { e.preventDefault(); if (inF) e.target.blur(); ui.menu = null; ui.dlg = 'find'; return paint(); }
  if (e.altKey && ui.sel && ui.view !== 'moyen' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); if (inF) e.target.blur(); const m = orMulti(ui.sel.id); return e.key === 'ArrowRight' ? indent(m) : outdent(m); }
  if (ui.page && e.key !== 'Escape' && !e.ctrlKey) return;
  if (e.key === 'Escape') { if (ui.menu) ui.menu = null; else ui.sel = null; return paint(); }
  if (inF && !/range|checkbox/.test(e.target.type)) return;
  if (e.ctrlKey && k === 'z' && !e.shiftKey) { e.preventDefault(); hist('undo'); } else if (e.ctrlKey && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); hist('redo'); }
  else if (!inF && multi().length) { const m = multi(); if (e.key === 'Delete') delMany(m); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); actAsk(d => nudgeMany(d, m, e.key === 'ArrowLeft' ? -1 : 1)); } }
  else if (ui.sel && !inF) { const id = ui.sel.id; if (e.key === 'Delete') { if (ui.sel.link) delLink(id, ui.sel.link); else delTask(id); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); actAsk(d => nudge(d, id, e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey)); } else if (e.ctrlKey && k === 'd') { e.preventDefault(); dupTask(id); } }
});
window.addEventListener('beforeunload', e => { if (share && share.dirty) { share.sync(); e.preventDefault(); } if (ui.sim && simChanges().length) e.preventDefault(); });
window.addEventListener('pagehide', () => { if (share) share.leave(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && share) share.sync(); });
setInterval(() => { if (share && !ui.preview) paint(); }, 60000);
window.__planwil = { ui, helpFor, get rep() { return rep; }, get share() { return share; } };
render(html`<${App}/>`, document.getElementById('app')); boot();
})();
