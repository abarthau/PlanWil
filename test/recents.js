// Plannings récents et nom mémorisé : vrais dossiers du navigateur (stockage privé), page servie en local.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),A=require('assert');
(async()=>{const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(fs.readFileSync(path.join(__dirname,'..','Planwil.html')));});await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+srv.address().port+'/',b=await chromium.launch(),c=await b.newContext({viewport:{width:1366,height:768},locale:'fr-FR'}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.stack));
 await p.addInitScript(()=>{window.__go=false;FileSystemHandle.prototype.queryPermission=async()=>window.__go?'granted':'prompt';FileSystemHandle.prototype.requestPermission=async()=>{window.__go=true;return'granted'};
  window.showDirectoryPicker=async()=>{window.__go=true;const r=await navigator.storage.getDirectory(),d=await r.getDirectoryHandle(window.__pick[0],{create:true});return d.getDirectoryHandle(window.__pick[1],{create:true})};});
 const pick=(a,n)=>p.evaluate(x=>{window.__pick=x},[a,n]),saved=()=>p.waitForFunction(()=>__planwil.ui.status==='saved');
 await p.goto(url);A.equal(await p.locator('.recl').count(),0);await p.fill('.wel input','Marie');await pick('A','data');await p.click('text=Choisir le dossier partagé');
 await p.fill('.empty input','Banc A');await p.press('.empty input','Enter');await p.click('text=Créer un projet');await p.waitForTimeout(100);await p.keyboard.type('Alpha');await p.keyboard.press('Enter');await saved();
 // second dossier, de même nom
 await pick('B','data');await p.click('.sync');await p.click('text=Ouvrir un autre dossier');await p.waitForSelector('.empty');await p.fill('.empty input','Four B');await p.press('.empty input','Enter');await p.click('text=Créer un projet');await p.waitForTimeout(100);await p.keyboard.type('Beta');await p.keyboard.press('Enter');await saved();await p.waitForTimeout(300);
 // menu : le planning A est proposé, pas celui déjà ouvert
 await p.click('.sync');A.deepEqual(await p.locator('.menu .rec').allInnerTexts().then(t=>t.map(x=>x.split('\n')[0])),['Banc A']);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/menu.png'});await p.keyboard.press('Escape');
 // réouverture
 await p.reload();await p.waitForSelector('.recl');A.equal(await p.inputValue('.wel input'),'Marie');A.deepEqual(await p.locator('.recl b').allInnerTexts(),['Four B','Banc A']);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/accueil.png'});
 await p.fill('.wel input','Paul');await p.click('.recl .open >> nth=1');await p.waitForSelector('.app');A.equal(await p.evaluate(()=>__planwil.rep.doc.projects[0].name),'Alpha');
 await p.click('.sync');await p.click('.menu .rec');await p.waitForFunction(()=>__planwil.rep.doc.projects[0].name==='Beta');
 await p.reload();await p.waitForSelector('.recl');A.equal(await p.inputValue('.wel input'),'Paul');A.deepEqual(await p.locator('#users option').evaluateAll(o=>o.map(x=>x.value)),['Paul','Marie']);
 // retirer de la liste, puis rouvrir : rien n'est perdu
 await p.click('[aria-label="Retirer Banc A de la liste"]');await p.waitForFunction(()=>document.querySelectorAll('.recl li').length===1);await p.waitForTimeout(200);await p.reload();await p.waitForSelector('.recl');A.equal(await p.locator('.recl li').count(),1);
 await pick('A','data');await p.click('text=Choisir un autre dossier');await p.waitForSelector('.app');A.equal(await p.evaluate(()=>__planwil.rep.doc.projects[0].name),'Alpha');
 const n=await p.evaluate(async()=>{let n=0;for await(const[k]of __planwil.share.sub.entries())if(/^poste/.test(k))n++;return n});A.equal(n,1);
 A.deepEqual(errs,[]);console.log('ok  plannings récents et nom mémorisé');await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1)});
