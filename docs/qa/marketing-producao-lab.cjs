// Laboratório da Produção de conteúdo › “Puxar da pauta” (09/12/2026, pedido da sócia):
//  - ao criar um cartão (ou pela barra), a pessoa puxa uma pauta que já está na Pauta de conteúdo para a lista que quiser;
//  - o cartão nasce com título, descrição, legenda, data, formato e responsável, ligado à pauta;
//  - a situação da pauta acompanha a lista: “Em produção” → em produção; “Aguardando aprovação” → aguardando aprovação;
//  - pauta agendada, publicada ou cancelada não é mexida, e “aprovado” continua sendo só das sócias.
// Dados fictícios; toda chamada ao Supabase é interceptada.
const { chromium } = require('playwright'); require('./_popup.cjs'); const fs = require('fs'); const path = require('path'); const http = require('http');
const RAIZ = process.cwd(); const OUT = process.argv[2] || '/tmp/marketing-producao-lab'; fs.mkdirSync(OUT, { recursive: true });
const REF = 'ksdwzljfjfucjevdqxvx';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
let BASE = '';
const servir = () => new Promise((res) => { const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(RAIZ, u); if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); srv.listen(0, '127.0.0.1', () => { BASE = 'http://127.0.0.1:' + srv.address().port; res(srv); }); });
const EU = { id: 'u-iris', email: 'iris@lab.exemplo', nome: 'Íris Teste', papel: 'colaborador', acessos: ['marketing'] };
const COLABS = [{ id: 'c-iris', nome: 'Íris Teste', ativo: true, perfil_id: 'u-iris', nucleo: 'marketing' }, { id: 'c-ana', nome: 'Ana Teste', ativo: true, perfil_id: 'u-ana', nucleo: 'socios' }];
const LISTAS = [{ chave: 'ideias', nome: 'Ideias', ordem: 10 }, { chave: 'planejamento', nome: 'Planejamento', ordem: 20 }, { chave: 'producao', nome: 'Em produção', ordem: 30 }, { chave: 'aprovacao', nome: 'Aguardando aprovação', ordem: 40 }];
const novoEstado = () => ({
  pautas: [
    { id: 'p1', titulo: 'Reels de bastidores', descricao: 'Quem grava: equipe.\nRoteiro fictício.', legenda: 'Legenda fictícia do reels.', formato: 'reels', canais: ['instagram'], data_prevista: '2026-12-14', hora_prevista: null, status: 'aprovado', responsavel_id: 'c-iris' },
    { id: 'p2', titulo: 'Carrossel institucional', descricao: 'Sete lâminas fictícias.', legenda: null, formato: 'carrossel', canais: ['instagram'], data_prevista: '2026-12-15', hora_prevista: null, status: 'aprovado', responsavel_id: 'c-iris' },
    { id: 'p3', titulo: 'Artigo já no quadro', descricao: null, legenda: null, formato: 'artigo', canais: ['blog'], data_prevista: '2026-12-17', hora_prevista: null, status: 'em_aprovacao', responsavel_id: null },
    { id: 'p4', titulo: 'Story agendado', descricao: null, legenda: null, formato: 'story', canais: ['instagram'], data_prevista: '2026-12-18', hora_prevista: null, status: 'agendado', responsavel_id: null },
    { id: 'p5', titulo: 'Post publicado', descricao: null, legenda: null, formato: 'estatico', canais: ['instagram'], data_prevista: '2026-12-01', hora_prevista: null, status: 'publicado', responsavel_id: null },
  ],
  cards: [
    { id: 'k1', titulo: 'Artigo já no quadro', descricao: null, coluna: 'aprovacao', ordem: 10, etiquetas: [], checklist: [], membros: [], anexos: [], pauta_id: 'p3', arquivado: false, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' },
    { id: 'k2', titulo: 'Ideia solta', descricao: null, coluna: 'ideias', ordem: 10, etiquetas: [], checklist: [], membros: [], anexos: [], pauta_id: null, arquivado: false, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' },
  ], seq: 0,
});
(async () => {
  const srv = await servir(); const b = await chromium.launch(); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) falhas++; };
  const abrir = async (vp = { width: 1440, height: 900 }) => {
    const E = novoEstado(); const ctx = await b.newContext({ viewport: vp });
    const sessao = { access_token: 'lab', refresh_token: 'lab', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id: EU.id, email: EU.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
    await ctx.addInitScript(({ sessao, ref }) => { try { if (!sessionStorage.getItem('lab')) { localStorage.clear(); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sessao)); localStorage.setItem('np-casca', 'v3'); localStorage.setItem('pp-tab', 'painel'); sessionStorage.setItem('lab', '1'); } } catch (_) {} }, { sessao, ref: REF });
    const req = [];
    await ctx.route(/supabase\.co/, async (rota) => {
      const r = rota.request(); const u = new URL(r.url()); const p = u.pathname; const m = r.method(); const sp = u.searchParams;
      let corpo = null; try { corpo = JSON.parse(r.postData() || 'null'); } catch (_) {}
      if (m !== 'GET' && m !== 'OPTIONS' && m !== 'HEAD' && !p.startsWith('/auth/v1/token')) req.push({ m, p, q: decodeURIComponent(u.search), corpo });
      const json = (bd, status = 200) => rota.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '0-0/' + (Array.isArray(bd) ? bd.length : 0) }, body: JSON.stringify(bd) });
      const unico = /vnd\.pgrst\.object/.test(r.headers()['accept'] || '');
      const idEq = () => { const v = sp.get('id'); return v && v.startsWith('eq.') ? v.slice(3) : null; };
      if (p.startsWith('/auth/v1/user')) return json(sessao.user);
      if (p.startsWith('/auth/v1/token')) return json({ ...sessao });
      if (p.startsWith('/realtime/')) return rota.abort();
      if (p.startsWith('/storage/')) return json({});
      if (p.startsWith('/rest/v1/rpc/')) return json(m === 'POST' ? [] : null);
      if (p.startsWith('/rest/v1/perfis')) return json(unico ? EU : [EU]);
      if (p.startsWith('/rest/v1/v_colaboradores') || p.startsWith('/rest/v1/colaboradores')) return json(unico ? COLABS[0] : COLABS);
      if (p.startsWith('/rest/v1/mkt_listas')) return json(LISTAS);
      if (p.startsWith('/rest/v1/mkt_etiquetas')) return json([]);
      if (p.startsWith('/rest/v1/mkt_producao_comentarios')) return json(m === 'GET' ? [] : {}, m === 'GET' ? 200 : 201);
      if (p.startsWith('/rest/v1/mkt_producao')) {
        if (m === 'POST') { const c = { id: 'n' + (++E.seq), descricao: null, etiquetas: [], checklist: [], membros: [], anexos: [], pauta_id: null, arquivado: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...corpo }; E.cards.push(c); return json(unico ? c : [c], 201); }
        if (m === 'PATCH') { const c = E.cards.find(x => x.id === idEq()); if (c) Object.assign(c, corpo); return json(c ? [c] : []); }
        return json(E.cards.filter(c => !c.arquivado));
      }
      if (p.startsWith('/rest/v1/pautas_comentarios')) return json(m === 'GET' ? [] : {}, m === 'GET' ? 200 : 201);
      if (p.startsWith('/rest/v1/pautas') || p.startsWith('/rest/v1/v_pautas')) {
        if (m === 'PATCH') { const x = E.pautas.find(y => y.id === idEq()); if (x) Object.assign(x, corpo); return json(x ? [x] : []); }
        let l = E.pautas.slice(); const id = idEq(); if (id) l = l.filter(x => x.id === id);
        const ids = sp.get('id'); if (ids && ids.startsWith('in.')) { const s = ids.slice(4, -1).split(',').map(z => z.replace(/"/g, '')); l = l.filter(x => s.includes(x.id)); }
        const st = sp.get('status'); if (st && st.startsWith('not.in.')) { const s = st.slice(8, -1).split(','); l = l.filter(x => !s.includes(x.status)); }
        return unico ? (l[0] ? json(l[0]) : json({ message: 'nenhum', code: 'PGRST116' }, 406)) : json(l);
      }
      if (p.startsWith('/rest/v1/')) return unico ? json({ message: 'nenhum', code: 'PGRST116' }, 406) : json([]);
      return json({});
    });
    const pg = await ctx.newPage(); const erros = []; pg.on('pageerror', e => erros.push('pageerror: ' + e.message));
    await pg.goto(BASE + '/index.html#painel', { waitUntil: 'load' });
    await pg.waitForFunction(() => typeof PP !== 'undefined' && PP.perfil && document.querySelector('#login')?.hidden, null, { timeout: 15000 });
    await pg.waitForTimeout(900);
    await pg.evaluate(() => { if (typeof irPara === 'function') irPara('mkt-producao'); else { S.tab = 'mkt-producao'; render(); } });
    await pg.waitForSelector('#view-mkt-producao .np-mp-col', { timeout: 15000 }); await pg.waitForTimeout(500);
    return { ctx, pg, erros, req, E };
  };
  const coluna = (pg, k) => pg.evaluate((k) => [...document.querySelectorAll(`.np-mp-col[data-col="${k}"] .np-mp-card`)].map(c => c.textContent), k);
  const dlg = '[role="dialog"]';
  const itens = (pg) => pg.evaluate(() => [...document.querySelectorAll('.np-mp-px li')].map(li => li.textContent));

  // ---------- puxar pela barra, para “Em produção” ----------
  { const { ctx, pg, erros, req, E } = await abrir();
    ok(await pg.locator('#view-mkt-producao button:has-text("Puxar da pauta")').count() === 1, 'barra: existe o botão “Puxar da pauta”');
    await pg.click('#view-mkt-producao button:has-text("Puxar da pauta")'); await pg.waitForSelector('.np-mp-px li'); await pg.waitForTimeout(300);
    const l = await itens(pg);
    ok(l.length === 3 && l.some(t => /Reels de bastidores/.test(t)) && l.some(t => /Carrossel institucional/.test(t)) && l.some(t => /Story agendado/.test(t)), 'lista: só as pautas em aberto e sem cartão (veio ' + l.length + ')');
    ok(!l.some(t => /Artigo já no quadro|Post publicado/.test(t)), 'lista: a pauta que já tem cartão e a publicada ficam de fora');
    ok(l.some(t => /14\/12\/2026/.test(t) && /Reels/.test(t) && /aprovado para postar/.test(t)), 'lista: cada pauta mostra data, formato e situação');
    const lista = await pg.evaluate(() => ({ v: document.querySelector('#mp-px-lista')?.value, aviso: document.querySelector('#mp-px-aviso')?.textContent }));
    ok(lista.v === 'producao' && /em produção/.test(lista.aviso), 'pela barra: a lista sugerida é “Em produção” e o aviso diz o que acontece com a pauta');
    await pg.click(`${dlg} button:has-text("Puxar para o quadro")`); await pg.waitForTimeout(500);
    ok(req.filter(x => x.m === 'POST' && x.p.endsWith('/mkt_producao')).length === 0 && await pg.locator('.np-mp-px').count() === 1, 'sem nada marcado: não cria cartão e a janela continua aberta');
    await pg.fill('#mp-px-busca', 'reels'); await pg.waitForTimeout(200);
    ok((await itens(pg)).length === 1, 'busca: filtra pelo título');
    await pg.check('.np-mp-px input[type=checkbox]'); await pg.fill('#mp-px-busca', ''); await pg.waitForTimeout(200);
    await pg.locator('.np-mp-px li:has-text("Carrossel institucional") input').check();
    await pg.screenshot({ path: path.join(OUT, 'puxar-da-pauta.png') });
    await pg.click(`${dlg} button:has-text("Puxar para o quadro")`); await pg.waitForTimeout(1200);
    const posts = req.filter(x => x.m === 'POST' && x.p.endsWith('/mkt_producao')).map(x => x.corpo);
    const c1 = posts.find(x => x.pauta_id === 'p1') || {};
    ok(posts.length === 2 && posts.every(x => x.coluna === 'producao'), 'duas pautas marcadas: dois cartões criados em “Em produção”');
    ok(c1.titulo === 'Reels de bastidores' && c1.data_entrega === '2026-12-14' && /Roteiro fictício/.test(c1.descricao || '') && /Legenda:\nLegenda fictícia do reels\./.test(c1.descricao || ''), 'cartão: leva título, data, descrição e legenda da pauta');
    ok(JSON.stringify(c1.etiquetas) === JSON.stringify([{ nome: 'Reels', cor: 'roxo' }]) && JSON.stringify(c1.membros) === JSON.stringify(['c-iris']), 'cartão: leva o formato como etiqueta e o responsável como membro');
    const pat = req.filter(x => x.m === 'PATCH' && x.p.endsWith('/pautas'));
    ok(pat.length === 2 && pat.every(x => x.corpo.status === 'em_producao') && E.pautas.find(x => x.id === 'p1').status === 'em_producao', 'pauta: as duas passam a “em produção”');
    const col = await coluna(pg, 'producao');
    ok(col.length === 2 && col.every(t => /na pauta: em produção/.test(t)) && await pg.locator('.np-mp-px').count() === 0, 'quadro: os cartões aparecem na lista com a marca “na pauta: em produção” e a janela fecha');
    await pg.screenshot({ path: path.join(OUT, 'quadro-com-pautas.png') });

    // mover para “Aguardando aprovação” leva a pauta junto
    await pg.locator('.np-mp-col[data-col="producao"] .np-mp-card:has-text("Reels de bastidores") .np-mp-abrir').click(); await pg.waitForTimeout(700);
    await pg.click('button:has-text("Mover para…")'); await pg.waitForTimeout(300);
    await pg.locator('[role="menu"] >> text=Aguardando aprovação').first().click(); await pg.waitForTimeout(1100);
    ok(E.pautas.find(x => x.id === 'p1').status === 'em_aprovacao' && E.cards.find(x => x.pauta_id === 'p1').coluna === 'aprovacao', 'mover para “Aguardando aprovação”: a pauta passa a “aguardando aprovação”');
    ok((await coluna(pg, 'aprovacao')).some(t => /Reels de bastidores/.test(t) && /na pauta: aguardando aprovação/.test(t)), 'quadro: a marca do cartão acompanha');
    ok(await pg.locator('button:has-text("Enviar para a pauta")').count() === 0, 'cartão puxado não oferece “Enviar para a pauta” (já está lá)');
    // voltar para “Em produção”
    await pg.click('button:has-text("Mover para…")'); await pg.waitForTimeout(300);
    await pg.locator('[role="menu"] >> text=Em produção').first().click(); await pg.waitForTimeout(1100);
    ok(E.pautas.find(x => x.id === 'p1').status === 'em_producao', 'voltar para “Em produção”: a pauta volta a “em produção”');
    // lista sem regra não mexe na pauta
    const n0 = req.filter(x => x.m === 'PATCH' && x.p.endsWith('/pautas')).length;
    await pg.click('button:has-text("Mover para…")'); await pg.waitForTimeout(300);
    await pg.locator('[role="menu"] >> text=Planejamento').first().click(); await pg.waitForTimeout(1100);
    ok(req.filter(x => x.m === 'PATCH' && x.p.endsWith('/pautas')).length === n0 && E.pautas.find(x => x.id === 'p1').status === 'em_producao', 'mover para “Planejamento”: a situação da pauta não muda');
    ok(!req.some(x => x.p.endsWith('/pautas') && x.corpo && x.corpo.status === 'aprovado'), 'em nenhum momento a tela marca “aprovado”');
    ok(!erros.length, 'sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- puxar pela coluna; pauta agendada não é mexida ----------
  { const { ctx, pg, erros, req, E } = await abrir();
    await pg.click('.np-mp-col[data-col="aprovacao"] .np-mp-addbtn'); await pg.waitForTimeout(300);
    ok(await pg.locator('.np-mp-col[data-col="aprovacao"] .np-mp-novo button:has-text("Puxar da pauta")').count() === 1, 'ao adicionar um cartão na lista: aparece “Puxar da pauta”');
    await pg.click('.np-mp-col[data-col="aprovacao"] .np-mp-novo button:has-text("Puxar da pauta")'); await pg.waitForSelector('.np-mp-px li'); await pg.waitForTimeout(300);
    const lista = await pg.evaluate(() => ({ v: document.querySelector('#mp-px-lista')?.value, aviso: document.querySelector('#mp-px-aviso')?.textContent }));
    ok(lista.v === 'aprovacao' && /aguardando aprovação/.test(lista.aviso) && /avisadas/.test(lista.aviso), 'pela lista: a lista já vem escolhida e o aviso fala da aprovação');
    await pg.locator('.np-mp-px li:has-text("Story agendado") input').check();
    await pg.locator('.np-mp-px li:has-text("Carrossel institucional") input').check();
    await pg.click(`${dlg} button:has-text("Puxar para o quadro")`); await pg.waitForTimeout(1200);
    ok(E.cards.filter(c => c.coluna === 'aprovacao' && ['p2', 'p4'].includes(c.pauta_id)).length === 2, 'os dois cartões nascem em “Aguardando aprovação”');
    ok(E.pautas.find(x => x.id === 'p2').status === 'em_aprovacao', 'pauta aprovada puxada para “Aguardando aprovação”: passa a “aguardando aprovação”');
    ok(E.pautas.find(x => x.id === 'p4').status === 'agendado' && !req.some(x => x.m === 'PATCH' && x.p.endsWith('/pautas') && /p4/.test(x.q)), 'pauta agendada: o cartão é criado, a situação não é mexida');
    await pg.click('#view-mkt-producao .np-toolbar button:has-text("Puxar da pauta"), #view-mkt-producao button:has-text("Puxar da pauta")'); await pg.waitForSelector('.np-mp-px li'); await pg.waitForTimeout(300);
    const l2 = await itens(pg);
    ok(l2.length === 1 && /Reels de bastidores/.test(l2[0]), 'depois de puxar: as pautas que viraram cartão somem da lista');
    ok(!erros.length, 'sem erros de página ' + erros.join(' | '));
    await ctx.close(); }

  // ---------- celular ----------
  { const { ctx, pg, erros } = await abrir({ width: 390, height: 844 });
    await pg.click('#view-mkt-producao button:has-text("Puxar da pauta")'); await pg.waitForSelector('.np-mp-px li'); await pg.waitForTimeout(400);
    const lat = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const alvo = await pg.evaluate(() => Math.min(...[...document.querySelectorAll('.np-mp-px label')].map(x => x.getBoundingClientRect().height)));
    await pg.screenshot({ path: path.join(OUT, 'puxar-da-pauta-390.png') });
    ok(lat <= 0 && alvo >= 44 && !erros.length, 'celular (390 px): janela sem rolagem lateral, alvos de 44 px e sem erro ' + JSON.stringify({ lat, alvo, erros: erros.slice(0, 2) }));
    await ctx.close(); }

  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
