/* Laboratório do piloto de fluidez (10/12/2026) — Jurídico → Processos e pastas.
   Mede o gesto "abrir um processo" com as consultas atrasadas de propósito (150 a 450 ms, como numa rede comum) e confere:
   a ficha é desenhada em duas passadas (na hora + quando tudo chegou), cada consulta sai uma vez só, a tela não pula quando os
   dados chegam, a ficha tem endereço e título próprios, o Voltar e o Avançar do navegador funcionam, "← Processos" não empilha
   histórico, a lista anterior fica na tela enquanto a nova chega, a transição dura 160 ms e some com "reduzir movimento".
   Playwright + Chromium locais; reaproveita o servidor e as fixtures fictícias do processos-lab (que reaproveita o integracoes-lab).
   TODA chamada a *.supabase.co é interceptada; nada sai da máquina e nada é gravado.
   Uso: NODE_PATH=<módulos> node docs/qa/fluidez-lab.cjs [pasta de saída]  (padrão /tmp/fluidez-lab) */
const fs = require('fs'); const path = require('path');
const OUT = process.argv[2] || '/tmp/fluidez-lab'; fs.mkdirSync(OUT, { recursive: true });
const srcP = fs.readFileSync(path.join(process.cwd(), 'docs/qa/processos-lab.cjs'), 'utf8');
const headP = srcP.slice(0, srcP.indexOf('(async () => {\n  const srv = await servir()')).replace("const OUT = process.argv[2] || '/tmp/processos-lab'; fs.mkdirSync(OUT, { recursive: true });", "const OUT = '" + OUT.replace(/'/g, "\\'") + "';");
const M = {}; new Function('module', 'exports', 'require', '__dirname', 'process', headP + '\nmodule.exports={servir,abrir,PROC,ANDS,TAR,REGS,AUTOS,chromium};')(M, M, require, path.join(process.cwd(), 'docs/qa'), process);
const { servir, abrir, PROC, ANDS, TAR, REGS, AUTOS, chromium } = M.exports;
const rel = []; let falhas = 0; const ok = (m) => rel.push('  ok    ' + m); const falha = (m) => { falhas++; rel.push('  FALHA ' + m); };

/* o endereço da ficha só vale para identificador de verdade (uuid): o processo 1 das fixtures passa a ter um */
const U1 = 'aaaaaaaa-0000-4000-8000-000000000001';
PROC[0].id = U1; for (const o of [ANDS, TAR, REGS, AUTOS]) { o[U1] = o.p1; delete o.p1; }
const V = '#view-processos';
const ATRASO = { andamentos: 150, v_dossie: 200, v_tarefas: 250, processo_sync: 350, v_processo_relacoes: 450 };

/* atraso por consulta + contagem; v_processo_relacoes responde vazio (as outras seguem para as rotas do processos-lab) */
async function comRede(r, atraso = ATRASO) {
  r.pedidos = {}; r.atraso = { ...atraso };
  await r.ctx.route(/supabase\.co\/rest\/v1\/(andamentos|v_dossie|v_tarefas|processo_sync|v_processo_relacoes|v_processos)/, async (rota) => {
    const u = new URL(rota.request().url()); const t = u.pathname.split('/').pop(); if (rota.request().method() !== 'GET') return rota.fallback();
    const doProc = (u.searchParams.get('processo_id') || '').replace('eq.', '') === U1;
    if (t === 'v_processos') { if (r.atraso.v_processos) await new Promise((f) => setTimeout(f, r.atraso.v_processos)); return rota.fallback(); }
    if (!doProc) return rota.fallback();
    r.pedidos[t] = (r.pedidos[t] || 0) + 1; await new Promise((f) => setTimeout(f, r.atraso[t] || 0));
    if (t === 'v_processo_relacoes') return rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: '[]' });
    return rota.fallback();
  });
  /* dentro da página: cada ficha (ou esqueleto de tela inteira) posta em #view-processos, com a hora e as classes */
  await r.pg.evaluate((V) => { const v = document.querySelector(V); window.__fz = { log: [], t0: performance.now() };
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue;
      if (n.classList.contains('np-pf')) window.__fz.log.push({ k: 'ficha', t: Math.round(performance.now() - window.__fz.t0), cls: n.className, esq: !!n.querySelector('.np-esqueleto'), abas: n.querySelector('.np-pf-abas')?.textContent || '' });
      else if (n.classList.contains('np-esqueleto')) window.__fz.log.push({ k: 'esqueleto', t: Math.round(performance.now() - window.__fz.t0) });
      else if (n.classList.contains('np-simples') || n.querySelector?.('li.np-it')) window.__fz.log.push({ k: 'lista', t: Math.round(performance.now() - window.__fz.t0), cls: n.className }); } }).observe(v, { childList: true }); }, V);
  r.zerar = () => { r.pedidos = {}; return r.pg.evaluate(() => { window.__fz.log = []; window.__fz.t0 = performance.now(); }); };
  r.log = () => r.pg.evaluate(() => window.__fz.log);
  return r;
}
const fichaAgora = (pg) => pg.evaluate((V) => { const f = document.querySelector(V + ' .np-pf'); if (!f) return null; const top = (s) => { const e = f.querySelector(s); return e ? Math.round((e.getBoundingClientRect().top + scrollY) * 10) / 10 : null; };
  return { num: f.querySelector('.np-pf-num')?.textContent, foco0: f.querySelector('.np-pf-foco-c')?.textContent.replace(/\s+/g, ' ').trim(), esq: !!f.querySelector('.np-esqueleto'), linhas: f.querySelectorAll('.np-pf-secao li.np-it').length,
    abas: [...f.querySelectorAll('.np-pf-abas .np-seg button')].map((b) => b.textContent.trim()), topoDados: top('.np-pf-bloco'), topoAbas: top('.np-pf-abas'), topoSecao: top('.np-pf-secao'), cls: f.className,
    anim: getComputedStyle(f).animationName, dur: getComputedStyle(f).animationDuration, secAnim: getComputedStyle(f.querySelector('.np-pf-secao')).animationName, secCls: f.querySelector('.np-pf-secao').className,
    hub: getComputedStyle(document.querySelector(V + ' > .hub-tabs') || document.body).animationName, voltar: document.querySelector(V + ' .np-pf-volta .np-btn')?.textContent.trim() }; }, V);
