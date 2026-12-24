// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
// Responsable d'une activité : lecture, journal, liste collée
const test=require('node:test'),A=require('assert'),E=require('../src/engine.js');
const cal=E.calendar({workdays:[0,1,2,3,4],holidays:true});
test('responsable',()=>{
  const D=E.normalize({format:'planwil',version:1,projects:[{id:'p',name:'P',tasks:[{id:'a',name:'A',start:'2027-01-04',dur:1,who:'  Marie   Dupont '},{id:'b',name:'B',start:'2027-01-04',dur:1,who:12},{id:'c',name:'C',start:'2027-01-04',dur:1,who:'x'.repeat(200)}]}]});
  const t=D.projects[0].tasks;A.equal(t[0].who,'Marie Dupont');A.equal(t[1].who,undefined);A.equal(t[2].who.length,80);
  const B=structuredClone(D);B.projects[0].tasks[1].who='Paul';delete B.projects[0].tasks[0].who;const s=E.describe(D,B).text||E.describe(D,B);A.match(JSON.stringify(s),/Responsable de « B » : Paul/);A.match(JSON.stringify(s),/« A » n’a plus de responsable/);
  const L=E.parseList('Activité\tDurée\tResponsable\nMontage\t3\tMarie\nEssais\t2\t');A.deepEqual(L.rows.map(r=>r.who),['Marie','']);const T=E.fromList(cal,L.rows,{from:E.fromISO('2027-01-04')});A.equal(T[0].who,'Marie');A.equal(T[1].who,undefined);
});
