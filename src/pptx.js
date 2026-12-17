/* Export PowerPoint. Le dessin de l'export (SVG) est traduit en formes PowerPoint, qui restent modifiables,
   puis rangé dans un fichier .pptx : une archive zip de fichiers XML. Aucune bibliothèque externe. */
const Pptx = (() => {
  const SW = 12192000, SH = 6858000, M = 274320, NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', CT = 'application/vnd.openxmlformats-officedocument.presentationml.';
  // eslint-disable-next-line no-control-regex
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- archive zip, sans compression ---------- */
  const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), out = [], dir = []; let at = 0;
    const rec = (sig, f) => { const a = []; for (const [v, n] of [[sig, 4], ...f]) for (let i = 0; i < n; i++) a.push((v >>> (8 * i)) & 255); return Uint8Array.from(a); };
    for (const [name, data] of files) {
      const n = enc.encode(name), b = typeof data === 'string' ? enc.encode(data) : data, c = crc(b), com = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [c, 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
      out.push(rec(0x04034b50, com), n, b); dir.push(rec(0x02014b50, [[20, 2], ...com, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), n); at += 30 + n.length + b.length;
    }
    const size = dir.reduce((s, x) => s + x.length, 0); return [...out, ...dir, rec(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]])];
  }

  /* ---------- dessin -> formes ---------- */
  const solid = (c, al) => { if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return '<a:noFill/>'; const h = c.length === 4 ? [...c.slice(1)].map(x => x + x).join('') : c.slice(1); return `<a:solidFill><a:srgbClr val="${h.toUpperCase()}">${al < 1 ? `<a:alpha val="${Math.round(al * 1e5)}"/>` : ''}</a:srgbClr></a:solidFill>`; };
  const fillOf = (f, al, pat) => !f || f === 'none' || f === 'transparent' ? '<a:noFill/>' : /^url/.test(f) ? `<a:pattFill prst="wdUpDiag"><a:fgClr><a:srgbClr val="${/hc/.test(f) ? 'D3202E' : '8A939C'}"/></a:fgClr><a:bgClr><a:srgbClr val="${pat}"/></a:bgClr></a:pattFill>` : solid(f, al);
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
  function shapes({ el, W, H }, media, widthOf) {
    const k = Math.min((SW - 2 * M) / W, (SH - 2 * M) / H), ox = (SW - W * k) / 2, oy = M, X = x => Math.round(ox + x * k), Y = y => Math.round(oy + y * k), Z = v => Math.max(0, Math.round(v * k)), out = [], rels = []; let id = 1, titled = false;
    const xf = (x, y, w, h, fl = '') => `<a:xfrm${fl}><a:off x="${X(x)}" y="${Y(y)}"/><a:ext cx="${Z(w)}" cy="${Z(h)}"/></a:xfrm>`;
    const ln = (s, w, al, o = '') => s && s !== 'none' && s !== 'transparent' ? `<a:ln w="${Math.max(3175, Z(w))}">${solid(s, al)}${o}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
    const sp = (name, geo, style, o = '', ph = '') => { id++; out.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr${o}/><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${geo}${style}</p:spPr>`); };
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
        const ti = !titled && /\bnum\b/.test(at('class') || ''); titled = titled || ti;
        sp(ti ? 'Titre' : t.slice(0, 60), xf(x, y, w, fs * 1.36) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', '<a:noFill/>', ti ? '' : ' txBox="1"', ti ? '<p:ph type="title"/>' : '');
        out.push(`<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${an === 'end' ? 'r' : an === 'middle' ? 'ctr' : 'l'}"/><a:r><a:rPr lang="fr-FR" sz="${Math.max(100, Math.round(fs * k / 127))}" b="0" dirty="0">${solid(at('fill') || '#000000', al)}<a:latin typeface="Segoe UI${bold ? ' Semibold' : ''}"/><a:cs typeface="Segoe UI"/></a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></p:txBody></p:sp>`);
      } else if (tag === 'image') {
        const m = media.get(at('href')); if (!m) return; const bw = g('width') * s, bh = g('height') * s, z = Math.min(bw / m.w, bh / m.h), w = m.w * z, h = m.h * z, x = tx + g('x') * s + (bw - w) * (/^xMax/.test(at('preserveAspectRatio') || '') ? 1 : .5), y = ty + g('y') * s + (bh - h) / 2;
        let r = rels.indexOf(m); if (r < 0) r = rels.push(m) - 1; id++; out.push(`<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Image" descr="Photo ou logo"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${r + 2}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
      }
    };
    walk(el, 0, 0, 1, 1); return { xml: out.join(''), rels };
  }

  /* ---------- fichier ---------- */
  const tree = x => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${x}</p:spTree></p:cSld>`;
  const relx = l => HEAD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${/^http/.test(t) ? t : REL + t}" Target="${to}"/>`).join('')}</Relationships>`;
  const titlePh = `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${M}" y="${M}"/><a:ext cx="${SW - 2 * M}" cy="500000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="fr-FR"/><a:t>Titre</a:t></a:r></a:p></p:txBody></p:sp>`;
  const CLR = [['dk1', '15181B'], ['lt1', 'FFFFFF'], ['dk2', '555D66'], ['lt2', 'E9ECEF'], ['accent1', '1D5FC4'], ['accent2', 'D3202E'], ['accent3', '8A96A1'], ['accent4', '6BB0EC'], ['accent5', 'C2560A'], ['accent6', '4A8428'], ['hlink', '1D5FC4'], ['folHlink', '7A55CC']];
  const ph = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', font = t => `<a:${t}><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface=""/></a:${t}>`;
  const theme = HEAD + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PlanWil"><a:themeElements><a:clrScheme name="PlanWil">${CLR.map(([n, c]) => `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`).join('')}</a:clrScheme><a:fontScheme name="PlanWil">${font('majorFont')}${font('minorFont')}</a:fontScheme><a:fmtScheme name="PlanWil"><a:fillStyleLst>${ph.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map(w => `<a:ln w="${w}">${ph}</a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${ph.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  /* pages : dessins { el, W, H } ; widthOf : largeur d'un texte en 12 px */
  async function build(pages, { title, author, widthOf }) {
    const media = new Map();
    for (const e of pages.flatMap(p => [...p.el.querySelectorAll('image')])) {
      const src = e.getAttribute('href'), m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(src || ''); if (!m || media.has(src)) continue; const i = await load(src); if (!i || !i.naturalWidth) continue; let ext = m[1], b64 = m[2];
      if (ext === 'webp') { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ext = 'png'; b64 = c.toDataURL('image/png').split(',')[1]; }       // PowerPoint ancien ne lit pas le WebP
      media.set(src, { n: media.size + 1, ext, w: i.naturalWidth, h: i.naturalHeight, data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) });
    }
    const S = pages.map(p => shapes(p, media, widthOf)), now = new Date().toISOString().slice(0, 19) + 'Z', ov = (p, t) => `<Override PartName="/${p}" ContentType="${t}"/>`;
    const files = [
      ['[Content_Types].xml', HEAD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${ov('ppt/presentation.xml', CT + 'presentation.main+xml')}${ov('ppt/slideMasters/slideMaster1.xml', CT + 'slideMaster+xml')}${ov('ppt/slideLayouts/slideLayout1.xml', CT + 'slideLayout+xml')}${ov('ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml')}${S.map((_, i) => ov(`ppt/slides/slide${i + 1}.xml`, CT + 'slide+xml')).join('')}${ov('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}${ov('docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml')}</Types>`],
      ['_rels/.rels', relx([['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['extended-properties', 'docProps/app.xml']])],
      ['docProps/core.xml', HEAD + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author || 'PlanWil')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`],
      ['docProps/app.xml', HEAD + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>PlanWil</Application><Slides>${S.length}</Slides></Properties>`],
      ['ppt/presentation.xml', HEAD + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${S.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="${SH}" cy="${SW}"/></p:presentation>`],
      ['ppt/_rels/presentation.xml.rels', relx([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml'], ...S.map((_, i) => ['slide', `slides/slide${i + 1}.xml`])])],
      ['ppt/theme/theme1.xml', theme],
      ['ppt/slideMasters/slideMaster1.xml', HEAD + `<p:sldMaster ${NS}>${tree(titlePh).replace('<p:cSld>', '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>')}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="2000"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', relx([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', HEAD + `<p:sldLayout ${NS} type="titleOnly" preserve="1">${tree(titlePh).replace('<p:cSld>', '<p:cSld name="Planning">')}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', relx([['slideMaster', '../slideMasters/slideMaster1.xml']])],
      ...S.flatMap((s, i) => [[`ppt/slides/slide${i + 1}.xml`, HEAD + `<p:sld ${NS}>${tree(s.xml)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, relx([['slideLayout', '../slideLayouts/slideLayout1.xml'], ...s.rels.map(m => ['image', `../media/image${m.n}.${m.ext}`])])]]),
      ...[...media.values()].map(m => [`ppt/media/image${m.n}.${m.ext}`, m.data])
    ];
    return new Blob(zip(files), { type: CT + 'presentation' });
  }
  return { build, zip, esc };
})();
