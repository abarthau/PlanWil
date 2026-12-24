// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Calendriers de jours fériés, ponts automatiques et autres jours non travaillés : moteur, contrôle d'un fichier, partage
const test=require('node:test'),A=require('assert'),E=require('../src/engine.js'),S=require('../src/store.js');
const iso=m=>[...m.keys()].map(E.toISO).sort();
test('jours fériés 2027 de chaque calendrier, d’après les sources officielles',()=>{
  A.deepEqual(iso(E.holidaysOf('fr',2027)),['2027-01-01','2027-03-29','2027-05-01','2027-05-06','2027-05-08','2027-05-17','2027-07-14','2027-08-15','2027-11-01','2027-11-11','2027-12-25']);
  A.deepEqual(iso(E.holidaysOf('fr-am',2027)),['2027-01-01','2027-03-26','2027-03-29','2027-05-01','2027-05-06','2027-05-08','2027-05-17','2027-07-14','2027-08-15','2027-11-01','2027-11-11','2027-12-25','2027-12-26']);
  A.deepEqual(iso(E.holidaysOf('be',2027)),['2027-01-01','2027-03-29','2027-05-01','2027-05-06','2027-05-17','2027-07-21','2027-08-15','2027-11-01','2027-11-11','2027-12-25']);
  A.deepEqual(iso(E.holidaysOf('lu',2027)),['2027-01-01','2027-03-29','2027-05-01','2027-05-06','2027-05-09','2027-05-17','2027-06-23','2027-08-15','2027-11-01','2027-12-25','2027-12-26']);
  // Genève 2027 (ge.ch) : Vendredi-Saint 26 mars, Jeûne genevois jeudi 9 septembre, Restauration de la République 31 décembre
  A.deepEqual(iso(E.holidaysOf('ch-ge',2027)),['2027-01-01','2027-03-26','2027-03-29','2027-05-06','2027-05-17','2027-08-01','2027-09-09','2027-12-25','2027-12-31']);
  A.equal(E.toISO([...E.holidaysOf('ch-ge',2026)].find(x=>x[1]==='Jeûne genevois')[0]),'2026-09-10');
  // Luxembourg 2024 : Ascension et Journée de l'Europe le même jour
  A.equal(E.holidaysOf('lu',2024).get(E.fromISO('2024-05-09')),'Journée de l’Europe et Ascension');
});
test('calendrier : choix, aucun, ancien réglage, autres jours non travaillés',()=>{
  const w=[0,1,2,3,4],d=E.fromISO;
  A.equal(E.calendar({workdays:w,holidays:true}).isWork(d('2027-07-14')),false,'France par défaut, comme avant');
  A.equal(E.calendar({workdays:w,holidays:true,hcal:'be'}).isWork(d('2027-07-14')),true);A.equal(E.calendar({workdays:w,holidays:true,hcal:'be'}).isWork(d('2027-07-21')),false);
  A.equal(E.calendar({workdays:w,holidays:false,hcal:'be'}).isWork(d('2027-07-21')),true,'aucun calendrier');
  const c=E.calendar({workdays:w,holidays:true,extra:[{d:'2027-08-16',label:'Fermeture'}]});A.equal(c.hol(d('2027-08-16')),'Fermeture');A.equal(c.isWork(d('2027-08-16')),false);
  A.equal(E.toISO(c.end(d('2027-08-13'),2)),'2027-08-17','une activité de 2 jours qui commence le vendredi saute le lundi fermé');
});
test('ponts : un jour travaillé seul entre un férié et un jour non travaillé',()=>{
  const w=[0,1,2,3,4],d=E.fromISO,c=E.calendar({workdays:w,holidays:true,bridges:true}),l=[];
  for(let x=d('2027-01-01');x<=d('2027-12-31');x++)if(c.hol(x)==='Pont')l.push(E.toISO(x));
  A.deepEqual(l,['2027-05-07','2027-11-12'],'vendredis après l’Ascension et le 11 novembre');
  A.equal(E.calendar({workdays:w,holidays:true}).isWork(d('2027-05-07')),true,'sans l’option, pas de pont');
  // un mardi férié fait le pont du lundi ; deux jours entre férié et week-end : pas de pont
  const p=E.calendar({workdays:w,holidays:true,hcal:'fr',bridges:true,extra:[{d:'2027-06-08',label:'X'},{d:'2027-06-16',label:'Y'}]});
  A.equal(p.hol(d('2027-06-07')),'Pont');A.equal(p.isWork(d('2027-06-14')),true);A.equal(p.isWork(d('2027-06-17')),true);
  // une semaine lundi, mercredi, vendredi : un pont seulement à côté d'un férié, pas chaque semaine
  const m=E.calendar({workdays:[0,2,4],holidays:true,bridges:true});let n=0;for(let x=d('2027-01-01');x<=d('2027-12-31');x++)if(m.hol(x)==='Pont')n++;A.ok(n>0&&n<15,String(n));
});
test('contrôle d’un fichier et partage entre postes',()=>{
  const D=E.normalize({format:'planwil',version:1,resource:{name:'M',closures:[]},settings:{workdays:[0,1,2,3,4],holidays:true,hcal:'xx',bridges:'oui',extra:[{d:'2027-08-16',label:' Fermeture   annuelle '},{d:'2027-08-16',label:'doublon'},{d:'pas une date'},'texte',{d:'2027-01-04'}]},projects:[]});
  A.equal(D.settings.hcal,undefined,'calendrier inconnu ignoré');A.equal(D.settings.bridges,undefined);A.deepEqual(D.settings.extra,[{d:'2027-01-04',label:''},{d:'2027-08-16',label:'Fermeture annuelle'}]);
  const r=new S.Replica('poste');r.commit(x=>{x.settings.hcal='lu';x.settings.bridges=true;x.settings.extra=[{d:'2027-08-16',label:'Fermeture'}];});
  A.match(r.log.at(-1).text,/Semaine de travail modifiée/);
  const r2=new S.Replica('autre');r2.merge(JSON.parse(JSON.stringify(r.ownData())),'poste');A.equal(r2.doc.settings.hcal,'lu');A.equal(r2.doc.settings.bridges,true);A.deepEqual(r2.doc.settings.extra,[{d:'2027-08-16',label:'Fermeture'}]);
});
