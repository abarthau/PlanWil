// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Grille ANSSI : « Recommandations pour la mise en œuvre d'un site web : maîtriser les standards de sécurité côté navigateur » (v2.0, 2021).
// Chaque test porte le numéro de la recommandation vérifiée. Le détail, y compris les recommandations sans objet pour PlanWil, est dans le wiki (page Grille-ANSSI).
// Le comportement dans le navigateur (HTML, styles et scripts refusés) est vérifié dans test/securite.js ; tout refus imprévu fait échouer les tests d'interface (test/jour.js).
const test = require('node:test'), A = require('assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const OWN = ['texte.js', 'engine.js', 'store.js', 'pptx.js', 'xlsx.js', 'dico-fr.js', 'ortho.js', 'app.js'];
const src = Object.fromEntries(OWN.map(f => [f, rd('src/' + f)])), all = Object.values(src).join('\n');
const page = rd('PlanWil.html'), csp = (page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
const dir = n => (csp.split(';').map(s => s.trim()).find(s => s.split(' ')[0] === n) || '').split(' ').slice(1);
const h = s => "'sha256-" + crypto.createHash('sha256').update(s).digest('base64') + "'";

test('R13, R14-, R16 : politique de sécurité déclarée dans la page, tout interdit par défaut', () => {
  A.ok(csp, 'politique de sécurité absente');
  A.deepEqual(dir('default-src'), ["'none'"]); A.deepEqual(dir('object-src'), ["'none'"]); A.deepEqual(dir('base-uri'), ["'none'"]); A.deepEqual(dir('form-action'), ["'none'"]);
  A.deepEqual(dir('img-src'), ['data:', 'blob:']);
});
test('R15 : aucun mot-clé « unsafe », aucun joker ; scripts et styles autorisés un par un', () => {
  A.ok(!/unsafe-|'\*'|\s\*\s|strict-dynamic/.test(csp), csp);
  for (const s of dir('script-src')) A.match(s, /^'sha256-[A-Za-z0-9+/=]+'$/);
  A.deepEqual(dir('style-src').filter(s => !/^'sha256-/.test(s)), ["'self'"]);
});
test('R11, R12 : chaque script et la feuille de style de la page correspondent à leur empreinte ; aucun script externe', () => {
  const scripts = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script[^>]*>/gi)].map(m => m[1]), styles = [...page.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style[^>]*>/gi)].map(m => m[1]);
  A.ok(scripts.length >= 9); A.deepEqual(scripts.map(h), dir('script-src')); A.equal(styles.length, 1); A.ok(dir('style-src').includes(h(styles[0])));
  A.ok(!/<script[^>]+src=|<link[^>]+rel="?stylesheet[^>]+https?:|<iframe|<object|<embed/i.test(page));
});
test('Trusted Types : aucun texte ne devient du HTML ou du code, sauf les deux règles prévues', () => {
  A.deepEqual(dir('require-trusted-types-for'), ["'script'"]); A.deepEqual(dir('trusted-types'), ['planwil-colle', 'planwil-modele']);
  A.equal((all.match(/createPolicy\(/g) || []).length, 2); A.equal((src['app.js'].match(/TT\.createHTML\(/g) || []).length, 2); A.equal((src['pptx.js'].match(/TT\.createHTML\(/g) || []).length, 1);
});
test('R5 : le HTML de la page ne contient ni code ni style', () => {
  // Retire scripts, styles et commentaires jusqu'à ce qu'il n'en reste plus (un retrait peut en faire apparaître un autre)
  let m = page, was;
  do { was = m; m = m.replace(/<script\b[^>]*>[\s\S]*?<\/script[^>]*>|<style\b[^>]*>[\s\S]*?<\/style[^>]*>|<!--[\s\S]*?--!?>/gi, ''); } while (m !== was); A.ok(!/\son[a-z]+=|\sstyle=|javascript:/i.test(m), m);
});
test('R4 : l’interface passe par le DOM, jamais par du HTML en texte', () => {
  A.ok(!/\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write|createContextualFragment|dangerouslySetInnerHTML|srcdoc/.test(all));
});
test('R9, R10 : aucune évaluation de code', () => {
  A.ok(!/\beval\s*\(|new\s+Function\s*\(|\bFunction\s*\(\s*['"`]|set(Timeout|Interval)\s*\(\s*['"`]/.test(all));
  A.ok(!dir('script-src').includes("'unsafe-eval'") && !dir('script-src').includes("'wasm-unsafe-eval'"));
});
test('R19, R20 : aucun rapport envoyé, aucune requête silencieuse ; seul GitHub peut être joint', () => {
  A.ok(!/report-uri|report-to/.test(csp)); A.deepEqual(dir('connect-src'), ['https://api.github.com', 'https://raw.githubusercontent.com']);
  A.ok(!/rel="?(prefetch|preconnect|dns-prefetch|preload|prerender)|\bping=/.test(page + all));
});
test('R21 : aucune adresse de provenance envoyée', () => { A.match(page, /<meta name="referrer" content="no-referrer">/); });
test('R25 à R33 : ni Web SQL, ni cookie', () => { A.ok(!/openDatabase|document\.cookie|cookieStore/.test(all)); });
test('R34 à R44 : appels réseau par fetch seulement, en lecture, sans identifiants', () => {
  A.ok(!/XMLHttpRequest|WebSocket|EventSource|sendBeacon/.test(all));
  const calls = [...all.matchAll(/\bfetch\((.{0,160})/g)].map(m => m[1]); A.ok(calls.length >= 2);
  for (const c of calls) { A.match(c, /credentials: 'omit'/, c); A.ok(!/method:/.test(c), c); }
});
test('R45 : les liens vers un autre onglet ne donnent pas la main sur PlanWil', () => {
  const l = [...all.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].map(m => m[0]); A.ok(l.length > 0);
  for (const a of l) A.match(a, /rel="noopener noreferrer"/, a);
  A.ok(!/window\.open\(/.test(all) || [...all.matchAll(/window\.open\(([^)]*)\)/g)].every(m => /noopener/.test(m[1])));
});
test('R47 : mode strict dans tous les fichiers de PlanWil', () => {
  for (const [f, s] of Object.entries(src)) { const t = s.replace(/^\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)\s*/g, '').replace(/^\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)\s*/g, ''); A.match(t, /^('use strict'|\(function[^{]*\{\s*'use strict'|const \w+ = \(\(\) => \{ 'use strict')/, f); }
});
test('R48 à R58 : ni cadre, ni travailleur, ni messages entre fenêtres, ni document.domain, ni JSON-P', () => {
  A.ok(!/postMessage|addEventListener\(\s*'message'|onmessage|new (Shared)?Worker|createElement\(\s*'(iframe|script)'|document\.domain/.test(all));
});
test('R61 à R63 : composants tiers limités, identiques aux versions officielles, non modifiés', () => {
  A.deepEqual(fs.readdirSync(path.join(root, 'licences')).sort(), ['dictionnaire-fr-LICENCE.txt', 'htm-LICENSE.txt', 'preact-LICENSE.txt']);
  const v = fs.readFileSync(path.join(root, 'src/vendor-htm-preact.js')), sum = crypto.createHash('sha256').update(v).digest('hex');
  // htm 3.1.1, fichier preact/standalone.umd.js (Preact et HTM réunis), tel que publié sur npm
  A.equal(sum, '62c4ffea400078c0eda7f435b22726b4961ebdf74c8506f188e92bec41d8ac51');
  const pkg = require('../package.json'); A.equal(pkg.devDependencies.htm, '3.1.1');
  const off = [path.join(root, 'node_modules/htm/preact/standalone.umd.js')].find(f => fs.existsSync(f));
  if (off) A.ok(v.equals(fs.readFileSync(off)), 'la copie de Preact et HTM diffère de la version officielle');
  else if (process.env.CI) A.fail('htm absent : lancez npm ci');
});
