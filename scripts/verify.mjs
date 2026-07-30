import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const ok = [];
const chk = (name, cond, detail) => { (cond ? ok : fails).push(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`); };

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.goto(PAGE, { waitUntil: 'load' });
await page.waitForTimeout(700);

const SEN = '.if-field:first-child .if-trigger';
const panelState = () => page.evaluate(() => {
  const t = document.querySelector('.if-field:first-child .if-trigger');
  const p = t.parentElement.querySelector('.if-panel');
  const cs = getComputedStyle(p);
  const r = p.getBoundingClientRect();
  return { open: cs.display !== 'none' && cs.visibility !== 'hidden',
    pos: cs.position, expanded: t.getAttribute('aria-expanded'), role: t.getAttribute('role'),
    rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
});

// ═══ MODO ANTES ═══
chk('modo inicial = before', await page.evaluate(() => document.getElementById('stage').dataset.mode === 'before'));
let s = await panelState();
chk('antes: painel fechado no load', !s.open);
chk('antes: painel absolute', s.pos === 'absolute', s.pos);

await page.click(SEN); await page.waitForTimeout(350);
s = await panelState();
chk('antes: 1o clique abre', s.open);

// o bug central: reclique nao fecha
await page.click(SEN + ' .lbl'); await page.waitForTimeout(350);
s = await panelState();
chk('antes: 2o clique no rotulo NAO fecha (bug reproduzido)', s.open === true, 'open=' + s.open);

// a seta fecha
await page.click(SEN + ' .arw'); await page.waitForTimeout(350);
s = await panelState();
chk('antes: seta fecha (assimetria reproduzida)', s.open === false, 'open=' + s.open);

// clipping real
await page.click(SEN); await page.waitForTimeout(350);
const clipInfo = await page.evaluate(() => {
  const ul = document.querySelector('.if-field:first-child .if-list');
  const clip = document.getElementById('clip');
  const ur = ul.getBoundingClientRect(), cr = clip.getBoundingClientRect();
  const visible = [...ul.querySelectorAll('.if-opt')].filter(li => {
    const r = li.getBoundingClientRect();
    return r.bottom <= cr.bottom + 0.5 && r.top >= cr.top && r.height > 0;
  }).length;
  return { clipOverflow: getComputedStyle(clip).overflow, ulMaxH: getComputedStyle(ul).maxHeight,
    ulScrollH: ul.scrollHeight, ulClientH: ul.clientHeight,
    cutPx: Math.round(ur.bottom - cr.bottom), totalOpts: ul.querySelectorAll('.if-opt').length,
    fullyVisibleOpts: visible };
});
chk('antes: clipper com overflow hidden', clipInfo.clipOverflow === 'hidden', clipInfo.clipOverflow);
chk('antes: ul travado em 160px', clipInfo.ulMaxH === '160px', clipInfo.ulMaxH);
chk('antes: ul tem overflow de conteudo', clipInfo.ulScrollH > clipInfo.ulClientH, `${clipInfo.ulScrollH} > ${clipInfo.ulClientH}`);
chk('antes: painel eh cortado pelo clipper', clipInfo.cutPx > 0, `${clipInfo.cutPx}px cortados`);
chk('antes: poucas opcoes totalmente visiveis', clipInfo.fullyVisibleOpts <= 2, `${clipInfo.fullyVisibleOpts}/${clipInfo.totalOpts}`);
await page.screenshot({ path: `${OUT}/v01-before-open.png` });

// senioridade fora de ordem
const senOrderBefore = await page.evaluate(() => [...document.querySelectorAll('.if-field:first-child .if-opt .txt')].map(t => t.textContent.trim()));
chk('antes: senioridade fora de ordem', senOrderBefore[0] === 'Pleno' && senOrderBefore[2] === 'Júnior', senOrderBefore.join('|'));

// teclado morto no antes
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(500);
await page.focus(SEN); await page.waitForTimeout(300);
s = await panelState();
chk('antes: onFocus abre sem intencao (bug F-06)', s.open === true, 'open=' + s.open);

// rotulo virou value
await page.evaluate(() => [...document.querySelectorAll('.if-field:first-child .if-opt')].find(o => o.dataset.id === 'Pleno')?.click());
await page.waitForTimeout(400);
const lblBefore = await page.evaluate(() => document.querySelector('.if-field:first-child .if-trigger .lbl').textContent.trim());
chk('antes: rotulo sobrescrito pelo valor (bug F-07)', lblBefore === 'Pleno', `lbl="${lblBefore}"`);

// sem contador / chips no antes
const noFeedback = await page.evaluate(() => ({
  total: document.getElementById('total').textContent.trim(),
  chips: document.getElementById('applied').classList.contains('on'),
  sr: document.getElementById('srStatus').textContent.trim(),
  sortAriaLabel: document.querySelector('.if-sort').getAttribute('aria-label'),
  sortPressed: document.querySelector('.if-sort').getAttribute('aria-pressed'),
}));
chk('antes: sem contador de resultados', noFeedback.total === '', `"${noFeedback.total}"`);
chk('antes: sem chips', noFeedback.chips === false);
chk('antes: aria-label da ordenacao em ingles', /ascending/.test(noFeedback.sortAriaLabel), noFeedback.sortAriaLabel);
chk('antes: ordenacao sem aria-pressed', noFeedback.sortPressed === null, String(noFeedback.sortPressed));
chk('antes: filtro reduz cards', await page.evaluate(() => document.querySelectorAll('.if-card').length) < 9);
chk('antes: card com ul de tags vazio', await page.evaluate(() => {
  const u = document.querySelector('.if-card .tags'); return u && u.children.length === 0;
}));

// ═══ MODO DEPOIS ═══
await page.click('.seg button[data-set="after"]'); await page.waitForTimeout(500);
chk('depois: modo trocou', await page.evaluate(() => document.getElementById('stage').dataset.mode === 'after'));

s = await panelState();
chk('depois: painel fechado ao trocar', !s.open);
chk('depois: gatilho tem role=combobox', s.role === 'combobox', String(s.role));
chk('depois: aria-expanded=false', s.expanded === 'false', String(s.expanded));

await page.click(SEN); await page.waitForTimeout(350);
s = await panelState();
chk('depois: 1o clique abre', s.open);
chk('depois: aria-expanded=true', s.expanded === 'true', String(s.expanded));
chk('depois: painel eh position fixed', s.pos === 'fixed', s.pos);

// nao cortado
const afterClip = await page.evaluate(() => {
  const ul = document.querySelector('.if-field:first-child .if-list');
  const clip = document.getElementById('clip');
  const cr = clip.getBoundingClientRect();
  const opts = [...ul.querySelectorAll('.if-opt')];
  const fully = opts.filter(li => {
    const r = li.getBoundingClientRect();
    return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
  }).length;
  const p = ul.closest('.if-panel').getBoundingClientRect();
  return { total: opts.length, fully, panelBottom: Math.round(p.bottom),
    clipBottom: Math.round(cr.bottom), viewportH: window.innerHeight,
    escapesClipper: p.bottom > cr.bottom };
});
chk('depois: TODAS as opcoes visiveis', afterClip.fully === afterClip.total, `${afterClip.fully}/${afterClip.total}`);
chk('depois: painel passa da borda do clipper sem ser cortado', afterClip.escapesClipper, `painel ${afterClip.panelBottom} > clip ${afterClip.clipBottom}`);
chk('depois: painel dentro da viewport', afterClip.panelBottom <= afterClip.viewportH, `${afterClip.panelBottom} <= ${afterClip.viewportH}`);
await page.screenshot({ path: `${OUT}/v02-after-open.png` });

// reclique fecha
await page.click(SEN); await page.waitForTimeout(350);
s = await panelState();
chk('depois: reclique FECHA (F-02 corrigido)', s.open === false, 'open=' + s.open);

// senioridade ordenada
await page.click(SEN); await page.waitForTimeout(300);
const senAfter = await page.evaluate(() => [...document.querySelectorAll('.if-field:first-child .if-opt .txt')].map(t => t.textContent.trim()));
chk('depois: senioridade em ordem de carreira', senAfter[0] === 'Júnior' && senAfter[1] === 'Pleno' && senAfter[2] === 'Sênior', senAfter.join('|'));

// listbox roles
const roles = await page.evaluate(() => {
  const ul = document.querySelector('.if-field:first-child .if-list');
  return { listRole: ul.getAttribute('role'), multi: ul.getAttribute('aria-multiselectable'),
    optRole: ul.querySelector('.if-opt')?.getAttribute('role'),
    optSel: ul.querySelector('.if-opt')?.getAttribute('aria-selected') };
});
chk('depois: ul role=listbox', roles.listRole === 'listbox', String(roles.listRole));
chk('depois: aria-multiselectable', roles.multi === 'true');
chk('depois: itens role=option', roles.optRole === 'option', String(roles.optRole));
chk('depois: itens aria-selected', roles.optSel === 'false', String(roles.optSel));

// teclado: Escape fecha e devolve foco
await page.keyboard.press('Escape'); await page.waitForTimeout(350);
s = await panelState();
const focusBack = await page.evaluate(() => document.activeElement.classList.contains('if-trigger'));
chk('depois: Escape fecha', s.open === false);
chk('depois: Escape devolve foco ao gatilho', focusBack);

// teclado: ArrowDown abre e navega
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400);
s = await panelState();
chk('depois: ArrowDown abre', s.open === true);
let cur = await page.evaluate(() => document.querySelector('.if-field:first-child .if-opt.cursor')?.dataset.id);
chk('depois: cursor no 1o item', cur === 'Júnior', String(cur));
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
cur = await page.evaluate(() => document.querySelector('.if-field:first-child .if-opt.cursor')?.dataset.id);
chk('depois: ArrowDown move cursor', cur === 'Pleno', String(cur));
await page.keyboard.press('End'); await page.waitForTimeout(250);
cur = await page.evaluate(() => document.querySelector('.if-field:first-child .if-opt.cursor')?.dataset.id);
chk('depois: End vai ao ultimo', cur === 'Gerente', String(cur));
await page.keyboard.press('Home'); await page.waitForTimeout(250);
await page.keyboard.press(' '); await page.waitForTimeout(450);
const kbSel = await page.evaluate(() => ({
  selected: [...document.querySelectorAll('.if-field:first-child .if-opt[aria-selected="true"]')].map(o => o.dataset.id),
  badge: document.querySelector('.if-field:first-child .if-count').textContent.trim(),
  lbl: document.querySelector('.if-field:first-child .if-trigger .lbl').textContent.trim(),
}));
chk('depois: Espaco marca a opcao', kbSel.selected.length === 1 && kbSel.selected[0] === 'Júnior', kbSel.selected.join('|'));
chk('depois: rotulo PERMANECE (F-07 corrigido)', kbSel.lbl === 'Senioridade', `lbl="${kbSel.lbl}"`);
chk('depois: badge mostra contagem', kbSel.badge === '1', kbSel.badge);

// contador, chips, aria-live, URL
const feedback = await page.evaluate(() => ({
  total: document.getElementById('total').textContent.trim(),
  sr: document.getElementById('srStatus').textContent.trim(),
  srLive: document.getElementById('srStatus').getAttribute('aria-live'),
  chipsOn: document.getElementById('applied').classList.contains('on'),
  chipCount: document.querySelectorAll('.if-chip').length,
  url: location.search,
  cards: document.querySelectorAll('.if-card').length,
}));
chk('depois: contador visivel', /vaga/.test(feedback.total), feedback.total);
chk('depois: aria-live anuncia', /vaga/.test(feedback.sr) && feedback.srLive === 'polite', `${feedback.sr} / ${feedback.srLive}`);
chk('depois: chips aparecem', feedback.chipsOn && feedback.chipCount === 1, `${feedback.chipCount} chips`);
chk('depois: URL sincronizada', /senioridade=/.test(feedback.url), feedback.url || '(vazia)');
// com paginação, cards na tela = min(total, 12), então compara com o total do contador
const totalNum = +(feedback.total.match(/\d+/) || [0])[0];
chk('depois: contador bate com a pagina', feedback.cards === Math.min(totalNum, 12), `total=${totalNum}, cards=${feedback.cards}`);
await page.screenshot({ path: `${OUT}/v03-after-filtered.png` });

// chip remove
await page.click('.if-chip button'); await page.waitForTimeout(400);
const afterChip = await page.evaluate(() => ({
  chips: document.querySelectorAll('.if-chip').length,
  cards: document.querySelectorAll('.if-card').length,
  total: document.getElementById('total').textContent.trim(),
  url: location.search,
}));
chk('depois: chip remove o filtro', afterChip.chips === 0 && /85 vagas/.test(afterChip.total), `${afterChip.chips} chips, total="${afterChip.total.replace(/\n/g,' ')}"`);
chk('depois: URL limpa ao remover', !/senioridade=/.test(afterChip.url), afterChip.url || '(vazia)');

// localidade: dedup + busca
await page.click('.if-field:last-child .if-trigger'); await page.waitForTimeout(400);
const loc = await page.evaluate(() => {
  const f = document.querySelector('.if-field:last-child');
  const opts = [...f.querySelectorAll('.if-opt .txt')].map(t => t.textContent.trim());
  return { count: opts.length, searchOn: f.querySelector('.if-panel-search').classList.contains('on'),
    osasco: opts.filter(o => /Osasco/.test(o)).length,
    sp: opts.filter(o => /^São Paulo, SP/.test(o)).length,
    groups: f.querySelectorAll('.if-group').length, sample: opts.slice(0, 4) };
});
chk('depois: localidade deduplicada', loc.osasco === 1 && loc.sp === 1, `Osasco x${loc.osasco}, SP x${loc.sp}`);
chk('depois: menos opcoes que as 32 sujas', loc.count < 32, `${loc.count} opcoes`);
chk('depois: busca ativada em lista longa', loc.searchOn);
chk('depois: opcoes agrupadas', loc.groups >= 4, `${loc.groups} grupos`);

await page.fill('.if-field:last-child .if-panel-search input', 'osas'); await page.waitForTimeout(400);
const searched = await page.evaluate(() => [...document.querySelectorAll('.if-field:last-child .if-opt .txt')].map(t => t.textContent.trim()));
chk('depois: busca filtra', searched.length === 1 && /Osasco/.test(searched[0]), searched.join('|'));

await page.fill('.if-field:last-child .if-panel-search input', 'zzz'); await page.waitForTimeout(350);
chk('depois: estado vazio na busca', await page.evaluate(() => !!document.querySelector('.if-field:last-child .if-empty')));

// exclusao mutua
await page.fill('.if-field:last-child .if-panel-search input', ''); await page.waitForTimeout(200);
await page.click(SEN); await page.waitForTimeout(400);
const mutual = await page.evaluate(() => [...document.querySelectorAll('.if-panel')].map(p => getComputedStyle(p).display !== 'none'));
chk('depois: so um painel aberto', mutual.filter(Boolean).length === 1, mutual.join(','));

// ordenacao
await page.keyboard.press('Escape'); await page.waitForTimeout(250);
const sortAfter = await page.evaluate(() => [...document.querySelectorAll('.if-sort')].map(b => ({
  label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'),
  visible: b.querySelector('.if-sort-label')?.textContent.trim() })));
chk('depois: ordenacao com rotulo PT-BR', /alfab/i.test(sortAfter[0].label) && !/ascending/.test(sortAfter[0].label), sortAfter[0].label);
chk('depois: ordenacao com aria-pressed', sortAfter[1].pressed === 'true' && sortAfter[0].pressed === 'false', `${sortAfter[0].pressed}/${sortAfter[1].pressed}`);
chk('depois: ordenacao mantem so o icone', !sortAfter[0].visible, 'sem texto ao lado');
chk('depois: ordenacao com tooltip corrigido', await page.evaluate(() => {
  const t = document.querySelector('.if-sort .if-tip');
  return !!t && getComputedStyle(t).position === 'fixed';
}));

await page.click('.if-sort'); await page.waitForTimeout(400);
const sorted = await page.evaluate(() => ({
  pressed: [...document.querySelectorAll('.if-sort')].map(b => b.getAttribute('aria-pressed')),
  first: document.querySelector('.if-card .ttl')?.textContent.trim(),
}));
chk('depois: alterna ordenacao', sorted.pressed[0] === 'true' && sorted.pressed[1] === 'false', sorted.pressed.join('/'));
chk('depois: ordena alfabeticamente', /^Analista Contábil/.test(sorted.first), sorted.first);

// card enriquecido
const cardAfter = await page.evaluate(() => {
  const c = document.querySelector('.if-card');
  return { tags: [...c.querySelectorAll('.tags li')].map(t => t.textContent.trim()),
    when: c.querySelector('.when')?.textContent.trim(),
    whenVisible: c.querySelector('.when') ? getComputedStyle(c.querySelector('.when')).display !== 'none' : false,
    ariaLabel: c.querySelector('a').getAttribute('aria-label'),
    loc: c.querySelector('.loc').textContent.trim() };
});
chk('depois: card com tags no slot que existia vazio', cardAfter.tags.length === 2, cardAfter.tags.join('|'));
chk('depois: card sem data de publicacao (removida a pedido)', !cardAfter.when, String(cardAfter.when));
chk('depois: link com aria-label descritivo', cardAfter.ariaLabel && cardAfter.ariaLabel.length > 30, (cardAfter.ariaLabel||'').slice(0,60));
chk('depois: localidade normalizada no card', !/Brazil/.test(cardAfter.loc), cardAfter.loc);

// estado vazio
await page.click('.if-field:last-child .if-trigger'); await page.waitForTimeout(300);
await page.evaluate(() => [...document.querySelectorAll('.if-field:last-child .if-opt')].find(o => o.dataset.id === 'ba-salvador')?.click());
await page.waitForTimeout(400);
await page.click(SEN); await page.waitForTimeout(300);
await page.evaluate(() => [...document.querySelectorAll('.if-field:first-child .if-opt')].find(o => o.dataset.id === 'Gerente')?.click());
await page.waitForTimeout(500);
const empty = await page.evaluate(() => ({
  total: document.getElementById('total').textContent.trim(),
  msg: document.querySelector('.if-grid li')?.textContent.trim().slice(0, 40),
  url: location.search }));
chk('depois: estado vazio com mensagem util', /Nenhuma vaga/.test(empty.msg || ''), empty.msg);
chk('depois: URL com dois filtros', /senioridade=/.test(empty.url) && /local=/.test(empty.url), empty.url);
await page.screenshot({ path: `${OUT}/v04-after-empty.png` });

// ═══ MOBILE: bottom sheet ═══
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(600);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(600);
await page.click('.seg button[data-set="after"]'); await page.waitForTimeout(400);
await page.click(SEN); await page.waitForTimeout(500);
const sheet = await page.evaluate(() => {
  const p = document.querySelector('.if-field:first-child .if-panel');
  const r = p.getBoundingClientRect(), cs = getComputedStyle(p);
  const opts = [...p.querySelectorAll('.if-opt')];
  const fully = opts.filter(li => { const b = li.getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= innerHeight; }).length;
  const minH = Math.min(...opts.map(o => o.getBoundingClientRect().height));
  return { pos: cs.position, bottom: Math.round(innerHeight - r.bottom), width: Math.round(r.width),
    viewportW: innerWidth, radius: cs.borderTopLeftRadius, fully, total: opts.length, minTap: Math.round(minH) };
});
chk('mobile: bottom sheet ancorado na base', sheet.bottom === 0, `bottom=${sheet.bottom}`);
chk('mobile: usa largura inteira', sheet.width === sheet.viewportW, `${sheet.width}/${sheet.viewportW}`);
chk('mobile: todas as opcoes visiveis', sheet.fully === sheet.total, `${sheet.fully}/${sheet.total}`);
chk('mobile: area de toque >= 44px', sheet.minTap >= 44, `${sheet.minTap}px`);
await page.screenshot({ path: `${OUT}/v05-mobile-sheet.png` });

// antes no mobile continua cortado
await page.click('.seg button[data-set="before"]'); await page.waitForTimeout(400);
await page.click(SEN); await page.waitForTimeout(400);
const mobBefore = await page.evaluate(() => {
  const ul = document.querySelector('.if-field:first-child .if-list');
  const clip = document.getElementById('clip');
  const cr = clip.getBoundingClientRect();
  const opts = [...ul.querySelectorAll('.if-opt')];
  return { cut: Math.round(ul.getBoundingClientRect().bottom - cr.bottom),
    fully: opts.filter(li => { const r = li.getBoundingClientRect(); return r.height>0 && r.bottom <= cr.bottom+0.5; }).length,
    total: opts.length };
});
chk('mobile antes: ainda cortado', mobBefore.cut > 0, `${mobBefore.cut}px`);
await page.screenshot({ path: `${OUT}/v06-mobile-before.png` });

// ═══ tema escuro ═══
await page.setViewportSize({ width: 1440, height: 900 });
await page.emulateMedia({ colorScheme: 'dark' });
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(600);
const dark = await page.evaluate(() => ({
  bodyBg: getComputedStyle(document.body).backgroundColor,
  bodyFg: getComputedStyle(document.body).color,
  ifBg: getComputedStyle(document.querySelector('.if-banner')).backgroundColor,
}));
chk('dark: fundo escuro aplicado', dark.bodyBg === 'rgb(15, 18, 22)', dark.bodyBg);
chk('dark: banner iFood mantem a marca', dark.ifBg === 'rgb(178, 5, 14)', dark.ifBg);
await page.screenshot({ path: `${OUT}/v07-dark.png`, fullPage: false });

await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
await page.waitForTimeout(300);
chk('dark: toggle data-theme=light sobrepoe media query',
  await page.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgb(247, 248, 250)'),
  await page.evaluate(() => getComputedStyle(document.body).backgroundColor));

// overflow horizontal
await page.emulateMedia({ colorScheme: 'light' });
for (const w of [1440, 900, 620, 390]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(400);
  const oh = await page.evaluate(() => ({ se: document.documentElement.scrollWidth, ce: document.documentElement.clientWidth }));
  chk(`sem scroll horizontal @${w}px`, oh.se <= oh.ce + 1, `${oh.se} vs ${oh.ce}`);
}

chk('nenhum erro de console/pagina', errs.length === 0, errs.slice(0, 4).join(' | '));

await browser.close();
console.log(ok.join('\n'));
console.log('\n' + '='.repeat(60));
console.log(`PASS ${ok.length} / FAIL ${fails.length}`);
if (fails.length) { console.log('\n' + fails.join('\n')); process.exitCode = 1; }
