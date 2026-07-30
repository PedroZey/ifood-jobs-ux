import { launch, OUT, PAGE, LIVE } from './env.mjs';
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });
const b = await launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(PAGE, { waitUntil: 'load' });
await p.waitForTimeout(700);

for (const w of [1440, 1100, 900, 700, 500, 390]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.waitForTimeout(350);
  const over = await p.evaluate(() => {
    return [...document.querySelectorAll('.code pre')].map((pre, i) => {
      const hdr = pre.parentElement.querySelector('header');
      return { i, label: (hdr ? hdr.textContent : '?').replace(/\s+/g,' ').trim().slice(0, 40),
        scrollW: pre.scrollWidth, clientW: pre.clientWidth,
        over: pre.scrollWidth - pre.clientWidth,
        longest: Math.max(...pre.textContent.split('\n').map(l => l.length)),
        lines: pre.textContent.split('\n').length };
    }).filter(x => x.over > 1);
  });
  console.log(`\n@${w}px  blocos com scroll lateral: ${over.length}`);
  over.forEach(o => console.log(`   [${String(o.i).padStart(2)}] +${String(o.over).padStart(4)}px  maior linha ${String(o.longest).padStart(3)} ch  ${o.label}`));
}

// tabelas tambem
await p.setViewportSize({ width: 390, height: 900 });
await p.waitForTimeout(300);
const tables = await p.evaluate(() => [...document.querySelectorAll('.table-scroll')].map((t, i) => ({
  i, over: t.scrollWidth - t.clientWidth })).filter(x => x.over > 1));
console.log('\ntabelas com scroll @390px:', tables.length, JSON.stringify(tables));
await b.close();
