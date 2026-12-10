// Laboratório da abertura do sistema (09/12/2026, pedido da sócia: "às vezes ao abrir o sistema ele fica nessa tela de carregamento").
// A causa reproduzida: um arquivo do sistema (ou a consulta do perfil) sem resposta deixava a Carteira vazia na tela, sem aviso.
//  - quem já tem sessão vê a tela "Abrindo o sistema…", nunca a Carteira vazia nem o login piscando;
//  - 15 s sem avanço: o sistema tenta de novo sozinho (uma vez); se repetir, mensagem com o botão "Tentar de novo";
//  - consulta do perfil que falha não vira "Acesso em análise";
//  - sem sessão, o login aparece como antes.
// Dados fictícios; toda chamada ao Supabase é interceptada. Usa os tempos reais (cerca de 1 min e meio).
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/abertura-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RAIZ, u); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = 'http://127.0.0.1:' + srv.address().port; res(srv); }); });
const EU = { id: 'u-ana', email: 'ana@lab.exemplo', nome: 'Ana Teste', papel: 'admin', acessos: [] };
(async () => {
  const srv = await servir(); const b = await chromium.launch(); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) falhas++; };
  // ctl: { modulo: 'trava'|'livre', perfil: 'ok'|'erro'|'vazio', sessao: bool }
  const abrir = async (ctl) => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });
    const sessao = { access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: EU.id, email: EU.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
    if (ctl.sessao !== false) await ctx.addInitScript(({ sessao, ref }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sessao)); localStorage.setItem('np-casca', 'v3'); localStorage.setItem('pp-tab', 'painel'); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { sessao, ref: REF });
    const cont = { perfil: 0, docs: 0, presos: [] };
    await ctx.route(/supabase\.co/, async (rota) => {
      const r = rota.request(); const u = new URL(r.url()); const p = u.pathname; const m = r.method();
      const json = (bd, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '0-0/' + (Array.isArray(bd) ? bd.length : 0) }, body: JSON.stringify(bd) });
      const unico = /vnd\.pgrst\.object/.test(r.headers()['accept'] || '');
      if (p.startsWith('/auth/v1/user')) return json(sessao.user);
      if (p.startsWith('/auth/v1/token')) return json({ ...sessao });
      if (p.startsWith('/realtime/')) return rota.abort();
      if (p.startsWith('/storage/')) return json({});
      if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
      if (p.startsWith('/rest/v1/perfis')) { cont.perfil++; if (ctl.perfil === 'erro') return json({ message: 'falha simulada', code: 'XX000' }, 500); if (ctl.perfil === 'vazio') return unico ? json(null) : json([]); return json(unico ? EU : [EU]); }
      if (p.startsWith('/rest/v1/v_colaboradores') || p.startsWith('/rest/v1/colaboradores')) return json(unico ? { id: 'c-ana', nome: 'Ana Teste', ativo: true, perfil_id: 'u-ana' } : [{ id: 'c-ana', nome: 'Ana Teste', ativo: true, perfil_id: 'u-ana' }]);
      if (p.startsWith('/rest/v1/')) return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
      return json({});
    });
    await ctx.route(/passivos\/tarefas\.js/, (rota) => { if (ctl.modulo === 'trava') { cont.presos.push(rota); return; } return rota.continue(); });
    const pg = await ctx.newPage(); const erros = []; pg.on('pageerror', e => erros.push('pageerror: ' + e.message));
    pg.on('framenavigated', f => { if (f === pg.mainFrame()) cont.docs++; });
    pg.goto(BASE + '/index.html#painel').catch(() => {});
    return { ctx, pg, erros, cont };
  };
  const estado = (pg) => pg.evaluate(() => { const vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none'; const a = document.getElementById('np-abrindo');
    return { abrindo: vis(a), login: vis(document.getElementById('login')), txt: a ? a.innerText.replace(/\s+/g, ' ').trim() : '', botao: vis(document.getElementById('np-abrindo-b')), perfil: typeof PP !== 'undefined' && !!PP.perfil, hoje: !!document.querySelector('#view-painel') && !document.querySelector('#view-painel').hidden && /Hoje|Meu dia/.test(document.body.innerText), corpo: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300) }; }).catch(() => ({ erro: true }));
  const esperar = async (pg, cond, ms) => { const t0 = Date.now(); for (;;) { const e = await estado(pg); if (!e.erro && cond(e)) return e; if (Date.now() - t0 > ms) return e; await pg.waitForTimeout(250); } };

  // ---------- 1. abertura normal ----------
  { const { ctx, pg, erros, cont } = await abrir({ modulo: 'livre', perfil: 'ok' });
    const visto = { abrindo: false, login: false, vazia: false }; const t0 = Date.now();
    for (;;) { const e = await estado(pg); if (!e.erro) { if (e.abrindo) visto.abrindo = true; if (e.login) visto.login = true; if (!e.abrindo && !e.login && /Conectando ao banco de dados/.test(e.corpo)) visto.vazia = true; if (e.perfil && !e.abrindo && e.hoje) break; } if (Date.now() - t0 > 12000) break; await pg.waitForTimeout(60); }
    const fim = await estado(pg);
    ok(visto.abrindo, 'abertura normal: a tela "Abrindo o sistema…" aparece enquanto carrega');
    ok(!visto.login, 'abertura normal: o formulário de login não pisca para quem já tem sessão');
    ok(!visto.vazia, 'abertura normal: a Carteira vazia ("Conectando ao banco de dados…") não chega a aparecer');
    ok(fim.hoje && !fim.abrindo && cont.docs === 1, 'abertura normal: o sistema abre em Hoje, sem recarregar ' + JSON.stringify({ docs: cont.docs, ms: Date.now() - t0 }));
    ok(!erros.length, 'abertura normal: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- 2. um arquivo sem resposta: tenta de novo sozinho e abre ----------
  { const ctl = { modulo: 'trava', perfil: 'ok' }; const { ctx, pg, erros, cont } = await abrir(ctl);
    const e3 = await esperar(pg, e => e.perfil && e.abrindo, 5000);
    ok(e3.abrindo && /Abrindo o sistema/.test(e3.txt) && !e3.login && !e3.botao, 'arquivo sem resposta: a tela de abertura cobre o sistema (antes aparecia a Carteira vazia)');
    await pg.screenshot({ path: path.join(OUT, 'abrindo.png') });
    const e7 = await esperar(pg, e => /conexão está lenta/.test(e.txt), 9000);
    ok(/conexão está lenta/.test(e7.txt) && !e7.botao, 'depois de 6 s: avisa que a conexão está lenta');
    ctl.modulo = 'livre'; /* a segunda tentativa encontra o arquivo */
    const fim = await esperar(pg, e => e.hoje && !e.abrindo, 22000);
    ok(cont.docs === 2 && fim.hoje && !fim.abrindo, '15 s sem avanço: o sistema tenta de novo sozinho e abre ' + JSON.stringify({ docs: cont.docs }));
    ok(await pg.evaluate(() => sessionStorage.getItem('np-abrir-de-novo')) === null, 'depois de abrir: a marca da tentativa automática é apagada');
    ok(!erros.length, 'arquivo sem resposta: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- 3. continua sem resposta: mensagem e botão, sem ficar recarregando ----------
  { const ctl = { modulo: 'trava', perfil: 'ok' }; const { ctx, pg, erros, cont } = await abrir(ctl);
    const e = await esperar(pg, x => x.botao, 40000);
    ok(cont.docs === 2 && e.botao && /O sistema não abriu/.test(e.txt) && /Não foi possível terminar de abrir/.test(e.txt), 'falha repetida: uma tentativa automática só; depois, mensagem e o botão "Tentar de novo" ' + JSON.stringify({ docs: cont.docs }));
    ok(e.abrindo && !e.login, 'falha repetida: a tela de abertura continua cobrindo o sistema');
    await pg.screenshot({ path: path.join(OUT, 'tentar-de-novo.png') });
    await pg.waitForTimeout(4000);
    ok(cont.docs === 2, 'falha repetida: não fica recarregando sozinho');
    ctl.modulo = 'livre'; await pg.click('#np-abrindo-b');
    const fim = await esperar(pg, x => x.hoje && !x.abrindo, 12000);
    ok(cont.docs === 3 && fim.hoje, '"Tentar de novo": recarrega e abre');
    ok(!erros.length, 'falha repetida: sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- 4. consulta do perfil falhando ----------
  { const ctl = { modulo: 'livre', perfil: 'erro' }; const { ctx, pg, cont } = await abrir(ctl);
    const e = await esperar(pg, x => x.botao, 14000);
    ok(cont.perfil >= 3 && e.botao && /Não foi possível falar com o banco de dados/.test(e.txt), 'perfil sem resposta: três tentativas e mensagem clara ' + JSON.stringify({ tentativas: cont.perfil }));
    ok(!/Acesso em análise/.test(e.corpo) && !e.login, 'perfil sem resposta: não mostra "Acesso em análise" nem o login');
    ctl.perfil = 'ok'; await pg.click('#np-abrindo-b');
    const fim = await esperar(pg, x => x.hoje && !x.abrindo, 12000);
    ok(fim.hoje, 'perfil volta a responder: "Tentar de novo" abre o sistema');
    await ctx.close(); }

  // ---------- 5. pessoa sem perfil e pessoa sem sessão ----------
  { const { ctx, pg } = await abrir({ modulo: 'livre', perfil: 'vazio' });
    const e = await esperar(pg, x => /Acesso em análise/.test(x.corpo), 8000);
    ok(/Acesso em análise/.test(e.corpo) && !e.abrindo, 'sem perfil: continua mostrando "Acesso em análise"');
    await ctx.close(); }
  { const { ctx, pg } = await abrir({ modulo: 'livre', perfil: 'ok', sessao: false });
    const e = await esperar(pg, x => x.login, 8000); await pg.waitForTimeout(600); const f = await estado(pg);
    ok(f.login && !f.abrindo, 'sem sessão: o login aparece e a tela de abertura não');
    await ctx.close(); }

  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
