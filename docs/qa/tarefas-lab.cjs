/* Laboratório da tela Tarefas e prazos em V3.1 (Fase 2). Playwright + Chromium locais; o repositório é servido por um
   servidor HTTP efêmero (127.0.0.1) e TODA chamada a *.supabase.co é interceptada e respondida com fixtures fictícias —
   nenhuma requisição sai da máquina, nada é escrito. Perfis: admin (vê tudo) e colaborador do Jurídico com escopo restrito.
   Uso: NODE_PATH=<módulos> node docs/qa/tarefas-lab.cjs [pasta de saída]  (padrão /tmp/tarefas-lab)
   Verifica: paridade de dados V2 × V3.1 por filtro e perfil, paridade de ações (espiões), permissões/readOnly, prazos exatos +
   relativos, filtros completos, teclado/ARIA, contraste e toque, persistência, quadro (mover por teclado), capturas. */
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/tarefas-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { const f = path.join(RAIZ, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = `http://127.0.0.1:${srv.address().port}`; res(srv); }); });

/* ---------- fixtures fictícias ---------- */
const hoje = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dia = (n) => { const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n); return iso(d); };
const faixa = (n) => n == null ? 'sem_prazo' : n < 0 ? 'atrasada' : n === 0 ? 'hoje' : n <= 7 ? 'd7' : n <= 15 ? 'd15' : n <= 30 ? 'd30' : 'depois';
const COLAB = [{ id: 'col-ana', perfil_id: 'u-admin', nome: 'Ana Teste', apelido: 'Ana', nucleo: 'socios', ativo: true }, { id: 'col-caio', perfil_id: 'u-jur', nome: 'Caio Teste', apelido: 'Caio', nucleo: 'juridico', ativo: true }, { id: 'col-maria', perfil_id: 'u-maria', nome: 'Maria Eduarda Teste', apelido: 'Duda', nucleo: 'acordos', ativo: true }];
const CLIENTES = [{ id: 'c1', nome: 'Empresa Alfa Ltda', nome_fantasia: 'Alfa', cnpj: '00.000.000/0001-01', cidade: 'Franca/SP', status: 'ativo', created_at: '2026-01-10' }, { id: 'c2', nome: 'Beta Comércio ME', nome_fantasia: 'Beta', cnpj: '00.000.000/0001-02', cidade: 'Batatais/SP', status: 'ativo', created_at: '2026-02-10' }, { id: 'c3', nome: 'Gama Indústria SA', nome_fantasia: 'Gama', cnpj: '00.000.000/0001-03', cidade: 'Ribeirão Preto/SP', status: 'onboarding', created_at: '2026-10-10' }];
let seq = 0; const uuid = () => { const h = (seq++).toString(16).padStart(12, '0'); return `00000000-0000-4000-8000-${h}`; };
const tarefa = (o) => { const n = o.dias; const id = uuid(); return { id, titulo: o.t, descricao: o.d || null, cliente_id: o.c || null, cliente_nome: o.c ? CLIENTES.find(x => x.id === o.c).nome : null, responsavel_id: o.r, responsavel_nome: COLAB.find(x => x.id === o.r)?.nome || null, nucleo: o.n || 'juridico', prazo: n == null ? null : dia(n), hora: o.h || null, prazo_fatal: !!o.f, status: o.s || 'aberta', prioridade: o.p || 2, faixa: o.s === 'concluida' || o.s === 'cancelada' ? 'fechada' : faixa(n), dias_para_prazo: n == null ? null : n, horas_apontadas: o.ha || 0, created_at: '2026-11-01T14:10:00Z', criado_por_nome: 'Maria Eulália Teste', created_by: 'u-eulalia', /* 14/12: quem abriu não é nenhum dos perfis de teste; o cenário "aberta para outra pessoa" troca isso em memória */ concluida_em: o.s === 'concluida' ? new Date(Date.now() - 86400000).toISOString() : null, concluida_por_nome: o.s === 'concluida' ? 'Caio Teste' : null, cadeia_id: o.cad || null, etapa_codigo: o.et || null, numero_cnj: o.cnj || null, processo_id: o.cnj ? 'p1' : null, contrato_id: null }; };
const CAD = 'cadeia-0001';
const TAREFAS = [
  tarefa({ t: 'Protocolar embargos à execução — Banco Sigma', c: 'c1', r: 'col-caio', dias: -3, f: true, h: '23:59:00', p: 1, cnj: '0000001-11.2026.8.26.0196', cad: CAD, et: 'protocolar', d: 'Embargos prontos; aguardando guia de custas.' }),
  tarefa({ t: 'Conferir protocolo dos embargos', c: 'c1', r: 'col-caio', dias: -1, cad: CAD, et: 'conferir', cnj: '0000001-11.2026.8.26.0196' }),
  tarefa({ t: 'Analisar cabimento de agravo — decisão de 03/11', c: 'c2', r: 'col-caio', dias: 0, f: true, p: 1 }),
  tarefa({ t: 'Enviar proposta ao Banco Ômega', c: 'c2', r: 'col-maria', n: 'acordos', dias: 0, h: '14:00:00', ha: 1.5 }),
  tarefa({ t: 'Reunião de acompanhamento mensal', c: 'c3', r: 'col-ana', n: 'acompanhamento_pj', dias: 2, h: '10:00:00' }),
  tarefa({ t: 'Recolher custas do agravo', c: 'c2', r: 'col-caio', dias: 4, cad: 'cadeia-0002', et: 'custas' }),
  tarefa({ t: 'Levantar contratos de capital de giro', c: 'c1', r: 'col-caio', dias: 6, s: 'em_andamento', ha: 3.25 }),
  tarefa({ t: 'Montar planilha de passivos — Gama', c: 'c3', r: 'col-maria', n: 'acordos', dias: 9 }),
  tarefa({ t: 'Pedir certidões atualizadas', c: 'c1', r: 'col-ana', n: 'administrativo', dias: 12 }),
  tarefa({ t: 'Preparar relatório mensal ao cliente', c: 'c2', r: 'col-ana', n: 'acompanhamento_pj', dias: 20 }),
  tarefa({ t: 'Revisar modelo de contestação', r: 'col-caio', dias: 40 }),
  tarefa({ t: 'Organizar pasta de modelos', r: 'col-ana', n: 'administrativo', dias: null, d: 'Depende da tarefa #2. (ADVBox #241797171)' }),
  tarefa({ t: 'Enviar boleto de novembro', c: 'c1', r: 'col-ana', n: 'administrativo', dias: -2, s: 'concluida' }),
  tarefa({ t: 'Agendar reunião com o Banco Delta', c: 'c2', r: 'col-maria', n: 'acordos', dias: 5, s: 'cancelada' }),
  Object.assign(tarefa({ t: 'Parecer antigo já entregue', c: 'c1', r: 'col-ana', dias: -90, s: 'concluida' }), { concluida_em: new Date(Date.now() - 90 * 86400000).toISOString() }),
];
TAREFAS.forEach((t, i) => { t.numero = i + 1; }); // 0141: número próprio e sequencial
TAREFAS[0].fatal_em = dia(-1); // 0143: prazo ideal (há 3 dias) e prazo fatal (ontem) na mesma tarefa; as demais fatais seguem o caminho antigo (fatal = prazo)
// 0142: natureza (a tarja entre o prazo e o título). Uma de cada, e algumas sem natureza.
{ const nat = { 'Protocolar embargos à execução — Banco Sigma': 'PROC', 'Analisar cabimento de agravo — decisão de 03/11': 'ADM1', 'Recolher custas do agravo': 'ADM1', 'Pedir certidões atualizadas': 'ADM2', 'Revisar modelo de contestação': 'REVI', 'Levantar contratos de capital de giro': 'INIC' }; TAREFAS.forEach(t => { t.natureza = nat[t.titulo] || null; }); }
const TIPOS = [{ id: 't1', nome: 'Contestação complexa', fase: 'Judicial', nucleo: 'juridico', ordem: 10, ativo: true, natureza: 'PROC' }, { id: 't2', nome: 'Expedir certidões', fase: 'Administrativo', nucleo: null, ordem: 20, ativo: true, natureza: 'ADM1' }, { id: 't3', nome: 'Organizar documentos', fase: 'Geral', nucleo: null, ordem: 30, ativo: true, natureza: 'ADM2' }];
/* ticket (só com tickets=true): a tarefa 'Montar planilha de passivos' aguarda o Financeiro */
const TICKET = { id: '00000000-0000-4000-8000-000000000007', aguardando_area: 'financeiro', aguardando_por_nome: 'Ana Teste', aguardando_motivo: 'Preciso do extrato consolidado', aguardando_desde: new Date(Date.now() - 86400000).toISOString(), sla_dias: 3, sla_situacao: 'no_prazo' };
const PERFIS = { admin: { id: 'u-admin', nome: 'Ana Teste', papel: 'admin', acessos: [] }, juridico: { id: 'u-jur', nome: 'Caio Teste', papel: 'colaborador', acessos: ['juridico'] }, marketing: { id: 'u-mkt', nome: 'Yara Teste', papel: 'colaborador', acessos: ['marketing'] },
  /* 18/12: controladoria (tarefas da equipe + gestão de horas) e líder (só tarefas da equipe), para a planilha do dia da equipe */
  controladoria: { id: 'u-ctrl', nome: 'Eva Teste', papel: 'colaborador', acessos: ['juridico', 'tarefas_equipe', 'horas_gestao'] }, lider: { id: 'u-lider', nome: 'Leo Teste', papel: 'colaborador', acessos: ['juridico', 'tarefas_equipe'] } };
const EVENTOS = (tid) => { const t = TAREFAS.find(x => x.id === tid); const ev = [{ id: 'ev1-' + tid, tarefa_id: tid, tipo: 'criada', autor_nome: 'Maria Eulália Teste', para: 'Caio Teste', criado_em: '2026-11-01T14:10:00Z' }]; if (!t?.cadeia_id) ev.push({ id: 'ev2-' + tid, tarefa_id: tid, tipo: 'comentario', autor: 'u-jur', autor_nome: 'Caio Teste', nota: 'Minuta pronta; falta a guia.', criado_em: '2026-11-05T09:30:00Z' });
  /* 15/12: linhas do sistema que ficam recolhidas em "Ver registro da tarefa": mudança de prazo com o motivo e nota automática de carga em lote */
  if (!t?.cadeia_id) ev.push({ id: 'ev3-' + tid, tarefa_id: tid, tipo: 'prazo_alterado', autor_nome: 'Sistema', de: '10/12/2026', para: '14/12/2026', nota: 'Data ajustada para a data do compromisso no ADVBox.', criado_em: '2026-11-06T10:00:00Z' }, { id: 'ev4-' + tid, tarefa_id: tid, tipo: 'comentario', autor: 'u-eulalia', autor_nome: 'Maria Eulália Teste', nota: 'Retirada em lote em 06/12/2026 a pedido da sócia.', criado_em: '2026-11-07T10:00:00Z' });
  return ev; };
const histCli = []; /* consultas do histórico do cliente feitas pela tela */
const equipeDia = []; /* 17/12: leituras feitas pela planilha do dia da equipe */
const DOSSIE_CLI = (cid) => { const ts = TAREFAS.filter(t => t.cliente_id === cid); const a = ts[0], b = ts[1] || ts[0]; if (!a) return [];
  return [
    { origem: 'registro', ref_id: 'e-c1', quando: new Date(Date.now() - 3 * 864e5).toISOString(), tipo: 'decisao', texto: 'Cliente decidiu manter a conta no banco e renegociar o capital de giro.', autor: 'Maria Eduarda Teste', tarefa_id: null, anexos: 0, numero_cnj: null },
    { origem: 'tarefa', ref_id: 'ev-c2', quando: new Date(Date.now() - 2 * 864e5).toISOString(), tipo: 'tarefa_comentario', texto: '“' + b.titulo + '”\n' + 'Análise completa do contrato, com os motivos e os próximos passos. '.repeat(9).trim(), autor: 'Caio Teste', tarefa_id: b.id, anexos: 1, numero_cnj: '1000001-11.2026.8.26.0196' },
    { origem: 'negociacao', ref_id: 'n-c3', quando: new Date(Date.now() - 864e5).toISOString(), tipo: 'negociacao_proposta', texto: 'Banco Fictício · etapa: proposta · aguardar resposta', autor: 'Nara Teste', tarefa_id: null, anexos: 0, numero_cnj: null }]; };
const sessao = (perfil) => ({ access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: perfil.id, email: perfil.id + '@lab.exemplo', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } });

async function contexto(b, { perfil = 'admin', casca = 'v3', w = 1440, h = 900, tema = 'light', reduz = false, touch = false, extraLS = {}, tickets = false, minhas = false, dsf = 1 } = {}) {
  const P = PERFIS[perfil]; const s = sessao(P); const escritas = []; const erros = []; const sim = { falharPatch: false };
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: tema, deviceScaleFactor: dsf, ...(dsf !== 1 ? { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' } : {}), hasTouch: touch || w < 900, isMobile: touch, reducedMotion: reduz ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(({ s, ref, casca, tema, extraLS }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s)); localStorage.setItem('np-casca', casca === 'v3' ? 'v3' : 'v2'); localStorage.setItem('pp-tema', tema); localStorage.setItem('pp-tab', 'tarefas'); for (const [k, v] of Object.entries(extraLS)) localStorage.setItem(k, v); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { s, ref: REF, casca, tema, extraLS });
  // tickets ativos: serve o mesmo tarefas.js com a constante ligada (só em memória do laboratório) + um ticket na fixture
  if (tickets) await ctx.route(/\/passivos\/tarefas\.js/, (rota) => rota.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(RAIZ, 'passivos/tarefas.js'), 'utf8').replace('const TICKETS_ATIVOS=false;', 'const TICKETS_ATIVOS=true;') }));
  await ctx.route(/supabase\.co/, async (rota) => {
    const req = rota.request(); const u = new URL(req.url()); const p = u.pathname; const m = req.method(); const unico = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
    if (sim.falharPatch && m === 'PATCH' && p.startsWith('/rest/v1/tarefas')) { escritas.push(m + ' ' + p + u.search + ' (falha simulada)'); return rota.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: 'falha simulada do banco', code: 'LAB500' }) }); }
    const json = (b, status = 200, extra = {}) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0', ...extra }, body: JSON.stringify(b) });
    if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS' && !p.startsWith('/auth/')) { escritas.push(m + ' ' + p + u.search + ' ' + (req.postData() || '').slice(0, 120));
      // simula o efeito da escrita na fixture (só em memória do laboratório) para que a tela recarregada reflita a mudança
      if (m === 'PATCH' && p.startsWith('/rest/v1/tarefas')) { try { const corpo = JSON.parse(req.postData() || '{}'); const id = (u.searchParams.get('id') || '').replace('eq.', ''); const t = TAREFAS.find(x => x.id === id); if (t && corpo.status) { t.status = corpo.status; t.faixa = corpo.status === 'concluida' || corpo.status === 'cancelada' ? 'fechada' : faixa(t.dias_para_prazo); t.concluida_em = corpo.status === 'concluida' ? new Date().toISOString() : null; } } catch (_) {} }
      return json(m === 'POST' && /rpc/.test(p) ? null : (m === 'POST' ? [{ id: 'novo-' + Date.now() }] : []), m === 'POST' ? 201 : 200); }
    if (p.startsWith('/auth/v1/user')) return json(s.user); if (p.startsWith('/auth/v1/token')) return json(s); if (p.startsWith('/auth/v1/logout')) return json({}, 204);
    if (p.startsWith('/realtime/')) return rota.abort(); if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
    if (p.startsWith('/rest/v1/perfis')) return json(unico ? P : [P]);
    if (p.startsWith('/rest/v1/clientes')) return json(CLIENTES, 200, { 'content-range': `0-${CLIENTES.length - 1}/${CLIENTES.length}` });
    /* 15/12: histórico do cliente na tarefa sem processo — tarefas do cliente (sem as canceladas) e a linha do tempo dele (v_dossie) */
    if (p.startsWith('/rest/v1/v_dossie')) { const cid = (u.searchParams.get('cliente_id') || '').replace('eq.', ''); histCli.push('v_dossie:' + cid + ':' + (u.searchParams.get('origem') || '')); return json(u.searchParams.get('origem') ? DOSSIE_CLI(cid).filter(d => d.origem === 'registro') : DOSSIE_CLI(cid)); }
    if (p.startsWith('/rest/v1/v_tarefas') && u.searchParams.get('cliente_id')) { const cid = u.searchParams.get('cliente_id').replace('eq.', ''); histCli.push('v_tarefas:' + cid + ':' + (u.searchParams.get('status') || '')); return json(TAREFAS.filter(t => t.cliente_id === cid && t.status !== 'cancelada')); }
    if (p.startsWith('/rest/v1/v_tarefas')) { const q = u.searchParams; const cad = q.get('cadeia_id'); let lista = cad ? TAREFAS.filter(t => t.cadeia_id === cad.replace('eq.', '')) : TAREFAS.slice();
      const st = q.get('status'); if (st) { const vs = st.replace(/^in\.\(|\)$|^eq\./g, '').split(','); lista = lista.filter(t => vs.includes(t.status)); }
      const or = q.get('or'); if (or && /prazo\.lte\./.test(or)) { const d = (or.match(/prazo\.lte\.(\d{4}-\d\d-\d\d)/) || [])[1]; equipeDia.push('v_tarefas:' + d + ':' + (q.get('status') || '')); lista = lista.filter(t => (t.prazo && t.prazo <= d) || (t.fatal_em && t.fatal_em <= d));
        /* 18/12: uma tarefa atrasada do Administrativo, fora dos núcleos de quem tem "tarefas da equipe"; só existe nesta leitura */
        lista = [...lista, { ...TAREFAS[0], id: 'adm-atrasada', numero: 9001, titulo: 'Renovar o seguro do escritório', nucleo: 'administrativo', responsavel_id: 'col-ana', responsavel_nome: 'Ana Teste', created_by: 'u-outro', prazo: iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 2)), prazo_fatal: false, fatal_em: null, hora: null, cliente_nome: null, numero_cnj: null, status: 'aberta' }]; }
      else if (or) { const fech = (t) => t.status === 'concluida' || t.status === 'cancelada'; const antiga = (t) => !!t.concluida_em && Date.now() - new Date(t.concluida_em) > 30 * 86400000; lista = lista.filter(t => fech(t) && (/concluida_em\.lt/.test(or) ? antiga(t) : !antiga(t))); }
      const ids = q.get('id'); if (ids && /^in\./.test(ids)) { const vs = ids.replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); lista = lista.filter(t => vs.includes(t.id)); } else if (ids && /^eq\./.test(ids)) lista = lista.filter(t => t.id === ids.slice(3));
      const cli = q.get('cliente_id'); if (cli) lista = lista.filter(t => t.cliente_id === cli.replace('eq.', ''));
      const nm = q.get('numero'); if (nm) lista = lista.filter(t => String(t.numero) === nm.replace('eq.', ''));
      const rp = q.get('responsavel_id'); if (rp) lista = lista.filter(t => rp === 'is.null' ? !t.responsavel_id : t.responsavel_id === rp.replace('eq.', ''));
      return json(unico ? (lista[0] || null) : lista); }
    if (p.startsWith('/rest/v1/colaboradores')) { const pid = (u.searchParams.get('perfil_id') || '').replace('eq.', ''); const lista = pid ? COLAB.filter(x => x.perfil_id === pid) : COLAB; if (unico) return lista[0] ? json(lista[0]) : json({ message: 'nenhum', code: 'PGRST116' }, 406); return json(lista); }
    if (p.startsWith('/rest/v1/processos')) return json([{ id: 'p1', cliente_id: 'c1', numero_cnj: '0000001-11.2026.8.26.0196', parte_contraria: 'Banco Sigma' }]);
    if (p.startsWith('/rest/v1/v_tickets')) return json(tickets ? [TICKET] : []);
    if (p.startsWith('/rest/v1/motivos_reagendamento')) return json([{ id: 'm1', motivo: 'Pedido do cliente', exige_complemento: false, ativo: true, ordem: 1 }, { id: 'm2', motivo: 'Outro', exige_complemento: true, ativo: true, ordem: 9 }]);
    if (p.startsWith('/rest/v1/tarefa_eventos')) { const tid = (u.searchParams.get('tarefa_id') || '').replace('eq.', ''); const tipo = u.searchParams.get('tipo'); let ev = EVENTOS(tid); if (tipo) ev = ev.filter(e => e.tipo === tipo.replace('eq.', '')); const autor = u.searchParams.get('autor'); if (autor) ev = ev.filter(e => e.autor === autor.replace('eq.', '')); /* 15/12: só o andamento de quem está logado libera o Concluir */ return json(ev); }
    if (p.startsWith('/rest/v1/anexos')) return json([]);
    /* 17/12: planilha do dia da equipe — três compromissos no dia: um do sistema (entra), um vindo do Google e um que só espelha tarefa (ficam de fora) */
    if (p.startsWith('/rest/v1/v_agenda')) { equipeDia.push('v_agenda:' + (u.searchParams.get('cancelado') || '')); const h = (hh) => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), hh, 0, 0).toISOString();
      return json([{ titulo: 'Audiência de conciliação — Banco Sigma', inicio: h(14), fim: h(15), dia_inteiro: false, colaborador_nome: 'Caio Teste', cliente_nome: 'Empresa Alfa Ltda', numero_cnj: '0000001-11.2026.8.26.0196', tipo: 'audiencia', local: 'Fórum de Franca', origem: 'painel', tarefa_id: null },
        { titulo: 'Compromisso pessoal fictício', inicio: h(9), fim: h(10), dia_inteiro: false, colaborador_nome: 'Ana Teste', cliente_nome: null, numero_cnj: null, tipo: 'compromisso', local: null, origem: 'google', tarefa_id: null },
        { titulo: 'Enviar proposta ao Banco Ômega', inicio: h(14), fim: h(15), dia_inteiro: false, colaborador_nome: 'Maria Eduarda Teste', cliente_nome: 'Beta Comércio ME', numero_cnj: null, tipo: 'prazo', local: null, origem: 'tarefa', tarefa_id: 'x' }]); }
    if (p.startsWith('/rest/v1/tipos_tarefa')) return json(TIPOS);
    return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
  });
  const pg = await ctx.newPage(); pg.on('pageerror', e => erros.push(e.message)); pg.on('console', msg => { if (msg.type() === 'error' && !/supabase\.co|net::ERR|Failed to load resource|WebSocket/.test(msg.text())) erros.push('console: ' + msg.text().slice(0, 160)); });
  await pg.goto(BASE + '/index.html#tarefas', { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden && window.PP_TAREFAS && window.PP_TAREFAS.lista().length > 0 && !document.querySelector('#view-tarefas')?.hidden, null, { timeout: 20000 });
  await pg.waitForTimeout(600);
  // a tela abre nas tarefas de quem está logado; os cenários abaixo foram escritos sobre a lista da equipe, então pedem esse filtro (como faz um link vindo de outra tela)
  if (!minhas) { await pg.evaluate(() => window.PP_TAREFAS.filtro({})); await pg.waitForTimeout(150); }
  return { ctx, pg, erros, escritas, perfil: P, sim };
}