const onde = (pg) => pg.evaluate((V) => ({ hash: location.hash, titulo: document.title, ficha: !!document.querySelector(V + ' .np-pf'), lista: document.querySelectorAll(V + ' li.np-it').length, hist: history.length, y: Math.round(scrollY) }), V);
const clicarProc = (pg) => pg.click(`${V} li.np-it[data-id="${U1}"] .np-it-abrir`);
const completa = (pg) => pg.waitForFunction((V) => document.querySelectorAll(V + ' .np-pf .np-pf-secao li.np-it').length === 3, V, { timeout: 8000 });

(async () => {
  const srv = await servir(); const b = await chromium.launch();

  // ========== 1. Abrir um processo: duas passadas, uma consulta de cada ==========
  rel.push('1. Abrir um processo com a rede atrasada (150 a 450 ms por consulta) — admin, 1440 px');
  { const r = await comRede(await abrir(b, {})); const { pg, escritas, erros } = r;
    const antes = await onde(pg); await r.zerar();
    await clicarProc(pg); await pg.waitForFunction((V) => !!document.querySelector(V + ' .np-pf'), V, { timeout: 3000 });
    const p1 = await fichaAgora(pg); const l1 = await r.log();
    if (l1.length === 1 && l1[0].k === 'ficha' && l1[0].t < 120) ok(`primeira passada na hora (${l1[0].t} ms depois do clique), sem esperar a rede`); else falha('primeira passada: ' + JSON.stringify(l1));
    if (p1 && p1.num === '1000001-11.2026.8.26.0196' && p1.esq && /^Próximo prazo\s*…/.test(p1.foco0) && p1.topoDados != null) ok('a primeira passada já traz cabeçalho e dados do processo (o que a lista sabia); prazo e seção ficam com o lugar reservado'); else falha('conteúdo da primeira passada: ' + JSON.stringify(p1));
    if (p1 && /(^| )np-entra( |$)/.test(p1.cls) && p1.anim === 'np-entra' && p1.dur === '0.16s' && p1.hub === 'none') ok('a ficha entra com a transição padrão (np-entra, 160 ms); a faixa de abas do Jurídico fica parada'); else falha('transição de entrada: ' + JSON.stringify({ cls: p1?.cls, anim: p1?.anim, dur: p1?.dur, hub: p1?.hub }));
    await pg.waitForTimeout(230); const p1b = await fichaAgora(pg);   /* posições medidas com a entrada (160 ms) terminada e antes de os dados chegarem */
    await completa(pg).catch(() => {}); await pg.waitForTimeout(350);
    const p2 = await fichaAgora(pg); const l2 = await r.log(); const fichas = l2.filter((x) => x.k === 'ficha');
    rel.push(`        medição: ${fichas.length} passada(s) da ficha aos ${fichas.map((x) => x.t + ' ms').join(' e ')}; consultas: ${Object.entries(r.pedidos).map(([k, n]) => k + ' ×' + n).join(', ')}`);
    if (fichas.length === 2 && !l2.some((x) => x.k === 'esqueleto')) ok('a ficha foi desenhada 2 vezes ao todo: na hora e quando tudo chegou (antes: uma vez por consulta que terminava)'); else falha('passadas: ' + JSON.stringify(l2));
    if (Object.keys(ATRASO).every((k) => r.pedidos[k] === 1)) ok('cada consulta saiu uma vez só (andamentos, tarefas, histórico, autos, relacionados)'); else falha('consultas repetidas: ' + JSON.stringify(r.pedidos));
    if (fichas[1] && fichas[1].t >= 430 && fichas[1].t < 900) ok(`a segunda passada vem junto com a consulta mais lenta (${fichas[1].t} ms; a mais lenta leva 450)`); else falha('hora da segunda passada: ' + JSON.stringify(fichas));
    if (p2 && p2.linhas === 3 && !p2.esq && /3 d atrasado/.test(p2.foco0) && JSON.stringify(p2.abas) === JSON.stringify(['Prazos e tarefas · 3', 'Publicações · 2', 'Andamentos · 2', 'Trabalho do escritório · 3', 'Autos no tribunal · 1 audiência'])) ok('segunda passada completa: prazo, 3 tarefas, contagens e a seção dos autos do tribunal'); else falha('segunda passada: ' + JSON.stringify(p2));
    if (p1b && p2 && p1b.esq && p1b.topoDados === p2.topoDados && p1b.topoAbas === p2.topoAbas && p1b.topoSecao === p2.topoSecao) ok(`a tela não pula quando os dados chegam (dados, abas e seção nas mesmas posições: ${p2.topoDados}, ${p2.topoAbas}, ${p2.topoSecao} px)`); else falha('a tela pulou: ' + JSON.stringify({ antes: [p1b?.topoDados, p1b?.topoAbas, p1b?.topoSecao], esq: p1b?.esq, depois: [p2?.topoDados, p2?.topoAbas, p2?.topoSecao] }));
    if (p2 && !/np-entra/.test(p2.cls) && /np-pf-chegou/.test(p2.cls) && p2.anim === 'none' && p2.secAnim === 'np-chega') ok('na chegada dos dados só o que chegou esmaece (np-chega, sem deslocar); a ficha não entra de novo'); else falha('chegada: ' + JSON.stringify({ cls: p2?.cls, anim: p2?.anim, sec: p2?.secAnim }));

    // ---------- endereço, título e histórico ----------
    rel.push('2. Endereço, título da aba e histórico do navegador');
    const a1 = await onde(pg);
    if (a1.hash === '#processos/' + U1) ok('a ficha tem endereço próprio: ' + a1.hash.replace(U1, '<id do processo>')); else falha('endereço: ' + a1.hash);
    if (/^Empresa Alfa Ltda · Processo 1000001-11\.2026\.8\.26\.0196 — Neves Pádua Advocacia$/.test(a1.titulo)) ok('título da aba do navegador: "' + a1.titulo + '"'); else falha('título: ' + a1.titulo);
    if (a1.hist === antes.hist + 1) ok('abrir a ficha cria UMA entrada no histórico (antes: nenhuma que levasse de volta à lista)'); else falha(`histórico: ${antes.hist} → ${a1.hist}`);
    await r.zerar(); await pg.goBack(); await pg.waitForFunction((V) => !document.querySelector(V + ' .np-pf') && document.querySelectorAll(V + ' li.np-it').length > 0, V, { timeout: 4000 }).catch(() => {});
    const a2 = await onde(pg); const cl = await pg.evaluate((V) => [...document.querySelectorAll(V + ' > *')].filter((e) => !e.classList.contains('hub-tabs')).every((e) => e.classList.contains('np-entra')), V);
    if (!a2.ficha && a2.lista === 5 && a2.hash === '#processos' && !/Processo 1000001/.test(a2.titulo)) ok('Voltar do navegador: de volta à lista (5 processos), endereço #processos, título da área'); else falha('voltar: ' + JSON.stringify(a2));
    if (cl) ok('a lista também entra com a transição ao fechar a ficha'); else falha('lista sem transição ao voltar');
    await r.zerar(); await pg.goForward(); await pg.waitForFunction((V) => !!document.querySelector(V + ' .np-pf'), V, { timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(300);
    const a3 = await onde(pg); const l3 = (await r.log()).filter((x) => x.k === 'ficha'); const p3 = await fichaAgora(pg);
    if (a3.ficha && a3.hash === '#processos/' + U1 && l3.length === 1 && p3.linhas === 3 && !Object.keys(r.pedidos).length) ok('Avançar reabre a ficha em UMA passada, completa, sem nova consulta (já estava em memória)'); else falha('avançar: ' + JSON.stringify({ a3, n: l3.length, linhas: p3?.linhas, pedidos: r.pedidos }));
    await pg.click(V + ' .np-pf-volta .np-btn'); await pg.waitForFunction((V) => !document.querySelector(V + ' .np-pf'), V, { timeout: 4000 }).catch(() => {});
    const a4 = await onde(pg);
    if (!a4.ficha && a4.hash === '#processos' && a4.hist === a1.hist) ok('"← Processos" volta à lista sem empilhar outra entrada no histórico'); else falha('← Processos: ' + JSON.stringify(a4) + ' (histórico antes ' + a1.hist + ')');

    // ---------- troca de seção ----------
    rel.push('3. Dentro da ficha');
    await clicarProc(pg); await completa(pg).catch(() => {}); await pg.waitForTimeout(250); await r.zerar();
    await pg.click(V + ' .np-pf-abas button:has-text("Andamentos")'); await pg.waitForTimeout(60); const s1 = await fichaAgora(pg);
    if (s1 && /np-chega/.test(s1.secCls) && s1.secAnim === 'np-chega' && s1.anim === 'none' && !/np-entra|np-pf-chegou/.test(s1.cls)) ok('trocar de seção: só a seção esmaece (np-chega); a ficha não se mexe'); else falha('troca de seção: ' + JSON.stringify({ cls: s1?.cls, sec: s1?.secCls, anim: s1?.anim, secAnim: s1?.secAnim }));
    await pg.click(V + ' .np-pf-abas button:has-text("Prazos e tarefas")'); await pg.waitForTimeout(250);
    // a lista é recarregada com a ficha aberta (é o que acontece depois de gravar ou quando outra pessoa mexe num processo)
    r.atraso.v_processos = 500; await r.zerar(); const semFicha = pg.evaluate((V) => new Promise((f) => { let faltou = 0; const t0 = performance.now(); const olha = () => { if (!document.querySelector(V + ' .np-pf')) faltou++; if (performance.now() - t0 < 900) requestAnimationFrame(olha); else f(faltou); }; olha(); }), V);
    await pg.evaluate(() => { window.PP_PROCESSOS.recarregar(); render(); });   /* recarrega e redesenha no meio do caminho, como ao fechar um formulário depois de gravar */ const faltou = await semFicha; const l4 = await r.log();
    if (faltou === 0 && !l4.some((x) => x.k === 'esqueleto')) ok('recarregar a lista com a ficha aberta: a ficha fica na tela o tempo todo (antes voltava ao esqueleto até a lista chegar)'); else falha(`ficha sumiu em ${faltou} quadro(s); ` + JSON.stringify(l4));
    await pg.goBack(); await pg.waitForFunction((V) => !document.querySelector(V + ' .np-pf') && document.querySelectorAll(V + ' li.np-it').length > 0, V, { timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(700);
    await r.zerar(); const semLista = pg.evaluate((V) => new Promise((f) => { let faltou = 0; const t0 = performance.now(); const olha = () => { if (!document.querySelector(V + ' li.np-it')) faltou++; if (performance.now() - t0 < 900) requestAnimationFrame(olha); else f(faltou); }; olha(); }), V);
    await pg.evaluate(() => { window.PP_PROCESSOS.recarregar(); render(); });   /* recarrega e redesenha no meio do caminho, como ao fechar um formulário depois de gravar */ const faltouL = await semLista;
    if (faltouL === 0) ok('recarregar a lista: as linhas ficam na tela enquanto a nova lista chega'); else falha(`lista sumiu em ${faltouL} quadro(s)`);
    r.atraso.v_processos = 0;
    if (!escritas.length) ok('nenhuma gravação em todo o percurso'); else falha('escritas: ' + JSON.stringify(escritas.slice(0, 3)));
    const errosJs = erros.filter((e) => !/realtime|websocket|ERR_FAILED|net::/i.test(e)); if (!errosJs.length) ok('nenhum erro de script'); else falha('erros: ' + JSON.stringify(errosJs.slice(0, 3)));
    await r.ctx.close(); }

  // ========== 4. Endereço direto ==========
  rel.push('4. Abrir o sistema já no endereço de um processo');
  { const r = await abrir(b, {}); const { pg } = r;
    await pg.evaluate((h) => { location.hash = h; }, '#processos/' + U1); await pg.reload({ waitUntil: 'load' });
    await pg.waitForFunction((V) => document.querySelectorAll(V + ' .np-pf .np-pf-secao li.np-it').length === 3, V, { timeout: 20000 }).catch(() => {});
    const a = await onde(pg); const f = await fichaAgora(pg);
    if (a.ficha && a.hash === '#processos/' + U1 && f?.linhas === 3 && /Processo 1000001/.test(a.titulo)) ok('o endereço copiado abre direto na ficha, com o endereço e o título mantidos'); else falha('endereço direto: ' + JSON.stringify({ a, linhas: f?.linhas }));
    await r.ctx.close(); }

  // ========== 5. Consulta que não responde ==========
  rel.push('5. Uma das consultas demora mais que a espera (autos do tribunal em 3,5 s)');
  { const r = await comRede(await abrir(b, {}), { ...ATRASO, processo_sync: 3500 }); const { pg } = r; await r.zerar();
    await clicarProc(pg); await completa(pg).catch(() => {}); const t3 = (await r.log()).filter((x) => x.k === 'ficha'); const f1 = await fichaAgora(pg);
    if (t3.length === 2 && t3[1].t >= 2400 && t3[1].t < 3200 && f1.linhas === 3 && !f1.abas.some((x) => /Autos/.test(x))) ok(`aos ${t3[1].t} ms a ficha mostra o que já chegou (prazos, andamentos, histórico), sem ficar presa à consulta lenta`); else falha('espera: ' + JSON.stringify({ t3, linhas: f1?.linhas, abas: f1?.abas }));
    await pg.waitForFunction((V) => /Autos no tribunal/.test(document.querySelector(V + ' .np-pf-abas')?.textContent || ''), V, { timeout: 5000 }).catch(() => {});
    const t4 = (await r.log()).filter((x) => x.k === 'ficha'); const f2 = await fichaAgora(pg);
    if (t4.length === 3 && f2.abas.some((x) => /Autos no tribunal/.test(x))) ok('quando a consulta lenta responde, a seção dos autos aparece (3 passadas no pior caso)'); else falha('depois da lenta: ' + JSON.stringify({ n: t4.length, abas: f2?.abas }));
    await r.ctx.close(); }

  // ========== 6. Página rolada e movimento reduzido ==========
  rel.push('6. Lista longa rolada e "reduzir movimento"');
  { const r = await abrir(b, { muitos: 95, h: 700 }); const { pg } = r;
    await pg.evaluate(() => window.scrollTo(0, 1200)); await pg.waitForTimeout(150); const y0 = await pg.evaluate(() => Math.round(scrollY));
    await pg.click(`${V} li.np-it >> nth=30 >> .np-it-abrir`); await pg.waitForFunction((V) => !!document.querySelector(V + ' .np-pf'), V, { timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(200);
    const y1 = await pg.evaluate(() => Math.round(scrollY));
    if (y0 > 600 && y1 === 0) ok(`abrir um processo com a lista rolada (${y0} px) mostra a ficha do começo`); else falha(`rolagem: ${y0} → ${y1}`);
    await r.ctx.close(); }
  { const r = await abrir(b, {}); const { pg } = r; await pg.emulateMedia({ reducedMotion: 'reduce' });
    await clicarProc(pg); await pg.waitForFunction((V) => !!document.querySelector(V + ' .np-pf'), V, { timeout: 4000 }).catch(() => {});
    const f = await pg.evaluate((V) => { const e = document.querySelector(V + ' .np-pf'); const cs = getComputedStyle(e); return { nome: cs.animationName, dur: parseFloat(cs.animationDuration) }; }, V);
    if (f.nome === 'none' || f.dur <= 0.001) ok('com "reduzir movimento" ligado no sistema, a ficha aparece sem animação'); else falha('movimento reduzido: ' + JSON.stringify(f));
    await r.ctx.close(); }
  { const r = await abrir(b, { casca: 'v2' }); const { pg, erros } = r;
    await pg.evaluate((id) => window.PP_PROCESSOS.abrir(id), U1); await pg.waitForTimeout(900);
    const e = await pg.evaluate((V) => ({ ficha: !!document.querySelector(V + ' .card.pf'), entra: !!document.querySelector(V + ' .np-entra'), hash: location.hash }), V);
    if (e.ficha && !e.entra && e.hash === '#processos/' + U1 && !erros.filter((x) => !/realtime|websocket|ERR_FAILED|net::/i.test(x)).length) ok('aparência anterior (V2): a ficha abre como antes, sem as classes de transição, com o endereço próprio'); else falha('V2: ' + JSON.stringify(e) + ' ' + JSON.stringify(erros.slice(0, 2)));
    await r.ctx.close(); }

  await b.close(); srv.close && srv.close();
  const txt = rel.join('\n') + '\n\n' + (falhas ? `${falhas} falha(s).` : 'Tudo certo.'); fs.writeFileSync(path.join(OUT, 'relatorio.txt'), txt); console.log(txt); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
