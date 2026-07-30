import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
import fs from 'fs';
const log = [];
const say = (...a) => { const l = a.map(x => typeof x === 'string' ? x : JSON.stringify(x, null, 1)).join(' '); log.push(l); console.log(l); };

const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(2500);

say('##### RISCO 1: ancestral que quebra position:fixed #####');
say('(transform, filter, perspective, backdrop-filter, will-change, contain');
say(' criam containing block novo: fixed passa a se ancorar NELES, nao na viewport)');
const r1 = await p.evaluate(() => {
  const probe = (startSel, name) => {
    const start = document.querySelector(startSel);
    if (!start) return { name, err: 'nao encontrado' };
    const offenders = [];
    const chain = [];
    let el = start.parentElement;
    while (el && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      const bad = [];
      if (cs.transform && cs.transform !== 'none') bad.push('transform:' + cs.transform.slice(0, 30));
      if (cs.filter && cs.filter !== 'none') bad.push('filter:' + cs.filter.slice(0, 30));
      if (cs.perspective && cs.perspective !== 'none') bad.push('perspective:' + cs.perspective);
      if (cs.backdropFilter && cs.backdropFilter !== 'none') bad.push('backdrop-filter:' + cs.backdropFilter.slice(0,20));
      if (cs.willChange && !['auto','','none'].includes(cs.willChange)) bad.push('will-change:' + cs.willChange);
      if (cs.contain && !['none',''].includes(cs.contain)) bad.push('contain:' + cs.contain);
      if (cs.containerType && cs.containerType !== 'normal') bad.push('container-type:' + cs.containerType);
      chain.push(el.tagName + '.' + (el.className||'').toString().split(' ')[0]);
      if (bad.length) offenders.push({ tag: el.tagName, cls: (el.className||'').toString().slice(0,45), props: bad });
      el = el.parentElement;
    }
    return { name, ancestorCount: chain.length, offenders, verdict: offenders.length ? 'RISCO: fixed nao ancoraria na viewport' : 'OK: nenhum containing block novo no caminho' };
  };
  return [
    probe('input[name="seniority"]:not([type=hidden])', 'filtro senioridade'),
    probe('input[name="location"]:not([type=hidden])', 'filtro localidade'),
    probe('button.tooltip', 'botao de ordenacao'),
  ];
});
say(r1);

say('');
say('##### RISCO 2: o filtro esta dentro de <form>? #####');
say('(<button> sem type="button" dentro de form faz SUBMIT e recarrega a pagina)');
const r2 = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const form = inp.closest('form');
  return {
    insideForm: !!form,
    formTag: form ? form.outerHTML.slice(0, 90) : null,
    formAction: form ? (form.getAttribute('action') || '(sem action)') : null,
    formOnSubmit: form ? !!Object.keys(form).find(k => k.startsWith('__reactProps') && form[Object.keys(form).find(k=>k.startsWith('__reactProps'))].onSubmit) : null,
    existingButtonsInForm: form ? [...form.querySelectorAll('button')].map(x => ({ type: x.getAttribute('type'), text: x.innerText.slice(0,20) })) : [],
    verdict: form ? 'ATENCAO: precisa type="button" explicito' : 'sem form, risco nao se aplica'
  };
});
say(r2);

say('');
say('##### RISCO 3: CSS acoplado ao seletor de elemento #####');
say('(se as regras usam input[...] ou tag input, trocar por button perde o estilo)');
const r3 = await p.evaluate(() => {
  const hits = [];
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const r of rules) {
      if (!r.selectorText) continue;
      const s = r.selectorText;
      if (/\binput\b/i.test(s) || /\[name=["']?seniority/i.test(s) || /\[readonly/i.test(s)) {
        hits.push({ selector: s.slice(0, 120), css: r.style.cssText.slice(0, 150) });
      }
    }
  }
  // qual regra realmente estiliza o gatilho?
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const matched = [];
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const r of rules) {
      if (!r.selectorText) continue;
      try { if (inp.matches(r.selectorText)) matched.push({ sel: r.selectorText.slice(0,100), css: r.style.cssText.slice(0,180) }); }
      catch (e) {}
    }
  }
  return { inputSelectorRules: hits.slice(0, 12), rulesMatchingTrigger: matched };
});
say(r3);

