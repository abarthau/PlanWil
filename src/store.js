/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   PlanWil – données partagées.
   Le planning est éclaté en petites valeurs datées (« t:abc.start » → [horodatage, valeur]).
   Chaque poste n'écrit QUE son propre fichier ; le planning affiché est la réunion de tous les
   fichiers, la valeur la plus récente l'emportant champ par champ. Il n'y a donc jamais deux
   personnes qui écrivent dans le même fichier.

   Plan : document <-> valeurs à plat (flatten, materialize) · réplique en mémoire (Replica : modifications, annuler,
     journal) · dossier partagé (Share : lecture, écriture, présence, sauvegardes) · éléments communs à plusieurs plannings
     · dossiers de travail partagés (PlanWil-partages.css) · mémoire du navigateur (idb). */
(function (root) {
  'use strict';
  // Le moteur de planification, partagé avec les tests Node.
  const E = root.Engine || require('./engine.js');
  // Égalité profonde de deux valeurs simples (via leur JSON).
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* ----- document <-> valeurs ----- */
  function fixOrder(list) {                       // numéros d'ordre croissants, en touchant le moins possible
    for (let i = 0; i < list.length; i++) {
      const prev = i ? list[i - 1].ord : 0, x = list[i];
      if (Number.isFinite(x.ord) && x.ord > prev) { const n = list[i + 1]; if (!(n && Number.isFinite(n.ord) && n.ord > prev && n.ord <= x.ord && (!list[i + 2] || !(list[i + 2].ord > x.ord)))) continue; }
      let nx = null; for (let j = i + 1; j < list.length; j++) if (Number.isFinite(list[j].ord) && list[j].ord > prev) { nx = list[j].ord; break; }
      x.ord = nx == null ? Math.floor(prev) + 1000 : (prev + nx) / 2;
    }
  }
  // Document → valeurs à plat (« t:abc.start » → valeur). raw : sans renuméroter l'ordre des projets.
  function flatten(doc, raw) {                    // raw : sans toucher aux numéros d'ordre
    const f = new Map();
    f.set('r.name', doc.resource.name); f.set('r.photo', doc.resource.photo || ''); f.set('r.logo', doc.resource.logo || ''); f.set('r.brand', doc.resource.brand !== false); f.set('r.confs', doc.resource.confs || []); f.set('r.chg', doc.resource.chg || []); f.set('s.workdays', doc.settings.workdays); f.set('s.holidays', doc.settings.holidays); f.set('s.hcal', doc.settings.hcal || 'fr'); f.set('s.bridges', !!doc.settings.bridges); f.set('s.extra', doc.settings.extra || []); f.set('s.outlook', !!doc.settings.outlook); if (doc.settings.auto) f.set('s.auto', { min: doc.settings.auto.min, keep: doc.settings.auto.keep });
    for (const c of doc.resource.closures) f.set('c:' + c.id, { label: c.label, start: c.start, end: c.end });
    for (const m of doc.templates) f.set('m:' + m.id, { name: m.name, color: m.color, tasks: m.tasks, ...(m.kind ? { kind: m.kind } : {}) });
    for (const b of doc.library) f.set('b:' + E.libKey(b), { name: b.name, dur: b.dur, moyen: b.moyen, notes: b.notes, src: b.src, hidden: b.hidden });
    if (!raw) fixOrder(doc.projects);
    for (const p of doc.projects) {
      const k = 'p:' + p.id + '.'; f.set(k + 'x', 1); f.set(k + 'name', p.name); f.set(k + 'photo', p.photo || ''); f.set(k + 'color', p.color); f.set(k + 'ord', p.ord); f.set(k + 'parent', p.parent || ''); f.set(k + 'conf', p.conf || '');
      if (!raw) fixOrder(p.tasks);
      for (const t of p.tasks) {
        const q = 't:' + t.id + '.'; f.set(q + 'x', 1); f.set(q + 'p', p.id); f.set(q + 'parent', t.parent || '');
        for (const a of ['name', 'start', 'dur', 'moyen', 'done', 'notes', 'ord']) f.set(q + a, t[a]); f.set(q + 'mil', t.mil || ''); f.set(q + 'sym', t.sym || ''); f.set(q + 'prov', !!t.prov); f.set(q + 'prob', t.prob ?? null); f.set(q + 'pt', t.pt || null); f.set(q + 'ign', t.ign || null); f.set(q + 'conf', t.conf || ''); f.set(q + 'cfrom', t.cfrom || ''); f.set(q + 'who', t.who || '');
        for (const l of t.preds) f.set('l:' + t.id + ':' + l.id, { type: l.type, lag: l.lag, ...(l.off ? { off: true } : {}) });
      }
    }
    return f;
  }
  // Clés qui disent qu'un élément existe (projet, tâche, lien, arrêt…) : leur disparition vaut suppression.
  const isExistence = k => k[0] === 'b' || k[0] === 'm' || k[0] === 'c' || k[0] === 'l' || k.endsWith('.x');
  // Différences entre deux états à plat : [clé, ancienne valeur, nouvelle valeur].
  function diff(a, b) {                           // [clé, ancienne, nouvelle]
    const out = [];
    for (const [k, v] of b) if (!same(a.get(k), v)) out.push([k, a.get(k) ?? null, v]);
    for (const [k, v] of a) if (!b.has(k) && isExistence(k)) out.push([k, v, null]);
    return out;
  }
  // Champs connus d'un projet (PA) et d'une tâche (TA). Tout nouveau champ doit être ajouté ici ET dans flatten, sinon il est perdu.
  const PA = new Set(['x', 'name', 'photo', 'color', 'ord', 'parent', 'conf']), TA = new Set(['x', 'p', 'parent', 'mil', 'sym', 'prov', 'prob', 'pt', 'ign', 'conf', 'cfrom', 'who', 'name', 'start', 'dur', 'moyen', 'done', 'notes', 'ord']);
  // Valeurs à plat → document. still : sans recalculer les dates.
  function materialize(map, still) {              // still : sans décaler les dates
    const raw = { format: 'planwil', version: 1, resource: { closures: [] }, settings: {}, library: [], templates: [], projects: [] }, P = new Map(), T = new Map(), links = [];
    const get = (M, id) => { let o = M.get(id); if (!o) M.set(id, o = { id }); return o; };
    for (const [k, e] of map) {
      const v = e[1]; if (v == null) continue;
      if (k === 'r.name') raw.resource.name = v; else if (k === 'r.photo') raw.resource.photo = v; else if (k === 'r.logo') raw.resource.logo = v; else if (k === 'r.brand') raw.resource.brand = v; else if (k === 'r.confs') raw.resource.confs = v; else if (k === 'r.chg') raw.resource.chg = v; else if (k === 's.workdays') raw.settings.workdays = v; else if (k === 's.holidays') raw.settings.holidays = v; else if (k === 's.hcal') { if (v !== 'fr') raw.settings.hcal = v; } else if (k === 's.bridges') { if (v) raw.settings.bridges = true; } else if (k === 's.extra') { if (v && v.length) raw.settings.extra = v; } else if (k === 's.outlook') raw.settings.outlook = v; else if (k === 's.auto') raw.settings.auto = v;
      else if (k[0] === 'm') raw.templates.push({ ...v, id: k.slice(2) });
      else if (k[0] === 'b') raw.library.push(v);
      else if (k[0] === 'c') raw.resource.closures.push({ ...v, id: k.slice(2) });
      else if (k[0] === 'l') { const [, to, from] = k.split(':'); if (from) links.push([to, from, v]); }
      else { const i = k.lastIndexOf('.'); const a = k.slice(i + 1); if ((k[0] === 'p' ? PA : TA).has(a)) get(k[0] === 'p' ? P : T, k.slice(2, i))[a] = v; }
    }
    const byOrd = (a, b) => (a.ord || 0) - (b.ord || 0) || (a.id < b.id ? -1 : 1);
    for (const p of P.values()) if (p.x) { p.tasks = []; raw.projects.push(p); }
    for (const t of T.values()) { t.preds = []; const p = P.get(t.p); if (t.x && p && p.x) p.tasks.push(t); }
    links.sort((a, b) => a[0] + a[1] < b[0] + b[1] ? -1 : 1).forEach(([to, from, v]) => { const t = T.get(to); if (t) t.preds.push({ ...v, id: from }); });
    raw.resource.closures.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1);
    raw.projects.sort(byOrd); raw.projects.forEach(p => p.tasks.sort(byOrd));
    const doc = E.normalize(raw), cal = E.calendar(doc.settings);
    if (!still) E.propagate(cal, E.all(doc));
    return doc;
  }

  /* ----- réplique en mémoire ----- */
  const sizes = new WeakMap(), sizeOf = e => { let n = sizes.get(e.ch); if (n == null) sizes.set(e.ch, n = JSON.stringify(e.ch).length); return n; };
  // La valeur la plus récente l'emporte ; à égalité d'horodatage, le nom du poste départage, pour que tous les postes choisissent la même.
  const newer = (a, b) => !b || a[0] > b[0] || (a[0] === b[0] && a[2] > b[2]);
  // Réplique du planning sur ce poste : toutes les valeurs connues (map), celles écrites ici (own), annuler/rétablir, journal.
  class Replica {
    constructor(client) { this.client = client; this.map = new Map(); this.own = new Map(); this.clock = 0; this.undoStack = []; this.redoStack = []; this.log = []; this.user = ''; this.refresh(); }
    refresh() { this.doc = materialize(this.map); }
    tick() { return this.clock = Math.max(Date.now(), this.clock + 1); }
    /* fusionne les valeurs d'un fichier { clé: [horodatage, valeur] } ; renvoie le nombre de changements visibles */
    merge(data, client) {
      let n = 0;
      for (const k in data) {
        const e = data[k]; if (!Array.isArray(e) || !Number.isFinite(e[0]) || e[0] > 8e15) continue;
        const x = [e[0], e[1], client]; this.clock = Math.max(this.clock, e[0]);
        if (client === this.client && newer(x, this.own.get(k))) this.own.set(k, x);
        const cur = this.map.get(k); if (newer(x, cur)) { if (!cur || !same(cur[1], x[1])) n++; this.map.set(k, x); }
      }
      if (n) this.refresh(); return n;
    }
    write(changes) { const ts = this.tick(); for (const [k, v] of changes) { const e = [ts, v, this.client]; this.map.set(k, e); this.own.set(k, e); } this.refresh(); }
    /* aperçu du résultat d'une modification, sans l'enregistrer ; asked : dates voulues, avant décalage par les liens */
    preview(fn, hold) {                        // hold : les jalons qui bougent ne repoussent pas le reste
      const d = structuredClone(this.doc), r = fn(d); if (r === false) return null;
      const cal = E.calendar(d.settings); E.tidyDoc(d); this.asked = new Map(E.all(d).tasks.map(t => [t.id, t.start])); E.propagate(cal, E.all(d), false, hold ? new Map(E.all(this.doc).tasks.map(t => [t.id, t.start])) : null); E.settle(cal, E.all(d)); return d;
    }
    commit(fn, tag, hold) {
      const before = flatten(this.doc, true), d = this.preview(fn, hold); if (!d) return false;
      E.archive(this.doc, d);
      const ch = diff(before, flatten(d)); if (!ch.length) return false; for (const c of ch) if (c[0].endsWith('.start') && c[2] != null) { const q = this.asked.get(c[0].slice(2, -6)); if (c[1] == null && q && q !== c[2]) c[1] = q; if (q === c[1]) c[3] = 1; }      // 1 : simple conséquence des liens
      const was = this.doc, last = this.undoStack[this.undoStack.length - 1], now = Date.now(); this.write(ch.map(c => [c[0], c[2]]));
      if (tag && last && last.tag === tag && now - last.at < 3000 && last.was) { const k = this.log[this.log.length - 1]; if (k) Object.assign(k, E.describe(last.was, this.doc), { at: now }); } else this.note({ ...E.describe(was, this.doc), ch });
      if (tag && last && last.tag === tag && now - last.at < 3000) {
        for (const c of ch) { const o = last.ch.find(x => x[0] === c[0]); if (o) { o[2] = c[2]; if (!c[3]) o.length = 3; } else last.ch.push(c); } last.at = now; const k = this.log[this.log.length - 1]; if (k && k.ch) { k.ch = last.ch.map(c => [...c]); this.slim(); }
      } else { this.undoStack.push({ ch, tag, at: now, was: tag ? was : null }); if (this.undoStack.length > 200) this.undoStack.shift(); }
      this.redoStack = []; return true;
    }
    /* journal : seules les lignes écrites par ce poste sont gardées ici */
    note(e) { const z = this.log[this.log.length - 1]; this.log.push({ id: E.uid(), at: Math.max(Date.now(), z ? z.at + 1 : 0), user: this.user, ...e }); if (this.log.length > 300) this.log.splice(0, this.log.length - 300); if (e.ch) this.log[this.log.length - 1].ch = e.ch.map(c => [...c]); this.slim(); }
    /* Le détail (ch) permet de retirer une action. Seul le plus récent est gardé : 400 000 caractères en tout, pour un fichier léger. */
    slim() { let n = 0; for (let i = this.log.length - 1; i >= 0; i--) { const e = this.log[i]; if (!e.ch) continue; n += sizeOf(e); if (n > 4e5) delete e.ch; } }
    /* Retirer une action du journal : ce que deviendrait le planning.
       Une valeur changée depuis est gardée, sauf une date que seuls les liens ont déplacée : elle est recalculée. */
    removal(e, journal = this.log) {
      if (!e.ch) return null; const cur = k => { const x = this.map.get(k); return x ? x[1] ?? null : null; }, map = new Map(this.map), kept = [], lib = e.ch.every(c => c[0][0] === 'b'), later = new Map(), all = [...journal].sort((x, y) => x.at - y.at), on = new Set(activeLog(all.filter(x => x.id !== e.id))); let n = 0;
      const past = (k, v, at) => { for (let i = all.length - 1; i >= 0; i--) { const x = all[i], c = x.at < at && x.id !== e.id && x.ch && x.ch.find(c => c[0] === k); if (!c) continue; if (on.has(x) || !same(c[2], v)) break; v = c[1]; } return v; };      // valeur d'avant, sans l'effet des actions déjà retirées
      for (const x of all) if (x.ch && x.id !== e.id && x.at >= e.at) for (const c of x.ch) if (!later.has(c[0])) later.set(c[0], Object.assign([c], { at: x.at })); else later.get(c[0]).push(c);
      for (const [k, a0, b] of e.ch) {
        if (k[0] === 'b' && !lib) continue; const v = cur(k), a = past(k, a0, e.at); if (same(v, a)) continue; const l = later.get(k);
        if (same(v, b) || (isExistence(k) && a == null) || (k.endsWith('.start') && l && l.every(c => c[3]))) { map.set(k, [0, a, '']); n++; } else if (!k.endsWith('.ord')) kept.push(k);
      }
      const mine = new Set(e.ch.map(c => c[0])); for (const [k, l] of later) if (n && !mine.has(k) && k.endsWith('.start') && l[0][1] != null && l.every(c => c[3]) && same(cur(k), l[l.length - 1][2])) map.set(k, [0, past(k, l[0][1], l.at), '']);      // décalée depuis par les liens : à recalculer aussi
      for (const [k] of e.ch) if (k[0] === 't' && k.endsWith('.x') && n && map.get(k)[1]) { for (const f of TA) { const q = k.slice(0, -1) + f; if (f !== 'x' && cur(q) != null) map.set(q, [0, past(q, cur(q), Infinity), '']); } const id = k.slice(2, -2); for (const x of all) if (x.ch) for (const [q] of x.ch) if (q[0] === 'l' && q.slice(2).split(':').includes(id) && map.get(q) && map.get(q)[1] == null) map.set(q, [0, past(q, null, Infinity), '']); }      // activité qui revient : sans l'effet des actions retirées pendant son absence
      const to = materialize(map, true), doc = n ? this.preview(d => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, structuredClone(to)); }) : null; if (!doc) return { to: null, list: [], kept: [], lost: 0 };
      const own = new Set(e.ch.filter(c => c[0].endsWith('.x')).map(c => c[0].slice(2, -2))), ids = new Set(E.all(doc).tasks.map(t => t.id)), changed = diff(flatten(this.doc, true), flatten(structuredClone(doc))).length;
      return { to, list: changed ? E.describe(this.doc, doc, true).list : [], kept: kept.filter(k => { const id = k[0] === 'l' ? k.split(':')[1] : k.slice(2, k.lastIndexOf('.')); return k[0] === 't' || k[0] === 'l' ? ids.has(id) : k[0] === 'p' ? doc.projects.some(p => p.id === id) : true; }), lost: E.all(this.doc).tasks.filter(t => !ids.has(t.id) && !own.has(t.id)).length };
    }
    remove(e, journal, text) {
      const x = this.removal(e, journal); if (!x) return false; const ok = !!x.to && this.commit(d => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, x.to); });
      if (ok) { const l = this.log[this.log.length - 1], auto = k => k.endsWith('.start') && !e.ch.some(c => c[0] === k && !c[3]); for (const c of [...(l.ch || []), ...this.undoStack[this.undoStack.length - 1].ch]) if (c[1] != null && c[2] != null && auto(c[0])) c[3] = 1; l.text = text; l.rm = e.id; this.undoStack[this.undoStack.length - 1].rm = l.id; } else this.note({ text, rm: e.id, ...(e.p ? { p: e.p } : {}), ...(e.t ? { t: e.t } : {}) }); return ok ? true : 'line';
    }
    mergeLog(list) { const have = new Set(this.log.map(e => e.id)); const add = cleanLog(list).filter(e => !have.has(e.id)); if (add.length) this.log = this.log.concat(add).sort((a, b) => a.at - b.at).slice(-300); }
    /* copie indépendante, pour simuler */
    fork() { const r = new Replica('simulation'); r.map = new Map(this.map); r.clock = this.clock; r.user = this.user; r.refresh(); return r; }
    /* différences entre deux états, et leur report en une seule étape annulable */
    changesTo(a, b) { return diff(flatten(a, true), flatten(structuredClone(b))); }
    apply(ch, text) {
      const cur = k => { const e = this.map.get(k); return e ? e[1] : null; }, list = ch.map(c => [c[0], cur(c[0]), c[2]]).filter(c => !same(c[1], c[2])); if (!list.length) return false;
      const was = this.doc; this.write(list.map(c => [c[0], c[2]])); this.undoStack.push({ ch: list, at: 0 }); this.redoStack = []; const d = E.describe(was, this.doc); this.note({ ...d, text: text + ' : ' + d.text, ch: list }); return true;
    }
    /* Annuler ne touche pas à ce qu'un collègue a modifié depuis. */
    _swap(from, to, a, b) {
      const s = from.pop(); if (!s) return false;
      const cur = k => { const e = this.map.get(k); return e ? e[1] : null; };
      const ch = s.ch.filter(c => same(cur(c[0]), c[b])); if (ch.length) { const was = this.doc; this.write(ch.map(c => [c[0], c[a]])); const d = E.describe(was, this.doc); this.note({ ...d, text: (a === 1 ? 'Annulation : ' : 'Rétablissement : ') + d.text, ch: ch.map(c => a === 1 ? [c[0], c[2], c[1], ...c.slice(3)] : [...c]), ...(s.rm ? { rm: s.rm } : {}) }); if (s.rm) s.rm = this.log[this.log.length - 1].id; }
      to.push({ ch, at: 0, ...(s.rm ? { rm: s.rm } : {}) }); return ch.length ? true : 'other';
    }
    undo() { return this._swap(this.undoStack, this.redoStack, 1, 2); }
    redo() { return this._swap(this.redoStack, this.undoStack, 2, 1); }
    ownData() {                                  // allège : inutile de garder ce qu'un autre poste a remplacé
      const o = {}; for (const [k, e] of this.own) { if (this.map.get(k) === e || !newer(this.map.get(k), e)) o[k] = [e[0], e[1]]; else this.own.delete(k); } return o;
    }
  }

  /* ----- dossier partagé ----- */
  /* lignes de journal lues sur le partage : uniquement du texte et des nombres */
  const tx = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', cleanLog = l => (Array.isArray(l) ? l : []).filter(e => e && typeof e === 'object' && typeof e.id === 'string' && Number.isFinite(e.at)).map(e => ({ ...e, user: tx(e.user, 200), text: tx(e.text, 4000), ch: cleanCh(e.ch), rm: tx(e.rm, 80) || undefined }));
  // Nettoie une liste de changements lue sur disque (journal).
  const cleanCh = l => { if (!Array.isArray(l)) return undefined; const r = l.filter(c => Array.isArray(c) && typeof c[0] === 'string' && c.length >= 3).map(c => [c[0], c[1] ?? null, c[2] ?? null, ...(c[3] ? [1] : [])]); return r.length ? r : undefined; };
  /* Lignes du journal encore en vigueur : une action retirée disparaît, et revient si son retrait est lui-même retiré */
  const activeLog = l => { const off = new Set(); for (const e of [...l].sort((a, b) => b.at - a.at)) if (e.rm && !off.has(e.id)) off.add(e.rm); return l.filter(e => !off.has(e.id)); };
  // Dossier des données dans le dossier partagé, sous-dossier des sauvegardes, nom des copies automatiques et leur date.
  const SUB = 'PlanWil-donnees', BAK = 'sauvegardes', AUTO = /^auto-(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)\.json$/, autoAt = n => { const [, y, m, d, h, i, s] = AUTO.exec(n).map(Number); return new Date(y, m - 1, d, h, i, s).getTime(); };
  // Petite pause, pour réessayer une lecture ou une écriture.
  const wait = ms => new Promise(r => setTimeout(r, ms));
  /* À plusieurs, un fichier peut changer entre le moment où on l'ouvre et celui où on le lit. Le navigateur refuse alors la lecture
     (InvalidStateError, NotReadableError…) : c'est passager, il suffit de rouvrir le fichier. */
  const passing = e => !!e && /^(InvalidStateError|NotReadableError|AbortError|UnknownError|OperationError|SyntaxError)$/.test(e.name);
  // Lit un fichier, en réessayant s'il change pendant la lecture (fréquent à plusieurs) ; renvoie le contenu, une signature et la date.
  async function readFile(fh, parse = x => x, tries = 5) {
    for (let i = 1; ; i++) { try { const f = await fh.getFile(); return { json: parse(await f.text()), sig: f.lastModified + ':' + f.size, at: f.lastModified }; } catch (e) { if (i >= tries || !(passing(e) || (e.name === 'NotFoundError' && i < 3))) throw e; await wait(60 * i + Math.random() * 60); } }
  }
  // Lit un fichier JSON.
  const readJSON = (fh, tries) => readFile(fh, JSON.parse, tries);
  // Écrit un fichier texte, en réessayant si le partage réseau refuse un moment.
  async function writeText(dir, name, text) {
    let err; for (let i = 0; i < 6; i++) {
      let w; try { const fh = await dir.getFileHandle(name, { create: true }); w = await fh.createWritable(); await w.write(text); await w.close(); return; }
      catch (e) { err = e; try { if (w) await w.abort(); } catch (_) {} if (e && e.name === 'NotAllowedError') break; if (i < 5) await wait(150 * (i + 1) + Math.random() * 200); }
    } throw err;
  }
  /* Ajoute un fichier sans jamais en remplacer un : « nom (2).xlsx » si le nom est pris. Rend le nom retenu */
  async function writeNew(dir, name, data) {
    const i = name.lastIndexOf('.'), a = name.slice(0, i), x = name.slice(i); let n = name;
    for (let k = 2; ; k++) { try { await dir.getFileHandle(n); } catch (e) { if (e.name === 'NotFoundError') break; if (e.name !== 'TypeMismatchError') throw e; } if (k > 999) throw new Error('trop de fichiers'); n = `${a} (${k})${x}`; }
    try { await writeText(dir, n, data); } catch (e) { try { const h = await dir.getFileHandle(n); if (!(await h.getFile()).size) await dir.removeEntry(n); } catch (_) {} throw e; } return n;
  }
  /* Lit un planning sans l'ouvrir : rien n'est créé ni écrit dans le dossier. mine : modifications de ce poste pas encore envoyées */
  async function readOnly(dir, client, mine) {
    const own = n => n.toLowerCase() === SUB.toLowerCase(), found = []; let sub = own(dir.name) ? dir : null, n = 0;
    if (!sub) { for await (const [k, h] of dir.entries()) if (h.kind === 'directory' && own(k)) found.push(h); sub = found.find(h => h.name !== SUB) || found[0]; } if (!sub) throw new Error('Pas de planning PlanWil dans ce dossier.');
    const r = new Replica(client || 'lecture'); if (mine) r.merge(mine.data && mine.log ? mine.data : mine, r.client);
    for await (const [k, h] of sub.entries()) {
      if (h.kind !== 'file' || !/^poste-[\w]+\.json$/.test(k)) continue; let j = null;
      try { j = (await readJSON(h, 7)).json; } catch (e) { if (!passing(e)) throw e; }
      if (!j) throw new Error('Un fichier de ce planning est illisible pour le moment. Réessayez dans quelques secondes.'); if (j.format !== 'planwil-poste' || typeof j.client !== 'string') continue;
      if (j.version > 1) throw new Error('Ce planning vient d’une version plus récente de PlanWil.'); r.merge(j.data || {}, j.client); n++;
    }
    if (!n && !mine) throw new Error('Pas de planning PlanWil dans ce dossier.'); return r;
  }
  /* ----- modèles PowerPoint : sous-dossier « modeles », et fichiers .potx posés à côté du planning ----- */
  const TPL = 'modeles', isTpl = n => /\.(potx|pptx|potm|pptm)$/i.test(n) && !n.startsWith('~$');
  // Dossier « PlanWil-donnees » du dossier choisi (le dossier choisi lui-même s'il porte ce nom).
  async function subOf(dir) { const own = n => n.toLowerCase() === SUB.toLowerCase(); if (own(dir.name)) return dir; let f = null; for await (const [k, h] of dir.entries()) if (h.kind === 'directory' && own(k) && (!f || k === SUB)) f = h; return f; }
  // Modèles PowerPoint (.potx, .potm) trouvés dans le dossier et dans ses données.
  async function templates(dir) {
    const out = new Map(), sub = await subOf(dir); for await (const [k, h] of dir.entries()) if (h.kind === 'file' && /\.pot[xm]$/i.test(k) && isTpl(k)) out.set(k, h);
    if (sub) { try { for await (const [k, h] of (await sub.getDirectoryHandle(TPL)).entries()) if (h.kind === 'file' && isTpl(k)) out.set(k, h); } catch (e) { if (e.name !== 'NotFoundError') throw e; } }
    return [...out].map(([name, h]) => ({ name, file: () => h.getFile() })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  }
  // Range un modèle PowerPoint dans les données du planning.
  async function addTemplate(dir, name, data) { const sub = await subOf(dir); await writeText(await sub.getDirectoryHandle(TPL, { create: true }), name, data); }
  /* ----- éléments communs à plusieurs plannings -----
     Un arrêt garde son identifiant en passant d'un planning à l'autre : le partager de nouveau le met à jour, sans doublon. */
  const perKey = c => [E.plain(c.label), c.start, c.end].join('|');
  /* arrêts de d qui viennent du planning src et y ont été supprimés depuis */
  const goneFrom = (src, d) => d.resource.closures.filter(c => { const e = src.map.get('c:' + c.id); return e && e[1] === null; });
  /* Copie dans d les éléments choisis de src ; renvoie la liste de ce qui change. pick : { closures: [identifiants], gone, logo, week, templates, library } */
  function copyShared(src, d, pick) {
    const s = src.doc, R = d.resource, out = [], n = (k, a, b) => k && out.push(k > 1 ? `${k} ${b}` : `1 ${a}`), cp = x => structuredClone(x); let add = 0, up = 0, del = 0;
    for (const c of s.resource.closures) {
      if (!(pick.closures || []).includes(c.id)) continue; const o = R.closures.find(k => k.id === c.id);
      if (o) { if (!same([o.label, o.start, o.end], [c.label, c.start, c.end])) { Object.assign(o, c); up++; } }
      else if (!R.closures.some(k => perKey(k) === perKey(c))) { R.closures.push(cp(c)); add++; }
    }
    if (pick.gone) { const g = new Set(goneFrom(src, d).map(c => c.id)); del = g.size; if (del) R.closures = R.closures.filter(c => !g.has(c.id)); }
    R.closures.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1);
    n(add, 'arrêt ajouté', 'arrêts ajoutés'); n(up, 'arrêt modifié', 'arrêts modifiés'); n(del, 'arrêt supprimé', 'arrêts supprimés');
    if (pick.logo && s.resource.logo && (R.logo !== s.resource.logo || R.brand !== s.resource.brand)) { R.logo = s.resource.logo; R.brand = s.resource.brand; out.push('logo'); }
    if (pick.week && !(same([...d.settings.workdays].sort(), [...s.settings.workdays].sort()) && d.settings.holidays === s.settings.holidays && (d.settings.hcal || 'fr') === (s.settings.hcal || 'fr') && !!d.settings.bridges === !!s.settings.bridges && same(d.settings.extra || [], s.settings.extra || []))) { d.settings.workdays = [...s.settings.workdays]; d.settings.holidays = s.settings.holidays; d.settings.hcal = s.settings.hcal || 'fr'; d.settings.bridges = !!s.settings.bridges; d.settings.extra = cp(s.settings.extra || []); out.push('semaine de travail'); }
    if (pick.templates) {
      let k = 0; for (const m of s.templates) { const i = d.templates.findIndex(x => x.id === m.id || ((x.kind || '') === (m.kind || '') && E.plain(x.name) === E.plain(m.name))), x = i < 0 ? cp(m) : { ...cp(m), id: d.templates[i].id }; if (i < 0) d.templates.push(x); else if (same(d.templates[i], x)) continue; else d.templates[i] = x; k++; } n(k, 'modèle', 'modèles');
    }
    if (pick.library) {
      const have = new Set(E.library(d).map(E.libKey)); let k = 0; for (const b of E.library(s)) if (!b.hidden && !have.has(E.libKey(b))) { have.add(E.libKey(b)); d.library.push({ name: b.name, dur: b.dur, moyen: b.moyen, notes: b.notes, src: b.src[0] || '', hidden: false }); k++; } n(k, 'activité enregistrée', 'activités enregistrées');
    }
    return out;
  }
  // Partage : lit les fichiers des autres postes, écrit celui de ce poste, signale qui est là et l'état de la connexion.
  class Share {
    constructor({ dir, replica, user, cache, onChange, onStatus, onPresence, agenda }) {
      Object.assign(this, { dir, r: replica, user, cache, onChange, onStatus, onPresence, agenda }); this.here = null; this.beatAt = 0; this.peers = new Map(); this.logs = new Map(); replica.user = user; this.sigs = new Map(); this.users = new Map(); this.dirty = false; this.rev = 0; this.n = 0; this.file = 'poste-' + replica.client + '.json'; this.late = new Map(); this.fails = 0;
    }
    async open() {
      // le sous-dossier peut exister avec une autre casse (« Planwil-donnees » dans les premières versions)
      const own = n => n.toLowerCase() === SUB.toLowerCase(); this.sub = own(this.dir.name) ? this.dir : null;
      if (!this.sub) { const found = []; for await (const [n, h] of this.dir.entries()) if (h.kind === 'directory' && own(n)) found.push(h); this.sub = found.find(h => h.name !== SUB) || found[0] || await this.dir.getDirectoryHandle(SUB, { create: true }); }
      const c = await this.cache.load(); if (c) { this.r.merge(c.data && c.log ? c.data : c, this.r.client); this.r.mergeLog(c.log); this.dirty = true; }
      await this.sync(); for (let i = 1; i < 5 && passing(this.error); i++) { await wait(300 * i); await this.sync(); } if (this.error) throw this.error;
      this.timer = setInterval(() => this.sync(), 4000); this.daily = setInterval(() => this.backup(), 3600000); this.backup(); this.autoFrom = Date.now(); this.autoT = setInterval(() => this.autosave(), 20000);
    }
    close() { clearInterval(this.timer); clearInterval(this.daily); clearInterval(this.autoT); clearTimeout(this.soon); this.closed = true; return this.leave(); }
    touched() { this.dirty = true; this.rev++; this.cache.save({ data: this.r.ownData(), log: this.r.log }); clearTimeout(this.soon); this.soon = setTimeout(() => this.sync(), 250); this.onStatus('saving'); }
    sync() {                                      // une seule synchronisation à la fois
      if (this.busy) { this.again = true; return this.busy; }
      this.busy = this._sync().then(() => { this.error = null; this.fails = 0; }, e => { this.error = e; this.fails++; }).then(() => {
        this.busy = null; if (this.closed) return; const soft = passing(this.error) && this.fails < 4;      // gêne passagère : on réessaie sans alarmer, les modifications sont gardées sur le poste
        if (soft && this.timer) { clearTimeout(this.soon); this.soon = setTimeout(() => this.sync(), 700 * this.fails); } this.onStatus(this.error && !soft ? 'error' : this.dirty || this.error ? 'saving' : 'saved', this.error && !soft ? this.error : null);
        if (this.again) { this.again = false; if (!this.error) return this.sync(); }
      }); return this.busy;
    }
    /* Tout envoyer avant de quitter : insiste si le dossier est seulement occupé */
    async flush() { for (let i = 0; i < 5 && this.dirty && (!i || !this.error || passing(this.error)); i++) { if (i) await wait(200 * i); await this.sync(); } }
    /* Collègue dont le fichier reste illisible depuis plus d'une minute */
    get stuckUser() { const u = this.stuck && this.users.get(this.stuck.slice(6, -5)); return this.stuck ? u ? u.user : 'un collègue' : ''; }
    async _sync() {
      const full = this.n++ % 8 === 0, jobs = [], pres = []; let changed = 0, who = null, stuck = null;
      for await (const [name, h] of this.sub.entries()) {
        if (h.kind === 'file' && /^present-[\w]+\.json$/.test(name)) pres.push([name, h]);
        if (h.kind !== 'file' || !/^poste-[\w]+\.json$/.test(name)) continue;
        jobs.push((async () => {
          // un fichier illisible à cet instant est relu au passage suivant ; il n'est signalé que s'il le reste plus d'une minute
          let x; try { const f = await h.getFile(); if (!full && this.sigs.get(name) === f.lastModified + ':' + f.size) return this.late.delete(name); if (!f.size) return; x = await readJSON(h, 3); this.late.delete(name); }
          catch (e) { if (e.name === 'NotFoundError') return; if (!passing(e)) throw e; this.sigs.delete(name); if (!this.late.has(name)) this.late.set(name, Date.now()); if (Date.now() - this.late.get(name) > 60000) stuck = name; return; }
          const j = x.json, sig = x.sig;
          if (!j || j.format !== 'planwil-poste' || typeof j.client !== 'string') return;
          if (j.version > 1) throw new Error('Un collègue utilise une version plus récente de PlanWil. Ouvrez la même version.');
          if (j.client === this.r.client) this.r.mergeLog(j.log); else this.logs.set(j.client, cleanLog(j.log)); const n = this.r.merge(j.data || {}, j.client); this.sigs.set(name, sig); const us = tx(j.user, 200) || 'Anonyme'; this.users.set(j.client, { user: us, at: Number.isFinite(j.at) ? j.at : 0 });
          if (n && j.client !== this.r.client) { changed += n; who = us; }
        })());
      }
      await Promise.all(jobs); this.stuck = stuck; this.presence(pres);                     // sans attendre : la présence ne doit jamais gêner l'enregistrement
      if (changed) { this.onChange(who); this.agendaAt = Date.now() + 3000 + Math.random() * 9000; }      // laisse à l'auteur le temps d'écrire l'agenda
      if (this.dirty) {
        const go = async () => {
          const rev = this.rev;                   // deux onglets du même poste partagent ce fichier : on relit avant d'écrire
          try { const { json } = await readJSON(await this.sub.getFileHandle(this.file)); if (json.client === this.r.client) this.r.mergeLog(json.log); if (json.client === this.r.client && this.r.merge(json.data, json.client)) this.onChange(null); } catch (e) { if (e.name !== 'NotFoundError' && e.name !== 'SyntaxError') throw e; }
          const at = Date.now();
          await writeText(this.sub, this.file, JSON.stringify({ format: 'planwil-poste', version: 1, client: this.r.client, user: this.user, at, data: this.r.ownData(), log: this.r.log }));
          this.users.set(this.r.client, { user: this.user, at }); if (rev === this.rev) this.dirty = false; else this.again = true;
        };
        if (navigator.locks) await navigator.locks.request('planwil-' + this.r.client, go); else await go();
        this.agendaAt = 1;
      }
      if (this.agendaAt && Date.now() >= this.agendaAt) { this.agendaAt = 0; try { await this.writeAgenda(); } catch (e) { this.agendaAt = Date.now() + 15000; } }
    }
    /* Qui a le planning ouvert : chaque poste rafraîchit son fichier « present-… » toutes les 20 s.
       Les âges se comparent sur l'horloge du partage (date des fichiers), car celles des postes peuvent différer. */
    async presence(list) {
      if (this.closed || this.beating || !this.onPresence) return; let done; this.beating = new Promise(r => { done = r; });
      try {
        const mine = 'present-' + this.r.client + '.json';
        if (Date.now() - this.beatAt > 20000) {
          await writeText(this.sub, mine, JSON.stringify({ format: 'planwil-present', version: 1, client: this.r.client, user: this.user }));
          this.beatAt = Date.now(); this.skew = (await (await this.sub.getFileHandle(mine)).getFile()).lastModified - this.beatAt;
        }
        const now = Date.now() + this.skew, here = [];
        for (const [name, h] of list) {
          if (name === mine) continue;
          try {
            const f = await h.getFile(), age = now - f.lastModified; if (age > 100000) { this.peers.delete(name); if (age > 864e5) await this.sub.removeEntry(name); continue; }
            let o = this.peers.get(name); if (!o || o.at !== f.lastModified) { try { const j = JSON.parse(await f.text()); if (j.format === 'planwil-present') this.peers.set(name, o = { at: f.lastModified, client: String(j.client), user: tx(j.user, 200) || 'Anonyme' }); } catch (e) { /* en cours d'écriture */ } }
            if (o) here.push({ client: o.client, user: o.user });
          } catch (e) { /* parti entre-temps */ }
        }
        here.sort((a, b) => a.user.localeCompare(b.user, 'fr') || (a.client < b.client ? -1 : 1));
        if (!this.closed && JSON.stringify(here) !== JSON.stringify(this.here)) { this.here = here; this.onPresence(here); }
      } catch (e) { console.warn('présence', e); }
      this.beating = null; done();
    }
    async leave() { try { this.beatAt = 0; if (this.closed) await this.beating; if (this.sub) await this.sub.removeEntry('present-' + this.r.client + '.json'); } catch (e) { /* jamais écrit, ou partage coupé : il expirera */ } }
    /* Fichier lu par la synchronisation Outlook. Il se déduit du planning : le plus récent gagne. */
    async writeAgenda() {
      if (!this.r.doc.settings.outlook) return; let rev = 0; for (const e of this.r.map.values()) rev = Math.max(rev, e[0]);
      const { name, events } = this.agenda(this.r.doc); let old = null; try { old = (await readJSON(await this.sub.getFileHandle('agenda.json'))).json; } catch (e) { /* absent ou illisible : on le réécrit */ }
      if (old && (old.rev > rev || (JSON.stringify(old.events) === JSON.stringify(events) && old.name === name))) return;
      await writeText(this.sub, 'agenda.json', JSON.stringify({ format: 'planwil-agenda', version: 1, rev, at: Date.now(), name, events }));
    }
    journal() { return [...this.logs.values()].flat().concat(this.r.log).sort((a, b) => b.at - a.at); }
    /* copie complète avant une opération importante ; les 20 dernières sont conservées */
    async snapshot(why = 'simulation') {
      const d = await this.sub.getDirectoryHandle(BAK, { create: true }), n = new Date(), z = x => String(x).padStart(2, '0'), names = [];
      await writeText(d, `planning-avant-${why}-${E.toISO(E.today())}-${z(n.getHours())}${z(n.getMinutes())}${z(n.getSeconds())}.json`, JSON.stringify(this.r.doc, null, 1));
      for await (const [k] of d.entries()) if (k.startsWith(`planning-avant-${why}-`)) names.push(k); names.sort(); for (const k of names.slice(0, -20)) await d.removeEntry(k);
    }
    /* Copie automatique, si le planning a changé. Un seul poste la fait : celui qui voit le premier que la dernière est assez ancienne. */
    async autosave(now) {
      const a = this.r.doc.settings.auto, rev = () => { let m = 0; for (const e of this.r.map.values()) m = Math.max(m, e[0]); return m; }; if (this.closed || this.autoBusy || (!now && (!a || !a.min || this.error || Date.now() - this.autoFrom < a.min * 6e4 || this.autoRev === rev()))) return false; this.autoBusy = true;
      try {
        const d = await this.sub.getDirectoryHandle(BAK, { create: true }), l = []; for await (const [k, h] of d.entries()) if (h.kind === 'file' && AUTO.test(k)) l.push([k, h]); l.sort((x, y) => x[0] < y[0] ? -1 : 1);
        const last = l[l.length - 1], at = last ? autoAt(last[0]) : 0, body = JSON.stringify(this.r.doc), v = rev(); if (!now && last && Math.abs(Date.now() - at) < a.min * 6e4) { this.autoFrom = at; return false; }
        if (last) { try { const { saved, ...o } = (await readJSON(last[1])).json; if (JSON.stringify(o) === body) { this.autoRev = v; return now ? 'same' : false; } } catch (e) { /* illisible : on en refait une */ } }
        const n = new Date(), z = x => String(x).padStart(2, '0'), name = `auto-${n.getFullYear()}-${z(n.getMonth() + 1)}-${z(n.getDate())}-${z(n.getHours())}${z(n.getMinutes())}${z(n.getSeconds())}.json`;
        await writeText(d, name, JSON.stringify({ ...this.r.doc, saved: { by: this.user, at: Date.now() } })); this.autoRev = v; this.autoFrom = Date.now(); if (!l.some(x => x[0] === name)) l.push([name]); for (const [k] of l.slice(0, -(a ? a.keep : 20))) await d.removeEntry(k); return true;
      } catch (e) { if (now) throw e; console.warn('sauvegarde automatique', e); return false; } finally { this.autoBusy = false; }
    }
    /* Toutes les copies du dossier, les plus récentes d'abord. kind : auto, day, ou la raison d'une copie « avant… » */
    async backups() {
      const out = []; let d; try { d = await this.sub.getDirectoryHandle(BAK); } catch (e) { if (e.name === 'NotFoundError') return out; throw e; }
      for await (const [name, h] of d.entries()) { if (h.kind !== 'file') continue; const m = /^planning-avant-([a-z-]+?)-\d{4}-/.exec(name), kind = AUTO.test(name) ? 'auto' : /^planning-\d{4}-\d\d-\d\d\.json$/.test(name) ? 'day' : m ? m[1] : null; if (kind) out.push({ name, kind, h, at: kind === 'auto' ? autoAt(name) : (await h.getFile()).lastModified }); }
      return out.sort((a, b) => b.at - a.at);
    }
    async readBackup(b) { const { json } = await readJSON(b.h), by = json && json.saved && tx(json.saved.by, 200); return { doc: E.normalize(json), by: by || '' }; }
    lastEdit() { let b = null; for (const [c, u] of this.users) if (!b || u.at > b.at) b = { ...u, me: c === this.r.client }; return b; }
    async backup() {                              // une copie complète par jour, 30 conservées
      try {
        if (!this.r.doc.projects.length) return;
        const d = await this.sub.getDirectoryHandle(BAK, { create: true }), name = 'planning-' + E.toISO(E.today()) + '.json', names = [];
        for await (const [n] of d.entries()) if (/^planning-[\d-]+\.json$/.test(n)) names.push(n);
        if (!names.includes(name)) { await writeText(d, name, JSON.stringify(this.r.doc, null, 1)); names.push(name); }
        names.sort(); for (const n of names.slice(0, -30)) await d.removeEntry(n);
      } catch (e) { console.warn('sauvegarde', e); }
    }
  }

  /* ----- mémoire du navigateur (dossier choisi, modifications en attente) ----- */
  const idb = {
    db() { return this._p || (this._p = new Promise((ok, ko) => { const q = indexedDB.open('planwil', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); })); },
    async wipe() { try { const d = await this.db(); await new Promise((ok, ko) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = ok; t.onerror = () => ko(t.error); }); this.closed = true; return true; } catch (e) { return false; } },
    async get(k) { try { const d = await this.db(); return await new Promise((ok, ko) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); }); } catch (e) { return undefined; } },
    async set(k, v) { if (this.closed) return false; try { const d = await this.db(); await new Promise((ok, ko) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); return true; } catch (e) { console.warn('idb', e); return false; } }
  };
  /* Dossiers de travail partagés : une liste posée à côté de PlanWil.html, dans un fichier de style.
     Une page ouverte depuis un dossier ne peut pas lire un fichier voisin, sauf une feuille de style : la liste y est une simple variable, jamais exécutée. */
  const PUB = 'PlanWil-partages.css', VAR = '--planwil-partages';
  // Nettoie un texte lu dans un fichier : caractères de contrôle et d'inversion de sens retirés, longueur limitée.
  const clean = (x, n) => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n) : '';
  /* Chemin Windows, tel que copié dans l'Explorateur (guillemets compris) ; null s'il n'est pas complet */
  const winPath = s => { const p = clean(s, 1000).replace(/^["'\u201c\u00ab\s]+|["'\u201d\u00bb\s]+$/g, '').replace(/\//g, '\\').replace(/(.)\\{2,}/g, '$1\\').replace(/\\+$/, ''); return /^[a-z]:(\\[^<>:"|?*]+)?$/i.test(p) || /^\\\\[^\\<>:"|?*]+\\[^<>:"|?*]+$/.test(p) ? p : null; };
  // Sous-dossiers de dir qui mènent à p (chemins Windows) ; null si p n'est pas dans dir.
  const under = (p, dir) => { const a = p.toLowerCase(), b = dir.toLowerCase(); return a === b ? [] : a.startsWith(b + '\\') ? p.slice(dir.length + 1).split('\\') : null; };      // sous-dossiers de dir jusqu'à p
  /* Le même dossier, vu d'un autre poste : base et here désignent tous deux le dossier de PlanWil.html (lettre de lecteur différente, ou chemin réseau) */
  function seenFrom(path, base, here) {
    if (!base || !here) return path; const a = base.split('\\'), b = here.split('\\'); while (a.length > 1 && b.length > (here.startsWith('\\\\') ? 4 : 1) && a[a.length - 1].toLowerCase() === b[b.length - 1].toLowerCase()) { a.pop(); b.pop(); }
    const r = under(path, a.join('\\')); return r ? [...b, ...r].join('\\') : path;
  }
  // Nettoie la liste des dossiers de travail partagés : 200 au plus, chemins Windows valides seulement.
  const pubClean = l => (Array.isArray(l) ? l : []).slice(0, 200).map(e => { const path = e && typeof e === 'object' && winPath(e.path), id = path && clean(e.id, 60); return id ? { id, name: clean(e.name, 120) || path.split('\\').pop(), path, base: winPath(e.base) || '', by: clean(e.by, 120), at: Number.isFinite(e.at) ? e.at : 0 } : null; }).filter((e, i, a) => e && a.findIndex(x => x && x.id === e.id) === i);
  // Contenu du fichier PlanWil-partages.css, qui transporte la liste des dossiers de travail (une feuille de style est le seul fichier que la page peut lire à côté d'elle sans autorisation).
  const pubText = l => `/* Dossiers de travail partagés. Fichier géré par PlanWil : ne pas modifier à la main. */\n:root{${VAR}:"${encodeURIComponent(JSON.stringify(l))}"}\n`;
  // Relit la liste des dossiers de travail depuis ce fichier ; liste vide s'il est abîmé.
  const pubParse = s => { try { const m = /%[\w%!'()*.~-]+/.exec(String(s)); return m ? pubClean(JSON.parse(decodeURIComponent(m[0]))) : []; } catch (e) { return []; } };
  // Charge PlanWil-partages.css, posé à côté de PlanWil.html, et en extrait la liste.
  function pubLoad() {
    return new Promise(ok => { const l = document.createElement('link'); let done = false; const end = v => { if (done) return; done = true; l.remove(); ok(v); }; l.rel = 'stylesheet'; l.href = PUB + '?' + Date.now(); l.onerror = () => end([]); l.onload = () => end(pubParse(getComputedStyle(document.documentElement).getPropertyValue(VAR))); setTimeout(() => end([]), 5000); document.head.append(l); });
  }
  /* Modifie la liste dans le dossier de PlanWil.html, à partir de son état actuel */
  async function pubEdit(dir, fn) {
    let now = []; try { now = pubParse((await readFile(await dir.getFileHandle(PUB))).json.split('{')[1]); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    const l = pubClean(fn(now)); await writeText(dir, PUB, pubText(l)); return l;
  }
  // Le dossier contient-il un planning ?
  const hasPlan = async dir => !!await subOf(dir);
  // Interface publique de ce fichier.
  const api = { passing, PUB, winPath, under, seenFrom, pubClean, pubText, pubParse, pubLoad, pubEdit, hasPlan, flatten, diff, materialize, Replica, Share, readOnly, writeText, writeNew, copyShared, goneFrom, idb, SUB, templates, addTemplate, isTpl, activeLog };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Store = api;
})(this);
