// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Modification de la date de fin
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:768},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));await p.clock.install({time:new Date('2026-12-16T10:00:00')});
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.clock.runFor(500);await p.click('text=Essayer avec un exemple');await p.click('.plist .nav >> nth=0');await p.clock.runFor(200);
 const T=i=>p.evaluate(i=>{const d=__planwil.rep.doc,t=d.projects[0].tasks[i];return[t.start,Engine.toISO(Engine.E(Engine.calendar(d.settings),t)),t.dur]},i),fin=i=>p.locator('.row[data-row] input[aria-label=Fin]').nth(i);
 const set=async(i,v)=>{await fin(i).fill(v);await p.keyboard.press('Enter');await p.clock.runFor(100);};
 A.deepEqual(await T(3),['2027-01-15','2027-01-18',2]);await set(3,'2027-02-03');A.deepEqual(await T(3),['2027-02-02','2027-02-03',2]);A.deepEqual(await T(4),['2027-02-04','2027-02-15',8]);   // le successeur est repoussé
 await set(3,'2027-02-07');A.deepEqual(await T(3),['2027-02-04','2027-02-05',2]);await p.waitForSelector('text=n’est pas travaillé');A.equal(await fin(3).inputValue(),'2027-02-05');
 await set(3,'2027-01-04');A.deepEqual(await T(3),['2027-01-15','2027-01-18',2]);await p.waitForSelector('text=elle ne peut pas finir avant le 18 janv. 2027');A.equal(await fin(3).inputValue(),'2027-01-18');if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/fin.png'});
 await p.locator('.insp input[type=date]').nth(1).fill('2027-01-20');await p.keyboard.press('Enter');await p.clock.runFor(100);A.deepEqual(await T(3),['2027-01-19','2027-01-20',2]);await p.click('[aria-label=Annuler]');A.deepEqual(await T(3),['2027-01-15','2027-01-18',2]);
 A.deepEqual(errs,[]);console.log('ok  date de fin');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
