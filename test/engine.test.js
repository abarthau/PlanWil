const test=require('node:test'),A=require('assert'),E=require('../src/engine.js');
const d=E.fromISO, cal=E.calendar({workdays:[0,1,2,3,4],holidays:true});
const T=(id,start,dur,o={})=>({id,name:id,start,dur,moyen:false,done:0,notes:'',preds:[],...o});
const L=(id,lag=0,type='FS')=>({id,lag,type});
test('calendrier',()=>{
  A.equal(E.dow(d('2026-12-16')),2); A.equal(E.isoWeek(d('2026-12-16')),51); A.equal(E.isoWeek(d('2027-01-01')),53); A.equal(E.isoWeek(d('2024-12-30')),1);
  A.equal(E.toISO(cal.end(d('2026-12-24'),2)),'2026-12-28');           // saute Noël + week-end
  A.ok(E.frHolidays(2027).has(d('2027-03-29'))); A.ok(E.frHolidays(2026).has(d('2026-05-14'))); A.ok(E.frHolidays(2026).has(d('2026-05-25')));
  A.equal(E.toISO(cal.add(d('2026-12-28'),-1)),'2026-12-24'); A.equal(cal.count(d('2026-12-21'),d('2026-12-27')),4);
});
test('liens FS/SS, délais, jalons',()=>{
  const p={tasks:[T('a','2026-12-14',5),T('b','2026-12-14',2,{preds:[L('a')]}),T('m','2026-12-14',0,{preds:[L('b')]}),T('c','2026-12-14',1,{preds:[L('m')]}),T('s','2026-12-14',3,{preds:[L('a',2,'SS')]}),T('n','2026-12-14',1,{preds:[L('a',-1)]})]};
  E.propagate(cal,p); const g=i=>p.tasks.find(t=>t.id===i).start;
  A.equal(g('b'),'2026-12-21');A.equal(g('m'),'2026-12-22');A.equal(g('c'),'2026-12-23');A.equal(g('s'),'2026-12-16');A.equal(g('n'),'2026-12-18');
  p.tasks[1].start='2027-01-04'; E.propagate(cal,p); A.equal(g('b'),'2027-01-04'); E.propagate(cal,p,true); A.equal(g('b'),'2026-12-21');
  A.ok(E.wouldLoop(p,'c','a')); A.ok(!E.wouldLoop(p,'a','c')); A.deepEqual([...E.successors(p,'b')].sort(),['c','m']);
});
test('conflits et créneau libre',()=>{
  const doc=E.emptyDoc(); const P=(id,...t)=>{const p={id,name:id,color:0,tasks:t};doc.projects.push(p);return p};
  const p1=P('p1',T('a','2026-12-14',5,{moyen:true}),T('a2','2026-12-15',1,{moyen:true}));
  const p2=P('p2',T('b','2026-12-17',4,{moyen:true}),T('j','2026-12-17',0,{moyen:true}));
  doc.resource.closures.push({id:'k',label:'',start:'2026-12-22',end:'2026-12-23'},{id:'we',label:'',start:'2026-12-19',end:'2026-12-20'});
  const c=E.conflicts(cal,doc); A.equal(c.length,2);
  A.deepEqual([c[0].a.t.id,c[0].b.t.id,E.toISO(c[0].start),E.toISO(c[0].end),c[0].days],['a','b','2026-12-17','2026-12-18',2]); A.equal(c[1].closure.id,'k');
  A.equal(E.toISO(E.nextFree(cal,doc,p2,p2.tasks[0],d('2026-12-17'))),'2026-12-24');
  p2.tasks[0].start='2026-12-24'; A.equal(E.conflicts(cal,doc).length,0);
});
test('lecture tolérante',()=>{
  A.throws(()=>E.normalize({})); A.throws(()=>E.normalize({format:'planwil',version:9,projects:[]}));
  const n=E.normalize({format:'planwil',projects:[{tasks:[T('a','x',2,{preds:[L('b')]}),T('b','2026-12-14',-3,{preds:[L('a'),L('zz')]})]}]});
  A.equal(E.topo(n.projects[0]).length,2); A.equal(n.projects[0].tasks[1].dur,0);
  const s=E.sample(); A.deepEqual(E.normalize(JSON.parse(JSON.stringify(s))),s); A.ok(E.conflicts(cal,s).length>0);
});
test('caler sur une date de fin conserve la durée',()=>{
  const s=(e,n)=>E.toISO(E.startForEnd(cal,d(e),n));
  A.equal(s('2026-12-18',5),'2026-12-14');A.equal(s('2026-12-28',3),'2026-12-23');A.equal(s('2026-12-20',1),'2026-12-18');A.equal(s('2026-12-18',0),'2026-12-18');
  for(let e=d('2026-12-01');e<d('2027-06-30');e++)for(const n of[1,2,7,23])A.equal(cal.end(E.startForEnd(cal,e,n),n),cal.prev(e));
});
test('macro-activités : dates, liens, resserrage, occupation',()=>{
  const K=(id,s,n,o={})=>T(id,s,n,{parent:'M',...o}),p={id:'p',name:'p',tasks:[T('a','2026-12-14',3),T('M','2026-01-01',9,{moyen:true,preds:[L('a')]}),K('x','2026-12-14',2,{done:100,moyen:true}),K('y','2026-12-21',2,{preds:[L('x')]}),T('z','2026-12-14',1,{preds:[L('M')]})]};
  E.tidy(p);E.propagate(cal,p);const g=i=>p.tasks.find(t=>t.id===i);
  A.equal(g('x').start,'2026-12-17');A.equal(g('y').start,'2026-12-21');A.deepEqual([g('M').start,g('M').dur,g('M').moyen,g('M').done],['2026-12-17',4,false,50]);A.equal(g('z').start,'2026-12-23');
  A.ok(E.wouldLoop(p,'z','x'));A.ok(E.wouldLoop(p,'M','x'));A.ok(E.wouldLoop(p,'x','M'));A.ok(E.wouldLoop(p,'y','a'));A.ok(!E.wouldLoop(p,'a','y'));
  A.deepEqual([...E.successors(p,'a')].sort(),['M','x','y','z']);A.equal(E.progress(p),Math.round(200/8));
  g('x').done=0;g('x').start='2027-01-04';g('y').start='2027-01-11';g('y').preds=[];E.propagate(cal,p);E.propagate(cal,p,true);A.equal(g('x').start,'2026-12-17');A.equal(g('y').start,'2026-12-24');
  const doc=E.emptyDoc();doc.projects=[p];A.deepEqual(E.bookings(cal,doc).map(b=>b.t.id),['x']);A.ok(!E.library(doc).some(e=>e.name==='M'));
  const q={id:'q',name:'q',tasks:[T('1','2026-12-14',1,{parent:'2'}),T('2','2026-12-14',1,{parent:'3'}),T('3','2026-12-14',1),T('4','2026-12-14',1,{parent:'5'}),T('5','2026-12-14',1,{parent:'4'}),T('6','2026-12-14',1,{parent:'zz'})]};E.tidy(q);A.deepEqual(q.tasks.map(t=>t.id+t.parent),['3','13','23','4','5','6']);
});
test('résolution automatique : plus de conflit, liens tenus, rien d’avancé',()=>{
  const from=d('2026-12-14'),ck=(doc,before)=>{A.equal(E.conflicts(cal,doc).length,0);for(const p of doc.projects)for(const t of p.tasks){A.ok(t.start>=before.get(t.id));const{min}=E.earliest(cal,p,t);if(min!=null&&!E.kids(p,t.id).length)A.ok(E.S(t)>=min);}};
  for(const mode of[null,'prio']){const s=E.sample(),b=new Map(s.projects.flatMap(p=>p.tasks.map(t=>[t.id,t.start])));A.ok(E.conflicts(cal,s).length);const order=mode&&[s.projects[2].id,s.projects[0].id,s.projects[1].id],m=E.resolve(cal,s,{order,from:E.today()});ck(s,b);A.ok(m.length);if(order)A.ok(!m.some(x=>x.p.id===order[0]));}
  let seed=11;const rnd=n=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%n;};
  for(let k=0;k<60;k++){const doc=E.emptyDoc();for(let i=0;i<4;i++){const p={id:'p'+i,name:'p'+i,color:0,tasks:[]};for(let j=0;j<7;j++)p.tasks.push(T(`t${i}-${j}`,E.toISO(from+rnd(40)),rnd(7),{moyen:!!rnd(2),parent:j>2&&j<5?`t${i}-2`:'',preds:j&&rnd(2)&&!(j>2&&j<5)?[L(`t${i}-${rnd(j)}`)]:[]}));E.tidy(p);E.propagate(cal,p);doc.projects.push(p);}
    if(rnd(2))doc.resource.closures.push({id:'k',label:'',start:'2027-01-04',end:'2027-01-08'});const b=new Map(doc.projects.flatMap(p=>p.tasks.map(t=>[t.id,t.start])));E.resolve(cal,doc,{order:rnd(2)?['p3','p1']:null,from});ck(doc,b);}
  const f=E.emptyDoc();f.projects=[{id:'a',name:'a',color:0,tasks:[T('x','2026-12-14',3,{moyen:true,done:10})]},{id:'b',name:'b',color:0,tasks:[T('y','2026-12-14',3,{moyen:true})]}];E.resolve(cal,f,{order:['b','a'],from});A.equal(f.projects[0].tasks[0].start,'2026-12-14');A.equal(f.projects[1].tasks[0].start,'2026-12-17');
});
test('chemin critique et marge',()=>{
  const p={id:'p',tasks:[T('a','2026-12-14',3),T('b','2026-12-17',5,{preds:[L('a')]}),T('c','2026-12-17',2,{preds:[L('a')]}),T('f','2026-12-14',0,{preds:[L('b'),L('c')]})]};E.propagate(cal,p);
  A.deepEqual([...E.critical(cal,p)].sort(),['a','b','f']);A.equal(E.slack(cal,p,'c'),3);A.equal(E.slack(cal,p,'b'),0);
});
test('taux d’occupation',()=>{const doc=E.emptyDoc();doc.resource.closures.push({id:'k',label:'',start:'2026-12-18',end:'2026-12-18'});doc.projects=[{id:'a',name:'a',color:0,tasks:[T('x','2026-12-14',2,{moyen:true})]},{id:'b',name:'b',color:0,tasks:[T('y','2026-12-15',1,{moyen:true})]}];
  const[u,v]=E.usage(cal,doc,[[d('2026-12-14'),d('2026-12-20')],[d('2026-12-19'),d('2026-12-20')]]);A.deepEqual([u.free,u.used,u.rate,u.by.get('a'),u.by.get('b')],[4,2,.5,2,1]);A.equal(v.rate,null);});
