import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
import fs from 'fs';
const log = [];
const say = (...a) => { const l = a.map(x => typeof x === 'string' ? x : JSON.stringify(x, null, 1)).join(' '); log.push(l); console.log(l); };

const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const goto = async () => { await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 }); await p.waitForTimeout(2500); };
await goto();

say('##### A. por que a largura explodiu para 1424px #####');
const widthWhy = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const panel = inp.closest('.JobSearch-Filters').querySelector('ul').parentElement;
  const cs = getComputedStyle(panel);
  // qual regra define a geometria?
  const rules = [];
  for (const sheet of document.styleSheets) {
    let rs; try { rs = sheet.cssRules; } catch (e) { continue; }
    for (const r of rs) {
      if (!r.selectorText) continue;
      try { if (panel.matches(r.selectorText)) rules.push({ sel: r.selectorText.slice(0,80), css: r.style.cssText.slice(0,260) }); } catch (e) {}
    }
  }
  return { position: cs.position, left: cs.left, right: cs.right, width: cs.width,
    widthDeclared: cs.width, boxSizing: cs.boxSizing,
    parentWidth: Math.round(panel.parentElement.getBoundingClientRect().width),
    rules,
    diagnosis: (cs.left !== 'auto' && cs.right !== 'auto')
      ? 'largura vem de left+right, NAO de width: trocar o containing block estica o painel'
      : 'largura parece vir de width explicita' };
});
say(widthWhy);

say('');
say('##### B. onde a pagina realmente rola, e o evento de scroll dispara no window? #####');
const scrollWhere = await p.evaluate(async () => {
  const probe = { windowScrollBy: null, htmlScrollTop: null, bodyScrollTop: null,
    windowScrollEventFired: false, documentScrollEventFired: false, bodyScrollEventFired: false };
  const onWin = () => probe.windowScrollEventFired = true;
  const onDoc = () => probe.documentScrollEventFired = true;
  const onBody = () => probe.bodyScrollEventFired = true;
  window.addEventListener('scroll', onWin);
  document.addEventListener('scroll', onDoc);
  document.body.addEventListener('scroll', onBody);

  const y0 = window.scrollY, h0 = document.documentElement.scrollTop, b0 = document.body.scrollTop;
  window.scrollBy(0, 300);
  await new Promise(r => setTimeout(r, 300));
  probe.windowScrollBy = { from: y0, to: window.scrollY, worked: window.scrollY !== y0 };
  probe.htmlScrollTop = { from: h0, to: document.documentElement.scrollTop };
  probe.bodyScrollTop = { from: b0, to: document.body.scrollTop };

  // tenta rolar o body diretamente
  document.body.scrollTop = 300;
  await new Promise(r => setTimeout(r, 300));
  probe.bodyDirectScroll = { to: document.body.scrollTop, worked: document.body.scrollTop !== 0 };

  window.removeEventListener('scroll', onWin);
  document.removeEventListener('scroll', onDoc);
  document.body.removeEventListener('scroll', onBody);
  return probe;
});
say(scrollWhere);

say('');
say('##### C. com o body rolando, um elemento fixed descola do gatilho? #####');
await p.click('input[name="seniority"]:not([type=hidden])');
await p.waitForTimeout(700);
const fixedVsScroll = await p.evaluate(async () => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const panel = inp.closest('.JobSearch-Filters').querySelector('ul').parentElement;
  // aplica fixed com largura travada (correcao da falha A)
  const w = panel.getBoundingClientRect().width;
  const r0 = inp.getBoundingClientRect();
  panel.style.position = 'fixed';
  panel.style.width = w + 'px';
  panel.style.right = 'auto';
  panel.style.left = r0.left + 'px';
  panel.style.top = (r0.bottom + 8) + 'px';
  const gap0 = Math.round(panel.getBoundingClientRect().top - inp.getBoundingClientRect().bottom);

  const scroller = document.body.scrollHeight > document.body.clientHeight ? document.body : document.documentElement;
  scroller.scrollTop = 300;
  await new Promise(r => setTimeout(r, 350));
  const gap1 = Math.round(panel.getBoundingClientRect().top - inp.getBoundingClientRect().bottom);
  const triggerMoved = Math.round(inp.getBoundingClientRect().top - r0.top);
  scroller.scrollTop = 0;
  await new Promise(r => setTimeout(r, 250));
  return { scrollerUsed: scroller === document.body ? 'body' : 'html',
    gapBeforeScroll: gap0, gapAfterScroll: gap1, triggerMovedPx: triggerMoved,
    widthAfterFix: Math.round(panel.getBoundingClientRect().width),
    conclusion: gap1 !== gap0 ? 'DESCOLA: handler de reposicionamento e obrigatorio' : 'nao descolou' };
});
say(fixedVsScroll);

