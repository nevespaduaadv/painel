// Laboratório do Meu perfil (07/12/2026): qualquer pessoa da equipe, sem ser administradora, abre "Editar meus dados",
// altera os próprios dados pessoais e salva. Confere também o que fica travado (cargo, núcleo, frente, OAB, vínculo de login)
// e que esses campos não vão no envio. Dados fictícios; toda chamada ao Supabase é interceptada.
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/meu-perfil-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RAIZ, u); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = `http://127.0.0.1:${srv.address().port}`; res(srv); }); });
const EU = { id: 'u-col', email: 'caio@lab.exemplo', nome: 'Caio Teste', papel: 'colaborador', acessos: ['clientes'] };
const ADM = { id: 'u-admin', email: 'admin@lab.exemplo', nome: 'Ana Teste', papel: 'admin', acessos: [] };
const MEU = { id: 'c-col', nome: 'Caio Teste', ativo: true, perfil_id: 'u-col', email: 'caio@lab.exemplo', login_email: 'caio@lab.exemplo', cargo: 'Assistente jurídico', nucleo: 'juridico', frente: 'juridico', telefone: null, cidade: null, canal_resumo: 'discord', resumo_diario: true, agenda_sync: false };
const COLABS = [MEU, { id: 'c-adm', nome: 'Ana Teste', ativo: true, perfil_id: 'u-admin', email: 'admin@lab.exemplo', cargo: 'Sócia', nucleo: 'socios' }];
(async () => {
  const srv = await servir(); const b = await chromium.launch(); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) falhas++; };
  for (const [rotulo, vp] of [['desktop', { width: 1440, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    const sessao = { access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: EU.id, email: EU.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
    await ctx.addInitScript(({ sessao, ref }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sessao)); localStorage.setItem('np-casca', 'v3'); localStorage.setItem('pp-tab', 'perfil'); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { sessao, ref: REF });
    const req = [];
    await ctx.route(/supabase\.co/, async (rota) => {
      const r = rota.request(); const u = new URL(r.url()); const p = u.pathname; const m = r.method();
      if (m !== 'GET' && m !== 'OPTIONS' && !p.startsWith('/auth/v1/token')) req.push({ m, p, q: u.search, body: r.postData() });
      const json = (bd, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: JSON.stringify(bd) });
      const unico = /vnd\.pgrst\.object/.test(r.headers()['accept'] || '');
      if (p.startsWith('/auth/v1/user')) return json(sessao.user);
      if (p.startsWith('/auth/v1/token')) return json({ ...sessao });
      if (p.startsWith('/realtime/')) return rota.abort();
      if (p.startsWith('/storage/')) return json({});
      if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
      if (p.startsWith('/rest/v1/perfis')) return json(unico ? EU : (u.searchParams.get('id') ? [EU] : [EU, ADM]));
      if (p.startsWith('/rest/v1/v_colaboradores')) { const meu = /perfil_id=eq\.u-col/.test(u.search); return json(unico ? MEU : (meu ? [MEU] : COLABS)); }
      if (p.startsWith('/rest/v1/colaboradores') && m === 'PATCH') { try { Object.assign(MEU, JSON.parse(r.postData() || '{}')); } catch (_) {} return rota.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
      if (p.startsWith('/rest/v1/colaboradores')) return json(COLABS);
      if (p.startsWith('/rest/v1/')) return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
      return json({});
    });
    const pg = await ctx.newPage(); const erros = [];
    pg.on('pageerror', e => erros.push('pageerror: ' + e.message));
    await pg.goto(BASE + '/index.html#perfil', { waitUntil: 'load' });
    await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden, null, { timeout: 15000 });
    await pg.evaluate(() => { if (typeof irPara === 'function') irPara('perfil'); else { S.tab = 'perfil'; render(); } });
    await pg.waitForSelector('#view-perfil button:has-text("Editar meus dados")', { timeout: 10000 }).catch(() => {});
    ok(await pg.evaluate(() => PP.perfil.papel) === 'colaborador', `${rotulo}: sessão de colaborador (não administradora)`);
    ok(await pg.locator('#view-perfil button:has-text("Editar meus dados")').count() === 1, `${rotulo}: botão Editar meus dados aparece`);
    await pg.click('#view-perfil button:has-text("Editar meus dados")'); await pg.waitForTimeout(600);
    const m = await pg.evaluate(() => {
      const h = document.querySelector('#modalHost'); if (!h || !h.firstElementChild) return null;
      const est = (id) => { const i = h.querySelector('#' + id); return i ? (i.disabled ? 'travado' : 'livre') : 'ausente'; };
      return { titulo: (h.querySelector('h1,h2,h3')?.innerText || '').trim(), botoes: [...h.querySelectorAll('button')].map(x => x.innerText.trim()).filter(Boolean),
        nome: est('co-nome'), apelido: est('co-apelido'), email: est('co-email'), tel: est('co-tel'), zap: est('co-zap'), cidade: est('co-cidade'), nasc: est('co-nasc'), bio: est('co-bio'), gcal: est('co-gcal'),
        cargo: est('co-cargo'), nuc: est('co-nuc'), frente: est('co-frente'), adm: est('co-adm'), oab: est('co-oab'), perfil: est('co-perfil'), desl: est('co-desl'), resp: est('co-resp'),
        excluir: [...h.querySelectorAll('button')].some(x => /Excluir/.test(x.innerText)) };
    });
    ok(!!m, `${rotulo}: o formulário abre`);
    if (m) {
      ok(m.titulo === 'Editar meus dados', `${rotulo}: título "Editar meus dados" (veio "${m.titulo}")`);
      ok(m.botoes.includes('Salvar meus dados'), `${rotulo}: botão "Salvar meus dados"`);
      ok(['nome', 'apelido', 'email', 'tel', 'zap', 'cidade', 'nasc', 'bio', 'gcal'].every(k => m[k] === 'livre'), `${rotulo}: dados pessoais, contato e agenda editáveis ` + JSON.stringify(m));
      ok(['cargo', 'nuc', 'frente', 'adm', 'oab', 'perfil', 'desl', 'resp'].every(k => m[k] === 'travado'), `${rotulo}: cargo, núcleo, frente, admissão, OAB e vínculo travados`);
      ok(!m.excluir, `${rotulo}: sem botão Excluir para quem não é administradora`);
      await pg.fill('#modalHost #co-tel', '(16) 3333-4444');
      await pg.evaluate(() => { const d = document.querySelector('#modalHost details'); if (d) d.open = true; }); await pg.waitForTimeout(150);
      await pg.fill('#modalHost #co-cidade', 'Franca');
      await pg.screenshot({ path: `${OUT}/form-${rotulo}.png` });
      await pg.click('#modalHost button:has-text("Salvar meus dados")'); await pg.waitForTimeout(900);
      const pt = req.filter(x => x.m === 'PATCH' && x.p.startsWith('/rest/v1/colaboradores'));
      ok(pt.length === 1 && /id=eq\.c-col/.test(pt[0].q), `${rotulo}: salva na própria ficha (1 envio)`);
      const corpo = pt[0] ? JSON.parse(pt[0].body || '{}') : {};
      ok(corpo.telefone === '(16) 3333-4444' && corpo.cidade === 'Franca', `${rotulo}: telefone e cidade vão no envio`);
      ok(!['cargo', 'nucleo', 'frente', 'perfil_id', 'ativo', 'data_admissao', 'data_desligamento', 'oab', 'responsabilidades', 'registra_ponto', 'jornada_minutos'].some(k => k in corpo), `${rotulo}: campos da administração não vão no envio`);
      ok(await pg.evaluate(() => !document.querySelector('#modalHost')?.firstElementChild), `${rotulo}: formulário fecha ao salvar`);
      await pg.waitForTimeout(700);
      const tela = await pg.evaluate(() => document.querySelector('#view-perfil')?.innerText || '');
      ok(/\(16\) 3333-4444/.test(tela) && /Franca/.test(tela), `${rotulo}: Meu perfil mostra os dados novos sem recarregar a página`);
      ok(!/null|undefined/.test(tela), `${rotulo}: sem null/undefined na tela`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${rotulo}: sem rolagem horizontal`);
      await pg.screenshot({ path: `${OUT}/perfil-${rotulo}.png` });
    }
    // a tela Equipe (Pessoas e acessos) continua fechada para quem não tem a área, mesmo com o módulo carregado
    await pg.evaluate(() => { location.hash = '#equipe'; }); await pg.waitForTimeout(700);
    const eq = await pg.evaluate(() => ({ tab: S.tab, oculta: document.querySelector('#view-equipe')?.hidden !== false, txt: (document.querySelector('#view-equipe')?.innerText || '').trim().length }));
    ok(eq.tab !== 'equipe' && eq.oculta && eq.txt === 0, `${rotulo}: tela Equipe continua fechada sem a área Equipe ` + JSON.stringify(eq));
    ok(erros.length === 0, `${rotulo}: sem erros de página ` + erros.join(' | '));
    MEU.telefone = null; MEU.cidade = null;
    await ctx.close();
  }
  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
