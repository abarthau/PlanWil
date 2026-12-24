// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Vue du moyen : macro-activités réunies, détail au clic
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=120)=>p.waitForTimeout(t);
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await W();
 const id=n=>p.evaluate(n=>__planwil.rep.doc.projects.flatMap(q=>q.tasks).find(t=>t.name===n).id,n),st=n=>p.evaluate(n=>__planwil.rep.doc.projects.flatMap(q=>q.tasks).find(t=>t.name===n).start,n),M=await id('Essais moteur'),R=await id('Rodage'),body=p.locator('.body .layer'),rail=p.locator('.railsvg'),low=p.locator('.low');
 const grp=()=>p.locator(`.body .b[data-t="${M}"] .bar`).first(),closed=async()=>{A.equal(await p.locator(`.b[data-t="${R}"]`).count(),0);A.match(await body.textContent(),/Essais moteur/);A.ok(!/Rodage/.test(await rail.textContent()+await low.innerText()));},opened=async()=>{A.equal(await p.locator(`.body .b[data-t="${R}"]`).count(),1);A.equal(await p.locator(`[data-row="${R}"]`).count(),1);A.match(await rail.textContent(),/Rodage|Ro…/);A.match(await low.innerText(),/Moteur M3 : Rodage/);};
 await closed();A.match(await low.innerText(),/Moteur M3 : Essais moteur/);A.match(await body.textContent(),/Essais de performance/);      // sans macro : l'activité reste affichée
 // clic sur la barre, sur la bande, flèche du projet
 await grp().click();await W();await opened();A.equal(await p.locator('.insp').count(),0);await grp().click();await W();await closed();
 await rail.locator(`.b[data-t="${M}"] .bar`).click();await W();await opened();await p.click('[aria-label="Détail de Moteur M3"]');await W();await closed();await p.click('[aria-label="Détail de Moteur M3"]');await W();await opened();
 // une sous-activité s'ouvre et se déplace comme avant
 await p.click(`[data-row="${R}"] .name`);await W();A.equal(await p.locator('.insp').count(),1);await p.keyboard.press('Escape');await W();await grp().click();await W();await closed();
 // glisser la macro la déplace entièrement
 const a=[await st('Rodage'),await st('Essais d’endurance')],q=await grp().boundingBox(),px=await p.evaluate(()=>__planwil.ui.px);await p.mouse.move(q.x+30,q.y+8);await p.mouse.down();await p.mouse.move(q.x+30+px*7,q.y+8,{steps:6});await p.mouse.up();await W();A.deepEqual([await st('Rodage'),await st('Essais d’endurance')].map((x,i)=>(new Date(x)-new Date(a[i]))/864e5),[7,7]);await closed();await p.keyboard.press('Control+z');await W();A.equal(await st('Rodage'),a[0]);
 // clic sur un conflit : le détail s'ouvre sur l'activité concernée
 await low.locator('text=Moteur M3 : Essais moteur').first().click();await W(200);await opened();A.equal(await p.locator('.insp').count(),1);await p.keyboard.press('Escape');await grp().click();await W();
 // un trou dans l'occupation reste visible : deux blocs
 await p.evaluate(()=>{__planwil.rep.commit(d=>{const t=d.projects[2].tasks.find(t=>t.name==='Essais d’endurance');t.preds[0].lag=10;Engine.propagate(Engine.calendar(d.settings),d.projects[2]);});});await p.evaluate(()=>__planwil.ui.view);await p.click('text=Aujourd’hui');await p.click('text=Tout voir');await W();A.equal(await p.locator(`.body .b[data-t="${M}"] .bar`).count(),2);A.equal(await rail.locator(`.b[data-t="${M}"]`).count(),2);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/trou.png'});
 // indisponibilité : rayée en gris derrière les activités, dans toutes les vues
 A.equal(await p.locator('.body .indis').count(),1);const gris=await p.locator('.body .indis').boundingBox(),hach=await rail.locator('rect[fill="url(#hx)"]').boundingBox();A.ok(Math.abs(gris.x-hach.x)<1&&Math.abs(gris.width-hach.width)<1);await p.click('.plist .nav >> nth=0');await W();A.equal(await p.locator('.body .indis').count(),1);A.match(await p.locator('.foot').innerText(),/Indisponible/);
 // ailleurs, rien ne change
 await p.click('text=Tous les projets');await W();A.equal(await p.locator('[data-g]').count(),0);A.equal(await p.locator(`.body .b[data-t="${R}"]`).count(),1);
 A.deepEqual(errs,[]);console.log('ok  vue du moyen');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
