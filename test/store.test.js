const test=require('node:test'),A=require('assert'),E=require('../src/engine.js'),S=require('../src/store.js');
const load=d=>x=>{x.resource=d.resource;x.projects=d.projects;};
const sync=(...rs)=>{for(let i=0;i<2;i++)for(const a of rs)for(const b of rs)if(a!==b)a.merge(JSON.parse(JSON.stringify(b.ownData())),b.client);};
const clean=d=>JSON.stringify(d);
test('aller-retour document',()=>{const d=E.sample(),r=new S.Replica('a');r.commit(load(structuredClone(d)));const strip=x=>JSON.parse(JSON.stringify(x,(k,v)=>k==='ord'?undefined:v));A.deepEqual(strip(r.doc),strip(d));});
test('modifications simultanées fusionnées',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b');a.commit(load(E.sample()));sync(a,b);A.equal(clean(a.doc),clean(b.doc));
  a.commit(d=>{d.projects[0].tasks[0].name='X';});b.commit(d=>{d.projects[0].tasks[0].done=40;d.projects[1].name='Y';});b.commit(d=>{d.projects[2].tasks.splice(2,1);});
  sync(a,b);A.equal(clean(a.doc),clean(b.doc));A.equal(a.doc.projects[0].tasks[0].name,'X');A.equal(a.doc.projects[0].tasks[0].done,40);A.equal(a.doc.projects[1].name,'Y');A.equal(a.doc.projects[2].tasks.length,4);
  A.equal(b.undo(),true);sync(a,b);A.equal(a.doc.projects[2].tasks.length,5);A.equal(a.doc.projects[2].tasks[3].preds.length,1);A.equal(a.doc.projects[0].tasks[0].name,'X');
  a.commit(d=>{d.projects[1].name='Z';});sync(a,b);b.undo();sync(a,b);A.equal(b.doc.projects[1].name,'Z');
});
test('annuler respecte le collègue',()=>{const a=new S.Replica('a'),b=new S.Replica('b');a.commit(load(E.sample()));sync(a,b);a.commit(d=>{d.projects[0].name='A1';});sync(a,b);b.commit(d=>{d.projects[0].name='B1';});sync(a,b);A.equal(a.undo(),'other');sync(a,b);A.equal(a.doc.projects[0].name,'B1');});
test('aléatoire : 3 postes convergent toujours',()=>{
  let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n;};
  const rs=['a','b','c'].map(c=>new S.Replica(c));rs[0].commit(load(E.sample()));sync(...rs);
  for(let i=0;i<600;i++){const r=rs[rnd(3)];
    r.commit(d=>{if(!d.projects.length){d.projects.push({id:E.uid(),name:'n',color:0,tasks:[]});return;}const p=d.projects[rnd(d.projects.length)],t=p.tasks[rnd(p.tasks.length||1)];
      switch(rnd(11)){case 0:p.tasks.splice(rnd(p.tasks.length+1),0,{id:E.uid(),name:'t'+i,start:'2026-12-'+(10+rnd(20)),dur:rnd(6),moyen:!!rnd(2),done:0,notes:'',preds:[]});break;
      case 1:if(t)t.start='2027-01-'+(10+rnd(20));break;case 2:if(t&&!rnd(3)){p.tasks.splice(p.tasks.indexOf(t),1);p.tasks.forEach(x=>x.preds=x.preds.filter(l=>l.id!==t.id));}break;
      case 3:{const P=rnd(2)?p:d.projects[rnd(d.projects.length)],q=P.tasks[rnd(P.tasks.length||1)];if(t&&q&&!E.wouldLoop(E.all(d),q.id,t.id)&&!t.preds.some(l=>l.id===q.id))t.preds.push({id:q.id,type:rnd(2)?'FS':'SS',lag:rnd(3)});break;}
      case 4:if(t)t.dur=rnd(9);break;case 5:if(t){p.tasks.splice(p.tasks.indexOf(t),1);p.tasks.splice(rnd(p.tasks.length+1),0,t);}break;case 6:if(!rnd(12))d.projects.splice(d.projects.indexOf(p),1);break;case 7:if(d.projects.length<5)d.projects.push({id:E.uid(),name:'n'+i,color:1,tasks:[]});break;
      case 8:if(rnd(2))d.settings.holidays=!rnd(2);else if(p){const q=d.projects[rnd(d.projects.length)];p.parent=rnd(3)?q.id:'';}break;case 9:case 10:{const q=p.tasks[rnd(p.tasks.length||1)];if(t&&q&&q!==t)t.parent=rnd(4)?q.id:'';}}});
    if(!rnd(6))r.undo();if(!rnd(10))r.redo();
    if(!rnd(5)){const o=rs[rnd(3)];if(o!==r)r.merge(JSON.parse(JSON.stringify(o.ownData())),o.client);}
    {const x=JSON.parse(clean(r.doc));E.tidyDoc(x);E.propagate(E.calendar(x.settings),E.all(x));A.ok(!E.hasLoop(E.all(x)));A.equal(JSON.stringify(x),clean(r.doc));for(const p of r.doc.projects){A.ok(!E.hasLoop(p));const at=[];for(const t of p.tasks){const n=E.level(p,t);A.ok(n<=5);at.length=n;if(n>1)A.equal(t.parent,at[n-1]);at[n]=t.id;}}}
    if(i%50===49){sync(...rs);A.equal(clean(rs[0].doc),clean(rs[1].doc));A.equal(clean(rs[0].doc),clean(rs[2].doc));}}
  const f=new S.Replica('z');rs.forEach(r=>f.merge(r.ownData(),r.client));A.equal(clean(f.doc),clean(rs[0].doc));A.ok(f.doc.projects.length);
});
test('ordre : déplacer un élément ne renumérote pas tout',()=>{const r=new S.Replica('a');r.commit(load(E.sample()));const ids=()=>r.doc.projects[0].tasks.map(t=>t.id),o=ids();
  for(const [f,t] of [[0,5],[5,0],[2,3],[3,1],[6,0]]){const b=ids();r.commit(d=>{const l=d.projects[0].tasks;const [x]=l.splice(f,1);delete x.ord;l.splice(t,0,x);});const w=b.slice();const[x]=w.splice(f,1);w.splice(t,0,x);A.deepEqual(ids(),w);A.ok(r.undoStack.at(-1).ch.length<=2);}});
