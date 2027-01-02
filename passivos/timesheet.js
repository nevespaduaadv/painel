/* Timesheet — bloco 4 da controladoria (beta 0004). Substitui o conteúdo da aba Equipe → Horas.
   - Minha semana: cronômetro (persistente no servidor), lançamento manual (início/fim ou horas), cobrável/não cobrável, atividade do
     catálogo, cliente, processo, tarefa; status de aprovação (pendente / aprovado / corrigir).
   - Relatórios (equipe/admin): período + filtros; por colaborador, por cliente (horas × contratadas × honorário), por atividade,
     por tarefa; "Relatório para o cliente" imprimível (só cobráveis) e planilha do Excel (.xlsx, via PP_XLSX — passivos/planilha.js).
   - Aprovação (admin): lote de lançamentos pendentes → aprovar / devolver para correção.
   - Configurações (admin): atividades, tabelas de valor/hora, vínculo por cliente (tabela, horas contratadas/mês, honorário mensal).
   Supabase: apontamentos_horas (+inicio, fim, cobravel, processo_id, status…), ts_atividades, ts_tabelas_hora, ts_cronometros,
   rpcs ts_cronometro_iniciar/parar, ts_aprovar; views v_apontamentos, v_horas_*_mes, v_horas_atividade_colaborador_mes, v_horas_tarefa. */
