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
await p.waitForTimeout(600);
await p.evaluate(()=>{[...document.querySelectorAll('.seg button')].find(x=>x.dataset.set==='after').click()});
await p.waitForTimeout(500);
const center = async (sel) => p.evaluate((s)=>{
  const t=document.querySelector(s); window.scrollBy(0,t.getBoundingClientRect().top-320);
}, sel);
await center('.if-field:first-child .if-trigger'); await p.waitForTimeout(400);

const SEN='.if-field:first-child .if-trigger';
const st = () => p.evaluate(()=>{
  const t=document.querySelector('.if-field:first-child .if-trigger');
  const pn=t.parentElement.querySelector('.if-panel');
  return { open: getComputedStyle(pn).display!=='none',
    selected:[...t.parentElement.querySelectorAll('.if-opt[aria-selected="true"]')].map(o=>o.dataset.id),
    badge:t.querySelector('.if-count').textContent.trim(),
    lbl:t.querySelector('.lbl').textContent.trim(),
    cards:document.querySelectorAll('.if-card').length,
    resultTotal: +(document.getElementById('total').textContent.match(/\d+/)||[0])[0],
    chips:document.querySelectorAll('.if-chip').length,
    total:document.getElementById('total').textContent.trim(),
    hasFoot: !!t.parentElement.querySelector('.if-panel-foot'),
    hasApply: !!t.parentElement.querySelector('.if-btn-done'),
    url: location.search };
});

chk('sem rodape de botoes no painel', !(await st()).hasFoot);
chk('sem botao Aplicar', !(await st()).hasApply);

await p.click(SEN); await p.waitForTimeout(400);
chk('painel abre', (await st()).open);

// AQUI: o comportamento pedido
await p.click('.if-field:first-child .if-opt[data-id="Júnior"]'); await p.waitForTimeout(450);
let s1 = await st();
chk('1a selecao MANTEM o painel aberto', s1.open, 'open='+s1.open);
chk('1a selecao aplica na hora', s1.resultTotal===24 && s1.cards===12, `total=${s1.resultTotal}, cards=${s1.cards} (Júnior tem 24 vagas, pagina mostra 12)`);
chk('1a selecao marca o item', s1.selected.join()==='Júnior', s1.selected.join());
chk('badge = 1', s1.badge==='1', s1.badge);
chk('rotulo permanece', s1.lbl==='Senioridade', s1.lbl);

await p.click('.if-field:first-child .if-opt[data-id="Pleno"]'); await p.waitForTimeout(450);
let s2 = await st();
chk('2a selecao MANTEM aberto', s2.open, 'open='+s2.open);
chk('2 selecionados', s2.selected.length===2, s2.selected.join());
chk('badge = 2', s2.badge==='2', s2.badge);
chk('acumula resultados', s2.resultTotal>s1.resultTotal, `total ${s1.resultTotal} -> ${s2.resultTotal}`);
chk('2 chips', s2.chips===2, String(s2.chips));

await p.click('.if-field:first-child .if-opt[data-id="Sênior"]'); await p.waitForTimeout(450);
let s3 = await st();
chk('3a selecao MANTEM aberto', s3.open, 'open='+s3.open);
chk('3 selecionados', s3.selected.length===3, s3.selected.join());
await p.screenshot({path:`${OUT}/x01-multi-open.png`});

// desmarcar tambem mantem aberto
await p.click('.if-field:first-child .if-opt[data-id="Pleno"]'); await p.waitForTimeout(450);
let s4 = await st();
chk('desmarcar MANTEM aberto', s4.open, 'open='+s4.open);
chk('desmarcar remove da selecao', s4.selected.length===2 && s4.selected.indexOf('Pleno')===-1, s4.selected.join());
chk('desmarcar reduz o total', s4.resultTotal < s3.resultTotal, `${s3.resultTotal} -> ${s4.resultTotal}`);

// clicar fora fecha
await p.mouse.click(200, 200); await p.waitForTimeout(450);
let s5 = await st();
chk('clique fora FECHA', !s5.open, 'open='+s5.open);
chk('clique fora preserva a selecao', s5.selected.length===2, s5.selected.join());
chk('URL mantem os filtros', /senioridade=/.test(s5.url), s5.url);

// Esc fecha
await p.click(SEN); await p.waitForTimeout(350);
await p.keyboard.press('Escape'); await p.waitForTimeout(350);
chk('Esc fecha', !(await st()).open);

// reclique no gatilho fecha
await p.click(SEN); await p.waitForTimeout(350);
chk('gatilho reabre', (await st()).open);
await p.click(SEN); await p.waitForTimeout(350);
chk('reclique no gatilho fecha', !(await st()).open);

// teclado: Espaco marca e mantem aberto
await p.evaluate(()=>document.querySelector('.if-field:first-child .if-trigger').focus());
await p.keyboard.press('ArrowDown'); await p.waitForTimeout(400);
chk('ArrowDown abre', (await st()).open);
await p.keyboard.press(' '); await p.waitForTimeout(400);
let k1 = await st();
chk('Espaco marca e MANTEM aberto', k1.open, 'open='+k1.open);
await p.keyboard.press('ArrowDown'); await p.keyboard.press(' '); await p.waitForTimeout(400);
let k2 = await st();
chk('2o Espaco marca e mantem aberto', k2.open, 'open='+k2.open);
chk('teclado acumula selecao', k2.selected.length !== k1.selected.length, `${k1.selected.length} -> ${k2.selected.length}`);

