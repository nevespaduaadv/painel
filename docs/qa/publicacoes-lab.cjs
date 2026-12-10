/* Laboratório da entrega visual V9 — Jurídico → Publicações em V3.1, com as marcas da integração AtendeDireito Sync.
   Playwright + Chromium locais; reaproveita o servidor e as fixtures fictícias do integracoes-lab. TODA chamada a *.supabase.co
   é interceptada; nada sai da máquina; nenhuma chamada ao fornecedor.
   Uso: NODE_PATH=<módulos> node docs/qa/publicacoes-lab.cjs [pasta de saída]  (padrão /tmp/publicacoes-lab)
   Dois cenários: (A) como o beta está hoje — sem a migração 0114: só DJEN, integração "não instalada", comandos desativados;
   (B) com a 0114 e dados fictícios do Sync: origem, prazo a conferir × conferido, fontes divergentes, conferência humana.
   Verifica também: nenhuma gravação ao navegar, só leitura, V2 intacta, as 8 combinações. */
const fs = require('fs'); const path = require('path');
const OUT = process.argv[2] || '/tmp/publicacoes-lab'; fs.mkdirSync(OUT, { recursive: true });
const srcI = fs.readFileSync(path.join(process.cwd(), 'docs/qa/integracoes-lab.cjs'), 'utf8');
const headI = srcI.slice(0, srcI.indexOf('(async () => {')).replace(/^const rel = \[\].*$/m, '').replace("const OUT = process.argv[2] || '/tmp/integracoes-lab'; fs.mkdirSync(OUT, { recursive: true });", "const OUT = '" + OUT.replace(/'/g, "\\'") + "';");
const M = {}; new Function('module', 'exports', 'require', '__dirname', 'process', headI + '\nmodule.exports={servir,contexto,dia,medirContraste,medirAlvos};')(M, M, require, path.join(process.cwd(), 'docs/qa'), process);
const { servir, contexto, dia, medirContraste, medirAlvos } = M.exports;
const { chromium } = require('playwright'); require('./_popup.cjs');
const rel = []; let falhas = 0; const ok = (m) => rel.push('  ok    ' + m); const falha = (m) => { falhas++; rel.push('  FALHA ' + m); };
const b0 = { tribunal: 'TJSP', orgao: '2ª Vara Cível de Franca', tipo_comunicacao: 'Intimação', tipo_documento: 'Despacho', lida: true, ignorada: false, sem_vinculo: false, providencia: null, tarefas_atribuidas: 0, tarefas_atribuidas_abertas: 0, destinatarios: [{ nome: 'Empresa Alfa Ltda', polo: 'passivo' }], link: 'https://exemplo.invalid/doc' };
const PUB = [
  { ...b0, id: 101, data_disponibilizacao: dia(-6), numero_processo: '1000001-11.2026.8.26.0196', processo_id: 'p1', cliente_id: 'c1', cliente_nome: 'Empresa Alfa Ltda', lida: false, dias_para_tratar: -2, prazo_tratamento: dia(-2), resumo: 'Manifeste-se a parte em 15 dias.', texto: 'Texto fictício da intimação 101. Manifeste-se a parte em 15 dias.', tarefa_id: 't-101', tarefa_status: 'aberta', tarefa_prazo: dia(-2) },
  { ...b0, id: 102, data_disponibilizacao: dia(-2), numero_processo: '2000002-22.2026.8.26.0196', processo_id: null, cliente_id: null, cliente_nome: null, sem_vinculo: true, cliente_sugerido_id: 'c3', cliente_sugerido_nome: 'Gama Comércio Ltda', dias_para_tratar: 0, prazo_tratamento: dia(0), resumo: 'Cite-se.', texto: 'Texto fictício 102.' },
  { ...b0, id: 105, data_disponibilizacao: dia(-1), numero_processo: '1000002-22.2026.8.26.0196', processo_id: 'p2', cliente_id: 'c1', cliente_nome: 'Empresa Alfa Ltda', dias_para_tratar: 1, prazo_tratamento: dia(1), resumo: 'Sentença publicada.', texto: 'Texto fictício 105.', tarefa_id: 't-105', tarefa_status: 'aberta', tarefa_prazo: dia(12), tarefas_atribuidas: 1, tarefas_atribuidas_abertas: 1, atribuidas_para: 'Lucas Teste' },
  { ...b0, id: 103, data_disponibilizacao: dia(-9), numero_processo: '1000001-11.2026.8.26.0196', processo_id: 'p1', cliente_id: 'c1', cliente_nome: 'Empresa Alfa Ltda', providencia: 'gerou_prazo', tratada_por_nome: 'Ana Teste', tratada_em: new Date(Date.now() - 8 * 864e5).toISOString(), tempestiva: true, resumo: 'Decisão.', texto: 'Texto fictício 103.' },
  { ...b0, id: 104, data_disponibilizacao: dia(-12), numero_processo: '3000003-33.2026.8.26.0196', processo_id: null, cliente_id: null, sem_vinculo: true, ignorada: true, resumo: 'Homônimo.', texto: 'Texto fictício 104.' },
];
const PUB_SYNC = [
  { ...b0, id: -1, data_disponibilizacao: dia(0), numero_processo: '1000001-11.2026.8.26.0196', processo_id: 'p1', cliente_id: 'c1', cliente_nome: 'Empresa Alfa Ltda', lida: false, dias_para_tratar: 2, prazo_tratamento: dia(2), tipo_documento: 'Decisão', resumo: 'Rejeito os embargos.', texto: 'Texto fictício da intimação recebida pelo Sync.', link: null },
  { ...b0, id: -2, data_disponibilizacao: dia(-6), numero_processo: '1000001-11.2026.8.26.0196', processo_id: 'p1', cliente_id: 'c1', cliente_nome: 'Empresa Alfa Ltda', dias_para_tratar: 1, prazo_tratamento: dia(1), resumo: 'Mesmo processo e dia, texto diferente.', texto: 'Texto fictício diferente.', link: null },
];
const FONTES = [
  { id: 1, publicacao_id: -1, fonte: 'sync', casamento: 'origem', divergencias: [], conciliada_em: null, primeira_vez: new Date().toISOString(), resumo: 'O juiz rejeitou a impugnação e determinou o prosseguimento da execução. A parte executada pode recorrer.', tipo_ato: 'Decisão interlocutória' },
  { id: 2, publicacao_id: 105, fonte: 'sync', casamento: 'identica', divergencias: [], conciliada_em: null, primeira_vez: new Date().toISOString() },
  { id: 3, publicacao_id: -2, fonte: 'sync', casamento: 'provavel', divergencias: [{ campo: 'possivel_duplicata', nosso: 101, fonte: 'x-2' }], conciliada_em: null, primeira_vez: new Date().toISOString() },
];
const PRAZOS = [
  { id: 11, publicacao_id: -1, origem: 'sync', rotulo: 'Embargos de declaração (5 dias)', data_sugerida: dia(7), estado: 'sugerido', data_conferida: null, fatal: null, tarefa_id: null },
  { id: 12, publicacao_id: -1, origem: 'sync', rotulo: 'Agravo de instrumento (15 dias)', data_sugerida: dia(21), estado: 'sugerido', data_conferida: null, fatal: null, tarefa_id: null },
  { id: 13, publicacao_id: 105, origem: 'sync', rotulo: 'Apelação (15 dias)', data_sugerida: dia(14), estado: 'corrigido', data_conferida: dia(12), fatal: true, conferido_por: 'u-outra', revisao_pendente: true, revisao_motivo: 'prazo fatal', conferido_por_nome: 'Ana Teste', conferido_em: new Date().toISOString(), observacao: 'Feriado local conferido nos autos.', tarefa_id: 't-105' },
];
const REL = [{ mes: '2026-11', tratada_por_nome: 'Ana Teste', publicacoes: 5, tratadas: 1, tempestivas: 1, pendentes_vencidas: 1, gerou_prazo: 1, nada_a_fazer: 0, duplicidade: 0, encaminhadas: 0, media_dias_para_tratar: 1 }];
/* 07/12: histórico do processo na tela Tratar — tarefas e anotações fictícias do processo p1 */
const HIST_T = [
  { id: '11111111-1111-4111-8111-111111111101', numero: 501, titulo: 'Audiência de Conciliação', status: 'aberta', prazo: dia(-3), hora: '14:00:00', prazo_fatal: true, concluida_em: null, responsavel_nome: 'Nara Teste', concluida_por_nome: null, publicacao_id: null },
  { id: '11111111-1111-4111-8111-111111111102', numero: 502, titulo: 'Agravo de instrumento — confeccionar e enviar para revisão', status: 'em_andamento', prazo: dia(9), hora: null, prazo_fatal: false, concluida_em: null, responsavel_nome: 'Caio Teste', concluida_por_nome: null, publicacao_id: -1 },
  { id: '11111111-1111-4111-8111-111111111103', numero: 480, titulo: 'Réplica — protocolar', status: 'concluida', prazo: dia(-40), hora: null, prazo_fatal: true, concluida_em: new Date(Date.now() - 41 * 864e5).toISOString(), responsavel_nome: 'Caio Teste', concluida_por_nome: 'Caio Teste', publicacao_id: null },
  { id: '11111111-1111-4111-8111-111111111104', numero: 470, titulo: 'Relembrar cliente da audiência', status: 'concluida', prazo: dia(-60), hora: null, prazo_fatal: false, concluida_em: new Date(Date.now() - 60 * 864e5).toISOString(), responsavel_nome: 'Nara Teste', concluida_por_nome: 'Ana Teste', publicacao_id: null },
  { id: '11111111-1111-4111-8111-111111111105', numero: 460, titulo: 'Contestação — protocolar', status: 'concluida', prazo: dia(-90), hora: null, prazo_fatal: true, concluida_em: new Date(Date.now() - 92 * 864e5).toISOString(), responsavel_nome: 'Caio Teste', concluida_por_nome: 'Caio Teste', publicacao_id: null },
  { id: '11111111-1111-4111-8111-111111111106', numero: 450, titulo: 'Juntar procuração', status: 'concluida', prazo: dia(-120), hora: null, prazo_fatal: false, concluida_em: new Date(Date.now() - 121 * 864e5).toISOString(), responsavel_nome: 'Nara Teste', concluida_por_nome: 'Nara Teste', publicacao_id: null },
  { id: '11111111-1111-4111-8111-111111111107', numero: 440, titulo: 'Analisar publicação: Despacho · 1000001-11.2026.8.26.0196', status: 'concluida', prazo: dia(-30), hora: null, prazo_fatal: false, concluida_em: new Date(Date.now() - 30 * 864e5).toISOString(), responsavel_nome: 'Ana Teste', concluida_por_nome: 'Ana Teste', publicacao_id: 101 },
];
const HIST_N = [
  { quando: new Date(Date.now() - 41 * 864e5).toISOString(), autor: 'Caio Teste', texto: 'Réplica protocolada.' },
  { quando: new Date(Date.now() - 55 * 864e5).toISOString(), autor: 'Caio Teste', texto: 'Réplica/impugnação à contestação — fica a parte autora intimada para, no prazo de 15 (quinze) dias úteis, manifestar-se sobre a contestação e documentos juntados pela parte ré, em mov. 72.1. '.repeat(3) },
  { quando: new Date(Date.now() - 92 * 864e5).toISOString(), autor: 'Ana Teste', texto: 'Contestação conferida e protocolada.' },
  { quando: new Date(Date.now() - 121 * 864e5).toISOString(), autor: null, texto: 'Procuração juntada aos autos.' },
];
const V = '#view-publicacoes';
async function abrir(b, o = {}) {
  const r = await contexto(b, { hash: '#publicacoes', ...o, escrita: (m, p, c) => (o.escrita && o.escrita(m, p, c)) || (/rpc\/pode_conferir_prazo/.test(p) ? { status: 200, body: !o.semAtribuicao } : null) });
  const json = (rota, corpo, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: JSON.stringify(corpo) });
  /* 06/12: a lista é uma página por DIA DE CHEGADA (created_at). Por padrão tudo "chegou hoje" (os cenários antigos seguem vendo a lista inteira);
     com o.porDia as fixtures se espalham: 102 e 105 hoje, 101 há 2 dias, 103 e 104 há 5 dias. O mock passa a respeitar os filtros da consulta. */
  const CHEGADA = { 101: -2, 103: -5, 104: -5 }; const chegou = (x) => dia(o.porDia ? (CHEGADA[x.id] || 0) : 0) + 'T15:00:00Z';
  r.mov = { n: 0 }; let falhar = o.erro || 0; const lista = (o.vazio ? [] : [...(o.sync ? [...PUB_SYNC, ...PUB] : PUB), ...(o.mais || [])]).map((x) => ({ ...x, created_at: chegou(x) }));
  const filtrar = (u) => { let l = lista; const sp = u.searchParams;
    for (const c of sp.getAll('created_at')) { const m = /^(gte|lt)\.(.+)$/.exec(c); if (!m) continue; const t = new Date(m[2]).getTime(); l = l.filter((x) => m[1] === 'gte' ? new Date(x.created_at).getTime() >= t : new Date(x.created_at).getTime() < t); }
    if (sp.get('monitoramento') === 'eq.false') l = l.filter((x) => !x.monitoramento); if (sp.get('providencia') === 'is.null') l = l.filter((x) => !x.providencia); if (sp.get('ignorada') === 'eq.false') l = l.filter((x) => !x.ignorada);
    const mi = /^eq\.(-?\d+)$/.exec(sp.get('id') || ''); if (mi) l = l.filter((x) => String(x.id) === mi[1]); return l; };
  await r.ctx.route(/supabase\.co\/rest\/v1\/(v_publicacoes|integracoes|publicacao_fontes|publicacao_prazos|publicacao_historico|sync_encontrados|v_tarefas|v_dossie)/, (rota) => {
    const u = new URL(rota.request().url()); const p = u.pathname; if (rota.request().method() !== 'GET') return rota.fallback();
    /* 07/12: histórico do processo (só as consultas filtradas por processo; as demais seguem para o mock geral) */
    if (p.startsWith('/rest/v1/v_tarefas') || p.startsWith('/rest/v1/v_dossie')) { const pid = /^eq\.(.+)$/.exec(u.searchParams.get('processo_id') || '')?.[1]; if (!pid) return rota.fallback(); if (o.histErro) return json(rota, { message: 'falha fictícia' }, 500); r.histPedidos = (r.histPedidos || []).concat(p.slice(9) + ':' + pid + ':' + (u.searchParams.get('status') || u.searchParams.get('origem') || '')); return json(rota, o.hist && pid === 'p1' ? (p.startsWith('/rest/v1/v_tarefas') ? HIST_T : HIST_N) : []); }
    if (p.startsWith('/rest/v1/v_publicacoes_resumo')) return json(rota, { ultimos_7d: 4, nao_lidas: 1, sem_vinculo: 1, ultima_busca: new Date().toISOString(), erros_recentes: 0, total: lista.length, ultima_data: dia(-1) });
    if (p.startsWith('/rest/v1/v_publicacoes_tempestividade')) return json(rota, REL);
    if (p.startsWith('/rest/v1/v_publicacoes') && u.searchParams.get('monitoramento') === 'eq.true') { r.mov.n++; return json(rota, o.movs || []); } /* 0153: seção de movimentações da aba Monitoramento */
    if (p.startsWith('/rest/v1/v_publicacoes')) { if (falhar > 0) { falhar--; return json(rota, { message: 'falha fictícia' }, 500); } return json(rota, filtrar(u)); }
    if (p.startsWith('/rest/v1/integracoes')) return o.sync ? json(rota, { ativo: !!o.ativo, estado: o.ativo ? { conexao: 'ok', verificado_em: new Date().toISOString() } : {}, atualizado_em: null }) : json(rota, { code: '42P01', message: 'relation "public.integracoes" does not exist' }, 404);
    if (p.startsWith('/rest/v1/publicacao_fontes')) return json(rota, o.sync ? FONTES : []);
    if (p.startsWith('/rest/v1/publicacao_prazos')) return json(rota, o.sync ? PRAZOS : []);
    if (p.startsWith('/rest/v1/sync_encontrados') && o.encIdx) return json(rota, /numero_mascara/.test(u.searchParams.get('select') || '') ? (o.encLista || []) : o.encIdx);
    if (p.startsWith('/rest/v1/sync_encontrados')) return json(rota, o.achados ? [{ numero: '10000011120268260196' }] : []); // processo achado pelo monitor de CPF/CNPJ (marca laranja)
    return json(rota, []);
  });
  await r.pg.reload({ waitUntil: 'load' });
  await r.pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden && typeof S !== 'undefined', null, { timeout: 20000 });
  await r.pg.evaluate(() => { if (S.tab !== 'publicacoes') { S.tab = 'publicacoes'; render(); } });
  if (o.erro || o.vazio) await r.pg.waitForFunction((V) => document.querySelector(V + ' .np-erro, ' + V + ' .np-vazio'), V, { timeout: 15000 });
  else if (o.casca !== 'v2') await r.pg.waitForFunction((V) => document.querySelector(V + ' li.np-it'), V, { timeout: 15000 });
  else await r.pg.waitForFunction((V) => document.querySelector(V + ' table tbody tr'), V, { timeout: 15000 });
  /* 25/11: a linha das integrações só aparece com falha ou por “Mais ações → Ver integrações”; os roteiros abaixo a conferem, então é aberta aqui */
  if (o.casca !== 'v2' && !o.erro && !o.vazio) { r.fontesPorPadrao = await r.pg.evaluate((V) => !!document.querySelector(V + ' .np-pub-fontes'), V); await r.pg.evaluate(() => window.PP_PUBLICACOES?.verIntegracoes?.(true)); await r.pg.waitForTimeout(150); }
  await r.pg.waitForTimeout(500);
  return r;
}
const estado = (pg) => pg.evaluate((V) => {
  const t = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : null;
  const linha = (id) => { const li = document.querySelector(`${V} li.np-it[data-id="${id}"]`); if (!li) return null; return { regua: [...li.classList].filter(c => /^r-/.test(c)).join(), naoLida: li.classList.contains('np-nao-lida'), prazo: t(li.querySelector('.np-it-prazo')), titulo: t(li.querySelector('.np-it-abrir .tx')), ctx: t(li.querySelector('.np-it-abrir .ctx')), marcas: [...li.querySelectorAll('.np-it-dir .np-marca')].map(m => m.textContent + '|' + [...m.classList].filter(c => c !== 'np-marca' && c !== 'np-so-largo').join()), quem: t(li.querySelector('.np-quem')) }; };
  return { resumo: t(document.querySelector(V + ' .np-resumo')), chips: [...document.querySelectorAll(V + ' .np-chipf')].map(c => t(c)), grupos: [...document.querySelectorAll(V + ' .np-grp')].map(g => t(g.querySelector('.np-grp-h'))), ids: [...document.querySelectorAll(V + ' li.np-it')].map(li => li.dataset.id),
    fontes: t(document.querySelector(V + ' .np-pub-fontes')), rodape: t(document.querySelector(V + ' .np-rodape')), v2: !!document.querySelector(V + ' .kpis, ' + V + ' table, ' + V + ' .head'), pilulas: document.querySelectorAll(V + ' .pill').length,
    l101: linha('101'), l102: linha('102'), l105: linha('105'), s1: linha('-1'), s2: linha('-2') };
}, V);
const painel = (pg) => pg.evaluate((V) => { const p = document.querySelector(V + ' .np-painel'); if (!p || p.hidden) return null; const t = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : null; const props = {}; p.querySelectorAll('.np-props dt').forEach(dt => props[t(dt)] = t(dt.nextElementSibling));
  return { titulo: t(p.querySelector('h2')), props, secoes: [...p.querySelectorAll('.np-sec h3')].map(t), botoes: [...p.querySelectorAll('.np-p-pe .np-btn, .np-painel-pe .np-btn')].map(t), todosBotoes: [...p.querySelectorAll('.np-btn')].map(t),
    prazos: [...p.querySelectorAll('.np-pub-pz > li')].map(li => ({ t: t(li.querySelector('.t')), dl: t(li.querySelector('dl')), ac: [...li.querySelectorAll('.ac .np-btn')].map(t) })), diverg: [...p.querySelectorAll('.np-pub-dv > li')].map(li => ({ tx: t(li), ac: [...li.querySelectorAll('.ac .np-btn')].map(t) })), texto: t(p.querySelector('.np-pub-texto')) }; }, V);
