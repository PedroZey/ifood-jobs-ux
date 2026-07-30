import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const fails=[], ok=[];
const chk=(n,c,d)=>{(c?ok:fails).push(`${c?'PASS':'FAIL'} ${n}${d?' :: '+d:''}`)};
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 1100 } });
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(PAGE,{waitUntil:'load'});
await p.waitForTimeout(800);

const st = () => p.evaluate(()=>({
  cards: document.querySelectorAll('.if-card').length,
  pagerOn: document.getElementById('pager').classList.contains('on'),
  pagerVisible: getComputedStyle(document.getElementById('pager')).display !== 'none',
  pages: [...document.querySelectorAll('.if-page:not(.nav):not(.gap)')].map(x=>x.textContent.trim()),
  current: document.querySelector('.if-page.current')?.textContent.trim(),
  info: document.querySelector('.if-pager-info')?.textContent.trim(),
  total: document.getElementById('total').textContent.trim(),
  sr: document.getElementById('srStatus').textContent.trim(),
  url: location.search,
  navAria: document.querySelector('#pager nav')?.getAttribute('aria-label'),
  prevOff: document.querySelector('.if-page.nav')?.disabled,
  nextOff: [...document.querySelectorAll('.if-page.nav')].pop()?.disabled,
}));

// ═══ ANTES: 85 de uma vez, sem paginacao ═══
let s = await st();
chk('antes: 85 cards de uma vez', s.cards === 85, `${s.cards} cards`);
chk('antes: sem paginacao', !s.pagerVisible);
chk('antes: sem contador', s.total === '', `"${s.total}"`);
const beforeHeight = await p.evaluate(()=>Math.round(document.getElementById('grid').getBoundingClientRect().height));
chk('antes: grid muito alto', beforeHeight > 6000, `${beforeHeight}px`);
await p.screenshot({path:`${OUT}/p01-before-85.png`});

// filtro por Senior esconde as 9 (bug reproduzido)
await p.evaluate(()=>{const t=document.querySelector('.if-field:first-child .if-trigger'); window.scrollBy(0,t.getBoundingClientRect().top-320);});
await p.waitForTimeout(300);
await p.click('.if-field:first-child .if-trigger'); await p.waitForTimeout(400);
await p.evaluate(()=>{[...document.querySelectorAll('.if-field:first-child .if-opt')].find(o=>o.dataset.id==='Sênior')?.click()});
await p.waitForTimeout(600);
const beforeSenior = await p.evaluate(()=>({
  cards: document.querySelectorAll('.if-card').length,
  titles: [...document.querySelectorAll('.if-card .ttl')].map(t=>t.textContent.trim()),
}));
// as 9 vagas que tem Senior no titulo mas o campo vazio
const EMPTY_FIELD_SENIOR = [
  'Senior Backend Software Engineer - Delivery Intelligence',
  'Senior Cybersecurity Awareness Engineer',
  'Senior Data Security Engineer',
  'Software Engineer Sênior',
  'SOFTWARE ENGINEER Sênior - APPLICATION SECURITY | TECH - CYBERSEC',
  'Sr Software Engineer - QA (Vaga afirmativa para pessoas com deficiência)',
  'Threat Intelligence Senior Analyst',
];
const leakedIn = EMPTY_FIELD_SENIOR.filter(t => beforeSenior.titles.includes(t));
chk('antes: filtro Senior retorna 19', beforeSenior.cards === 19, `${beforeSenior.cards}`);
chk('antes: nenhuma vaga de campo vazio aparece (bug)', leakedIn.length === 0, `${leakedIn.length} apareceram`);

// ═══ DEPOIS ═══
await p.evaluate(()=>{[...document.querySelectorAll('.seg button')].find(x=>x.dataset.set==='after').click()});
await p.waitForTimeout(600);
s = await st();
chk('depois: pagina 12 cards', s.cards === 12, `${s.cards}`);
chk('depois: paginador visivel', s.pagerVisible && s.pagerOn);
chk('depois: 85/12 = 8 paginas', s.pages[s.pages.length-1] === '8', s.pages.join(','));
chk('depois: pagina atual = 1', s.current === '1', String(s.current));
chk('depois: info da pagina', /Página 1 de 8/.test(s.info||''), s.info);
chk('depois: nav com aria-label', s.navAria === 'Paginação de vagas', String(s.navAria));
chk('depois: anterior desabilitado na p1', s.prevOff === true, String(s.prevOff));
chk('depois: proxima habilitada na p1', s.nextOff === false, String(s.nextOff));
chk('depois: contador mostra faixa', /85 vagas encontradas/.test(s.total) && /mostrando 1 a 12/.test(s.total), s.total.replace(/\n/g,' '));
chk('depois: aria-live anuncia pagina', /página 1 de 8/.test(s.sr), s.sr);
const afterHeight = await p.evaluate(()=>Math.round(document.getElementById('grid').getBoundingClientRect().height));
chk('depois: grid muito menor', afterHeight < beforeHeight/4, `${beforeHeight} -> ${afterHeight}`);
await p.screenshot({path:`${OUT}/p02-after-page1.png`});

