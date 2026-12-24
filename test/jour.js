// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Les tests d'interface se déroulent toujours à la même date, pour donner le même résultat chaque jour.
// Autre date : JOUR=2027-05-01T10:00:00 node test/e2e.js
// Aucun appel à Internet pendant les tests ; maj.js simule les réponses de GitHub.
const pw=require('playwright'),launch=pw.chromium.launch.bind(pw.chromium),time=new Date(process.env.JOUR||'2026-12-16T10:00:00');
// volet « Mise en page et contenu » de la fenêtre d'export ouvert
const plus=()=>{let w;Object.defineProperty(window,'__planwil',{configurable:true,get:()=>w,set:v=>{w=v;v.ui.prefs.expMore=true;}})};
// Tout refus de la politique de sécurité (script, style, Trusted Types, connexion) devient une erreur de la page, donc fait échouer le test. Exception voulue : window.__cspOk (test de sécurité).
const csp=()=>document.addEventListener('securitypolicyviolation',e=>{if(!window.__cspOk)setTimeout(()=>{throw new Error('Refus de la politique de sécurité : '+e.violatedDirective+' '+(e.blockedURI||'')+' '+(e.sample||''));});});
// Le menu replié, à gauche, est ouvert avant de cliquer sur l'une de ses lignes
const menu=p=>{const clic=p.click.bind(p);p.click=async(s,o)=>{const m=typeof s==='string'&&!/dialog|menu|low|role=/.test(s)&&/(Réglages|Journal|Sauvegardes|Simuler|Changer de planning|Tous les moyens)$/.exec(s);if(m&&await p.locator('.side .plus').count()&&!await p.locator('dialog[open]').count()){await clic('.side .plus');return clic('.menu >> text='+m[1],o);}return clic(s,o);};return p;};
pw.chromium.launch=async o=>{const b=await launch(o),ctx=b.newContext.bind(b),page=b.newPage.bind(b);
 b.newContext=async o=>{const c=await ctx(o);await c.clock.install({time});await c.addInitScript(plus);await c.addInitScript(csp);await c.route(/^https:/,r=>r.abort());const np=c.newPage.bind(c);c.newPage=async()=>menu(await np());return c;};b.newPage=async o=>{const p=await page(o);await p.clock.install({time});await p.addInitScript(plus);await p.addInitScript(csp);await p.route(/^https:/,r=>r.abort());return menu(p);};return b;};
