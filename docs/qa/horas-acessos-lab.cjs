// Laboratório de acessos de Horas e Configurações (09/12/2026, pedido da sócia):
//  - qualquer pessoa da equipe abre Equipe e gestão › Horas e vê só as próprias horas, por dia, semana ou mês;
//  - quem tem "horas_gestao" escolhe a pessoa, vê relatórios (com valores, desde 09/12 13h20), aprova e mantém atividades e tabelas;
//  - quem tem "config_gestao" abre Configurações (motivos, medidas, cadeias e tipos de tarefa), sem as seções das sócias;
//  - Pessoas e acessos continua fechado para os três.
// Dados fictícios; toda chamada ao Supabase é interceptada.
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/horas-acessos-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RAIZ, u); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = 'http://127.0.0.1:' + srv.address().port; res(srv); }); });
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const HOJE = iso(new Date());
const PERFIS = {
  caio: { id: 'u-caio', email: 'caio@lab.exemplo', nome: 'Caio Teste', papel: 'colaborador', acessos: ['clientes', 'juridico'] },
  eula: { id: 'u-eula', email: 'eula@lab.exemplo', nome: 'Eula Teste', papel: 'colaborador', acessos: ['clientes', 'juridico', 'horas_gestao', 'config_gestao'] },
  luis: { id: 'u-luis', email: 'luis@lab.exemplo', nome: 'Luis Teste', papel: 'colaborador', acessos: ['clientes', 'juridico', 'config_gestao'] },
  ana: { id: 'u-ana', email: 'ana@lab.exemplo', nome: 'Ana Teste', papel: 'admin', acessos: [] },
  /* 23/12 (0162): ocupa a Controladoria (o banco responde em sou_controladoria) e NÃO tem o acesso "Gestão de horas" marcado */
  ctl: { id: 'u-ctl', email: 'ctl@lab.exemplo', nome: 'Carla Teste', papel: 'colaborador', acessos: ['clientes', 'juridico'], cargo: true },
};
const COLABS = [{ id: 'c-caio', nome: 'Caio Teste', ativo: true, perfil_id: 'u-caio', nucleo: 'juridico' }, { id: 'c-eula', nome: 'Eula Teste', ativo: true, perfil_id: 'u-eula', nucleo: 'controladoria' },
  { id: 'c-luis', nome: 'Luis Teste', ativo: true, perfil_id: 'u-luis', nucleo: 'juridico' }, { id: 'c-ana', nome: 'Ana Teste', ativo: true, perfil_id: 'u-ana', nucleo: 'socios' }, { id: 'c-ctl', nome: 'Carla Teste', ativo: true, perfil_id: 'u-ctl', nucleo: 'controladoria' }];
const ap = (id, colab, nome, x) => ({ id, colaborador_id: colab, colaborador_nome: nome, data: HOJE, inicio: '09:00:00', fim: '10:30:00', horas: 1.5, cobravel: true, tipo_atividade: 'peticao', atividade_nome: 'Petição', cliente_id: 'c1', cliente_nome: 'Alfa Indústria Ltda', frente_nome: 'Jurídico', descricao: 'Minuta fictícia', status: 'pendente', valor_hora: 300, valor: 450, obs_gestor: null, tarefa_titulo: null, numero_cnj: null, ...x });
/* 19/12 (0161): a1 está na fila por ser de tarefa que o próprio Caio abriu e já concluiu; a5 aguarda a conclusão da tarefa (ainda em aberto) e não entra na fila */
const APONT = [ap('a1', 'c-caio', 'Caio Teste', { tarefa_id: 't1', tarefa_numero: 101, tarefa_titulo: 'Contestação complexa', tarefa_aberta_por: 'Caio Teste', tarefa_status: 'concluida', tarefa_concluida_em: HOJE + 'T12:00:00+00:00' }), ap('a2', 'c-caio', 'Caio Teste', { status: 'aprovado', inicio: '14:00:00', fim: '15:00:00', horas: 1, valor: 300 }), ap('a3', 'c-luis', 'Luis Teste'), ap('a4', 'c-eula', 'Eula Teste', { horas: 2, valor: 600 }),
  ap('a5', 'c-caio', 'Caio Teste', { status: 'aguardando', inicio: '16:00:00', fim: '16:30:00', horas: 0.5, valor: 150, tarefa_id: 't2', tarefa_numero: 102, tarefa_titulo: 'Análise de documentos', tarefa_aberta_por: 'Caio Teste', tarefa_status: 'em_andamento' })];
