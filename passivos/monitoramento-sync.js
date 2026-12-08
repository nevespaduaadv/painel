/* Monitoramento — processos encontrados pelo AtendeDireito Sync (migrações 0118/0119).
   O Sync acompanha os processos em nome do CPF/CNPJ de cada cliente. Os que ainda não estão cadastrados no sistema aparecem aqui,
   por cliente, para o Jurídico decidir: Cadastrar (cria o processo já ligado ao cliente) ou Dispensar. Nada é cadastrado sozinho.
   Onde as migrações não existem, a seção simplesmente não aparece.
   08/12 (sócia; migração 0153): as intimações capturadas nesses processos (pelo CPF/CNPJ do cliente) aparecem SÓ aqui, por cliente, na seção
   "Movimentações nos processos dos clientes". Marcar como vista registra a ciência (publicacao_tratar); "Enviar para Publicações" devolve a
   intimação à fila da controladoria. Movimentação de processo dispensado não entra em "a ver". */
(() => {
  "use strict";
  const M = { ok: false, pedindo: false, lista: [], mons: 0, verDisp: false, abertos: new Set(), erro: false,
    movs: [], idx: new Map(), movErro: false, verVistas: false, movAbertos: new Set(), lendo: new Set(), movIniciado: false };
  const dig = (x) => String(x || "").replace(/\D/g, "");
  const TIPOS = { decisao_interlocutoria: "Decisão interlocutória", despacho: "Despacho", sentenca: "Sentença", acordao: "Acórdão", citacao: "Citação", juntada: "Juntada", audiencia_designada: "Audiência designada", intimacao_prazo: "Intimação com prazo" };
  const tipoDe = (x) => TIPOS[x.tipo_documento] || (x.tipo_documento && x.tipo_documento !== "outro" ? String(x.tipo_documento).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : (x.tipo_comunicacao || "Intimação"));
  const PROVM = { gerou_prazo: "gerou prazo", nada_a_fazer: "nada a fazer", duplicidade: "duplicidade", encaminhada: "encaminhada" };
  const dBR = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
  const nomeCli = (id) => { const c = (S.clientes || []).find((x) => x.id === id); return c ? (c.nome_fantasia || c.nome) : "Cliente"; };
  async function carregar() {
    if (M.pedindo) return; M.pedindo = true;
    try {
      const [e, m, ix, pb] = await Promise.all([SB.from("sync_encontrados").select("numero,numero_mascara,cliente_id,documento,tribunal,classe,assunto,polo_ativo,polo_passivo,valor_causa,data_distribuicao,ultimo_andamento,situacao,criado_em").neq("situacao", "cadastrado").order("criado_em", { ascending: false }).limit(1000),
        SB.from("sync_monitores").select("id", { count: "exact", head: true }),
        SB.from("sync_encontrados").select("numero,cliente_id,situacao").order("numero").limit(5000),
        SB.from("v_publicacoes").select("id,data_disponibilizacao,created_at,tribunal,orgao,tipo_documento,tipo_comunicacao,numero_processo,texto,link,processo_id,cliente_id,providencia,tratada_em,tratada_por_nome").eq("monitoramento", true).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(500)]);
      M.erro = !!e.error; M.lista = e.error ? [] : (e.data || []); M.mons = m.count || 0; M.ok = true;
      M.idx = new Map((ix.error ? [] : (ix.data || [])).map((r) => [dig(r.numero), r]));
      M.movErro = !!pb.error; M.movs = pb.error ? [] : (pb.data || []);
      /* primeira carga: os clientes com movimentação a ver já chegam abertos */
      if (!M.movIniciado) { M.movIniciado = true; for (const x of M.movs) if (pendente(x)) M.movAbertos.add(cliDe(x)); }
    } catch (_) { M.erro = true; M.ok = true; } finally { M.pedindo = false; }
    if (S.tab === "monitoramento" && typeof render === "function") render();
  }
  const encDe = (x) => M.idx.get(dig(x.numero_processo)) || null;
  const cliDe = (x) => x.cliente_id || encDe(x)?.cliente_id || "";
  const dispensado = (x) => encDe(x)?.situacao === "dispensado";
  const pendente = (x) => !x.providencia && !dispensado(x);
  async function verMov(btn, itens) {
    btn.disabled = true; let ok = 0, falhas = 0;
    for (const x of itens) { try { const { error } = await SB.rpc("publicacao_tratar", { p_id: x.id, p_providencia: "ciencia", p_obs: "Vista no Monitoramento", p_encaminhar: null }); if (error) throw error; ok++; } catch (_) { falhas++; } }
    toast(itens.length === 1 ? (ok ? "Marcada como vista" : "Não foi possível marcar como vista") : `${ok} movimentação(ões) marcada(s) como vista(s)` + (falhas ? ` · ${falhas} não marcada(s)` : ""));
    M.ok = false; await carregar();
  }
  function enviarMov(btn, x) {
    const rodar = async () => { btn.disabled = true;
      try { const { error } = await SB.from("publicacoes").update({ monitoramento: false }).eq("id", x.id); if (error) throw error; toast("Enviada para Publicações"); M.ok = false; await carregar(); }
      catch (err) { toast(err.message || "Não foi possível enviar"); btn.disabled = false; } };
    const titulo = "Enviar para Publicações?", texto = "A intimação sai do Monitoramento e entra na fila de Publicações, para a controladoria analisar e abrir o prazo, se for o caso.";
    if (window.NPUI?.confirmar) window.NPUI.confirmar({ titulo, texto, rotuloSim: "Enviar para Publicações", origem: btn, onSim: rodar });
    else if (typeof npConfirmar === "function") npConfirmar({ titulo, mensagem: texto, confirmar: "Enviar para Publicações", onSim: rodar });
  }
  function linhaMov(x, ro) {
    const b = (rot, fn, pri) => window.NPUI?.btn ? window.NPUI.btn(rot, { variante: pri ? "pri" : undefined, onclick: fn }) : el("button", { class: "btn sm" + (pri ? " primary" : ""), onclick: fn }, rot);
    const mk = (t, tom) => window.NPUI?.marca ? window.NPUI.marca(t, tom) : el("i", { class: "np-marca" }, t);
    const txt = String(x.texto || "").trim(), longo = txt.length > 320, aberto = M.lendo.has(x.id), pend = pendente(x);
    const situ = x.processo_id ? el("a", { href: "#processos/" + x.processo_id, class: "np-link link", title: "Abrir a ficha do processo" }, "Processo do escritório")
      : mk(dispensado(x) ? "processo dispensado" : "processo não cadastrado");
    const vista = x.providencia ? mk((x.providencia === "ciencia" ? "vista" : (PROVM[x.providencia] || "tratada")) + (x.tratada_por_nome ? " por " + x.tratada_por_nome : "") + (x.tratada_em ? " em " + dBR(x.tratada_em) : ""), "ok") : null;
    return el("li", { "data-np-mov": String(x.id), style: "display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line);flex-wrap:wrap" },
      el("div", { style: "min-width:0;flex:1 1 360px;display:flex;flex-direction:column;gap:4px" },
        el("div", { style: "font-weight:600;overflow-wrap:anywhere" }, dBR(x.data_disponibilizacao || x.created_at) + " · " + tipoDe(x), x.tribunal ? el("span", { style: "font-weight:400;color:var(--muted)" }, " · " + x.tribunal) : null),
        el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;overflow-wrap:anywhere" }, el("span", {}, x.numero_processo || "sem número"), situ, vista),
        txt ? el("div", { style: "white-space:pre-wrap;overflow-wrap:anywhere;" + (aberto ? "max-height:50vh;overflow:auto" : "") }, aberto || !longo ? txt : txt.slice(0, 320).trimEnd() + "…") : null,
        el("div", { style: "display:flex;gap:12px;flex-wrap:wrap" },
          longo ? el("button", { type: "button", class: "np-link link", "aria-expanded": String(aberto), onclick: () => { aberto ? M.lendo.delete(x.id) : M.lendo.add(x.id); render(); } }, aberto ? "Recolher o texto" : "Ler tudo") : null,
          x.link && /^https:\/\//.test(x.link) ? el("a", { href: x.link, target: "_blank", rel: "noopener", class: "np-link link" }, "Abrir no tribunal") : null)),
      !ro && pend ? el("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, b("Marcar como vista", (e) => verMov(e.currentTarget, [x]), true), b("Enviar para Publicações", (e) => enviarMov(e.currentTarget, x))) : null);
  }
  function secaoMov() {
    if (M.movErro || (!M.movs.length && !M.mons)) return null;
    const ro = typeof readOnly === "function" && readOnly();
    const aVer = M.movs.filter(pendente), vistas = M.movs.filter((x) => !pendente(x)), fonte = M.verVistas ? vistas : aVer;
    const grupos = new Map(); for (const x of fonte) { const k = cliDe(x); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(x); }
    const ordem = [...grupos.keys()].sort((a, b) => (a ? nomeCli(a) : "~").localeCompare(b ? nomeCli(b) : "~"));
    const corpo = el("div", { style: "display:flex;flex-direction:column;gap:6px" },
      el("p", { class: "note np-nota", style: "margin:0" }, "Intimações capturadas nos processos em que os clientes são parte, pelo CPF/CNPJ monitorado. Elas aparecem só aqui, não na aba Publicações. Depois de ler, marque como vista; se a intimação abrir prazo para o escritório, envie para Publicações."),
      el("div", { style: "display:flex;gap:12px;align-items:center;flex-wrap:wrap" }, el("b", {}, M.verVistas ? `${vistas.length} já vista(s)` : `${aVer.length} a ver`),
        vistas.length || M.verVistas ? el("button", { type: "button", class: "np-link link", onclick: () => { M.verVistas = !M.verVistas; render(); } }, M.verVistas ? "Ver as que faltam" : `Ver as já vistas (${vistas.length})`) : null),
      ...ordem.map((k) => { const itens = grupos.get(k), aberto = M.movAbertos.has(k);
        return el("div", { style: "border:1px solid var(--line);border-radius:10px;padding:10px 14px" },
          el("button", { type: "button", style: "all:unset;cursor:pointer;display:flex;justify-content:space-between;gap:12px;width:100%;font-weight:600", "aria-expanded": String(aberto), onclick: () => { aberto ? M.movAbertos.delete(k) : M.movAbertos.add(k); render(); } },
            el("span", {}, k ? nomeCli(k) : "Sem cliente identificado"), el("span", { style: "font-weight:400;color:var(--muted)" }, `${itens.length} ${itens.length === 1 ? "movimentação" : "movimentações"} ${aberto ? "▴" : "▾"}`)),
          aberto && !ro && !M.verVistas && itens.length > 1 ? el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 2px" }, window.NPUI?.btn ? window.NPUI.btn(`Marcar todas como vistas (${itens.length})`, { onclick: (e) => verMov(e.currentTarget, itens) }) : el("button", { class: "btn sm", onclick: (e) => verMov(e.currentTarget, itens) }, `Marcar todas como vistas (${itens.length})`)) : null,
          aberto ? el("ul", { style: "list-style:none;margin:8px 0 0;padding:0" }, ...itens.map((x) => linhaMov(x, ro))) : null); }),
      !fonte.length ? el("p", { class: "note np-nota", style: "margin:0" }, M.verVistas ? "Nenhuma movimentação vista ainda." : "Nenhuma movimentação nova nos processos dos clientes.") : null);
    const s = window.NPUI?.secao ? window.NPUI.secao("Movimentações nos processos dos clientes", corpo) : el("section", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Movimentações nos processos dos clientes")), corpo);
    return el("div", { "data-np-movs": "1", style: "margin:0 0 20px" }, s);
  }
  async function decidir(btn, fn, okMsg) {
    btn.disabled = true;
    try { const { error } = await fn(); if (error) throw error; toast(okMsg); M.ok = false; await carregar(); window.PP_PROCESSOS?.recarregar?.(); }
    catch (err) { toast(err.message || "Não foi possível concluir"); btn.disabled = false; }
  }
  /* Em lote, por grupo: uma chamada por processo, na ordem; o que falhar fica na lista e é contado no aviso. */
  async function emLote(btn, itens, modo, nome) {
    const cad = modo === "cadastrar", alvo = cad ? itens.filter((x) => x.cliente_id) : itens; if (!alvo.length) return;
    const rodar = async () => {
      btn.disabled = true; const rot = btn.textContent; let ok = 0, falhas = 0;
      for (const x of alvo) {
        btn.textContent = `${cad ? "Cadastrando" : "Dispensando"} ${ok + falhas + 1} de ${alvo.length}…`;
        try { const { error } = cad ? await SB.rpc("sync_encontrado_cadastrar", { p_numero: x.numero, p_cliente: null }) : await SB.rpc("sync_encontrado_dispensar", { p_numero: x.numero, p_voltar: false }); if (error) throw error; ok++; }
        catch (_) { falhas++; }
      }
      btn.textContent = rot; btn.disabled = false;
      toast(`${ok} processo(s) ${cad ? "cadastrado(s)" : "dispensado(s)"}` + (falhas ? ` · ${falhas} não ${cad ? "cadastrado(s)" : "dispensado(s)"}, continuam na lista` : ""));
      M.ok = false; await carregar(); if (cad) window.PP_PROCESSOS?.recarregar?.();
    };
    const titulo = cad ? `Cadastrar ${alvo.length} processo(s)?` : `Dispensar ${alvo.length} processo(s)?`;
    const texto = cad ? `Os ${alvo.length} processo(s) de ${nome} entram no cadastro do cliente como ativos, sem ficar visíveis ao cliente.` : `Os ${alvo.length} processo(s) de ${nome} saem desta lista. Eles continuam em “Ver dispensados” e podem voltar.`;
    if (window.NPUI?.confirmar) window.NPUI.confirmar({ titulo, texto, rotuloSim: cad ? "Cadastrar todos" : "Dispensar todos", origem: btn, onSim: rodar });
    else if (typeof npConfirmar === "function") npConfirmar({ titulo, mensagem: texto, confirmar: cad ? "Cadastrar todos" : "Dispensar todos", onSim: rodar });
  }
  function acoesGrupo(k, itens) {
    const nome = k ? nomeCli(k) : "processos sem cliente identificado";
    const b = (rot, modo, pri) => window.NPUI?.btn ? window.NPUI.btn(rot, { variante: pri ? "pri" : undefined, onclick: (e) => emLote(e.currentTarget, itens, modo, nome) }) : el("button", { class: "btn sm" + (pri ? " primary" : ""), onclick: (e) => emLote(e.currentTarget, itens, modo, nome) }, rot);
    return el("div", { "data-np-lote": "1", style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0 2px" },
      k ? b(`Cadastrar todos (${itens.length})`, "cadastrar", true) : null, b(`Dispensar todos (${itens.length})`, "dispensar", false));
  }
  function linha(x, ro) {
    const b = (rot, fn, pri) => window.NPUI?.btn ? window.NPUI.btn(rot, { variante: pri ? "pri" : undefined, onclick: fn }) : el("button", { class: "btn sm" + (pri ? " primary" : ""), onclick: fn }, rot);
    const acoes = ro ? [] : x.situacao === "dispensado"
      ? [b("Voltar para a lista", (e) => decidir(e.currentTarget, () => SB.rpc("sync_encontrado_dispensar", { p_numero: x.numero, p_voltar: true }), "Voltou para a lista"))]
      : [x.cliente_id ? b("Cadastrar", (e) => decidir(e.currentTarget, () => SB.rpc("sync_encontrado_cadastrar", { p_numero: x.numero, p_cliente: null }), "Processo cadastrado no cliente"), true) : null,
         b("Dispensar", (e) => decidir(e.currentTarget, () => SB.rpc("sync_encontrado_dispensar", { p_numero: x.numero, p_voltar: false }), "Dispensado"))].filter(Boolean);
    return el("li", { style: "display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line);flex-wrap:wrap" },
      el("div", { style: "min-width:0;flex:1 1 320px" },
        el("div", { style: "font-weight:600;overflow-wrap:anywhere" }, x.numero_mascara || x.numero, x.tribunal ? el("span", { style: "font-weight:400;color:var(--muted)" }, " · " + x.tribunal) : null),
        el("div", { style: "overflow-wrap:anywhere" }, [x.polo_ativo, x.polo_passivo].filter(Boolean).join(" × ") || "partes não informadas"),
        el("div", { class: "note np-nota", style: "margin:0" }, [x.classe, x.valor_causa ? "R$ " + Number(x.valor_causa).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : null, x.data_distribuicao ? "distribuído em " + dBR(x.data_distribuicao) : null, x.ultimo_andamento ? "último andamento em " + dBR(x.ultimo_andamento) : null].filter(Boolean).join(" · "))),
      acoes.length ? el("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, ...acoes) : null);
  }
  function secao() {
    if (!M.ok) { carregar(); return null; }
    if (M.erro || (!M.lista.length && !M.mons)) return null;
    const ro = typeof readOnly === "function" && readOnly();
    const vivos = M.lista.filter((x) => x.situacao === "novo"), disp = M.lista.filter((x) => x.situacao === "dispensado"), fonte = M.verDisp ? disp : vivos;
    const grupos = new Map(); for (const x of fonte) { const k = x.cliente_id || ""; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(x); }
    const ordem = [...grupos.keys()].sort((a, b) => (a ? nomeCli(a) : "~").localeCompare(b ? nomeCli(b) : "~"));
    const corpo = el("div", { style: "display:flex;flex-direction:column;gap:6px" },
      el("p", { class: "note np-nota", style: "margin:0" }, `${M.mons} CPF/CNPJ de clientes monitorados nos tribunais. Abaixo, os processos encontrados e que ainda não estão cadastrados aqui. Cadastrar cria o processo no cliente; dispensar só tira da lista. Em “Sem cliente identificado” ficam os que vieram pela OAB do escritório ou pelo CPF de um sócio e em que nenhuma parte tem o nome de um cliente.`),
      el("div", { style: "display:flex;gap:12px;align-items:center;flex-wrap:wrap" }, el("b", {}, M.verDisp ? `${disp.length} dispensado(s)` : `${vivos.length} a decidir`),
        disp.length || M.verDisp ? el("button", { type: "button", class: "np-link link", onclick: () => { M.verDisp = !M.verDisp; render(); } }, M.verDisp ? "Ver os que faltam decidir" : `Ver dispensados (${disp.length})`) : null),
      ...ordem.map((k) => { const itens = grupos.get(k), aberto = M.abertos.has(k);
        return el("div", { style: "border:1px solid var(--line);border-radius:10px;padding:10px 14px" },
          el("button", { type: "button", style: "all:unset;cursor:pointer;display:flex;justify-content:space-between;gap:12px;width:100%;font-weight:600", "aria-expanded": String(aberto), onclick: () => { aberto ? M.abertos.delete(k) : M.abertos.add(k); render(); } },
            el("span", {}, k ? nomeCli(k) : "Sem cliente identificado"), el("span", { style: "font-weight:400;color:var(--muted)" }, `${itens.length} processo(s) ${aberto ? "▴" : "▾"}`)),
          aberto && !ro && !M.verDisp && itens.length > 1 ? acoesGrupo(k, itens) : null,
          aberto ? el("ul", { style: "list-style:none;margin:8px 0 0;padding:0" }, ...itens.map((x) => linha(x, ro))) : null); }),
      !fonte.length ? el("p", { class: "note np-nota", style: "margin:0" }, M.verDisp ? "Nenhum processo dispensado." : "Nenhum processo novo a decidir.") : null);
    const s = window.NPUI?.secao ? window.NPUI.secao("Processos encontrados nos tribunais", corpo) : el("section", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Processos encontrados nos tribunais")), corpo);
    return el("div", { "data-np-encontrados": "1", style: "margin:0 0 20px" }, s);
  }
  const _r = render;
  render = function () {
    _r.apply(this, arguments);
    try { if (S.tab !== "monitoramento") return; const v = document.getElementById("view-monitoramento"); if (!v || v.hidden) return;
      if (!v.querySelector("[data-np-encontrados]")) { const s = secao(); if (s) v.prepend(s); }
      if (M.ok && !v.querySelector("[data-np-movs]")) { const mv = secaoMov(); if (mv) v.prepend(mv); } }
    catch (e) { console.warn("monitoramento-sync:", e); }
  };
  window.PP_MONITORAMENTO_SYNC = { recarregar: () => { M.ok = false; carregar(); }, lista: () => M.lista, movimentacoes: () => M.movs };
})();