test('modèles : aller-retour et modèles fournis',()=>{const s=E.sample(),p=s.projects[1],m=E.toTemplate(cal,p,'m1'),q=E.fromTemplate(cal,m,'Copie',E.S(p.tasks[0]),4);A.deepEqual(q.tasks.map(t=>[t.name,t.start,t.dur,t.moyen,t.preds.length]),p.tasks.map(t=>[t.name,t.start,t.dur,t.moyen,t.preds.length]));A.ok(q.tasks.every(t=>!p.tasks.some(x=>x.id===t.id)));
  for(const b of E.builtin()){const r=E.fromTemplate(cal,b,b.name,d('2027-01-04'),0);A.ok(r.tasks.length>5);A.ok(r.tasks.some(t=>t.moyen));A.equal(r.tasks[0].start,'2027-01-04');A.ok(!E.hasLoop(r));}});
test('journal en clair',()=>{const s=E.sample(),c=()=>structuredClone(s),say=f=>{const b=c();f(b);b.projects.forEach(p=>{E.tidy(p);E.propagate(cal,p);});return E.describe(s,b).text;},t=b=>b.projects[0].tasks;
  A.match(say(b=>{t(b)[1].dur=9;}),/^Durée de « Conception » : 8 jours → 9 jours ; \d activités décalées$/);A.match(say(b=>{t(b)[6].start=E.toISO(E.S(t(b)[6])+20);}),/^« Validation » déplacée du .* au .*20/);A.match(say(b=>{b.projects.splice(2,1);}),/^Projet « Moteur M3 » supprimé$/);A.match(say(b=>{t(b)[2].preds=[];}),/^Lien retiré : « Conception » → « Fabrication du prototype »$/);A.equal(say(b=>{b.resource.name='X';}),'Moyen renommé « X »');});
