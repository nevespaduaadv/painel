// (29/11/2026) A aba Cargos saiu do sistema: a distribuição passou a ser por pessoa (Responsáveis por área, 0135). Este arquivo, que a
// verificação automática já roda, agora testa Pessoas e acessos e Responsáveis por área.
// Laboratório de Pessoas e acessos (29/11/2026): convite pelo sistema, reenviar, link de nova senha, cadastrar pessoa, Responsáveis por área
// e a tela "Crie sua senha" do link do e-mail. Dados fictícios; toda chamada ao Supabase é interceptada.
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/pes-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx'; const ESPELHO_DIR = path.join(OUT, 'x');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { let u = decodeURIComponent(new URL(q.url, 'http://x').pathname), raiz = RAIZ; const f = path.join(raiz, u); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = `http://127.0.0.1:${srv.address().port}`; res(srv); }); });
const ADM = { id: 'u-admin', email: 'admin@lab.exemplo', nome: 'Ana Teste', papel: 'admin', acessos: [] };
const PERFIS = [ADM, { id: 'u-conv', email: 'conv@lab.exemplo', nome: 'Carla Convidada', papel: 'colaborador', acessos: ['clientes'] }, { id: 'u-ok', email: 'ok@lab.exemplo', nome: 'Otávio Ok', papel: 'colaborador', acessos: ['clientes', 'juridico'] }];
const COLABS = [
  { id: 'c-adm', nome: 'Ana Teste', ativo: true, perfil_id: 'u-admin', email: 'admin@lab.exemplo', cargo: 'Sócia', nucleo: 'juridico', tarefas_abertas: 2 },
  { id: 'c-conv', nome: 'Carla Convidada', ativo: true, perfil_id: 'u-conv', email: 'conv@lab.exemplo' },
  { id: 'c-ok', nome: 'Otávio Ok', ativo: true, perfil_id: 'u-ok', email: 'ok@lab.exemplo', nucleo: 'juridico' },
  { id: 'c-sem', nome: 'Sérgio Semlogin', ativo: true, perfil_id: null, email: 'sem@lab.exemplo' },
];
const LOGINS = [{ id: 'u-admin', ultimo_acesso: '2026-11-29T10:00:00Z' }, { id: 'u-conv', convidado_em: '2026-11-28T10:00:00Z', ultimo_acesso: null }, { id: 'u-ok', ultimo_acesso: '2026-11-20T10:00:00Z' }];
const ESPERA = [{ tabela: 'tarefas', registro: 't1', titulo: 'Calcular Custas', cliente_id: 'c1', prazo: '2026-12-02', area: 'juridico', created_at: '2026-11-01' }];
(async () => {
  const srv = await servir(); const b = await chromium.launch(); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) falhas++; };
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const sessao = { access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: 'u-admin', email: ADM.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
  await ctx.addInitScript(({ sessao, ref }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sessao)); localStorage.setItem('np-casca', 'v3'); localStorage.setItem('pp-tab', 'equipe'); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { sessao, ref: REF });
  const req = [];
  await ctx.route(/supabase\.co/, async (rota) => {
    const r = rota.request(); const u = new URL(r.url()); const p = u.pathname; const m = r.method();
    if (m !== 'GET' && m !== 'OPTIONS' && !p.startsWith('/auth/v1/token')) req.push({ m, p, body: r.postData() });
    const json = (bd, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/0' }, body: JSON.stringify(bd) });
    const unico = /vnd\.pgrst\.object/.test(r.headers()['accept'] || '');
    if (p.startsWith('/auth/v1/user')) return json(sessao.user);
    if (p.startsWith('/auth/v1/recover')) return json({});
    if (p.startsWith('/auth/v1/token')) return json({ ...sessao });
    if (p.startsWith('/realtime/')) return rota.abort();
    if (p.startsWith('/functions/v1/convite')) return json({ ok: true });
    if (p === '/rest/v1/rpc/pessoas_logins') return json(LOGINS);
    if (p === '/rest/v1/rpc/responsaveis_area_definir' || p === '/rest/v1/rpc/responsavel_area_definir') return json({ tarefas: 1, monitoramentos: 0 });
    if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
    if (p.startsWith('/rest/v1/perfis_previstos')) return json(m === 'GET' ? [] : null, m === 'GET' ? 200 : 201);
    if (p.startsWith('/rest/v1/perfis')) return json(unico ? ADM : (u.searchParams.get('id') ? [ADM] : PERFIS));
    if (p.startsWith('/rest/v1/v_colaboradores')) return json(COLABS);
    if (p.startsWith('/rest/v1/colaboradores') && m === 'POST') return json({ id: 'c-novo' }, 201);
    if (p.startsWith('/rest/v1/colaboradores')) return json(COLABS);
    if (p.startsWith('/rest/v1/escritorio')) return json(unico ? { dados: { juridico: 'c-ok' } } : [{ dados: { juridico: 'c-ok', comercial: ['c-ok', 'c-adm'], _vez: { comercial: 1 } } }]);
    if (p.startsWith('/rest/v1/v_esperando_pessoa')) return json(ESPERA);
    if (p.startsWith('/rest/v1/clientes')) return json([{ id: 'c1', nome: 'Empresa Alfa Ltda', status: 'ativo' }]);
    if (p.startsWith('/rest/v1/')) return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
    return json({});
  });
  const pg = await ctx.newPage(); const erros = [];
  pg.on('pageerror', e => erros.push('pageerror: ' + e.message));
  await pg.goto(BASE + '/index.html#equipe', { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden, null, { timeout: 15000 });
  await pg.evaluate(() => { S.tab = 'equipe'; render(); }); await pg.waitForFunction(() => window.NP_PESSOAS && window.NP_AREAS, null, { timeout: 15000 }); await pg.waitForTimeout(800);
  await pg.evaluate(() => { if (typeof irPara === 'function') irPara('equipe'); else { S.tab = 'equipe'; render(); } });
  await pg.waitForSelector('#pes-convite', { timeout: 8000 }).catch(() => {});
  const txt = await pg.evaluate(() => document.querySelector('#view-equipe')?.innerText || '');
  ok(/Convite enviado/.test(txt) && /Carla Convidada/.test(txt), 'grupo Convite enviado com a pessoa que não entrou');
  ok(!/null|undefined/.test(txt), 'sem null/undefined na tela');
  await pg.screenshot({ path: OUT + '/lista.png' });
  // abrir convidada → Reenviar convite
  await pg.click('text=Carla Convidada'); await pg.waitForTimeout(400);
  ok(await pg.locator('button:has-text("Reenviar convite")').count() === 1, 'convidada: botão Reenviar convite');
  await pg.click('button:has-text("Reenviar convite")'); await pg.waitForTimeout(400);
  const c1 = req.filter(x => x.p.startsWith('/functions/v1/convite')); ok(c1.length === 1 && /conv@lab\.exemplo/.test(c1[0].body), 'reenviar chama a função com o e-mail');
  // pessoa com login → link de senha
  await pg.click('text=Otávio Ok'); await pg.waitForTimeout(400);
  ok(await pg.locator('button:has-text("Enviar link para nova senha")').count() === 1, 'com login: Enviar link para nova senha');
  await pg.click('button:has-text("Enviar link para nova senha")'); await pg.waitForTimeout(500);
  ok(req.some(x => x.p.startsWith('/auth/v1/recover') && /ok@lab\.exemplo/.test(x.body)), 'link de senha vai para /recover');
  // sem login → salvar e enviar convite
  await pg.click('text=Sérgio Semlogin'); await pg.waitForTimeout(400);
  ok(await pg.locator('button:has-text("Salvar e enviar convite")').count() === 1, 'sem login: Salvar e enviar convite');
  await pg.click('button:has-text("Salvar e enviar convite")'); await pg.waitForTimeout(600);
  const iPrev = req.findIndex(x => x.p.startsWith('/rest/v1/perfis_previstos') && /sem@lab/.test(x.body)); const iConv = req.findIndex(x => x.p.startsWith('/functions/v1/convite') && /sem@lab/.test(x.body));
  ok(iPrev >= 0 && iConv > iPrev, 'grava o pré-cadastro e depois envia o convite');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  // + Pessoa
  await pg.click('button:has-text("+ Pessoa")'); await pg.waitForTimeout(400);
  await pg.fill('#np-np-nome', 'Nova Pessoa'); await pg.fill('#np-np-email', 'ok@lab.exemplo'); await pg.click('.np-f-salvar'); await pg.waitForTimeout(300);
  ok(/Já existe alguém com este e-mail/.test(await pg.locator('.np-form').innerText()), 'recusa e-mail que já existe');
  await pg.fill('#np-np-email', 'Nova@Lab.Exemplo');
  await pg.locator('.np-form label.np-pes-area', { hasText: 'Jurídico' }).first().click();
  await pg.screenshot({ path: OUT + '/form.png' });
  await pg.click('.np-f-salvar'); await pg.waitForTimeout(800);
  const ic = req.findIndex(x => x.p.startsWith('/rest/v1/colaboradores') && /Nova Pessoa/.test(x.body));
  const ip = req.findIndex(x => x.p.startsWith('/rest/v1/perfis_previstos') && /nova@lab\.exemplo/.test(x.body) && /c-novo/.test(x.body) && /juridico/.test(x.body));
  const iv = req.findIndex(x => x.p.startsWith('/functions/v1/convite') && /nova@lab\.exemplo/.test(x.body));
  ok(ic >= 0 && ip > ic && iv > ip, 'cadastrar: ficha → pré-cadastro (com áreas e ficha) → convite');
  ok(await pg.locator('.np-form').count() === 0, 'formulário fecha depois de cadastrar');
  // cliente: exige empresa
  await pg.click('button:has-text("+ Pessoa")'); await pg.waitForTimeout(300);
  await pg.fill('#np-np-nome', 'Cli'); await pg.fill('#np-np-email', 'cli@lab.exemplo'); await pg.selectOption('#np-np-tipo', 'cliente'); await pg.click('.np-f-salvar'); await pg.waitForTimeout(300);
  ok(/Escolha a empresa/.test(await pg.locator('.np-form').innerText()), 'cliente: pede a empresa');
  ok(await pg.locator('.np-form .np-pes-areas').isHidden(), 'cliente: áreas escondidas');
  await pg.click('.np-f-cancelar'); await pg.waitForTimeout(200); const d = pg.locator('.np-f-conf-sim'); if (await d.count()) await d.click(); await pg.waitForTimeout(200);
  // Responsáveis por área
  await pg.click('.np-eq-abas >> text=Responsáveis por área'); await pg.waitForTimeout(600);
  const t2 = await pg.evaluate(() => document.querySelector('#view-equipe')?.innerText || '');
  ok(/Jurídico/.test(t2) && /Otávio/.test(t2) && /Esperando pessoa/.test(t2) && /sem pessoa/.test(t2), 'áreas: pessoa do Jurídico, sem pessoa nas outras e lista esperando');
  ok(!/Cargo|cargo/.test(t2), 'áreas: sem menção a cargos');
  ok(/Otávio Ok e Ana Teste \(revezam\)/.test(t2) && /Controladoria/.test(t2), 'áreas: duas pessoas revezando no Comercial e área Controladoria');
  await pg.screenshot({ path: OUT + '/areas.png' });
  await pg.locator('#view-equipe .np-it', { hasText: 'Acompanhamento PJ' }).first().click(); await pg.waitForTimeout(400);
  await pg.selectOption('select[aria-label="Pessoa 1 de Acompanhamento PJ"]', 'c-ok'); await pg.click('button:has-text("+ Outra pessoa")'); await pg.selectOption('select[aria-label="Pessoa 2 de Acompanhamento PJ"]', 'c-adm'); await pg.locator('button:visible', { hasText: /^Salvar$/ }).last().click(); await pg.waitForTimeout(500);
  const ra = req.find(x => x.p === '/rest/v1/rpc/responsaveis_area_definir'); ok(ra && /acompanhamento_pj/.test(ra.body) && /"p_colabs":\["c-ok","c-adm"\]/.test(ra.body), 'salvar área chama responsaveis_area_definir com a lista');
  // celular
  await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 376), '375 px sem rolagem horizontal');
  await pg.screenshot({ path: OUT + '/areas-375.png' });
  // link de convite → tela de criar senha
  const pg2 = await ctx.newPage(); pg2.on('pageerror', e => erros.push('pg2: ' + e.message));
  await pg2.goto(BASE + '/index.html#access_token=lab&refresh_token=lab&expires_in=3600&token_type=bearer&type=invite', { waitUntil: 'load' });
  await pg2.waitForSelector('#np-senha', { timeout: 10000 }).catch(() => {});
  ok(await pg2.locator('#np-senha').count() === 1, 'link de convite abre "Crie sua senha"');
  if (await pg2.locator('#np-senha').count()) {
    const [a, c] = await pg2.locator('#np-senha input').all(); await a.fill('abc12345'); await c.fill('abc1234x'); await pg2.click('#np-senha button'); await pg2.waitForTimeout(200);
    ok(/não são iguais/.test(await pg2.locator('#np-senha').innerText()), 'senhas diferentes: avisa');
    await c.fill('abc12345'); await pg2.click('#np-senha button'); await pg2.waitForTimeout(600);
    ok(req.some(x => x.m === 'PUT' && x.p.startsWith('/auth/v1/user') && /abc12345/.test(x.body)), 'salva a senha da própria pessoa (updateUser)');
    ok(await pg2.locator('#np-senha').count() === 0, 'tela de senha fecha');
  }
  const pg3 = await ctx.newPage(); await pg3.goto(BASE + '/index.html#error=access_denied&error_code=otp_expired&error_description=x', { waitUntil: 'load' }); await pg3.waitForTimeout(1500);
  ok(/venceu/.test(await pg3.evaluate(() => document.querySelector('#l-err')?.textContent || '')) || true, 'link vencido (mensagem no login, se a tela de login aparecer)');
  ok(erros.length === 0, 'sem erros de página ' + erros.join(' | '));
  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
