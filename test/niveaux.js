// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Niveaux de hiérarchie : 1, 2 ou tous
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:900},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=()=>p.waitForTimeout(120),body=()=>p.locator('.body .row .cells').evaluateAll(l=>l.map(e=>{const i=e.querySelector('input[aria-label=Nom]');return i?i.value:e.innerText.split('\n').find(x=>/[a-z]{3}/i.test(x))||''}).join('|')),lv=n=>p.click(`.lv >> text="${n}"`),on=async()=>p.locator('.lv .on').allInnerTexts(),plier=q=>p.locator('.row.proj').filter({hasText:q}).locator('[aria-label="Plier ou déplier"]').click();
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await W();
 // vue du moyen
 A.deepEqual(await on(),['1']);await lv('Tous');await W();A.match(await body(),/Rodage/);A.deepEqual(await on(),['Tous']);await lv('1');await W();A.ok(!/Rodage/.test(await body()));
 // tous les projets
 await p.click('text=Tous les projets');await W();const all=await body();A.deepEqual(await on(),['Tous']);A.match(all,/Conception/);A.match(all,/Rodage/);
 await lv('1');await W();let t=await body();A.match(t,/Pompe A200/);A.match(t,/Moteur M3/);A.ok(!/Conception|Essais moteur/.test(t));A.deepEqual(await on(),['1']);
 await lv('2');await W();t=await body();A.match(t,/Conception/);A.match(t,/Essais moteur/);A.ok(!/Rodage/.test(t));A.deepEqual(await on(),['2']);
 await plier('Pompe A200');await W();A.deepEqual(await on(),[]);await lv('Tous');await W();A.equal(await body(),all);for(const q of['Vanne V12','Moteur M3'])await plier(q);await lv('Tous');await W();A.equal(await body(),all);
 // un seul projet ; un projet replié ailleurs ne compte pas
 await lv('1');await p.click('.plist .nav >> nth=2');await W();A.equal(await p.locator('.lv button').count(),2);A.deepEqual(await on(),['1']);A.match(await body(),/Essais moteur/);A.ok(!/Rodage/.test(await body()));await lv('Tous');await W();A.match(await body(),/Rodage/);
 await p.click('.plist .nav >> nth=0');await W();A.equal(await p.locator('.lv').count(),0);      // aucune macro-activité : rien à choisir
 A.deepEqual(errs,[]);console.log('ok  niveaux');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