say('');
say('##### D. o fix CORRIGIDO funciona? (largura travada + right:auto) #####');
await goto();
await p.click('input[name="seniority"]:not([type=hidden])');
await p.waitForTimeout(700);
const proper = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const wrap = inp.closest('.JobSearch-Filters');
  const panel = wrap.querySelector('ul').parentElement;
  const ul = panel.querySelector('ul');

  const measure = () => {
    const opts = [...ul.querySelectorAll('li')];
    const visible = opts.filter(li => {
      const rr = li.getBoundingClientRect();
      if (rr.height === 0) return false;
      let el = li.parentElement;
      while (el && el !== document.documentElement) {
        const cs = getComputedStyle(el);
        if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
          const er = el.getBoundingClientRect();
          if (rr.top < er.top - 0.5 || rr.bottom > er.bottom + 0.5) return false;
        }
        el = el.parentElement;
      }
      return rr.top >= 0 && rr.bottom <= window.innerHeight;
    });
    return { total: opts.length, fully: visible.length, labels: visible.map(l => l.innerText.trim()) };
  };

  const before = measure();
  const widthBefore = Math.round(panel.getBoundingClientRect().width);

  // ── fix corrigido ──
  const w = panel.getBoundingClientRect().width;   // 1. congela a largura ANTES
  const r = inp.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 16;
  const above = r.top - 16;
  const flip = below < 240 && above > below;
  const space = Math.min(flip ? above : below, 420);

  panel.style.position = 'fixed';
  panel.style.width = w + 'px';      // 2. largura explicita
  panel.style.right = 'auto';        // 3. neutraliza o right herdado
  panel.style.bottom = 'auto';
  panel.style.left = Math.max(16, Math.min(r.left, window.innerWidth - w - 16)) + 'px';
  panel.style.maxHeight = space + 'px';
  if (flip) { panel.style.top = 'auto'; panel.style.bottom = (window.innerHeight - r.top + 8) + 'px'; }
  else { panel.style.top = (r.bottom + 8) + 'px'; }

  // 4. o ul tem max-height propria: precisa crescer tambem
  const padding = 48; // 24px em cima e embaixo, medido
  ul.style.maxHeight = Math.max(120, space - padding) + 'px';

  const after = measure();
  const pr = panel.getBoundingClientRect();
  return { before, widthBefore, after,
    widthAfter: Math.round(pr.width),
    aligned: Math.abs(pr.left - r.left) < 2,
    gap: Math.round(pr.top - r.bottom),
    ulMaxHeightNow: getComputedStyle(ul).maxHeight,
    ulScrollHeight: ul.scrollHeight, ulClientHeight: ul.clientHeight,
    stillScrolls: ul.scrollHeight > ul.clientHeight };
});
say(proper);
await p.screenshot({ path: `${OUT}/r02-real-fixed-ok.png` });

say('');
say('##### E. o painel fixed fica atras do header fixed (z-index 100 vs 10)? #####');
const zTest = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const panel = inp.closest('.JobSearch-Filters').querySelector('ul').parentElement;
  const header = document.querySelector('header');
  const pr = panel.getBoundingClientRect(), hr = header.getBoundingClientRect();
  const overlaps = !(pr.bottom < hr.top || pr.top > hr.bottom);
  // simula o painel subindo ate a area do header
  panel.style.top = (hr.top + 20) + 'px';
  const pr2 = panel.getBoundingClientRect();
  const cx = pr2.left + pr2.width / 2, cy = hr.top + 30;
  const hit = document.elementFromPoint(cx, cy);
  const winner = hit ? (panel.contains(hit) ? 'painel' : (header.contains(hit) ? 'HEADER' : hit.tagName)) : null;
  return { headerZ: getComputedStyle(header).zIndex, panelZ: getComputedStyle(panel).zIndex,
    overlapsInNormalPosition: overlaps,
    whoWinsWhenOverlapping: winner,
    risk: winner === 'HEADER' ? 'se o painel abrir para cima, o header de z-index 100 cobre ele' : 'painel na frente' };
});
say(zTest);

say('');
say('##### F. trocar <input> por <button>: o texto centraliza? #####');
await goto();
const btnSwap = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const cls = inp.className;
  const parent = inp.parentElement;
  const inpCS = getComputedStyle(inp);
  const before = { textAlign: inpCS.textAlign, fontSize: inpCS.fontSize, fontFamily: inpCS.fontFamily.slice(0,20),
    padding: inpCS.padding, border: inpCS.border, background: inpCS.backgroundColor,
    textStartX: Math.round(inp.getBoundingClientRect().left) };

  // cria um <button> com a MESMA classe e mede
  const btn = document.createElement('button');
  btn.className = cls;
  btn.textContent = 'Senioridade';
  parent.appendChild(btn);
  const bCS = getComputedStyle(btn);
  const after = { textAlign: bCS.textAlign, fontSize: bCS.fontSize, fontFamily: bCS.fontFamily.slice(0,20),
    padding: bCS.padding, border: bCS.border, background: bCS.backgroundColor,
    appearance: bCS.appearance, cursor: bCS.cursor };
  btn.remove();

  return { input: before, buttonSameClass: after,
    differences: Object.keys(before).filter(k => after[k] !== undefined && before[k] !== after[k])
      .map(k => `${k}: input="${before[k]}" vs button="${after[k]}"`),
    verdict: before.textAlign !== after.textAlign
      ? 'RISCO VISUAL: o button centraliza o texto por default; precisa text-align:left explicito'
      : 'sem diferenca de alinhamento' };
});
say(btnSwap);

say('');
say('##### G. o fix MINIMO do toggle (2 linhas) tem risco visual? #####');
say('(remover onFocus e trocar setOpen(true) por setOpen(!open), sem tocar no elemento)');
const minimal = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const key = Object.keys(inp).find(k => k.startsWith('__reactProps'));
  const props = key ? Object.keys(inp[key]) : [];
  return { handlersHoje: props.filter(x => x.startsWith('on')),
    tocaCSS: false, tocaMarkup: false, tocaAria: false,
    nota: 'so muda a funcao passada aos handlers existentes: nenhuma propriedade visual envolvida' };
});
say(minimal);

fs.writeFileSync(`${OUT}/risk2.txt`, log.join('\n'));
await b.close();
