/* Central de Cobranças (Financeiro → aba "Central de Cobranças") — porte do artefato "Central de Cobranças" para o sistema.
   Base: cobranças do Asaas (v_central_cobrancas, 0076). Abas: Ações de hoje · Disparos da régua · Régua · Cadência (histórico) · Resumo · Dashboard.
   Supabase: v_central_cobrancas, v_cobranca_contatos, cobranca_checks, regua_etapas, regua_disparos; rpcs cobranca_registrar_contato,
   cobranca_marcar_paga, regua_preparar, regua_aprovar, regua_cancelar. */
(() => {
  "use strict";
  const C = { ok: false, carregando: false, rows: [], log: [], etapas: [], disparos: [], colab: [], hist: [], aba: "hoje", busca: "", reguaF: "todas", reguaEtapa: "todas", logF: "todas", listaF: "todas", negF: "todas", histCli: "", dashView: "geral", edit: null, nova: false, detalhe: null, conta: null, asaasCli: null, asaasQ: "" };
  const MEIOS = { whatsapp: "WhatsApp", ligacao: "Ligação", email: "E-mail", presencial: "Presencial", sistema: "Sistema", outro: "Outro" };
  const ACOES_SUGERIDAS = ["Lembrete amigável", "Cobrança formal", "Reenvio do boleto/link", "Proposta de parcelamento", "Proposta de desconto para quitação", "Aviso de suspensão do serviço", "Notificação extrajudicial", "Encaminhado ao jurídico", "Ligação sem atendimento", "Visita/reunião"];
  const podeFin = () => PP.perfil?.papel === "admin" || (PP.perfil?.acessos || []).includes("financeiro");
  const R$ = (v) => (v == null || isNaN(v)) ? "—" : (+v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const pad = (n) => String(n).padStart(2, "0");
  const hojeISO = () => { const d = new Date(Date.now() - 3 * 3600e3); return d.toISOString().slice(0, 10); };
  const parseISO = (s) => { const p = String(s).slice(0, 10).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  const addDias = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const diasEntre = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 864e5);
  const fmtD = (iso) => iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
  const fmtDM = (iso) => iso ? iso.slice(5, 10).split("-").reverse().join("/") : "—";
  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const fmtMes = (m) => `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}`;
  const nomeMes = (m) => MESES[+m.slice(5, 7) - 1];
  const norm = (s) => String(s || "").trim().toUpperCase().replace(/\s+/g, " ");
  const DESF = { RECUPERADO: ["Recuperado", "e1"], NAO_RESPONDE: ["Não responde", "e3"], VERIFICAR_AMANHA: ["Verificar amanhã", "g"], NEGOCIOU: ["Negociou", "c"], SEM_ACORDO: ["Sem acordo", "e3"] };
  const CAD = { FILA_HOJE: ["Na fila de contato", "g"], MONITORANDO: ["Não responde", "e3"], NEGOCIOU: ["Negociou", "c"], CONTATADA_HOJE: ["Contatado hoje", "e1"] };
  const DISP_ST = { solicitado: ["Solicitado", "g"], aguardando_aprovacao: ["Aguardando aprovação", "e3"], em_andamento: ["Em andamento", "g"], concluida: ["Concluída", "e1"], sem_clientes: ["Sem clientes", "c"], falhou: ["Falhou", "e3"], cancelada: ["Cancelada", "c"] };
  const pill = (t, cls) => el("span", { class: "pill " + (cls || "c") }, t);
  let HOJE = hojeISO();
  const mesAtual = () => HOJE.slice(0, 7);
  const mesAnterior = () => { const [y, m] = mesAtual().split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };

  // ---------- carga ----------
  async function carregar() {
    if (C.carregando) return; C.carregando = true; HOJE = hojeISO();
    try {
      const desde = addDias(mesAnterior() + "-01", -1);
      const pag = async (q) => { const out = []; for (let i = 0; i < 10; i++) { const { data, error } = await q.range(i * 1000, i * 1000 + 999); if (error) throw error; out.push(...(data || [])); if ((data || []).length < 1000) break; } return out; };
      const [ab, pg, lg, et, dp, co, hs] = await Promise.all([
        pag(SB.from("v_central_cobrancas").select("*").eq("paga", false).order("venc_ef")),
        pag(SB.from("v_central_cobrancas").select("*").eq("paga", true).gte("venc_ef", desde).order("venc_ef")),
        SB.from("v_cobranca_contatos").select("*").order("data", { ascending: false }).order("created_at", { ascending: false }).limit(2000),
        SB.from("regua_etapas").select("*").order("dias", { ascending: false }),
        SB.from("regua_disparos").select("*").order("data", { ascending: false }).order("etapa").limit(200),
        SB.from("colaboradores").select("id,nome,nucleo,ativo").eq("ativo", true).order("nome"),
        SB.from("v_cobranca_historico").select("*").order("quando", { ascending: false }).limit(3000),
      ]);
      if (lg.error) throw lg.error;
      C.rows = [...ab, ...pg]; C.log = (lg.data || []).filter((l) => !l.origem || ["painel", "migracao"].includes(l.origem)); C.etapas = et.data || []; C.disparos = dp.data || []; C.colab = co.data || []; C.hist = hs.error ? [] : (hs.data || []); C.ok = true;
      if (hs.error) console.warn("histórico (rode a 0098)", hs.error.message);
      C.erro = null;
    } catch (e) { console.warn("central", e); C.erro = e; toast("Não foi possível carregar a Central de Cobranças"); }
    finally { C.carregando = false; }
    renderCentral();
  }
  const invalidar = () => { C.ok = false; C.erro = null; renderCentral(); };

  // ---------- regras (porte do artefato) ----------
  const etapaLabel = (et) => `${et.codigo} · ${et.titulo}`;
  function stageInfo(c) {
    if (c.paga) return { situacao: "Paga", F: null, stage: "Paga", etapa: "Paga", acao: "Pago — nenhuma ação necessária" };
    const F = diasEntre(c.venc_ef, HOJE), situacao = F < 0 ? "Vencida" : "Aguardando";
    if (c.regua_parada) return { situacao, F, stage: "fora", etapa: "Retirada da régua" + (c.regua_manual_motivo ? " · " + c.regua_manual_motivo : ""), acao: "Fora da régua automática — acompanhar manualmente", manual: true };
    if (c.regua_etapa_manual) { const et = C.etapas.find((e) => e.codigo === c.regua_etapa_manual); return { situacao, F, stage: c.regua_etapa_manual, etapa: (et ? etapaLabel(et) : c.regua_etapa_manual) + " (fixada)", acao: et?.descricao || "Fixada manualmente nesta etapa", manual: true }; }
    const ativas = C.etapas.filter((e) => e.ativa);
    if (ativas.length) {
      let et = null;
      if (F >= 0) et = ativas.find((e) => e.dias === F) || null;
      else { const pos = ativas.filter((e) => e.dias < 0 && e.dias >= F).sort((a, b) => a.dias - b.dias); et = pos[0] || null; }
      if (et) return { situacao, F, stage: et.codigo, etapa: etapaLabel(et), acao: et.descricao || et.titulo };
      if (F >= 0) { const prox = ativas.filter((e) => e.dias >= 0 && e.dias < F).sort((a, b) => b.dias - a.dias)[0]; return { situacao, F, stage: "—", etapa: prox ? `Fora da régua (aguardando ${prox.codigo})` : "Fora da régua", acao: prox ? `Próxima ação em ${prox.codigo}, dia ${fmtDM(addDias(c.venc_ef, -prox.dias))}` : "Sem etapa prevista" }; }
      const prox = ativas.filter((e) => e.dias < 0 && e.dias < F).sort((a, b) => b.dias - a.dias)[0];
      return { situacao, F, stage: "—", etapa: prox ? `Vencida (aguardando ${prox.codigo})` : "Vencida (sem etapa)", acao: prox ? `Próxima ação em ${prox.codigo}, dia ${fmtDM(addDias(c.venc_ef, -prox.dias))}` : "Sem etapa prevista" };
    }
    let stage, etapa, acao;
    if (F > 5) { stage = "—"; etapa = "Fora da régua (pré D-5)"; acao = "Próxima ação em D-5, dia " + fmtDM(addDias(c.venc_ef, -5)); }
    else if (F === 5) { stage = "D-5"; etapa = "D-5 · Relatório mensal"; acao = "Enviar mensagem com o relatório mensal sobre o processo (vencimento em 5 dias)"; }
    else if (F === 2) { stage = "D-2"; etapa = "D-2 · Aviso de vencimento"; acao = "Enviar mensagem com o link do boleto e aviso de vencimento (faltam 2 dias)"; }
    else if (F === 0) { stage = "D-0"; etapa = "D-0 · Lembrete de pagamento"; acao = "Enviar lembrete simples informando o vencimento de hoje"; }
    else if (F > 0) { const px = F > 2 ? 2 : 0; stage = "—"; etapa = `Fora da régua (aguardando D-${px})`; acao = `Sem ação hoje — próxima em D-${px}, dia ${fmtDM(addDias(c.venc_ef, -px))}`; }
    else if (F > -3) { stage = "D+1"; etapa = "D+1 · 1º contato pós-vencimento"; acao = "Fazer o 1º contato pós-vencimento — cobrança amigável sobre o atraso"; }
    else if (F > -7) { stage = "D+3"; etapa = "D+3 · Solicitar previsão"; acao = "Enviar mensagem solicitando previsão de pagamento"; }
    else { stage = "D+7"; etapa = "D+7 · Contato do supervisor"; acao = "Supervisor faz contato, relembrando o débito e as consequências do não pagamento"; }
    return { situacao, F, stage, etapa, acao };
  }
  function cadStatus(c, logs) {
    if (c.paga) return { status: "PAGA", last: null };
    if (!logs.length) return { status: "FILA_HOJE", last: null };
    const last = logs[0];
    if (last.desfecho === "RECUPERADO") return { status: "RECUPERADO", last };
    if (last.desfecho === "NEGOCIOU") return { status: "NEGOCIOU", last };
    if (last.desfecho === "NAO_RESPONDE") return { status: "MONITORANDO", last };
    if (last.desfecho === "VERIFICAR_AMANHA") return { status: last.data === HOJE ? "CONTATADA_HOJE" : "FILA_HOJE", last };
    return { status: "FILA_HOJE", last };
  }
  function derivar() {
    const logMap = {}; for (const l of C.log) (logMap[l.cobranca_id] = logMap[l.cobranca_id] || []).push(l);
    return C.rows.map((c) => ({ c, info: stageInfo(c), logs: logMap[c.id] || [], cad: cadStatus(c, logMap[c.id] || []) }));
  }
  const isCarry = (r) => !r.c.paga && r.c.venc_ef.slice(0, 7) !== mesAtual() && r.c.negociada;
  const inScope = (r) => { const m = r.c.venc_ef.slice(0, 7), cur = mesAtual(); return m === cur || isCarry(r) || (m > cur && !r.c.paga && r.info.F !== null && r.info.F <= 5); };
  const busca = (nome) => !C.busca || String(nome || "").toLowerCase().includes(C.busca.toLowerCase());

  // ---------- render ----------
  function renderCentral() {
    const v = $("#view-financeiro"); if (!v) return;
    if (v3()) return centralV3(v);
    v.replaceChildren(cabecalho());
    if (!C.ok) { if (!C.carregando) carregar(); v.append(el("div", { class: "note" }, "Carregando a Central de Cobranças…")); return; }
    const all = derivar(), rows = all.filter(inScope);
    const cur = mesAtual();
    const monthLog = C.log.filter((l) => (l.data || "").slice(0, 7) === cur);
    const scoped = new Set(rows.map((r) => r.c.id));
    const viewLog = C.log.filter((l) => (l.data || "").slice(0, 7) === cur || scoped.has(l.cobranca_id));
    const pre = rows.filter((r) => !r.c.paga && ["D-5", "D-2", "D-0"].includes(r.info.stage)).length, fila = rows.filter((r) => !r.c.paga && r.info.situacao === "Vencida" && r.cad.status === "FILA_HOJE").length;
    const carry = rows.filter(isCarry).length, prox = rows.filter((r) => r.c.venc_ef.slice(0, 7) > cur && !isCarry(r)).length;
    v.append(el("div", { class: "tabs", style: "margin:4px 0 10px" }, [["hoje", `Ações de hoje (${pre + fila})`], ["disparos", "Disparos da régua"], ["regua", "Régua de cobrança"], ["negociados", `Negociados (${rows.filter((r) => !r.c.paga && (r.c.vencimento_negociado || r.c.valor_negociado)).length})`], ["historico", "Histórico por cliente"], ["cadencia", "Registros de contato"], ["resumo", "Resumo"], ["dashboard", "Dashboard"]].map(([k, t]) => el("button", { class: "tab", "aria-selected": String(C.aba === k), onclick: () => { C.aba = k; renderCentral(); } }, t))),
      el("div", { class: "note", style: "margin-bottom:10px" }, `Mostrando ${fmtMes(cur)}` + (carry ? ` + ${carry} parcela(s) negociada(s) de meses anteriores sem pagamento` : "") + (prox ? ` + ${prox} parcela(s) do próximo mês já na régua (D-5)` : "") + ". Base: cobranças do Asaas (sincronização automática). Meses anteriores ficam no histórico e na exportação."));
    const host = el("div", {}); v.append(host);
    if (C.aba === "hoje") renderHoje(host, rows);
    else if (C.aba === "disparos") renderDisparos(host, all);
    else if (C.aba === "regua") renderRegua(host, rows);
    else if (C.aba === "negociados") renderNegociados(host, all);
    else if (C.aba === "historico") renderHistorico(host, all);
    else if (C.aba === "cadencia") renderLog(host, viewLog);
    else if (C.aba === "resumo") renderResumo(host, rows, monthLog);
    else renderDashboard(host, rows, all, monthLog);
  }
  function cabecalho() {
    return el("div", { class: "head" }, el("div", {}, el("div", { class: "eyebrow" }, "Financeiro"), el("h1", {}, "Central de Cobranças"), el("div", { class: "sub" }, `Hoje · ${fmtD(HOJE)}. Lembretes de pré-vencimento, cadência de vencidas, disparos da régua pelo WhatsApp e controle de inadimplência.`)),
      el("div", { class: "actions" }, el("button", { class: "btn", onclick: () => { S0.finSub = "asaas"; try { localStorage.setItem("pp-fin-sub", "asaas"); } catch (_) {} render(); } }, "← Cobranças (Asaas)"), el("button", { class: "btn", onclick: invalidar }, "Atualizar")));
  }
  const buscaBox = () => { const i = inp("search", C.busca, { placeholder: "Buscar cliente…", style: "min-width:220px" }); i.oninput = () => { C.busca = i.value; renderCentral(); const n = $("#view-financeiro input[type=search]"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }; return i; };

  // ----- HOJE -----
  function renderHoje(host, rows) {
    host.append(el("div", { class: "filters", style: "margin-bottom:10px" }, buscaBox()));
    const stages = [["D-5", "D-5 · Relatório mensal"], ["D-2", "D-2 · Aviso de vencimento"], ["D-0", "D-0 · Lembrete de pagamento"]];
    host.append(el("h3", {}, "Pré-vencimento — lembretes de hoje"), el("p", { class: "note" }, "Cobranças que ainda não venceram, mas entram na régua hoje. Marque quando o lembrete for enviado (ou use os Disparos da régua)."));
    host.append(el("div", { class: "kpis", style: "grid-template-columns:repeat(3,minmax(0,1fr))" }, stages.map(([k, label]) => {
      const items = rows.filter((r) => !r.c.paga && r.info.stage === k && busca(r.c.cliente_nome));
      const feitos = items.filter((r) => r.c.check_hoje).length;
      return el("div", { class: "card", style: "padding:12px" }, el("div", { style: "display:flex;justify-content:space-between;align-items:baseline" }, el("b", {}, label), el("span", { class: "num", style: "font-size:18px" }, items.length ? `${feitos}/${items.length}` : "0")),
        el("div", { class: "note", style: "margin:4px 0 8px" }, items.length ? items[0].info.acao : "Nenhuma ação neste estágio hoje."),
        el("div", { style: "max-height:220px;overflow:auto" }, items.map((r) => { const cb = el("input", { type: "checkbox", checked: r.c.check_hoje ? "" : null }); cb.onchange = async () => { const { error } = cb.checked ? await SB.from("cobranca_checks").insert({ data: HOJE, cobranca_id: r.c.id }) : await SB.from("cobranca_checks").delete().eq("data", HOJE).eq("cobranca_id", r.c.id); if (error) { toast(error.message); cb.checked = !cb.checked; return; } r.c.check_hoje = cb.checked; }; return el("label", { style: "display:flex;gap:8px;align-items:center;padding:4px 0;border-top:1px solid var(--line);cursor:pointer" + (r.c.check_hoje ? ";opacity:.6" : "") }, cb, el("span", { style: "flex:1" }, r.c.cliente_nome, el("span", { class: "note" }, " · " + r.c.parcela_txt)), el("span", { class: "num" }, R$(r.c.valor))); })));
    })));
    const fila = rows.filter((r) => !r.c.paga && r.info.situacao === "Vencida" && r.cad.status === "FILA_HOJE" && busca(r.c.cliente_nome)).sort((a, b) => a.info.F - b.info.F);
    host.append(el("h3", { style: "margin-top:18px" }, `Cadência de cobranças vencidas — ações de hoje (${fila.length})`), el("p", { class: "note" }, "Uma cobrança contatada hoje não volta a aparecer nesta fila hoje. Ela só retorna sozinha amanhã quando o desfecho for Verificar amanhã."));
    host.append(el("div", { class: "card", style: "padding:0" }, fila.length ? fila.map(itemFila) : el("div", { class: "note", style: "padding:14px" }, "Nenhuma cobrança vencida pendente de contato hoje.")));
    const mon = rows.filter((r) => !r.c.paga && r.cad.status === "MONITORANDO" && busca(r.c.cliente_nome)), neg = rows.filter((r) => !r.c.paga && r.cad.status === "NEGOCIOU" && busca(r.c.cliente_nome));
    host.append(el("details", { style: "margin-top:14px" }, el("summary", {}, `Em monitoramento (não responde) — ${mon.length}`), el("div", { class: "card", style: "padding:0" }, mon.length ? mon.map((r) => itemMono(r, false)) : el("div", { class: "note", style: "padding:12px" }, "Nenhum cliente em monitoramento."))),
      el("details", { style: "margin-top:8px" }, el("summary", {}, `Negociações em acompanhamento — ${neg.length}`), el("div", { class: "card", style: "padding:0" }, neg.length ? neg.map((r) => itemMono(r, true)) : el("div", { class: "note", style: "padding:12px" }, "Nenhuma negociação em acompanhamento."))));
  }
  const linhaBase = (r, extra) => el("div", { style: "display:grid;grid-template-columns:1.6fr .9fr 1fr 1fr auto;gap:10px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line)" }, el("div", {}, el("b", {}, r.c.cliente_nome), el("div", { class: "note" }, r.c.parcela_txt, r.c.descricao && r.c.descricao !== r.c.parcela_txt ? " · " + r.c.descricao : "")), el("div", {}, el("b", { class: "num" }, R$(r.c.valor)), el("div", { class: "note" }, r.info.F < 0 ? `${-r.info.F} dia(s) vencido` : `vence ${fmtD(r.c.venc_ef)}`)), ...extra);
  function itemFila(r) {
    const last = r.cad.last; const slot = el("div", {});
    const wrap = el("div", {}, linhaBase(r, [el("div", {}, el("div", { class: "note" }, "Última cobrança"), el("div", {}, last ? fmtD(last.data) : "Nunca contatado")), el("div", {}, last ? pill(DESF[last.desfecho][0], DESF[last.desfecho][1]) : pill("—")), el("div", { style: "display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end" }, el("button", { class: "btn sm primary", onclick: () => { if (slot.childElementCount) { slot.replaceChildren(); return; } slot.replaceChildren(formContato(r, () => slot.replaceChildren())); } }, "Registrar contato"), el("button", { class: "btn sm", onclick: () => formTarefa(r) }, "+ Tarefa"), menuRegua(r))]), chipsTarefas(r) ? el("div", { style: "padding:0 12px 6px" }, chipsTarefas(r)) : null, slot);
    return wrap;
  }
  function itemMono(r, neg) {
    const last = r.cad.last;
    return linhaBase(r, [el("div", { class: "note", style: "grid-column:span 2" }, "Última cobrança: " + (last ? fmtD(last.data) : "—") + (last?.observacao ? " · " + last.observacao : "") + (r.c.vencimento_negociado ? ` · nova data ${fmtD(r.c.vencimento_negociado)}` : "")),
      el("div", { style: "display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end" }, neg ? el("button", { class: "btn sm primary", onclick: () => { if (!confirm("Marcar como paga (recuperada)?")) return; rpc("cobranca_registrar_contato", { p_cobranca: r.c.id, p_desfecho: "RECUPERADO", p_observacao: "Pago após negociação de nova data" }, "Cobrança marcada como recuperada."); } }, "Marcar paga (recuperada)") : null,
        el("button", { class: "btn sm", onclick: () => rpc("cobranca_registrar_contato", { p_cobranca: r.c.id, p_desfecho: "VERIFICAR_AMANHA", p_observacao: "Reaberto manualmente", p_data: addDias(HOJE, -1) }, "Cliente reaberto para a fila de hoje.") }, "Reabrir para a fila"))]);
  }
  async function rpc(f, args, msg) { const { error } = await SB.rpc(f, args); if (error) { toast(error.message); return false; } toast(msg); invalidar(); return true; }
  function formContato(r, fechar) {
    let escolhido = null; const data = inp("date", ""), valorNeg = inp("text", "", { placeholder: "Valor acordado (opcional)", style: "width:170px" }), obs = el("textarea", { rows: "2", placeholder: "Observação interna (opcional)", style: "width:100%" });
    const meio = sel(MEIOS, "whatsapp"); const acao = inp("text", "", { placeholder: "Medida tomada — ex.: lembrete amigável, proposta de parcelamento…", list: "cc-acoes", style: "flex:1;min-width:220px" });
    if (!$("#cc-acoes")) document.body.append(el("datalist", { id: "cc-acoes" }, ACOES_SUGERIDAS.map((a) => el("option", { value: a }))));
    const retorno = el("textarea", { rows: "2", placeholder: "Retorno do cliente — o que ele respondeu (ou \"sem retorno\")", style: "width:100%" });
    const negBox = el("div", { hidden: "", style: "display:flex;gap:10px;flex-wrap:wrap;align-items:center" }, el("label", { class: "note" }, "Nova data acordada ", data), el("label", { class: "note" }, "Valor acordado ", valorNeg));
    const salvar = el("button", { class: "btn sm primary", disabled: "" }, "Salvar registro");
    const opts = el("div", { style: "display:grid;grid-template-columns:repeat(5,1fr);gap:6px" }, Object.entries(DESF).map(([k, [t, cls]]) => el("button", { class: "btn sm", onclick: (e) => { escolhido = k; [...opts.children].forEach((b) => b.classList.remove("primary")); e.currentTarget.classList.add("primary"); salvar.disabled = false; negBox.hidden = k !== "NEGOCIOU"; } }, t)));
    const numBRv = (t) => { const x = String(t || "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."); const n = parseFloat(x); return Number.isFinite(n) ? n : null; };
    salvar.onclick = async () => { if (!escolhido) return; if (!acao.value.trim()) { toast("Informe a medida tomada"); return; } salvar.disabled = true;
      if (await rpc("cobranca_registrar_contato", { p_cobranca: r.c.id, p_desfecho: escolhido, p_observacao: obs.value.trim() || null, p_nova_data: escolhido === "NEGOCIOU" && data.value ? data.value : null, p_meio: meio.value, p_acao: acao.value.trim(), p_retorno: retorno.value.trim() || null, p_valor_negociado: escolhido === "NEGOCIOU" ? numBRv(valorNeg.value) : null }, "Contato registrado.")) fechar(); else salvar.disabled = false; };
    return el("div", { class: "card", style: "margin:6px 12px 10px;padding:10px;display:flex;flex-direction:column;gap:8px;background:var(--surface-2)" },
      el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center" }, el("span", { class: "note" }, "Meio"), meio, acao), retorno, el("div", { class: "note" }, "Desfecho"), opts, negBox, obs,
      el("div", { class: "actions" }, salvar, el("button", { class: "btn sm", onclick: fechar }, "Cancelar")));
  }
  // ----- ações sobre a régua (mover / retirar / devolver) e tarefa -----
  function menuRegua(r) {
    const etOpts = Object.fromEntries([["", "— escolher etapa —"], ...C.etapas.filter((e) => e.ativa).map((e) => [e.codigo, etapaLabel(e)])]);
    const abrir = () => {
      const s = sel(etOpts, r.c.regua_etapa_manual || ""), motivo = inp("text", r.c.regua_manual_motivo || "", { placeholder: "Motivo (opcional)" });
      const body = el("div", { class: "form" }, el("div", { class: "f full" }, el("label", {}, "Fixar nesta etapa da régua"), s, el("div", { class: "help" }, "A cobrança passa a receber o disparo dessa etapa, mesmo fora da data. Deixe vazio para voltar ao automático.")), field("mr-mot", "Motivo", motivo));
      const extra = el("div", { style: "display:flex;gap:6px" }, r.c.regua_parada ? el("button", { class: "btn", onclick: async () => { if (await rpc("cobranca_regua_definir", { p_cobranca: r.c.id, p_etapa: null, p_parada: false, p_motivo: motivo.value.trim() || null }, "Cobrança devolvida à régua.")) $("#modalHost").replaceChildren(); } }, "Devolver à régua") : el("button", { class: "btn danger", onclick: async () => { if (await rpc("cobranca_regua_definir", { p_cobranca: r.c.id, p_etapa: null, p_parada: true, p_motivo: motivo.value.trim() || null }, "Cobrança retirada da régua.")) $("#modalHost").replaceChildren(); } }, "Retirar da régua"));
      modal(`Régua · ${r.c.cliente_nome} · ${r.c.parcela_txt || ""}`, body, async () => { const { error } = await SB.rpc("cobranca_regua_definir", { p_cobranca: r.c.id, p_etapa: s.value || null, p_parada: s.value ? false : null, p_motivo: motivo.value.trim() || null }); if (error) throw new Error(error.message); toast(s.value ? `Fixada em ${s.value}` : "Voltou ao automático"); invalidar(); }, extra);
    };
    return el("button", { class: "btn sm", title: "Mover / retirar da régua", onclick: abrir }, r.c.regua_parada ? "Fora da régua ▾" : r.c.regua_etapa_manual ? `Fixada ${r.c.regua_etapa_manual} ▾` : "Mover ▾");
  }
  function formTarefa(r) {
    const tit = inp("text", `Cobrança: ${r.c.cliente_nome} · ${r.c.parcela_txt || R$(r.c.valor)}`), resp = sel(Object.fromEntries(C.colab.map((c) => [c.id, c.nome + (c.nucleo ? " · " + c.nucleo : "")])), C.colab[0]?.id || ""), prazo = inp("date", addDias(HOJE, 2)), nuc = sel({ financeiro: "Financeiro", juridico: "Jurídico", acordos: "Acordos", acompanhamento_pj: "Acompanhamento PJ", comercial: "Comercial", administrativo: "Administrativo" }, "financeiro"), desc = el("textarea", { rows: "3", placeholder: "O que a pessoa precisa fazer" });
    resp.onchange = () => { const c = C.colab.find((x) => x.id === resp.value); if (c?.nucleo && nuc.querySelector(`option[value="${c.nucleo}"]`)) nuc.value = c.nucleo; };
    const body = el("div", { class: "form" }, field("ct-tit", "Título", tit), field("ct-resp", "Responsável (qualquer pessoa)", resp), field("ct-prazo", "Prazo", prazo), field("ct-nuc", "Núcleo", nuc), el("div", { class: "f full" }, el("label", {}, "Descrição"), desc));
    modal("Criar tarefa a partir da cobrança", body, async () => { if (!tit.value.trim() || !resp.value || !prazo.value) throw new Error("Título, responsável e prazo são obrigatórios"); const { error } = await SB.rpc("cobranca_criar_tarefa", { p_cobranca: r.c.id, p_titulo: tit.value.trim(), p_responsavel: resp.value, p_prazo: prazo.value, p_descricao: desc.value.trim() || null, p_nucleo: nuc.value, p_prioridade: 2 }); if (error) throw new Error(error.message); toast("Tarefa criada"); invalidar(); window.PP_TAREFAS?.invalidar?.(); });
  }
  const chipsTarefas = (r) => (r.c.tarefas || []).length ? el("div", { style: "display:flex;gap:4px;flex-wrap:wrap;margin-top:3px" }, (r.c.tarefas || []).map((t) => el("span", { class: "pill " + (t.prazo && t.prazo < HOJE ? "e3" : "g"), title: t.titulo, style: "cursor:pointer", onclick: () => window.PP_TAREFAS?.abrir?.(t.id) }, `📋 ${t.responsavel || "?"} · ${fmtDM(t.prazo)}`))) : null;
  const btnHist = (r) => el("button", { class: "btn sm", onclick: () => { C.aba = "historico"; C.histCli = r.c.chave_cliente; renderCentral(); } }, "Histórico");

  // ----- DISPAROS -----
  function renderDisparos(host, all) {
    const dow = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][parseISO(HOJE).getDay()];
    host.append(el("p", { class: "note" }, `${fmtD(HOJE)} · ${dow}. Cada etapa gera uma prévia (quem recebe, quem fica de fora pelas regras); o envio só acontece depois da sua aprovação e sai pelo ChatGuru em horário comercial. Às sextas, D-5/D-2/D-0 incluem os vencimentos do fim de semana; às segundas, D+1 inclui o que venceu de sexta a domingo.`),
      el("div", { class: "actions", style: "margin:8px 0" }, el("button", { class: "btn sm", onclick: () => { C.nova = !C.nova; renderCentral(); } }, C.nova ? "Fechar" : "+ Nova cadência")));
    if (C.nova) host.append(formNovaCadencia());
    const grid = el("div", { class: "kpis", style: "grid-template-columns:repeat(2,minmax(0,1fr))" });
    for (const et of C.etapas.filter((e) => e.ativa)) {
      const hoje = C.disparos.find((d) => d.data === HOJE && d.etapa === et.codigo);
      const prev = previa(et, all), fora = prev.filter((r) => regraPrevista(et, r, all)).length;
      const st = hoje ? DISP_ST[hoje.status] : null;
      const card = el("div", { class: "card", style: "padding:14px;display:flex;flex-direction:column;gap:8px" },
        el("div", { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap" }, pill(et.codigo, "e2"), el("b", {}, et.titulo), et.personalizada ? pill("Personalizada", "c") : null, et.automatica ? pill("automática 8h55", "g") : null),
        el("div", { class: "note" }, et.descricao || ""),
        el("div", {}, el("span", { class: "note" }, "Hoje: "), st ? pill(st[0], st[1]) : pill("Ainda não disparada hoje"), hoje ? el("span", { class: "note" }, ` · ${(hoje.enviados || []).length} enviada(s) · ${(hoje.nao_enviados || []).length} fora/falha` + (hoje.status === "aguardando_aprovacao" ? ` · ${(hoje.aptos || []).length} apto(s)` : "")) : null),
        el("div", {}, el("span", { class: "note" }, "Prévia: "), el("b", { class: "num" }, String(prev.length)), el("span", { class: "note" }, " cobrança(s) nesta etapa" + (fora ? ` · ${fora} devem ficar de fora pelas regras` : "")), prev.length ? el("div", { class: "note" }, prev.slice(0, 5).map((r) => r.c.cliente_nome).join(", ") + (prev.length > 5 ? ` e mais ${prev.length - 5}` : "")) : null));
      if (C.edit === et.codigo) {
        const ta = el("textarea", { rows: "8", style: "width:100%" }, et.mensagem || "");
        card.append(ta, el("div", { class: "note" }, "Campos: {parcela} {link} {vencimento} {valor} {quando} · *texto* fica em negrito no WhatsApp"),
          el("div", { class: "actions" }, el("button", { class: "btn sm primary", onclick: async () => { const { error } = await SB.from("regua_etapas").update({ mensagem: ta.value.replace(/\r\n/g, "\n").trim() || null, atualizado_em: new Date().toISOString(), atualizado_por: PP.perfil?.id }).eq("codigo", et.codigo); if (error) { toast(error.message); return; } toast("Mensagem salva"); C.edit = null; invalidar(); } }, "Salvar mensagem"), el("button", { class: "btn sm", onclick: () => { C.edit = null; renderCentral(); } }, "Cancelar")));
      } else {
        card.append(et.mensagem ? el("div", { class: "note", style: "white-space:pre-wrap;max-height:150px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px" }, et.mensagem) : el("div", { class: "note", style: "color:var(--warn)" }, "Mensagem ainda não cadastrada. O disparo fica liberado depois que ela for salva."));
      }
      const podeDisparar = !!et.mensagem && (!hoje || !["em_andamento", "concluida", "aguardando_aprovacao"].includes(hoje.status));
      card.append(el("div", { class: "actions", style: "margin-top:auto;flex-wrap:wrap" },
        hoje?.status === "aguardando_aprovacao" ? el("button", { class: "btn sm primary", onclick: () => abrirDetalhe(et.codigo, HOJE) }, `Revisar e aprovar (${(hoje.aptos || []).length})`) : el("button", { class: "btn sm primary", disabled: podeDisparar ? null : "", onclick: async () => { if (!confirm(`Gerar a prévia da etapa ${et.codigo} para hoje? Nada é enviado antes da sua aprovação.`)) return; const { data, error } = await SB.rpc("regua_preparar", { p_etapa: et.codigo, p_data: HOJE }); if (error) { toast(error.message); return; } toast(data.status === "sem_clientes" ? "Nenhuma cobrança se encaixa hoje." : `${(data.aptos || []).length} cliente(s) aguardando sua aprovação.`); await carregar(); if (data.status !== "sem_clientes") abrirDetalhe(et.codigo, HOJE); } }, `Disparar ${et.codigo}`),
        C.edit === et.codigo ? null : el("button", { class: "btn sm", onclick: () => { C.edit = et.codigo; renderCentral(); } }, et.mensagem ? "Editar mensagem" : "Cadastrar mensagem"),
        el("button", { class: "btn sm", onclick: () => abrirDetalhe(et.codigo, HOJE) }, "Ver descritivo do dia"),
        PP.perfil?.papel === "admin" ? el("label", { class: "note", style: "display:flex;gap:4px;align-items:center" }, (() => { const cb = el("input", { type: "checkbox", checked: et.automatica ? "" : null }); cb.onchange = async () => { const { error } = await SB.from("regua_etapas").update({ automatica: cb.checked }).eq("codigo", et.codigo); if (error) { toast(error.message); cb.checked = !cb.checked; } else toast(cb.checked ? "Prévia automática nos dias úteis (8h55)" : "Só manual"); }; return cb; })(), "automática") : null,
        et.personalizada ? el("button", { class: "btn sm", onclick: async () => { if (!confirm(`Remover a cadência ${et.codigo}? O histórico de disparos continua guardado.`)) return; const { error } = await SB.from("regua_etapas").delete().eq("codigo", et.codigo); if (error) { toast(error.message); return; } toast("Cadência removida"); invalidar(); } }, "Remover") : null));
      grid.append(card);
    }
    host.append(grid);
    // histórico
    host.append(el("h3", { style: "margin-top:18px" }, `Histórico de disparos (${C.disparos.length})`), el("div", { class: "actions", style: "margin:6px 0" }, exportMensagens()));
    host.append(el("div", { class: "card", style: "padding:0;overflow:auto" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Data", "Etapa", "Origem", "Situação", "Enviadas", "Fora/falhas", "Observação"].map((h) => el("th", {}, h)))),
      el("tbody", {}, C.disparos.length ? C.disparos.slice(0, 60).map((d) => el("tr", { style: "cursor:pointer", onclick: () => abrirDetalhe(d.etapa, d.data) }, el("td", {}, fmtD(d.data)), el("td", {}, pill(d.etapa, "e2")), el("td", { class: "note" }, d.origem === "agendada" ? "Automática" : d.origem === "migracao" ? "Central antiga" : "Botão"), el("td", {}, pill(...(DISP_ST[d.status] || [d.status, "c"]))), el("td", { class: "num" }, String((d.enviados || []).length)), el("td", { class: "num" }, String((d.nao_enviados || []).length)), el("td", { class: "note" }, d.motivo || ""))) : el("tr", {}, el("td", { colspan: "7", class: "note" }, "Nenhum disparo registrado ainda."))))));
  }
  function alvos(et) { const dow = parseISO(HOJE).getDay(), fs = [et.dias]; if (et.dias >= 0 && dow === 5) fs.push(et.dias + 1, et.dias + 2); if (et.dias < 0 && dow === 1) fs.push(et.dias - 1, et.dias - 2); return fs; }
  const previa = (et, all) => { const fs = alvos(et); return all.filter((r) => !r.c.paga && fs.includes(diasEntre(r.c.venc_ef, HOJE))); };
  function regraPrevista(et, r, all) {
    const outras = all.filter((x) => x.c.id !== r.c.id && !x.c.paga && x.c.chave_cliente === r.c.chave_cliente && x.c.venc_ef < HOJE);
    if (et.dias >= 0 && outras.length) return "inadimplente";
    if (et.dias < 0 && outras.some((x) => x.c.venc_ef < r.c.venc_ef)) return "já em cadência";
    if (!r.c.telefone) return "sem telefone";
    return "";
  }
  function formNovaCadencia() {
    const dias = inp("number", "3", { min: "0", max: "60", style: "width:80px" }), sent = sel({ depois: "dia(s) depois do vencimento", antes: "dia(s) antes do vencimento", dia: "no dia do vencimento" }, "depois"), tit = inp("text", "", { placeholder: "Ex.: Solicitar previsão de pagamento" }), desc = inp("text", "", { placeholder: "Opcional" }), msg = el("textarea", { rows: "7", style: "width:100%", placeholder: "Bom dia, tudo bem?\n\nSua parcela {parcela} venceu em {vencimento}…" });
    const cod = () => { const n = +dias.value || 0; const o = sent.value === "dia" ? 0 : sent.value === "antes" ? n : -n; return { o, c: o >= 0 ? "D-" + o : "D+" + (-o) }; };
    const hint = el("div", { class: "note" }); const upd = () => { dias.disabled = sent.value === "dia"; const { c } = cod(); hint.textContent = C.etapas.some((e) => e.codigo === c) ? `Já existe o quadro ${c}. Escolha outro dia.` : `Código do quadro: ${c}`; }; dias.oninput = upd; sent.onchange = upd; upd();
    return el("div", { class: "card", style: "padding:14px;margin-bottom:12px" }, el("h3", {}, "Nova cadência de disparo"), el("div", { class: "form" }, el("div", { class: "f" }, el("label", {}, "Quando disparar"), el("div", { style: "display:flex;gap:6px" }, dias, sent), hint), field("nc-tit", "Nome do quadro", tit), field("nc-desc", "Descrição", desc), el("div", { class: "f full" }, el("label", {}, "Mensagem"), msg, el("div", { class: "note" }, "Campos: {parcela} {link} {vencimento} {valor} {quando}"))),
      el("div", { class: "actions", style: "margin-top:8px" }, el("button", { class: "btn primary", onclick: async () => { const { o, c } = cod(); if (sent.value !== "dia" && !(+dias.value >= 1)) { toast("Informe um número de dias a partir de 1"); return; } if (C.etapas.some((e) => e.codigo === c)) { toast(`Já existe o quadro ${c}`); return; } if (!tit.value.trim() || !msg.value.trim()) { toast("Dê um nome e escreva a mensagem"); return; } const { error } = await SB.from("regua_etapas").insert({ codigo: c, titulo: tit.value.trim(), descricao: desc.value.trim() || (o > 0 ? `${o} dia(s) antes do vencimento.` : o === 0 ? "No dia do vencimento." : `${-o} dia(s) depois do vencimento.`), dias: o, mensagem: msg.value.replace(/\r\n/g, "\n").trim(), personalizada: true, atualizado_por: PP.perfil?.id }); if (error) { toast(error.message); return; } toast(`Cadência ${c} criada`); C.nova = false; invalidar(); } }, "Criar cadência"), el("button", { class: "btn", onclick: () => { C.nova = false; renderCentral(); } }, "Cancelar")));
  }
  function abrirDetalhe(etapa, data) {
    const d = C.disparos.find((x) => x.etapa === etapa && x.data === data); const et = C.etapas.find((e) => e.codigo === etapa);
    const host = $("#modalHost"); host.replaceChildren(); const close = () => host.replaceChildren();
    const body = el("div", {});
    const tabela = (cols, linhas) => el("div", { class: "tbl", style: "max-height:260px;overflow:auto" }, el("table", {}, el("thead", {}, el("tr", {}, ...cols.map((c) => el("th", {}, c)))), el("tbody", {}, linhas.map((l) => el("tr", {}, ...l.map((v) => el("td", {}, v)))))));
    if (d) {
      body.append(el("div", { class: "note" }, `${fmtD(d.data)} · `, pill(...(DISP_ST[d.status] || [d.status, "c"])), d.origem === "agendada" ? " · automática" : d.origem === "migracao" ? " · registro da Central antiga" : " · botão", d.aprovado_em ? ` · aprovado ${new Date(d.aprovado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "", d.motivo ? ` · ${d.motivo}` : ""));
      const aptos = d.aptos || [], env = d.enviados || [], nao = d.nao_enviados || [], fora = nao.filter((n) => !n.falha), falhas = nao.filter((n) => n.falha);
      if (d.status === "aguardando_aprovacao") body.append(el("h3", { style: "color:var(--good,#2e7d46)" }, `Vão receber depois da sua aprovação (${aptos.length})`), tabela(["Cliente", "Parcela", "Vencimento", "Valor", "Telefone"], aptos.map((a) => [a.cliente, a.parcela || "—", a.vencimento || "—", a.valor || "—", a.tel4 ? "final " + a.tel4 : "—"])));
      else if (env.length) body.append(el("h3", {}, `Receberam a mensagem (${env.length})`), tabela(["Cliente", "Parcela", "Vencimento", "Hora"], env.map((a) => [a.cliente, a.parcela || "—", a.vencimento || "—", a.hora || "—"])));
      else if (aptos.length && d.status === "em_andamento") body.append(el("h3", {}, `Na fila de envio (${aptos.length})`), tabela(["Cliente", "Parcela", "Vencimento"], aptos.map((a) => [a.cliente, a.parcela || "—", a.vencimento || "—"])));
      body.append(el("h3", { style: "margin-top:10px;color:var(--warn,#9c5a12)" }, `Ficaram de fora pelas regras (${fora.length})`), fora.length ? tabela(["Cliente", "Parcela", "Vencimento", "Motivo"], fora.map((a) => [a.cliente, a.parcela || "—", a.vencimento || "—", a.motivo || "—"])) : el("div", { class: "note" }, "Ninguém ficou de fora pelas regras."));
      body.append(el("h3", { style: "margin-top:10px;color:#b91c1c" }, `Falharam no envio (${falhas.length})`), falhas.length ? tabela(["Cliente", "Parcela", "Motivo"], falhas.map((a) => [a.cliente, a.parcela || "—", a.motivo || "—"])) : el("div", { class: "note" }, "Nenhuma falha de envio registrada."));
      const ex = aptos[0] || env[0]; if (ex && (ex.texto || ex.mensagem)) body.append(el("h3", { style: "margin-top:10px" }, `Mensagem (exemplo: ${ex.cliente})`), el("div", { class: "note", style: "white-space:pre-wrap;border:1px solid var(--line);border-radius:8px;padding:8px;max-height:200px;overflow:auto" }, ex.texto || ex.mensagem));
    } else {
      body.append(el("div", { class: "note" }, data === HOJE ? "Esta etapa ainda não rodou hoje. Clique em \"Disparar\" para gerar a prévia." : "Não há registro de disparo desta etapa neste dia."));
      if (et?.mensagem) body.append(el("h3", { style: "margin-top:10px" }, "Mensagem da etapa"), el("div", { class: "note", style: "white-space:pre-wrap;border:1px solid var(--line);border-radius:8px;padding:8px" }, et.mensagem));
    }
    const acoes = el("div", { class: "actions", style: "margin-top:12px" });
    if (d?.status === "aguardando_aprovacao") acoes.append(el("button", { class: "btn primary", onclick: async () => { if (!confirm(`Aprovar e enviar ${(d.aptos || []).length} mensagem(ns) da etapa ${etapa}?`)) return; const { data: r, error } = await SB.rpc("regua_aprovar", { p_disparo: d.id }); if (error) { toast(error.message); return; } toast(`${r.enfileiradas} mensagem(ns) na fila de envio.`); close(); invalidar(); } }, "Aprovar e enviar"), el("button", { class: "btn", onclick: async () => { if (!confirm("Cancelar este disparo?")) return; const { error } = await SB.rpc("regua_cancelar", { p_disparo: d.id }); if (error) { toast(error.message); return; } toast("Disparo cancelado"); close(); invalidar(); } }, "Cancelar disparo"));
    if (d?.status === "em_andamento") acoes.append(el("button", { class: "btn", onclick: async () => { if (!confirm("Cancelar as mensagens que ainda não saíram?")) return; const { error } = await SB.rpc("regua_cancelar", { p_disparo: d.id }); if (error) { toast(error.message); return; } toast("Pendentes canceladas"); close(); invalidar(); } }, "Cancelar pendentes"));
    acoes.append(el("button", { class: "btn", onclick: close }, "Fechar"));
    host.append(el("div", { class: "modal", onclick: (e) => { if (e.target.classList.contains("modal")) close(); } }, el("div", { class: "card", role: "dialog", style: "max-width:900px;width:min(900px,96vw)" }, el("h2", {}, `${etapa} · ${et?.titulo || "Etapa"} — descritivo do dia`), body, acoes)));
  }
  function exportMensagens(comoV3) {
    const meses = [...new Set([mesAtual(), ...C.disparos.map((d) => (d.data || "").slice(0, 7))])].filter(Boolean).sort().reverse();
    const s = sel(Object.fromEntries(meses.map((m) => [m, fmtMes(m)])), mesAtual()); const inc = el("input", { type: "checkbox" });
    const exportar = () => {
      const linhas = [];
      for (const d of C.disparos.filter((d) => (d.data || "").slice(0, 7) === s.value)) { const et = C.etapas.find((e) => e.codigo === d.etapa); for (const x of d.enviados || []) linhas.push([x.cliente, fmtD(d.data), x.hora || "", d.etapa, et?.titulo || "", x.parcela || "", x.vencimento || "", "Enviada", "", d.origem, (x.mensagem || "").replace(/\n/g, " ")]); if (inc.checked) for (const x of d.nao_enviados || []) linhas.push([x.cliente, fmtD(d.data), "", d.etapa, et?.titulo || "", x.parcela || "", x.vencimento || "", x.falha ? "Falhou" : "Não enviada (regra)", x.motivo || "", d.origem, ""]); }
      if (!linhas.length) { toast("Nenhuma mensagem registrada no mês"); return; }
      linhas.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
      baixarCSV(linhas, ["Cliente", "Data", "Hora", "Etapa", "Nome da etapa", "Parcela", "Vencimento", "Situação", "Motivo", "Origem", "Mensagem"], `mensagens_regua_${s.value}.csv`);
    };
    if (comoV3) { s.id = "cc3-exp-mes"; inc.id = "cc3-exp-inc"; return el("div", { class: "np-rm-exp np-cc-cli" }, el("label", { for: "cc3-exp-mes" }, "Mês"), s, el("label", { class: "np-cc-chk", for: "cc3-exp-inc" }, inc, " incluir quem ficou de fora e as falhas"), NPUI.btn("Exportar mensagens (.csv)", { onclick: exportar })); }
    return el("div", { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap" }, el("span", { class: "note" }, "Exportar mensagens por cliente:"), s, el("label", { class: "note" }, inc, " incluir quem ficou de fora e falhas"), el("button", { class: "btn sm", onclick: exportar }, "Exportar (.csv)"));
  }

  // ----- RÉGUA -----
  function renderRegua(host, rows) {
    const abertos = rows.filter((r) => !r.c.paga);
    // posição por etapa (parâmetros da régua) com quem tem tarefa
    const etapas = C.etapas.filter((e) => e.ativa).sort((a, b) => b.dias - a.dias);
    const grupos = [...etapas.map((e) => [e.codigo, etapaLabel(e), abertos.filter((r) => r.info.stage === e.codigo)]), ["—", "Fora da régua (sem ação hoje)", abertos.filter((r) => r.info.stage === "—")], ["fora", "Retiradas da régua", abertos.filter((r) => r.info.stage === "fora")]];
    host.append(el("div", { class: "kpis", style: "grid-template-columns:repeat(auto-fill,minmax(170px,1fr));margin-bottom:10px" }, grupos.map(([k, l, it]) => { const comT = it.filter((r) => (r.c.tarefas_abertas || 0) > 0).length; return el("div", { class: "card", style: "padding:10px;cursor:pointer" + (C.reguaEtapa === k ? ";outline:2px solid var(--gold)" : ""), onclick: () => { C.reguaEtapa = C.reguaEtapa === k ? "todas" : k; renderCentral(); } }, el("div", { class: "note" }, l), el("div", { style: "display:flex;justify-content:space-between;align-items:baseline" }, el("b", { class: "num", style: "font-size:20px" }, String(it.length)), el("span", { class: "note" }, R$(soma(it)))), comT ? el("div", { class: "note" }, `📋 ${comT} com tarefa aberta`) : null); })));
    host.append(el("div", { class: "filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px" }, buscaBox(), ...[["todas", "Todas"], ["Vencida", "Vencidas"], ["Aguardando", "Aguardando"], ["Paga", "Pagas"], ["comTarefa", "Com tarefa"], ["manual", "Fixadas/retiradas"]].map(([k, t]) => el("button", { class: "btn sm" + (C.reguaF === k ? " primary" : ""), onclick: () => { C.reguaF = k; renderCentral(); } }, t)), C.reguaEtapa !== "todas" ? el("button", { class: "btn sm", onclick: () => { C.reguaEtapa = "todas"; renderCentral(); } }, `Etapa: ${C.reguaEtapa} ✕`) : null));
    const lista = rows.filter((r) => (C.reguaF === "todas" || (C.reguaF === "comTarefa" ? (r.c.tarefas_abertas || 0) > 0 : C.reguaF === "manual" ? r.info.manual : r.info.situacao === C.reguaF)) && (C.reguaEtapa === "todas" || r.info.stage === C.reguaEtapa) && busca(r.c.cliente_nome)).sort((a, b) => a.c.venc_ef.localeCompare(b.c.venc_ef));
    host.append(el("div", { class: "note", style: "margin-bottom:6px" }, `${lista.length} cobrança(s). Use "Mover" para fixar uma cobrança em qualquer etapa (ou adicionar uma que está fora), retirar ou devolver à régua; "+ Tarefa" cria uma tarefa para qualquer pessoa da equipe a partir da cobrança.`), el("div", { class: "card", style: "padding:0;overflow:auto" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Cliente", "Descrição", "Vencimento", "Situação", "Etapa da régua", "Valor", "Tarefas", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, lista.length ? lista.map((r) => el("tr", {}, el("td", {}, el("b", {}, r.c.cliente_nome)), el("td", { class: "note" }, r.c.descricao || r.c.parcela_txt || ""), el("td", {}, fmtD(r.c.venc_ef), r.c.vencimento_negociado ? el("div", { class: "note" }, "negociado (orig. " + fmtD(r.c.vencimento) + ")") : null), el("td", {}, pill(r.info.situacao, r.info.situacao === "Paga" ? "e1" : r.info.situacao === "Vencida" ? "e3" : "g")), el("td", { class: "note" }, r.info.manual ? pill(r.info.etapa, r.c.regua_parada ? "e3" : "e2") : r.info.etapa), el("td", { class: "num" }, R$(r.c.valor)), el("td", {}, chipsTarefas(r) || el("span", { class: "note" }, "—")),
        el("td", {}, el("div", { style: "display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end" }, r.c.paga ? null : menuRegua(r), r.c.paga ? null : el("button", { class: "btn sm", onclick: () => formTarefa(r) }, "+ Tarefa"), btnHist(r), r.c.paga ? null : el("button", { class: "btn sm", onclick: () => { if (!confirm("Marcar esta cobrança como paga?")) return; r.cad.status === "NEGOCIOU" ? rpc("cobranca_registrar_contato", { p_cobranca: r.c.id, p_desfecho: "RECUPERADO", p_observacao: "Pago após negociação (marcado na Régua de Cobrança)", p_meio: "sistema", p_acao: "Baixa manual" }, "Cobrança marcada como recuperada.") : rpc("cobranca_marcar_paga", { p_cobranca: r.c.id }, "Cobrança marcada como paga."); } }, "Marcar paga"))))) : el("tr", {}, el("td", { colspan: "8", class: "note" }, "Nenhuma cobrança encontrada."))))),
      el("p", { class: "note", style: "margin-top:8px" }, "\"Marcar paga\" registra uma baixa manual na Central; a baixa oficial continua vindo do Asaas (webhook/sincronização). Os parâmetros da régua (etapas, dias e mensagens) são editados em Disparos da régua."));
  }
  // ----- NEGOCIADOS -----
  function renderNegociados(host, all) {
    const lista0 = all.filter((r) => r.c.vencimento_negociado || r.c.valor_negociado || r.c.negociada).map((r) => { const sit = r.c.paga ? "cumprida" : r.c.venc_ef < HOJE ? "descumprida" : "a_vencer"; const neg = C.hist.find((h) => h.cobranca_id === r.c.id && h.desfecho === "NEGOCIOU"); return { r, sit, neg }; });
    const SIT = { a_vencer: ["Aguardando a data", "g"], descumprida: ["Não cumpriu", "e3"], cumprida: ["Pagou", "e1"] };
    host.append(el("p", { class: "note" }, "Clientes que negociaram nova data ou valor. A situação muda sozinha: paga no Asaas = cumprida; passou da data sem pagar = não cumpriu (volta à fila de cobrança)."));
    host.append(el("div", { class: "kpis fin-kpis" }, ...Object.entries(SIT).map(([k, [t]]) => { const it = lista0.filter((x) => x.sit === k); return kpi(t, String(it.length), R$(it.reduce((a, x) => a + (+x.r.c.valor_negociado || +x.r.c.valor || 0), 0))); })));
    host.append(el("div", { class: "filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin:10px 0" }, buscaBox(), ...[["todas", "Todas"], ...Object.entries(SIT).map(([k, [t]]) => [k, t])].map(([k, t]) => el("button", { class: "btn sm" + (C.negF === k ? " primary" : ""), onclick: () => { C.negF = k; renderCentral(); } }, t))));
    const lista = lista0.filter((x) => (C.negF === "todas" || x.sit === C.negF) && busca(x.r.c.cliente_nome)).sort((a, b) => (a.r.c.venc_ef || "").localeCompare(b.r.c.venc_ef || ""));
    host.append(el("div", { class: "card", style: "padding:0;overflow:auto" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Cliente", "Parcela", "Venc. original", "Nova data", "Valor", "Valor acordado", "Situação", "Negociado em", "Retorno do cliente", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, lista.length ? lista.map(({ r, sit, neg }) => { const slot = el("tr", { hidden: "" }, el("td", { colspan: "10" })); return [el("tr", {}, el("td", {}, el("b", {}, r.c.cliente_nome)), el("td", { class: "note" }, r.c.parcela_txt || r.c.descricao || ""), el("td", {}, fmtD(r.c.vencimento)), el("td", {}, r.c.vencimento_negociado ? el("b", {}, fmtD(r.c.vencimento_negociado)) : "—"), el("td", { class: "num" }, R$(r.c.valor)), el("td", { class: "num" }, r.c.valor_negociado ? R$(r.c.valor_negociado) : "—"), el("td", {}, pill(...SIT[sit])), el("td", { class: "note" }, neg ? fmtD(neg.data) + (neg.por ? " · " + neg.por : "") : "—"), el("td", { class: "note" }, neg?.retorno || neg?.observacao || ""),
        el("td", {}, el("div", { style: "display:flex;gap:4px;justify-content:flex-end;flex-wrap:wrap" }, r.c.paga ? null : el("button", { class: "btn sm primary", onclick: () => { if (slot.hidden) { slot.firstChild.replaceChildren(formContato(r, () => { slot.hidden = true; })); slot.hidden = false; } else slot.hidden = true; } }, "Registrar contato"), btnHist(r), r.c.paga ? null : el("button", { class: "btn sm", onclick: () => { if (!confirm("Marcar como paga (recuperada)?")) return; rpc("cobranca_registrar_contato", { p_cobranca: r.c.id, p_desfecho: "RECUPERADO", p_observacao: "Pago após negociação", p_meio: "sistema", p_acao: "Baixa manual" }, "Cobrança marcada como recuperada."); } }, "Pagou")))), slot]; }).flat() : el("tr", {}, el("td", { colspan: "10", class: "note" }, "Nenhuma negociação registrada."))))));
  }
  // ----- HISTÓRICO POR CLIENTE -----
  function renderHistorico(host, all) {
    const clientes = {}; for (const r of all) { const g = clientes[r.c.chave_cliente] = clientes[r.c.chave_cliente] || { chave: r.c.chave_cliente, nome: r.c.cliente_nome, aberto: 0, n: 0 }; if (!r.c.paga) { g.aberto += +r.c.valor || 0; g.n++; } }
    for (const h of C.hist) if (!clientes[h.chave_cliente]) clientes[h.chave_cliente] = { chave: h.chave_cliente, nome: h.cliente_nome, aberto: 0, n: 0 };
    const lista = Object.values(clientes).sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
    const s = sel(Object.fromEntries([["", "— escolher cliente —"], ...lista.map((c) => [c.chave, `${c.nome}${c.n ? ` · ${c.n} em aberto (${R$(c.aberto)})` : ""}`])]), C.histCli || ""); s.onchange = () => { C.histCli = s.value; renderCentral(); };
    host.append(el("div", { class: "filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center" }, el("span", { class: "note" }, "Cliente"), s));
    if (!C.histCli) { host.append(el("div", { class: "note" }, "Escolha um cliente para ver, mês a mês, cada ação de cobrança (manual ou automática), o retorno dado e as negociações.")); return; }
    const cli = clientes[C.histCli]; const hist = C.hist.filter((h) => h.chave_cliente === C.histCli); const cobs = all.filter((r) => r.c.chave_cliente === C.histCli);
    host.append(el("div", { class: "kpis fin-kpis" }, kpi("Cobranças em aberto", String(cobs.filter((r) => !r.c.paga).length), R$(soma(cobs.filter((r) => !r.c.paga)))), kpi("Contatos registrados", String(hist.filter((h) => h.tipo === "contato" && h.origem !== "regua" && h.origem !== "tarefa").length), "manuais"), kpi("Mensagens da régua", String(hist.filter((h) => h.tipo === "regua").length), "automáticas enviadas"), kpi("Negociações", String(hist.filter((h) => h.desfecho === "NEGOCIOU").length), "novas datas/valores acordados")));
    const porMes = {}; for (const h of hist) (porMes[(h.data || "").slice(0, 7)] = porMes[(h.data || "").slice(0, 7)] || []).push(h);
    const meses = Object.keys(porMes).sort().reverse();
    if (!meses.length) { host.append(el("div", { class: "note", style: "margin-top:10px" }, "Nenhuma ação de cobrança registrada para este cliente.")); return; }
    for (const m of meses) {
      host.append(el("h3", { style: "margin-top:14px" }, fmtMes(m), el("span", { class: "note" }, ` · ${porMes[m].length} ação(ões)`)));
      host.append(el("div", { class: "card", style: "padding:0" }, porMes[m].map((h) => el("div", { style: "display:grid;grid-template-columns:90px 1fr;gap:10px;padding:8px 12px;border-bottom:1px solid var(--line)" }, el("div", {}, el("b", {}, fmtDM(h.data)), el("div", { class: "note" }, h.tipo === "regua" ? "régua" : MEIOS[h.meio] || h.meio || "—")),
        el("div", {}, el("div", { style: "display:flex;gap:6px;flex-wrap:wrap;align-items:center" }, h.etapa ? pill(h.etapa, "e2") : null, h.desfecho && h.tipo === "contato" && h.origem !== "regua" && h.origem !== "tarefa" ? pill(...(DESF[h.desfecho] || [h.desfecho, "c"])) : null, el("b", {}, h.acao || h.proxima_acao || "—"), el("span", { class: "note" }, ` · ${h.parcela_txt || h.descricao || ""} · ${R$(h.valor)} · venc. ${fmtD(h.venc_ef)}`)),
          h.retorno ? el("div", {}, el("span", { class: "note" }, "Retorno do cliente: "), h.retorno) : null,
          h.nova_data || h.valor_negociado ? el("div", { class: "note" }, "Negociado: " + (h.nova_data ? "nova data " + fmtD(h.nova_data) : "") + (h.valor_negociado ? (h.nova_data ? " · " : "") + "valor " + R$(h.valor_negociado) : "")) : null,
          h.observacao && h.tipo !== "regua" ? el("div", { class: "note" }, h.observacao) : null,
          h.tipo === "regua" && h.observacao ? el("details", {}, el("summary", { class: "note" }, "mensagem enviada"), el("div", { class: "note", style: "white-space:pre-wrap" }, h.observacao)) : null,
          el("div", { class: "note" }, "por " + (h.por || "—")))))));
    }
  }

  // ----- HISTÓRICO -----
  function renderLog(host, viewLog) {
    host.append(el("div", { class: "filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px" }, buscaBox(), ...[["todas", "Todos os desfechos"], ...Object.entries(DESF).map(([k, [t]]) => [k, t])].map(([k, t]) => el("button", { class: "btn sm" + (C.logF === k ? " primary" : ""), onclick: () => { C.logF = k; renderCentral(); } }, t))));
    const lista = viewLog.filter((l) => (C.logF === "todas" || l.desfecho === C.logF) && busca(l.cliente_nome));
    host.append(el("div", { class: "note", style: "margin-bottom:6px" }, `${lista.length} registro(s)`), el("div", { class: "card", style: "padding:0;overflow:auto" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Data", "Cliente", "Valor", "Desfecho", "Próxima ação", "Observação", "Registrado por"].map((h) => el("th", {}, h)))),
      el("tbody", {}, lista.length ? lista.slice(0, 500).map((l) => el("tr", {}, el("td", {}, fmtD(l.data)), el("td", {}, el("b", {}, l.cliente_nome || "—")), el("td", { class: "num" }, R$(l.valor)), el("td", {}, pill(...DESF[l.desfecho])), el("td", { class: "note" }, l.proxima_acao || ""), el("td", { class: "note" }, l.observacao || ""), el("td", { class: "note" }, l.registrado_por_nome || (l.origem === "migracao" ? "Central antiga" : "—")))) : el("tr", {}, el("td", { colspan: "7", class: "note" }, "Nenhum registro encontrado."))))));
  }

  // ----- RESUMO -----
  const soma = (arr, f = (r) => +r.c.valor || 0) => arr.reduce((a, r) => a + f(r), 0);
  function renderResumo(host, rows, monthLog) {
    const cur = mesAtual(), rec = monthLog.filter((l) => l.desfecho === "RECUPERADO");
    const nr = rows.filter((r) => !r.c.paga && r.cad.status === "MONITORANDO").length, neg = rows.filter((r) => !r.c.paga && r.cad.status === "NEGOCIOU").length;
    const pre = rows.filter((r) => !r.c.paga && ["D-5", "D-2", "D-0"].includes(r.info.stage)).length, fila = rows.filter((r) => !r.c.paga && r.info.situacao === "Vencida" && r.cad.status === "FILA_HOJE").length;
    const abertos = rows.filter((r) => !r.c.paga), rowsMes = rows.filter((r) => r.c.venc_ef.slice(0, 7) === cur), vencMes = rowsMes.filter((r) => !r.c.paga && r.c.venc_ef < HOJE), aVencer = rowsMes.filter((r) => !r.c.paga && r.c.venc_ef >= HOJE), carry = rows.filter(isCarry), pagas = rowsMes.filter((r) => r.c.paga);
    host.append(el("div", { class: "kpis fin-kpis" }, kpi("Cobranças recuperadas no mês", String(rec.length), "registros com desfecho Recuperado"), kpi("Valor recuperado no mês", R$(rec.reduce((a, l) => a + (+l.valor || 0), 0)), "soma dos registros Recuperado"), kpi("Não responde", String(nr), "clientes em monitoramento"), kpi("Negociações", String(neg), "clientes com nova data"),
      kpi("Ações de hoje", String(pre + fila), `${pre} lembretes preventivos + ${fila} cobranças vencidas`), kpi("Vencido em aberto no mês", R$(soma(vencMes)), `${vencMes.length} parcela(s) vencidas e não pagas` + (carry.length ? ` · + ${R$(soma(carry))} em ${carry.length} negociação(ões) de meses anteriores` : "")), kpi("Já pago no mês", R$(soma(pagas)), `${pagas.length} cobrança(s) quitada(s)`), kpi("Cobranças no mês", String(rowsMes.length), `${fmtMes(cur)} · ${aVencer.length} a vencer (${R$(soma(aVencer))})`)));
    const stages = [["—", "Fora da régua (sem ação hoje)"], ["D-5", "D-5 · Relatório mensal"], ["D-2", "D-2 · Aviso de vencimento"], ["D-0", "D-0 · Lembrete de pagamento"], ["D+1", "D+1 · 1º contato pós-vencimento"], ["D+3", "D+3 · Solicitar previsão"], ["D+7", "D+7 · Contato do supervisor"]];
    host.append(el("div", { class: "card section", style: "margin-top:12px" }, el("h3", {}, "Posição na régua hoje"), el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Etapa da régua"), el("th", {}, "Clientes"), el("th", {}, "Valor em aberto"))), el("tbody", {}, ...stages.map(([k, l]) => { const it = abertos.filter((r) => r.info.stage === k); return el("tr", {}, el("td", {}, l), el("td", { class: "num" }, String(it.length)), el("td", { class: "num" }, R$(soma(it)))); }), el("tr", { style: "font-weight:700" }, el("td", {}, "Total não pago (vencidas + a vencer)"), el("td", { class: "num" }, String(abertos.length)), el("td", { class: "num" }, R$(soma(abertos)))))))));
    const counts = Object.fromEntries(Object.keys(DESF).map((d) => [d, monthLog.filter((l) => l.desfecho === d).length])); const max = Math.max(1, ...Object.values(counts));
    host.append(el("div", { class: "card section", style: "margin-top:12px" }, el("h3", {}, `Distribuição de desfechos · ${monthLog.length} registro(s) no mês`), ...Object.entries(DESF).map(([d, [t, cls]]) => el("div", { style: "display:grid;grid-template-columns:160px 1fr 50px;gap:10px;align-items:center;margin:6px 0" }, pill(t, cls), el("div", { style: "height:14px;border:1px solid var(--line);border-radius:5px;overflow:hidden" }, el("div", { style: `height:100%;width:${Math.round(counts[d] / max * 100)}%;background:var(--gold,#b8964a)` })), el("b", { class: "num" }, String(counts[d]))))));
    const fc = inp("text", "", { placeholder: "Nome do cliente (opcional)…" });
    host.append(el("div", { class: "card section", style: "margin-top:12px" }, el("h3", {}, "Exportar dados"), el("p", { class: "note" }, "Baixa um .csv com a base carregada (cobranças em aberto de qualquer mês + pagas desde o mês anterior) ou o histórico de cadência."), el("div", { class: "actions" }, fc, el("button", { class: "btn sm", onclick: () => { const f = fc.value.trim().toLowerCase(); const lin = C.rows.filter((c) => !f || (c.cliente_nome || "").toLowerCase().includes(f)).map((c) => { const i = stageInfo(c); return [c.cliente_nome, numBR(c.valor), c.descricao || "", c.venc_ef.slice(0, 7), fmtD(c.venc_ef), i.situacao, i.etapa, c.paga ? "Sim" : "Não"]; }); baixarCSV(lin, ["Cliente", "Valor", "Descrição", "Mês", "Vencimento", "Situação", "Estágio", "Paga"], "cobrancas.csv"); } }, "Exportar cobranças (.csv)"), el("button", { class: "btn sm", onclick: () => { const f = fc.value.trim().toLowerCase(); const lin = C.log.filter((l) => !f || (l.cliente_nome || "").toLowerCase().includes(f)).map((l) => [fmtD(l.data), l.cliente_nome || "", numBR(l.valor), DESF[l.desfecho][0], l.proxima_acao || "", l.observacao || "", l.registrado_por_nome || ""]); baixarCSV(lin, ["Data", "Cliente", "Valor", "Desfecho", "Próxima ação", "Observação", "Registrado por"], "historico_cadencia.csv"); } }, "Exportar histórico (.csv)"))));
  }
  const numBR = (v) => (+v || 0).toFixed(2).replace(".", ",");
  function baixarCSV(rows, headers, nome) { const cell = (v) => { v = v == null ? "" : String(v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; const csv = "﻿" + [headers.map(cell).join(";"), ...rows.map((r) => r.map(cell).join(";"))].join("\r\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast("Arquivo exportado."); }

  // ----- DASHBOARD -----
  function renderDashboard(host, rows, all, monthLog) {
    host.append(el("div", { class: "actions", style: "margin-bottom:12px" }, ...[["geral", "Visão geral"], ["lista", "Lista de clientes inadimplentes"]].map(([k, t]) => el("button", { class: "btn sm" + (C.dashView === k ? " primary" : ""), onclick: () => { C.dashView = k; renderCentral(); } }, t))));
    const cur = mesAtual(), prev = mesAnterior();
    if (C.dashView === "geral") {
      const rec = monthLog.filter((l) => l.desfecho === "RECUPERADO"), doMes = rows.filter((r) => r.c.venc_ef.slice(0, 7) === cur), abertoMes = doMes.filter((r) => !r.c.paga && r.c.venc_ef < HOJE), pagasMes = doMes.filter((r) => r.c.paga), carry = rows.filter(isCarry);
      const abertoV = soma(abertoMes), base = abertoV + soma(pagasMes), pct = base > 0 ? abertoV / base * 100 : 0;
      host.append(el("div", { class: "kpis fin-kpis" }, kpi("Cobranças recuperadas no mês", String(rec.length), `desfecho Recuperado em ${fmtMes(cur)}`), kpi("Valor recuperado no mês", R$(rec.reduce((a, l) => a + (+l.valor || 0), 0)), "soma dos registros Recuperado"), kpi("Total em aberto no mês", R$(abertoV), `${abertoMes.length} parcela(s) do mês vencidas e não pagas` + (carry.length ? ` · + ${R$(soma(carry))} em ${carry.length} negociação(ões) anteriores` : "")), kpi("% da carteira do mês em aberto", pct.toFixed(1).replace(".", ",") + "%", `dos recebidos + vencidos do mês até hoje (${R$(base)})`)));
      const prevAberto = all.filter((r) => r.c.venc_ef.slice(0, 7) === prev && !r.c.paga), prevV = soma(prevAberto);
      const uniq = (arr) => new Set(arr.map((r) => r.c.chave_cliente)).size;
      const barras = (a, b, la, lb, f) => { const max = Math.max(a, b, 1); const col = (v, l, cor) => el("div", { style: "flex:1;max-width:140px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%" }, el("b", { class: "num" }, f(v)), el("div", { style: `width:56px;height:${Math.max(4, Math.round(v / max * 130))}px;background:${cor};border-radius:6px 6px 0 0` }), el("div", { class: "note", style: "margin-top:6px;text-align:center" }, l)); return el("div", { style: "display:flex;gap:30px;align-items:flex-end;height:190px;padding:0 14px;border-bottom:1px solid var(--line)" }, col(a, la, "#2f6690"), col(b, lb, "var(--gold,#b8964a)")); };
      const delta = (o, n, f, menorMelhor) => { const d = n - o, p = o > 0 ? Math.abs(d / o * 100).toFixed(1).replace(".", ",") + "%" : "—"; const bom = menorMelhor ? d < 0 : d > 0; return el("span", { class: "pill " + (d === 0 ? "c" : bom ? "e1" : "e3") }, `${d === 0 ? "=" : d < 0 ? "↓" : "↑"} ${p} vs. ${nomeMes(prev).toLowerCase()} (${d <= 0 ? "-" : "+"}${f(Math.abs(d))})`); };
      const la = nomeMes(prev), lb = `${nomeMes(cur)} (até ${fmtDM(HOJE)})`;
      host.append(el("div", { class: "kpis", style: "grid-template-columns:repeat(2,minmax(0,1fr));margin-top:12px" },
        el("div", { class: "card section" }, el("h3", {}, `Em aberto: ${la.toLowerCase()} x ${nomeMes(cur).toLowerCase()}`), barras(prevV, abertoV, la, lb, R$), el("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap" }, el("span", { class: "note" }, "Parcelas vencidas e não pagas de cada mês. O mês atual ainda está em curso."), delta(prevV, abertoV, R$, true))),
        el("div", { class: "card section" }, el("h3", {}, `Clientes inadimplentes: ${la.toLowerCase()} x ${nomeMes(cur).toLowerCase()}`), barras(uniq(prevAberto), uniq(abertoMes), la, lb, (v) => String(Math.round(v))), el("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap" }, el("span", { class: "note" }, "Clientes únicos com ao menos uma parcela do mês vencida e não paga."), delta(uniq(prevAberto), uniq(abertoMes), (v) => Math.round(v) + " cliente(s)", true)))));
      host.append(el("div", { class: "card section", style: "margin-top:12px" }, el("h3", {}, "Nota metodológica"), el("p", { class: "note" }, `Este painel mostra só ${fmtMes(cur)} (pelo vencimento da parcela) e as parcelas negociadas de meses anteriores que ainda não foram pagas. Em aberto = parcela já vencida e não paga; o % usa como base os recebidos + vencidos do mês até hoje. ${fmtMes(prev)} entra só como referência, calculado ao vivo a partir das cobranças do Asaas. Na virada do mês, o painel passa sozinho para o mês novo.`)));
      return;
    }
    // lista de inadimplentes
    const alvo = rows.filter((r) => !r.c.paga && (isCarry(r) || r.c.venc_ef < HOJE)); const byCli = {};
    for (const r of alvo) { const g = byCli[r.c.chave_cliente] = byCli[r.c.chave_cliente] || { nome: r.c.cliente_nome, parcelas: [], valor: 0, carry: false }; g.parcelas.push(r); g.valor += +r.c.valor || 0; if (isCarry(r)) g.carry = true; }
    const clientes = Object.values(byCli).map((g) => { g.parcelas.sort((a, b) => a.info.F - b.info.F); g.ref = g.parcelas[0]; g.atraso = g.ref.info.F < 0 ? -g.ref.info.F : null; g.status = g.ref.cad.status; g.last = g.parcelas.map((r) => r.cad.last).filter(Boolean).sort((a, b) => b.data.localeCompare(a.data))[0] || null; return g; });
    const nr = clientes.filter((g) => g.status === "MONITORANDO"), carry = clientes.filter((g) => g.carry);
    host.append(el("div", { class: "kpis fin-kpis" }, kpi("Clientes inadimplentes", String(clientes.length), `${alvo.length} parcela(s) em aberto`), kpi("Valor em aberto", R$(clientes.reduce((a, g) => a + g.valor, 0)), "parcelas vencidas + negociações sem solução"), kpi("Não respondem", String(nr.length), R$(nr.reduce((a, g) => a + g.valor, 0)) + " em aberto"), kpi("Negociações de meses anteriores", String(carry.length), carry.length ? R$(carry.reduce((a, g) => a + g.parcelas.filter(isCarry).reduce((x, r) => x + (+r.c.valor || 0), 0), 0)) + " sem pagamento" : "nenhuma pendente")));
    const counts = Object.fromEntries(Object.keys(CAD).map((k) => [k, clientes.filter((g) => g.status === k).length])); const max = Math.max(1, ...Object.values(counts));
    host.append(el("div", { class: "card section", style: "margin:12px 0" }, el("h3", {}, `Clientes por situação na cadência · ${clientes.length}`), ...Object.entries(CAD).map(([k, [t, cls]]) => el("div", { style: "display:grid;grid-template-columns:180px 1fr 40px;gap:10px;align-items:center;margin:6px 0" }, pill(t, cls), el("div", { style: "height:14px;border:1px solid var(--line);border-radius:5px;overflow:hidden" }, el("div", { style: `height:100%;width:${Math.round(counts[k] / max * 100)}%;background:var(--gold,#b8964a)` })), el("b", { class: "num" }, String(counts[k]))))));
    host.append(el("div", { class: "filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px" }, buscaBox(), ...[["todas", "Todas"], ["FILA_HOJE", "Na fila"], ["MONITORANDO", "Não responde"], ["NEGOCIOU", "Negociou"], ["CONTATADA_HOJE", "Contatado hoje"], ["CARRY", "Meses anteriores"]].map(([k, t]) => el("button", { class: "btn sm" + (C.listaF === k ? " primary" : ""), onclick: () => { C.listaF = k; renderCentral(); } }, t))));
    const lista = clientes.filter((g) => (C.listaF === "todas" || (C.listaF === "CARRY" ? g.carry : g.status === C.listaF)) && busca(g.nome)).sort((a, b) => b.valor - a.valor);
    host.append(el("div", { class: "card", style: "padding:0;overflow:auto" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Cliente", "Situação", "Parcelas", "Valor em aberto", "Dias de atraso", "Etapa", "Último contato"].map((h) => el("th", {}, h)))),
      el("tbody", {}, lista.length ? lista.map((g) => el("tr", {}, el("td", {}, el("b", {}, g.nome), g.carry ? pill("negociação de mês anterior", "c") : null), el("td", {}, pill(...(CAD[g.status] || [g.status, "c"]))), el("td", { class: "num" }, String(g.parcelas.length)), el("td", { class: "num" }, R$(g.valor)), el("td", { class: "num" }, g.atraso != null ? String(g.atraso) : "—"), el("td", { class: "note" }, g.ref.info.etapa), el("td", {}, g.last ? [pill(...DESF[g.last.desfecho]), el("span", { class: "note" }, ` ${fmtD(g.last.data)}${g.last.observacao ? " · " + g.last.observacao : ""}`)] : el("span", { class: "note" }, "Nunca contatado")))) : el("tr", {}, el("td", { colspan: "7", class: "note" }, "Nenhum cliente inadimplente neste recorte."))))),
      el("p", { class: "note", style: "margin-top:8px" }, "Lista ao vivo: entra quem tem parcela vencida e não paga, ou negociação de mês anterior ainda sem pagamento. Sai sozinha quando o Asaas confirma o pagamento."));
  }

  // ---------- integração com a aba Financeiro ----------
  const S0 = S;
  function barraSub() {
    const SUBS = [["asaas", "Cobranças (Asaas)"], ["central", "Central de Cobranças"], ["clientes", "Clientes (Asaas)"], ["conta", "Conta Asaas · Parâmetros"]];
    // V3.1 (19/11): a Central de Cobranças foi retirada da navegação por decisão das sócias — o Controle Financeiro a substitui. A integração com o Asaas continua (cobranças, clientes, conta).
    if (document.documentElement.classList.contains("np-casca-v3") && window.NPUI) { const g = NPUI.seg(SUBS.filter(([k]) => k !== "central"), S0.finSub || "asaas", (k) => { S0.finSub = k; try { localStorage.setItem("pp-fin-sub", k); } catch (_) {} render(); }, "Área do Financeiro"); const w = el("div", { class: "np-fin-sub" }, g); return w; }
    return el("div", { class: "tabs", style: "margin-bottom:10px" }, SUBS.map(([k, t]) => el("button", { class: "tab", "aria-selected": String((S0.finSub || "asaas") === k), onclick: () => { S0.finSub = k; try { localStorage.setItem("pp-fin-sub", k); } catch (_) {} render(); } }, t)));
  }
  try { S0.finSub = localStorage.getItem("pp-fin-sub") || "asaas"; } catch (_) { S0.finSub = "asaas"; }
  const semCentral = () => document.documentElement.classList.contains("np-casca-v3") && !!window.NPUI;
  if (semCentral() && S0.finSub === "central") S0.finSub = "asaas";
  { const _r = render; render = function () { if (semCentral() && S0.finSub === "central") { S0.finSub = "asaas"; try { localStorage.setItem("pp-fin-sub", "asaas"); } catch (_) {} } _r(); const vf = $("#view-financeiro"); if (!vf || S0.tab !== "financeiro" || !podeFin()) return; if (S0.finSub === "central") { renderCentral(); } else if (S0.finSub === "clientes") { renderClientesAsaas(vf); } else if (S0.finSub === "conta") { renderConta(vf); } if (!(S0.finSub === "central" && v3())) vf.prepend(barraSub()); }; }
  // ---------- V10 · Clientes (Asaas) e Conta/Parâmetros em V3.1 — mesmos dados e mesmas ações da V2 ----------
  const v3 = () => document.documentElement.classList.contains("np-casca-v3") && !!window.NPUI;
  const W3 = { aberta: null, painel: null, f: "" };
  // ---------- V10 · Central de Cobranças em V3.1 — moldura e "Ações de hoje". Mesmos dados e as mesmas funções do banco da V2.
  //            As outras sete vistas continuam na apresentação anterior, dentro da moldura nova. Nada aqui liga régua nem envia mensagem. ----------
  const Z3 = { aberta: null, painel: null, form: false, confirma: null };
  const ABAS_C = [["hoje", "Ações de hoje"], ["disparos", "Disparos da régua"], ["regua", "Régua"], ["negociados", "Negociados"], ["historico", "Histórico por cliente"], ["cadencia", "Registros de contato"], ["resumo", "Resumo do mês"]]; // "Resumo" e "Dashboard" viraram uma visão só (18/11): mesmos cálculos, sem repetição
  const TOM_D = { RECUPERADO: "ok", NAO_RESPONDE: "crit", VERIFICAR_AMANHA: "", NEGOCIOU: "info", SEM_ACORDO: "crit" };
  function centralV3(v) {
    v.classList.add("np-v3"); v.replaceChildren(barraSub()); Z3.painel = null;
    const abas = () => el("div", { class: "np-fin-sub np-cc-abas" }, NPUI.seg(ABAS_C, C.aba, (k) => { C.aba = k; Z3.aberta = null; Z3.form = false; renderCentral(); }, "Vista da Central de Cobranças"));
    if (C.erro && !C.carregando) { v.append(NPUI.faixaErro({ texto: "Não foi possível carregar a Central de Cobranças. Confira a conexão.", onAcao: invalidar })); return; }
    if (!C.ok) { if (!C.carregando) carregar(); v.append(NPUI.toolbar({ resumo: NPUI.resumo([{ n: "…", label: "carregando" }]) }), NPUI.carregando(7)); return; }
    const all = derivar(), rows = all.filter(inScope), cur = mesAtual();
    const ab = rows.filter((r) => !r.c.paga), soma = (l) => l.reduce((a, r) => a + (+r.c.valor || 0), 0);
    const pre = ab.filter((r) => ["D-5", "D-2", "D-0"].includes(r.info.stage)), fila = ab.filter((r) => r.info.situacao === "Vencida" && r.cad.status === "FILA_HOJE").sort((a, b) => a.info.F - b.info.F);
    const mon = ab.filter((r) => r.cad.status === "MONITORANDO"), neg = ab.filter((r) => r.cad.status === "NEGOCIOU"), feitos = pre.filter((r) => r.c.check_hoje).length;
    const carry = rows.filter(isCarry).length, prox = rows.filter((r) => r.c.venc_ef.slice(0, 7) > cur && !isCarry(r)).length;
    let t = null; const q = el("input", { type: "search", class: "np-busca-inline", placeholder: "Buscar cliente…", value: C.busca || "", "aria-label": "Buscar cliente na Central de Cobranças", oninput: (ev) => { C.busca = ev.target.value; clearTimeout(t); t = setTimeout(() => { renderCentral(); const n = $("#view-financeiro .np-busca-inline"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 300); } });
    v.append(NPUI.toolbar({ resumo: NPUI.resumo([{ n: pre.length ? `${feitos}/${pre.length}` : 0, label: "lembretes de hoje enviados", tom: pre.length && feitos < pre.length ? "att" : "zero" }, { n: fila.length, label: fila.length === 1 ? "vencida a contatar hoje" : "vencidas a contatar hoje", tom: fila.length ? "crit" : "zero" }, { n: R$(soma(fila)), label: "nessa fila" }, { n: mon.length, label: "sem resposta" }, { n: neg.length, label: neg.length === 1 ? "negociação" : "negociações" }]),
      direita: [q, NPUI.btn("Atualizar", { onclick: invalidar })] }), abas());
    v.append(el("p", { class: "np-nota np-cc-escopo" }, `${fmtMes(cur)}` + (carry ? ` + ${carry} parcela(s) negociada(s) de meses anteriores sem pagamento` : "") + (prox ? ` + ${prox} parcela(s) do próximo mês já na régua` : "") + `. Base: cobranças do Asaas. Hoje é ${fmtD(HOJE)}.`));
    if (C.aba === "dashboard") C.aba = "resumo"; // atalho antigo
    const V3ABAS = ["hoje", "disparos", "regua", "negociados", "historico", "cadencia", "resumo"]; // vistas já na linguagem V3.1; as demais ainda abrem na apresentação anterior
    if (!V3ABAS.includes(C.aba)) {
      const monthLog = C.log.filter((l) => (l.data || "").slice(0, 7) === cur), scoped = new Set(rows.map((r) => r.c.id)), viewLog = C.log.filter((l) => (l.data || "").slice(0, 7) === cur || scoped.has(l.cobranca_id));
      const host = el("div", { class: "np-legado" }); v.append(host);
      if (C.aba === "disparos") renderDisparos(host, all); else if (C.aba === "regua") renderRegua(host, rows); else if (C.aba === "negociados") renderNegociados(host, all); else if (C.aba === "historico") renderHistorico(host, all); else if (C.aba === "cadencia") renderLog(host, viewLog); else if (C.aba === "resumo") renderResumo(host, rows, monthLog); else renderDashboard(host, rows, all, monthLog);
      return; }
    const fb = (r) => busca(r.c.cliente_nome), obra = el("div", { class: "np-obra" }), corpo = el("div", { class: "np-corpo" });
    // parcela e descrição costumam dizer a mesma coisa ("2 de 3" e "Parcela 2 de 3."): mostra uma só, a mais completa, sem ponto final
    const ctx = (r) => { const p = String(r.c.parcela_txt || "").trim(), d = String(r.c.descricao || "").trim().replace(/\.$/, ""); if (!d) return p; if (!p || d.toLowerCase().includes(p.toLowerCase())) return d; return p + " · " + d; };
    const tarefasM = (r) => (r.c.tarefas || []).length ? NPUI.marca((r.c.tarefas || []).length === 1 ? "1 tarefa" : (r.c.tarefas || []).length + " tarefas", (r.c.tarefas || []).some((x) => x.prazo && x.prazo < HOJE) ? "crit" : "") : null;
    const linhaPre = (r) => NPUI.linha({ id: String(r.c.id), atual: Z3.aberta === r.c.id, riscado: !!r.c.check_hoje, prazo: NPUI.prazoTxt(r.c.venc_ef), titulo: r.c.cliente_nome, contexto: ctx(r),
      check: { checked: !!r.c.check_hoje, title: "Lembrete enviado", onChange: async (cb) => { const { error } = cb.checked ? await SB.from("cobranca_checks").insert({ data: HOJE, cobranca_id: r.c.id }) : await SB.from("cobranca_checks").delete().eq("data", HOJE).eq("cobranca_id", r.c.id); if (error) { toast(error.message); cb.checked = !cb.checked; return; } r.c.check_hoje = cb.checked; renderCentral(); } },
      direita: [tarefasM(r), el("span", { class: "np-valor" }, R$(r.c.valor))], titleAbrir: "Abrir a cobrança", onOpen: (li) => abrir(r, li.querySelector(".np-it-abrir")) });
    const linhaV = (r, tom) => { const last = r.cad.last; return NPUI.linha({ id: String(r.c.id), regua: tom, atual: Z3.aberta === r.c.id, prazo: { ...NPUI.prazoTxt(r.c.venc_ef), tom: r.info.F < 0 ? "late" : "" }, titulo: r.c.cliente_nome, contexto: [ctx(r), last ? "último contato " + fmtD(last.data) : "nunca contatado"].filter(Boolean).join(" · "),
      direita: [last ? NPUI.marca(DESF[last.desfecho][0].toLowerCase(), TOM_D[last.desfecho]) : null, r.c.regua_parada ? NPUI.marca("fora da régua", "att") : r.c.regua_etapa_manual ? NPUI.marca("fixada " + r.c.regua_etapa_manual, "att") : null, tarefasM(r), el("span", { class: "np-valor" }, R$(r.c.valor))], titleAbrir: "Abrir a cobrança", onOpen: (li) => abrir(r, li.querySelector(".np-it-abrir")) }); };
    function formV3(r) {
      let desf = null; const meio = sel(MEIOS, "whatsapp"), acao = inp("text", "", { placeholder: "Ex.: lembrete amigável, proposta de parcelamento", list: "cc-acoes" }), retorno = el("textarea", { rows: "2", placeholder: "O que o cliente respondeu (ou \"sem retorno\")" }), data = inp("date", ""), valorNeg = inp("text", "", { placeholder: "0,00", inputmode: "decimal" }), obs = el("textarea", { rows: "2", placeholder: "Só para a equipe" });
      if (!$("#cc-acoes")) document.body.append(el("datalist", { id: "cc-acoes" }, ACOES_SUGERIDAS.map((a) => el("option", { value: a }))));
      const f = (id, rot, c, aj) => { c.id = id; return el("div", { class: "np-cc-f" }, el("label", { for: id }, rot), c, aj ? el("span", { class: "aj" }, aj) : null); };
      const negBox = el("div", { class: "np-cc-neg", hidden: "" }, f("cc3-data", "Nova data acordada", data), f("cc3-valor", "Valor acordado (R$)", valorNeg, "Em branco = o valor da cobrança."));
      const erro = el("p", { class: "np-cc-erro", role: "alert", hidden: "" });
      const salvar = NPUI.btn("Salvar registro", { variante: "pri", cls: "np-pri-local" });
      const ops = el("div", { class: "np-cc-desf", role: "group", "aria-label": "Desfecho do contato" }, Object.entries(DESF).map(([k, [tx]]) => el("button", { type: "button", class: "np-chipf", "aria-pressed": "false", onclick: (e) => { desf = k; ops.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); negBox.hidden = k !== "NEGOCIOU"; erro.hidden = true; } }, tx)));
      const numBRv = (tx) => { const x = String(tx || "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."); const n = parseFloat(x); return Number.isFinite(n) ? n : null; };
      const falha = (m) => { erro.textContent = m; erro.hidden = false; };
      salvar.onclick = async () => { if (!acao.value.trim()) return falha("Informe a medida tomada."); if (!desf) return falha("Escolha o desfecho do contato."); if (desf === "NEGOCIOU" && valorNeg.value.trim() && !(numBRv(valorNeg.value) > 0)) return falha("Valor acordado inválido."); if (desf === "NEGOCIOU" && data.value && data.value < HOJE) return falha("A nova data não pode ser anterior a hoje.");
        salvar.disabled = true; Z3.form = false;
        if (!(await rpc("cobranca_registrar_contato", { p_cobranca: r.c.id, p_desfecho: desf, p_observacao: obs.value.trim() || null, p_nova_data: desf === "NEGOCIOU" && data.value ? data.value : null, p_meio: meio.value, p_acao: acao.value.trim(), p_retorno: retorno.value.trim() || null, p_valor_negociado: desf === "NEGOCIOU" ? numBRv(valorNeg.value) : null }, "Contato registrado."))) { salvar.disabled = false; Z3.form = true; } };
      return NPUI.secao("Registrar contato", el("div", { class: "np-cc-form" }, f("cc3-meio", "Meio", meio), f("cc3-acao", "Medida tomada", acao), f("cc3-ret", "Retorno do cliente", retorno), el("div", { class: "np-cc-f" }, el("span", { class: "rot" }, "Desfecho"), ops), negBox, f("cc3-obs", "Observação interna", obs), erro,
        el("div", { class: "np-cc-ac" }, salvar, NPUI.btn("Cancelar", { variante: "ghost", onclick: () => { Z3.form = false; abrir(r); } }))));
    }
    function abrir(r, origem) {
      if (Z3.aberta !== r.c.id) { Z3.form = false; Z3.confirma = null; } Z3.aberta = r.c.id; if (!Z3.painel) return; const last = r.cad.last, c = r.c;
      const props = NPUI.props([["Valor", R$(c.valor), "serif"], ["Vencimento", fmtD(c.venc_ef) + (r.info.F < 0 ? ` · ${-r.info.F} dia(s) de atraso` : r.info.F === 0 ? " · vence hoje" : ` · em ${r.info.F} dia(s)`)], ["Parcela", ctx(r) || null], ["Etapa da régua", r.info.etapa], ["Ação prevista", r.info.acao],
        ["Último contato", last ? [fmtD(last.data) + " · ", NPUI.marca(DESF[last.desfecho][0].toLowerCase(), TOM_D[last.desfecho]), last.observacao ? " · " + last.observacao : ""] : "nunca contatado"], ["Nova data negociada", c.vencimento_negociado ? fmtD(c.vencimento_negociado) : null], ["Valor negociado", c.valor_negociado ? R$(c.valor_negociado) : null],
        ["Tarefas", (c.tarefas || []).length ? el("span", { class: "np-cc-tar" }, ...(c.tarefas || []).map((x) => el("button", { type: "button", class: "lnk", title: x.titulo, onclick: () => window.PP_TAREFAS?.abrir?.(x.id) }, `${x.responsavel || "sem responsável"} · ${fmtDM(x.prazo)}`))) : null]].filter((x) => x[1] != null));
      const reg = () => { const b = menuRegua(r); b.className = "np-btn ghost"; b.textContent = c.regua_parada ? "Fora da régua: alterar" : c.regua_etapa_manual ? `Fixada em ${c.regua_etapa_manual}: alterar` : "Mover na régua"; return b; };
      const pe = []; const venc = r.info.situacao === "Vencida";
      if (r.cad.status === "NEGOCIOU") pe.push(Z3.confirma === c.id ? NPUI.btn("Confirmar: está paga", { variante: "pri", cls: "np-pri-local", onclick: () => { Z3.confirma = null; rpc("cobranca_registrar_contato", { p_cobranca: c.id, p_desfecho: "RECUPERADO", p_observacao: "Pago após negociação de nova data" }, "Cobrança marcada como recuperada."); } }) : NPUI.btn("Marcar como paga (recuperada)", { onclick: () => { Z3.confirma = c.id; abrir(r); } }));
      if (r.cad.status === "NEGOCIOU" || r.cad.status === "MONITORANDO") pe.push(NPUI.btn("Reabrir para a fila de hoje", { variante: "ghost", onclick: () => rpc("cobranca_registrar_contato", { p_cobranca: c.id, p_desfecho: "VERIFICAR_AMANHA", p_observacao: "Reaberto manualmente", p_data: addDias(HOJE, -1) }, "Cliente reaberto para a fila de hoje.") }));
      if (venc && !Z3.form && r.cad.status !== "NEGOCIOU") pe.unshift(NPUI.btn("Registrar contato", { variante: "pri", cls: "np-pri-local", onclick: () => { Z3.form = true; abrir(r); } }));
      pe.push(NPUI.btn("Criar tarefa", { variante: "ghost", onclick: () => formTarefa(r) }), reg(), NPUI.btn("Histórico do cliente", { variante: "ghost", onclick: () => { C.aba = "historico"; C.histCli = c.chave_cliente; renderCentral(); } }));
      // baixa manual (existia na Régua antiga): por último e discreta, em dois passos — a baixa oficial vem do Asaas
      if (!c.paga && r.cad.status !== "NEGOCIOU" && C.aba === "regua") pe.push(Z3.confirma === c.id ? NPUI.btn("Confirmar: está paga", { variante: "pri", cls: "np-pri-local", onclick: () => { Z3.confirma = null; rpc("cobranca_marcar_paga", { p_cobranca: c.id }, "Cobrança marcada como paga."); } }) : NPUI.btn("Registrar baixa manual", { variante: "ghost", onclick: () => { Z3.confirma = c.id; abrir(r); } }));
      Z3.painel.abrir({ trilha: [el("span", {}, "Cobrança"), el("span", { class: "sep" }), el("span", {}, r.info.stage && r.info.stage !== "—" ? r.info.stage : r.info.situacao)], titulo: c.cliente_nome, id: String(c.id), origem, corpo: [props, Z3.form ? formV3(r) : null].filter(Boolean), pe });
    }
    const grupos = [];
    if (C.aba === "negociados") {
      // Negociados: três situações que mudam sozinhas (pagou no Asaas = cumprida; passou da data = não cumpriu). Agrupar pela situação dispensa filtro.
      const neg0 = all.filter((r) => r.c.vencimento_negociado || r.c.valor_negociado || r.c.negociada).filter(fb).map((r) => ({ r, sit: r.c.paga ? "cumprida" : r.c.venc_ef < HOJE ? "descumprida" : "a_vencer", n: C.hist.find((h) => h.cobranca_id === r.c.id && h.desfecho === "NEGOCIOU") })).sort((a, b) => (a.r.c.venc_ef || "").localeCompare(b.r.c.venc_ef || ""));
      const vAc = (x) => +x.r.c.valor_negociado || +x.r.c.valor || 0, tot = (l) => R$(l.reduce((a, x) => a + vAc(x), 0));
      const linhaN = (x) => { const { r, sit, n } = x; return NPUI.linha({ id: String(r.c.id), regua: sit === "descumprida" ? "late" : null, atual: Z3.aberta === r.c.id, riscado: sit === "cumprida", prazo: { ...NPUI.prazoTxt(r.c.venc_ef), tom: sit === "descumprida" ? "late" : "" }, titulo: r.c.cliente_nome,
        contexto: [ctx(r), r.c.vencimento_negociado && r.c.vencimento ? "vencia em " + fmtD(r.c.vencimento) : null, n ? "negociado em " + fmtD(n.data) + (n.por ? " por " + n.por : "") : null, n?.retorno || n?.observacao || null].filter(Boolean).join(" · "),
        direita: [sit === "descumprida" ? NPUI.marca("não cumpriu", "crit") : sit === "cumprida" ? NPUI.marca("pagou", "ok") : null, r.c.valor_negociado && +r.c.valor_negociado !== +r.c.valor ? NPUI.marca("de " + R$(r.c.valor), "") : null, el("span", { class: "np-valor" }, R$(vAc(x)))], titleAbrir: "Abrir a cobrança", onOpen: (li) => abrir(r, li.querySelector(".np-it-abrir")) }); };
      const des = neg0.filter((x) => x.sit === "descumprida"), agu = neg0.filter((x) => x.sit === "a_vencer"), cum = neg0.filter((x) => x.sit === "cumprida");
      if (des.length) grupos.push(NPUI.grupo({ id: "cn-des", titulo: "Não cumpriu — voltou à fila de cobrança · " + tot(des), n: des.length, tom: "crit", itens: des.map(linhaN) }));
      if (agu.length) grupos.push(NPUI.grupo({ id: "cn-agu", titulo: "Aguardando a data combinada · " + tot(agu), n: agu.length, itens: agu.map(linhaN) }));
      if (cum.length) grupos.push(NPUI.grupo({ id: "cn-cum", titulo: "Pagou · " + tot(cum), n: cum.length, aberto: false, itens: cum.map(linhaN) }));
      if (!grupos.length) corpo.append(NPUI.vazio(C.busca ? { titulo: "Nenhuma negociação com esse nome", texto: "Confira a busca.", acao: "Limpar a busca", onAcao: () => { C.busca = ""; renderCentral(); } } : { titulo: "Nenhuma negociação registrada", texto: "Uma cobrança entra aqui quando o contato é registrado com o desfecho \"Negociou\"." }));
      else corpo.append(...grupos, NPUI.rodape(`${neg0.length} negociação(ões) · ${des.length} não cumprida(s) · ${agu.length} aguardando · ${cum.length} paga(s)`, [["late", "passou da data combinada sem pagar"]]), el("p", { class: "np-nota np-cc-regra" }, "A situação muda sozinha: paga no Asaas vira \"pagou\"; passou da data combinada sem pagar vira \"não cumpriu\" e a cobrança volta à fila de hoje."));
      obra.append(corpo); v.append(obra); Z3.painel = NPUI.painel({ obra, label: "Detalhe da cobrança", onClose: () => { Z3.aberta = null; Z3.form = false; Z3.confirma = null; } });
      if (Z3.aberta) { const r = all.find((x) => x.c.id === Z3.aberta); if (r) abrir(r); else { Z3.aberta = null; Z3.form = false; } }
      return; }
    if (C.aba === "disparos") {
      // Disparos da régua: as etapas, a prévia de hoje e o histórico. NADA é enviado desta lista: gerar a prévia só monta a relação de quem receberia;
      // o envio exige a aprovação no descritivo do dia (mesmas funções do banco: regua_preparar, regua_aprovar, regua_cancelar).
      const TOM_S = { aguardando_aprovacao: "att", em_andamento: "info", concluida: "ok", falhou: "crit", cancelada: "", sem_clientes: "", solicitado: "" };
      const dow = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][parseISO(HOJE).getDay()], ativas = C.etapas.filter((e) => e.ativa), admin = PP.perfil?.papel === "admin";
      const abrirEt = (et, origem) => {
        Z3.aberta = "et:" + et.codigo; if (!Z3.painel) return; const hoje = C.disparos.find((d) => d.data === HOJE && d.etapa === et.codigo), prev = previa(et, all), fora = prev.filter((r) => regraPrevista(et, r, all)).length;
        const podeGerar = !!et.mensagem && (!hoje || !["em_andamento", "concluida", "aguardando_aprovacao"].includes(hoje.status));
        const props = NPUI.props([["Quando", et.descricao || null], ["Hoje", hoje ? [NPUI.marca((DISP_ST[hoje.status] || [hoje.status])[0].toLowerCase(), TOM_S[hoje.status] || ""), ` · ${(hoje.enviados || []).length} enviada(s) · ${(hoje.nao_enviados || []).length} fora ou com falha` + (hoje.status === "aguardando_aprovacao" ? ` · ${(hoje.aptos || []).length} apto(s)` : "")] : "ainda não gerada hoje"],
          ["Prévia de hoje", prev.length ? `${prev.length} cobrança(s)` + (fora ? ` · ${fora} devem ficar de fora pelas regras` : "") + " — " + prev.slice(0, 5).map((r) => r.c.cliente_nome).join(", ") + (prev.length > 5 ? ` e mais ${prev.length - 5}` : "") : "nenhuma cobrança nesta etapa hoje"],
          ["Prévia automática", et.automatica ? "ligada: dias úteis, 8h55 (não envia sem aprovação)" : "desligada: só pelo botão"]].filter((x) => x[1] != null));
        let corpoMsg;
        if (C.edit === et.codigo) { const ta = el("textarea", { rows: "9", id: "cc3-msg" }, et.mensagem || ""); const erro = el("p", { class: "np-cc-erro", role: "alert", hidden: "" });
          corpoMsg = NPUI.secao("Mensagem da etapa", el("div", { class: "np-cc-form" }, el("div", { class: "np-cc-f" }, el("label", { for: "cc3-msg" }, "Texto enviado ao cliente"), ta, el("span", { class: "aj" }, "Campos: {parcela} {link} {vencimento} {valor} {quando}. *texto* fica em negrito no WhatsApp.")), erro,
            el("div", { class: "np-cc-ac" }, NPUI.btn("Salvar mensagem", { variante: "pri", cls: "np-pri-local", onclick: async () => { const { error } = await SB.from("regua_etapas").update({ mensagem: ta.value.replace(/\r\n/g, "\n").trim() || null, atualizado_em: new Date().toISOString(), atualizado_por: PP.perfil?.id }).eq("codigo", et.codigo); if (error) { erro.textContent = error.message; erro.hidden = false; return; } toast("Mensagem salva"); C.edit = null; invalidar(); } }), NPUI.btn("Cancelar", { variante: "ghost", onclick: () => { C.edit = null; abrirEt(et); } }))));
        } else corpoMsg = NPUI.secao("Mensagem da etapa", et.mensagem ? el("p", { class: "np-cc-msg" }, et.mensagem) : el("p", { class: "np-cc-aviso" }, "Mensagem ainda não cadastrada. A prévia fica liberada depois que ela for salva."));
        const pe = [];
        if (hoje?.status === "aguardando_aprovacao") pe.push(NPUI.btn(`Revisar e aprovar (${(hoje.aptos || []).length})`, { variante: "pri", cls: "np-pri-local", onclick: () => abrirDetalhe(et.codigo, HOJE) }));
        else { const b = NPUI.btn("Gerar a prévia de hoje", { variante: "pri", cls: "np-pri-local", onclick: async () => { if (!confirm(`Gerar a prévia da etapa ${et.codigo} para hoje? Nada é enviado antes da sua aprovação.`)) return; const { data, error } = await SB.rpc("regua_preparar", { p_etapa: et.codigo, p_data: HOJE }); if (error) { toast(error.message); return; } toast(data.status === "sem_clientes" ? "Nenhuma cobrança se encaixa hoje." : `${(data.aptos || []).length} cliente(s) aguardando sua aprovação.`); await carregar(); if (data.status !== "sem_clientes") abrirDetalhe(et.codigo, HOJE); } }); if (!podeGerar) { b.disabled = true; b.title = !et.mensagem ? "Cadastre a mensagem primeiro" : "A etapa já foi gerada hoje"; } pe.push(b); }
        if (C.edit !== et.codigo) pe.push(NPUI.btn(et.mensagem ? "Editar mensagem" : "Cadastrar mensagem", { variante: "ghost", onclick: () => { C.edit = et.codigo; abrirEt(et); } }));
        pe.push(NPUI.btn("Ver o descritivo do dia", { variante: "ghost", onclick: () => abrirDetalhe(et.codigo, HOJE) }));
        if (admin) pe.push(NPUI.btn(et.automatica ? "Desligar a prévia automática" : "Ligar a prévia automática (8h55)", { variante: "ghost", onclick: async () => { const novo = !et.automatica; if (!confirm(novo ? `Ligar a prévia automática da etapa ${et.codigo} nos dias úteis, às 8h55? A prévia continua exigindo aprovação para enviar.` : `Desligar a prévia automática da etapa ${et.codigo}?`)) return; const { error } = await SB.from("regua_etapas").update({ automatica: novo }).eq("codigo", et.codigo); if (error) { toast(error.message); return; } toast(novo ? "Prévia automática nos dias úteis (8h55)" : "Só manual"); invalidar(); } }));
        if (et.personalizada) pe.push(NPUI.btn("Remover a cadência", { variante: "ghost", onclick: async () => { if (!confirm(`Remover a cadência ${et.codigo}? O histórico de disparos continua guardado.`)) return; const { error } = await SB.from("regua_etapas").delete().eq("codigo", et.codigo); if (error) { toast(error.message); return; } toast("Cadência removida"); Z3.aberta = null; invalidar(); } }));
        Z3.painel.abrir({ trilha: [el("span", {}, "Etapa da régua"), el("span", { class: "sep" }), el("span", {}, et.codigo)], titulo: et.titulo, id: "et:" + et.codigo, origem, corpo: [props, corpoMsg], pe });
      };
      const linhaEt = (et) => { const hoje = C.disparos.find((d) => d.data === HOJE && d.etapa === et.codigo), prev = previa(et, all), fora = prev.filter((r) => regraPrevista(et, r, all)).length;
        return NPUI.linha({ id: "et:" + et.codigo, regua: hoje?.status === "aguardando_aprovacao" ? "att" : null, atual: Z3.aberta === "et:" + et.codigo, prazo: { curta: et.codigo, rel: "", exata: et.descricao || et.codigo }, titulo: et.titulo,
          contexto: [prev.length ? (prev.length - fora ? `hoje: ${prev.length - fora} cliente(s) receberia(m)` : "hoje: ninguém receberia") + (fora ? ` · ${fora} fora pelas regras` : "") : "nenhuma cobrança nesta etapa hoje", et.mensagem ? null : "sem mensagem cadastrada: não gera prévia"].filter(Boolean).join(" · "),
          direita: [et.personalizada ? NPUI.marca("personalizada", "") : null, et.automatica ? NPUI.marca("prévia automática 8h55", "info") : null, hoje ? NPUI.marca((DISP_ST[hoje.status] || [hoje.status])[0].toLowerCase(), TOM_S[hoje.status] || "") : null], titleAbrir: "Abrir a etapa", onOpen: (li) => abrirEt(et, li.querySelector(".np-it-abrir")) }); };
      // O que exige intervenção vem primeiro e em grupo próprio; a explicação longa fica recolhida.
      const stHoje = (et) => C.disparos.find((d) => d.data === HOJE && d.etapa === et.codigo)?.status, pend = ativas.filter((et) => ["aguardando_aprovacao", "falhou"].includes(stHoje(et))), semMsg = ativas.filter((et) => !et.mensagem), autoOn = ativas.filter((et) => et.automatica);
      corpo.append(el("div", { class: "np-cc-sit" }, NPUI.resumo([{ n: pend.length, label: pend.length === 1 ? "prévia aguardando a sua decisão" : "prévias aguardando a sua decisão", tom: pend.length ? "att" : "zero" }, semMsg.length ? { n: semMsg.length, label: semMsg.length === 1 ? "etapa sem mensagem cadastrada" : "etapas sem mensagem cadastrada" } : null, { n: autoOn.length, label: autoOn.length ? "com prévia automática ligada (" + autoOn.map((e) => e.codigo).join(", ") + ")" : "com prévia automática ligada", tom: autoOn.length ? "" : "zero" }]),
        NPUI.btn(C.nova ? "Fechar a nova cadência" : "Nova cadência", { onclick: () => { C.nova = !C.nova; renderCentral(); } })));
      corpo.append(el("p", { class: "np-nota np-cc-regra" }, "Nenhuma mensagem sai desta tela sem aprovação: gerar a prévia só monta a lista de quem receberia."), el("details", { class: "np-rm-def" }, el("summary", {}, "Como a régua funciona"), el("p", { class: "np-nota" }, `Hoje é ${fmtD(HOJE)}, ${dow}. Cada etapa gera uma prévia de quem recebe e de quem fica de fora pelas regras. O envio só acontece depois da aprovação, pelo ChatGuru, em horário comercial. Às sextas, D-5, D-2 e D-0 incluem os vencimentos do fim de semana; às segundas, D+1 inclui o que venceu de sexta a domingo. A prévia automática das 8h55 apenas prepara a lista; a aprovação continua manual.`)));
      if (C.nova) corpo.append(el("div", { class: "np-cc-nova" }, formNovaCadencia()));
      if (!ativas.length) corpo.append(NPUI.vazio({ titulo: "Nenhuma etapa ativa na régua", texto: "Crie uma cadência para definir quando e o que enviar." }));
      else { const resto = ativas.filter((et) => !pend.includes(et));
        if (pend.length) corpo.append(NPUI.grupo({ id: "cd-pend", titulo: "Aguardando a sua decisão", n: pend.length, tom: "att", itens: pend.map(linhaEt) }));
        if (resto.length) corpo.append(NPUI.grupo({ id: "cd-et", titulo: pend.length ? "Demais etapas" : "Etapas da régua", n: resto.length, itens: resto.map(linhaEt) })); }
      const linhaD = (d) => { const et = C.etapas.find((e) => e.codigo === d.etapa); return NPUI.linha({ id: "dp:" + d.id, prazo: NPUI.prazoTxt(d.data), titulo: d.etapa + (et ? " · " + et.titulo : ""),
        contexto: [d.origem === "agendada" ? "prévia automática" : d.origem === "migracao" ? "Central antiga" : "gerada pelo botão", d.motivo].filter(Boolean).join(" · "),
        direita: [NPUI.marca((DISP_ST[d.status] || [d.status])[0].toLowerCase(), TOM_S[d.status] || ""), el("span", { class: "np-valor" }, `${(d.enviados || []).length} enviada(s) · ${(d.nao_enviados || []).length} fora`)], titleAbrir: "Ver o descritivo do dia", onOpen: () => abrirDetalhe(d.etapa, d.data) }); };
      if (C.disparos.length) corpo.append(NPUI.grupo({ id: "cd-hist", titulo: "Histórico de disparos", n: C.disparos.length, aberto: true, itens: C.disparos.slice(0, 60).map(linhaD) }), NPUI.rodape(C.disparos.length > 60 ? `60 de ${C.disparos.length} disparos (os mais recentes)` : `${C.disparos.length} disparo(s)`, [["att", "aguardando aprovação"]]));
      else corpo.append(el("p", { class: "np-nota np-cc-regra" }, "Nenhum disparo registrado ainda."));
      corpo.append(NPUI.secao("Exportar mensagens por cliente", exportMensagens(true)));
      obra.append(corpo); v.append(obra); Z3.painel = NPUI.painel({ obra, label: "Etapa da régua", onClose: () => { Z3.aberta = null; C.edit = null; } });
      if (typeof Z3.aberta === "string" && Z3.aberta.startsWith("et:")) { const et = ativas.find((e) => "et:" + e.codigo === Z3.aberta); if (et) abrirEt(et); else Z3.aberta = null; }
      return; }
    if (C.aba === "resumo") {
      // Resumo do mês: os mesmos cálculos do Resumo e do Dashboard antigos, numa leitura só — indicadores, comparação, recuperação, quem exige atenção, exportação.
      // Cada número diz o período e o conceito; recebido, vencido, a vencer, negociado e recuperado NUNCA entram no mesmo total.
      const prev = mesAnterior(), monthLog = C.log.filter((l) => (l.data || "").slice(0, 7) === cur), rec = monthLog.filter((l) => l.desfecho === "RECUPERADO");
      const doMes = rows.filter((r) => r.c.venc_ef.slice(0, 7) === cur), vencMes = doMes.filter((r) => !r.c.paga && r.c.venc_ef < HOJE), aVencer = doMes.filter((r) => !r.c.paga && r.c.venc_ef >= HOJE), pagasMes = doMes.filter((r) => r.c.paga), carryL = rows.filter(isCarry);
      const abertoV = soma(vencMes), base = abertoV + soma(pagasMes), pct = base > 0 ? abertoV / base * 100 : 0, recV = rec.reduce((a, l) => a + (+l.valor || 0), 0);
      const ind = (n, rot, nota, tom) => el("div", { class: "np-rm-i" }, el("b", { class: tom || "" }, n), el("span", { class: "rot" }, rot), nota ? el("span", { class: "nota" }, nota) : null);
      // Hierarquia (rodada de 18/11, 21h): primeiro o que decide — quanto do mês já venceu sem pagamento —, depois o que já entrou e o que falta vencer.
      // A recuperação tem base diferente (registros de contato, pela data do registro) e por isso fica em seção própria, menor, com a ressalva.
      corpo.append(NPUI.secao(`Cobranças com vencimento em ${fmtMes(cur).toLowerCase()}`, el("div", { class: "np-rm-ind" },
        ind(R$(abertoV), "vencido e não pago", `${vencMes.length} parcela(s) com vencimento até ontem`, vencMes.length ? "crit" : ""),
        ind(R$(soma(pagasMes)), "já pago", `${pagasMes.length} cobrança(s) do mês com baixa confirmada pelo Asaas`, "ok"),
        ind(R$(soma(aVencer)), "a vencer até o fim do mês", `${aVencer.length} parcela(s), de hoje em diante`)),
        el("p", { class: "np-nota np-rm-frase" }, base > 0 ? `Do que já venceu neste mês (${R$(base)}), ${pct.toFixed(1).replace(".", ",")}% está em aberto.` : "Nenhuma cobrança do mês venceu ainda.")));
      corpo.append(NPUI.secao(`Recuperação · contatos registrados em ${fmtMes(cur).toLowerCase()}`, el("div", { class: "np-rm-ind np-rm-sec" },
        ind(R$(recV), "recuperado", `${rec.length} registro(s) de contato com desfecho Recuperado`),
        ind(R$(soma(carryL)), "negociado em meses anteriores, ainda sem pagamento", `${carryL.length} parcela(s); não entra no vencido do mês`, carryL.length ? "att" : "")),
        el("details", { class: "np-rm-def" }, el("summary", {}, "Como cada número é calculado"), NPUI.props([
          ["Vencido e não pago", "Soma das cobranças com vencimento neste mês, anterior a hoje, sem pagamento confirmado."],
          ["Já pago", "Soma das cobranças com vencimento neste mês já quitadas no Asaas. Conta pelo mês do vencimento, não pela data em que o dinheiro entrou."],
          ["A vencer", "Soma das cobranças deste mês com vencimento de hoje em diante, ainda não pagas."],
          ["% em aberto", "Vencido e não pago dividido por (já pago + vencido e não pago)."],
          ["Recuperado", "Soma do valor das cobranças cujo contato foi registrado neste mês com o desfecho Recuperado. Conta pela data do registro, feito pela equipe; pode incluir parcelas vencidas em meses anteriores. Por isso não se soma nem se compara com \"já pago\"."],
          ["Negociado de meses anteriores", "Parcelas de outros meses com nova data combinada e ainda sem pagamento. Ficam fora do vencido deste mês."]]))));
      // comparação com o mês anterior: duas frases dizem o mesmo que os dois gráficos de barras antigos, com a variação
      const prevAb = all.filter((r) => r.c.venc_ef.slice(0, 7) === prev && !r.c.paga), prevV = soma(prevAb), uniq = (arr) => new Set(arr.map((r) => r.c.chave_cliente)).size;
      const varia = (o, n, f) => { const d = n - o; if (d === 0) return NPUI.marca("igual", ""); const p = o > 0 ? Math.abs(d / o * 100).toFixed(1).replace(".", ",") + "%" : null; return NPUI.marca(`${d < 0 ? "↓" : "↑"} ${p ? p + " · " : ""}${d < 0 ? "−" : "+"}${f(Math.abs(d))}`, d < 0 ? "ok" : "crit"); };
      const cmp = (rot, a, b, f) => el("p", { class: "np-rm-cmp" }, el("span", { class: "rot" }, rot), el("span", {}, nomeMes(prev).toLowerCase() + " "), el("b", {}, f(a)), el("span", { class: "seta", "aria-hidden": "true" }, "→"), el("span", {}, nomeMes(cur).toLowerCase() + ", até " + fmtDM(HOJE) + " "), el("b", {}, f(b)), varia(a, b, f));
      corpo.append(NPUI.secao(`Comparação com ${nomeMes(prev).toLowerCase()}`, cmp("Vencido e não pago", prevV, abertoV, R$), cmp("Clientes inadimplentes", uniq(prevAb), uniq(vencMes), (x) => String(Math.round(x))),
        el("p", { class: "np-nota" }, `Parcelas vencidas e não pagas de cada mês, pelo vencimento. ${fmtMes(prev)} é calculado ao vivo a partir das cobranças do Asaas; o mês atual ainda está em curso. Na virada do mês, esta visão passa sozinha para o mês novo.`)));
      // recuperação: desfechos dos contatos do mês e posição das cobranças em aberto na régua
      const cont = Object.fromEntries(Object.keys(DESF).map((d) => [d, monthLog.filter((l) => l.desfecho === d).length])), maxD = Math.max(1, ...Object.values(cont));
      const etapasR = C.etapas.filter((e) => e.ativa).sort((a, b) => b.dias - a.dias), conhe = new Set([...etapasR.map((e) => e.codigo), "—", "fora"]), outrasR = [...new Set(ab.map((r) => r.info.stage).filter((k) => !conhe.has(k)))].sort();
      const posicao = [...etapasR.map((e) => [e.codigo, etapaLabel(e)]), ...outrasR.map((k) => [k, ab.find((r) => r.info.stage === k).info.etapa || k]), ["—", "Sem ação hoje"], ["fora", "Retiradas da régua"]].map(([k, l]) => [l, ab.filter((r) => r.info.stage === k)]).filter((x) => x[1].length);
      corpo.append(el("div", { class: "np-rm-duas" },
        NPUI.secao(`Desfechos dos contatos · ${monthLog.length} registro(s) no mês`, el("ul", { class: "np-rm-tab" }, Object.entries(DESF).map(([d, [t]]) => el("li", {}, el("span", { class: "rot" }, t), el("span", { class: "barra", "aria-hidden": "true" }, el("i", { style: `width:${Math.round(cont[d] / maxD * 100)}%` })), el("b", {}, String(cont[d])))))),
        NPUI.secao("Posição na régua hoje · cobranças em aberto", el("ul", { class: "np-rm-tab np-rm-pos" }, posicao.map(([l, it]) => el("li", {}, el("span", { class: "rot" }, l), el("span", { class: "qt" }, String(it.length)), el("b", {}, R$(soma(it))))), el("li", { class: "tot" }, el("span", { class: "rot" }, "Total em aberto (vencidas + a vencer)"), el("span", { class: "qt" }, String(ab.length)), el("b", {}, R$(soma(ab))))))));
      // quem exige atenção: clientes com parcela vencida e não paga, ou negociação de mês anterior sem pagamento (mesmo critério da lista antiga)
      const alvo = rows.filter((r) => !r.c.paga && (isCarry(r) || r.c.venc_ef < HOJE)), byCli = {};
      for (const r of alvo) { const g = byCli[r.c.chave_cliente] = byCli[r.c.chave_cliente] || { nome: r.c.cliente_nome, parcelas: [], valor: 0, carry: false }; g.parcelas.push(r); g.valor += +r.c.valor || 0; if (isCarry(r)) g.carry = true; }
      const cliA = Object.values(byCli).map((g) => { g.parcelas.sort((a, b) => a.info.F - b.info.F); g.ref = g.parcelas[0]; g.atraso = g.ref.info.F < 0 ? -g.ref.info.F : null; g.status = g.ref.cad.status; g.last = g.parcelas.map((r) => r.cad.last).filter(Boolean).sort((a, b) => b.data.localeCompare(a.data))[0] || null; return g; });
      const TOM_C = { FILA_HOJE: "crit", MONITORANDO: "att", NEGOCIOU: "info", CONTATADA_HOJE: "ok" }, passaC = (g, k) => k === "todas" || (k === "CARRY" ? g.carry : g.status === k);
      const baseC = cliA.filter((g) => busca(g.nome)), listaC = baseC.filter((g) => passaC(g, C.listaF)).sort((a, b) => b.valor - a.valor);
      const chC = (k, label) => NPUI.chip({ label, n: baseC.filter((g) => passaC(g, k)).length, on: C.listaF === k, grupo: "attr", onclick: () => { C.listaF = C.listaF === k && k !== "todas" ? "todas" : k; renderCentral(); } });
      const linhaC = (g) => NPUI.linha({ id: String(g.ref.c.id), regua: g.atraso != null ? "late" : null, atual: Z3.aberta === g.ref.c.id, prazo: { ...NPUI.prazoTxt(g.ref.c.venc_ef), tom: g.atraso != null ? "late" : "" }, titulo: g.nome,
        contexto: [g.parcelas.length === 1 ? "1 parcela" : g.parcelas.length + " parcelas", g.ref.info.etapa, g.last ? "último contato " + fmtD(g.last.data) + (g.last.observacao ? " · " + g.last.observacao : "") : "nunca contatado"].filter(Boolean).join(" · "),
        direita: [NPUI.marca((CAD[g.status] || [g.status])[0].toLowerCase(), TOM_C[g.status] || ""), g.carry ? NPUI.marca("negociação de mês anterior", "att") : null, el("span", { class: "np-valor" }, R$(g.valor))], titleAbrir: "Abrir a cobrança mais antiga deste cliente", onOpen: (li) => abrir(g.ref, li.querySelector(".np-it-abrir")) });
      const nrC = cliA.filter((g) => g.status === "MONITORANDO");
      corpo.append(NPUI.secao("Clientes que exigem atenção", NPUI.resumo([{ n: cliA.length, label: cliA.length === 1 ? "cliente inadimplente" : "clientes inadimplentes", tom: cliA.length ? "crit" : "zero" }, { n: R$(cliA.reduce((a, g) => a + g.valor, 0)), label: `em aberto, em ${alvo.length} parcela(s)` }, { n: nrC.length, label: "não respondem", tom: nrC.length ? "att" : "zero" }, { n: cliA.filter((g) => g.carry).length, label: "com negociação de mês anterior" }]),
        el("div", { class: "np-filtros np-cc-fl", role: "group", "aria-label": "Filtrar clientes por situação" }, chC("todas", "Todos"), chC("FILA_HOJE", "Na fila"), chC("MONITORANDO", "Não responde"), chC("NEGOCIOU", "Negociou"), chC("CONTATADA_HOJE", "Contatado hoje"), chC("CARRY", "Meses anteriores"))));
      if (!listaC.length) corpo.append(NPUI.vazio(C.busca || C.listaF !== "todas" ? { titulo: "Nenhum cliente com esse filtro", texto: "Confira a busca e a situação escolhida.", acao: "Limpar filtros", onAcao: () => { C.busca = ""; C.listaF = "todas"; renderCentral(); } } : { titulo: "Nenhum cliente inadimplente", texto: "Não há parcela vencida sem pagamento nem negociação anterior pendente." }));
      else corpo.append(NPUI.grupo({ id: "rm-cli", titulo: "Do maior valor em aberto para o menor", n: listaC.length, itens: listaC.map(linhaC) }), el("p", { class: "np-nota np-cc-regra" }, "Entra quem tem parcela vencida e não paga, ou negociação de mês anterior ainda sem pagamento. Sai sozinho quando o Asaas confirma o pagamento."));
      // exportação: os mesmos dois arquivos de antes
      const fc = inp("text", "", { placeholder: "Nome do cliente (opcional)" }); fc.id = "cc3-exp"; fc.className = "np-busca-inline";
      const expCob = () => { const f = fc.value.trim().toLowerCase(); baixarCSV(C.rows.filter((c) => !f || (c.cliente_nome || "").toLowerCase().includes(f)).map((c) => { const i = stageInfo(c); return [c.cliente_nome, numBR(c.valor), c.descricao || "", c.venc_ef.slice(0, 7), fmtD(c.venc_ef), i.situacao, i.etapa, c.paga ? "Sim" : "Não"]; }), ["Cliente", "Valor", "Descrição", "Mês", "Vencimento", "Situação", "Estágio", "Paga"], "cobrancas.csv"); };
      const expHist = () => { const f = fc.value.trim().toLowerCase(); baixarCSV(C.log.filter((l) => !f || (l.cliente_nome || "").toLowerCase().includes(f)).map((l) => [fmtD(l.data), l.cliente_nome || "", numBR(l.valor), DESF[l.desfecho][0], l.proxima_acao || "", l.observacao || "", l.registrado_por_nome || ""]), ["Data", "Cliente", "Valor", "Desfecho", "Próxima ação", "Observação", "Registrado por"], "historico_cadencia.csv"); };
      corpo.append(NPUI.secao("Exportar", el("p", { class: "np-nota" }, "Arquivos .csv com a base carregada (cobranças em aberto de qualquer mês e pagas desde o mês anterior) ou com o histórico de contatos."), el("div", { class: "np-rm-exp" }, el("label", { for: "cc3-exp", class: "np-sr" }, "Filtrar a exportação por cliente"), fc, NPUI.btn("Exportar cobranças (.csv)", { onclick: expCob }), NPUI.btn("Exportar histórico de contatos (.csv)", { onclick: expHist }))));
      obra.append(corpo); v.append(obra); Z3.painel = NPUI.painel({ obra, label: "Detalhe da cobrança", onClose: () => { Z3.aberta = null; Z3.form = false; Z3.confirma = null; } });
      if (Z3.aberta) { const r = rows.find((x) => x.c.id === Z3.aberta); if (r) abrir(r); else { Z3.aberta = null; Z3.form = false; } }
      return; }
    if (C.aba === "regua") {
      // Régua: onde está cada cobrança em aberto, etapa por etapa (da mais atrasada para a mais nova). As pagas ficam num grupo fechado.
      const fl = (k, label, n, title) => NPUI.chip({ label, n, on: C.reguaF === k, grupo: "attr", title, onclick: () => { C.reguaF = C.reguaF === k ? "todas" : k; renderCentral(); } });
      const passa = (r) => fb(r) && (C.reguaF === "todas" || C.reguaF === "Paga" || (C.reguaF === "comTarefa" ? (r.c.tarefas_abertas || 0) > 0 : C.reguaF === "manual" ? r.info.manual : r.info.situacao === C.reguaF));
      const abF = ab.filter(passa).sort((a, b) => a.c.venc_ef.localeCompare(b.c.venc_ef)), pagas = rows.filter((r) => r.c.paga && fb(r));
      const nSit = (k) => ab.filter((r) => fb(r) && r.info.situacao === k).length;
      corpo.append(el("div", { class: "np-filtros np-cc-fl", role: "group", "aria-label": "Filtrar a régua" }, fl("Vencida", "Vencidas", nSit("Vencida")), fl("Aguardando", "Aguardando vencimento", nSit("Aguardando")), fl("comTarefa", "Com tarefa", ab.filter((r) => fb(r) && (r.c.tarefas_abertas || 0) > 0).length), fl("manual", "Fixadas ou retiradas", ab.filter((r) => fb(r) && r.info.manual).length, "Cobranças movidas à mão na régua")));
      const linhaR = (r) => NPUI.linha({ id: String(r.c.id), regua: !r.c.paga && r.info.situacao === "Vencida" ? "late" : null, atual: Z3.aberta === r.c.id, riscado: !!r.c.paga, prazo: { ...NPUI.prazoTxt(r.c.venc_ef), tom: !r.c.paga && r.info.F < 0 ? "late" : "" }, titulo: r.c.cliente_nome,
        contexto: [ctx(r), r.c.vencimento_negociado && r.c.vencimento ? "negociado · vencia em " + fmtD(r.c.vencimento) : null].filter(Boolean).join(" · "),
        direita: [r.c.paga ? NPUI.marca("paga", "ok") : null, !r.c.paga && r.c.regua_parada ? NPUI.marca("fora da régua", "att") : !r.c.paga && r.c.regua_etapa_manual ? NPUI.marca("fixada " + r.c.regua_etapa_manual, "att") : null, tarefasM(r), el("span", { class: "np-valor" }, R$(r.c.valor))], titleAbrir: "Abrir a cobrança", onOpen: (li) => abrir(r, li.querySelector(".np-it-abrir")) });
      const etapasA = C.etapas.filter((e) => e.ativa).sort((a, b) => b.dias - a.dias), gruposR = [];
      // toda cobrança em aberto aparece em algum grupo: etapas ativas, depois etapas que só existem nos dados (fixadas à mão ou padrão), "sem ação hoje" e "retiradas"
      const conhecidas = new Set([...etapasA.map((e) => e.codigo), "—", "fora"]), outras = [...new Set(abF.map((r) => r.info.stage).filter((k) => !conhecidas.has(k)))].sort();
      if (C.reguaF !== "Paga") for (const [k, rot] of [...etapasA.map((e) => [e.codigo, etapaLabel(e)]), ...outras.map((k) => [k, abF.find((r) => r.info.stage === k).info.etapa || k]), ["—", "Sem ação hoje"], ["fora", "Retiradas da régua"]]) { const its = abF.filter((r) => r.info.stage === k); if (its.length) gruposR.push([k === "—" ? 8e9 : k === "fora" ? 8.5e9 : Math.min(...its.map((r) => r.info.F ?? 0)), NPUI.grupo({ id: "cr-" + k, titulo: rot + " · " + R$(soma(its)), n: its.length, tom: its.some((r) => r.info.situacao === "Vencida") ? "crit" : null, aberto: k !== "—" || !abF.some((r) => r.info.stage !== "—"), itens: its.map(linhaR) })]); }
      if (pagas.length && (C.reguaF === "todas" || C.reguaF === "Paga")) gruposR.push([9e9, NPUI.grupo({ id: "cr-pagas", titulo: "Pagas · " + R$(soma(pagas)), n: pagas.length, aberto: C.reguaF === "Paga", itens: pagas.map(linhaR) })]);
      grupos.push(...gruposR.sort((a, b) => a[0] - b[0]).map((x) => x[1]));
      if (!grupos.length) corpo.append(NPUI.vazio(C.busca || C.reguaF !== "todas" ? { titulo: "Nenhuma cobrança com esse filtro", texto: "Confira a busca e o filtro escolhido.", acao: "Limpar filtros", onAcao: () => { C.busca = ""; C.reguaF = "todas"; renderCentral(); } } : { titulo: "Nenhuma cobrança na régua", texto: "Não há cobrança em aberto no período." }));
      else corpo.append(...grupos, NPUI.rodape(`${abF.length} em aberto · ${pagas.length} paga(s)`, [["late", "vencida"]]), el("p", { class: "np-nota np-cc-regra" }, "Abra a cobrança para movê-la na régua, criar uma tarefa ou registrar a baixa manual. A baixa oficial continua vindo do Asaas. Etapas, dias e mensagens são editados em Disparos da régua."));
      obra.append(corpo); v.append(obra); Z3.painel = NPUI.painel({ obra, label: "Detalhe da cobrança", onClose: () => { Z3.aberta = null; Z3.form = false; Z3.confirma = null; } });
      if (Z3.aberta) { const r = rows.find((x) => x.c.id === Z3.aberta); if (r) abrir(r); else { Z3.aberta = null; Z3.form = false; } }
      return; }
    if (C.aba === "historico") {
      // Histórico por cliente: tudo o que foi feito na cobrança de UM cliente, mês a mês (contatos manuais, mensagens da régua, negociações)
      const cli = {}; for (const r of all) { const g = cli[r.c.chave_cliente] = cli[r.c.chave_cliente] || { chave: r.c.chave_cliente, nome: r.c.cliente_nome, aberto: 0, n: 0 }; if (!r.c.paga) { g.aberto += +r.c.valor || 0; g.n++; } }
      for (const h of C.hist) if (!cli[h.chave_cliente]) cli[h.chave_cliente] = { chave: h.chave_cliente, nome: h.cliente_nome, aberto: 0, n: 0 };
      const lst = Object.values(cli).sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
      const s = sel(Object.fromEntries([["", "Escolher cliente…"], ...lst.map((c) => [c.chave, `${c.nome}${c.n ? ` · ${c.n} em aberto (${R$(c.aberto)})` : ""}`])]), C.histCli || ""); s.id = "cc3-hist-cli"; s.onchange = () => { C.histCli = s.value; Z3.aberta = null; renderCentral(); };
      corpo.append(el("div", { class: "np-cc-fl np-cc-cli" }, el("label", { for: "cc3-hist-cli" }, "Cliente"), s));
      if (!C.histCli || !cli[C.histCli]) { corpo.append(NPUI.vazio({ titulo: "Escolha um cliente", texto: "Você verá, mês a mês, cada ação de cobrança (manual ou automática), o retorno dado e as negociações." })); obra.append(corpo); v.append(obra); return; }
      const hist = C.hist.filter((h) => h.chave_cliente === C.histCli), cobs = all.filter((r) => r.c.chave_cliente === C.histCli), abc = cobs.filter((r) => !r.c.paga);
      const manual = (h) => h.tipo === "contato" && h.origem !== "regua" && h.origem !== "tarefa";
      corpo.append(NPUI.resumo([{ n: abc.length, label: abc.length === 1 ? "cobrança em aberto" : "cobranças em aberto", tom: abc.length ? "att" : "zero" }, { n: R$(soma(abc)), label: "em aberto" }, { n: hist.filter(manual).length, label: "contatos manuais" }, { n: hist.filter((h) => h.tipo === "regua").length, label: "mensagens da régua" }, { n: hist.filter((h) => h.desfecho === "NEGOCIOU").length, label: "negociações" }]));
      const verH = (h, origem) => { Z3.aberta = "h:" + h.id; Z3.painel.abrir({ trilha: [el("span", {}, "Histórico"), el("span", { class: "sep" }), el("span", {}, cli[C.histCli].nome)], titulo: h.acao || h.proxima_acao || "Ação de cobrança", id: "h:" + h.id, origem,
        corpo: [NPUI.props([["Data", fmtD(h.data)], ["Origem", h.tipo === "regua" ? "Mensagem automática da régua" : MEIOS[h.meio] || h.meio || null], ["Etapa", h.etapa || null], ["Desfecho", manual(h) && h.desfecho ? NPUI.marca((DESF[h.desfecho] || [h.desfecho])[0].toLowerCase(), TOM_D[h.desfecho] || "") : null], ["Cobrança", [h.parcela_txt || h.descricao, R$(h.valor), h.venc_ef ? "venc. " + fmtD(h.venc_ef) : null].filter(Boolean).join(" · ")], ["Retorno do cliente", h.retorno || null], ["Negociado", h.nova_data || h.valor_negociado ? [h.nova_data ? "nova data " + fmtD(h.nova_data) : null, h.valor_negociado ? "valor " + R$(h.valor_negociado) : null].filter(Boolean).join(" · ") : null], [h.tipo === "regua" ? "Mensagem enviada" : "Observação", h.observacao ? el("span", { class: "np-cc-msg" }, h.observacao) : null], ["Registrado por", h.por || null]].filter((x) => x[1] != null))], pe: [] }); };
      const linhaH = (h) => NPUI.linha({ id: "h:" + h.id, atual: Z3.aberta === "h:" + h.id, prazo: NPUI.prazoTxt(h.data), titulo: h.acao || h.proxima_acao || "Ação de cobrança",
        contexto: [h.parcela_txt || h.descricao, h.retorno ? "retorno: " + h.retorno : null, h.nova_data ? "nova data " + fmtD(h.nova_data) : null, h.tipo !== "regua" ? h.observacao : null, "por " + (h.por || "não identificado")].filter(Boolean).join(" · "),
        direita: [h.tipo === "regua" ? NPUI.marca("régua", "") : null, h.etapa ? NPUI.marca(h.etapa, "") : null, manual(h) && h.desfecho ? NPUI.marca((DESF[h.desfecho] || [h.desfecho])[0].toLowerCase(), TOM_D[h.desfecho] || "") : null, el("span", { class: "np-valor" }, R$(h.valor))], titleAbrir: "Ver o registro completo", onOpen: (li) => verH(h, li.querySelector(".np-it-abrir")) });
      const porMes = {}; for (const h of hist) (porMes[(h.data || "").slice(0, 7)] = porMes[(h.data || "").slice(0, 7)] || []).push(h);
      const meses = Object.keys(porMes).sort().reverse();
      if (!meses.length) corpo.append(NPUI.vazio({ titulo: "Nenhuma ação de cobrança registrada", texto: "Este cliente ainda não teve contato nem mensagem da régua." }));
      else corpo.append(...meses.map((m, i) => NPUI.grupo({ id: "ch-" + m, titulo: fmtMes(m), n: porMes[m].length, aberto: i < 2, itens: porMes[m].sort((a, b) => (b.data || "").localeCompare(a.data || "")).map(linhaH) })), NPUI.rodape(`${hist.length} ação(ões) em ${meses.length} mês(es)`, []));
      obra.append(corpo); v.append(obra); Z3.painel = NPUI.painel({ obra, label: "Registro de cobrança", onClose: () => { Z3.aberta = null; } });
      return; }
    if (C.aba === "cadencia") {
      // Registros de contato: o diário do mês, do mais recente para o mais antigo, com filtro por desfecho
      const scoped = new Set(rows.map((r) => r.c.id)), viewLog = C.log.filter((l) => (l.data || "").slice(0, 7) === cur || scoped.has(l.cobranca_id));
      const base = viewLog.filter((l) => busca(l.cliente_nome)), lista = base.filter((l) => C.logF === "todas" || l.desfecho === C.logF).sort((a, b) => (b.data || "").localeCompare(a.data || ""));
      const chipD = (k, label) => NPUI.chip({ label, n: k === "todas" ? base.length : base.filter((l) => l.desfecho === k).length, on: C.logF === k, grupo: "attr", onclick: () => { C.logF = C.logF === k && k !== "todas" ? "todas" : k; renderCentral(); } });
      corpo.append(el("div", { class: "np-filtros np-cc-fl", role: "group", "aria-label": "Filtrar por desfecho" }, chipD("todas", "Todos"), ...Object.entries(DESF).map(([k, [t]]) => chipD(k, t))));
      const linhaL = (l) => { const r = all.find((x) => x.c.id === l.cobranca_id); return NPUI.linha({ id: "log:" + (l.id || l.data + l.cobranca_id), prazo: NPUI.prazoTxt(l.data), titulo: l.cliente_nome || "Cliente não identificado",
        contexto: [l.proxima_acao, l.observacao, "por " + (l.registrado_por_nome || (l.origem === "migracao" ? "Central antiga" : "não identificado"))].filter(Boolean).join(" · "),
        direita: [NPUI.marca(DESF[l.desfecho][0].toLowerCase(), TOM_D[l.desfecho]), el("span", { class: "np-valor" }, R$(l.valor))], titleAbrir: r ? "Ver o histórico do cliente" : "Registro sem cobrança em aberto", onOpen: () => { if (r) { C.aba = "historico"; C.histCli = r.c.chave_cliente; renderCentral(); } } }); };
      if (!lista.length) corpo.append(NPUI.vazio(C.busca || C.logF !== "todas" ? { titulo: "Nenhum registro com esse filtro", texto: "Confira a busca e o desfecho escolhido.", acao: "Limpar filtros", onAcao: () => { C.busca = ""; C.logF = "todas"; renderCentral(); } } : { titulo: "Nenhum contato registrado neste mês", texto: "Os contatos registrados em \"Ações de hoje\" aparecem aqui." }));
      else corpo.append(NPUI.grupo({ id: "cl-reg", titulo: "Contatos registrados", n: lista.length, itens: lista.slice(0, 500).map(linhaL) }), NPUI.rodape(lista.length > 500 ? `500 de ${lista.length} registros (os mais recentes)` : `${lista.length} registro(s)`, []));
      obra.append(corpo); v.append(obra); return; }
    for (const [k, rot] of [["D-5", "Lembrete D-5 · relatório mensal"], ["D-2", "Lembrete D-2 · aviso de vencimento"], ["D-0", "Lembrete D-0 · vence hoje"]]) { const its = pre.filter((r) => r.info.stage === k && fb(r)); if (its.length) grupos.push(NPUI.grupo({ id: "cc-" + k, titulo: rot, n: `${its.filter((r) => r.c.check_hoje).length}/${its.length}`, itens: its.map(linhaPre) })); }
    const filaF = fila.filter(fb), monF = mon.filter(fb), negF = neg.filter(fb);
    if (filaF.length) grupos.push(NPUI.grupo({ id: "cc-fila", titulo: "Vencidas — contatar hoje", n: filaF.length, tom: "crit", itens: filaF.map((r) => linhaV(r, "late")) }));
    if (monF.length) grupos.push(NPUI.grupo({ id: "cc-mon", titulo: "Sem resposta — em monitoramento", n: monF.length, aberto: false, itens: monF.map((r) => linhaV(r, null)) }));
    if (negF.length) grupos.push(NPUI.grupo({ id: "cc-neg", titulo: "Negociações em acompanhamento", n: negF.length, aberto: false, itens: negF.map((r) => linhaV(r, null)) }));
    if (!grupos.length) corpo.append(NPUI.vazio(C.busca ? { titulo: "Nenhuma cobrança com esse nome", texto: "Confira a busca.", acao: "Limpar a busca", onAcao: () => { C.busca = ""; renderCentral(); } } : { titulo: "Nada para fazer hoje", texto: "Não há lembrete de pré-vencimento nem cobrança vencida aguardando contato." }));
    else { corpo.append(...grupos, NPUI.rodape(`${pre.filter(fb).length} lembrete(s) · ${filaF.length} vencida(s) a contatar · ${monF.length} sem resposta · ${negF.length} em negociação`, [["late", "vencida aguardando contato"]]),
      el("p", { class: "np-nota np-cc-regra" }, "Marcar o lembrete registra que ele foi enviado; não envia mensagem. Uma cobrança contatada hoje sai desta fila e só volta amanhã quando o desfecho for \"Verificar amanhã\".")); }
    obra.append(corpo); v.append(obra); Z3.painel = NPUI.painel({ obra, label: "Detalhe da cobrança", onClose: () => { Z3.aberta = null; Z3.form = false; Z3.confirma = null; } });
    if (Z3.aberta) { const r = ab.find((x) => x.c.id === Z3.aberta); if (r) abrir(r); else { Z3.aberta = null; Z3.form = false; } }
  }
  function clientesV3(v) {
    v.classList.add("np-v3"); v.replaceChildren(); W3.painel = null;
    if (C.asaasErro) { v.append(NPUI.faixaErro({ texto: "Não foi possível carregar os clientes do Asaas.", onAcao: () => { C.asaasErro = null; C.asaasCli = null; render(); } })); return; }
    if (!C.asaasCli) { v.append(NPUI.toolbar({ resumo: NPUI.resumo([{ n: "…", label: "carregando" }]) }), NPUI.carregando(7));
      if (!C.asaasCarregando) { C.asaasCarregando = true; Promise.all([SB.from("asaas_contatos").select("*").order("nome"), SB.from("v_central_cobrancas").select("chave_cliente,asaas_cliente_id,cliente_id,valor,venc_ef,paga,status")]).then(([a, b]) => { C.asaasCarregando = false; if (a.error) { C.asaasErro = a.error; } else C.asaasCli = { lista: a.data || [], cobs: b.data || [] }; render(); }).catch((e) => { C.asaasCarregando = false; C.asaasErro = e; render(); }); }
      return; }
    const hoje = hojeISO(), soma = (l) => l.reduce((a, x) => a + (+x.valor || 0), 0);
    const todas = C.asaasCli.lista.map((c) => { const cobs = C.asaasCli.cobs.filter((x) => x.asaas_cliente_id === c.asaas_id); const ab = cobs.filter((x) => !x.paga), venc = ab.filter((x) => x.venc_ef < hoje); return { c, ab, venc, pagas: cobs.filter((x) => x.paga).length }; });
    const f = (C.asaasQ || "").toLowerCase();
    const fd = f.replace(/\D/g, ""); const linhas = todas.filter(({ c, venc }) => (!f || [c.nome, c.cpf_cnpj, c.telefone, c.email].some((x) => String(x || "").toLowerCase().includes(f)) || (fd.length >= 3 && String(c.cpf_cnpj || "").replace(/\D/g, "").includes(fd))) && (W3.f !== "sem" || !c.cliente_id) && (W3.f !== "venc" || venc.length));
    const nSem = todas.filter((l) => !l.c.cliente_id).length, nVenc = todas.filter((l) => l.venc.length).length;
    const resumo = NPUI.resumo([{ n: todas.length, label: todas.length === 1 ? "cliente no Asaas" : "clientes no Asaas" }, { n: nSem, label: "sem ficha vinculada", tom: nSem ? "att" : "zero" }, { n: nVenc, label: "com cobrança vencida", tom: nVenc ? "crit" : "zero" }, { n: R$(soma(todas.flatMap((l) => l.ab))), label: "em aberto" }]);
    const chip = (k, label, n, title) => NPUI.chip({ label, n, on: W3.f === k, grupo: "attr", title, onclick: () => { W3.f = W3.f === k ? "" : k; render(); } });
    let t = null; const q = el("input", { type: "search", class: "np-busca-inline", placeholder: "Nome, CPF/CNPJ, telefone…", value: C.asaasQ || "", "aria-label": "Buscar cliente no Asaas", oninput: (ev) => { C.asaasQ = ev.target.value; clearTimeout(t); t = setTimeout(() => { render(); const n = $("#view-financeiro .np-busca-inline"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 300); } });
    v.append(NPUI.toolbar({ resumo, filtros: [chip("venc", "Com cobrança vencida", nVenc), chip("sem", "Sem ficha", nSem, "Cobrados só pelo Asaas, sem ficha vinculada no sistema")], direita: [q, NPUI.btn("Atualizar", { title: "Recarrega a lista (a sincronização com o Asaas é diária)", onclick: () => { C.asaasCli = null; render(); } })] }));
    const obra = el("div", { class: "np-obra" }), corpo = el("div", { class: "np-corpo" });
    const linha = (l) => { const { c, ab, venc } = l; const cli = (S.clientes || []).find((x) => x.id === c.cliente_id); const m = [];
      if (!c.cliente_id) m.push(NPUI.marca("sem ficha", "att")); if (venc.length) m.push(NPUI.marca(venc.length === 1 ? "1 vencida" : venc.length + " vencidas", "crit"));
      return NPUI.linha({ id: String(c.asaas_id), regua: venc.length ? "late" : null, atual: W3.aberta === c.asaas_id, titulo: c.nome || c.asaas_id, contexto: [c.cpf_cnpj ? (typeof mascaraDoc === "function" ? mascaraDoc(c.cpf_cnpj) : "••••") : null, c.telefone, c.email, cli ? "ficha: " + cli.nome : null].filter(Boolean).join(" · "),
        direita: [...m, el("span", { class: "np-valor" }, ab.length ? R$(soma(ab)) : "—")], titleAbrir: "Abrir o cliente", onOpen: (li) => abrir(l, li.querySelector(".np-it-abrir")) }); };
    const abrir = (l, origem) => { const { c, ab, venc, pagas } = l; W3.aberta = c.asaas_id; if (!W3.painel) return; const cli = (S.clientes || []).find((x) => x.id === c.cliente_id);
      W3.painel.abrir({ trilha: [el("span", {}, "Cliente no Asaas")], titulo: c.nome || c.asaas_id, id: String(c.asaas_id), origem,
        corpo: [NPUI.props([["Ficha no sistema", c.cliente_id ? el("a", { href: "#clientes/" + encodeURIComponent(c.cliente_id), onclick: (e) => { e.preventDefault(); S.tab = "clientes"; S.sel = c.cliente_id; S.sub = "financeiro"; render(); } }, cli?.nome || c.cliente_id) : NPUI.marca("sem vínculo", "att")],
          ["CPF/CNPJ", c.cpf_cnpj || null], ["Telefone", c.telefone || null], ["E-mail", c.email || null], ["Em aberto", ab.length ? `${ab.length} · ${R$(soma(ab))}` : "nenhuma", "serif"], ["Vencidas", venc.length ? [String(venc.length), " ", NPUI.marca(R$(soma(venc)), "crit")] : "nenhuma"], ["Pagas", String(pagas)], ["Asaas", c.asaas_id]].filter((x) => x[1] != null))],
        pe: [el("a", { class: "np-btn", href: `https://www.asaas.com/customerAccount/show/${c.asaas_id}`, target: "_blank", rel: "noopener" }, "Abrir no Asaas")] }); };
    if (!linhas.length) corpo.append(NPUI.vazio(!todas.length ? { titulo: "Nenhum cliente do Asaas", texto: "A lista vem da sincronização diária com o Asaas." } : { titulo: "Nada com esses filtros", texto: "Tire um filtro ou limpe a busca.", acao: "Limpar", onAcao: () => { W3.f = ""; C.asaasQ = ""; render(); } }));
    else { const LIM = 500, mostra = linhas.slice(0, LIM);
      for (const [k, l, tom, fn] of [["venc", "Com cobrança vencida", "crit", (x) => x.venc.length], ["ab", "Com cobrança em aberto", "", (x) => !x.venc.length && x.ab.length], ["sem", "Sem cobrança em aberto", "", (x) => !x.ab.length]]) { const its = mostra.filter(fn); if (its.length) corpo.append(NPUI.grupo({ id: "asc-" + k, titulo: l, n: its.length, tom, aberto: k !== "sem", itens: its.map(linha) })); }
      corpo.append(NPUI.rodape(`${mostra.length} ${mostra.length === 1 ? "cliente" : "clientes"} na lista` + (linhas.length > LIM ? ` · mostrando ${LIM} de ${linhas.length}` : "") + (todas.length - linhas.length ? ` · ${todas.length - linhas.length} fora dos filtros` : ""), [["late", "tem cobrança vencida"]])); }
    obra.append(corpo); v.append(obra); W3.painel = NPUI.painel({ obra, label: "Detalhe do cliente no Asaas", onClose: () => { W3.aberta = null; } });
    if (W3.aberta) { const l = linhas.find((x) => x.c.asaas_id === W3.aberta); if (l) abrir(l); else W3.aberta = null; }
  }
  function contaV3(v) {
    v.classList.add("np-v3"); v.replaceChildren();
    const r = C.conta, ct = r?.conta || {}, sd = r?.saldo || {}, tx = r?.taxas || {}, es = r?.estatisticas_mes || {};
    v.append(NPUI.toolbar({ resumo: NPUI.resumo([r?.ok ? { n: sd.balance != null ? R$(sd.balance) : "—", label: "saldo disponível no Asaas" } : { n: r ? "—" : "…", label: r ? "conta não consultada" : "consultando o Asaas" }, r?.ok && es.value != null ? { n: R$(es.value), label: `no mês (${es.quantity ?? 0} cobranças)` } : null]), direita: [NPUI.btn("Consultar agora", { title: "Consulta a conta, o saldo e as taxas no Asaas", onclick: () => { C.conta = null; render(); } })] }));
    const folha = el("div", { class: "np-fin-conta" }); v.append(folha);
    // parâmetros (do escritório) — mesma gravação da V2
    const sp = NPUI.secao("Parâmetros gerais de recebimento", NPUI.carregando(4)); sp.classList.add("np-fin-cartao"); folha.append(sp);
    (async () => {
      if (!C.cfgRec) { const { data, error } = await SB.from("escritorio").select("dados").eq("id", "financeiro").maybeSingle(); if (error) { sp.replaceChildren(el("h3", {}, "Parâmetros gerais de recebimento"), NPUI.faixaErro({ texto: "Não foi possível carregar os parâmetros.", onAcao: () => render() })); return; } C.cfgRec = data?.dados || {}; }
      const dados = C.cfgRec, cfg = { multa_pct: 2, juros_mes_pct: 1, desconto_pct: 0, desconto_dias: 0, forma_padrao: "UNDEFINED", dia_vencimento_padrao: 10, notificacoes_asaas: true, ...(dados.recebimento || {}) };
      const multa = inp("number", cfg.multa_pct, { step: "0.01", min: 0, max: 10 }), juros = inp("number", cfg.juros_mes_pct, { step: "0.01", min: 0, max: 10 }), desc = inp("number", cfg.desconto_pct, { step: "0.01", min: 0, max: 100 }), descD = inp("number", cfg.desconto_dias, { min: 0, max: 30 }), forma = sel({ UNDEFINED: "Cliente escolhe (boleto, Pix ou cartão)", BOLETO: "Boleto", PIX: "Pix", CREDIT_CARD: "Cartão de crédito" }, cfg.forma_padrao), dia = inp("number", cfg.dia_vencimento_padrao, { min: 1, max: 28 });
      const notif = el("input", { type: "checkbox", id: "pr-notif" }); notif.checked = !!cfg.notificacoes_asaas; const ro = typeof readOnly === "function" && readOnly() || PP.perfil?.papel !== "admin" && !(PP.perfil?.acessos || []).includes("financeiro");
      const salvar = NPUI.btn("Salvar parâmetros", { variante: "pri", cls: "np-pri-local", onclick: async () => { const novo = { ...dados, recebimento: { multa_pct: +multa.value || 0, juros_mes_pct: +juros.value || 0, desconto_pct: +desc.value || 0, desconto_dias: +descD.value || 0, forma_padrao: forma.value, dia_vencimento_padrao: +dia.value || 10, notificacoes_asaas: notif.checked } }; const { error } = await SB.from("escritorio").upsert({ id: "financeiro", dados: novo }); if (error) { toast(error.message); return; } C.cfgRec = novo; toast("Parâmetros salvos — valem para as próximas cobranças criadas pelo sistema"); } });
      sp.replaceChildren(el("h3", {}, "Parâmetros gerais de recebimento"), el("p", { class: "np-nota" }, "Usados quando o sistema cria uma cobrança. As cobranças que já existem no Asaas não mudam."),
        el("div", { class: "form np-fin-form" }, field("pr-multa", "Multa por atraso (%)", multa, "Aplicada uma vez após o vencimento. Limite legal: 2%."), field("pr-juros", "Juros de mora (% ao mês)", juros, "Limite legal: 1% ao mês."), field("pr-desc", "Desconto por antecipação (%)", desc, "0 = sem desconto."), field("pr-descd", "Desconto válido até (dias antes do vencimento)", descD), field("pr-forma", "Forma de pagamento padrão", forma), field("pr-dia", "Dia de vencimento padrão", dia, "Sugerido ao criar cobranças novas."),
          el("div", { class: "f full" }, el("label", { for: "pr-notif", class: "np-fin-check" }, notif, "Deixar o Asaas enviar as notificações dele (e-mail e SMS) além da régua do escritório"))), ro ? null : el("div", {}, salvar));
    })();
    // conta (ao vivo) — mesma consulta da V2
    const sc = NPUI.secao("Conta no Asaas", NPUI.carregando(5)); sc.classList.add("np-fin-cartao"); folha.append(sc);
    if (!C.conta) { if (!C.contaCarregando) { C.contaCarregando = true; window.PP_FIN.edge({ acao: "asaas_conta" }).then((x) => { C.conta = x; }).catch((e) => { C.conta = { ok: false, erro: e.message }; }).finally(() => { C.contaCarregando = false; render(); }); } return; }
    if (!r.ok) { sc.replaceChildren(el("h3", {}, "Conta no Asaas"), NPUI.faixaErro({ texto: "Não foi possível consultar a conta no Asaas" + (r.erro ? ": " + r.erro : "."), acao: "Consultar de novo", onAcao: () => { C.conta = null; render(); } })); return; }
    const pct = (o) => o == null ? "—" : (o.percentage != null ? `${o.percentage}%` : "") + (o.fixedValue != null ? ` + ${R$(o.fixedValue)}` : "") + (o.value != null && o.percentage == null && o.fixedValue == null ? R$(o.value) : "");
    sc.replaceChildren(el("h3", {}, "Conta no Asaas ", NPUI.marca(r.ambiente || "", r.ambiente === "produção" ? "ok" : "att")),
      NPUI.props([["Titular", ct.name || null], ["CPF/CNPJ", ct.cpfCnpj || null], ["E-mail", ct.email || null], ["Saldo disponível", sd.balance != null ? R$(sd.balance) : null, "serif"]].filter((x) => x[1] != null)),
      el("h3", {}, "Taxas vigentes"), NPUI.props([["Boleto", tx.payment?.bankSlip ? R$(tx.payment.bankSlip.defaultValue ?? tx.payment.bankSlip.value) : "—"], ["Pix", tx.payment?.pix ? pct(tx.payment.pix) : "—"], ["Cartão (à vista)", tx.payment?.creditCard?.operationValue != null ? `${tx.payment.creditCard.oneInstallmentPercentage ?? ""}% + ${R$(tx.payment.creditCard.operationValue)}` : "—"],
        ["Transferência", tx.transfer ? R$(tx.transfer.monthlyTransfersWithoutFee != null ? 0 : tx.transfer.value) + (tx.transfer.monthlyTransfersWithoutFee != null ? ` (${tx.transfer.monthlyTransfersWithoutFee} grátis por mês)` : "") : "—"],
        ["Notificações", tx.notification ? [tx.notification.emailNotification != null ? "e-mail " + R$(tx.notification.emailNotification) : null, tx.notification.smsNotification != null ? "SMS " + R$(tx.notification.smsNotification) : null, tx.notification.whatsAppNotification != null ? "WhatsApp " + R$(tx.notification.whatsAppNotification) : null].filter(Boolean).join(" · ") || "—" : "—"]]),
      el("h3", {}, "Mês atual (vencimentos até hoje)"), NPUI.props([["Cobranças", es.quantity != null ? String(es.quantity) : "—"], ["Valor total", es.value != null ? R$(es.value) : "—"], ["Valor líquido", es.netValue != null ? R$(es.netValue) : "—"]]),
      el("details", { class: "np-fin-bruto" }, el("summary", {}, "Dados completos retornados pelo Asaas"), el("pre", {}, JSON.stringify({ conta: ct, saldo: sd, taxas: tx, estatisticas: es }, null, 2))));
  }
  // ----- CLIENTES DO ASAAS -----
  async function renderClientesAsaas(v) {
    if (v3()) return clientesV3(v);
    v.replaceChildren(el("div", { class: "head" }, el("div", {}, el("div", { class: "eyebrow" }, "Financeiro"), el("h1", {}, "Clientes no Asaas"), el("div", { class: "sub" }, "Todos os clientes cadastrados no Asaas (sincronização diária), o vínculo com a ficha no sistema e a posição de cobrança de cada um.")), el("div", { class: "actions" }, el("button", { class: "btn", onclick: () => { C.asaasCli = null; render(); } }, "Atualizar"))));
    if (!C.asaasCli) { v.append(el("div", { class: "note" }, "Carregando…")); const [a, b] = await Promise.all([SB.from("asaas_contatos").select("*").order("nome"), SB.from("v_central_cobrancas").select("chave_cliente,asaas_cliente_id,cliente_id,valor,venc_ef,paga,status")]); if (a.error) { v.append(el("div", { class: "note" }, a.error.message)); return; } C.asaasCli = { lista: a.data || [], cobs: b.data || [] }; render(); return; }
    const q = inp("search", C.asaasQ, { placeholder: "Buscar por nome, CPF/CNPJ, telefone…", style: "min-width:260px" }); q.oninput = () => { C.asaasQ = q.value; render(); const n = $("#view-financeiro input[type=search]"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
    const f = C.asaasQ.toLowerCase(); const hoje = hojeISO();
    const fd = f.replace(/\D/g, ""); const linhas = C.asaasCli.lista.filter((c) => !f || [c.nome, c.cpf_cnpj, c.telefone, c.email].some((x) => String(x || "").toLowerCase().includes(f)) || (fd.length >= 3 && String(c.cpf_cnpj || "").replace(/\D/g, "").includes(fd))).map((c) => { const cobs = C.asaasCli.cobs.filter((x) => x.asaas_cliente_id === c.asaas_id); const ab = cobs.filter((x) => !x.paga), venc = ab.filter((x) => x.venc_ef < hoje); return { c, ab, venc, pagas: cobs.filter((x) => x.paga).length }; });
    const semV = linhas.filter((l) => !l.c.cliente_id).length;
    v.append(el("div", { class: "kpis fin-kpis" }, kpi("Clientes no Asaas", String(C.asaasCli.lista.length)), kpi("Sem ficha vinculada", String(semV), "cobrados só pelo Asaas"), kpi("Com cobrança vencida", String(linhas.filter((l) => l.venc.length).length)), kpi("Em aberto (total)", R$(linhas.reduce((a, l) => a + l.ab.reduce((x, y) => x + (+y.valor || 0), 0), 0)))));
    v.append(el("div", { class: "filters", style: "margin:10px 0" }, q));
    v.append(el("div", { class: "card", style: "padding:0;overflow:auto" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Cliente (Asaas)", "CPF/CNPJ", "Telefone", "Ficha no sistema", "Em aberto", "Vencidas", "Pagas", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, linhas.length ? linhas.slice(0, 500).map(({ c, ab, venc, pagas }) => { const cli = (S.clientes || []).find((x) => x.id === c.cliente_id); return el("tr", {}, el("td", {}, el("b", {}, c.nome || c.asaas_id), el("div", { class: "note" }, c.email || "")), el("td", { class: "note" }, c.cpf_cnpj ? (typeof mascaraDoc === "function" ? mascaraDoc(c.cpf_cnpj) : "••••") : "—"), el("td", { class: "note" }, c.telefone || "—"), el("td", {}, c.cliente_id ? el("a", { href: "#", onclick: (e) => { e.preventDefault(); S.tab = "clientes"; S.sel = c.cliente_id; S.sub = "financeiro"; render(); } }, cli?.nome || c.cliente_id) : pill("sem vínculo", "e3")), el("td", { class: "num" }, ab.length ? `${ab.length} · ${R$(ab.reduce((a, x) => a + (+x.valor || 0), 0))}` : "—"), el("td", { class: "num" }, venc.length ? pill(String(venc.length), "e3") : "—"), el("td", { class: "num" }, String(pagas)),
        el("td", {}, el("div", { style: "display:flex;gap:4px;justify-content:flex-end" }, el("a", { class: "btn sm", href: `https://www.asaas.com/customerAccount/show/${c.asaas_id}`, target: "_blank", rel: "noopener" }, "Abrir no Asaas"), el("button", { class: "btn sm", onclick: () => { C.aba = "historico"; C.histCli = c.asaas_id; S0.finSub = "central"; render(); } }, "Histórico")))); }) : el("tr", {}, el("td", { colspan: "8", class: "note" }, "Nenhum cliente."))))));
  }
  // ----- CONTA ASAAS · PARÂMETROS GERAIS DE RECEBIMENTO -----
  async function renderConta(v) {
    if (v3()) return contaV3(v);
    v.replaceChildren(el("div", { class: "head" }, el("div", {}, el("div", { class: "eyebrow" }, "Financeiro"), el("h1", {}, "Conta Asaas e parâmetros de recebimento"), el("div", { class: "sub" }, "Dados da conta, saldo e taxas consultados ao vivo no Asaas; e os parâmetros padrão (multa, juros, desconto, forma, vencimento) usados quando o sistema cria uma cobrança.")), el("div", { class: "actions" }, el("button", { class: "btn", onclick: () => { C.conta = null; render(); } }, "Consultar agora"))));
    const host = el("div", { class: "kpis", style: "grid-template-columns:repeat(2,minmax(0,1fr))" }); v.append(host);
    // parâmetros (nossos)
    const cfgCard = el("div", { class: "card section" }, el("h3", {}, "Parâmetros gerais de recebimento"), el("div", { class: "note" }, "Carregando…")); host.append(cfgCard);
    (async () => {
      const { data } = await SB.from("escritorio").select("dados").eq("id", "financeiro").maybeSingle(); const cfg = { multa_pct: 2, juros_mes_pct: 1, desconto_pct: 0, desconto_dias: 0, forma_padrao: "UNDEFINED", dia_vencimento_padrao: 10, notificacoes_asaas: true, ...((data?.dados || {}).recebimento || {}) };
      const multa = inp("number", cfg.multa_pct, { step: "0.01", min: 0, max: 10 }), juros = inp("number", cfg.juros_mes_pct, { step: "0.01", min: 0, max: 10 }), desc = inp("number", cfg.desconto_pct, { step: "0.01", min: 0, max: 100 }), descD = inp("number", cfg.desconto_dias, { min: 0, max: 30 }), forma = sel({ UNDEFINED: "Cliente escolhe (boleto, Pix ou cartão)", BOLETO: "Boleto", PIX: "Pix", CREDIT_CARD: "Cartão de crédito" }, cfg.forma_padrao), dia = inp("number", cfg.dia_vencimento_padrao, { min: 1, max: 28 });
      const notif = el("input", { type: "checkbox", checked: cfg.notificacoes_asaas ? "" : null });
      cfgCard.replaceChildren(el("h3", {}, "Parâmetros gerais de recebimento"), el("div", { class: "form" }, field("pr-multa", "Multa por atraso (%)", multa, "Aplicada uma vez após o vencimento. Limite legal: 2%."), field("pr-juros", "Juros de mora (% ao mês)", juros, "Limite legal: 1% ao mês."), field("pr-desc", "Desconto por antecipação (%)", desc, "0 = sem desconto."), field("pr-descd", "Desconto válido até (dias antes do vencimento)", descD), field("pr-forma", "Forma de pagamento padrão", forma), field("pr-dia", "Dia de vencimento padrão", dia, "Sugerido ao criar cobranças novas."), el("div", { class: "f full" }, el("label", { style: "display:flex;gap:8px;align-items:center;text-transform:none" }, notif, "Deixar o Asaas enviar as notificações dele (e-mail/SMS) além da nossa régua"))),
        el("div", { class: "actions", style: "margin-top:8px" }, el("button", { class: "btn primary", onclick: async () => { const novo = { ...(data?.dados || {}), recebimento: { multa_pct: +multa.value || 0, juros_mes_pct: +juros.value || 0, desconto_pct: +desc.value || 0, desconto_dias: +descD.value || 0, forma_padrao: forma.value, dia_vencimento_padrao: +dia.value || 10, notificacoes_asaas: notif.checked } }; const { error } = await SB.from("escritorio").upsert({ id: "financeiro", dados: novo }); if (error) { toast(error.message); return; } toast("Parâmetros salvos — valem para as próximas cobranças criadas pelo sistema"); } }, "Salvar parâmetros")),
        el("p", { class: "note" }, "Cobranças já existentes no Asaas não mudam. Para alterar juros/multa de uma cobrança específica, edite no Asaas."));
    })();
    // conta (ao vivo)
    const contaCard = el("div", { class: "card section" }, el("h3", {}, "Conta no Asaas"), el("div", { class: "note" }, "Consultando o Asaas…")); host.append(contaCard);
    if (!C.conta) { try { C.conta = await window.PP_FIN.edge({ acao: "asaas_conta" }); } catch (e) { C.conta = { ok: false, erro: e.message }; } }
    const r = C.conta;
    if (!r?.ok) { contaCard.replaceChildren(el("h3", {}, "Conta no Asaas"), el("div", { class: "note", style: "color:var(--warn)" }, r?.erro || "Não foi possível consultar (a função do servidor precisa estar atualizada — Deploy da Edge)")); return; }
    const ct = r.conta || {}, sd = r.saldo || {}, tx = r.taxas || {}, es = r.estatisticas_mes || {};
    const linha = (k, val) => el("div", { style: "display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px solid var(--line)" }, el("span", { class: "note" }, k), el("b", {}, val ?? "—"));
    const pct = (o) => o == null ? "—" : (o.percentage != null ? `${o.percentage}%` : "") + (o.fixedValue != null ? ` + ${R$(o.fixedValue)}` : "") + (o.value != null && o.percentage == null && o.fixedValue == null ? R$(o.value) : "");
    contaCard.replaceChildren(el("h3", {}, "Conta no Asaas ", pill(r.ambiente, r.ambiente === "produção" ? "e1" : "e3")),
      linha("Titular", ct.name), linha("CPF/CNPJ", ct.cpfCnpj), linha("E-mail", ct.email), linha("Saldo disponível", sd.balance != null ? R$(sd.balance) : "—"),
      el("h3", { style: "margin-top:12px" }, "Taxas vigentes"), linha("Boleto", tx.payment?.bankSlip ? R$(tx.payment.bankSlip.defaultValue ?? tx.payment.bankSlip.value) : "—"), linha("Pix", tx.payment?.pix ? pct(tx.payment.pix) : "—"), linha("Cartão (à vista)", tx.payment?.creditCard?.operationValue != null ? `${tx.payment.creditCard.oneInstallmentPercentage ?? ""}% + ${R$(tx.payment.creditCard.operationValue)}` : "—"), linha("Transferência/saque", tx.transfer ? R$(tx.transfer.monthlyTransfersWithoutFee != null ? 0 : tx.transfer.value) + (tx.transfer.monthlyTransfersWithoutFee != null ? ` (${tx.transfer.monthlyTransfersWithoutFee} grátis/mês)` : "") : "—"), linha("Notificações (e-mail/SMS/WhatsApp)", tx.notification ? [tx.notification.emailNotification != null ? "e-mail " + R$(tx.notification.emailNotification) : null, tx.notification.smsNotification != null ? "SMS " + R$(tx.notification.smsNotification) : null, tx.notification.whatsAppNotification != null ? "WhatsApp " + R$(tx.notification.whatsAppNotification) : null].filter(Boolean).join(" · ") || "—" : "—"),
      el("h3", { style: "margin-top:12px" }, "Mês atual (vencimentos até hoje)"), linha("Quantidade de cobranças", es.quantity != null ? String(es.quantity) : "—"), linha("Valor total", es.value != null ? R$(es.value) : "—"), linha("Valor líquido", es.netValue != null ? R$(es.netValue) : "—"),
      el("details", { style: "margin-top:8px" }, el("summary", { class: "note" }, "dados completos retornados pelo Asaas"), el("pre", { class: "note", style: "white-space:pre-wrap;font-size:11px;max-height:300px;overflow:auto" }, JSON.stringify({ conta: ct, saldo: sd, taxas: tx, estatisticas: es }, null, 2))));
  }
  window.PP_CENTRAL = { invalidar, render: renderCentral };
  window.__PP_LOGIN?.then(() => { if (podeFin()) { const ch = SB.channel("central-cobrancas"); let t; const re = () => { clearTimeout(t); t = setTimeout(() => { if (S0.tab === "financeiro" && S0.finSub === "central") invalidar(); else C.ok = false; }, 800); }; for (const tb of ["cobranca_contatos", "regua_disparos", "regua_etapas", "cobranca_checks", "cobrancas"]) ch.on("postgres_changes", { event: "*", schema: "public", table: tb }, re); ch.subscribe(); } });
})();
