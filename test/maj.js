// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Recherche de mise à jour (réponses de GitHub simulées)
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert'),{version}=require('../package.json');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:800},locale:'fr-FR'}),errs=[],calls=[];p.on('pageerror',e=>errs.push(e.stack));
 let api=null,raw=null;const reply=(r,x)=>x===null?r.abort():r.fulfill({status:x.status||200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(x.body||{})});
 await p.route(/^https:/,r=>{const u=r.request().url();calls.push(u);return reply(r,new URL(u).hostname==='api.github.com'?api:raw);});
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await p.click('text=Réglages');await p.click('[role=tab] >> text=À propos');await p.waitForSelector(`text=PlanWil ${version}`);A.equal(calls.length,1);A.equal(await p.locator('.updb').count(),0);calls.length=0;   // à l'ouverture, hors connexion : aucun message
 const check=async(a,r,txt)=>{api=a;raw=r;await p.click('text=Rechercher une mise à jour');await p.waitForSelector('text='+txt);};
 const [M,m,k]=version.split('.').map(Number),next=`${M}.${m}.${k+1}`,far=`${M}.${m+10}.0`;
 await check({body:{tag_name:'v'+version}},null,'PlanWil est à jour');A.equal(calls.length,1);
 await check({body:{tag_name:'v'+next}},null,`La version ${next} est disponible`);A.equal(await p.getAttribute('.upd a.btn','href'),'https://github.com/abarthau/PlanWil/releases/latest');if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/maj.png'});
 await check({body:{tag_name:'v0.9.9'}},null,'PlanWil est à jour');
 await check({status:404},{body:{version:far}},`La version ${far} est disponible`);A.match(await p.getAttribute('.upd a.btn','href'),/blob\/main\/PlanWil\.html$/);
 await check({status:404},{status:404},'Aucune version n’est publiée');await check(null,null,'GitHub est injoignable');await check({status:403},{status:429},'n’a pas répondu correctement');
 await check({body:{tag_name:'<img src=x>'}},{body:{version:version}},'PlanWil est à jour');
 // à l'ouverture : annonce, une seule recherche par jour, « Plus tard », et réglage pour l'éteindre
 const ouvre=async()=>{calls.length=0;await p.reload();await p.waitForSelector('.wel');await p.waitForTimeout(300);},barre=()=>p.locator('.updb').count();
 api={status:404};raw={body:{version:far}};await ouvre();A.equal(await barre(),0);A.ok(!calls.some(u=>u.includes('raw.')));      // version du dépôt pas encore publiée : on n'en parle pas
 api={body:{tag_name:'v'+next}};await ouvre();A.equal(await barre(),1);A.match(await p.locator('.updb').innerText(),new RegExp(`La version ${next} `));if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/maj-accueil.png'});await p.click('text=Essayer avec un exemple');A.equal(await barre(),1);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/maj-planning.png'});
 await p.click('text=Plus tard');A.equal(await barre(),0);await ouvre();A.equal(calls.length,0);A.equal(await barre(),1);
 await p.click('text=Essayer avec un exemple');await p.click('text=Réglages');await p.click('[role=tab] >> text=À propos');await p.click('text=Vérifier à l’ouverture');await p.waitForTimeout(200);A.equal(await barre(),0);await ouvre();A.equal(await barre(),0);A.equal(calls.length,0);
 A.deepEqual(errs,[]);console.log('ok  recherche de mise à jour');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