say('');
say('##### RISCO 4: stacking context / header sticky #####');
const r4 = await p.evaluate(() => {
  const header = document.querySelector('header');
  const hcs = header ? getComputedStyle(header) : null;
  const stackers = [];
  document.querySelectorAll('header, nav, [class*=Header], [class*=header]').forEach(el => {
    const cs = getComputedStyle(el);
    if (['fixed','sticky'].includes(cs.position)) {
      const r = el.getBoundingClientRect();
      stackers.push({ tag: el.tagName, cls: (el.className||'').toString().slice(0,35),
        position: cs.position, zIndex: cs.zIndex, height: Math.round(r.height), top: Math.round(r.top) });
    }
  });
  return { headerPosition: hcs ? hcs.position : null, headerZIndex: hcs ? hcs.zIndex : null,
    stickyOrFixedElements: stackers,
    currentPanelZIndex: getComputedStyle(document.querySelector('input[name="seniority"]:not([type=hidden])').closest('.JobSearch-Filters').querySelector('ul').parentElement).zIndex };
});
say(r4);

say('');
say('##### RISCO 5: onde esta a rolagem? #####');
say('(body com overflow proprio muda como fixed e medido)');
const r5 = await p.evaluate(() => ({
  htmlOverflow: getComputedStyle(document.documentElement).overflowY,
  bodyOverflow: getComputedStyle(document.body).overflowY,
  scrollingElement: document.scrollingElement === document.documentElement ? 'html' : (document.scrollingElement === document.body ? 'body' : 'outro'),
  htmlScrollHeight: document.documentElement.scrollHeight,
  bodyScrollHeight: document.body.scrollHeight,
  windowScrollWorks: (() => { const before = window.scrollY; window.scrollBy(0, 50); const after = window.scrollY; window.scrollTo(0, before); return after !== before; })(),
}));
say(r5);

// ══════════════════════════════════════════════════════════
say('');
say('##### TESTE REAL: aplicar a correcao NA PAGINA DO IFOOD #####');
say('(nao na replica: no DOM de producao deles)');

// abre o filtro do jeito que o site abre
await p.click('input[name="seniority"]:not([type=hidden])');
await p.waitForTimeout(800);

const beforeFix = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const panel = inp.closest('.JobSearch-Filters').querySelector('ul').parentElement;
  const ul = panel.querySelector('ul');
  const opts = [...ul.querySelectorAll('li')];
  const fully = opts.filter(li => {
    const r = li.getBoundingClientRect();
    if (r.height === 0) return false;
    // visivel de fato: dentro da viewport e nao recortado por ancestral
    let el = li.parentElement;
    while (el && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
        const er = el.getBoundingClientRect();
        if (r.top < er.top - 0.5 || r.bottom > er.bottom + 0.5) return false;
      }
      el = el.parentElement;
    }
    return r.top >= 0 && r.bottom <= window.innerHeight;
  }).length;
  return { total: opts.length, fullyVisible: fully,
    panelRect: (() => { const r = panel.getBoundingClientRect(); return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]; })(),
    ulMaxHeight: getComputedStyle(ul).maxHeight, ulScrollHeight: ul.scrollHeight };
});
say('ANTES do fix (producao como esta):', beforeFix);

