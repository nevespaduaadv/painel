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
    if (l1.length === 1 && l1[0].k === 'ficha' && l1[0].esq && l1[0].t < 400) ok(`primeira passada na hora (${l1[0].t} ms depois do clique), sem esperar a rede`); else falha('primeira passada: ' + JSON.stringify(l1));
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

  srv.close && srv.close();

  /* =====================================================================================================================
     Segunda leva (10/12, depois do piloto): Hoje, Publicações e Tarefas. Cada tela usa as fixtures do seu laboratório.
     ===================================================================================================================== */
  const cabeca = (lab, nomes) => { let s2 = fs.readFileSync(path.join(process.cwd(), 'docs/qa/' + lab + '-lab.cjs'), 'utf8'); s2 = s2.slice(0, s2.lastIndexOf('\n(async () => {')).replace(/const OUT = process\.argv\[2\] \|\| '[^']+'/, "const OUT = '" + OUT.replace(/'/g, "\\'") + "'");
    const X = {}; new Function('module', 'exports', 'require', '__dirname', 'process', s2 + '\nmodule.exports={' + nomes + '};')(X, X, require, path.join(process.cwd(), 'docs/qa'), process); return X.exports; };
  /* passadas de uma tela: cada vez que os filhos diretos da view são trocados (a faixa de abas do Jurídico não conta) */
  const observar = (pg, view) => pg.evaluate((view) => { const v = document.querySelector(view); window.__fz = { log: [], t0: performance.now() };
    new MutationObserver((ms) => { const n = ms.flatMap((m) => [...m.addedNodes]).filter((x) => x.nodeType === 1 && !x.classList.contains('hub-tabs')); if (!n.length) return;
      window.__fz.log.push({ t: Math.round(performance.now() - window.__fz.t0), esq: n.some((x) => x.classList.contains('np-esqueleto')), erro: n.some((x) => x.classList.contains('np-erro')), entra: n.every((x) => x.classList.contains('np-entra')), chega: n.filter((x) => !x.classList.contains('np-toolbar')).every((x) => x.classList.contains('np-chega')), barraChega: n.some((x) => x.classList.contains('np-toolbar') && x.classList.contains('np-chega')) }); }).observe(v, { childList: true }); }, view);
  const zerar = (pg) => pg.evaluate(() => { window.__fz.log = []; window.__fz.t0 = performance.now(); });
  const lerLog = (pg) => pg.evaluate(() => window.__fz.log);
  const irTela = (pg, tab) => pg.evaluate((t) => { location.hash = '#' + t; }, tab);
  const atrasar = async (r, tabela, contar) => { await r.ctx.route(/supabase\.co\/rest\/v1\//, async (rota) => { const u = new URL(rota.request().url()); const t = u.pathname.replace('/rest/v1/', ''); if (rota.request().method() !== 'GET') return rota.fallback();
    if (contar) contar[t] = (contar[t] || 0) + 1; const ms = typeof tabela === 'function' ? tabela(t, u) : tabela[t]; if (ms === 'erro') return rota.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: 'falha fictícia' }) });
    if (ms) await new Promise((f) => setTimeout(f, ms)); return rota.fallback(); }); };

  // ========== 7. Hoje ==========
  rel.push('7. Tela Hoje com a rede atrasada (prazos em 300 ms, agenda em 450, cartões "agora" em 200)');
  { const H = cabeca('hoje-agenda-avisos', 'servir,contexto,chromium'); const srvH = await H.servir();
    const LAT = { v_prazos: 300, v_tarefas: 250, colaboradores: 200, tarefa_eventos: 150, v_tickets: 150, v_agenda: 450, ts_cronometros: 200, v_publicacoes: 200, solicitacoes_faturamento: 150, apontamentos_horas: 150 };
    { const r = await H.contexto(b, { hash: '#clientes' }); const { pg, escritas } = r; const ped = {}; await atrasar(r, LAT, ped); await observar(pg, '#view-painel'); await zerar(pg);
      await irTela(pg, 'painel'); await pg.waitForFunction(() => !!document.querySelector('#view-painel .np-hoje-obra'), null, { timeout: 8000 }).catch(() => {});
      const foto = () => pg.evaluate(() => { const v = document.querySelector('#view-painel'); return { itens: v.querySelectorAll('li.np-it').length, resumo: v.querySelector('.np-resumo')?.textContent.replace(/\s+/g, ' ').trim(), cartoes: v.querySelectorAll('.np-agora, .np-hoje-cartao, .np-cartao').length, titulo: document.title }; });
      const f1 = await foto(); await pg.waitForTimeout(1500); const f2 = await foto(); const l = await lerLog(pg);
      rel.push(`        medição: ${l.length} passada(s) aos ${l.map((x) => x.t + ' ms' + (x.esq ? ' (esqueleto)' : '')).join(' e ')}`);
      if (l.length === 2 && l[0].esq && !l[1].esq && l[0].t < 400) ok('a tela Hoje é desenhada 2 vezes: o esqueleto na hora e o conteúdo inteiro de uma vez (antes: 6 passadas, com os blocos chegando um a um)'); else falha('passadas de Hoje: ' + JSON.stringify(l));
      /* 15/12: o mínimo era 480 ms e a verificação automática falhou duas vezes com 473; a agenda, que é o que mais demora aqui, responde em 450 */
      if (l[1] && l[1].t >= 430 && l[1].t < 1300) ok(`o conteúdo vem quando prazos, agenda e cartões "agora" chegaram (${l[1].t} ms)`); else falha('hora do conteúdo: ' + JSON.stringify(l));
      if (JSON.stringify(f1) === JSON.stringify(f2) && f1.itens > 0) ok(`nada chega depois: ${f1.itens} itens e o resumo "${(f1.resumo || '').slice(0, 60)}" iguais 1,5 s mais tarde`); else falha('conteúdo mudou depois: ' + JSON.stringify([f1, f2]));
      if (l[0]?.entra && l[1] && l[1].chega && !l[1].barraChega) ok('o esqueleto entra com a transição (np-entra); o conteúdo esmaece ao chegar (np-chega) e a barra de cima não pisca'); else falha('classes de transição: ' + JSON.stringify(l));
      if (/^Hoje · Meu dia — Neves Pádua Advocacia$/.test(f1.titulo)) ok('título da aba: "' + f1.titulo + '"'); else falha('título: ' + f1.titulo);
      if (['v_prazos', 'v_agenda', 'ts_cronometros'].every((k) => ped[k] === 1)) ok('cada consulta saiu uma vez (prazos, agenda, cronômetro)'); else falha('consultas: ' + JSON.stringify(ped));
      /* recarga com a tela aberta (tempo real ou depois de gravar): o conteúdo fica */
      await zerar(pg); const sumiu = pg.evaluate(() => new Promise((f) => { let n = 0; const t0 = performance.now(); const olha = () => { if (!document.querySelector('#view-painel .np-hoje-obra')) n++; if (performance.now() - t0 < 900) requestAnimationFrame(olha); else f(n); }; olha(); }));
      await pg.evaluate(() => { window.PP_PAINEL.recarregar(); render(); }); const nS = await sumiu; const l2 = await lerLog(pg);
      if (nS === 0 && !l2.some((x) => x.esq)) ok('recarregar com a tela aberta: o conteúdo fica na tela até o novo chegar (antes voltava ao esqueleto)'); else falha(`conteúdo sumiu em ${nS} quadro(s): ` + JSON.stringify(l2));
      /* voltar à tela depois de sair: uma passada, com a transição */
      await irTela(pg, 'clientes'); await pg.waitForTimeout(300); await zerar(pg); await irTela(pg, 'painel'); await pg.waitForTimeout(500); const l3 = await lerLog(pg);
      if (l3.length === 1 && l3[0].entra && !l3[0].esq) ok('voltar a Hoje: uma passada, já com o conteúdo, com a transição de entrada'); else falha('segunda visita: ' + JSON.stringify(l3));
      await irTela(pg, 'agenda'); await pg.waitForTimeout(500); const ag = await pg.evaluate(() => ({ entra: !!document.querySelector('#view-agenda > .np-entra'), tit: document.title }));
      if (ag.entra && /^Agenda · /.test(ag.tit)) ok('as demais telas também entram com a transição (Agenda), e o título da aba acompanha ("' + ag.tit.split(' — ')[0] + '")'); else falha('agenda: ' + JSON.stringify(ag));
      if (!escritas.filter((x) => !/lembretes/.test(x)).length) ok('nenhuma gravação'); else falha('escritas: ' + JSON.stringify(escritas.slice(0, 3)));
      await r.ctx.close(); }
    { const r = await H.contexto(b, { hash: '#clientes' }); const { pg } = r; const ped = {}; let falhar = true; await atrasar(r, (t) => (t === 'v_prazos' && falhar ? 'erro' : LAT[t]), ped); await observar(pg, '#view-painel'); await zerar(pg);
      await irTela(pg, 'painel'); await pg.waitForFunction(() => !!document.querySelector('#view-painel .np-erro'), null, { timeout: 6000 }).catch(() => {}); await pg.waitForTimeout(1200);
      const e = await pg.evaluate(() => ({ erro: document.querySelector('#view-painel .np-erro')?.textContent, esq: !!document.querySelector('#view-painel .np-esqueleto'), calmo: /Nada pendente/.test(document.querySelector('#view-painel')?.textContent || '') }));
      if (/Não foi possível carregar/.test(e.erro || '') && /Tentar de novo/.test(e.erro || '') && !e.esq && !e.calmo && ped.v_prazos === 1) ok('se os prazos não carregam: aviso com "Tentar de novo" (antes: esqueleto e novas tentativas em laço), sem mostrar "nada pendente" e sem repetir a consulta sozinho'); else falha('falha de carga: ' + JSON.stringify([e, ped.v_prazos]));
      falhar = false; await pg.click('#view-painel .np-erro .lnk'); await pg.waitForFunction(() => !!document.querySelector('#view-painel .np-hoje-obra'), null, { timeout: 6000 }).catch(() => {});
      if (await pg.evaluate(() => !!document.querySelector('#view-painel .np-hoje-obra') && !document.querySelector('#view-painel .np-erro'))) ok('"Tentar de novo" carrega a tela'); else falha('tentar de novo não carregou');
      await r.ctx.close(); }
    { const r = await H.contexto(b, { hash: '#clientes' }); const { pg } = r; await atrasar(r, { ...LAT, v_agenda: 3600 }); await observar(pg, '#view-painel'); await zerar(pg);
      await irTela(pg, 'painel'); await pg.waitForFunction(() => !!document.querySelector('#view-painel .np-hoje-obra'), null, { timeout: 8000 }).catch(() => {}); const la = await lerLog(pg);
      if (la.length === 2 && la[1].t >= 2400 && la[1].t < 3300) ok(`agenda lenta (3,6 s): aos ${la[1].t} ms a tela mostra o que já chegou, sem ficar presa`); else falha('espera de Hoje: ' + JSON.stringify(la));
      await pg.waitForTimeout(1600); const lb = await lerLog(pg); if (lb.length === 3) ok('quando a agenda responde, a tela se completa (3 passadas no pior caso)'); else falha('depois da agenda: ' + JSON.stringify(lb));
      await r.ctx.close(); }
    srvH.close && srvH.close(); }

  // ========== 8. Publicações ==========
  rel.push('8. Publicações — "Tratar publicação" com histórico, resumo e prazo sugerido chegando depois (250 a 400 ms)');
  { const P2 = cabeca('publicacoes', 'servir,abrir,chromium,dia'); const srvP = await P2.servir(); const VP = '#view-publicacoes';
    const jsonR = (rota, corpo) => rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: JSON.stringify(corpo) });
    const comDados = async (r, lat) => r.ctx.route(/supabase\.co\/rest\/v1\/(v_tarefas|v_dossie|publicacao_fontes|publicacao_prazos)/, async (rota) => { const u = new URL(rota.request().url()); const t = u.pathname.split('/').pop(); const sp = u.searchParams; if (rota.request().method() !== 'GET') return rota.fallback();
      if (t === 'v_tarefas' && sp.get('processo_id') && /concluida_por_nome/.test(sp.get('select') || '')) { await new Promise((f) => setTimeout(f, lat.hist)); return jsonR(rota, [{ id: 'th1', numero: 11, titulo: 'Contestar a ação', status: 'aberta', prazo: P2.dia(4), prazo_fatal: true, responsavel_nome: 'Lucas Teste' }, { id: 'th2', numero: 9, titulo: 'Juntar procuração', status: 'concluida', prazo: P2.dia(-9), concluida_em: P2.dia(-10) + 'T12:00:00Z', concluida_por_nome: 'Ana Teste', responsavel_nome: 'Ana Teste' }]); }
      if (t === 'v_dossie' && sp.get('processo_id') && sp.get('origem') === 'eq.registro') { await new Promise((f) => setTimeout(f, lat.hist)); return jsonR(rota, [{ quando: new Date(Date.now() - 864e5).toISOString(), autor: 'Ana Teste', texto: 'Anotação fictícia sobre o processo.' }]); }
      if (t === 'publicacao_fontes' && sp.get('publicacao_id') === 'eq.101') { await new Promise((f) => setTimeout(f, lat.sync)); return jsonR(rota, [{ publicacao_id: 101, fonte: 'sync', resumo: 'Resumo fictício: intimação para manifestação em quinze dias sobre os documentos juntados.', tipo_ato: 'intimacao' }]); }
      if (t === 'publicacao_prazos' && sp.get('publicacao_id') === 'eq.101') { await new Promise((f) => setTimeout(f, lat.sync)); return jsonR(rota, [{ id: 'z1', publicacao_id: 101, origem: 'sync', rotulo: 'Manifestação', data_sugerida: P2.dia(12), estado: 'sugerido', data_conferida: null, tarefa_id: null }]); }
      return rota.fallback(); });
    const tp = (pg) => pg.evaluate(() => { const c = document.querySelector('#modalHost .np-tp'); if (!c) return null; const y = (s) => { const e = c.querySelector(s); return e && !e.hidden ? Math.round(e.getBoundingClientRect().top * 10) / 10 : null; };
      return { esperando: c.classList.contains('np-tp-esperando'), chegou: c.classList.contains('np-tp-chegou'), opac: getComputedStyle(c).opacity, anim: getComputedStyle(c).animationName, titulo: !!document.querySelector('#modalHost h2, #modalHost .np-m-t, #modalHost .modal-h'), teor: y('.np-tp-teor'), opcoes: y('.np-tp-dec button'), hist: (() => { const h = c.querySelector('.np-tp-hist'); if (!h || h.hidden || !h.open) return 0; const t = h.textContent; return (/Contestar a ação/.test(t) ? 1 : 0) + (/1 concluída|Juntar procuração/.test(t) ? 1 : 0) + (/Anotação fictícia|1 anotação/.test(t) ? 1 : 0); })(), sync: y('.np-tp-sync'), sug: y('.np-tp-sug') }; });
    { const r = await P2.abrir(b, {}); const { pg } = r; await comDados(r, { hist: 400, sync: 250 });
      const tit = await pg.evaluate(() => document.title); if (/^Publicações · Jurídico — Neves Pádua Advocacia$/.test(tit)) ok('título da aba: "' + tit + '" (antes: "Clientes")'); else falha('título: ' + tit);
      await irTela(pg, 'clientes'); await pg.waitForTimeout(300); await observar(pg, VP); await zerar(pg); await irTela(pg, 'publicacoes'); await pg.waitForTimeout(500); const le = await lerLog(pg);
      if (le.length === 1 && le[0].entra && !le[0].esq) ok('chegar em Publicações: uma passada, com a transição de entrada'); else falha('entrada em Publicações: ' + JSON.stringify(le));
      const t0 = Date.now(); await pg.evaluate((V) => document.querySelector(V + ' li.np-it[data-id="101"] .np-it-abrir, ' + V + ' li.np-it .np-it-abrir').click(), VP); await pg.waitForFunction(() => !!document.querySelector('#modalHost .np-tp'), null, { timeout: 4000 });
      const a = await tp(pg);
      if (a && a.esperando && a.opac === '0' && a.titulo) ok('a janela abre na hora (título e botões) e o conteúdo espera o que ela busca'); else falha('abertura do Tratar: ' + JSON.stringify(a));
      await pg.waitForFunction(() => document.querySelector('#modalHost .np-tp')?.classList.contains('np-tp-chegou'), null, { timeout: 4000 }).catch(() => {}); const dt = Date.now() - t0; const c1 = await tp(pg);
      await pg.waitForTimeout(700); const c2 = await tp(pg);
      rel.push(`        medição: conteúdo mostrado aos ~${dt} ms; texto a ${c1?.teor} px e opções a ${c1?.opcoes} px; 0,7 s depois: ${c2?.teor} e ${c2?.opcoes} px`);
      if (c1 && c1.chegou && !c1.esperando && c1.anim === 'np-chega' && dt >= 380 && dt < 690) ok(`o conteúdo aparece de uma vez, quando tudo chegou (~${dt} ms), esmaecendo`); else falha('revelação: ' + JSON.stringify([dt, c1]));
      if (c1 && c1.hist === 3 && c1.sync != null && c1.sug != null) ok('ao aparecer já traz o histórico do processo aberto (2 tarefas e 1 anotação), o resumo e o prazo sugerido'); else falha('conteúdo ao aparecer: ' + JSON.stringify(c1));
      if (c1 && c2 && c1.teor === c2.teor && c1.opcoes === c2.opcoes && c1.sug === c2.sug) ok('nada pula depois de aparecer (antes o histórico, o resumo e o prazo sugerido empurravam o texto e as opções)'); else falha('pulou: ' + JSON.stringify([c1, c2]));
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); await pg.evaluate(() => { document.querySelector('#modalHost')?.replaceChildren(); document.querySelector('#app')?.removeAttribute('inert'); });
      /* recarregar a mesma página mantém a lista; trocar de dia mostra o esqueleto */
      await zerar(pg); const sumiuL = pg.evaluate((V) => new Promise((f) => { let n = 0; const t0 = performance.now(); const olha = () => { if (!document.querySelector(V + ' li.np-it')) n++; if (performance.now() - t0 < 700) requestAnimationFrame(olha); else f(n); }; olha(); }), VP);
      await pg.evaluate(() => { window.PP_PUBLICACOES.recarregar(); render(); }); const nL = await sumiuL;
      if (nL === 0) ok('recarregar a mesma página (como depois de tratar): a lista fica na tela até a nova chegar'); else falha(`lista sumiu em ${nL} quadro(s)`);
      await r.ctx.close(); }
    { const r = await P2.abrir(b, {}); const { pg } = r; await comDados(r, { hist: 200, sync: 2000 });
      const t0 = Date.now(); await pg.evaluate((V) => document.querySelector(V + ' li.np-it[data-id="101"] .np-it-abrir, ' + V + ' li.np-it .np-it-abrir').click(), VP);
      await pg.waitForFunction(() => document.querySelector('#modalHost .np-tp')?.classList.contains('np-tp-chegou'), null, { timeout: 4000 }).catch(() => {}); const dt = Date.now() - t0; const c = await tp(pg);
      if (c && c.chegou && dt >= 650 && dt < 1300 && c.hist === 3 && c.sync == null) ok(`consulta lenta (2 s): o conteúdo aparece em ~${dt} ms com o que já chegou; a janela não fica vazia esperando`); else falha('espera do Tratar: ' + JSON.stringify([dt, c]));
      await r.ctx.close(); }
    { const r = await P2.abrir(b, { porDia: true }); const { pg } = r; await atrasar(r, { v_publicacoes: 400 }); await observar(pg, VP); await zerar(pg);
      await pg.click(VP + ' .np-pub-dia-nav .np-ib >> nth=0'); await pg.waitForTimeout(150); const meio = await pg.evaluate((V) => ({ esq: !!document.querySelector(V + ' .np-esqueleto'), itens: document.querySelectorAll(V + ' li.np-it').length }), VP);
      if (meio.esq && meio.itens === 0) ok('trocar de dia continua mostrando o esqueleto (a lista é outra; não se mostra a do dia anterior)'); else falha('troca de dia: ' + JSON.stringify(meio));
      await pg.waitForFunction((V) => document.querySelectorAll(V + ' li.np-it').length > 0, VP, { timeout: 8000 }).catch(() => {}); const lg = await lerLog(pg); const ult = lg[lg.length - 1];
      if (ult && !ult.esq && ult.chega && !ult.barraChega) ok('quando o dia chega, a lista esmaece no lugar do esqueleto'); else falha('chegada do dia: ' + JSON.stringify(lg));
      await r.ctx.close(); }
    srvP.close && srvP.close(); }

  // ========== 9. Tarefas ==========
  rel.push('9. Tarefas e prazos');
  { const T2 = cabeca('tarefas', 'servir,contexto,chromium'); const srvT = await T2.servir(); const VT = '#view-tarefas';
    { const r = await T2.contexto(b, {}); const { pg } = r; await pg.waitForFunction((V) => document.querySelectorAll(V + ' li.np-it').length > 0, VT, { timeout: 15000 }).catch(() => {});
      await irTela(pg, 'clientes'); await pg.waitForTimeout(300); await observar(pg, VT); await zerar(pg); await irTela(pg, 'tarefas'); await pg.waitForTimeout(500); const le = await lerLog(pg); const tit = await pg.evaluate(() => document.title);
      if (le.length === 1 && le[0].entra && !le[0].esq) ok('chegar em Tarefas: uma passada, com a transição de entrada'); else falha('entrada em Tarefas: ' + JSON.stringify(le));
      if (/^Tarefas e prazos · Meu dia — Neves Pádua Advocacia$/.test(tit)) ok('título da aba: "' + tit + '"'); else falha('título: ' + tit);
      await atrasar(r, { v_tarefas: 400 }); await zerar(pg); const sumiuT = pg.evaluate((V) => new Promise((f) => { let n = 0; const t0 = performance.now(); const olha = () => { if (!document.querySelector(V + ' li.np-it')) n++; if (performance.now() - t0 < 900) requestAnimationFrame(olha); else f(n); }; olha(); }), VT);
      await pg.evaluate(() => { window.PP_TAREFAS.recarregar(); render(); }); const nT = await sumiuT; const lt = await lerLog(pg);
      if (nT === 0 && !lt.some((x) => x.esq)) ok('recarregar (como depois de gravar, ou quando outra pessoa mexe numa tarefa): a lista fica na tela até a nova chegar (antes voltava ao esqueleto)'); else falha(`lista sumiu em ${nT} quadro(s): ` + JSON.stringify(lt));
      await pg.emulateMedia({ reducedMotion: 'reduce' }); await irTela(pg, 'clientes'); await pg.waitForTimeout(300); await irTela(pg, 'tarefas'); await pg.waitForTimeout(100);
      const rm = await pg.evaluate((V) => { const e = document.querySelector(V + ' > .np-entra'); if (!e) return null; const cs = getComputedStyle(e); return { nome: cs.animationName, dur: parseFloat(cs.animationDuration) }; }, VT);
      if (rm && (rm.nome === 'none' || rm.dur <= 0.001)) ok('com "reduzir movimento" ligado, a tela aparece sem animação'); else falha('movimento reduzido: ' + JSON.stringify(rm));
      await r.ctx.close(); }
    srvT.close && srvT.close(); }

  // ========== 10. Demais telas: passadas juntas ==========
  rel.push('10. Demais telas — os redesenhos pedidos por consultas que terminam quase juntas viram uma passada só');
  { const I2 = cabeca('integracoes', 'servir,contexto'); const srvI = await I2.servir();
    const lat = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 997; return 120 + (h % 7) * 50; };   /* 120 a 420 ms, sempre o mesmo para cada tabela */
    const passadas = (pg, sel) => pg.evaluate((sel) => { window.__ps?.mo.disconnect(); const log = []; const t0 = performance.now(); const mo = new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((x) => x.nodeType === 1 && !x.classList.contains('hub-tabs')))) log.push(Math.round(performance.now() - t0)); }); mo.observe(document.querySelector(sel), { childList: true }); window.__ps = { log, mo }; }, sel);
    const lerP = (pg) => pg.evaluate(() => window.__ps.log);
    const visita = async (pg, sel, hash, espera = 1800) => { await passadas(pg, sel); await pg.evaluate((h) => { location.hash = h; }, hash); await pg.waitForTimeout(espera); return lerP(pg); };
    { const r = await I2.contexto(b, { hash: '#clientes' }); const { pg, erros } = r; await atrasar(r, (t) => lat(t)); await pg.waitForTimeout(1500);
      const c1 = await visita(pg, '#main', '#clientes/c1'); const tit = await pg.evaluate(() => document.title); const entra = await pg.evaluate(() => document.querySelector('#view-clientes > #main')?.classList.contains('np-entra'));
      rel.push(`        medição: abrir um cliente = ${c1.length} passada(s) aos ${c1.join(' e ')} ms; Negociações e Base de conhecimento medidas abaixo`);
      if (c1.length === 2 && c1[0] < 400) ok('abrir um cliente: 2 passadas (na hora e quando tudo chegou); antes eram 4, uma por consulta'); else falha('passadas do cliente: ' + JSON.stringify(c1));
      if (/^Empresa Alfa Ltda · Carteira — Neves Pádua Advocacia$/.test(tit) && entra) ok('cliente aberto: transição de entrada e título da aba com o nome do cliente ("' + tit.split(' — ')[0] + '")'); else falha('título/transição do cliente: ' + JSON.stringify([tit, entra]));
      const cp = await visita(pg, '#main', '#clientes/c2/processos'); if (cp.length === 2) ok('aba Processos de outro cliente: 2 passadas (antes 4, com consultas repetidas das pastas)'); else falha('processos do cliente: ' + JSON.stringify(cp));
      const ng = await visita(pg, '#view-negociacoes', '#negociacoes'); if (ng.length === 2) ok('Negociações: 2 passadas (antes 3)'); else falha('negociações: ' + JSON.stringify(ng));
      const kb = await visita(pg, '#view-conhecimento', '#conhecimento'); if (kb.length === 2) ok('Base de conhecimento: 2 passadas (antes 3)'); else falha('conhecimento: ' + JSON.stringify(kb));
      /* um clique no meio da espera é atendido na hora; um redesenho pedido por consulta espera */
      await pg.evaluate(() => { location.hash = '#clientes'; }); await pg.waitForTimeout(600); await passadas(pg, '#view-agenda');
      const g = await pg.evaluate(async () => { location.hash = '#agenda'; await new Promise((f) => setTimeout(f, 60)); const n0 = window.__ps.log.length; const est = window.NP_JUNTAR.estado();
        render(); const semClique = window.__ps.log.length; await new Promise((f) => setTimeout(f, 0));
        const bt = document.createElement('button'); bt.onclick = () => render(); document.body.append(bt); bt.click(); bt.remove(); await Promise.resolve(); await new Promise((f) => setTimeout(f, 0)); const comClique = window.__ps.log.length; return { n0, est, semClique, comClique }; });
      if (g.est.aberta && g.est.rede > 0 && g.comClique > g.n0) ok('durante a espera, o redesenho pedido por um clique acontece na hora (a tela nunca fica surda ao que a pessoa faz)'); else falha('clique durante a espera: ' + JSON.stringify(g));
      await pg.waitForTimeout(1500);
      /* desligado: volta ao comportamento anterior */
      await pg.evaluate(() => { localStorage.setItem('np-junta', '0'); location.hash = '#clientes'; }); await pg.waitForTimeout(600);
      const c3 = await visita(pg, '#main', '#clientes/c3'); await pg.evaluate(() => localStorage.removeItem('np-junta'));
      if (c3.length >= 3) ok(`com a chave "np-junta" = 0 neste navegador, volta a desenhar a cada consulta (${c3.length} passadas): serve para desligar se for preciso`); else falha('chave de desligar: ' + JSON.stringify(c3));
      const errosJs = erros.filter((e) => !/realtime|websocket|ERR_FAILED|net::|marked|jsdelivr/i.test(e)); if (!errosJs.length) ok('nenhum erro de script'); else falha('erros: ' + JSON.stringify(errosJs.slice(0, 3)));
      await r.ctx.close(); }
    srvI.close && srvI.close(); }

  await b.close();
  const txt = rel.join('\n') + '\n\n' + (falhas ? `${falhas} falha(s).` : 'Tudo certo.'); fs.writeFileSync(path.join(OUT, 'relatorio.txt'), txt); console.log(txt); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
