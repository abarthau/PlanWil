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
