import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
import fs from 'fs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3000);

// le por ELEMENTO, nao por linha de texto
const data = await p.evaluate(() => {
  const links = [...document.querySelectorAll('a')].filter(a => a.innerText?.includes('Ver vaga'));
  return links.map(a => {
    const sen = a.querySelector('h4');
    const ttl = a.querySelector('h3');
    const loc = a.querySelector('h5.job-text-grey');
    return {
      sen: sen ? sen.textContent.trim() : null,
      senEmpty: sen ? sen.textContent.trim() === '' : 'sem elemento',
      ttl: ttl ? ttl.textContent.trim() : null,
      loc: loc ? loc.textContent.trim() : null,
      locEmpty: loc ? loc.textContent.trim() === '' : 'sem elemento',
      href: a.getAttribute('href'),
    };
  });
});
fs.writeFileSync(`${OUT}/jobs-clean.json`, JSON.stringify(data, null, 1));

const noSen = data.filter(j => !j.sen);
const noLoc = data.filter(j => !j.loc);
console.log('total:', data.length);
console.log('SEM senioridade:', noSen.length);
console.log('SEM localidade :', noLoc.length);
console.log('sem ambos      :', data.filter(j => !j.sen && !j.loc).length);
console.log('');
console.log('exemplos sem senioridade:');
noSen.slice(0,6).forEach(j => console.log('  -', JSON.stringify({ ttl: j.ttl?.slice(0,58), sen: j.sen, loc: j.loc })));
console.log('');
console.log('exemplos sem localidade:');
noLoc.slice(0,6).forEach(j => console.log('  -', JSON.stringify({ ttl: j.ttl?.slice(0,58), sen: j.sen, loc: j.loc })));
console.log('');
const bySen = {};
data.forEach(j => { const k = j.sen || '(vazio)'; bySen[k] = (bySen[k]||0)+1; });
console.log('por senioridade:', JSON.stringify(bySen, null, 1));
const byLoc = {};
data.forEach(j => { const k = j.loc || '(vazio)'; byLoc[k] = (byLoc[k]||0)+1; });
console.log('locais distintos:', Object.keys(byLoc).length);
console.log('top locais:', JSON.stringify(Object.entries(byLoc).sort((a,b)=>b[1]-a[1]).slice(0,10)));
await b.close();
