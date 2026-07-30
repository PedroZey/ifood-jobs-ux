import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const fails = [], ok = [];
const chk = (n, c, d) => { (c ? ok : fails).push(`${c ? 'PASS' : 'FAIL'} ${n}${d ? ' :: ' + d : ''}`); };

const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await p.goto(PAGE, { waitUntil: 'load' });
await p.waitForTimeout(700);
await p.evaluate(() => document.getElementById('demo').scrollIntoView({ block: 'start' }));
await p.waitForTimeout(500);

const tipInfo = () => p.evaluate(() => {
  const btn = document.querySelector('.if-sort');
  const tip = btn.querySelector('.if-tip');
  const res = document.getElementById('results');
  const cs = getComputedStyle(tip);
  const tr = tip.getBoundingClientRect(), br = btn.getBoundingClientRect(), rr = res.getBoundingClientRect();
  const cut = Math.max(0, rr.top - tr.top);
  return { visible: cs.visibility === 'visible' && cs.opacity !== '0', pos: cs.position,
    text: tip.textContent.trim(), width: Math.round(tr.width), height: Math.round(tr.height),
    tipTop: Math.round(tr.top), tipBottom: Math.round(tr.bottom),
    btnTop: Math.round(br.top), btnBottom: Math.round(br.bottom),
    resultsTop: Math.round(rr.top), resultsOverflow: getComputedStyle(res).overflow,
    cutPx: Math.round(cut), above: tr.bottom <= br.top, below: tr.top >= br.bottom,
    inViewport: tr.top >= 0 && tr.bottom <= window.innerHeight,
    textFullyVisible: tr.top >= rr.top || getComputedStyle(res).overflow === 'visible' };
});

// ═══ ANTES: bug reproduzido ═══
chk('antes: icone sem texto ao lado', await p.evaluate(() => {
  const b = document.querySelector('.if-sort');
  return b.innerText.trim() === '' || b.innerText.trim() === 'Ordem alfabética';
}), await p.evaluate(() => JSON.stringify(document.querySelector('.if-sort').innerText)));
chk('antes: results tem overflow hidden', (await tipInfo()).resultsOverflow === 'hidden', (await tipInfo()).resultsOverflow);

let t = await tipInfo();
chk('antes: tooltip oculto sem hover', !t.visible);

await p.hover('.if-sort');
await p.waitForTimeout(500);
t = await tipInfo();
chk('antes: tooltip aparece no hover', t.visible);
chk('antes: tooltip absolute', t.pos === 'absolute', t.pos);
chk('antes: tooltip sobe acima do botao', t.above, `tipBottom=${t.tipBottom} btnTop=${t.btnTop}`);
chk('antes: tooltip CORTADO pelo clipper (bug)', t.cutPx > 0, `${t.cutPx}px cortados`);
chk('antes: corte engole ~30px como no site', t.cutPx >= 20 && t.cutPx <= 40, `${t.cutPx}px`);
chk('antes: largura fixa 160px', t.width === 160, `${t.width}px`);
await p.screenshot({ path: `${OUT}/w01-tip-before.png` });
await p.screenshot({ path: `${OUT}/w01-tip-before-crop.png`, clip: { x: 1000, y: Math.max(0, t.tipTop - 60), width: 440, height: 200 } });

