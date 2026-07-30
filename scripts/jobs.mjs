import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
import fs from 'fs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const t0 = Date.now();
await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3000);

// TODAS as vagas
const jobs = await p.evaluate(() => [...document.querySelectorAll('a')]
  .filter(a => a.innerText?.includes('Ver vaga'))
  .map(a => {
    const l = a.innerText.split('\n').map(s => s.trim()).filter(Boolean);
    return { sen: l[0], ttl: l[1], loc: l[2], href: a.getAttribute('href') };
  }));
fs.writeFileSync(`${OUT}/all-jobs.json`, JSON.stringify(jobs, null, 1));
console.log('vagas coletadas:', jobs.length);

// custo de renderizar tudo de uma vez
const cost = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('a')].filter(a => a.innerText?.includes('Ver vaga'));
  const list = cards[0]?.closest('ul') || cards[0]?.parentElement?.parentElement;
  const countNodes = (root) => { let n = 0; const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT); while (w.nextNode()) n++; return n; };
  return {
    cardCount: cards.length,
    totalDomElements: document.querySelectorAll('*').length,
    nodesInJobList: list ? countNodes(list) : null,
    nodesPerCard: list ? Math.round(countNodes(list) / cards.length) : null,
    pageScrollHeight: document.documentElement.scrollHeight,
    viewportHeight: window.innerHeight,
    screensOfScroll: +(document.documentElement.scrollHeight / window.innerHeight).toFixed(1),
    htmlBytes: new Blob([document.documentElement.outerHTML]).size,
    headingsOnPage: document.querySelectorAll('h1,h2,h3,h4,h5,h6').length,
    linksOnPage: document.querySelectorAll('a').length,
    hasPagination: !!document.querySelector('nav[aria-label*=ag i], [class*=Pagination], [class*=paginat]'),
    hasLoadMore: /carregar mais|ver mais|mostrar mais|load more/i.test(document.body.innerText),
    imagesLazy: [...document.querySelectorAll('img')].filter(i => i.loading === 'lazy').length,
    imagesTotal: document.querySelectorAll('img').length,
  };
});
console.log(JSON.stringify(cost, null, 1));

const perf = await p.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0];
  const paints = performance.getEntriesByType('paint');
  return { domContentLoaded: n ? Math.round(n.domContentLoadedEventEnd) : null,
    loadComplete: n ? Math.round(n.loadEventEnd) : null,
    transferSize: n ? n.transferSize : null,
    firstPaint: paints.find(x=>x.name==='first-paint') ? Math.round(paints.find(x=>x.name==='first-paint').startTime) : null,
    firstContentfulPaint: paints.find(x=>x.name==='first-contentful-paint') ? Math.round(paints.find(x=>x.name==='first-contentful-paint').startTime) : null };
});
console.log('perf:', JSON.stringify(perf, null, 1));

// distribuicao para saber quantos por senioridade/local
const dist = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('a')].filter(a => a.innerText?.includes('Ver vaga'));
  const sen = {}, loc = {};
  cards.forEach(a => { const l = a.innerText.split('\n').map(s=>s.trim()).filter(Boolean);
    sen[l[0]] = (sen[l[0]]||0)+1; loc[l[2]] = (loc[l[2]]||0)+1; });
  return { porSenioridade: sen, topLocais: Object.entries(loc).sort((a,b)=>b[1]-a[1]).slice(0,12) };
});
console.log('distribuicao:', JSON.stringify(dist, null, 1));
await b.close();
