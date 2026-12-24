// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Sélection multiple et hiérarchie
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:800},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await p.click('.plist .nav >> nth=0');
 const W=()=>p.waitForTimeout(70),ts=()=>p.evaluate(()=>{const T=__planwil.rep.doc.projects[0].tasks;return T.map(t=>({n:t.name,s:t.start,m:t.moyen,up:(T.find(x=>x.id===t.parent)||{}).name||''}))}),tree=async()=>(await ts()).map(t=>(t.up?'> ':'')+t.n),row=n=>p.locator('.row[data-row]').filter({has:p.locator(`input[title="${n}"]`)}),clic=async(n,m)=>{await row(n).locator('input[aria-label=Nom]').click(m?{modifiers:[m]}:{});await W();},nsel=()=>p.locator('.row[data-row].sel').count(),undo=async()=>{await p.click('[aria-label=Annuler]');await W();},shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+n+'.png'});};
 const base=await tree();
 // plage puis Alt+→ : toutes vont dans l'activité du dessus
 await clic('Conception');await clic('Montage sur la machine','Shift');A.equal(await nsel(),3);await shot('multi');await p.keyboard.press('Alt+ArrowRight');await W();
 A.deepEqual(await tree(),['Cahier des charges','> Conception','> Fabrication du prototype','> Montage sur la machine','Essais de performance','Analyse des résultats','Validation']);A.equal(await nsel(),3);
 // une seule étape d'annulation ; Alt+← sur deux d'entre elles
 await clic('Fabrication du prototype');await clic('Montage sur la machine','Control');await p.keyboard.press('Alt+ArrowLeft');await W();A.deepEqual((await tree()).slice(0,4),['Cahier des charges','> Conception','Fabrication du prototype','Montage sur la machine']);await undo();await undo();A.deepEqual(await tree(),base);
 // sélection dispersée : chacune va sous sa voisine du dessus
 await clic('Conception');await clic('Analyse des résultats','Control');await p.click('text=Ranger dans l’activité du dessus');await W();A.deepEqual((await ts()).filter(t=>t.up).map(t=>t.n+'<'+t.up),['Conception<Cahier des charges','Analyse des résultats<Essais de performance']);await p.click('text=Remonter d’un niveau');await W();A.deepEqual(await tree(),base);await undo();await undo();
 // première ligne comprise : rien au-dessus, on regroupe
 await clic('Cahier des charges');await clic('Conception','Shift');await p.keyboard.press('Alt+ArrowRight');await p.waitForSelector('text=Utilisez « Regrouper »');A.deepEqual(await tree(),base);await p.click('text=Regrouper dans une nouvelle macro');await W();await p.keyboard.type('Études');await p.keyboard.press('Enter');await W();A.deepEqual((await tree()).slice(0,4),['Études','> Cahier des charges','> Conception','Fabrication du prototype']);
 // une macro dans la sélection : on range les autres dedans
 await clic('Études');await clic('Fabrication du prototype','Shift');A.equal(await nsel(),4);await p.keyboard.press('Alt+ArrowRight');await W();A.equal((await ts()).find(t=>t.n==='Fabrication du prototype').up,'Études');await undo();
 // occupation, déplacement au clavier, suppression
 await clic('Conception');await clic('Cahier des charges','Control');await p.locator('.insp .tog').click();await W();A.equal((await ts()).filter(t=>t.m).length,4);await p.keyboard.press('Escape');
 const s0=await ts();await clic('Essais de performance');await clic('Analyse des résultats','Control');await p.keyboard.press('ArrowRight');await W();const s1=await ts();A.ok(s1.at(-3).s>s0.at(-3).s&&s1.at(-2).s>s0.at(-2).s);A.equal(s1[4].s,s0[4].s);
 // à la souris : les barres sélectionnées bougent ensemble
 await p.click('.grp >> text=Tout voir');await W();const px=await p.evaluate(()=>__planwil.ui.px),bar=async n=>{const id=await p.evaluate(n=>__planwil.rep.doc.projects[0].tasks.find(t=>t.name===n).id,n);return p.locator(`.body .b[data-t="${id}"] .bar`).boundingBox()},q=await bar('Essais de performance');await p.mouse.move(q.x+8,q.y+8);await p.mouse.down();await p.mouse.move(q.x+8+px*14,q.y+8,{steps:5});await p.mouse.up();await W();const s2=await ts();A.ok(s2.at(-3).s>s1.at(-3).s&&s2.at(-2).s>s1.at(-2).s);A.equal(await nsel(),2);
 await p.keyboard.press('Delete');await W();A.equal((await ts()).length,6);await undo();A.equal((await ts()).length,8);
 await clic('Validation');A.equal(await nsel(),1);await p.keyboard.press('Escape');
 A.deepEqual(errs,[]);console.log('ok  sélection multiple');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