// Tab fecha e libera o foco
await p.keyboard.press('Tab'); await p.waitForTimeout(400);
chk('Tab fecha o painel', !(await st()).open);

// localidade: busca + multi selecao mantendo aberto
await center('.if-field:last-child .if-trigger'); await p.waitForTimeout(300);
await p.click('.if-field:last-child .if-trigger'); await p.waitForTimeout(450);
const locOpen = () => p.evaluate(()=>{
  const t=document.querySelector('.if-field:last-child .if-trigger');
  const pn=t.parentElement.querySelector('.if-panel');
  return { open:getComputedStyle(pn).display!=='none',
    sel:[...t.parentElement.querySelectorAll('.if-opt[aria-selected="true"]')].map(o=>o.dataset.id),
    hasSearch: t.parentElement.querySelector('.if-panel-search').classList.contains('on'),
    listMaxH: t.parentElement.querySelector('.if-list').style.maxHeight };
});
chk('localidade abre com busca', (await locOpen()).hasSearch);
await p.evaluate(()=>{[...document.querySelectorAll('.if-field:last-child .if-opt')].find(o=>o.dataset.id==='sp-osasco')?.click()});
await p.waitForTimeout(450);
let l1 = await locOpen();
chk('localidade: selecao mantem aberto', l1.open, 'open='+l1.open);
await p.evaluate(()=>{[...document.querySelectorAll('.if-field:last-child .if-opt')].find(o=>o.dataset.id==='sp-sao-paulo')?.click()});
await p.waitForTimeout(450);
let l2 = await locOpen();
chk('localidade: 2 selecoes, ainda aberto', l2.open && l2.sel.length===2, `open=${l2.open} sel=${l2.sel.join()}`);
chk('lista ganhou altura sem o rodape', parseInt(l2.listMaxH) > 120, l2.listMaxH);
await p.screenshot({path:`${OUT}/x02-loc-multi.png`});

// scroll da lista preservado ao marcar (nao recria a lista)
const scrollKept = await p.evaluate(async ()=>{
  const list=document.querySelector('.if-field:last-child .if-list');
  list.scrollTop = 60;
  const before=list.scrollTop;
  const opt=[...list.querySelectorAll('.if-opt')].find(o=>o.getBoundingClientRect().height>0);
  opt.click();
  await new Promise(r=>setTimeout(r,250));
  return { before, after: document.querySelector('.if-field:last-child .if-list').scrollTop };
});
chk('rolagem da lista preservada ao marcar', scrollKept.after===scrollKept.before, `${scrollKept.before} -> ${scrollKept.after}`);

// ANTES tambem deve manter aberto ao marcar (comportamento do site real)
await p.evaluate(()=>{[...document.querySelectorAll('.seg button')].find(x=>x.dataset.set==='before').click()});
await p.waitForTimeout(500);
await center('.if-field:first-child .if-trigger'); await p.waitForTimeout(300);
await p.click(SEN); await p.waitForTimeout(400);
const beforeOpen = () => p.evaluate(()=>{
  const t=document.querySelector('.if-field:first-child .if-trigger');
  return getComputedStyle(t.parentElement.querySelector('.if-panel')).visibility==='visible';
});
chk('antes: painel abre', await beforeOpen());
await p.evaluate(()=>{[...document.querySelectorAll('.if-field:first-child .if-opt')].find(o=>o.dataset.id==='Pleno')?.click()});
await p.waitForTimeout(450);
chk('antes: painel tambem fica aberto ao marcar', await beforeOpen());
chk('antes: rotulo virou o valor (bug preservado)', await p.evaluate(()=>
  document.querySelector('.if-field:first-child .if-trigger .lbl').textContent.trim()==='Pleno'));

// rodape sem o paragrafo removido
chk('rodape sem o paragrafo de metodo', await p.evaluate(()=>
  !/HTML\s+público de/.test(document.querySelector('footer').textContent)));
chk('rodape mantem a assinatura', await p.evaluate(()=>
  /Pedro/.test(document.querySelector('footer').textContent)));

// zero travessoes no texto renderizado
const dashes = await p.evaluate(()=>{
  const t=document.body.innerText;
  const i=t.indexOf('—');
  return { count:(t.match(/—/g)||[]).length, ctx: i>=0 ? t.slice(Math.max(0,i-40),i+40) : null };
});
chk('nenhum travessao no texto visivel', dashes.count===0, dashes.ctx||'');

chk('nenhum erro de console', errs.length===0, errs.slice(0,3).join(' | '));
await b.close();
console.log(ok.join('\n'));
console.log('\n'+'='.repeat(56));
console.log(`PASS ${ok.length} / FAIL ${fails.length}`);
if(fails.length){console.log('\n'+fails.join('\n')); process.exitCode=1;}
