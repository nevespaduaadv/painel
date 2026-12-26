// Laboratório dos pontos pedidos pela equipe e pela sócia em 09/12/2026:
//  - abrir uma tarefa a partir de Hoje ou de Processos e pastas não troca a tela para Tarefas e prazos;
//  - o botão do detalhe é só "Concluir";
//  - relógio na barra superior: liga o cronômetro, para e abre "O que foi feito?";
//  - lançar horas a partir de um compromisso, com os dados já preenchidos;
//  - tarefa e compromisso recorrentes (diária, semanal, mensal).
// Dados fictícios; toda chamada ao Supabase é interceptada.
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/pontos-equipe-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RAIZ, u); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = 'http://127.0.0.1:' + srv.address().port; res(srv); }); });
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const HOJE = iso(new Date()); const dia = (n) => iso(new Date(Date.now() + n * 864e5));
const EU = { id: 'u-ana', email: 'ana@lab.exemplo', nome: 'Ana Teste', papel: 'admin', acessos: [] };
const COLABS = [{ id: 'c-ana', nome: 'Ana Teste', apelido: 'Ana', ativo: true, perfil_id: 'u-ana', nucleo: 'juridico' }, { id: 'c-caio', nome: 'Caio Teste', apelido: 'Caio', ativo: true, perfil_id: 'u-caio', nucleo: 'juridico' }];
const CLIENTES = [{ id: 'c1', nome: 'Alfa Indústria Ltda', ativo: true, tipo: 'pj' }];
const T1 = '11111111-1111-4111-8111-111111111111';
const TAREFAS = [{ id: T1, numero: 501, titulo: 'Contestação complexa', descricao: 'Tarefa fictícia', status: 'aberta', prazo: HOJE, faixa: 'hoje', dias_para_prazo: 0, prazo_fatal: true, fatal_em: HOJE, prioridade: 2, responsavel_id: 'c-ana', responsavel_nome: 'Ana Teste', cliente_id: 'c1', cliente_nome: 'Alfa Indústria Ltda', nucleo: 'juridico', natureza: 'PROC', horas_apontadas: 0, created_at: HOJE + 'T12:00:00Z', criado_por_nome: 'Ana Teste', processo_id: 'p1', numero_cnj: '0000001-11.2026.8.26.0196', cadeia_id: null, etapa_codigo: null, hora: null, reagendamentos: 0 }];
// 14/12: o sino e o "@" leem a mesma tabela; menção é o aviso com o título "<quem> mencionou você <onde>"
const AGORA = Date.now(); const ntf = (id, titulo, texto, min, lida) => ({ id, perfil_id: 'u-ana', titulo, texto, link: '#tarefas', criado_em: new Date(AGORA - min * 60000).toISOString(), lida_em: lida ? new Date(AGORA - 60000).toISOString() : null });
const NOTIFS = [ntf(1, 'Caio mencionou você em uma tarefa', '@Ana pode conferir a inicial?', 5, false), ntf(2, 'Tarefa concluída', 'Caio concluiu: Expedir certidões', 12, false), ntf(3, 'Caio mencionou você no dossiê de um cliente', '@Ana, o cliente pediu retorno', 50, false), ntf(4, 'Nova tarefa para você', 'Contestação complexa', 90, false), ntf(5, 'Caio mencionou você em um processo', '@Ana vista', 300, true), ntf(6, 'Prazo adiado', 'Caio adiou "Contestação"', 400, true), ntf(7, 'Tarefa reagendada', 'Caio moveu "Réplica"', 500, false)];
const TIPOS = [{ id: 't1', nome: 'Contestação complexa', fase: 'Judicial', ordem: 10, ativo: true, natureza: 'PROC' }, { id: 't2', nome: 'Conferir publicações', fase: 'Administrativo', ordem: 20, ativo: true, natureza: 'ADM1' }];
(async () => {
  const srv = await servir(); const b = await chromium.launch(); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) falhas++; };
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const sessao = { access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: EU.id, email: EU.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
  await ctx.addInitScript(({ sessao, ref }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sessao)); localStorage.setItem('np-casca', 'v3'); localStorage.setItem('pp-tab', 'painel'); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { sessao, ref: REF });
  const req = []; const cronPed = []; let cron = null; let cronVelho = false; // 14/12: cronômetro esquecido ligado (o banco para sem gravar horas e devolve vazio)
  await ctx.route(/supabase\.co/, async (rota) => {
    const r = rota.request(); const u = new URL(r.url()); const p = u.pathname; const m = r.method();
    if (m !== 'GET' && m !== 'OPTIONS' && m !== 'HEAD' && !p.startsWith('/auth/v1/token')) req.push(m + ' ' + p + ' ' + (r.postData() || ''));
    const json = (bd, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '0-0/' + (Array.isArray(bd) ? bd.length : 0) }, body: JSON.stringify(bd) });
    const unico = /vnd\.pgrst\.object/.test(r.headers()['accept'] || '');
    if (p.startsWith('/auth/v1/user')) return json(sessao.user);
    if (p.startsWith('/auth/v1/token')) return json({ ...sessao });
    if (p.startsWith('/realtime/')) return rota.abort();
    if (p.startsWith('/storage/')) return json({});
    /* 19/12 (0161): o cronômetro guarda o que foi pedido (cliente, tarefa, compromisso, atividade); parado sem tarefa e sem compromisso, o banco cria a tarefa */
    if (p.startsWith('/rest/v1/rpc/ts_cronometro_iniciar')) { let b = {}; try { b = JSON.parse(r.postData() || '{}'); } catch (_) {} cronPed.push(b); cron = { colaborador_id: 'c-ana', inicio: new Date(Date.now() - (cronVelho ? 30 * 3600000 : 65000)).toISOString(), cliente_id: b.p_cliente || null, tarefa_id: b.p_tarefa || null, processo_id: b.p_processo || null, tipo_atividade: b.p_atividade || null, descricao: b.p_descricao || null, evento_id: b.p_tarefa ? null : (b.p_evento || null) }; return json(cron); }
    if (p.startsWith('/rest/v1/rpc/ts_cronometro_parar') && cronVelho) { cron = null; return rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: 'null' }); }
    if (p.startsWith('/rest/v1/rpc/ts_cronometro_parar')) { const c = cron || {}; cron = null; const avulso = !c.tarefa_id && !c.evento_id; return json({ id: 'ap-novo', colaborador_id: 'c-ana', data: HOJE, horas: 0.08, inicio: '09:00:00', fim: '09:05:00', cliente_id: c.cliente_id || null, tarefa_id: c.tarefa_id || (avulso ? 't-avulsa' : null), evento_id: c.evento_id || null, processo_id: c.processo_id || null, tipo_atividade: c.tipo_atividade || null, descricao: c.descricao || null, cobravel: true, status: avulso ? 'aguardando' : 'aprovado' }); }
    if (p.startsWith('/rest/v1/rpc/agenda_repetir')) return json({ ok: true, criados: 12 });
    if (p.startsWith('/rest/v1/rpc/agenda_serie_cancelar')) return json({ ok: true, cancelados: 3 });
    if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
    if (p.startsWith('/rest/v1/ts_cronometros')) return m === 'GET' ? (cron ? json(unico ? cron : [cron]) : (unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]))) : json([]);
    if (p.startsWith('/rest/v1/perfis')) return json(unico ? EU : [EU]);
    if (p.startsWith('/rest/v1/v_colaboradores') || p.startsWith('/rest/v1/colaboradores')) return json(unico ? COLABS[0] : COLABS);
    if (p.startsWith('/rest/v1/clientes') || p.startsWith('/rest/v1/v_clientes')) return json(unico ? CLIENTES[0] : CLIENTES);
    if (p.startsWith('/rest/v1/tipos_tarefa')) return json(TIPOS);
    if (p.startsWith('/rest/v1/ts_atividades')) return json([{ codigo: 'reuniao', nome: 'Reunião', ativa: true, cobravel_padrao: true, ordem: 1 }, { codigo: 'outro', nome: 'Outro', ativa: true, cobravel_padrao: false, ordem: 2 }]);
    /* 15/12: sem o filtro origem=registro é o histórico completo (linha do tempo do processo, com os andamentos das outras tarefas) */
    if (p.startsWith('/rest/v1/v_dossie')) return json(u.searchParams.get('origem') ? [{ quando: HOJE + 'T10:00:00Z', autor: 'Caio Teste', texto: 'Cliente trouxe os extratos.' }] : [
      { origem: 'registro', ref_id: 'e1', quando: HOJE + 'T10:00:00Z', tipo: 'registro', texto: 'Cliente trouxe os extratos.', autor: 'Caio Teste', tarefa_id: null, anexos: 0 },
      { origem: 'tarefa', ref_id: 'ev9', quando: dia(-9) + 'T15:00:00Z', tipo: 'tarefa_concluida', texto: 'Concluiu “Expedir certidões”\nCertidões expedidas e juntadas. ' + 'Análise completa do que foi decidido, com os motivos. '.repeat(10).trim(), autor: 'Caio Teste', tarefa_id: 'T2', anexos: 0 },
      { origem: 'tarefa', ref_id: 'ev8', quando: dia(-1) + 'T12:00:00Z', tipo: 'tarefa_comentario', texto: '“' + TAREFAS[0].titulo + '”\nMinuta em revisão.', autor: 'Ana Teste', tarefa_id: TAREFAS[0].id, anexos: 0 }]);
    if (p.startsWith('/rest/v1/v_tarefas')) { if (m !== 'GET') return json([]); const st = u.searchParams.get('status') || '';
      if (u.searchParams.get('processo_id')) return json([TAREFAS[0], { id: 'T2', numero: 480, titulo: 'Expedir certidões', status: 'concluida', prazo: dia(-10), concluida_em: dia(-9) + 'T15:00:00Z', responsavel_nome: 'Caio Teste', concluida_por_nome: 'Caio Teste', prazo_fatal: false }]); if (unico) return json(TAREFAS[0]); return json(/aberta/.test(st) || u.searchParams.get('id') ? TAREFAS : []); }
    if (p.startsWith('/rest/v1/tarefas')) { if (m === 'POST') return json(unico ? { id: 'nova-1' } : [{ id: 'nova-1' }], 201); return json([]); }
    if (p.startsWith('/rest/v1/agenda_eventos')) { if (m === 'POST') return json(unico ? { id: 'ev-novo' } : [{ id: 'ev-novo' }], 201); return json([]); }
    if (p.startsWith('/rest/v1/apontamentos_horas')) return json([]);
    if (p.startsWith('/rest/v1/notificacoes')) { if (m === 'PATCH') { const ids = (u.searchParams.get('id') || '').replace(/^in\.\(|\)$|^eq\./g, '').split(',').map(Number); NOTIFS.forEach(n => { if (ids.includes(n.id)) n.lida_em = n.lida_em || new Date().toISOString(); }); return json([]); }
      const ft = u.searchParams.get('titulo') || ''; const eh = (n) => / mencionou você /.test(n.titulo); return json(NOTIFS.filter(n => /^not\.ilike/.test(ft) ? !eh(n) : /^ilike/.test(ft) ? eh(n) : true)); }
    if (p.startsWith('/rest/v1/')) return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
    return json({});
  });
  const pg = await ctx.newPage(); const erros = []; pg.on('pageerror', e => erros.push('pageerror: ' + e.message));
  await pg.goto(BASE + '/index.html#painel', { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden, null, { timeout: 15000 });
  await pg.waitForTimeout(1200);
  const painelSolto = () => pg.evaluate(() => { const a = document.querySelector('.np-tar-fora .np-painel'); return { tab: S.tab, hash: location.hash, aberto: !!a && !a.hidden, titulo: a?.querySelector('h2')?.textContent || '', pe: a ? [...a.querySelectorAll('.np-p-pe button')].map(x => x.textContent.trim()) : [], naTarefas: !!document.querySelector('#view-tarefas .np-painel:not([hidden])'), viewHoje: document.querySelector('#view-painel')?.hidden === false }; });
  const fecharModal = async () => { await pg.evaluate(() => { const h = document.querySelector('#modalHost'); if (h) h.replaceChildren(); }); await pg.waitForTimeout(200); };

  // ---------- 1. abrir tarefa sem sair de Hoje ----------
  await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), T1); await pg.waitForTimeout(1800);
  const h1 = await painelSolto();
  ok(h1.tab === 'painel' && h1.viewHoje && h1.aberto && h1.titulo === 'Contestação complexa' && !h1.naTarefas, 'Hoje: abrir a tarefa mostra o detalhe por cima e a tela continua em Hoje ' + JSON.stringify(h1));
  ok(h1.pe.includes('Concluir') && !h1.pe.some(x => /protocolo/i.test(x)), 'tarefa com prazo fatal: o botão é só "Concluir" ' + JSON.stringify(h1.pe));
  /* 09/12 (sócia): histórico do processo no detalhe da tarefa */
  const hp = await pg.evaluate(() => { const d = document.querySelector('.np-tar-fora .np-tar-hist details'); return d ? { aberto: d.open, resumo: d.querySelector('summary').textContent } : null; });
  ok(hp && !hp.aberto && /Histórico do processo/.test(hp.resumo) && /1 concluída/.test(hp.resumo) && /1 anotação/.test(hp.resumo) && !/aberta/.test(hp.resumo), 'detalhe da tarefa: "Histórico do processo" recolhido, com o resumo das outras tarefas e das anotações (a própria tarefa não entra) ' + JSON.stringify(hp));
  await pg.click('.np-tar-fora .np-tar-hist summary'); await pg.waitForTimeout(300);
  const hl = await pg.evaluate(() => ({ linhas: [...document.querySelectorAll('.np-tar-fora .np-tar-hist .np-tp-h-l .t')].map(x => x.textContent), notas: [...document.querySelectorAll('.np-tar-fora .np-tar-hist .np-tp-h-n p')].map(x => x.textContent) }));
  ok(hl.linhas.join() === 'Expedir certidões' && hl.notas.join() === 'Cliente trouxe os extratos.', 'um clique abre o histórico: tarefas do processo e anotações da equipe ' + JSON.stringify(hl));
  /* 15/12 (sócia): histórico completo dentro da tarefa — os andamentos das outras tarefas do processo, com o texto inteiro, sem abrir uma por uma */
  await pg.click('.np-tar-fora .np-tar-hist .np-tp-h-f button.lnk'); await pg.waitForTimeout(500);
  const hc = await pg.evaluate(() => { const h = document.querySelector('.np-tar-fora .np-tar-hist'); return { botao: h.querySelector('.np-tp-h-f button.lnk').textContent, quadros: h.querySelectorAll('.np-tp-h-q').length, cab: h.querySelector('.np-tp-fd .np-tp-h-r')?.textContent || '',
    itens: [...h.querySelectorAll('.np-tp-fd-i')].map(li => ({ c: li.querySelector('.np-tp-fd-c').textContent, p: li.querySelector('p')?.textContent || '', tar: li.querySelector('.np-tp-fd-t')?.textContent || '', alvo: li.querySelector('.np-tp-fd-t')?.target || '', cortado: (() => { const e = li.querySelector('p'); return !!e && e.scrollHeight > e.clientHeight + 1; })() })), sx: h.scrollWidth > h.clientWidth + 1 }; });
  /* 15/12 (13h59): só aberturas de tarefa e o que alguém escreveu — abertura desta tarefa (sem repetir a descrição, que já está logo acima), anotação,
     andamento, conclusão com texto e a abertura da outra tarefa (pelo cadastro, com a situação) */
  ok(/Ocultar o histórico completo/.test(hc.botao) && hc.quadros === 0 && /Histórico completo · 5 registros/.test(hc.cab) && hc.itens.length === 5 && /abriu a tarefa/.test(hc.itens[0].c) && /esta tarefa/.test(hc.itens[0].c) && /em aberto/.test(hc.itens[0].c) && !hc.itens[0].p && /anotou no processo/.test(hc.itens[1].c) && /registrou andamento em/.test(hc.itens[2].c) && /esta tarefa/.test(hc.itens[2].c) && /Minuta em revisão\./.test(hc.itens[2].p) && /concluiu/.test(hc.itens[3].c) && /^#480 Expedir certidões/.test(hc.itens[3].tar) && /Certidões expedidas e juntadas\./.test(hc.itens[3].p) && hc.itens[3].p.length > 500 && !hc.itens[3].cortado && /^Tarefa aberta#480 Expedir certidões/.test(hc.itens[4].c) && /concluída em \d{2}\/\d{2}\/\d{2} por Caio Teste/.test(hc.itens[4].c) && hc.itens.filter(x => x.tar).every(x => x.alvo === '') && !hc.sx,
    'detalhe da tarefa: “Mostrar o histórico completo” abre ali mesmo os registros do processo, do mais novo para o mais antigo; o que foi feito em outra tarefa aparece inteiro; o andamento da própria tarefa vem marcado “esta tarefa”; a tarefa citada abre sem sair da tela ' + JSON.stringify({ ...hc, itens: hc.itens.map(x => ({ ...x, p: x.p.slice(0, 40) })) }));
  await pg.screenshot({ path: path.join(OUT, 'tarefa-historico-completo.png') });
  await pg.click('.np-tar-fora .np-tar-hist .np-tp-h-f button.lnk'); await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => { const h = document.querySelector('.np-tar-fora .np-tar-hist'); return !h.querySelector('.np-tp-fd') && h.querySelectorAll('.np-tp-h-q').length === 2 && localStorage.getItem('np-hist-completo') === null; }), 'detalhe da tarefa: “Ocultar o histórico completo” volta ao resumo');
  await pg.screenshot({ path: path.join(OUT, 'tarefa-sobre-hoje.png') });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(700);
  const h2 = await painelSolto();
  ok(!h2.aberto && h2.tab === 'painel', 'Esc fecha o detalhe e a pessoa segue em Hoje');

  // ---------- 2. abrir tarefa sem sair de Processos e pastas ----------
  await pg.evaluate(() => { if (typeof irPara === 'function') irPara('processos'); else { S.tab = 'processos'; render(); } }); await pg.waitForTimeout(900);
  await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), T1); await pg.waitForTimeout(1200);
  const p1 = await painelSolto();
  ok(p1.tab === 'processos' && p1.aberto && p1.titulo === 'Contestação complexa', 'Processos e pastas: abrir a tarefa não troca para Tarefas e prazos ' + JSON.stringify({ tab: p1.tab, aberto: p1.aberto }));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(600);
  // na própria tela de Tarefas, o detalhe continua no painel da lista
  await pg.evaluate(() => { location.hash = '#tarefas'; }); await pg.waitForTimeout(900);
  await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), T1); await pg.waitForTimeout(1200);
  const t1 = await painelSolto();
  ok(t1.tab === 'tarefas' && t1.naTarefas && !t1.aberto, 'em Tarefas e prazos nada muda: o detalhe abre no painel da própria lista ' + JSON.stringify({ tab: t1.tab, naTarefas: t1.naTarefas, solto: t1.aberto }));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(600);

  // ---------- 2b. prazo fatal a partir da ficha do cliente (sócia, 09/12 14h58) ----------
  await pg.evaluate(() => { location.hash = '#clientes/c1'; }); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#view-clientes button, #view-clientes [role=tab], #view-clientes a')].find(x => /^Tarefas\s*\d*$/.test(x.textContent.trim())); if (b) b.click(); }); await pg.waitForTimeout(900);
  const fc = await pg.evaluate(() => ({ tab: S.tab, abrir: [...document.querySelectorAll('#view-clientes button')].filter(x => x.textContent.trim() === 'Abrir').length, txt: (document.querySelector('#view-clientes')?.innerText || '').replace(/\s+/g, ' ').slice(0, 400), hash: location.hash }));
  if (fc.abrir) {
    await pg.evaluate(() => [...document.querySelectorAll('#view-clientes button')].find(x => x.textContent.trim() === 'Abrir').click()); await pg.waitForTimeout(1300);
    const c1p = await painelSolto();
    ok(c1p.tab === 'clientes' && c1p.aberto && c1p.titulo === 'Contestação complexa' && c1p.pe.includes('Mais ações'), 'ficha do cliente › Tarefas › Abrir: o mesmo detalhe das outras telas, sem sair da ficha ' + JSON.stringify({ tab: c1p.tab, aberto: c1p.aberto, pe: c1p.pe }));
    await pg.click('.np-tar-fora .np-painel .np-p-pe button:has-text("Mais ações")'); await pg.waitForTimeout(400);
    const itens = await pg.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem], .np-pop button, .np-pop [role=menuitem]')].map(x => x.textContent.trim()));
    ok(itens.includes('Corrigir prazo fatal…'), 'Mais ações traz "Corrigir prazo fatal…" ' + JSON.stringify(itens));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    await pg.click('.np-tar-fora .np-painel .np-tar-fatal-lnk'); await pg.waitForTimeout(300);
    const cx = await pg.evaluate(() => ({ caixa: document.querySelector('.np-tar-fora #np-tar-fatal')?.hidden === false, modal: !!document.querySelector('#modalHost .modal, #modalHost [role=dialog]'), tab: S.tab }));
    await pg.fill('.np-tar-fora #cf-nova', dia(3)); await pg.fill('.np-tar-fora #cf-motivo', 'Data lançada errada no cadastro.');
    await pg.screenshot({ path: path.join(OUT, 'corrigir-fatal-no-detalhe.png') });
    const nc = req.length; await pg.click('.np-tar-fora #cf-salvar'); await pg.waitForTimeout(1200);
    const pc = req.slice(nc).find(x => /^PATCH \/rest\/v1\/tarefas/.test(x)) || '';
    ok(cx.caixa && !cx.modal && cx.tab === 'clientes' && pc.includes('"fatal_em":"' + dia(3) + '"') && /"motivo_fatal":"Data lançada errada no cadastro\."/.test(pc), '"corrigir" ao lado do prazo fatal abre data e motivo dentro do detalhe, sem outra janela, e grava ' + JSON.stringify(cx) + ' ' + pc.slice(0, 40));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(600);
  } else ok(false, 'ficha do cliente: a aba Tarefas não listou a tarefa ' + JSON.stringify(fc));
  // o formulário de edição corrige o prazo fatal ali mesmo: mudou a data, abre a caixa do motivo (sócia, 15h06)
  await pg.evaluate((id) => window.PP_TAREFAS.nova(window.PP_TAREFAS.lista().find(x => x.id === id)), T1); await pg.waitForSelector('#tf-fatal', { timeout: 8000 });
  const ef = await pg.evaluate(() => ({ travado: document.querySelector('#tf-fatal').disabled, motivoOculto: document.querySelector('#tf-motivo-fatal').closest('.f').hidden }));
  await pg.evaluate((d) => { const x = document.querySelector('#tf-fatal'); x.value = d; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }, dia(2));
  const ef2 = await pg.evaluate(() => document.querySelector('#tf-motivo-fatal').closest('.f').hidden);
  ok(!ef.travado && ef.motivoOculto && ef2 === false, 'Editar tarefa: o prazo fatal é editável e, ao mudar a data, a caixa do motivo abre ali mesmo ' + JSON.stringify({ ef, ef2 }));
  await pg.click('#modalHost button.primary, #modalHost .np-f-acoes button:has-text("Salvar")'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !!document.querySelector('#tf-fatal') && /Escreva o motivo da correção do prazo fatal/.test(document.querySelector('#modalHost').textContent)), 'sem motivo, a correção do prazo fatal não grava');
  await pg.fill('#tf-motivo-fatal', 'Data lançada errada: a intimação é de outro dia.');
  const nf = req.length; await pg.click('#modalHost button.primary, #modalHost .np-f-acoes button:has-text("Salvar")'); await pg.waitForTimeout(900);
  const pf = req.slice(nf).find(x => /^PATCH \/rest\/v1\/tarefas/.test(x)) || '';
  ok(pf.includes('"fatal_em":"' + dia(2) + '"') && /"motivo_fatal":"Data lançada errada/.test(pf) && !/"prazo_fatal"/.test(pf), 'com motivo, grava a data nova e o motivo no mesmo salvar ' + pf.slice(0, 40));
  await fecharModal();

  // ---------- 3. tarefa recorrente ----------
  await pg.evaluate(() => window.PP_TAREFAS.nova({})); await pg.waitForSelector('#tf-tit', { timeout: 8000 });
  const f0 = await pg.evaluate(() => ({ rec: [...(document.querySelector('#tf-rec')?.options || [])].map(o => o.value + ':' + o.textContent), ateOculto: document.querySelector('#tf-rec-ate')?.closest('.f')?.hidden === true }));
  ok(f0.rec.join('|') === ':Não repete|diaria:Todo dia útil|semanal:Toda semana|mensal:Todo mês' && f0.ateOculto, 'Nova tarefa: campo Repetir com diária, semanal e mensal; "Repetir até" só aparece ao escolher ' + JSON.stringify(f0));
  await pg.fill('#tf-tit', 'Conferir publicações'); await pg.evaluate(() => { const s = document.querySelector('#tf-rec'); s.value = 'semanal'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await pg.click('#modalHost button:has-text("Criar tarefa")'); await pg.waitForTimeout(500);
  const semPrazo = await pg.evaluate(() => ({ aberto: !!document.querySelector('#tf-tit'), txt: document.querySelector('#modalHost')?.textContent || '' }));
  ok(semPrazo.aberto && /precisa de prazo ideal/.test(semPrazo.txt), 'tarefa que se repete sem prazo: o formulário recusa');
  await pg.evaluate((d) => { const s = document.querySelector('#tf-prazo'); s.value = d; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, dia(1));
  const n0 = req.length; await pg.click('#modalHost button:has-text("Criar tarefa")'); await pg.waitForTimeout(900);
  const post = req.slice(n0).find(x => /^POST \/rest\/v1\/tarefas/.test(x)) || '';
  ok(/"titulo":"Conferir publicações"/.test(post) && /"recorrencia":"semanal"/.test(post) && /"recorrencia_ate":null/.test(post), 'Criar tarefa grava a repetição semanal ' + post.slice(0, 60));
  await fecharModal();

  // ---------- 4. relógio na barra superior ----------
  const r0 = await pg.evaluate(() => { const b = document.querySelector('#userbox #np-relogio'); return { existe: !!b, rot: b?.getAttribute('aria-label'), tempo: document.querySelector('.np-relogio-t')?.hidden }; });
  ok(r0.existe && r0.rot === 'Iniciar o cronômetro' && r0.tempo === true, 'barra superior: relógio do cronômetro, parado ' + JSON.stringify(r0));
  const barra = await pg.evaluate(() => [...document.querySelectorAll('#userbox > .ntf-wrap, #userbox > #np-eu-topo')].map(x => x.id === 'np-eu-topo' ? 'foto' : (x.querySelector('button')?.getAttribute('aria-label') || '?')));
  ok(barra.filter(x => x !== 'foto').join(' > ') === 'Novidades > Chat da equipe > Iniciar o cronômetro > Menções > Notificações' && (barra.indexOf('foto') < 0 || barra.indexOf('foto') === barra.length - 1), 'barra superior em ordem fixa: novidades (25/12), chat, relógio, @ das menções, sino (e a foto, quando há, por último) ' + JSON.stringify(barra));
  // ---------- 4b. ícones da barra alinhados e o "@" das menções (14/12) ----------
  { const al = await pg.evaluate(() => { const top = document.querySelector('.top').getBoundingClientRect(); const meio = top.y + top.height / 2; const q = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(), s = b.querySelector('svg').getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height, botao: +(r.y + r.height / 2 - meio).toFixed(2), desenho: +(s.y + s.height / 2 - meio).toFixed(2), dx: +(s.x + s.width / 2 - (r.x + r.width / 2)).toFixed(2), sw: s.width, sh: s.height }; };
      const it = { tema: q('#btnTema'), novidades: q('button[aria-label="Novidades"]'), chat: q('button[aria-label="Chat da equipe"]'), relogio: q('#np-relogio'), arroba: q('button[aria-label="Menções"]'), sino: q('button[aria-label="Notificações"]') }; const ordem = Object.values(it).filter(Boolean).sort((a, b) => a.x - b.x); const vaos = ordem.slice(1).map((o, i) => +(o.x - (ordem[i].x + ordem[i].w)).toFixed(1)); return { it, vaos }; });
    const todos = Object.values(al.it); const tem = todos.every(Boolean);
    ok(tem && todos.every(o => Math.abs(o.desenho) <= 0.6 && Math.abs(o.botao) <= 0.6 && Math.abs(o.dx) <= 0.6), 'ícones da barra (tema, novidades, chat, relógio, @, sino) com o desenho no centro do botão e todos na mesma linha ' + JSON.stringify(Object.fromEntries(Object.entries(al.it).map(([k, o]) => [k, o && [o.botao, o.desenho]]))));
    ok(tem && todos.every(o => o.w === 32 && o.h === 32 && o.sw === 17 && o.sh === 17) && al.vaos.every(v => v === 8), 'mesma caixa (32 px), mesmo desenho (17 px) e o mesmo intervalo (8 px) entre eles ' + JSON.stringify(al.vaos));
    const cx = await pg.evaluate(() => { const b = (rot) => { const x = document.querySelector(`button[aria-label="${rot}"]`); const bd = x?.querySelector('.ntf-badge'); return { n: bd && !bd.hidden ? bd.textContent : '', title: x?.title }; }; return { arroba: b('Menções'), sino: b('Notificações') }; });
    ok(cx.arroba.n === '2' && cx.arroba.title === '2 menções não lidas' && cx.sino.n === '3' && cx.sino.title === '3 notificações não lidas', 'contagens separadas: @ só com as menções não lidas, sino só com os demais avisos ' + JSON.stringify(cx));
    await pg.click('button[aria-label="Menções"]'); await pg.waitForTimeout(250);
    const pm = await pg.evaluate(() => { const p = document.querySelector('.ntf-pop'); return p ? { tit: p.querySelector('.ntf-h b')?.textContent, itens: [...p.querySelectorAll('.ntf-item b')].map(x => x.textContent), exp: document.querySelector('button[aria-label="Menções"]').getAttribute('aria-expanded') } : null; });
    ok(pm && pm.tit === 'Menções' && pm.itens.length === 3 && pm.itens.every(t => / mencionou você /.test(t)) && pm.exp === 'true', 'o @ abre a lista “Menções” só com as menções (3, lidas e não lidas) ' + JSON.stringify(pm && pm.itens));
    await pg.screenshot({ path: path.join(OUT, 'barra-mencoes.png'), clip: { x: 1000, y: 0, width: 440, height: 300 } });
    await pg.click('button[aria-label="Notificações"]'); await pg.waitForTimeout(250);
    const ps = await pg.evaluate(() => { const ps = [...document.querySelectorAll('.ntf-pop')]; const p = ps[0]; return { pops: ps.length, tit: p?.querySelector('.ntf-h b')?.textContent, itens: p ? [...p.querySelectorAll('.ntf-item b')].map(x => x.textContent) : [] }; });
    ok(ps.pops === 1 && ps.tit === 'Notificações' && ps.itens.length === 4 && !ps.itens.some(t => / mencionou você /.test(t)), 'o sino abre só os avisos, sem menção, e fecha a lista do @ ' + JSON.stringify(ps.itens));
    await pg.click('button[aria-label="Menções"]'); await pg.waitForTimeout(200); const nq = req.length; await pg.click('.ntf-pop .ntf-item.nova'); await pg.waitForTimeout(500);
    const dep = await pg.evaluate(() => { const b = document.querySelector('button[aria-label="Menções"] .ntf-badge'); return { n: b.hidden ? '' : b.textContent, pop: !!document.querySelector('.ntf-pop'), hash: location.hash }; });
    ok(req.slice(nq).some(x => /^PATCH \/rest\/v1\/notificacoes/.test(x) && /lida_em/.test(x)) && dep.n === '1' && !dep.pop && /^#tarefas/.test(dep.hash), 'clicar numa menção marca como lida, baixa a contagem do @ e abre o registro ' + JSON.stringify(dep));
    await pg.evaluate(() => { history.replaceState(null, '', '#painel'); if (typeof aplicarHash === 'function') { aplicarHash(); render(); } }); await pg.waitForTimeout(600); }
  let n1 = req.length; await pg.click('#np-relogio'); await pg.waitForTimeout(1500);
  const r1 = await pg.evaluate(() => { const b = document.querySelector('#np-relogio'), t = document.querySelector('.np-relogio-t'); return { rot: b.getAttribute('aria-label'), press: b.getAttribute('aria-pressed'), tempo: t.hidden ? '' : t.textContent }; });
  ok(req.slice(n1).some(x => /rpc\/ts_cronometro_iniciar/.test(x)) && r1.press === 'true' && /^00:01:\d\d$/.test(r1.tempo) && /Parar/.test(r1.rot), 'um clique liga o cronômetro e o tempo aparece ao lado do relógio ' + JSON.stringify(r1));
  await pg.screenshot({ path: path.join(OUT, 'relogio-ligado.png'), clip: { x: 900, y: 0, width: 540, height: 60 } });
  n1 = req.length; await pg.click('#np-relogio'); await pg.waitForSelector('#h-parou', { timeout: 8000 }); await pg.waitForTimeout(300);
  const r2 = await pg.evaluate(() => ({ titulo: document.querySelector('#modalHost h2')?.textContent || '', nota: document.querySelector('#h-parou')?.textContent || '', part: !!document.querySelector('#h-part'), desc: document.querySelector('#h-desc')?.placeholder, tempo: document.querySelector('.np-relogio-t').hidden }));
  { const fx = await pg.evaluate(() => ({ ini: document.querySelector('#h-ini')?.value, fim: document.querySelector('#h-fim')?.value, dur: document.querySelector('#h-dur')?.textContent, fracao: !!document.querySelector('#modalHost input[type=number]'), rot: document.querySelector('label[for="h-ini"]')?.textContent, hrOculto: document.querySelector('#h-hr')?.type }));
    ok(/^\d\d:\d\d$/.test(fx.ini || '') && /^\d\d:\d\d$/.test(fx.fim || '') && fx.fim >= fx.ini && /^(Duração|Lançado): \dh/.test(fx.dur || '') && !fx.fracao && /Horário \(início → fim\)/.test(fx.rot || '') && fx.hrOculto === 'hidden', 'cronômetro parado: a faixa de horário já vem preenchida (início → fim) e não há mais campo de horas em fração ' + JSON.stringify(fx)); }
  ok(req.slice(n1).some(x => /rpc\/ts_cronometro_parar/.test(x)) && r2.titulo === 'O que foi feito?' && /Cronômetro parado/.test(r2.nota) && r2.part && r2.desc === 'Escolha na lista' && r2.tempo === true, 'outro clique para o cronômetro e abre "O que foi feito?" com a lista de tarefas padrão e quem participou ' + JSON.stringify(r2));
  /* 19/12 (sócia + controladoria): o cronômetro avulso vira tarefa no Hoje da pessoa; não grava mais a atividade "outro" sozinho */
  { const av = await pg.evaluate(() => ({ tarefa: !!document.querySelector('#h-tar'), ativ: document.querySelector('#h-ativ') ? 'tem' : '', ativRot: 'campo retirado' }));
    ok(/viraram uma tarefa no seu Hoje/.test(r2.nota) && /quando você concluir a tarefa, as horas sobem para aprovação/.test(r2.nota) && !av.tarefa, 'cronômetro avulso: a janela avisa que as horas viraram uma tarefa no Hoje e não oferece trocar de tarefa ' + JSON.stringify({ nota: r2.nota.slice(0, 90), tarefa: av.tarefa }));
    ok(cronPed.length >= 1 && cronPed[0].p_atividade === null && av.ativ === '', 'o relógio liga o cronômetro sem atividade, e a janela não tem mais o campo Atividade ' + JSON.stringify({ pedido: cronPed[0], ativ: av.ativRot })); }
  /* 19/12 (sócia + controladoria): cliente, "é de processo?", o que foi feito e descrição são obrigatórios; a janela confere na ordem dos campos */
  const erroJanela = () => pg.evaluate(() => document.querySelector('#modalHost').textContent);
  n1 = req.length; await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(400);
  ok(/Escolha o cliente\./.test(await erroJanela()) && !req.slice(n1).some(x => /^PATCH/.test(x)), 'sem cliente, a janela pede o cliente e nada é gravado');
  await pg.selectOption('#h-cli', 'c1'); await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(400);
  { const ep = await pg.evaluate(() => ({ sim: document.querySelector('#h-eproc-sim')?.checked, nao: document.querySelector('#h-eproc-nao')?.checked, procVisivel: document.querySelector('#h-proc-campo')?.style.display !== 'none', rot: document.querySelector('#h-eproc-rot')?.textContent }));
    ok(/Diga se o trabalho é de processo: Sim ou Não/.test(await erroJanela()) && ep.sim === false && ep.nao === false && !ep.procVisivel && ep.rot === 'É de processo?', '"É de processo?" vem sem resposta e tem de ser respondido; o campo Processo só aparece com "Sim" ' + JSON.stringify(ep)); }
  await pg.click('#h-eproc-sim'); await pg.waitForTimeout(150); await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(400);
  { const ep = await pg.evaluate(() => ({ procVisivel: document.querySelector('#h-proc-campo')?.style.display !== 'none', ops: [...document.querySelector('#h-proc').options].map(o => o.textContent) }));
    ok(ep.procVisivel && /Escolha o processo\. Se não for de processo, marque Não\./.test(await erroJanela()), 'com "Sim", o campo Processo aparece e a janela exige a escolha ' + JSON.stringify(ep)); }
  await pg.click('#h-eproc-nao'); await pg.waitForTimeout(150); await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => !!document.querySelector('#h-parou') && document.querySelector('#h-proc-campo').style.display === 'none' && /Escolha na lista o que foi feito/.test(document.querySelector('#modalHost').textContent)), 'com "Não", o campo some; sem nada escolhido, a janela pede o que foi feito');
  /* 10/12: "o que foi feito" vem da lista de tarefas padrão; texto livre fora da lista é recusado e o específico vai na Descrição */
  await pg.click('#h-desc'); await pg.waitForTimeout(250);
  const lst = await pg.evaluate(() => { const l = document.querySelector('#modalHost .np-tt-lista'); return { aberta: !!l && !l.hidden, ops: [...(l?.querySelectorAll('.np-tt-op') || [])].map(x => x.textContent), rot: document.querySelector('label[for="h-desc"]')?.textContent, det: document.querySelector('label[for="h-det"]')?.textContent }; });
  ok(lst.aberta && lst.ops.includes('Contestação complexa') && lst.ops.includes('Conferir publicações') && lst.rot === 'O que foi feito' && lst.det === 'Descrição', 'o campo "O que foi feito" abre a lista de tarefas padrão; abaixo, "Descrição", agora obrigatória ' + JSON.stringify(lst));
  await pg.fill('#h-desc', 'Reunião de alinhamento'); n1 = req.length; await pg.click('#modalHost h2'); await pg.waitForTimeout(200); await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !!document.querySelector('#h-parou') && /Escolha na lista o que foi feito\. O que for específico vai na Descrição/.test(document.querySelector('#modalHost').textContent)) && !req.slice(n1).some(x => /^PATCH \/rest\/v1\/apontamentos_horas/.test(x)), 'texto que não está na lista é recusado, e nada é gravado');
  await pg.fill('#h-desc', 'conferir publicacoes'); n1 = req.length; await pg.click('#modalHost h2'); await pg.waitForTimeout(200); await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(500);
  ok(/Escreva a descrição do que foi feito/.test(await erroJanela()) && !req.slice(n1).some(x => /^PATCH \/rest\/v1\/apontamentos_horas/.test(x)), 'sem descrição, a janela pede a descrição e nada é gravado');
  await pg.fill('#h-det', 'Reunião de alinhamento'); await pg.fill('#h-part', 'Caio e o cliente');
  n1 = req.length; await pg.click('#modalHost button:has-text("Gravar detalhes")'); await pg.waitForTimeout(900);
  const patch = req.slice(n1).find(x => /^PATCH \/rest\/v1\/apontamentos_horas/.test(x)) || '';
  ok(/"descricao":"Conferir publicações — Reunião de alinhamento — com Caio e o cliente"/.test(patch) && /"cliente_id":"c1"/.test(patch) && /"processo_id":null/.test(patch), 'os detalhes vão para o lançamento já gravado: tarefa da lista (com a grafia da lista), descrição, participantes, cliente e "não é de processo" ' + patch.slice(0, 50));
  { const pt = req.slice(n1).find(x => /^PATCH \/rest\/v1\/tarefas/.test(x)) || ''; const tst = await pg.evaluate(() => document.querySelector('#toast')?.textContent || '');
    ok(/"tarefa_id":"t-avulsa"/.test(patch) && /"tipo_atividade":null/.test(patch), 'cronômetro avulso: o lançamento continua ligado à tarefa criada, sem atividade "outro" ' + (patch.match(/"tarefa_id":"[^"]*"/) || [''])[0]);
    ok(/"titulo":"Conferir publicações"/.test(pt) && /"cliente_id":"c1"/.test(pt) && /"descricao":"Reunião de alinhamento"/.test(pt), 'cronômetro avulso: a tarefa recebe o que foi feito como título, o cliente e a descrição ' + pt.slice(0, 120));
    ok(/Tarefa criada no seu Hoje\. As horas sobem para aprovação quando você concluir a tarefa\./.test(tst), 'cronômetro avulso: o aviso diz onde a tarefa está e quando as horas sobem ' + tst); }
  await fecharModal();

  // ---------- 4c. cronômetro esquecido ligado: para sem gravar horas e avisa (sócia, 14/12) ----------
  { cronVelho = true; await pg.click('#np-relogio'); await pg.waitForTimeout(1300);
    const v0 = await pg.evaluate(() => ({ press: document.querySelector('#np-relogio').getAttribute('aria-pressed'), tempo: document.querySelector('.np-relogio-t').textContent }));
    ok(v0.press === 'true' && /^30:00:\d\d$/.test(v0.tempo), 'cronômetro ligado há 30 horas aparece na barra ' + JSON.stringify(v0));
    n1 = req.length; await pg.click('#np-relogio'); await pg.waitForTimeout(1400);
    const v1 = await pg.evaluate(() => { const d = document.querySelector('.np-confirm-dlg'); return { press: document.querySelector('#np-relogio').getAttribute('aria-pressed'), dlg: d ? { tit: d.querySelector('h2')?.textContent, txt: d.querySelector('.np-confirm-txt')?.textContent, bts: [...d.querySelectorAll('.np-alert-f button')].map(x => x.textContent) } : null, janelaHoras: !!document.querySelector('#h-parou') }; });
    ok(req.slice(n1).some(x => /rpc\/ts_cronometro_parar/.test(x)) && !req.slice(n1).some(x => /apontamentos_horas/.test(x)) && v1.press === 'false' && !v1.janelaHoras, 'parar encerra o cronômetro, não grava lançamento e não abre "O que foi feito?" ' + JSON.stringify({ press: v1.press, janela: v1.janelaHoras }));
    ok(v1.dlg && v1.dlg.tit === 'Cronômetro parado sem gravar horas' && /^O cronômetro ficou ligado por 30 horas \(desde \d\d\/\d\d\/\d{4},? \d\d:\d\d\)\. Ele foi parado sem gravar horas\. Lance o tempo que você trabalhou em Horas\.$/.test(v1.dlg.txt) && v1.dlg.bts.join('|') === 'Depois|Lançar horas agora', 'a pessoa é avisada, com a data em que ele foi ligado, e pode lançar as horas à mão ' + JSON.stringify(v1.dlg));
    await pg.screenshot({ path: path.join(OUT, 'cronometro-esquecido.png') });
    n1 = req.length; await pg.click('.np-confirm-dlg .np-alert-f button:has-text("Lançar horas agora")'); await pg.waitForTimeout(700);
    const v2 = await pg.evaluate(() => ({ titulo: document.querySelector('#modalHost h2')?.textContent || '', ini: !!document.querySelector('#h-ini'), dlg: !!document.querySelector('.np-confirm-dlg') }));
    ok(v2.titulo === 'Lançar horas' && v2.ini && !v2.dlg && !req.slice(n1).some(x => /apontamentos_horas/.test(x)), '"Lançar horas agora" abre a janela de lançamento em branco; nada é gravado sozinho ' + JSON.stringify(v2));
    cronVelho = false; await fecharModal(); }

  // ---------- 5. janela de horas já preenchida (19/12: o compromisso deixou de abrir esta janela; ganhou o cronômetro — ver 5b) ----------
  await pg.evaluate((d) => window.PP_TS.lancar({ ap: { data: d, inicio: '10:00', fim: '11:30', cliente_id: 'c1', descricao: 'Audiência de conciliação', tipo_atividade: 'reuniao' } }), HOJE);
  await pg.waitForSelector('#h-ini', { timeout: 8000 }); await pg.waitForTimeout(300);
  const c1 = await pg.evaluate(() => ({ titulo: document.querySelector('#modalHost h2')?.textContent, data: document.querySelector('#h-data')?.value, hr: document.querySelector('#h-hr')?.value, desc: document.querySelector('#h-desc')?.value, cli: document.querySelector('#h-cli')?.value, ativ: !!document.querySelector('#h-ativ') }));
  await pg.click('#h-eproc-nao'); await pg.fill('#h-det', 'Detalhe fictício do lançamento');
  ok(c1.titulo === 'Lançar horas' && c1.data === HOJE && c1.hr === '1.50' && c1.desc === 'Audiência de conciliação' && c1.cli === 'c1' && c1.ativ === false, 'Lançar horas com dados de origem: data, 1h30, cliente e título já preenchidos; sem campo Atividade ' + JSON.stringify(c1));
  /* 11/12: o tempo é uma faixa de horário (início → fim); a duração é calculada */
  { const f0 = await pg.evaluate(() => ({ ini: document.querySelector('#h-ini').value, fim: document.querySelector('#h-fim').value, dur: document.querySelector('#h-dur').textContent }));
    ok(f0.ini === '10:00' && f0.fim === '11:30' && f0.dur === 'Duração: 1h30.', 'a faixa do compromisso vem preenchida (10:00 → 11:30) e a duração aparece calculada ' + JSON.stringify(f0));
    await pg.fill('#h-ini', '11:00'); await pg.fill('#h-fim', '11:15'); const f1 = await pg.evaluate(() => ({ dur: document.querySelector('#h-dur').textContent, hr: document.querySelector('#h-hr').value }));
    ok(f1.dur === 'Duração: 0h15.' && f1.hr === '0.25', '11:00 → 11:15 dá 0h15, sem digitar fração ' + JSON.stringify(f1));
    await pg.fill('#h-fim', '10:40'); n1 = req.length; await pg.click('#modalHost button:has-text("Lançar horas")'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => /O fim precisa ser depois do início/.test(document.querySelector('#modalHost').textContent)) && !req.slice(n1).some(x => /^POST \/rest\/v1\/apontamentos_horas/.test(x)), 'fim antes do início é recusado, e nada é gravado');
    await pg.fill('#h-fim', '11:10'); await pg.fill('#h-desc', 'Contestação complexa'); n1 = req.length; await pg.click('#modalHost h2'); await pg.waitForTimeout(200); await pg.click('#modalHost button:has-text("Lançar horas")'); await pg.waitForTimeout(900);
    const post = req.slice(n1).find(x => /^POST \/rest\/v1\/apontamentos_horas/.test(x)) || '';
    ok(/"horas":0\.17/.test(post) && /"inicio":"11:00"/.test(post) && /"fim":"11:10"/.test(post) && /"processo_id":null/.test(post) && /"tipo_atividade":"reuniao"/.test(post) && /"descricao":"Contestação complexa — Detalhe fictício do lançamento"/.test(post), 'grava início, fim e a duração exata (11:00 → 11:10 = 0,17 h), a descrição obrigatória e mantém a atividade que o lançamento já trazia ' + post.slice(0, 40)); }
  await fecharModal();
  await pg.evaluate(() => window.PP_TS.lancar({})); await pg.waitForSelector('#h-ini', { timeout: 8000 }); await pg.waitForTimeout(300);
  await pg.selectOption('#h-cli', 'c1'); await pg.click('#h-eproc-nao'); await pg.fill('#h-det', 'Detalhe fictício');
  await pg.fill('#h-desc', 'Contestação complexa'); n1 = req.length; await pg.click('#modalHost h2'); await pg.waitForTimeout(200); await pg.click('#modalHost button:has-text("Lançar horas")'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => /Informe o horário de início e de fim/.test(document.querySelector('#modalHost').textContent) && document.querySelector('#h-dur').textContent === 'Ex.: 11:00 → 11:15.') && !req.slice(n1).some(x => /^POST \/rest\/v1\/apontamentos_horas/.test(x)), 'lançamento novo sem horário: a janela pede início e fim');
  await fecharModal();

  // ---------- 5b. cronômetro no compromisso, no lugar do "Lançar horas" (sócia, 19/12) ----------
  { const EV = '11111111-2222-4333-8444-555555555555';
    await pg.evaluate(([id, d]) => { const b = window.PP_TS.botaoCronEvento({ id, titulo: 'Audiência de conciliação', inicio: new Date(d + 'T10:00:00').toISOString(), fim: new Date(d + 'T11:30:00').toISOString(), dia_inteiro: false, cliente_id: 'c1', tipo: 'reuniao', origem: 'painel' }); b.id = 'lab-cron-ev'; document.body.append(b); }, [EV, HOJE]); await pg.waitForTimeout(500);
    const b0 = await pg.evaluate(() => document.querySelector('#lab-cron-ev').textContent.trim());
    const nP = cronPed.length; await pg.click('#lab-cron-ev'); await pg.waitForTimeout(1200);
    const b1 = await pg.evaluate(() => ({ rot: document.querySelector('#lab-cron-ev').textContent.trim(), press: document.querySelector('#lab-cron-ev').getAttribute('aria-pressed'), relogio: document.querySelector('#np-relogio').getAttribute('aria-pressed') }));
    const ped = cronPed[nP] || {};
    ok(b0 === 'Iniciar cronômetro' && b1.rot === 'Parar cronômetro' && b1.press === 'true' && b1.relogio === 'true' && ped.p_evento === EV && ped.p_tarefa === null && ped.p_cliente === 'c1' && ped.p_atividade === 'reuniao' && ped.p_descricao === 'Audiência de conciliação', 'compromisso: "Iniciar cronômetro" liga a contagem no compromisso (cliente, atividade e título dele) e o botão vira "Parar cronômetro" ' + JSON.stringify({ b0, b1, ped }));
    n1 = req.length; await pg.click('#lab-cron-ev'); await pg.waitForSelector('#h-parou', { timeout: 8000 }); await pg.waitForTimeout(300);
    const m1 = await pg.evaluate(() => ({ titulo: document.querySelector('#modalHost h2')?.textContent, nota: document.querySelector('#h-parou')?.textContent, cli: document.querySelector('#h-cli')?.value, tarefa: !!document.querySelector('#h-tar'), rot: document.querySelector('#lab-cron-ev').textContent.trim() }));
    ok(req.slice(n1).some(x => /rpc\/ts_cronometro_parar/.test(x)) && m1.titulo === 'O que foi feito?' && /As horas já estão gravadas; complete os detalhes\./.test(m1.nota || '') && !/viraram uma tarefa/.test(m1.nota || '') && m1.cli === 'c1' && m1.tarefa && m1.rot === 'Iniciar cronômetro', 'compromisso: parar grava as horas e abre "O que foi feito?" com o cliente do compromisso, sem criar tarefa ' + JSON.stringify(m1));
    await fecharModal();
    /* compromisso que espelha uma tarefa: o tempo conta na tarefa */
    await pg.evaluate(([id, d]) => { document.querySelector('#lab-cron-ev').remove(); const b = window.PP_TS.botaoCronEvento({ id, titulo: 'Protocolar recurso', inicio: new Date(d + 'T15:00:00').toISOString(), fim: new Date(d + 'T16:00:00').toISOString(), dia_inteiro: false, cliente_id: 'c1', tipo: 'prazo', origem: 'tarefa', tarefa_id: 't-espelho' }); b.id = 'lab-cron-ev'; document.body.append(b); }, [EV, HOJE]); await pg.waitForTimeout(400);
    const nP2 = cronPed.length; await pg.click('#lab-cron-ev'); await pg.waitForTimeout(1000); const ped2 = cronPed[nP2] || {};
    ok(ped2.p_tarefa === 't-espelho' && ped2.p_evento === null, 'compromisso que espelha uma tarefa: o cronômetro conta na tarefa ' + JSON.stringify(ped2));
    await pg.evaluate(async () => { await window.PP_TS.pararDireto({ descartar: true }); document.querySelector('#lab-cron-ev').remove(); }); await pg.waitForTimeout(500); }

  // ---------- 6. compromisso recorrente ----------
  await pg.evaluate(() => { if (typeof irPara === 'function') irPara('agenda'); else { S.tab = 'agenda'; render(); } }); await pg.waitForTimeout(1200);
  await pg.evaluate(() => window.PP_AGENDA.novo({})); await pg.waitForSelector('#ag-tit', { timeout: 8000 });
  const a0 = await pg.evaluate(() => ({ rep: [...(document.querySelector('#ag-rep')?.options || [])].map(o => o.value), ateOculto: document.querySelector('#ag-rep-ate')?.closest('.f')?.hidden === true }));
  ok(a0.rep.join() === ',diaria,semanal,mensal' && a0.ateOculto, 'Novo compromisso: campo Repetir (diária, semanal, mensal) ' + JSON.stringify(a0));
  await pg.fill('#ag-tit', 'Reunião semanal do jurídico'); await pg.evaluate((d) => { const x = document.querySelector('#ag-data'); x.value = d; x.dispatchEvent(new Event('change', { bubbles: true })); const s = document.querySelector('#ag-rep'); s.value = 'semanal'; s.dispatchEvent(new Event('change', { bubbles: true })); }, dia(1));
  const ate = await pg.evaluate(() => ({ v: document.querySelector('#ag-rep-ate').value, oculto: document.querySelector('#ag-rep-ate').closest('.f').hidden }));
  const esperado = (() => { const d = new Date(dia(1) + 'T12:00:00'); d.setMonth(d.getMonth() + 3); return iso(d); })();
  ok(!ate.oculto && ate.v === esperado, 'semanal: "Repetir até" aparece já com três meses à frente (' + ate.v + ')');
  let n2 = req.length; await pg.click('#modalHost button.primary, #modalHost .np-f-acoes button:has-text("Salvar")'); await pg.waitForTimeout(1200);
  const w2 = req.slice(n2); const ins = w2.findIndex(x => /^POST \/rest\/v1\/agenda_eventos/.test(x)), rp = w2.findIndex(x => /rpc\/agenda_repetir/.test(x));
  ok(ins >= 0 && rp > ins && w2[rp].includes('"p_evento":"ev-novo"') && w2[rp].includes('"p_frequencia":"semanal"') && w2[rp].includes('"p_ate":"' + esperado + '"'), 'salvar cria o compromisso e pede ao banco as demais datas (agenda_repetir) ' + (w2[rp] || '').slice(0, 140));
  await fecharModal();
  // compromisso que já faz parte de uma repetição: aviso e "cancelar este e os próximos"
  await pg.evaluate((d) => window.PP_AGENDA.novo({ id: 'e-serie', serie_id: 's1', recorrencia: 'semanal', titulo: 'Reunião semanal do jurídico', inicio: new Date(d + 'T10:00:00').toISOString(), fim: new Date(d + 'T11:00:00').toISOString(), colaborador_id: 'c-ana', tipo: 'reuniao', origem: 'painel' }), dia(1));
  await pg.waitForSelector('#ag-rep-nota', { timeout: 8000 });
  const s0 = await pg.evaluate(() => ({ nota: document.querySelector('#ag-rep-nota').textContent, semCampo: !document.querySelector('#ag-rep'), bts: [...document.querySelectorAll('#modalHost button.danger')].map(x => x.textContent.trim()) }));
  ok(/se repete toda semana/.test(s0.nota) && s0.semCampo && s0.bts.join('|') === 'Cancelar só este|Cancelar este e os próximos', 'compromisso de uma repetição: aviso de que a mudança vale só para o dia e dois botões de cancelar ' + JSON.stringify(s0));
  n2 = req.length; await pg.click('#ag-cancela-serie'); await pg.waitForTimeout(500);
  await pg.click('button:has-text("Cancelar este e os próximos"):not(#ag-cancela-serie)'); await pg.waitForTimeout(900);
  ok(req.slice(n2).some(x => /rpc\/agenda_serie_cancelar/.test(x) && x.includes('"p_evento":"e-serie"')), 'confirmar cancela este e os próximos pelo banco (agenda_serie_cancelar)');

  ok(!erros.length, 'sem erros de página ' + erros.join(' | '));
  // celular
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.evaluate(() => { location.hash = '#painel'; }); await pg.waitForTimeout(900);
  const lat = await pg.evaluate(() => ({ lat: document.documentElement.scrollWidth - document.documentElement.clientWidth, relogio: !!document.querySelector('#np-relogio') && document.querySelector('#np-relogio').getClientRects().length > 0 }));
  await pg.screenshot({ path: path.join(OUT, 'hoje-390.png') });
  ok(lat.lat <= 0 && !lat.relogio, 'celular (390 px): com o cronômetro parado o relógio sai da barra (não cabe sem cortar o título) e não há rolagem lateral ' + JSON.stringify(lat));
  await pg.evaluate(() => document.querySelector('#np-relogio').click()); await pg.waitForTimeout(1200);
  const cel = await pg.evaluate(() => ({ relogio: document.querySelector('#np-relogio').getClientRects().length > 0, lat: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  ok(cel.relogio && cel.lat <= 0, 'celular: com o cronômetro rodando o relógio aparece, para poder parar ' + JSON.stringify(cel));
  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
