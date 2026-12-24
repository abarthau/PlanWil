// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
/* Dossier partagé simulé : un fichier modifié après getFile() ne peut plus être lu, comme dans Chrome et Edge */
const test=require('node:test'),A=require('assert'),E=require('../src/engine.js'),S=require('../src/store.js');
const err=(n,m)=>Object.assign(new Error(m||n),{name:n}),STATE='An operation that depends on state cached in an interface object was made but the state had changed since it was read from disk.';
function dossier(name='partage'){
  const kids=new Map(),d={name,kind:'directory',kids,faults:null};let clock=1e12;
  const file=n=>({kind:'file',name:n,async getFile(){const f=kids.get(n);if(!f)throw err('NotFoundError');const v=f.v;if(d.faults)d.faults('getFile',n);return{lastModified:f.at,size:f.s.length,async text(){await null;if(d.faults)d.faults('text',n,f);if(!kids.get(n)||f.v!==v)throw err('InvalidStateError',STATE);return f.s;}};},
    async createWritable(){if(d.faults)d.faults('createWritable',n);let s='';return{async write(x){s+=x;},async close(){if(d.faults)d.faults('close',n);const f=kids.get(n)||{v:0};f.s=s;f.v++;f.at=clock+=1000;kids.set(n,f);},async abort(){}};}});
  d.getFileHandle=async(n,o)=>{if(!kids.has(n)){if(!o||!o.create)throw err('NotFoundError');kids.set(n,{s:'',v:0,at:clock});}return file(n);};
  d.getDirectoryHandle=async(n,o)=>{if(!kids.has(n)){if(!o||!o.create)throw err('NotFoundError');const k=dossier(n);kids.set(n,k);}return kids.get(n);};
  d.removeEntry=async n=>{if(!kids.delete(n))throw err('NotFoundError');};d.entries=async function*(){for(const[k,v]of[...kids])yield[k,v.kind==='directory'?v:file(k)];};return d;
}
const poste=(dir,id,user)=>{const r=new S.Replica(id),st=[];let mem=null;const sh=new S.Share({dir,replica:r,user,cache:{load:async()=>mem,save:async d=>{mem=structuredClone(d);}},agenda:()=>({name:'',events:[]}),onChange(){},onStatus:(s,e)=>st.push([s,e])});return{r,sh,st,mem:()=>mem};};
const nom=(p,n)=>{p.r.commit(d=>{d.resource.name=n;});p.sh.dirty=true;p.sh.rev++;p.sh.cache.save({data:p.r.ownData(),log:p.r.log});};
test('à plusieurs : un fichier qui change pendant la lecture ne bloque ni la synchronisation, ni l’ouverture',async()=>{
  const d=dossier(),a=poste(d,'a','Marie'),b=poste(d,'b','Paul');await a.sh.open();await b.sh.open();const sub=d.kids.get(S.SUB);
  // le fichier de Marie est réécrit entre le moment où Paul le repère et celui où il le lit
  nom(a,'Four');await a.sh.sync();let n=2;sub.faults=(op,f,x)=>{if(op==='text'&&f==='poste-a.json'&&n-->0)x.v++;};await b.sh.sync();await b.sh.sync();A.equal(b.sh.error,null);A.equal(b.r.doc.resource.name,'Four');
  // même chose sur le propre fichier de Paul (date pas encore à jour sur le réseau), relu avant d'écrire
  n=2;sub.faults=(op,f,x)=>{if(op==='text'&&f==='poste-b.json'&&n-->0)x.v++;};nom(b,'Four 2');await b.sh.sync();A.equal(b.sh.error,null);A.equal(b.sh.dirty,false);
  // fichier remplacé : il disparaît un instant
  n=1;sub.faults=(op,f)=>{if(op==='getFile'&&f==='poste-a.json'&&n-->0)throw err('NotFoundError');};b.sh.n=0;await b.sh.sync();A.equal(b.sh.error,null);
  // écriture refusée plusieurs fois
  n=3;sub.faults=(op,f)=>{if(op==='createWritable'&&f==='poste-b.json'&&n-->0)throw err('InvalidStateError',STATE);};nom(b,'Four 3');await b.sh.sync();A.equal(b.sh.error,null);sub.faults=null;await a.sh.sync();A.equal(a.r.doc.resource.name,'Four 3');
  // ouverture, et lecture seule depuis un autre planning
  n=2;sub.faults=(op,f,x)=>{if(op==='text'&&f.startsWith('poste-')&&n-->0)x.v++;};A.equal((await S.readOnly(d,'z')).doc.resource.name,'Four 3');n=2;const c=poste(d,'c','Zoé');await c.sh.open();A.equal(c.r.doc.resource.name,'Four 3');
  for(const p of[a,b,c])await p.sh.close();
});
test('à plusieurs : cinq postes, un dossier capricieux, aucune modification perdue ni alerte',async()=>{
  let g=7;const rnd=()=>(g=g*16807%2147483647)/2147483647,d=dossier(),L=[];for(let i=0;i<5;i++){const p=poste(d,'p'+i,'Poste '+i);await p.sh.open();L.push(p);}L[0].r.commit(x=>{x.projects=E.sample().projects;});L[0].sh.dirty=true;L[0].sh.rev++;await L[0].sh.sync();for(const p of L)await p.sh.sync();
  const sub=d.kids.get(S.SUB);let hit=0;sub.faults=(op,f,x)=>{if(!f.startsWith('poste-')||rnd()>.12)return;hit++;if(op==='text')x.v++;else if(op==='getFile')throw err('NotFoundError');else throw err('InvalidStateError',STATE);};
  for(let k=0;k<6;k++)await Promise.all(L.map(async(p,i)=>{p.r.commit(x=>{x.projects[0].tasks[i].notes=`note ${k} du poste ${i}`;});p.sh.dirty=true;p.sh.rev++;await p.sh.flush();}));
  sub.faults=null;for(let k=0;k<2;k++)for(const p of L){p.sh.n=0;await p.sh.flush();await p.sh.sync();}
  A.ok(hit>20);const ref=JSON.stringify(L[0].r.doc);for(const[i,p]of L.entries()){A.equal(JSON.stringify(p.r.doc),ref);A.equal(p.r.doc.projects[0].tasks[i].notes,`note 5 du poste ${i}`);A.ok(!p.st.some(s=>s[0]==='error'));}for(const p of L)await p.sh.close();
});
test('dossier vraiment hors d’usage : signalé, modifications gardées, puis envoyées',async()=>{
  const d=dossier(),a=poste(d,'a','Marie'),b=poste(d,'b','Paul');await a.sh.open();await b.sh.open();const sub=d.kids.get(S.SUB);nom(b,'x');await b.sh.sync();
  sub.faults=op=>{if(op==='createWritable')throw err('NotAllowedError');};nom(a,'Four');await a.sh.sync();A.equal(a.st.at(-1)[0],'error');A.equal(a.sh.dirty,true);A.ok(a.mem().data);sub.faults=null;await a.sh.flush();A.equal(a.sh.dirty,false);A.equal(a.st.at(-1)[0],'saved');
  // fichier d'un collègue illisible longtemps
  sub.faults=(op,f,x)=>{if(op==='text'&&f==='poste-b.json')x.v++;};a.sh.n=0;await a.sh.sync();A.equal(a.sh.stuckUser,'');a.sh.late.set('poste-b.json',Date.now()-61000);await a.sh.sync();A.equal(a.sh.stuckUser,'Paul');A.equal(a.st.at(-1)[0],'saved');sub.faults=null;await a.sh.sync();A.equal(a.sh.stuckUser,'');await a.sh.close();await b.sh.close();
});
