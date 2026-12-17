// Recherche de mise à jour (réponses de GitHub simulées)
require('./jour.js');const {chromium}=require('playwright'),path=require('path'),A=require('assert'),{version}=require('../package.json');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:800},locale:'fr-FR'}),errs=[],calls=[];p.on('pageerror',e=>errs.push(e.stack));
 let api,raw;const reply=(r,x)=>x===null?r.abort():r.fulfill({status:x.status||200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(x.body||{})});
 await p.route(/^https:/,r=>{const u=r.request().url();calls.push(u);return reply(r,u.includes('api.github.com')?api:raw);});
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');await p.click('text=Réglages');await p.click('[role=tab] >> text=À propos');await p.waitForSelector(`text=PlanWil ${version}`);A.equal(calls.length,0);   // rien sans clic
 const check=async(a,r,txt)=>{api=a;raw=r;await p.click('text=Rechercher une mise à jour');await p.waitForSelector('text='+txt);};
 const [M,m,k]=version.split('.').map(Number),next=`${M}.${m}.${k+1}`,far=`${M}.${m+10}.0`;
 await check({body:{tag_name:'v'+version}},null,'PlanWil est à jour');A.equal(calls.length,1);
 await check({body:{tag_name:'v'+next}},null,`La version ${next} est disponible`);A.equal(await p.getAttribute('.upd a.btn','href'),'https://github.com/abarthau/PlanWil/releases/latest');if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/maj.png'});
 await check({body:{tag_name:'v0.9.9'}},null,'PlanWil est à jour');
 await check({status:404},{body:{version:far}},`La version ${far} est disponible`);A.match(await p.getAttribute('.upd a.btn','href'),/blob\/main\/PlanWil\.html$/);
 await check({status:404},{status:404},'Aucune version n’est publiée');await check(null,null,'GitHub est injoignable');await check({status:403},{status:429},'n’a pas répondu correctement');
 await check({body:{tag_name:'<img src=x>'}},{body:{version:version}},'PlanWil est à jour');
 A.deepEqual(errs,[]);console.log('ok  recherche de mise à jour');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
