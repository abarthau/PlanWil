// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Affichage simultané de plusieurs projets
require('./jour.js');const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=()=>p.waitForTimeout(70);
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');
 const heads=()=>p.locator('.row.proj .linkb').allInnerTexts(),nav=n=>p.locator('.plist .nav').nth(n),box=n=>p.locator('.pr input').nth(n);
 await nav(0).click();await nav(2).hover();await box(2).click();await W();A.deepEqual(await heads(),['Pompe A200','Moteur M3']);A.equal(await p.innerText('.title strong'),'2 projets');A.equal(await box(0).isChecked(),true);
 await p.click('text=Tout voir');await W();if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/plusieurs.png'});
 await nav(1).click({modifiers:['Control']});await W();A.equal((await heads()).length,3);await box(0).click();await W();A.deepEqual(await heads(),['Vanne V12','Moteur M3']);
 // ajouter une activité sans quitter la vue ; les exports ne contiennent que les projets affichés
 await p.locator('.row.proj').first().hover();await p.click('[aria-label="Ajouter une activité à Vanne V12"]');await W();await p.keyboard.type('Archivage');await p.keyboard.press('Enter');await W();A.equal(await p.evaluate(()=>__planwil.rep.doc.projects[1].tasks.at(-1).name),'Archivage');await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.keyboard.press('Escape');await W();A.equal(await p.locator('#addsub').count(),0);
 const dl=async t=>{await p.click('text=Exporter');const[x]=await Promise.all([p.waitForEvent('download'),p.click(t)]);return x;};const csv=fs.readFileSync(await(await dl('text=Tableau (CSV)')).path(),'utf8');A.ok(!csv.includes('Pompe A200')&&csv.includes('Vanne V12')&&csv.includes('Moteur M3'));A.equal((await dl('text=Image (PNG)')).suggestedFilename(),'PlanWil Vanne V12, Moteur M3.png');
 // supprimer un projet affiché, annuler, revenir aux vues simples
 await p.click('.row.proj .linkb >> nth=0');await W();A.equal(await p.locator('.row.proj').count(),0);await box(2).click({force:true});await W();A.equal((await heads()).length,2);await box(1).click();await box(2).click();await W();A.equal(await p.innerText('.title strong'),'Tous les projets');A.equal((await heads()).length,3);
 await nav(0).click();await W();await box(1).click({force:true});await W();await nav(1).click();await p.click('[aria-label="Options du projet"]');await p.click('text=Supprimer le projet');await W();A.equal((await heads()).length,2);
 A.deepEqual(errs,[]);console.log('ok  plusieurs projets');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