const lateral = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

(async () => {
  const srv = await servir(); const b = await chromium.launch();
  // ========== A. como o beta está hoje (sem a 0114) ==========
  rel.push('A. Publicações V3.1 sem a integração instalada — é o estado do beta hoje (perfil admin, 1440 px)');
  { const { ctx, pg, erros, escritas } = await abrir(b, {});
    const e = await estado(pg);
    if (/^3 a analisar/.test(e.resumo) && /1 fora do prazo de análise/.test(e.resumo) && /1 sem processo/.test(e.resumo) && !/conferir/.test(e.resumo)) ok(`resumo: "${e.resumo}" (sem contagem de prazos a conferir enquanto a integração não existe)`); else falha('resumo: ' + e.resumo);
    if (JSON.stringify(e.grupos.map(g => g.replace(/\s*\d+$/, ''))) === JSON.stringify(['Análise fora do prazo', 'A analisar', 'Analisadas', 'Ignoradas'])) ok('grupos pela situação: fora do prazo → a analisar → analisadas → ignoradas'); else falha('grupos: ' + JSON.stringify(e.grupos));
    if (e.l101 && e.l101.regua === 'r-late' && e.l101.naoLida && /análise vencida há 2 d/.test(e.l101.prazo) && /Empresa Alfa Ltda · Despacho · TJSP/.test(e.l101.ctx)) ok(`101: régua de atraso, não lida em destaque, "${e.l101.prazo}"`); else falha('101: ' + JSON.stringify(e.l101));
    if (e.l102 && e.l102.regua === 'r-att' && e.l102.marcas.some(m => /^sem processo\|att/.test(m)) && /parece ser de Gama/.test(e.l102.ctx)) ok('102: analisar hoje, "sem processo", cliente sugerido no contexto'); else falha('102: ' + JSON.stringify(e.l102));
    if (e.l105 && /Lucas/.test(e.l105.quem || '') && e.l105.marcas[0] === 'DJEN|np-orig,o-djen' && !e.l105.marcas.some(m => /Portal|CPF/.test(m))) ok('105: tarefa atribuída aparece com o responsável; origem em verde (DJEN), a primeira marca da linha (04/12)'); else falha('105: ' + JSON.stringify(e.l105));
    if (!e.chips.some(c => /Prazo a conferir|Fontes divergentes/.test(c)) && e.chips.some(c => /^A analisar\s*3$/.test(c)) && e.chips.some(c => /^Sem processo\s*1$/.test(c)) && !e.v2 && !e.pilulas) ok('filtros com contagem; sem filtros do Sync; nada da tela V2 (cartões, tabela, pílulas)'); else falha('chips: ' + JSON.stringify([e.chips, e.v2, e.pilulas]));
    if (/Diário de Justiça · última busca/.test(e.fontes) && /Captura nos tribunais · não instalada neste ambiente/.test(e.fontes)) ok(`fontes: "${e.fontes}"`); else falha('fontes: ' + e.fontes);
    await pg.click(V + ' .np-pub-fontes .np-link'); await pg.waitForTimeout(300);
    const integ = await pg.evaluate(() => [...document.querySelectorAll('#np-pop .np-pub-integ-ac .np-btn')].map(x => x.textContent + ':' + x.disabled));
    if (JSON.stringify(integ) === JSON.stringify(['Testar conexão:true', 'Sincronizar agora:true', 'Ligar:true'])) ok('"Ver integração": Testar conexão, Sincronizar agora e Ligar aparecem DESATIVADOS'); else falha('integração: ' + JSON.stringify(integ));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-integracao.png') }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); await pg.evaluate(() => { if (document.querySelector('#np-pop.on')) window.NPUI?.fecharPop?.(); }); await pg.waitForTimeout(150); // no runner o Esc às vezes chega antes do foco voltar ao balão
    { /* 26/11: clicar numa publicação pendente abre uma tela só, com o texto e as opções de tratamento */
      const pend = await pg.evaluate(() => { const p = window.PP_PUBLICACOES.lista().find(x => !x.providencia && !x.ignorada && String(x.id) !== '101'); return p ? String(p.id) : null; /* a 101 é usada adiante como não lida (abrir o tratamento marca como lida) */ });
      if (pend) { await pg.click(`${V} li.np-it[data-id="${pend}"] .np-it-abrir`); await pg.waitForTimeout(700);
        const m = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); return c ? { titulo: c.querySelector('h2')?.textContent.trim(), prov: !!c.querySelector('.np-tp-seg'), texto: (c.textContent || '').length > 200, detalhes: [...c.querySelectorAll('button')].some(b => /Ver detalhes/.test(b.textContent)), painel: !![...document.querySelectorAll('.np-painel')].find(x => !x.hidden && x.getClientRects().length) } : null; });
        if (m && /Tratar publicação/.test(m.titulo) && m.prov && m.texto && m.detalhes && !m.painel) ok('publicação pendente abre direto em “Tratar publicação” (texto + providência + Ver detalhes), sem pop-up intermediário'); else falha('tela única de tratamento: ' + JSON.stringify(m));
        await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren()); await pg.waitForTimeout(300); }
      else falha('sem publicação pendente no cenário para testar a tela única'); }
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("101")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(700); const p = await painel(pg);
    if (p && p.titulo === '1000001-11.2026.8.26.0196' && /recebida/.test(p.props['Situação']) && p.props['Origem'] === 'DJEN' && /abrir no tribunal/.test(p.props['Link'] || '') && /Texto fictício da intimação 101/.test(p.texto) && !/sem processo/.test(p.props['Processo']) && !p.secoes.includes('Prazos')) ok(`painel 101: situação "${p.props['Situação']}", origem "${p.props['Origem']}", texto integral, sem seção de prazos`); else falha('painel 101: ' + JSON.stringify(p));
    if (p && ['Tratar', 'Atribuir tarefa', 'Marcar como lida'].every(x => p.todosBotoes.includes(x))) ok('ações do painel = as da tela atual: Tratar, Atribuir tarefa, Marcar como lida'); else falha('botões: ' + JSON.stringify(p && p.todosBotoes));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-painel.png') });
    await pg.click(V + ' .np-seg button:has-text("Tempestividade")'); await pg.waitForTimeout(700);
    const relOk = await pg.evaluate((V) => /Tempestividade por mês/.test(document.querySelector(V + ' .np-pub-rel')?.textContent || '') && !document.querySelector(V + ' li.np-it'), V);
    if (relOk) ok('vista "Tempestividade": relatório do módulo atual, sem a lista'); else falha('tempestividade');
    await pg.click(V + ' .np-seg button:has-text("Publicações")'); await pg.waitForTimeout(400);
    if (!escritas.length) ok('nenhuma gravação ao listar, filtrar, abrir o painel e trocar de vista'); else falha('escritas: ' + JSON.stringify(escritas.slice(0, 3)));
    // ler não é tratar: marcar como lida muda só a leitura
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("101")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(500); const nL = escritas.length; await pg.click(`${V} .np-painel .np-btn:has-text("Marcar como lida")`); await pg.waitForTimeout(600);
    const wl = escritas.slice(nL); if (wl.length === 1 && /^PATCH \/rest\/v1\/publicacoes/.test(wl[0]) && /\{"lida":true\}/.test(wl[0]) && !/providencia|tratada/.test(wl[0])) ok('"Marcar como lida" grava só a leitura (lida = true): não registra providência nem tratamento'); else falha('lida: ' + JSON.stringify(wl));
    if (!erros.length) ok('sem erro de script'); else falha('erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }
  // ========== B. com a 0114 e dados fictícios do Sync ==========
  rel.push('B. Com a integração instalada e desligada, e registros fictícios vindos do Sync');
  { const { ctx, pg, erros, escritas } = await abrir(b, { sync: true });
    const e = await estado(pg);
    if (/^5 a analisar/.test(e.resumo) && /1 prazo a conferir/.test(e.resumo) && /1 prazo em revisão/.test(e.resumo) && e.l105.marcas.some(m => /^prazo em revisão\|att/.test(m))) ok(`resumo: "${e.resumo}"`); else falha('resumo: ' + e.resumo);
    if (e.chips.some(c => /^Prazo a conferir\s*1$/.test(c)) && e.chips.some(c => /^Fontes divergentes\s*1$/.test(c)) && /Captura nos tribunais · desligada/.test(e.fontes)) ok('filtros "Prazo a conferir" e "Fontes divergentes"; integração mostrada como desligada'); else falha('chips: ' + JSON.stringify([e.chips, e.fontes]));
    if (e.s1 && e.s1.marcas.some(m => /^2 prazos a conferir\|att/.test(m)) && e.s1.marcas[0] === 'Portal|np-orig,o-portal' && !e.s1.marcas.some(m => /DJEN|CPF/.test(m))) ok('recebida pela captura nos tribunais: origem em azul (Portal) e marca "2 prazos a conferir"'); else falha('-1: ' + JSON.stringify(e.s1));
    if (e.l105 && e.l105.marcas.slice(0, 2).join() === 'DJEN|np-orig,o-djen,Portal|np-orig,o-portal' && !e.l105.marcas.some(m => /conferir/.test(m))) ok('mesma comunicação nas duas fontes: UMA linha com as duas origens (DJEN verde + Portal azul); prazo já conferido não aparece como pendência'); else falha('105: ' + JSON.stringify(e.l105));
    if (e.s2 && e.s2.marcas.some(m => /^fontes divergentes\|att/.test(m))) ok('possível duplicata: linha própria com "fontes divergentes"'); else falha('-2: ' + JSON.stringify(e.s2));
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("-1")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(700); let p = await painel(pg);
    if (p && p.secoes.includes('Prazos') && p.prazos.length === 2 && /a conferir/.test(p.prazos[0].t) && /Sugerido/.test(p.prazos[0].dl) && !/plataforma/.test(p.prazos[0].dl) && !/Conferido/.test(p.prazos[0].dl) && JSON.stringify(p.prazos[0].ac) === JSON.stringify(['Confirmar', 'Corrigir', 'Descartar']) && p.props['Origem'] === 'Portal') ok('painel: duas hipóteses de prazo "a conferir", só com a data sugerida; ações Confirmar, Corrigir, Descartar'); else falha('painel -1: ' + JSON.stringify(p));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-prazos.png') });
    await pg.click(`${V} .np-pub-pz > li:first-child .ac .np-btn:has-text("Confirmar")`); await pg.waitForTimeout(500);
    const antes = escritas.length; await pg.click('button.np-f-salvar'); await pg.waitForTimeout(800);
    const ch = escritas.slice(antes).filter(x => /rpc\/publicacao_prazo_conferir/.test(x));
    if (ch.length === 1 && /"p_prazo":11/.test(ch[0]) && /"p_decisao":"confirmar"/.test(ch[0]) && /"p_fatal":false/.test(ch[0])) ok('Confirmar → uma chamada de conferência (prazo 11, decisão "confirmar", fatal só se marcado); nada antes do clique'); else falha('conferir: ' + JSON.stringify(escritas.slice(antes)));
    if (escritas.slice(0, antes).every(x => /rpc\/(prazo_revisor|pode_conferir_prazo)/.test(x))) ok('nenhuma gravação até a pessoa registrar a conferência'); else falha('escritas antes: ' + JSON.stringify(escritas.slice(0, 3)));
    await pg.waitForFunction((V) => document.querySelector(V + ' li.np-it'), V, { timeout: 15000 }); await pg.waitForTimeout(400);
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("105")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(700); p = await painel(pg);
    if (p && p.prazos.length === 1 && /corrigido/.test(p.prazos[0].t) && /fatal/.test(p.prazos[0].t) && /Conferido por\s*Ana Teste/.test(p.prazos[0].dl) && /Registrado\s*na tarefa/.test(p.prazos[0].dl) && /Feriado local/.test(p.prazos[0].dl) && /aguardando revisão/.test(p.prazos[0].t) && /Revisão\s*pendente · prazo fatal/.test(p.prazos[0].dl) && JSON.stringify(p.prazos[0].ac) === JSON.stringify(['Reabrir'])) ok('prazo conferido: sugerido × conferido lado a lado, "fatal" marcado pela pessoa, quem e quando, tarefa, observação; "aguardando revisão" visível; quem não é revisor só tem Reabrir'); else falha('painel 105: ' + JSON.stringify(p && p.prazos));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-conferido.png') });
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("-2")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(700); p = await painel(pg);
    if (p && p.secoes.includes('Fontes divergentes') && /Pode ser a mesma comunicação da publicação 101/.test(p.diverg[0].tx) && JSON.stringify(p.diverg[0].ac) === JSON.stringify(['É a mesma comunicação', 'São comunicações diferentes'])) ok('fontes divergentes: explicação e conciliação humana ("é a mesma" / "são diferentes")'); else falha('painel -2: ' + JSON.stringify(p && p.diverg));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-divergencia.png') });
    // modo só leitura (quem não tem acesso ao Jurídico não vê a aba; a recusa da conferência está nos testes do banco, casos de permissão da 0114)
    await pg.evaluate(() => { S.canWrite = false; render(); }); await pg.waitForTimeout(400);
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("-1")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(600); p = await painel(pg);
    if (p && !p.todosBotoes.some(x => /Tratar|Atribuir|Confirmar|Vincular|Marcar/.test(x))) ok('só leitura: painel sem ações'); else falha('só leitura: ' + JSON.stringify(p && p.todosBotoes));
    if (!erros.length) ok('sem erro de script'); else falha('erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }
  { /* 07/12: histórico do processo na tela Tratar — tarefas e anotações já feitas, só leitura */
    const r0 = await abrir(b, { sync: true, hist: true }); const { ctx, pg, erros, escritas } = r0; const n0 = escritas.length;
    await pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await pg.waitForTimeout(1100);
    const ler = () => pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); const h = c.querySelector('.np-tp-hist'); const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
      return { vis: vis(h), aberto: !!h?.open, cab: h?.querySelector('summary')?.textContent || '', tarefas: [...(h?.querySelectorAll('.np-tp-h-l') || [])].map(a => ({ t: a.querySelector('.t').textContent, d: a.querySelector('.d').textContent, dir: a.querySelector('.dir').textContent, href: a.getAttribute('href'), alvo: a.target })), notas: [...(h?.querySelectorAll('.np-tp-h-n') || [])].map(n => n.textContent.slice(0, 60)), rod: [...(h?.querySelectorAll('.np-tp-h-f .lnk') || [])].map(x => x.textContent), antesDoTeor: !!h && !!(h.compareDocumentPosition(c.querySelector('.np-tp-teor')) & Node.DOCUMENT_POSITION_FOLLOWING), sx: c.scrollWidth > c.clientWidth + 1, txt: h?.textContent || '' }; });
    const h1 = await ler();
    if (h1.vis && h1.aberto && /2 tarefas abertas · 4 concluídas · 4 anotações/.test(h1.cab) && h1.antesDoTeor) ok('histórico do processo: aparece aberto, antes do teor, com a contagem (2 abertas · 4 concluídas · 4 anotações)'); else falha('histórico (cabeçalho): ' + JSON.stringify({ vis: h1.vis, aberto: h1.aberto, cab: h1.cab, antes: h1.antesDoTeor }));
    /* 10/12: concluídas e abertas em quadros separados — primeiro as 3 concluídas mais recentes, depois as abertas */
    if (h1.tarefas.length === 5 && /Réplica — protocolar/.test(h1.tarefas[0].t) && [0, 1, 2].every(i => /concluída/.test(h1.tarefas[i].dir) && !/fatal/.test(h1.tarefas[i].dir)) && /Audiência de Conciliação/.test(h1.tarefas[3].t) && /fatal/.test(h1.tarefas[3].dir) && /atrasada/.test(h1.tarefas[3].dir) && /Nara Teste/.test(h1.tarefas[3].dir) && /14:00/.test(h1.tarefas[3].d) && /desta publicação/.test(h1.tarefas[4].dir) && /fazendo/.test(h1.tarefas[4].dir)) ok('histórico: as 3 concluídas mais recentes primeiro; depois as abertas (atrasada, fatal, hora e responsável) e a marca “desta publicação”'); else falha('histórico (tarefas): ' + JSON.stringify(h1.tarefas));
    { const q = await pg.evaluate(() => [...document.querySelectorAll('#modalHost .np-tp-hist .np-tp-h-q')].map(x => ({ cls: x.className.replace('np-tp-h-q ', ''), tit: x.querySelector('.np-tp-h-r')?.textContent, n: x.querySelectorAll('.np-tp-h-l, .np-tp-h-n').length, concl: [...x.querySelectorAll('.np-tp-h-l .dir')].filter(d => /concluída/.test(d.textContent)).length })));
      if (q.length === 3 && q[0].cls === 'feitas' && q[0].tit === 'Concluídas · 3 mais recentes de 4' && q[0].n === 3 && q[0].concl === 3 && q[1].cls === 'abertas' && q[1].tit === 'Em aberto · 2' && q[1].n === 2 && q[1].concl === 0 && q[2].cls === 'notas' && /^Anotações da equipe · 3 mais recentes de 4$/.test(q[2].tit)) ok('histórico em três quadros, cada um com título e contagem: Concluídas, Em aberto e Anotações (nenhuma concluída no quadro das abertas)'); else falha('quadros do histórico: ' + JSON.stringify(q)); }
    if (h1.tarefas.every(t => /^#tarefas\/[0-9a-f-]{36}$/.test(t.href) && t.alvo === '_blank') && !/Analisar publicação/.test(h1.txt)) ok('histórico: cada tarefa abre em outra aba pelo link direto; tarefas antigas “Analisar publicação” não aparecem'); else falha('histórico (links): ' + JSON.stringify(h1.tarefas.map(t => t.href)));
    if (h1.notas.length === 3 && /Caio Teste/.test(h1.notas[0]) && /Réplica protocolada/.test(h1.notas[0]) && h1.rod.some(x => /Mostrar tudo \(mais 2\)/.test(x)) && h1.rod.some(x => /abrir o processo/.test(x))) ok('histórico: 3 anotações mais recentes com data e autor; “Mostrar tudo (mais 2)” e atalho para o processo'); else falha('histórico (anotações): ' + JSON.stringify({ n: h1.notas, rod: h1.rod }));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-tratar-historico.png') });
    await pg.click('#modalHost .np-tp-h-f button.lnk'); await pg.waitForTimeout(250); const h2 = await ler();
    if (h2.tarefas.length === 6 && h2.notas.length === 4 && h2.rod.some(x => /Mostrar menos/.test(x)) && !h2.sx && !/null|undefined/.test(h2.txt)) ok('histórico: “Mostrar tudo” traz as 6 tarefas e as 4 anotações; sem rolagem lateral nem null/undefined'); else falha('histórico (tudo): ' + JSON.stringify({ t: h2.tarefas.length, n: h2.notas.length, rod: h2.rod, sx: h2.sx }));
    if (escritas.length === n0 + escritas.slice(n0).filter(x => /publicacoes/.test(x)).length && (r0.histPedidos || []).some(x => /^v_tarefas:p1:neq\.cancelada$/.test(x)) && (r0.histPedidos || []).some(x => /^v_dossie:p1:eq\.registro$/.test(x))) ok('histórico: só consulta (tarefas não canceladas e anotações do processo); nada é gravado além de marcar a publicação como lida'); else falha('histórico (consultas): ' + JSON.stringify({ ped: r0.histPedidos, esc: escritas.slice(n0) }));
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300); const h3 = await ler();
    if (h3.vis && !h3.sx && await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)) ok('histórico em 390 px: sem rolagem lateral'); else falha('histórico 390: ' + JSON.stringify({ vis: h3.vis, sx: h3.sx }));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-390-light-tratar-historico.png') });
    if (!erros.length) ok('histórico: sem erro de script'); else falha('histórico erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close();
    // processo sem histórico → uma linha fechada; publicação sem processo → bloco oculto; falha na consulta → aviso, sem travar a tela
    const r1 = await abrir(b, { sync: true });
    await r1.pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await r1.pg.waitForTimeout(900);
    const v1 = await r1.pg.evaluate(() => { const h = document.querySelector('#modalHost .np-tp-hist'); return { vis: !!h && !h.hidden, aberto: h?.open, cab: h?.querySelector('summary')?.textContent || '' }; });
    await r1.pg.evaluate(() => { document.querySelector('#modalHost').replaceChildren(); window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '102')); }); await r1.pg.waitForTimeout(900);
    const v2 = await r1.pg.evaluate(() => { const h = document.querySelector('#modalHost .np-tp-hist'); return { existe: !!h, oculto: !!h?.hidden }; });
    if (v1.vis && !v1.aberto && /sem tarefas nem anotações/.test(v1.cab) && v2.existe && v2.oculto) ok('histórico: processo sem registros → linha “sem tarefas nem anotações”; publicação sem processo → bloco não aparece'); else falha('histórico (vazio/sem processo): ' + JSON.stringify({ v1, v2 }));
    await r1.ctx.close();
    const r2 = await abrir(b, { sync: true, histErro: true });
    await r2.pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await r2.pg.waitForTimeout(900);
    const v3 = await r2.pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); const h = c.querySelector('.np-tp-hist'); return { cab: h?.querySelector('summary')?.textContent || '', seg: c.querySelectorAll('.np-tp-seg button').length, teor: !!c.querySelector('.np-tp-teor')?.textContent }; });
    if (/não foi possível carregar/.test(v3.cab) && v3.seg > 0 && v3.teor) ok('histórico: se a consulta falha, avisa no próprio bloco e a tela de tratamento segue utilizável'); else falha('histórico (erro): ' + JSON.stringify(v3));
    await r2.ctx.close(); }
  { /* 07/12 (controladoria): publicação já tratada ganha “Novo prazo” — acrescenta prazo ou tarefa sem reabrir o tratamento */
    const r0 = await abrir(b, { sync: true, hist: true, escrita: (m, p) => (m === 'POST' && /\/rest\/v1\/tarefas/.test(p) ? { status: 201, body: { id: 't-novo', titulo: 'x' } } : null) }); const { ctx, pg, erros, escritas } = r0;
    const corpos = []; pg.on('request', (rq) => { if (rq.method() !== 'GET' && /\/rest\/v1\/tarefas(\?|$)/.test(rq.url())) { let d = null; try { d = JSON.parse(rq.postData() || 'null'); } catch (e) {} corpos.push(d); } });
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe('103')); await pg.waitForTimeout(700);
    const pn = await painel(pg); const pend = await (async () => { await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe('101')); await pg.waitForTimeout(500); const x = await painel(pg); await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe('103')); await pg.waitForTimeout(500); return x; })();
    if (pn && pn.todosBotoes.includes('Novo prazo') && !pn.todosBotoes.includes('Tratar') && pend && !pend.todosBotoes.includes('Novo prazo') && pend.todosBotoes.includes('Tratar')) ok('publicação já tratada: painel com “Novo prazo” (e sem “Tratar”); a pendente continua só com “Tratar”'); else falha('novo prazo (painel): ' + JSON.stringify({ t: pn && pn.todosBotoes, p: pend && pend.todosBotoes }));
    const n0 = escritas.length;
    await pg.click(V + ' .np-painel button:has-text("Novo prazo")'); await pg.waitForTimeout(1000);
    const m = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); if (!c) return null; const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
      return { tit: c.querySelector('h2')?.textContent.trim(), seg: vis(c.querySelector('.np-tp-seg')), nota: c.querySelector('.np-tp-add .np-tp-nota')?.textContent || '', prazo: !!c.querySelector('#tr-prazo')?.value, bloco: vis(c.querySelector('[data-v="gerou_prazo"]')), resp: vis(c.querySelector('#tr-resp')), extra: vis(c.querySelector('.np-tp-ex-add')), hist: /desta publicação|Histórico do processo/.test(c.querySelector('.np-tp-hist')?.textContent || ''), btn: (c.querySelector('.np-f-salvar') || c.querySelector('button.btn.primary'))?.textContent.trim() }; });
    if (m && m.tit === 'Novo prazo desta publicação' && !m.seg && /já foi tratada/.test(m.nota) && /não muda/.test(m.nota) && m.prazo && m.bloco && m.resp && m.extra && m.hist) ok('“Novo prazo”: abre direto no bloco de prazo (tipo, responsável, outras tarefas), sem as opções de providência, com o aviso de que a publicação já foi tratada e o histórico do processo ao lado'); else falha('novo prazo (tela): ' + JSON.stringify(m));
    if (m && /^Criar tarefa$|^Criar \d+ tarefas$/.test(m.btn || '')) ok(`botão de salvar sem “e concluir” (${m.btn})`); else falha('novo prazo (botão): ' + JSON.stringify(m && m.btn));
    await pg.selectOption('#modalHost #tr-resp', { index: 1 }); await pg.fill('#modalHost #tr-obs', 'Segundo prazo do mesmo ato: recolher custas.'); await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(1100);
    const novas = escritas.slice(n0); const linhas = corpos.flatMap((d) => Array.isArray(d) ? d : [d]).filter(Boolean);
    if (linhas.length >= 1 && linhas.every((l) => String(l.publicacao_id) === '103' && l.processo_id === 'p1' && l.responsavel_id && l.prazo) && /Segundo prazo/.test(linhas[0].descricao || '')) ok(`salvar: ${linhas.length} tarefa(s) nova(s) ligada(s) à mesma publicação e ao processo`); else falha('novo prazo (tarefas): ' + JSON.stringify(linhas).slice(0, 400));
    if (!novas.some((x) => /rpc\/publicacao_tratar|rpc\/publicacao_reabrir/.test(x)) && !novas.some((x) => /PATCH \/rest\/v1\/publicacoes/.test(x) && /observacao_tratamento|providencia|tratada/.test(x))) ok('salvar: não chama o tratamento de novo, não reabre e não troca a observação nem a providência da publicação'); else falha('novo prazo (escritas): ' + JSON.stringify(novas).slice(0, 500));
    if (await pg.evaluate(() => !document.querySelector('#modalHost')?.firstElementChild)) ok('tela fecha ao salvar'); else falha('novo prazo: a tela não fechou');
    if (!erros.length) ok('novo prazo: sem erro de script'); else falha('novo prazo erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }
  { /* 26/11: a tela Tratar mostra a leitura do Sync (resumo + prazos sugeridos); nada vem marcado e “Usar” só preenche */
    const { ctx, pg, erros, escritas } = await abrir(b, { sync: true });
    await pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await pg.waitForTimeout(900);
    const a = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0; return { resumo: vis(c.querySelector('.np-tp-sync')) && /rejeitou a impugnação/.test(c.querySelector('.np-tp-sync').textContent), usar: [...c.querySelectorAll('.np-tp-sug button')].length, marcado: [...c.querySelectorAll('.np-tp-seg button')].filter(x => x.getAttribute('aria-pressed') === 'true').length }; });
    if (a.resumo && a.usar === 2 && a.marcado === 0) ok('Tratar com Sync: resumo da plataforma e 2 prazos sugeridos à vista; nenhuma providência vem marcada'); else falha('Tratar com Sync (abrir): ' + JSON.stringify(a));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-tratar-sync.png') });
    await pg.click('#modalHost .np-tp-sug li:first-child button'); await pg.waitForTimeout(500);
    const u = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); return { prov: c.querySelector('.np-tp-seg button[aria-pressed="true"]')?.dataset.o, prazo: c.querySelector('#tr-prazo').value, fatal: c.querySelector('#tr-fatal').checked, tit: c.querySelector('#tr-tit').value, sx: c.scrollWidth > c.clientWidth + 1 }; });
    if (u.prov === 'gerou_prazo' && u.prazo === PRAZOS[0].data_sugerida && u.fatal === false && /^Embargos de declaração/.test(u.tit) && !u.sx) ok('“Usar” escolhe “Criar tarefa ou prazo” e preenche data e título com a sugestão; prazo fatal continua desmarcado'); else falha('Tratar com Sync (usar): ' + JSON.stringify(u));
    { const g = escritas.filter((x) => /tarefas|publicacao_prazo|rpc\/publicacao_/.test(JSON.stringify(x))); if (!g.length) ok('usar a sugestão não cria tarefa nem confere prazo: só preenche a tela'); else falha('gravou ao usar a sugestão: ' + JSON.stringify(g).slice(0, 200)); }
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-tratar-sync-usado.png') });
    { /* 26/11: criar a tarefa a partir da sugestão registra a conferência do prazo junto, sem abrir segunda tarefa */
      await pg.selectOption('#modalHost #tr-resp', { index: 1 });
      { const n0 = escritas.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(500);
        const st = await pg.evaluate(() => ({ aberto: !!document.querySelector('#modalHost #tr-obs'), req: document.querySelector('#modalHost #tr-obs')?.required, rot: document.querySelector('#modalHost label[for=tr-obs]')?.textContent || '' }));
        if (escritas.length === n0 && st.aberto && st.req && /Instruções para a tarefa/.test(st.rot)) ok('instruções da primeira tarefa são obrigatórias: sem texto, nada é gravado'); else falha('instrução obrigatória: ' + JSON.stringify({ ...st, escreveu: escritas.length - n0 })); }
      await pg.fill('#modalHost #tr-obs', 'Conferir o ato e preparar a peça.'); const nS = escritas.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(1000);
      const w = escritas.slice(nS); const conf = w.filter((x) => /rpc\/publicacao_prazo_conferir/.test(x)); const tar = w.filter((x) => /^POST \/rest\/v1\/tarefas/.test(x));
      if (tar.length === 1 && conf.length === 1 && /"p_prazo":11/.test(conf[0]) && /"p_decisao":"confirmar"/.test(conf[0]) && /"p_tarefa":false/.test(conf[0]) && /"p_fatal":false/.test(conf[0])) ok('criar a tarefa pela sugestão registra a conferência do prazo (confirmado, sem segunda tarefa)'); else falha('conferência junto: ' + JSON.stringify(w.map((x) => x.slice(0, 200)))); }
    if (erros.length) falha('erros de console no Tratar com Sync: ' + erros.slice(0, 2).join(' | '));
    await ctx.close(); }
  { /* 26/11 (0126): análise do ato — quem trata abre UMA tarefa de análise; a cadeia só nasce quando a análise é concluída, com o caminho escolhido */
    const WFS = [['ed', 'Embargos de declaração', 5, -3, false, 10], ['apelacao', 'Apelação', 15, -5, true, 20], ['agravo', 'Agravo de instrumento', 15, -5, true, 70], ['resp', 'Recurso especial', 15, -5, true, 72], ['re', 'Recurso extraordinário', 15, -5, true, 74]].map(([codigo, nome, dias_legais, confeccionar_offset, custas, ordem]) => (custas ? { codigo, nome, dias_legais, tipo_contagem: 'uteis', dias_internos: 10, confeccionar_offset: -8, protocolar_offset: -3, conferir_offset: -2, custas, revisao: true, decisao_inicial: null, ordem, ativo: true } : { codigo, nome, dias_legais, tipo_contagem: 'uteis', dias_internos: 10, confeccionar_offset, protocolar_offset: -2, conferir_offset: -1, custas, revisao: false, decisao_inicial: null, ordem, ativo: true }));   /* 0127: recursos com revisão e preparo */
    const { ctx, pg, erros, escritas } = await abrir(b, { sync: true, escrita: (m, p) => (m === 'POST' && /\/rest\/v1\/tarefas/.test(p) ? { status: 201, body: { id: 't-an', titulo: 'Analisar cabimento — sentença' } } : null) });
    const corpos = []; pg.on('request', (rq) => { if (rq.method() !== 'GET' && /\/rest\/v1\/tarefas(\?|$)/.test(rq.url())) { let d = null; try { d = JSON.parse(rq.postData() || 'null'); } catch (e) {} corpos.push({ m: rq.method(), d }); } });
    const jsonR = (rota, corpo) => rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    const ANALISE = { ato: 'sentenca', base: dia(0), uf: 'SP', numero: '1000001-11.2026.8.26.0196', hip: [{ wf: 'ed', rotulo: 'Embargos de declaração', fim: dia(7) }, { wf: 'apelacao', rotulo: 'Apelação', fim: dia(21) }] };
    await ctx.route(/supabase\.co\/rest\/v1\/(workflows_prazo|escritorio|tarefas|publicacoes|tipos_tarefa)\?/, (rota) => { const rq = rota.request(); if (rq.method() !== 'GET') return rota.fallback(); const p = new URL(rq.url()).pathname;
      if (p.endsWith('/workflows_prazo')) return jsonR(rota, WFS);
      if (p.endsWith('/tipos_tarefa')) return jsonR(rota, [{ id: 'tt1', nome: 'Contestação complexa', fase: 'Judicial', ordem: 10, ativo: true, natureza: 'PROC' }, { id: 'tt2', nome: 'Expedir certidões', fase: 'Administrativo', ordem: 20, ativo: true, natureza: 'ADM1' }]);
      if (p.endsWith('/tarefas') && /recorrencia/.test(rq.url())) return jsonR(rota, []);
      if (p.endsWith('/escritorio')) return jsonR(rota, { dados: { conferencia_protocolo_id: 'col-conf', revisao_pecas_id: 'col-rev' } });
      if (p.endsWith('/tarefas') && /aguardar_ed/.test(rq.url())) return jsonR(rota, [{ id: 't-esp', processo_id: 'p1', responsavel_id: null, workflow_codigo: 'apelacao', created_at: new Date().toISOString(), analise: { planeja: 'apelacao', planeja_rotulo: 'Apelação', decidido_por_nome: 'Ana Teste', decidido_em: new Date().toISOString() } }]);
      if (p.endsWith('/tarefas')) return jsonR(rota, { id: 't-an', titulo: 'Analisar cabimento — sentença', descricao: 'Publicação fictícia', analise: ANALISE, publicacao_id: -1, processo_id: null, cliente_id: null, responsavel_id: null, prioridade: 1, status: 'aberta' });
      return jsonR(rota, { numero_processo: ANALISE.numero, tribunal: 'TJSP', orgao: '2ª Vara Cível', tipo_documento: 'Sentença', data_disponibilizacao: dia(0), texto: 'Texto fictício da sentença.' }); });
    await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden && typeof S !== 'undefined', null, { timeout: 20000 });
    await pg.evaluate(() => { if (S.tab !== 'publicacoes') { S.tab = 'publicacoes'; render(); } }); await pg.waitForFunction((V) => document.querySelector(V + ' li.np-it'), V, { timeout: 15000 }); await pg.waitForTimeout(800); escritas.length = 0;
    // 1) tratar: escolher “Analisar cabimento — sentença” mostra as hipóteses com data e grava UMA tarefa de análise
    await pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await pg.waitForTimeout(900);
    await pg.click('#modalHost .np-tp-seg button[data-o="gerou_prazo"]'); await pg.waitForTimeout(300);
    /* 09/12 (sócia): o Tipo de prazo oferece também todos os tipos de tarefa do sistema; escolher um deles abre tarefa simples com aquele título */
    { const g = await pg.evaluate(() => { const w = document.querySelector('#modalHost #tr-wf'); return { primeiro: w.options[0].textContent, grupos: [...w.querySelectorAll('optgroup')].map(o => o.label + ':' + o.children.length), cadeia: !!w.querySelector('optgroup[label="Com cadeia ou modelo"] option[value="ato:sentenca"]') }; });
      await pg.selectOption('#modalHost #tr-wf', 'tt:Expedir certidões'); await pg.waitForTimeout(400);
      const e1 = await pg.evaluate(() => ({ tit: document.querySelector('#modalHost #tr-tit').value, titOculto: document.querySelector('#modalHost #tr-tit').closest('.np-tp-f')?.hidden === true, cad: document.querySelector('#modalHost .np-tp-cad')?.hidden !== false, bt: [...document.querySelectorAll('#modalHost button')].map(x => x.textContent.trim()).find(x => /^Criar/.test(x)) || '' }));
      await pg.selectOption('#modalHost #tr-wf', ''); await pg.waitForTimeout(300);
      const e2 = await pg.evaluate(() => document.querySelector('#modalHost #tr-tit').value);
      if (g.primeiro === 'Tarefa simples (sem cadeia)' && g.cadeia && g.grupos.includes('Tarefa sem cadeia · Judicial:1') && g.grupos.includes('Tarefa sem cadeia · Administrativo:1') && e1.tit === 'Expedir certidões' && e1.cad && /^Criar tarefa/.test(e1.bt) && /^Cumprir prazo — /.test(e2)) ok('Tipo de prazo lista as cadeias e todos os tipos de tarefa, por fase; escolher um tipo abre tarefa simples com aquele título; voltar para "Tarefa simples" devolve o título sugerido');
      else falha('tipos de tarefa no tratamento: ' + JSON.stringify({ g, e1, e2 })); }
    /* 09/12 (sócia, 13h20): as outras tarefas da publicação também saem da lista */
    { await pg.selectOption('#modalHost #tr-resp', { index: 1 });
      await pg.evaluate((d) => { const set = (q, v) => { const x = document.querySelector('#modalHost ' + q); x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }; set('#tr-prazo', d); set('#tr-obs', 'Instruções fictícias.'); }, dia(10));
      await pg.click('#modalHost .np-tp-ex-add'); await pg.waitForTimeout(300);
      const ph = await pg.evaluate((d) => { const li = document.querySelector('#modalHost .np-tp-ex-lista .np-tp-ex'); const t = li.querySelector('input[type=text]'), r = li.querySelector('select'), dt = li.querySelector('input[type=date]'); const ph = t.placeholder; t.value = 'Coisa fora da lista'; t.dispatchEvent(new Event('input', { bubbles: true })); r.selectedIndex = 1; r.dispatchEvent(new Event('change', { bubbles: true })); dt.value = d; dt.dispatchEvent(new Event('change', { bubbles: true })); return { ph, combo: t.getAttribute('role') }; }, dia(10));
      const n0 = escritas.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(700);
      const r1 = await pg.evaluate(() => ({ aberto: !!document.querySelector('#modalHost #tr-wf'), txt: document.querySelector('#modalHost')?.textContent || '' }));
      if (ph.combo === 'combobox' && ph.ph === 'Escolha na lista' && r1.aberto && /Escolha uma tarefa da lista/.test(r1.txt) && escritas.length === n0) ok('outras tarefas: o título é escolhido na lista; texto fora dela é recusado e nada é gravado'); else falha('outras tarefas fora da lista: ' + JSON.stringify({ ph, aberto: r1.aberto, msg: /Escolha uma tarefa da lista/.test(r1.txt), escritas: escritas.slice(n0), erro: await pg.evaluate(() => [...document.querySelectorAll('.np-f-erro, .np-toast, #toast, [role=alert]')].map(x => x.textContent.trim()).filter(Boolean).join(' | ').slice(0, 300)) }));
      await pg.evaluate(() => { document.querySelector('#modalHost .np-tp-ex-lista .np-tp-ex button.lnk').click(); }); await pg.waitForTimeout(200); }
    await pg.selectOption('#modalHost #tr-wf', 'ato:sentenca'); await pg.waitForTimeout(600);
    const a1 = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0; return { box: vis(c.querySelector('.np-tp-ato')), datas: [...c.querySelectorAll('.np-tp-ato input[type=date]')].map(i => i.value), conta: vis(c.querySelector('.np-tp-conta')), fatal: vis(c.querySelector('#tr-fatal')), btn: c.querySelector('.np-f-salvar, button.btn.primary')?.textContent }; });
    if (a1.box && a1.datas.length === 2 && a1.datas[0] === PRAZOS[0].data_sugerida && a1.datas[1] && !a1.conta && !a1.fatal && /Abrir a análise/.test(a1.btn || '')) ok('Tratar: “Analisar cabimento — sentença” mostra os 2 prazos do ato (o dos embargos vem da sugestão) e esconde contagem e prazo fatal'); else falha('análise do ato (tratar): ' + JSON.stringify(a1));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-tratar-analise.png') });
    await pg.selectOption('#modalHost #tr-resp', { index: 1 }); await pg.fill('#modalHost #tr-obs', 'Conferir o ato e preparar a peça.'); const antes = corpos.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(900);
    { const novas = corpos.slice(antes).filter((x) => x.m === 'POST'); const corpo = novas[0]?.d || null;
      if (novas.length === 1 && corpo && !Array.isArray(corpo) && corpo.etapa_codigo === 'analise_ato' && corpo.analise?.ato === 'sentenca' && corpo.analise.hip.length === 2 && corpo.prazo_fatal === false && !corpo.cadeia_id) ok('Tratar grava UMA tarefa de análise, com as hipóteses e sem cadeia'); else falha('análise do ato (gravação): ' + JSON.stringify(novas).slice(0, 900)); }
    await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren()); await pg.waitForTimeout(200);
    // 2) concluir a análise: sem caminho não há tarefas; “Só apelação” abre a cadeia + comunicar o cliente; embargos ficam como não cabe
    await pg.evaluate(() => window.PP_TAREFAS.concluirAnalise({ id: 't-an', titulo: 'Analisar cabimento — sentença', etapa_codigo: 'analise_ato', numero_cnj: '1000001-11.2026.8.26.0196', cliente_nome: 'Empresa Alfa Ltda' })); await pg.waitForTimeout(1200);
    const c0 = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); return c ? { tit: c.querySelector('h2')?.textContent.trim(), cam: [...c.querySelectorAll('.np-an-cam button')].map(x => x.textContent), hip: [...c.querySelectorAll('.np-an-hip > span')].length, prev: c.querySelectorAll('.np-an-cx').length, btn: c.querySelector('.np-f-salvar, button.btn.primary')?.textContent } : null; });
    if (c0 && /Concluir análise/.test(c0.tit) && c0.cam.length === 4 && c0.hip === 2 && c0.prev === 0 && /Escolha o caminho/.test(c0.btn)) ok('Concluir análise: 2 prazos, 4 caminhos, nenhuma tarefa antes da escolha'); else falha('concluir análise (abrir): ' + JSON.stringify(c0));
    await pg.click('#modalHost .np-an-cam button[data-o="recurso"]'); await pg.waitForTimeout(300);
    const c1 = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); return { caixas: [...c.querySelectorAll('.np-an-cx h3')].map(x => x.firstChild.textContent), linhas: [...c.querySelectorAll('.np-an-cx:first-child .np-an-lt > span:nth-child(3n+2)')].map(x => x.textContent), btn: c.querySelector('.np-f-salvar, button.btn.primary')?.textContent, sx: c.scrollWidth > c.clientWidth + 1 }; });
    if (c1.caixas.length === 3 && /Apelação/.test(c1.caixas[0]) && /^Preparo/.test(c1.caixas[1]) && JSON.stringify(c1.linhas) === JSON.stringify(['Confeccionar e enviar para revisão', 'Revisar a peça', 'Ajustar e reenviar (se houver ajuste)', 'Confirmar os ajustes (se houver ajuste)', 'Protocolar (meta interna)', 'Conferir protocolo', 'Prazo legal']) && /Abrir 10 tarefas/.test(c1.btn) && !c1.sx) ok('“Só apelação”: prévia com confeccionar, revisar, ajustar, confirmar, protocolar, conferir e o prazo legal; preparo em paralelo; mais comunicar o cliente (10 tarefas)'); else falha('concluir análise (prévia): ' + JSON.stringify(c1));
    // 04/12: quem analisa pode passar a cadeia para outra pessoa ("Quem faz a peça")
    const quem0 = await pg.inputValue('#modalHost #an-quem'); const quemOps = await pg.evaluate(() => [...document.querySelectorAll('#modalHost #an-quem option')].map(o => [o.value, o.textContent]).filter(o => o[0]));
    const outro = quemOps.find(o => o[0] !== quem0 && o[0] !== 'col-conf' && o[0] !== 'col-rev');
    if (outro) { await pg.selectOption('#modalHost #an-quem', outro[0]); await pg.waitForTimeout(300); }
    const q1 = await pg.evaluate(() => [...document.querySelectorAll('#modalHost .np-an-cx:first-child .np-an-lt > span.q')].map(x => x.textContent));
    if (outro && q1[0] === outro[1].trim() && q1[4] === outro[1].trim() && q1[1] !== outro[1].trim() && q1[5] !== outro[1].trim()) ok(`"Quem faz a peça": trocar a pessoa (${outro[1]}) muda a prévia de confeccionar e protocolar; revisão e conferência ficam com quem o escritório definiu`); else falha('quem faz a peça (prévia): ' + JSON.stringify({ quem0, outro, q1, quemOps }));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-concluir-analise.png') });
    const a2 = corpos.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(500);
    if (corpos.length === a2) ok('sem fundamento a análise não conclui'); else falha('concluiu sem fundamento: ' + JSON.stringify(corpos.slice(a2)).slice(0, 200));
    await pg.fill('#modalHost #an-fund', 'Sentença sem omissão; apelação para rediscutir a capitalização.'); await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(1200);
    { const n = corpos.slice(a2); const u = n.find((x) => x.m === 'PATCH')?.d || null; const rows = n.find((x) => x.m === 'POST')?.d || null;
      const et = (rows || []).map((r) => r.etapa_codigo || '-').join(','); const conf = (rows || []).find((r) => r.etapa_codigo === 'conferir'); const prot = (rows || []).find((r) => r.etapa_codigo === 'protocolar');
      if (u && u.status === 'concluida' && u.analise.caminho === 'recurso' && JSON.stringify(u.analise.nao_cabe) === JSON.stringify(['Embargos de declaração']) && rows && rows.length === 10 && et === 'confeccionar,revisar,ajustar,confirmar,protocolar,conferir,preparo_informar,preparo_acompanhar,preparo_recolher,-' && conf.responsavel_id === 'col-conf' && rows[1].responsavel_id === 'col-rev' && rows[3].responsavel_id === 'col-rev' && conf.prazo > prot.prazo && conf.prazo < dia(21) && prot.prazo_fatal === true && rows[0].prazo < rows[1].prazo && rows[1].prazo < rows[2].prazo && rows[2].prazo < rows[3].prazo && rows[3].prazo < rows[8].prazo && rows[8].prazo < prot.prazo && rows[6].prazo <= rows[7].prazo && new Set(rows.slice(0, 6).map((r) => r.cadeia_id)).size === 1 && new Set(rows.slice(6, 9).map((r) => r.cadeia_id)).size === 1 && rows[6].cadeia_id !== rows[0].cadeia_id && rows.every((r) => r.publicacao_id === -1) && (!outro || [0, 2, 4, 6, 7, 8, 9].every((i) => rows[i].responsavel_id === outro[0])))
        ok('ao concluir: 10 tarefas — confeccionar < revisar < ajustar < confirmar < recolher preparo < protocolar < conferir < prazo legal; revisão com quem revisa, conferência com a controladoria; preparo em cadeia própria; fazer, ajustar, protocolar, preparo e aviso ao cliente com a pessoa escolhida em "Quem faz a peça"'); else falha('concluir análise (gravação): ' + JSON.stringify({ u, et, rows: (rows || []).map((r) => [r.etapa_codigo, r.prazo, r.responsavel_id, r.cadeia_id && r.cadeia_id.slice(0, 4)]) }).slice(0, 900)); }
    // 3) “Embargos e depois apelação”: só a cadeia dos embargos, a espera e o aviso de recurso planejado
    await pg.evaluate(() => window.PP_TAREFAS.concluirAnalise({ id: 't-an', titulo: 'Analisar cabimento — sentença', etapa_codigo: 'analise_ato', numero_cnj: '1000001-11.2026.8.26.0196' })); await pg.waitForTimeout(1200);
    await pg.click('#modalHost .np-an-cam button[data-o="ed_depois"]'); await pg.waitForTimeout(300); await pg.fill('#modalHost #an-fund', 'Omissão quanto à capitalização; embargos e depois apelação.');
    const c2 = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); return { caixas: [...c.querySelectorAll('.np-an-cx h3')].map(x => x.firstChild.textContent), aviso: c.querySelector('.np-an-av')?.textContent || '' }; });
    const a3 = corpos.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(1200);
    { const rows = corpos.slice(a3).find((x) => x.m === 'POST')?.d || null; const esp = (rows || []).find((r) => r.etapa_codigo === 'aguardar_ed');
      if (/Embargos de declaração/.test(c2.caixas[0] || '') && /Apelação planejada/.test(c2.aviso) && rows && !rows.some((r) => r.workflow_codigo === 'apelacao' && r.etapa_codigo !== 'aguardar_ed') && esp && esp.analise.planeja === 'apelacao' && esp.prazo_fatal === false && rows.filter((r) => r.workflow_codigo === 'ed').length === 3)
        ok('“Embargos e depois apelação”: abre só a cadeia dos embargos e a tarefa de espera com a apelação planejada; a cadeia da apelação não nasce agora'); else falha('embargos e depois: ' + JSON.stringify({ c2, rows: (rows || []).map((r) => [r.etapa_codigo, r.workflow_codigo]) }).slice(0, 500)); }
    // 4) recurso planejado: a intimação seguinte do processo abre com o aviso; “Sim” escolhe o fluxo e, ao salvar, encerra a espera
    await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren()); await pg.waitForTimeout(200);
    const marcaL = await pg.evaluate(() => [...document.querySelectorAll('#view-publicacoes li.np-it')].some((li) => /recurso planejado/.test(li.textContent)));
    await pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await pg.waitForTimeout(1000);
    const pl0 = await pg.evaluate(() => { const b = document.querySelector('#modalHost .np-tp-plano'); return b && !b.hidden ? { txt: b.textContent, bot: [...b.querySelectorAll('button')].map(x => x.textContent) } : null; });
    await pg.click('#modalHost .np-tp-plano .np-tp-sim'); await pg.waitForTimeout(700);
    const pl1 = await pg.evaluate(() => { const c = document.querySelector('#modalHost .modal .card'); return { wf: c.querySelector('#tr-wf').value, prov: c.querySelector('.np-tp-seg button[aria-pressed="true"]')?.dataset.o, cad: [...c.querySelectorAll('.np-tp-cad > span:nth-child(3n)')].map(x => x.textContent).filter(Boolean).length }; });
    if (marcaL && pl0 && /Recurso planejado neste processo: apelação/.test(pl0.txt) && /Ana Teste/.test(pl0.txt) && JSON.stringify(pl0.bot) === JSON.stringify(['Sim, abrir a apelação', 'Não é']) && pl1.wf === 'apelacao' && pl1.prov === 'gerou_prazo' && pl1.cad >= 9) ok('recurso planejado: marca na lista, aviso no topo da tela e “Sim” já escolhe o fluxo da apelação contando desta publicação'); else falha('recurso planejado: ' + JSON.stringify({ marcaL, pl0, pl1 }));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-1440-light-recurso-planejado.png') });
    await pg.selectOption('#modalHost #tr-resp', { index: 1 }); await pg.fill('#modalHost #tr-obs', 'Conferir o ato e preparar a peça.'); const a4 = corpos.length; await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(1200);
    { const n = corpos.slice(a4); const rows = n.find((x) => x.m === 'POST')?.d || []; const enc = n.find((x) => x.m === 'PATCH' && x.d && x.d.status === 'concluida');
      if (rows.length === 9 && enc) ok('ao salvar: 9 tarefas da apelação (cadeia + preparo) e a tarefa de espera é encerrada'); else falha('recurso planejado (gravação): ' + JSON.stringify({ n: rows.length, enc: !!enc, ms: n.map((x) => x.m) })); }
    // 5) atalho “já analisei”: abre a análise e já mostra a escolha do caminho
    await pg.evaluate(() => window.PP_PUB_TRAT.modalTratar(window.PP_PUBLICACOES.lista().find(x => String(x.id) === '-1'))); await pg.waitForTimeout(900);
    await pg.click('#modalHost .np-tp-seg button[data-o="gerou_prazo"]'); await pg.selectOption('#modalHost #tr-wf', 'ato:sentenca'); await pg.waitForTimeout(600); await pg.check('#modalHost #tr-ja'); await pg.selectOption('#modalHost #tr-resp', { index: 1 });
    await pg.fill('#modalHost #tr-obs', 'Conferir o ato e preparar a peça.'); const bj = await pg.evaluate(() => document.querySelector('#modalHost .np-f-salvar, #modalHost button.btn.primary')?.textContent); await pg.click('#modalHost .np-f-salvar, #modalHost button.btn.primary'); await pg.waitForTimeout(1800);
    const tj = await pg.evaluate(() => document.querySelector('#modalHost .modal .card h2')?.textContent.trim() || null);
    if (/escolher o caminho/.test(bj || '') && /Concluir análise de cabimento/.test(tj || '')) ok('“Já analisei”: depois de abrir a análise, a tela de escolha do caminho aparece na sequência'); else falha('já analisei: ' + JSON.stringify({ bj, tj }));
    // 6) régua pelo número de dias realmente informado (o juiz fixa prazo diferente do padrão do tipo)
    { const r = await pg.evaluate(async ([f15, f5, f10]) => { await window.PP_PRAZOS.pronto(); const C = window.PP_CADEIAS; const man = { nome: 'Manifestação', dias_legais: 15, confeccionar_offset: -6, protocolar_offset: -4, conferir_offset: -3, custas: false, revisao: false }; const ap = { nome: 'Apelação', dias_legais: 15, confeccionar_offset: -8, protocolar_offset: -3, conferir_offset: -2, custas: true, revisao: true };
        const d = (w, fim, dias) => C.etapas(w, fim, 'SP', { dias }).map((x) => x.codigo + ':' + x.prazo); const ord = (l, a, b) => l.find((x) => x.startsWith(a + ':')).split(':')[1] < l.find((x) => x.startsWith(b + ':')).split(':')[1];
        const m15 = d(man, f15, 15), m5 = d(man, f5, 5), a5 = d(ap, f5, 5), a10 = d(ap, f10, 10), a15 = d(ap, f15, 15);
        const pr = (l) => l.find((x) => x.startsWith('protocolar:')).split(':')[1];
        return { m15: m15.length === 3 && m15[0].endsWith(C.uteis(f15, -7, 'SP')) && pr(m15) === C.uteis(f15, -5, 'SP') && pr(a15) === C.uteis(f15, -5, 'SP') && pr(a10) === C.uteis(f10, -3, 'SP') && pr(m5) === C.uteis(f5, -2, 'SP') && C.metaProtocolo(2) === -1, m5: m5.length === 3 && m5[0].endsWith(C.uteis(f5, -3, 'SP')) && ord(m5, 'confeccionar', 'protocolar') && ord(m5, 'protocolar', 'conferir'), a5: !a5.some((x) => /^revisar|^preparo/.test(x)) && a5.some((x) => /^custas/.test(x)), a10: a10.some((x) => /^revisar/.test(x)) && ord(a10, 'confirmar', 'preparo_recolher') && ord(a10, 'preparo_recolher', 'protocolar') && ord(a10, 'protocolar', 'conferir'), a15: a15.length === 9 }; }, [dia(21), dia(7), dia(14)]);
      if (r.m15 && r.m5 && r.a5 && r.a10 && r.a15) ok('régua pelos dias: a meta de protocolo segue a regra do coordenador (D-5 em 15 dias, D-3 em 10, D-2 em 5, véspera em 2) e as etapas anteriores recuam junto; 5 dias dispensa a revisão; 10 dias mantém revisão e preparo antes do protocolo'); else falha('régua pelos dias: ' + JSON.stringify(r)); }
    // 7) (07/12) ninguém revisa a própria peça: se quem faz a peça é quem responde pela revisão, a revisão vai para a substituta
    { const r = await pg.evaluate(async (f15) => { await window.PP_PRAZOS.pronto(); const C = window.PP_CADEIAS; const ap = { codigo: 'apelacao', nome: 'Apelação', dias_legais: 15, confeccionar_offset: -8, protocolar_offset: -3, conferir_offset: -2, custas: true, revisao: true };
        const quem = (o) => { const l = C.linhas(ap, f15, 'SP', { base: null, comum: {}, confereId: 'col-conf', desc: '', ...o }); const de = (c) => l.find((x) => x.etapa_codigo === c)?.responsavel_id; return [de('confeccionar'), de('revisar'), de('ajustar'), de('confirmar'), de('protocolar'), de('conferir')].join(','); };
        return { outro: quem({ respId: 'col-a', revisorId: 'col-rev', revisorSubId: 'col-sub' }), proprio: quem({ respId: 'col-rev', revisorId: 'col-rev', revisorSubId: 'col-sub' }), semSub: quem({ respId: 'col-rev', revisorId: 'col-rev' }), subFaz: quem({ respId: 'col-sub', revisorId: 'col-rev', revisorSubId: 'col-sub' }), fn: [C.revisorDe('r', 's', 'r'), C.revisorDe('r', 's', 'x'), C.revisorDe('r', null, 'r'), C.revisorDe(null, 's', 'x'), C.revisorDe('r', 'r', 'r')].join(',') }; }, dia(21));
      if (r.outro === 'col-a,col-rev,col-a,col-rev,col-a,col-conf' && r.proprio === 'col-rev,col-sub,col-rev,col-sub,col-rev,col-conf' && r.semSub === 'col-rev,col-rev,col-rev,col-rev,col-rev,col-conf' && r.subFaz === 'col-sub,col-rev,col-sub,col-rev,col-sub,col-conf' && r.fn === 's,r,r,,r') ok('revisão substituta: peça de outra pessoa → revisor; peça do próprio revisor → substituta revisa e confirma; sem substituta definida fica como antes; peça da substituta → revisor'); else falha('revisão substituta: ' + JSON.stringify(r)); }
    if (erros.length) falha('erros de console na análise do ato: ' + erros.slice(0, 2).join(' | '));
    await ctx.close(); }
  { const { ctx, pg, escritas } = await abrir(b, { sync: true, semAtribuicao: true });
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("-1")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(1200); const p = await painel(pg);
    const nota = await pg.evaluate((V) => [...document.querySelectorAll(V + ' .np-pub-pz p.np-nota')].map(x => x.textContent).join(' '), V);
    if (p && p.prazos.length === 2 && p.prazos.every(z => !z.ac.length) && /cabe a quem responde por este processo/.test(nota) && escritas.some(x => /rpc\/pode_conferir_prazo/.test(x) && /"p_publicacao":-1/.test(x)) && !escritas.some(x => /publicacao_prazo_conferir/.test(x))) ok('pessoa do Jurídico SEM atribuição sobre a publicação: vê os prazos, não vê Confirmar, Corrigir nem Descartar, e a tela explica por quê (a consulta é feita ao banco por publicação)'); else falha('sem atribuição: ' + JSON.stringify([p && p.prazos, nota, escritas.slice(0, 4)]));
    await ctx.close(); }
  { const { ctx, pg, escritas } = await abrir(b, { sync: true, escrita: (m, p) => /rpc\/prazo_revisor/.test(p) ? { status: 200, body: true } : null });
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("105")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(700); const p = await painel(pg);
    if (p && JSON.stringify(p.prazos[0].ac) === JSON.stringify(['Aprovar revisão', 'Devolver', 'Reabrir'])) ok('revisora (outra pessoa que não quem conferiu): Aprovar revisão e Devolver'); else falha('revisora: ' + JSON.stringify(p && p.prazos));
    const n0 = escritas.length; await pg.click(`${V} .np-pub-pz .ac .np-btn:has-text("Aprovar revisão")`); await pg.waitForTimeout(700);
    const ch = escritas.slice(n0).filter(x => /rpc\/publicacao_prazo_revisar/.test(x));
    if (ch.length === 1 && /"p_prazo":13/.test(ch[0]) && /"p_decisao":"aprovar"/.test(ch[0])) ok('Aprovar revisão → uma chamada de revisão (prazo 13, "aprovar")'); else falha('revisar: ' + JSON.stringify(escritas.slice(n0)));
    await ctx.close(); }
  { const { ctx, pg } = await abrir(b, { sync: true, ativo: true }); const e = await estado(pg);
    if (/Captura nos tribunais · ligada/.test(e.fontes)) ok('integração ligada e com conexão conferida aparece como "ligada"'); else falha('ligada: ' + e.fontes); await ctx.close(); }
  // 04/12: origem em três cores. Processo achado pelo monitoramento do CPF/CNPJ do cliente → a captura nele sai em laranja; a do Diário continua verde.
  { const { ctx, pg } = await abrir(b, { sync: true, ativo: true, achados: true }); const e = await estado(pg);
    if (e.s1 && e.s1.marcas[0] === 'CPF/CNPJ|np-orig,o-cpf' && e.l105 && e.l105.marcas.slice(0, 2).join() === 'DJEN|np-orig,o-djen,Portal|np-orig,o-portal') ok('processo achado pelo CPF/CNPJ do cliente: captura em laranja (CPF/CNPJ); nos demais, verde (DJEN) e azul (Portal)'); else falha('laranja: ' + JSON.stringify([e.s1 && e.s1.marcas, e.l105 && e.l105.marcas]));
    const cor = await pg.evaluate((V) => { const g = (c) => { const m = document.querySelector(V + ' .np-orig.' + c); return m ? getComputedStyle(m).color : null; }; return { leg: !!document.querySelector(V + ' .np-orig-leg'), d: g('o-djen'), p: g('o-portal'), c: g('o-cpf') }; }, V);
    if (cor.leg && cor.d && cor.p && cor.c && new Set([cor.d, cor.p, cor.c]).size === 3) ok(`três cores diferentes e legenda no pé da lista (${cor.d} · ${cor.p} · ${cor.c})`); else falha('cores: ' + JSON.stringify(cor));
    /* 06/12: a origem saiu de "Mais filtros" e virou alternância à vista (Todas | DJEN | Portal | CPF/CNPJ) */
    const lerO = () => pg.evaluate((V) => ({ ops: [...document.querySelectorAll(V + ' .np-pub-orig button')].map(x => x.textContent.replace(/ \(\d+\)$/, '') + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), n: document.querySelectorAll(V + ' li.np-it').length, marcas: [...document.querySelectorAll(V + ' li.np-it')].map(li => [...li.querySelectorAll('.np-orig')].map(m => m.textContent.trim()).join('+')) }), V);
    const o0 = await lerO(); await pg.click(V + ' .np-pub-orig button >> nth=1'); await pg.waitForTimeout(400); const oD = await lerO();
    await pg.click(V + ' .np-pub-orig button >> nth=2'); await pg.waitForTimeout(400); const oP = await lerO(); await pg.click(V + ' .np-pub-orig button >> nth=0'); await pg.waitForTimeout(400); const oT = await lerO();
    const ops = o0.ops;
    if (ops.join('|') === 'Todas*|DJEN|Portal|CPF/CNPJ' && oD.n > 0 && oD.n < o0.n && oD.marcas.every(m => /DJEN/.test(m)) && oP.n > 0 && oP.n < o0.n && oP.marcas.every(m => /Portal/.test(m)) && oT.n === o0.n) ok(`origem à vista na barra do dia: ${ops.join(' · ').replace('*', '')}; DJEN mostra ${oD.n}, Portal mostra ${oP.n}, Todas volta a ${oT.n}`); else falha('filtro de origem: ' + JSON.stringify([o0, oD, oP, oT]));
    await ctx.close(); }
  // 04/12 (parecer, item 2.3): a mesma intimação pelo portal e pelo Diário — marca de possível repetição, filtro e atalho no tratamento
  { const { ctx, pg, erros } = await abrir(b, { sync: true, ativo: true });
    const mk = await pg.evaluate((V) => { const m = (id) => [...(document.querySelector(`${V} li.np-it[data-id="${id}"]`)?.querySelectorAll('.np-marca') || [])].map(x => x.textContent); return { s2: m('-2'), d101: m('101'), s1: m('-1'), chip: [...document.querySelectorAll(V + ' .np-chipf')].map(c => c.textContent.trim()).find(t => /^Possíveis repetições/.test(t)) || null }; }, V);
    if (mk.s2.includes('possível repetição') && mk.d101.includes('possível repetição') && !mk.s1.some(x => /repeti/.test(x)) && /Possíveis repetições\s*2/.test(mk.chip || '')) ok('captura do portal e publicação do Diário do mesmo processo, mesmo tipo de ato e mesma data: as duas ganham "possível repetição"; ato diferente em outra data, não; filtro "Possíveis repetições" (2)'); else falha('repetição (lista): ' + JSON.stringify(mk));
    await pg.click(`${V} li.np-it[data-id="-2"] .np-it-abrir`); await pg.waitForSelector('#modalHost .np-tp-dup', { timeout: 8000 });
    const dp = await pg.evaluate(() => { const d = document.querySelector('#modalHost .np-tp-dup'); return { oculto: d.hidden, txt: d.textContent.replace(/\s+/g, ' '), viz: d.querySelectorAll('.np-pub-vz li').length, bt: d.querySelector('.np-tp-dup-b')?.textContent || null }; });
    if (!dp.oculto && /pode estar repetida na lista/.test(dp.txt) && /publicação do Diário de/.test(dp.txt) && dp.viz >= 1 && /É a mesma intimação/.test(dp.bt || '')) ok('Tratar: aviso de possível repetição, com a outra publicação do processo e o atalho "É a mesma intimação"'); else falha('repetição (tratar): ' + JSON.stringify(dp));
    await pg.click('#modalHost .np-tp-dup-b'); await pg.waitForTimeout(300);
    const ap = await pg.evaluate(() => ({ prov: document.querySelector('#modalHost .np-tp-seg button[aria-pressed="true"]')?.dataset.o, obs: document.querySelector('#modalHost #tr-obs')?.value || '' }));
    if (ap.prov === 'nada_a_fazer' && /^Mesma intimação da publicação do Diário de /.test(ap.obs)) ok(`atalho: escolhe "Nada a fazer" e já escreve a observação ("${ap.obs}"); quem trata confere e registra`); else falha('repetição (atalho): ' + JSON.stringify(ap));
    if (!erros.length) ok('sem erro de script'); else falha('erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }
  // ========== C. erro, vazio, V2 ==========
  rel.push('C. Erro, vazio e tela V2');
  { const { ctx, pg, leituras } = await abrir(b, { erro: 1 }); const n0 = leituras.filter(x => /v_publicacoes\?/.test(x)).length; await pg.waitForTimeout(2500); const n1 = leituras.filter(x => /v_publicacoes\?/.test(x)).length;
    const tx = await pg.evaluate((V) => document.querySelector(V + ' .np-erro')?.textContent, V);
    if (/Não foi possível carregar as publicações/.test(tx || '') && n1 === n0) ok('erro de carga: faixa com "Tentar de novo", sem repetir a consulta sozinha'); else falha(`erro: ${tx} (${n0}→${n1})`);
    await pg.click(V + ' .np-erro .lnk'); await pg.waitForFunction((V) => document.querySelector(V + ' li.np-it'), V, { timeout: 15000 }); ok('"Tentar de novo" recarrega a lista'); await ctx.close(); }
  { const { ctx, pg } = await abrir(b, { vazio: true }); const tx = await pg.evaluate((V) => document.querySelector(V + ' .np-vazio')?.textContent, V);
    if (/Nenhuma publicação chegou neste dia/.test(tx || '') && /Buscar período/.test(tx)) ok('vazio: diz que nada chegou no dia e oferece "Buscar período"'); else falha('vazio: ' + tx); await ctx.close(); }
  // ========== C2. uma página por dia de chegada (06/12) ==========
  rel.push('C2. Publicações divididas pelo dia em que chegaram ao sistema');
  { const { ctx, pg, erros, leituras } = await abrir(b, { porDia: true });
    const ids = () => pg.evaluate((V) => [...document.querySelectorAll(V + ' li.np-it')].map(x => x.dataset.id || x.id || '').join(','), V);
    const nav = () => pg.evaluate((V) => { const w = document.querySelector(V + ' .np-pub-dia'); if (!w) return null; const bs = [...w.querySelectorAll('.np-pub-dia-nav .np-ib')];
      return { rot: w.querySelector('.np-pub-dia-rot b')?.textContent, sub: w.querySelector('.np-pub-dia-rot span')?.textContent, ant: bs[0] ? !bs[0].disabled : null, seg: bs[1] ? !bs[1].disabled : null, chips: [...w.querySelectorAll('.np-pub-dia-chip')].map(x => x.textContent), todas: w.querySelector('.np-pub-dia-todas')?.textContent || '', n: document.querySelectorAll(V + ' li.np-it').length, dt: w.querySelector('.np-pub-dia-inp')?.value || '' }; }, V);
    const esperar = async (re) => pg.waitForFunction(([V, s]) => new RegExp(s).test(document.querySelector(V + ' .np-pub-dia-rot')?.textContent || ''), [V, re], { timeout: 15000 });
    await pg.waitForSelector(V + ' .np-pub-dia'); const a = await nav();
    if (a && /^Hoje, /.test(a.rot) && a.n === 2 && /2 chegaram neste dia · 2 a analisar/.test(a.sub) && a.ant && !a.seg && a.dt === dia(0)) ok(`abre no dia de hoje: "${a.rot}", ${a.n} publicações, seta "seguinte" desativada`); else falha('abertura por dia: ' + JSON.stringify(a));
    if (a && a.chips.length === 1 && /1$/.test(a.chips[0]) && /Ver todas \(3\)/.test(a.todas)) ok(`faixa "A analisar em outros dias": ${a.chips[0].replace(/(\d)$/, ' ($1)')} e "${a.todas}"`); else falha('faixa de pendentes: ' + JSON.stringify(a && [a.chips, a.todas]));
    await pg.click(V + ' .np-pub-dia-nav .np-ib >> nth=0'); await esperar(dia(-2).split('-').reverse().join('/')); const c = await nav();
    if (c.n === 1 && !/^Hoje|^Ontem/.test(c.rot) && c.ant && c.seg && /1 chegou neste dia · 1 a analisar/.test(c.sub)) ok(`seta "anterior" pula para o dia anterior com publicações: "${c.rot}" (${c.n})`); else falha('dia anterior: ' + JSON.stringify(c));
    await pg.click(V + ' .np-pub-dia-nav .np-ib >> nth=0'); await esperar(dia(-5).split('-').reverse().join('/')); const d5 = await nav();
    if (d5.n === 2 && !d5.ant && d5.seg && /2 chegaram neste dia · 0 a analisar/.test(d5.sub)) ok(`dia mais antigo: ${d5.n} publicações já tratadas, seta "anterior" desativada`); else falha('dia mais antigo: ' + JSON.stringify(d5));
    await pg.fill(V + ' .np-pub-dia-inp', dia(-3)); await pg.dispatchEvent(V + ' .np-pub-dia-inp', 'change'); await esperar(dia(-3).split('-').reverse().join('/')); await pg.waitForSelector(V + ' .np-vazio');
    const vz = await pg.evaluate((V) => document.querySelector(V + ' .np-vazio')?.textContent, V);
    if (/Nenhuma publicação chegou neste dia/.test(vz || '')) ok('dia sem publicações (pelo campo de data): estado vazio explica e mantém as setas'); else falha('dia vazio: ' + vz);
    await pg.click(V + ' .np-pub-dia-hoje'); await esperar('^Hoje'); ok('"Hoje" volta para o dia atual');
    await pg.click(V + ' .np-pub-dia-todas'); await esperar('Todas as pendentes'); const t = await nav();
    if (t.n === 3 && /3 a analisar, de qualquer dia/.test(t.sub) && t.chips.length === 2) ok(`"Todas as pendentes": ${t.n} publicações de qualquer dia, com os dias de chegada na faixa`); else falha('todas as pendentes: ' + JSON.stringify(t));
    const guard = await pg.evaluate(() => localStorage.getItem('np-pub-modo'));
    await pg.click(V + ' .np-pub-dia-chip >> nth=1'); await esperar(dia(-2).split('-').reverse().join('/')); const v2 = await nav();
    if (guard === 'pend' && v2.n === 1) ok('a escolha "Todas as pendentes" fica lembrada; o dia na faixa leva de volta à página daquele dia'); else falha('lembrar modo / chip: ' + JSON.stringify([guard, v2]));
    /* abrir, a partir de outra tela, uma publicação que chegou em outro dia: a página vai até o dia dela */
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirId(103)); await esperar(dia(-5).split('-').reverse().join('/')); await pg.waitForFunction((V) => document.querySelector(V + ' .np-painel')?.textContent?.length > 20, V, { timeout: 15000 });
    const temFiltro = leituras.some(x => /v_publicacoes\?/.test(x) && /created_at=gte\./.test(x) && /created_at=lt\./.test(x));
    if (temFiltro && !erros.length) ok('abrir uma publicação de outro dia leva a página ao dia dela e abre o detalhe; a consulta pede só o dia'); else falha('abrirId em outro dia: ' + JSON.stringify([temFiltro, erros.slice(0, 2)]));
    await pg.screenshot({ path: path.join(OUT, 'publicacoes-por-dia.png') }); await ctx.close(); }
  { const { ctx, pg, erros } = await abrir(b, { casca: 'v2' }); const v2 = await pg.evaluate((V) => ({ kpis: !!document.querySelector(V + ' .kpis'), linhas: document.querySelectorAll(V + ' table tbody tr').length, tratar: [...document.querySelectorAll(V + ' button')].some(x => x.textContent === 'Tratar'), abas: [...document.querySelectorAll(V + ' .actions button')].map(x => x.textContent).filter(x => /Tempestividade/.test(x)).length, v3: !!document.querySelector(V + ' .np-toolbar') }), V);
    if (v2.kpis && v2.linhas >= 4 && v2.tratar && v2.abas === 1 && !v2.v3 && !erros.length) ok(`V2 intacta: indicadores, tabela (${v2.linhas} linhas), "Tratar" e aba Tempestividade`); else falha('V2: ' + JSON.stringify([v2, erros.slice(0, 2)])); await ctx.close(); }
  // ========== D. as 8 combinações ==========
  rel.push('D. 375 / 768 / 1024 / 1440 × claro / escuro — lista e painel com prazos');
  for (const w of [375, 768, 1024, 1440]) for (const tema of ['light', 'dark']) {
    const { ctx, pg, erros } = await abrir(b, { sync: true, w, h: w < 800 ? 780 : 900, tema });
    const l1 = await lateral(pg);
    const m = await medirContraste(pg, [{ sel: V + ' .np-resumo b', nome: 'número do resumo' }, { sel: V + ' .np-resumo span', nome: 'rótulo do resumo' }, { sel: V + ' .np-grp-h .t', nome: 'título do grupo' }, { sel: V + ' li.np-it .np-it-abrir .tx', nome: 'título da linha' }, { sel: V + ' li.np-it .np-it-abrir .ctx', nome: 'contexto' }, { sel: V + ' li.np-it .np-it-prazo', nome: 'data' }, { sel: V + ' li.np-it .np-marca', nome: 'marca' }, { sel: V + ' .np-pub-fontes', nome: 'fontes' }, { sel: V + ' .np-pub-fontes .np-marca', nome: 'situação da integração' }, { sel: V + ' .np-rodape', nome: 'rodapé' }, { sel: V + ' .np-chipf', nome: 'filtro' }]);
    let alv = []; if (w === 375) alv = (await medirAlvos(pg, V)).filter(a => a.h < 44 && !/np-it$/.test(a.nome));
    await pg.screenshot({ path: path.join(OUT, `publicacoes-${w}-${tema}.png`) });
    await pg.evaluate(() => window.PP_PUBLICACOES.abrirDetalhe("-1")); /* 26/11: o clique na linha pendente abre o tratamento; o detalhe abre por aqui */ await pg.waitForTimeout(700);
    const l2 = await lateral(pg);
    const mp = await medirContraste(pg, [{ sel: V + ' .np-painel .np-props dt', nome: 'rótulo' }, { sel: V + ' .np-painel .np-props dd', nome: 'valor' }, { sel: V + ' .np-painel .np-sec h3', nome: 'título da seção' }, { sel: V + ' .np-painel .np-sec p.np-nota', nome: 'nota' }, { sel: V + ' .np-pub-pz .t', nome: 'prazo' }, { sel: V + ' .np-pub-pz dt', nome: 'rótulo do prazo' }, { sel: V + ' .np-pub-pz dd', nome: 'data do prazo' }, { sel: V + ' .np-pub-pz .np-marca', nome: 'marca do prazo' }, { sel: V + ' .np-pub-texto', nome: 'texto' }, { sel: V + ' .np-painel .np-btn', nome: 'botão' }]);
    let alvP = []; if (w === 375) alvP = (await medirAlvos(pg, V + ' .np-painel')).filter(a => a.h < 44);
    await pg.screenshot({ path: path.join(OUT, `publicacoes-${w}-${tema}-painel.png`) });
    const ruins = [...m.ruins, ...mp.ruins], aus = [...m.ausentesObrigatorios, ...mp.ausentesObrigatorios];
    if (l1 <= 0 && l2 <= 0 && !ruins.length && !aus.length && !alv.length && !alvP.length && !erros.length) ok(`${w} px ${tema}: sem rolagem lateral (lista e painel), contraste mínimo ${Math.min(m.minimo, mp.minimo).toFixed(2)}:1 em ${m.medidos.length + mp.medidos.length} medições${w === 375 ? ', alvos de toque ≥ 44 px' : ''}`);
    else falha(`${w} ${tema}: lateral ${l1}/${l2} · contraste ${JSON.stringify(ruins.slice(0, 4))} · ausentes ${JSON.stringify(aus)} · alvos ${JSON.stringify([...alv, ...alvP].slice(0, 5))} · erros ${JSON.stringify(erros.slice(0, 2))}`);
    await ctx.close(); }
  // ---------- 08/12 (sócia; 0153): o que vem do monitoramento do CPF/CNPJ aparece só na aba Monitoramento ----------
  { const fora = { ...b0, id: -77, monitoramento: true, data_disponibilizacao: dia(-1), numero_processo: '7000007-77.2026.8.26.0196', processo_id: null, cliente_id: null, cliente_nome: null, resumo: 'Do monitoramento.', texto: 'Texto fictício do monitoramento.' };
    const { ctx, pg, leituras } = await abrir(b, { sync: true, ativo: true, mais: [fora] }); await pg.waitForTimeout(400);
    const pediu = leituras.filter(x => /v_publicacoes\?/.test(x) && !/monitoramento=eq\.true/.test(x) && /select=(\*|id%2Ccreated_at)/.test(x)), semFiltro = pediu.filter(x => !/monitoramento=eq\.false/.test(x));
    const naTela = await pg.evaluate((V) => document.querySelector(V).textContent.includes('7000007-77'), V);
    if (pediu.length >= 2 && !semFiltro.length && !naTela) ok('Publicações: a lista e o resumo por dia pedem só o que não é do monitoramento; a intimação do CPF/CNPJ não aparece'); else falha('fora de Publicações: ' + JSON.stringify({ pediu: pediu.length, semFiltro: semFiltro.slice(0, 2), naTela }));
    await ctx.close(); }
  { const longo = 'Fica a parte intimada do despacho de fls. 120. '.repeat(12);
    const mv = (id, x) => ({ id, data_disponibilizacao: dia(-1), created_at: new Date().toISOString(), tribunal: 'TJSP', orgao: '1ª Vara', tipo_documento: 'despacho', tipo_comunicacao: 'Intimação', numero_processo: '1000001-11.2026.8.26.0196', texto: 'Texto curto.', link: null, processo_id: null, cliente_id: null, providencia: null, tratada_em: null, tratada_por_nome: null, ...x });
    const movs = [mv(-201, { processo_id: 'p1', cliente_id: 'c1', tipo_documento: 'decisao_interlocutoria' }), mv(-202, { numero_processo: '8000008-88.2026.8.26.0196', texto: longo, link: 'https://tribunal.exemplo/doc' }),
      mv(-203, { numero_processo: '8000008-88.2026.8.26.0196', providencia: 'ciencia', tratada_em: new Date().toISOString(), tratada_por_nome: 'Nara Teste' }), mv(-204, { numero_processo: '9000009-99.2026.8.26.0196' })];
    const encIdx = [{ numero: '10000011120268260196', cliente_id: 'c1', situacao: 'cadastrado' }, { numero: '80000088820268260196', cliente_id: 'c3', situacao: 'novo' }, { numero: '90000099920268260196', cliente_id: 'c3', situacao: 'dispensado' }];
    const encLista = [{ numero: '80000088820268260196', numero_mascara: '8000008-88.2026.8.26.0196', cliente_id: 'c3', tribunal: 'TJSP', classe: 'Execução', polo_ativo: 'Banco X', polo_passivo: 'Gama Comércio Ltda', situacao: 'novo', criado_em: new Date().toISOString() }];
    const { ctx, pg, erros, escritas, mov } = await abrir(b, { sync: true, ativo: true, movs, encIdx, encLista });
    await pg.evaluate(() => { S.tab = 'monitoramento'; render(); }); await pg.waitForTimeout(1200);
    const ler = () => pg.evaluate(() => { const s = document.querySelector('#view-monitoramento [data-np-movs]'); if (!s) return null; const e = document.querySelector('#view-monitoramento [data-np-encontrados]');
      return { txt: s.textContent.replace(/\s+/g, ' '), itens: [...s.querySelectorAll('li[data-np-mov]')].map(li => li.getAttribute('data-np-mov')), grupos: [...s.querySelectorAll('button[aria-expanded]')].filter(x => !x.classList.contains('np-link')).map(x => x.textContent.replace(/\s+/g, ' ').trim() + '|' + x.getAttribute('aria-expanded')),
        botoes: [...s.querySelectorAll('button.np-btn')].map(x => x.textContent.trim()), antes: !!e && !!(s.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING), links: [...s.querySelectorAll('a')].map(a => a.textContent.trim() + '>' + a.getAttribute('href')) }; });
    const m0 = await ler();
    if (m0 && mov.n >= 1) ok('Monitoramento: a seção de movimentações carrega só o que é do monitoramento'); else falha('seção de movimentações: ' + JSON.stringify(m0 && m0.txt.slice(0, 120)));
    if (m0 && /2 a ver/.test(m0.txt) && m0.itens.slice().sort().join() === '-201,-202' && /Ver as já vistas \(2\)/.test(m0.txt)) ok('a ver: só o que falta ler (a já vista e a de processo dispensado ficam em "já vistas"); os clientes com novidade chegam abertos'); else falha('a ver: ' + JSON.stringify(m0 && { t: m0.txt.slice(0, 260), i: m0.itens, g: m0.grupos }));
    if (m0 && m0.grupos.length === 2 && m0.grupos.every(g => /\|true$/.test(g)) && /Decisão interlocutória/.test(m0.txt) && /Despacho/.test(m0.txt) && m0.links.some(l => l === 'Processo do escritório>#processos/p1') && /processo não cadastrado/.test(m0.txt) && m0.links.some(l => /^Abrir no tribunal>https:/.test(l))) ok('por cliente, com o tipo do ato por extenso, o atalho para o processo do escritório, a marca de processo não cadastrado e o link do tribunal'); else falha('linhas: ' + JSON.stringify(m0 && { g: m0.grupos, l: m0.links, t: m0.txt.slice(0, 300) }));
    if (m0 && m0.antes) ok('as movimentações ficam acima de "Processos encontrados nos tribunais"'); else falha('ordem das seções');
    await pg.click('#view-monitoramento [data-np-movs] button.np-link:has-text("Ler tudo")'); await pg.waitForTimeout(300);
    const cheio = await pg.evaluate((n) => { const li = document.querySelector('li[data-np-mov="-202"]'); return li.textContent.length > n && /Recolher o texto/.test(li.textContent); }, longo.length - 5);
    if (cheio) ok('texto longo: resumo na lista e "Ler tudo" abre o teor inteiro'); else falha('ler tudo');
    const n0 = escritas.length; await pg.click('li[data-np-mov="-201"] button.np-btn:has-text("Marcar como vista")'); await pg.waitForTimeout(900);
    const w1 = escritas.slice(n0);
    if (w1.length === 1 && /rpc\/publicacao_tratar/.test(w1[0]) && /"p_id":-201/.test(w1[0]) && /"p_providencia":"ciencia"/.test(w1[0]) && /Vista no Monitoramento/.test(w1[0])) ok('Marcar como vista registra a ciência da intimação (uma gravação, com a observação "Vista no Monitoramento")'); else falha('marcar como vista: ' + JSON.stringify(w1));
    const n1 = escritas.length; await pg.click('li[data-np-mov="-202"] button.np-btn:has-text("Enviar para Publicações")'); await pg.waitForTimeout(500);
    const dlg = await pg.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].pop(); return d ? d.textContent.replace(/\s+/g, ' ') : ''; });
    const semGravar = escritas.length === n1;
    await pg.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].pop(); const bt = d && [...d.querySelectorAll('button')].find(x => /Enviar para Publicações/.test(x.textContent)); if (bt) bt.click(); }); await pg.waitForTimeout(900);
    const w2 = escritas.slice(n1);
    if (/entra na fila de Publicações/.test(dlg) && semGravar && w2.length === 1 && /^PATCH \/rest\/v1\/publicacoes/.test(w2[0]) && /id=eq\.-202/.test(w2[0]) && /\{"monitoramento":false\}/.test(w2[0])) ok('Enviar para Publicações pede confirmação e só então devolve a intimação à fila da controladoria'); else falha('enviar: ' + JSON.stringify({ dlg: dlg.slice(0, 120), semGravar, w2 }));
    await pg.click('#view-monitoramento [data-np-movs] button.np-link:has-text("Ver as já vistas")'); await pg.waitForTimeout(400);
    await pg.evaluate(() => { for (const x of document.querySelectorAll('#view-monitoramento [data-np-movs] button[aria-expanded="false"]')) if (!x.classList.contains('np-link')) x.click(); }); await pg.waitForTimeout(400);
    const m1 = await ler();
    if (m1 && m1.itens.slice().sort().join() === '-203,-204' && /vista por Nara Teste/.test(m1.txt) && /processo dispensado/.test(m1.txt) && !m1.botoes.some(x => /Marcar|Enviar/.test(x))) ok('já vistas: quem viu e quando; a de processo dispensado aparece marcada; sem ações'); else falha('já vistas: ' + JSON.stringify(m1 && { i: m1.itens, t: m1.txt.slice(0, 300), b: m1.botoes }));
    await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(400); const lat = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await pg.screenshot({ path: path.join(OUT, 'monitoramento-movimentacoes-375.png'), fullPage: true });
    if (lat <= 0 && !erros.length) ok('375 px: sem rolagem lateral e sem erro de console'); else falha('375: lateral ' + lat + ' · erros ' + JSON.stringify(erros.slice(0, 2)));
    await ctx.close(); }
  await b.close(); srv.close();
  const txt = rel.join('\n') + '\n\n' + (falhas ? `${falhas} falha(s).` : 'Tudo certo.'); fs.writeFileSync(path.join(OUT, 'relatorio.txt'), txt); console.log(txt); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
