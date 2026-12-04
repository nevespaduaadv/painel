/* Prints do manual (wiki/) tirados dos laboratórios: mesma tela do sistema, com as fixtures fictícias — nenhum dado real.
   Uso: WIKI_PRINTS=<pasta> NODE_PATH=<módulos> node docs/qa/<lab>.cjs   → grava <nome>.jpg e junta as posições dos pinos em caps.json.
   Depois: node docs/qa/_wiki.cjs aplicar <pasta>   → copia as imagens para wiki/img e troca as entradas no objeto CAPS de wiki/index.html.
   Cada pino é um seletor (primeiro elemento visível) ou uma função avaliada na página que devolve o elemento. */
const fs = require('fs'); const path = require('path');
const r2 = (n) => Math.round(n * 100) / 100;
/* caixa do recorte: seletor (com folga) ou a janela inteira */
async function caixa(pg, recorte, folga = 0) {
  if (!recorte) { const v = pg.viewportSize(); return { x: 0, y: 0, width: v.width, height: v.height }; }
  if (typeof recorte === 'object') return recorte;
  const b = await pg.locator(recorte).first().boundingBox(); if (!b) throw new Error('recorte não encontrado: ' + recorte);
  const v = pg.viewportSize(); const x = Math.max(0, b.x - folga), y = Math.max(0, b.y - folga);
  return { x, y, width: Math.min(v.width - x, b.width + 2 * folga), height: Math.min(v.height - y, b.height + 2 * folga) };
}
async function capturar(pg, pasta, nome, { recorte = null, folga = 0, pinos = [] } = {}) {
  fs.mkdirSync(pasta, { recursive: true }); const c = await caixa(pg, recorte, folga);
  const pins = []; let n = 0;
  for (const p of pinos) { n++; if (!p) continue;
    const b = typeof p === 'function' ? await pg.evaluate((src) => { const e = (0, eval)('(' + src + ')')(); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, p.toString())
      : await pg.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, p);
    if (!b) { console.log(`  [${nome}] pino ${n} sem elemento: ${String(p).slice(0, 90)}`); continue; }
    const x0 = Math.max(b.x, c.x), y0 = Math.max(b.y, c.y), x1 = Math.min(b.x + b.width, c.x + c.width), y1 = Math.min(b.y + b.height, c.y + c.height);
    if (x1 <= x0 || y1 <= y0) { console.log(`  [${nome}] pino ${n} fora do recorte`); continue; }
    pins.push([n, r2((x0 - c.x) / c.width * 100), r2((y0 - c.y) / c.height * 100), r2((x1 - x0) / c.width * 100), r2((y1 - y0) / c.height * 100)]); }
  await pg.screenshot({ path: path.join(pasta, nome + '.jpg'), type: 'jpeg', quality: 84, clip: c });
  const arq = path.join(pasta, 'caps.json'); const caps = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {};
  caps[nome] = { w: Math.round(c.width), h: Math.round(c.height), pins }; fs.writeFileSync(arq, JSON.stringify(caps));
  console.log(`  print ${nome}: ${Math.round(c.width)}×${Math.round(c.height)}, ${pins.length}/${pinos.length} pinos`);
}
function aplicar(pasta) {
  const raiz = process.cwd(); const arq = path.join(raiz, 'wiki/index.html'); let s = fs.readFileSync(arq, 'utf8');
  const m = s.match(/^const CAPS = (\{.*\});?$/m); if (!m) throw new Error('CAPS não encontrado em wiki/index.html');
  const CAPS = JSON.parse(m[1]); const novos = JSON.parse(fs.readFileSync(path.join(pasta, 'caps.json'), 'utf8'));
  for (const [k, v] of Object.entries(novos)) { CAPS[k] = v; fs.copyFileSync(path.join(pasta, k + '.jpg'), path.join(raiz, 'wiki/img', k + '.jpg')); }
  s = s.replace(m[0], 'const CAPS = ' + JSON.stringify(CAPS) + ';'); fs.writeFileSync(arq, s);
  console.log(`CAPS atualizado: ${Object.keys(novos).length} print(s) — ${Object.keys(novos).join(', ')}`);
}
module.exports = { capturar };
if (require.main === module && process.argv[2] === 'aplicar') aplicar(process.argv[3]);
