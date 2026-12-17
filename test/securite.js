// Sécurité : données piégées sans effet, politique de sécurité active, aucune connexion spontanée
require('./jour.js');const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),A=require('assert'),E=require('../src/engine.js'),S=require('../src/store.js');
// 1. fichiers abîmés ou falsifiés : jamais d'erreur ni de blocage
{let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n,junk=[null,0,-1,1e308,'x','',[],{},[null],{id:null},{name:{}},true,'9999-99-99','0001-01-01','2199-12-31',{tasks:'x'},{tasks:[null]},{start:5,end:{}},{start:'0001-01-01',end:'9998-01-01'},{preds:[null]},{parent:{}}],flat=[...S.flatten(E.sample())];
 for(let i=0;i<800;i++){const d={};for(const[k,v]of flat)d[k]=[1,v];for(let q=0;q<4;q++){let k=flat[rnd(flat.length)][0];if(!rnd(5))k=k.slice(0,2)+['__proto__','x','constructor',''][rnd(4)];let v=junk[rnd(junk.length)];const o=d[k]&&d[k][1];if(o&&typeof o==='object'&&rnd(2)){v=structuredClone(o);const ks=Object.keys(v);if(ks.length)v[ks[rnd(ks.length)]]=junk[rnd(junk.length)];}d[k]=[2,v];}
  const r=new S.Replica('a');r.merge(JSON.parse(JSON.stringify(d)),'b');r.mergeLog([null,{id:{},at:1},{id:'z',at:1,user:{},text:[]}]);const D=r.doc,c=E.calendar(D.settings);E.conflicts(c,D);E.agenda(c,D);for(const p of D.projects)E.critical(c,p,D);}
 A.equal({}.x,undefined);}
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:800},locale:'fr-FR'}),errs=[],net=[];p.on('pageerror',e=>errs.push(e.stack));p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))net.push(r.url());});const W=(t=150)=>p.waitForTimeout(t);
 const url=require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href;await p.goto(url);await p.click('text=Essayer avec un exemple');
 // 2. du code dans tous les textes : affiché tel quel, jamais exécuté
 const X='<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';await p.evaluate(X=>{const r=__planwil.rep;r.commit(d=>{d.resource.name=X;d.projects.forEach(q=>{q.name=X;q.tasks.forEach(t=>{t.name=X;t.notes=X})});d.resource.closures.forEach(c=>{c.label=X});});},X);
 for(const v of['.side .nav >> nth=1','.plist .nav >> nth=0','.side .nav >> nth=0']){await p.click(v);await W();}
 await p.click('text=Exporter');await W(400);A.ok(await p.locator('.prev svg').count());const[png]=await Promise.all([p.waitForEvent('download'),p.click('text=Image (PNG)')]);A.ok(fs.statSync(await png.path()).size>1000);await p.click('.side >> text=Journal');await W();await p.keyboard.press('Escape');
 A.equal(await p.evaluate(()=>window.__xss),undefined);A.equal(await p.locator('img[src=x]').count(),0);
 A.deepEqual(net,[]);
 // 3. politique de sécurité : script ajouté et envoi vers un autre site refusés
 const r=await p.evaluate(async()=>{const s=document.createElement('script');s.textContent='window.__inj=1';document.body.append(s);let sent='non';try{await fetch('https://example.com/?x=1');sent='oui'}catch(e){}const i=new Image();const ok=new Promise(r=>{i.onload=()=>r('oui');i.onerror=()=>r('non')});i.src='https://example.com/x.png';return[window.__inj,sent,await ok]});A.deepEqual(r,[undefined,'non','non']);
 // 4. tableau : une formule est neutralisée
 await p.evaluate(()=>{__planwil.rep.commit(d=>{const t=d.projects[0].tasks;t[0].name='=HYPERLINK("http://x")';t[1].name=' +1+1';t[2].name='\t@SUM(A1)';});});await p.click('text=Exporter');await p.selectOption('.expo select >> nth=0','all');const[c]=await Promise.all([p.waitForEvent('download'),p.click('text=Tableau (CSV)')]);const csv=fs.readFileSync(await c.path(),'utf8');A.match(csv,/"'=HYPERLINK/);A.ok(!/(^|;)"?\s*[=+@]/m.test(csv));
 // 5. image piégée refusée
 A.equal(E.normalize({format:'planwil',projects:[],resource:{logo:'data:image/svg+xml,<svg onload=alert(1)>',photo:'https://x/y.png'}}).resource.logo,'');
 A.deepEqual(errs,[]);console.log('ok  sécurité');await b.close();})().catch(e=>{console.error(e);process.exit(1)});
