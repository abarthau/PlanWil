// Les tests d'interface se déroulent toujours à la même date, pour donner le même résultat chaque jour.
// Autre date : JOUR=2027-05-01T10:00:00 node test/e2e.js
const pw=require('playwright'),launch=pw.chromium.launch.bind(pw.chromium),time=new Date(process.env.JOUR||'2026-12-16T10:00:00');
pw.chromium.launch=async o=>{const b=await launch(o),ctx=b.newContext.bind(b),page=b.newPage.bind(b);
 b.newContext=async o=>{const c=await ctx(o);await c.clock.install({time});return c;};b.newPage=async o=>{const p=await page(o);await p.clock.install({time});return p;};return b;};
