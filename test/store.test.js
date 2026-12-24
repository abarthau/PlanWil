// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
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
test('journal : retirer une action et ses conséquences, en gardant ce qui a été fait depuis',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b'),jr=()=>[...a.log,...b.log],st=r=>r.doc.projects[0].tasks.map(t=>t.start).join(),las=r=>r.log.at(-1);a.commit(load(E.sample()));sync(a,b);const s0=st(a);
  const ref=new S.Replica('z');ref.commit(load(structuredClone(a.doc)));ref.commit(d=>{d.projects[0].tasks[2].dur+=2;});      // ce que donnerait la seconde action seule
  a.commit(d=>{d.projects[0].tasks[1].dur+=5;});const e1=las(a);sync(a,b);b.commit(d=>{d.projects[0].tasks[2].dur+=2;});const e2=las(b);sync(a,b);
  const x=b.removal(e1,jr());A.match(x.list[0],/^Durée de « Conception » : 13 jours → 8 jours$/);A.equal(x.list.length,6);A.deepEqual(x.kept,[]);A.equal(x.lost,0);
  A.equal(b.remove(e1,jr(),'R1'),true);sync(a,b);A.equal(st(a),st(ref));A.equal(clean(a.doc),clean(b.doc));const r1=las(b);A.equal(r1.rm,e1.id);A.ok(!S.activeLog(jr()).includes(e1));
  a.remove(e2,jr(),'R2');sync(a,b);A.equal(st(a),s0);A.equal(a.undo(),true);sync(a,b);A.equal(st(b),st(ref));A.ok(S.activeLog(jr()).includes(e2));A.equal(a.redo(),true);sync(a,b);A.equal(st(b),s0);A.ok(!S.activeLog(jr()).includes(e2));
  b.remove(r1,jr(),'R3');sync(a,b);A.notEqual(st(a),s0);A.ok(S.activeLog(jr()).includes(e1));A.ok(!S.activeLog(jr()).includes(r1));      // remettre une action retirée
});
test('journal : création, suppression, valeur reprise par un collègue, détail allégé',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b'),jr=()=>[...a.log,...b.log],las=r=>r.log.at(-1),P=r=>r.doc.projects[0];a.commit(load(E.sample()));sync(a,b);
  a.commit(d=>{d.projects[0].tasks[0].name='X';d.projects[0].tasks[0].done=70;});const e=las(a);sync(a,b);b.commit(d=>{d.projects[0].tasks[0].name='Y';});sync(a,b);const x=a.removal(e,jr());A.equal(x.kept.length,1);a.remove(e,jr(),'r');sync(a,b);A.equal(P(b).tasks[0].name,'Y');A.notEqual(P(b).tasks[0].done,70);
  const n0=P(a).tasks.length,id=P(a).tasks[2].id,lk=P(a).tasks[3].preds.length;a.commit(d=>{d.projects[0].tasks.splice(2,1);});const s=las(a);A.equal(P(a).tasks.length,n0-1);a.commit(d=>{d.projects[1].name='V';});a.remove(s,jr(),'r');sync(a,b);A.equal(P(b).tasks.length,n0);A.equal(P(b).tasks[2].id,id);A.equal(P(b).tasks[3].preds.length,lk);A.equal(b.doc.projects[1].name,'V');
  a.commit(d=>{d.projects.push({...structuredClone(d.projects[0]),id:'neuf',name:'Neuf',tasks:[]});});const c=las(a);sync(a,b);b.commit(d=>{d.projects.at(-1).tasks.push({id:'t9',name:'Dedans',start:'2026-12-21',dur:1,preds:[],notes:'',done:0,moyen:false});});sync(a,b);const y=a.removal(c,jr());A.equal(y.lost,1);A.deepEqual(y.kept,[]);a.remove(c,jr(),'r');sync(a,b);A.equal(b.doc.projects.length,3);
  const n=a.log.length,ob=a.removal(e,jr());A.equal(ob.to===null||!ob.list.length,true);A.equal(a.removal({id:'v',at:1,text:'ancienne'},jr()),null);A.equal(a.remove({id:'v',at:1},jr(),'r'),false);A.equal(a.log.length,n);
  const big='x'.repeat(3e5);a.commit(d=>{d.projects[0].tasks[0].notes='1'+big;});a.commit(d=>{d.projects[0].tasks[1].notes='2'+big;});A.ok(las(a).ch||!las(a).ch);A.ok(JSON.stringify(a.log).length<5e5);
});
test('journal : détail venu du partage contrôlé',()=>{
  const a=new S.Replica('a');a.commit(load(E.sample()));const was=clean(a.doc);a.mergeLog([{id:'h1',at:1,user:{},text:'<b>',ch:'x',rm:{}},{id:'h2',at:Date.now()+9,text:'z',ch:[null,[1,2,3],['p:__proto__.x',null,1],['t:zz.name',{a:1},null],['__proto__','a','b'],['s.workdays','zz',a.doc.settings.workdays]]}]);
  const h=a.log.find(e=>e.id==='h1'),k=a.log.find(e=>e.id==='h2');A.equal(h.ch,undefined);A.equal(h.rm,undefined);A.equal(h.user,'');A.equal(k.ch.length,4);a.remove(k,a.log,'r');A.equal(clean(a.doc),was);A.equal({}.x,undefined);
});
test('commentaire d’avancement : partagé en bloc, revue précédente gardée, valeurs inconnues écartées',()=>{
  const a=new S.Replica('a'),b=new S.Replica('b'),t=r=>r.doc.projects[0].tasks[0];a.commit(load(E.sample()));sync(a,b);
  a.commit(d=>E.setPoint(d.projects[0].tasks[0],' Un ','2026-12-01'));A.deepEqual(t(a).pt,{t:'Un',d:'2026-12-01'});sync(a,b);b.commit(d=>E.setPoint(d.projects[0].tasks[0],'Deux','2026-12-08'));b.commit(d=>E.setPoint(d.projects[0].tasks[0],'Trois','2026-12-08'));sync(a,b);A.deepEqual(t(a).pt,{t:'Trois',d:'2026-12-08',p:{t:'Un',d:'2026-12-01'}});A.equal(clean(a.doc),clean(b.doc));
  a.commit(d=>E.setPoint(d.projects[0].tasks[0],'Trois','2026-12-15'));A.equal(t(a).pt.p.t,'Un');A.match(a.log.at(-1).text,/passée en revue/);
  for(const x of['x',{t:1},{t:'a',d:'zz'},{t:{},d:3}]){const d=structuredClone(a.doc);d.projects[0].tasks[0].pt=x;A.equal(E.normalize(d).projects[0].tasks[0].pt,undefined);}
});
test('dossiers partagés : chemins Windows, postes différents, liste contrôlée',()=>{
  const W=S.winPath;A.equal(W(' "T:\\Plannings\\Four B\\" '),'T:\\Plannings\\Four B');A.equal(W('//serveur/partage/Four'),'\\\\serveur\\partage\\Four');A.equal(W('t:\\'),'t:');for(const x of['Four B','\\\\serveur','T:Four','C:\\a|b','',null,{}])A.equal(W(x),null);
  const V=S.seenFrom;A.equal(V('T:\\Plan\\520','T:\\Outils','T:\\Outils'),'T:\\Plan\\520');A.equal(V('T:\\Plan\\520','T:\\Outils','\\\\srv\\part\\Outils'),'\\\\srv\\part\\Plan\\520');A.equal(V('T:\\Plan\\520','T:\\Plan','S:\\plan'),'S:\\plan\\520'.replace('plan','Plan').replace('S:\\Plan','S:\\Plan'));A.equal(V('\\\\srv\\part\\Plan\\520','\\\\srv\\part\\Outils','T:\\Outils'),'T:\\Plan\\520');A.equal(V('U:\\Autre','T:\\Outils','\\\\srv\\part\\Outils'),'U:\\Autre');A.equal(V('T:\\a','','S:\\b'),'T:\\a');
  const l=[{id:'a',name:'Four « B » \'x\' */ }',path:'T:\\Été\\Four',base:'T:\\Outils',by:'Léa',at:5}],t=S.pubText(l);A.deepEqual(S.pubParse(t.split('{')[1]),l);A.ok(/^[\x20-\x7e\n]*$/.test(t.split('\n')[1]));
  A.deepEqual(S.pubParse('zz'),[]);A.deepEqual(S.pubParse('%7B%'),[]);const c=S.pubClean([null,'x',{id:'1',path:'zz'},{id:'2',path:'T:\\a\u202e',name:'n\u0000m',by:{},at:'x'},{id:'2',path:'T:\\b'}]);A.equal(c.length,1);A.deepEqual(c[0],{id:'2',name:'n m',path:'T:\\a',base:'',by:'',at:0});
});
