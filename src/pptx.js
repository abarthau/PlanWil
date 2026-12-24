/* © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
   Export PowerPoint. Le dessin de l'export (SVG) est traduit en formes PowerPoint, qui restent modifiables,
   puis rangé dans un fichier .pptx : une archive zip de fichiers XML. Aucune bibliothèque externe. */
const Pptx = (() => { 'use strict';
  // Trusted Types : seule cette règle permet de lire le XML d'un modèle PowerPoint, dans un document inerte (rien ne s'y exécute)
  const TT = typeof trustedTypes !== 'undefined' ? trustedTypes.createPolicy('planwil-modele', { createHTML: s => s }) : { createHTML: s => s };
  // Dimensions d'une diapositive 16/9 en EMU (unité de PowerPoint : 914 400 par pouce), marge, et espaces de noms XML communs.
  const SW = 12192000, SH = 6858000, M = 274320, NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', CT = 'application/vnd.openxmlformats-officedocument.presentationml.';
  // eslint-disable-next-line no-control-regex
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- archive zip, sans compression ---------- */
  const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  // Somme de contrôle CRC-32 exigée par le format zip.
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  // Archive zip sans compression : suffisant pour des fichiers XML, et sans bibliothèque.
  function zip(files) {
    const enc = new TextEncoder(), out = [], dir = []; let at = 0;
    const rec = (sig, f) => { const a = []; for (const [v, n] of [[sig, 4], ...f]) for (let i = 0; i < n; i++) a.push((v >>> (8 * i)) & 255); return Uint8Array.from(a); };
    for (const [name, data] of files) {
      const n = enc.encode(name), b = typeof data === 'string' ? enc.encode(data) : data, c = crc(b), com = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [c, 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
      out.push(rec(0x04034b50, com), n, b); dir.push(rec(0x02014b50, [[20, 2], ...com, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), n); at += 30 + n.length + b.length;
    }
    const size = dir.reduce((s, x) => s + x.length, 0); return [...out, ...dir, rec(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]])];
  }

  /* ---------- lecture d'une archive ---------- */
  async function unzip(buf) {
    const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.length), bad = m => { throw new Error(m); }, dec = new TextDecoder(); let e = b.length - 22; while (e >= 0 && e > b.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) bad(b.length > 8 && v.getUint32(0) === 0xd0cf11e0 ? 'Ce fichier est protégé par un mot de passe, ou dans l’ancien format de PowerPoint. Enregistrez-le en .potx ou en .pptx, sans mot de passe.' : 'Ce fichier n’est pas une présentation PowerPoint.');
    const out = new Map(); let at = v.getUint32(e + 16, true), total = 0;
    for (let n = v.getUint16(e + 10, true); n > 0; n--) {
      if (v.getUint32(at, true) !== 0x02014b50) bad('Ce fichier est abîmé.'); const g = i => v.getUint16(at + i, true), how = g(10), cs = v.getUint32(at + 20, true), us = v.getUint32(at + 24, true), nl = g(28), name = dec.decode(b.subarray(at + 46, at + 46 + nl)), lo = v.getUint32(at + 42, true); if (g(8) & 1) bad('Ce fichier est chiffré.');
      total += us; if (total > 3e8) bad('Ce modèle est trop volumineux (300 Mo au plus).'); at += 46 + nl + g(30) + g(32); if (name.endsWith('/')) continue;
      const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = b.subarray(s, s + cs); if (how !== 0 && how !== 8) bad('Ce fichier utilise une compression inconnue.');
      if (!how) { out.set(name, raw); continue; }
      const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), data = new Uint8Array(us); let k = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; if (k + value.length > us) bad('Ce fichier est abîmé.'); data.set(value, k); k += value.length; } if (k !== us) bad('Ce fichier est abîmé.'); out.set(name, data);
    } return out;
  }

  /* ---------- dessin -> formes ---------- */
  const solid = (c, al) => { if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return '<a:noFill/>'; const h = c.length === 4 ? [...c.slice(1)].map(x => x + x).join('') : c.slice(1); return `<a:solidFill><a:srgbClr val="${h.toUpperCase()}">${al < 1 ? `<a:alpha val="${Math.round(al * 1e5)}"/>` : ''}</a:srgbClr></a:solidFill>`; };
  // Remplissage PowerPoint d'une forme : aucun, hachuré (indisponibilités) ou couleur unie, avec transparence.
  const fillOf = (f, al, pat) => !f || f === 'none' || f === 'transparent' ? '<a:noFill/>' : /hg/.test(f) ? '<a:pattFill prst="wdUpDiag"><a:fgClr><a:srgbClr val="C7CBD0"/></a:fgClr><a:bgClr><a:srgbClr val="F0F1F3"/></a:bgClr></a:pattFill>' : /^url/.test(f) ? `<a:pattFill prst="wdUpDiag"><a:fgClr><a:srgbClr val="${/hc/.test(f) ? 'D3202E' : '8A939C'}"/></a:fgClr><a:bgClr><a:srgbClr val="${pat}"/></a:bgClr></a:pattFill>` : solid(f, al);
  function path(d) {                              // tracé -> segments absolus
    const t = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || [], out = []; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0; const n = () => +t[i++];
    while (i < t.length) {
      if (/[a-z]/i.test(t[i])) c = t[i++]; const up = c.toUpperCase(), r = c !== up, pt = () => [n() + (r ? x : 0), n() + (r ? y : 0)];
      if (up === 'Z') { out.push(['Z']); x = sx; y = sy; continue; }
      if (up === 'H') x = n() + (r ? x : 0); else if (up === 'V') y = n() + (r ? y : 0);
      else if (up === 'M' || up === 'L') [x, y] = pt(); else { const q = up === 'Q' ? [pt(), pt()] : [pt(), pt(), pt()]; [x, y] = q[q.length - 1]; out.push([up, ...q]); continue; }
      if (up === 'M') { sx = x; sy = y; out.push(['M', [x, y]]); c = r ? 'l' : 'L'; } else out.push(['L', [x, y]]);
    } return out;
  }
  /* box : place du dessin sur la diapositive ; first : premier numéro de forme libre ; theme : police du modèle */
  function shapes({ el, W, H }, box, media, widthOf, first, rels, theme) {
    const k = Math.min(box.w / W, box.h / H), ox = box.x + (box.right ? box.w - W * k : 0), oy = box.y, X = x => Math.round(ox + x * k), Y = y => Math.round(oy + y * k), Z = v => Math.max(0, Math.round(v * k)), out = []; let id = first;
    const xf = (x, y, w, h, fl = '') => `<a:xfrm${fl}><a:off x="${X(x)}" y="${Y(y)}"/><a:ext cx="${Z(w)}" cy="${Z(h)}"/></a:xfrm>`;
    const ln = (s, w, al, o = '') => s && s !== 'none' && s !== 'transparent' ? `<a:ln w="${Math.max(3175, Z(w))}">${solid(s, al)}${o}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
    const sp = (name, geo, style, o = '') => { id++; out.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr${o}/><p:nvPr/></p:nvSpPr><p:spPr>${geo}${style}</p:spPr>`); };
    const walk = (e, tx, ty, s, al) => {
      const g = (a, d = 0) => { const v = e.getAttribute(a); return v == null ? d : +v; }, at = a => e.getAttribute(a), tag = e.tagName; if (tag === 'defs') return;
      const tr = at('transform'); if (tr) { const m = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(tr), z = /scale\(([-\d.e]+)\)/.exec(tr); if (m) { tx += m[1] * s; ty += m[2] * s; } if (z) s *= z[1]; }
      const op = at('opacity'); if (op != null) al *= +op; if (al <= 0) return;
      if (tag === 'g' || tag === 'svg') { for (const c of e.children) walk(c, tx, ty, s, al); return; }
      const sw = g('stroke-width', 1) * s, dash = at('stroke-dasharray') ? '<a:prstDash val="sysDash"/>' : '';
      if (tag === 'rect') {
        let x = tx + g('x') * s, y = ty + g('y') * s, w = g('width') * s, h = g('height') * s; const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h); if (x1 - x0 < .05 || y1 - y0 < .05) return;
        const f = at('fill') ?? '#000000', st = at('stroke'); if ((f === 'none' || f === 'transparent') && (!st || st === 'none')) return; [x, y, w, h] = [x0, y0, x1 - x0, y1 - y0]; const rx = Math.min(g('rx') * s, w / 2, h / 2);
        sp('Forme', xf(x, y, w, h) + `<a:prstGeom prst="${rx ? 'roundRect' : 'rect'}"><a:avLst>${rx ? `<a:gd name="adj" fmla="val ${Math.round(rx / Math.min(w, h) * 1e5)}"/>` : ''}</a:avLst></a:prstGeom>`, fillOf(f, al, '23282D') + ln(st, sw, al, dash)); out.push('</p:sp>');
      } else if (tag === 'line') {
        let a = tx + g('x1') * s, b = tx + g('x2') * s, c = ty + g('y1') * s, d = ty + g('y2') * s; if (Math.max(a, b) < 0 || Math.min(a, b) > W) return; a = Math.min(W, Math.max(0, a)); b = Math.min(W, Math.max(0, b)); id++;
        out.push(`<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Trait"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${xf(Math.min(a, b), Math.min(c, d), Math.abs(b - a), Math.abs(d - c), (b < a) !== (d < c) ? ' flipV="1"' : '')}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${ln(at('stroke'), sw, al, dash)}</p:spPr></p:cxnSp>`);
      } else if (tag === 'path') {
        const q = path(at('d') || ''), pts = q.flatMap(c => c.slice(1)).map(([x, y]) => [tx + x * s, ty + y * s]); if (!pts.length) return; const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0; if (x0 < 0 || x0 + w > W) return;
        const f = at('fill') ?? '#000000', st = at('stroke'); if ((f === 'none' || f === 'transparent') && (!st || st === 'transparent')) return; const pt = ([x, y]) => `<a:pt x="${Z(tx + x * s - x0)}" y="${Z(ty + y * s - y0)}"/>`, N = { M: 'moveTo', L: 'lnTo', Q: 'quadBezTo', C: 'cubicBezTo' };
        sp(at('marker-end') ? 'Lien' : 'Tracé', xf(x0, y0, w, h) + `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${Z(w)}" h="${Z(h)}"${f === 'none' ? ' fill="none"' : ''}>${q.map(c => c[0] === 'Z' ? '<a:close/>' : `<a:${N[c[0]]}>${c.slice(1).map(pt).join('')}</a:${N[c[0]]}>`).join('')}</a:path></a:pathLst></a:custGeom>`, fillOf(f, al, 'FFFFFF') + ln(st, sw, al, dash + (at('marker-end') ? '<a:round/><a:tailEnd type="triangle" w="med" len="med"/>' : ''))); out.push('</p:sp>');
      } else if (tag === 'text') {
        const t = e.textContent; if (!t.trim()) return; const fs = g('font-size', 12) * s, bold = g('font-weight', 400) >= 600, an = at('text-anchor') || 'start', w = widthOf(t) * fs / 12 * (bold ? 1.1 : 1) + 6, x = tx + g('x') * s - (an === 'end' ? w : an === 'middle' ? w / 2 : 0), y = ty + g('y') * s - fs * 1.079; if (x > W || x + w < 0) return;
        sp(t.slice(0, 60), xf(x, y, w, fs * 1.36) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', '<a:noFill/>', ' txBox="1"');
        out.push(`<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${an === 'end' ? 'r' : an === 'middle' ? 'ctr' : 'l'}"/><a:r><a:rPr lang="fr-FR" sz="${Math.max(100, Math.round(fs * k / 127))}" b="${theme && bold ? 1 : 0}" dirty="0">${solid(at('fill') || '#000000', al)}${theme ? '<a:latin typeface="+mn-lt"/>' : `<a:latin typeface="Segoe UI${bold ? ' Semibold' : ''}"/><a:cs typeface="Segoe UI"/>`}</a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></p:txBody></p:sp>`);
      } else if (tag === 'image') {
        const m = media.get(at('href')); if (!m) return; const bw = g('width') * s, bh = g('height') * s, z = Math.min(bw / m.w, bh / m.h), w = m.w * z, h = m.h * z, x = tx + g('x') * s + (bw - w) * (/^xMax/.test(at('preserveAspectRatio') || '') ? 1 : .5), y = ty + g('y') * s + (bh - h) / 2;
        let r = rels.indexOf(m); if (r < 0) r = rels.push(m) - 1; id++; out.push(`<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Image" descr="Photo ou logo"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${r + 2}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
      }
    };
    walk(el, 0, 0, 1, 1); return { xml: out.join(''), id };
  }

  /* ---------- fichier ---------- */
  const tree = x => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${x}</p:spTree></p:cSld>`;
  // Fichier de relations (.rels) : liens entre les parties de la présentation.
  const relx = l => HEAD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${/^http/.test(t) ? t : REL + t}" Target="${to}"/>`).join('')}</Relationships>`;
  /* Sans modèle : titre en haut à gauche, logo à droite, le planning dessous */
  const TITLE = { x: 365760, y: 228600, w: 9300000, h: 420000 }, BASE = { w: SW, h: SH, title: TITLE, area: { x: 365760, y: 730000, w: SW - 2 * 365760, h: SH - 730000 - 230000 }, logo: { x: SW - 365760 - 1700000, y: 250000, w: 1700000, h: 380000, right: true }, foot: false };
  // Zone de texte PowerPoint : libre, ou espace réservé de la mise en page (titre, corps).
  const textSp = (id, name, ph, t, spPr = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr${ph ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : ' txBox="1"/>'}<p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${spPr}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p>${t}</a:p></p:txBody></p:sp>`, run = t => `<a:r><a:rPr lang="fr-FR" dirty="0"/><a:t>${esc(t)}</a:t></a:r>`;
  // Espace réservé du titre, à la position fixée par TITLE.
  const titlePh = `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${TITLE.x}" y="${TITLE.y}"/><a:ext cx="${TITLE.w}" cy="${TITLE.h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="fr-FR"/><a:t>Titre</a:t></a:r></a:p></p:txBody></p:sp>`;
  // Couleurs du thème de la présentation (texte, fond, accents), proches de celles de PlanWil.
  const CLR = [['dk1', '15181B'], ['lt1', 'FFFFFF'], ['dk2', '555D66'], ['lt2', 'E9ECEF'], ['accent1', '1D5FC4'], ['accent2', 'D3202E'], ['accent3', '8A96A1'], ['accent4', '6BB0EC'], ['accent5', 'C2560A'], ['accent6', '4A8428'], ['hlink', '1D5FC4'], ['folHlink', '7A55CC']];
  // Remplissage « couleur du thème » et police du thème (Segoe UI).
  const ph = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', font = t => `<a:${t}><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface=""/></a:${t}>`;
  // Thème de la présentation : couleurs, polices et effets.
  const theme = HEAD + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PlanWil"><a:themeElements><a:clrScheme name="PlanWil">${CLR.map(([n, c]) => `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`).join('')}</a:clrScheme><a:fontScheme name="PlanWil">${font('majorFont')}${font('minorFont')}</a:fontScheme><a:fmtScheme name="PlanWil"><a:fillStyleLst>${ph.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map(w => `<a:ln w="${w}">${ph}</a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${ph.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  // Charge une image (logo, photo) ; null si elle est illisible, plutôt qu'une erreur.
  const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  /* Tableau natif, modifiable dans PowerPoint. cols : largeurs ; rows : { h, cells: [{ t, b, c, fill, span, sz }] } ; paras à la place de t : lignes mises en forme (voir Rich.blocks) */
  const CELL = { x: 70000, y: 36000 }, LIST = 160000;
  // Tableau natif PowerPoint (modifiable) : largeurs de colonnes, lignes, cellules avec texte mis en forme et couleur de fond.
  function table({ cols, rows }, box, id, theme) {
    const face = theme ? '<a:latin typeface="+mn-lt"/>' : '<a:latin typeface="Segoe UI"/><a:cs typeface="Segoe UI"/>', no = ['L', 'R', 'T'].map(k => `<a:ln${k} w="0"><a:noFill/></a:ln${k}>`).join('');
    const cell = c => { const rp = `lang="fr-FR" sz="${Math.round((c.sz || 11) * 100)}" b="${c.b ? 1 : 0}" dirty="0"`, look = solid(c.c || '#15181b') + face; const para = q => { const lv = (q.lv || 0) + 1, m = q.k ? ` marL="${lv * LIST}" indent="${q.cont ? 0 : -LIST}"` : '', bu = !q.k ? '' : q.cont ? '<a:buNone/>' : q.k === 'o' ? `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"${q.n > 1 ? ` startAt="${q.n}"` : ''}/>` : `<a:buFont typeface="Arial"/><a:buChar char="${q.lv ? '–' : '•'}"/>`; return `<a:p>${q.k ? `<a:pPr${m}>${bu}</a:pPr>` : ''}${q.runs.length ? q.runs.map(r => `<a:r><a:rPr lang="fr-FR" sz="${Math.round((c.sz || 11) * 100)}" b="${r.b ? 1 : 0}" i="${r.i ? 1 : 0}"${r.u ? ' u="sng"' : ''} dirty="0">${solid(r.r ? Rich.RED : r.soft ? '#555d66' : '#15181b') + face}</a:rPr><a:t>${esc(r.t)}</a:t></a:r>`).join('') : `<a:endParaRPr ${rp}/>`}</a:p>`; }; return `<a:tc${c.span > 1 ? ` gridSpan="${c.span}"` : ''}><a:txBody><a:bodyPr/><a:lstStyle/>${c.paras ? c.paras.map(para).join('') : String(c.t ?? '').split('\n').map(s => s ? `<a:p><a:r><a:rPr ${rp}>${look}</a:rPr><a:t>${esc(s)}</a:t></a:r></a:p>` : `<a:p><a:endParaRPr ${rp}/></a:p>`).join('')}</a:txBody><a:tcPr marL="${CELL.x}" marR="${CELL.x}" marT="${CELL.y}" marB="${CELL.y}">${no}<a:lnB w="6350">${solid('#c9cfd4')}</a:lnB>${c.fill ? solid(c.fill) : '<a:noFill/>'}</a:tcPr></a:tc>` + '<a:tc hMerge="1"><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="fr-FR"/></a:p></a:txBody><a:tcPr/></a:tc>'.repeat(Math.max(0, (c.span || 1) - 1)); };
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Tableau"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${box.x}" y="${box.y}"/><a:ext cx="${cols.reduce((a, b) => a + b, 0)}" cy="${rows.reduce((a, r) => a + r.h, 0)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${cols.map(w => `<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${rows.map(r => `<a:tr h="${r.h}">${r.cells.map(cell).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  }

  /* pages : dessins { el, W, H, title }, avec ou à la place un tableau (table) ; logo : dessin du logo ; widthOf : largeur d'un texte en 12 px ; tpl : modèle lu par template(), lay : sa disposition, keep : garder ses diapositives, foot : pied de page */
  async function build(pages, { title, author, widthOf, logo, tpl, lay, keep, foot }) {
    const media = new Map(), L = tpl && layoutOf(tpl, lay);
    for (const e of [...pages, ...(logo ? [logo] : [])].flatMap(p => [...p.el.querySelectorAll('image')])) {
      const src = e.getAttribute('href'), m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(src || ''); if (!m || media.has(src)) continue; const i = await load(src); if (!i || !i.naturalWidth) continue; let ext = m[1], b64 = m[2];
      if (ext === 'webp') { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ext = 'png'; b64 = c.toDataURL('image/png').split(',')[1]; }       // PowerPoint ancien ne lit pas le WebP
      media.set(src, { n: media.size + 1, ext, w: i.naturalWidth, h: i.naturalHeight, data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) });
    }
    const geo = L || BASE, S = pages.map(p => {
      const rels = []; let id = 2, xml = L && !L.ph ? textSp(2, 'Titre', '', `<a:r><a:rPr lang="fr-FR" sz="2000" b="1"/><a:t>${esc(p.title)}</a:t></a:r>`, `<a:xfrm><a:off x="${geo.title.x}" y="${geo.title.y}"/><a:ext cx="${geo.title.w}" cy="${geo.title.h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`) : textSp(2, 'Titre', L ? L.ph : '<p:ph type="title"/>', run(p.title));
      if (logo && geo.logo) { const q = shapes(logo, geo.logo, media, widthOf, id, rels); xml += q.xml; id = q.id; } const q = shapes(p, geo.area, media, widthOf, id, rels, !!L); xml += q.xml; id = q.id; if (p.table) xml += table(p.table, geo.area, ++id, !!L);
      if (L) { if (L.ftr && (foot || L.ftr.t)) xml += textSp(++id, 'Pied de page', L.ftr.ph, run(foot || L.ftr.t)); if (L.num) xml += textSp(++id, 'Numéro', L.num.ph, '<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="fr-FR"/><a:t>‹N°›</a:t></a:fld>'); }
      return { xml, rels };
    }), now = new Date().toISOString().slice(0, 19) + 'Z', ov = (p, t) => `<Override PartName="/${p}" ContentType="${t}"/>`;
    const core = HEAD + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author || 'PlanWil')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`, slideXml = s => HEAD + `<p:sld ${NS}>${tree(s.xml)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    if (tpl) return fill(tpl, L, S.map(s => ({ xml: slideXml(s), rels: s.rels })), [...media.values()], core, keep);
    const files = [
      ['[Content_Types].xml', HEAD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${ov('ppt/presentation.xml', CT + 'presentation.main+xml')}${ov('ppt/slideMasters/slideMaster1.xml', CT + 'slideMaster+xml')}${ov('ppt/slideLayouts/slideLayout1.xml', CT + 'slideLayout+xml')}${ov('ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml')}${S.map((_, i) => ov(`ppt/slides/slide${i + 1}.xml`, CT + 'slide+xml')).join('')}${ov('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}${ov('docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml')}</Types>`],
      ['_rels/.rels', relx([['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['extended-properties', 'docProps/app.xml']])],
      ['docProps/core.xml', HEAD + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author || 'PlanWil')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`],
      ['docProps/app.xml', HEAD + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>PlanWil</Application><Slides>${S.length}</Slides></Properties>`],
      ['ppt/presentation.xml', HEAD + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${S.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="${SH}" cy="${SW}"/></p:presentation>`],
      ['ppt/_rels/presentation.xml.rels', relx([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml'], ...S.map((_, i) => ['slide', `slides/slide${i + 1}.xml`])])],
      ['ppt/theme/theme1.xml', theme],
      ['ppt/slideMasters/slideMaster1.xml', HEAD + `<p:sldMaster ${NS}>${tree(titlePh).replace('<p:cSld>', '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>')}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="2000"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="Segoe UI Semibold"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', relx([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', HEAD + `<p:sldLayout ${NS} type="titleOnly" preserve="1">${tree(titlePh).replace('<p:cSld>', '<p:cSld name="Planning">')}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', relx([['slideMaster', '../slideMasters/slideMaster1.xml']])],
      ...S.flatMap((s, i) => [[`ppt/slides/slide${i + 1}.xml`, slideXml(s)], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, relx([['slideLayout', '../slideLayouts/slideLayout1.xml'], ...s.rels.map(m => ['image', `../media/image${m.n}.${m.ext}`])])]]),
      ...[...media.values()].map(m => [`ppt/media/image${m.n}.${m.ext}`, m.data])
    ];
    return new Blob(zip(files), { type: CT + 'presentation' });
  }

  /* ---------- modèles de l'entreprise (.potx, .pptx) ----------
     On garde le masque, les dispositions, le thème et les images du modèle ; le planning vient dans de nouvelles diapositives. */
  const text = u => new TextDecoder().decode(u), kids = (n, t) => n ? [...n.children].filter(c => c.localName === t) : [], kid = (n, ...p) => p.reduce((x, t) => kids(x, t)[0], n), RNS = REL.slice(0, -1), PNS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  // Lecture et écriture du XML d'un modèle ; un fichier illisible donne un message clair.
  const xml = u => { const d = new DOMParser().parseFromString(TT.createHTML(text(u)), 'application/xml'); if (d.querySelector('parsererror')) throw new Error('Ce fichier est abîmé.'); return d; }, ser = d => HEAD + new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/, '');
  // relsName : fichier de relations d'une partie ; solve : chemin relatif → chemin dans l'archive.
  const relsName = p => p.replace(/([^/]*)$/, '_rels/$1.rels'), solve = (from, to) => { const a = to[0] === '/' ? [] : from.split('/').slice(0, -1); for (const s of to.split('/')) if (s === '..') a.pop(); else if (s && s !== '.') a.push(s); return a.join('/'); };
  // Relations d'une partie du modèle : identifiant, type et cible.
  const relsOf = (z, p) => { const u = z.get(p ? relsName(p) : '_rels/.rels'); return u ? [...xml(u).documentElement.children].map(e => ({ id: e.getAttribute('Id'), type: (e.getAttribute('Type') || '').split('/').pop(), ext: e.getAttribute('TargetMode') === 'External', to: solve(p, e.getAttribute('Target') || '') })) : []; };
  // Espaces réservés d'une mise en page : type, position et taille.
  const phs = (z, p) => kids(kid(xml(z.get(p)).documentElement, 'cSld', 'spTree'), 'sp').map(sp => { const h = kid(sp, 'nvSpPr', 'nvPr', 'ph'); if (!h) return null; const x = kid(sp, 'spPr', 'xfrm'), o = kid(x, 'off'), e = kid(x, 'ext'), g = (n, a) => +n.getAttribute(a); return { type: h.getAttribute('type') || 'obj', idx: h.getAttribute('idx'), sz: h.getAttribute('sz'), t: [...sp.getElementsByTagName('a:t')].map(n => n.textContent).join(''), box: o && e ? { x: g(o, 'x'), y: g(o, 'y'), w: g(e, 'cx'), h: g(e, 'cy') } : null }; }).filter(Boolean);
  // Classe un espace réservé : titre, corps ou autre.
  const isT = h => h.type === 'title' || h.type === 'ctrTitle', kind = h => isT(h) ? 'title' : ['obj', 'body', 'chart', 'tbl', 'dgm', 'media', 'pic', 'clipArt'].includes(h.type) ? 'body' : h.type;
  // Lit un modèle PowerPoint (.potx ou .pptx) : mises en page utilisables, couleurs, polices. Refuse un fichier qui n'est pas une présentation.
  async function template(buf, name) {
    const z = await unzip(buf), main = relsOf(z, '').find(r => r.type === 'officeDocument'); if (!main || !z.has(main.to) || !z.has('[Content_Types].xml')) throw new Error('Ce fichier n’est pas une présentation PowerPoint.');
    const P = xml(z.get(main.to)).documentElement; if (P.localName !== 'presentation') throw new Error('Ce fichier n’est pas une présentation PowerPoint.'); if (P.namespaceURI !== PNS) throw new Error('Ce fichier est au format « Open XML strict ». Enregistrez-le en « Présentation PowerPoint » puis réessayez.');
    const sz = kid(P, 'sldSz'), w = +sz.getAttribute('cx'), h = +sz.getAttribute('cy'), R = relsOf(z, main.to), layouts = [];
    for (const m of kids(kid(P, 'sldMasterIdLst'), 'sldMasterId')) {
      const mr = R.find(r => r.id === m.getAttributeNS(RNS, 'id')); if (!mr) continue; const mp = phs(z, mr.to), lr = relsOf(z, mr.to);
      for (const l of kids(kid(xml(z.get(mr.to)).documentElement, 'sldLayoutIdLst'), 'sldLayoutId')) {
        const r = lr.find(x => x.id === l.getAttributeNS(RNS, 'id')); if (!r || !z.has(r.to)) continue; const e = xml(z.get(r.to)).documentElement, ps = phs(z, r.to).map(q => ({ ...q, box: q.box || (mp.find(x => kind(x) === kind(q)) || {}).box })), at = k => ps.find(q => kind(q) === k), T = at('title'), tag = q => `<p:ph type="${q.type}"${q.sz ? ` sz="${esc(q.sz)}"` : ''}${q.idx ? ` idx="${esc(q.idx)}"` : ''}/>`;
        const tb = T && T.box && T.box.w > 0 ? T.box : { x: Math.round(w * .04), y: Math.round(h * .04), w: Math.round(w * .92), h: Math.round(h * .08) }, bodies = ps.filter(q => kind(q) === 'body' && q.box), under = [at('ftr'), at('sldNum'), at('dt')].filter(q => q && q.box && q.box.y > h / 2).map(q => q.box.y), low = Math.min(h * .965, ...under) - h * .01;
        // la place du planning : le cadre de contenu s'il est assez grand, sinon tout ce qui reste sous le titre
        let b = bodies.length === 1 ? bodies[0].box : null; if (!b || b.w < w * .6 || b.h < h * .45) { const y = tb.y + tb.h + h * .012, x = Math.min(Math.max(0, tb.x), w * .12), rr = Math.max(tb.x + tb.w, w - x); b = { x, y, w: Math.min(w, rr) - x, h: low - y }; } else b = { ...b, h: Math.max(b.h, Math.min(low, h) - b.y) }; if (b.h < h * .4) b = { x: w * .04, y: h * .2, w: w * .92, h: low - h * .2 };
        layouts.push({ key: r.to, name: kid(e, 'cSld').getAttribute('name') || 'Sans nom', w, h, title: tb, ph: T ? tag(T) : '', area: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)])), foot: !!at('ftr'), ftr: at('ftr') && { ph: tag(at('ftr')), t: at('ftr').t }, num: at('sldNum') && { ph: tag(at('sldNum')) }, rank: !T || T.type === 'ctrTitle' || e.getAttribute('type') === 'title' ? 9 : e.getAttribute('type') === 'titleOnly' ? 0 : bodies.length === 0 ? 1 : bodies.length === 1 ? (e.getAttribute('type') === 'obj' ? 2 : 3) : 4 + bodies.length / 10 });
      }
    }
    if (!layouts.length) throw new Error('Ce modèle ne contient aucune disposition.'); return { name, z, main: main.to, layouts, slides: kids(kid(P, 'sldIdLst'), 'sldId').length };
  }
  // Mise en page du modèle portant ce nom, sinon la plus simple.
  const layoutOf = (t, name) => t.layouts.find(l => l.name === name) || t.layouts.reduce((a, b) => b.rank < a.rank ? b : a);
  // Remplit le modèle : ajoute les diapositives, leurs images et les propriétés du document, en gardant (keep) ou non ses diapositives d'origine.
  function fill(tpl, L, slides, media, core, keep) {
    const z = new Map(tpl.z), dir = tpl.main.split('/').slice(0, -1).join('/'), at = p => (dir ? dir + '/' : '') + p, D = xml(z.get(tpl.main)), P = D.documentElement, R = xml(z.get(relsName(tpl.main))), RE = R.documentElement, C = xml(z.get('[Content_Types].xml')), CE = C.documentElement, root = xml(z.get('_rels/.rels')), type = e => (e.getAttribute('Type') || '').split('/').pop(), mk = (d, like, n, a) => { const e = d.createElementNS(like.namespaceURI, n); for (const k in a) e.setAttribute(k, a[k]); like.appendChild(e); return e; };
    for (const e of [...RE.children]) if ((type(e) === 'slide' && !keep) || /vbaProject/.test(type(e))) e.remove();
    let list = kid(P, 'sldIdLst'); if (!list) { list = D.createElementNS(PNS, 'p:sldIdLst'); P.insertBefore(list, kid(P, 'sldSz')); } if (!keep) { list.replaceChildren(); for (const e of kids(P, 'custShowLst')) e.remove(); }
    for (const e of [...P.getElementsByTagName('*')]) if (e.localName === 'sectionLst') { const x = e.parentNode; x.remove(); } for (const e of kids(P, 'extLst')) if (!e.children.length) e.remove();      // les sections citent les anciennes diapositives
    let n = Math.max(255, ...kids(list, 'sldId').map(e => +e.getAttribute('id'))); const up = p => p.replace(/[^/]+/g, '..'), here = at('slides'), back = p => up(here) + '/' + p, have = new Set([...CE.children].filter(e => e.localName === 'Default').map(e => e.getAttribute('Extension').toLowerCase()));
    slides.forEach((s, i) => {
      const p = `${here}/planwil${i + 1}.xml`, id = 'rIdPlanWil' + (i + 1); z.set(p, s.xml); z.set(relsName(p), relx([['slideLayout', back(L.key)], ...s.rels.map(m => ['image', back(at(`media/planwil${m.n}.${m.ext}`))])]));
      mk(R, RE, 'Relationship', { Id: id, Type: REL + 'slide', Target: `slides/planwil${i + 1}.xml` }); mk(C, CE, 'Override', { PartName: '/' + p, ContentType: CT + 'slide+xml' }); const e = D.createElementNS(PNS, 'p:sldId'); e.setAttribute('id', ++n); e.setAttributeNS(RNS, 'r:id', id); list.appendChild(e);
    });
    for (const m of media) { z.set(at(`media/planwil${m.n}.${m.ext}`), m.data); if (!have.has(m.ext)) { have.add(m.ext); const e = C.createElementNS(CE.namespaceURI, 'Default'); e.setAttribute('Extension', m.ext); e.setAttribute('ContentType', 'image/' + m.ext); CE.insertBefore(e, CE.firstChild); } }
    for (const e of [...root.documentElement.children]) if (/origin$|signature/.test(type(e)) || type(e) === 'thumbnail') e.remove(); z.set('_rels/.rels', ser(root)); const cp = relsOf(tpl.z, '').find(r => r.type === 'core-properties'); if (cp && z.has(cp.to)) z.set(cp.to, core);
    z.set(tpl.main, ser(D)); z.set(relsName(tpl.main), ser(R));
    // ne garder que ce qui sert encore : les diapositives retirées, leurs notes et leurs images disparaissent
    const enc = new TextEncoder(), live = new Set(['[Content_Types].xml', '_rels/.rels']), Z = { has: k => z.has(k), get: k => { const v = z.get(k); return typeof v === 'string' ? enc.encode(v) : v; } }, todo = ['']; while (todo.length) { const p = todo.pop(); for (const r of relsOf(Z, p)) if (!r.ext && z.has(r.to) && !live.has(r.to)) { live.add(r.to); if (z.has(relsName(r.to))) live.add(relsName(r.to)); todo.push(r.to); } }
    for (const e of [...CE.children]) if (e.localName === 'Override') { const p = e.getAttribute('PartName').slice(1); if (!live.has(p)) e.remove(); else if (p === tpl.main) e.setAttribute('ContentType', CT + 'presentation.main+xml'); } z.set('[Content_Types].xml', ser(C));
    return new Blob(zip([...z].filter(([k]) => live.has(k)).sort((a, b) => (b[0] === '[Content_Types].xml') - (a[0] === '[Content_Types].xml'))), { type: CT + 'presentation' });
  }
  return { build, zip, esc, template, layoutOf, BASE, CELL, LIST };
})();
