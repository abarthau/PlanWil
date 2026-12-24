// © 2026 abarthau – licence GNU GPL v3 ou ultérieure, voir le fichier LICENSE. SPDX-License-Identifier: GPL-3.0-or-later
const test=require('node:test'),A=require('assert'),fs=require('fs'),path=require('path'),Rich=require('../src/texte.js'),O=require('../src/ortho.js'),E=require('../src/engine.js');
test('texte mis en forme : contrôle, lignes, version simple',()=>{
  const p=Rich.make('Titre\nun\ndeux\ntrois',{r:[[0,5,'ub'],[3,7,'i'],[90,99,'b'],['x',1,'b'],[8,10,'zz']],l:[[1,'u',0],[2,'u',2],[3,'o',0],[9,'u',0],[1,'o',0]]});A.deepEqual(p.f,{r:[[0,5,'bu'],[5,7,'i']],l:[[1,'u',0],[2,'u',2],[3,'o',0]]});A.equal(Rich.plain(p),'Titre\n• un\n   - deux\n1. trois');A.equal(Rich.make('a',{r:1,l:'x'}).f,undefined);A.equal(Rich.make('a',{r:[[0,1,'<b>']]}).f.r[0][2],'b');
  const t=Rich.tree(p);A.equal(t[1].items[0].kids[0].items.length,1);A.equal(t[2].list,'o');A.deepEqual(Rich.cut([{t:'abc',b:1},{t:'def'}],2,5),[{t:'c',b:1},{t:'de'}]);
  const x={};E.setPoint(x,p,'2026-12-01');E.setPoint(x,'simple','2026-12-08');A.deepEqual(x.pt.p.f,p.f);A.equal(x.pt.f,undefined);
});
test('correcteur : mots connus, fautes, propositions, élisions',()=>{
  const D=new Function(fs.readFileSync(path.join(__dirname,'..','src','dico-fr.js'),'utf8')+';return DICO')();O.set(require('zlib').inflateRawSync(Buffer.from(D.z,'base64')),D.n,D.abc);
  const bad=s=>O.scan(s).map(x=>x.w);A.deepEqual(bad("Aujourd’hui, l’équipe n'a pas reçu les pièces ; peut-être qu'elle commencera-t-elle lundi ? Réf. A200, CETIM, chez Dupont."),[]);A.deepEqual(bad('Voir T:\\Plannign\\x et jean@exmple.fr, https://exmple.fr'),[]);A.deepEqual(bad("Le protoype de l'étanchéïté"),['protoype',"l'étanchéïté"]);A.equal(O.suggest('protoype')[0],'prototype');A.equal(O.suggest("l’etancheite")[0],'l’étanchéité');A.equal(O.suggest('Verifier')[0],'Vérifier');O.learn('Zorglub-3000');A.ok(O.ok('zorglub'));
});
