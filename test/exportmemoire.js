// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Les choix d'un export sont repris au suivant
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=150)=>p.waitForTimeout(t),S=n=>p.locator('.expo .expo1 select').nth(n>1?n+1:n),open=async()=>{await p.click('text=Exporter');await W();},png=()=>Promise.all([p.waitForEvent('download'),p.click('text=Image (PNG)')]),demo=async()=>{await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.fill('.wel input','Marie');await p.click('text=Essayer avec un exemple');await W();},ck=t=>p.locator('.expo .chk2 .opt, .expo .chk2 label').filter({hasText:t}).locator('input').first().isChecked(),champ=q=>p.locator('.expo '+q).inputValue(),
 voir=async()=>[await S(0).inputValue(),await S(1).inputValue(),await S(2).inputValue(),await S(3).inputValue(),await champ('[aria-label=Du]'),await champ('[aria-label=Au]'),await champ('input[maxlength="120"]'),await champ('[placeholder="Votre nom"]'),await champ('[placeholder="Facultatif"]'),await ck('Légende'),await ck('Chemin critique'),await ck('Liens')];
 await demo();await open();const orig=await voir();A.equal(orig[0],'moyen');
 // annuler ne retient rien
 await S(0).selectOption('all');await p.click('.expo >> text=Annuler');await open();A.deepEqual(await voir(),orig);
 const choix=['all','macros','page','A3 landscape','2027-01-04','2027-02-26','Revue','Paul','Interne',false,true,false];
 await S(0).selectOption('all');await S(1).selectOption('macros');await S(2).selectOption('page');await S(3).selectOption('A3 landscape');await p.fill('.expo [aria-label=Du]','2027-01-04');await p.fill('.expo [aria-label=Au]','2027-02-26');await p.fill('.expo input[maxlength="120"]','Revue');await p.fill('[placeholder="Votre nom"]','Paul');await p.fill('[placeholder="Facultatif"]','Interne');for(const t of['Légende','Chemin critique','Liens entre'])await p.click('.expo .chk2 >> text='+t);A.deepEqual(await voir(),choix);await png();await W();
 A.equal(await p.evaluate(()=>__planwil.ui.view),'moyen');A.equal(await p.evaluate(()=>__planwil.ui.prefs.links),true);
 await open();A.deepEqual(await voir(),choix);await p.keyboard.press('Escape');await W(300);await demo();await open();A.deepEqual(await voir(),choix);
 // période : une sortie en un clic
 await p.click('text=Exporter toute la durée');await W();A.equal(await champ('[aria-label=Du]'),'');await p.click('text=Réinitialiser');await W();A.deepEqual(await voir(),orig);
 // projet supprimé depuis : on revient à la vue affichée
 const id=await p.evaluate(()=>__planwil.rep.doc.projects[0].id);await S(0).selectOption(id);await p.fill('.expo input[maxlength="120"]','Pompe');await png();await W();await p.evaluate(()=>__planwil.rep.commit(d=>{d.projects.shift()}));await open();const v=await voir();A.equal(v[0],'moyen');A.equal(v[6],'');
 A.deepEqual(errs,[]);console.log('ok  mémoire des exports');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
