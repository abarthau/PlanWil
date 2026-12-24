/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   Texte mis en forme des commentaires : { t: texte brut, f: mise en forme }.
   f.r = [[début, fin, styles]] avec b gras, i italique, u souligné, r rouge ; f.l = [[ligne, 'u' puce ou 'o' numéro, retrait 0 à 2]].
   Le texte reste lisible seul, sans balise : aucune mise en forme ne peut contenir de code. */
const Rich = (() => { 'use strict';
  // Constantes : longueur maximale d'un commentaire, rouge de PlanWil, ordre des styles (gras, italique, souligné, rouge). norm range des styles dans cet ordre.
  const MAX = 4000, RED = '#c01f2b', ORDER = 'biur', norm = k => [...ORDER].filter(c => k.includes(c)).join('');
  /* Mise en forme contrôlée ; undefined s'il n'y en a pas */
  function clean(t, f) {
    if (!f || typeof f !== 'object') return undefined; const n = t.split('\n').length, int = x => Number.isInteger(x), out = {}; let at = 0;
    const r = (Array.isArray(f.r) ? f.r : []).slice(0, 1000).filter(x => Array.isArray(x) && int(x[0]) && int(x[1]) && typeof x[2] === 'string').sort((a, b) => a[0] - b[0]).map(([s, e, k]) => { s = Math.max(at, s); e = Math.min(t.length, e); k = norm(k); if (s >= e || !k) return null; at = e; return [s, e, k]; }).filter(Boolean);
    const seen = new Set(), l = (Array.isArray(f.l) ? f.l : []).slice(0, 1000).filter(x => Array.isArray(x) && int(x[0]) && x[0] >= 0 && x[0] < n && (x[1] === 'u' || x[1] === 'o') && !seen.has(x[0]) && seen.add(x[0])).sort((a, b) => a[0] - b[0]).map(x => [x[0], x[1], x[2] === 1 || x[2] === 2 ? x[2] : 0]);
    if (r.length) out.r = r; if (l.length) out.l = l; return r.length || l.length ? out : undefined;
  }
  // make crée un texte { t, f } en retirant une mise en forme vide ; same compare deux textes, mise en forme comprise.
  const make = (t, f) => { f = clean(t, f); return f ? { t, f } : { t }; }, same = (a, b) => JSON.stringify([a && a.t || '', a && a.f || null]) === JSON.stringify([b && b.t || '', b && b.f || null]);
  /* Lignes : { k, lv, n (numéro), s (position dans t), runs: [{ t, b, i, u, r }] } */
  function blocks(p) {
    const t = p && p.t || '', f = p && clean(t, p.f) || {}, L = new Map((f.l || []).map(x => [x[0], x])), num = [0, 0, 0]; let s = 0, prev = -1;
    return t.split('\n').map((line, i) => {
      const x = L.get(i), k = x ? x[1] : '', lv = x ? Math.min(x[2], prev + 1) : 0, e = s + line.length, runs = []; prev = x ? lv : -1; for (let j = x ? lv + 1 : 0; j < 3; j++) num[j] = 0; if (k === 'o') num[lv]++; else if (k) num[lv] = 0;
      let at = s; const add = (a, b, q) => { if (b > a) runs.push({ t: t.slice(a, b), ...Object.fromEntries([...q].map(c => [c, 1])) }); }; for (const [a, b, q] of f.r || []) { if (b <= s || a >= e) continue; add(at, Math.max(a, s), ''); add(Math.max(a, s), Math.min(b, e), q); at = Math.min(b, e); } add(at, e, '');
      const o = { k, lv, n: k === 'o' ? num[lv] : 0, s, runs }; s = e + 1; return o;
    });
  }
  // mark donne la puce ou le numéro d'une ligne ; plain rend le texte brut avec retraits et puces (exports Excel, PowerPoint, impression).
  const mark = b => b.k === 'u' ? (b.lv ? '- ' : '• ') : b.k === 'o' ? b.n + '. ' : '', plain = p => blocks(p).map(b => '   '.repeat(b.lv) + mark(b) + b.runs.map(r => r.t).join('')).join('\n');
  /* Coupe les morceaux d'une ligne entre deux positions de cette ligne */
  const cut = (runs, a, b) => { const out = []; let at = 0; for (const r of runs) { const s = Math.max(a, at), e = Math.min(b, at + r.t.length); if (e > s) out.push({ ...r, t: r.t.slice(s - at, e - at) }); at += r.t.length; } return out; };
  /* Arbre : lignes simples et listes emboîtées */
  function tree(p) {
    const out = [], st = []; for (const b of blocks(p)) {
      if (!b.k) { st.length = 0; out.push({ runs: b.runs }); continue; } while (st.length > b.lv + 1 || (st.length === b.lv + 1 && st[b.lv].list !== b.k)) st.pop();
      if (st.length === b.lv) { const l = { list: b.k, items: [] }; if (b.lv) { const it = st[b.lv - 1].items; it[it.length - 1].kids.push(l); } else out.push(l); st.push(l); } st[b.lv].items.push({ runs: b.runs, kids: [] });
    } return out;
  }
  // Texte mis en forme → éléments de l'éditeur. Tout est créé élément par élément, jamais à partir de HTML en texte.
  function toDom(p) {
    const D = document, f = D.createDocumentFragment(), el = (n, ...c) => { const e = D.createElement(n); e.append(...c); return e; }, run = r => { let x = D.createTextNode(r.t); for (const [k, n] of [['u', 'u'], ['i', 'i'], ['b', 'b']]) if (r[k]) x = el(n, x); if (r.r) { x = el('font', x); x.setAttribute('color', RED); } return x; }, runs = l => l.length ? l.map(run) : [D.createElement('br')];
    const list = l => el(l.list === 'o' ? 'ol' : 'ul', ...l.items.map(i => el('li', ...runs(i.runs), ...i.kids.map(list)))); for (const x of tree(p)) f.append(x.list ? list(x) : el('div', ...runs(x.runs))); return f;
  }
  // Balises qui ouvrent un nouveau bloc, et balises ignorées au collage (scripts, images, champs de saisie…).
  const BLOC = /^(DIV|P|LI|UL|OL|H[1-6]|TABLE|TBODY|THEAD|TR|BLOCKQUOTE|SECTION|ARTICLE|PRE|DL|DT|DD|HR|ADDRESS|HEADER|FOOTER)$/, SKIP = /^(STYLE|SCRIPT|HEAD|META|TITLE|IMG|SVG|IFRAME|OBJECT|BUTTON|INPUT|SELECT|TEXTAREA|TEMPLATE|LINK|VIDEO|AUDIO)$/i;
  // Une couleur collée est-elle un rouge ? Seul le rouge est gardé, ramené au rouge de PlanWil.
  const isRed = c => { let m = /^#([0-9a-f]{6})$/i.exec(c), v = m && [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)); if (!v && (m = /^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c))) v = m.slice(1, 4).map(Number); return v ? v[0] > 150 && v[1] < 90 && v[2] < 90 : /^(red|darkred|crimson|firebrick)$/i.test(c); };
  /* Lit un texte mis en forme depuis l'éditeur, ou collé (paste) depuis Word, Excel ou une page */
  // style d'un élément collé : relu par le CSSOM, car la politique de sécurité de la page ignore les attributs style du texte collé
  const sty = n => { const v = n.getAttribute && n.getAttribute('style'); if (!v || typeof document === 'undefined') return n.style || {}; const e = document.createElement('span'); e.style.cssText = v; return e.style; };
  // Éléments HTML → texte mis en forme. paste = true pour un texte collé d'ailleurs (Word, Outlook, page web) : seul ce que PlanWil sait afficher est gardé.
  function fromDom(root, paste) {
    const lines = []; let cur = null, li = null; const open = () => { const x = li && !li.used ? { k: li.k, lv: li.lv } : { k: '', lv: 0 }; if (li) li.used = true; lines.push(cur = { ...x, seg: [] }); };
    const walk = (n, q, list) => {
      if (n.nodeType === 3) { const v = n.nodeValue.replace(/[\u200b\ufeff]/g, '').replace(/[\r\n\t\u00a0\u0000-\u001f]+/g, ' '); if (!v || (!cur && !v.trim() && (paste || /\n/.test(n.nodeValue)))) return; if (!cur) open(); cur.seg.push([v, norm(q)]); return; }
      if (n.nodeType !== 1 || SKIP.test(n.tagName)) return; const g = n.tagName, s = sty(n); if (g === 'BR') { if (!cur) open(); cur = null; return; }
      const on = (k, v) => { q = v ? q + k : q.replaceAll(k, ''); }, w = s.fontWeight, deco = s.textDecorationLine || s.textDecoration || ''; if (g === 'B' || g === 'STRONG' || /^H[1-6]$/.test(g)) on('b', 1); if (w) on('b', w === 'bold' || w === 'bolder' || +w >= 600); if (g === 'I' || g === 'EM') on('i', 1); if (s.fontStyle) on('i', s.fontStyle === 'italic'); if (g === 'U' || g === 'INS' || deco.includes('underline')) on('u', 1); const c = s.color || (g === 'FONT' && n.getAttribute('color')); if (c) on('r', isRed(c));
      const bl = BLOC.test(g); if (bl) cur = null; if ((g === 'TD' || g === 'TH') && cur) cur.seg.push([' ', '']);
      if (g === 'UL' || g === 'OL') { const l = { k: g === 'OL' ? 'o' : 'u', lv: list ? Math.min(2, list.lv + 1) : 0 }, keep = li; li = null; for (const x of n.childNodes) walk(x, q, l); li = keep; }
      else if (g === 'LI') { const l = list || { k: 'u', lv: 0 }, keep = li, me = li = { ...l, used: false }; let sub = false; for (const x of n.childNodes) { if (x.nodeType === 1 && /^[UO]L$/.test(x.tagName)) { if (!me.used) { open(); cur = null; } sub = true; } li = me; walk(x, q, l); } if (!me.used && !sub) { li = me; open(); } li = keep; }
      else for (const x of n.childNodes) walk(x, q, list); if (bl) cur = null;
    }; walk(root, '', null);
    if (paste) for (const l of lines) { if (l.k) continue; const s = l.seg.map(x => x[0]).join(''), m = /^\s*[-·•▪§*–]\s+(?=\S)/.exec(s) || /^\s*o\s{2,}(?=\S)/.exec(s), o = !m && /^\s*\d{1,2}[.)]\s+(?=\S)/.exec(s); if (!m && !o) continue; let n = (m || o)[0].length; l.k = m ? 'u' : 'o'; while (n > 0) { const x = l.seg[0]; if (x[0].length <= n) { n -= x[0].length; l.seg.shift(); } else { x[0] = x[0].slice(n); n = 0; } } }
    const text = l => l.seg.map(x => x[0]).join(''); while (lines.length && !text(lines[0]).trim()) lines.shift(); while (lines.length && !text(lines[lines.length - 1]).trim()) lines.pop();
    let t = ''; const r = [], ls = []; lines.forEach((l, i) => { if (i) t += '\n'; if (l.k) ls.push([i, l.k, l.lv]); for (const [v, k] of l.seg) { const s = t.length, z = r[r.length - 1]; t += v; if (k) { if (z && z[1] === s && z[2] === k) z[1] = t.length; else r.push([s, t.length, k]); } } }); t = t.slice(0, MAX); return make(t, { r, l: ls });
  }
  /* Texte simple collé : une ligne par ligne, puces et numéros reconnus */
  const fromText = s => { const d = document.implementation.createHTMLDocument('').createElement('div'); for (const l of String(s).slice(0, 20000).split(/\r?\n/)) { const x = d.ownerDocument.createElement('div'); x.textContent = l; if (!l.trim()) x.replaceChildren(d.ownerDocument.createElement('br')); d.append(x); } return fromDom(d, true); };
  return { MAX, RED, clean, make, same, blocks, plain, mark, cut, tree, toDom, fromDom, fromText };
})();
if (typeof module !== 'undefined') module.exports = Rich;
