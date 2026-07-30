import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3000);

const titlesWithSeniorInName = await p.evaluate(() => {
  const links = [...document.querySelectorAll('a')].filter(a => a.innerText?.includes('Ver vaga'));
  return links.filter(a => {
    const sen = a.querySelector('h4');
    return sen && sen.textContent.trim() === '';
  }).map(a => a.querySelector('h3').textContent.trim());
});
console.log('as 11 vagas com senioridade VAZIA:');
titlesWithSeniorInName.forEach(t => console.log('  -', t));

// filtra por Senior e ve quantas aparecem
await p.click('input[name="seniority"]:not([type=hidden])');
await p.waitForTimeout(700);
await p.evaluate(() => [...document.querySelectorAll('li label')].find(l => l.textContent.trim() === 'Sênior')?.click());
await p.waitForTimeout(2500);

const afterFilter = await p.evaluate(() => {
  const links = [...document.querySelectorAll('a')].filter(a => a.innerText?.includes('Ver vaga'));
  return links.map(a => a.querySelector('h3')?.textContent.trim()).filter(Boolean);
});
console.log('');
console.log('apos filtrar por "Senior":', afterFilter.length, 'vagas');
const hidden = titlesWithSeniorInName.filter(t => !afterFilter.includes(t));
const seniorInTitle = titlesWithSeniorInName.filter(t => /s[eê]nior|\bsr\b/i.test(t));
console.log('');
console.log('vagas com "Senior/Sênior" NO TITULO mas campo vazio:', seniorInTitle.length);
seniorInTitle.forEach(t => console.log('  -', t, '  ->', afterFilter.includes(t) ? 'APARECE no filtro' : 'INVISIVEL no filtro'));
console.log('');
console.log('total invisivel ao filtro:', hidden.length, 'de', titlesWithSeniorInName.length);
await b.close();
