/* PlanWil – moteur de planification (aucune dépendance à l'interface).
   Les dates sont des numéros de jour entiers (jours depuis le 01/01/1970). */
(function (root) {
  'use strict';
  const DAY = 86400000;
  /* Seules les vraies dates de 1990 à 2199 sont acceptées : une date absurde ferait parcourir des milliers d'années jour par jour */
  const fromISO = s => { const m = typeof s === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (!m || m[1] < 1990 || m[1] > 2199) return null; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? Math.round(d / DAY) : null; };
  const toISO = d => new Date(d * DAY).toISOString().slice(0, 10);
  const dow = d => (((d + 3) % 7) + 7) % 7;           // 0 = lundi
  const parts = d => { const t = new Date(d * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() }; };
  const today = () => { const n = new Date(); return Math.round(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY); };
  const isoWeek = d => { const th = d - dow(d) + 3; const y = parts(th).y; return 1 + Math.floor((th - Math.round(Date.UTC(y, 0, 1) / DAY)) / 7); };

  const holCache = {};
  function frHolidays(y) {
    if (holCache[y]) return holCache[y];
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    const E = Math.round(Date.UTC(y, mo - 1, da) / DAY), D = (mm, dd) => Math.round(Date.UTC(y, mm - 1, dd) / DAY);
    return holCache[y] = new Map([[D(1, 1), 'Jour de l’an'], [E + 1, 'Lundi de Pâques'], [D(5, 1), 'Fête du Travail'], [D(5, 8), 'Victoire 1945'],
      [E + 39, 'Ascension'], [E + 50, 'Lundi de Pentecôte'], [D(7, 14), 'Fête nationale'], [D(8, 15), 'Assomption'],
      [D(11, 1), 'Toussaint'], [D(11, 11), 'Armistice 1918'], [D(12, 25), 'Noël']]);
  }

  function calendar(settings) {
    const wd = new Set(settings.workdays && settings.workdays.length ? settings.workdays : [0, 1, 2, 3, 4]);
    const hol = d => settings.holidays ? frHolidays(parts(d).y).get(d) : undefined;
    const isWork = d => wd.has(dow(d)) && !hol(d);
    const next = d => { while (!isWork(d)) d++; return d; };
    const prev = d => { while (!isWork(d)) d--; return d; };
    const add = (d, n) => {                              // avance de n jours ouvrés
      d = n < 0 ? prev(d) : next(d);
      while (n > 0) { d = next(d + 1); n--; }
      while (n < 0) { d = prev(d - 1); n++; }
      return d;
    };
    const end = (s, dur) => dur <= 0 ? s : add(s, dur - 1); // dernier jour inclus
    const count = (a, b) => { let n = 0; for (let d = a; d <= b; d++) if (isWork(d)) n++; return n; };
    return { isWork, next, prev, add, end, count, hol };
  }

  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const emptyDoc = () => ({ format: 'planwil', version: 1, resource: { name: 'Moyen partagé', photo: '', logo: '', brand: true, closures: [] },
    settings: { workdays: [0, 1, 2, 3, 4], holidays: true, outlook: false }, library: [], templates: [], projects: [] });

  /* Photo : petite image intégrée au planning, ou rien */
  const photo = s => typeof s === 'string' && s.length < 90000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';

  const arr = x => Array.isArray(x) ? x.filter(o => o && typeof o === 'object') : [], str = (x, d) => typeof x === 'string' ? x || d : typeof x === 'number' ? String(x) : d;
  /* Remet d'aplomb un document lu sur disque : chaque valeur est ramenée au type attendu, car le fichier a pu être modifié ou abîmé. Lève une erreur s'il n'est pas reconnaissable. */
  function normalize(raw) {
    if (!raw || raw.format !== 'planwil' || !Array.isArray(raw.projects)) throw new Error('Ce fichier n’est pas un planning PlanWil.');
    if (raw.version > 1) throw new Error('Ce planning a été créé avec une version plus récente de PlanWil.');
    const doc = emptyDoc(), r = raw.resource && typeof raw.resource === 'object' ? raw.resource : {}, s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    doc.resource.name = str(r.name, doc.resource.name);
    doc.resource.photo = photo(r.photo); doc.resource.logo = photo(r.logo); doc.resource.brand = r.brand !== false;
    doc.resource.closures = arr(r.closures).filter(c => fromISO(c.start) != null && fromISO(c.end) != null)
      .map(c => ({ id: str(c.id, uid()), label: str(c.label, ''), start: c.start, end: c.end < c.start ? c.start : c.end }));
    if (Array.isArray(s.workdays)) { const w = [...new Set(s.workdays)].filter(x => Number.isInteger(x) && x >= 0 && x <= 6); if (w.length) doc.settings.workdays = w; }
    doc.settings.holidays = s.holidays !== false; doc.settings.outlook = s.outlook === true;
    const seen = new Set();
    for (const b of arr(raw.library)) {
      const e = { name: str(b.name, '').trim(), dur: Math.min(2000, Math.max(0, Math.round(+b.dur) || 0)), moyen: !!b.moyen, notes: str(b.notes, ''), src: str(b.src, ''), hidden: !!b.hidden };
      if (e.name && !seen.has(libKey(e))) { seen.add(libKey(e)); doc.library.push(e); }
    }
    doc.library.sort((a, b) => libKey(a) < libKey(b) ? -1 : 1);
    doc.templates = arr(raw.templates).map(cleanTemplate).filter(Boolean).sort((a, b) => plain(a.name) < plain(b.name) ? -1 : plain(a.name) > plain(b.name) ? 1 : a.id < b.id ? -1 : 1);
    const t0 = toISO(today());
    doc.projects = arr(raw.projects).map((p, i) => ({ id: str(p.id, uid()), name: str(p.name, 'Projet'), photo: photo(p.photo), color: Number.isInteger(p.color) ? p.color : i, ...(Number.isFinite(p.ord) ? { ord: p.ord } : {}),
      tasks: arr(p.tasks).map(t => ({ id: str(t.id, uid()), name: str(t.name, ''), start: fromISO(t.start) != null ? t.start : t0,
        dur: Math.min(2000, Math.max(0, Math.round(+t.dur) || 0)), moyen: !!t.moyen, done: Math.min(100, Math.max(0, +t.done || 0)), notes: str(t.notes, ''), parent: str(t.parent, ''), ...(Number.isFinite(t.ord) ? { ord: t.ord } : {}),
        preds: arr(t.preds).map(l => ({ id: str(l.id, ''), type: l.type === 'SS' ? 'SS' : 'FS', lag: Math.min(5000, Math.max(-5000, Math.round(+l.lag) || 0)) })) })) }));
    tidyDoc(doc);
    return doc;
  }

  /* ----- macro-activités -----
     Une activité qui a des sous-activités (champ parent, un seul niveau) est une macro : ses dates, sa durée
     et son avancement découlent d'elles. Un lien posé sur une macro vaut pour toutes ses sous-activités. */
  const kids = (p, id) => p.tasks.filter(t => t.parent === id);
  function index(p) {
    const by = new Map(p.tasks.map(t => [t.id, t])), ch = new Map();
    for (const t of p.tasks) if (t.parent && by.has(t.parent)) { if (!ch.has(t.parent)) ch.set(t.parent, []); ch.get(t.parent).push(t); }
    return { by, ch, up: t => t.parent ? by.get(t.parent) : undefined };
  }
  function deps(ix, t) {                           // ce dont dépendent les dates d'une activité
    const out = t.preds.map(l => l.id), u = ix.up(t); if (u) for (const l of u.preds) out.push(l.id);
    for (const c of ix.ch.get(t.id) || []) out.push(c.id); return out.filter(id => ix.by.has(id));
  }
  function topo(p) {
    const ix = index(p), state = new Map(), out = [];
    const visit = t => {
      const s = state.get(t.id); if (s === 2) return true; if (s === 1) return false;
      state.set(t.id, 1);
      for (const id of deps(ix, t)) if (!visit(ix.by.get(id))) return false;
      state.set(t.id, 2); out.push(t); return true;
    };
    for (const t of p.tasks) visit(t);
    return out;
  }
  const hasLoop = p => topo(p).length < p.tasks.length;
  /* Lier from → to créerait-il une boucle ? */
  function wouldLoop(p, fromId, toId) {
    if (fromId === toId) return true; const t = p.tasks.find(x => x.id === toId); if (!t) return false;
    t.preds.push({ id: fromId, type: 'FS', lag: 0 }); const r = hasLoop(p); t.preds.pop(); return r;
  }
  function successors(p, id) {
    const ix = index(p), rev = new Map(), out = new Set(), st = [id];
    for (const t of p.tasks) for (const d of deps(ix, t)) { if (!rev.has(d)) rev.set(d, []); rev.get(d).push(t.id); }
    while (st.length) for (const x of rev.get(st.pop()) || []) if (x !== id && !out.has(x)) { out.add(x); st.push(x); }
    return out;
  }
  /* Toutes les activités du planning. Les fonctions de calcul l'acceptent à la place d'un projet : c'est ainsi
     que les liens entre projets sont pris en compte. */
  const all = doc => ({ tasks: doc.projects.flatMap(p => p.tasks) });
  /* Activités qui ne peuvent pas précéder celle-ci, sous peine de boucle */
  function blocked(p, id) { const out = new Set([id]); for (const x of [id, ...kids(p, id).map(t => t.id)]) { out.add(x); successors(p, x).forEach(y => out.add(y)); } return out; }
  /* Remet le planning d'aplomb : un seul niveau, liens valides, sous-activités rangées sous leur macro */
  function tidyDoc(doc) {
    for (const p of doc.projects) {
      const by = new Map(p.tasks.map(t => [t.id, t])), up = new Map(p.tasks.map(t => [t.id, t.parent && by.has(t.parent) ? t.parent : '']));
      for (const t of p.tasks) { let r = up.get(t.id); const seen = new Set([t.id]); while (r && up.get(r) && !seen.has(r)) { seen.add(r); r = up.get(r); } t.parent = r && seen.has(r) ? '' : r; }
      const ch = index(p).ch; p.tasks = p.tasks.filter(t => !t.parent).flatMap(t => [t, ...(ch.get(t.id) || [])]);
    }
    const G = all(doc), by = new Map(G.tasks.map(t => [t.id, t]));
    for (const t of G.tasks) t.preds = t.preds.filter((l, i, a) => by.has(l.id) && l.id !== t.id && l.id !== t.parent && by.get(l.id).parent !== t.id && a.findIndex(x => x.id === l.id) === i);
    while (hasLoop(G)) {                            // deux collègues ont pu créer une boucle à deux : on retire un seul de ses liens, le même sur tous les postes
      const ok = new Set(topo(G)), core = new Set(G.tasks.filter(t => !ok.has(t))), ix = index(G);
      for (let again = true; again;) { again = false; const used = new Set(); core.forEach(t => deps(ix, t).forEach(id => used.add(id))); core.forEach(t => { if (!used.has(t.id)) { core.delete(t); again = true; } }); }
      const L = []; core.forEach(t => t.preds.forEach(l => { if (core.has(by.get(l.id))) L.push([t.id + ':' + l.id, t, l]); })); L.sort((a, b) => a[0] < b[0] ? -1 : 1);
      if (!L.length) { G.tasks.forEach(t => { t.preds = []; }); break; } const [, t, l] = L[L.length - 1]; t.preds = t.preds.filter(x => x !== l);
    }
  }
  const tidy = p => tidyDoc({ projects: [p] });      // un projet seul : les liens vers d'autres projets sont retirés

  /* Début à donner pour finir un jour voulu, à durée égale. Un jour non travaillé ramène au jour ouvré précédent. */
  const startForEnd = (cal, day, dur) => cal.add(cal.prev(day), -Math.max(0, dur - 1));
  const S = t => fromISO(t.start);
  const E = (cal, t) => cal.end(S(t), t.dur);
  /* Premier jour possible d'une activité du fait d'un lien. Un jalon tombe en fin de journée. */
  function linkMin(cal, pred, t, l) {
    if (l.type === 'SS') return cal.add(S(pred), l.lag);
    const e = E(cal, pred);
    return t.dur === 0 ? cal.add(e, l.lag) : cal.add(cal.next(e + 1), l.lag);
  }
  function earliest(cal, p, t, ix) {
    ix = ix || index(p); let min = null, by = null; const u = ix.up(t);
    for (const l of u ? t.preds.concat(u.preds) : t.preds) { const q = ix.by.get(l.id); if (!q) continue; const m = linkMin(cal, q, t, l); if (min == null || m > min) { min = m; by = q; } }
    return { min, by };
  }
  /* Nombre signé de jours ouvrés entre deux jours ouvrés */
  const shift = (cal, a, b) => b >= a ? cal.count(a, b) - 1 : 1 - cal.count(b, a);
  /* Repousse les successeurs qui ne respectent plus leurs liens ; n'avance jamais rien (sauf tighten : vrai, ou l'ensemble des activités concernées). */
  function propagate(cal, p, tighten) {
    const ix = index(p), first = new Map(); let moved = 0;
    for (const [id, c] of ix.ch) first.set(id, Math.min(...c.map(t => cal.next(S(t)))));
    for (const t of topo(p)) {
      const c = ix.ch.get(t.id);
      if (c) {                                     // macro : tout découle des sous-activités
        const a = Math.min(...c.map(S)), b = Math.max(...c.map(x => E(cal, x))), w = c.reduce((n, x) => n + x.dur, 0);
        t.start = toISO(a); t.dur = Math.max(1, cal.count(a, b)); t.moyen = false;
        t.done = w ? Math.round(c.reduce((n, x) => n + x.dur * x.done, 0) / w) : 0; continue;
      }
      let s = cal.next(S(t)); const { min } = earliest(cal, p, t, ix), u = ix.up(t);
      if (tighten && t.done === 0 && (tighten === true || tighten.has(t.id))) {
        if (t.preds.length && min != null) s = min;
        else if (u && u.preds.length) { const m = earliest(cal, p, u, ix).min, f = first.get(u.id); if (m != null && m < f) s = cal.add(s, shift(cal, f, m)); }   // le groupe avance d'un bloc
      }
      if (min != null && s < min) s = min;
      const iso = toISO(s); if (iso !== t.start) { t.start = iso; moved++; }
    }
    return moved;
  }

  function span(cal, p) {
    if (!p.tasks.length) return null;
    let a = Infinity, b = -Infinity;
    for (const t of p.tasks) { a = Math.min(a, S(t)); b = Math.max(b, E(cal, t)); }
    return { start: a, end: b };
  }
  function progress(p) { let n = 0, d = 0; const ch = index(p).ch; for (const t of p.tasks) if (!ch.has(t.id)) { n += t.dur * t.done; d += t.dur; } return d ? Math.round(n / d) : 0; }

  /* Réservations du moyen, par ordre chronologique */
  function bookings(cal, doc) {
    const out = [];
    for (const p of doc.projects) for (const t of p.tasks) if (t.moyen && t.dur > 0) out.push({ p, t, start: S(t), end: E(cal, t) });
    return out.sort((a, b) => a.start - b.start || a.end - b.end);
  }
  const closuresOf = doc => doc.resource.closures.map(c => ({ c, start: fromISO(c.start), end: fromISO(c.end) })).sort((a, b) => a.start - b.start);

  /* Conflits : deux projets différents sur le moyen le même jour ouvré, ou moyen indisponible. */
  function conflicts(cal, doc) {
    const bk = bookings(cal, doc), out = [];
    const push = (a, b, c, s, e) => { s = cal.next(s); if (s > e) return; e = cal.prev(e); out.push({ key: a.t.id + '|' + (b ? b.t.id : c.id), a, b, closure: c, start: s, end: e, days: cal.count(s, e) }); };
    for (let i = 0; i < bk.length; i++) for (let j = i + 1; j < bk.length && bk[j].start <= bk[i].end; j++)
      if (bk[i].p !== bk[j].p) push(bk[i], bk[j], null, bk[j].start, Math.min(bk[i].end, bk[j].end));
    for (const k of closuresOf(doc)) for (const b of bk) if (b.start <= k.end && k.start <= b.end) push(b, null, k.c, Math.max(b.start, k.start), Math.min(b.end, k.end));
    return out.sort((a, b) => a.start - b.start);
  }

  /* Premier créneau où l'activité tient sans gêner un autre projet ni une indisponibilité */
  function nextFree(cal, doc, p, t, from) {
    const busy = bookings(cal, doc).filter(b => b.p !== p).concat(closuresOf(doc)).sort((a, b) => a.start - b.start);
    let s = cal.next(from), again = true;
    while (again) { again = false; const e = cal.end(s, t.dur); for (const b of busy) if (b.start <= e && s <= b.end) { s = cal.next(b.end + 1); again = true; break; } }
    return s;
  }

  /* ----- base d'activités -----
     Une entrée = un nom + une durée + « occupe le moyen ». Elle réunit les activités présentes dans les
     projets et celles gardées en mémoire (doc.library) au moment où elles ont été supprimées. */
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
  function libKey(t) { return plain(t.name) + '|' + t.dur + '|' + (t.moyen && t.dur ? 1 : 0); }
  function library(doc) {
    const m = new Map();
    for (const b of doc.library) m.set(libKey(b), { ...b, key: libKey(b), n: 0, src: b.src ? [b.src] : [] });
    for (const p of doc.projects) { const ch = index(p).ch; for (const t of p.tasks) {
      if (!t.name.trim() || ch.has(t.id)) continue; const key = libKey(t); let e = m.get(key);
      if (!e) m.set(key, e = { key, name: t.name.trim(), dur: t.dur, moyen: t.moyen && t.dur > 0, notes: '', src: [], n: 0, hidden: false });
      e.n++; if (t.notes) e.notes = t.notes; if (!e.src.includes(p.name)) e.src.push(p.name);
    } }
    return [...m.values()].sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
  }
  function suggest(list, text, max) {
    const q = plain(text), w = q.split(' ').filter(Boolean), out = [];
    for (const e of list) { if (e.hidden) continue; const s = plain(e.name); if (!w.every(x => s.includes(x))) continue; out.push([s === q ? 0 : s.startsWith(q) ? 1 : w.every(x => (' ' + s).includes(' ' + x)) ? 2 : 3, e]); }
    return out.map((x, i) => [x[0], i, x[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max || 8).map(x => x[2]);
  }
  /* Garde en mémoire les activités qui disparaissent entre deux états du planning */
  function archive(before, after) {
    const ids = new Set(after.projects.flatMap(p => p.tasks.map(t => t.id))), have = new Set(after.library.map(libKey));
    for (const p of before.projects) for (const t of p.tasks) if (!ids.has(t.id) && !kids(p, t.id).length && t.name.trim() && !have.has(libKey(t))) {
      have.add(libKey(t)); after.library.push({ name: t.name.trim(), dur: t.dur, moyen: t.moyen && t.dur > 0, notes: t.notes, src: p.name, hidden: false });
    }
  }

  /* ----- résolution automatique des conflits -----
     Place les activités une à une. Une activité n'est jamais avancée ; celles qui sont commencées ou passées ne bougent pas.
     order : identifiants de projets du plus au moins prioritaire, ou rien pour respecter l'ordre actuel des dates. */
  function resolve(cal, doc, { order, from } = {}) {
    from = from ?? today(); const G = all(doc), ix = index(G), before = new Map(), busy = closuresOf(doc).map(c => ({ ...c, p: null })), own = new Map(), done = new Set(), todo = [], rank = new Map();
    doc.projects.forEach((p, k) => { const i = order ? order.indexOf(p.id) : -1; for (const t of p.tasks) { own.set(t.id, p); rank.set(t.id, i < 0 ? 1e6 + k : i); } });
    if (order) for (const t of topo(G).reverse()) for (const id of deps(ix, t)) rank.set(id, Math.min(rank.get(id), rank.get(t.id)));   // ce qu'attend un projet prioritaire devient prioritaire
    const setMacro = u => { const c = ix.ch.get(u.id), a = Math.min(...c.map(S)), b = Math.max(...c.map(t => E(cal, t))); u.start = toISO(a); u.dur = Math.max(1, cal.count(a, b)); };
    for (const t of G.tasks) { before.set(t.id, t.start); if (ix.ch.has(t.id)) continue; if (t.done > 0 || S(t) < from) { done.add(t.id); if (t.moyen && t.dur) busy.push({ p: own.get(t.id), start: S(t), end: E(cal, t) }); } else todo.push(t); }
    const placed = id => ix.ch.has(id) ? ix.ch.get(id).every(c => done.has(c.id)) : done.has(id);
    const ready = t => { const u = ix.up(t); return t.preds.concat(u ? u.preds : []).every(l => !ix.by.has(l.id) || placed(l.id)); };
    for (;;) {
      let best = null;
      for (const t of todo) { if (!ready(t)) continue; const { min } = earliest(cal, G, t, ix), s = Math.max(cal.next(S(t)), min ?? -Infinity), r = rank.get(t.id), k = order ? [r, s] : [s, r]; if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && k[1] < best.k[1])) best = { t, s, k }; }
      if (!best) break; const { t } = best, p = own.get(t.id); let s = best.s;
      if (t.moyen && t.dur) { for (let again = true; again;) { again = false; const e = cal.end(s, t.dur); for (const b of busy) if (b.p !== p && b.start <= e && s <= b.end) { s = cal.next(b.end + 1); again = true; break; } } busy.push({ p, start: s, end: cal.end(s, t.dur) }); }
      t.start = toISO(s); done.add(t.id); todo.splice(todo.indexOf(t), 1); const u = ix.up(t); if (u) setMacro(u);
    }
    propagate(cal, G);
    return doc.projects.flatMap(p => p.tasks.filter(t => t.start !== before.get(t.id)).map(t => ({ p, t, from: before.get(t.id), to: t.start })));
  }

  /* ----- marge et chemin critique -----
     Marge : de combien de jours ouvrés une activité peut glisser sans décaler la fin du projet. */
  function endIfLate(cal, p, G, id, n) {
    const q = { tasks: G.tasks.map(t => ({ ...t })) }, set = new Set([id]), own = new Set(p.tasks.map(t => t.id)); kids(q, id).forEach(c => set.add(c.id));
    for (const t of q.tasks) if (set.has(t.id)) t.start = toISO(cal.add(S(t), n)); propagate(cal, q); return span(cal, { tasks: q.tasks.filter(t => own.has(t.id)) }).end;
  }
  /* Activités à recalculer : celles du projet et, s'il y a des liens entre projets, tout le planning */
  const scope = (p, doc) => doc && all(doc).tasks.some(t => t.preds.length && t.preds.some(l => !p.tasks.some(x => x.id === l.id)) && p.tasks.includes(t)) ? all(doc) : p;
  function slack(cal, p, id, doc, max) { const G = scope(p, doc), e = span(cal, p).end; let lo = 0, hi = 1; max = max || 250; while (hi <= max && endIfLate(cal, p, G, id, hi) <= e) { lo = hi; hi *= 2; } if (hi > max) return max; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (endIfLate(cal, p, G, id, m) <= e) lo = m; else hi = m; } return lo; }
  function critical(cal, p, doc) { const out = new Set(), s = span(cal, p); if (!s) return out; const G = scope(p, doc); for (const t of p.tasks) if ((t.dur === 0 && E(cal, t) === s.end) || endIfLate(cal, p, G, t.id, 1) > s.end) out.add(t.id); return out; }

  /* ----- taux d'occupation du moyen sur des périodes [début, fin] ----- */
  function usage(cal, doc, periods) {
    const bk = bookings(cal, doc), cl = closuresOf(doc);
    return periods.map(([a, b]) => {
      const by = new Map(); let free = 0, used = 0;
      const B = bk.filter(x => x.start <= b && a <= x.end), C = cl.filter(x => x.start <= b && a <= x.end);
      for (let d = a; d <= b; d++) { if (!cal.isWork(d) || C.some(c => c.start <= d && d <= c.end)) continue; free++; const ps = new Set(B.filter(x => x.start <= d && d <= x.end).map(x => x.p)); if (ps.size) used++; ps.forEach(p => by.set(p.id, (by.get(p.id) || 0) + 1)); }
      return { a, b, free, used, rate: free ? used / free : null, by };
    });
  }

  /* ----- modèles de projet : les dates deviennent des décalages en jours ouvrés ----- */
  function cleanTemplate(m) {
    if (!m || !arr(m.tasks).length || !str(m.name, '').trim()) return null;
    const p = { tasks: arr(m.tasks).map(t => ({ id: str(t.id, ''), name: str(t.name, ''), off: Math.min(5000, Math.max(0, Math.round(+t.off) || 0)), dur: Math.min(2000, Math.max(0, Math.round(+t.dur) || 0)), moyen: !!t.moyen, notes: str(t.notes, ''), parent: str(t.parent, ''), preds: arr(t.preds).map(l => ({ id: str(l.id, ''), type: l.type === 'SS' ? 'SS' : 'FS', lag: Math.min(5000, Math.max(-5000, Math.round(+l.lag) || 0)) })) })) };
    tidy(p); return { id: str(m.id, uid()), name: str(m.name, '').trim(), color: Number.isInteger(m.color) ? m.color : 0, ...(m.kind === 'act' ? { kind: 'act' } : {}), tasks: p.tasks };
  }
  function toTemplate(cal, p, id) { const s = span(cal, p); return cleanTemplate({ id, name: p.name, color: p.color, tasks: p.tasks.map(t => ({ ...t, off: shift(cal, cal.next(s.start), cal.next(S(t))) })) }); }
  /* modèle d'une activité, ou d'une macro-activité avec ses sous-activités ; les liens vers le reste du projet n'en font pas partie */
  function toActTemplate(cal, p, t, id) {
    const l = [t, ...kids(p, t.id)], has = new Set(l.map(x => x.id)), s = cal.next(Math.min(...l.map(S)));
    return cleanTemplate({ id, name: t.name, kind: 'act', tasks: l.map(x => ({ ...x, parent: x === t ? '' : t.id, preds: x.preds.filter(k => has.has(k.id)), off: shift(cal, s, cal.next(S(x))) })) });
  }
  const tplDays = m => Math.max(...m.tasks.map(t => t.off + t.dur)) - Math.min(...m.tasks.map(t => t.off));
  function fromTemplate(cal, m, name, start, color) {
    const ids = new Map(m.tasks.map(t => [t.id, uid()])), a = cal.next(start);
    const p = { id: uid(), name, photo: '', color, tasks: m.tasks.map(t => ({ id: ids.get(t.id), name: t.name, start: toISO(cal.add(a, t.off)), dur: t.dur, moyen: t.moyen, done: 0, notes: t.notes, parent: ids.get(t.parent) || '', preds: t.preds.map(l => ({ ...l, id: ids.get(l.id) })) })) };
    tidy(p); propagate(cal, p); return p;
  }
  const mkT = (id, name, color, list) => cleanTemplate({ id, name, color, tasks: list.map(([n, dur, moyen, pre, parent], i) => ({ id: 'k' + i, name: n, dur, moyen: !!moyen, off: 0, parent: parent == null ? '' : 'k' + parent, preds: (pre || []).map(x => ({ id: 'k' + x, type: 'FS', lag: 0 })) })) });
  const builtin = () => [
    mkT('std-essais', 'Campagne d’essais', 3, [['Définition du besoin', 3], ['Préparation des pièces', 5, 0, [0]], ['Essais', 1, 0, [1]], ['Montage et réglages', 2, 1, [], 2], ['Essais', 5, 1, [3], 2], ['Démontage', 1, 1, [4], 2], ['Analyse des résultats', 4, 0, [2]], ['Rapport', 3, 0, [6]], ['Clôture', 0, 0, [7]]]),
    mkT('std-dev', 'Développement de produit', 1, [['Cahier des charges', 5], ['Conception', 1, 0, [0]], ['Étude préliminaire', 5, 0, [], 1], ['Conception détaillée', 10, 0, [2], 1], ['Revue de conception', 0, 0, [1]], ['Prototype', 10, 0, [4]], ['Essais de validation', 5, 1, [5]], ['Corrections', 5, 0, [6]], ['Essais finaux', 3, 1, [7]], ['Mise en production', 0, 0, [8]]]),
    mkT('std-serie', 'Production d’une série', 5, [['Approvisionnement', 10], ['Préparation de la machine', 1, 1, [0]], ['Pièce type et contrôle', 1, 1, [1]], ['Production', 8, 1, [2]], ['Contrôle final', 2, 0, [3]], ['Livraison', 0, 0, [4]]])
  ];

  /* ----- journal : décrit en une phrase ce qui a changé entre deux états ----- */
  const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], dateFr = iso => { const p = parts(fromISO(iso)); return (p.d === 1 ? '1er' : p.d) + ' ' + MO[p.m] + ' ' + p.y; };
  function describe(a, b) {
    const out = [], q = t => `« ${t.name || 'Sans nom'} »`, where = new Map([...a.projects, ...b.projects].flatMap(p => p.tasks.map(t => [t.id, [p, t]]))), far = (id, p) => { const x = where.get(id); return !x ? '« ? »' : q(x[1]) + (x[0].id !== p.id ? ` (${x[0].name})` : ''); }, live = new Set(b.projects.flatMap(p => p.tasks.map(t => t.id))), pa = new Map(a.projects.map(p => [p.id, p])), pb = new Map(b.projects.map(p => [p.id, p])), moved = []; let pid = '', tid = '';
    const say = (s, p, t) => { out.push(s); if (p && !pid) pid = p.id; if (t && !tid) tid = t.id; }, n = (k, s) => k + ' ' + s + (k > 1 ? 's' : '');
    for (const p of b.projects) if (!pa.has(p.id)) say(`Projet ${q(p)} créé${p.tasks.length ? ` avec ${n(p.tasks.length, 'activité')}` : ''}`, p);
    for (const p of a.projects) if (!pb.has(p.id)) say(`Projet ${q(p)} supprimé`);
    for (const p of b.projects) {
      const o = pa.get(p.id); if (!o) continue; const ta = new Map(o.tasks.map(t => [t.id, t])), tb = new Map(p.tasks.map(t => [t.id, t])), by = id => (tb.get(id) || ta.get(id) || { name: '' }), hasKids = new Set(p.tasks.map(t => t.parent));
      if (o.name !== p.name) say(`Projet ${q(o)} renommé ${q(p)}`, p); if (o.color !== p.color) say(`Couleur du projet ${q(p)} changée`, p); if ((o.photo || '') !== (p.photo || '')) say(`Photo du projet ${q(p)} ${p.photo ? 'changée' : 'retirée'}`, p);
      for (const t of p.tasks) if (!ta.has(t.id)) say(`${q(t)} ajoutée`, p, t);
      for (const t of o.tasks) if (!tb.has(t.id)) say(`${q(t)} supprimée`, p);
      for (const t of topo(p)) {
        const u = ta.get(t.id); if (!u) continue; const mac = hasKids.has(t.id);
        if (u.name !== t.name) say(`${q(u)} renommée ${q(t)}`, p, t);
        if (!mac) { if (u.dur !== t.dur) say(`Durée de ${q(t)} : ${n(u.dur, 'jour')} → ${n(t.dur, 'jour')}`, p, t); if (u.moyen !== t.moyen) say(`${q(t)} ${t.moyen ? 'occupe' : 'n’occupe plus'} ${b.resource.name}`, p, t); if (u.done !== t.done) say(`Avancement de ${q(t)} : ${u.done} % → ${t.done} %`, p, t); if (u.start !== t.start) moved.push([p, t, u.start]); }
        if (u.notes !== t.notes) say(`Notes de ${q(t)} modifiées`, p, t);
        if ((u.parent || '') !== (t.parent || '')) say(t.parent ? `${q(t)} rangée dans ${q(by(t.parent))}` : `${q(t)} sortie de sa macro-activité`, p, t);
        for (const l of t.preds) { const k = u.preds.find(x => x.id === l.id); if (!k) say(`Lien ajouté : ${far(l.id, p)} → ${q(t)}`, p, t); else if (k.type !== l.type || k.lag !== l.lag) say(`Lien ${far(l.id, p)} → ${q(t)} modifié`, p, t); }
        for (const l of u.preds) if (live.has(l.id) && !t.preds.some(x => x.id === l.id)) say(`Lien retiré : ${far(l.id, p)} → ${q(t)}`, p, t);
      }
    }
    if (moved.length) { if (moved.length > 1) { const o = new Map(topo(all(b)).map((t, i) => [t.id, i])); moved.sort((x, y) => o.get(x[1].id) - o.get(y[1].id)); const m = new Set(moved.map(x => x[1].id)), i = moved.findIndex(x => !x[1].preds.some(l => m.has(l.id))); if (i > 0) moved.unshift(moved.splice(i, 1)[0]); } const [p, t, from] = moved[0]; if (!out.length) say(`${q(t)} déplacée du ${dateFr(from)} au ${dateFr(t.start)}${moved.length > 1 ? `, ${n(moved.length - 1, 'autre')} décalée${moved.length > 2 ? 's' : ''}` : ''}`, p, t); else out.push(`${n(moved.length, 'activité')} décalée${moved.length > 1 ? 's' : ''}`); }
    if (a.resource.name !== b.resource.name) say(`Moyen renommé ${q(b.resource)}`); if ((a.resource.photo || '') !== (b.resource.photo || '')) say('Photo du moyen modifiée'); if ((a.resource.logo || '') !== (b.resource.logo || '')) say(b.resource.logo ? 'Logo changé' : 'Logo d’origine rétabli'); else if ((a.resource.brand !== false) !== (b.resource.brand !== false)) say(`Nom « PlanWil » ${b.resource.brand ? 'affiché' : 'masqué'} à côté du logo`);
    if (JSON.stringify(a.resource.closures) !== JSON.stringify(b.resource.closures)) say('Indisponibilités du moyen modifiées');
    if (a.settings.workdays.join() !== b.settings.workdays.join() || a.settings.holidays !== b.settings.holidays) say('Semaine de travail modifiée'); if (!!a.settings.outlook !== !!b.settings.outlook) say(`Synchronisation Outlook ${b.settings.outlook ? 'activée' : 'désactivée'}`);
    for (const m of b.templates) if (!a.templates.some(x => x.id === m.id)) say(`Modèle ${q(m)} enregistré`); for (const m of a.templates) if (!b.templates.some(x => x.id === m.id)) say(`Modèle ${q(m)} supprimé`);
    if (!out.length) { if (JSON.stringify(a.templates) !== JSON.stringify(b.templates)) say('Modèle mis à jour'); else if (JSON.stringify(a.library) !== JSON.stringify(b.library)) say('Activités enregistrées modifiées'); else say('Ordre modifié'); }
    const text = out.slice(0, 4).join(' ; ') + (out.length > 4 ? ` ; et ${n(out.length - 4, 'autre')} changement${out.length > 5 ? 's' : ''}` : ''); return { text: text.slice(0, 400), p: pid, t: tid };
  }

  /* ----- agenda : événements sur la journée entière (end exclu) ----- */
  function agenda(cal, doc) {
    const bad = new Set(conflicts(cal, doc).flatMap(c => c.b ? [c.a.t.id, c.b.t.id] : [c.a.t.id])), out = [];
    for (const p of doc.projects) { const ix = index(p); for (const t of p.tasks) { if (ix.ch.has(t.id)) continue; const u = ix.up(t), e = E(cal, t), moyen = t.moyen && t.dur > 0;
      out.push({ id: t.id, start: t.start, end: toISO(e + 1), title: `${moyen ? doc.resource.name + ' : ' : ''}${p.name} - ${t.name || 'Sans nom'}${t.dur ? '' : ' (jalon)'}`, project: p.name, moyen, body: [`Projet : ${p.name}`, u && `Macro-activité : ${u.name}`, t.dur ? `Durée : ${t.dur} jour${t.dur > 1 ? 's' : ''} ouvré${t.dur > 1 ? 's' : ''}` : 'Jalon', `Avancement : ${t.done} %`, bad.has(t.id) && 'CONFLIT sur ' + doc.resource.name, t.notes && '\n' + t.notes].filter(Boolean).join('\n') }); } }
    for (const c of closuresOf(doc)) out.push({ id: c.c.id, start: toISO(c.start), end: toISO(c.end + 1), title: `${doc.resource.name} : indisponible${c.c.label ? ' - ' + c.c.label : ''}`, project: '', moyen: true, body: '' });
    return out.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1);
  }
  function ics(events, name, now) {
    const esc = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), d = s => s.replace(/-/g, ''), enc = new TextEncoder();
    const fold = l => { let o = '', n = 0; for (const ch of l) { const k = enc.encode(ch).length; if (n + k > 74) { o += '\r\n '; n = 1; } o += ch; n += k; } return o; };
    const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlanWil//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(name)];
    for (const e of events) L.push('BEGIN:VEVENT', 'UID:' + e.id + '@planwil', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d(e.start), 'DTEND;VALUE=DATE:' + d(e.end), 'SUMMARY:' + esc(e.title), ...(e.body ? ['DESCRIPTION:' + esc(e.body)] : []), ...(e.project ? ['CATEGORIES:' + esc(e.project)] : []), 'TRANSP:' + (e.moyen ? 'OPAQUE' : 'TRANSPARENT'), 'END:VEVENT');
    return L.concat('END:VCALENDAR', '').map(fold).join('\r\n');
  }

  function sample() {
    const d = emptyDoc(), cal = calendar(d.settings), t0 = cal.next(today() - dow(today()));
    d.resource.name = 'Machine';
    const mk = (name, color, offset, list) => {
      const p = { id: uid(), name, photo: '', color, tasks: [] };
      list.forEach(([n, dur, moyen, done, pre, notes]) => p.tasks.push({ id: uid(), name: n, start: toISO(cal.add(t0, offset)), dur, moyen: !!moyen, done: done || 0, notes: notes || '', parent: '', preds: (pre || []).map(i => ({ id: p.tasks[i].id, type: 'FS', lag: 0 })) }));
      propagate(cal, p); d.projects.push(p);
    };
    mk('Pompe A200', 0, 0, [['Cahier des charges', 4, 0, 100], ['Conception', 8, 0, 25, [0]], ['Fabrication du prototype', 10, 0, 0, [1]], ['Montage sur la machine', 2, 1, 0, [2]], ['Essais de performance', 8, 1, 0, [3], 'Courbes débit / pression à 3 vitesses.'], ['Analyse des résultats', 5, 0, 0, [4]], ['Validation', 0, 0, 0, [5]]]);
    mk('Vanne V12', 1, 5, [['Préparation des pièces', 6, 0, 50], ['Essais d’étanchéité', 9, 1, 0, [0]], ['Rapport d’essais', 4, 0, 0, [1]], ['Livraison client', 0, 0, 0, [2]]]);
    const v = d.projects[1], [prep, ess, rap, liv] = v.tasks, mac = { ...structuredClone(ess), id: uid(), name: 'Campagne d’étanchéité', moyen: false };
    ess.preds = []; ess.parent = rap.parent = mac.id; liv.preds = [{ id: mac.id, type: 'FS', lag: 0 }]; v.tasks = [prep, mac, ess, rap, liv]; propagate(cal, v);
    mk('Moteur M3', 2, 16, [['Étude d’interface', 5, 0, 0], ['Rodage', 6, 1, 0, [0]], ['Essais d’endurance', 12, 1, 0, [1]], ['Démontage et expertise', 4, 0, 0, [2]]]);
    const mo = d.projects[2], [etu, rod, end, dem] = mo.tasks, camp = { ...structuredClone(rod), id: uid(), name: 'Essais moteur', moyen: false };
    rod.preds = []; rod.parent = end.parent = camp.id; dem.preds = [{ id: camp.id, type: 'FS', lag: 0 }]; mo.tasks = [etu, camp, rod, end, dem]; propagate(cal, mo);
    const last = bookings(cal, d).slice(-1)[0], m = cal.next(last.end + 3);
    d.resource.closures.push({ id: uid(), label: 'Étalonnage annuel', start: toISO(m), end: toISO(cal.add(m, 4)) });
    return d;
  }

  const api = { fromISO, toISO, dow, parts, today, isoWeek, frHolidays, calendar, uid, emptyDoc, normalize, topo, wouldLoop, hasLoop, blocked, all, kids, tidy, tidyDoc, shift, successors, startForEnd, S, E, linkMin, earliest, propagate, span, progress, bookings, closuresOf, conflicts, nextFree, plain, libKey, library, suggest, archive, resolve, slack, critical, usage, toTemplate, toActTemplate, tplDays, fromTemplate, builtin, describe, agenda, ics, sample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(this);
