// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Photos du moyen et des projets
require('./jour.js');const {chromium}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),A=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:768},locale:'fr-FR'}),errs=[];p.on('pageerror',e=>errs.push(e.stack));const T=fs.mkdtempSync(path.join(os.tmpdir(),'planwil-'));
 await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','PlanWil.html')).href);await p.click('text=Essayer avec un exemple');
 const mk=async(n,w,h,c)=>{const u=await p.evaluate(([w,h,c])=>{const k=document.createElement('canvas');k.width=w;k.height=h;const g=k.getContext('2d');g.fillStyle=c;g.fillRect(0,0,w,h);g.fillStyle='#fff';g.beginPath();g.arc(w/2,h/2,Math.min(w,h)/3,0,7);g.fill();return k.toDataURL()},[w,h,c]);const f=path.join(T,n);fs.writeFileSync(f,Buffer.from(u.split(',')[1],'base64'));return f;};
 const big=await mk('a.png',3000,1500,'#c33'),tall=await mk('b.png',200,700,'#36c'),shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+n+'.png'});},doc=()=>p.evaluate(()=>JSON.parse(JSON.stringify(__planwil.rep.doc)));
 const choose=async(click,f)=>{const[c]=await Promise.all([p.waitForEvent('filechooser'),click()]);await c.setFiles(f);};
 await choose(()=>p.click('[aria-label="Photo du moyen"]'),big);await p.waitForSelector('.crop');const q=await p.locator('.cropb').boundingBox();await p.mouse.move(q.x+120,q.y+120);await p.mouse.down();await p.mouse.move(q.x+40,q.y+120,{steps:4});await p.mouse.up();await shot('cadrage');await p.click('text=Enregistrer la photo');
 let d=await doc();A.match(d.resource.photo,/^data:image\/jpeg/);A.ok(d.resource.photo.length<40000);A.equal(await p.locator('.crop').count(),0);
 const size=await p.evaluate(async()=>{const i=new Image();i.src=__planwil.rep.doc.resource.photo;await i.decode();return[i.width,i.height]});A.deepEqual(size,[160,160]);
 for(const[n,f]of[[0,tall],[1,big]]){await p.click('.plist .nav >> nth='+n);await p.click('[aria-label="Photo et couleur du projet"]');await choose(()=>p.click('text=Ajouter une photo…'),f);await p.click('text=Enregistrer la photo');}
 d=await doc();A.ok(d.projects[0].photo&&d.projects[1].photo&&!d.projects[2].photo);await p.click('.side .nav >> nth=0');await p.waitForTimeout(100);await shot('photos-moyen');await p.click('text=Tous les projets');await p.waitForTimeout(100);await shot('photos-tous');
 // export : les images doivent être dans le PNG
 await p.click('text=Exporter');const[x]=await Promise.all([p.waitForEvent('download'),p.click('text=Image (PNG)')]);const f=path.join(process.env.SHOT||T,'export.png');await x.saveAs(f);
 const red=await p.evaluate(async u=>{const i=new Image();i.src=u;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const a=g.getImageData(0,0,500,i.height).data;let n=0;for(let k=0;k<a.length;k+=4)if(a[k]>190&&a[k+1]<70&&a[k+2]<70)n++;return n},'data:image/png;base64,'+fs.readFileSync(f).toString('base64'));A.ok(red>200,'photo absente de l’export');
 // retirer, annuler, fichier illisible
 await p.click('.plist .nav >> nth=0');await p.click('[aria-label="Photo et couleur du projet"]');await p.click('text=Retirer la photo');A.equal((await doc()).projects[0].photo,'');await p.click('[aria-label="Annuler"]');A.ok((await doc()).projects[0].photo);
 const bad=path.join(T,'x.png');fs.writeFileSync(bad,'pas une image');await p.click('[aria-label="Photo et couleur du projet"]');await choose(()=>p.click('text=Changer la photo…'),bad);await p.waitForSelector('text=ne peut pas être lue');
 A.deepEqual(errs,[]);console.log('ok  photos');await b.close();fs.rmSync(T,{recursive:true,force:true});})().catch(e=>{console.error(e);process.exit(1)});
