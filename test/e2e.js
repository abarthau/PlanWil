// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Deux « postes » (contextes séparés) partagent un vrai dossier sur disque, via un adaptateur de l'API du navigateur.
require('./jour.js');const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),A=require('assert');
const TMP=fs.mkdtempSync(path.join(require('os').tmpdir(),'planwil-')),ROOT=path.join(TMP,'partage');fs.mkdirSync(ROOT);let down=false;
const shim=()=>{const err=(r)=>{if(r&&r.__e){const e=new Error(r.__m);Object.defineProperty(e,'name',{value:r.__e});throw e;}return r;};const call=async(...a)=>err(await window.__fs(...a));
 const file=(p,n)=>({kind:'file',name:n,async getFile(){const r=await call('read',p);return{lastModified:r.m,size:r.t.length,text:async()=>r.t}},async createWritable(){let b='';return{write:async t=>{b+=t},close:()=>call('write',p,b),abort:async()=>{}}}});
 const dir=(p,n)=>({kind:'directory',name:n,queryPermission:async()=>'granted',requestPermission:async()=>'granted',async getDirectoryHandle(x,o){await call('mkdir',p+'/'+x,!!(o&&o.create));return dir(p+'/'+x,x)},async getFileHandle(x,o){await call('touch',p+'/'+x,!!(o&&o.create));return file(p+'/'+x,x)},removeEntry:x=>call('rm',p+'/'+x),async*entries(){for(const[x,d]of await call('ls',p))yield[x,d?dir(p+'/'+x,x):file(p+'/'+x,x)]}});
 window.showDirectoryPicker=async()=>dir('','Planning');};