test('base d’activités : présentes, supprimées, masquées, partagées',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b');a.commit(load(E.sample()));sync(a,b);const names=r=>E.suggest(E.library(r.doc),'ESSAIS e').map(e=>e.name).sort();
  A.deepEqual(names(b),['Essais d’endurance','Essais d’étanchéité','Essais de performance','Rapport d’essais'].sort());
  b.commit(d=>{d.projects.splice(0,1);});sync(a,b);const e=E.suggest(E.library(a.doc),'performance')[0];A.equal(e.n,0);A.equal(e.dur,8);A.equal(e.moyen,true);A.match(e.notes,/Courbes/);A.deepEqual(e.src,['Pompe A200']);
  b.undo();sync(a,b);A.equal(a.doc.library.length,0);A.equal(E.suggest(E.library(a.doc),'performance')[0].n,1);
  a.commit(d=>{d.library.push({name:'Essais de performance',dur:8,moyen:true,notes:'',src:'',hidden:true});});sync(a,b);A.equal(E.suggest(E.library(b.doc),'performance').length,0);
  A.deepEqual(E.normalize(JSON.parse(JSON.stringify(b.doc))),b.doc);A.equal(E.suggest(E.library(b.doc),'etanche')[0].name,'Essais d’étanchéité');
});
test('photos partagées et filtrées',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b'),im='data:image/jpeg;base64,AAAA';a.commit(load(E.sample()));a.commit(d=>{d.resource.photo=im;d.projects[0].photo=im;d.projects[1].photo='javascript:x';});sync(a,b);
  A.equal(b.doc.resource.photo,im);A.equal(b.doc.projects[0].photo,im);A.equal(b.doc.projects[1].photo,'');b.commit(d=>{d.projects[0].photo='';});sync(a,b);A.equal(a.doc.projects[0].photo,'');A.equal(a.doc.resource.photo,im);
});
test('simulation : copie isolée, report fusionné, annulation en une fois, journal',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b');a.user='Ana';b.user='Bob';a.commit(load(E.sample()));sync(a,b);const base=a.doc,sim=a.fork();sim.commit(d=>{d.projects[0].tasks[0].name='Simulé';d.projects[2].tasks.splice(3,1);});A.equal(a.doc.projects[0].tasks[0].name,'Cahier des charges');
  b.commit(d=>{d.projects[1].name='Bob était là';});sync(a,b);const ch=a.changesTo(base,sim.doc);A.ok(a.apply(ch,'Simulation appliquée'));sync(a,b);A.equal(clean(a.doc),clean(b.doc));A.equal(b.doc.projects[0].tasks[0].name,'Simulé');A.equal(b.doc.projects[1].name,'Bob était là');A.equal(b.doc.projects[2].tasks.length,4);
  A.match(a.log.at(-1).text,/^Simulation appliquée : /);A.equal(a.log.at(-1).user,'Ana');A.equal(a.undo(),true);A.equal(a.doc.projects[0].tasks[0].name,'Cahier des charges');A.equal(a.doc.projects[2].tasks.length,5);A.match(a.log.at(-1).text,/^Annulation : /);
});
test('saisie continue : une seule ligne de journal ; modèles partagés',()=>{const a=new S.Replica('a'),b=new S.Replica('b');a.commit(load(E.sample()));const n=a.log.length;for(const x of['Co','Con','Concept'])a.commit(d=>{d.projects[0].tasks[1].name=x;},'n1');A.equal(a.log.length,n+1);A.equal(a.log.at(-1).text,'« Conception » renommée « Concept »');
  const cal=E.calendar(a.doc.settings);a.commit(d=>{d.templates.push(E.toTemplate(cal,d.projects[1],'m1'));});sync(a,b);A.equal(b.doc.templates[0].tasks.length,5);b.commit(d=>{d.templates=[];});sync(a,b);A.equal(a.doc.templates.length,0);for(let i=0;i<400;i++)a.note({text:'x'});A.equal(a.log.length,300);});
