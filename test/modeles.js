// Modèles d'activité et de macro-activité
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const W=(t=120)=>p.waitForTimeout(t),shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+n+'.png'});};
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');
 const T=i=>p.evaluate(i=>{const d=__planwil.rep.doc,c=Engine.calendar(d.settings),q=d.projects[i],n=new Map(q.tasks.map(t=>[t.id,t.name]));return q.tasks.map(t=>({n:t.name,d:t.dur,m:t.moyen,p:n.get(t.parent)||'',l:t.preds.map(l=>n.get(l.id)||'?'),done:t.done,s:t.start,e:Engine.toISO(Engine.E(c,t)),no:t.notes}))},i),nom=n=>p.locator(`.row[data-row] input[title="${n}"]`).first(),esc=async()=>{await p.keyboard.press('Escape');await W();};
 // enregistrer une macro et une activité simple
 await p.click('.plist .nav >> nth=2');await nom('Essais moteur').click();await W();await p.click('.insp >> text=Enregistrer comme modèle');await W();await esc();
 await p.click('.plist .nav >> nth=0');await nom('Essais de performance').click();await W();await p.click('.insp >> text=Enregistrer comme modèle');await W();await esc();
 A.equal(await p.evaluate(()=>__planwil.rep.doc.templates.filter(m=>m.kind==='act').length),2);
 // par le bouton « Modèles »
 await p.click('.addrow >> text=Modèles');await W();await shot('modeles-activite');await p.click('dialog .cards >> text=Essais moteur');await p.click('dialog .end >> text=Ajouter');await W();
 let t=(await T(0)).slice(7);A.deepEqual(t.map(x=>[x.n,x.d,x.m,x.p,x.l]),[['Essais moteur',18,false,'',['Validation']],['Rodage',6,true,'Essais moteur',[]],['Essais d’endurance',12,true,'Essais moteur',['Rodage']]]);A.ok(t[1].s>(await T(0))[6].e);A.equal(await p.locator('.insp').count(),1);await esc();
 // à la saisie ; les notes et la durée suivent, pas l'avancement
 await p.click('.plist .nav >> nth=1');await p.fill('#addtask','essais de perf');await W();A.match(await p.innerText('.sugg button >> nth=0'),/Modèle/);await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await W();t=(await T(1)).at(-1);A.deepEqual([t.n,t.d,t.m,t.done],['Essais de performance',8,true,0]);A.match(t.no,/débit/);await esc();await p.keyboard.press('Control+z');await W();A.equal((await T(1)).length,5);
 // comme sous-activité : seules les activités simples sont proposées
 await nom('Campagne d’étanchéité').click();await W();await p.click('.insp >> text=Ajouter une sous-activité');await W();await p.click('.addrow.sub >> text=Modèles');await W();A.equal(await p.locator('dialog .cardx').count(),1);await p.click('dialog .end >> text=Ajouter');await W();t=(await T(1)).find(x=>x.n==='Essais de performance');A.equal(t.p,'Campagne d’étanchéité');A.deepEqual(t.l,['Rapport d’essais']);await esc();
 // même nom : mise à jour ; séparés des modèles de projet ; suppression
 await p.click('.plist .nav >> nth=0');await p.locator('.row[data-row]').filter({has:p.locator('input[title="Essais de performance"]')}).locator('input[type=number]').fill('4');await p.keyboard.press('Enter');await W();await p.click('.insp >> text=Enregistrer comme modèle');await W();A.deepEqual(await p.evaluate(()=>__planwil.rep.doc.templates.map(m=>[m.name,m.tasks[0].dur])),[['Essais de performance',4],['Essais moteur',18]]);await esc();
 await p.click('text=+ Nouveau projet');await W();A.equal(await p.locator('dialog >> text=Vos modèles').count(),0);await p.click('dialog >> text=Annuler');
 await p.click('text=Tous les projets');await p.click('[aria-label="Options de Vanne V12"]');await p.click('text=Ajouter un modèle d’activité');await W();await p.click('[aria-label="Supprimer le modèle Essais moteur"]');await W();A.equal(await p.locator('dialog .cardx').count(),1);await p.click('dialog >> text=Annuler');
 // enregistrement puis relecture
 A.ok(await p.evaluate(()=>{const d=__planwil.rep.doc,x=Engine.normalize(JSON.parse(JSON.stringify(d)));return x.templates.length===1&&x.templates[0].kind==='act'}));
 A.deepEqual(errs,[]);console.log('ok  modèles d’activité');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