const afterFix = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const wrap = inp.closest('.JobSearch-Filters');
  const panel = wrap.querySelector('ul').parentElement;
  const ul = panel.querySelector('ul');

  // ── A CORRECAO, exatamente como eu recomendei ──
  const r = inp.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 16;
  const above = r.top - 16;
  const flip = below < 240 && above > below;
  const space = Math.min(flip ? above : below, 420);

  panel.style.position = 'fixed';
  panel.style.left = Math.max(16, Math.min(r.left, window.innerWidth - panel.offsetWidth - 16)) + 'px';
  panel.style.maxHeight = space + 'px';
  if (flip) { panel.style.top = 'auto'; panel.style.bottom = (window.innerHeight - r.top + 8) + 'px'; }
  else { panel.style.bottom = 'auto'; panel.style.top = (r.bottom + 8) + 'px'; }
  ul.style.maxHeight = Math.max(120, space - 48) + 'px';

  // mede de novo, com o mesmo critério rigoroso
  const opts = [...ul.querySelectorAll('li')];
  const fully = opts.filter(li => {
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
  }).length;

  const pr = panel.getBoundingClientRect();
  const ir = inp.getBoundingClientRect();
  return { total: opts.length, fullyVisible: fully,
    panelRect: [Math.round(pr.x),Math.round(pr.y),Math.round(pr.width),Math.round(pr.height)],
    alignedWithTrigger: Math.abs(pr.left - ir.left) < 2,
    gapFromTrigger: Math.round(pr.top - ir.bottom),
    insideViewport: pr.top >= 0 && pr.bottom <= window.innerHeight && pr.left >= 0 && pr.right <= window.innerWidth,
    computedPosition: getComputedStyle(panel).position };
});
say('DEPOIS do fix (injetado em producao):', afterFix);
await p.screenshot({ path: `${OUT}/r01-real-fixed.png` });

say('');
say('##### o fix sobrevive a rolagem em producao? #####');
const scrollTest = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const panel = inp.closest('.JobSearch-Filters').querySelector('ul').parentElement;
  const gapBefore = Math.round(panel.getBoundingClientRect().top - inp.getBoundingClientRect().bottom);
  window.scrollBy(0, 250);
  const gapAfterNoHandler = Math.round(panel.getBoundingClientRect().top - inp.getBoundingClientRect().bottom);
  // reposiciona como o handler de scroll faria
  const r = inp.getBoundingClientRect();
  panel.style.top = (r.bottom + 8) + 'px';
  const gapAfterHandler = Math.round(panel.getBoundingClientRect().top - inp.getBoundingClientRect().bottom);
  window.scrollBy(0, -250);
  return { gapBefore, gapAfterNoHandler, gapAfterHandler,
    conclusion: gapAfterNoHandler !== gapBefore
      ? 'fixed descola ao rolar: handler de scroll e OBRIGATORIO, nao opcional'
      : 'nao descolou' };
});
say(scrollTest);

say('');
say('##### fix minimo alternativo: so mexer no overflow do ancestral #####');
say('(seria menos invasivo? testando)');
await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
const altFix = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const ul = inp.closest('.JobSearch-Filters').querySelector('ul');
  // acha os ancestrais que recortam
  const clippers = [];
  let el = ul.parentElement;
  while (el && el !== document.documentElement) {
    const cs = getComputedStyle(el);
    if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
      clippers.push({ el, tag: el.tagName, cls: (el.className||'').toString().slice(0,40), overflow: cs.overflow });
    }
    el = el.parentElement;
  }
  // efeito colateral de soltar o overflow: aparece scroll horizontal?
  const beforeW = document.documentElement.scrollWidth;
  const restore = clippers.map(c => ({ el: c.el, prev: c.el.style.overflow }));
  clippers.forEach(c => { if (c.tag === 'SECTION') c.el.style.overflow = 'visible'; });
  const afterW = document.documentElement.scrollWidth;
  const grew = afterW - beforeW;
  restore.forEach(r => r.el.style.overflow = r.prev);
  return { clippers: clippers.map(c => `${c.tag}.${c.cls} (${c.overflow})`),
    docWidthBefore: beforeW, docWidthAfter: afterW, horizontalOverflowIntroduced: grew,
    verdict: grew > 0
      ? 'RISCO: soltar o overflow cria ' + grew + 'px de scroll horizontal na pagina'
      : 'nenhum scroll horizontal novo, mas o overflow pode existir por outro motivo nao visivel aqui' };
});
say(altFix);

fs.writeFileSync(`${OUT}/risk.txt`, log.join('\n'));
await b.close();