// fallback de senioridade: as 9 voltam
await p.evaluate(()=>{const t=document.querySelector('.if-field:first-child .if-trigger'); window.scrollBy(0,t.getBoundingClientRect().top-320);});
await p.waitForTimeout(300);
await p.click('.if-field:first-child .if-trigger'); await p.waitForTimeout(400);
await p.evaluate(()=>{[...document.querySelectorAll('.if-field:first-child .if-opt')].find(o=>o.dataset.id==='Sênior')?.click()});
await p.waitForTimeout(700);
const afterSenior = await p.evaluate(()=>({
  total: document.getElementById('total').textContent.trim(),
  inferredBadges: document.querySelectorAll('.if-card .sen .inferred').length,
  titles: [...document.querySelectorAll('.if-card .ttl')].map(t=>t.textContent.trim()),
}));
const m = afterSenior.total.match(/(\d+)/);
chk('depois: filtro Senior encontra mais que 19', m && +m[1] > 19, `${m?m[1]:'?'} vs 19 no antes`);
// as inferidas podem cair em qualquer pagina: varre todas
const sweep = await p.evaluate(async (empty) => {
  const btns = () => [...document.querySelectorAll('.if-page:not(.nav):not(.gap)')];
  let badges = 0; const found = []; const seen = new Set();
  for (let guard = 0; guard < 12; guard++) {
    badges += document.querySelectorAll('.if-card .sen .inferred').length;
    [...document.querySelectorAll('.if-card')].forEach(c => {
      const t = c.querySelector('.ttl')?.textContent.trim();
      if (empty.includes(t)) found.push(t);
    });
    const cur = document.querySelector('.if-page.current')?.textContent.trim();
    seen.add(cur);
    const next = [...document.querySelectorAll('.if-page.nav')].pop();
    if (!next || next.disabled) break;
    next.click();
    await new Promise(r => setTimeout(r, 260));
  }
  return { badges, found, pagesVisited: seen.size };
}, EMPTY_FIELD_SENIOR);
chk('depois: marca a senioridade lida do titulo', sweep.badges > 0, `${sweep.badges} badges em ${sweep.pagesVisited} paginas`);
chk('depois: as vagas antes invisiveis agora aparecem', sweep.found.length >= 7, `${sweep.found.length} de ${EMPTY_FIELD_SENIOR.length} recuperadas`);
await p.screenshot({path:`${OUT}/p03-after-fallback.png`});

// volta pra pagina 1 ao filtrar
await p.evaluate(()=>{ document.querySelectorAll('.if-page:not(.nav):not(.gap)').forEach(b=>{}); });
const senCount = +m[1];
await p.evaluate(()=>{document.querySelector('.if-page:not(.nav):not(.gap)').click()});
await p.waitForTimeout(500);
chk('depois: da pra voltar pra pagina 1', (await st()).current === '1', String((await st()).current));

// limpa filtro e navega
await p.evaluate(()=>{document.querySelector('.if-clear-all')?.click(); document.querySelectorAll('.if-chip button').forEach(b=>b.click());});
await p.waitForTimeout(600);
chk('depois: sem filtro volta a 85', /85 vagas/.test((await st()).total), (await st()).total.replace(/\n/g,' '));

// navegacao: proxima pagina
await p.evaluate(()=>{document.getElementById('pager').scrollIntoView({block:'center'})});
await p.waitForTimeout(300);
await p.evaluate(()=>{[...document.querySelectorAll('.if-page.nav')].pop().click()});
await p.waitForTimeout(700);
s = await st();
chk('depois: proxima vai pra p2', s.current === '2', String(s.current));
chk('depois: p2 tem 12 cards', s.cards === 12, `${s.cards}`);
chk('depois: p2 na URL', /pagina=2/.test(s.url), s.url);
chk('depois: faixa atualizada', /mostrando 13 a 24/.test(s.total), s.total.replace(/\n/g,' '));
chk('depois: anterior habilitado na p2', s.prevOff === false, String(s.prevOff));

