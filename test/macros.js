// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Macro-activités : créer, ranger, replier, déplacer, sortir, supprimer
require('./jour.js');const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const url=require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href;
 await p.goto(url);await p.click('text=Essayer avec un exemple');await p.click('.plist .nav >> nth=0');
 const ts=()=>p.evaluate(()=>{const d=__planwil.rep.doc,c=Engine.calendar(d.settings),P=d.projects[0];return P.tasks.map(t=>({n:t.name,s:t.start,e:Engine.toISO(Engine.E(c,t)),d:t.dur,m:t.moyen,up:(P.tasks.find(x=>x.id===t.parent)||{}).name||'',pre:t.preds.map(l=>(P.tasks.find(x=>x.id===l.id)||{}).name)}))}),W=()=>p.waitForTimeout(70),by=async n=>(await ts()).find(t=>t.n===n),row=n=>p.locator('.row[data-row]').filter({has:p.locator(`input[title="${n}"]`)}),rows=()=>p.locator('.row[data-row]').count(),shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+n+'.png'});};
 // première sous-activité : reprend dates, durée et réservation de l'activité
 const m0=await by('Essais de performance');await row('Essais de performance').hover();await p.click('[aria-label="Ajouter une sous-activité à Essais de performance"]');await p.keyboard.type('Vitesse 1');await p.keyboard.press('Enter');await W();await p.keyboard.type('Vitesse 2');await p.keyboard.press('Enter');await W();await p.keyboard.press('Escape');await W();await p.keyboard.press('Escape');await W();
 let m=await by('Essais de performance'),v1=await by('Vitesse 1'),v2=await by('Vitesse 2');A.deepEqual([v1.s,v1.e,v1.m,v1.up],[m0.s,m0.e,true,m.n]);A.deepEqual(v2.pre,['Vitesse 1']);A.deepEqual([m.s,m.e,m.m],[v1.s,v2.e,false]);A.equal(await rows(),9);A.equal(await p.locator('#addsub').count(),0);
 // ranger une activité liée à celle du dessus (bouton puis clavier)
 await row('Conception').hover();await row('Conception').locator('[title^="Ranger"]').click();await W();A.equal((await by('Conception')).up,'Cahier des charges');A.deepEqual((await by('Conception')).pre,[]);await p.waitForSelector('text=devient une macro-activité');
 await row('Conception').locator('input[aria-label=Nom]').click();await p.keyboard.press('Alt+ArrowLeft');await W();A.equal((await by('Conception')).up,'');await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');await W();A.deepEqual((await by('Conception')).pre,['Cahier des charges']);
 // replier
 await p.keyboard.press('Escape');await shot('m-ouvert');await p.click('[aria-label="Replier Essais de performance"]');await W();A.equal(await rows(),7);await shot('m-replie');
 // déplacer la macro repliée déplace tout, et la suite est repoussée
 await p.click('.grp >> text=Tout voir');await W();const id=await p.evaluate(()=>__planwil.rep.doc.projects[0].tasks.find(t=>t.name==='Essais de performance').id);const bb=await p.locator(`.body .b[data-t="${id}"] .bar`).boundingBox(),px=await p.evaluate(()=>__planwil.ui.px);await p.mouse.move(bb.x+20,bb.y+5);await p.mouse.down();await p.mouse.move(bb.x+20+px*14,bb.y+5,{steps:6});await p.mouse.up();await W();
 const w1=await by('Vitesse 1');A.ok(w1.s>v1.s);A.equal((await by('Essais de performance')).s,w1.s);A.ok((await by('Analyse des résultats')).s>(await by('Vitesse 2')).e);
 // date de fin de la macro
 await row('Essais de performance').locator('input[aria-label=Fin]').fill('2027-04-16');await p.keyboard.press('Enter');await W();A.equal((await by('Essais de performance')).e,'2027-04-16');A.equal((await by('Vitesse 1')).d,v1.d);
 // réordonner : une sous-activité sort par glisser, la macro se déplace en bloc
 await p.click('.lv >> text=Tous');await W();A.equal(await rows(),9);const drag=async(n,to,dy)=>{const g=await row(n).locator('.grip').boundingBox(),t=await row(to).locator('.grip').boundingBox();await p.mouse.move(g.x+8,g.y+16);await p.mouse.down();await p.mouse.move(t.x+8,t.y+dy,{steps:6});await p.mouse.up();await W();};
 await drag('Essais de performance','Cahier des charges',2);A.deepEqual((await ts()).slice(0,4).map(t=>t.n),['Essais de performance','Vitesse 1','Vitesse 2','Cahier des charges']);await p.click('[aria-label=Annuler]');await W();
 await drag('Vitesse 2','Cahier des charges',2);A.deepEqual([(await ts())[0].n,(await ts())[0].up],['Vitesse 2','']);await p.click('[aria-label=Annuler]');await W();A.equal((await by('Vitesse 2')).up,'Essais de performance');
 // occupation sur toute la macro, dégrouper, supprimer
 await row('Essais de performance').locator('.tog').click();await W();A.ok((await by('Vitesse 2')).m);
 await row('Essais de performance').locator('input[aria-label=Nom]').click();await W();await shot('m-panneau');await p.click('text=Dégrouper');await W();A.equal((await by('Vitesse 2')).up,'');A.equal(await by('Essais de performance'),undefined);await p.click('[aria-label=Annuler]');await W();
 await row('Essais de performance').locator('input[aria-label=Nom]').click();await p.click('.insp >> text=Dupliquer');await W();A.equal((await ts()).filter(t=>t.up==='Essais de performance (copie)').length,2);await p.click('text=Tout supprimer');await W();A.equal((await ts()).length,9);
 await p.click('text=Tous les projets');await p.click('.lv >> text="2"');await W();await p.click('text=Tout voir');await W();await shot('m-tous');await p.click('text=Exporter');const[x]=await Promise.all([p.waitForEvent('download'),p.click('text=Tableau (CSV)')]);const csv=fs.readFileSync(await x.path(),'utf8');A.match(csv,/Pompe A200;Essais de performance;Vitesse 1;/);
 // le pliage est retenu
 const n=await p.evaluate(()=>__planwil.ui.collapsed.size);A.ok(n>=2);await p.waitForTimeout(200);await p.reload();await p.waitForSelector('.wel');A.equal(await p.evaluate(()=>__planwil.ui.collapsed.size),n);
 A.deepEqual(errs,[]);console.log('ok  macro-activités');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
