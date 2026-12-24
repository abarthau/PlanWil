/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   Correcteur orthographique français, entièrement local : le dictionnaire est dans la page (dico-fr.js), rien n'est envoyé.
   Il vérifie chaque mot, pas les accords ni la grammaire. */
const Ortho = (() => { 'use strict';
  // D : dictionnaire décompressé (null tant qu'il n'est pas chargé) ; extra : mots ajoutés par l'utilisateur ; ELI : élisions (l', qu'…) retirées avant la vérification.
  let D = null, wait = null; const extra = new Set(), ELI = /^(?:l|d|j|n|s|t|m|c|qu|jusqu|lorsqu|puisqu|quoiqu|presqu|quelqu|entr)'(?=.)/i;
  // Décompresse le dictionnaire (base64 puis deflate) avec le décompresseur intégré au navigateur.
  async function inflate(z) { const b = Uint8Array.from(atob(z), c => c.charCodeAt(0)); return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
  // set range le dictionnaire (graphe de lettres compact, en tableaux d'octets) ; load ne le décompresse qu'une fois, à la première demande.
  const set = (u, n, abc) => { D = { n, L: u.subarray(0, n), a: u.subarray(n, 2 * n), b: u.subarray(2 * n, 3 * n), c: u.subarray(3 * n, 4 * n), abc: [...abc], ix: new Map([...abc].map((x, i) => [x, i])) }; }, load = () => wait || (wait = inflate(DICO.z).then(u => { set(u, DICO.n, DICO.abc); return true; }, e => { console.warn('dictionnaire', e); return false; }));
  // Valeur d'un nœud du graphe, sur 24 bits : début des lettres suivantes, fin de mot possible, dernière lettre du niveau.
  const val = i => D.a[i] | D.b[i] << 8 | D.c[i] << 16;
  // Le mot est-il dans le dictionnaire ? Descend le graphe lettre par lettre.
  function has(w) { let s = 1, end = 0; for (const ch of w) { const k = D.ix.get(ch); if (k === undefined || !s) return false; for (let i = s; ; i++) { const v = val(i); if (D.L[i] === k) { s = v >> 2; end = v & 1; break; } if (v & 2) return false; } } return !!end; }
  // Mot connu tel quel, en minuscules ou ajouté par l'utilisateur ; squash unifie les apostrophes.
  const low = w => w.toLocaleLowerCase('fr'), simple = w => has(w) || has(low(w)) || extra.has(low(w)), squash = w => w.normalize('NFC').replace(/[’ʼ]/g, "'");
  /* Un mot est-il connu ? Sigles, nombres et références ne sont pas vérifiés */
  function ok(w) {
    if (!D) return true; w = squash(w); if (w.length < 2 || /\d/.test(w) || (w.length < 8 && w === w.toLocaleUpperCase('fr')) || simple(w)) return true; const e = ELI.exec(w); if (e) return ok(w.slice(e[0].length));
    if (w.includes('-')) return w.split('-').every(x => x.length < 2 || ok(x)); return false;
  }
  // TOK découpe une ligne en mots (traits d'union et apostrophes compris) ; LINK repère adresses web, courriels et chemins, jamais vérifiés.
  const TOK = /[\p{L}\p{M}\d]+(?:[-'’ʼ][\p{L}\p{M}\d]+)*/gu, LINK = /\S*(?:@|:\/\/|\\|www\.)\S*/g;
  /* Mots inconnus d'une ligne : [{ s, e, w }]. Un nom propre au milieu d'une phrase est laissé tranquille. */
  function scan(line) {
    const skip = [...line.matchAll(LINK)].map(m => [m.index, m.index + m[0].length]), out = []; for (const m of line.matchAll(TOK)) { const w = m[0], s = m.index, e = s + w.length; if (skip.some(x => s < x[1] && e > x[0]) || ok(w)) continue; const el = ELI.exec(squash(w)), b = el ? w.slice(el[0].length) : w, up = b[0] !== b[0].toLocaleLowerCase('fr'); if (up && /[^\s.!?:•«"(–-]\s*[«"(]?\s*$/.test(line.slice(0, s))) continue; out.push({ s, e, w }); } return out;
  }
  // Coût d'une lettre remplacée, pour classer les propositions : une lettre qui ne diffère que par l'accent coûte peu.
  const base = c => c.normalize('NFD')[0], cost = (a, b) => a === b ? 0 : base(a) === base(b) ? .3 : 1;
  /* Propositions : parcours du dictionnaire avec une distance limitée, accents et lettres doublées d'abord */
  function suggest(word, max = 6) {
    if (!D) return []; const raw = squash(word), e = ELI.exec(raw), pre = e ? word.slice(0, e[0].length) : '', b = raw.slice(pre.length), w = [...low(b)], n = w.length, up = b[0] !== low(b)[0], lim = n < 4 ? 1.3 : 2.1, found = new Map();
    const go = (s, p, row, prev, pc) => { for (let i = s; ; i++) { const c = D.abc[D.L[i]], v = val(i), r = [row[0] + (c === pc ? .5 : 1)]; let m = r[0]; for (let j = 1; j <= n; j++) { let x = Math.min(row[j - 1] + cost(w[j - 1], c), row[j] + (c === pc ? .5 : 1), r[j - 1] + (j > 1 && w[j - 1] === w[j - 2] ? .5 : 1)); if (j > 1 && prev && w[j - 1] === pc && w[j - 2] === c) x = Math.min(x, prev[j - 2] + .8); r[j] = x; if (x < m) m = x; } if (m <= lim) { if (v & 1 && r[n] <= lim) { const t = p + c; found.set(t, r[n] + (t[0] === w[0] ? 0 : .4) + (t.length === n ? 0 : .05)); } if (v >> 2) go(v >> 2, p + c, r, row, c); } if (v & 2) break; } };
    go(1, '', Array.from({ length: n + 1 }, (_, i) => i), null, ''); const L = [...found].filter(x => x[0] === low(x[0]) || up); for (let i = 2; i < n - 1; i++) { const x = w.slice(0, i).join(''), y = w.slice(i).join(''); if (x.length > 2 && y.length > 2 && has(x) && has(y)) L.push([x + ' ' + y, 2]); }
    return [...new Set(L.sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1)).map(x => pre + (up ? x[0][0].toLocaleUpperCase('fr') + x[0].slice(1) : x[0]).replace(/'/g, '’')))].slice(0, max);
  }
  // learn ajoute les mots d'un texte au dictionnaire personnel ; suit l'interface publique du correcteur.
  const learn = w => { for (const m of String(w).matchAll(TOK)) { const x = low(squash(m[0])).replace(ELI, ''); extra.add(x); for (const y of x.split('-')) extra.add(y); } };
  return { load, ready: () => !!D, ok, scan, suggest, learn, set };
})();
if (typeof module !== 'undefined') module.exports = Ortho;