/* conjunto de tarefas visíveis (ids) na tela atual, V2 ou V3 */
const idsVisiveis = (pg) => pg.evaluate(() => { const vis = (e) => { for (let x = e; x && x !== document; x = x.parentElement) { const cs = getComputedStyle(x); if (cs.display === 'none' || cs.visibility === 'hidden' || x.hidden) return false; } return e.getClientRects().length > 0; };
  document.querySelectorAll('#np-tree .np-g, #view-tarefas .np-grp').forEach(g => { if (g.dataset.aberto !== '1') g.querySelector('.np-gh, .np-grp-h')?.click(); });
  const v3 = [...document.querySelectorAll('#view-tarefas .np-it[data-id]')].filter(vis).map(e => e.dataset.id);
  if (v3.length) return v3.sort();
  const l = window.PP_TAREFAS.lista(); return [...document.querySelectorAll('#view-tarefas .card.list .row')].filter(vis).map(r => { const tit = r.querySelector('.n')?.textContent || ''; return l.find(t => tit.includes(t.titulo))?.id; }).filter(Boolean).sort(); });

/* Prints do manual (wiki/): WIKI_PRINTS=<pasta> node docs/qa/tarefas-lab.cjs — ver docs/qa/_wiki.cjs */
async function wikiPrints(b, pasta) {
  const { capturar } = require(path.join(process.cwd(), 'docs/qa/_wiki.cjs'));
  const botao = (re, raiz = 'document') => new Function(`return [...${raiz}.querySelectorAll('button')].find((b) => ${re}.test(b.textContent) && b.getBoundingClientRect().width > 0)`);
  const campo = (id) => new Function(`const e = document.getElementById('${id}'); return e ? (e.closest('.f, .np-f, .field, label') || e) : null`);
  const dialogo = (pg, id) => pg.evaluate((id) => { const e = document.getElementById(id); let d = e && (e.closest('[role="dialog"]') || e.closest('.modal') || e.closest('.np-form')); if (!d) return null; const r = d.getBoundingClientRect(); return { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 10), width: Math.min(innerWidth, r.width + 20), height: Math.min(innerHeight - Math.max(0, r.y - 10), r.height + 20) }; }, id);
  const rotulo = (txt) => new Function(`const l = [...document.querySelectorAll('#modalHost label, .np-form label, [role="dialog"] label')].find((x) => x.textContent.trim().startsWith('${txt}') && x.getBoundingClientRect().width > 0); return l ? l.parentElement : null`);
  const texto = (txt) => new Function(`return [...document.querySelectorAll('#modalHost *, [role="dialog"] *')].find((x) => x.children.length < 3 && x.textContent.trim() === '${txt}' && x.getBoundingClientRect().width > 0)`);
  const prop = (rot) => new Function(`const dt = [...document.querySelectorAll('.np-painel .np-props dt')].find((x) => x.textContent.trim() === '${rot}'); return dt ? dt.parentElement.tagName === 'DL' ? dt : dt.parentElement : null`);
  const bb = await chromium.launch({ args: ['--lang=pt-BR'], env: { ...process.env, LANG: 'pt_BR.UTF-8', LANGUAGE: 'pt_BR' } }); // campos de data no formato do Brasil
  const { ctx, pg } = await contexto(bb, { perfil: 'admin', casca: 'v3', w: 1229, h: 900, dsf: 1.5 });
  await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', resp: '' }); }); await pg.waitForTimeout(700);
  if (process.env.WIKI_DESCOBRIR) { console.log(await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-toolbar *, #view-tarefas .np-it:first-of-type *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 10 && r.height > 8 && typeof e.className === 'string'; }).map((e) => { const r = e.getBoundingClientRect(); return e.tagName.toLowerCase() + '.' + e.className.trim().replace(/\s+/g, '.') + ' @' + [r.x, r.y, r.width, r.height].map(Math.round).join(',') + ' «' + (e.textContent || '').replace(/\s+/g, ' ').slice(0, 26) + '»'; }).slice(0, 70).join('\n'))); }
  await capturar(pg, pasta, 'tarefas', { pinos: ['#view-tarefas .np-resumo', '#view-tarefas .np-filtros', '#view-tarefas [data-np-ver-de]', '#view-tarefas .np-tar-busca', '#view-tarefas .np-chipf[aria-haspopup="dialog"]', new Function("const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Quadro' && x.getBoundingClientRect().width > 0); return b ? b.parentElement : null"), botao('/^\\s*CSV/'), '#view-tarefas .np-it .np-it-chk', '#view-tarefas .np-it .np-it-prazo', '#view-tarefas .np-it .np-nat', '#view-tarefas .np-it .np-it-abrir', '#view-tarefas .np-it .np-it-dir'] });
  await pg.click('#view-tarefas .np-chipf[aria-haspopup="dialog"]'); await pg.waitForTimeout(400);
  await capturar(pg, pasta, 'tarefas-filtros', { recorte: '.np-pop', folga: 10 }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  await pg.click('#view-tarefas li.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(900);
  await capturar(pg, pasta, 'tarefa-detalhe', { recorte: '#view-tarefas .np-painel', folga: 0, pinos: ['.np-painel h2', prop('Prazo ideal'), prop('Prazo fatal'), prop('Natureza'), prop('Número'), botao('/Iniciar trabalho/', "document.querySelector('.np-painel')"), '.np-painel textarea', botao('/Concluir/', "document.querySelector('.np-painel .np-p-pe')"), botao('/^Feito/', "document.querySelector('.np-painel .np-p-pe')"), botao('/Mais ações/', "document.querySelector('.np-painel .np-p-pe')")] });
  await pg.click('#view-tarefas .np-painel .np-p-pe button:has-text("Mais ações")'); await pg.waitForTimeout(400);
  await capturar(pg, pasta, 'tarefa-mais-acoes', { recorte: '[role="menu"]', folga: 10 });
  await pg.click('[role="menu"] [role="menuitem"]:has-text("Corrigir prazo fatal")'); await pg.waitForSelector('#cf-nova', { timeout: 8000 }); await pg.waitForTimeout(400);
  await capturar(pg, pasta, 'tarefa-corrigir-fatal', { recorte: await dialogo(pg, 'cf-nova'), pinos: [campo('cf-nova'), campo('cf-motivo')] });
  await pg.click('#cf-cancelar'); await pg.waitForTimeout(400);
  await pg.click('#view-tarefas .np-painel .np-p-pe button:has-text("Mais ações")'); await pg.waitForTimeout(400);
  await pg.click('[role="menu"] [role="menuitem"]:has-text("Editar / reagendar")'); await pg.waitForSelector('#tf-tit', { timeout: 8000 }); await pg.waitForTimeout(500);
  await pg.evaluate(() => { const p = document.getElementById('tf-prazo'); if (p) { const d = new Date(); d.setDate(d.getDate() + 2); p.value = d.toISOString().slice(0, 10); p.dispatchEvent(new Event('input', { bubbles: true })); p.dispatchEvent(new Event('change', { bubbles: true })); } }); await pg.waitForTimeout(500);
  await capturar(pg, pasta, 'tarefa-reagendar', { recorte: await dialogo(pg, 'tf-tit'), pinos: [campo('tf-prazo'), campo('tf-fatal'), rotulo('Motivo do reagendamento'), new Function("return document.querySelector('#modalHost textarea[placeholder^=\"Complemento\"], [role=dialog] textarea[placeholder^=\"Complemento\"]')"), campo('tf-status'), campo('tf-nat')] });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  await pg.evaluate(() => window.PP_TAREFAS.nova({})); await pg.waitForSelector('#tf-nat', { timeout: 8000 }); await pg.fill('#tf-tit', 'Contestação complexa'); await pg.dispatchEvent('#tf-tit', 'change'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const em = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }; for (const [id, n] of [['tf-prazo', 6], ['tf-fatal', 11]]) { const e = document.getElementById(id); e.value = em(n); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } document.activeElement?.blur(); document.getElementById('tf-desc')?.focus(); document.activeElement?.blur(); }); await pg.waitForTimeout(500);
  await capturar(pg, pasta, 'nova-tarefa', { recorte: await dialogo(pg, 'tf-tit'), pinos: [campo('tf-tit'), campo('tf-resp'), campo('tf-prazo'), campo('tf-fatal'), campo('tf-hora'), campo('tf-cli-b'), campo('tf-pri'), campo('tf-nat'), campo('tf-desc'), campo('tf-anexo'), texto('Mais opções'), botao('/Criar tarefa/')] });
  /* 25/12: calculadora de prazo junto do campo "Prazo fatal" e "Mais opções" sem ela */
  await pg.click('.np-tf-calc-bt'); await pg.waitForTimeout(400);
  await pg.evaluate(() => { const cx = document.querySelector('#tf-calc'); const d = cx.querySelector('input[type="date"]'), n = cx.querySelector('input[type="number"]'); n.value = '15'; d.value = '2027-03-01'; /* data fixa, fora de recesso e de feriado: a fixture não tem feriados */ d.dispatchEvent(new Event('change', { bubbles: true })); document.activeElement?.blur(); }); await pg.waitForTimeout(600);
  await capturar(pg, pasta, 'nova-tarefa-calculo', { recorte: await dialogo(pg, 'tf-tit'), pinos: ['.np-tf-calc-bt', new Function("return document.querySelector('#tf-calc input[type=date]')"), new Function("return document.querySelector('#tf-calc input[type=number]')"), new Function("return document.querySelector('#tf-calc .np-segs') || document.querySelector('#tf-calc select')"), new Function("return document.querySelector('#tf-calc .help')"), '#tf-calc-usar'] });
  await pg.click('.np-tf-calc-bt'); await pg.waitForTimeout(200);
  await pg.evaluate(() => { const m = [...document.querySelectorAll('#modalHost summary, [role="dialog"] summary, #modalHost button, [role="dialog"] button')].find((x) => x.textContent.trim() === 'Mais opções'); m?.click(); }); await pg.waitForTimeout(500);
  await capturar(pg, pasta, 'nova-tarefa-mais', { recorte: await dialogo(pg, 'tf-tit'), pinos: [texto('Mais opções'), campo('tf-rec'), campo('tf-nuc'), campo('tf-hr')] });
  await ctx.close(); await bb.close();
}
(async () => {
  const srv = await servir(); const b = await chromium.launch(); const rel = []; let falhas = 0;
  if (process.env.WIKI_PRINTS) { await wikiPrints(b, process.env.WIKI_PRINTS); await b.close(); srv.close(); return; }
  const ok = (m) => rel.push('  ok    ' + m); const falha = (m) => { rel.push('  FALHA ' + m); falhas++; }; const obs = (m) => rel.push('  obs   ' + m);
  // ---------- 1. paridade de dados V2 × V3.1 por perfil e filtro ----------
  rel.push('1. paridade de dados V2 × V3.1 (mesmo T.f ⇒ mesmas tarefas)');
  const FILTROS = [{ status: 'abertas' }, { status: 'todas' }, { status: 'concluida' }, { status: 'cancelada' }, { status: 'aberta' }, { status: 'em_andamento' }, { status: 'abertas', fatais: true }, { status: 'abertas', nucleo: 'acordos' }, { status: 'todas', cliente: 'c1' }, { status: 'abertas', resp: 'col-caio' }, { status: 'abertas', resp: 'col-ana', nucleo: 'administrativo' }];
  for (const perfil of ['admin', 'juridico']) {
    const res = {};
    for (const casca of ['v2', 'v3']) { const { ctx, pg, erros } = await contexto(b, { perfil, casca }); res[casca] = {};
      for (const f of FILTROS) { await pg.evaluate((f) => { window.PP_TAREFAS.filtro(f); }, f); await pg.waitForTimeout(80); res[casca][JSON.stringify(f)] = await idsVisiveis(pg); }
      res[casca].erros = erros; await ctx.close(); }
    const dif = FILTROS.map(f => JSON.stringify(f)).filter(k => JSON.stringify(res.v2[k]) !== JSON.stringify(res.v3[k]));
    const tot = FILTROS.map(f => res.v3[JSON.stringify(f)].length);
    if (!dif.length) ok(`${perfil}: ${FILTROS.length} combinações de filtro com conjuntos idênticos (tamanhos ${tot.join('/')})`); else falha(`${perfil}: conjuntos diferentes em ` + dif.map(k => `${k}: V2=${res.v2[k].length} V3=${res.v3[k].length}`).join('; '));
    if (!res.v2.erros.length && !res.v3.erros.length) ok(`${perfil}: sem erros de página (V2 e V3.1)`); else falha(`${perfil}: erros ` + JSON.stringify({ v2: res.v2.erros, v3: res.v3.erros }));
  }
  // ---------- 2. resumo, prazos exatos+relativos, marcas, régua ----------
  rel.push('2. toolbar, prazos e marcas (admin, 1440)');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const r = await pg.evaluate(() => { const L = window.PP_TAREFAS.lista(); const ab = L.filter(t => t.status === 'aberta' || t.status === 'em_andamento'); const n = k => ab.filter(t => t.faixa === k).length; const fat = ab.filter(t => t.prazo_fatal && ['atrasada', 'hoje', 'd7'].includes(t.faixa)).length;
      const res = [...document.querySelectorAll('#view-tarefas .np-resumo span')].map(s => s.textContent.trim()); return { res, esperado: [`${n('atrasada')} atrasadas`, (() => { const fh = ab.filter(t => t.prazo_fatal && t.faixa === 'hoje').length; return `${fh} ${fh === 1 ? 'fatal hoje' : 'fatais hoje'}`; })(), `${n('hoje')} para hoje`, `${n('d7')} em até 7 dias`, `${ab.length} abertas`], head: !!document.querySelector('#view-tarefas .head'), kpis: !!document.querySelector('#view-tarefas .kpis'), toolbarH: document.querySelector('#view-tarefas .np-toolbar').getBoundingClientRect().height }; });
    if (JSON.stringify(r.res) === JSON.stringify(r.esperado) && !r.head && !r.kpis) ok(`resumo em serifa = contagens dos KPIs da V2 (${r.res.join(' · ')}); sem .head/.kpis`); else falha('resumo: ' + JSON.stringify(r));
    if (r.toolbarH <= 130) ok(`toolbar (quadros + filtros) em 1440 (${Math.round(r.toolbarH)} px; desenho do AI Studio: resumo em cima, filtros embaixo)`); else falha('toolbar alta demais em 1440: ' + Math.round(r.toolbarH) + ' px');
    { const sel = '#view-tarefas .np-toolbar .np-chipf'; const ch = await pg.evaluate((s) => [...document.querySelectorAll(s)].map(b => b.textContent.trim()), sel); await pg.click(sel + ':has-text("Atrasadas")'); await pg.waitForTimeout(500); const so = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-grp-h .t')].map(x => x.textContent.trim())); await pg.click(sel + ':has-text("Atrasadas")'); await pg.waitForTimeout(500); const cnt = await pg.evaluate(() => { const b = document.querySelector('#np-tree .tab[data-tab="tarefas"]'); return { n: b?.querySelector('.cnt')?.textContent || null, rot: b?.getAttribute('aria-label') || null }; });
      if (ch.some(c => /^Atrasadas/.test(c)) && so.length === 1 && /^Atrasadas/.test(so[0])) ok(`filtro novo "Atrasadas" mostra só o grupo das atrasadas e desliga no segundo clique; lateral: ${cnt.n ? cnt.rot : 'sem número (nenhuma tarefa minha vence hoje)'}`); else falha('chips novos: ' + JSON.stringify({ ch, so, cnt })); }
    const pz = await pg.evaluate(() => { const L = window.PP_TAREFAS.lista(); const fatal = L.find(t => t.prazo_fatal && t.faixa === 'atrasada'); const li = document.querySelector(`.np-it[data-id="${fatal.id}"]`); const hojeT = L.find(t => t.faixa === 'hoje' && t.hora); const li2 = document.querySelector(`.np-it[data-id="${hojeT.id}"]`);
      return { fatal: { regua: getComputedStyle(li, '::before').backgroundColor, cls: li.className, data: li.querySelector('.np-it-prazo .d').textContent, hora: li.querySelector('.np-it-prazo .h')?.textContent, fat: li.querySelector('.np-it-prazo .f')?.textContent, fatCls: li.querySelector('.np-it-prazo .f')?.className, title: li.querySelector('.np-it-prazo').title, rel: li.querySelector('.ctx .rel')?.textContent, marcas: [...li.querySelectorAll('.np-marca')].map(m => m.textContent), quem: li.querySelector('.np-quem span')?.textContent, prazoIso: fatal.prazo, horaIso: fatal.hora }, hoje: { cls: li2.className, data: li2.querySelector('.np-it-prazo .d').textContent, hora: li2.querySelector('.np-it-prazo .h')?.textContent, rel: li2.querySelector('.ctx .rel')?.textContent } }; });
    const d = new Date(pz.fatal.prazoIso + 'T00:00:00'); const esperadoCurta = `${d.getDate()} ${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][d.getMonth()]}`;
    const okF = pz.fatal.cls.includes('r-fatal') && pz.fatal.data.startsWith(esperadoCurta) && pz.fatal.hora === '23h59' && /\d{2}\/\d{2}\/\d{4} às 23:59 · há 3 dias/.test(pz.fatal.title) && pz.fatal.rel === 'há 3 dias' && /^Fatal \d{2}\/\d{2}$/.test(pz.fatal.fat || '') && /crit/.test(pz.fatal.fatCls || '') && !pz.fatal.marcas.includes('fatal') && pz.fatal.marcas.includes('alta') && pz.fatal.quem === 'Caio';
    if (okF) ok(`fatal atrasada: régua vermelha cheia, prazo ideal "${pz.fatal.data} ${pz.fatal.hora}" e, ao lado, "${pz.fatal.fat}" em vermelho (sem a tarja "fatal" à direita) + título "${pz.fatal.title}", relativo "${pz.fatal.rel}", marcas ${pz.fatal.marcas.join('/')}, responsável "${pz.fatal.quem}"`); else falha('linha fatal: ' + JSON.stringify(pz.fatal));
    if (pz.hoje.cls.includes('r-hoje') && pz.hoje.hora === '14h00' && pz.hoje.rel === 'hoje') ok(`vence hoje: régua em tinta, hora exata ${pz.hoje.hora}, relativo "${pz.hoje.rel}"`); else falha('linha hoje: ' + JSON.stringify(pz.hoje));
    const grp = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-grp')].map(g => ({ g: g.dataset.g, t: g.querySelector('.t').textContent, n: g.querySelector('.n').textContent, tom: g.className.replace('np-grp', '').trim(), aberto: g.dataset.aberto, inert: g.querySelector('.np-grp-c').hasAttribute('inert') })));
    const ordem = grp.map(g => g.g).join(',');
    if (/^atrasada,hoje,d7,d15,d30,depois,sem_prazo$/.test(ordem) && grp[0].tom === 'late' && grp[1].tom === '' && grp.every(g => g.aberto === '1' && !g.inert)) ok(`grupos na ordem das FAIXAS da V2 (${grp.map(g => g.t + ' ' + g.n).join(' · ')}), Atrasadas em âmbar, Hoje neutro`); else falha('grupos: ' + JSON.stringify(grp));
    if (!escritas.length) ok('nenhuma escrita no Supabase durante a renderização'); else falha('escritas: ' + escritas.join(' | '));
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + erros.join(' | '));
    await pg.screenshot({ path: path.join(OUT, 'v3-light-1440-lista.png') });
    await ctx.close(); }
  // ---------- 3. paridade de ações (espiões): cada ação do painel chama a função da V2 ----------
  rel.push('3. paridade de ações no painel (espiões nas funções existentes; sem escrita real)');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const t0 = await pg.evaluate(() => window.PP_TAREFAS.lista().find(t => t.cadeia_id && t.etapa_codigo === 'protocolar').id);
    await pg.click(`.np-it[data-id="${t0}"] .np-it-abrir`); await pg.waitForTimeout(700);
    const pa = await pg.evaluate(() => { const p = document.querySelector('#view-tarefas .np-painel'); const props = Object.fromEntries([...p.querySelectorAll('.np-props dt')].map(dt => [dt.textContent, dt.nextElementSibling.textContent.trim()])); return { hidden: p.hidden, inert: p.hasAttribute('inert'), modo: p.dataset.modo, titulo: p.querySelector('h2').textContent, trilha: p.querySelector('.np-trilha-p').textContent, props, secoes: [...p.querySelectorAll('.np-sec h3')].map(h => h.textContent), passos: p.querySelectorAll('.np-passos li').length, hist: p.querySelectorAll('.tl li').length, foco: document.activeElement.getAttribute('aria-label'), atual: document.querySelector('.np-it[aria-current="true"]')?.dataset.id, aberta: document.querySelector('.np-obra').classList.contains('np-aberta'), largura: document.querySelector('.np-painel').getBoundingClientRect().width, pe: [...p.querAll || p.querySelectorAll('.np-p-pe button')].map(b => b.textContent.trim()), concluirDesab: p.querySelector('.np-p-pe .np-btn.pri')?.disabled }; });
    const okPa = !pa.hidden && !pa.inert && pa.modo === 'centro' && /Protocolar embargos/.test(pa.titulo) && /Empresa Alfa/.test(pa.trilha) && /\d{2}\/\d{2}\/\d{4} às 23:59/.test(pa.props['Prazo ideal']) && /há 3 dias/.test(pa.props['Prazo ideal']) && /^\d{2}\/\d{2}\/\d{4}/.test(pa.props['Prazo fatal'] || '') && /ontem|há 1 dia/.test(pa.props['Prazo fatal'] || '') && pa.props.Responsável.includes('Caio') && pa.secoes.includes('Cadeia do prazo') && pa.secoes.includes('Descrição') && pa.secoes.includes('Andamento') && pa.passos === 2 && pa.hist === 1 && pa.foco === 'Fechar (Esc)' && pa.atual === t0 && pa.aberta && Math.round(pa.largura) === 860 && pa.pe.includes('Concluir') && !pa.pe.includes('Concluir e confirmar protocolo') && pa.pe.includes('Registrar andamento') && !pa.pe.includes('Feito') && pa.pe.includes('Mais ações') && pa.concluirDesab === true;
    if (okPa) ok(`painel split 440 px: trilha, título, prazo ideal e prazo fatal (cada um com a data exata e o relativo), cadeia (${pa.passos} etapas), descrição, andamento, histórico (${pa.hist} evento), foco no Fechar, linha marcada aria-current, Concluir desabilitado até haver andamento`); else falha('painel: ' + JSON.stringify(pa));
    // Concluir libera ao digitar; liga aos mesmos fluxos: mudarStatus/comentar (espiões em SB.from('tarefas').update e insert tarefa_eventos)
    await pg.fill('#view-tarefas .np-painel textarea', 'Protocolado sob o nº 123.'); await pg.waitForTimeout(100);
    const lib = await pg.evaluate(() => !document.querySelector('.np-p-pe .np-btn.pri').disabled); if (lib) ok('Concluir libera ao escrever no andamento (regra da controladoria preservada)'); else falha('Concluir não liberou');
    const antes = escritas.length; const t0cls = await pg.evaluate((id) => document.querySelector(`.np-it[data-id="${id}"]`).className, t0); await pg.click('.np-p-pe .np-btn.pri'); await pg.waitForTimeout(120);
    const semRegua = await pg.evaluate((id) => { const li = document.querySelector(`.np-it[data-id="${id}"]`); return li ? { cls: li.className, regua: getComputedStyle(li, '::before').backgroundColor, atual: li.getAttribute('aria-current') } : null; }, t0);
    if (/r-fatal/.test(t0cls) && semRegua && !/r-fatal/.test(semRegua.cls) && /rgba\(0, 0, 0, 0\)|transparent/.test(semRegua.regua) && !semRegua.atual) ok('fatal recém-concluída perde a régua imediatamente (antes de recarregar) e vira faixa "feita"'); else falha('régua após concluir: ' + JSON.stringify({ t0cls, semRegua }));
    await pg.waitForTimeout(800); const esc = escritas.slice(antes);
    if (esc.some(e => /PATCH \/rest\/v1\/tarefas\S* .*concluida/.test(e)) && esc.some(e => /POST \/rest\/v1\/tarefa_eventos\S* .*comentario/.test(e))) ok('Concluir → mesma sequência da V2: PATCH tarefas{status:concluida} + POST tarefa_eventos{comentario} (interceptados, nada gravado)'); else falha('Concluir: escritas ' + JSON.stringify(esc));
    const feito = await pg.evaluate(() => ({ faixa: document.querySelector('.np-it-feita .np-feito')?.textContent, reabrir: !!document.querySelector('.np-it-feita .lnk'), painelFechado: document.querySelector('#view-tarefas .np-painel')?.hidden ?? true }));
    if (feito.faixa && /feita/.test(feito.faixa) && feito.reabrir) ok(`feedback no lugar (sobrevive ao recarregamento): "${feito.faixa.trim()}" com ação Reabrir (fluxo de reabertura existente, não "desfazer")`); else falha('faixa feita não observada: ' + JSON.stringify(feito));
    // Feito: desabilitado sem nada a gravar; com texto grava andamento (POST tarefa_eventos) e NÃO diz "tempo gravado"
    await pg.waitForTimeout(500); const tf = await pg.evaluate(() => window.PP_TAREFAS.lista().find(t => t.status === 'aberta' && !t.cadeia_id && t.cliente_id && t.faixa === 'd7').id);
    await pg.click(`.np-it[data-id="${tf}"] .np-it-abrir`); await pg.waitForTimeout(600);
    const f0 = await pg.evaluate(() => { const b = [...document.querySelectorAll('.np-p-pe button')].find(x => x.textContent.trim() === 'Registrar andamento'); return { desab: b.disabled, title: b.title }; });
    await pg.fill('#view-tarefas .np-painel textarea', 'Liguei para o banco; aguardando retorno.'); await pg.waitForTimeout(80);
    const f1 = await pg.evaluate(() => { const b = [...document.querySelectorAll('.np-p-pe button')].find(x => x.textContent.trim() === 'Registrar andamento'); return { desab: b.disabled, title: b.title }; });
    const antesF = escritas.length; await pg.click('.np-p-pe button:has-text("Registrar andamento")'); await pg.waitForTimeout(250);
    const f2 = await pg.evaluate(() => document.querySelector('.np-p-pe [role="status"]')?.textContent || '');
    const escF = escritas.slice(antesF);
    if (f0.desab && /Escreva um andamento/.test(f0.title) && !f1.desab && /o andamento/.test(f1.title) && escF.some(e => /POST \/rest\/v1\/tarefa_eventos\S* .*comentario/.test(e)) && !escF.some(e => /PATCH \/rest\/v1\/tarefas/.test(e)) && /^Andamento registrado — tarefa continua aberta$/.test(f2)) ok(`Registrar andamento (antes “Feito”): desabilitado sem nada a gravar ("${f0.title}"); com texto habilita e grava só o andamento; feedback "${f2}" (sem "tempo gravado")`); else falha('Feito: ' + JSON.stringify({ f0, f1, f2, escF }));
    await pg.waitForTimeout(700);
    // Mais ações: itens e ligação com as funções da V2 (modal abre)
    await pg.waitForTimeout(500); const t1 = await pg.evaluate(() => window.PP_TAREFAS.lista().find(t => t.status === 'aberta' && !t.cadeia_id && t.cliente_id).id);
    await pg.click(`.np-it[data-id="${t1}"] .np-it-abrir`); await pg.waitForTimeout(500);
    await pg.click('.np-p-pe .np-btn.ghost'); await pg.waitForTimeout(250);
    const menu = await pg.evaluate(() => ({ role: document.querySelector('#np-pop')?.getAttribute('role'), itens: [...document.querySelectorAll('#np-pop [role="menuitem"]')].map(b => b.textContent.trim()), foco: document.activeElement.getAttribute('role') }));
    const esperados = ['Passar para…', 'Editar / reagendar…', 'Horas manuais…', 'Registrar no dossiê do cliente…', 'Abrir em janela'];
    if (menu.role === 'menu' && esperados.every(x => menu.itens.includes(x)) && menu.foco === 'menuitem') ok(`Mais ações (menu, foco no 1º item): ${menu.itens.join(' · ')}`); else falha('menu: ' + JSON.stringify(menu));
    await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
    const modal = await pg.evaluate(() => ({ modal: !!document.querySelector('#modalHost .modal'), titulo: document.querySelector('#modalHost h2')?.textContent })); if (modal.modal && /Editar|Tarefa/i.test(modal.titulo || '')) ok(`"Editar / reagendar…" abre o modal existente (${modal.titulo}) — reagendamento com motivo preservado`); else falha('editar: ' + JSON.stringify(modal));
    await pg.evaluate(() => document.querySelector('#modalHost').replaceChildren()); await pg.waitForTimeout(200);
    await pg.click('.np-p-pe .np-btn.ghost'); await pg.waitForTimeout(200); await pg.click('#np-pop [role="menuitem"]:nth-child(1)'); await pg.waitForTimeout(400);
    const passar = await pg.evaluate(() => document.querySelector('#modalHost h2')?.textContent || ''); if (/Passar a tarefa/.test(passar)) ok('"Passar para…" abre passarPara() da V2'); else falha('passar: ' + passar); await pg.evaluate(() => document.querySelector('#modalHost').replaceChildren());
    // check da linha: marcar abre o painel com foco no andamento; desmarcar de uma feita reabre (PATCH aberta)
    await pg.waitForTimeout(200); const tc = await pg.evaluate(() => window.PP_TAREFAS.lista().find(t => t.status === 'concluida').id);
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'todas' }); }); await pg.waitForTimeout(300);
    const antes2 = escritas.length; await pg.click(`.np-it[data-id="${tc}"] .np-check`); await pg.waitForTimeout(500);
    if (escritas.slice(antes2).some(e => /PATCH \/rest\/v1\/tarefas\S* .*"status":"aberta"/.test(e))) ok('desmarcar uma feita → PATCH tarefas{status:aberta} (reabrir, como na V2)'); else falha('reabrir: ' + JSON.stringify(escritas.slice(antes2)));
    const ta = await pg.evaluate(() => window.PP_TAREFAS.lista().find(t => t.status === 'aberta' && t.faixa === 'd15').id);
    await pg.click(`.np-it[data-id="${ta}"] .np-check`); await pg.waitForTimeout(500);
    const chk = await pg.evaluate((id) => ({ foco: document.activeElement.tagName, noPainel: !!document.activeElement.closest('.np-painel'), checked: document.querySelector(`.np-it[data-id="${id}"] .np-check`).checked, titulo: document.querySelector('.np-painel h2').textContent }), ta);
    if (chk.foco === 'TEXTAREA' && chk.noPainel && !chk.checked) ok('marcar uma aberta → não conclui direto: abre o painel com foco no andamento (nota obrigatória, como na V2)'); else falha('check: ' + JSON.stringify(chk));
    // Nova tarefa e CSV existem
    const tb = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-tb-dir button, #np-acao button, #np-barra-vista button')].map(b => b.textContent.trim())); if (tb.includes('Nova tarefa') && tb.includes('Exportar') && !tb.includes('CSV') && tb.includes('Lista') && tb.includes('Quadro')) ok(`toolbar: ${tb.join(' · ')}`); else falha('toolbar dir: ' + JSON.stringify(tb));
    // CSV: leva o número do processo quando a tarefa tem processo (pedido de 12/12)
    const csvTxt = await pg.evaluate(async () => { let blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { blob = b; return orig.call(URL, b); }; /* 17/12: para quem vê a equipe, o botão virou "Exportar", com duas saídas */ const btn = [...document.querySelectorAll('#view-tarefas .np-tb-dir button, #np-acao button, #np-barra-vista button')].find(b => b.textContent.trim() === 'Exportar'); btn.click(); await new Promise(r => setTimeout(r, 250)); [...document.querySelectorAll('#np-pop [role=menuitem]')].find(b => b.textContent.trim() === 'Lista em tela (CSV)').click(); await new Promise(r => setTimeout(r, 400)); URL.createObjectURL = orig; return blob ? await blob.text() : null; });
    { const linhas = (csvTxt || '').replace(/^\ufeff/, '').split('\r\n'), cab = (linhas[0] || '').split(';'), iP = cab.indexOf('processo');
      const vals = linhas.slice(1).map(l => l.split(';')[iP] || ''), comNumero = vals.filter(v => /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/.test(v)).length;
      if (iP > 0 && cab[iP - 1] === 'cliente_nome' && comNumero >= 1 && vals.every(v => v === '' || /^\d{7}-/.test(v))) ok(`CSV: coluna "processo" depois do cliente, com o número CNJ em ${comNumero} de ${vals.length} linha(s) e vazia nas demais`); else falha('CSV processo: ' + JSON.stringify({ cab, comNumero, n: vals.length, amostra: vals.slice(0, 4) })); }
    /* 17/12: "Equipe no dia" — planilha (.xlsx) com as tarefas em aberto de toda a equipe com prazo no dia (e as atrasadas) e os compromissos do dia */
    { const esc0 = escritas.length;
      const baixar = async (semAtrasadas) => pg.evaluate(async (semAtrasadas) => { let blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { blob = b; return orig.call(URL, b); };
        const bt = document.querySelector('#view-tarefas .np-tb-dir .np-exportar'); if (!bt) return { semBotao: true }; bt.click(); await new Promise(r => setTimeout(r, 250)); const it = [...document.querySelectorAll('#np-pop [role=menuitem]')]; if (it.map(b => b.textContent.trim()).join('|') !== 'Lista em tela (CSV)|Equipe no dia (Excel)…') return { semBotao: true, menu: it.map(b => b.textContent.trim()) }; it[1].click(); await new Promise(r => setTimeout(r, 300));
        const pop = document.querySelector('#np-pop'); const out = { pop: !!pop, role: pop?.getAttribute('role'), dia: pop?.querySelector('input[type=date]')?.value, marcado: pop?.querySelector('input[type=checkbox]')?.checked };
        if (semAtrasadas) pop.querySelector('input[type=checkbox]').click();
        [...pop.querySelectorAll('button')].find(b => b.textContent.trim() === 'Baixar Excel').click(); await new Promise(r => setTimeout(r, 900)); URL.createObjectURL = orig;
        if (!blob) return { ...out, semArquivo: true, nota: pop?.querySelector('[role=status]')?.textContent };
        const bytes = new Uint8Array(await blob.arrayBuffer()), txt = new TextDecoder().decode(bytes); /* o .xlsx é um zip sem compressão: o XML das abas está em texto */
        const aba = (n) => { const i = txt.indexOf('xl/worksheets/sheet' + n + '.xml<?xml'); const f = txt.indexOf('</worksheet>', i); return i < 0 ? '' : txt.slice(i, f); };
        const textos = (x) => [...x.matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map(m => m[1]);
        const a1 = aba(1), a2 = aba(2);
        return { ...out, pk: bytes[0] === 0x50 && bytes[1] === 0x4b, tipo: blob.type, abas: [...txt.matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1]), linhas1: (a1.match(/<row /g) || []).length, linhas2: (a2.match(/<row /g) || []).length, t1: textos(a1), t2: textos(a2), datas: (a1.match(/ s="2"><v>\d+<\/v>/g) || []).length, popAberto: !!document.querySelector('#np-pop'), toast: document.querySelector('#toast')?.textContent }; }, semAtrasadas);
      const hojeIso = iso(hoje); const x = await baixar(false);
      if (x.semBotao) falha('equipe no dia: "Exportar" sem as duas saídas para a sócia ' + JSON.stringify(x.menu || null));
      else { if (x.pop && x.role === 'dialog' && x.dia === hojeIso && x.marcado === true) ok('equipe no dia: abre o diálogo no dia de hoje, com "Incluir as atrasadas" marcado'); else falha('equipe no dia · diálogo: ' + JSON.stringify(x).slice(0, 300));
        if (x.pk && /spreadsheetml/.test(x.tipo || '') && (x.abas || []).join('|') === 'Tarefas e prazos|Compromissos') ok('equipe no dia: baixa um .xlsx com as abas "Tarefas e prazos" e "Compromissos"'); else falha('equipe no dia · arquivo: ' + JSON.stringify({ pk: x.pk, tipo: x.tipo, abas: x.abas, nota: x.nota }));
        const sit = (x.t1 || []).filter(t => ['Fatal vencido', 'Fatal no dia', 'Do dia', 'Atrasada'].includes(t));
        if (x.linhas1 === 6 && sit.slice().sort().join('|') === 'Atrasada|Atrasada|Do dia|Fatal no dia|Fatal vencido' && (x.t1 || []).includes('Renovar o seguro do escritório') && !(x.t1 || []).includes('Enviar boleto de novembro') && !(x.t1 || []).includes('Recolher custas do agravo') && x.datas >= 5) ok('equipe no dia: 5 tarefas em aberto até hoje, de todos os núcleos, com a situação de cada uma (fatal vencido, fatal no dia, do dia, atrasada); feitas e futuras ficam de fora; datas como data do Excel');
        else falha('equipe no dia · tarefas: ' + JSON.stringify({ linhas: x.linhas1, sit, datas: x.datas, t: (x.t1 || []).slice(0, 40) }));
        { const t = x.t1 || [], iC = t.indexOf('Caio Teste'), iM = t.indexOf('Maria Eduarda Teste'); if (iC > 0 && iM > iC && t.indexOf('Fatal vencido') < t.indexOf('Fatal no dia')) ok('equipe no dia: ordenada por responsável e, dentro dele, o mais urgente primeiro'); else falha('equipe no dia · ordem: ' + JSON.stringify(t.slice(16, 60))); }
        if (x.linhas2 === 2 && (x.t2 || []).includes('Audiência de conciliação — Banco Sigma') && (x.t2 || []).includes('Audiência') && !(x.t2 || []).includes('Compromisso pessoal fictício') && !(x.t2 || []).includes('Enviar proposta ao Banco Ômega')) ok('equipe no dia: compromissos só os criados no sistema (o do Google e o espelho de tarefa ficam de fora)');
        else falha('equipe no dia · compromissos: ' + JSON.stringify({ linhas: x.linhas2, t: x.t2 }));
        if (!x.popAberto && /5 tarefa\(s\) e 1 compromisso\(s\)/.test(x.toast || '')) ok('equipe no dia: fecha o diálogo e avisa quantas linhas saíram'); else falha('equipe no dia · aviso: ' + JSON.stringify({ pop: x.popAberto, toast: x.toast }));
        const y = await baixar(true); const sitY = (y.t1 || []).filter(t => ['Fatal vencido', 'Fatal no dia', 'Do dia', 'Atrasada'].includes(t));
        if (y.linhas1 === 3 && sitY.slice().sort().join('|') === 'Do dia|Fatal no dia') ok('equipe no dia: sem "Incluir as atrasadas", ficam só as duas do dia'); else falha('equipe no dia · sem atrasadas: ' + JSON.stringify({ linhas: y.linhas1, sitY }));
        if (equipeDia.some(e => e === 'v_tarefas:' + hojeIso + ':in.(aberta,em_andamento)') && equipeDia.some(e => e === 'v_agenda:eq.false') && escritas.length === esc0) ok('equipe no dia: só leitura (tarefas em aberto até o dia e agenda sem cancelados); nada gravado'); else falha('equipe no dia · leituras: ' + JSON.stringify({ equipeDia, escritas: escritas.slice(esc0) })); } }
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + erros.join(' | '));
    await ctx.close(); }
  /* 17/12: quem só vê as próprias tarefas (sem "tarefas da equipe") não tem a planilha do dia da equipe */
  { const { ctx, pg } = await contexto(b, { perfil: 'juridico', casca: 'v3' });
    const bts = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-tb-dir button')].map(b => b.textContent.trim()));
    if (bts.includes('CSV') && !bts.includes('Exportar')) ok('equipe no dia: quem só vê as próprias tarefas continua com o botão "CSV", sem a planilha da equipe'); else falha('equipe no dia · escopo próprio: ' + JSON.stringify(bts));
    await ctx.close(); }
  /* 18/12 (sócia): a controladoria (Gestão de horas) tira a planilha da equipe inteira; quem só tem "tarefas da equipe" segue nos núcleos que acompanha */
  for (const [perfil, esperado] of [['controladoria', true], ['lider', false]]) { const { ctx, pg, escritas } = await contexto(b, { perfil, casca: 'v3' }); const esc0 = escritas.length;
    const x = await pg.evaluate(async () => { let blob = null; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { blob = b; return orig.call(URL, b); };
      const bt = document.querySelector('#view-tarefas .np-tb-dir .np-exportar'); if (!bt) return { semBotao: true }; bt.click(); await new Promise(r => setTimeout(r, 250)); [...document.querySelectorAll('#np-pop [role=menuitem]')][1].click(); await new Promise(r => setTimeout(r, 300));
      const pop = document.querySelector('#np-pop'); const nota = pop.querySelector('[role=status]').textContent; [...pop.querySelectorAll('button')].find(b => b.textContent.trim() === 'Baixar Excel').click(); await new Promise(r => setTimeout(r, 900)); URL.createObjectURL = orig; if (!blob) return { nota, semArquivo: true };
      const txt = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer())); const i = txt.indexOf('xl/worksheets/sheet1.xml<?xml'), a1 = txt.slice(i, txt.indexOf('</worksheet>', i));
      return { nota, linhas: (a1.match(/<row /g) || []).length - 1, adm: a1.includes('Renovar o seguro do escritório'), tela: document.querySelector('#view-tarefas').textContent.includes('Renovar o seguro do escritório') }; });
    if (esperado ? (x.linhas === 5 && x.adm && /de toda a equipe/.test(x.nota || '')) : (x.linhas === 4 && !x.adm && /núcleos que você acompanha/.test(x.nota || ''))) ok('equipe no dia · ' + perfil + ': ' + (esperado ? 'planilha com os 5 de todos os núcleos, inclusive o Administrativo' : 'planilha com os 4 dos núcleos que acompanha; o Administrativo fica de fora'));
    else falha('equipe no dia · ' + perfil + ': ' + JSON.stringify(x));
    if (!x.tela && escritas.length === esc0) ok('equipe no dia · ' + perfil + ': a tela continua com o escopo de antes e nada é gravado'); else falha('equipe no dia · ' + perfil + ' · tela/escritas: ' + JSON.stringify({ tela: x.tela, escritas: escritas.slice(esc0) }));
    await ctx.close(); }
  // ---------- 3b. navegação entre etapas da cadeia no painel ----------
  rel.push('3b. cadeia: trocar de etapa no painel traz o registro completo e as ações seguem funcionando');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const ids = await pg.evaluate(() => { const L = window.PP_TAREFAS.lista(); return { prot: L.find(t => t.etapa_codigo === 'protocolar').id, conf: L.find(t => t.etapa_codigo === 'conferir').id }; });
    await pg.click(`.np-it[data-id="${ids.prot}"] .np-it-abrir`); await pg.waitForTimeout(600);
    await pg.click('.np-painel .np-passos li:not(.on) button.lnk'); await pg.waitForTimeout(700);
    const c1 = await pg.evaluate(() => { const p = document.querySelector('.np-painel'); const props = Object.fromEntries([...p.querySelectorAll('.np-props dt')].map(dt => [dt.textContent, dt.nextElementSibling.textContent.trim()])); return { titulo: p.querySelector('h2').textContent, props, on: p.querySelector('.np-passos li.on')?.textContent.trim().slice(0, 20), atual: document.querySelector('.np-it[aria-current="true"]')?.dataset.id, pe: [...p.querySelectorAll('.np-p-pe button')].map(b => b.textContent.trim()), concluirDesab: p.querySelector('.np-p-pe .np-btn.pri').disabled, hist: p.querySelectorAll('.tl li').length }; });
    const okC1 = /Conferir protocolo/.test(c1.titulo) && c1.props.Cliente === 'Empresa Alfa Ltda' && /Caio/.test(c1.props.Responsável) && /Maria Eulália/.test(c1.props.Aberta) && /há 1 dia|ontem/.test(c1.props.Prazo) && /^Conferir/.test(c1.on || '') && c1.atual === ids.conf && c1.pe.includes('Concluir') && c1.concluirDesab;
    if (okC1) ok(`trocar para "Conferir protocolo": título, props completas (cliente, responsável, aberta por, prazo exato), etapa marcada na cadeia, linha correspondente marcada, Concluir exige andamento`); else falha('cadeia 1: ' + JSON.stringify(c1));
    await pg.fill('.np-painel textarea', 'Conferido no PJe.'); await pg.waitForTimeout(80);
    await pg.click('.np-p-pe .np-btn.ghost'); await pg.waitForTimeout(250); await pg.click('#np-pop [role="menuitem"]:has-text("Editar")'); await pg.waitForTimeout(400);
    const ed = await pg.evaluate(() => ({ h2: document.querySelector('#modalHost h2')?.textContent, titulo: document.querySelector('#modalHost input[type="text"]')?.value, prazo: document.querySelector('#modalHost input[type="date"]')?.value }));
    const conf = TAREFAS.find(t => t.id === ids.conf);
    if (/Editar/.test(ed.h2 || '') && ed.titulo === conf.titulo && ed.prazo === conf.prazo) ok(`"Editar / reagendar…" após a troca abre o modal com os dados da etapa atual (título e prazo ${ed.prazo})`); else falha('editar após troca: ' + JSON.stringify(ed));
    await pg.evaluate(() => document.querySelector('#modalHost').replaceChildren());
    const antes = escritas.length; await pg.click('.np-p-pe .np-btn.pri'); await pg.waitForTimeout(600);
    const w = escritas.slice(antes); if (w.some(e => new RegExp('PATCH /rest/v1/tarefas\\?id=eq\\.' + ids.conf + '.* .*concluida').test(e))) ok('Concluir após a troca atua na etapa trocada (PATCH no id de "Conferir protocolo")'); else falha('concluir após troca: ' + JSON.stringify(w));
    await pg.waitForTimeout(600); await pg.click(`.np-it[data-id="${ids.prot}"] .np-it-abrir`); await pg.waitForTimeout(700);
    const c2 = await pg.evaluate(() => [...document.querySelectorAll('.np-painel .np-passos li')].map(li => li.className + ':' + li.textContent.trim().slice(0, 18)));
    if (c2.some(x => /^on:Protocolar/.test(x)) && c2.some(x => /^ok:Conferir/.test(x))) ok(`voltar à etapa anterior: cadeia atualizada (${c2.join(' | ')})`); else falha('cadeia 2: ' + JSON.stringify(c2));
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + erros.join(' | '));
    await ctx.close(); }
  // ---------- 3c. número da tarefa e busca (04/12, parecer do coordenador jurídico e da controller) ----------
  rel.push('3c. número da tarefa: na linha, no painel, na busca e como atalho em comentário');
  { const { ctx, pg, erros } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', resp: '' }); }); await pg.waitForTimeout(500);
    const nums = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas li.np-it .np-tnum')].map(x => x.textContent));
    if (nums.length >= 10 && nums.every(x => /^#\d+$/.test(x))) ok(`cada linha traz o número da tarefa no contexto (${nums.slice(0, 4).join(' ')} …)`); else falha('números na lista: ' + JSON.stringify(nums));
    const alvo = TAREFAS.find(t => /Recolher custas/.test(t.titulo));
    await pg.fill('#view-tarefas .np-tar-busca', '#' + alvo.numero); await pg.waitForTimeout(900);
    const b1 = await pg.evaluate(() => ({ tit: [...document.querySelectorAll('#view-tarefas li.np-it .np-it-tit, #view-tarefas li.np-it .np-it-t')].map(x => x.textContent.trim()), linhas: document.querySelectorAll('#view-tarefas li.np-it[data-id]').length, nota: document.querySelector('#view-tarefas .np-tar-busca-nota')?.textContent || '', foco: document.activeElement?.classList.contains('np-tar-busca') }));
    if (b1.linhas === 1 && /fora dos filtros/.test(b1.nota) && b1.foco) ok(`busca "#${alvo.numero}": uma linha, aviso de que o número ignora os filtros, foco continua no campo`); else falha('busca por número: ' + JSON.stringify(b1));
    await pg.fill('#view-tarefas .np-tar-busca', '241797171'); await pg.waitForTimeout(900);
    const b2 = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas li.np-it[data-id]')].map(l => l.textContent));
    if (b2.length === 1 && /Organizar pasta de modelos/.test(b2[0])) ok('busca pelo número do ADVBox acha a tarefa migrada'); else falha('busca ADVBox: ' + JSON.stringify(b2));
    await pg.fill('#view-tarefas .np-tar-busca', 'certidoes'); await pg.waitForTimeout(900);
    const b3 = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas li.np-it[data-id]')].map(l => l.textContent));
    if (b3.length === 1 && /Pedir certidões atualizadas/.test(b3[0])) ok('busca por texto ignora acento e filtra o que está em tela ("certidoes" → Pedir certidões atualizadas)'); else falha('busca texto: ' + JSON.stringify(b3));
    await pg.fill('#view-tarefas .np-tar-busca', '99999'); await pg.waitForTimeout(1200);
    const b4 = await pg.evaluate(() => document.querySelector('#view-tarefas .np-tar-busca-nota')?.textContent || '');
    if (/Nenhuma tarefa com o número 99999/.test(b4)) ok('número que não existe: "Nenhuma tarefa com o número 99999."'); else falha('número inexistente: ' + b4);
    await pg.fill('#view-tarefas .np-tar-busca', '241797171'); await pg.waitForTimeout(900);
    await pg.click('#view-tarefas li.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(900);
    const pn = await pg.evaluate(() => { const p = document.querySelector('#view-tarefas .np-painel'); const props = {}; p.querySelectorAll('.np-props dt').forEach(dt => props[dt.textContent.trim()] = dt.nextElementSibling.textContent.trim()); return { num: props['Número'], lnk: [...p.querySelectorAll('.np-tnum-lnk')].map(x => x.textContent) }; });
    if (/^#\d+ · no ADVBox: #241797171$/.test(pn.num || '') && pn.lnk.join() === '#2') ok(`painel: "${pn.num}"; "#2" na descrição vira atalho (o número do ADVBox, não)`); else falha('painel número: ' + JSON.stringify(pn));
    await pg.click('#view-tarefas .np-painel .np-tnum-lnk'); await pg.waitForTimeout(900);
    const dest = await pg.evaluate(() => document.querySelector('#view-tarefas .np-painel .np-p-tit, #view-tarefas .np-painel h2')?.textContent || '');
    if (dest.includes(TAREFAS[1].titulo)) ok('clicar em "#2" abre a tarefa de número 2'); else falha('atalho #2: ' + dest);
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + erros.join(' | '));
    await ctx.close(); }
  // ---------- 3d. natureza da tarefa (04/12, parecer do coordenador jurídico e da controller) ----------
  rel.push('3d. natureza: tarja entre o prazo e o título, filtro, janela da tarefa e formulário');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', resp: '' }); }); await pg.waitForTimeout(500);
    const tj = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas li.np-it[data-id]')].map(li => { const n = li.querySelector('.np-it-abrir .tx .np-nat'); const tx = li.querySelector('.np-it-abrir .tx'); return { nat: n ? n.textContent + '|' + [...n.classList].filter(c => /^n-/.test(c)).join() + '|' + n.title : null, primeiro: n ? tx.firstElementChild === n : null, tit: tx.textContent }; }));
    const proc = tj.find(x => /Protocolar embargos/.test(x.tit)), sem = tj.find(x => /Enviar proposta ao Banco/.test(x.tit));
    if (proc && /^PROC\|n-proc\|Prazo processual/.test(proc.nat) && proc.primeiro && sem && sem.nat === null && tj.filter(x => x.nat).length === 6) ok(`tarja antes do título, com o nome completo na dica (${tj.filter(x => x.nat).map(x => x.nat.split('|')[0]).join(' · ')}); tarefa sem natureza fica sem tarja`); else falha('tarjas: ' + JSON.stringify(tj));
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', resp: '', natureza: 'ADM1' }); }); await pg.waitForTimeout(500);
    const f1 = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas li.np-it[data-id] .np-nat')].map(n => n.textContent));
    if (f1.length === 2 && f1.every(x => x === 'ADM 1')) ok('filtro por natureza (ADM 1): só as duas tarefas dessa natureza'); else falha('filtro natureza: ' + JSON.stringify(f1));
    await pg.click('#view-tarefas .np-chipf[aria-haspopup="dialog"]'); await pg.waitForTimeout(300);
    const ops = await pg.evaluate(() => [...document.querySelectorAll('.np-pop select')].map(x => [...x.options].map(o => o.textContent)).find(l => l.includes('Todas as naturezas')) || null);
    if (ops && ops.length === 7 && ops[1] === 'PROC · Prazo processual' && ops[6] === 'Sem natureza') ok('"Mais filtros" tem o seletor de natureza (5 naturezas + sem natureza)'); else falha('seletor natureza: ' + JSON.stringify(ops));
    await pg.keyboard.press('Escape'); await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', resp: '' }); }); await pg.waitForTimeout(400);
    await pg.click('#view-tarefas li.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(800);
    const pn = await pg.evaluate(() => { const p = document.querySelector('#view-tarefas .np-painel'); const props = {}; p.querySelectorAll('.np-props dt').forEach(dt => props[dt.textContent.trim()] = dt.nextElementSibling.textContent.trim()); return props['Natureza']; });
    if (/^PROC\s*Prazo processual$/.test(pn || '')) ok(`janela da tarefa: Natureza "${pn}"`); else falha('painel natureza: ' + pn);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    await pg.evaluate(() => window.PP_TAREFAS.nova({})); await pg.waitForSelector('#tf-nat', { timeout: 8000 });
    const v0 = await pg.inputValue('#tf-nat'); await pg.fill('#tf-tit', 'Contestação complexa'); await pg.dispatchEvent('#tf-tit', 'change'); await pg.waitForTimeout(400); const v1 = await pg.inputValue('#tf-nat');
    await pg.selectOption('#tf-nat', 'ADM2'); await pg.fill('#tf-tit', 'Expedir certidões'); await pg.dispatchEvent('#tf-tit', 'change'); await pg.waitForTimeout(400); const v2 = await pg.inputValue('#tf-nat');
    if (v0 === '' && v1 === 'PROC' && v2 === 'ADM2') ok('Nova tarefa: escolher o título traz a natureza padrão do tipo (PROC); depois que a pessoa escolhe outra à mão, o título não mexe mais'); else falha('formulário natureza: ' + JSON.stringify([v0, v1, v2]));
    const [rq] = await Promise.all([pg.waitForRequest(r => r.method() === 'POST' && /\/rest\/v1\/tarefas(\?|$)/.test(r.url()), { timeout: 8000 }), pg.click('#modalHost .modal-foot .btn.primary, #modalHost button:has-text("Criar tarefa")')]);
    const w = rq.postData() || ''; await pg.waitForTimeout(600);
    if (/"natureza":"ADM2"/.test(w)) ok('Criar tarefa grava a natureza escolhida (natureza: ADM2)'); else falha('gravar natureza: ' + w.slice(0, 400));
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + erros.join(' | '));
    await ctx.close(); }
  // ---------- 3e. prazo ideal e prazo fatal (04/12, parecer do coordenador jurídico e da controller) ----------
  rel.push('3e. prazo ideal e prazo fatal: duas datas no formulário, correção do fatal com motivo');
  { const { ctx, pg, erros } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', resp: '' }); }); await pg.waitForTimeout(500);
    await pg.evaluate(() => window.PP_TAREFAS.nova({})); await pg.waitForSelector('#tf-fatal', { timeout: 8000 });
    const fm = await pg.evaluate(() => ({ tipo: document.querySelector('#tf-fatal').type, rot: [...document.querySelectorAll('#modalHost label')].map(l => l.textContent.trim()).filter(t => /^Prazo/.test(t)), chave: !!document.querySelector('#modalHost .np-tf-sw') }));
    if (fm.tipo === 'date' && fm.rot.some(r => /^Prazo ideal/.test(r)) && fm.rot.some(r => /^Prazo fatal/.test(r)) && !fm.chave) ok('Nova tarefa: "Prazo ideal" e "Prazo fatal (se houver)" como datas, no lugar da chave "Prazo fatal"'); else falha('formulário duas datas: ' + JSON.stringify(fm));
    /* 09/12 (sócia): o título tem de ser um dos tipos de tarefa da lista */
    await pg.fill('#tf-tit', 'Tarefa com duas datas'); await pg.fill('#tf-prazo', dia(5)); await pg.click('#modalHost .modal-foot .btn.primary, #modalHost button:has-text("Criar tarefa")'); await pg.waitForTimeout(500);
    const fora = await pg.evaluate(() => ({ txt: document.querySelector('#modalHost')?.textContent || '', aberto: !!document.querySelector('#tf-tit'), ph: document.querySelector('#tf-tit')?.placeholder || '' }));
    if (fora.aberto && /Escolha uma tarefa da lista/.test(fora.txt) && fora.ph === 'Escolha na lista o que precisa ser feito') ok('título fora da lista: o formulário recusa ("Escolha uma tarefa da lista") e nada é gravado'); else falha('título fora da lista: ' + JSON.stringify({ ...fora, txt: fora.txt.slice(-200) }));
    await pg.fill('#tf-tit', 'contestacao complexa'); await pg.fill('#tf-fatal', dia(3)); await pg.click('#modalHost .modal-foot .btn.primary, #modalHost button:has-text("Criar tarefa")'); await pg.waitForTimeout(500);
    const er = await pg.evaluate(() => document.querySelector('#modalHost')?.textContent || ''); if (/prazo ideal não pode ficar depois do prazo fatal/.test(er)) ok('ideal depois do fatal: o formulário recusa ("O prazo ideal não pode ficar depois do prazo fatal")'); else falha('validação ideal x fatal: ' + er.slice(-300));
    await pg.fill('#tf-fatal', dia(8));
    const [rq] = await Promise.all([pg.waitForRequest(r => r.method() === 'POST' && /\/rest\/v1\/tarefas(\?|$)/.test(r.url()), { timeout: 8000 }), pg.click('#modalHost .modal-foot .btn.primary, #modalHost button:has-text("Criar tarefa")')]);
    const w = JSON.parse(rq.postData() || '{}'); await pg.waitForTimeout(600);
    if (w.prazo === dia(5) && w.fatal_em === dia(8) && w.prazo_fatal === true) ok('Criar tarefa grava prazo (ideal), fatal_em (fatal) e a marca de fatal'); else falha('gravar duas datas: ' + JSON.stringify(w).slice(0, 400));
    if (w.titulo === 'Contestação complexa') ok('título digitado sem acento vira o nome exato da lista ("Contestação complexa")'); else falha('título normalizado: ' + w.titulo);
    // corrigir o prazo fatal: ação própria, com motivo
    await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren()); await pg.click('#view-tarefas li.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(800);
    await pg.click('#view-tarefas .np-painel .np-p-pe button:has-text("Mais ações")'); await pg.waitForTimeout(300);
    const ma = await pg.evaluate(() => [...document.querySelectorAll('#np-pop button, #np-pop [role="menuitem"]')].map(x => x.textContent.trim()));
    if (ma.includes('Corrigir prazo fatal…')) ok('"Mais ações" da tarefa com fatal traz "Corrigir prazo fatal…"'); else falha('menu corrigir fatal: ' + JSON.stringify(ma));
    /* 09/12 (sócia, 15h06): a correção abre dentro do próprio detalhe, com a data e a caixa do motivo, sem outra janela */
    await pg.click('#np-pop :text("Corrigir prazo fatal…")'); await pg.waitForSelector('#view-tarefas .np-painel #np-tar-fatal:not([hidden]) #cf-nova', { timeout: 8000 });
    const semJanela = await pg.evaluate(() => ({ modal: !!document.querySelector('#modalHost .modal, #modalHost [role=dialog]'), link: document.querySelector('#view-tarefas .np-painel .np-tar-fatal-lnk')?.textContent || '' }));
    if (!semJanela.modal && semJanela.link === 'corrigir') ok('corrigir o prazo fatal abre a data e o motivo dentro do detalhe da tarefa (sem outra janela); ao lado da data há o atalho "corrigir"'); else falha('correção no detalhe: ' + JSON.stringify(semJanela));
    await pg.fill('#cf-nova', dia(1)); await pg.click('#cf-salvar'); await pg.waitForTimeout(400);
    const e2 = await pg.evaluate(() => document.querySelector('#cf-erro')?.textContent || ''); if (/Escreva o motivo da correção/.test(e2)) ok('sem motivo a correção não grava'); else falha('correção sem motivo: ' + e2.slice(-200));
    await pg.fill('#cf-motivo', 'Data lançada errada: a intimação é de outro dia.');
    const [r2] = await Promise.all([pg.waitForRequest(r => r.method() === 'PATCH' && /\/rest\/v1\/tarefas\?/.test(r.url()), { timeout: 8000 }), pg.click('#cf-salvar')]);
    const u = JSON.parse(r2.postData() || '{}'); await pg.waitForTimeout(500);
    if (u.fatal_em === dia(1) && /Data lançada errada/.test(u.motivo_fatal || '') && !('prazo' in u)) ok('correção grava só a data fatal nova e o motivo (o prazo ideal, anterior, não muda)'); else falha('gravar correção: ' + JSON.stringify(u));
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + erros.join(' | '));
    await ctx.close(); }
  // ---------- 4. filtros: chips = mesmo T.f; Mais filtros tem todos os seletores ----------
  rel.push('4. filtros (chips e "Mais filtros" alteram o mesmo estado da V2)');
  { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const chips = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-chipf')].map(c => c.textContent.replace(/\d+$/, '').trim()));
    if (['Abertas', 'Feitas', 'Todas', 'Fatais', 'Cadeias', 'Mais filtros'].every(x => chips.includes(x)) && !chips.includes('Minhas') && !chips.includes('Sem responsável')) ok(`chips: ${chips.join(' · ')}`); else falha('chips: ' + JSON.stringify(chips));
    await pg.click('#view-tarefas .np-chipf:has-text("Fatais")'); await pg.waitForTimeout(200);
    const f1 = await pg.evaluate(() => ({ f: window.PP_TAREFAS.filtroAtual(), n: document.querySelectorAll('#view-tarefas .np-it').length, esperado: window.PP_TAREFAS.lista().filter(t => (t.status === 'aberta' || t.status === 'em_andamento') && t.prazo_fatal).length }));
    if (f1.f.fatais === true && f1.n === f1.esperado) ok(`chip Fatais → T.f.fatais=true, ${f1.n} linhas (= filtro da V2)`); else falha('fatais: ' + JSON.stringify(f1));
    await pg.click('#view-tarefas .np-chipf:has-text("Fatais")'); await pg.selectOption('#view-tarefas [data-np-ver-de]', 'col-ana'); await pg.waitForTimeout(200);
    const f2 = await pg.evaluate(() => ({ resp: window.PP_TAREFAS.filtroAtual().resp, n: document.querySelectorAll('#view-tarefas .np-it').length }));
    if (f2.resp === 'col-ana' && f2.n === 4) ok('seletor "Ver tarefas de" → T.f.resp = meu colaborador (4 tarefas abertas)'); else falha('minhas: ' + JSON.stringify(f2));
    await pg.evaluate(() => window.PP_TAREFAS.filtro({})); await pg.waitForTimeout(150);
    await pg.click('#view-tarefas .np-chipf:has-text("Mais filtros")'); await pg.waitForTimeout(250);
    const mf = await pg.evaluate(() => ({ role: document.querySelector('#np-pop')?.getAttribute('role'), labels: [...document.querySelectorAll('#np-pop label')].map(l => l.textContent), statusOpts: [...document.querySelectorAll('#np-pop select')][0]?.options.length, focoDentro: !!document.activeElement.closest('#np-pop') }));
    if (mf.role === 'dialog' && ['Status', 'Núcleo', 'Cliente'].every(x => mf.labels.includes(x)) && !mf.labels.includes('Responsável') && mf.statusOpts === 6 && mf.focoDentro) ok(`Mais filtros (dialog): ${mf.labels.join(', ')}; status com as 6 opções da V2`); else falha('mais filtros: ' + JSON.stringify(mf));
    await pg.selectOption('#np-pop select >> nth=0', 'em_andamento'); await pg.waitForTimeout(250);
    const f3 = await pg.evaluate(() => ({ st: window.PP_TAREFAS.filtroAtual().status, n: document.querySelectorAll('#view-tarefas .np-it').length, extras: document.querySelector('#view-tarefas .np-chipf:has(.n)[aria-pressed="true"]')?.textContent }));
    if (f3.st === 'em_andamento' && f3.n === 1) ok('status "Só fazendo" pelo popover → T.f.status=em_andamento, 1 linha'); else falha('status: ' + JSON.stringify(f3));
    // mudanças consecutivas: o popover continua aberto, ancorado no chip novo, com foco dentro e resultados corretos
    const esperado = (f) => pg.evaluate((f) => window.PP_TAREFAS.lista().filter(t => (f.status === 'abertas' ? (t.status === 'aberta' || t.status === 'em_andamento') : f.status === 'todas' ? true : t.status === f.status) && (!f.resp || t.responsavel_id === f.resp) && (!f.nucleo || t.nucleo === f.nucleo) && (!f.cliente || t.cliente_id === f.cliente)).length, f);
    const passos = [['select >> nth=0', 'todas', { status: 'todas' }], ['select >> nth=1', 'juridico', { status: 'todas', nucleo: 'juridico' }], ['select >> nth=2', 'c1', { status: 'todas', nucleo: 'juridico', cliente: 'c1' }]];
    const seqOk = [];
    for (const [sel, val, f] of passos) { await pg.selectOption('#np-pop ' + sel, val); await pg.waitForTimeout(250); const st = await pg.evaluate(() => ({ pop: !!document.querySelector('#np-pop'), focoDentro: !!document.activeElement.closest('#np-pop'), ancora: document.querySelector('#view-tarefas .np-chipf[aria-haspopup="dialog"]')?.getAttribute('aria-expanded'), n: document.querySelectorAll('#view-tarefas .np-it:not(.np-it-feita)').length, f: window.PP_TAREFAS.filtroAtual(), popLeft: parseFloat(document.querySelector('#np-pop').style.left), chipRight: document.querySelector('#view-tarefas .np-chipf[aria-haspopup="dialog"]').getBoundingClientRect().right })); const esp = await esperado(f); seqOk.push({ sel, val, ok: st.pop && st.focoDentro && st.ancora === 'true' && st.n === esp && st.f.status === f.status && (st.f.resp || '') === (f.resp || '') && (st.f.nucleo || '') === (f.nucleo || '') && (st.f.cliente || '') === (f.cliente || ''), n: st.n, esp, st }); }
    if (seqOk.every(x => x.ok)) ok(`Mais filtros: 3 mudanças consecutivas (status → núcleo → cliente; o responsável saiu para o seletor "Ver tarefas de") com popover aberto, foco dentro, chip reancorado (aria-expanded) e contagens corretas (${seqOk.map(x => x.n).join('/')})`); else falha('ciclo Mais filtros: ' + JSON.stringify(seqOk.filter(x => !x.ok).map(x => ({ sel: x.sel, n: x.n, esp: x.esp, st: { pop: x.st.pop, foco: x.st.focoDentro, ancora: x.st.ancora, f: x.st.f } }))));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); const pf = await pg.evaluate(() => ({ pop: !!document.querySelector('#np-pop'), foco: document.activeElement.textContent.trim().slice(0, 12) })); if (!pf.pop && /Mais filtros/.test(pf.foco)) ok('Esc fecha o popover e devolve o foco ao chip (mesmo após re-render)'); else falha('esc popover: ' + JSON.stringify(pf));
    await ctx.close(); }
  // ---------- 5. quadro ----------
  rel.push('5. quadro (4 colunas da V2, régua, mover por teclado)');
  { const { ctx, pg, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.click(':is(#view-tarefas, #np-barra-vista) .np-seg button:has-text("Quadro")'); await pg.waitForTimeout(500);
    const q = await pg.evaluate(() => ({ cols: [...document.querySelectorAll('.np-colq h3 > span:first-child')].map(s => s.textContent), ns: [...document.querySelectorAll('.np-colq h3 .n')].map(s => +s.textContent), cards: document.querySelectorAll('.np-cardq').length, reguas: document.querySelectorAll('.np-cardq[class*="r-"]').length, por: document.querySelector('.np-colq h3 .por')?.textContent, vista: localStorage.getItem('np-tarefas-vista'), legado: localStorage.getItem('pp-tarefas-vista') }));
    const L = TAREFAS; const esperado = [L.filter(t => t.status === 'aberta').length, L.filter(t => t.status === 'em_andamento').length, L.filter(t => t.status === 'concluida' && Date.now() - new Date(t.concluida_em) < 8 * 86400000).length];
    if (JSON.stringify(q.cols) === JSON.stringify(['A fazer', 'Fazendo', 'Feitas (7 dias)']) && JSON.stringify(q.ns) === JSON.stringify(esperado) && q.reguas >= 3 && q.vista === 'quadro' && q.legado === 'kanban') ok(`quadro: colunas ${q.cols.join(' · ')} com ${q.ns.join('/')} cartões (= colunas e regras da V2 com tickets desativados); ${q.reguas} cartões com régua; contagem por responsável "${q.por}"; preferência gravada (e a legada pp-tarefas-vista=kanban)`); else falha('quadro: ' + JSON.stringify({ q, esperado }));
    await pg.click('.np-colq[data-st="aberta"] .np-cardq .np-ib'); await pg.waitForTimeout(250);
    const mv = await pg.evaluate(() => [...document.querySelectorAll('#np-pop [role="menuitem"]')].map(b => b.textContent.trim() + (b.disabled ? ' (desab.)' : '') + (b.classList.contains('atual') ? ' (atual)' : '')));
    if (mv.length === 3 && /A fazer \(atual\)/.test(mv[0]) && !mv.some(x => /Aguardando/.test(x))) ok(`"Mover para…" por teclado/popover (sem "Aguardando área", como a V2 com tickets desativados): ${mv.join(' · ')}`); else falha('mover: ' + JSON.stringify(mv));
    const antes = escritas.length; await pg.click('#np-pop [role="menuitem"]:nth-child(2)'); await pg.waitForTimeout(600);
    if (escritas.slice(antes).some(e => /PATCH \/rest\/v1\/tarefas\S* .*em_andamento/.test(e))) ok('mover para Fazendo → PATCH tarefas{status:em_andamento} (mesma regra do drop da V2)'); else falha('mover: ' + JSON.stringify(escritas.slice(antes)));
    // mover para "Feitas" não grava: abre o painel para concluir com nota (V2: abre a tela da tarefa)
    const antesF = escritas.length; await pg.click('.np-colq[data-st="aberta"] .np-cardq .np-ib'); await pg.waitForTimeout(200); await pg.click('#np-pop [role="menuitem"]:has-text("Feitas")'); await pg.waitForTimeout(500);
    const mf = await pg.evaluate(() => ({ painel: !document.querySelector('.np-painel').hidden, foco: document.activeElement.tagName })); if (!escritas.slice(antesF).filter(e => !/rpc\/tarefa_publicacoes_pendentes/.test(e)).length && mf.painel && mf.foco === 'TEXTAREA') ok('mover para Feitas → sem escrita; abre o painel com foco no andamento (equivalente ao openTarefa+foco da V2)'); else falha('mover feitas: ' + JSON.stringify({ mf, w: escritas.slice(antesF) }));
    await pg.screenshot({ path: path.join(OUT, 'v3-light-1440-quadro.png') });
    await ctx.close();
    // V2: arrastar de "A fazer" para "Fazendo" produz exatamente a mesma escrita
    const c2 = await contexto(b, { perfil: 'admin', casca: 'v2' }); await c2.pg.click('#view-tarefas .tabs .tab:has-text("Kanban")'); await c2.pg.waitForTimeout(500);
    const antesV2 = c2.escritas.length; await c2.pg.dragAndDrop('.kb-col[data-st="aberta"] .kb-card', '.kb-col[data-st="em_andamento"] .kb-body'); await c2.pg.waitForTimeout(600);
    const wV2 = c2.escritas.slice(antesV2).filter(e => /PATCH/.test(e)).map(e => e.replace(/id=eq\.[^ ]+/, 'id=eq.X'));
    const wV3 = escritas.filter(e => /PATCH \/rest\/v1\/tarefas\S* .*em_andamento/.test(e)).map(e => e.replace(/id=eq\.[^ ]+/, 'id=eq.X'));
    if (wV2.length === 1 && wV3.length >= 1 && wV2[0] === wV3[0]) ok(`V2 (arrastar) e V3.1 (Mover para…) geram a mesma escrita: ${wV2[0]}`); else falha('paridade kanban: ' + JSON.stringify({ wV2, wV3 }));
    const colsV2 = await c2.pg.evaluate(() => [...document.querySelectorAll('.kb-col')].map(c => c.dataset.st)); const colsV3 = ['aberta', 'em_andamento', 'concluida'];
    if (JSON.stringify(colsV2) === JSON.stringify(colsV3)) ok(`V2 e V3.1 com as mesmas colunas (${colsV2.join(', ')}): "Aguardando área" só existe com tickets ativos`); else falha('colunas V2 × V3.1: ' + JSON.stringify({ colsV2, colsV3 }));
    await c2.ctx.close(); }
  // ---------- 5b. quadro: equivalência completa com a V2 (tickets on/off, ida e volta, erro, só leitura) ----------
  rel.push('5b. quadro — equivalência com a V2 em todos os caminhos');
  { // tickets desativados: Fazendo → A fazer, mesma coluna, falha do banco
    const { ctx, pg, escritas, sim } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.click(':is(#view-tarefas, #np-barra-vista) .np-seg button:has-text("Quadro")'); await pg.waitForTimeout(500);
    const toastTxt = () => pg.evaluate(() => { const t = document.querySelector('#toast'); return t && !t.hidden ? t.textContent.trim() : ''; });
    let antes = escritas.length; await pg.click('.np-colq[data-st="em_andamento"] .np-cardq .np-ib'); await pg.waitForTimeout(200); await pg.click('#np-pop [role="menuitem"]:has-text("A fazer")'); await pg.waitForTimeout(600);
    if (escritas.slice(antes).some(e => /PATCH \/rest\/v1\/tarefas\S* .*"aberta"/.test(e))) ok('Fazendo → A fazer: PATCH tarefas{status:aberta} (volta, como o drop da V2)'); else falha('volta: ' + JSON.stringify(escritas.slice(antes)));
    antes = escritas.length; await pg.click('.np-colq[data-st="aberta"] .np-cardq .np-ib'); await pg.waitForTimeout(200); await pg.click('#np-pop [role="menuitem"]:has-text("A fazer")'); await pg.waitForTimeout(400);
    if (!escritas.slice(antes).length) ok('mover para a própria coluna: nenhuma escrita (t.status===k, como a V2)'); else falha('mesma coluna: ' + JSON.stringify(escritas.slice(antes)));
    sim.falharPatch = true; const antesCols = await pg.evaluate(() => [...document.querySelectorAll('.np-colq h3 .n')].map(n => n.textContent));
    antes = escritas.length; await pg.click('.np-colq[data-st="aberta"] .np-cardq .np-ib'); await pg.waitForTimeout(200); await pg.click('#np-pop [role="menuitem"]:has-text("Fazendo")'); await pg.waitForTimeout(600);
    const err = { toast: await toastTxt(), cols: await pg.evaluate(() => [...document.querySelectorAll('.np-colq h3 .n')].map(n => n.textContent)), w: escritas.slice(antes) };
    if (/falha simulada/.test(err.toast) && JSON.stringify(err.cols) === JSON.stringify(antesCols) && err.w.length === 1) ok(`erro do banco ao mover: toast com a mensagem ("${err.toast}"), nada recarregado, colunas intactas (mesmo tratamento da V2: toast(error.message); return)`); else falha('erro mover: ' + JSON.stringify({ err, antesCols }));
    sim.falharPatch = false; await ctx.close();
    // V2 com a mesma falha: mesmo toast
    const e2 = await contexto(b, { perfil: 'admin', casca: 'v2' }); await e2.pg.click('#view-tarefas .tabs .tab:has-text("Kanban")'); await e2.pg.waitForTimeout(500); e2.sim.falharPatch = true;
    await e2.pg.dragAndDrop('.kb-col[data-st="aberta"] .kb-card', '.kb-col[data-st="em_andamento"] .kb-body'); await e2.pg.waitForTimeout(600);
    const t2 = await e2.pg.evaluate(() => { const t = document.querySelector('#toast'); return t && !t.hidden ? t.textContent.trim() : ''; });
    if (t2 === err.toast) ok(`V2 e V3.1 reagem igual ao erro: "${t2}"`); else falha('erro V2 × V3: ' + JSON.stringify({ t2, v3: err.toast })); await e2.ctx.close();
    // só leitura: V3.1 não arrasta nem oferece "Mover para…"; nenhuma escrita
    const r3 = await contexto(b, { perfil: 'admin', casca: 'v3' }); await r3.pg.evaluate(() => { S.canWrite = false; render(); }); await r3.pg.waitForTimeout(300);
    await r3.pg.click(':is(#view-tarefas, #np-barra-vista) .np-seg button:has-text("Quadro")'); await r3.pg.waitForTimeout(400);
    const ro = await r3.pg.evaluate(() => ({ drag: [...document.querySelectorAll('.np-cardq')].every(c => c.getAttribute('draggable') === 'false'), n: document.querySelectorAll('.np-cardq').length }));
    const antesRO = r3.escritas.length; await r3.pg.click('.np-colq[data-st="aberta"] .np-cardq .np-ib'); await r3.pg.waitForTimeout(200);
    const itensRO = await r3.pg.evaluate(() => [...document.querySelectorAll('#np-pop [role="menuitem"]')].map(b => b.disabled)); await r3.pg.keyboard.press('Escape');
    if (ro.drag && ro.n > 0 && itensRO.length === 3 && itensRO.every(Boolean) && r3.escritas.length === antesRO) ok(`só leitura no quadro: ${ro.n} cartões sem arrastar, "Mover para…" todo desabilitado, nenhuma escrita (V2 depende do RLS para recusar; V3.1 recusa antes)`); else falha('readOnly quadro: ' + JSON.stringify({ ro, itensRO })); await r3.ctx.close();
    // tickets ATIVOS (constante ligada só em memória). Desde a versão do AI Studio (23/11) a casca nova não mostra tickets (desligados pela gestão em 05/11):
    // o quadro novo fica com 3 colunas; a casca antiga mantém as 4 colunas e as regras de ticket.
    const estadoQuadro = (pg, v3) => pg.evaluate((v3) => { const cols = [...document.querySelectorAll(v3 ? '.np-colq' : '.kb-col')]; return cols.map(c => c.dataset.st + ':' + c.querySelectorAll(v3 ? '.np-cardq' : '.kb-card').length); }, v3);
    const k3 = await contexto(b, { perfil: 'admin', casca: 'v3', tickets: true }); await k3.pg.click(':is(#view-tarefas, #np-barra-vista) .np-seg button:has-text("Quadro")'); await k3.pg.waitForTimeout(500);
    const k2 = await contexto(b, { perfil: 'admin', casca: 'v2', tickets: true }); await k2.pg.click('#view-tarefas .tabs .tab:has-text("Kanban")'); await k2.pg.waitForTimeout(500);
    const q3 = await estadoQuadro(k3.pg, true), q2 = await estadoQuadro(k2.pg, false);
    if (q3.length === 3 && !q3.some(x => /^aguardando/.test(x)) && q2.length === 4 && q2.some(x => x === 'aguardando:1')) ok(`tickets ligados: casca nova sem coluna de tickets (${q3.join(' · ')}); casca antiga com as 4 colunas (${q2.join(' · ')})`); else falha('tickets colunas: ' + JSON.stringify({ q3, q2 }));
    let a2 = k2.escritas.length; await k2.pg.dragAndDrop('.kb-col[data-st="aguardando"] .kb-card', '.kb-col[data-st="em_andamento"] .kb-body'); await k2.pg.waitForTimeout(400);
    const tk2 = await k2.pg.evaluate(() => { const t = document.querySelector('#toast'); return t && !t.hidden ? t.textContent.trim() : ''; });
    if (/Responda o ticket/.test(tk2) && k2.escritas.length === a2) ok(`casca antiga: cartão com ticket → "${tk2}", sem escrita`); else falha('ticket mover: ' + JSON.stringify({ tk2, w2: k2.escritas.slice(a2) }));
    a2 = k2.escritas.length; await k2.pg.dragAndDrop('.kb-col[data-st="aberta"] .kb-card', '.kb-col[data-st="aguardando"] .kb-body'); await k2.pg.waitForTimeout(400);
    const m2 = await k2.pg.evaluate(() => document.querySelector('#modalHost h2')?.textContent || ''); await k2.pg.evaluate(() => document.querySelector('#modalHost').replaceChildren());
    if (/^Abrir ticket/.test(m2) && k2.escritas.length === a2) ok('casca antiga: mover para Aguardando área abre "Abrir ticket", sem escrita direta'); else falha('aguardando: ' + JSON.stringify({ m2 }));
    await k3.ctx.close(); await k2.ctx.close(); }
  // ---------- 5c. concluir a única tarefa visível ----------
  rel.push('5c. concluir a última tarefa visível de um filtro/grupo');
  { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ status: 'abertas', cliente: 'c3', nucleo: 'acompanhamento_pj' }); }); await pg.waitForTimeout(300);
    const n0 = await pg.evaluate(() => document.querySelectorAll('.np-it[data-id]').length);
    await pg.click('.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(500); await pg.fill('.np-painel textarea', 'Reunião realizada.'); await pg.click('.np-p-pe .np-btn.pri'); await pg.waitForTimeout(900);
    const u = await pg.evaluate(() => ({ feita: !!document.querySelector('#view-tarefas .np-it-feita'), txt: document.querySelector('#view-tarefas .np-it-feita')?.textContent.trim() || '', reabrir: !!document.querySelector('#view-tarefas .np-it-feita button'), vazio: document.querySelector('#view-tarefas .np-vazio h3')?.textContent || '', linhas: document.querySelectorAll('#view-tarefas .np-it[data-id]:not(.np-it-feita)').length }));
    if (n0 === 1 && u.feita && u.reabrir && /feita · Reunião/.test(u.txt) && u.linhas === 0 && /Tudo feito/.test(u.vazio)) ok(`última tarefa do filtro concluída: faixa "feita · Reabrir" continua visível junto do estado vazio ("${u.vazio}")`); else falha('última tarefa: ' + JSON.stringify({ n0, u }));
    // Reabrir funciona a partir da faixa
    const antesR = (await pg.evaluate(() => 0)); await pg.click('#view-tarefas .np-it-feita button'); await pg.waitForTimeout(800);
    const v = await pg.evaluate(() => ({ linhas: document.querySelectorAll('#view-tarefas .np-it[data-id]:not(.np-it-feita)').length, feita: !!document.querySelector('#view-tarefas .np-it-feita') }));
    if (v.linhas === 1 && !v.feita) ok('Reabrir pela faixa devolve a tarefa à lista (mudarStatus(t,"aberta"))'); else falha('reabrir última: ' + JSON.stringify(v));
    await ctx.close(); }
  // ---------- 6. permissões e readOnly ----------
  rel.push('6. permissões (escopo restrito) e modo só leitura');
  { const { ctx, pg } = await contexto(b, { perfil: 'juridico', casca: 'v3' });
    const r = await pg.evaluate(() => { const esc = PP.escopoTarefas?.() || { tudo: true }; const chips = [...document.querySelectorAll('#view-tarefas .np-chipf')].map(c => c.textContent.replace(/\d+$/, '').trim()); const ids = [...document.querySelectorAll('.np-it[data-id]')].map(e => e.dataset.id); const L = window.PP_TAREFAS.lista(); const foraEscopo = ids.filter(id => { const t = L.find(x => x.id === id); return t.responsavel_id !== 'col-caio' && t.created_by !== 'u-jur' && !(esc.nucleos || []).includes(t.nucleo); }); return { esc, chips, n: ids.length, foraEscopo, nota: document.querySelector('#view-tarefas .np-filtros .np-rodape')?.textContent || '' }; });
    if (!r.esc.tudo && r.foraEscopo.length === 0 && r.n > 0) ok(`colaborador Jurídico: ${r.n} tarefas, todas dentro de escopoOk (${JSON.stringify(r.esc)})`); else falha('escopo: ' + JSON.stringify(r));
    await ctx.close();
    const c2 = await contexto(b, { perfil: 'admin', casca: 'v3' }); await c2.pg.evaluate(() => { S.canWrite = false; render(); }); await c2.pg.waitForTimeout(300);
    const ro = await c2.pg.evaluate(() => ({ checks: document.querySelectorAll('#view-tarefas .np-check').length, nova: !!document.querySelector(':is(#view-tarefas .np-tb-dir, #np-acao) .np-btn.pri'), drag: document.querySelector('.np-cardq')?.getAttribute('draggable') }));
    await c2.pg.click('#view-tarefas .np-it .np-it-abrir'); await c2.pg.waitForTimeout(400);
    const roP = await c2.pg.evaluate(() => [...document.querySelectorAll('.np-p-pe button')].map(b => b.textContent.trim()));
    if (ro.checks === 0 && !ro.nova && !roP.includes('Concluir') && !roP.includes('Registrar andamento') && roP.includes('Mais ações')) ok(`só leitura (readOnly): sem checks, sem Nova tarefa, painel sem Concluir/Registrar andamento (${roP.join(' · ')})`); else falha('readOnly: ' + JSON.stringify({ ro, roP }));
    await c2.ctx.close(); }
  // ---------- 7. teclado, ARIA, atalhos não disparam em campos ----------
  rel.push('7. teclado e ARIA');
  { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const a = await pg.evaluate(() => ({ listas: document.querySelectorAll('#view-tarefas ul.np-lst[role="list"]').length, li: document.querySelectorAll('#view-tarefas li.np-it').length, tab: document.querySelectorAll('#view-tarefas [role="tab"],#view-tarefas [role="tablist"]').length, pressed: [...document.querySelectorAll('.np-chipf')].every(c => /^(true|false)$/.test(c.getAttribute('aria-pressed'))), grp: [...document.querySelectorAll('.np-grp-h')].every(h => /^(true|false)$/.test(h.getAttribute('aria-expanded')) && document.getElementById(h.getAttribute('aria-controls'))), checksLabel: [...document.querySelectorAll('.np-check')].every(c => c.getAttribute('aria-label')), painelLabel: document.querySelector('.np-painel').getAttribute('aria-label'), status: document.querySelector('.np-resumo').getAttribute('role') }));
    if (a.listas >= 5 && a.li > 10 && a.tab === 0 && a.pressed && a.grp && a.checksLabel && a.painelLabel && a.status === 'status') ok(`ARIA: ${a.listas} listas com ${a.li} itens, chips aria-pressed, grupos aria-expanded/controls, checks rotulados, painel rotulado, resumo role=status; sem tab/tablist`); else falha('aria: ' + JSON.stringify(a));
    // Enter abre; Esc fecha e devolve o foco; "c" só fora de campos
    await pg.focus('.np-it[data-id] .np-it-abrir'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500);
    const k1 = await pg.evaluate(() => ({ aberto: !document.querySelector('.np-painel').hidden, foco: document.activeElement.getAttribute('aria-label') }));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    const k2 = await pg.evaluate(() => ({ fechado: document.querySelector('.np-painel').hidden, foco: document.activeElement.className }));
    if (k1.aberto && k1.foco === 'Fechar (Esc)' && k2.fechado && /np-it-abrir/.test(k2.foco)) ok('Enter abre o painel (foco no Fechar); Esc fecha e devolve o foco à linha'); else falha('teclado painel: ' + JSON.stringify({ k1, k2 }));
    await pg.focus('.np-it[data-id] .np-it-abrir'); await pg.keyboard.press('c'); await pg.waitForTimeout(400);
    const k3 = await pg.evaluate(() => ({ aberto: !document.querySelector('.np-painel').hidden, foco: document.activeElement.tagName })); if (k3.aberto && k3.foco === 'TEXTAREA') ok('"c" na linha focada abre o painel com foco no andamento (concluir com nota)'); else falha('atalho c: ' + JSON.stringify(k3));
    await pg.keyboard.type('c'); const k4 = await pg.evaluate(() => ({ v: document.querySelector('.np-painel textarea').value, painel1: document.querySelectorAll('.np-painel').length })); if (k4.v === 'c' && k4.painel1 === 1) ok('digitar "c" dentro do campo escreve no campo (atalho não dispara em formulários)'); else falha('atalho em campo: ' + JSON.stringify(k4));
    await pg.keyboard.press('Escape');
    // foco visível e Tab order dentro da toolbar
    await pg.focus('#view-tarefas .np-chipf'); const anel = await pg.evaluate(() => getComputedStyle(document.activeElement).boxShadow !== 'none'); if (anel) ok('anel de foco visível nos chips'); else falha('sem anel de foco');
    await ctx.close(); }
  // ---------- 8. contraste e toque ----------
  rel.push('8. contraste (≥ 4,5:1) e alvos de toque (≥ 44 px)');
  const lum = (c) => { const m = c.match(/-?\d*\.?\d+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const razao = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const tema of ['light', 'dark']) { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3', tema });
    await pg.click('.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(500);
    const pares = await pg.evaluate(() => { const rgb = (c) => { const n = c.match(/-?\d*\.?\d+/g).map(Number); if (/^color\(srgb/.test(c)) return { r: n[0] * 255, g: n[1] * 255, b: n[2] * 255, a: n.length > 3 ? n[3] : 1 }; return { r: n[0], g: n[1], b: n[2], a: n.length > 3 ? n[3] : 1 }; }; const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (!c || c === 'transparent') continue; const k = rgb(c); if (k.a >= 0.99) return `rgb(${Math.round(k.r)}, ${Math.round(k.g)}, ${Math.round(k.b)})`; } return getComputedStyle(document.body).backgroundColor; }; const cor = (sel, nome) => { const e = document.querySelector(sel); if (!e) return null; return { nome, fg: getComputedStyle(e).color, bg: fundo(e), px: parseFloat(getComputedStyle(e).fontSize) }; };
      return [cor('.np-resumo b', 'número do resumo'), cor('.np-resumo span', 'rótulo do resumo'), cor('.np-chipf[aria-pressed="true"]', 'chip ativo'), cor('.np-chipf[aria-pressed="false"]', 'chip inativo'), cor('.np-chipf .n', 'contagem do chip'), cor('.np-grp-h .t', 'cabeça de grupo'), cor('.np-grp.late .np-grp-h .t', 'cabeça Atrasadas'), cor('.np-grp-h .n', 'contagem do grupo'), cor('.np-it-prazo .d', 'prazo'), cor('.np-it-prazo.crit .d', 'prazo fatal'), cor('.np-it-prazo .h', 'hora'), cor('.np-it-abrir .tx', 'título da linha'), cor('.np-it-abrir .ctx', 'contexto da linha'), cor('.ctx .rel', 'relativo do prazo'), cor('.ctx .rel.crit', 'relativo crítico'), cor('.np-marca.crit', 'marca fatal'), cor('.np-marca.info', 'marca fazendo'), cor('.np-quem span', 'responsável'), cor('.np-quem b', 'iniciais'), cor('.np-rodape', 'rodapé'), cor('.np-painel h2', 'título do painel'), cor('.np-props dt', 'rótulo de prop'), cor('.np-props dd', 'valor de prop'), cor('.np-sec h3', 'título de seção'), cor('.np-trilha-p', 'trilha do painel'), cor('.np-btn.pri', 'botão primário'), cor('.np-btn.ghost', 'botão fantasma'), cor('.np-passos li small', 'sub dos passos')].filter(Boolean); });
    const hex2rgb = (h) => /^#/.test(h) ? 'rgb(' + [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ') + ')' : h;
    const ruins = pares.map(p => ({ ...p, r: razao(hex2rgb(p.fg), hex2rgb(p.bg)) })).filter(p => p.r < 4.5);
    if (!ruins.length) ok(`${tema}: ${pares.length} pares de texto ≥ 4,5:1 (mínimo ${Math.min(...pares.map(p => razao(hex2rgb(p.fg), hex2rgb(p.bg)))).toFixed(2)})`); else falha(`${tema}: contraste insuficiente: ` + ruins.map(p => `${p.nome} ${p.r.toFixed(2)}:1 (${p.fg} sobre ${p.bg})`).join('; '));
    await pg.screenshot({ path: path.join(OUT, `v3-${tema}-1440-painel.png`) }); await ctx.close(); }
  for (const [w, h, rotulo] of [[375, 812, 'celular'], [1024, 768, 'tablet']]) { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3', w, h, touch: true });
    const alvos = await pg.evaluate(() => { const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; return [...document.querySelectorAll('#view-tarefas button, #view-tarefas input, #view-tarefas .np-it')].filter(vis).map(e => { const r = e.getBoundingClientRect(); const chk = e.matches('.np-check') ? e.parentElement.getBoundingClientRect() : r; return { nome: e.className.split(' ')[0] + ':' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 14), w: Math.round(chk.width), h: Math.round(chk.height), icone: e.matches('.np-ib,.np-check') }; }); });
    const pequenos = alvos.filter(a => a.h < 44 || (a.icone && a.w < 44)); const sx = await pg.evaluate(() => document.documentElement.scrollWidth); if (sx > w) console.log('  largos: ' + await pg.evaluate((w) => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > w + 0.5 && e.getClientRects().length).slice(0, 12).map(e => e.tagName + '.' + String(e.className).slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().right)).join(' | '), w));
    if (!pequenos.length && sx <= w) ok(`${rotulo} ${w}px: ${alvos.length} alvos ≥ 44 px; sem rolagem horizontal (${sx}px)`); else falha(`${rotulo} ${w}px: alvos < 44: ` + pequenos.map(a => `${a.nome} ${a.w}×${a.h}`).join(', ') + ` sx=${sx}`);
    await pg.click('.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(500);
    const pm = await pg.evaluate(() => ({ modo: document.querySelector('.np-painel').dataset.modo, role: document.querySelector('.np-painel').getAttribute('role'), modal: document.querySelector('.np-painel').getAttribute('aria-modal'), w: Math.round(document.querySelector('.np-painel').getBoundingClientRect().width) }));
    if ((w === 375 && pm.modo === 'cheia' && pm.role === 'dialog' && pm.modal === 'true' && pm.w === 375) || (w === 1024 && pm.modo === 'centro' && pm.w <= 860)) ok(`${rotulo}: painel em modo ${pm.modo} (${pm.w}px${pm.role ? ', role=dialog aria-modal' : ''})`); else falha(`${rotulo} painel: ` + JSON.stringify(pm));
    await pg.screenshot({ path: path.join(OUT, `v3-light-${w}-painel.png`) }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.screenshot({ path: path.join(OUT, `v3-light-${w}-lista.png`) }); await ctx.close(); }
  // ---------- 8b. capturas nas quatro larguras e nos dois temas ----------
  rel.push('8b. capturas 375/768/1024/1440 × claro/escuro');
  for (const tema of ['light', 'dark']) for (const [w, h] of [[375, 812], [768, 1024], [1024, 768], [1440, 900]]) { const { ctx, pg, erros } = await contexto(b, { perfil: 'admin', casca: 'v3', w, h, tema, touch: w < 1024 });
    const sx = await pg.evaluate(() => document.documentElement.scrollWidth); await pg.screenshot({ path: path.join(OUT, `v3-${tema}-${w}-lista.png`) });
    if (w === 768) { const tb = await pg.evaluate(() => ({ h: document.querySelector('.np-toolbar').getBoundingClientRect().height, linha1: [...document.querySelectorAll('.np-toolbar > *')].map(e => e.className.split(' ')[0] + '@' + Math.round(e.getBoundingClientRect().top)) })); await pg.click('.np-it[data-id] .np-it-abrir'); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(OUT, `v3-${tema}-768-painel.png`) }); if (tema === 'light') ok(`768: toolbar ${Math.round(tb.h)} px (${tb.linha1.join(', ')})`); }
    if (sx <= w && !erros.length) ok(`${tema} ${w}px: sem rolagem horizontal, sem erros`); else falha(`${tema} ${w}px: sx=${sx} erros=${erros.join('|')}`); await ctx.close(); }
  { const c = await contexto(b, { perfil: 'admin', casca: 'v3', w: 375, h: 812, touch: true });
    const comp = await c.pg.evaluate(() => { const li = document.querySelector('.np-it'); const r = (s) => li.querySelector(s)?.getBoundingClientRect(); const pz = r('.np-it-prazo'), tx = r('.np-it-abrir .tx'), ctx = r('.np-it-abrir .ctx'), dir = r('.np-it-dir'); return { prazoTop: Math.round(pz.top), tituloTop: Math.round(tx.top), ctxTop: Math.round(ctx.top), tituloW: Math.round(tx.width), dirTop: Math.round(dir.top), relNoPrazo: getComputedStyle(li.querySelector('.np-it-prazo .r')).display, relNoCtx: li.querySelector('.ctx .rel') ? getComputedStyle(li.querySelector('.ctx .rel')).display : 'none', nome: getComputedStyle(li.querySelector('.np-quem span')).display, linhas: Math.round(tx.height / parseFloat(getComputedStyle(li.querySelector('.np-it-abrir .tx')).lineHeight)) }; });
    if (comp.prazoTop < comp.tituloTop && comp.tituloTop < comp.ctxTop && comp.dirTop > comp.ctxTop && comp.tituloW >= 280 && comp.relNoPrazo !== 'none' && comp.relNoCtx === 'none' && comp.nome === 'none') ok(`375: composição em três faixas — prazo + relativo (${comp.relNoPrazo}) na 1ª, título com ${comp.tituloW}px (${comp.linhas} linha(s)) e contexto na 2ª, marcas/iniciais na 3ª (Fase 3: faixa própria, sem disputar espaço com o prazo)`); else falha('composição 375: ' + JSON.stringify(comp));
    await c.ctx.close(); }
  // ---------- 9. persistência e V2 intacta ----------
  rel.push('9. persistência (grupos, vista) e V2 intacta sem a chave');
  { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.click('.np-grp[data-g="d15"] .np-grp-h'); await pg.waitForTimeout(200); await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction(() => window.PP_TAREFAS && document.querySelector('#view-tarefas .np-grp'), null, { timeout: 20000 }); await pg.waitForTimeout(400);
    const p = await pg.evaluate(() => ({ d15: document.querySelector('.np-grp[data-g="d15"]').dataset.aberto, inert: document.querySelector('.np-grp[data-g="d15"] .np-grp-c').hasAttribute('inert'), ls: localStorage.getItem('np-tarefas-grupos') }));
    if (p.d15 === '0' && p.inert && /d15/.test(p.ls)) ok('grupo recolhido persiste após recarregar (np-tarefas-grupos) e fica inert'); else falha('persistência grupos: ' + JSON.stringify(p));
    await ctx.close();
    const c2 = await contexto(b, { perfil: 'admin', casca: 'v2' });
    const v2 = await c2.pg.evaluate(() => ({ head: !!document.querySelector('#view-tarefas .head'), kpis: document.querySelectorAll('#view-tarefas .kpis .kpi').length, np: document.querySelectorAll('#view-tarefas [class^="np-"]').length, rows: document.querySelectorAll('#view-tarefas .card.list .row').length }));
    if (v2.head && v2.kpis === 6 && v2.np === 0 && v2.rows > 0) ok(`sem a chave: V2 intacta (.head, 6 KPIs, ${v2.rows} linhas, 0 elementos np-*)`); else falha('V2: ' + JSON.stringify(v2));
    await c2.pg.screenshot({ path: path.join(OUT, 'v2-light-1440-lista.png') }); await c2.ctx.close();
    for (const [w, h] of [[375, 812], [768, 1024], [1024, 768]]) { const c3 = await contexto(b, { perfil: 'admin', casca: 'v2', w, h }); await c3.pg.screenshot({ path: path.join(OUT, `v2-light-${w}-lista.png`) }); await c3.ctx.close(); }
    for (const w of [375, 768, 1024, 1440]) { const c5 = await contexto(b, { perfil: 'admin', casca: 'v2', w, h: w === 375 ? 812 : w === 768 ? 1024 : w === 1024 ? 768 : 900, tema: 'dark' }); await c5.pg.screenshot({ path: path.join(OUT, `v2-dark-${w}-lista.png`) }); await c5.ctx.close(); }
    const c4 = await contexto(b, { perfil: 'admin', casca: 'v3', reduz: true }); const rm = await c4.pg.evaluate(() => getComputedStyle(document.querySelector('.np-grp-c')).transitionDuration); if (parseFloat(rm) < 0.01) ok('prefers-reduced-motion: grupos sem transição (' + rm + ')'); else falha('reduced motion: ' + rm); await c4.ctx.close(); }
  // ---------- carga leve e "minhas" por padrão ----------
  rel.push('carga leve (30 dias) e tela abrindo nas próprias tarefas');
  { const { ctx, pg, erros } = await contexto(b, { perfil: 'admin', casca: 'v3', minhas: true });
    const a = await pg.evaluate(() => { const L = window.PP_TAREFAS.lista(); const sv = document.querySelector('#view-tarefas [data-np-ver-de]'); return { resp: window.PP_TAREFAS.filtroAtual().resp, linhas: document.querySelectorAll('#view-tarefas .np-it').length, minhasAb: L.filter(t => t.responsavel_id === 'col-ana' && (t.status === 'aberta' || t.status === 'em_andamento')).length, antigaCarregada: L.some(t => t.titulo === 'Parecer antigo já entregue'), ops: sv ? [...sv.options].map(o => o.textContent) : null, resumo: document.querySelector('#view-tarefas .np-resumo')?.textContent.replace(/\s+/g, ' ') }; });
    if (a.resp === 'col-ana' && a.linhas === a.minhasAb && a.linhas > 0) ok(`admin abre vendo só as suas (${a.linhas} abertas); resumo: ${a.resumo}`); else falha('padrão minhas: ' + JSON.stringify(a));
    if (a.ops && /^Minhas tarefas \(\d+\)$/.test(a.ops[0]) && a.ops.some(o => /^Caio Teste \(\d+\)$/.test(o)) && !a.ops.some(o => /Toda a equipe/.test(o))) ok('seletor "Ver tarefas de": ' + a.ops.join(' · ')); else falha('seletor: ' + JSON.stringify(a.ops));
    if (!a.antigaCarregada) ok('fechada há 90 dias não vem na carga inicial'); else falha('tarefa antiga veio na carga inicial');
    await pg.selectOption('#view-tarefas [data-np-ver-de]', 'col-caio'); await pg.waitForTimeout(200);
    const c = await pg.evaluate(() => ({ resp: window.PP_TAREFAS.filtroAtual().resp, linhas: document.querySelectorAll('#view-tarefas .np-it').length, esperado: window.PP_TAREFAS.lista().filter(t => t.responsavel_id === 'col-caio' && (t.status === 'aberta' || t.status === 'em_andamento')).length }));
    if (c.resp === 'col-caio' && c.linhas === c.esperado && c.linhas > 0) ok(`trocar a pessoa mostra as tarefas dela (${c.linhas})`); else falha('trocar pessoa: ' + JSON.stringify(c));
    await pg.selectOption('#view-tarefas [data-np-ver-de]', 'col-ana'); await pg.click('#view-tarefas .np-chipf:has-text("Feitas")'); await pg.waitForTimeout(250);
    const f = await pg.evaluate(() => ({ botao: !!document.querySelector('#view-tarefas [data-np-anteriores]'), aviso: document.querySelector('#view-tarefas [data-np-anteriores]')?.parentElement.textContent }));
    if (f.botao && /últimos 30 dias/.test(f.aviso)) ok('Feitas: aviso da janela e botão "Carregar anteriores"'); else falha('feitas: ' + JSON.stringify(f));
    await pg.click('#view-tarefas [data-np-anteriores]'); await pg.waitForTimeout(500);
    const g = await pg.evaluate(() => ({ botao: !!document.querySelector('#view-tarefas [data-np-anteriores]'), antiga: window.PP_TAREFAS.lista().some(t => t.titulo === 'Parecer antigo já entregue') }));
    if (!g.botao && g.antiga) ok('Carregar anteriores traz o histórico da pessoa e o botão some'); else falha('anteriores: ' + JSON.stringify(g));
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + JSON.stringify(erros));
    await ctx.close(); }
  { const { ctx, pg } = await contexto(b, { perfil: 'juridico', casca: 'v3', minhas: true });
    const j = await pg.evaluate(() => ({ seletor: !!document.querySelector('#view-tarefas [data-np-ver-de]'), resp: window.PP_TAREFAS.filtroAtual().resp, so: document.querySelector('#view-tarefas .np-toolbar')?.textContent.includes('Só as suas') }));
    if (!j.seletor && j.resp === 'col-caio' && j.so) ok('perfil sem permissão de equipe: sem seletor, "Só as suas", abrindo nas tarefas em que é o responsável'); else falha('perfil comum: ' + JSON.stringify(j));
    await ctx.close(); }
  // ---------- 14/12 (sócia): tarefa aberta para outra pessoa ----------
  rel.push('tarefa aberta para outra pessoa: fora da lista de quem abriu, filtro "Abri para outros", Registrar andamento não conclui; quem abriu não conclui (15/12) e a administradora conclui com confirmação');
  { const c0 = await contexto(b, { perfil: 'juridico', casca: 'v3', minhas: true });
    const semChip = await c0.pg.evaluate(() => !document.querySelector('#view-tarefas [data-np-pedidas]'));
    if (semChip) ok('sem tarefa aberta para outros, o filtro "Abri para outros" não aparece'); else falha('chip apareceu sem tarefas');
    await c0.ctx.close(); }
  { // Caio (colaborador, sem permissão de equipe) abriu as duas tarefas abertas da Maria Eduarda (troca feita na fixture, só em memória do laboratório)
    const alvoFx = TAREFAS.filter(t => t.responsavel_id === 'col-maria' && (t.status === 'aberta' || t.status === 'em_andamento')); alvoFx.forEach(t => { t.created_by = 'u-jur'; });
    const pre = { ids: alvoFx.map(t => t.id) };
    const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'juridico', casca: 'v3', minhas: true });
    const a = await pg.evaluate((ids) => { const vis = [...document.querySelectorAll('#view-tarefas .np-it[data-id]')].map(e => e.dataset.id); const L = window.PP_TAREFAS.lista(); const chip = document.querySelector('#view-tarefas [data-np-pedidas]'); return { resp: window.PP_TAREFAS.filtroAtual().resp, linhas: vis.length, minhas: L.filter(t => t.responsavel_id === 'col-caio' && (t.status === 'aberta' || t.status === 'em_andamento')).length, vazou: vis.filter(id => ids.includes(id)).length, chip: chip ? chip.textContent.replace(/\s+/g, ' ').trim() : null, resumo: document.querySelector('#view-tarefas .np-resumo')?.textContent.replace(/\s+/g, ' ') }; }, pre.ids);
    if (pre.ids.length === 2 && a.resp === 'col-caio' && a.linhas === a.minhas && a.linhas > 0 && a.vazou === 0) ok(`quem abriu vê só as tarefas em que é responsável (${a.linhas}); as 2 que abriu para a colega ficam fora da lista e dos números: ${a.resumo}`); else falha('lista de quem abriu: ' + JSON.stringify({ pre, a }));
    if (a.chip && /^Abri para outros\s*2$/.test(a.chip)) ok('filtro "Abri para outros" aparece com a contagem: ' + a.chip); else falha('chip: ' + JSON.stringify(a.chip));
    await pg.click('#view-tarefas [data-np-pedidas]'); await pg.waitForTimeout(250);
    const c = await pg.evaluate((ids) => { const vis = [...document.querySelectorAll('#view-tarefas .np-it[data-id]')].map(e => e.dataset.id); return { linhas: vis.length, so: vis.every(id => ids.includes(id)), quem: [...document.querySelectorAll('#view-tarefas .np-it .np-quem')].map(e => e.getAttribute('title') || e.textContent.trim()), f: window.PP_TAREFAS.filtroAtual() }; }, pre.ids);
    if (c.linhas === 2 && c.so && c.f.pedidas === true && c.f.resp === 'col-caio') ok('o filtro mostra só as 2 tarefas abertas para a colega, com o nome dela na linha'); else falha('filtro pedidas: ' + JSON.stringify(c));
    // abre uma delas: aviso no painel, Registrar andamento só registra, Concluir fica travado para quem abriu (15/12, sócia)
    await pg.click(`#view-tarefas .np-it[data-id="${pre.ids[0]}"] .np-it-abrir`); await pg.waitForTimeout(700);
    const pn = await pg.evaluate(() => ({ nota: document.querySelector('#view-tarefas .np-painel [data-np-nota-pedida]')?.textContent || null }));
    if (pn.nota && /Você abriu esta tarefa para Maria Eduarda Teste/.test(pn.nota) && /Só Maria Eduarda Teste conclui; Registrar andamento grava o seu recado\./.test(pn.nota) && !/para os dois/.test(pn.nota)) ok('painel avisa quem abriu: ' + pn.nota); else falha('aviso no painel: ' + JSON.stringify(pn));
    await pg.fill('#view-tarefas .np-painel textarea', 'Segue a inicial para conferência.'); await pg.waitForTimeout(100);
    const trava = await pg.evaluate(() => { const b = document.querySelector('#view-tarefas .np-painel .np-p-pe .np-btn.pri'); return { desab: b.disabled, title: b.title }; });
    if (trava.desab && /só Maria Eduarda Teste conclui/.test(trava.title) && /Registrar andamento/.test(trava.title)) ok('quem abriu a tarefa para outra pessoa não conclui: Concluir fica desabilitado mesmo com o andamento escrito (“' + trava.title + '”)'); else falha('trava do Concluir: ' + JSON.stringify(trava));
    let antes = escritas.length; await pg.click('#view-tarefas .np-painel .np-p-pe button:has-text("Registrar andamento")'); await pg.waitForTimeout(1800); /* recarrega a lista e reabre o painel */
    const novF = escritas.slice(antes); const stF = await pg.evaluate((id) => window.PP_TAREFAS.lista().find(t => t.id === id)?.status, pre.ids[0]);
    if (novF.some(x => /POST \/rest\/v1\/tarefa_eventos/.test(x)) && !novF.some(x => /PATCH \/rest\/v1\/tarefas/.test(x)) && stF === 'aberta') ok('Registrar andamento grava o recado no histórico e não muda o estado da tarefa'); else falha('Registrar andamento: ' + JSON.stringify({ novF, stF }));
    // as outras portas de conclusão também recusam: o atalho da lista (concluirComNota) e “Passar para… concluindo a minha parte”
    antes = escritas.length; const porta = await pg.evaluate((id) => { const t = window.PP_TAREFAS.lista().find(x => x.id === id); window.PP_TAREFAS.concluirComNota(t); return { modal: !!document.querySelector('#modalHost .modal'), dlg: !!document.querySelector('.np-confirm-dlg'), aviso: [...document.querySelectorAll('.toast, .np-toast, [role="status"], [role="alert"]')].map(e => e.textContent).join(' | ') }; }, pre.ids[0]); await pg.waitForTimeout(300);
    if (!porta.modal && !porta.dlg && /só Maria Eduarda Teste conclui/.test(porta.aviso) && !escritas.slice(antes).some(x => /PATCH \/rest\/v1\/tarefas/.test(x))) ok('concluir pelo atalho da lista também é recusado, com a mesma explicação; nada é gravado'); else falha('atalho da lista: ' + JSON.stringify({ porta, esc: escritas.slice(antes) }));
    if (!erros.length) ok('sem erros de página'); else falha('erros: ' + JSON.stringify(erros));
    await ctx.close();
    // administradora que abriu a tarefa para outra pessoa: continua podendo concluir, com a confirmação
    alvoFx.forEach(t => { t.created_by = 'u-admin'; });
    { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
      await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), pre.ids[0]); await pg.waitForTimeout(900);
      const pa = await pg.evaluate(() => ({ nota: document.querySelector('#view-tarefas .np-painel [data-np-nota-pedida]')?.textContent || null, reg: document.querySelector('#view-tarefas .np-painel .np-sec .np-rodape')?.textContent || '', desab: document.querySelector('#view-tarefas .np-painel .np-p-pe .np-btn.pri')?.disabled }));
      if (pa.nota && /Concluir encerra a tarefa para os dois/.test(pa.nota) && pa.desab === true) ok('administradora: aviso de que Concluir encerra para os dois; Concluir espera o andamento dela (o registro de outra pessoa não libera)'); else falha('admin (aviso): ' + JSON.stringify(pa));
      await pg.fill('#view-tarefas .np-painel textarea', 'Tudo certo.'); await pg.waitForTimeout(100);
      let antes = escritas.length; await pg.click('#view-tarefas .np-painel .np-p-pe .np-btn.pri'); await pg.waitForTimeout(350);
      const dlg = await pg.evaluate(() => { const d = document.querySelector('.np-confirm-dlg'); return d ? { titulo: d.querySelector('h2')?.textContent, txt: d.querySelector('.np-confirm-txt')?.textContent, botoes: [...d.querySelectorAll('.np-alert-f button')].map(x => x.textContent) } : null; });
      if (dlg && dlg.titulo === 'Concluir a tarefa de Maria Eduarda Teste?' && /encerra a tarefa para Maria Eduarda Teste também/.test(dlg.txt) && /use Registrar andamento/.test(dlg.txt) && dlg.botoes.join('|') === 'Voltar|Concluir mesmo assim') ok('administradora: Concluir pede confirmação: "' + dlg.titulo + '" (' + dlg.botoes.join(' / ') + ')'); else falha('confirmação: ' + JSON.stringify(dlg));
      await pg.click('.np-confirm-dlg .np-alert-f button:has-text("Voltar")'); await pg.waitForTimeout(350);
      const volta = await pg.evaluate(() => ({ dlg: !!document.querySelector('.np-confirm-dlg'), painel: !document.querySelector('#view-tarefas .np-painel')?.hidden }));
      if (!volta.dlg && volta.painel && !escritas.slice(antes).some(x => /PATCH \/rest\/v1\/tarefas/.test(x))) ok('Voltar: nada é gravado e o painel continua aberto'); else falha('voltar: ' + JSON.stringify({ volta, esc: escritas.slice(antes) }));
      antes = escritas.length; await pg.click('#view-tarefas .np-painel .np-p-pe .np-btn.pri'); await pg.waitForTimeout(350); await pg.click('.np-confirm-dlg .np-alert-f button:has-text("Concluir mesmo assim")'); await pg.waitForTimeout(900);
      if (escritas.slice(antes).some(x => new RegExp('PATCH /rest/v1/tarefas\\?id=eq\\.' + pre.ids[0]).test(x) && /concluida/.test(x))) ok('Concluir mesmo assim: grava a conclusão da tarefa'); else falha('concluir confirmado: ' + JSON.stringify(escritas.slice(antes)));
      if (!erros.length) ok('sem erros de página (administradora)'); else falha('erros: ' + JSON.stringify(erros));
      await ctx.close(); }
    alvoFx.forEach(t => { t.created_by = 'u-eulalia'; }); }
  // responsável concluindo a própria tarefa (aberta por outra pessoa): sem confirmação
  { const { ctx, pg, escritas } = await contexto(b, { perfil: 'juridico', casca: 'v3', minhas: true });
    const id = await pg.evaluate(() => window.PP_TAREFAS.lista().find(t => t.responsavel_id === 'col-caio' && t.status === 'aberta' && !t.cadeia_id && t.etapa_codigo == null)?.id);
    await pg.click(`#view-tarefas .np-it[data-id="${id}"] .np-it-abrir`); await pg.waitForTimeout(700);
    const semNota = await pg.evaluate(() => !document.querySelector('#view-tarefas .np-painel [data-np-nota-pedida]'));
    /* 15/12: o andamento que já existe nesta tarefa é do próprio Caio (fixture) → Concluir já vem liberado, com o aviso de que o registro é dele */
    const proprio = await pg.evaluate(() => ({ desab: document.querySelector('#view-tarefas .np-painel .np-p-pe .np-btn.pri').disabled, nota: [...document.querySelectorAll('#view-tarefas .np-painel .np-rodape')].map(e => e.textContent).find(x => /Já há|Concluir exige/.test(x)) || '' }));
    if (proprio.desab === false && /Já há andamento seu registrado/.test(proprio.nota)) ok('quem já registrou o próprio andamento conclui direto: “' + proprio.nota + '”'); else falha('registro próprio: ' + JSON.stringify(proprio));
    await pg.fill('#view-tarefas .np-painel textarea', 'Feito pelo responsável.'); await pg.waitForTimeout(100);
    const antes = escritas.length; await pg.click('#view-tarefas .np-painel .np-p-pe .np-btn.pri'); await pg.waitForTimeout(700);
    const dlg = await pg.evaluate(() => !!document.querySelector('.np-confirm-dlg'));
    if (semNota && !dlg && escritas.slice(antes).some(x => /PATCH \/rest\/v1\/tarefas/.test(x) && /concluida/.test(x))) ok('responsável conclui a própria tarefa sem confirmação nem aviso'); else falha('responsável: ' + JSON.stringify({ semNota, dlg, esc: escritas.slice(antes) }));
    await ctx.close(); }
  // ---------- 15/12 (sócia, 17h02): embaixo de "Andamento" só o que alguém escreveu; linhas do sistema em "Ver registro da tarefa" ----------
  rel.push('Andamento: só o que foi escrito na tarefa; linhas do sistema recolhidas em "Ver registro da tarefa (N)"');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const ids = await pg.evaluate(() => { const L = window.PP_TAREFAS.lista().filter(t => t.status === 'aberta' || t.status === 'em_andamento'); return { com: L.find(t => !t.cadeia_id && t.etapa_codigo == null).id, sem: L.find(t => t.cadeia_id).id }; });
    const ler = () => pg.evaluate(() => { const p = document.querySelector('#view-tarefas .np-painel'); const sec = [...p.querySelectorAll('.np-sec')].find(s => s.querySelector('h3')?.textContent === 'Andamento'); const d = sec.querySelector('details.np-tar-reg'); const vis = (e) => !!e && e.checkVisibility(); /* dentro de <details> fechado o conteúdo existe mas não é desenhado */
      return { escritos: [...sec.querySelectorAll('.np-tar-escritos li')].map(li => li.textContent.replace(/\s+/g, ' ').slice(0, 90)), semEscritos: sec.querySelector('.np-tar-sem-escritos')?.textContent || null, resumo: d?.querySelector('summary')?.textContent || null, aberto: !!d?.open, regVis: [...(d?.querySelectorAll('.tl li') || [])].filter(vis).length, reg: [...(d?.querySelectorAll('.tl li') || [])].map(li => li.textContent.replace(/\s+/g, ' ').slice(0, 220)) }; });
    await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), ids.com); await pg.waitForTimeout(900); const a1 = await ler();
    if (a1.escritos.length === 1 && /Caio Teste/.test(a1.escritos[0]) && /Minuta pronta; falta a guia\./.test(a1.escritos[0]) && a1.resumo === 'Ver registro da tarefa (3)' && !a1.aberto && a1.regVis === 0) ok('embaixo de "Andamento" aparece só o andamento escrito na tarefa; abertura, mudança de prazo e nota automática de carga em lote ficam recolhidas: “' + a1.resumo + '”'); else falha('andamento (resumo): ' + JSON.stringify(a1));
    await pg.screenshot({ path: path.join(OUT, 'tarefa-andamento-recolhido.png') });
    const n0 = escritas.length; await pg.click('#view-tarefas .np-painel details.np-tar-reg > summary'); await pg.waitForTimeout(250); const a2 = await ler();
    if (a2.aberto && a2.regVis === 3 && a2.reg.some(x => /abriu a tarefa para Caio Teste/.test(x)) && a2.reg.some(x => /de 10\/12\/2026 para 14\/12\/2026/.test(x) && /Data ajustada para a data do compromisso no ADVBox\./.test(x)) && a2.reg.some(x => /Retirada em lote em 06\/12\/2026/.test(x)) && a2.escritos.length === 1 && escritas.length === n0) ok('um clique abre o registro da tarefa: quem abriu, a mudança de prazo com o motivo e a nota automática; nada é gravado'); else falha('andamento (registro aberto): ' + JSON.stringify(a2));
    await pg.screenshot({ path: path.join(OUT, 'tarefa-andamento-registro.png') });
    await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), ids.sem); await pg.waitForTimeout(900); const a3 = await ler();
    if (!a3.escritos.length && /Nenhum andamento escrito nesta tarefa ainda\./.test(a3.semEscritos || '') && a3.resumo === 'Ver registro da tarefa (1)' && !a3.aberto) ok('tarefa sem nenhum andamento escrito: avisa que não há andamento e mantém o registro a um clique'); else falha('andamento (sem escritos): ' + JSON.stringify(a3));
    if (!erros.length) ok('sem erros de página (andamento)'); else falha('erros: ' + JSON.stringify(erros));
    await ctx.close(); }
  // ---------- 15/12 (sócia): tarefa só de cliente (sem processo) mostra o histórico do cliente ----------
  rel.push('tarefa sem processo: "Histórico do cliente" no detalhe, com o histórico completo; só para quem tem Clientes ou Jurídico');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'juridico', casca: 'v3' }); histCli.length = 0;
    const alvo = await pg.evaluate(() => { const L = window.PP_TAREFAS.lista(); const t = L.find(x => x.cliente_id && !x.processo_id && !x.cadeia_id && (x.status === 'aberta' || x.status === 'em_andamento') && L.filter(y => y.cliente_id === x.cliente_id).length > 1); const s = L.find(x => !x.cliente_id && (x.status === 'aberta' || x.status === 'em_andamento')); return { id: t.id, cid: t.cliente_id, n: L.filter(y => y.cliente_id === t.cliente_id && y.id !== t.id && y.status !== 'cancelada').length, sem: s ? s.id : null }; });
    const n0 = escritas.length; await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), alvo.id); await pg.waitForTimeout(900);
    const hc0 = await pg.evaluate(() => { const d = document.querySelector('#view-tarefas .np-painel .np-tar-hist-cli details'); return d ? { aberto: d.open, resumo: d.querySelector('summary').textContent, antesDoAndamento: !!(d.compareDocumentPosition([...document.querySelectorAll('#view-tarefas .np-painel .np-sec h3')].find(h => h.textContent === 'Andamento')) & Node.DOCUMENT_POSITION_FOLLOWING) } : null; });
    if (hc0 && !hc0.aberto && /^Histórico do cliente/.test(hc0.resumo) && /1 anotação/.test(hc0.resumo) && /(aberta|concluída)/.test(hc0.resumo) && hc0.antesDoAndamento) ok('tarefa sem processo: o detalhe traz “Histórico do cliente”, recolhido, com a contagem (' + hc0.resumo.replace('Histórico do cliente', '').trim() + ')'); else falha('histórico do cliente (cabeçalho): ' + JSON.stringify(hc0));
    await pg.click('#view-tarefas .np-painel .np-tar-hist-cli summary'); await pg.waitForTimeout(250); await pg.click('#view-tarefas .np-painel .np-tar-hist-cli .np-tp-h-f button.lnk'); await pg.waitForTimeout(500);
    const hc1 = await pg.evaluate(() => { const h = document.querySelector('#view-tarefas .np-painel .np-tar-hist-cli'); return { cab: h.querySelector('.np-tp-fd .np-tp-h-r')?.textContent || '', rod: [...h.querySelectorAll('.np-tp-h-f .lnk')].map(x => x.textContent),
      itens: [...h.querySelectorAll('.np-tp-fd-i')].map(li => ({ c: li.querySelector('.np-tp-fd-c').textContent, p: li.querySelector('p')?.textContent || '', pr: li.querySelector('.np-tp-fd-pr')?.textContent || '', alvo: li.querySelector('.np-tp-fd-t')?.target ?? null, anx: li.querySelector('.np-tp-fd-a')?.textContent || '', cortado: (() => { const e = li.querySelector('p'); return !!e && e.scrollHeight > e.clientHeight + 1; })() })), sx: h.scrollWidth > h.clientWidth + 1, txt: h.textContent }; });
    { const neg = hc1.itens.find(x => /atualizou a negociação/.test(x.c)), and = hc1.itens.find(x => /registrou andamento em/.test(x.c)), dec = hc1.itens.find(x => /anotou no dossiê do cliente/.test(x.c)), abr = hc1.itens.filter(x => /abriu a tarefa/.test(x.c));
      /* 15/12 (13h59): só aberturas de tarefa e o que alguém escreveu; a atualização de negociação fica nas movimentações */
      if (/^Histórico completo · \d+ registros?, do mais novo para o mais antigo$/.test(hc1.cab) && !neg && and && and.p.length > 500 && !and.cortado && and.pr === '1000001-11.2026.8.26.0196' && and.alvo === '' && /^1 anexo · ver$/.test(and.anx) && dec && /Cliente decidiu manter a conta/.test(dec.p) && !dec.pr && hc1.itens.indexOf(and) < hc1.itens.indexOf(dec) && abr.length === alvo.n + 1 && abr.some(x => /esta tarefa/.test(x.c)) && abr.every(x => /(em aberto|fazendo|concluída)/.test(x.c)) && /Mostrar também as movimentações \(1\)/.test(hc1.txt) && !hc1.sx && !/null|undefined/.test(hc1.txt)) ok('histórico completo do cliente: andamento de outra tarefa (com o tipo da tarefa, o texto inteiro, o número do processo e o anexo), anotação do dossiê e a abertura de cada tarefa com a situação; a atualização de negociação fica nas movimentações'); else falha('histórico do cliente (completo): ' + JSON.stringify({ ...hc1, txt: undefined, itens: hc1.itens.map(x => ({ ...x, p: x.p.slice(0, 50) + '…' + x.p.length })) })); }
    if (hc1.rod.join('|') === 'Ocultar o histórico completo' && histCli.some(x => x === 'v_tarefas:' + alvo.cid + ':neq.cancelada') && histCli.some(x => x === 'v_dossie:' + alvo.cid + ':eq.registro') && histCli.filter(x => x === 'v_dossie:' + alvo.cid + ':').length === 1 && escritas.slice(n0).every(x => /rpc\/tarefa_publicacoes_pendentes/.test(x) /* consulta feita por POST */)) ok('histórico do cliente: só consulta (tarefas e linha do tempo daquele cliente); nada é gravado; sem a área Clientes não aparece o atalho “abrir o cliente”'); else falha('histórico do cliente (consultas): ' + JSON.stringify({ rod: hc1.rod, histCli, esc: escritas.slice(n0) }));
    await pg.screenshot({ path: path.join(OUT, 'tarefa-historico-do-cliente.png') });
    await pg.click('#view-tarefas .np-painel .np-tar-hist-cli .np-tp-h-f button.lnk'); await pg.waitForTimeout(200);
    if (alvo.sem) { await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), alvo.sem); await pg.waitForTimeout(800);
      if (await pg.evaluate(() => !document.querySelector('#view-tarefas .np-painel .np-tar-hist'))) ok('tarefa sem cliente e sem processo: nenhum bloco de histórico'); else falha('tarefa sem cliente mostrou histórico'); }
    if (!erros.length) ok('sem erros de página (histórico do cliente)'); else falha('erros: ' + JSON.stringify(erros));
    await ctx.close(); }
  { const { ctx, pg } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const id = await pg.evaluate(() => window.PP_TAREFAS.lista().find(x => x.cliente_id && !x.processo_id && !x.cadeia_id && (x.status === 'aberta' || x.status === 'em_andamento')).id);
    await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), id); await pg.waitForTimeout(900); await pg.click('#view-tarefas .np-painel .np-tar-hist-cli summary'); await pg.waitForTimeout(300);
    const rod = await pg.evaluate(() => [...document.querySelectorAll('#view-tarefas .np-painel .np-tar-hist-cli .np-tp-h-f .lnk')].map(x => x.textContent + '>' + (x.getAttribute('href') || '')));
    if (rod.length === 2 && /^Mostrar o histórico completo>$/.test(rod[0]) && /^↗ abrir o cliente>#clientes\//.test(rod[1])) ok('com a área Clientes (administradora): o rodapé traz o atalho “↗ abrir o cliente”'); else falha('rodapé do histórico do cliente (admin): ' + JSON.stringify(rod));
    await ctx.close(); }
  { histCli.length = 0; const { ctx, pg } = await contexto(b, { perfil: 'marketing', casca: 'v3' });
    const id = await pg.evaluate(() => window.PP_TAREFAS.lista().find(x => x.cliente_id && !x.processo_id && (x.status === 'aberta' || x.status === 'em_andamento'))?.id || null);
    if (id) { await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), id); await pg.waitForTimeout(900); }
    const v = await pg.evaluate(() => ({ painel: !!document.querySelector('.np-painel:not([hidden]) h2'), hist: !!document.querySelector('.np-tar-hist') }));
    if (id && v.painel && !v.hist && !histCli.length) ok('quem não tem Clientes nem Jurídico: o detalhe da tarefa abre sem o histórico do cliente, e nenhuma consulta é feita'); else falha('perfil sem acesso: ' + JSON.stringify({ id, v, histCli }));
    await ctx.close(); }
  // ---------- 25/12 (sócia; ideia do Juridiq): calculadora de prazo junto do campo "Prazo fatal", com confirmação antes de usar a data ----------
  rel.push('calculadora de prazo no formulário da tarefa: junto do "Prazo fatal", não preenche sozinha, "Usar como prazo fatal" confirma');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    await pg.evaluate(() => window.PP_TAREFAS.nova({})); await pg.waitForSelector('#tf-nat', { timeout: 8000 }); await pg.fill('#tf-tit', 'Contestação complexa'); await pg.dispatchEvent('#tf-tit', 'change'); await pg.evaluate(() => { document.activeElement?.blur(); }); await pg.waitForTimeout(400);
    const c0 = await pg.evaluate(() => { const bt = document.querySelector('.np-tf-calc-bt'), cx = document.querySelector('#tf-calc'); const fF = document.getElementById('tf-fatal').closest('.f'); const mais = [...document.querySelectorAll('.np-tf details, .np-tf .np-mais')].map(x => x.textContent).join(' ');
      return { link: bt?.textContent, noCampo: !!bt && fF.contains(bt), exp: bt?.getAttribute('aria-expanded'), fechada: cx?.hidden, emMais: /Calcular prazo/.test(mais), linhaDepois: !!(cx && (document.getElementById('tf-fatal').closest('.np-tf-l').compareDocumentPosition(cx) & Node.DOCUMENT_POSITION_FOLLOWING)) }; });
    if (c0.link === 'Calcular pela publicação' && c0.noCampo && c0.exp === 'false' && c0.fechada === true && !c0.emMais && c0.linhaDepois) ok('tarefa nova: "Calcular pela publicação" fica embaixo do campo Prazo fatal, fechada, e saiu de "Mais opções"'); else falha('calculadora (posição): ' + JSON.stringify(c0));
    await pg.click('.np-tf-calc-bt'); await pg.waitForTimeout(500);
    const c1 = await pg.evaluate(() => { const cx = document.querySelector('#tf-calc'); return { aberta: !cx.hidden, exp: document.querySelector('.np-tf-calc-bt').getAttribute('aria-expanded'), base: cx.querySelector('input[type="date"]').value, foco: document.activeElement === cx.querySelector('input[type="date"]'), fatal: document.getElementById('tf-fatal').value, prazo: document.getElementById('tf-prazo').value, txt: cx.querySelector('.help').textContent, usar: !!document.getElementById('tf-calc-usar') }; });
    if (c1.aberta && c1.exp === 'true' && c1.base === '' && c1.foco && c1.fatal === '' && c1.prazo === '' && /Informe a data da publicação ou intimação/.test(c1.txt) && !c1.usar) ok('abrir a calculadora não preenche nada: pede a data da publicação, com o foco no campo'); else falha('calculadora (abrir): ' + JSON.stringify(c1));
    // 02/03/2026 (segunda) + 5 dias úteis: publicada em 03/03, conta de 04/03, vence em 10/03/2026
    await pg.evaluate(() => { const cx = document.querySelector('#tf-calc'); const d = cx.querySelector('input[type="date"]'), n = cx.querySelector('input[type="number"]'); n.value = '5'; d.value = '2026-03-02'; d.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(600);
    const c2 = await pg.evaluate(() => { const cx = document.querySelector('#tf-calc'); const u = document.getElementById('tf-calc-usar'); return { txt: cx.querySelector('.help').textContent, bt: u?.textContent, fatal: document.getElementById('tf-fatal').value, prazo: document.getElementById('tf-prazo').value, ref: window.PP_PRAZOS.calcular({ base: '2026-03-02', dias: 5, tipo: 'uteis', uf: null })?.fim, aviso: cx.querySelector('.np-tf-calc-usar .help')?.textContent }; });
    if (c2.ref === '2026-03-10' && /Vence em 10\/03\/2026/.test(c2.txt) && c2.bt === 'Usar 10/03/2026 como prazo fatal' && c2.fatal === '' && c2.prazo === '' && /Confira com a intimação/.test(c2.aviso || '')) ok('calcular mostra o vencimento (10/03/2026) e o botão "Usar 10/03/2026 como prazo fatal", sem mexer nos campos'); else falha('calculadora (calcular): ' + JSON.stringify(c2));
    await pg.click('#tf-calc-usar'); await pg.waitForTimeout(400);
    const c3 = await pg.evaluate(() => ({ fatal: document.getElementById('tf-fatal').value, prazo: document.getElementById('tf-prazo').value, msg: document.querySelector('.np-tf-calc-usar').textContent, foco: document.activeElement?.id }));
    if (c3.fatal === '2026-03-10' && c3.prazo === '2026-03-10' && /Prazo fatal preenchido com 10\/03\/2026/.test(c3.msg) && c3.foco === 'tf-prazo') ok('"Usar como prazo fatal" preenche o fatal; o ideal vazio acompanha (regra que já existia) e o foco vai para ele'); else falha('calculadora (usar): ' + JSON.stringify(c3));
    // prazo ideal depois do novo fatal é puxado para o fatal; ideal anterior ao fatal não muda
    await pg.evaluate(() => { const p = document.getElementById('tf-prazo'); p.value = '2026-03-20'; p.dispatchEvent(new Event('change', { bubbles: true })); const cx = document.querySelector('#tf-calc'); const n = cx.querySelector('input[type="number"]'); n.value = '3'; n.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(500);
    const bt2 = await pg.evaluate(() => document.getElementById('tf-calc-usar')?.textContent); await pg.click('#tf-calc-usar'); await pg.waitForTimeout(300);
    const c4 = await pg.evaluate(() => ({ fatal: document.getElementById('tf-fatal').value, prazo: document.getElementById('tf-prazo').value }));
    await pg.evaluate(() => { const p = document.getElementById('tf-prazo'); p.value = '2026-03-04'; p.dispatchEvent(new Event('change', { bubbles: true })); const cx = document.querySelector('#tf-calc'); const n = cx.querySelector('input[type="number"]'); n.value = '5'; n.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(500); await pg.click('#tf-calc-usar'); await pg.waitForTimeout(300);
    const c5 = await pg.evaluate(() => ({ fatal: document.getElementById('tf-fatal').value, prazo: document.getElementById('tf-prazo').value }));
    if (bt2 === 'Usar 06/03/2026 como prazo fatal' && c4.fatal === '2026-03-06' && c4.prazo === '2026-03-06' && c5.fatal === '2026-03-10' && c5.prazo === '2026-03-04') ok('ideal que ficaria depois do fatal é trazido para a data fatal; ideal anterior ao fatal fica como está'); else falha('calculadora (ideal): ' + JSON.stringify({ bt2, c4, c5 }));
    // fechar e reabrir mantém o que foi calculado; nada foi gravado até aqui
    await pg.click('.np-tf-calc-bt'); await pg.waitForTimeout(200); const fech = await pg.evaluate(() => document.querySelector('#tf-calc').hidden); await pg.click('.np-tf-calc-bt'); await pg.waitForTimeout(200);
    const reab = await pg.evaluate(() => ({ aberta: !document.querySelector('#tf-calc').hidden, base: document.querySelector('#tf-calc input[type="date"]').value }));
    if (fech && reab.aberta && reab.base === '2026-03-02' && !escritas.length) ok('o link fecha e reabre a calculadora sem perder a conta; nada é gravado antes de "Criar tarefa"'); else falha('calculadora (fechar/reabrir): ' + JSON.stringify({ fech, reab, escritas: escritas.length }));
    await pg.screenshot({ path: path.join(OUT, 'calculadora-prazo.png') });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren());
    // tarefa que já tem fatal, aberta por quem pode corrigir: usar a data calculada pede o motivo da correção
    const comFatal = await pg.evaluate(() => { const t = window.PP_TAREFAS.lista().find(x => (x.fatal_em || x.prazo_fatal) && (x.status === 'aberta' || x.status === 'em_andamento')); return t ? t.id : null; });
    if (comFatal) { await pg.evaluate((id) => window.PP_TAREFAS.editar ? window.PP_TAREFAS.editar(id) : window.PP_TAREFAS.nova(window.PP_TAREFAS.lista().find(x => x.id === id)), comFatal); await pg.waitForSelector('#tf-nat', { timeout: 8000 }); await pg.evaluate(() => { document.activeElement?.blur(); }); await pg.waitForTimeout(400);
      const e0 = await pg.evaluate(() => ({ link: !!document.querySelector('.np-tf-calc-bt'), travado: document.getElementById('tf-fatal').disabled }));
      if (e0.link && !e0.travado) { await pg.click('.np-tf-calc-bt'); await pg.waitForTimeout(300);
        await pg.evaluate(() => { const cx = document.querySelector('#tf-calc'); const d = cx.querySelector('input[type="date"]'), n = cx.querySelector('input[type="number"]'); n.value = '5'; d.value = '2026-03-02'; d.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(500); await pg.click('#tf-calc-usar'); await pg.waitForTimeout(300);
        const e1 = await pg.evaluate(() => ({ motivo: !document.getElementById('tf-motivo-fatal').closest('.f').hidden, foco: document.activeElement?.id, fatal: document.getElementById('tf-fatal').value }));
        if (e1.motivo && e1.foco === 'tf-motivo-fatal' && e1.fatal === '2026-03-10') ok('tarefa que já tem fatal (quem pode corrigir): usar a data calculada abre o motivo da correção, como digitar a data'); else falha('calculadora (corrigir fatal): ' + JSON.stringify(e1)); }
      else if (!e0.link && e0.travado) ok('tarefa que já tem fatal e campo travado: a calculadora não aparece'); else falha('calculadora (edição): ' + JSON.stringify(e0));
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren()); }
    else obs('sem tarefa com fatal na fixture para o cenário de correção');
    if (!erros.length) ok('calculadora: sem erros de página'); else falha('erros calculadora: ' + erros.join(' | '));
    await ctx.close(); }
  // quem não pode corrigir o fatal de uma tarefa que já tem fatal não vê a calculadora; modo só leitura também não
  { const { ctx, pg } = await contexto(b, { perfil: 'juridico', casca: 'v3' });
    const r = await pg.evaluate(async () => { const L = window.PP_TAREFAS.lista(); const t = L.find(x => (x.fatal_em || x.prazo_fatal) && (x.status === 'aberta' || x.status === 'em_andamento')); if (!t) return null;
      if (window.PP_TAREFAS.editar) window.PP_TAREFAS.editar(t.id); else window.PP_TAREFAS.nova(t); await new Promise(r => setTimeout(r, 900)); const f = document.getElementById('tf-fatal'); return f ? { travado: f.disabled, link: !!document.querySelector('.np-tf-calc-bt') } : null; });
    if (r && r.travado === !r.link) ok(`perfil jurídico em tarefa com fatal: campo ${r.travado ? 'travado e sem calculadora' : 'liberado e com calculadora'} (a calculadora acompanha a permissão de corrigir)`); else if (!r) obs('cenário de permissão não exercitado (sem tarefa com fatal ou formulário não abriu)'); else falha('calculadora × permissão: ' + JSON.stringify(r));
    await ctx.close(); }
  // ---------- 25/12: tela vazia que explica o módulo e oferece o primeiro passo ----------
  rel.push('tela vazia: com os filtros de abertura diz para que serve e oferece "Nova tarefa"; com filtro, continua "Nada com esses filtros"');
  { const { ctx, pg, erros } = await contexto(b, { perfil: 'admin', casca: 'v3', minhas: true });
    await pg.evaluate(() => { const L = window.PP_TAREFAS.lista(); L.length = 0; render(); }); await pg.waitForTimeout(500);
    const v0 = await pg.evaluate(() => { const v = document.querySelector('#view-tarefas .np-vazio'); return v ? { h: v.querySelector('h3').textContent, p: v.querySelector('p').textContent, a: v.querySelector('button.lnk')?.textContent } : null; });
    if (v0 && v0.h === 'Nenhuma tarefa aberta para você' && /Aqui ficam as suas tarefas e prazos/.test(v0.p) && v0.a === 'Nova tarefa') ok('sem tarefas e com os filtros de abertura: "Nenhuma tarefa aberta para você", o que a tela é e o link "Nova tarefa"'); else falha('vazio padrão: ' + JSON.stringify(v0));
    await pg.click('#view-tarefas .np-vazio button.lnk'); await pg.waitForTimeout(600);
    const f0 = await pg.evaluate(() => !!document.querySelector('#tf-tit')); if (f0) ok('"Nova tarefa" da tela vazia abre o formulário'); else falha('vazio → nova tarefa não abriu');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelector('#modalHost')?.replaceChildren());
    await pg.evaluate(() => { window.PP_TAREFAS.filtro({ ...window.PP_TAREFAS.filtroAtual(), fatais: true }); const L = window.PP_TAREFAS.lista(); L.length = 0; render(); }); await pg.waitForTimeout(500);
    const v1 = await pg.evaluate(() => { const v = document.querySelector('#view-tarefas .np-vazio'); return v ? { h: v.querySelector('h3').textContent, a: v.querySelector('button.lnk')?.textContent } : null; });
    if (v1 && v1.h === 'Nada com esses filtros' && v1.a === 'Limpar filtros' && !erros.length) ok('com um filtro ligado continua "Nada com esses filtros" e "Limpar filtros"'); else falha('vazio com filtro: ' + JSON.stringify({ v1, erros }));
    await ctx.close(); }
  // ---------- Z. concluir sem horas (23/12, sócia; banco 0162): a tela pergunta ao banco e exige as horas ou o motivo ----------
  rel.push('Z. concluir sem horas: pergunta obrigatória para quem conclui (roda por último: conclui tarefas da fixture em memória)');
  { const { ctx, pg, erros, escritas } = await contexto(b, { perfil: 'admin', casca: 'v3' });
    const semH = { v: false, n: 0 }; await ctx.route(/supabase\.co\/rest\/v1\/rpc\/tarefa_tem_horas/, (rota) => { semH.n++; return rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(semH.v) }); });
    await pg.waitForFunction(() => window.PP_TAREFAS && window.PP_TAREFAS.lista().filter(t => (t.status === 'aberta' || t.status === 'em_andamento') && t.etapa_codigo !== 'analise_ato' && t.etapa_codigo !== 'analisar' && t.etapa_codigo !== 'revisar').length >= 3 && document.querySelector('#view-tarefas .np-it[data-id]'), null, { timeout: 15000 });
    const abertas = await pg.evaluate(() => window.PP_TAREFAS.lista().filter(t => (t.status === 'aberta' || t.status === 'em_andamento') && t.etapa_codigo !== 'analise_ato' && t.etapa_codigo !== 'analisar' && t.etapa_codigo !== 'revisar').map(t => t.id));
    const t0 = abertas[0];
    /* Concluir no painel; se for tarefa aberta para outra pessoa, a administradora confirma antes (15/12) */
    const concluir = async () => { await pg.click('.np-p-pe .np-btn.pri'); await pg.waitForTimeout(350); const c = await pg.$('.np-alert-dlg:not(.np-prompt-dlg) .np-alert-f .np-btn.pri'); if (c) { await c.click(); await pg.waitForTimeout(350); } await pg.waitForTimeout(400); };
    await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), t0); await pg.waitForTimeout(800);
    await pg.fill('#view-tarefas .np-painel textarea', 'Protocolado sob o nº 123.'); await pg.waitForTimeout(100);
    const dlg = () => pg.evaluate(() => { const d = document.querySelector('.np-prompt-dlg'); return d ? { titulo: d.querySelector('h2')?.textContent, msg: d.querySelector('.np-confirm-txt')?.textContent || '', rot: d.querySelector('.np-prompt-lbl')?.textContent || '', botoes: [...d.querySelectorAll('.np-alert-f .np-btn')].map(x => x.textContent.trim()), erro: d.querySelector('.np-prompt-err:not([hidden])')?.textContent || null } : null; });
    let n0 = escritas.length; await concluir(); const d1 = await dlg();
    await pg.screenshot({ path: path.join(OUT, 'concluir-sem-horas.png') });
    if (semH.n >= 1 && d1 && /Esta tarefa não tem horas lançadas/.test(d1.titulo) && /Horas manuais/.test(d1.msg) && /Controladoria/.test(d1.msg) && /Por que não houve horas\?/.test(d1.rot) && d1.botoes.join('|') === 'Voltar e lançar as horas|Concluir sem horas' && !escritas.slice(n0).length)
      ok('sem horas na tarefa: ao Concluir, a tela consulta o banco e abre "Esta tarefa não tem horas lançadas", com Voltar e lançar as horas / Concluir sem horas; nada é gravado ainda'); else falha('pergunta de horas: ' + JSON.stringify([semH, d1, escritas.slice(n0)]));
    await pg.click('.np-prompt-dlg .np-alert-f .np-btn.pri'); await pg.waitForTimeout(300); const d2 = await dlg();
    if (d2 && d2.erro && !escritas.slice(n0).length) ok('concluir sem horas exige o motivo: sem texto, o diálogo avisa e nada é gravado (“' + d2.erro + '”)'); else falha('motivo vazio: ' + JSON.stringify([d2, escritas.slice(n0)]));
    await pg.click('.np-prompt-dlg .np-alert-f .np-btn:not(.pri)'); await pg.waitForTimeout(900);
    const v1 = await pg.evaluate(() => ({ dlg: !!document.querySelector('.np-prompt-dlg'), horas: [...document.querySelectorAll('#modalHost [role="dialog"], #modalHost .modal .card')].map(x => (x.querySelector('h2')?.textContent || '').trim()), andamento: document.querySelector('#view-tarefas .np-painel textarea')?.value, painel: !document.querySelector('#view-tarefas .np-painel')?.hidden, toast: document.querySelector('#toast, .toast')?.textContent || '' }));
    if (!v1.dlg && v1.horas.some(h => /hora/i.test(h)) && v1.andamento === 'Protocolado sob o nº 123.' && v1.painel && !escritas.slice(n0).some(e => /PATCH \/rest\/v1\/tarefas/.test(e)))
      ok('Voltar e lançar as horas: a tarefa NÃO é concluída, a janela de horas da tarefa abre por cima do painel e o andamento digitado fica (“' + v1.horas.join(' / ') + '”)'); else falha('voltar e lançar: ' + JSON.stringify([v1, escritas.slice(n0)]));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
    await pg.evaluate(() => { const h = document.querySelector('#modalHost'); if (h && !document.querySelector('.np-prompt-dlg')) h.replaceChildren(); document.querySelector('#app')?.removeAttribute('inert'); }); await pg.waitForTimeout(200);
    n0 = escritas.length; await concluir();
    await pg.fill('.np-prompt-dlg .np-prompt-inp', 'Feita por outra pessoa'); await pg.click('.np-prompt-dlg .np-alert-f .np-btn.pri'); await pg.waitForTimeout(1000);
    const w = escritas.slice(n0); const iM = w.findIndex(e => /POST \/rest\/v1\/rpc\/tarefa_sem_horas_motivo/.test(e)), iP = w.findIndex(e => /PATCH \/rest\/v1\/tarefas\S* .*concluida/.test(e));
    if (iM >= 0 && iP > iM && new RegExp('"p_tarefa":"' + t0 + '"').test(w[iM]) && /"p_motivo":"Feita por outra pessoa"/.test(w[iM]) && w.some(e => /POST \/rest\/v1\/tarefa_eventos\S* .*comentario/.test(e)))
      ok('Concluir sem horas com motivo: grava o motivo (tarefa_sem_horas_motivo) e só depois conclui a tarefa e registra o andamento'); else falha('concluir com motivo: ' + JSON.stringify(w));
    // com horas na tarefa (ou cronômetro rodando), nada é perguntado
    semH.v = true; const t1 = abertas[1] || null;
    if (t1) { await pg.evaluate((id) => window.PP_TAREFAS.abrir(id), t1); await pg.waitForTimeout(700); await pg.fill('#view-tarefas .np-painel textarea', 'Feito.'); await pg.waitForTimeout(100);
      const desab = await pg.evaluate(() => document.querySelector('.np-p-pe .np-btn.pri')?.disabled);
      if (desab === false) { n0 = escritas.length; await concluir(); await pg.waitForTimeout(500); const d3 = await dlg(); const w3 = escritas.slice(n0);
        if (!d3 && w3.some(e => /PATCH \/rest\/v1\/tarefas\S* .*concluida/.test(e)) && !w3.some(e => /tarefa_sem_horas_motivo/.test(e))) ok('com horas na tarefa: conclui direto, sem pergunta e sem motivo'); else falha('com horas: ' + JSON.stringify([d3, w3])); }
      else rel.push('  (aviso) tarefa de comparação com Concluir travado; cenário "com horas" não exercitado'); }
    // conclusão pela lista/Hoje ("O que foi feito?"): mesma pergunta por cima, sem perder o texto
    semH.v = false; const t2 = abertas[2] || null;
    if (t2 && await pg.evaluate(() => typeof window.PP_TAREFAS.concluirComNota === 'function')) {
      await pg.evaluate(() => { document.querySelector('#view-tarefas .np-painel .np-ib')?.click(); }); await pg.waitForTimeout(300);
      await pg.evaluate((id) => window.PP_TAREFAS.concluirComNota(window.PP_TAREFAS.lista().find(t => t.id === id)), t2); await pg.waitForTimeout(600);
      const ta = '#modalHost textarea'; if (await pg.$(ta)) { await pg.fill(ta, 'Petição protocolada.'); n0 = escritas.length;
        await pg.evaluate(() => { const b = [...document.querySelectorAll('#modalHost button')].find(x => /^(Salvar|Concluir)/.test(x.textContent.trim()) && !x.closest('.np-prompt-dlg')); b?.click(); }); await pg.waitForTimeout(700); const d4 = await dlg();
        if (d4 && /não tem horas lançadas/.test(d4.titulo)) { await pg.click('.np-prompt-dlg .np-alert-f .np-btn:not(.pri)'); await pg.waitForTimeout(600);
          const v4 = await pg.evaluate((ta) => ({ texto: document.querySelector(ta)?.value || null, dlg: !!document.querySelector('.np-prompt-dlg') }), ta);
          if (v4.texto === 'Petição protocolada.' && !v4.dlg && !escritas.slice(n0).some(e => /PATCH \/rest\/v1\/tarefas/.test(e))) ok('conclusão pela lista ou pelo Hoje ("O que foi feito?"): a mesma pergunta aparece por cima; ao voltar, nada é concluído e o texto digitado continua na janela'); else falha('concluirComNota voltar: ' + JSON.stringify([v4, escritas.slice(n0)])); }
        else falha('concluirComNota: pergunta não apareceu ' + JSON.stringify([d4, escritas.slice(n0)])); }
      else falha('janela "O que foi feito?" não localizada'); }
    else falha('cenário da lista não exercitado: ' + JSON.stringify({ abertas: abertas.length, fn: await pg.evaluate(() => typeof window.PP_TAREFAS.concluirComNota) }));
    if (erros.length) falha('erros de console (concluir sem horas): ' + erros.slice(0, 2).join(' | '));
    await ctx.close(); }
  await b.close(); srv.close();
  const txt = rel.join('\n') + '\n' + (falhas ? `${falhas} falha(s).` : 'Tudo certo.'); console.log(txt); fs.writeFileSync(path.join(OUT, 'relatorio.txt'), txt); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