/* 23/12 (0162): tarefas concluídas sem nenhuma hora lançada, como ts_sem_horas_listar() devolve para quem gere as horas */
const SEMH = [
  { tarefa_id: 't9', numero: 109, titulo: 'Protocolar petição', nucleo: 'juridico', cliente_id: 'c1', cliente_nome: 'Alfa Indústria Ltda', responsavel_id: 'c-luis', responsavel_nome: 'Luis Teste', concluida_em: new Date().toISOString(), concluida_por: 'u-luis', concluida_por_nome: 'Luis Teste', aberta_por_nome: 'Ana Teste', motivo: 'Etapa dispensada: o cliente desistiu do recurso', pedido_em: null },
  { tarefa_id: 't8', numero: 108, titulo: 'Ligar para o cliente', nucleo: 'juridico', cliente_id: null, cliente_nome: null, responsavel_id: 'c-caio', responsavel_nome: 'Caio Teste', concluida_em: new Date(Date.now() - 864e5).toISOString(), concluida_por: 'u-caio', concluida_por_nome: 'Caio Teste', aberta_por_nome: 'Caio Teste', motivo: null, pedido_em: new Date().toISOString() }];
const CLIENTES = [{ id: 'c1', nome: 'Alfa Indústria Ltda', ativo: true, tipo: 'pj', horas_contratadas_mes: 10, honorario_mensal: 5000 }];
(async () => {
  const srv = await servir(); const b = await chromium.launch(); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) falhas++; };
  const abrir = async (quem, vp = { width: 1440, height: 900 }) => {
    const EU = PERFIS[quem]; const ctx = await b.newContext({ viewport: vp });
    const sessao = { access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: EU.id, email: EU.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
    await ctx.addInitScript(({ sessao, ref }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sessao)); localStorage.setItem('np-casca', 'v3'); localStorage.setItem('pp-tab', 'painel'); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { sessao, ref: REF });
    const req = [], lidas = [];
    await ctx.route(/supabase\.co/, async (rota) => {
      const r = rota.request(); const u = new URL(r.url()); const p = u.pathname; const m = r.method();
      if (m !== 'GET' && m !== 'OPTIONS' && m !== 'HEAD' && !p.startsWith('/auth/v1/token')) req.push(m + ' ' + p + ' ' + (r.postData() || ''));
      const json = (bd, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '0-0/' + (Array.isArray(bd) ? bd.length : 0) }, body: JSON.stringify(bd) });
      const unico = /vnd\.pgrst\.object/.test(r.headers()['accept'] || '');
      if (p.startsWith('/auth/v1/user')) return json(sessao.user);
      if (p.startsWith('/auth/v1/token')) return json({ ...sessao });
      if (p.startsWith('/realtime/')) return rota.abort();
      if (p.startsWith('/storage/')) return json({});
      if (p.startsWith('/rest/v1/rpc/ts_aprovar')) return json(1);
      if (p.startsWith('/rest/v1/rpc/sou_controladoria')) return json(EU.cargo === true);
      if (p.startsWith('/rest/v1/rpc/ts_sem_horas_listar')) return (EU.papel === 'admin' || EU.acessos.includes('horas_gestao') || EU.cargo) ? json(EU.semLista ? [] : SEMH) : json({ message: 'Só quem gere as horas vê as tarefas concluídas sem horas.', code: '42501' }, 403);
      if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
      if (p.startsWith('/rest/v1/perfis')) return json(unico ? EU : (u.searchParams.get('id') ? [EU] : Object.values(PERFIS)));
      if (p.startsWith('/rest/v1/v_colaboradores') || p.startsWith('/rest/v1/colaboradores')) return json(unico ? COLABS.find(c => c.perfil_id === EU.id) : COLABS);
      if (p.startsWith('/rest/v1/clientes') || p.startsWith('/rest/v1/v_clientes')) return json(unico ? CLIENTES[0] : CLIENTES);
      if (p.startsWith('/rest/v1/ts_atividades')) return json([{ codigo: 'peticao', nome: 'Petição', ativa: true, cobravel_padrao: true, ordem: 1 }, { codigo: 'outro', nome: 'Outro', ativa: true, cobravel_padrao: false, ordem: 2 }]);
      if (p.startsWith('/rest/v1/ts_tabelas_hora')) return json([{ id: 't1', nome: 'Tabela padrão', valor_hora: 300, padrao: true, ativa: true }]);
      if (p.startsWith('/rest/v1/v_apontamentos')) { lidas.push(u.search); const sp = u.searchParams; let l = APONT.slice();
        const c = sp.get('colaborador_id'); if (c && c.startsWith('eq.')) l = l.filter(a => a.colaborador_id === c.slice(3));
        const st = sp.get('status'); if (st === 'neq.aprovado') l = l.filter(a => a.status !== 'aprovado'); else if (st && st.startsWith('in.(')) { const vs = st.slice(4, -1).split(','); l = l.filter(a => vs.includes(a.status)); } else if (st && st.startsWith('eq.')) l = l.filter(a => a.status === st.slice(3));
        /* o banco só devolve as próprias horas a quem não gere (política apont_sel) */
        if (EU.papel !== 'admin' && !EU.acessos.includes('horas_gestao') && !EU.cargo) l = l.filter(a => a.colaborador_id === COLABS.find(x => x.perfil_id === EU.id).id);
        return json(l); }
      if (p.startsWith('/rest/v1/')) return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
      return json({});
    });
    const pg = await ctx.newPage(); const erros = []; pg.on('pageerror', e => erros.push('pageerror: ' + e.message));
    await pg.goto(BASE + '/index.html#painel', { waitUntil: 'load' });
    await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden, null, { timeout: 15000 });
    await pg.waitForTimeout(900);
    return { ctx, pg, erros, req, lidas };
  };
  const menu = (pg) => pg.evaluate(() => { const vis = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; const m = {}; for (const t of ['horas', 'config-gestao', 'equipe', 'visao', 'requisicoes']) { const e = [...document.querySelectorAll('[data-tab="' + t + '"]')]; m[t] = e.some(vis); } return m; });
  const ir = async (pg, tab) => { await pg.evaluate((t) => { if (typeof irPara === 'function') irPara(t); else { S.tab = t; render(); } }, tab); await pg.waitForTimeout(1100); };
  const abasHoras = (pg) => pg.evaluate(() => [...document.querySelectorAll('#view-horas [aria-label="Seções de horas"] button')].map(x => x.textContent.trim()));
  const abaHoras = async (pg, rot) => { await pg.click(`#view-horas [aria-label="Seções de horas"] button:has-text("${rot}")`); await pg.waitForTimeout(900); };

  // ---------- colaborador comum ----------
  { const { ctx, pg, erros, lidas } = await abrir('caio');
    const m = await menu(pg);
    ok(m.horas && !m['config-gestao'] && !m.equipe && !m.visao, 'colaborador: o menu mostra Horas; Configurações, Pessoas e acessos e Visão geral não aparecem ' + JSON.stringify(m));
    await ir(pg, 'horas');
    const t = await pg.evaluate(() => ({ tab: S.tab, visivel: document.querySelector('#view-horas')?.hidden === false, txt: document.querySelector('#view-horas')?.innerText || '', sel: !!document.querySelector('#view-horas .np-ts-nav select') }));
    const abas = await abasHoras(pg);
    ok(t.tab === 'horas' && t.visivel, 'colaborador: a tela Horas abre');
    ok(abas.join('|') === 'Minhas horas', 'colaborador: só a aba "Minhas horas" (veio ' + abas.join('|') + ')');
    ok(!t.sel && /Caio Teste/.test(t.txt) && !/Luis Teste|Eula Teste/.test(t.txt), 'colaborador: vê só as próprias horas, sem escolher outra pessoa');
    ok(/pendente/.test(t.txt) && /aprovado/.test(t.txt) && (await pg.locator('#view-horas .np-ts-tbl button:has-text("Editar")').count()) === 3, 'colaborador: cada lançamento mostra a situação e pode ser editado');
    ok(/aguardando conclusão/.test(t.txt), 'colaborador: a hora em tarefa própria ainda aberta aparece como "aguardando conclusão"');
    /* 19/12 (sócia + controladoria): o lançamento manual saiu para a equipe; as horas entram pelo cronômetro */
    { const m = await pg.evaluate(() => ({ lancar: [...document.querySelectorAll('button')].filter(b => /Lançar horas/.test(b.textContent)).length, mais: [...document.querySelectorAll('#view-horas .np-ts-tbl tr.np-ts-dia button')].filter(b => b.textContent.trim() === '+').length, cron: [...document.querySelectorAll('#view-horas button')].some(b => /Iniciar cronômetro/.test(b.textContent)) }));
      ok(m.lancar === 0 && m.mais === 0 && m.cron, 'colaborador: sem "+ Lançar horas" e sem "+" por dia; fica o cronômetro ' + JSON.stringify(m)); }
    ok(/na semana/.test(t.txt), 'colaborador: abre na semana');
    const n0 = lidas.length; await pg.click('#view-horas [aria-label="Ver por dia, semana ou mês"] button:has-text("Mês")'); await pg.waitForTimeout(900);
    const mes = decodeURIComponent(lidas.slice(n0).pop() || ''); const d = new Date(HOJE + 'T12:00:00'); const ini = iso(new Date(d.getFullYear(), d.getMonth(), 1, 12)), fim = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
    const tm = await pg.evaluate(() => document.querySelector('#view-horas')?.innerText || '');
    ok(mes.includes('data=gte.' + ini) && mes.includes('data=lte.' + fim) && /no mês/.test(tm) && new RegExp(d.toLocaleDateString('pt-BR', { month: 'long' }), 'i').test(tm), 'por mês: busca do primeiro ao último dia do mês e mostra o nome do mês ' + JSON.stringify({ mes: mes.slice(0, 160) }));
    const n1 = lidas.length; await pg.click('#view-horas [aria-label="Ver por dia, semana ou mês"] button:has-text("Dia")'); await pg.waitForTimeout(900);
    const dia = decodeURIComponent(lidas.slice(n1).pop() || ''); const td = await pg.evaluate(() => document.querySelector('#view-horas')?.innerText || '');
    ok(dia.includes('data=gte.' + HOJE) && dia.includes('data=lte.' + HOJE) && /no dia/.test(td), 'por dia: busca só o dia e o resumo diz "no dia"');
    const n2 = lidas.length; await pg.click('#view-horas .np-ts-nav button[title="Período anterior"]'); await pg.waitForTimeout(900);
    const ont = decodeURIComponent(lidas.slice(n2).pop() || ''); const ontem = iso(new Date(new Date(HOJE + 'T12:00:00').getTime() - 864e5));
    ok(ont.includes('data=gte.' + ontem) && ont.includes('data=lte.' + ontem), 'por dia: a seta anda um dia');
    await pg.screenshot({ path: path.join(OUT, 'horas-colaborador.png') });
    await pg.evaluate(() => { location.hash = '#config-gestao'; }); await pg.waitForTimeout(800);
    const c = await pg.evaluate(() => ({ tab: S.tab, oculta: document.querySelector('#view-config-gestao')?.hidden !== false }));
    ok(c.tab !== 'config-gestao' && c.oculta, 'colaborador: Configurações continua fechada ' + JSON.stringify(c));
    await pg.evaluate(() => { location.hash = '#equipe'; }); await pg.waitForTimeout(800);
    const e = await pg.evaluate(() => ({ tab: S.tab, oculta: document.querySelector('#view-equipe')?.hidden !== false }));
    ok(e.tab !== 'equipe' && e.oculta, 'colaborador: Pessoas e acessos continua fechada');
    ok(!erros.length, 'colaborador: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- gestora de horas e de configurações ----------
  { const { ctx, pg, erros, req, lidas } = await abrir('eula');
    const m = await menu(pg);
    ok(m.horas && m['config-gestao'] && !m.equipe && !m.visao, 'gestora: o menu mostra Horas e Configurações; Pessoas e acessos e Visão geral não ' + JSON.stringify(m));
    await ir(pg, 'horas');
    const abas = await abasHoras(pg);
    ok(abas.join('|') === 'Minhas horas|Relatórios|Aprovação|Configurações', 'gestora: as quatro abas de Horas (veio ' + abas.join('|') + ')');
    { const m = await pg.evaluate(() => ({ lancar: [...document.querySelectorAll('button')].filter(b => /\+ Lançar horas/.test(b.textContent)).length, mais: [...document.querySelectorAll('#view-horas .np-ts-tbl tr.np-ts-dia button')].filter(b => b.textContent.trim() === '+').length }));
      ok(m.lancar >= 1 && m.mais >= 1, 'gestora: quem gere as horas mantém "+ Lançar horas" e o "+" por dia, para corrigir e lançar em nome de outra pessoa ' + JSON.stringify(m)); }
    ok(await pg.evaluate(() => { const s = document.querySelector('#view-horas .np-ts-nav select'); return !!s && [...s.options].some(o => /Caio Teste/.test(o.textContent)); }), 'gestora: escolhe de quem são as horas');
    await abaHoras(pg, 'Aprovação');
    const apr = await pg.evaluate(() => document.querySelector('#view-horas')?.innerText || '');
    ok(/Caio Teste/.test(apr) && /Luis Teste/.test(apr), 'gestora: a aprovação lista os lançamentos pendentes de todos');
    /* 19/12 (sócia + controladoria): fila só com o que está pendente, agrupada por tarefa; a gestão edita e aprova a tarefa e as horas de uma vez */
    { const f = await pg.evaluate(() => { const tb = document.querySelector('#view-horas .np-ts-apr'); const gs = [...tb.querySelectorAll('tr.np-ts-apr-g')].map(g => ({ t: g.querySelector('b')?.textContent.trim(), sub: g.querySelector('.np-ts-sub')?.textContent, bt: g.querySelector('button.np-btn, td.r button')?.textContent.trim() }));
        return { linhas: tb.querySelectorAll('tbody tr:not(.np-ts-apr-g)').length, gs, txt: tb.innerText, editar: [...tb.querySelectorAll('tbody tr:not(.np-ts-apr-g) button')].filter(b => b.textContent.trim() === 'Editar').length, leitura: null }; });
      ok(f.linhas === 3 && !/aguardando/.test(f.txt) && !/14:00/.test(f.txt), 'gestora: na fila só o pendente — o aprovado e o que aguarda a conclusão da tarefa ficam de fora ' + JSON.stringify({ linhas: f.linhas }));
      ok(lidas.some(q => /status=in\.%28pendente%2Ccorrecao%29|status=in\.\(pendente,correcao\)/.test(q)), 'gestora: a fila pede ao banco só pendentes e devolvidos');
      const g1 = f.gs.find(g => /Contestação complexa/.test(g.t || ''));
      ok(!!g1 && /^#101/.test(g1.t) && /aberta por Caio Teste/.test(g1.sub || '') && /concluída em \d\d\/\d\d\/\d{4}/.test(g1.sub || '') && /1 lançamento\(s\) · 1h30/.test(g1.sub || '') && g1.bt === 'Aprovar tarefa e horas', 'gestora: grupo da tarefa com número, quem abriu, conclusão, total e "Aprovar tarefa e horas" ' + JSON.stringify(g1));
      ok(f.gs.filter(g => g.t === 'Sem tarefa' && g.bt === 'Aprovar').length === 2 && f.editar === 3, 'gestora: lançamentos sem tarefa em grupo próprio; cada linha tem "Editar" ' + JSON.stringify({ gs: f.gs.map(g => g.t), editar: f.editar }));
      const nA = req.length; await pg.click('#view-horas tr.np-ts-apr-g:has-text("Contestação complexa") button:has-text("Aprovar tarefa e horas")'); await pg.waitForTimeout(900);
      const wA = req.slice(nA);
      ok(wA.length === 1 && /rpc\/ts_aprovar/.test(wA[0]) && /"p_ids":\["a1"\]/.test(wA[0]) && /"p_status":"aprovado"/.test(wA[0]), 'gestora: "Aprovar tarefa e horas" aprova de uma vez os lançamentos pendentes daquela tarefa ' + JSON.stringify(wA).slice(0, 160));
      await pg.click('#view-horas .np-ts-apr tbody tr:not(.np-ts-apr-g) button:has-text("Editar")'); await pg.waitForSelector('#h-ini', { timeout: 8000 }); await pg.waitForTimeout(300);
      const ed = await pg.evaluate(() => ({ titulo: document.querySelector('#modalHost h2')?.textContent, colab: !!document.querySelector('#h-colab'), tarefa: [...(document.querySelector('#h-tar')?.options || [])].find(o => o.selected)?.textContent }));
      ok(ed.titulo === 'Editar lançamento' && ed.tarefa === 'Contestação complexa', 'gestora: "Editar" abre o lançamento para corrigir aqui mesmo, com a tarefa mantida ' + JSON.stringify(ed));
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); if (await pg.locator('#h-ini').count()) { await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren()); } }
    await pg.evaluate(() => { const c = document.querySelector('#view-horas .np-ts-tbl tbody input[type=checkbox]'); if (c) c.click(); }); await pg.waitForTimeout(300);
    const n0 = req.length; await pg.click('#view-horas button:has-text("Aprovar marcados")'); await pg.waitForTimeout(900);
    const w = req.slice(n0);
    ok(w.length === 1 && /rpc\/ts_aprovar/.test(w[0]) && /"p_status":"aprovado"/.test(w[0]), 'gestora: aprova o lançamento marcado ' + JSON.stringify(w).slice(0, 160));
    await abaHoras(pg, 'Relatórios'); await pg.waitForTimeout(600);
    const rel = await pg.evaluate(() => document.querySelector('#view-horas')?.textContent || '');
    /* 09/12 (sócia, 13h20): quem gere as horas vê os valores, como as sócias */
    ok(/Por colaborador/.test(rel) && /Contratadas\/mês/.test(rel) && /Valor \(tabela\/hora\)/.test(rel) && /Honorário mensal/.test(rel), 'gestora: relatórios com valor por hora e honorário, como as sócias');
    /* 17/12 (sócia + controladoria): exportar em Excel, de toda a equipe, no alto da tela, com a duração em h:mm:ss */
    { const x = await pg.evaluate(async () => { const v = document.querySelector('#view-horas'); const bt = [...v.querySelectorAll('button')].find(b => b.textContent.trim() === 'Exportar Excel'); if (!bt) return { semBotao: true };
        const kpi = v.querySelector('.np-gestao-kpi-band'); const pos = { botao: bt.getBoundingClientRect().top, kpi: kpi ? kpi.getBoundingClientRect().top : null, visivel: bt.getBoundingClientRect().top < innerHeight, csv: [...v.querySelectorAll('button')].some(b => /CSV/.test(b.textContent)) };
        let blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { blob = b; return orig.call(URL, b); }; let nome = null; const cl = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) nome = this.download; return cl.call(this); };
        bt.click(); await new Promise(r => setTimeout(r, 500)); URL.createObjectURL = orig; HTMLAnchorElement.prototype.click = cl; if (!blob) return { ...pos, semArquivo: true };
        const bytes = new Uint8Array(await blob.arrayBuffer()), txt = new TextDecoder().decode(bytes); const i = txt.indexOf('xl/worksheets/sheet1.xml<?xml'), a1 = txt.slice(i, txt.indexOf('</worksheet>', i));
        const linha = (n) => (a1.match(new RegExp('<row r="' + n + '"[^>]*>(.*?)</row>')) || [])[1] || '';
        return { ...pos, nome, pk: bytes[0] === 0x50 && bytes[1] === 0x4b, abas: [...txt.matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1]), cab: [...linha(1).matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map(m => m[1]), linhas: (a1.match(/<row /g) || []).length, l2: linha(2), nomes: [...new Set([...a1.matchAll(/<c r="D(?!1")\d+"[^>]*><is><t xml:space="preserve">([^<]*)<\/t>/g)].map(m => m[1]))], congelado: /<pane ySplit="1"/.test(a1), filtro: (a1.match(/<autoFilter ref="([^"]+)"/) || [])[1], toast: document.querySelector('#toast')?.textContent }; });
      ok(!x.semBotao && x.visivel && x.kpi != null && x.botao < x.kpi && !x.csv, 'gestora: "Exportar Excel" fica no alto do relatório, acima dos totais, sem depender de filtrar uma pessoa ' + JSON.stringify({ botao: Math.round(x.botao || 0), kpi: Math.round(x.kpi || 0), csv: x.csv }));
      ok(x.pk && (x.abas || []).join() === 'Horas' && /^horas-toda-a-equipe-\d{4}-\d\d-\d\d-a-\d{4}-\d\d-\d\d\.xlsx$/.test(x.nome || '') && x.linhas === 6 && (x.nomes || []).length === 3, 'gestora: a planilha traz os lançamentos de toda a equipe de uma vez (5 linhas, 3 pessoas) em ' + x.nome);
      ok((x.cab || []).join('|') === 'Data|Início|Fim|Colaborador|Cliente|Frente|Processo|Pasta|Tarefa|Atividade|Descrição|Horas|Cobrável|Valor/hora|Valor|Status', 'gestora: colunas na mesma ordem do CSV anterior (Cliente em E, Atividade em J, Horas em L), com valores para quem gere ' + JSON.stringify(x.cab));
      ok(/<c r="A2" s="2"><v>\d+<\/v><\/c>/.test(x.l2 || '') && /<c r="B2" s="3"><v>0\.375<\/v><\/c>/.test(x.l2 || '') && /<c r="L2" s="4"><v>0\.0625<\/v><\/c>/.test(x.l2 || '') && /<c r="O2" s="5"><v>450<\/v><\/c>/.test(x.l2 || ''), 'gestora: data, hora e duração saem como valores do Excel — 09:00 → 10:30 vira 1:30:00 (0,0625 dia), que soma; valor em dinheiro como número');
      ok(x.congelado && x.filtro === 'A1:P6' && /5 lançamento\(s\) de toda a equipe/.test(x.toast || ''), 'gestora: cabeçalho fixo, filtro nas colunas e aviso de quantas linhas saíram'); }
    await abaHoras(pg, 'Configurações');
    const cfg = await pg.evaluate(() => document.querySelector('#view-horas')?.innerText || '');
    ok(/Atividades/.test(cfg) && /Tabelas de valor por hora/.test(cfg), 'gestora: mantém as atividades e as tabelas de valor por hora');
    await pg.screenshot({ path: path.join(OUT, 'horas-gestora.png') });
    await ir(pg, 'config-gestao');
    const c = await pg.evaluate(() => ({ tab: S.tab, visivel: document.querySelector('#view-config-gestao')?.hidden === false, secoes: [...document.querySelectorAll('#view-config-gestao [aria-label="Seções de configurações"] button')].map(x => x.textContent.trim()), novo: [...document.querySelectorAll('#view-config-gestao button')].some(x => /\+ Motivo/.test(x.textContent)) }));
    ok(c.tab === 'config-gestao' && c.visivel && c.novo, 'gestora: Configurações abre com o botão de cadastrar');
    ok(c.secoes.join('|') === 'Motivos de reagendamento|Medidas de proteção|Tipos de prazo (cadeias)|Tipos de tarefa', 'gestora: quatro seções; Base de acordos, Regras de projeção e Calibração seguem só das sócias (veio ' + c.secoes.join('|') + ')');
    await pg.evaluate(() => { location.hash = '#regras'; }); await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => S.tab !== 'regras'), 'gestora: Regras de projeção continua fechada');
    await pg.evaluate(() => { location.hash = '#equipe'; }); await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => S.tab !== 'equipe'), 'gestora: Pessoas e acessos continua fechada');
    ok(!erros.length, 'gestora: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- só Configurações ----------
  { const { ctx, pg, erros } = await abrir('luis');
    const m = await menu(pg);
    ok(m.horas && m['config-gestao'] && !m.equipe, 'config_gestao: o menu mostra Horas e Configurações ' + JSON.stringify(m));
    await ir(pg, 'horas');
    const abas = await abasHoras(pg);
    ok(abas.join('|') === 'Minhas horas', 'config_gestao: em Horas, só as próprias (veio ' + abas.join('|') + ')');
    ok(!/R\$|Valor \(tabela|Honorário/.test(await pg.evaluate(() => document.querySelector('#view-horas')?.textContent || '')), 'quem não gere as horas não vê valores em dinheiro');
    await ir(pg, 'config-gestao');
    await pg.click('#view-config-gestao [aria-label="Seções de configurações"] button:has-text("Tipos de tarefa")').catch(() => {}); await pg.waitForTimeout(500);
    const c = await pg.evaluate(() => ({ tab: S.tab, novo: [...document.querySelectorAll('#view-config-gestao button')].some(x => /\+ Tipo de tarefa/.test(x.textContent)) }));
    ok(c.tab === 'config-gestao' && c.novo, 'config_gestao: cadastra tipos de tarefa em Configurações');
    ok(!erros.length, 'config_gestao: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- sócia: nada muda ----------
  // ---------- cargo Controladoria, sem o acesso "Gestão de horas" marcado (23/12, banco 0162) ----------
  { const { ctx, pg, erros, req } = await abrir('ctl');
    const pp = await pg.evaluate(() => ({ ctl: PP.controladoria, horas: PP.podeHorasGestao, acesso: (PP.perfil.acessos || []).includes('horas_gestao') }));
    ok(!req.some(x => /rpc\/sou_controladoria/.test(x)) && pp.ctl === true && pp.horas === true && pp.acesso === false, 'cargo: quem o banco diz que ocupa a Controladoria gere as horas sem o acesso marcado (a consulta é só leitura) ' + JSON.stringify(pp));
    await ir(pg, 'horas');
    const abas = await abasHoras(pg);
    ok(abas.includes('Relatórios') && abas.includes('Aprovação'), 'cargo: Horas mostra Relatórios e Aprovação (veio ' + abas.join('|') + ')');
    ok(await pg.evaluate(() => { const s = document.querySelector('#view-horas .np-ts-nav select'); return !!s && [...s.options].some(o => /Caio Teste/.test(o.textContent)); }), 'cargo: escolhe de quem são as horas');
    await abaHoras(pg, 'Aprovação');
    const apr = await pg.evaluate(() => document.querySelector('#view-horas')?.innerText || '');
    ok(/Caio Teste/.test(apr) && /Luis Teste/.test(apr) && /Aprovar tarefa e horas|Aprovar/.test(apr), 'cargo: a fila de aprovação lista os lançamentos pendentes de todos, com os botões de aprovar');
    /* 23/12 (sócia): tarefas concluídas sem horas aparecem abaixo da fila, para pedir as horas ou dar ciência */
    const sh = await pg.evaluate(() => { const b = document.querySelector('#view-horas [data-np-sem-horas]'); if (!b) return null; const linhas = [...b.querySelectorAll('tbody tr')]; return { n: b.dataset.npSemHoras, titulo: b.querySelector('h3')?.textContent, linhas: linhas.map(tr => ({ t: tr.innerText.replace(/\s+/g, ' ').trim(), b: [...tr.querySelectorAll('.np-btn, button.np-link')].map(x => x.textContent.trim()) })), resumo: document.querySelector('#view-horas .np-resumo')?.innerText.replace(/\s+/g, ' ') || '' }; });
    ok(sh && sh.n === '2' && /Concluídas sem horas \(2\)/.test(sh.titulo) && sh.linhas.length === 2 && /#109 Protocolar petição/.test(sh.linhas[0].t) && /Motivo: Etapa dispensada: o cliente desistiu do recurso/.test(sh.linhas[0].t) && /Sem motivo informado\./.test(sh.linhas[1].t) && /concluída por Luis Teste · aberta por Ana Teste/.test(sh.linhas[0].t) && sh.linhas[0].b.includes('Pedir as horas') && sh.linhas[0].b.includes('Ciente') && /horas pedidas em/.test(sh.linhas[1].t) && sh.linhas[1].b.includes('Pedir de novo') && /2 concluídas sem horas/.test(sh.resumo),
      'cargo: abaixo da fila, as tarefas concluídas sem horas, com o motivo de quem concluiu (ou "Sem motivo informado"), quem concluiu, quem abriu, Pedir as horas e Ciente; a que já teve pedido mostra a data e "Pedir de novo" ' + JSON.stringify(sh).slice(0, 700));
    await pg.evaluate(() => document.querySelector('#view-horas [data-np-sem-horas]')?.scrollIntoView({ block: 'center' })); await pg.screenshot({ path: path.join(OUT, 'horas-concluidas-sem-horas.png') });
    { const n0 = req.length; await pg.click('#view-horas [data-np-sem-horas] tbody tr:first-child .np-btn:has-text("Pedir as horas")'); await pg.waitForTimeout(700);
      const w = req.slice(n0).filter(x => /rpc\/ts_sem_horas_marcar/.test(x));
      ok(w.length === 1 && /"p_tarefa":"t9"/.test(w[0]) && /"p_acao":"pedir"/.test(w[0]), 'cargo: Pedir as horas chama o banco com a tarefa e a ação "pedir" ' + JSON.stringify(w));
      const n1 = req.length; await pg.click('#view-horas [data-np-sem-horas] tbody tr:nth-child(2) .np-btn:has-text("Ciente")'); await pg.waitForTimeout(700);
      const w2 = req.slice(n1).filter(x => /rpc\/ts_sem_horas_marcar/.test(x));
      ok(w2.length === 1 && /"p_tarefa":"t8"/.test(w2[0]) && /"p_acao":"ciente"/.test(w2[0]), 'cargo: Ciente chama o banco com a ação "ciente" ' + JSON.stringify(w2)); }
    ok(!erros.length, 'cargo: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }
  { const { ctx, pg, req } = await abrir('caio');
    const pp = await pg.evaluate(() => ({ ctl: PP.controladoria, horas: PP.podeHorasGestao, trata: PP.podeTratarPub }));
    ok(pp.ctl === false && pp.horas === false && pp.trata === false, 'sem o cargo e sem o acesso: não gere horas nem trata publicações ' + JSON.stringify(pp));
    await ctx.close(); }
  { const { ctx, pg, req } = await abrir('ana');
    const pp = await pg.evaluate(() => ({ ctl: PP.controladoria, horas: PP.podeHorasGestao, trata: PP.podeTratarPub }));
    ok(pp.ctl === false && pp.horas === true && pp.trata === true, 'administradora: gere horas e trata publicações sem depender do cargo ' + JSON.stringify(pp));
    await ctx.close(); }
  { const { ctx, pg, erros } = await abrir('ana');
    const m = await menu(pg);
    ok(m.horas && m['config-gestao'] && m.equipe, 'sócia: menu completo ' + JSON.stringify(m));
    await ir(pg, 'horas'); await abaHoras(pg, 'Relatórios'); await pg.waitForTimeout(600);
    const rel = await pg.evaluate(() => document.querySelector('#view-horas')?.textContent || '');
    ok(/Valor \(tabela\/hora\)/.test(rel) && /Honorário mensal/.test(rel), 'sócia: relatórios continuam com valor por hora e honorário ' + rel.slice(0, 300));
    await abaHoras(pg, 'Configurações');
    ok(/Tabelas de valor por hora/.test(await pg.evaluate(() => document.querySelector('#view-horas')?.innerText || '')), 'sócia: configurações de Horas completas');
    await ir(pg, 'config-gestao');
    const s = await pg.evaluate(() => [...document.querySelectorAll('#view-config-gestao [aria-label="Seções de configurações"] button')].map(x => x.textContent.trim()));
    ok(s.length === 7 && s.includes('Regras de projeção'), 'sócia: Configurações com as sete seções');
    ok(!erros.length, 'sócia: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- celular ----------
  { const { ctx, pg, erros } = await abrir('caio', { width: 390, height: 844 });
    await ir(pg, 'horas');
    const lat = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await pg.screenshot({ path: path.join(OUT, 'horas-colaborador-390.png'), fullPage: true });
    ok(lat <= 0 && !erros.length, 'celular (390 px): Horas sem rolagem lateral e sem erro ' + JSON.stringify({ lat, erros: erros.slice(0, 2) }));
    await ctx.close(); }

  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
