/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   Fabrique src/dico-fr.js : toutes les formes du dictionnaire français « Classique » (grammalecte.net, licence MPL 2.0), en automate compact.
   À relancer seulement pour changer de dictionnaire : node outils/dictionnaire.js <dossier contenant index.aff et index.dic> */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), dir = process.argv[2], rd = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\ufeff/, '').split(/\r?\n/);
const PFX = new Map(), SFX = new Map();
for (const l of rd('index.aff')) {
  const m = l.split(/\s+/); if ((m[0] !== 'PFX' && m[0] !== 'SFX') || m.length < 5) continue; const [add, next] = m[3].split('/'), M = m[0] === 'PFX' ? PFX : SFX; if (m[0] === 'PFX' && /['’]/.test(add)) continue;      // les élisions (l', d'…) sont séparées avant la recherche
  if (!M.has(m[1])) M.set(m[1], []); M.get(m[1]).push({ cut: m[2] === '0' ? '' : m[2], add: add === '0' ? '' : add, next: next || '', re: new RegExp(m[0] === 'PFX' ? '^' + m[4] : m[4] + '$') });
}
const flags = s => { const o = []; for (let i = 0; i + 1 < s.length; i += 2) o.push(s.slice(i, i + 2)); return o; }, W = new Set(), LETTRES = /^[a-zàâäçéèêëîïôöùûüÿœæáíóúñãåøāīūōãõ'-]+$/i;
const put = w => { w = w.normalize('NFC').replace(/’/g, "'"); if (w.length < 40 && LETTRES.test(w)) W.add(w); };
for (const l of rd('index.dic').slice(1)) {
  const [w, f = ''] = l.split(/[\t ]/)[0].split('/'); if (!w) continue; const F = flags(f), forms = [w];
  const go = (x, fl, d) => { for (const k of fl) for (const r of SFX.get(k) || []) if (r.re.test(x) && x.endsWith(r.cut)) { const y = x.slice(0, x.length - r.cut.length) + r.add; forms.push(y); if (r.next && d) go(y, flags(r.next), d - 1); } }; go(w, F, 1);
  for (const x of forms) { put(x); for (const k of F) for (const r of PFX.get(k) || []) if (r.re.test(x) && x.startsWith(r.cut)) put(r.add + x.slice(r.cut.length)); }
}
const words = [...W].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
// automate acyclique minimal, construit mot après mot dans l'ordre
const mk = () => ({ e: [], f: 0 }), root = mk(), reg = new Map(), id = new Map(); let n = 0; const num = x => { if (!id.has(x)) id.set(x, ++n); return id.get(x); }, key = x => x.f + '|' + x.e.map(([c, t]) => c + num(t)).join();
const fold = (x, k) => { while (st.length > k) { const [p, c] = st.pop(), t = c[1], q = key(t), z = reg.get(q); if (z) c[1] = z; else reg.set(q, t); } }, st = []; let last = '';
for (const w of words) { let k = 0; while (k < w.length && k < last.length && w[k] === last[k]) k++; fold(root, k); let x = k ? st[k - 1][1][1] : root; for (let i = k; i < w.length; i++) { const c = [w[i], mk()]; x.e.push(c); st.push([x, c]); x = c[1]; } x.f = 1; last = w; } fold(root, 0);
// arcs rangés par état : lettre, marques (1 : fin de mot, 2 : dernier arc de l'état), état visé
const order = [], seen = new Set([root]), todo = [root]; while (todo.length) { const x = todo.pop(); order.push(x); for (const [, t] of x.e) if (t.e.length && !seen.has(t)) { seen.add(t); todo.push(t); } }
const at = new Map(); let a = 1; for (const x of order) { at.set(x, a); a += x.e.length; } const abc = [...new Set(words.join(''))].sort().join(''), A = new Map([...abc].map((c, i) => [c, i])), L = Buffer.alloc(a), T = Buffer.alloc(a * 3); let i = 1;
for (const x of order) x.e.forEach(([c, t], j) => { L[i] = A.get(c); const to = t.e.length ? at.get(t) : 0, v = to * 4 + (j === x.e.length - 1 ? 2 : 0) + t.f; T[i] = v & 255; T[a + i] = v >> 8 & 255; T[2 * a + i] = v >> 16; i++; });
const z = zlib.deflateRawSync(Buffer.concat([L, T]), { level: 9 }); console.log(words.length, 'formes,', a, 'arcs, alphabet', abc.length, ',', Math.round(z.length / 1024), 'Ko compressés');
fs.writeFileSync(path.join(__dirname, '..', 'src', 'dico-fr.js'), `/* Dictionnaire orthographique français « Classique » v7.5, par Olivier R. et ses contributeurs (grammalecte.net)
   Soumis à la Mozilla Public License 2.0 : http://mozilla.org/MPL/2.0/. Données transformées en automate par outils/dictionnaire.js ; source : paquet npm dictionary-fr 3.0.0. */
const DICO = { n: ${a}, abc: ${JSON.stringify(abc)}, z: '${z.toString('base64')}' };
`); if (process.argv[3]) fs.writeFileSync(process.argv[3], words.join('\n'));
