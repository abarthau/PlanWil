// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Chemin critique pour tous les projets, couleur selon l'apparence, fenêtre Réglages
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=120)=>p.waitForTimeout(t),set=async t=>{await p.click('.side >> text=Réglages');await p.click(`[role=tab] >> text=${t}`);};
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await p.click('text=Tous les projets');await p.click('text=Tout voir');await W();
 const crit=()=>p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--crit').trim()),n=async()=>p.locator(`.body svg rect[fill="${await crit()}"]`).count();A.equal(await n(),0);
 await set('Planning');await p.click('text=Afficher pour tous les projets');await p.click('[aria-label="Fermer les réglages"]');await W();A.equal(await p.locator('dialog').count(),0);const all=await n();A.ok(all>=10,all);A.match(await p.innerText('.foot'),/Chemin critique/);
 // masquer un seul projet garde les autres
 await p.click('[aria-label="Options de Pompe A200"]');await p.click('text=Masquer le chemin critique');await W();const part=await n();A.ok(part>0&&part<all);await set('Planning');A.equal(await p.locator('.pcard input[type=checkbox]').first().isChecked(),false);await p.click('text=Afficher pour tous les projets');await p.mouse.click(5,5);await W();A.equal(await p.locator('dialog').count(),0);A.equal(await n(),all);
 // une couleur par apparence, distincte du rouge des conflits et lisible
 const seen=new Set();for(const k of['Clair','Sombre','Marine','Sable','Contraste élevé']){await set('Affichage');await p.click(`.skins button:has-text("${k}")`);await p.keyboard.press('Escape');await W();seen.add(await crit());A.equal(await n(),all,k);
  const r=await p.evaluate(()=>{const g=n=>getComputedStyle(document.documentElement).getPropertyValue('--'+n).trim(),L=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),a=L(g('crit')),b=L(g('paper'));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});A.ok(r>=3,k+' '+r);}
 A.equal(seen.size,5);await p.reload();await p.click('text=Essayer avec un exemple');await p.click('text=Tous les projets');await W();A.ok(await n()>0);
 A.deepEqual(errs,[]);console.log('ok  chemin critique et réglages');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
