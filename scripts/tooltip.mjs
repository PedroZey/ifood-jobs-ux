import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });

const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(2500);

// CSS bruto do tooltip
const css = await p.evaluate(() => {
  const btn = document.querySelector('button.tooltip');
  const out = { btnClasses: btn.className, html: btn.outerHTML.replace(/\s+/g, ' ').slice(0, 700) };
  // regras que casam com .tooltip
  const rules = [];
  for (const sheet of document.styleSheets) {
    let list;
    try { list = sheet.cssRules; } catch (e) { continue; }
    for (const r of list) {
      if (!r.selectorText) continue;
      if (/tooltip/.test(r.selectorText)) rules.push(r.cssText.replace(/\s+/g, ' '));
    }
  }
  return { ...out, rules };
});
console.log('=== CSS do tooltip ===');
console.log('btn:', css.btnClasses);
console.log('html:', css.html);
console.log('regras:');
css.rules.forEach(r => console.log('  ' + r));

// medição antes do hover
const before = await p.evaluate(() => {
  const btn = document.querySelector('button.tooltip');
  const span = btn.querySelector('span');
  const cs = getComputedStyle(span);
  const r = span.getBoundingClientRect(), br = btn.getBoundingClientRect();
  return { text: span.textContent.trim(), opacity: cs.opacity, visibility: cs.visibility,
    position: cs.position, top: cs.top, left: cs.left, transform: cs.transform,
    zIndex: cs.zIndex, display: cs.display, whiteSpace: cs.whiteSpace,
    spanRect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
    btnRect: [Math.round(br.x), Math.round(br.y), Math.round(br.width), Math.round(br.height)] };
});
console.log('\n=== span do tooltip (sem hover) ===');
console.log(JSON.stringify(before, null, 1));

// hover e medir
await p.hover('button.tooltip');
await p.waitForTimeout(900);
const after = await p.evaluate(() => {
  const btn = document.querySelector('button.tooltip');
  const span = btn.querySelector('span');
  const svg = btn.querySelector('img');
  const cs = getComputedStyle(span);
  const sr = span.getBoundingClientRect();
  const br = btn.getBoundingClientRect();
  const ir = svg.getBoundingClientRect();

  // sobreposição entre tooltip e ícone
  const ov = {
    x: Math.max(0, Math.min(sr.right, ir.right) - Math.max(sr.left, ir.left)),
    y: Math.max(0, Math.min(sr.bottom, ir.bottom) - Math.max(sr.top, ir.top)),
  };
  const iconArea = ir.width * ir.height;
  const overlapArea = ov.x * ov.y;

  // o tooltip cobre o botão inteiro?
  const ovBtn = {
    x: Math.max(0, Math.min(sr.right, br.right) - Math.max(sr.left, br.left)),
    y: Math.max(0, Math.min(sr.bottom, br.bottom) - Math.max(sr.top, br.top)),
  };

  // quem está no ponto central do ícone?
  const cx = ir.x + ir.width / 2, cy = ir.y + ir.height / 2;
  const hit = document.elementFromPoint(cx, cy);

  // o tooltip está dentro da viewport / é cortado?
  let clipper = null, el = span.parentElement;
  while (el && el !== document.documentElement) {
    const c = getComputedStyle(el);
    if (c.overflowX !== 'visible' || c.overflowY !== 'visible') {
      const r = el.getBoundingClientRect();
      clipper = { tag: el.tagName, cls: (el.className||'').toString().slice(0,40),
        overflow: `${c.overflowX}/${c.overflowY}`, rect: [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
        cutsTooltip: sr.right > r.right || sr.left < r.left || sr.bottom > r.bottom || sr.top < r.top };
      break;
    }
    el = el.parentElement;
  }

  return {
    opacity: cs.opacity, visibility: cs.visibility, position: cs.position,
    zIndex: cs.zIndex, bg: cs.backgroundColor, color: cs.color,
    top: cs.top, left: cs.left, right: cs.right, bottom: cs.bottom, transform: cs.transform,
    spanRect: [Math.round(sr.x), Math.round(sr.y), Math.round(sr.width), Math.round(sr.height)],
    btnRect: [Math.round(br.x), Math.round(br.y), Math.round(br.width), Math.round(br.height)],
    iconRect: [Math.round(ir.x), Math.round(ir.y), Math.round(ir.width), Math.round(ir.height)],
    overlapWithIcon: { w: Math.round(ov.x), h: Math.round(ov.y),
      pctOfIcon: Math.round(overlapArea / iconArea * 100) },
    overlapWithButton: { w: Math.round(ovBtn.x), h: Math.round(ovBtn.y) },
    elementAtIconCenter: hit ? hit.tagName + '.' + (hit.className||'').toString().slice(0,30) : null,
    tooltipCoversIcon: hit === span,
    offscreenRight: Math.round(sr.right - window.innerWidth),
    clipper,
  };
});
console.log('\n=== com hover ===');
console.log(JSON.stringify(after, null, 1));
await p.screenshot({ path: `${OUT}/t01-hover-alpha.png` });
await p.screenshot({ path: `${OUT}/t01-hover-alpha-crop.png`, clip: { x: 1050, y: 420, width: 390, height: 200 } });

// segundo botão (mais à direita — risco de sair da tela)
await p.hover('button.tooltip:nth-of-type(1)');
await p.waitForTimeout(300);
const btns = await p.$$('button.tooltip');
await btns[1].hover();
await p.waitForTimeout(900);
const second = await p.evaluate(() => {
  const btn = document.querySelectorAll('button.tooltip')[1];
  const span = btn.querySelector('span');
  const sr = span.getBoundingClientRect();
  const ir = btn.querySelector('img').getBoundingClientRect();
  const cx = ir.x + ir.width/2, cy = ir.y + ir.height/2;
  return { spanRect: [Math.round(sr.x), Math.round(sr.y), Math.round(sr.width), Math.round(sr.height)],
    iconRect: [Math.round(ir.x), Math.round(ir.y), Math.round(ir.width), Math.round(ir.height)],
    offscreenRight: Math.round(sr.right - window.innerWidth),
    coversIcon: document.elementFromPoint(cx, cy) === span,
    opacity: getComputedStyle(span).opacity };
});
console.log('\n=== segundo botao (calendario) ===');
console.log(JSON.stringify(second, null, 1));
await p.screenshot({ path: `${OUT}/t02-hover-date-crop.png`, clip: { x: 1050, y: 420, width: 390, height: 200 } });

// existe versão touch? tooltip aparece no :focus?
await p.evaluate(() => document.querySelector('button.tooltip').focus());
await p.waitForTimeout(600);
const onFocus = await p.evaluate(() => {
  const span = document.querySelector('button.tooltip span');
  return { opacity: getComputedStyle(span).opacity, visibility: getComputedStyle(span).visibility };
});
console.log('\n=== tooltip no :focus (teclado) ===');
console.log(JSON.stringify(onFocus));

await b.close();
