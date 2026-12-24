// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Configurations du moyen : passages, tâches de changement, conflits, aide à la planification
const test=require('node:test'),A=require('assert'),E=require('../src/engine.js');
const cal=E.calendar({workdays:[0,1,2,3,4],holidays:true}),d=E.fromISO;
const T=(id,start,dur,conf,o={})=>({id,name:id,start,dur,moyen:true,done:0,notes:'',parent:'',preds:[],...(conf?{conf}:{}),...o});
const doc=(ps,chg=[{a:'R',b:'F',d:1},{a:'F',b:'R',d:2}])=>E.normalize({format:'planwil',version:1,resource:{name:'Salle',closures:[],confs:[{id:'R',name:'Réunion'},{id:'F',name:'Formation'}],chg},projects:ps.map(([id,tasks])=>({id,name:id,tasks}))});
const all=D=>D.projects.flatMap(p=>p.tasks),at=(D,id)=>all(D).find(t=>t.id===id).start;
test('lecture : configurations, temps et tâches de changement abîmés',()=>{
  const D=E.normalize({format:'planwil',version:1,resource:{confs:[{id:'R',name:' Réunion '},{id:'R',name:'double'},{name:'sans id'},'x',{id:'F',name:'F'}],chg:[{a:'R',b:'Z',d:3},{a:'R',b:'R',d:1},{a:'R',b:'F',d:-4}]},projects:[{id:'p',name:'p',tasks:[T('a','2027-01-04',1,'R'),T('b','2027-01-04',1,'Z'),T('c','2027-01-04',1,'F',{cfrom:'R'}),T('e','2027-01-04',1,'F',{cfrom:'F'}),T('f','2027-01-04',1,null,{cfrom:'R'})]}]});
  A.deepEqual(D.resource.confs.map(c=>c.name),['Réunion','F']);A.deepEqual(D.resource.chg,[{a:'R',b:'F',d:0}]);const t=D.projects[0].tasks;A.equal(t[0].conf,'R');A.equal(t[1].conf,undefined);A.equal(t[2].cfrom,'R');A.equal(t[3].cfrom,undefined);A.equal(t[4].cfrom,undefined);
});
test('passage sans tâche de changement : conflit ; avec : rien',()=>{
  const D=doc([['A',[T('a','2027-01-04',1,'R'),T('b','2027-01-06',1,'F')]]]);let k=E.conflicts(cal,D);A.equal(k.length,1);A.equal(k[0].chg.kind,'missing');A.equal(k[0].a.t.id,'b');A.equal(k[0].chg.need,1);
  D.projects[0].tasks.push(E.chgTask(D,'R','F',d('2027-01-05')));A.equal(E.conflicts(cal,D).length,0);A.deepEqual(E.confChanges(cal,D).map(c=>c.kind),['task']);
  // une tâche de changement qui part de la mauvaise configuration
  const W=doc([['A',[T('a','2027-01-04',1,'F'),T('c','2027-01-05',1,'F',{cfrom:'R'}),T('b','2027-01-06',1,'R')]]]);A.deepEqual(E.conflicts(cal,W).map(c=>c.chg.kind),['missing']);
  const W2=doc([['A',[T('a','2027-01-04',1,'F'),T('c','2027-01-05',2,'R',{cfrom:'F'}),T('x','2027-01-07',1,'F'),T('y','2027-01-08',1,'R',{cfrom:'R'})]]]);A.ok(E.conflicts(cal,W2).some(c=>c.chg&&c.chg.kind==='missing'));
  // temps nul : pas de tâche nécessaire
  A.equal(E.conflicts(cal,doc([['A',[T('a','2027-01-04',1,'R'),T('b','2027-01-05',1,'F')]]],[{a:'R',b:'F',d:0}])).length,0);
  // même projet, deux configurations le même jour
  A.deepEqual(E.conflicts(cal,doc([['A',[T('a','2027-01-04',2,'R'),T('b','2027-01-05',1,'F')]]])).map(c=>c.chg.kind),['overlap']);
  // deux projets le même jour : un seul conflit, celui du moyen
  const D3=doc([['A',[T('a','2027-01-04',2,'R')]],['B',[T('b','2027-01-05',1,'F')]]]);A.equal(E.conflicts(cal,D3).length,1);A.ok(!E.conflicts(cal,D3)[0].chg);
});
test('aide à la planification : crée les tâches de changement, et regroupe si demandé',()=>{
  const mk=()=>doc([['F',[T('f1','2027-01-04',1,'F'),T('f2','2027-01-06',1,'F'),T('f3','2027-01-08',1,'F')]],['R',[T('r1','2027-01-05',1,'R'),T('r2','2027-01-07',1,'R'),T('r3','2027-01-11',1,'R')]]],[{a:'R',b:'F',d:1},{a:'F',b:'R',d:1}]);
  const A0=mk(),m=E.resolve(cal,A0,{from:d('2027-01-01')});A.equal(E.conflicts(cal,A0).length,0);const n0=E.confChanges(cal,A0).length;A.ok(n0>=3,'sans regroupement : '+n0);A.equal(m.added,all(A0).filter(t=>t.cfrom).length);
  for(const c of all(A0).filter(t=>t.cfrom)){const nx=all(A0).find(t=>t.preds.some(l=>l.id===c.id));A.ok(nx&&nx.conf===c.conf);A.equal(E.toISO(cal.next(E.E(cal,c)+1)),nx.start);}
  const B=mk();E.resolve(cal,B,{from:d('2027-01-01'),group:10});A.equal(E.conflicts(cal,B).length,0);A.equal(E.confChanges(cal,B).length,1);A.equal(all(B).filter(t=>t.cfrom).length,1);A.equal(at(B,'f3'),'2027-01-08');
  const ch=all(B).find(t=>t.cfrom);A.equal(ch.name,'Passage Formation → Réunion');A.equal(ch.dur,1);A.equal(ch.start,'2027-01-11');A.equal(at(B,'r1'),'2027-01-12');
  // relancer : les tâches de changement non commencées sont recalculées, pas empilées
  E.resolve(cal,B,{from:d('2027-01-01'),group:10});A.equal(all(B).filter(t=>t.cfrom).length,1);A.equal(E.conflicts(cal,B).length,0);
  // une tâche de changement commencée est gardée
  const C=doc([['A',[T('a','2027-01-04',1,'R',{done:100}),T('c','2027-01-05',1,'F',{cfrom:'R',done:50}),T('b','2027-01-06',1,'F')]]]);E.resolve(cal,C,{from:d('2027-01-06')});A.equal(all(C).filter(t=>t.cfrom).length,1);A.equal(E.conflicts(cal,C).length,0);
});
test('premier créneau libre : pas deux configurations le même jour',()=>{
  const D=doc([['A',[T('a','2027-01-04',2,'R')]],['B',[T('b','2027-01-04',1,'F')]]]);A.equal(E.toISO(E.nextFree(cal,D,D.projects[1],D.projects[1].tasks[0],d('2027-01-04'))),'2027-01-06');
});
test('configuration donnée à tout un projet',()=>{
  const S=require('../src/store.js');
  const raw={format:'planwil',version:1,resource:{name:'Salle',closures:[],confs:[{id:'R',name:'Réunion'},{id:'F',name:'Formation'}],chg:[]},projects:[
    {id:'A',name:'A',conf:'F',tasks:[T('a','2027-01-04',1,'R'),T('b','2027-01-05',1,''),T('n','2027-01-06',1,'',{moyen:false}),T('c','2027-01-07',1,'F',{cfrom:'R'}),T('m','2027-01-08',0,'',{moyen:false}),T('m1','2027-01-08',1,'',{parent:'m'})]},
    {id:'S',name:'S',parent:'A',tasks:[T('s','2027-01-11',1,'R')]},
    {id:'Z',name:'Z',conf:'X',tasks:[T('z','2027-01-12',1,'R')]}]};
  const D=E.normalize(raw),g=id=>all(D).find(t=>t.id===id);
  A.equal(D.projects.find(p=>p.id==='A').conf,'F');A.equal(D.projects.find(p=>p.id==='Z').conf,undefined);
  A.equal(g('a').conf,'F');A.equal(g('b').conf,'F');A.equal(g('n').conf,undefined);A.equal(g('c').cfrom,'R');A.equal(g('m').conf,undefined);A.equal(g('m1').conf,'F');
  A.equal(g('s').conf,'F','un sous-projet suit son projet');A.equal(g('z').conf,'R');
  // à travers le partage : une nouvelle activité prend la configuration du projet, et cela se lit dans le journal
  const r=new S.Replica('poste');r.commit(q=>{for(const k of Object.keys(q))delete q[k];Object.assign(q,structuredClone(D));});
  r.commit(x=>{x.projects[0].tasks.push(T('new','2027-01-13',1,''));});A.equal(r.doc.projects[0].tasks.find(t=>t.id==='new').conf,'F');
  const r2=new S.Replica('autre');r2.merge(JSON.parse(JSON.stringify(r.ownData())),'poste');A.equal(E.all(r2.doc).tasks.find(t=>t.id==='new').conf,'F');
  r.commit(x=>{x.projects[0].conf='R';});A.ok(E.all(r.doc).tasks.filter(t=>t.moyen&&!t.cfrom).every(t=>t.conf==='R'||t.id==='z'));
  const tx=r.log.at(-1).text;A.ok(/Configuration du projet « A » : Réunion/.test(tx),tx);A.ok(!/Configuration de « a »/.test(tx));
  r.commit(x=>{delete x.projects[0].conf;});A.equal(E.all(r.doc).tasks.find(t=>t.id==='a').conf,'R','les activités gardent leur configuration');
});
test('passage réglé par une tâche de changement : il ne reste que le passage suivant, dans le bon sens',()=>{
  // P : R puis Q : F, F, puis R ; une tâche de changement R → F est ajoutée entre les deux projets
  const raw=doc([['P',[T('r1','2027-01-04',3,'R')]],['Q',[T('x','2027-01-07',1,'F',{cfrom:'R'}),T('f1','2027-01-08',3,'F',{preds:[{id:'x',type:'FS',lag:0}]}),T('f2','2027-01-13',2,'F',{preds:[{id:'f1',type:'FS',lag:0}]}),T('r2','2027-01-15',2,'R',{preds:[{id:'f2',type:'FS',lag:0}]})]]]);
  const D=raw,l=E.confChanges(cal,D);
  A.deepEqual(l.map(c=>[c.a.t.id,c.b.t.id,c.from,c.to,c.kind]),[['r1','x','R','F','task'],['f2','r2','F','R','missing']]);
  const k=E.conflicts(cal,D).filter(c=>c.chg);A.equal(k.length,1);A.equal(k[0].chg.a.t.id,'f2','l’activité d’avant');A.equal(k[0].chg.b.t.id,'r2','l’activité d’après');
});
