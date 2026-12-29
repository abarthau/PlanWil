// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Tests à données aléatoires (« fuzzing » par propriétés, avec fast-check) des portes d'entrée de PlanWil :
// un fichier planning quelconque, un planning abîmé, un commentaire mis en forme, deux postes qui modifient en même temps.
// Quelles que soient les données, PlanWil doit refuser proprement ou rendre un planning valide et stable, jamais planter.
const test = require('node:test'), A = require('assert'), fc = require('fast-check'), E = require('../src/engine.js'), S = require('../src/store.js'), Rich = require('../src/texte.js');
// Nombre de cas par propriété : modéré pour garder la suite rapide ; FUZZ_RUNS=5000 pour une campagne plus longue.
const RUNS = +process.env.FUZZ_RUNS || 300, opt = { numRuns: RUNS };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
// Contrôles d'un planning rendu par normalize : forme attendue de chaque projet et de chaque activité
function valid(d) {
  A.equal(d.format, 'planwil'); A.ok(Array.isArray(d.projects)); A.equal(typeof d.resource.name, 'string');
  const ids = new Set();
  for (const p of d.projects) {
    A.equal(typeof p.id, 'string'); A.ok(!ids.has(p.id), 'identifiant de projet unique'); ids.add(p.id); A.equal(typeof p.name, 'string'); A.ok(Array.isArray(p.tasks));
    for (const t of p.tasks) { A.equal(typeof t.id, 'string'); A.equal(typeof t.name, 'string'); A.ok(Number.isInteger(t.dur) && t.dur >= 0, 'durée entière positive'); A.match(t.start, ISO); A.ok(Array.isArray(t.preds)); }
  }
}
// Normalise ; un refus doit être une erreur lisible (Error avec un message), pas un plantage
const tryNorm = raw => { try { return E.normalize(raw); } catch (e) { A.ok(e instanceof Error && typeof e.message === 'string' && e.message.length > 0, 'refus propre : ' + e); return null; } };

test('fuzzing : n’importe quel contenu de fichier est refusé proprement ou donne un planning valide', () => {
  fc.assert(fc.property(fc.jsonValue({ maxDepth: 4 }), v => { const d = tryNorm(v); if (d) valid(d); }), opt);
  // même chose avec l'en-tête attendu, pour aller plus loin dans la lecture
  fc.assert(fc.property(fc.dictionary(fc.string(), fc.jsonValue({ maxDepth: 3 })), fc.array(fc.jsonValue({ maxDepth: 3 }), { maxLength: 5 }), (extra, projects) => {
    const d = tryNorm({ ...extra, format: 'planwil', version: 1, projects }); if (d) valid(d);
  }), opt);
});

test('fuzzing : un planning abîmé champ par champ reste lisible, et le relire ne change plus rien', () => {
  const base = E.sample(), paths = [];
  const walk = (o, p) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { paths.push([...p, k]); walk(o[k], [...p, k]); } };
  walk(base, []);
  const bad = fc.oneof(fc.jsonValue({ maxDepth: 2 }), fc.constantFrom(null, undefined, -1, 1e12, NaN, '', '2026-02-30', '<img src=x onerror=alert(1)>', '__proto__', { __proto__: null }, [], {}));
  fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: paths.length - 1 }), bad), { minLength: 1, maxLength: 6 }), edits => {
    const raw = JSON.parse(JSON.stringify(base));
    for (const [i, v] of edits) { const p = paths[i]; let o = raw; for (const k of p.slice(0, -1)) { if (!o || typeof o !== 'object') { o = null; break; } o = o[k]; } if (o && typeof o === 'object') o[p[p.length - 1]] = v; }
    const d = tryNorm(raw); if (!d) return; valid(d);
    // stable : relire le planning déjà contrôlé ne le modifie pas
    A.deepEqual(E.normalize(JSON.parse(JSON.stringify(d))), d);
  }), opt);
});

test('fuzzing : un commentaire mis en forme, quel qu’il soit, ne garde que des styles connus dans les limites du texte', () => {
  const range = fc.tuple(fc.oneof(fc.integer({ min: -5, max: 60 }), fc.jsonValue()), fc.oneof(fc.integer({ min: -5, max: 60 }), fc.jsonValue()), fc.oneof(fc.string({ maxLength: 6 }), fc.jsonValue()));
  const line = fc.tuple(fc.oneof(fc.integer({ min: -2, max: 8 }), fc.jsonValue()), fc.oneof(fc.constantFrom('u', 'o', 'x'), fc.jsonValue()), fc.oneof(fc.integer({ min: -1, max: 5 }), fc.jsonValue()));
  fc.assert(fc.property(fc.string({ maxLength: 50 }), fc.oneof(fc.record({ r: fc.array(range, { maxLength: 8 }), l: fc.array(line, { maxLength: 6 }) }), fc.jsonValue()), (t, f) => {
    const p = Rich.make(t, f), n = t.split('\n').length; A.equal(p.t, t);
    if (!p.f) return;
    let at = 0;
    for (const [s, e, k] of p.f.r || []) { A.ok(Number.isInteger(s) && Number.isInteger(e) && at <= s && s < e && e <= t.length, 'plage dans le texte, sans chevauchement'); A.match(k, /^b?i?u?r?$/); A.ok(k.length > 0); at = e; }
    for (const [i, k, lv] of p.f.l || []) { A.ok(Number.isInteger(i) && i >= 0 && i < n); A.ok(k === 'u' || k === 'o'); A.ok(Number.isInteger(lv) && lv >= 0 && lv <= 2); }
    // les mêmes règles appliquées deux fois ne changent plus rien, et la version simple reste du texte
    A.deepEqual(Rich.make(t, p.f), p); A.equal(typeof Rich.plain(p), 'string');
  }), opt);
});

test('fuzzing : deux postes qui modifient le planning en même temps finissent avec le même planning', () => {
  const edit = fc.record({ who: fc.constantFrom(0, 1), p: fc.nat(2), t: fc.nat(20), f: fc.constantFrom('name', 'dur', 'done', 'moyen', 'start'), v: fc.oneof(fc.string({ maxLength: 12 }), fc.integer({ min: 0, max: 40 }), fc.boolean(), fc.constantFrom('2027-01-04', '2027-03-15')) });
  fc.assert(fc.property(fc.array(edit, { maxLength: 12 }), list => {
    const a = new S.Replica('poste-a'), b = new S.Replica('poste-b'), s = E.sample();
    a.commit(d => { Object.assign(d, JSON.parse(JSON.stringify(s))); }); b.merge(JSON.parse(JSON.stringify(a.ownData())), 'poste-a');
    for (const x of list) (x.who ? b : a).commit(d => { const p = d.projects[x.p % d.projects.length], t = p && p.tasks[x.t % (p.tasks.length || 1)]; if (t) t[x.f] = x.v; });
    const da = JSON.parse(JSON.stringify(a.ownData())), db = JSON.parse(JSON.stringify(b.ownData()));
    a.merge(db, 'poste-b'); b.merge(da, 'poste-a');
    A.deepEqual(a.doc, b.doc, 'mêmes données des deux côtés'); valid(a.doc);
  }), { numRuns: Math.max(50, RUNS / 3) });
});
