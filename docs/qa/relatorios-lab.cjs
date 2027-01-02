/* Laboratório de Equipe e gestão → Relatórios (construtor de relatórios, 01/01/2027; migration 0164). Playwright + Chromium locais;
   reaproveita o servidor, os perfis e o contexto do integracoes-lab. TODA chamada a *.supabase.co é interceptada; nada sai da máquina.
   Uso: NODE_PATH=<módulos> node docs/qa/relatorios-lab.cjs [pasta de saída]  (padrão /tmp/relatorios-lab)
   Verifica: a aba no menu para toda a equipe; bases conforme o acesso (Processos só para quem acessa Processos); recorte de Tarefas igual ao da
   tela de Tarefas e prazos; colunas, filtros, período, ordem e agrupamento; Excel (colunas, tipos e valores entregues ao gerador de planilha);
   PDF (timbre, título, filtros, grupos, folha em pé); modelos (listar, aplicar, salvar, substituir, compartilhar, excluir, permissões na tela e
   guarda local quando a tabela não existe); nenhuma gravação fora dos modelos; celular sem rolagem lateral; sem erro de script. */
const fs = require('fs'); const path = require('path');
const OUT = process.argv[2] || '/tmp/relatorios-lab'; fs.mkdirSync(OUT, { recursive: true });
const srcI = fs.readFileSync(path.join(process.cwd(), 'docs/qa/integracoes-lab.cjs'), 'utf8');
const headI = srcI.slice(0, srcI.indexOf('(async () => {')).replace(/^const rel = \[\].*$/m, '').replace("const OUT = process.argv[2] || '/tmp/integracoes-lab'; fs.mkdirSync(OUT, { recursive: true });", "const OUT = '" + OUT.replace(/'/g, "\\'") + "';");
const M = {}; new Function('module', 'exports', 'require', '__dirname', 'process', headI + '\nmodule.exports={servir,contexto,dia};')(M, M, require, path.join(process.cwd(), 'docs/qa'), process);
const { servir, contexto, dia } = M.exports;
const { chromium } = require('playwright'); require('./_popup.cjs');
const rel = []; let falhas = 0; const ok = (m) => rel.push('  ok    ' + m); const falha = (m) => { falhas++; rel.push('  FALHA ' + m); };

/* tarefas fictícias: dono, núcleo, situação e datas variados, para exercitar recorte, filtros, ordem e grupos */
const T = (id, n, titulo, o) => ({ id, numero: n, natureza: o.nat || null, titulo, cliente_id: o.cli || null, cliente_nome: o.cliN || null, numero_cnj: o.cnj || null, responsavel_id: o.resp || null, responsavel_nome: o.respN || null,
  nucleo: o.nuc || null, prazo: o.prazo || null, fatal_em: o.fatal || null, hora: o.hora || null, status: o.st || 'aberta', prioridade: o.pri || 2, dias_para_prazo: o.dias ?? null, horas_apontadas: o.h ?? 0,
  concluida_em: o.conc || null, concluida_no_prazo: o.noPrazo ?? null, concluida_por_nome: o.concPor || null, criado_por_nome: o.por || 'Ana Teste', created_at: o.criada || dia(-20) + 'T12:00:00+00:00', created_by: o.cb || 'u-admin' });
const TAREFAS = [
  T('t1', 101, 'Contestação Alfa', { nat: 'PROC', cli: 'c1', cliN: 'Empresa Alfa Ltda', cnj: '1000001-11.2026.8.26.0196', resp: 'col-caio', respN: 'Caio Teste', nuc: 'juridico', prazo: dia(2), fatal: dia(5), pri: 1, dias: 2, h: 1.5 }),
  T('t2', 102, 'Ligar para o banco', { cli: 'c2', cliN: 'Beta Comércio ME', resp: 'col-luc', respN: 'Lucas Teste', nuc: 'acompanhamento_pj', prazo: dia(1), dias: 1 }),
  T('t3', 103, 'Minuta de acordo', { nat: 'ADM1', cli: 'c3', cliN: 'Gama Indústria SA', resp: 'col-nat', respN: 'Natasha Teste', nuc: 'acordos', prazo: dia(-3), fatal: dia(-1), st: 'em_andamento', dias: -3 }),
  T('t4', 104, 'Relatório mensal', { cli: 'c1', cliN: 'Empresa Alfa Ltda', resp: 'col-ana', respN: 'Ana Teste', nuc: 'socios', prazo: dia(7), dias: 7 }),
  T('t5', 105, 'Réplica Gama', { nat: 'PROC', cli: 'c3', cliN: 'Gama Indústria SA', resp: 'col-caio', respN: 'Caio Teste', nuc: 'juridico', prazo: dia(-10), fatal: dia(-8), st: 'concluida', conc: dia(-9) + 'T15:00:00+00:00', noPrazo: true, concPor: 'Caio Teste', h: 3 }),
  T('t6', 106, 'Post da semana', { resp: 'col-cli', respN: 'Marina Teste', nuc: 'marketing', prazo: dia(3), dias: 3, cb: 'u-cli', por: 'Marina Teste' }),
  T('t7', 107, 'Tarefa cancelada', { cli: 'c2', cliN: 'Beta Comércio ME', resp: 'col-luc', respN: 'Lucas Teste', nuc: 'acompanhamento_pj', prazo: dia(-5), st: 'cancelada' }),
  T('t8', 108, 'Sem responsável nem prazo', { nuc: 'juridico', cb: 'u-cli', por: 'Marina Teste' }),
];
const P = (id, cnj, o) => ({ id, pasta_codigo: o.pasta || null, numero_cnj: cnj, cliente_id: o.cli, cliente_nome: o.cliN, parte_contraria: o.pc || null, banco: o.banco || null, polo: o.polo || 'passivo', tipo_acao: o.tipo || null, area: 'Bancário',
  fase: o.fase || null, status: o.st || 'ativo', tribunal: o.trib || 'TJSP', comarca: o.com || 'Franca', uf: 'SP', vara: '1ª Vara Cível', rito: null, assunto: null, valor_causa: o.valor ?? null, data_distribuicao: o.dist || null,
  responsavel_id: o.resp || null, responsavel_nome: o.respN || null, proximo_prazo: o.prox || null, ultimo_andamento: o.ult || null, dias_sem_andamento: o.sem ?? null, qtd_andamentos: o.qa ?? 0, tarefas_abertas: o.ta ?? 0,
  publicacoes_pendentes: 0, proxima_tarefa_titulo: null, grau_risco: null, advogado_contrario: null, observacoes: null, created_at: dia(-200) + 'T12:00:00+00:00' });
const PROCESSOS = [
  P('p1', '1000001-11.2026.8.26.0196', { pasta: 'P-001', cli: 'c1', cliN: 'Empresa Alfa Ltda', pc: 'Banco Santander', banco: 'Santander', tipo: 'Execução', fase: 'Embargos', valor: 480000.5, dist: dia(-150), resp: 'col-caio', respN: 'Caio Teste', prox: dia(5), ult: dia(-4), sem: 4, qa: 12, ta: 1 }),
  P('p2', '2000002-22.2026.8.26.0196', { pasta: 'P-002', cli: 'c3', cliN: 'Gama Indústria SA', pc: 'Sicoob', banco: 'Sicoob', tipo: 'Monitória', fase: 'Conhecimento', valor: 90000, dist: dia(-60), resp: 'col-caio', respN: 'Caio Teste', ult: dia(-40), sem: 40, qa: 5 }),
  P('p3', '3000003-33.2026.8.26.0196', { pasta: 'P-003', cli: 'c1', cliN: 'Empresa Alfa Ltda', pc: 'Itaú', banco: 'Itaú', tipo: 'Revisional', fase: 'Conhecimento', st: 'suspenso', dist: dia(-300), resp: 'col-ana', respN: 'Ana Teste' }),
];
const MODELOS = [
  { id: 'm1', nome: 'Prazos fatais', base: 'tarefas', compartilhado: false, created_by: 'u-admin', config: { cols: ['titulo', 'fatal_em'], sit: ['aberta'], ordem: { k: 'fatal_em', dir: 'asc' }, grupo: 'responsavel_nome', coluna_que_nao_existe: 1 } },
  { id: 'm2', nome: 'Processos por cliente', base: 'processos', compartilhado: true, created_by: 'u-jur', config: { cols: ['numero_cnj', 'cliente_nome'], grupo: 'cliente_nome' } },
  { id: 'm3', nome: 'Da equipe para tarefas', base: 'tarefas', compartilhado: true, created_by: 'u-jur', config: { cols: ['titulo', 'responsavel_nome', 'prazo', 'coluna_antiga'], sit: [] } },
];

async function abrir(b, o = {}) {
  const semTabela = !!o.semTabela; const modelos = o.modelos || MODELOS;
  const r = await contexto(b, { hash: '#relatorios', ...o, escrita: (m, p) => (p.startsWith('/rest/v1/relatorio_modelos') ? (m === 'POST' ? { status: 201, body: { id: 'm9' } } : { status: 200, body: [] }) : null) });
  const json = (rota, corpo, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: JSON.stringify(corpo) });
  await r.ctx.route(/supabase\.co\/rest\/v1\/(v_tarefas|v_processos|relatorio_modelos)/, (rota) => {
    const u = new URL(rota.request().url()); const p = u.pathname; if (rota.request().method() !== 'GET') return rota.fallback();
    if (p.startsWith('/rest/v1/relatorio_modelos')) return semTabela ? json(rota, { code: 'PGRST205', message: "Could not find the table 'public.relatorio_modelos' in the schema cache" }, 404)
      : json(rota, modelos.filter((m) => m.created_by === r.perfil.id || m.compartilhado)); // como a regra do banco: os próprios e os compartilhados
    const pediuRel = /(^|,)criado_por_nome|(^|,)pasta_codigo/.test(u.searchParams.get('select') || ''); // só as leituras do construtor; as das outras telas seguem como antes
    if (!pediuRel) return rota.fallback();
    if (p.startsWith('/rest/v1/v_tarefas')) return json(rota, TAREFAS);
    return json(rota, PROCESSOS);
  });
  await r.pg.reload({ waitUntil: 'load' });
  await r.pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden && window.PP_RELATORIOS && document.querySelector('#view-relatorios #rel-conta'), null, { timeout: 20000 });
  await r.pg.waitForTimeout(400);
  return r;
}
const estado = (pg) => pg.evaluate(() => {
  const v = document.querySelector('#view-relatorios');
  return { tab: S.tab, visivel: !v.hidden, conta: v.querySelector('#rel-conta')?.textContent || '', bases: [...v.querySelectorAll('.np-rel-topo .np-seg button')].map((b) => b.textContent.trim() + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')),
    baseUnica: v.querySelector('.np-rel-topo > b')?.textContent || null, cols: [...v.querySelectorAll('.np-rel-cols input:checked')].map((i) => i.dataset.k), cab: [...v.querySelectorAll('.np-rel-prev thead th')].map((t) => t.textContent),
    linhas: [...v.querySelectorAll('.np-rel-prev tbody tr:not(.g)')].map((t) => [...t.children].map((c) => c.textContent)), grupos: [...v.querySelectorAll('.np-rel-prev tbody tr.g')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()),
    vazio: v.querySelector('#rel-previa .np-vazio h3')?.textContent || null, modelos: [...v.querySelectorAll('#rel-modelo option')].map((o) => o.textContent + (o.selected ? '*' : '')), grupoModelos: [...v.querySelectorAll('#rel-modelo optgroup')].map((g) => g.label),
    excluir: !!v.querySelector('.np-rel-excluir'), sit: [...v.querySelectorAll('[data-f="sit"] input')].map((i) => i.value + (i.checked ? '*' : '')), avisoPdf: !!v.querySelector('#rel-aviso-pdf'),
    resp: [...(v.querySelector('#rel-f-resp')?.options || [])].map((o) => o.textContent) };
});
/* fecha o formulário aberto; se houver alteração, o formulário pede confirmação e o roteiro escolhe "Descartar" */
const fecharForm = async (pg) => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); const sim = await pg.$('#modalHost .np-f-confirm:not([hidden]) .np-f-conf-sim'); if (sim) await sim.click(); await pg.waitForFunction(() => !document.querySelector('#modalHost')?.children.length, null, { timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(200); };
const espiarExcel = (pg) => pg.evaluate(() => { window.__xl = null; const orig = window.PP_XLSX.baixar; window.PP_XLSX.baixar = (nome, abas) => { window.__xl = { nome, aba: abas[0].aba, cols: abas[0].cols, linhas: abas[0].linhas }; return null; }; window.__xlOrig = orig; });

(async () => {
  const srv = await servir(); const b = await chromium.launch();

  rel.push('1. A tela e o padrão (administradora, 1440 px)');
  { const { ctx, pg, erros, escritas, leituras } = await abrir(b, { modelos: [] });
    const e = await estado(pg);
    const menu = await pg.evaluate(() => { const it = document.querySelector('#np-tree .tab[data-tab="relatorios"]'); return it ? { texto: it.textContent.trim(), grupo: it.closest('.np-g')?.dataset.g || null, aceso: it.classList.contains('on') || it.getAttribute('aria-current') === 'page' } : null; });
    if (menu && /Relatórios/.test(menu.texto) && menu.grupo === 'equipe') ok('menu: "Relatórios" em Equipe e gestão'); else falha('menu: ' + JSON.stringify(menu));
    if (e.tab === 'relatorios' && e.visivel && JSON.stringify(e.bases) === JSON.stringify(['Tarefas e prazos*', 'Processos'])) ok('abre em #relatorios com as duas bases; Tarefas e prazos marcada'); else falha('abertura: ' + JSON.stringify([e.tab, e.visivel, e.bases]));
    if (JSON.stringify(e.cols) === JSON.stringify(['numero', 'titulo', 'cliente_nome', 'responsavel_nome', 'prazo', 'fatal_em', 'status']) && JSON.stringify(e.cab) === JSON.stringify(['Nº', 'Título', 'Cliente', 'Responsável', 'Prazo ideal', 'Prazo fatal', 'Situação'])) ok('colunas padrão de Tarefas marcadas e na prévia, na ordem da lista'); else falha('colunas padrão: ' + JSON.stringify([e.cols, e.cab]));
    if (/^6 linhas de 8 · 7 colunas$/.test(e.conta) && JSON.stringify(e.sit) === JSON.stringify(['aberta*', 'cancelada', 'concluida', 'em_andamento*'].sort((x, y) => ({ 'aberta*': 'A fazer', cancelada: 'Cancelada', concluida: 'Feita', 'em_andamento*': 'Fazendo' }[x]).localeCompare({ 'aberta*': 'A fazer', cancelada: 'Cancelada', concluida: 'Feita', 'em_andamento*': 'Fazendo' }[y], 'pt-BR')))) ok('padrão: só as tarefas em aberto (A fazer e Fazendo): 6 de 8'); else falha('padrão de situação: ' + JSON.stringify([e.conta, e.sit]));
    const l1 = e.linhas[0], ult = e.linhas[e.linhas.length - 1];
    if (l1 && l1[1] === 'Minuta de acordo' && /^\d{2}\/\d{2}\/\d{4}$/.test(l1[4]) && l1[6] === 'Fazendo' && ult[1] === 'Sem responsável nem prazo' && ult[4] === '') ok('ordem padrão pelo prazo ideal, crescente, com quem não tem prazo no fim; datas em dd/mm/aaaa e situação por extenso'); else falha('ordem padrão: ' + JSON.stringify([l1, ult]));
    if (leituras.some((x) => /\/rest\/v1\/v_tarefas\?select=/.test(x) && /criado_por_nome/.test(x)) && !leituras.some((x) => /v_processos\?select=[^&]*pasta_codigo/.test(x))) ok('lê só a base aberta (v_tarefas), com as colunas do catálogo; Processos fica para quando for escolhido'); else falha('leituras: ' + JSON.stringify(leituras.filter((x) => /v_tarefas|v_processos/.test(x)).map((x) => x.slice(0, 90))));
    await pg.screenshot({ path: path.join(OUT, 'relatorios-1440-light.png'), fullPage: true });

    rel.push('2. Colunas, filtros, ordem e grupos');
    await pg.uncheck('#view-relatorios .np-rel-cols input[data-k="numero"]'); await pg.check('#view-relatorios .np-rel-cols input[data-k="horas_apontadas"]'); await pg.waitForTimeout(150);
    const e2 = await estado(pg);
    if (JSON.stringify(e2.cab) === JSON.stringify(['Título', 'Cliente', 'Responsável', 'Prazo ideal', 'Prazo fatal', 'Situação', 'Horas lançadas']) && e2.linhas.find((l) => l[0] === 'Contestação Alfa')[6] === '1,5') ok('desmarcar e marcar colunas refaz a prévia; número com vírgula decimal'); else falha('colunas: ' + JSON.stringify(e2.cab));
    await pg.click('#view-relatorios .np-rel-lnk button:has-text("Limpar")'); await pg.waitForTimeout(150); const e3 = await estado(pg);
    if (e3.vazio === 'Nenhuma coluna marcada' && /0 colunas/.test(e3.conta)) ok('"Limpar": avisa que falta marcar coluna'); else falha('limpar: ' + JSON.stringify([e3.vazio, e3.conta]));
    await pg.click('#view-relatorios .np-rel-lnk button:has-text("Marcar todas")'); await pg.waitForTimeout(150); const e4 = await estado(pg);
    if (e4.cols.length === 19 && e4.avisoPdf) ok('"Marcar todas": 19 colunas e o aviso de que o PDF fica apertado'); else falha('marcar todas: ' + JSON.stringify([e4.cols.length, e4.avisoPdf]));
    await pg.click('#view-relatorios .np-rel-lnk button:has-text("Padrão")'); await pg.waitForTimeout(150);
    await pg.check('#view-relatorios [data-f="sit"] input[value="concluida"]'); await pg.check('#view-relatorios [data-f="sit"] input[value="cancelada"]'); await pg.waitForTimeout(150);
    const e5 = await estado(pg); if (/^8 linhas de 8/.test(e5.conta)) ok('situação: marcar Feita e Cancelada traz as 8'); else falha('situação: ' + e5.conta);
    await pg.selectOption('#view-relatorios #rel-f-resp', 'col-caio'); await pg.waitForTimeout(150); const e6 = await estado(pg);
    if (/^2 linhas de 8/.test(e6.conta) && e6.linhas.every((l) => l[3] === 'Caio Teste') && e6.resp.includes('Sem responsável')) ok('responsável: só as de uma pessoa; a lista oferece "Sem responsável"'); else falha('responsável: ' + JSON.stringify([e6.conta, e6.resp]));
    await pg.selectOption('#view-relatorios #rel-f-resp', '-'); await pg.waitForTimeout(150); const e7 = await estado(pg);
    if (/^1 linha de 8/.test(e7.conta) && e7.linhas[0][1] === 'Sem responsável nem prazo') ok('responsável "Sem responsável": a tarefa sem dono'); else falha('sem responsável: ' + JSON.stringify(e7.linhas));
    await pg.selectOption('#view-relatorios #rel-f-resp', '');
    await pg.selectOption('#view-relatorios #rel-per', 'fatal_em'); await pg.fill('#view-relatorios input[aria-label="De"]', dia(-2)); await pg.fill('#view-relatorios input[aria-label="Até"]', dia(6)); await pg.dispatchEvent('#view-relatorios input[aria-label="Até"]', 'change'); await pg.waitForTimeout(200);
    const e8 = await estado(pg);
    if (/^2 linhas de 8/.test(e8.conta) && JSON.stringify(e8.linhas.map((l) => l[1]).sort()) === JSON.stringify(['Contestação Alfa', 'Minuta de acordo'])) ok('período pelo prazo fatal: só as que têm fatal dentro do intervalo (as sem data ficam fora)'); else falha('período: ' + JSON.stringify([e8.conta, e8.linhas.map((l) => l[1])]));
    await pg.fill('#view-relatorios input[aria-label="De"]', ''); await pg.dispatchEvent('#view-relatorios input[aria-label="De"]', 'change'); await pg.fill('#view-relatorios input[aria-label="Até"]', ''); await pg.dispatchEvent('#view-relatorios input[aria-label="Até"]', 'change');
    await pg.selectOption('#view-relatorios #rel-ord', 'titulo'); await pg.selectOption('#view-relatorios #rel-dir', 'desc'); await pg.waitForTimeout(150); const e9 = await estado(pg);
    if (e9.linhas[0][1] === 'Tarefa cancelada' && e9.linhas[7][1] === 'Contestação Alfa') ok('ordenar por Título, decrescente'); else falha('ordem: ' + JSON.stringify(e9.linhas.map((l) => l[1])));
    await pg.selectOption('#view-relatorios #rel-grupo', 'responsavel_nome'); await pg.waitForTimeout(150); const e10 = await estado(pg);
    if (JSON.stringify(e10.grupos) === JSON.stringify(['Responsável: Ana Teste · 1', 'Responsável: Caio Teste · 2', 'Responsável: Lucas Teste · 2', 'Responsável: Marina Teste · 1', 'Responsável: Natasha Teste · 1', 'Responsável: — · 1'])) ok('agrupar por Responsável: grupos em ordem alfabética com a contagem; sem responsável por último'); else falha('grupos: ' + JSON.stringify(e10.grupos));

    rel.push('3. Excel e PDF');
    await espiarExcel(pg); await pg.fill('#view-relatorios #rel-titulo', 'Tarefas da equipe'); await pg.click('#view-relatorios .np-rel-xlsx'); await pg.waitForTimeout(200);
    const xl = await pg.evaluate(() => window.__xl);
    if (xl && /^tarefas-da-equipe-\d{4}-\d{2}-\d{2}$/.test(xl.nome) && xl.aba === 'Tarefas' && xl.linhas.length === 8 && JSON.stringify(xl.cols.map((c) => c.t)) === JSON.stringify(['Nº', 'Título', 'Cliente', 'Responsável', 'Prazo ideal', 'Prazo fatal', 'Situação'])) ok('Excel: nome do arquivo pelo título, aba "Tarefas", 8 linhas e as colunas marcadas (a do grupo já estava entre elas)'); else falha('excel: ' + JSON.stringify(xl && { n: xl.nome, a: xl.aba, l: xl.linhas.length, c: xl.cols.map((c) => c.t) }));
    const t1 = xl && xl.linhas.find((l) => l.titulo === 'Contestação Alfa');
    if (xl && xl.cols.find((c) => c.k === 'prazo').tipo === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(t1.prazo) && t1.status === 'A fazer' && xl.cols.find((c) => c.k === 'titulo').tipo === 'texto') ok('Excel: data vai como data de verdade (AAAA-MM-DD para o gerador) e a situação por extenso'); else falha('excel tipos: ' + JSON.stringify(t1));
    await pg.uncheck('#view-relatorios .np-rel-cols input[data-k="responsavel_nome"]'); await pg.click('#view-relatorios .np-rel-xlsx'); await pg.waitForTimeout(200);
    const xl2 = await pg.evaluate(() => window.__xl);
    if (xl2 && xl2.cols[0].t === 'Responsável' && xl2.cols.length === 7) ok('Excel agrupado: a coluna do grupo vai à frente mesmo desmarcada'); else falha('excel grupo: ' + JSON.stringify(xl2 && xl2.cols.map((c) => c.t)));
    const html = await pg.evaluate(() => window.PP_RELATORIOS.htmlPDF());
    const nTr = (html.match(/<tr>/g) || []).length, nG = (html.match(/<tr class=g>/g) || []).length;
    if (/@page\{size:A4 portrait/.test(html) && /passivos\/img\/logo-escura\.png/.test(html) && /NEVES PÁDUA ADVOCACIA/.test(html) && /<h1>Tarefas da equipe<\/h1>/.test(html) && /Emitido em \d{2}\/\d{2}\/\d{4} por Ana Teste/.test(html) && /8 registros/.test(html)) ok('PDF: folha A4 em pé, logo e nome do escritório, título, data, quem emitiu e quantidade'); else falha('pdf cabeçalho: ' + html.slice(0, 300));
    if (nTr === 9 && nG === 6 && /Situação: A fazer, Cancelada, Fazendo, Feita/.test(html) && /Agrupado por responsável/.test(html) && !/<script>alert|<img src=x/.test(html)) ok('PDF: 8 linhas + cabeçalho, 6 grupos e o resumo dos filtros'); else falha('pdf corpo: ' + JSON.stringify([nTr, nG, (html.match(/<p class=fil>[^<]*/) || [''])[0]]));
    const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null), pg.click('#view-relatorios .np-rel-pdf')]);
    if (popup) { await popup.waitForLoadState('domcontentloaded').catch(() => {}); const h1 = await popup.evaluate(() => { window.print = () => {}; return document.querySelector('h1')?.textContent; }).catch(() => null); if (h1 === 'Tarefas da equipe') ok('"Gerar PDF" abre a janela de impressão com o relatório'); else falha('pdf janela: ' + h1); await popup.close().catch(() => {}); }
    else falha('pdf: a janela não abriu');
    if (!escritas.length) ok('montar, filtrar, exportar e imprimir não gravam nada'); else falha('gravou: ' + JSON.stringify(escritas.slice(0, 3)));

    rel.push('4. Processos');
    await pg.click('#view-relatorios .np-rel-topo .np-seg button[data-k="processos"]'); await pg.waitForFunction(() => /de 3/.test(document.querySelector('#rel-conta')?.textContent || ''), null, { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(200);
    const p0 = await estado(pg);
    if (/^3 linhas de 3 · 8 colunas$/.test(p0.conta) && JSON.stringify(p0.cab) === JSON.stringify(['Processo', 'Cliente', 'Parte contrária', 'Tipo de ação', 'Fase', 'Situação', 'Responsável', 'Próximo prazo']) && p0.linhas[0][1] === 'Empresa Alfa Ltda') ok('base Processos: colunas padrão, 3 processos, ordem pelo cliente'); else falha('processos: ' + JSON.stringify([p0.conta, p0.cab]));
    await pg.check('#view-relatorios .np-rel-cols input[data-k="valor_causa"]'); await pg.selectOption('#view-relatorios #rel-grupo', 'cliente_nome'); await pg.waitForTimeout(150); const p1 = await estado(pg);
    const alfa = p1.linhas.find((l) => l[0] === '1000001-11.2026.8.26.0196');
    const iV = p1.cab.indexOf('Valor da causa');
    if (alfa && iV > 0 && /^R\$\s480\.000,50$/.test(alfa[iV]) && JSON.stringify(p1.grupos) === JSON.stringify(['Cliente: Empresa Alfa Ltda · 2', 'Cliente: Gama Indústria SA · 1'])) ok('valor da causa em reais e agrupamento por cliente'); else falha('processos valor/grupo: ' + JSON.stringify([alfa && alfa[iV], p1.cab, p1.grupos]));
    await pg.click('#view-relatorios .np-rel-xlsx'); await pg.waitForTimeout(200); const xl3 = await pg.evaluate(() => window.__xl);
    if (xl3 && xl3.aba === 'Processos' && xl3.cols.find((c) => c.k === 'valor_causa').tipo === 'moeda' && xl3.linhas.find((l) => l.numero_cnj === '1000001-11.2026.8.26.0196').valor_causa === 480000.5) ok('Excel de Processos: valor da causa como número em moeda'); else falha('excel processos: ' + JSON.stringify(xl3 && xl3.cols.map((c) => [c.k, c.tipo])));
    await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction(() => document.querySelector('#view-relatorios #rel-conta'), null, { timeout: 20000 }); await pg.waitForTimeout(400); const p2 = await estado(pg);
    if (p2.bases.includes('Processos*') && p2.cols.includes('valor_causa') && p2.grupos.length === 2) ok('ao recarregar, a tela volta como a pessoa deixou (base, colunas e grupo)'); else falha('volta: ' + JSON.stringify([p2.bases, p2.cols, p2.grupos]));
    if (!erros.length) ok('sem erro de script'); else falha('erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }

  rel.push('5. Modelos (tabela relatorio_modelos)');
  { const { ctx, pg, erros, escritas } = await abrir(b, {});
    const e = await estado(pg);
    if (JSON.stringify(e.modelos) === JSON.stringify(['— sem modelo —*', 'Prazos fatais', 'Da equipe para tarefas']) && JSON.stringify(e.grupoModelos) === JSON.stringify(['Meus modelos', 'Da equipe']) && !e.excluir) ok('lista: só os modelos da base aberta, separados em "Meus modelos" e "Da equipe"; sem modelo escolhido não há "Excluir"'); else falha('lista de modelos: ' + JSON.stringify([e.modelos, e.grupoModelos, e.excluir]));
    await pg.selectOption('#view-relatorios #rel-modelo', 'm1'); await pg.waitForTimeout(250); const e1 = await estado(pg);
    if (JSON.stringify(e1.cab) === JSON.stringify(['Título', 'Prazo fatal']) && /^5 linhas de 8/.test(e1.conta) && e1.grupos.length >= 4 && e1.excluir) ok('aplicar um modelo meu: colunas, situação, ordem e grupo do modelo; aparece "Excluir"; o que o modelo traz de desconhecido é ignorado'); else falha('aplicar modelo: ' + JSON.stringify([e1.cab, e1.conta, e1.grupos.length, e1.excluir]));
    await pg.check('#view-relatorios .np-rel-cols input[data-k="cliente_nome"]'); await pg.click('#view-relatorios .np-rel-salvar'); await pg.waitForTimeout(500);
    const j = await pg.evaluate(() => ({ titulo: document.querySelector('#modalHost h2, .np-modal-v3 h2')?.textContent, nome: document.querySelector('#rel-m-nome')?.value, subst: document.querySelector('#rel-m-subst')?.checked ?? null, comp: document.querySelector('#rel-m-comp')?.checked ?? null }));
    if (j.nome === 'Prazos fatais' && j.subst === true && j.comp === false) ok('"Salvar modelo…": nome do modelo aberto, "Substituir" marcado, "Disponível para toda a equipe" desmarcado'); else falha('janela salvar: ' + JSON.stringify(j));
    const n0 = escritas.length; await pg.check('#rel-m-comp'); await pg.evaluate(() => { [...document.querySelectorAll('#modalHost button, .np-modal-v3 button')].find((x) => /^Salvar$/.test(x.textContent.trim())).click(); }); await pg.waitForTimeout(700);
    const w1 = escritas.slice(n0).find((x) => /relatorio_modelos/.test(x)) || '';
    if (/^PATCH \/rest\/v1\/relatorio_modelos\?id=eq\.m1 /.test(w1) && /"compartilhado":true/.test(w1) && /"cols":\["titulo","cliente_nome","fatal_em"\]/.test(w1) && /"base":"tarefas"/.test(w1) && !/created_by/.test(w1)) ok('salvar substituindo: PATCH no modelo, com o formato novo e compartilhado; não envia autoria'); else falha('salvar (substituir): ' + w1);
    await pg.click('#view-relatorios .np-rel-salvar'); await pg.waitForTimeout(500); await pg.uncheck('#rel-m-subst'); await pg.fill('#rel-m-nome', 'Fatais por cliente'); const n1 = escritas.length;
    await pg.evaluate(() => { [...document.querySelectorAll('#modalHost button, .np-modal-v3 button')].find((x) => /^Salvar$/.test(x.textContent.trim())).click(); }); await pg.waitForTimeout(700);
    const w2 = escritas.slice(n1).find((x) => /relatorio_modelos/.test(x)) || '';
    if (/^POST \/rest\/v1\/relatorio_modelos/.test(w2) && /"nome":"Fatais por cliente"/.test(w2)) ok('salvar como novo: POST com o nome novo'); else falha('salvar (novo): ' + w2);
    await pg.click('#view-relatorios .np-rel-salvar'); await pg.waitForTimeout(500); await pg.fill('#rel-m-nome', '   '); const n2 = escritas.length;
    await pg.evaluate(() => { [...document.querySelectorAll('#modalHost button, .np-modal-v3 button')].find((x) => /^Salvar$/.test(x.textContent.trim())).click(); }); await pg.waitForTimeout(500);
    if (escritas.length === n2) ok('nome em branco: não grava'); else falha('nome em branco gravou: ' + escritas.slice(n2));
    await fecharForm(pg);
    await pg.selectOption('#view-relatorios #rel-modelo', 'm3'); await pg.waitForTimeout(250); const e3 = await estado(pg);
    if (JSON.stringify(e3.cab) === JSON.stringify(['Título', 'Responsável', 'Prazo ideal']) && /^8 linhas de 8/.test(e3.conta) && e3.excluir) ok('modelo da equipe criado por outra pessoa: a administradora aplica e pode excluir'); else falha('modelo da equipe (admin): ' + JSON.stringify([e3.cab, e3.conta, e3.excluir]));
    await pg.click('#view-relatorios .np-rel-excluir'); await pg.waitForTimeout(500); const n3 = escritas.length;
    const txtEx = await pg.evaluate(() => document.querySelector('#modalHost, .np-modal-v3')?.textContent || '');
    await pg.evaluate(() => { [...document.querySelectorAll('#modalHost button, .np-modal-v3 button')].find((x) => /^Excluir$/.test(x.textContent.trim())).click(); }); await pg.waitForTimeout(700);
    const w3 = escritas.slice(n3).find((x) => /relatorio_modelos/.test(x)) || '';
    if (/para toda a equipe/.test(txtEx) && /^DELETE \/rest\/v1\/relatorio_modelos\?id=eq\.m3/.test(w3)) ok('excluir: pede confirmação dizendo que some para toda a equipe e manda DELETE'); else falha('excluir: ' + JSON.stringify([txtEx.slice(0, 120), w3]));
    if (escritas.every((x) => /relatorio_modelos/.test(x))) ok('as únicas gravações da tela são nos modelos'); else falha('gravações estranhas: ' + JSON.stringify(escritas.filter((x) => !/relatorio_modelos/.test(x)).slice(0, 3)));
    if (!erros.length) ok('modelos: sem erro de script'); else falha('erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }
  { const { ctx, pg } = await abrir(b, { perfil: 'lucas' }); // colaborador com Processos; não é dono de nenhum modelo
    await pg.selectOption('#view-relatorios #rel-modelo', 'm3'); await pg.waitForTimeout(250); const e = await estado(pg);
    if (!e.modelos.some((m) => /Prazos fatais/.test(m)) && !e.excluir) ok('colaborador: não vê o modelo pessoal de outra pessoa e não tem "Excluir" no modelo da equipe'); else falha('colaborador modelos: ' + JSON.stringify([e.modelos, e.excluir]));
    await pg.click('#view-relatorios .np-rel-salvar'); await pg.waitForTimeout(500);
    const j = await pg.evaluate(() => ({ subst: !!document.querySelector('#rel-m-subst'), titulo: document.querySelector('#modalHost h2, .np-modal-v3 h2')?.textContent }));
    if (!j.subst && j.titulo === 'Salvar como modelo') ok('colaborador: no modelo de outra pessoa só pode "Salvar como modelo" (novo, dele)'); else falha('colaborador salvar: ' + JSON.stringify(j));
    await ctx.close(); }

  rel.push('6. Sem a tabela de modelos (antes da 0164): guarda neste navegador');
  { const { ctx, pg, erros, escritas } = await abrir(b, { semTabela: true });
    await pg.click('#view-relatorios .np-rel-salvar'); await pg.waitForTimeout(500);
    const j = await pg.evaluate(() => ({ local: document.querySelector('#rel-m-local')?.textContent || '', comp: !!document.querySelector('#rel-m-comp') }));
    await pg.fill('#rel-m-nome', 'Meu modelo local'); await pg.evaluate(() => { [...document.querySelectorAll('#modalHost button, .np-modal-v3 button')].find((x) => /^Salvar$/.test(x.textContent.trim())).click(); }); await pg.waitForTimeout(700);
    const e = await estado(pg);
    if (/só neste navegador/.test(j.local) && !j.comp && e.modelos.includes('Meu modelo local*') && !escritas.length && e.excluir) ok('sem a tabela: avisa que fica só neste navegador, não oferece compartilhar, guarda e lista o modelo, sem gravar no banco'); else falha('sem tabela: ' + JSON.stringify([j, e.modelos, escritas.slice(0, 2), e.excluir]));
    if (!erros.length) ok('sem a tabela: sem erro de script'); else falha('erros: ' + JSON.stringify(erros.slice(0, 3)));
    await ctx.close(); }

  rel.push('7. Cada pessoa só monta relatório do que enxerga');
  { const { ctx, pg } = await abrir(b, { perfil: 'clientes', modelos: [] }); // Marina: sem Processos, sem "tarefas da equipe"
    await pg.check('#view-relatorios [data-f="sit"] input[value="concluida"]').catch(() => {}); await pg.waitForTimeout(150);
    const e = await estado(pg);
    if (e.baseUnica === 'Tarefas e prazos' && !e.bases.length) ok('sem acesso a Processos: só a base Tarefas e prazos'); else falha('bases (sem processos): ' + JSON.stringify([e.baseUnica, e.bases]));
    if (/de 2/.test(e.conta) && JSON.stringify(e.linhas.map((l) => l[1]).sort()) === JSON.stringify(['Post da semana', 'Sem responsável nem prazo'])) ok('sem "tarefas da equipe": só as tarefas dela (responsável ou que ela abriu): 2 de 8'); else falha('recorte próprio: ' + JSON.stringify([e.conta, e.linhas.map((l) => l[1])]));
    if (!e.resp.includes('Caio Teste')) ok('os filtros só oferecem o que está no recorte dela'); else falha('filtro vaza nomes: ' + JSON.stringify(e.resp));
    await ctx.close(); }
  { const { ctx, pg } = await abrir(b, { perfil: 'controle', modelos: [] }); // tarefas da equipe: Jurídico, Acordos e Acompanhamento PJ
    const e = await estado(pg); const ids = await pg.evaluate(() => window.PP_RELATORIOS.estado().linhas);
    if (ids === 6 && JSON.stringify(e.bases) === JSON.stringify(['Tarefas e prazos*', 'Processos'])) ok('com "tarefas da equipe": as dos núcleos Jurídico, Acordos e Acompanhamento PJ (6 de 8); Sócios e Marketing ficam fora'); else falha('recorte de núcleos: ' + JSON.stringify([ids, e.bases]));
    await ctx.close(); }

  rel.push('8. Celular (375 px) e tema escuro');
  { const { ctx, pg, erros } = await abrir(b, { w: 375, h: 800, modelos: [] });
    const m = await pg.evaluate(() => { const v = document.querySelector('#view-relatorios'); const menor = Math.min(...[...v.querySelectorAll('*')].filter((x) => x.childNodes.length && [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && x.getClientRects().length).map((x) => parseFloat(getComputedStyle(x).fontSize)));
      const alvos = [...v.querySelectorAll('.np-rel-topo button, .np-rel select, .np-rel input[type=date], .np-rel input[type=text]')].filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().height));
      const pequenos = [...v.querySelectorAll('*')].filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).slice(0, 4).map((x) => x.tagName + '.' + x.className + ':' + x.textContent.trim().slice(0, 20));
      return { lat: document.documentElement.scrollWidth - document.documentElement.clientWidth, menor, alvoMin: Math.min(...alvos), linhas: v.querySelectorAll('.np-rel-prev tbody tr').length, pequenos }; });
    if (m.lat <= 0 && m.menor >= 12 && m.alvoMin >= 32 && m.linhas === 6 && !erros.length) ok(`375 px: sem rolagem lateral da página, texto a partir de ${m.menor}px, controles com ${m.alvoMin}px ou mais de altura`); else falha('375: ' + JSON.stringify({ m, erros: erros.slice(0, 2) }));
    await pg.screenshot({ path: path.join(OUT, 'relatorios-375-light.png'), fullPage: true });
    await ctx.close(); }
  { const { ctx, pg, erros } = await abrir(b, { tema: 'dark', modelos: [] });
    const c = await pg.evaluate(() => { const lum = (s) => { const m = s.match(/[\d.]+/g).map(Number); const f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
      const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; } return 'rgb(255,255,255)'; };
      const razao = (e) => { const a = lum(getComputedStyle(e).color), b = lum(fundo(e)); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
      const v = document.querySelector('#view-relatorios'); return [...v.querySelectorAll('.np-rel-cols label, .np-rel-f label, .np-rel-prev td, .np-rel-prev th, #rel-conta, .np-rel-cx h3')].slice(0, 80).map(razao).reduce((a, x) => Math.min(a, x), 99); });
    if (c >= 4.5 && !erros.length) ok(`tema escuro: contraste mínimo do texto ${c.toFixed(1)}:1`); else falha('tema escuro: ' + JSON.stringify({ c, erros: erros.slice(0, 2) }));
    await pg.screenshot({ path: path.join(OUT, 'relatorios-1440-dark.png'), fullPage: true });
    await ctx.close(); }

  await b.close(); srv.close();
  const txt = 'Laboratório — Relatórios (construtor)\n' + rel.join('\n') + '\n\n' + (falhas ? `${falhas} FALHA(S)` : 'Tudo certo') + '\n';
  fs.writeFileSync(path.join(OUT, 'relatorio.txt'), txt); console.log(txt); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