// cards de p1 e p2 sao diferentes
const p1t = await p.evaluate(()=>{document.querySelector('.if-page:not(.nav):not(.gap)').click(); return null;});
await p.waitForTimeout(600);
const titlesP1 = await p.evaluate(()=>[...document.querySelectorAll('.if-card .ttl')].map(t=>t.textContent.trim()));
await p.evaluate(()=>{[...document.querySelectorAll('.if-page.nav')].pop().click()});
await p.waitForTimeout(600);
const titlesP2 = await p.evaluate(()=>[...document.querySelectorAll('.if-card .ttl')].map(t=>t.textContent.trim()));
chk('depois: p1 e p2 tem vagas diferentes', titlesP1[0] !== titlesP2[0] && !titlesP1.some(t=>titlesP2.includes(t)), `${titlesP1[0]?.slice(0,20)} vs ${titlesP2[0]?.slice(0,20)}`);

// ultima pagina
await p.evaluate(()=>{const b=[...document.querySelectorAll('.if-page:not(.nav):not(.gap)')].pop(); b.click();});
await p.waitForTimeout(700);
s = await st();
chk('depois: ultima pagina = 8', s.current === '8', String(s.current));
chk('depois: ultima tem 85-84=1 card', s.cards === 1, `${s.cards}`);
chk('depois: proxima desabilitada na ultima', s.nextOff === true, String(s.nextOff));
chk('depois: faixa final', /mostrando 85 a 85/.test(s.total), s.total.replace(/\n/g,' '));
await p.screenshot({path:`${OUT}/p04-last-page.png`});

// elipse aparece
const gaps = await p.evaluate(()=>document.querySelectorAll('.if-page.gap').length);
chk('depois: usa elipse em vez de 8 botoes', gaps > 0, `${gaps} elipses`);

// aria-current
const ariaCur = await p.evaluate(()=>document.querySelector('.if-page.current')?.getAttribute('aria-current'));
chk('depois: pagina atual com aria-current', ariaCur === 'page', String(ariaCur));

// o foco permanece no paginador, e a tela nao salta
const focusKept = await p.evaluate(async ()=>{
  const pager = document.getElementById('pager');
  pager.scrollIntoView({block:'center'});
  await new Promise(r=>setTimeout(r,300));
  const before = pager.getBoundingClientRect().top;
  const y0 = scrollY;
  document.querySelector('.if-page:not(.nav):not(.gap)').click();
  await new Promise(r=>setTimeout(r,400));
  return { pagerDelta: Math.round(pager.getBoundingClientRect().top - before),
    focusedClass: document.activeElement.className,
    scrolled: Math.abs(scrollY - y0) };
});
chk('depois: foco permanece no paginador', /if-page/.test(focusKept.focusedClass), focusKept.focusedClass);
chk('depois: paginador nao se desloca na troca', Math.abs(focusKept.pagerDelta) <= 2, `${focusKept.pagerDelta}px`);

// area de toque
const tap = await p.evaluate(()=>{const b=document.querySelector('.if-page:not(.gap)'); const r=b.getBoundingClientRect(); return {w:Math.round(r.width),h:Math.round(r.height)};});
chk('depois: alvo de toque >= 44px', tap.h >= 44 && tap.w >= 44, `${tap.w}x${tap.h}`);

// mobile
await p.setViewportSize({width:390,height:844});
await p.waitForTimeout(500);
await p.evaluate(()=>document.getElementById('pager').scrollIntoView({block:'center'}));
await p.waitForTimeout(400);
const mob = await p.evaluate(()=>{
  const n=document.querySelector('#pager nav').getBoundingClientRect();
  return {inside: n.left>=0 && n.right<=innerWidth, w:Math.round(n.width), vw:innerWidth};
});
chk('mobile: paginador dentro da tela', mob.inside, `${mob.w}/${mob.vw}`);
await p.screenshot({path:`${OUT}/p05-mobile-pager.png`});

for (const w of [1440,900,620,390]) {
  await p.setViewportSize({width:w,height:900});
  await p.waitForTimeout(300);
  const oh = await p.evaluate(()=>({s:document.documentElement.scrollWidth,c:document.documentElement.clientWidth}));
  chk(`sem scroll horizontal @${w}`, oh.s<=oh.c+1, `${oh.s}/${oh.c}`);
}
chk('nenhum erro de console', errs.length===0, errs.slice(0,3).join(' | '));
await b.close();
console.log(ok.join('\n'));
console.log('\n'+'='.repeat(56));
console.log(`PASS ${ok.length} / FAIL ${fails.length}`);
if(fails.length){console.log('\n'+fails.join('\n')); process.exitCode=1;}
