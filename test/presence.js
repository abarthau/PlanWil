// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Qui a le planning ouvert : présence entre postes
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
 const here=p=>p.locator('.here').innerText(),H=(p,re)=>p.waitForFunction(r=>new RegExp(r).test(document.querySelector('.here')?.innerText||''),re,{timeout:15000}),D=path.join(ROOT,'PlanWil-donnees'),pres=()=>fs.readdirSync(D).filter(f=>/^present-/.test(f));
 const marie=await open('Marie');await H(marie,'Ouvert par vous seul');const paul=await open('Paul');await H(paul,'Aussi ouvert par\\s+Marie');await H(marie,'Aussi ouvert par\\s+Paul');A.equal(pres().length,2);if(process.env.SHOT)await paul.screenshot({path:process.env.SHOT+'/presence.png'});
 await marie.waitForSelector('text=Paul vient d’ouvrir ce planning.',{timeout:5000}).catch(()=>{throw new Error('annonce absente')});
 await paul.click('.side >> text=Réglages');await paul.click('[role=tab] >> text=À propos');A.match(await paul.innerText('.facts'),/Dossier « .+ »[\s\S]*Paul/);await paul.keyboard.press('Escape');
 // même nom sur un autre poste ; liste à plusieurs
 const m2=await open('Marie');await H(m2,'Aussi ouvert par');A.match(await m2.locator('.here').getAttribute('title'),/Paul et vous, sur un autre poste/);await H(paul,'Aussi ouvert par\\s+Marie');A.equal((await here(paul)).match(/Marie/g).length,1);
 // départ : fermer par l'accueil retire aussitôt le nom
 await m2.click('text=Changer de planning');await m2.waitForSelector('.wel');for(let i=0;i<40&&pres().length>2;i++)await m2.waitForTimeout(50);A.equal(pres().length,2);
 await paul.click('text=Changer de planning');await paul.waitForSelector('.wel');await H(marie,'Ouvert par vous seul');
 // poste éteint brutalement : le nom expire ; très ancien : le fichier est retiré ; illisible : ignoré
 const f=(n,age,t)=>{fs.writeFileSync(path.join(D,n),t||JSON.stringify({format:'planwil-present',version:1,client:n,user:'Zoé'}));const d=(Date.now()-age)/1000;fs.utimesSync(path.join(D,n),d,d);};
 f('present-recent.json',30000);await H(marie,'Zoé');f('present-recent.json',150000);f('present-casse.json',0,'{');f('present-vieux.json',2*864e5);await H(marie,'Ouvert par vous seul');for(let i=0;i<120&&fs.existsSync(path.join(D,'present-vieux.json'));i++)await marie.waitForTimeout(50);A.ok(!fs.existsSync(path.join(D,'present-vieux.json')));
 // horloge du poste fausse d'une heure : sans effet
 const c=await b.newContext({locale:'fr-FR'}),z=await c.newPage();z.on('pageerror',e=>errs.push(e.stack));await z.clock.install({time:Date.now()-3600e3});await z.exposeFunction('__fs',io);await z.addInitScript(shim);await z.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await z.fill('.wel input','Léa');await z.click('text=Choisir le dossier partagé');await H(z,'Aussi ouvert par\\s+Marie');await H(marie,'Léa');
 down=true;await H(marie,'Présence inconnue');down=false;await H(marie,'Léa');
 A.deepEqual(errs,[]);console.log('ok  présence');await b.close();fs.rmSync(TMP,{recursive:true,force:true});})().catch(e=>{console.error(e);process.exit(1)});
