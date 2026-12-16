/* Planwil – données partagées.
   Le planning est éclaté en petites valeurs datées (« t:abc.start » → [horodatage, valeur]).
   Chaque poste n'écrit QUE son propre fichier ; le planning affiché est la réunion de tous les
   fichiers, la valeur la plus récente l'emportant champ par champ. Il n'y a donc jamais deux
   personnes qui écrivent dans le même fichier. */
(function (root) {
  'use strict';
  const E = root.Engine || require('./engine.js');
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
  function flatten(doc, raw) {                    // raw : sans toucher aux numéros d'ordre
    const f = new Map();
    f.set('r.name', doc.resource.name); f.set('r.photo', doc.resource.photo || ''); f.set('s.workdays', doc.settings.workdays); f.set('s.holidays', doc.settings.holidays);
    for (const c of doc.resource.closures) f.set('c:' + c.id, { label: c.label, start: c.start, end: c.end });
    for (const b of doc.library) f.set('b:' + E.libKey(b), { name: b.name, dur: b.dur, moyen: b.moyen, notes: b.notes, src: b.src, hidden: b.hidden });
    if (!raw) fixOrder(doc.projects);
    for (const p of doc.projects) {
      const k = 'p:' + p.id + '.'; f.set(k + 'x', 1); f.set(k + 'name', p.name); f.set(k + 'photo', p.photo || ''); f.set(k + 'color', p.color); f.set(k + 'ord', p.ord);
      if (!raw) fixOrder(p.tasks);
      for (const t of p.tasks) {
        const q = 't:' + t.id + '.'; f.set(q + 'x', 1); f.set(q + 'p', p.id); f.set(q + 'parent', t.parent || '');
        for (const a of ['name', 'start', 'dur', 'moyen', 'done', 'notes', 'ord']) f.set(q + a, t[a]);
        for (const l of t.preds) f.set('l:' + t.id + ':' + l.id, { type: l.type, lag: l.lag });
      }
    }
    return f;
  }
  const isExistence = k => k[0] === 'b' || k[0] === 'c' || k[0] === 'l' || k.endsWith('.x');
  function diff(a, b) {                           // [clé, ancienne, nouvelle]
    const out = [];
    for (const [k, v] of b) if (!same(a.get(k), v)) out.push([k, a.get(k) ?? null, v]);
    for (const [k, v] of a) if (!b.has(k) && isExistence(k)) out.push([k, v, null]);
    return out;
  }
  function materialize(map) {
    const raw = { format: 'planwil', version: 1, resource: { closures: [] }, settings: {}, library: [], projects: [] }, P = new Map(), T = new Map(), links = [];
    const get = (M, id) => { let o = M.get(id); if (!o) M.set(id, o = { id }); return o; };
    for (const [k, e] of map) {
      const v = e[1]; if (v == null) continue;
      if (k === 'r.name') raw.resource.name = v; else if (k === 'r.photo') raw.resource.photo = v; else if (k === 's.workdays') raw.settings.workdays = v; else if (k === 's.holidays') raw.settings.holidays = v;
      else if (k[0] === 'b') raw.library.push(v);
      else if (k[0] === 'c') raw.resource.closures.push({ id: k.slice(2), ...v });
      else if (k[0] === 'l') { const [, to, from] = k.split(':'); links.push([to, from, v]); }
      else { const i = k.lastIndexOf('.'); get(k[0] === 'p' ? P : T, k.slice(2, i))[k.slice(i + 1)] = v; }
    }
    const byOrd = (a, b) => (a.ord || 0) - (b.ord || 0) || (a.id < b.id ? -1 : 1);
    for (const p of P.values()) if (p.x) { p.tasks = []; raw.projects.push(p); }
    for (const t of T.values()) { t.preds = []; const p = P.get(t.p); if (t.x && p && p.x) p.tasks.push(t); }
    links.sort((a, b) => a[0] + a[1] < b[0] + b[1] ? -1 : 1).forEach(([to, from, v]) => { const t = T.get(to); if (t) t.preds.push({ id: from, ...v }); });
    raw.resource.closures.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1);
    raw.projects.sort(byOrd); raw.projects.forEach(p => p.tasks.sort(byOrd));
    const doc = E.normalize(raw), cal = E.calendar(doc.settings);
    doc.projects.forEach(p => E.propagate(cal, p));
    return doc;
  }

  /* ----- réplique en mémoire ----- */
  const newer = (a, b) => !b || a[0] > b[0] || (a[0] === b[0] && a[2] > b[2]);
  class Replica {
    constructor(client) { this.client = client; this.map = new Map(); this.own = new Map(); this.clock = 0; this.undoStack = []; this.redoStack = []; this.refresh(); }
    refresh() { this.doc = materialize(this.map); }
    tick() { return this.clock = Math.max(Date.now(), this.clock + 1); }
    /* fusionne les valeurs d'un fichier { clé: [horodatage, valeur] } ; renvoie le nombre de changements visibles */
    merge(data, client) {
      let n = 0;
      for (const k in data) {
        const e = data[k]; if (!Array.isArray(e) || !Number.isFinite(e[0])) continue;
        const x = [e[0], e[1], client]; this.clock = Math.max(this.clock, e[0]);
        if (client === this.client && newer(x, this.own.get(k))) this.own.set(k, x);
        const cur = this.map.get(k); if (newer(x, cur)) { if (!cur || !same(cur[1], x[1])) n++; this.map.set(k, x); }
      }
      if (n) this.refresh(); return n;
    }
    write(changes) { const ts = this.tick(); for (const [k, v] of changes) { const e = [ts, v, this.client]; this.map.set(k, e); this.own.set(k, e); } this.refresh(); }
    /* aperçu du résultat d'une modification, sans l'enregistrer */
    preview(fn) {
      const d = structuredClone(this.doc), r = fn(d); if (r === false) return null;
      const cal = E.calendar(d.settings); d.projects.forEach(p => { E.tidy(p); E.propagate(cal, p); }); return d;
    }
    commit(fn, tag) {
      const before = flatten(this.doc, true), d = this.preview(fn); if (!d) return false;
      E.archive(this.doc, d);
      const ch = diff(before, flatten(d)); if (!ch.length) return false;
      this.write(ch.map(c => [c[0], c[2]]));
      const last = this.undoStack[this.undoStack.length - 1], now = Date.now();
      if (tag && last && last.tag === tag && now - last.at < 3000) {
        for (const c of ch) { const o = last.ch.find(x => x[0] === c[0]); if (o) o[2] = c[2]; else last.ch.push(c); } last.at = now;
      } else { this.undoStack.push({ ch, tag, at: now }); if (this.undoStack.length > 200) this.undoStack.shift(); }
      this.redoStack = []; return true;
    }
    /* Annuler ne touche pas à ce qu'un collègue a modifié depuis. */
    _swap(from, to, a, b) {
      const s = from.pop(); if (!s) return false;
      const cur = k => { const e = this.map.get(k); return e ? e[1] : null; };
      const ch = s.ch.filter(c => same(cur(c[0]), c[b])); if (ch.length) this.write(ch.map(c => [c[0], c[a]]));
      to.push({ ch, at: 0 }); return ch.length ? true : 'other';
    }
    undo() { return this._swap(this.undoStack, this.redoStack, 1, 2); }
    redo() { return this._swap(this.redoStack, this.undoStack, 2, 1); }
    ownData() {                                  // allège : inutile de garder ce qu'un autre poste a remplacé
      const o = {}; for (const [k, e] of this.own) { if (this.map.get(k) === e || !newer(this.map.get(k), e)) o[k] = [e[0], e[1]]; else this.own.delete(k); } return o;
    }
  }

  /* ----- dossier partagé ----- */
  const SUB = 'Planwil-donnees', BAK = 'sauvegardes';
  async function readJSON(fh) { const f = await fh.getFile(); return { json: JSON.parse(await f.text()), sig: f.lastModified + ':' + f.size, at: f.lastModified }; }
  async function writeText(dir, name, text) {
    let err; for (let i = 0; i < 5; i++) {
      let w; try { const fh = await dir.getFileHandle(name, { create: true }); w = await fh.createWritable(); await w.write(text); await w.close(); return; }
      catch (e) { err = e; try { if (w) await w.abort(); } catch (_) {} if (e && e.name === 'NotAllowedError') break; await new Promise(r => setTimeout(r, 150 * (i + 1) + Math.random() * 200)); }
    } throw err;
  }
  class Share {
    constructor({ dir, replica, user, cache, onChange, onStatus }) {
      Object.assign(this, { dir, r: replica, user, cache, onChange, onStatus }); this.sigs = new Map(); this.users = new Map(); this.dirty = false; this.rev = 0; this.n = 0; this.file = 'poste-' + replica.client + '.json';
    }
    async open() {
      this.sub = this.dir.name === SUB ? this.dir : await this.dir.getDirectoryHandle(SUB, { create: true });
      const c = await this.cache.load(); if (c) { this.r.merge(c, this.r.client); this.dirty = true; }
      await this.sync(); if (this.error) throw this.error;
      this.timer = setInterval(() => this.sync(), 4000); this.daily = setInterval(() => this.backup(), 3600000); this.backup();
    }
    close() { clearInterval(this.timer); clearInterval(this.daily); clearTimeout(this.soon); this.closed = true; }
    touched() { this.dirty = true; this.rev++; this.cache.save(this.r.ownData()); clearTimeout(this.soon); this.soon = setTimeout(() => this.sync(), 250); this.onStatus('saving'); }
    sync() {                                      // une seule synchronisation à la fois
      if (this.busy) { this.again = true; return this.busy; }
      this.busy = this._sync().then(() => { this.error = null; }, e => { this.error = e; }).then(() => {
        this.busy = null; if (this.closed) return; this.onStatus(this.error ? 'error' : this.dirty ? 'saving' : 'saved', this.error);
        if (this.again) { this.again = false; if (!this.error) return this.sync(); }
      }); return this.busy;
    }
    async _sync() {
      const full = this.n++ % 8 === 0, jobs = []; let changed = 0, who = null;
      for await (const [name, h] of this.sub.entries()) {
        if (h.kind !== 'file' || !/^poste-[\w]+\.json$/.test(name)) continue;
        jobs.push((async () => {
          const f = await h.getFile(), sig = f.lastModified + ':' + f.size; if (!full && this.sigs.get(name) === sig) return;
          let j; try { j = JSON.parse(await f.text()); } catch (e) { if (f.size === 0) return; this.bad = name; return; }   // fichier en cours d'écriture : on relira
          if (!j || j.format !== 'planwil-poste') return;
          if (j.version > 1) throw new Error('Un collègue utilise une version plus récente de Planwil. Ouvrez la même version.');
          const n = this.r.merge(j.data || {}, j.client); this.sigs.set(name, sig); this.users.set(j.client, { user: j.user, at: j.at });
          if (n && j.client !== this.r.client) { changed += n; who = j.user; }
        })());
      }
      await Promise.all(jobs);
      if (changed) this.onChange(who);
      if (this.dirty) {
        const go = async () => {
          const rev = this.rev;                   // deux onglets du même poste partagent ce fichier : on relit avant d'écrire
          try { const { json } = await readJSON(await this.sub.getFileHandle(this.file)); if (json.client === this.r.client && this.r.merge(json.data, json.client)) this.onChange(null); } catch (e) { if (e.name !== 'NotFoundError' && !(e instanceof SyntaxError)) throw e; }
          const at = Date.now();
          await writeText(this.sub, this.file, JSON.stringify({ format: 'planwil-poste', version: 1, client: this.r.client, user: this.user, at, data: this.r.ownData() }));
          this.users.set(this.r.client, { user: this.user, at }); if (rev === this.rev) this.dirty = false; else this.again = true;
        };
        if (navigator.locks) await navigator.locks.request('planwil-' + this.r.client, go); else await go();
      }
    }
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
    async get(k) { try { const d = await this.db(); return await new Promise((ok, ko) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); }); } catch (e) { return undefined; } },
    async set(k, v) { try { const d = await this.db(); await new Promise((ok, ko) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); return true; } catch (e) { console.warn('idb', e); return false; } }
  };
  const api = { flatten, diff, materialize, Replica, Share, idb, SUB };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Store = api;
})(this);