test('agenda et fichier .ics',()=>{const s=E.sample(),ev=E.agenda(cal,s),x=ev.find(e=>/Montage/.test(e.title));A.match(x.title,/^Machine : Pompe A200 - Montage/);A.ok(x.end>x.start&&x.moyen&&/CONFLIT/.test(x.body));A.ok(!ev.some(e=>/Campagne d’étanchéité$/.test(e.title)));A.ok(ev.some(e=>/indisponible - Étalonnage/.test(e.title)));
  const i=E.ics(ev,'Machine, test;',new Date(0));A.ok(i.startsWith('BEGIN:VCALENDAR\r\n'));A.ok(i.includes('X-WR-CALNAME:Machine\\, test\\;'));A.ok(i.split('\r\n').every(l=>Buffer.byteLength(l)<=75));A.equal(i.match(/BEGIN:VEVENT/g).length,ev.length);A.match(i,/DTSTAMP:19700101T000000Z/);});
test('liens entre projets : chemin critique, résolution, boucles',()=>{
  const doc=E.emptyDoc(),P=(id,...t)=>{const p={id,name:id,color:0,tasks:t};doc.projects.push(p);return p;},a=P('a',T('a1','2026-12-14',2),T('a2','2026-12-14',2,{preds:[L('b1')]})),b=P('b',T('b1','2026-12-14',3,{preds:[L('a1')],moyen:true}),T('b2','2026-12-14',1)),G=()=>E.all(doc);
  E.tidyDoc(doc);E.propagate(cal,G());A.equal(b.tasks[0].start,'2026-12-16');A.equal(a.tasks[1].start,'2026-12-21');A.deepEqual([...E.critical(cal,a,doc)].sort(),['a1','a2']);A.equal(E.slack(cal,a,'a1',doc),0);
  A.ok(E.wouldLoop(G(),'a2','a1'));A.ok(E.wouldLoop(G(),'a2','b1'));A.ok(!E.wouldLoop(G(),'b2','a1'));
  for(const t of G().tasks)for(const u of G().tasks)A.equal(E.blocked(G(),t.id).has(u.id),E.wouldLoop(G(),u.id,t.id));
  P('c',T('c1','2026-12-16',4,{moyen:true}));E.resolve(cal,doc,{order:['a','c','b'],from:d('2026-12-14')});A.equal(b.tasks[0].start,'2026-12-16');A.equal(doc.projects[2].tasks[0].start,'2026-12-21');A.equal(E.conflicts(cal,doc).length,0);   // b1 profite de la priorité de a
  const m=E.toTemplate(cal,a,'m');A.equal(m.tasks[1].preds.length,0);
});
