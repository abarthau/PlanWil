// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Responsable d'une activité : panneau, suggestions, infobulle, À faire (filtre, impression, Excel), CSV, reporting
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),A=require('assert');
(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1440,height:1000},locale:'fr-FR',acceptDownloads:true}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=200)=>p.waitForTimeout(t),shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+n+'.png'});};
 const dl=async(sel)=>{const[x]=await Promise.all([p.waitForEvent('download'),p.click(sel)]);return fs.readFileSync(await x.path());};
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.fill('.wel input','Marie Dupont');await p.click('text=Essayer avec un exemple');await W(400);
 await p.click('.side .nav >> text="Pompe A200"');await W(300);const sel=async n=>{await p.locator('.row[data-row] input[type=text]').evaluateAll((l,n)=>{const i=l.find(x=>x.value===n);i.focus();i.click();},n);await W(300);};
 const who=()=>p.locator('.panel input[list=whol], input[list=whol]').first();
 await sel('Conception');A.deepEqual(await p.locator('#whol option').evaluateAll(l=>l.map(o=>o.value)),['Marie Dupont']);await who().fill('Paul Martin');await who().press('Enter');await W();
 await sel('Montage sur la machine');A.deepEqual(await p.locator('#whol option').evaluateAll(l=>l.map(o=>o.value)),['Paul Martin','Marie Dupont']);await who().fill('Marie Dupont');await who().press('Enter');await W();await shot('resp-panneau');
 A.deepEqual(await p.evaluate(()=>__planwil.rep.doc.projects[0].tasks.filter(t=>t.who).map(t=>[t.name,t.who])),[['Conception','Paul Martin'],['Montage sur la machine','Marie Dupont']]);
 A.match(await p.evaluate(()=>__planwil.rep.log.map(x=>JSON.stringify(x)).join()),/Responsable de « Montage sur la machine » : Marie Dupont/);
 // CSV du planning
 await p.click('.top >> text="Exporter"');await W();const csv=(await dl('.expo .end >> text=Tableau (CSV)')).toString('utf8');A.match(csv.split('\r\n')[0],/;Notes;Responsable$/);A.match(csv,/Montage sur la machine;.*;Marie Dupont/);
 // À faire : filtre par responsable
 await p.click('.side .nav >> text="À faire"');await W(300);await p.selectOption('[aria-label=Période]','8');await p.selectOption('[aria-label=Responsable]','Marie Dupont');await W();const t=await p.innerText('.todo');A.match(t,/Montage sur la machine/);A.match(t,/Responsable : Marie Dupont/);A.ok(!/Conception/.test(t));await shot('resp-afaire');
 A.match(await p.innerText('.top .title'),/À faire/);const x=await dl('.top >> text=Excel');A.ok(x.length>1000);await p.selectOption('[aria-label=Responsable]','-');await W();A.ok(!/Montage sur la machine/.test(await p.innerText('.todo')));await p.selectOption('[aria-label=Responsable]','');
 // reporting : colonne facultative
 await p.click('.side .nav >> text="Revue"');await p.click('.top .grp >> text=Reporting');await p.click('.repo >> text=Personnaliser');await p.locator('.repset .ckl').filter({hasText:'Responsable'}).locator('input').check();await W(300);
 A.ok((await p.locator('.sheet:not(.plans)').first().locator('th').allInnerTexts()).includes('Responsable'));A.match(await p.locator('.sheet:not(.plans)').first().innerText(),/Marie Dupont/);await p.click('.repset >> text=Réinitialiser');
 A.deepEqual(errs,[]);console.log('ok  responsable d’une activité');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
