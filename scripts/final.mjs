import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(LIVE, { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(2500);
await p.click('input[name="seniority"]:not([type=hidden])');
await p.waitForTimeout(800);

// medidor correto: para de subir ao encontrar um ancestral position:fixed,
// porque a partir dele o clipping por overflow de ancestral deixa de valer
const R = await p.evaluate(() => {
  const inp = document.querySelector('input[name="seniority"]:not([type=hidden])');
  const panel = inp.closest('.JobSearch-Filters').querySelector('ul').parentElement;
  const ul = panel.querySelector('ul');

  const measure = () => {
    const opts = [...ul.querySelectorAll('li')];
    const vis = opts.filter(li => {
      const rr = li.getBoundingClientRect();
      if (rr.height === 0) return false;
      let el = li.parentElement;
      while (el && el !== document.documentElement) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed') break;   // <- a correcao do medidor
        if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
          const er = el.getBoundingClientRect();
          if (rr.top < er.top - 0.5 || rr.bottom > er.bottom + 0.5) return false;
        }
        el = el.parentElement;
      }
      return rr.top >= 0 && rr.bottom <= window.innerHeight;
    });
    return { total: opts.length, fully: vis.length, labels: vis.map(l => l.innerText.trim()) };
  };

  const before = measure();

  const w = panel.getBoundingClientRect().width;
  const r = inp.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 16;
  const above = r.top - 16;
  const flip = below < 240 && above > below;
  const space = Math.min(flip ? above : below, 420);

  panel.style.position = 'fixed';
  panel.style.width = w + 'px';
  panel.style.right = 'auto';
  panel.style.bottom = 'auto';
  panel.style.left = Math.max(16, Math.min(r.left, innerWidth - w - 16)) + 'px';
  panel.style.top = (r.bottom + 8) + 'px';
  panel.style.maxHeight = space + 'px';
  panel.style.zIndex = '200';            // acima do header (100)
  ul.style.maxHeight = Math.max(120, space - 48) + 'px';

  const after = measure();
  const pr = panel.getBoundingClientRect();
  return { before, after, width: Math.round(pr.width),
    aligned: Math.abs(pr.left - r.left) < 2, gap: Math.round(pr.top - r.bottom),
    panelHeight: Math.round(pr.height), ulScrolls: ul.scrollHeight > ul.clientHeight,
    insideViewport: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0 && pr.right <= innerWidth };
});
console.log(JSON.stringify(R, null, 1));
await p.screenshot({ path: `${OUT}/r03-proof.png` });
await p.screenshot({ path: `${OUT}/r03-proof-crop.png`, clip: { x: 820, y: 300, width: 500, height: 400 } });
await b.close();