// aria antes
const ariaBefore = await p.evaluate(() => [...document.querySelectorAll('.if-sort')].map(b => ({
  label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed') })));
chk('antes: aria-label em ingles', /ascending/.test(ariaBefore[0].label), ariaBefore[0].label);
chk('antes: sem aria-pressed', ariaBefore[0].pressed === null, String(ariaBefore[0].pressed));

// antes: tooltip nao aparece no foco (teclado)
await p.mouse.move(10, 10); await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('.if-sort').focus());
await p.waitForTimeout(400);
t = await tipInfo();
chk('antes: tooltip invisivel no foco por teclado (bug)', !t.visible, `visible=${t.visible}`);

// ═══ DEPOIS: corrigido ═══
await p.click('.seg button[data-set="after"]');
await p.waitForTimeout(500);
await p.evaluate(() => document.getElementById('demo').scrollIntoView({ block: 'start' }));
await p.waitForTimeout(400);

chk('depois: results overflow visible', (await tipInfo()).resultsOverflow === 'visible', (await tipInfo()).resultsOverflow);
chk('depois: icone continua sem texto (mantido)', await p.evaluate(() => {
  const b = document.querySelector('.if-sort');
  const label = b.querySelector('.if-sort-label');
  return !label && !!b.querySelector('svg');
}));

t = await tipInfo();
chk('depois: tooltip oculto sem hover', !t.visible);

await p.hover('.if-sort');
await p.waitForTimeout(500);
t = await tipInfo();
chk('depois: tooltip aparece no hover', t.visible);
chk('depois: tooltip fixed', t.pos === 'fixed', t.pos);
chk('depois: tooltip NAO cortado', t.cutPx === 0, `${t.cutPx}px`);
chk('depois: abre para baixo', t.below, `tipTop=${t.tipTop} btnBottom=${t.btnBottom}`);
chk('depois: dentro da viewport', t.inViewport);
chk('depois: largura pelo conteudo', t.width < 160 && t.width > 80, `${t.width}px`);
chk('depois: texto correto', t.text === 'Ordem alfabética', t.text);
await p.screenshot({ path: `${OUT}/w02-tip-after.png` });
await p.screenshot({ path: `${OUT}/w02-tip-after-crop.png`, clip: { x: 1000, y: Math.max(0, t.btnTop - 40), width: 440, height: 200 } });

// depois: aparece no foco por teclado
await p.mouse.move(10, 10); await p.waitForTimeout(400);
t = await tipInfo();
chk('depois: esconde ao sair o mouse', !t.visible);
await p.evaluate(() => document.querySelector('.if-sort').focus());
await p.waitForTimeout(400);
t = await tipInfo();
chk('depois: tooltip APARECE no foco por teclado', t.visible, `visible=${t.visible}`);
chk('depois: no foco tambem nao eh cortado', t.cutPx === 0, `${t.cutPx}px`);
await p.evaluate(() => document.querySelector('.if-sort').blur());
await p.waitForTimeout(300);
chk('depois: esconde no blur', !(await tipInfo()).visible);

// depois: aria
const ariaAfter = await p.evaluate(() => [...document.querySelectorAll('.if-sort')].map(b => ({
  label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'),
  tipHidden: b.querySelector('.if-tip').getAttribute('aria-hidden'),
  tipRole: b.querySelector('.if-tip').getAttribute('role') })));
chk('depois: aria-label PT-BR', /alfab/i.test(ariaAfter[0].label) && !/ascending/.test(ariaAfter[0].label), ariaAfter[0].label);
chk('depois: aria-pressed refletindo estado', ariaAfter[1].pressed === 'true' && ariaAfter[0].pressed === 'false', `${ariaAfter[0].pressed}/${ariaAfter[1].pressed}`);
chk('depois: tooltip aria-hidden (nao duplica nome)', ariaAfter[0].tipHidden === 'true');

// clique alterna ordenacao e mantem tooltip funcional
await p.click('.if-sort'); await p.waitForTimeout(500);
const afterClick = await p.evaluate(() => ({
  pressed: [...document.querySelectorAll('.if-sort')].map(b => b.getAttribute('aria-pressed')),
  first: document.querySelector('.if-card .ttl')?.textContent.trim().slice(0, 30) }));
chk('depois: clique alterna aria-pressed', afterClick.pressed[0] === 'true' && afterClick.pressed[1] === 'false', afterClick.pressed.join('/'));
await p.hover('.if-sort'); await p.waitForTimeout(400);
chk('depois: tooltip ainda funciona apos re-render', (await tipInfo()).visible);

// tooltip acompanha rolagem (fixed precisa disso)
const beforeScroll = await tipInfo();
await p.mouse.wheel(0, 200); await p.waitForTimeout(500);
const afterScroll = await p.evaluate(() => {
  const btn = document.querySelector('.if-sort');
  const tip = btn.querySelector('.if-tip');
  const tr = tip.getBoundingClientRect(), br = btn.getBoundingClientRect();
  return { gap: Math.round(tr.top - br.bottom), visible: getComputedStyle(tip).opacity !== '0' };
});
chk('depois: tooltip acompanha a rolagem', !afterScroll.visible || Math.abs(afterScroll.gap - 10) < 6, `gap=${afterScroll.gap}`);

// segundo botao nao sai da tela
await p.evaluate(() => document.getElementById('demo').scrollIntoView({ block: 'start' }));
await p.waitForTimeout(400);
const btns = await p.$$('.if-sort');
await btns[1].hover(); await p.waitForTimeout(500);
const second = await p.evaluate(() => {
  const tip = document.querySelectorAll('.if-sort')[1].querySelector('.if-tip');
  const r = tip.getBoundingClientRect();
  return { right: Math.round(r.right), vw: window.innerWidth, offscreen: Math.round(r.right - window.innerWidth),
    text: tip.textContent.trim(), visible: getComputedStyle(tip).opacity !== '0' };
});
chk('depois: 2o tooltip dentro da tela', second.offscreen <= 0, `${second.right}/${second.vw}`);
chk('depois: 2o tooltip com texto certo', second.text === 'Mais recentes', second.text);

// mobile: tooltip nao deve estourar
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(500);
await p.evaluate(() => document.getElementById('demo').scrollIntoView({ block: 'start' }));
await p.waitForTimeout(400);
const mb = await p.$$('.if-sort');
await mb[1].hover(); await p.waitForTimeout(500);
const mob = await p.evaluate(() => {
  const tip = document.querySelectorAll('.if-sort')[1].querySelector('.if-tip');
  const r = tip.getBoundingClientRect();
  return { left: Math.round(r.left), right: Math.round(r.right), vw: window.innerWidth,
    inside: r.left >= 0 && r.right <= window.innerWidth };
});
chk('mobile: tooltip dentro da tela', mob.inside, `${mob.left}..${mob.right} / ${mob.vw}`);
await p.screenshot({ path: `${OUT}/w03-tip-mobile.png` });

for (const w of [1440, 900, 620, 390]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.waitForTimeout(350);
  const oh = await p.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
  chk(`sem scroll horizontal @${w}`, oh.s <= oh.c + 1, `${oh.s}/${oh.c}`);
}

chk('nenhum erro de console', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close();
console.log(ok.join('\n'));
console.log('\n' + '='.repeat(56));
console.log(`PASS ${ok.length} / FAIL ${fails.length}`);
if (fails.length) { console.log('\n' + fails.join('\n')); process.exitCode = 1; }
