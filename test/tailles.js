// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Taille des zones réglable à la souris
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:860},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));await p.clock.setFixedTime(new Date('2026-12-16T10:00:00'));const W=(t=80)=>p.waitForTimeout(t),url=require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href;
 await p.goto(url);await p.click('text=Essayer avec un exemple');await W();const box=s=>p.locator(s).first().boundingBox(),near=(a,z,m)=>A.ok(Math.abs(a-z)<=3,`${m} : ${a} au lieu de ${z}`);
 const drag=async(k,dx,dy,at)=>{const q=await box(`[data-split=${k}]`),x=q.x+(q.width>20?at||300:0),y=q.y+(q.height>20?at||300:0);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx/2,y+dy/2,{steps:3});await p.mouse.move(x+dx,y+dy,{steps:3});await p.mouse.up();await W();};
 // vue du moyen : liste de gauche, tableau, bande, listes du bas
 const bas0=(await box('.low')).height,s0=(await box('.side')).width;await drag('gauche',70,0);near((await box('.side')).width,s0+70,'gauche');
 const t0=(await box('.hl.cols')).width;await drag('tMoyen',60,0,150);near((await box('.hl.cols')).width,t0+60,'tableau');near((await box('.row .cells')).width,t0+60,'lignes');
 const r0=(await box('.railsvg')).height;await drag('bandeMoyen',0,40);near((await box('.railsvg')).height,r0+40,'bande');
 const l0=(await box('.low')).height;await drag('bas',0,120);near((await box('.low')).height,l0-120,'bas');A.equal(Math.round((await box('.foot')).y+(await box('.foot')).height),860);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/tailles-moyen.png'});
 // vue d'un projet : tableau et panneau de droite ; les barres restent alignées et déplaçables
 await p.click('.plist .nav >> nth=0');await W();await drag('tLarge',-60,0,200);near((await box('.hl.cols')).width,472,'colonnes');await drag('bande',0,30);near((await box('.railsvg')).height,70,'bande projet');
 await p.locator('.row[data-row] input[aria-label=Nom]').nth(3).click();await W();const i0=(await box('.insp')).width;await drag('droite',-110,0);near((await box('.insp')).width,i0+110,'droite');A.ok(await p.locator('.insp').count());if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/tailles-projet.png'});
 await p.keyboard.press('Escape');await W();await p.click('text=Tout voir');await W();const id=await p.evaluate(()=>__planwil.rep.doc.projects[0].tasks[1].id),q=await box(`.body .b[data-t="${id}"] .bar`),row=await box(`[data-row="${id}"]`);A.ok(q.y>row.y&&q.y<row.y+34);const d0=await p.evaluate(()=>__planwil.rep.doc.projects[0].tasks[1].start),px=await p.evaluate(()=>__planwil.ui.px);await p.mouse.move(q.x+5,q.y+8);await p.mouse.down();await p.mouse.move(q.x+5+px*7,q.y+8,{steps:5});await p.mouse.up();await W();A.equal(await p.evaluate(()=>__planwil.rep.doc.projects[0].tasks[1].start),'2026-12-28');   // 7 jours plus tard c'est Noël, donc le lundi suivant
 await p.keyboard.press('Escape');
 // limites, clavier, double-clic
 await drag('gauche',-600,0);near((await box('.side')).width,140,'minimum');await drag('tLarge',3000,0,200);A.ok((await box('.scroll')).width-(await box('.hl.cols')).width>=150);await p.dblclick('[data-split=tLarge]',{position:{x:0,y:300},force:true});await W();near((await box('.hl.cols')).width,532,'origine');
 await p.focus('[data-split=gauche]');await p.keyboard.press('ArrowRight');await W();near((await box('.side')).width,150,'clavier');
 // retenu, puis remis à zéro
 await W(300);await p.reload();await p.click('text=Essayer avec un exemple');await W();near((await box('.side')).width,150,'retenu');near((await box('.railsvg')).height,r0+40,'bande retenue');await p.click('text=Réglages');await p.click('text=Rétablir les tailles d’origine');await p.click('.set .end >> text=Fermer');await W();near((await box('.side')).width,s0,'remise à zéro');near((await box('.low')).height,bas0,'bas d’origine');
 A.deepEqual(errs,[]);console.log('ok  taille des zones');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
