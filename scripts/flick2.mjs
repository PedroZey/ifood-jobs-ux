import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const fails=[], ok=[];
const chk=(n,c,d)=>{(c?ok:fails).push(`${c?'PASS':'FAIL'} ${n}${d?' :: '+d:''}`)};
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(PAGE,{waitUntil:'load'});
await p.waitForTimeout(700);
await p.evaluate(()=>{[...document.querySelectorAll('.seg button')].find(x=>x.dataset.set==='after').click()});
await p.waitForTimeout(500);
await p.evaluate(()=>document.getElementById('pager').scrollIntoView({block:'center'}));
await p.waitForTimeout(500);

// amostra o scroll durante a troca, em cada frame
const run = (label) => p.evaluate(async () => {
  const samples = [];
  let running = true;
  const tick = () => { if (!running) return;
    samples.push(Math.round(scrollY)); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const pagerBefore = document.getElementById('pager').getBoundingClientRect().top;
  const next = [...document.querySelectorAll('.if-page.nav')].pop();
  next.click();
  await new Promise(r => setTimeout(r, 900));
  running = false;
  const pagerAfter = document.getElementById('pager').getBoundingClientRect().top;
  return { samples, pagerBefore: Math.round(pagerBefore), pagerAfter: Math.round(pagerAfter),
    pagerVisible: (()=>{const r=document.getElementById('pager').getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight;})(),
    page: document.querySelector('.if-page.current')?.textContent.trim(),
    focused: document.activeElement.className + '|' + document.activeElement.getAttribute('aria-label'),
    cards: document.querySelectorAll('.if-card').length };
});

const r1 = await run();
const ys = r1.samples;
const moving = ys.filter((y,i)=>i>0 && y!==ys[i-1]).length;
console.log(`p1->p2: scrollY ${ys[0]} -> ${ys[ys.length-1]}, frames em movimento: ${moving}`);
chk('paginador nao se move na tela', Math.abs(r1.pagerAfter - r1.pagerBefore) <= 2, `${r1.pagerBefore} -> ${r1.pagerAfter}`);
chk('paginador continua visivel', r1.pagerVisible);
chk('sem animacao de rolagem', moving <= 1, `${moving} frames em movimento`);
chk('trocou de pagina', r1.page === '2', String(r1.page));
chk('foco fica no botao "proxima"', /Próxima página/.test(r1.focused||''), r1.focused);

// avanca varias vezes seguidas com Enter, sem tocar no mouse
const chain = await p.evaluate(async () => {
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const el = document.activeElement;
    if (!el || !el.classList.contains('if-page')) break;
    el.click();
    await new Promise(r => setTimeout(r, 220));
    seen.push(document.querySelector('.if-page.current')?.textContent.trim());
  }
  const r = document.getElementById('pager').getBoundingClientRect();
  return { seen, stillVisible: r.top >= 0 && r.bottom <= innerHeight,
    focused: document.activeElement.getAttribute('aria-label') };
});
chk('avanca em sequencia pelo foco', chain.seen.join(',') === '3,4,5,6', chain.seen.join(','));
chk('paginador visivel apos 4 trocas', chain.stillVisible);

// caso pior: penultima -> ultima, altura do grid cai de 1301 para 347
await p.evaluate(()=>document.getElementById('pager').scrollIntoView({block:'center'}));
await p.waitForTimeout(400);
const worst = await p.evaluate(async () => {
  const pager = document.getElementById('pager');
  const before = pager.getBoundingClientRect().top;
  const gh0 = Math.round(document.getElementById('grid').getBoundingClientRect().height);
  const last = [...document.querySelectorAll('.if-page:not(.nav):not(.gap)')].pop();
  last.click();
  await new Promise(r => setTimeout(r, 500));
  const after = pager.getBoundingClientRect().top;
  const gh1 = Math.round(document.getElementById('grid').getBoundingClientRect().height);
  const r = pager.getBoundingClientRect();
  return { before: Math.round(before), after: Math.round(after), gh0, gh1,
    visible: r.top >= 0 && r.bottom <= innerHeight,
    page: document.querySelector('.if-page.current')?.textContent.trim(),
    focused: document.activeElement.className };
});
console.log(`ultima pagina: grid ${worst.gh0} -> ${worst.gh1}px`);
chk('paginador parado mesmo com grid encurtando 954px', Math.abs(worst.after - worst.before) <= 2, `${worst.before} -> ${worst.after}`);
chk('paginador visivel na ultima pagina', worst.visible);
chk('foi pra ultima pagina', worst.page === '8', String(worst.page));
chk('foco vai pra pagina atual quando "proxima" desabilita', /current/.test(worst.focused||''), worst.focused);

// voltar tambem nao salta
const back = await p.evaluate(async () => {
  const pager = document.getElementById('pager');
  const before = pager.getBoundingClientRect().top;
  pager.querySelectorAll('.if-page.nav')[0].click();
  await new Promise(r => setTimeout(r, 400));
  return { delta: Math.round(pager.getBoundingClientRect().top - before),
    page: document.querySelector('.if-page.current')?.textContent.trim(),
    focused: document.activeElement.getAttribute('aria-label') };
});
chk('voltar nao salta', Math.abs(back.delta) <= 2, `${back.delta}px`);
chk('voltar foca "anterior"', /anterior/i.test(back.focused||''), back.focused);

// clicar na pagina atual nao faz nada
const same = await p.evaluate(async () => {
  const y0 = scrollY;
  const cur = document.querySelector('.if-page.current');
  cur.click();
  await new Promise(r => setTimeout(r, 250));
  return { moved: Math.abs(scrollY - y0) };
});
chk('clicar na pagina atual nao move a tela', same.moved === 0, `${same.moved}px`);

// aria-live continua avisando (era o motivo de rolar)
const live = await p.evaluate(()=>({
  sr: document.getElementById('srStatus').textContent.trim(),
  live: document.getElementById('srStatus').getAttribute('aria-live') }));
chk('aria-live anuncia a pagina', /página \d+ de \d+/.test(live.sr) && live.live==='polite', live.sr);

// reduced motion nao muda nada (nao ha mais animacao)
await p.emulateMedia({ reducedMotion: 'reduce' });
await p.reload({waitUntil:'load'}); await p.waitForTimeout(600);
await p.evaluate(()=>{[...document.querySelectorAll('.seg button')].find(x=>x.dataset.set==='after').click()});
await p.waitForTimeout(400);
await p.evaluate(()=>document.getElementById('pager').scrollIntoView({block:'center'}));
await p.waitForTimeout(400);
const rm = await p.evaluate(async () => {
  const pager = document.getElementById('pager');
  const before = pager.getBoundingClientRect().top;
  [...document.querySelectorAll('.if-page.nav')].pop().click();
  await new Promise(r => setTimeout(r, 400));
  return Math.round(pager.getBoundingClientRect().top - before);
});
chk('estavel com prefers-reduced-motion', Math.abs(rm) <= 2, `${rm}px`);

chk('nenhum erro de console', errs.length===0, errs.slice(0,3).join(' | '));
await b.close();
console.log('');
console.log(ok.join('\n'));
console.log('\n'+'='.repeat(52));
console.log(`PASS ${ok.length} / FAIL ${fails.length}`);
if(fails.length){console.log('\n'+fails.join('\n')); process.exitCode=1;}
