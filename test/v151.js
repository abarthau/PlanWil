// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// 1.5.0, suite : numéro de version sous le logo, calendrier des jours fériés, ponts automatiques,
// autres jours non travaillés, et repérage des lignes en conflit dans la vue d'un projet
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1440,height:1000},locale:'fr-FR'}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=250)=>p.waitForTimeout(t);
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await W(400);
 // 1. la version, en discret sous le logo
 A.match(await p.innerText('.side .ver'),/^version \d+\.\d+\.\d+$/);
 // 2. lignes en conflit : marquées dans la vue du projet, et seulement elles
 await p.click('.side .nav >> text="Pompe A200"');await W(300);
 const bad=()=>p.$$eval('.row.bad[data-row] input[type=text]',l=>l.map(i=>i.value));
 const conf=await p.evaluate(()=>{const d=__planwil.rep.doc,P=d.projects.find(q=>q.name==='Pompe A200');return P.tasks.filter(t=>document.querySelector('.row.bad[data-row="'+t.id+'"]')).length;});
 A.deepEqual(await bad(),['Montage sur la machine','Essais de performance']);A.equal(conf,2);
 A.equal(await p.locator('.row.bad .grip .cfx').count(),2);A.match(await p.getAttribute('.row.bad .grip','title'),/En conflit/);
 // une fois le conflit réglé (activité déplacée bien plus tard), la marque disparaît
 await p.evaluate(()=>__planwil.rep.commit(d=>{const P=d.projects.find(q=>q.name==='Pompe A200');P.tasks.filter(t=>t.name==='Montage sur la machine'||t.name==='Essais de performance').forEach(t=>t.moyen=false);}));await p.click('.side .nav >> text="Vanne V12"');await W(200);await p.click('.side .nav >> text="Pompe A200"');await W(300);
 A.deepEqual(await bad(),[]);
 // 3. calendrier des jours fériés, ponts et autres jours non travaillés
 await p.click('.side .plus');await p.click('.menu >> text=Réglages');await p.click('[role=tab] >> text=Semaine de travail');await W();
 const cal=()=>p.evaluate(()=>__planwil.rep.doc.settings),sel=p.locator('select[aria-label="Calendrier des jours fériés"]');
 A.equal(await sel.inputValue(),'fr');
 await sel.selectOption({label:'Belgique'});await W();let s=await cal();A.equal(s.hcal,'be');A.equal(s.holidays,true);
 await p.click('.holl summary');await W();A.match(await p.innerText('.holl'),/mar\. 21 juil\. 2026\s+Fête nationale/);
 await sel.selectOption({label:'Aucun'});await W();s=await cal();A.equal(s.holidays,false);
 await sel.selectOption({label:'France'});await W();await p.click('text=Faire le pont automatiquement');await W();s=await cal();A.equal(s.bridges,true);
 A.match(await p.innerText('.holl'),/ven\. 7 mai 2027\s+Pont/,'la liste reste ouverte et montre les ponts');
 await p.locator('.xd.add input[type=date]').fill('2027-08-16');await p.locator('.xd.add input[type=text]').fill('Fermeture annuelle');await p.click('.xd.add >> text=Ajouter');await W();
 A.deepEqual((await cal()).extra,[{d:'2027-08-16',label:'Fermeture annuelle'}]);A.match(await p.innerText('.holl'),/lun\. 16 août 2027\s+Fermeture annuelle/);
 await p.click('.xd button[aria-label^="Retirer"]');await W();A.equal((await cal()).extra,undefined,"liste vide : rien d’enregistré");
 A.deepEqual(errs,[]);console.log('v151 OK');await b.close();})().catch(e=>{console.error(e);process.exit(1);});