test('liens entre projets : repoussent, se fusionnent, une boucle à deux se règle partout pareil',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b');a.commit(load(E.sample()));sync(a,b);const id=(p,i)=>a.doc.projects[p].tasks[i].id,A0=id(0,2),B0=id(2,0),C0=id(1,0);
  a.commit(d=>{d.projects[2].tasks[0].preds.push({id:A0,type:'FS',lag:0});});sync(a,b);A.ok(b.doc.projects[2].tasks[0].start>b.doc.projects[0].tasks[2].start);A.equal(b.doc.projects[2].tasks[0].preds.length,1);A.match(a.log.at(-1).text,/Lien ajouté : « Fabrication du prototype » \(Pompe A200\) → « Étude d’interface »/);
  const s=b.doc.projects[2].tasks[1].start;b.commit(d=>{d.projects[0].tasks[0].dur=30;});sync(a,b);A.ok(a.doc.projects[2].tasks[1].start>s);
  a.commit(d=>{d.projects[1].tasks[0].preds.push({id:B0,type:'FS',lag:0});});b.commit(d=>{d.projects[0].tasks[0].preds.push({id:C0,type:'FS',lag:0});});sync(a,b);A.equal(clean(a.doc),clean(b.doc));A.ok(!E.hasLoop(E.all(a.doc)));const n=a.doc.projects.flatMap(p=>p.tasks.flatMap(t=>t.preds)).length;A.equal(n,14);
  const was=JSON.stringify(a.doc.projects.map(p=>p.tasks.map(t=>t.preds)));a.commit(d=>{d.projects.splice(0,1);});sync(a,b);A.ok(b.doc.projects.every(p=>p.tasks.every(t=>t.preds.every(l=>b.doc.projects.some(q=>q.tasks.some(x=>x.id===l.id))))));A.equal(a.undo(),true);A.equal(JSON.stringify(a.doc.projects.map(p=>p.tasks.map(t=>t.preds))),was);
});
test('éléments communs : arrêts copiés, mis à jour et retirés sans doublon, logo, semaine, modèles, activités',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b'),im='data:image/png;base64,AAAA',go=p=>{let w=[];b.commit(d=>{w=S.copyShared(a,d,p);return w.length>0;});return w;};a.commit(load(E.sample()));b.commit(load(E.sample()));
  a.commit(d=>{d.resource.logo=im;d.resource.brand=false;d.settings.workdays=[0,1,2,3];d.resource.closures=[{id:'f1',label:'Fermeture été',start:'2027-08-02',end:'2027-08-20'},{id:'f2',label:'Noël',start:'2027-12-24',end:'2027-12-31'},{id:'f3',label:'Étalonnage A',start:'2027-03-01',end:'2027-03-02'}];d.templates.push(E.toTemplate(E.calendar(d.settings),d.projects[0],'m1'));d.library.push({name:'Nettoyage',dur:2,moyen:true,notes:'',src:'',hidden:false});});
  b.commit(d=>{d.resource.closures=[{id:'z',label:'noel',start:'2027-12-24',end:'2027-12-31'},{id:'y',label:'Propre à B',start:'2027-05-03',end:'2027-05-04'}];});const n0=b.doc.projects.length;
  A.deepEqual(go({closures:['f1','f2']}),['1 arrêt ajouté']);A.deepEqual(b.doc.resource.closures.map(c=>c.id),['y','f1','z']);A.equal(b.doc.resource.logo,'');A.deepEqual(go({closures:['f1','f2']}),[]);
  a.commit(d=>{d.resource.closures[1].end='2027-08-27';});A.deepEqual(go({closures:['f1']}),['1 arrêt modifié']);A.equal(b.doc.resource.closures.find(c=>c.id==='f1').end,'2027-08-27');
  A.deepEqual(go({logo:true,week:true,templates:true,library:true}),['logo','semaine de travail','1 modèle','1 activité enregistrée']);A.equal(b.doc.resource.logo,im);A.equal(b.doc.resource.brand,false);A.deepEqual(b.doc.settings.workdays,[0,1,2,3]);A.equal(b.doc.templates.length,1);A.deepEqual(go({logo:true,week:true,templates:true,library:true}),[]);
  a.commit(d=>{d.resource.closures=d.resource.closures.filter(c=>c.id!=='f1');});A.deepEqual(S.goneFrom(a,b.doc).map(c=>c.id),['f1']);A.deepEqual(go({closures:[]}),[]);A.deepEqual(go({gone:true}),['1 arrêt supprimé']);A.deepEqual(b.doc.resource.closures.map(c=>c.id),['y','z']);A.equal(b.doc.projects.length,n0);A.equal(b.undo(),true);A.equal(b.doc.resource.closures.length,3);
});
test('jalons : type déduit ou choisi, partagé, gardé par les modèles, valeurs inconnues écartées',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b');a.commit(load(E.sample()));sync(a,b);const v=r=>r.doc.projects[0].tasks.at(-1);A.equal(v(b).mil,undefined);A.equal(E.milKind(v(b)),'out');A.equal(E.milKind({preds:[]}),'in');
  b.commit(d=>{d.projects[0].tasks.at(-1).mil='in';});sync(a,b);A.equal(E.milKind(v(a)),'in');A.match(b.log.at(-1).text,/jalon d’entrée/);a.commit(d=>{d.projects[0].tasks.at(-1).done=100;});A.match(a.log.at(-1).text,/Jalon « Validation » atteint/);a.undo();b.undo();sync(a,b);A.equal(E.milKind(v(a)),'out');
  a.commit(d=>{d.projects[0].tasks.at(-1).mil='in';});const c=E.calendar(a.doc.settings),m=E.toTemplate(c,a.doc.projects[0],'m');A.equal(E.fromTemplate(c,m,'x',E.today(),0).tasks.at(-1).mil,'in');const x=structuredClone(a.doc);x.projects[0].tasks.at(-1).mil={};A.equal(E.normalize(x).projects[0].tasks.at(-1).mil,undefined);
});