const io=(op,p,x)=>{try{if(down)return{__e:'NotFoundError',__m:'réseau'};const f=ROOT+p;switch(op){case'read':return{t:fs.readFileSync(f,'utf8'),m:Math.round(fs.statSync(f).mtimeMs)};case'write':fs.writeFileSync(f+'.tmp',x);fs.renameSync(f+'.tmp',f);return;case'mkdir':if(!fs.existsSync(f)){if(!x)return{__e:'NotFoundError'};fs.mkdirSync(f)}return;case'touch':if(!fs.existsSync(f)){if(!x)return{__e:'NotFoundError'};fs.writeFileSync(f,'')}return;case'rm':fs.unlinkSync(f);return;case'ls':return fs.readdirSync(f,{withFileTypes:true}).map(d=>[d.name,d.isDirectory()])}}catch(e){return{__e:e.code==='ENOENT'?'NotFoundError':'Err',__m:e.message}}};
(async()=>{const b=await chromium.launch();const errs=[];
 const open=async n=>{const c=await b.newContext({viewport:{width:1440,height:860},locale:'fr-FR',acceptDownloads:true});const p=await c.newPage();p.on('pageerror',e=>errs.push(n+': '+e.stack));await p.exposeFunction('__fs',io);await p.addInitScript(shim);await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.fill('.wel input',n);await p.click('text=Choisir le dossier partagé');await p.waitForSelector('.app');return p;};
 const doc=p=>p.evaluate(()=>JSON.parse(JSON.stringify(__planwil.rep.doc))),wait=(p,f,a)=>p.waitForFunction(f,a,{timeout:15000});
 const marie=await open('Marie'),paul=await open('Paul');
 // création au clavier
 await marie.click('text=Créer un projet');await marie.keyboard.type('Projet Alpha');await marie.keyboard.press('Enter');
 for(const n of['Étude','Essais','Rapport']){await marie.fill('#addtask',n);await marie.locator('.addrow input[type=checkbox]').check();await marie.press('#addtask','Enter');}
 await marie.keyboard.press('Escape');
 let d=await doc(marie);A.equal(d.projects[0].name,'Projet Alpha');A.equal(d.projects[0].tasks.length,3);A.equal(d.projects[0].tasks[2].preds.length,1);
 await marie.locator('.row[data-row] .tog').nth(1).click();
 await wait(paul,()=>__planwil.rep.doc.projects[0]?.tasks[1]?.moyen===true);console.log('ok  Paul voit le projet de Marie');
 // modifications simultanées sur la même activité
 const id=d.projects[0].tasks[0].id;await paul.click('.plist .nav');
 await paul.locator('.row[data-row] input[type=text]').first().fill('Étude détaillée');await marie.locator('.row[data-row] input[type=number]').first().fill('8');
 await Promise.all([paul.keyboard.press('Enter'),marie.keyboard.press('Enter')]);
 for(const p of[marie,paul])await wait(p,()=>{const t=__planwil.rep.doc.projects[0].tasks[0];return t.name==='Étude détaillée'&&t.dur===8;});A.deepEqual(await doc(marie),await doc(paul));console.log('ok  nom (Paul) et durée (Marie) changés en même temps : les deux conservés');
 // coupure réseau
 down=true;await paul.locator('.row[data-row] input[type=text]').nth(2).fill('Rapport final');await paul.keyboard.press('Enter');await paul.waitForSelector('text=Non synchronisé');down=false;await wait(marie,()=>__planwil.rep.doc.projects[0].tasks[2].name==='Rapport final');console.log('ok  coupure du partage : rien de perdu');
 // souris : déplacer, étirer, lier
 await paul.keyboard.press('Escape');await paul.click('text=Jours >> nth=0');await paul.locator('.grp >> text=Jours').click();await paul.click('text=Aujourd’hui');await paul.waitForTimeout(200);
 const bar=i=>paul.locator('.body .layer .b[data-t] .bar').nth(i);const drag=async(loc,dx,dy=0,o={})=>{const q=await loc.boundingBox();const x=o.right?q.x+q.width-2:q.x+20,y=q.y+q.height/2;await paul.mouse.move(x,y);if(o.shift)await paul.keyboard.down('Shift');await paul.mouse.down();for(let i=1;i<=8;i++)await paul.mouse.move(x+dx*i/8,y+dy*i/8);if(o.shot)await paul.screenshot({path:o.shot});await paul.mouse.up();if(o.shift)await paul.keyboard.up('Shift');await paul.waitForTimeout(80);};
 const b0=await doc(paul);await drag(bar(0),34*7,0);let n=await doc(paul);A.equal((Date.parse(n.projects[0].tasks[0].start)-Date.parse(b0.projects[0].tasks[0].start))/864e5,7);A.ok(n.projects[0].tasks[1].start>b0.projects[0].tasks[1].start);console.log('ok  glisser + successeurs repoussés');
 await paul.keyboard.press('Control+z');A.deepEqual((await doc(paul)).projects[0].tasks.map(t=>t.start),b0.projects[0].tasks.map(t=>t.start));console.log('ok  annuler');
 await paul.keyboard.press('Escape');await drag(bar(0),-34*2,0,{right:true});A.equal((await doc(paul)).projects[0].tasks[0].dur,7);console.log('ok  étirer, durée',(await doc(paul)).projects[0].tasks[0].dur);
 // retirer puis recréer un lien
 await paul.keyboard.press('Escape');const lk=paul.locator('.lk').first();const pt=await lk.locator('path').last().evaluate(e=>{const p=e.getPointAtLength(e.getTotalLength()*.6),m=e.getScreenCTM();return[p.x+m.e,p.y+m.f]});await paul.mouse.click(...pt);await paul.keyboard.press('Delete');A.equal((await doc(paul)).projects[0].tasks[1].preds.length,0);
 await paul.keyboard.press('Escape');await bar(0).hover();const k=await paul.locator('.body .knob').first().boundingBox(),t1=await bar(1).boundingBox();await paul.mouse.move(k.x+4,k.y+4);await paul.mouse.down();await paul.mouse.move(k.x+20,k.y+20,{steps:4});await paul.mouse.move(t1.x+15,t1.y+8,{steps:5});await paul.mouse.up();A.equal((await doc(paul)).projects[0].tasks[1].preds.length,1);console.log('ok  supprimer et dessiner un lien');
 // réordonner
 await paul.keyboard.press('Escape');const gs=await paul.locator('.grip').nth(2).boundingBox(),g0=await paul.locator('.grip').nth(0).boundingBox();await paul.mouse.move(gs.x+8,gs.y+15);await paul.mouse.down();await paul.mouse.move(g0.x+8,g0.y+2,{steps:6});await paul.mouse.up();A.equal((await doc(paul)).projects[0].tasks[0].name,'Rapport final');await paul.keyboard.press('Control+z');console.log('ok  réordonner');
 // saisie de date au clavier
 await paul.locator('.row[data-row] input[type=date]').first().click({position:{x:12,y:12}});await paul.keyboard.type('01112027');await paul.keyboard.press('Enter');await paul.waitForTimeout(900);A.match((await doc(paul)).projects[0].tasks[0].start,/^2027-(01-11|11-0[1-3])$/);console.log('ok  date au clavier',(await doc(paul)).projects[0].tasks[0].start);
 // conflit + créneau libre
 await marie.click('text=+ Nouveau projet');await marie.keyboard.type('Beta');await marie.keyboard.press('Enter');await marie.fill('#addtask','Essai B');await marie.press('#addtask','Enter');await wait(marie,()=>__planwil.rep.doc.projects[0].tasks[0].start>'2027');
 const st=(await doc(marie)).projects[0].tasks[1].start;await marie.locator('.row[data-row] .tog').first().click();await marie.locator('.row[data-row] input[type=date]').first().fill(st);await marie.keyboard.press('Enter');await marie.waitForSelector('.note');await marie.click('text=Placer au prochain créneau libre');A.equal(await marie.locator('.badge').count(),0);console.log('ok  conflit détecté puis résolu');
 // exports
 const dl=async t=>{await marie.evaluate(()=>{__planwil.ui.prefs.exTo='dl'});await marie.click('text=Exporter');const[x]=await Promise.all([marie.waitForEvent('download'),marie.click(t)]);const f=path.join(TMP,x.suggestedFilename());await x.saveAs(f);return f;};
 await marie.click('text=Tous les projets');await dl('text=Image (PNG)');const csv=fs.readFileSync(await dl('text=Tableau (CSV)'),'utf8');A.ok(csv.includes('Projet Alpha;;Essais'));
 await marie.evaluate(()=>{window.print=()=>{window.__printed=true}});await marie.click('text=Exporter');await marie.click('text=Imprimer ou PDF');await wait(marie,()=>window.__printed);await marie.pdf({path:path.join(TMP,'print.pdf'),preferCSSPageSize:true});
 // convergence + relecture à froid
 await wait(marie,()=>__planwil.ui.status==='saved');await wait(paul,()=>__planwil.ui.status==='saved');await marie.waitForTimeout(5000);A.deepEqual(await doc(marie),await doc(paul));const zoe=await open('Zoé');A.deepEqual(await doc(zoe),await doc(marie));console.log('ok  trois postes identiques');
 A.equal(fs.readdirSync(path.join(ROOT,'PlanWil-donnees','sauvegardes')).length,1);
 // restauration
 await zoe.click('.sync');const[fc]=await Promise.all([zoe.waitForEvent('filechooser'),zoe.click('text=Restaurer une sauvegarde').then(()=>zoe.click('text=Depuis un fichier'))]);fs.writeFileSync(path.join(TMP,'r.json'),JSON.stringify(await zoe.evaluate(()=>Engine.sample())));await fc.setFiles(path.join(TMP,'r.json'));await zoe.waitForTimeout(800);await wait(marie,()=>__planwil.rep.doc.resource.name==='Machine'&&__planwil.rep.doc.projects.length===3);await zoe.bringToFront();await zoe.mouse.click(700,845);await zoe.keyboard.press('Control+z');await wait(marie,()=>__planwil.rep.doc.projects.length===2);console.log('ok  restaurer / annuler, vu par tous');
 A.deepEqual(errs,[]);await b.close();fs.rmSync(TMP,{recursive:true,force:true});})().catch(e=>{console.error(e);process.exit(1)});