(() => {
  "use strict";
  const H = { aba: "semana", ok: false, ativ: [], tabelas: [], colab: [], procs: [], cron: null, cronT: null,
    sem: { data: null, colab: null, lista: [], ok: false },
    rel: { ini: null, fim: null, colabs: [], clis: [], ativ: "", cobr: "", status: "", lista: [], tarefas: [], ok: false },
    apr: { lista: [], sel: new Set(), ok: false, colab: "" } };
  /* 09/12 (sócia): a tela abre para toda a equipe (cada um vê e lança as próprias horas, por dia, semana ou mês). Quem gere as horas são as
     sócias e quem tem o acesso "horas_gestao": escolhe a pessoa, vê relatórios, aprova e mantém as atividades. Valor por hora e honorário
     continuam só de quem tem o Financeiro. */
  const gestor = () => PP.perfil?.papel === "admin" || (PP.perfil?.acessos || []).includes("horas_gestao") || !!PP.controladoria; /* 23/12 (sócia, banco 0162): o cargo Controladoria gere as horas */
  const dinheiro = () => PP.perfil?.papel === "admin" || (PP.perfil?.acessos || []).includes("financeiro") || (PP.perfil?.acessos || []).includes("horas_gestao") || !!PP.controladoria; /* 09/12 (sócia): quem gere as horas vê os valores, como as sócias */
  const MODOS = [["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]];
  const modo = () => (MODOS.some(([k]) => k === H.sem.modo) ? H.sem.modo : "semana");
  const meu = () => H.colab.find((c) => c.perfil_id === PP.perfil?.id);
  const iso = (d) => d.toISOString().slice(0, 10);
  const hoje = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return iso(d); };
  const addD = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
  const fmt = (s) => s ? new Date(s + "T12:00:00").toLocaleDateString("pt-BR") : "—";
  const hFmt = (h) => { h = +h || 0; const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return mm ? `${hh}h${String(mm).padStart(2, "0")}` : `${hh}h`; };
  const BRL2 = (v) => v == null || isNaN(v) ? "—" : (+v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const semanaDe = (d) => { const x = new Date(d + "T12:00:00"); const dow = (x.getDay() + 6) % 7; const ini = addD(d, -dow); return { ini, fim: addD(ini, 6) }; };
  /* 19/12 (sócia + controladoria, banco 0161) e 23/12 (sócia, banco 0162): "aguardando" = hora em tarefa que NÃO foi aberta pela Controladoria e ainda não foi concluída; só entra na fila de aprovação quando a tarefa é concluída. Tarefa aberta pela Controladoria: a hora entra aprovada. */
  const STATUS = { pendente: ["pendente", "c"], aprovado: ["aprovado", "e1"], correcao: ["corrigir", "e3"], aguardando: ["aguardando conclusão", "c"] };
  const chk = (label, on, cb) => { const i = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }); i.checked = !!on; i.onchange = () => cb(i.checked); return el("label", { style: "display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer" }, i, label); };
  const selColab = (v, vazio = "— colaborador —") => sel({ "": vazio, ...Object.fromEntries(H.colab.filter((c) => c.ativo !== false || c.id === v).map((c) => [c.id, c.nome])) }, v || "");
  const selCliente = (v, vazio = "— sem cliente —") => sel({ "": vazio, ...Object.fromEntries([...S.clientes].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).map((c) => [c.id, c.nome])) }, v || "");
  /* 19/12: nada de "Outro" já escolhido — sem atividade informada, fica em branco */
  const selAtiv = (v) => sel({ "": "— não informada —", ...Object.fromEntries(H.ativ.filter((a) => a.ativa || a.codigo === v).map((a) => [a.codigo, a.nome])) }, v || "");
  const ativNome = (c) => H.ativ.find((a) => a.codigo === c)?.nome || c || "—";

  // ---------- carga ----------
  async function carregarBase() {
    const [a, t, c, p, cr] = await Promise.all([SB.from("ts_atividades").select("*").order("ordem"), SB.from("ts_tabelas_hora").select("*").order("nome"), SB.from("colaboradores").select("id,perfil_id,nome,nucleo,ativo").order("nome"),
      npTodas(()=>SB.from("processos").select("id,cliente_id,numero_cnj,tipo_acao").order("numero_cnj").order("id")), SB.from("ts_cronometros").select("*")]);
    H.ativ = a.data || []; H.tabelas = t.data || []; H.colab = c.data || []; H.procs = p.data || []; H.ok = true;
    const m = meu(); H.cron = (cr.data || []).find((x) => x.colaborador_id === m?.id) || null;
    if (!H.sem.data) { H.sem.data = hoje(); H.sem.colab = m?.id || null; }
    if (!H.rel.ini) { const d = new Date(); d.setDate(1); H.rel.ini = iso(d); d.setMonth(d.getMonth() + 1); d.setDate(0); H.rel.fim = iso(d); }
  }
  const periodo = () => { const d = H.sem.data, m = modo(); if (m === "dia") return { ini: d, fim: d };
    if (m === "mes") { const x = new Date(d + "T12:00:00"); return { ini: iso(new Date(x.getFullYear(), x.getMonth(), 1, 12)), fim: iso(new Date(x.getFullYear(), x.getMonth() + 1, 0, 12)) }; }
    return semanaDe(d); };
  const andar = (n) => { const m = modo(); if (m === "mes") { const x = new Date(H.sem.data + "T12:00:00"); x.setDate(1); x.setMonth(x.getMonth() + n); H.sem.data = iso(x); } else H.sem.data = addD(H.sem.data, n * (m === "dia" ? 1 : 7)); H.sem.ok = false; render(); };
  const rotuloPeriodo = (s) => { const m = modo(); if (m === "dia") return new Date(s.ini + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
    if (m === "mes") return new Date(s.ini + "T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return `${fmt(s.ini)} – ${fmt(s.fim)}`; };
  const noPeriodo = () => ({ dia: "no dia", semana: "na semana", mes: "no mês" })[modo()];
  async function carregarSemana() {
    const s = periodo(); const q = H.sem.colab ? SB.from("v_apontamentos").select("*").eq("colaborador_id", H.sem.colab).gte("data", s.ini).lte("data", s.fim).order("data").order("inicio", { nullsFirst: true }).order("created_at") : Promise.resolve({ data: [] });
    const { data } = await q; H.sem.lista = data || []; H.sem.ok = true; render();
  }
  async function carregarRel() {
    /* 17/12: o relatório da equipe inteira num período longo passa das 1000 linhas que a API devolve por chamada; lê todas as páginas
       (a consulta é montada de novo a cada página, com ordem estável) */
    const r = H.rel; const montar = () => { let q = SB.from("v_apontamentos").select("*").gte("data", r.ini).lte("data", r.fim).order("data").order("inicio", { nullsFirst: true }).order("id");
      if (r.colabs.length) q = q.in("colaborador_id", r.colabs); if (r.clis.length) q = q.in("cliente_id", r.clis); if (r.ativ) q = q.eq("tipo_atividade", r.ativ); if (r.cobr) q = q.eq("cobravel", r.cobr === "sim"); if (r.status) q = q.eq("status", r.status); return q; };
    const { data } = await npTodas(montar); r.lista = data || []; r.ok = true; render();
  }
  async function carregarApr() { let q = SB.from("v_apontamentos").select("*").in("status", ["pendente", "correcao"]).order("colaborador_nome").order("data"); /* 19/12: "aguardando" ainda não está na fila */ if (H.apr.colab) q = q.eq("colaborador_id", H.apr.colab);
    /* 23/12 (sócia, banco 0162): junto com a fila vêm as tarefas concluídas sem nenhuma hora lançada. Sem a função no banco (ou sem permissão) o bloco não aparece. */
    const [{ data }, sh] = await Promise.all([q.limit(2000), Promise.resolve(SB.rpc("ts_sem_horas_listar", {}, { get: true })).then((r) => (r && !r.error && Array.isArray(r.data) ? r.data : null), () => null)]);
    H.apr.lista = data || []; H.apr.semHoras = sh; H.apr.ok = true; render(); }
  const inval = () => { H.sem.ok = false; H.rel.ok = false; H.apr.ok = false; };

  // ---------- lançamento ----------
  /* aoParar (09/12, Yris): chamado pelo relógio da barra superior logo depois de parar o cronômetro — as horas já estão gravadas e a janela pede os detalhes.
     ap sem id serve de pré-preenchimento (ex.: lançar horas de um compromisso da agenda). */
  /* avulso (19/12, banco 0161): o cronômetro foi parado sem tarefa nem compromisso; o banco já criou a tarefa (em andamento, da própria pessoa)
     e ligou as horas a ela. A janela pede o que foi feito e leva título, cliente e processo para a tarefa. */
  function lancar({ ap, tarefa, data, aoParar, avulso } = {}) {
    if (!H.ok) { carregarBase().then(() => lancar({ ap, tarefa, data, aoParar, avulso })); return; }
    const v3 = tsV3();
    const a = ap || {}; const m = meu();
    const colab = gestor() ? selColab(a.colaborador_id || H.sem.colab || m?.id) : null;
    const dt = inp("date", a.data || data || hoje()), ini = inp("time", a.inicio ? a.inicio.slice(0, 5) : ""), fim = inp("time", a.fim ? a.fim.slice(0, 5) : ""), hr = el("input", { type: "hidden", id: "h-hr", value: a.horas || "" });   /* 11/12: o tempo deixou de ser digitado em fração de hora; vem da faixa início → fim (ver "faixa de tempo" abaixo) */
    const cli = selCliente(a.cliente_id || tarefa?.cliente_id), tar = sel({ "": "— sem tarefa —" }, ""), proc = sel({ "": "— sem processo —" }, ""), ativ = null; /* 19/12: o campo Atividade saiu da janela */
    const cobr = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }); cobr.checked = a.id ? !!a.cobravel : (H.ativ.find((x) => x.codigo === (a.tipo_atividade || ""))?.cobravel_padrao ?? true);
    /* 19/12 (sócia + controladoria, reunião de 17/12) — janela de horas:
       - obrigatórios: cliente, início e fim, o que foi feito (lista) e descrição; sem eles o lançamento não grava;
       - "É de processo?" tem de ser respondido; com "Sim", escolhe-se o processo (já filtrado pelo cliente); com "Não", o campo some;
       - o campo Atividade saiu (repetia "o que foi feito"); a atividade que um lançamento antigo já tem é mantida.
       Trabalho interno do escritório vai no cliente interno (Neves Pádua), se ele existir no cadastro. */
    const clienteInterno = () => (S.clientes || []).find((c) => (window.PP_CLIENTE_INTERNO || ((x) => /^neves\s+p[aá]dua/i.test(String(x.nome || "").trim())))(c));
    let eProc = (a.processo_id || tarefa?.processo_id) ? "sim" : (a.id && !aoParar ? "nao" : null);
    const rSim = el("input", { type: "radio", name: "h-eproc", id: "h-eproc-sim", value: "sim", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }), rNao = el("input", { type: "radio", name: "h-eproc", id: "h-eproc-nao", value: "nao", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" });
    rSim.checked = eProc === "sim"; rNao.checked = eProc === "nao";
    const procCampo = el("div", { class: "f", id: "h-proc-campo" }, el("label", { for: "h-proc" }, "Processo"), proc);
    const pintarProc = () => { procCampo.style.display = eProc === "sim" ? "" : "none"; };
    rSim.onchange = rNao.onchange = () => { eProc = rSim.checked ? "sim" : rNao.checked ? "nao" : null; if (eProc !== "sim") proc.value = ""; pintarProc(); };
    const rot = (i, t) => el("label", { for: i.id, style: "display:inline-flex;align-items:center;gap:6px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);cursor:pointer;min-height:38px;margin-right:16px" }, i, t);
    const eProcWrap = el("div", { class: "f", role: "radiogroup", "aria-labelledby": "h-eproc-rot" }, el("label", { id: "h-eproc-rot" }, "É de processo?"), el("div", {}, rot(rSim, "Sim"), rot(rNao, "Não")));
    /* 10/12/2026 (pedido da equipe): "o que foi feito" deixa de ser texto livre e passa a ser escolhido na lista de tarefas padrão
       (Configurações › Tipos de tarefa), a mesma do título das tarefas. O que for específico vai no campo "Descrição" (obrigatório desde 19/12), logo
       abaixo. No lançamento fica "Tarefa — descrição — com quem participou", como texto, sem mudar o banco. Lançamentos antigos, com
       texto livre, continuam abrindo e podem ser salvos como estão; ao mudar o texto, vale a lista. */
    const descOrig = String(a.descricao || tarefa?.titulo || "");
    const desc = inp("text", descOrig, { placeholder: "Escolha na lista" }); desc.id = "h-desc";
    const det = inp("text", "", { placeholder: "O que for específico deste lançamento" });
    const descCampo = window.PP_TIPOS_TAREFA?.campo ? window.PP_TIPOS_TAREFA.campo(desc) : desc;
    const descBloco = el("div", { class: "f full" }, el("label", { for: "h-desc" }, "O que foi feito"), descCampo, el("div", { class: "help" }, "Escolha na lista de tarefas padrão. Aparece no relatório ao cliente."));
    /* lançamento antigo que já começa por uma tarefa da lista ("Tarefa — detalhe"): cada parte volta para o seu campo */
    if (a.id && a.descricao) window.PP_TIPOS_TAREFA?.tipos?.().then((ls) => { if (desc.value !== descOrig || det.value) return; const o = descOrig.toLowerCase();
      const n = (ls || []).map((t) => t.nome).sort((x, y) => y.length - x.length).find((x) => o.startsWith(x.toLowerCase() + " — ")); if (n) { desc.value = n; det.value = descOrig.slice(n.length + 3); } }).catch(() => {});
    const fre = sel({ "": "— automática (pela tarefa / processo) —", estrategico: "Estratégico / Consultivo", juridico: "Jurídico / Contencioso", negocial: "Negocial / Acordos" }, a.frente || "");
    /* 11/12/2026 (pedido da equipe) — faixa de tempo: a pessoa informa o horário de início e o de fim (11:00 → 11:15) e o sistema
       calcula a duração; não se digita mais "0,25". Parou o cronômetro: a faixa já vem preenchida (terminou agora, começou há tanto
       tempo). Lançamento antigo sem horário: mostra a duração que tem e só muda se a pessoa informar a faixa. O banco não muda:
       continuam gravados início, fim e horas (agora com a duração exata em minutos, antes arredondada de 3 em 3). */
    const minutos = () => { if (!ini.value || !fim.value) return null; const [h1, m1] = ini.value.split(":").map(Number), [h2, m2] = fim.value.split(":").map(Number); return (h2 * 60 + m2) - (h1 * 60 + m1); };
    const dur = el("div", { class: "help", id: "h-dur", "aria-live": "polite" });
    const pintarDur = () => { const mi = minutos(); dur.textContent = mi != null && mi > 0 ? "Duração: " + hFmt(mi / 60) + "." : mi != null ? "O fim precisa ser depois do início." : (+hr.value > 0 ? "Lançado: " + hFmt(+hr.value) + ". Informe início e fim para alterar." : "Ex.: 11:00 → 11:15."); };
    const calc = () => { const mi = minutos(); if (mi != null && mi > 0) hr.value = (Math.round(mi / 60 * 100) / 100).toFixed(2); pintarDur(); }; ini.onchange = fim.onchange = ini.oninput = fim.oninput = calc;
    if (aoParar && !ini.value && !fim.value && +a.horas > 0) { const f2 = new Date(), i2 = new Date(f2.getTime() - Math.round(+a.horas * 60) * 60000), hm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); if (i2.getDate() === f2.getDate()) { ini.value = hm(i2); fim.value = hm(f2); } }
    if (!a.id && !a.horas) calc(); else pintarDur();
    const part = (aoParar || !a.id) ? inp("text", "", { placeholder: "Ex.: Dr. Luiz, o cliente" }) : null;
    let blocoMaisTS = null;
    const vincular = () => { const cid = cli.value; const selT = a.tarefa_id || tarefa?.id; const ts = (window.PP_TAREFAS?.lista?.() || []).filter((t) => (!cid || t.cliente_id === cid) && (t.status === "aberta" || t.status === "em_andamento" || t.id === selT));
      tar.replaceChildren(el("option", { value: "" }, "— sem tarefa —"), ...ts.map((t) => el("option", { value: t.id, selected: t.id === selT ? "" : null }, t.titulo)));
      /* a tarefa do lançamento pode não estar na lista carregada (concluída, de outra pessoa, recém-criada pelo cronômetro): continua ligada */
      if (selT && !ts.some((t) => t.id === selT)) tar.append(el("option", { value: selT, selected: "" }, a.tarefa_titulo || tarefa?.titulo || "Tarefa deste lançamento"));
      const selP = a.processo_id || tarefa?.processo_id; proc.replaceChildren(el("option", { value: "" }, "— escolha o processo —"), ...H.procs.filter((p) => !cid || p.cliente_id === cid || p.id === selP).map((p) => el("option", { value: p.id, selected: p.id === selP ? "" : null }, (p.numero_cnj || "s/ nº") + (p.tipo_acao ? " · " + p.tipo_acao : "")))); blocoMaisTS?.atualizarContador?.(); };
    cli.onchange = vincular; vincular(); proc.id = "h-proc"; pintarProc();
    ini.id = "h-ini"; fim.id = "h-fim"; ini.setAttribute("aria-label", "Início"); fim.setAttribute("aria-label", "Fim");
    const horarioWrap = el("div", { class: "f np-ts-faixa" }, el("label", { for: "h-ini" }, "Horário (início → fim)"), el("div", { class: v3 ? "np-ts-tempo-wrap" : "", style: v3 ? "" : "display:flex;gap:6px;align-items:center" }, ini, el("span", { class: "note", "aria-hidden": "true" }, "→"), fim), hr, dur);
    const cobrWrap = el("div", { class: "f", style: "justify-content:center" }, el("label", { style: "display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);cursor:pointer;min-height:38px" }, cobr, "Cobrável (entra no relatório ao cliente)"));
    let body;
    if (v3) {
      blocoMaisTS = NPUI.maisCampos("Mais detalhes do lançamento", [
        field("h-data", "Data", dt),
        cobrWrap,
        avulso ? null : field("h-tar", "Tarefa", tar),
        field("h-fre", "Frente de trabalho", fre, "Vazio = o sistema deduz pela tarefa/processo."),
        colab ? field("h-colab", "Colaborador", colab) : null
      ].filter(Boolean), { contador: "auto" });
      body = el("div", { class: "form" },
        a.obs_gestor && a.status === "correcao" ? el("div", { class: "f full", style: "color:var(--np-crit)" }, "Gestor pediu correção: " + a.obs_gestor) : null,
        field("h-cli", "Cliente", cli, clienteInterno() ? "Trabalho interno do escritório: escolha " + clienteInterno().nome + "." : null),
        horarioWrap,
        eProcWrap, procCampo,
        descBloco,
        el("div", { class: "f full" }, field("h-det", "Descrição", det, "Obrigatória. Vai para o relatório ao cliente.")),
        blocoMaisTS
      );
    } else {
      body = el("div", { class: "form" }, colab ? field("h-colab", "Colaborador", colab) : null, field("h-data", "Data", dt),
        horarioWrap,
        cobrWrap,
        field("h-cli", "Cliente", cli), eProcWrap, procCampo, field("h-tar", "Tarefa", tar), field("h-fre", "Frente de trabalho", fre, "Em que divisão do serviço ao cliente essa hora entra. Vazio = o sistema deduz."), descBloco, el("div", { class: "f full" }, field("h-det", "Descrição", det, "Obrigatória. Vai para o relatório ao cliente.")),
        a.obs_gestor && a.status === "correcao" ? el("div", { class: "f full", style: "color:var(--crit)" }, "Gestor pediu correção: " + a.obs_gestor) : null);
    }
    if (part) body.insertBefore(el("div", { class: "f full" }, field("h-part", "Quem participou (opcional)", part, "Entra no fim da descrição.")), blocoMaisTS || null);
    if (aoParar) { body.prepend(el("div", { class: "f full np-ts-sub", id: "h-parou" }, avulso
      ? `Cronômetro parado: ${hFmt(a.horas)} em ${fmt(a.data)}. As horas já estão gravadas e viraram uma tarefa no seu Hoje. Diga o que foi feito${PP.controladoria ? "." : "; quando você concluir a tarefa, as horas sobem para aprovação."}`
      : `Cronômetro parado: ${hFmt(a.horas)} em ${fmt(a.data)}. As horas já estão gravadas; complete os detalhes.`)); }
    const extra = a.id ? el("button", { class: "btn danger", onclick: () => { npConfirmar({ titulo: "Excluir lançamento de horas?", mensagem: `Remover o lançamento de ${hFmt(a.horas)} em ${fmt(a.data)}?`, confirmar: "Excluir lançamento", perigo: true, onSim: async () => { const { error } = await SB.from("apontamentos_horas").delete().eq("id", a.id); $("#modalHost").replaceChildren(); toast(error ? "Não foi possível excluir" : "Excluído"); inval(); render(); } }); } }, "Excluir") : null;
    modal(aoParar ? "O que foi feito?" : a.id ? "Editar lançamento" : "Lançar horas", body, async () => {
      /* a conferência segue a ordem dos campos na janela: cliente, processo, o que foi feito, descrição, horário */
      if (!cli.value) { const ci = clienteInterno(); const e = new Error("Escolha o cliente." + (ci ? " Trabalho interno do escritório vai em " + ci.nome + "." : "")); e.campo = cli; throw e; }
      if (!eProc) { const e = new Error("Diga se o trabalho é de processo: Sim ou Não"); e.campo = rSim; throw e; }
      if (eProc === "sim" && !proc.value) { const e = new Error("Escolha o processo. Se não for de processo, marque Não."); e.campo = proc; throw e; }
      if (!desc.value.trim()) { const e = new Error("Escolha na lista o que foi feito"); e.campo = desc; throw e; }
      /* vale a lista de tarefas padrão; passam também o texto que o lançamento já tinha e o título da tarefa de origem */
      const normT = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      const tiposTT = await (window.PP_TIPOS_TAREFA?.tipos?.() || Promise.resolve([])).catch(() => []);
      const vDesc = desc.value.trim(), daLista = (tiposTT || []).find((t) => normT(t.nome) === normT(vDesc));
      if (vDesc && !daLista && (tiposTT || []).length && normT(vDesc) !== normT(descOrig) && normT(vDesc) !== normT(tarefa?.titulo)) { const e = new Error("Escolha na lista o que foi feito. O que for específico vai na Descrição."); e.campo = desc; throw e; }
      const oQue = daLista ? daLista.nome : vDesc;
      if (!det.value.trim()) { const e = new Error("Escreva a descrição do que foi feito"); e.campo = det; throw e; }
      const cid = colab ? colab.value : (a.colaborador_id || m?.id);
      if (!cid) { const e = new Error("Seu usuário não está vinculado a um colaborador. Peça ao administrador para salvar seu perfil na aba Usuários."); if (colab) e.campo = colab; throw e; }
      { const mi = minutos();
        if (mi == null && (ini.value || fim.value)) { const e = new Error("Informe o início e o fim"); e.campo = ini.value ? fim : ini; throw e; }
        if (mi != null && mi <= 0) { const e = new Error("O fim precisa ser depois do início. Se passou da meia-noite, faça dois lançamentos."); e.campo = fim; throw e; }
        if (mi == null && !(a.id && +hr.value > 0)) { const e = new Error("Informe o horário de início e de fim"); e.campo = ini; throw e; }
        if (mi != null && !(a.id && ini.value === (a.inicio || "").slice(0, 5) && fim.value === (a.fim || "").slice(0, 5) && +a.horas > 0)) hr.value = (Math.round(mi / 60 * 100) / 100).toFixed(2); }
      if (!(+hr.value > 0)) { const e = new Error("Informe o horário de início e de fim"); e.campo = ini; throw e; }
      const row = { colaborador_id: cid, data: dt.value, horas: +hr.value, inicio: ini.value || null, fim: fim.value || null, cliente_id: cli.value || null, tarefa_id: avulso ? a.tarefa_id : (tar.value || null), processo_id: eProc === "sim" ? (proc.value || null) : null, tipo_atividade: a.tipo_atividade || null, cobravel: cobr.checked, descricao: [oQue, det.value.trim(), part && part.value.trim() ? "com " + part.value.trim() : null].filter(Boolean).join(" — ") || null, frente: fre.value || null };
      const { error } = a.id ? await SB.from("apontamentos_horas").update(row).eq("id", a.id) : await SB.from("apontamentos_horas").insert(row);
      if (error) throw new Error(error.code === "42501" ? "Você só pode lançar horas em seu próprio nome" : error.message || "Não foi possível salvar");
      if (avulso && a.tarefa_id) {
        const { error: eT } = await SB.from("tarefas").update({ titulo: oQue || "Trabalho avulso (a detalhar)", cliente_id: cli.value || null, processo_id: eProc === "sim" ? (proc.value || null) : null, descricao: det.value.trim() || null }).eq("id", a.tarefa_id);
        toast(eT ? "Horas gravadas. A tarefa ficou sem os detalhes: abra-a no seu Hoje para completar." : PP.controladoria ? "Tarefa criada no seu Hoje." : "Tarefa criada no seu Hoje. As horas sobem para aprovação quando você concluir a tarefa.");
      } else toast("Horas lançadas");
      inval(); render();
    }, extra, { confirmar: aoParar ? "Gravar detalhes" : a.id ? "Salvar lançamento" : "Lançar horas" });
  }

  // ---------- cronômetro ----------
  function cardCronometro() {
    const m = meu(); if (!m) return null;
    if (H.cron) {
      const c = H.cron; const t = el("b", { style: "font-size:22px;font-variant-numeric:tabular-nums" }, "00:00");
      const tick = () => { const s = Math.max(0, Math.floor((Date.now() - new Date(c.inicio).getTime()) / 1000)); t.textContent = `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }; tick(); clearInterval(H.cronT); H.cronT = setInterval(tick, 1000);
      const desc = inp("text", c.descricao || "", { placeholder: "O que você está fazendo?", style: "flex:1;min-width:200px" });
      return el("div", { class: "card", style: "padding:12px 16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;border-color:var(--gold)" }, el("span", { class: "pill e2" }, "● rodando"), t,
        el("span", { class: "note" }, [c.cliente_id ? S.clientes.find((x) => x.id === c.cliente_id)?.nome : null, ativNome(c.tipo_atividade)].filter(Boolean).join(" · ")), desc,
        el("button", { class: "btn primary", onclick: async () => { try { await pararEDetalhar({ descricao: desc.value.trim() || null }); } catch (err) { toast(err.message); return; } render(); } }, "■ Parar e gravar"),
        el("button", { class: "btn", onclick: () => { npConfirmar({ titulo: "Descartar cronômetro?", mensagem: "O tempo decorrido neste cronômetro será descartado sem gerar apontamento de horas.", confirmar: "Descartar tempo", perigo: true, onSim: async () => { const { error } = await SB.rpc("ts_cronometro_parar", { p_descartar: true }); if (error) throw error; clearInterval(H.cronT); H.cron = null; render(); } }); } }, "Descartar"));
    }
    return el("div", { class: "card", style: "padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap" }, el("b", {}, "Cronômetro"), el("span", { class: "note" }, "Inicie ao começar uma atividade; ao parar, o lançamento é criado com início e fim."), el("button", { class: "btn", onclick: () => iniciarCron() }, "▶ Iniciar"));
  }
  function iniciarCron({ tarefa } = {}) {
    const v3 = tsV3();
    const cli = selCliente(tarefa?.cliente_id), desc = inp("text", tarefa?.titulo || "", { placeholder: "Opcional" }), proc = sel({ "": "— sem processo —" }, ""), tar = sel({ "": "— sem tarefa —" }, "");
    const vincular = () => { const cid = cli.value; proc.replaceChildren(el("option", { value: "" }, "— sem processo —"), ...H.procs.filter((p) => !cid || p.cliente_id === cid).map((p) => el("option", { value: p.id, selected: p.id === tarefa?.processo_id ? "" : null }, p.numero_cnj || "s/ nº")));
      const ts = (window.PP_TAREFAS?.lista?.() || []).filter((t) => (!cid || t.cliente_id === cid) && (t.status === "aberta" || t.status === "em_andamento")); tar.replaceChildren(el("option", { value: "" }, "— sem tarefa —"), ...ts.map((t) => el("option", { value: t.id, selected: t.id === tarefa?.id ? "" : null }, t.titulo))); }; cli.onchange = vincular; vincular();
    const body = v3
      ? el("div", { class: "form" },
        field("c-cli", "Cliente", cli), el("div", { class: "f full" }, field("c-desc", "Descrição", desc)),
        NPUI.maisCampos("Processo e tarefa", [field("c-proc", "Processo", proc), field("c-tar", "Tarefa", tar)], { contador: "auto" }))
      : el("div", { class: "form" }, field("c-cli", "Cliente", cli), field("c-proc", "Processo", proc), field("c-tar", "Tarefa", tar), el("div", { class: "f full" }, field("c-desc", "Descrição", desc)));
    modal("Iniciar cronômetro", body, async () => {
      const { data, error } = await SB.rpc("ts_cronometro_iniciar", { p_cliente: cli.value || null, p_tarefa: tar.value || null, p_processo: proc.value || null, p_atividade: null, p_descricao: desc.value.trim() || null }); if (error) throw new Error(error.message);
      H.cron = data; S.tab = "horas"; H.aba = "semana"; render();
    }, null, { confirmar: "Iniciar cronômetro" });
    if (!v3) { const btn = $("#modalHost button.btn.primary"); if (btn) btn.textContent = "Iniciar"; }
  }

  // ---------- Minha semana ----------
  function renderSemana(v) {
    const s = semanaDe(H.sem.data); if (!H.sem.ok) { carregarSemana(); }
    const cron = cardCronometro(); if (cron) v.append(cron);
    const nav = el("div", { class: "actions", style: "justify-content:flex-start;align-items:center" },
      el("button", { class: "btn sm", onclick: () => { H.sem.data = addD(H.sem.data, -7); H.sem.ok = false; render(); } }, "‹"), el("b", {}, `${fmt(s.ini)} – ${fmt(s.fim)}`), el("button", { class: "btn sm", onclick: () => { H.sem.data = addD(H.sem.data, 7); H.sem.ok = false; render(); } }, "›"),
      el("button", { class: "btn sm", onclick: () => { H.sem.data = hoje(); H.sem.ok = false; render(); } }, "Hoje"),
      gestor() ? Object.assign(selColab(H.sem.colab), { onchange: (e) => { H.sem.colab = e.target.value || null; H.sem.ok = false; render(); } }) : el("span", { class: "note" }, meu()?.nome || "—"));
    const L = H.sem.lista, tot = L.reduce((x, a) => x + +a.horas, 0), cob = L.filter((a) => a.cobravel).reduce((x, a) => x + +a.horas, 0);
    const sec = el("section", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Semana"), el("span", { class: "note" }, `${hFmt(tot)} na semana · ${hFmt(cob)} cobráveis`)), nav);
    if (!H.sem.colab) sec.append(el("div", { class: "empty" }, "Seu usuário ainda não está vinculado a um colaborador. Peça ao administrador para salvar seu perfil na aba Usuários."));
    else if (!H.sem.ok) sec.append(el("div", { class: "note" }, "Carregando…"));
    else {
      const dias = [0, 1, 2, 3, 4, 5, 6].map((i) => addD(s.ini, i));
      const tb = el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Dia"), el("th", {}, "Horário"), el("th", {}, "Cliente / processo"), el("th", {}, "Atividade"), el("th", {}, "Descrição"), el("th", { class: "r" }, "Horas"), el("th", {}, "Status"), el("th", {}, ""))),
        el("tbody", {}, ...dias.flatMap((d) => { const ls = L.filter((a) => a.data === d); const t = ls.reduce((x, a) => x + +a.horas, 0);
          return [el("tr", { style: "background:var(--surface-2)" }, el("td", { colspan: 5 }, el("b", {}, new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })), d === hoje() ? el("span", { class: "pill e2", style: "margin-left:8px" }, "hoje") : null), el("td", { class: "r num" }, t ? hFmt(t) : ""), el("td", {}), el("td", {}, el("button", { class: "btn sm", onclick: () => lancar({ data: d }) }, "+"))),
            ...ls.map((a) => el("tr", {}, el("td", {}), el("td", { class: "note" }, a.inicio ? a.inicio.slice(0, 5) + (a.fim ? "–" + a.fim.slice(0, 5) : "") : "—"), el("td", {}, a.cliente_nome || "—", a.numero_cnj ? el("div", { class: "note" }, a.numero_cnj) : null),
              el("td", {}, a.atividade_nome, a.tarefa_titulo ? el("div", { class: "note" }, "Tarefa: " + a.tarefa_titulo) : null, a.cobravel ? null : el("div", { class: "note" }, "não cobrável")), el("td", { class: "note" }, a.descricao || ""), el("td", { class: "r num" }, hFmt(a.horas)),
              el("td", {}, el("span", { class: "pill " + STATUS[a.status][1], title: a.obs_gestor || "" }, STATUS[a.status][0])), el("td", {}, el("button", { class: "btn sm", onclick: () => lancar({ ap: a }) }, "Editar"))))]; })));
      sec.append(el("div", { class: "tbl" }, tb));
      const corr = L.filter((a) => a.status === "correcao"); if (corr.length) sec.append(el("div", { class: "note", style: "color:var(--crit);margin-top:6px" }, `${corr.length} lançamento(s) devolvido(s) pelo gestor — abra em Editar para ver a observação e corrigir.`));
    }
    v.append(sec);
  }

  // seletor múltiplo (todos / alguns / um) — botão que abre lista de caixas
  function multiSel(rotuloTodos, itens, selecionados, onChange) {
    const set = new Set(selecionados); const nomes = () => itens.filter((i) => set.has(i.id)).map((i) => i.nome);
    const btn = el("button", { class: "btn sm", style: "max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" });
    const rot = () => { const n = nomes(); btn.textContent = (n.length === 0 ? rotuloTodos : n.length === 1 ? n[0] : n.length <= 2 ? n.join(", ") : `${n.length} selecionados`) + " ▾"; }; rot();
    const wrap = el("div", { style: "position:relative;display:inline-block" }, btn); let pop = null;
    const fechar = () => { pop?.remove(); pop = null; document.removeEventListener("mousedown", fora); };
    const fora = (ev) => { if (!wrap.contains(ev.target)) { fechar(); onChange([...set]); } };
    btn.onclick = () => { if (pop) { fechar(); onChange([...set]); return; }
      const q = inp("search", "", { placeholder: "Buscar…", style: "width:100%;margin-bottom:6px" }); const lista = el("div", { style: "max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:2px" });
      const desenhar = () => { const ql = q.value.toLowerCase(); lista.replaceChildren(...itens.filter((i) => !ql || i.nome.toLowerCase().includes(ql)).map((i) => { const c = el("input", { type: "checkbox", style: "width:15px;height:15px;margin:0;accent-color:var(--gold)" }); c.checked = set.has(i.id); c.onchange = () => { if (c.checked) set.add(i.id); else set.delete(i.id); rot(); }; return el("label", { style: "display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer;padding:3px 4px" }, c, i.nome); })); }; q.oninput = desenhar; desenhar();
      pop = el("div", { class: "card", style: "position:absolute;z-index:50;top:calc(100% + 4px);left:0;min-width:280px;padding:10px;box-shadow:0 8px 24px rgba(0,0,0,.18)" }, q,
        el("div", { style: "display:flex;gap:6px;margin-bottom:6px" }, el("button", { class: "btn sm", onclick: () => { set.clear(); rot(); desenhar(); } }, "Todos"), el("button", { class: "btn sm", onclick: () => { itens.forEach((i) => set.add(i.id)); rot(); desenhar(); } }, "Marcar todos"), el("button", { class: "btn sm primary", style: "margin-left:auto", onclick: () => { fechar(); onChange([...set]); } }, "Aplicar")),
        lista, el("div", { class: "note", style: "margin-top:6px" }, "Nenhum marcado = todos."));
      wrap.append(pop); setTimeout(() => document.addEventListener("mousedown", fora), 0); q.focus(); };
    return wrap;
  }

  // ---------- Relatórios ----------
  function renderRel(v) {
    const r = H.rel; if (!r.ok) carregarRel();
    const ini = inp("date", r.ini), fim = inp("date", r.fim); const aplicar = () => { r.ini = ini.value; r.fim = fim.value; r.ok = false; render(); };
    const mes = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); r.ini = iso(d); d.setMonth(d.getMonth() + 1); d.setDate(0); r.fim = iso(d); r.ok = false; render(); };
    const fc = multiSel("Todos os colaboradores", H.colab.filter((c) => c.ativo !== false || r.colabs.includes(c.id)).map((c) => ({ id: c.id, nome: c.nome })), r.colabs, (ids) => { if (ids.join() === r.colabs.join()) return; r.colabs = ids; r.ok = false; render(); });
    const fcl = multiSel("Todos os clientes", [...S.clientes].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).map((c) => ({ id: c.id, nome: c.nome || c.id })), r.clis, (ids) => { if (ids.join() === r.clis.join()) return; r.clis = ids; r.ok = false; render(); });
    const fa = Object.assign(sel({ "": "Todas as atividades", ...Object.fromEntries(H.ativ.map((a) => [a.codigo, a.nome])) }, r.ativ), { onchange: (e) => { r.ativ = e.target.value; r.ok = false; render(); } });
    const fb = Object.assign(sel({ "": "Cobráveis e não", sim: "Só cobráveis", nao: "Só não cobráveis" }, r.cobr), { onchange: (e) => { r.cobr = e.target.value; r.ok = false; render(); } }), fs = Object.assign(sel({ "": "Qualquer status", aprovado: "Só aprovados", pendente: "Só pendentes", correcao: "Em correção" }, r.status), { onchange: (e) => { r.status = e.target.value; r.ok = false; render(); } });
    v.append(el("div", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Período e filtros"), el("div", { class: "actions" }, el("button", { class: "btn sm", onclick: () => mes(0) }, "Mês atual"), el("button", { class: "btn sm", onclick: () => mes(-1) }, "Mês anterior"))),
      el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;align-items:center" }, ini, el("span", { class: "note" }, "a"), fim, el("button", { class: "btn sm", onclick: aplicar }, "Aplicar"), fc, fcl, fa, fb, fs)));
    if (!r.ok) { v.append(el("div", { class: "note" }, "Carregando…")); return; }
    const L = r.lista, tot = L.reduce((x, a) => x + +a.horas, 0), cob = L.filter((a) => a.cobravel).reduce((x, a) => x + +a.horas, 0), val = L.reduce((x, a) => x + +a.valor, 0);
    const kpi = (l, v2, n) => el("div", { class: "card kpi" }, el("div", { class: "l" }, l), el("div", { class: "v" }, v2), n ? el("div", { class: "note" }, n) : null);
    v.append(el("div", { class: "kpis" }, kpi("Horas", hFmt(tot), `${L.length} lançamento(s)`), kpi("Cobráveis", hFmt(cob), tot ? Math.round(100 * cob / tot) + "% do total" : ""), (dinheiro() ? kpi("Valor (tabela/hora)", BRL2(val), "só cobráveis") : null), kpi("Pendentes de aprovação", String(L.filter((a) => a.status !== "aprovado").length))));
    const grupo = (chave, rotulo, extra) => { const m = new Map(); for (const a of L) { const k = a[chave] || "—"; const g = m.get(k) || { h: 0, c: 0, v: 0, n: 0 }; g.h += +a.horas; if (a.cobravel) g.c += +a.horas; g.v += +a.valor; g.n++; m.set(k, g); }
      const rows = [...m.entries()].sort((a, b) => b[1].h - a[1].h);
      return el("div", { class: "card section", style: "flex:1;min-width:300px" }, el("h2", {}, rotulo), el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, rotulo), el("th", { class: "r" }, "Horas"), el("th", { class: "r" }, "Cobráveis"), dinheiro() ? el("th", { class: "r" }, "Valor") : null, el("th", { class: "r" }, "%"), ...(extra ? extra.cab.map((h) => el("th", { class: "r" }, h)) : []))),
        el("tbody", {}, ...rows.map(([k, g]) => el("tr", {}, el("td", {}, k), el("td", { class: "r num" }, hFmt(g.h)), el("td", { class: "r num" }, hFmt(g.c)), el("td", { class: "r num" }, BRL2(g.v)), el("td", { class: "r num" }, tot ? Math.round(100 * g.h / tot) + "%" : "—"), ...(extra ? extra.cel(k, g) : []))), rows.length ? el("tr", {}, el("td", {}, el("b", {}, "Total")), el("td", { class: "r num" }, el("b", {}, hFmt(tot))), el("td", { class: "r num" }, el("b", {}, hFmt(cob))), el("td", { class: "r num" }, el("b", {}, BRL2(val))), el("td", {}), ...(extra ? extra.cab.map(() => el("td", {})) : [])) : el("tr", {}, el("td", { colspan: 5, class: "note" }, "Sem lançamentos")))))); };
    // cliente: horas × contratadas × honorário (do cadastro do cliente)
    const cliExtra = { cab: dinheiro() ? ["Contratadas/mês", "Saldo", "Honorário mensal", "R$/h efetivo"] : ["Contratadas/mês", "Saldo"], cel: (nome, g) => { const c = S.clientes.find((x) => x.nome === nome); const hc = c?.horas_contratadas_mes, hm = c?.honorario_mensal;
      return [el("td", { class: "r num" }, hc != null ? hFmt(hc) : "—"), el("td", { class: "r num", style: hc != null && hc - g.c < 0 ? "color:var(--crit);font-weight:600" : "" }, hc != null ? hFmt(hc - g.c) : "—"), el("td", { class: "r num" }, hm != null ? BRL2(hm) : "—"), el("td", { class: "r num" }, hm != null && g.c > 0 ? BRL2(hm / g.c) : "—")]; } };
    v.append(el("div", { style: "display:flex;gap:16px;flex-wrap:wrap" }, grupo("frente_nome", "Por frente de trabalho"), grupo("colaborador_nome", "Por colaborador"), grupo("atividade_nome", "Por atividade")));
    v.append(grupo("cliente_nome", "Por cliente", cliExtra));
    // por tarefa
    const mt = new Map(); for (const a of L) if (a.tarefa_id) { const g = mt.get(a.tarefa_id) || { t: a.tarefa_titulo, c: a.cliente_nome, f: a.frente_nome, p: a.numero_cnj, h: 0, n: 0, quem: new Set() }; g.h += +a.horas; g.n++; g.quem.add(a.colaborador_nome); mt.set(a.tarefa_id, g); }
    const rowsT = [...mt.entries()].sort((a, b) => b[1].h - a[1].h).slice(0, 100);
    v.append(el("div", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Por tarefa"), el("span", { class: "note" }, "tempo gasto em cada tarefa no período")), el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Tarefa"), el("th", {}, "Cliente"), el("th", {}, "Frente"), el("th", {}, "Processo"), el("th", {}, "Quem"), el("th", { class: "r" }, "Lançamentos"), el("th", { class: "r" }, "Horas"))),
      el("tbody", {}, ...(rowsT.length ? rowsT.map(([id, g]) => el("tr", {}, el("td", {}, el("a", { href: "#tarefas/" + id, onclick: (ev) => { ev.preventDefault(); window.PP_TAREFAS?.abrir(id); } }, g.t || "(sem título)")), el("td", {}, g.c || "—"), el("td", { class: "note" }, g.f || "—"), el("td", { class: "note" }, g.p || "—"), el("td", { class: "note" }, [...g.quem].join(", ")), el("td", { class: "r num" }, String(g.n)), el("td", { class: "r num" }, hFmt(g.h)))) : [el("tr", {}, el("td", { colspan: 7, class: "note" }, "Nenhum lançamento vinculado a tarefa"))]))))));
    // detalhado + exportar
    v.append(el("div", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Lançamentos"), el("div", { class: "actions" }, el("button", { class: "btn sm", onclick: () => exportarPlanilha(L) }, "Exportar Excel"), r.colabs.length ? el("button", { class: "btn sm primary", onclick: () => relatorioColaborador(L) }, r.colabs.length === 1 ? "Relatório do colaborador…" : "Relatório dos colaboradores…") : null, r.clis.length && dinheiro() ? el("button", { class: "btn sm primary", onclick: () => relatorioCliente() }, r.clis.length === 1 ? "Relatório para o cliente…" : "Relatório para os clientes…") : null, !r.colabs.length && !r.clis.length ? el("span", { class: "note" }, "Filtre por colaborador ou cliente para gerar o relatório imprimível") : null)),
      el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Data"), el("th", {}, "Colaborador"), el("th", {}, "Cliente"), el("th", {}, "Frente"), el("th", {}, "Processo"), el("th", {}, "Tarefa"), el("th", {}, "Atividade"), el("th", {}, "Descrição"), el("th", { class: "r" }, "Horas"), el("th", {}, "Cobrável"), el("th", {}, "Status"), el("th", {}, ""))),
        el("tbody", {}, ...L.slice(0, 500).map((a) => el("tr", {}, el("td", {}, fmt(a.data), a.inicio ? el("div", { class: "note" }, a.inicio.slice(0, 5) + (a.fim ? "–" + a.fim.slice(0, 5) : "")) : null), el("td", {}, a.colaborador_nome), el("td", {}, a.cliente_nome || "—"), el("td", { class: "note" }, a.frente_nome || "—"), el("td", { class: "note" }, a.numero_cnj ? el("a", { href: "#processos/" + a.processo_id, onclick: (ev) => { ev.preventDefault(); window.PP_PROCESSOS?.abrir?.(a.processo_id); } }, a.numero_cnj) : "—", a.pasta_codigo ? el("div", { class: "note" }, "Pasta " + a.pasta_codigo) : null), el("td", { class: "note" }, a.tarefa_titulo ? el("a", { href: "#tarefas/" + a.tarefa_id, onclick: (ev) => { ev.preventDefault(); window.PP_TAREFAS?.abrir(a.tarefa_id); } }, a.tarefa_titulo) : "—"), el("td", {}, a.atividade_nome), el("td", { class: "note" }, a.descricao || ""), el("td", { class: "r num" }, hFmt(a.horas)), el("td", {}, a.cobravel ? "sim" : "não"), el("td", {}, el("span", { class: "pill " + STATUS[a.status][1], title: a.obs_gestor || "" }, STATUS[a.status][0])), el("td", {}, gestor() || a.colaborador_id === meu()?.id ? el("button", { class: "btn sm", onclick: () => lancar({ ap: a }) }, "Editar") : null))))))));
  }
  /* 17/12 (sócia + controladoria): a exportação sai em planilha do Excel (.xlsx), com as colunas na mesma ordem do CSV anterior.
     "Horas" deixa de ser número fracionado (0,17) e vira duração em h:mm:ss, que o Excel soma. É o mesmo tempo que o sistema conta:
     vem da faixa início → fim quando ela bate com as horas gravadas; se não houver faixa (lançamentos antigos) ou ela divergir, vêm as
     horas gravadas, arredondadas ao minuto. Sai o que está filtrado: uma pessoa, várias ou toda a equipe. */
  const durSeg = (a) => { const s = (x) => { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(x || "")); return m ? +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0) : null; };
    const i = s(a.inicio), f = s(a.fim), h = (+a.horas || 0) * 3600; if (i != null && f != null && f > i && Math.abs(f - i - h) <= 60) return f - i; return Math.round(h / 60) * 60; };
  function exportarPlanilha(L) {
    if (!L.length) { toast("Nenhum lançamento com estes filtros para exportar"); return; }
    if (!window.PP_XLSX) { toast("Não foi possível montar a planilha. Atualize a página (Ctrl+F5) e tente de novo."); return; }
    const r = H.rel, ST = { pendente: "pendente", aprovado: "aprovado", correcao: "em correção", aguardando: "aguardando conclusão" };
    const cols = [{ t: "Data", k: "data", tipo: "data" }, { t: "Início", k: "inicio", tipo: "hora" }, { t: "Fim", k: "fim", tipo: "hora" }, { t: "Colaborador", k: "colaborador_nome", larg: 24 }, { t: "Cliente", k: "cliente_nome", larg: 34 },
      { t: "Frente", k: "frente_nome", larg: 20 }, { t: "Processo", k: "numero_cnj", larg: 27 }, { t: "Pasta", k: "pasta_codigo", larg: 10 }, { t: "Tarefa", k: "tarefa_titulo", larg: 34 }, { t: "Atividade", k: "atividade_nome", larg: 22 },
      { t: "Descrição", k: "descricao", larg: 60 }, { t: "Horas", k: "horas", tipo: "dur", f: (_, a) => durSeg(a) }, { t: "Cobrável", k: "cobravel", larg: 10, f: (v) => v ? "sim" : "não" },
      ...(dinheiro() ? [{ t: "Valor/hora", k: "valor_hora", tipo: "moeda" }, { t: "Valor", k: "valor", tipo: "moeda" }] : []), { t: "Status", k: "status", larg: 13, f: (v) => ST[v] || v || "" }];
    const quem = r.colabs.length === 1 ? PP_XLSX.slug(H.colab.find((c) => c.id === r.colabs[0])?.nome || "pessoa") : r.colabs.length ? r.colabs.length + "-pessoas" : "toda-a-equipe";
    PP_XLSX.baixar(`horas-${quem}-${r.ini}-a-${r.fim}`, [{ aba: "Horas", cols, linhas: L }]);
    toast(`Planilha com ${L.length} lançamento(s) de ${r.colabs.length === 1 ? "1 pessoa" : r.colabs.length ? r.colabs.length + " pessoas" : "toda a equipe"}`);
  }
  // relatório imprimível para o cliente (só cobráveis, agrupado por dia)
  function relatorioCliente() {
    const r = H.rel; const cli = selCliente(r.clis[0] || "", "— escolha o cliente —"), ini = inp("date", r.ini), fim = inp("date", r.fim), mostrarValor = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }), mostrarQuem = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }); mostrarQuem.checked = true;
    const body = el("div", { class: "form" }, field("rc-cli", "Cliente", cli), field("rc-ini", "De", ini), field("rc-fim", "Até", fim), el("div", { class: "f full note" }, "Entram só os lançamentos cobráveis. Abre em uma nova aba pronta para imprimir / salvar em PDF."),
      el("div", { class: "f" }, el("label", { style: "display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);cursor:pointer;min-height:38px" }, mostrarQuem, "Mostrar quem executou")), el("div", { class: "f" }, el("label", { style: "display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);cursor:pointer;min-height:38px" }, mostrarValor, "Mostrar valor por hora e total")));
    modal("Relatório de horas para o cliente", body, async () => {
      if (!cli.value) { const e = new Error("Escolha o cliente"); e.campo = cli; throw e; }
      const { data, error } = await SB.from("v_apontamentos").select("*").eq("cliente_id", cli.value).eq("cobravel", true).gte("data", ini.value).lte("data", fim.value).order("data").order("inicio", { nullsFirst: true }); if (error) throw new Error(error.message);
      const L = data || []; if (!L.length) throw new Error("Sem lançamentos cobráveis nesse período");
      const c = S.clientes.find((x) => x.id === cli.value); const tot = L.reduce((x, a) => x + +a.horas, 0), val = L.reduce((x, a) => x + +a.valor, 0);
      const e = (s) => String(s ?? "").replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
      const linhas = L.map((a) => `<tr><td>${fmt(a.data)}</td>${mostrarQuem.checked ? `<td>${e(a.colaborador_nome)}</td>` : ""}<td>${e(a.frente_nome || "")}</td><td>${e(a.numero_cnj || "")}${a.pasta_codigo ? `<div class=n>Pasta ${e(a.pasta_codigo)}</div>` : ""}</td><td>${e(a.tarefa_titulo || "")}</td><td>${e(a.atividade_nome)}</td><td>${e(a.descricao || "")}</td><td class=r>${hFmt(a.horas)}</td>${mostrarValor.checked ? `<td class=r>${BRL2(a.valor)}</td>` : ""}</tr>`).join("");
      const pf = new Map(); for (const a of L) { const k = a.frente_nome || "Sem frente"; pf.set(k, (pf.get(k) || 0) + +a.horas); }
      const resumoFrente = `<table style="width:auto;min-width:360px;margin-bottom:18px"><thead><tr><th>Frente de trabalho</th><th class=r>Horas</th><th class=r>%</th></tr></thead><tbody>${[...pf.entries()].sort((x, y) => y[1] - x[1]).map(([k, h]) => `<tr><td>${e(k)}</td><td class=r>${hFmt(h)}</td><td class=r>${tot ? Math.round(100 * h / tot) : 0}%</td></tr>`).join("")}</tbody></table>`;
      const html = `<!doctype html><html lang=pt-BR><head><meta charset=utf-8><title>Relatório de horas — ${e(c?.nome)}</title><style>
        body{font-family:Georgia,serif;color:#0C1F38;margin:32px 40px;font-size:13px}h1{font-size:20px;margin:0 0 2px;color:#0C1F38}h2{font-size:12px;font-weight:400;color:#555;margin:0 0 20px;font-family:Arial,sans-serif}
        .cab{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #B8964A;padding-bottom:12px;margin-bottom:18px}.marca{font-size:16px;font-weight:700;letter-spacing:.04em}.marca small{display:block;font-family:Arial,sans-serif;font-weight:400;font-size:11px;color:#555;letter-spacing:0}
        table{width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:12px}th{text-align:left;background:#0C1F38;color:#fff;padding:7px 8px;font-weight:600}td{padding:7px 8px;border-bottom:1px solid #e4e4e4;vertical-align:top}.r{text-align:right;white-space:nowrap}.n{color:#666;font-size:11px}
        tfoot td{font-weight:700;border-top:2px solid #B8964A;border-bottom:0}.rod{margin-top:28px;font-family:Arial,sans-serif;font-size:11px;color:#666}@media print{body{margin:16mm 14mm}}</style></head><body>
        <div class=cab><div class=marca>NEVES PÁDUA ADVOCACIA<small>OAB/SP 488.803 · Relatório de horas trabalhadas</small></div><div style="text-align:right;font-family:Arial,sans-serif;font-size:12px"><b>${e(c?.nome)}</b><br>Período: ${fmt(ini.value)} a ${fmt(fim.value)}<br>Emitido em ${new Date().toLocaleDateString("pt-BR")}</div></div>
        <h1>Horas dedicadas ao cliente</h1><h2>${L.length} atividade(s) registradas no período</h2>
        ${resumoFrente}
        <table><thead><tr><th>Data</th>${mostrarQuem.checked ? "<th>Profissional</th>" : ""}<th>Frente</th><th>Processo</th><th>Tarefa</th><th>Atividade</th><th>Descrição</th><th class=r>Horas</th>${mostrarValor.checked ? "<th class=r>Valor</th>" : ""}</tr></thead><tbody>${linhas}</tbody>
        <tfoot><tr><td colspan=${6 + (mostrarQuem.checked ? 1 : 0)}>Total</td><td class=r>${hFmt(tot)}</td>${mostrarValor.checked ? `<td class=r>${BRL2(val)}</td>` : ""}</tr></tfoot></table>
        <div class=rod>Horas registradas no sistema interno do escritório. ${mostrarValor.checked ? "Valores calculados pela tabela de honorários por hora vinculada ao contrato." : ""}</div>
        <script>setTimeout(()=>window.print(),400)</script></body></html>`;
      const w = window.open("", "_blank"); if (!w) throw new Error("O navegador bloqueou a janela — permita pop-ups para este site"); w.document.write(html); w.document.close();
    }, null, { confirmar: "Gerar relatório" });
    if (!tsV3()) { const btn = $("#modalHost button.btn.primary"); if (btn) btn.textContent = "Gerar"; }
  }

  // relatório imprimível do(s) colaborador(es): resumo, por cliente, por atividade, lançamentos
  function relatorioColaborador(L) {
    const r = H.rel; const porColab = new Map(); for (const a of L) { const g = porColab.get(a.colaborador_id) || { nome: a.colaborador_nome, lista: [] }; g.lista.push(a); porColab.set(a.colaborador_id, g); }
    for (const id of r.colabs) if (!porColab.has(id)) porColab.set(id, { nome: H.colab.find((c) => c.id === id)?.nome || "—", lista: [] });
    const e = (s) => String(s ?? "").replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
    const agr = (lista, chave) => { const m = new Map(); for (const a of lista) { const k = a[chave] || "—"; const g = m.get(k) || { h: 0, c: 0, n: 0 }; g.h += +a.horas; if (a.cobravel) g.c += +a.horas; g.n++; m.set(k, g); } return [...m.entries()].sort((x, y) => y[1].h - x[1].h); };
    const tabela = (titulo, rows, tot) => `<h3>${titulo}</h3><table><thead><tr><th>${titulo.replace("Por ", "")}</th><th class=r>Lanç.</th><th class=r>Horas</th><th class=r>Cobráveis</th><th class=r>%</th></tr></thead><tbody>${rows.map(([k, g]) => `<tr><td>${e(k)}</td><td class=r>${g.n}</td><td class=r>${hFmt(g.h)}</td><td class=r>${hFmt(g.c)}</td><td class=r>${tot ? Math.round(100 * g.h / tot) : 0}%</td></tr>`).join("") || "<tr><td colspan=5 class=n>Sem lançamentos</td></tr>"}</tbody></table>`;
    const blocos = [...porColab.values()].sort((a, b) => a.nome.localeCompare(b.nome)).map((g) => { const tot = g.lista.reduce((x, a) => x + +a.horas, 0), cob = g.lista.filter((a) => a.cobravel).reduce((x, a) => x + +a.horas, 0), dias = new Set(g.lista.map((a) => a.data)).size, pend = g.lista.filter((a) => a.status !== "aprovado").length;
      return `<section class=colab><h1>${e(g.nome)}</h1><div class=kpis><div><b>${hFmt(tot)}</b><span>horas no período</span></div><div><b>${hFmt(cob)}</b><span>cobráveis (${tot ? Math.round(100 * cob / tot) : 0}%)</span></div><div><b>${hFmt(tot - cob)}</b><span>não cobráveis</span></div><div><b>${dias}</b><span>dias com lançamento</span></div><div><b>${dias ? hFmt(tot / dias) : "—"}</b><span>média por dia</span></div><div><b>${g.lista.length}</b><span>lançamentos${pend ? ` · ${pend} pendente(s)` : ""}</span></div></div>
        <div class=duas>${tabela("Por frente de trabalho", agr(g.lista, "frente_nome"), tot)}${tabela("Por cliente", agr(g.lista, "cliente_nome"), tot)}</div><div class=duas>${tabela("Por atividade", agr(g.lista, "atividade_nome"), tot)}${tabela("Por tarefa", agr(g.lista, "tarefa_titulo"), tot)}</div>
        <h3>Lançamentos</h3><table><thead><tr><th>Data</th><th>Cliente</th><th>Frente</th><th>Processo</th><th>Tarefa</th><th>Atividade</th><th>Descrição</th><th class=r>Horas</th><th>Cobr.</th><th>Status</th></tr></thead><tbody>${g.lista.map((a) => `<tr><td>${fmt(a.data)}${a.inicio ? `<div class=n>${a.inicio.slice(0, 5)}${a.fim ? "–" + a.fim.slice(0, 5) : ""}</div>` : ""}</td><td>${e(a.cliente_nome || "—")}</td><td>${e(a.frente_nome || "—")}</td><td>${e(a.numero_cnj || "—")}${a.pasta_codigo ? `<div class=n>Pasta ${e(a.pasta_codigo)}</div>` : ""}</td><td>${e(a.tarefa_titulo || "—")}</td><td>${e(a.atividade_nome)}</td><td>${e(a.descricao || "")}</td><td class=r>${hFmt(a.horas)}</td><td>${a.cobravel ? "sim" : "não"}</td><td>${STATUS[a.status][0]}</td></tr>`).join("") || "<tr><td colspan=10 class=n>Sem lançamentos</td></tr>"}</tbody></table></section>`; }).join("");
    const html = `<!doctype html><html lang=pt-BR><head><meta charset=utf-8><title>Relatório de horas por colaborador</title><style>
      body{font-family:Georgia,serif;color:#0C1F38;margin:32px 40px;font-size:13px}h1{font-size:20px;margin:0 0 10px}h3{font-family:Arial,sans-serif;font-size:13px;margin:16px 0 6px;color:#0C1F38}
      .cab{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #B8964A;padding-bottom:12px;margin-bottom:18px}.marca{font-size:16px;font-weight:700;letter-spacing:.04em}.marca small{display:block;font-family:Arial,sans-serif;font-weight:400;font-size:11px;color:#555;letter-spacing:0}
      .kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;font-family:Arial,sans-serif}.kpis div{border:1px solid #e4e4e4;border-radius:8px;padding:8px 10px}.kpis b{display:block;font-size:17px}.kpis span{font-size:11px;color:#666}
      .duas{display:grid;grid-template-columns:1fr 1fr;gap:16px}table{width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:11.5px}th{text-align:left;background:#0C1F38;color:#fff;padding:6px 8px;font-weight:600}td{padding:5px 8px;border-bottom:1px solid #e4e4e4;vertical-align:top}.r{text-align:right;white-space:nowrap}.n{color:#666;font-size:10.5px}
      section.colab{page-break-after:always}section.colab:last-child{page-break-after:auto}.rod{margin-top:24px;font-family:Arial,sans-serif;font-size:11px;color:#666}@media print{body{margin:14mm 12mm}}</style></head><body>
      <div class=cab><div class=marca>NEVES PÁDUA ADVOCACIA<small>Relatório de horas por colaborador · uso interno</small></div><div style="text-align:right;font-family:Arial,sans-serif;font-size:12px">Período: ${fmt(r.ini)} a ${fmt(r.fim)}<br>Emitido em ${new Date().toLocaleDateString("pt-BR")}${r.clis.length ? "<br>Filtro de clientes aplicado" : ""}${r.ativ || r.cobr || r.status ? "<br>Outros filtros aplicados" : ""}</div></div>
      ${blocos}<div class=rod>Gerado pelo sistema interno. Horas pendentes de aprovação estão incluídas e marcadas na coluna Status.</div><script>setTimeout(()=>window.print(),400)</script></body></html>`;
    const w = window.open("", "_blank"); if (!w) { toast("O navegador bloqueou a janela — permita pop-ups para este site"); return; } w.document.write(html); w.document.close();
  }

  // ---------- Aprovação (admin) ----------
  function renderApr(v) {
    const A = H.apr; if (!A.ok) carregarApr();
    const fc = Object.assign(selColab(A.colab, "Todos os colaboradores"), { onchange: (e) => { A.colab = e.target.value; A.ok = false; render(); } });
    const obs = inp("text", "", { placeholder: "Observação para a correção (obrigatória ao devolver)", style: "min-width:320px" });
    const agir = async (status) => { const ids = [...A.sel]; if (!ids.length) { toast("Marque os lançamentos"); return; } if (status === "correcao" && !obs.value.trim()) { toast("Escreva o que precisa corrigir"); return; }
      const { data, error } = await SB.rpc("ts_aprovar", { p_ids: ids, p_status: status, p_obs: obs.value.trim() || null }); if (error) { toast(error.message); return; } toast(`${data} lançamento(s) ${status === "aprovado" ? "aprovados" : "devolvidos"}`); A.sel.clear(); inval(); render(); };
    const todos = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }); todos.onchange = () => { if (todos.checked) A.lista.forEach((a) => A.sel.add(a.id)); else A.sel.clear(); render(); };
    v.append(el("div", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Lançamentos a aprovar"), el("span", { class: "note" }, `${A.lista.length} pendente(s) · ${A.sel.size} marcado(s)`)),
      el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px" }, fc, obs, el("button", { class: "btn sm primary", onclick: () => agir("aprovado") }, "✓ Aprovar marcados"), el("button", { class: "btn sm", onclick: () => agir("correcao") }, "↩ Devolver para correção"),
        el("button", { class: "btn sm", style: "margin-left:auto", title: "Aprova de uma vez todos os lançamentos pendentes até o fim do mês passado (rotina mensal)", onclick: () => { const d = new Date(); d.setDate(0); const lim = iso(d); const ids = A.lista.filter((a) => a.status === "pendente" && a.data <= lim).map((a) => a.id); if (!ids.length) { toast("Nada pendente até " + fmt(lim)); return; } npConfirmar({ titulo: "Aprovar mês fechado?", mensagem: `Aprovar ${ids.length} lançamento(s) pendente(s) até ${fmt(lim)}?`, confirmar: `Aprovar ${ids.length} lançamento(s)`, onSim: async () => { const { data, error } = await SB.rpc("ts_aprovar", { p_ids: ids, p_status: "aprovado", p_obs: null }); if (error) { toast(error.message); throw error; } toast(`${data} aprovado(s)`); inval(); render(); } }); } }, "Aprovar o mês fechado")),
      el("div", { class: "note", style: "margin:-4px 0 8px" }, "Rotina sugerida: uma vez por mês, revise o que está estranho, devolva para correção e clique em “Aprovar o mês fechado”. Lançamentos devolvidos voltam para a fila quando corrigidos."),
      !A.ok ? el("div", { class: "note" }, "Carregando…") : el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, todos), el("th", {}, "Data"), el("th", {}, "Colaborador"), el("th", {}, "Cliente"), el("th", {}, "Atividade"), el("th", {}, "Descrição"), el("th", { class: "r" }, "Horas"), el("th", {}, "Cobrável"), el("th", {}, "Status"))),
        el("tbody", {}, ...(A.lista.length ? A.lista.map((a) => { const c = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }); c.checked = A.sel.has(a.id); c.onchange = () => { if (c.checked) A.sel.add(a.id); else A.sel.delete(a.id); };
          return el("tr", {}, el("td", {}, c), el("td", {}, fmt(a.data), a.inicio ? el("div", { class: "note" }, a.inicio.slice(0, 5) + (a.fim ? "–" + a.fim.slice(0, 5) : "")) : null), el("td", {}, a.colaborador_nome), el("td", {}, a.cliente_nome || "—"), el("td", {}, a.atividade_nome, a.tarefa_titulo ? el("div", { class: "note" }, a.tarefa_titulo) : null), el("td", { class: "note" }, a.descricao || ""), el("td", { class: "r num" }, hFmt(a.horas)), el("td", {}, a.cobravel ? "sim" : "não"), el("td", {}, el("span", { class: "pill " + STATUS[a.status][1], title: a.obs_gestor || "" }, STATUS[a.status][0]))); }) : [el("tr", {}, el("td", { colspan: 9, class: "note" }, "Nada pendente."))]))))));
  }

  // ---------- Configurações (admin) ----------
  function renderCfg(v) {
    // atividades
    const nova = inp("text", "", { placeholder: "Nova atividade…" });
    const ativ = el("div", { class: "card section" }, el("h2", {}, "Atividades"), el("div", { class: "note" }, "Catálogo usado nos lançamentos. “Cobrável por padrão” define o valor inicial da caixa ao lançar."),
      el("div", { class: "tbl", style: "margin-top:8px" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Atividade"), el("th", {}, "Cobrável por padrão"), el("th", {}, "Ativa"))), el("tbody", {}, ...H.ativ.map((a) => el("tr", {}, el("td", {}, a.nome, el("div", { class: "note" }, a.codigo)),
        el("td", {}, chk("", a.cobravel_padrao, async (val) => { await SB.from("ts_atividades").update({ cobravel_padrao: val }).eq("codigo", a.codigo); a.cobravel_padrao = val; })), el("td", {}, chk("", a.ativa, async (val) => { await SB.from("ts_atividades").update({ ativa: val }).eq("codigo", a.codigo); a.ativa = val; }))))))),
      el("div", { class: "actions", style: "justify-content:flex-start;margin-top:8px" }, nova, el("button", { class: "btn sm", onclick: async () => { const n = nova.value.trim(); if (!n) return; const codigo = n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""); const { error } = await SB.from("ts_atividades").insert({ codigo, nome: n, ordem: H.ativ.length + 1 }); if (error) { toast(error.message); return; } H.ok = false; render(); } }, "+ Adicionar")));
    // tabelas de hora
    const tn = inp("text", "", { placeholder: "Nome da tabela" }), tv = inp("number", "", { step: "0.01", min: 0, placeholder: "R$/hora", style: "width:120px" });
    const tabs = el("div", { class: "card section" }, el("h2", {}, "Tabelas de valor por hora"), el("div", { class: "note" }, "Cada cliente aponta para uma tabela; a marcada como padrão vale para quem não tem tabela. É a base do valor no relatório ao cliente."),
      el("div", { class: "tbl", style: "margin-top:8px" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Tabela"), el("th", {}, "R$/hora"), el("th", {}, "Padrão"), el("th", {}, "Ativa"))), el("tbody", {}, ...H.tabelas.map((t) => { const vi = inp("number", t.valor_hora, { step: "0.01", min: 0, style: "width:120px" }); vi.onchange = async () => { const { error } = await SB.from("ts_tabelas_hora").update({ valor_hora: +vi.value || 0 }).eq("id", t.id); toast(error ? error.message : "Salvo"); };
        return el("tr", {}, el("td", {}, t.nome), el("td", {}, vi), el("td", {}, chk("", t.padrao, async (val) => { if (val) await SB.from("ts_tabelas_hora").update({ padrao: false }).neq("id", t.id); await SB.from("ts_tabelas_hora").update({ padrao: val }).eq("id", t.id); H.ok = false; render(); })), el("td", {}, chk("", t.ativa, async (val) => { await SB.from("ts_tabelas_hora").update({ ativa: val }).eq("id", t.id); t.ativa = val; }))); })))),
      el("div", { class: "actions", style: "justify-content:flex-start;margin-top:8px" }, tn, tv, el("button", { class: "btn sm", onclick: async () => { if (!tn.value.trim()) return; const { error } = await SB.from("ts_tabelas_hora").insert({ nome: tn.value.trim(), valor_hora: +tv.value || 0 }); if (error) { toast(error.message); return; } H.ok = false; render(); } }, "+ Adicionar")));
    // por cliente
    const clis = [...S.clientes].filter((c) => c.ativo !== false).sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
    const porCli = el("div", { class: "card section" }, el("h2", {}, "Por cliente: tabela, horas contratadas e honorário"), el("div", { class: "note" }, "Horas contratadas/mês e honorário mensal alimentam a comparação “horas gastas × contrato” no relatório por cliente. Deixe em branco quando não se aplica."),
      el("div", { class: "tbl", style: "margin-top:8px" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Cliente"), el("th", {}, "Tabela de hora"), el("th", {}, "Horas contratadas/mês"), el("th", {}, "Honorário mensal (R$)"))), el("tbody", {}, ...clis.map((c) => { const st = sel({ "": "— padrão —", ...Object.fromEntries(H.tabelas.filter((t) => t.ativa).map((t) => [t.id, t.nome + " (" + BRL2(t.valor_hora) + ")"])) }, c.tabela_hora_id || ""), hc = inp("number", c.horas_contratadas_mes ?? "", { step: "0.5", min: 0, style: "width:110px" }), hm = inp("number", c.honorario_mensal ?? "", { step: "0.01", min: 0, style: "width:140px" });
        const salvar = async () => { const row = { tabela_hora_id: st.value || null, horas_contratadas_mes: hc.value === "" ? null : +hc.value, honorario_mensal: hm.value === "" ? null : +hm.value }; const { error } = await SB.from("clientes").update(row).eq("id", c.id); if (error) toast(error.message); else { Object.assign(c, row); toast("Salvo"); } }; st.onchange = hc.onchange = hm.onchange = salvar;
        return el("tr", {}, el("td", {}, c.nome), el("td", {}, st), el("td", {}, hc), el("td", {}, hm)); })))));
    v.append(...(dinheiro() ? [ativ, tabs, porCli] : [ativ]));
  }

  // ---------- V3.1 (Onda 3A · cronômetro integrado, NPUI.seg, tipografia editorial sem pílulas, tabular-nums) ----------
  const tsV3 = () => document.documentElement.classList.contains("np-casca-v3") && !!window.NPUI;
  const statusEditorial = (a) => {
    const mapa = { pendente: ["pendente", "att"], aprovado: ["aprovado", "ok"], correcao: ["corrigir", "crit"], aguardando: ["aguardando conclusão", "info"] };
    const [txt, tom] = mapa[a.status] || [a.status || "—", "muted"];
    const m = NPUI.marca(txt, tom);
    if (a.obs_gestor) m.title = a.obs_gestor;
    else if (a.status === "aguardando") m.title = "Sobe para aprovação quando a tarefa for concluída.";
    return m;
  };
  function barCronometroV3() {
    const m = meu(); if (!m) return null;
    if (H.cron) {
      const c = H.cron;
      const tempo = el("span", { class: "np-cron-tempo" }, "00:00:00");
      const tick = () => {
        const s = Math.max(0, Math.floor((Date.now() - new Date(c.inicio).getTime()) / 1000));
        tempo.textContent = `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      };
      tick(); clearInterval(H.cronT); H.cronT = setInterval(tick, 1000);
      const desc = el("input", { class: "np-cron-inp", type: "text", value: c.descricao || "", placeholder: "O que você está fazendo?" });
      const ctx = [c.cliente_id ? S.clientes.find((x) => x.id === c.cliente_id)?.nome : null, ativNome(c.tipo_atividade)].filter(Boolean).join(" · ");
      return el("div", { class: "np-cron-bar rodando" },
        el("span", { class: "np-cron-dot", "aria-hidden": "true" }),
        tempo,
        NPUI.marca("em andamento", "att"),
        ctx ? el("span", { class: "np-cron-meta" }, ctx) : null,
        desc,
        NPUI.btn("Parar e gravar", { variante: "pri", onclick: async () => {
          try { await pararEDetalhar({ descricao: desc.value.trim() || null }); } catch (err) { toast(err.message); return; }
          render();
        } }),
        NPUI.btn("Descartar", { variante: "ghost", onclick: () => {
          npConfirmar({ titulo: "Descartar cronômetro?", mensagem: "O tempo decorrido neste cronômetro será descartado sem gerar apontamento de horas.", confirmar: "Descartar tempo", perigo: true, onSim: async () => {
            const { error } = await SB.rpc("ts_cronometro_parar", { p_descartar: true });
            if (error) throw error;
            clearInterval(H.cronT); H.cron = null; render();
          } });
        } })
      );
    }
    return el("div", { class: "np-cron-bar" },
      el("span", { class: "np-cron-tempo", style: "color:var(--np-text-3)" }, "00:00:00"),
      el("span", { class: "np-cron-meta" }, "Cronômetro parado — inicie para registrar início e fim automaticamente."),
      el("div", { style: "margin-left:auto" }, NPUI.btn("▶ Iniciar cronômetro", { onclick: () => iniciarCron() }))
    );
  }
  function renderSemanaV3(v) {
    const s = periodo(); if (!H.sem.ok) { carregarSemana(); }
    const bar = barCronometroV3(); if (bar) v.append(bar);
    const L = H.sem.lista, tot = L.reduce((x, a) => x + +a.horas, 0), cob = L.filter((a) => a.cobravel).reduce((x, a) => x + +a.horas, 0);
    const selC = gestor() ? Object.assign(selColab(H.sem.colab), { className: "np-tb-sel", onchange: (e) => { H.sem.colab = e.target.value || null; H.sem.ok = false; render(); } }) : el("span", { class: "np-cron-meta" }, meu()?.nome || "—");
    v.append(el("div", { class: "np-ts-nav" },
      el("div", { class: "np-ts-nav-l" },
        NPUI.seg(MODOS, modo(), (k) => { H.sem.modo = k; H.sem.ok = false; render(); }, "Ver por dia, semana ou mês"),
        NPUI.btn("‹", { title: "Período anterior", onclick: () => andar(-1) }),
        el("span", { class: "np-ts-nav-lbl" }, rotuloPeriodo(s)),
        NPUI.btn("›", { title: "Próximo período", onclick: () => andar(1) }),
        NPUI.btn("Hoje", { variante: "ghost", onclick: () => { H.sem.data = hoje(); H.sem.ok = false; render(); } }),
        selC
      ),
      el("div", { class: "np-resumo" },
        el("span", {}, el("b", {}, hFmt(tot)), noPeriodo()),
        el("span", {}, el("b", {}, hFmt(cob)), "cobráveis")
      )
    ));
    if (!H.sem.colab) { v.append(NPUI.vazio({ titulo: "Usuário sem colaborador vinculado", texto: "Peça ao administrador para vincular seu perfil na aba Usuários." })); return; }
    if (!H.sem.ok) { v.append(NPUI.carregando(5)); return; }
    const hojeStr = hoje();
    /* dia: só ele; semana: os sete dias; mês: os dias com lançamento (e hoje, se for deste mês), para a lista não virar trinta linhas vazias */
    const dias = modo() === "dia" ? [s.ini] : modo() === "mes" ? [...new Set([...L.map((a) => a.data), ...(hojeStr >= s.ini && hojeStr <= s.fim ? [hojeStr] : [])])].sort() : [0, 1, 2, 3, 4, 5, 6].map((i) => addD(s.ini, i));
    if (!dias.length) { v.append(NPUI.vazio({ titulo: "Sem lançamentos neste mês", texto: "Aqui aparecem as horas trabalhadas, por dia. Elas entram pelo cronômetro: na tarefa, no compromisso ou no relógio da barra.", acao: typeof irPara === "function" ? "Abrir minhas tarefas" : null, onAcao: () => irPara("tarefas") })); return; }
    const tb = el("table", { class: "np-ts-tbl" },
      el("thead", {}, el("tr", {}, el("th", {}, "Dia"), el("th", {}, "Horário"), el("th", {}, "Cliente / processo"), el("th", {}, "Atividade"), el("th", {}, "Descrição"), el("th", { class: "r" }, "Horas"), el("th", {}, "Status"), el("th", { class: "r" }, ""))),
      el("tbody", {}, ...dias.flatMap((d) => {
        const ls = L.filter((a) => a.data === d);
        const t = ls.reduce((x, a) => x + +a.horas, 0);
        const diaLbl = new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
        return [
          el("tr", { class: "np-ts-dia" },
            el("td", { colspan: 5 }, el("span", { class: "np-num" }, diaLbl), d === hojeStr ? [" · ", NPUI.marca("hoje", "att")] : null),
            el("td", { class: "r" }, t ? hFmt(t) : ""),
            el("td", {}),
            el("td", { class: "r" }, gestor() ? NPUI.btn("+", { variante: "ghost", title: "Lançar neste dia (gestão de horas)", onclick: () => lancar({ data: d }) }) : null)
          ),
          ...ls.map((a) => el("tr", {},
            el("td", {}),
            el("td", { class: "np-num np-ts-sub" }, a.inicio ? a.inicio.slice(0, 5) + (a.fim ? "–" + a.fim.slice(0, 5) : "") : "—"),
            el("td", {}, a.cliente_nome || "—", a.numero_cnj ? el("div", { class: "np-ts-sub np-num" }, a.numero_cnj) : null),
            el("td", {}, a.atividade_nome, a.tarefa_titulo ? el("div", { class: "np-ts-sub" }, "Tarefa: " + a.tarefa_titulo) : null, a.cobravel ? null : el("div", { class: "np-ts-sub" }, "não cobrável")),
            el("td", { class: "np-ts-sub" }, a.descricao || ""),
            el("td", { class: "r" }, hFmt(a.horas)),
            el("td", {}, statusEditorial(a)),
            el("td", { class: "r" }, NPUI.btn("Editar", { variante: "ghost", onclick: () => lancar({ ap: a }) }))
          ))
        ];
      }))
    );
    v.append(el("div", { class: "np-ts-tbl-wrap" }, tb));
    const corr = L.filter((a) => a.status === "correcao");
    if (corr.length) v.append(el("div", { class: "np-mon-sem", style: "border-left-color:var(--np-crit)" }, el("span", {}, el("b", { style: "color:var(--np-crit)" }, `${corr.length} lançamento(s) devolvido(s) pelo gestor`), " — abra em Editar para ver a observação e corrigir.")));
  }
  function renderRelV3(v) {
    const r = H.rel; if (!r.ok) carregarRel();
    const ini = inp("date", r.ini, { class: "np-tb-sel" }), fim = inp("date", r.fim, { class: "np-tb-sel" });
    const aplicar = () => { r.ini = ini.value; r.fim = fim.value; r.ok = false; render(); };
    const mes = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); r.ini = iso(d); d.setMonth(d.getMonth() + 1); d.setDate(0); r.fim = iso(d); r.ok = false; render(); };
    const fc = multiSel("Todos os colaboradores", H.colab.filter((c) => c.ativo !== false || r.colabs.includes(c.id)).map((c) => ({ id: c.id, nome: c.nome })), r.colabs, (ids) => { if (ids.join() === r.colabs.join()) return; r.colabs = ids; r.ok = false; render(); });
    const fcl = multiSel("Todos os clientes", [...S.clientes].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).map((c) => ({ id: c.id, nome: c.nome || c.id })), r.clis, (ids) => { if (ids.join() === r.clis.join()) return; r.clis = ids; r.ok = false; render(); });
    const fa = Object.assign(sel({ "": "Todas as atividades", ...Object.fromEntries(H.ativ.map((a) => [a.codigo, a.nome])) }, r.ativ), { className: "np-tb-sel", onchange: (e) => { r.ativ = e.target.value; r.ok = false; render(); } });
    const fb = Object.assign(sel({ "": "Cobráveis e não", sim: "Só cobráveis", nao: "Só não cobráveis" }, r.cobr), { className: "np-tb-sel", onchange: (e) => { r.cobr = e.target.value; r.ok = false; render(); } });
    const fs = Object.assign(sel({ "": "Qualquer status", aprovado: "Só aprovados", pendente: "Só pendentes", aguardando: "Aguardando conclusão", correcao: "Em correção" }, r.status), { className: "np-tb-sel", onchange: (e) => { r.status = e.target.value; r.ok = false; render(); } });
    v.append(el("div", { class: "np-cron-bar" }, ini, el("span", { class: "np-cron-meta" }, "a"), fim, NPUI.btn("Aplicar", { onclick: aplicar }), NPUI.btn("Mês atual", { variante: "ghost", onclick: () => mes(0) }), NPUI.btn("Mês anterior", { variante: "ghost", onclick: () => mes(-1) }), fc, fcl, fa, fb, fs));
    if (!r.ok) { v.append(NPUI.carregando(5)); return; }
    const L = r.lista, tot = L.reduce((x, a) => x + +a.horas, 0), cob = L.filter((a) => a.cobravel).reduce((x, a) => x + +a.horas, 0), val = L.reduce((x, a) => x + +a.valor, 0);
    const pendN = L.filter((a) => a.status !== "aprovado").length;
    /* 17/12: exportar e relatórios ficam no alto. Com a equipe inteira, a tabela "Por cliente" empurrava os botões para o fim de uma
       página muito longa e eles não eram achados. */
    const acoes = el("div", { class: "np-ts-rel-acoes", style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px" },
      NPUI.btn("Exportar Excel", { variante: "pri", title: "Baixa em planilha todos os lançamentos do período, com os filtros aplicados", onclick: () => exportarPlanilha(L) }),
      r.colabs.length ? NPUI.btn(r.colabs.length === 1 ? "Relatório do colaborador…" : "Relatório dos colaboradores…", { onclick: () => relatorioColaborador(L) }) : null,
      r.clis.length && dinheiro() ? NPUI.btn(r.clis.length === 1 ? "Relatório para o cliente…" : "Relatório para os clientes…", { onclick: () => relatorioCliente() }) : null,
      el("span", { class: "np-ts-sub" }, `${L.length} lançamento(s) · ${r.colabs.length === 1 ? "1 pessoa" : r.colabs.length ? r.colabs.length + " pessoas" : "toda a equipe"}` + (!r.colabs.length && !r.clis.length ? " · filtre por colaborador ou cliente para o relatório imprimível" : "")));
    v.append(acoes);
    v.append(el("div", { class: "np-gestao-kpi-band", style: "margin-bottom:12px" }, [
      ["Horas", hFmt(tot), `${L.length} lançamento(s)`],
      ["Cobráveis", hFmt(cob), tot ? Math.round(100 * cob / tot) + "% do total" : "—"],
      ...(dinheiro() ? [["Valor (tabela/hora)", BRL2(val), "só cobráveis"]] : []),
      ["Pendentes de aprovação", String(pendN), pendN ? "aguardando revisão" : "tudo aprovado", pendN ? "att" : "ok"]
    ].map(([l, v2, h, cls]) => el("div", {}, el("div", { class: "k" }, l), el("div", { class: "v" + (cls ? " " + cls : "") }, v2), h ? el("div", { class: "h" }, h) : null))));
    const grupo = (chave, rotulo, extra) => {
      const m = new Map(); for (const a of L) { const k = a[chave] || "—"; const g = m.get(k) || { h: 0, c: 0, v: 0, n: 0 }; g.h += +a.horas; if (a.cobravel) g.c += +a.horas; g.v += +a.valor; g.n++; m.set(k, g); }
      const rows = [...m.entries()].sort((a, b) => b[1].h - a[1].h);
      return el("div", { class: "np-gestao-card" }, el("h3", {}, rotulo),
        el("div", { class: "np-ts-tbl-wrap", style: "margin:0;border:0" }, el("table", { class: "np-ts-tbl" },
          el("thead", {}, el("tr", {}, el("th", {}, rotulo), el("th", { class: "r" }, "Horas"), el("th", { class: "r" }, "Cobráveis"), dinheiro() ? el("th", { class: "r" }, "Valor") : null, el("th", { class: "r" }, "%"), ...(extra ? extra.cab.map((h) => el("th", { class: "r" }, h)) : []))),
          el("tbody", {}, ...rows.map(([k, g]) => el("tr", {}, el("td", {}, k), el("td", { class: "r" }, hFmt(g.h)), el("td", { class: "r" }, hFmt(g.c)), dinheiro() ? el("td", { class: "r" }, BRL2(g.v)) : null, el("td", { class: "r" }, tot ? Math.round(100 * g.h / tot) + "%" : "—"), ...(extra ? extra.cel(k, g) : []))),
            rows.length ? el("tr", { class: "np-ts-tot" }, el("td", {}, "Total"), el("td", { class: "r" }, hFmt(tot)), el("td", { class: "r" }, hFmt(cob)), dinheiro() ? el("td", { class: "r" }, BRL2(val)) : null, el("td", {}), ...(extra ? extra.cab.map(() => el("td", {})) : [])) : el("tr", {}, el("td", { colspan: 5 + (extra ? extra.cab.length : 0), class: "np-ts-sub" }, "Sem lançamentos"))))));
    };
    const cliExtra = { cab: dinheiro() ? ["Contratadas/mês", "Saldo", "Honorário mensal", "R$/h efetivo"] : ["Contratadas/mês", "Saldo"], cel: (nome, g) => { const c = S.clientes.find((x) => x.nome === nome); const hc = c?.horas_contratadas_mes, hm = c?.honorario_mensal;
      return [el("td", { class: "r" }, hc != null ? hFmt(hc) : "—"), el("td", { class: "r", style: hc != null && hc - g.c < 0 ? "color:var(--np-crit);font-weight:600" : "" }, hc != null ? hFmt(hc - g.c) : "—"), ...(dinheiro() ? [el("td", { class: "r" }, hm != null ? BRL2(hm) : "—"), el("td", { class: "r" }, hm != null && g.c > 0 ? BRL2(hm / g.c) : "—")] : [])]; } };
    v.append(el("div", { class: "np-ts-rel-grid" }, grupo("frente_nome", "Por frente de trabalho"), grupo("colaborador_nome", "Por colaborador"), grupo("atividade_nome", "Por atividade")));
    v.append(el("div", { style: "margin-bottom:12px" }, grupo("cliente_nome", "Por cliente", cliExtra)));
    v.append(el("div", { class: "np-gestao-card" }, el("h3", {}, `Lançamentos (${L.length})`),
      el("div", { class: "np-ts-tbl-wrap", style: "margin:0" }, el("table", { class: "np-ts-tbl" },
        el("thead", {}, el("tr", {}, el("th", {}, "Data"), el("th", {}, "Colaborador"), el("th", {}, "Cliente"), el("th", {}, "Atividade"), el("th", {}, "Descrição"), el("th", { class: "r" }, "Horas"), el("th", {}, "Cobrável"), el("th", {}, "Status"), el("th", { class: "r" }, ""))),
        el("tbody", {}, ...L.slice(0, 500).map((a) => el("tr", {}, el("td", { class: "np-num" }, fmt(a.data), a.inicio ? el("div", { class: "np-ts-sub" }, a.inicio.slice(0, 5) + (a.fim ? "–" + a.fim.slice(0, 5) : "")) : null), el("td", {}, a.colaborador_nome), el("td", {}, a.cliente_nome || "—"), el("td", {}, a.atividade_nome), el("td", { class: "np-ts-sub" }, a.descricao || ""), el("td", { class: "r" }, hFmt(a.horas)), el("td", {}, a.cobravel ? "sim" : "não"), el("td", {}, statusEditorial(a)), el("td", { class: "r" }, gestor() || a.colaborador_id === meu()?.id ? NPUI.btn("Editar", { variante: "ghost", onclick: () => lancar({ ap: a }) }) : null))))))));
  }
  /* 23/12 (sócia): "ela teria que ser notificada de que estão concluindo tarefa sem horas". A Controladoria recebe o aviso no sino (de hora
     em hora) e vê aqui a lista: pede as horas a quem respondeu pela tarefa ou dá ciência quando não há hora a lançar. Lançadas as horas, a
     tarefa sai da lista e os lançamentos entram na fila acima. */
  function blocoSemHoras() {
    const L = H.apr.semHoras; if (!Array.isArray(L) || !L.length) return null;
    const dia = (ts) => { try { return fmt(new Date(ts).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })); } catch (_) { return "—"; } };
    const marcar = async (x, acao, msg) => { const { error } = await SB.rpc("ts_sem_horas_marcar", { p_tarefa: x.tarefa_id, p_acao: acao }); if (error) { toast(error.message || "Não foi possível gravar"); return; } toast(msg); H.apr.ok = false; render(); };
    return el("section", { class: "np-ts-semh", "data-np-sem-horas": String(L.length) },
      el("h3", { class: "np-ts-semh-t" }, `Concluídas sem horas (${L.length})`),
      el("p", { class: "np-nota" }, "Quem conclui uma tarefa sem horas diz o motivo. Dê ciência quando o motivo bastar ou peça as horas a quem fez. A tarefa sai daqui quando as horas são lançadas."),
      el("div", { class: "np-ts-tbl-wrap" }, el("table", { class: "np-ts-tbl np-ts-semh-tbl" },
        el("thead", {}, el("tr", {}, el("th", {}, "Concluída em"), el("th", {}, "Tarefa"), el("th", {}, "Responsável"), el("th", {}, "Cliente"), el("th", { class: "r" }, ""))),
        el("tbody", {}, ...L.map((x) => el("tr", {},
          el("td", { class: "np-num" }, x.concluida_em ? dia(x.concluida_em) : "—"),
          el("td", {}, el("span", { class: "np-num" }, x.numero ? "#" + x.numero + " " : ""), window.PP_TAREFAS?.abrir ? el("button", { type: "button", class: "np-link", title: "Abrir a tarefa", onclick: () => window.PP_TAREFAS.abrir(x.tarefa_id) }, x.titulo || "Tarefa") : (x.titulo || "Tarefa"),
            el("div", { class: "np-ts-semh-m" + (x.motivo ? "" : " sem") }, x.motivo ? "Motivo: " + x.motivo : "Sem motivo informado."),
            el("div", { class: "np-ts-sub" }, [x.concluida_por_nome ? "concluída por " + x.concluida_por_nome : null, x.aberta_por_nome ? "aberta por " + x.aberta_por_nome : null, x.pedido_em ? "horas pedidas em " + dia(x.pedido_em) : null].filter(Boolean).join(" · "))),
          el("td", {}, x.responsavel_nome || "—"), el("td", {}, x.cliente_nome || "—"),
          el("td", { class: "r" }, NPUI.btn(x.pedido_em ? "Pedir de novo" : "Pedir as horas", { title: "Avisa no sino quem responde pela tarefa para lançar as horas", onclick: () => marcar(x, "pedir", "Pedido enviado no sino de " + (x.responsavel_nome || "quem concluiu")) }), " ",
            NPUI.btn("Ciente", { variante: "ghost", title: "Tira da lista: não há hora a lançar nesta tarefa", onclick: () => marcar(x, "ciente", "Tarefa retirada da lista") }))))))));
  }
  function renderAprV3(v) {
    const A = H.apr; if (!A.ok) carregarApr();
    const fc = Object.assign(selColab(A.colab, "Todos os colaboradores"), { className: "np-tb-sel", onchange: (e) => { A.colab = e.target.value; A.ok = false; render(); } });
    const obs = el("input", { class: "np-cron-inp", type: "text", placeholder: "Observação para correção (obrigatória ao devolver)" });
    const agir = async (status) => {
      const ids = [...A.sel]; if (!ids.length) { toast("Marque os lançamentos"); return; }
      if (status === "correcao" && !obs.value.trim()) { toast("Escreva o que precisa corrigir"); return; }
      const { data, error } = await SB.rpc("ts_aprovar", { p_ids: ids, p_status: status, p_obs: obs.value.trim() || null });
      if (error) { toast(error.message); return; }
      toast(`${data} lançamento(s) ${status === "aprovado" ? "aprovados" : "devolvidos"}`); A.sel.clear(); inval(); render();
    };
    const todos = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--np-ink)" });
    todos.onchange = () => { if (todos.checked) A.lista.forEach((a) => A.sel.add(a.id)); else A.sel.clear(); render(); };
    v.append(el("div", { class: "np-cron-bar" },
      fc, obs,
      NPUI.btn("Aprovar marcados", { variante: "pri", onclick: () => agir("aprovado") }),
      NPUI.btn("Devolver", { onclick: () => agir("correcao") }),
      NPUI.btn("Aprovar mês fechado", { variante: "ghost", onclick: () => {
        const d = new Date(); d.setDate(0); const lim = iso(d);
        const ids = A.lista.filter((a) => a.status === "pendente" && a.data <= lim).map((a) => a.id);
        if (!ids.length) { toast("Nada pendente até " + fmt(lim)); return; }
        npConfirmar({ titulo: "Aprovar mês fechado?", mensagem: `Aprovar ${ids.length} lançamento(s) pendente(s) até ${fmt(lim)}?`, confirmar: `Aprovar ${ids.length} lançamento(s)`, onSim: async () => {
          const { data, error } = await SB.rpc("ts_aprovar", { p_ids: ids, p_status: "aprovado", p_obs: null });
          if (error) { toast(error.message); throw error; }
          toast(`${data} aprovado(s)`); inval(); render();
        } });
      } })
    ));
    if (!A.ok) { v.append(NPUI.carregando(5)); return; }
    if (!A.lista.length) { v.append(NPUI.vazio({ titulo: "Nada pendente de aprovação", texto: "Horas em tarefa aberta pela Controladoria entram aprovadas. As demais chegam aqui quando a pessoa conclui a tarefa." })); const sh0 = blocoSemHoras(); if (sh0) v.append(sh0); return; }
    /* 19/12 (sócia + controladoria): a fila vem agrupada por tarefa — a gestão aprova a tarefa e as horas dela de uma vez, e pode editar o
       lançamento aqui mesmo, sem devolver para a pessoa. "Devolver" continua existindo para quando for o caso. */
    const grupos = []; const idx = new Map();
    for (const a of A.lista) { const k = a.colaborador_id + "|" + (a.tarefa_id || (a.evento_id ? "e:" + a.evento_id : "-")); if (!idx.has(k)) { idx.set(k, grupos.length); grupos.push({ a, itens: [] }); } grupos[idx.get(k)].itens.push(a); }
    const aprovarGrupo = async (g) => { const ids = g.itens.filter((x) => x.status === "pendente").map((x) => x.id); if (!ids.length) { toast("Nada pendente neste grupo"); return; }
      const { data, error } = await SB.rpc("ts_aprovar", { p_ids: ids, p_status: "aprovado", p_obs: null }); if (error) { toast(error.message); return; }
      toast(`${data} lançamento(s) aprovado(s)`); ids.forEach((i) => A.sel.delete(i)); inval(); render(); };
    v.append(el("div", { class: "np-ts-tbl-wrap" }, el("table", { class: "np-ts-tbl np-ts-apr" },
      el("thead", {}, el("tr", {}, el("th", {}, todos), el("th", {}, "Data"), el("th", {}, "Colaborador"), el("th", {}, "Cliente"), el("th", {}, "Atividade"), el("th", {}, "Descrição"), el("th", { class: "r" }, "Horas"), el("th", {}, "Cobrável"), el("th", {}, "Status"), el("th", { class: "r" }, ""))),
      el("tbody", {}, ...grupos.flatMap((g) => {
        const a0 = g.a, tot = g.itens.reduce((x, y) => x + +y.horas, 0), nPend = g.itens.filter((x) => x.status === "pendente").length;
        const titulo = a0.tarefa_id ? [el("span", { class: "np-num" }, a0.tarefa_numero ? "#" + a0.tarefa_numero + " " : ""), window.PP_TAREFAS?.abrir ? el("button", { type: "button", class: "np-link", title: "Abrir a tarefa", onclick: () => window.PP_TAREFAS.abrir(a0.tarefa_id) }, a0.tarefa_titulo || "Tarefa") : (a0.tarefa_titulo || "Tarefa")]
          : a0.evento_id ? ["Compromisso: ", a0.evento_titulo || "reservado"] : ["Sem tarefa"]; /* sem título = compromisso reservado do núcleo Sócios (0163): quem aprova vê as horas, não o assunto */
        const ctx = [a0.colaborador_nome, a0.tarefa_id && a0.tarefa_aberta_por ? "aberta por " + a0.tarefa_aberta_por : null,
          a0.tarefa_id ? (a0.tarefa_status === "concluida" ? "concluída" + (a0.tarefa_concluida_em ? " em " + fmt(String(a0.tarefa_concluida_em).slice(0, 10)) : "") : a0.tarefa_status === "cancelada" ? "cancelada" : "em aberto") : null,
          `${g.itens.length} lançamento(s) · ${hFmt(tot)}`].filter(Boolean).join(" · ");
        return [
          el("tr", { class: "np-ts-dia np-ts-apr-g" },
            el("td", { colspan: 9 }, el("b", {}, titulo), el("div", { class: "np-ts-sub" }, ctx)),
            el("td", { class: "r" }, nPend ? NPUI.btn(a0.tarefa_id ? "Aprovar tarefa e horas" : "Aprovar", { title: `Aprova de uma vez ${nPend} lançamento(s) pendente(s) deste grupo`, onclick: () => aprovarGrupo(g) }) : null)),
          ...g.itens.map((a) => {
            const c = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--np-ink)", "aria-label": "Marcar lançamento de " + fmt(a.data) });
            c.checked = A.sel.has(a.id); c.onchange = () => { if (c.checked) A.sel.add(a.id); else A.sel.delete(a.id); };
            return el("tr", {}, el("td", {}, c), el("td", { class: "np-num" }, fmt(a.data), a.inicio ? el("div", { class: "np-ts-sub" }, a.inicio.slice(0, 5) + (a.fim ? "–" + a.fim.slice(0, 5) : "")) : null), el("td", {}, a.colaborador_nome), el("td", {}, a.cliente_nome || "—"), el("td", {}, a.atividade_nome || "—"), el("td", { class: "np-ts-sub" }, a.descricao || ""), el("td", { class: "r" }, hFmt(a.horas)), el("td", {}, a.cobravel ? "sim" : "não"), el("td", {}, statusEditorial(a)),
              el("td", { class: "r" }, NPUI.btn("Editar", { variante: "ghost", title: "Corrigir o lançamento aqui, sem devolver para a pessoa", onclick: () => lancar({ ap: a }) })));
          })];
      })))));
    const sh = blocoSemHoras(); if (sh) v.append(sh);
  }
  function renderHorasV3(v) {
    v.classList.add("np-v3");
    /* 19/12 (sócia + controladoria): o lançamento manual saiu para a equipe — as horas entram pelo cronômetro (tarefa, compromisso ou relógio da
       barra, com início e fim editáveis ao parar). Fica só para quem gere as horas, que corrige e lança em nome de outra pessoa. */
    const btnLancar = gestor() ? NPUI.btn("+ Lançar horas", { variante: "pri", title: "Lançamento manual — só para quem gere as horas", onclick: () => lancar({}) }) : null;
    if (!H.ok) {
      v.append(NPUI.toolbar({ resumo: NPUI.resumo([{ n: "—", label: "carregando" }]), direita: btnLancar ? [btnLancar] : [] }), NPUI.carregando(5));
      carregarBase().then(render);
      return;
    }
    const eq = gestor() || (typeof PP.temAcesso === "function" && PP.temAcesso("equipe"));
    if (H.aba === "rel" && !eq) H.aba = "semana";
    if ((H.aba === "apr" || H.aba === "cfg") && !gestor()) H.aba = "semana";
    const abas = [["semana", "Minhas horas"]];
    if (eq) abas.push(["rel", "Relatórios"]);
    if (gestor()) abas.push(["apr", "Aprovação"], ["cfg", "Configurações"]);
    const L = H.sem.lista || [];
    const totSem = L.reduce((x, a) => x + +a.horas, 0);
    const resumo = NPUI.resumo(H.aba === "semana"
      ? [{ n: hFmt(totSem), label: noPeriodo() }, H.cron ? { n: "ativo", label: "cronômetro", tom: "att" } : { n: "parado", label: "cronômetro", tom: "zero" }]
      : H.aba === "apr" ? [{ n: String((H.apr.lista || []).length), label: "pendentes", tom: (H.apr.lista || []).length ? "att" : "zero" }, (H.apr.semHoras || []).length ? { n: String(H.apr.semHoras.length), label: "concluídas sem horas", tom: "att" } : null].filter(Boolean)
      : [{ n: String((H.rel.lista || []).length), label: "lançamentos" }]);
    v.append(NPUI.toolbar({
      resumo,
      filtros: [NPUI.seg(abas, H.aba, (k) => { H.aba = k; render(); }, "Seções de horas")],
      direita: btnLancar ? [btnLancar] : []
    }));
    ({ semana: renderSemanaV3, rel: renderRelV3, apr: renderAprV3, cfg: renderCfg })[H.aba](v);
  }

  // ---------- render da aba Horas (substitui o conteúdo do tarefas.js) ----------
  function renderHoras() {
    const v = $("#view-horas"); if (!v) return; v.replaceChildren();
    if (tsV3()) { renderHorasV3(v); return; }
    v.classList.remove("np-v3");
    if (!H.ok) { v.append(el("div", { class: "note" }, "Carregando…")); carregarBase().then(render); return; }
    v.append(el("div", { class: "head" }, el("div", {}, el("div", { class: "eyebrow" }, "Equipe"), el("h1", {}, "Timesheet"), el("div", { class: "sub" }, "Horas por colaborador, cliente, atividade e tarefa — com cronômetro, cobrável × não cobrável e aprovação do gestor.")),
      el("div", { class: "actions" }, gestor() ? el("button", { class: "btn primary", onclick: () => lancar({}) }, "+ Lançar horas") : null)));
    const b = (k, l) => el("button", { class: "btn sm" + (H.aba === k ? " primary" : ""), onclick: () => { H.aba = k; render(); } }, l);
    const eq = gestor() || (typeof PP.temAcesso === "function" && PP.temAcesso("equipe"));
    v.append(el("div", { class: "actions", style: "justify-content:flex-start;margin:-6px 0 10px" }, b("semana", "Minhas horas"), eq ? b("rel", "Relatórios") : null, gestor() ? b("apr", "Aprovação") : null, gestor() ? b("cfg", "Configurações") : null));
    if (H.aba === "rel" && !eq) H.aba = "semana"; if ((H.aba === "apr" || H.aba === "cfg") && !gestor()) H.aba = "semana";
    ({ semana: renderSemana, rel: renderRel, apr: renderApr, cfg: renderCfg })[H.aba](v);
  }
  { const _r = render; render = function () { _r(); if (S.tab === "horas") renderHoras(); }; }
  // API para a ficha da tarefa: iniciar/pausar sem modal; o cronômetro vive no servidor (ts_cronometros)
  async function cronAtual() { if (!H.ok) await carregarBase(); else { const m = meu(); const { data } = await SB.from("ts_cronometros").select("*").eq("colaborador_id", m?.id || "00000000-0000-0000-0000-000000000000").maybeSingle(); H.cron = data || null; } return H.cron; }
  async function iniciarDireto(t) {
    if (!H.ok) await carregarBase(); if (!meu()) throw new Error("Seu usuário não está vinculado a um colaborador (Usuários → salvar perfil).");
    const { data, error } = await SB.rpc("ts_cronometro_iniciar", { p_cliente: t.cliente_id || null, p_tarefa: t.id, p_processo: t.processo_id || null, p_atividade: null, p_descricao: t.titulo || null }); if (error) throw new Error(error.message); /* 19/12: não grava mais "outro" sozinho */
    H.cron = data; inval(); return data;
  }
  /* 14/12 (sócia): cronômetro esquecido ligado por mais de 12 h é encerrado SEM gravar horas (banco, 0160): a função devolve vazio e a pessoa
     lança o tempo real à mão. A janela abaixo diz isso com a data em que ele foi ligado; o banco deixa o mesmo aviso no sino. */
  const avisoSemGravar = (c) => {
    const h = c?.inicio ? Math.round((Date.now() - new Date(c.inicio).getTime()) / 36e5) : null;
    const desde = c?.inicio ? new Date(c.inicio).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    const msg = "O cronômetro ficou ligado por " + (h != null ? h + " horas" : "mais de 12 horas") + (desde ? " (desde " + desde + ")" : "") + ". Ele foi parado sem gravar horas. Lance o tempo que você trabalhou em Horas.";
    const tarefa = c?.tarefa_id ? (window.PP_TAREFAS?.lista?.() || []).find((t) => t.id === c.tarefa_id) || null : null;
    try { if (window.NPUI?.confirmar) { NPUI.confirmar({ titulo: "Cronômetro parado sem gravar horas", mensagem: msg, confirmar: "Lançar horas agora", cancelar: "Depois", onSim: () => { setTimeout(() => lancar(tarefa ? { tarefa } : {}), 60); } }); return; } } catch (_) {}
    toast(msg);
  };
  async function pararDireto({ descricao, atividade, cobravel, descartar } = {}) {
    const antes = descartar ? null : (H.cron || await cronAtual().catch(() => null));
    const { data, error } = await SB.rpc("ts_cronometro_parar", { p_descricao: descricao || null, p_descartar: !!descartar }); if (error) throw new Error(error.message);
    clearInterval(H.cronT); H.cron = null; inval();
    if (!data && !descartar) { setTimeout(() => avisoSemGravar(antes), 450); return null; }
    if (data && (atividade || cobravel != null)) { const upd = {}; if (atividade) upd.tipo_atividade = atividade; if (cobravel != null) upd.cobravel = cobravel; await SB.from("apontamentos_horas").update(upd).eq("id", data.id); }
    return data;
  }
  /* 19/12: parar pelo relógio da barra, pela faixa da tela Horas ou pelo compromisso passa pelo mesmo caminho — grava as horas e abre "O que foi feito?".
     Cronômetro sem tarefa e sem compromisso (avulso): o banco criou a tarefa; a janela completa o título dela. */
  async function pararEDetalhar({ descricao } = {}) {
    const antes = H.cron || await cronAtual().catch(() => null);
    const ap = await pararDireto({ descricao });
    if (!ap) return null;
    const avulso = !!antes && !antes.tarefa_id && !antes.evento_id && !!ap.tarefa_id;
    lancar({ ap, aoParar: true, avulso });
    return ap;
  }
  /* 19/12 (sócia): o compromisso da agenda ganha o cronômetro, como a tarefa, no lugar do "Lançar horas". Compromisso que espelha uma tarefa
     conta o tempo na tarefa. O botão mostra "Parar cronômetro" quando é este compromisso que está contando. */
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  /* compromisso reservado do núcleo Sócios (0163): o título não vai para o lançamento, que a controladoria lê ao aprovar */
  const descEv = (e) => e && e.reservado === true ? "Compromisso reservado" : (String((e && e.titulo) || "").replace(/^PRAZO FATAL:\s*/, "") || null);
  function botaoCronEvento(e) {
    const rot = el("span", {}, "Iniciar cronômetro");
    const meuAqui = () => { const c = H.cron; return !!c && ((e.tarefa_id && c.tarefa_id === e.tarefa_id) || (!e.tarefa_id && c.evento_id && c.evento_id === e.id)); };
    const pintar = () => { const on = meuAqui(); rot.textContent = on ? "Parar cronômetro" : "Iniciar cronômetro"; b.title = on ? "Para a contagem, grava as horas e pergunta o que foi feito" : "Conta em seu nome o tempo deste compromisso"; b.setAttribute("aria-pressed", String(on)); };
    const b = NPUI.btn(rot, { cls: "np-cron-evento", onclick: async () => { if (b.disabled) return; b.disabled = true;
      try { await cronAtual();
        if (meuAqui()) { await pararEDetalhar({ descricao: descEv(e) }); }
        else {
          if (!meu()) throw new Error("Seu usuário não está vinculado a um colaborador. Peça à gestão para salvar o seu perfil em Pessoas e acessos.");
          if (H.cron) { const ok = await npConfirmar({ titulo: "Trocar o que está contando?", mensagem: "Você já está com um cronômetro ligado. Deseja parar lá, gravando o tempo, e iniciar neste compromisso?", confirmar: "Parar lá e iniciar aqui" }); if (!ok) return; await pararDireto({}); }
          const cod = (re) => H.ativ.find((x) => x.ativa && re.test(x.codigo + " " + x.nome))?.codigo;
          const { data, error } = await SB.rpc("ts_cronometro_iniciar", { p_cliente: e.cliente_id || null, p_tarefa: e.tarefa_id || null, p_processo: e.processo_id || null,
            p_atividade: (e.tipo === "audiencia" && cod(/audi/i)) || (e.tipo === "reuniao" && cod(/reuni/i)) || null, p_descricao: descEv(e),
            p_evento: !e.tarefa_id && UUID.test(String(e.id || "")) ? e.id : null });
          if (error) throw new Error(error.message);
          H.cron = data; inval(); toast("Cronômetro ligado neste compromisso.");
        }
      } catch (err) { toast(err.message); } finally { b.disabled = false; pintar(); relPintar(); if (S.tab === "horas") render(); } } });
    pintar(); cronAtual().then(pintar).catch(() => {});
    return b;
  }
  const atividades = async () => { if (!H.ok) await carregarBase(); return H.ativ.filter((a) => a.ativa); };
  /* 09/12 (Yris): relógio na barra superior, em todas as telas (inclusive Hoje). Um clique liga o cronômetro; outro para, grava as horas
     e abre a janela para dizer o que foi feito, quem participou, cliente, atividade etc. É o mesmo cronômetro da tarefa e da tela Horas. */
  const REL = { btn: null, txt: null, t: null, visto: undefined };
  const relPintar = () => { if (!REL.btn) return; clearInterval(REL.t); const c = H.cron; REL.visto = c?.inicio || null; REL.btn.classList.toggle("np-rel-on", !!c); REL.btn.setAttribute("aria-pressed", String(!!c));
    const rot = c ? "Parar o cronômetro e dizer o que foi feito" : "Iniciar o cronômetro"; REL.btn.title = rot; REL.btn.setAttribute("aria-label", rot); REL.txt.hidden = !c; if (!c) return;
    const tick = () => { const s = Math.max(0, Math.floor((Date.now() - new Date(c.inicio).getTime()) / 1000)); REL.txt.textContent = `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }; tick(); REL.t = setInterval(tick, 1000); };
  const relClique = async () => { if (!REL.btn || REL.btn.disabled) return; REL.btn.disabled = true;
    try { const c = await cronAtual();
      if (!c) { if (!meu()) throw new Error("Seu usuário não está vinculado a um colaborador. Peça à gestão para salvar o seu perfil em Pessoas e acessos.");
        const { data, error } = await SB.rpc("ts_cronometro_iniciar", { p_cliente: null, p_tarefa: null, p_processo: null, p_atividade: null, p_descricao: null }); if (error) throw new Error(error.message); H.cron = data; inval(); toast("Cronômetro ligado. Clique no relógio de novo para parar."); }
      else await pararEDetalhar();
    } catch (e) { toast(e.message); } finally { REL.btn.disabled = false; relPintar(); if (S.tab === "horas") render(); } };
  function relMontar() { const ub = document.querySelector("#userbox"); if (!ub || REL.btn || !(typeof equipe === "function" && equipe())) return;
    REL.txt = el("span", { class: "np-relogio-t", hidden: "", "aria-live": "off" }, "00:00:00");
    REL.btn = el("button", { type: "button", class: "ntf-btn np-rel-btn", id: "np-relogio", "aria-pressed": "false", onclick: (e) => { e.stopPropagation(); relClique(); } },
      el("span", { html: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' }));
    ub.insertBefore(el("div", { class: "ntf-wrap np-relogio-w" }, REL.btn, REL.txt), ub.firstChild); try { window.NP_ORDENAR_BARRA?.(); } catch (_) {}
    relPintar(); cronAtual().then(relPintar).catch(() => {});
    setInterval(() => { if ((H.cron?.inicio || null) !== REL.visto) relPintar(); }, 1000); // a tarefa e a tela Horas ligam e param o mesmo cronômetro
  }
  window.__PP_LOGIN?.then(() => { relMontar(); });
  window.PP_TS = { lancar, iniciarCron, invalidar: inval, cronAtual, iniciarDireto, pararDireto, pararEDetalhar, botaoCronEvento, atividades, meu: () => meu() };
  window.__PP_LOGIN?.then(() => { if (typeof equipe === "function" && equipe()) { const ch = SB.channel("timesheet"); ch.on("postgres_changes", { event: "*", schema: "public", table: "apontamentos_horas" }, () => { inval(); if (S.tab === "horas") render(); }); ch.on("postgres_changes", { event: "*", schema: "public", table: "ts_cronometros" }, () => { H.ok = false; if (S.tab === "horas") render(); else cronAtual().catch(() => {}); }); ch.subscribe(); } });
})();
