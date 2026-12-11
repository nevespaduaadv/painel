// Laboratório da coleta do CRM comercial no Growth (Edge Function chatguru, rota /growth).
// Roda a função transpilada com um fetch falso (Supabase, Graph API e CRM) e confere o que seria gravado:
// só leitura no CRM, nada em leads, dado pessoal mínimo, paginação, incremental, limite de uso e falha que não derruba Meta/Instagram.
// Não entra no workflow (precisa do esbuild):  NODE_PATH=<pasta com esbuild> node docs/qa/growth-crm-lab.cjs
const path = require('path'); const os = require('os'); const fs = require('fs');
const FN = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'growth-crm-')), 'fn.cjs');
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '..', '..', 'supabase', 'functions', 'chatguru', 'index.ts')], outfile: FN, format: 'cjs', platform: 'node', target: 'node20', logLevel: 'error' });
const assert = require('assert');
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'eyJanon', SUPABASE_SERVICE_ROLE_KEY: 'eyJservice' };
let handler; globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } };
const chamadas = []; let cenario = {};
const resp = (status, body, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const negocio = (i, extra = {}) => ({ id: 'd' + i, title: 'Fulano ' + i, contact: { id: 'c' + i, name: 'Fulano ' + i, phone: '+55 (16) 99999-00' + String(i).padStart(2, '0'), email: 'f@x.com' },
  pipeline: { id: 'P1', name: 'Passivo Bancario' }, stage: { id: 's3', name: '03. Qualificação', position: 2 }, value: 0, currency: 'BRL', status: 'open', owner: { id: 'u1', name: 'SDR' },
  source: { id: 'o1', name: 'Meta Ads' }, lost_reason: null, meta_lead_id: '123' + i, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-10T10:00:00Z', stage_changed_at: '2026-12-05T10:00:00Z', won_at: null, lost_at: null,
  custom_fields: { campanha: 'C1', conjunto: 'Pub A', criativo: 'AD1', valor_da_divida: 'entre_100_e_300', telefone_do_formulario: '16999', 'E-mail': 'a@b', nome_da_empresa: 'X', cnpj: '00' }, ...extra });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)); const auth = (init.headers && (init.headers.Authorization || init.headers.authorization)) || '';
  chamadas.push({ host: u.host, path: u.pathname + u.search, auth, redirect: init.redirect, body: init.body });
  if (u.host === 'sb.test') {
    const p = u.pathname.replace('/rest/v1/', '');
    if (p === 'rpc/automacoes_token_valido') return resp(200, true);
    if (p === 'rpc/chatguru_segredos') return resp(200, { META_ACCESS_TOKEN: 'meta', META_AD_ACCOUNT_ID: 'act_1', ...(cenario.segredos || {}) });
    if (p === 'growth_crm_negocios') return resp(200, cenario.ultimoNeg ? [{ atualizado_em_crm: cenario.ultimoNeg }] : []);
    if (p === 'growth_crm_etapas') return resp(200, cenario.ultimoHist ? [{ entrou_em: cenario.ultimoHist }] : []);
    if (p === 'rpc/growth_crm_gravar') { const b = JSON.parse(init.body); return resp(200, { crm_negocios: b.negocios.length, crm_etapas: b.etapas.length }); }
    if (p === 'rpc/growth_gravar') return resp(200, { meta_anuncios: 0 });
    return resp(404, {});
  }
  if (u.host === 'graph.facebook.com') return resp(200, { data: [] });
  if (u.host === 'crm.test') {
    if (cenario.crmErro) return resp(cenario.crmErro, { error: { code: 'forbidden', message: 'sem permissão' } });
    if (u.pathname === '/api/v1/pipelines') return resp(200, { data: [{ id: 'P0', name: 'Clientes', stages: [] }, { id: 'P1', name: 'Passivo Bancario', stages: [{ id: 's1', name: '01. Entrada', position: 0, color: '#fff' }, { id: 's3', name: '03. Qualificação', position: 2 }] }] });
    if (u.pathname === '/api/v1/deals') {
      if (cenario.limite429 && !cenario.ja429) { cenario.ja429 = true; return resp(429, { error: { code: 'rate_limited' } }, { 'Retry-After': '1' }); }
      const cur = u.searchParams.get('cursor');
      if (!cur) return resp(200, { data: Array.from({ length: 100 }, (_, i) => negocio(i)), meta: { next_cursor: 'pg2' } });
      return resp(200, { data: [negocio(100, { status: 'lost', lost_reason: 'Sem resposta', lost_at: '2026-12-09T10:00:00Z' }), negocio(101, { status: 'won', won_at: '2026-12-09T10:00:00Z', lost_reason: { id: 'x', name: 'n/a' } }), { title: 'sem id' }], meta: { next_cursor: null } });
    }
    if (u.pathname === '/api/v1/deals/history') return resp(200, { data: [{ id: 'h1', deal_id: 'd1', pipeline_id: 'P1', stage: { id: 's3', name: '03. Qualificação', position: 2 }, entered_at: '2026-12-05T10:00:00Z', moved_by: { id: 'u1', name: 'SDR' } }, { id: 'h2', deal_id: 'd1', pipeline_id: 'P1', stage: { id: 's1', name: '01. Entrada', position: 0 }, entered_at: '2026-12-01T10:00:00Z', moved_by: null }, { id: 'h3', deal_id: null, entered_at: '2026-12-01T10:00:00Z' }], meta: { next_cursor: null } });
  }
  return resp(404, {});
};
require(FN);
const rodar = async (corpo = {}) => { chamadas.length = 0; const r = await handler(new Request('https://fn.test/chatguru/growth', { method: 'POST', headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })); return { status: r.status, j: await r.json() }; };
(async () => {
  let ok = 0; const t = (nome, cond) => { assert.ok(cond, nome); ok++; console.log('ok   ' + nome); };
  // 1) sem segredos do CRM: coleta segue, CRM não configurado, nenhuma chamada ao CRM
  cenario = {}; let r = await rodar();
  t('sem chave: coleta 200 e crm não configurado', r.status === 200 && r.j.crm && r.j.crm.configurado === false);
  t('sem chave: nenhuma chamada ao CRM', !chamadas.some((c) => c.host === 'crm.test'));
  // 2) configurado, primeira carga
  // (o cache de segredos fica em memória: recarrega o módulo)
  delete require.cache[require.resolve(FN)]; require(FN);
  cenario = { segredos: { CRM_API_KEY: 'chave-leitura', CRM_API_URL: 'https://crm.test/api/v1/' } }; r = await rodar();
  const crm = chamadas.filter((c) => c.host === 'crm.test');
  t('primeira carga: 200, 102 negócios e 2 etapas gravados', r.status === 200 && r.j.crm.negocios === 102 && r.j.crm.etapas === 2 && r.j.crm.completo === true);
  t('só GET no CRM, com Bearer e sem seguir redirecionamento', crm.length >= 4 && crm.every((c) => c.auth === 'Bearer chave-leitura' && c.redirect === 'error' && c.body === undefined));
  t('filtra pelo funil Passivo Bancario (P1) e pagina por cursor', crm.some((c) => c.path.startsWith('/api/v1/deals?') && c.path.includes('pipeline_id=P1') && c.path.includes('limit=100') && !c.path.includes('updated_since')) && crm.some((c) => c.path.includes('cursor=pg2')));
  const grav = chamadas.filter((c) => c.path.includes('rpc/growth_crm_gravar')).map((c) => JSON.parse(c.body));
  const n0 = grav[0].negocios[0];
  t('negócio: telefone só dígitos, sem nome/e-mail/título', n0.telefone === '5516999990000' && !('title' in n0) && !('nome' in n0) && !JSON.stringify(n0).includes('Fulano') && !JSON.stringify(n0).includes('f@x.com'));
  t('campos: mantém campanha/conjunto/criativo e descarta dado pessoal', n0.campos.campanha === 'C1' && n0.campos.conjunto === 'Pub A' && n0.campos.criativo === 'AD1' && n0.campos.valor_da_divida && !('telefone_do_formulario' in n0.campos) && !('E-mail' in n0.campos) && !('nome_da_empresa' in n0.campos) && !('cnpj' in n0.campos));
  const todos = grav.flatMap((g) => g.negocios);
  t('motivo de perda como texto ou objeto; negócio sem id descartado', todos.length === 102 && todos.find((x) => x.id === 'd100').motivo_perda === 'Sem resposta' && todos.find((x) => x.id === 'd101').motivo_perda === 'n/a' && todos.find((x) => x.id === 'd101').status === 'won');
  t('funil gravado com etapas em ordem (sem cor)', grav[0].funil.id === 'P1' && grav[0].funil.etapas.length === 2 && !('color' in grav[0].funil.etapas[0]));
  t('etapas: troca sem negócio descartada; movido_por por nome ou nulo', grav[0].etapas.length === 2 && grav[0].etapas[0].movido_por === 'SDR' && grav[0].etapas[1].movido_por === null);
  t('nada é gravado em leads', !chamadas.some((c) => /\/rest\/v1\/(leads|historico_fases|rpc\/lead)/.test(c.path)));
  t('log da coleta leva o resumo do CRM, sem a chave', (() => { const g = JSON.parse(chamadas.find((c) => c.path.includes('rpc/growth_gravar')).body); return g.log.crm.negocios === 102 && !JSON.stringify(g).includes('chave-leitura'); })());
  // 3) incremental: usa a última data menos um dia
  cenario = { ...cenario, ultimoNeg: '2026-12-10T10:00:00+00:00', ultimoHist: '2026-12-05T10:00:00+00:00' }; r = await rodar();
  t('incremental: updated_since e since com um dia de folga', chamadas.some((c) => c.path.includes('updated_since=2026-12-09T10')) && chamadas.some((c) => c.path.includes('/deals/history') && c.path.includes('since=2026-12-04T10')));
  cenario = { ...cenario }; r = await rodar({ crm_completo: true });
  t('crm_completo: relê tudo', !chamadas.some((c) => c.path.includes('updated_since')));
  // 4) limite de uso: espera e tenta de novo
  cenario = { ...cenario, limite429: true, ja429: false }; r = await rodar();
  t('429: tenta de novo e conclui', r.status === 200 && r.j.crm.negocios === 102);
  // 5) erro do CRM vira aviso e não derruba Meta/Instagram
  cenario = { segredos: cenario.segredos, crmErro: 403 }; r = await rodar();
  t('erro do CRM: coleta 200, aviso registrado, growth_gravar chamado', r.status === 200 && r.j.avisos.some((a) => /^CRM: /.test(a)) && chamadas.some((c) => c.path.includes('rpc/growth_gravar')) && !chamadas.some((c) => c.path.includes('rpc/growth_crm_gravar')));
  // 6) endereço sem https é recusado
  delete require.cache[require.resolve(FN)]; require(FN);
  cenario = { segredos: { CRM_API_KEY: 'k', CRM_API_URL: 'http://crm.test/api/v1' } }; r = await rodar();
  t('endereço sem https: recusado, sem chamada ao CRM', r.j.avisos.some((a) => /https/.test(a)) && !chamadas.some((c) => c.host === 'crm.test'));
  console.log(`\nTudo certo: ${ok} conferências.`);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
