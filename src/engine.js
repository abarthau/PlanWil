/* Planwil – moteur de planification (aucune dépendance à l'interface).
   Les dates sont des numéros de jour entiers (jours depuis le 01/01/1970). */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const fromISO = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / DAY) : null; };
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
  const emptyDoc = () => ({ format: 'planwil', version: 1, resource: { name: 'Moyen partagé', photo: '', closures: [] },
    settings: { workdays: [0, 1, 2, 3, 4], holidays: true }, library: [], projects: [] });

  /* Photo : petite image intégrée au planning, ou rien */
  const photo = s => typeof s === 'string' && s.length < 90000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';

  /* Remet d'aplomb un document lu sur disque. Lève une erreur s'il n'est pas reconnaissable. */
  function normalize(raw) {
    if (!raw || raw.format !== 'planwil' || !Array.isArray(raw.projects)) throw new Error('Ce fichier n’est pas un planning Planwil.');
    if (raw.version > 1) throw new Error('Ce planning a été créé avec une version plus récente de Planwil.');
    const doc = emptyDoc(), r = raw.resource || {}, s = raw.settings || {};
    doc.resource.name = String(r.name || doc.resource.name);
    doc.resource.photo = photo(r.photo);
    doc.resource.closures = (r.closures || []).filter(c => fromISO(c.start) != null && fromISO(c.end) != null)
      .map(c => ({ id: c.id || uid(), label: String(c.label || ''), start: c.start, end: c.end < c.start ? c.start : c.end }));
    if (Array.isArray(s.workdays)) { const w = s.workdays.filter(x => x >= 0 && x <= 6); if (w.length) doc.settings.workdays = w; }
    doc.settings.holidays = s.holidays !== false;
    const seen = new Set();
    for (const b of Array.isArray(raw.library) ? raw.library : []) {
      const e = { name: String(b.name || '').trim(), dur: Math.min(2000, Math.max(0, Math.round(+b.dur) || 0)), moyen: !!b.moyen, notes: String(b.notes || ''), src: String(b.src || ''), hidden: !!b.hidden };
      if (e.name && !seen.has(libKey(e))) { seen.add(libKey(e)); doc.library.push(e); }
    }
    doc.library.sort((a, b) => libKey(a) < libKey(b) ? -1 : 1);
    const t0 = toISO(today());
    doc.projects = raw.projects.map((p, i) => ({ id: p.id || uid(), name: String(p.name || 'Projet'), photo: photo(p.photo), color: Number.isInteger(p.color) ? p.color : i, ...(Number.isFinite(p.ord) ? { ord: p.ord } : {}),
      tasks: (p.tasks || []).map(t => ({ id: t.id || uid(), name: String(t.name || ''), start: fromISO(t.start) != null ? t.start : t0,
        dur: Math.min(2000, Math.max(0, Math.round(+t.dur) || 0)), moyen: !!t.moyen, done: Math.min(100, Math.max(0, +t.done || 0)), notes: String(t.notes || ''), parent: String(t.parent || ''), ...(Number.isFinite(t.ord) ? { ord: t.ord } : {}),
        preds: (t.preds || []).map(l => ({ id: l.id, type: l.type === 'SS' ? 'SS' : 'FS', lag: Math.round(+l.lag) || 0 })) })) }));
    doc.projects.forEach(tidy);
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
  /* Remet un projet d'aplomb : un seul niveau, liens valides, sous-activités rangées sous leur macro */
  function tidy(p) {
    const by = new Map(p.tasks.map(t => [t.id, t])), up = new Map(p.tasks.map(t => [t.id, t.parent && by.has(t.parent) ? t.parent : '']));
    for (const t of p.tasks) { let r = up.get(t.id); const seen = new Set([t.id]); while (r && up.get(r) && !seen.has(r)) { seen.add(r); r = up.get(r); } t.parent = r && seen.has(r) ? '' : r; }
    for (const t of p.tasks) t.preds = t.preds.filter((l, i, a) => by.has(l.id) && l.id !== t.id && l.id !== t.parent && by.get(l.id).parent !== t.id && a.findIndex(x => x.id === l.id) === i);
    const o = topo(p); if (o.length < p.tasks.length) { const ok = new Set(o); p.tasks.forEach(t => { if (!ok.has(t)) t.preds = []; }); if (hasLoop(p)) p.tasks.forEach(t => { t.preds = []; }); }
    const ch = index(p).ch; p.tasks = p.tasks.filter(t => !t.parent).flatMap(t => [t, ...(ch.get(t.id) || [])]);
  }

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
  function earliest(cal, p, t) {
    let min = null, by = null; const u = t.parent && p.tasks.find(x => x.id === t.parent);
    for (const l of u ? t.preds.concat(u.preds) : t.preds) { const q = p.tasks.find(x => x.id === l.id); if (!q) continue; const m = linkMin(cal, q, t, l); if (min == null || m > min) { min = m; by = q; } }
    return { min, by };
  }
  /* Nombre signé de jours ouvrés entre deux jours ouvrés */
  const shift = (cal, a, b) => b >= a ? cal.count(a, b) - 1 : 1 - cal.count(b, a);
  /* Repousse les successeurs qui ne respectent plus leurs liens ; n'avance jamais rien (sauf tighten). */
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
      let s = cal.next(S(t)); const { min } = earliest(cal, p, t), u = ix.up(t);
      if (tighten && t.done === 0) {
        if (t.preds.length) s = min;
        else if (u && u.preds.length) { const m = earliest(cal, p, u).min, f = first.get(u.id); if (m != null && m < f) s = cal.add(s, shift(cal, f, m)); }   // le groupe avance d'un bloc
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

  function sample() {
    const d = emptyDoc(), cal = calendar(d.settings), t0 = cal.next(today() - dow(today()));
    d.resource.name = 'Banc d’essai';
    const mk = (name, color, offset, list) => {
      const p = { id: uid(), name, photo: '', color, tasks: [] };
      list.forEach(([n, dur, moyen, done, pre, notes]) => p.tasks.push({ id: uid(), name: n, start: toISO(cal.add(t0, offset)), dur, moyen: !!moyen, done: done || 0, notes: notes || '', parent: '', preds: (pre || []).map(i => ({ id: p.tasks[i].id, type: 'FS', lag: 0 })) }));
      propagate(cal, p); d.projects.push(p);
    };
    mk('Pompe A200', 0, 0, [['Cahier des charges', 4, 0, 100], ['Conception', 8, 0, 25, [0]], ['Fabrication du prototype', 10, 0, 0, [1]], ['Montage sur le banc', 2, 1, 0, [2]], ['Essais de performance', 8, 1, 0, [3], 'Courbes débit / pression à 3 vitesses.'], ['Analyse des résultats', 5, 0, 0, [4]], ['Validation', 0, 0, 0, [5]]]);
    mk('Vanne V12', 2, 5, [['Préparation des pièces', 6, 0, 50], ['Essais d’étanchéité', 9, 1, 0, [0]], ['Rapport d’essais', 4, 0, 0, [1]], ['Livraison client', 0, 0, 0, [2]]]);
    const v = d.projects[1], [prep, ess, rap, liv] = v.tasks, mac = { ...structuredClone(ess), id: uid(), name: 'Campagne d’étanchéité', moyen: false };
    ess.preds = []; ess.parent = rap.parent = mac.id; liv.preds = [{ id: mac.id, type: 'FS', lag: 0 }]; v.tasks = [prep, mac, ess, rap, liv]; propagate(cal, v);
    mk('Moteur M3', 3, 16, [['Étude d’interface', 5, 0, 0], ['Rodage', 6, 1, 0, [0]], ['Essais d’endurance', 12, 1, 0, [1]], ['Démontage et expertise', 4, 0, 0, [2]]]);
    const last = bookings(cal, d).slice(-1)[0], m = cal.next(last.end + 3);
    d.resource.closures.push({ id: uid(), label: 'Étalonnage annuel', start: toISO(m), end: toISO(cal.add(m, 4)) });
    return d;
  }

  const api = { fromISO, toISO, dow, parts, today, isoWeek, frHolidays, calendar, uid, emptyDoc, normalize, topo, wouldLoop, hasLoop, kids, tidy, shift, successors, startForEnd, S, E, linkMin, earliest, propagate, span, progress, bookings, closuresOf, conflicts, nextFree, plain, libKey, library, suggest, archive, sample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(this);
