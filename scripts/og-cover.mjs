import { launch, ROOT } from './env.mjs';
import path from 'node:path';
const b=await launch();
const p=await b.newPage({viewport:{width:1200,height:630},deviceScaleFactor:2});
await p.setContent(`
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#14171c;color:#e8ebef;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  display:flex;flex-direction:column;justify-content:center;padding:70px 76px;overflow:hidden}
.eyebrow{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:17px;letter-spacing:.2em;
  text-transform:uppercase;color:#78828f;margin-bottom:26px}
h1{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:57px;line-height:1.1;
  letter-spacing:-.035em;font-weight:600;max-width:22ch}
h1 b{color:#ff5a68;font-weight:600}
.nums{display:flex;gap:0;margin:46px 0 0;border-top:1px solid #262c34;padding-top:30px}
.n{padding-right:52px;margin-right:52px;border-right:1px solid #262c34}
.n:last-child{border:0;padding-right:0;margin-right:0}
.n .v{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:47px;font-weight:600;
  letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.n .v.bad{color:#ff5a68}
.n .v small{color:#5c6570;font-size:.52em}
.n .k{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;letter-spacing:.12em;
  text-transform:uppercase;color:#78828f;margin-top:11px}
.foot{position:absolute;bottom:44px;left:76px;right:76px;display:flex;justify-content:space-between;
  align-items:baseline;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:16px;color:#5c6570}
.foot .who{color:#9aa4b1}
.bar{position:absolute;top:0;left:0;right:0;height:7px;background:#ea1d2c}
</style>
<div class="bar"></div>
<p class="eyebrow">Auditoria de interface · carreiras.ifood.com.br/jobs</p>
<h1>O filtro devolve <b>19 vagas</b> quando existem <b>28</b></h1>
<div class="nums">
  <div class="n"><div class="v bad">9</div><div class="k">vagas sênior escondidas</div></div>
  <div class="n"><div class="v bad">1<small>/5</small></div><div class="k">opções visíveis</div></div>
  <div class="n"><div class="v">19</div><div class="k">achados medidos</div></div>
</div>
<div class="foot"><span class="who">Pedro Moreno</span><span>pedrozey.github.io/ifood-jobs-ux</span></div>
`);
await p.waitForTimeout(600);
await p.screenshot({path:path.join(ROOT,'og-cover.png')});
await b.close();
console.log('og-cover.png gerado');
