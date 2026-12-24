// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Calendrier annuel (un mois par colonne, un jour par ligne) : contenu, choix des projets, clic, exports PDF, PNG, PowerPoint ;
// et aide au survol des éléments qui n'ont pas d'info-bulle propre
require('./jour.js');const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),A=require('assert');
const unzip=b=>{const o=new Map();let i=0;while(b.readUInt32LE(i)===0x04034b50){const n=b.readUInt16LE(i+26),s=b.readUInt32LE(i+18);o.set(b.toString('utf8',i+30,i+30+n),b.subarray(i+30+n,i+30+n+s));i+=30+n+s;}return o;};
(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1440,height:950},locale:'fr-FR',acceptDownloads:true}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=250)=>p.waitForTimeout(t);
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await W(400);
 // 1. aide au survol : posée sur les boutons sans info-bulle, sans toucher à celles écrites dans le code
 await p.click('.side .nav >> text="Pompe A200"');await W(300);await p.hover('.top >> text=Tout voir');A.match(await p.getAttribute('.top >> text=Tout voir','title'),/toutes les activités/);
 A.match(await p.getAttribute('.side .nav.add','title'),/Créer un projet/);await p.hover('.side .nav.add');A.equal(await p.getAttribute('.side .nav.add','data-hk'),null);
 await p.click('.side .nav >> text="Machine"');await W(300);await p.hover('.cfl .acts .btn >> nth=0');A.match(await p.getAttribute('.cfl .acts .btn >> nth=0','title'),/^Décaler .+ au premier créneau libre/);
 // info-bulle d'un jour non travaillé, au survol du fond du planning : férié, week-end, jour ajouté, arrêt du moyen
 await p.evaluate(()=>__planwil.rep.commit(d=>{d.settings.extra=[{d:'2026-12-28',label:'Fermeture de fin d’année'}];}));await p.click('.side .nav >> text="Vanne V12"');await W(400);
 const tipAt=async iso=>{const pt=await p.evaluate(iso=>{const r=__planwil.ui.r,d=Engine.fromISO(iso),lb=document.querySelector('.body svg.layer').getBoundingClientRect(),b=document.querySelector('.body').getBoundingClientRect();return {x:lb.left+r.x(d)+r.w(d,d)/2,y:b.bottom-20};},iso);await p.mouse.move(pt.x,pt.y);await p.mouse.move(pt.x+1,pt.y);await W(700);const t=await p.evaluate(()=>document.querySelector('.tip')?.innerText||'');await p.mouse.move(5,5);await W(100);return t;};
 A.match(await tipAt('2026-12-25'),/ven\. 25 déc\. 2026\s+Noël : jour férié/);A.match(await tipAt('2026-12-26'),/Jour non travaillé chaque semaine/);A.match(await tipAt('2026-12-28'),/Fermeture de fin d’année : jour non travaillé ajouté/);A.equal(await tipAt('2026-12-22'),'','jour ordinaire : rien');
 await p.evaluate(()=>__planwil.rep.commit(d=>{d.settings.extra=[];}));await p.click('.side .nav >> text="Machine"');await W(300);
 // 2. le calendrier de l'année en cours, puis de la suivante
 await p.evaluate(()=>__planwil.rep.commit(d=>{d.resource.confs=[{id:'A',name:'Standard'},{id:'B',name:'Haute pression'}];d.resource.chg=[{a:'A',b:'B',d:2},{a:'B',b:'A',d:1}];for(const t of d.projects.flatMap(q=>q.tasks))if(t.moyen)t.conf=t.name.includes('Essais de perf')?'B':'A';d.resource.closures.push({id:'z',label:'Maintenance annuelle',start:'2027-08-02',end:'2027-08-13'});}));
 await p.click('.side .nav >> text="Calendrier"');await W(300);A.match(await p.innerText('.top .title'),/Calendrier 2026/);
 const txt=()=>p.$$eval('.yearsvg text',l=>l.map(t=>t.textContent).join(' '));
 await p.click('[aria-label="Année suivante"]');await W(300);let s=await txt();
 A.match(s,/Janvier .*Décembre/);A.match(s,/Jour de l’an/);A.match(s,/Lundi de Pâques/);A.match(s,/Maintenance annuelle/);A.match(s,/◆/);A.match(s,/Standard Haute pression/);
 const vid=await p.evaluate(()=>__planwil.rep.doc.projects.flatMap(q=>q.tasks).find(t=>t.name==='Validation').id);A.ok(await p.locator(`.yearsvg [data-t="${vid}"]`).count()>=2,'le jalon et son nom');
 A.equal(await p.locator('.yearsvg rect[fill="#d3202f"]').count()>0,true,'jours en conflit marqués');
 // 3. choix des projets : Vanne V12 retirée, puis remise
 await p.click('text=Tous les projets ▾');await W();await p.click('.menu label:has-text("Vanne V12")');await W();await p.keyboard.press('Escape');if(await p.$('.veil'))await p.click('.veil');await W();
 s=await txt();A.doesNotMatch(s,/Vanne V12/);A.match(s,/2 projets sur 3/);A.deepEqual(await p.evaluate(()=>__planwil.ui.prefs.calOff.length),1);
 await p.click('text=2 projets sur 3 ▾');await W();await p.click('.menu label:has-text("Tous les projets")');await W();if(await p.$('.veil'))await p.click('.veil');await W();A.match(await txt(),/Vanne V12/);
 // 4. un clic sur une activité l'ouvre dans son projet
 await p.locator(`.yearsvg g[data-t="${vid}"]`).first().click();await W(400);A.equal(await p.evaluate(()=>__planwil.ui.page),'');A.equal(await p.evaluate(()=>{const d=__planwil.rep.doc;return d.projects.flatMap(q=>q.tasks).find(t=>t.id===__planwil.ui.sel.id).name;}),'Validation');
 // 5. exports : PNG, PowerPoint (formes modifiables), PDF A2
 await p.click('.side .nav >> text="Calendrier"');await W(300);A.match(await p.innerText('.top .title'),/Calendrier 2027/,'l’année choisie est gardée');
 const dl=async l=>{await p.click('text=Exporter ▾');await W(150);const [x]=await Promise.all([p.waitForEvent('download'),p.click('.menu >> text='+l)]);return x;};
 let x=await dl('Image (PNG)');A.equal(x.suggestedFilename(),'PlanWil Calendrier 2027 Machine.png');A.ok(fs.statSync(await x.path()).size>50000);
 x=await dl('PowerPoint');A.equal(x.suggestedFilename(),'PlanWil Calendrier 2027 Machine.pptx');const z=unzip(fs.readFileSync(await x.path())),sl=[...z.keys()].filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k));A.equal(sl.length,1);const xml=z.get(sl[0]).toString('utf8');A.match(xml,/<a:t>Calendrier 2027 : Machine<\/a:t>/);A.match(xml,/<a:t>Septembre<\/a:t>/);A.match(xml,/<a:t>Maintenance<\/a:t>|<a:t>Maintenance annuelle<\/a:t>/);
 await p.evaluate(()=>{window.print=()=>{window.__p=[document.title,document.getElementById('print').dataset.css,document.querySelectorAll('#print svg').length];};});await p.click('text=Exporter ▾');await W(150);await p.click('.menu >> text=A2 paysage');await W(200);
 A.deepEqual(await p.evaluate(()=>window.__p),['PlanWil Calendrier 2027 Machine','@page{size:594mm 420mm;margin:8mm}@media print{#print svg{max-height:404mm}}',1]);
 A.deepEqual(errs,[]);console.log('annee OK');await b.close();})().catch(e=>{console.error(e);process.exit(1);});
