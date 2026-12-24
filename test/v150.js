// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// 1.5.0 : insérer une activité sous une autre (depuis les conflits), remplacer une activité par un modèle,
// changer le passage d'une tâche de changement, et lecture des conflits de configuration (ordre, messages, correction)
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1440,height:1000},locale:'fr-FR'}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=250)=>p.waitForTimeout(t),shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+n+'.png'});};
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await W(400);
 const names=n=>p.evaluate(n=>__planwil.rep.doc.projects.find(q=>q.name===n).tasks.map(t=>(t.parent?'>':'')+t.name),n),preds=(n,t)=>p.evaluate(([n,t])=>{const P=__planwil.rep.doc.projects.find(q=>q.name===n),x=P.tasks.find(k=>k.name===t);return x.preds.map(l=>P.tasks.find(k=>k.id===l.id).name);},[n,t]);
 const sel=async n=>{await p.locator('.row[data-row] input[type=text]').evaluateAll((l,n)=>{const i=l.find(x=>x.value===n);i.focus();i.click();},n);await W(300);};
 // 1. insérer sous une activité, depuis la vue des conflits : à sa place, dans l'enchaînement, et à la suite
 await p.click('.side .nav >> text="Conflits"');await W(300);await p.evaluate(()=>document.querySelector('button[aria-label="Insérer une activité sous Montage sur la machine"]').click());await W(300);
 A.match(await p.evaluate(()=>document.activeElement.placeholder),/Insérer sous « Montage sur la machine »/);
 await p.keyboard.type('Réglage');await p.keyboard.press('Enter');await W(300);await p.keyboard.type('Contrôle');await p.keyboard.press('Enter');await W(300);await p.keyboard.press('Escape');await W();
 A.deepEqual((await names('Pompe A200')).slice(3,7),['Montage sur la machine','Réglage','Contrôle','Essais de performance']);
 A.deepEqual(await preds('Pompe A200','Réglage'),['Montage sur la machine']);A.deepEqual(await preds('Pompe A200','Contrôle'),['Réglage']);A.deepEqual(await preds('Pompe A200','Essais de performance'),['Contrôle']);
 // dans une macro-activité : au même niveau que l'activité choisie
 await p.click('.side .nav >> text="Moteur M3"');await W(300);await p.evaluate(()=>document.querySelector('button[aria-label="Insérer une activité sous Rodage"]').click());await W();await p.keyboard.type('Pause');await p.keyboard.press('Enter');await W();await p.keyboard.press('Escape');
 A.deepEqual(await names('Moteur M3'),['Étude d’interface','Essais moteur','>Rodage','>Pause','>Essais d’endurance','Démontage et expertise']);
 // 2. remplacer une activité par un modèle : place, date de début et liens gardés, contenu du modèle
 await p.click('.side .nav >> text="Vanne V12"');await W(300);await sel('Campagne d’étanchéité');await p.click('.insp >> text=Enregistrer comme modèle');await W();
 await p.click('.side .nav >> text="Moteur M3"');await W(300);await sel('Pause');const st0=await p.evaluate(()=>__planwil.rep.doc.projects.flatMap(q=>q.tasks).find(t=>t.name==='Pause').start);
 await p.click('.insp >> text=Remplacer par un modèle…');await W(300);A.match(await p.innerText('.dlg'),/Remplacer Pause par un modèle/);await p.locator('.dlg .cardx button[role=radio]').filter({hasText:'Campagne d’étanchéité'}).first().click();await p.click('.dlg .end >> text=Remplacer');await W(400);
 A.deepEqual(await names('Moteur M3'),['Étude d’interface','Essais moteur','>Rodage','>Campagne d’étanchéité','>Essais d’étanchéité','>Rapport d’essais','>Essais d’endurance','Démontage et expertise']);
 A.deepEqual(await preds('Moteur M3','Campagne d’étanchéité'),['Rodage']);A.deepEqual(await preds('Moteur M3','Essais d’endurance'),['Campagne d’étanchéité']);
 A.equal(await p.evaluate(()=>__planwil.rep.doc.projects.find(q=>q.name==='Moteur M3').tasks.find(t=>t.name==='Essais d’étanchéité').start),st0);
 // 3. tâche de changement : changer le passage, le nom et la durée suivent ; même configuration des deux côtés : inversion
 await p.evaluate(()=>__planwil.rep.commit(d=>{d.resource.confs=[{id:'A',name:'Conf1'},{id:'B',name:'Conf2'},{id:'C',name:'Conf3'}];d.resource.chg=[{a:'A',b:'B',d:2},{a:'B',b:'A',d:1},{a:'A',b:'C',d:3},{a:'C',b:'A',d:1},{a:'B',b:'C',d:4},{a:'C',b:'B',d:1}];}));
 await p.click('.side .nav >> text="Pompe A200"');await W(300);await sel('Réglage');await p.click('.insp >> text=Remplacer par un modèle…');await W(300);await p.locator('.dlg .cardx button[role=radio]').filter({hasText:'Passage Conf1 → Conf2'}).first().click();await p.click('.dlg .end >> text=Remplacer');await W(400);
 const chg=()=>p.evaluate(()=>{const t=__planwil.rep.doc.projects.flatMap(q=>q.tasks).find(t=>t.cfrom);return [t.name,t.dur,t.cfrom,t.conf];});
 A.deepEqual(await chg(),['Passage Conf1 → Conf2',2,'A','B']);
 await p.locator('.chgsel select[aria-label=Vers]').selectOption({label:'Conf3'});await W();A.deepEqual(await chg(),['Passage Conf1 → Conf3',3,'A','C']);
 await p.click('.chgsel button[aria-label="Inverser le sens du changement"]');await W();A.deepEqual(await chg(),['Passage Conf3 → Conf1',1,'C','A']);
 await p.locator('.chgsel select[aria-label=De]').selectOption({label:'Conf1'});await W();A.deepEqual(await chg(),['Passage Conf1 → Conf3',3,'A','C']);
 await p.locator('.insp input[type=text]').first().fill('Mise en place outillage');await p.locator('.insp input[type=text]').first().press('Enter');await W();
 await p.locator('.chgsel select[aria-label=Vers]').selectOption({label:'Conf2'});await W();A.deepEqual(await chg(),['Mise en place outillage',2,'A','B'],'un nom donné à la main est gardé');
 // 4. conflit de configuration : dans l'ordre du temps, avec les configurations, et le bon message de chaque côté
 await p.evaluate(()=>__planwil.rep.commit(d=>{const T=(id,name,start,dur,conf,preds=[])=>({id,name,start,dur,moyen:true,conf,done:0,notes:'',parent:'',preds:preds.map(x=>({id:x,type:'FS',lag:0}))});
  d.projects=[{id:'P',name:'Projet P',photo:'',color:0,parent:'',tasks:[T('a1','A un','2027-01-04',3,'A'),T('a2','A deux','2027-01-07',2,'A',['a1'])]},{id:'Q',name:'Projet Q',photo:'',color:1,parent:'',tasks:[T('b1','B un','2027-01-12',3,'B'),T('b2','B deux','2027-01-15',3,'B',['b1']),T('a3','A trois','2027-01-20',2,'A',['b2'])]}];}));
 await p.click('.side .nav >> text="Conflits"');await W(400);const card=p.locator('.cfl .conf').first();const tx=await card.innerText();
 A.ok(tx.indexOf('A deux')<tx.indexOf('B un'),'l’activité d’avant d’abord : '+tx);A.match(tx,/A deux\s*Conf1[\s\S]*puis[\s\S]*B un\s*Conf2/);A.match(tx,/Passage de Conf1 à Conf2 sans tâche de changement/);A.equal(await card.locator('text=Décaler').count(),0);await shot('v150-conflit');
 await card.locator('button:has-text("Ajouter la tâche de changement")').click();await W(400);
 await p.click('.side .nav >> text="Conflits"');await W(400);const left=await p.locator('.cfl .conf').allInnerTexts();A.equal(left.length,1);A.match(left[0],/B deux\s*Conf2[\s\S]*puis[\s\S]*A trois\s*Conf1/,'reste le passage inverse, plus loin');
 await p.click('.side .nav >> text="Projet Q"');await W(300);await sel('B deux');const n1=await p.innerText('.insp .note');A.match(n1,/Après cette activité : « A trois »/);A.ok(!/Placer au prochain créneau/.test(n1));
 await sel('A trois');A.match(await p.innerText('.insp .note'),/Avant cette activité : « B deux »/);
 // une tâche de changement qui part de la mauvaise configuration : bouton de correction
 await p.evaluate(()=>__planwil.rep.commit(d=>{const q=d.projects.find(x=>x.id==='Q'),i=q.tasks.findIndex(t=>t.id==='a3');q.tasks.splice(i,0,{id:'x9',name:'Passage Conf3 → Conf1',start:'2027-01-20',dur:1,moyen:true,conf:'A',cfrom:'C',done:0,notes:'',parent:'',preds:[{id:'b2',type:'FS',lag:0}]});q.tasks[i+1].preds=[{id:'x9',type:'FS',lag:0}];}));
 await p.click('.side .nav >> text="Conflits"');await W(400);A.match(await p.innerText('.cfl'),/part de Conf3/);await p.click('.cfl >> text=Partir de Conf2');await W(400);
 A.deepEqual(await p.evaluate(()=>{const t=__planwil.rep.doc.projects.flatMap(q=>q.tasks).find(t=>t.id==='x9');return [t.name,t.cfrom,t.conf];}),['Passage Conf2 → Conf1','B','A']);
 A.equal(await p.evaluate(()=>{const d=__planwil.rep.doc;return Engine.conflicts(Engine.calendar(d.settings),d).length;}),0);
 A.deepEqual(errs,[]);console.log('ok  1.5.0 : insérer, remplacer par un modèle, changement de configuration, conflits de configuration');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
