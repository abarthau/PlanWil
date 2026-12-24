/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   PlanWil – moteur de planification (aucune dépendance à l'interface).
   Les dates sont des numéros de jour entiers (jours depuis le 01/01/1970) ; dans le planning enregistré, des textes « AAAA-MM-JJ ».
   Utilisé par l'interface (window.Engine) et par les tests Node (require).

   Plan : dates et calendrier (jours ouvrés, fériés) · planning vide et contrôle d'un fichier (normalize)
     · hiérarchie (macro-activités) et jalons · liens, ordre de calcul et dates au plus tôt · réservations du moyen,
     indisponibilités et conflits · configurations du moyen · liste collée depuis un tableur · base d'activités
     · résolution automatique des conflits · marge et chemin critique · taux d'occupation · modèles · journal · agenda .ics */
(function (root) {
  'use strict';
  // Texte mis en forme (texte.js) : dans le navigateur il est déjà chargé, sous Node on le charge.
  const Txt = typeof require === 'function' ? require('./texte.js') : Rich;
  // Une journée en millisecondes.
  const DAY = 86400000;
  /* Seules les vraies dates de 1990 à 2199 sont acceptées : une date absurde ferait parcourir des milliers d'années jour par jour */
  const fromISO = s => { const m = typeof s === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (!m || m[1] < 1990 || m[1] > 2199) return null; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? Math.round(d / DAY) : null; };
  // Numéro de jour → date « AAAA-MM-JJ ».
  const toISO = d => new Date(d * DAY).toISOString().slice(0, 10);
  // Jour de la semaine, 0 pour lundi.
  const dow = d => (((d + 3) % 7) + 7) % 7;           // 0 = lundi
  // Année, mois (0 à 11) et jour d'un numéro de jour.
  const parts = d => { const t = new Date(d * DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() }; };
  // Aujourd'hui, en numéro de jour (heure locale).
  const today = () => { const n = new Date(); return Math.round(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY); };
  // Numéro de semaine ISO (celle qui contient le jeudi).
  const isoWeek = d => { const th = d - dow(d) + 3; const y = parts(th).y; return 1 + Math.floor((th - Math.round(Date.UTC(y, 0, 1) / DAY)) / 7); };

  // Calendriers de jours fériés proposés. Sources : Code du travail (France, et droit local d'Alsace-Moselle), SPF Emploi (Belgique), guichet.public.lu (Luxembourg), loi genevoise sur les jours fériés (Genève).
  // Les jours de remplacement (férié tombant un week-end) dépendent de l'employeur : ils se saisissent dans « Autres jours non travaillés ».
  const HCALS = { fr: 'France', 'fr-am': 'France, Alsace-Moselle', be: 'Belgique', lu: 'Luxembourg', 'ch-ge': 'Suisse, canton de Genève' };
  // Jours fériés déjà calculés, par calendrier et par année.
  const holCache = {};
  // Jours fériés d'une année pour un calendrier (Pâques et ses fêtes mobiles comprises) : numéro de jour → nom.
  function holidaysOf(cal, y) {
    const key = cal + y; if (holCache[key]) return holCache[key];
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    const E = Math.round(Date.UTC(y, mo - 1, da) / DAY), D = (mm, dd) => Math.round(Date.UTC(y, mm - 1, dd) / DAY), s9 = D(9, 1), jeune = s9 + (6 - dow(s9) + 7) % 7 + 4;   // jeudi qui suit le premier dimanche de septembre
    const fr = [[D(1, 1), 'Jour de l’an'], [E + 1, 'Lundi de Pâques'], [D(5, 1), 'Fête du Travail'], [D(5, 8), 'Victoire 1945'], [E + 39, 'Ascension'], [E + 50, 'Lundi de Pentecôte'], [D(7, 14), 'Fête nationale'], [D(8, 15), 'Assomption'], [D(11, 1), 'Toussaint'], [D(11, 11), 'Armistice 1918'], [D(12, 25), 'Noël']];
    const L = { fr, 'fr-am': [...fr, [E - 2, 'Vendredi saint'], [D(12, 26), 'Saint-Étienne']],
      be: [[D(1, 1), 'Nouvel An'], [E + 1, 'Lundi de Pâques'], [D(5, 1), 'Fête du Travail'], [E + 39, 'Ascension'], [E + 50, 'Lundi de Pentecôte'], [D(7, 21), 'Fête nationale'], [D(8, 15), 'Assomption'], [D(11, 1), 'Toussaint'], [D(11, 11), 'Armistice'], [D(12, 25), 'Noël']],
      lu: [[D(1, 1), 'Nouvel An'], [E + 1, 'Lundi de Pâques'], [D(5, 1), 'Fête du Travail'], [D(5, 9), 'Journée de l’Europe'], [E + 39, 'Ascension'], [E + 50, 'Lundi de Pentecôte'], [D(6, 23), 'Fête nationale'], [D(8, 15), 'Assomption'], [D(11, 1), 'Toussaint'], [D(12, 25), 'Noël'], [D(12, 26), 'Saint-Étienne']],
      'ch-ge': [[D(1, 1), 'Nouvel An'], [E - 2, 'Vendredi saint'], [E + 1, 'Lundi de Pâques'], [E + 39, 'Ascension'], [E + 50, 'Lundi de Pentecôte'], [D(8, 1), 'Fête nationale'], [jeune, 'Jeûne genevois'], [D(12, 25), 'Noël'], [D(12, 31), 'Restauration de la République']] };
    const out = new Map(); for (const [x, n] of L[cal] || fr) out.set(x, out.has(x) ? out.get(x) + ' et ' + n : n); return holCache[key] = out;
  }
  const frHolidays = y => holidaysOf('fr', y);

  // Calendrier de travail : jours travaillés, fériés, ajout et retrait de jours ouvrés, fin d'une activité.
  function calendar(settings) {
    const wd = new Set(settings.workdays && settings.workdays.length ? settings.workdays : [0, 1, 2, 3, 4]);
    const hc = settings.holidays === false ? null : HCALS[settings.hcal] ? settings.hcal : 'fr', extra = new Map((settings.extra || []).map(x => [fromISO(x.d), x.label || 'Jour non travaillé']));
    const base = d => (hc && holidaysOf(hc, parts(d).y).get(d)) || extra.get(d), off = d => !wd.has(dow(d)) || !!base(d);
    // pont : un jour travaillé seul entre deux jours non travaillés, dont au moins un férié (ou ajouté)
    const bridge = d => !!settings.bridges && wd.has(dow(d)) && !base(d) && off(d - 1) && off(d + 1) && !!(base(d - 1) || base(d + 1));
    const hol = d => base(d) || (bridge(d) ? 'Pont' : undefined);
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

  // Identifiant court et unique (projet, tâche, lien…).
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  // Planning vide : moyen, réglages, base d'activités, modèles, projets.
  const emptyDoc = () => ({ format: 'planwil', version: 1, resource: { name: 'Moyen partagé', photo: '', logo: '', brand: true, closures: [], confs: [], chg: [] },
    settings: { workdays: [0, 1, 2, 3, 4], holidays: true, outlook: false, auto: { min: 10, keep: 20 } }, library: [], templates: [], projects: [] });

  /* Photo : petite image intégrée au planning, ou rien */
  const photo = s => typeof s === 'string' && s.length < 90000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';

  // arr : liste d'objets seulement ; str : texte ou valeur par défaut.
  const arr = x => Array.isArray(x) ? x.filter(o => o && typeof o === 'object') : [], str = (x, d) => typeof x === 'string' ? x || d : typeof x === 'number' ? String(x) : d;
  /* Remet d'aplomb un document lu sur disque : chaque valeur est ramenée au type attendu, car le fichier a pu être modifié ou abîmé. Lève une erreur s'il n'est pas reconnaissable. */
  /* Sauvegarde automatique : toutes les min minutes (0 : jamais), keep copies gardées */
  const autoOf = a => { const n = (v, lo, hi, d) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d; return { min: n(a && a.min, 0, 480, 10), keep: n(a && a.keep, 1, 200, 20) }; };
  // Contrôle un planning lu sur disque : chaque valeur est ramenée au type et aux limites attendus, ce qui est inconnu est retiré. Refuse un fichier qui n'est pas un planning ou d'une version plus récente.
  function normalize(raw) {
    if (!raw || raw.format !== 'planwil' || !Array.isArray(raw.projects)) throw new Error('Ce fichier n’est pas un planning PlanWil.');
    if (raw.version > 1) throw new Error('Ce planning a été créé avec une version plus récente de PlanWil.');
    const doc = emptyDoc(), r = raw.resource && typeof raw.resource === 'object' ? raw.resource : {}, s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    doc.resource.name = str(r.name, doc.resource.name);
    doc.resource.photo = photo(r.photo); doc.resource.logo = photo(r.logo); doc.resource.brand = r.brand !== false;
    doc.resource.closures = arr(r.closures).filter(c => fromISO(c.start) != null && fromISO(c.end) != null)
      .map(c => ({ id: str(c.id, uid()), label: str(c.label, ''), start: c.start, end: c.end < c.start ? c.start : c.end }));
    Object.assign(doc.resource, confsOf(r));
    if (Array.isArray(s.workdays)) { const w = [...new Set(s.workdays)].filter(x => Number.isInteger(x) && x >= 0 && x <= 6); if (w.length) doc.settings.workdays = w; }
    doc.settings.holidays = s.holidays !== false; if (HCALS[s.hcal]) doc.settings.hcal = s.hcal; if (s.bridges === true) doc.settings.bridges = true;
    if (Array.isArray(s.extra)) { const seen = new Set(); doc.settings.extra = s.extra.filter(x => x && typeof x === 'object' && fromISO(x.d) != null && !seen.has(x.d) && seen.add(x.d)).slice(0, 200).map(x => ({ d: x.d, label: str(x.label, '').replace(/\s+/g, ' ').trim().slice(0, 60) })).sort((a, b) => a.d < b.d ? -1 : 1); }
    doc.settings.outlook = s.outlook === true; doc.settings.auto = autoOf(s.auto);
    const seen = new Set();
    for (const b of arr(raw.library)) {
      const e = { name: str(b.name, '').trim(), dur: Math.min(2000, Math.max(0, Math.round(+b.dur) || 0)), moyen: !!b.moyen, notes: str(b.notes, ''), src: str(b.src, ''), hidden: !!b.hidden };
      if (e.name && !seen.has(libKey(e))) { seen.add(libKey(e)); doc.library.push(e); }
    }
    doc.library.sort((a, b) => libKey(a) < libKey(b) ? -1 : 1);
    doc.templates = arr(raw.templates).map(cleanTemplate).filter(Boolean).sort((a, b) => plain(a.name) < plain(b.name) ? -1 : plain(a.name) > plain(b.name) ? 1 : a.id < b.id ? -1 : 1);
    const t0 = toISO(today());
    doc.projects = arr(raw.projects).map((p, i) => ({ id: str(p.id, uid()), name: str(p.name, 'Projet'), photo: photo(p.photo), color: Number.isInteger(p.color) ? p.color : i, parent: str(p.parent, ''), ...(Number.isFinite(p.ord) ? { ord: p.ord } : {}), ...(typeof p.conf === 'string' && doc.resource.confs.some(c => c.id === p.conf) ? { conf: p.conf } : {}),
      tasks: arr(p.tasks).map(t => ({ id: str(t.id, uid()), name: str(t.name, ''), start: fromISO(t.start) != null ? t.start : t0,
        dur: Math.min(2000, Math.max(0, Math.round(+t.dur) || 0)), moyen: !!t.moyen, done: Math.min(100, Math.max(0, +t.done || 0)), notes: str(t.notes, ''), parent: str(t.parent, ''), ...milOf(t), ...(t.prov === true ? { prov: true } : {}), ...ignOf(t), ...(typeof t.conf === 'string' && doc.resource.confs.some(c => c.id === t.conf) ? { conf: t.conf, ...(typeof t.cfrom === 'string' && t.cfrom !== t.conf && doc.resource.confs.some(c => c.id === t.cfrom) ? { cfrom: t.cfrom } : {}) } : {}), ...(typeof t.who === 'string' && t.who.trim() ? { who: t.who.replace(/\s+/g, ' ').trim().slice(0, 80) } : {}), ...(Number.isFinite(t.prob) ? { prob: Math.min(100, Math.max(0, Math.round(t.prob))) } : {}), ...pointOf(t), ...(Number.isFinite(t.ord) ? { ord: t.ord } : {}),
        preds: arr(t.preds).map(l => ({ id: str(l.id, ''), type: l.type === 'SS' ? 'SS' : 'FS', lag: Math.min(5000, Math.max(-5000, Math.round(+l.lag) || 0)), ...(l.off === true ? { off: true } : {}) })) })) }));
    tidyDoc(doc);
    return doc;
  }

  /* ----- macro-activités -----
     Une activité qui a des sous-activités (champ parent, MAXL niveaux au plus) est une macro : ses dates, sa durée
     et son avancement découlent d'elles. Un lien posé sur une macro vaut pour tout ce qu'elle contient. */
  const MAXL = 5;
  // Sous-activités directes d'une macro-activité.
  const kids = (p, id) => p.tasks.filter(t => t.parent === id);
  /* tout ce que contient une macro, à tous les niveaux ; leaves : seulement les activités sans sous-activité */
  const desc = (p, id) => { const ch = index(p).ch, out = [], add = k => (ch.get(k) || []).forEach(t => { out.push(t); add(t.id); }); add(id); return out; };
  // Activités sans sous-activité contenues dans une macro.
  const leaves = (p, id) => { const ix = index(p), t = ix.by.get(id); return t && ix.ch.has(id) ? ix.leaves(t) : []; };
  // Macros qui contiennent t, de la plus proche à la plus haute.
  const ups = (p, t) => index(p).ups(t);           // macros qui contiennent t, de la plus proche à la plus haute
  // Niveau d'une activité : 1 pour le plus haut.
  const level = (p, t) => ups(p, t).length + 1;    // 1 : le plus haut
  // Nombre de niveaux sous une activité, elle comprise.
  const height = (p, id) => { const ch = index(p).ch, h = k => 1 + Math.max(0, ...(ch.get(k) || []).map(t => h(t.id))); return h(id); };   // nombre de niveaux, elle comprise
  /* ----- jalons : activités de durée 0, d'entrée (in : ce que le projet reçoit) ou de sortie (out : ce qu'il livre) -----
     Tant que le type n'est pas choisi (champ mil), il se déduit : sans prédécesseur, c'est une entrée.
     prob : probabilité de tenir la date, de 0 à 100 %, absente si elle n'est pas renseignée.
     sym : symbole, « :nom » pour un dessin fourni, sinon un emoji ou deux caractères. */
  /* commentaire d'avancement : pt = { t: texte, f: mise en forme, d: jour de la dernière revue, p: { t, f, d } texte de la revue précédente } */
  const onePoint = x => x && typeof x === 'object' && fromISO(x.d) != null ? { ...Txt.make(str(x.t, '').slice(0, Txt.MAX), x.f), d: x.d } : null, pointOf = t => { const a = onePoint(t.pt), b = a && onePoint(t.pt.p); return a ? { pt: b ? { ...a, p: b } : a } : {}; };
  // Met à jour le point d'avancement d'une activité, en gardant le précédent quand le jour change.
  function setPoint(t, text, day) { const o = t.pt, v = text && typeof text === 'object' ? Txt.make(text.t, text.f) : { t: String(text).trim().slice(0, Txt.MAX) }, old = o && (o.d === day || Txt.same(o, v) || !o.t ? o.p : { ...Txt.make(o.t, o.f), d: o.d }); t.pt = { ...v, d: day, ...(old ? { p: old } : {}) }; }
  // symOf : symbole de jalon accepté ; milOf : champs de jalon (entrée, sortie, symbole) contrôlés.
  const symOf = x => typeof x === 'string' && x.length <= 24 ? x.replace(/[\u0000-\u001f<>]/g, '').trim() : '', milOf = t => ({ ...(t.mil === 'in' || t.mil === 'out' ? { mil: t.mil } : {}), ...(symOf(t.sym) ? { sym: symOf(t.sym) } : {}) }), milKind = t => t.mil || (t.preds.length ? 'out' : 'in');
  /* ----- sous-projets : un projet peut en contenir d'autres (champ parent), sur un seul niveau ----- */
  const subs = (doc, p) => doc.projects.filter(q => q.parent === p.id), fam = (doc, p) => [p, ...subs(doc, p)];
  // Index d'un projet : tâches par identifiant, enfants, parents, feuilles. Recalculé à chaque appel, il reste simple et sûr.
  function index(p) {
    const by = new Map(p.tasks.map(t => [t.id, t])), ch = new Map();
    for (const t of p.tasks) if (t.parent && by.has(t.parent)) { if (!ch.has(t.parent)) ch.set(t.parent, []); ch.get(t.parent).push(t); }
    const up = t => t.parent ? by.get(t.parent) : undefined;
    return { by, ch, up, ups: t => { const o = []; for (let u = up(t); u && o.length < 50 && !o.includes(u); u = up(u)) o.push(u); return o; }, leaves: t => { const o = [], add = x => { for (const c of ch.get(x.id) || []) if (ch.has(c.id)) add(c); else o.push(c); }; add(t); return o; } };
  }
  // Ce dont dépendent les dates d'une activité : ses liens, ceux de ses macros, et ses sous-activités.
  function deps(ix, t) {                           // ce dont dépendent les dates d'une activité
    const out = t.preds.map(l => l.id); for (const u of ix.ups(t)) for (const l of u.preds) out.push(l.id);
    for (const c of ix.ch.get(t.id) || []) out.push(c.id); return out.filter(id => ix.by.has(id));
  }
  // Ordre de calcul des activités (tri topologique) ; s'arrête sur une boucle.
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
  // Le projet contient-il une boucle de liens ?
  const hasLoop = p => topo(p).length < p.tasks.length;
  /* Lier from → to créerait-il une boucle ? */
  function wouldLoop(p, fromId, toId) {
    if (fromId === toId) return true; const t = p.tasks.find(x => x.id === toId); if (!t) return false;
    t.preds.push({ id: fromId, type: 'FS', lag: 0 }); const r = hasLoop(p); t.preds.pop(); return r;
  }
  // Toutes les activités qui dépendent, de proche en proche, de celle-ci.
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
  function blocked(p, id) { const out = new Set([id]); for (const x of [id, ...desc(p, id).map(t => t.id)]) { out.add(x); successors(p, x).forEach(y => out.add(y)); } return out; }
  /* Retire les liens sans effet : vers rien, vers soi-même, en double, ou entre une macro et ce qu'elle contient */
  function cleanLinks(doc) {
    const G = all(doc), ix = index(G), up = new Map(G.tasks.map(t => [t.id, ix.ups(t).map(u => u.id)]));
    for (const t of G.tasks) t.preds = t.preds.filter((l, i, a) => ix.by.has(l.id) && l.id !== t.id && !up.get(t.id).includes(l.id) && !up.get(l.id).includes(t.id) && a.findIndex(x => x.id === l.id) === i);
  }
  /* Remet le planning d'aplomb : niveaux, liens valides, sous-activités rangées sous leur macro, sous-projets sous leur projet */
  function tidyDoc(doc) {
    for (const p of doc.projects) {
      const by = new Map(p.tasks.map(t => [t.id, t])), up = new Map(p.tasks.map(t => [t.id, t.parent && by.has(t.parent) ? t.parent : '']));
      const ring = p.tasks.filter(t => { const seen = new Set(); let r = up.get(t.id); while (r && r !== t.id && !seen.has(r)) { seen.add(r); r = up.get(r); } return r === t.id; }); ring.forEach(t => up.set(t.id, ''));      // deux collègues ont pu ranger A dans B et B dans A
      for (const t of p.tasks) { const a = []; let r = up.get(t.id); while (r) { a.push(r); r = up.get(r); } t.parent = a[Math.max(0, a.length - MAXL + 1)] || ''; }
      const ch = index(p).ch, out = [], add = t => { out.push(t); (ch.get(t.id) || []).forEach(add); }; p.tasks.filter(t => !t.parent).forEach(add); p.tasks = out;
    }
    { const by = new Map(doc.projects.map(p => [p.id, p])), up = new Map(doc.projects.map(p => [p.id, p.parent && p.parent !== p.id && by.has(p.parent) ? p.parent : '']));
      for (const p of doc.projects) { const seen = new Set([p.id]); let r = up.get(p.id); while (r && up.get(r) && !seen.has(r)) { seen.add(r); r = up.get(r); } p.parent = r && !seen.has(r) ? r : ''; }
      doc.projects = doc.projects.filter(p => !p.parent).flatMap(p => [p, ...doc.projects.filter(q => q.parent === p.id)]); }
    // configuration donnée à tout un projet : ses activités qui occupent le moyen la prennent (sauf les tâches de changement)
    if (doc.resource && (doc.resource.confs || []).length) for (const p of doc.projects) { const c = projConf(doc, p); if (!c) continue; const par = new Set(p.tasks.map(t => t.parent)); for (const t of p.tasks) if (t.moyen && !t.cfrom && !par.has(t.id)) t.conf = c; }
    cleanLinks(doc); const G = all(doc), by = new Map(G.tasks.map(t => [t.id, t]));
    while (hasLoop(G)) {                            // deux collègues ont pu créer une boucle à deux : on retire un seul de ses liens, le même sur tous les postes
      const ok = new Set(topo(G)), core = new Set(G.tasks.filter(t => !ok.has(t))), ix = index(G);
      for (let again = true; again;) { again = false; const used = new Set(); core.forEach(t => deps(ix, t).forEach(id => used.add(id))); core.forEach(t => { if (!used.has(t.id)) { core.delete(t); again = true; } }); }
      const L = []; core.forEach(t => t.preds.forEach(l => { if (core.has(by.get(l.id))) L.push([t.id + ':' + l.id, t, l]); })); L.sort((a, b) => a[0] < b[0] ? -1 : 1);
      if (!L.length) { G.tasks.forEach(t => { t.preds = []; }); break; } const [, t, l] = L[L.length - 1]; t.preds = t.preds.filter(x => x !== l);
    }
  }
  // Range un projet seul : ses liens vers d'autres projets sont retirés.
  const tidy = p => tidyDoc({ projects: [p] });      // un projet seul : les liens vers d'autres projets sont retirés

  /* Début à donner pour finir un jour voulu, à durée égale. Un jour non travaillé ramène au jour ouvré précédent. */
  const startForEnd = (cal, day, dur) => cal.add(cal.prev(day), -Math.max(0, dur - 1));
  // Premier jour d'une activité.
  const S = t => fromISO(t.start);
  // Dernier jour d'une activité, selon le calendrier.
  const E = (cal, t) => cal.end(S(t), t.dur);
  /* Premier jour possible d'une activité du fait d'un lien. Un jalon tombe en fin de journée. */
  function linkMin(cal, pred, t, l) {
    if (l.type === 'SS') return cal.add(S(pred), l.lag);
    const e = E(cal, pred);
    return t.dur === 0 ? cal.add(e, l.lag) : cal.add(cal.next(e + 1), l.lag);
  }
  // Premier jour possible d'une activité d'après ses liens (et ceux de ses macros) ; by : le lien qui l'impose.
  function earliest(cal, p, t, ix) {
    ix = ix || index(p); let min = null, by = null;
    for (const l of [t, ...ix.ups(t)].flatMap(u => u.preds)) { const q = ix.by.get(l.id); if (!q || l.off) continue; const m = linkMin(cal, q, t, l); if (min == null || m > min) { min = m; by = q; } }
    return { min, by };
  }
  /* Nombre signé de jours ouvrés entre deux jours ouvrés */
  const shift = (cal, a, b) => b >= a ? cal.count(a, b) - 1 : 1 - cal.count(b, a);
  /* hold (débuts d'avant, par identifiant) : un jalon qui a bougé ne repousse rien ; les liens qu'il ne respecte plus sont mis en attente (off).
     Repousse les successeurs qui ne respectent plus leurs liens ; n'avance jamais rien (sauf tighten : vrai, ou l'ensemble des activités concernées). */
  function propagate(cal, p, tighten, hold) {
    const ix = index(p), first = new Map(); let moved = 0;
    const shifted = q => !q.dur && hold.has(q.id) && hold.get(q.id) !== q.start, cause = q => ix.ch.has(q.id) ? ix.leaves(q).some(x => shifted(x) && S(x) >= E(cal, q)) : shifted(q);
    for (const id of ix.ch.keys()) if (ix.by.has(id)) first.set(id, Math.min(...ix.leaves(ix.by.get(id)).map(t => cal.next(S(t)))));
    for (const t of topo(p)) {
      const c = ix.ch.get(t.id);
      if (c) {                                     // macro : tout découle des sous-activités
        const a = Math.min(...c.map(S)), b = Math.max(...c.map(x => E(cal, x))), lv = ix.leaves(t), w = lv.reduce((n, x) => n + x.dur, 0);
        t.start = toISO(a); t.dur = Math.max(1, cal.count(a, b)); t.moyen = false;
        t.done = w ? Math.round(lv.reduce((n, x) => n + x.dur * x.done, 0) / w) : 0; continue;
      }
      let s = cal.next(S(t)); if (hold) for (const u of [t, ...ix.ups(t)]) for (const l of u.preds) { const q = ix.by.get(l.id); if (q && !l.off && linkMin(cal, q, t, l) > s && cause(q)) l.off = true; }
      const { min } = earliest(cal, p, t, ix), u = ix.ups(t).find(x => x.preds.length);
      if (tighten && t.done === 0 && (tighten === true || tighten.has(t.id))) {
        if (t.preds.length && min != null) s = min;
        else if (u) { const m = earliest(cal, p, u, ix).min, f = first.get(u.id); if (m != null && m < f) s = cal.add(s, shift(cal, f, m)); }   // le groupe avance d'un bloc
      }
      if (min != null && s < min) s = min;
      const iso = toISO(s); if (iso !== t.start) { t.start = iso; moved++; }
    }
    return moved;
  }

  /* Un lien en attente redevient normal dès que les dates le respectent de nouveau */
  function settle(cal, p) {
    const ix = index(p); for (const u of p.tasks) for (const l of u.preds) { const q = l.off && ix.by.get(l.id); if (q && (ix.ch.has(u.id) ? ix.leaves(u) : [u]).every(t => linkMin(cal, q, t, l) <= S(t))) delete l.off; }
  }
  // Premier et dernier jour d'un projet.
  function span(cal, p) {
    if (!p.tasks.length) return null;
    let a = Infinity, b = -Infinity;
    for (const t of p.tasks) { a = Math.min(a, S(t)); b = Math.max(b, E(cal, t)); }
    return { start: a, end: b };
  }
  // Avancement d'un projet en %, pondéré par la durée de chaque activité.
  function progress(p) { let n = 0, d = 0; const ch = index(p).ch; for (const t of p.tasks) if (!ch.has(t.id)) { n += t.dur * t.done; d += t.dur; } return d ? Math.round(n / d) : 0; }

  /* Réservations du moyen, par ordre chronologique */
  function bookings(cal, doc) {
    const out = [];
    for (const p of doc.projects) for (const t of p.tasks) if (t.moyen && t.dur > 0) out.push({ p, t, start: S(t), end: E(cal, t), prov: !!t.prov });
    return out.sort((a, b) => a.start - b.start || a.end - b.end);
  }
  // Indisponibilités du moyen, triées, avec leurs dates en numéros de jour.
  const closuresOf = doc => doc.resource.closures.map(c => ({ c, start: fromISO(c.start), end: fromISO(c.end) })).sort((a, b) => a.start - b.start);

  /* Indisponibilités ignorées pour une activité (champ ign). Chaque marque porte les dates de la période : si elles changent, le conflit est de nouveau signalé. */
  const ignKey = c => c.id + '@' + c.start + '/' + c.end, ignores = (t, c) => !!t.ign && t.ign.includes(ignKey(c));
  // Indisponibilités ignorées par une activité, contrôlées (champ ign).
  const ignOf = t => { const l = [...new Set((Array.isArray(t.ign) ? t.ign : []).filter(x => typeof x === 'string' && x.length < 200))].sort().slice(0, 100); return l.length ? { ign: l } : {}; };
  // Ignore ou non une indisponibilité pour une activité.
  function setIgnore(doc, t, c, on) { const l = (t.ign || []).filter(k => k !== ignKey(c) && doc.resource.closures.some(x => ignKey(x) === k)); if (on) l.push(ignKey(c)); if (l.length) t.ign = l.sort(); else delete t.ign; }
  /* ----- configurations du moyen -----
     confs : [{ id, name }] ; chg : [{ a, b, d }], d jours ouvrés pour passer de la configuration a à b (0 : dans la journée).
     Une activité qui occupe le moyen peut demander une configuration (champ conf). Sans configuration, elle n'en impose aucune. */
  const MAXC = 12;
  // Configurations du moyen et temps de changement, contrôlés (12 configurations au plus, 0 à 250 jours).
  function confsOf(r) {
    const confs = [], ids = new Set();
    for (const c of arr(r.confs)) { const id = str(c.id, ''), name = str(c.name, '').trim().slice(0, 60); if (id && id.length < 40 && !ids.has(id) && confs.length < MAXC) { ids.add(id); confs.push({ id, name: name || 'Configuration' }); } }
    const seen = new Set(), chg = arr(r.chg).filter(x => ids.has(x.a) && ids.has(x.b) && x.a !== x.b && !seen.has(x.a + '>' + x.b) && seen.add(x.a + '>' + x.b)).map(x => ({ a: x.a, b: x.b, d: Math.min(250, Math.max(0, Math.round(+x.d) || 0)) }));
    return { confs, chg };
  }
  /* Configuration imposée à un projet : la sienne, sinon celle du projet qui le contient */
  function projConf(doc, p) { if (!p || !doc.resource) return ''; const ok = id => id && (doc.resource.confs || []).some(c => c.id === id) ? id : ''; return ok(p.conf) || (p.parent ? ok(((doc.projects || []).find(q => q.id === p.parent) || {}).conf) : ''); }
  // Nom d'une configuration.
  const confName = (doc, id) => ((doc.resource.confs || []).find(c => c.id === id) || {}).name || '';
  // Jours nécessaires pour passer de la configuration a à b (0 si rien n'est indiqué).
  const chgDays = (doc, a, b) => a === b ? 0 : ((doc.resource.chg || []).find(x => x.a === a && x.b === b) || { d: 0 }).d;
  /* Passages d'une configuration à l'autre, dans l'ordre. Une tâche de changement (champ cfrom) fait passer le moyen de cfrom à conf.
     kind : task (par une tâche de changement), free (temps de changement nul), missing (sans tâche de changement), wrong (la tâche part d'une autre configuration), overlap (deux configurations le même jour) */
  function confChanges(cal, doc) {
    const list = bookings(cal, doc).filter(b => b.t.conf && !b.prov), out = []; let last = null;
    for (const b of list) {
      if (last && last.t.conf !== b.t.conf) { const from = last.t.conf, to = b.t.conf, need = chgDays(doc, from, to), kind = b.start <= last.end ? 'overlap' : b.t.cfrom ? (b.t.cfrom === from ? 'task' : 'wrong') : need ? 'missing' : 'free'; out.push({ a: last, b, from, to, need, kind, bad: kind === 'missing' || kind === 'wrong' || kind === 'overlap' }); }
      if (!last || last.t.conf !== b.t.conf || b.end >= last.end) last = b;
    } return out;
  }
  /* Une activité de configuration conf peut-elle occuper le moyen de s à e, à côté des réservations l ? Deux configurations ne tiennent pas le même jour. Rend null, ou le premier jour à essayer ensuite */
  function confClash(cal, conf, s, e, l) { if (!conf) return null; for (const b of l) if (b.conf && b.conf !== conf && b.start <= e && s <= b.end) return cal.next(b.end + 1); return null; }
  /* Tâche de changement de configuration, d'après le tableau des temps de changement */
  const chgTask = (doc, from, to, start, o = {}) => ({ id: uid(), name: `Passage ${confName(doc, from)} → ${confName(doc, to)}`, start: toISO(start), dur: chgDays(doc, from, to), moyen: true, conf: to, cfrom: from, done: 0, notes: '', parent: '', preds: [], ...o });

  /* Conflits : deux projets différents sur le moyen le même jour ouvré, ou moyen indisponible.
     Une réservation à confirmer (champ prov) n'en crée pas : ses chevauchements sont donnés à part, avec soft.
     Les conflits ignorés sont donnés à part aussi, avec ign. */
  function conflicts(cal, doc, soft, ign) {
    const bk = bookings(cal, doc), out = [];
    const push = (a, b, c, s, e) => { if (ign ? !c : (a.prov || !!(b && b.prov)) !== !!soft) return; if (c && ignores(a.t, c) !== !!ign) return; s = cal.next(s); if (s > e) return; e = cal.prev(e); out.push({ key: a.t.id + '|' + (b ? b.t.id : c.id), a, b, closure: c, start: s, end: e, days: cal.count(s, e) }); };
    for (let i = 0; i < bk.length; i++) for (let j = i + 1; j < bk.length && bk[j].start <= bk[i].end; j++)
      if (bk[i].p !== bk[j].p) push(bk[i], bk[j], null, bk[j].start, Math.min(bk[i].end, bk[j].end));
    for (const k of closuresOf(doc)) for (const b of bk) if (b.start <= k.end && k.start <= b.end) push(b, null, k.c, Math.max(b.start, k.start), Math.min(b.end, k.end));
    // passage d'une configuration à l'autre sans tâche de changement (deux projets le même jour : déjà un conflit)
    if (!soft && !ign) for (const c of confChanges(cal, doc)) if (c.bad && !(c.kind === 'overlap' && c.a.p !== c.b.p)) out.push({ key: 'chg|' + c.a.t.id + '|' + c.b.t.id, a: c.b, b: c.a, chg: c, start: c.b.start, end: c.b.start, days: 1 });
    return out.sort((a, b) => a.start - b.start);
  }

  /* Premier créneau où l'activité tient sans gêner un autre projet ni une indisponibilité */
  function nextFree(cal, doc, p, t, from) {
    const busy = bookings(cal, doc).filter(b => b.p !== p).concat(closuresOf(doc).filter(k => !ignores(t, k.c))).sort((a, b) => a.start - b.start), cf = bookings(cal, doc).filter(b => b.t.id !== t.id && b.t.conf && !b.prov).map(b => ({ start: b.start, end: b.end, conf: b.t.conf }));
    let s = cal.next(from), again = true;
    for (let n = 0; again && n < 5000; n++) { again = false; const e = cal.end(s, t.dur); for (const b of busy) if (b.start <= e && s <= b.end) { s = cal.next(b.end + 1); again = true; break; } if (!again) { const z = confClash(cal, t.moyen && t.conf, s, e, cf); if (z != null) { s = cal.next(Math.max(z, s + 1)); again = true; } } }
    return s;
  }

  /* Créneaux libres du moyen assez longs pour dur jours ouvrés, à partir d'un jour. but : activité à ignorer (celle que l'on déplace) ; firm : ignorer les réservations à confirmer.
     Chaque créneau : start, end (null : libre ensuite), days (longueur en jours ouvrés, null si sans fin). */
  function slots(cal, doc, dur, from, { n = 5, but, firm } = {}) {
    const busy = bookings(cal, doc).filter(b => b.t.id !== but && !(firm && b.prov)).concat(closuresOf(doc)).sort((a, b) => a.start - b.start), out = []; let s = cal.next(from); dur = Math.max(1, dur);
    for (const b of busy) { if (b.end < s) continue; if (b.start > s) { const e = cal.prev(b.start - 1), k = e >= s ? cal.count(s, e) : 0; if (k >= dur) { out.push({ start: s, end: e, days: k }); if (out.length >= n) return out; } } s = cal.next(b.end + 1); }
    out.push({ start: s, end: null, days: null }); return out;
  }

  /* ----- liste collée depuis un tableur -----
     Une ligne par activité. Les colonnes sont reconnues à leur titre, sinon à leur contenu. Le niveau vient des cellules vides ou des espaces devant le nom. */
  function cells(text) {                           // cellules séparées par des tabulations (ou des points-virgules) ; guillemets comme dans Excel
    text = String(text).replace(/\r\n?/g, '\n'); const sep = text.includes('\t') ? '\t' : /^[^\n]*;/m.test(text) ? ';' : '\t', rows = [[]]; let c = '', q = false;
    for (let i = 0; i < text.length; i++) { const x = text[i]; if (q) { if (x === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && c === '' && text.indexOf('"', i + 1) > 0) q = true; else if (x === sep) { rows[rows.length - 1].push(c); c = ''; } else if (x === '\n') { rows[rows.length - 1].push(c); c = ''; rows.push([]); } else c += x; }
    rows[rows.length - 1].push(c); return rows.filter(r => r.some(x => x.trim()));
  }
  // Lit une date collée : AAAA-MM-JJ, JJ/MM/AAAA, « lun. 12/01 »…
  const readDate = s => { s = String(s).trim(); let m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[ T].*)?$/.exec(s); const z = x => String(x).padStart(2, '0'); if (m) return fromISO(`${m[1]}-${z(m[2])}-${z(m[3])}`); m = /^(?:[a-zé]+\.? )?(\d\d?)[/.-](\d\d?)[/.-](\d{4}|\d\d)$/i.exec(s); if (m) return fromISO(`${m[3].length === 2 ? '20' + m[3] : m[3]}-${z(m[2])}-${z(m[1])}`);
    m = /^(?:[a-zé]+\.? )?(\d\d?)(?:er)? ([a-zéû]+)\.?,? (\d{4})$/i.exec(s); if (!m) return null; const k = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec'].findIndex(x => plain(m[2]).startsWith(x)); return k < 0 ? null : fromISO(`${m[3]}-${z(k + 1)}-${z(m[1])}`); };
  // Lit une durée collée : « 5 », « 5 j », « 5 jours ouvrés »…
  const readNum = s => { const m = /^(\d+(?:[.,]\d+)?) ?(?:j|jrs?|jours?(?: ouvrés?)?|d|days?)?\.?$/i.exec(String(s).trim().replace(/\u00a0/g, ' ')); return m ? Math.ceil(+m[1].replace(',', '.')) : null; };
  // Lit un oui collé : oui, x, 1, vrai, ✓…
  const yes = s => /^(oui|o|x|1|vrai|true|yes|✓|✔)$/i.test(String(s).trim());
  // Liste collée depuis Excel ou un texte : repère les colonnes (activité, durée, début, moyen, responsable…) et lit chaque ligne.
  function parseList(text, max = 500) {
    const R = cells(text); if (!R.length) return { rows: [], cols: {}, cut: 0 }; const W = Math.max(...R.map(r => r.length)), K = [['name', /^(activites?|taches?|noms?|libelles?|designation|sous taches?|etapes?|task( name)?|name|nom de la tache)$/], ['dur', /^(durees?|jours|nb jours|duree \(.*|jours ouvres|duration)/], ['start', /^(debut|date de debut|start( date)?|date debut)$/], ['who', /^(responsables?|pilotes?|porteurs?|qui|owner|assignee|assigned to|resource names?)$/], ['end', /^(fin|date de fin|end( date)?|finish|date fin)$/], ['done', /^(avancement|% ?(acheve|fait|complete)|fait|progres)/], ['notes', /^(notes?|commentaires?|remarques?)$/], ['moyen', /^(moyen|occupe|machine)/], ['level', /^(niveau|level|niveau hierarchique)$/]];
    let C = {}; const head = R[0].map(plain); for (const [k, re] of K) { const i = head.findIndex((h, j) => re.test(h) && !Object.values(C).includes(j)); if (i >= 0) C[k] = i; } const titled = C.name != null || Object.keys(C).length > 1, L = titled ? R.slice(1) : R; if (!titled) C = {};
    if (C.name == null || !titled) {                // sans titres : d'après le contenu de chaque colonne
      const col = i => L.map(r => (r[i] || '').trim()).filter(Boolean), all = (i, f) => { const v = col(i); return v.length > 0 && v.every(f); }, used = new Set(Object.values(C)), left = Array.from({ length: W }, (_, i) => i).filter(i => !used.has(i) && col(i).length);
      const txt = left.filter(i => !all(i, x => readNum(x) != null) && !all(i, x => readDate(x) != null)); if (C.name == null && txt.length) C.name = txt[0];
      if (!titled) for (const i of left) { if (i === C.name) continue; if (all(i, x => readDate(x) != null)) { if (C.start == null) C.start = i; else if (C.end == null) C.end = i; } else if (C.dur == null && all(i, x => readNum(x) != null)) C.dur = i; else if (C.moyen == null && all(i, x => yes(x) || /^(non|n|0|faux|false|no)$/i.test(x)) && i > C.name) C.moyen = i; }
    }
    if (C.name == null) return { rows: [], cols: C, cut: 0 };
    // plan en escalier : le nom est dans la première, la deuxième ou la troisième colonne selon son niveau
    const taken = new Set(Object.entries(C).filter(([k]) => k !== 'name').map(x => x[1])), stair = []; for (let i = C.name; i < W && !taken.has(i); i++) stair.push(i); const steps = !titled && stair.length > 1 && L.every(r => stair.filter(i => (r[i] || '').trim()).length <= 1), rows = []; let cut = 0;
    const raw = L.map(r => { const at = steps ? stair.find(i => (r[i] || '').trim()) : C.name, s = at == null ? '' : r[at] || '', sp = /^[ \u00a0]*/.exec(s)[0].length; return { r, name: s.replace(/\s+/g, ' ').trim(), k: steps && at != null ? stair.indexOf(at) : sp }; }).filter(x => x.name), by = [...new Set(raw.map(x => x.k))].sort((a, b) => a - b);
    for (const x of raw) {
      if (rows.length >= max) { cut++; continue; } const g = k => C[k] == null ? '' : x.r[C[k]] || '', lv = C.level != null ? Math.max(0, (readNum(g('level')) || 1) - 1) : by.indexOf(x.k), s = readDate(g('start')), e = readDate(g('end')), d = readNum(g('dur')), dn = /^(\d+(?:[.,]\d+)?) ?%?$/.exec(g('done').trim());
      rows.push({ name: x.name.slice(0, 300), level: Math.min(MAXL - 1, lv, rows.length ? rows[rows.length - 1].level + 1 : 0), dur: d, start: s, end: e != null && s != null && e < s ? null : e, moyen: yes(g('moyen')), who: g('who').replace(/\s+/g, ' ').trim().slice(0, 80), done: dn ? Math.min(100, Math.round(+dn[1].replace(',', '.') * (!/%/.test(g('done')) && /[.,]/.test(dn[1]) && +dn[1].replace(',', '.') <= 1 ? 100 : 1))) : 0, notes: g('notes').trim() });
    } return { rows, cols: C, cut };
  }
  /* Activités à ajouter à un projet, d'après une liste lue. from : premier jour ; chain : chacune suit la précédente du même niveau ; top : niveau d'arrivée (0 : le plus haut) */
  function fromList(cal, rows, { from, chain, parent = '', top = 0, moyen, dur = 5 } = {}) {
    const out = [], st = [], dated = rows.some(r => r.start != null || r.end != null); let at = cal.next(from);      // sans date, dans une liste datée : à la suite de la ligne du dessus
    rows.forEach((r, i) => {
      const lv = Math.min(r.level, MAXL - 1 - top); st.length = Math.min(st.length, lv); const par = st.length ? st[st.length - 1].id : parent, mac = rows[i + 1] && rows[i + 1].level > r.level && lv < MAXL - 1 - top, sib = out.filter(t => t.parent === par), last = sib[sib.length - 1];
      let s = r.start != null ? cal.next(r.start) : null, n = r.start != null && r.end != null ? (r.dur === 0 ? 0 : Math.max(1, cal.count(s, r.end))) : r.dur != null ? Math.min(2000, r.dur) : r.end != null && r.start == null ? 1 : r.start != null && r.end == null ? dur : dur; if (s == null && r.end != null) s = startForEnd(cal, r.end, n); if (s == null) s = at;
      const t = { id: uid(), name: r.name, ...(r.who ? { who: r.who } : {}), start: toISO(s), dur: n, moyen: !mac && n > 0 && (r.moyen || !!moyen), done: r.done || 0, notes: r.notes || '', parent: par, preds: chain && last ? [{ id: last.id, type: 'FS', lag: 0 }] : [] }; out.push(t); if (!mac && (chain || dated)) at = cal.next(E(cal, t) + (n ? 1 : 0)); st.push(t);
    }); return out;
  }

  /* ----- base d'activités -----
     Une entrée = un nom + une durée + « occupe le moyen ». Elle réunit les activités présentes dans les
     projets et celles gardées en mémoire (doc.library) au moment où elles ont été supprimées. */
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
  // Clé d'une activité de la base : nom, durée, occupation du moyen.
  function libKey(t) { return plain(t.name) + '|' + t.dur + '|' + (t.moyen && t.dur ? 1 : 0); }
  // Base d'activités : celles enregistrées et celles des projets, avec leur nombre d'emplois.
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
  // Propositions de la base pour un texte tapé : tous les mots doivent figurer, les plus employées d'abord.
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
  function resolve(cal, doc, { order, from, group } = {}) {        // group : regrouper les configurations, en acceptant jusqu'à group jours ouvrés de retard
    from = from ?? today();
    // les tâches de changement de configuration pas encore commencées sont recalculées : retirées ici, recréées au besoin plus bas
    const gone = new Set(doc.projects.flatMap(p => p.tasks.filter(t => t.cfrom && !(t.done > 0) && S(t) >= from && !p.tasks.some(u => u.parent === t.id)).map(t => t.id)));
    if (gone.size) for (const p of doc.projects) { p.tasks = p.tasks.filter(t => !gone.has(t.id)); for (const t of p.tasks) t.preds = t.preds.filter(l => !gone.has(l.id)); }
    const G = all(doc), ix = index(G), before = new Map(), busy = closuresOf(doc).map(c => ({ ...c, p: null })), own = new Map(), done = new Set(), todo = [], rank = new Map();
    doc.projects.forEach((p, k) => { const i = order ? order.indexOf(p.id) : -1; for (const t of p.tasks) { own.set(t.id, p); rank.set(t.id, i < 0 ? 1e6 + k : i); } });
    if (order) for (const t of topo(G).reverse()) for (const id of deps(ix, t)) rank.set(id, Math.min(rank.get(id), rank.get(t.id)));   // ce qu'attend un projet prioritaire devient prioritaire
    const setMacro = u => { const c = ix.ch.get(u.id), a = Math.min(...c.map(S)), b = Math.max(...c.map(t => E(cal, t))); u.start = toISO(a); u.dur = Math.max(1, cal.count(a, b)); };
    for (const t of G.tasks) { before.set(t.id, t.start); if (ix.ch.has(t.id)) continue; if (t.done > 0 || S(t) < from) { done.add(t.id); if (t.moyen && t.dur && !t.prov) busy.push({ p: own.get(t.id), start: S(t), end: E(cal, t), conf: t.conf }); } else todo.push(t); }
    const added = [];
    // configuration du moyen à la fin des réservations placées : celle de la dernière
    const cur = () => { let b = null; for (const x of busy) if (x.conf && (!b || x.end > b.end)) b = x; return b; };
    const placed = id => ix.ch.has(id) ? ix.leaves(ix.by.get(id)).every(c => done.has(c.id)) : done.has(id);
    const ready = t => { return [t, ...ix.ups(t)].flatMap(u => u.preds).every(l => !ix.by.has(l.id) || placed(l.id)); };
    for (;;) {
      let best = null;
      const c0 = group != null && cur();
      for (const t of todo) { if (!ready(t)) continue; const { min } = earliest(cal, G, t, ix), s = Math.max(cal.next(S(t)), min ?? -Infinity), r = rank.get(t.id), w = c0 && t.moyen && t.dur && !t.prov && t.conf && t.conf !== c0.conf ? cal.add(s, group) : s, k = order ? [r, w] : [w, r]; if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && k[1] < best.k[1])) best = { t, s, k }; }
      if (!best) break; const { t } = best, p = own.get(t.id); let s = best.s;
      if (t.moyen && t.dur && !t.prov) {
        const free = (a, e) => { for (const b of busy) if (b.p !== p && b.start <= e && a <= b.end && !(b.c && ignores(t, b.c))) return b; return null; };
        let need = 0, prev = null;
        for (let again = true, n = 0; again && n < 5000; n++) {
          again = false; need = 0; prev = null;
          // une configuration ne revient pas s'intercaler avant une autre déjà placée
          if (t.conf) for (const b of busy) if (b.conf && b.conf !== t.conf && b.end >= s) { s = cal.next(b.end + 1); again = true; break; } if (again) continue;
          const e = cal.end(s, t.dur), hit = free(s, e); if (hit) { s = cal.next(hit.end + 1); again = true; continue; }
          if (!t.conf) break;
          for (const b of busy) if (b.conf && b.end < s && (!prev || b.end > prev.end)) prev = b;
          need = prev && prev.conf !== t.conf ? chgDays(doc, prev.conf, t.conf) : 0; if (!need) break;
          // la tâche de changement se place juste avant : il faut ses jours libres après la configuration précédente
          const a = cal.add(s, -need); if (a <= prev.end) { s = cal.add(cal.next(prev.end + 1), need); again = true; continue; }
          const h2 = free(a, cal.prev(s - 1)); if (h2) { s = cal.add(cal.next(h2.end + 1), need); again = true; }
        }
        if (need) { const a = cal.add(s, -need), c = chgTask(doc, prev.conf, t.conf, a); p.tasks.push(c); added.push(c); t.preds.push({ id: c.id, type: 'FS', lag: 0 }); busy.push({ p, start: a, end: cal.prev(s - 1), conf: t.conf }); }
        busy.push({ p, start: s, end: cal.end(s, t.dur), conf: t.conf }); }
      t.start = toISO(s); done.add(t.id); todo.splice(todo.indexOf(t), 1); ix.ups(t).forEach(setMacro);
    }
    propagate(cal, G);
    const moved = doc.projects.flatMap(p => p.tasks.filter(t => before.has(t.id) && t.start !== before.get(t.id)).map(t => ({ p, t, from: before.get(t.id), to: t.start })));
    moved.added = added.length; moved.removed = gone.size; return moved;
  }

  /* ----- marge et chemin critique -----
     Marge : de combien de jours ouvrés une activité peut glisser sans décaler la fin du projet. */
  function endIfLate(cal, p, G, id, n) {
    const q = { tasks: G.tasks.map(t => ({ ...t })) }, set = new Set([id]), own = new Set(p.tasks.map(t => t.id)); desc(q, id).forEach(c => set.add(c.id));
    for (const t of q.tasks) if (set.has(t.id)) t.start = toISO(cal.add(S(t), n)); propagate(cal, q); return span(cal, { tasks: q.tasks.filter(t => own.has(t.id)) }).end;
  }
  /* Activités à recalculer : celles du projet et, s'il y a des liens entre projets, tout le planning */
  const scope = (p, doc) => doc && all(doc).tasks.some(t => t.preds.length && t.preds.some(l => !p.tasks.some(x => x.id === l.id)) && p.tasks.includes(t)) ? all(doc) : p;
  // Marge d'une activité : jours de retard possibles sans repousser la fin du projet (recherche par doublement puis dichotomie).
  function slack(cal, p, id, doc, max) { const G = scope(p, doc), e = span(cal, p).end; let lo = 0, hi = 1; max = max || 250; while (hi <= max && endIfLate(cal, p, G, id, hi) <= e) { lo = hi; hi *= 2; } if (hi > max) return max; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (endIfLate(cal, p, G, id, m) <= e) lo = m; else hi = m; } return lo; }
  // Chemin critique : activités dont le moindre retard repousse la fin du projet.
  function critical(cal, p, doc) { const out = new Set(), s = span(cal, p); if (!s) return out; const G = scope(p, doc); for (const t of p.tasks) if ((t.dur === 0 && E(cal, t) === s.end) || endIfLate(cal, p, G, t.id, 1) > s.end) out.add(t.id); return out; }

  /* ----- taux d'occupation du moyen sur des périodes [début, fin] ----- */
  function usage(cal, doc, periods) {
    const bk = bookings(cal, doc).filter(b => !b.prov), cl = closuresOf(doc);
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
    const p = { tasks: arr(m.tasks).map(t => ({ id: str(t.id, ''), name: str(t.name, ''), off: Math.min(5000, Math.max(0, Math.round(+t.off) || 0)), dur: Math.min(2000, Math.max(0, Math.round(+t.dur) || 0)), moyen: !!t.moyen, notes: str(t.notes, ''), parent: str(t.parent, ''), ...milOf(t), preds: arr(t.preds).map(l => ({ id: str(l.id, ''), type: l.type === 'SS' ? 'SS' : 'FS', lag: Math.min(5000, Math.max(-5000, Math.round(+l.lag) || 0)) })) })) };
    tidy(p); return { id: str(m.id, uid()), name: str(m.name, '').trim(), color: Number.isInteger(m.color) ? m.color : 0, ...(m.kind === 'act' ? { kind: 'act' } : {}), tasks: p.tasks };
  }
  // Projet → modèle : dates remplacées par des décalages en jours ouvrés.
  function toTemplate(cal, p, id) { const s = span(cal, p); return cleanTemplate({ id, name: p.name, color: p.color, tasks: p.tasks.map(t => ({ ...t, off: shift(cal, cal.next(s.start), cal.next(S(t))) })) }); }
  /* modèle d'une activité, ou d'une macro-activité avec ses sous-activités ; les liens vers le reste du projet n'en font pas partie */
  function toActTemplate(cal, p, t, id) {
    const l = [t, ...desc(p, t.id)], has = new Set(l.map(x => x.id)), s = cal.next(Math.min(...l.map(S)));
    return cleanTemplate({ id, name: t.name, kind: 'act', tasks: l.map(x => ({ ...x, parent: x === t ? '' : x.parent, preds: x.preds.filter(k => has.has(k.id)), off: shift(cal, s, cal.next(S(x))) })) });
  }
  // Durée totale d'un modèle, en jours ouvrés.
  const tplDays = m => Math.max(...m.tasks.map(t => t.off + t.dur)) - Math.min(...m.tasks.map(t => t.off));
  // Modèle → nouveau projet commençant le jour voulu, avec de nouveaux identifiants.
  function fromTemplate(cal, m, name, start, color) {
    const ids = new Map(m.tasks.map(t => [t.id, uid()])), a = cal.next(start);
    const p = { id: uid(), name, photo: '', color, parent: '', tasks: m.tasks.map(t => ({ id: ids.get(t.id), name: t.name, start: toISO(cal.add(a, t.off)), dur: t.dur, moyen: t.moyen, done: 0, notes: t.notes, parent: ids.get(t.parent) || '', ...milOf(t), preds: t.preds.map(l => ({ ...l, id: ids.get(l.id) })) })) };
    tidy(p); propagate(cal, p); return p;
  }
  // Fabrique un modèle intégré à partir d'une liste [nom, durée, moyen, prédécesseurs, parent].
  const mkT = (id, name, color, list) => cleanTemplate({ id, name, color, tasks: list.map(([n, dur, moyen, pre, parent], i) => ({ id: 'k' + i, name: n, dur, moyen: !!moyen, off: 0, parent: parent == null ? '' : 'k' + parent, preds: (pre || []).map(x => ({ id: 'k' + x, type: 'FS', lag: 0 })) })) });
  // Modèles fournis avec PlanWil.
  const builtin = () => [
    mkT('std-essais', 'Campagne d’essais', 3, [['Définition du besoin', 3], ['Préparation des pièces', 5, 0, [0]], ['Essais', 1, 0, [1]], ['Montage et réglages', 2, 1, [], 2], ['Essais', 5, 1, [3], 2], ['Démontage', 1, 1, [4], 2], ['Analyse des résultats', 4, 0, [2]], ['Rapport', 3, 0, [6]], ['Clôture', 0, 0, [7]]]),
    mkT('std-dev', 'Développement de produit', 1, [['Cahier des charges', 5], ['Conception', 1, 0, [0]], ['Étude préliminaire', 5, 0, [], 1], ['Conception détaillée', 10, 0, [2], 1], ['Revue de conception', 0, 0, [1]], ['Prototype', 10, 0, [4]], ['Essais de validation', 5, 1, [5]], ['Corrections', 5, 0, [6]], ['Essais finaux', 3, 1, [7]], ['Mise en production', 0, 0, [8]]]),
    mkT('std-serie', 'Production d’une série', 5, [['Approvisionnement', 10], ['Préparation de la machine', 1, 1, [0]], ['Pièce type et contrôle', 1, 1, [1]], ['Production', 8, 1, [2]], ['Contrôle final', 2, 0, [3]], ['Livraison', 0, 0, [4]]])
  ];

  /* ----- journal : décrit en une phrase ce qui a changé entre deux états ----- */
  const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], dateFr = iso => { const p = parts(fromISO(iso)); return (p.d === 1 ? '1er' : p.d) + ' ' + MO[p.m] + ' ' + p.y; };
  // Phrases du journal : ce qui a changé entre deux états du planning. full : chaque déplacement compris.
  function describe(a, b, full) {                  // full : toutes les lignes, chaque déplacement compris
    const out = [], q = t => `« ${t.name || 'Sans nom'} »`, where = new Map([...a.projects, ...b.projects].flatMap(p => p.tasks.map(t => [t.id, [p, t]]))), far = (id, p) => { const x = where.get(id); return !x ? '« ? »' : q(x[1]) + (x[0].id !== p.id ? ` (${x[0].name})` : ''); }, live = new Set(b.projects.flatMap(p => p.tasks.map(t => t.id))), pa = new Map(a.projects.map(p => [p.id, p])), pb = new Map(b.projects.map(p => [p.id, p])), was = new Map(a.projects.flatMap(p => p.tasks.map(t => [t.id, p]))), moved = []; let pid = '', tid = '';
    const say = (s, p, t) => { out.push(s); if (p && !pid) pid = p.id; if (t && !tid) tid = t.id; }, n = (k, s) => k + ' ' + s + (k > 1 ? 's' : '');
    for (const p of b.projects) if (!pa.has(p.id)) say(`${p.parent ? 'Sous-projet' : 'Projet'} ${q(p)} créé${p.tasks.length ? ` avec ${n(p.tasks.length, 'activité')}` : ''}`, p);
    for (const p of a.projects) if (!pb.has(p.id)) say(`Projet ${q(p)} supprimé`);
    for (const p of b.projects) {
      const o = pa.get(p.id); if (!o) continue; const ta = new Map(o.tasks.map(t => [t.id, t])), tb = new Map(p.tasks.map(t => [t.id, t])), by = id => (tb.get(id) || ta.get(id) || { name: '' }), hasKids = new Set(p.tasks.map(t => t.parent));
      const pcA = projConf(a, o), pcB = projConf(b, p); if ((o.conf || '') !== (p.conf || '')) say(p.conf && confName(b, p.conf) ? `Configuration du projet ${q(p)} : ${confName(b, p.conf)}` : `Le projet ${q(p)} n’impose plus de configuration`, p);
      if (o.name !== p.name) say(`Projet ${q(o)} renommé ${q(p)}`, p); if ((o.parent || '') !== (p.parent || '')) say(p.parent ? `Projet ${q(p)} rangé dans ${q(pb.get(p.parent) || {})}` : `Projet ${q(p)} n’est plus un sous-projet`, p); if (o.color !== p.color) say(`Couleur du projet ${q(p)} changée`, p); if ((o.photo || '') !== (p.photo || '')) say(`Photo du projet ${q(p)} ${p.photo ? 'changée' : 'retirée'}`, p);
      for (const t of p.tasks) if (!ta.has(t.id)) { const w = was.get(t.id); if (!w) say(`${q(t)} ajoutée`, p, t); else if (!(t.parent && was.get(t.parent) && !ta.has(t.parent))) say(`${q(t)} déplacée de ${q(w)} vers ${q(p)}`, p, t); }
      for (const t of o.tasks) if (!tb.has(t.id) && !live.has(t.id)) say(`${q(t)} supprimée`, p);
      for (const t of topo(p)) {
        const u = ta.get(t.id); if (!u) continue; const mac = hasKids.has(t.id);
        if (u.name !== t.name) say(`${q(u)} renommée ${q(t)}`, p, t);
        if (!mac) { if (u.dur !== t.dur) say(`Durée de ${q(t)} : ${n(u.dur, 'jour')} → ${n(t.dur, 'jour')}`, p, t); if (!t.dur && u.prob !== t.prob) say(`Probabilité de ${q(t)} : ${u.prob == null ? 'non renseignée' : u.prob + ' %'} → ${t.prob == null ? 'non renseignée' : t.prob + ' %'}`, p, t); if (!!u.prov !== !!t.prov) say(`${q(t)} ${t.prov ? 'est à confirmer' : 'est confirmée'}`, p, t); if (u.moyen !== t.moyen) say(`${q(t)} ${t.moyen ? 'occupe' : 'n’occupe plus'} ${b.resource.name}`, p, t); if ((u.sym || '') !== (t.sym || '') && !t.dur) say(`Symbole de ${q(t)} changé`, p, t); if ((u.mil || '') !== (t.mil || '') && !t.dur) say(`${q(t)} : jalon ${milKind(t) === 'in' ? 'd’entrée' : 'de sortie'}`, p, t); if (u.done !== t.done) say(!t.dur ? `Jalon ${q(t)} ${t.done >= 100 ? 'atteint' : 'non atteint'}` : `Avancement de ${q(t)} : ${u.done} % → ${t.done} %`, p, t); if (u.start !== t.start) moved.push([p, t, u.start]); }
        if ((u.who || '') !== (t.who || '')) say(t.who ? `Responsable de ${q(t)} : ${t.who}` : `${q(t)} n’a plus de responsable`, p, t);
        if ((u.conf || '') !== (t.conf || '') && !(pcB && pcA !== pcB && t.conf === pcB)) say(`Configuration de ${q(t)} : ${confName(b, u.conf) || 'aucune'} → ${confName(b, t.conf) || 'aucune'}`, p, t);
        if ((u.ign || []).join() !== (t.ign || []).join()) say((t.ign || []).length > (u.ign || []).length ? `Conflit de ${q(t)} avec une indisponibilité ignoré` : `${q(t)} : indisponibilités du moyen de nouveau prises en compte`, p, t);
        if (u.notes !== t.notes) say(`Notes de ${q(t)} modifiées`, p, t); if (!Txt.same(u.pt, t.pt)) say(`Commentaire d’avancement de ${q(t)} modifié`, p, t); else if ((u.pt || 0).d !== (t.pt || 0).d) say(`${q(t)} passée en revue`, p, t);
        if ((u.parent || '') !== (t.parent || '')) say(t.parent ? `${q(t)} rangée dans ${q(by(t.parent))}` : `${q(t)} sortie de sa macro-activité`, p, t);
        for (const l of t.preds) { const k = u.preds.find(x => x.id === l.id); if (!k) say(`Lien ajouté : ${far(l.id, p)} → ${q(t)}`, p, t); else if (!!k.off !== !!l.off) say(`Lien ${far(l.id, p)} → ${q(t)} ${l.off ? 'mis en attente' : 'de nouveau appliqué'}`, p, t); else if (k.type !== l.type || k.lag !== l.lag) say(`Lien ${far(l.id, p)} → ${q(t)} modifié`, p, t); }
        for (const l of u.preds) if (live.has(l.id) && !t.preds.some(x => x.id === l.id)) say(`Lien retiré : ${far(l.id, p)} → ${q(t)}`, p, t);
      }
    }
    if (full) for (const [p, t, from] of moved) say(`${q(t)}${moved.some(x => x[0].id !== p.id) ? ` (${p.name})` : ''} : du ${dateFr(from)} au ${dateFr(t.start)}`, p, t); else if (moved.length) { if (moved.length > 1) { const o = new Map(topo(all(b)).map((t, i) => [t.id, i])); moved.sort((x, y) => o.get(x[1].id) - o.get(y[1].id)); const m = new Set(moved.map(x => x[1].id)), i = moved.findIndex(x => !x[1].preds.some(l => m.has(l.id))); if (i > 0) moved.unshift(moved.splice(i, 1)[0]); } const [p, t, from] = moved[0]; if (!out.length) say(`${q(t)} déplacée du ${dateFr(from)} au ${dateFr(t.start)}${moved.length > 1 ? `, ${n(moved.length - 1, 'autre')} décalée${moved.length > 2 ? 's' : ''}` : ''}`, p, t); else out.push(`${n(moved.length, 'activité')} décalée${moved.length > 1 ? 's' : ''}`); }
    if (a.resource.name !== b.resource.name) say(`Moyen renommé ${q(b.resource)}`); if ((a.resource.photo || '') !== (b.resource.photo || '')) say('Photo du moyen modifiée'); if ((a.resource.logo || '') !== (b.resource.logo || '')) say(b.resource.logo ? 'Logo changé' : 'Logo d’origine rétabli'); else if ((a.resource.brand !== false) !== (b.resource.brand !== false)) say(`Nom « PlanWil » ${b.resource.brand ? 'affiché' : 'masqué'} à côté du logo`);
    if (JSON.stringify(a.resource.closures) !== JSON.stringify(b.resource.closures)) say('Indisponibilités du moyen modifiées');
    if (JSON.stringify(a.resource.confs || []) !== JSON.stringify(b.resource.confs || [])) say('Configurations du moyen modifiées'); else if (JSON.stringify(a.resource.chg || []) !== JSON.stringify(b.resource.chg || [])) say('Temps de changement de configuration modifiés');
    if (a.settings.workdays.join() !== b.settings.workdays.join() || a.settings.holidays !== b.settings.holidays || (a.settings.hcal || 'fr') !== (b.settings.hcal || 'fr') || !!a.settings.bridges !== !!b.settings.bridges || JSON.stringify(a.settings.extra || []) !== JSON.stringify(b.settings.extra || [])) say('Semaine de travail modifiée'); if (JSON.stringify(a.settings.auto) !== JSON.stringify(b.settings.auto) && b.settings.auto) say(b.settings.auto.min ? `Sauvegarde automatique : toutes les ${b.settings.auto.min} min, ${n(b.settings.auto.keep, 'copie')}` : 'Sauvegarde automatique arrêtée'); if (!!a.settings.outlook !== !!b.settings.outlook) say(`Synchronisation Outlook ${b.settings.outlook ? 'activée' : 'désactivée'}`);
    for (const m of b.templates) if (!a.templates.some(x => x.id === m.id)) say(`Modèle ${q(m)} enregistré`); for (const m of a.templates) if (!b.templates.some(x => x.id === m.id)) say(`Modèle ${q(m)} supprimé`);
    if (!out.length) { if (JSON.stringify(a.templates) !== JSON.stringify(b.templates)) say('Modèle mis à jour'); else if (JSON.stringify(a.library) !== JSON.stringify(b.library)) say('Activités enregistrées modifiées'); else say('Ordre modifié'); }
    const text = out.slice(0, 4).join(' ; ') + (out.length > 4 ? ` ; et ${n(out.length - 4, 'autre')} changement${out.length > 5 ? 's' : ''}` : ''); return { text: text.slice(0, 400), p: pid, t: tid, ...(full ? { list: out } : {}) };
  }

  /* ----- agenda : événements sur la journée entière (end exclu) ----- */
  function agenda(cal, doc) {
    const bad = new Set(conflicts(cal, doc).flatMap(c => c.b ? [c.a.t.id, c.b.t.id] : [c.a.t.id])), out = [];
    for (const p of doc.projects) { const ix = index(p); for (const t of p.tasks) { if (ix.ch.has(t.id)) continue; const u = ix.ups(t).reverse(), pp = p.parent && doc.projects.find(x => x.id === p.parent), e = E(cal, t), moyen = t.moyen && t.dur > 0;
      out.push({ id: t.id, start: t.start, end: toISO(e + 1), title: `${moyen ? doc.resource.name + ' : ' : ''}${p.name} - ${t.name || 'Sans nom'}${t.dur ? (t.prov ? ' (à confirmer)' : '') : ` (jalon ${milKind(t) === 'in' ? 'd’entrée' : 'de sortie'})`}`, project: p.name, moyen, body: [`Projet : ${pp ? pp.name + ' › ' : ''}${p.name}`, u.length && `Macro-activité : ${u.map(x => x.name).join(' › ')}`, t.dur ? `Durée : ${t.dur} jour${t.dur > 1 ? 's' : ''} ouvré${t.dur > 1 ? 's' : ''}` : 'Jalon', `Avancement : ${t.done} %`, bad.has(t.id) && 'CONFLIT sur ' + doc.resource.name, t.notes && '\n' + t.notes].filter(Boolean).join('\n') }); } }
    for (const c of closuresOf(doc)) out.push({ id: c.c.id, start: toISO(c.start), end: toISO(c.end + 1), title: `${doc.resource.name} : indisponible${c.c.label ? ' - ' + c.c.label : ''}`, project: '', moyen: true, body: '' });
    return out.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1);
  }
  // Fichier agenda .ics (Outlook) : texte échappé, lignes repliées à 75 octets comme l'exige la norme.
  function ics(events, name, now) {
    const esc = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), d = s => s.replace(/-/g, ''), enc = new TextEncoder();
    const fold = l => { let o = '', n = 0; for (const ch of l) { const k = enc.encode(ch).length; if (n + k > 74) { o += '\r\n '; n = 1; } o += ch; n += k; } return o; };
    const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlanWil//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(name)];
    for (const e of events) L.push('BEGIN:VEVENT', 'UID:' + e.id + '@planwil', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d(e.start), 'DTEND;VALUE=DATE:' + d(e.end), 'SUMMARY:' + esc(e.title), ...(e.body ? ['DESCRIPTION:' + esc(e.body)] : []), ...(e.project ? ['CATEGORIES:' + esc(e.project)] : []), 'TRANSP:' + (e.moyen ? 'OPAQUE' : 'TRANSPARENT'), 'END:VEVENT');
    return L.concat('END:VCALENDAR', '').map(fold).join('\r\n');
  }

  // Planning d'exemple (« Essayer avec un exemple »).
  function sample() {
    const d = emptyDoc(), cal = calendar(d.settings), t0 = cal.next(today() - dow(today()));
    d.resource.name = 'Machine';
    const mk = (name, color, offset, list) => {
      const p = { id: uid(), name, photo: '', color, parent: '', tasks: [] };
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

  // Interface publique du moteur.
  const api = { HCALS, holidaysOf, projConf, confChanges, confName, chgDays, chgTask, MAXC, index, fromISO, toISO, dow, parts, today, isoWeek, frHolidays, calendar, uid, emptyDoc, normalize, topo, wouldLoop, hasLoop, blocked, all, MAXL, kids, desc, leaves, ups, level, height, subs, fam, cleanLinks, milKind, setIgnore, setPoint, tidy, tidyDoc, shift, successors, startForEnd, S, E, linkMin, earliest, propagate, settle, span, progress, bookings, closuresOf, conflicts, nextFree, slots, parseList, fromList, plain, libKey, library, suggest, archive, resolve, slack, critical, usage, toTemplate, toActTemplate, tplDays, fromTemplate, builtin, describe, agenda, ics, sample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(this);
