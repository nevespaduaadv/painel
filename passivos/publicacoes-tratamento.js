/* Tratamento de publicações — bloco 2 da controladoria (beta 0003). Carregado depois de publicacoes.js e pastas.js.
   - Cada publicação recebe uma providência (gerou prazo / nada a fazer / duplicidade / encaminhada / ciência) com observação,
     quem tratou e quando; prazo de tratamento = N dias úteis após a disponibilização (controladoria_config);
     tempestiva = tratada dentro do prazo.
   - Histórico da publicação (captada, lida, vinculada, tratada, tarefa criada, reaberta) e relatório de tempestividade
     por mês e por pessoa (Jurídico → Publicações → aba Tempestividade).
   - Card "Publicações" dentro da ficha do processo (lista com status) via PP_PASTAS.secaoProcesso.
   Supabase: v_publicacoes (providencia, tempestiva, prazo_tratamento…), publicacao_historico, v_publicacoes_tempestividade,
   rpcs publicacao_tratar, publicacao_reabrir. */
(() => {
  "use strict";
  const T = { aba: "lista", rel: [], relOk: false, hist: {}, pubProc: {}, soPendentes: false, colab: [] };
  const PROV = { gerou_prazo: ["Gerou prazo", "e1"], nada_a_fazer: ["Nada a fazer", "g"], duplicidade: ["Duplicidade", "g"], encaminhada: ["Encaminhada", "e2"], ciencia: ["Ciência", "g"] };
  const ACAO = { captada: "Recebida", lida: "Lida", ignorada: "Ignorada", vinculada: "Vinculada a processo", desvinculada: "Desvinculada", tratada: "Tratada", tarefa_criada: "Tarefa criada", reaberta: "Reaberta" };
  const fmtDH = (iso) => iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
  const fmtDt = (iso) => iso ? new Date(iso.slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";
  const recarregar = () => { window.PP_PUBLICACOES?.recarregar?.(); T.relOk = false; T.pubProc = {}; };

  // ---------- pill de status (usada na lista e no card do processo) ----------
  function pillStatus(p) {
    if (p.providencia) { const [l, cls] = PROV[p.providencia] || [p.providencia, "g"]; return el("div", {}, el("span", { class: "pill " + cls, title: (p.tratada_por_nome ? "por " + p.tratada_por_nome + " em " + fmtDH(p.tratada_em) : "") }, l + (p.encaminhada_para_nome ? " → " + p.encaminhada_para_nome.split(" ")[0] : "")), p.tempestiva === false ? el("div", { class: "note", style: "color:var(--crit)" }, "fora do prazo") : el("div", { class: "note" }, "no prazo")); }
    const d = p.dias_para_tratar;
    return el("div", {}, el("span", { class: "pill " + (d != null && d < 0 ? "e3" : d === 0 ? "e2" : "c") }, "pendente"), el("div", { class: "note" }, d == null ? "" : d < 0 ? `vencido há ${-d} d` : d === 0 ? "tratar hoje" : `até ${fmtDt(p.prazo_tratamento)}`));
  }

  // ---------- tratar: ler + vincular + providência (+ tarefa) em um só lugar ----------
  /* 26/11 (16h34, aprovado pela sócia sobre a prévia): tela em duas colunas — a publicação à esquerda, a decisão à direita.
     A providência é escolhida em botões (nada vem marcado) e só aparecem os campos da opção escolhida. Um único texto livre
     (vai para a tarefa e para o histórico da publicação). Prioridade padrão: Normal. O botão diz o que vai acontecer. */
  function modalTratar(p, opts = {}) {
    const PUB = window.PP_PUBLICACOES || {}; const colab = (T.colab.length ? T.colab : (PUB.colab?.() || [])).filter((c) => c.ativo !== false); const procs = PUB.procs?.() || [];
    const TT = PUB.TIPOS_TAREFA_PUB || { prazo: "Cumprir prazo", manifestar: "Manifestar nos autos", recurso: "Analisar cabimento de recurso", audiencia: "Preparar audiência", cliente: "Comunicar o cliente", diligencia: "Diligência / providência" };
    const fmtD2 = (iso) => fmtDt(iso); const curta = (iso) => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : "—";
    const nomeCli = (id) => (S.clientes || []).find((c) => c.id === id)?.nome || "?";
    // ----- coluna da publicação -----
    const limparTxt = (s, o) => (typeof PUB.limparTexto === "function" ? PUB.limparTexto(s, o) : String(s || ""));
    const bruto = limparTxt(p.texto || p.resumo) || "(sem texto)";
    // destaca só visualmente os trechos “prazo de N dias” (nada é preenchido a partir disso: o prazo é sempre conferido por quem trata)
    const teor = el("div", { class: "np-tp-teor", tabindex: "0", role: "document", "aria-label": "Teor da publicação" });
    { const re = /\bprazo\s+(?:comum\s+|sucessivo\s+|legal\s+|improrrogável\s+)?de\s+\d{1,3}\s*(?:\([^)]{1,30}\)\s*)?(?:dias?|horas?)(?:\s+(?:úteis|corridos))?/gi; let i = 0, m; while ((m = re.exec(bruto))) { if (m.index > i) teor.append(bruto.slice(i, m.index)); teor.append(el("mark", {}, m[0])); i = m.index + m[0].length; } teor.append(bruto.slice(i)); }
    const d = p.dias_para_tratar;
    /* 26/11 (18h02, pedido da sócia): a leitura que o AtendeDireito Sync já faz do ato aparece aqui — o resumo em linguagem simples, na coluna
       da publicação, e os prazos que ele sugere, junto da decisão. É só apoio: nada vem marcado, nenhum prazo vira fatal sozinho, e “Usar” apenas
       preenche a data e o título para quem trata conferir. A conferência formal do prazo sugerido continua onde sempre esteve (Ver detalhes). */
    const caixaSync = el("div", { class: "np-tp-sync", hidden: "" }), sugBox = el("div", { class: "np-tp-sug", hidden: "" });
    /* 07/12 (sócia): histórico do processo junto da intimação — as tarefas (abertas e concluídas) e as anotações da equipe naquele processo,
       para ver de relance se o ato já foi atendido antes de tratar. Só leitura: nada é gravado. Cada tarefa abre em outra aba, para não
       perder o que já foi preenchido aqui. Consulta feita a cada abertura (v_tarefas e v_dossie), sem guardar entre uma e outra. */
    const histBox = el("details", { class: "np-tp-hist", hidden: "" }); let histPid = null, histTudo = hcLer(), histDados = null, histFeed = null;
    const histDesenha = () => { const h = histDados; if (!h) return; const pl = (n, um, mais) => n + " " + (n === 1 ? um : mais);
      const hoje = (() => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; })();
      const dma = (iso) => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(2, 4) : "—", dmaTs = (ts) => ts ? new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
      const abertas = h.tarefas.filter((x) => x.status !== "concluida"), concl = h.tarefas.filter((x) => x.status === "concluida").sort((x, y) => String(y.concluida_em || "").localeCompare(String(x.concluida_em || "")));
      const partes = [abertas.length ? pl(abertas.length, "tarefa aberta", "tarefas abertas") : null, concl.length ? pl(concl.length, "concluída", "concluídas") : null, h.notas.length ? pl(h.notas.length, "anotação", "anotações") : null].filter(Boolean);
      const cab = el("summary", {}, el("b", {}, "Histórico do processo"), el("span", {}, partes.length ? partes.join(" · ") : "sem tarefas nem anotações"));
      if (!partes.length) { histBox.open = false; histBox.replaceChildren(cab, el("div", { class: "np-tp-h-c" }, el("div", { class: "np-tp-nota" }, "Nenhuma tarefa e nenhuma anotação registradas neste processo."))); return; }
      const linhaT = (x) => { const ab = x.status !== "concluida", atras = ab && x.prazo && x.prazo < hoje;
        return el("a", { class: "np-tp-h-l", href: "#tarefas/" + x.id, target: "_blank", rel: "noopener", title: "Abrir a tarefa em outra aba" },
          el("span", { class: "d" }, ab ? (x.prazo ? dma(x.prazo) : "sem prazo") : dmaTs(x.concluida_em), ab && x.prazo && x.hora ? el("small", {}, String(x.hora).slice(0, 5)) : null),
          el("span", { class: "t" }, x.titulo || "Tarefa"),
          el("span", { class: "dir" }, String(x.publicacao_id ?? "") === String(p.id) ? el("span", { class: "s info" }, "desta publicação") : null, ab && x.prazo_fatal ? el("span", { class: "s crit" }, "fatal") : null,
            el("span", { class: "s" + (atras ? " late" : ab ? "" : " ok") }, ab ? (atras ? "atrasada" : x.status === "em_andamento" ? "fazendo" : "aberta") : "concluída"),
            el("span", { class: "q" }, (ab ? x.responsavel_nome : (x.concluida_por_nome || x.responsavel_nome)) || "sem responsável"))); };
      const linhaN = (n) => { const txt = el("p", {}, String(n.texto || "").trim()); const li = el("div", { class: "np-tp-h-n" }, el("span", { class: "d" }, dmaTs(n.quando) + (n.autor ? " · " + n.autor : "")), txt); txt.onclick = () => li.classList.toggle("ab"); txt.title = "Clique para ver o texto inteiro"; return li; };
      const LT = 3, LN = 3; const nVis = h.notas.slice(0, LN);
      /* 10/12 (pedido da equipe): as concluídas não ficam mais emendadas no fim da lista das abertas. Cada grupo tem o seu quadro, com título
         e contagem: primeiro o que já foi feito (as mais recentes), depois o que está em aberto, depois as anotações.
         15/12 (sócia): “Mostrar o histórico completo” troca os resumos (concluídas e anotações) por tudo o que foi registrado no processo,
         com o texto inteiro, na própria tela (feedProcesso). O quadro “Em aberto” continua à vista. */
      const cVis = concl.slice(0, LT); const quadro = (cls, titulo, linhas) => linhas.length ? el("div", { class: "np-tp-h-q " + cls }, el("div", { class: "np-tp-h-r" }, titulo), ...linhas) : null;
      if (histTudo && !histFeed) histFeed = feedProcesso(histPid, { tarefas: h.todas, publicacaoAtual: p.id });
      const corpo = el("div", { class: "np-tp-h-c" + (histTudo ? " completo" : "") },
        histTudo ? null : quadro("feitas", cVis.length < concl.length ? `Concluídas · ${cVis.length} mais recentes de ${concl.length}` : `Concluídas · ${concl.length}`, cVis.map(linhaT)),
        quadro("abertas", `Em aberto · ${abertas.length}`, abertas.map(linhaT)),
        histTudo ? null : quadro("notas", nVis.length < h.notas.length ? `Anotações da equipe · ${nVis.length} mais recentes de ${h.notas.length}` : `Anotações da equipe · ${h.notas.length}`, nVis.map(linhaN)),
        histTudo ? histFeed : null,
        el("div", { class: "np-tp-h-f" }, el("button", { type: "button", class: "lnk", "data-np-hist-completo": histTudo ? "1" : "0", "aria-expanded": String(histTudo), onclick: () => { histTudo = !histTudo; hcGravar(histTudo); histDesenha(); histBox.querySelector("[data-np-hist-completo]")?.focus(); /* o botão é redesenhado: o foco volta para ele (teclado e Esc continuam valendo) */ } }, histTudo ? "Ocultar o histórico completo" : "Mostrar o histórico completo"),
          el("a", { class: "lnk", href: "#processos/" + histPid, target: "_blank", rel: "noopener" }, "↗ abrir o processo")));
      histBox.replaceChildren(cab, corpo); };
    const histCarregar = async () => { const pid = p.processo_id || (E.vinc && E.vinc.tipo === "proc" ? E.vinc.id : null);
      if (!pid) { histPid = null; histDados = null; histBox.hidden = true; return; }
      if (histPid === pid) return; histPid = pid; histDados = null; histFeed = null; histTudo = hcLer(); histBox.hidden = false; histBox.open = false;
      histBox.replaceChildren(el("summary", {}, el("b", {}, "Histórico do processo"), el("span", {}, "carregando…")));
      try { const [t, r] = await Promise.all([
          SB.from("v_tarefas").select("id,numero,titulo,status,prazo,hora,prazo_fatal,concluida_em,responsavel_nome,concluida_por_nome,publicacao_id").eq("processo_id", pid).neq("status", "cancelada").order("prazo", { ascending: true, nullsFirst: false }).limit(300),
          SB.from("v_dossie").select("quando,autor,texto").eq("processo_id", pid).eq("origem", "registro").order("quando", { ascending: false }).limit(100)]);
        if (t.error || r.error) throw (t.error || r.error); if (histPid !== pid) return;
        histDados = { todas: t.data || [], tarefas: (t.data || []).filter((x) => !/^Analisar publicação/i.test(x.titulo || "")), notas: (r.data || []).filter((n) => String(n.texto || "").trim()) }; histBox.open = histDados.tarefas.length + histDados.notas.length > 0; histDesenha(); }
      catch (e) { console.warn("histórico do processo", e); if (histPid !== pid) return; histPid = null; histBox.replaceChildren(el("summary", {}, el("b", {}, "Histórico do processo"), el("span", {}, "não foi possível carregar"))); } };
    const pub = el("section", { class: "np-tp-pub", "aria-label": "Publicação" },
      el("div", { class: "np-tp-num" }, p.numero_processo || "sem número"),
      el("div", { class: "np-tp-meta" }, [p.tribunal, p.orgao, p.tipo_comunicacao, p.tipo_documento, p.classe].filter(Boolean).join(" · ")),
      el("div", { class: "np-tp-fichas" }, el("span", { class: "np-tp-m" }, "disponibilizada " + fmtD2(p.data_disponibilizacao)), p.prazo_tratamento ? el("span", { class: "np-tp-m" + (d != null && d <= 0 ? " late" : "") }, "tratar até " + fmtD2(p.prazo_tratamento)) : null, p.link ? el("a", { href: p.link, target: "_blank", rel: "noopener", class: "lnk" }, "↗ abrir no tribunal") : null),
      p.cliente_nome ? el("div", { class: "np-tp-meta" }, "Cliente: ", el("b", {}, p.cliente_nome)) : null,
      (p.destinatarios || []).length ? el("div", { class: "np-tp-meta" }, "Partes: " + p.destinatarios.map((x) => x.nome + (x.polo ? ` (${x.polo})` : "")).join(" · ")) : null, caixaSync, histBox, teor);
    // ----- 1. processo (só quando falta) -----
    /* 07/12 (controladoria): "Novo prazo" a partir da publicação já tratada. Abre esta mesma tela só com o bloco de prazo: o que for criado se soma
       às tarefas que a publicação já tem. A providência, quem tratou, quando e a observação do tratamento não mudam (o gatilho da tarefa só preenche
       o que está vazio e registra "tarefa criada" no histórico da publicação). */
    const ADD = !!opts.adicionar && !!p.providencia;
    const E = { vinc: null, prov: ADD ? "gerou_prazo" : (p.providencia || null), dataManual: false };
    let passoProc = null;
    if (!p.processo_id) {
      const caixa = el("div", { class: "np-tp-vinc" });
      const rotVinc = (v) => v.tipo === "proc" ? (() => { const x = procs.find((y) => y.id === v.id); return `${x?.numero_cnj || "processo s/ nº"} · ${nomeCli(x?.cliente_id)}`; })() : `novo processo em ${nomeCli(v.id)}`;
      const desenha = (modo) => { histCarregar();
        if (E.vinc) { caixa.replaceChildren(el("span", { class: "ok" }, "Vinculado a ", el("b", {}, rotVinc(E.vinc))), el("button", { type: "button", class: "lnk", onclick: () => { E.vinc = null; desenha(); } }, "desfazer")); return; }
        if (modo !== "busca" && p.cliente_sugerido_id) { const meus = procs.filter((x) => x.cliente_id === p.cliente_sugerido_id); const v = meus.length === 1 ? { tipo: "proc", id: meus[0].id } : { tipo: "cli", id: p.cliente_sugerido_id };
          caixa.replaceChildren(el("span", {}, "Parece ser de ", el("b", {}, p.cliente_sugerido_nome || nomeCli(p.cliente_sugerido_id))), el("button", { type: "button", class: "btn sm primary", onclick: () => { E.vinc = v; desenha(); } }, "Confirmar"), el("button", { type: "button", class: "btn sm", onclick: () => desenha("busca") }, "Escolher outro"), el("span", { class: "np-tp-nota" }, "ou deixe sem vínculo")); return; }
        const busca = inp("search", "", { placeholder: "Buscar por número do processo ou nome do cliente…", "aria-label": "Buscar processo ou cliente" }); const res = el("ul", { class: "np-tp-res" });
        const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        busca.oninput = () => { const q = norm(busca.value.trim()); res.replaceChildren(); if (q.length < 2) return; const qn = q.replace(/\D/g, "");
          const ps = procs.filter((x) => (qn.length >= 3 && String(x.numero_cnj || "").replace(/\D/g, "").includes(qn)) || norm(nomeCli(x.cliente_id)).includes(q)).slice(0, 6);
          const cs = (S.clientes || []).filter((c) => norm(c.nome).includes(q)).slice(0, 4);
          for (const x of ps) res.append(el("li", {}, el("button", { type: "button", onclick: () => { E.vinc = { tipo: "proc", id: x.id }; desenha(); } }, el("b", {}, x.numero_cnj || "s/ nº"), " · " + nomeCli(x.cliente_id) + (x.tipo_acao ? " · " + x.tipo_acao : ""))));
          for (const c of cs) res.append(el("li", {}, el("button", { type: "button", onclick: () => { E.vinc = { tipo: "cli", id: c.id }; desenha(); } }, "Criar o processo em ", el("b", {}, c.nome))));
          if (!ps.length && !cs.length) res.append(el("li", { class: "np-tp-nota" }, "Nada encontrado.")); };
        caixa.replaceChildren(busca, res, el("span", { class: "np-tp-nota" }, "Opcional. Se for de terceiro, deixe sem vínculo e use “Não é nosso”."));
      };
      desenha(); passoProc = el("div", { class: "np-tp-passo" }, el("div", { class: "np-tp-rot" }, "1. Processo", el("small", {}, "ainda não vinculado")), caixa);
    }
    const nP = passoProc ? 2 : 1;
    // ----- 2. providência em botões -----
    const OPC = [["gerou_prazo", "Criar tarefa ou prazo"], ["ciencia", "Só ciência"], ["nada_a_fazer", "Nada a fazer"], ["encaminhada", "Encaminhar"], ["duplicidade", "Não é nosso"]];
    const seg = el("div", { class: "np-tp-seg", role: "group", "aria-label": "O que fazer com esta publicação" }, ...OPC.map(([k, l]) => el("button", { type: "button", "data-o": k, "aria-pressed": "false", onclick: () => { E.prov = k; ajustar(); } }, l)));
    // ----- 3. campos -----
    const colOpts = { "": "— escolha —", ...Object.fromEntries(colab.map((c) => [c.id, c.nome])) };
    const meu = colab.find((c) => c.perfil_id === PP.perfil?.id);
    const para = sel(colOpts, p.encaminhada_para || ""), txt = el("textarea", { rows: 3, id: "tr-obs" }, p.observacao_tratamento || "");
    const tipo = sel(TT, "prazo"), titulo = inp("text", "", { placeholder: "Ex.: Contestar — prazo de 15 dias" }), resp = sel(colOpts, ""), prazo = inp("date", ""), fatal = el("input", { type: "checkbox", id: "tr-fatal" }), pri = sel({ "1": "Alta", "2": "Normal", "3": "Baixa" }, "2");
    const sug = () => { if (!titulo.value.trim() || titulo.dataset.auto === "1") { titulo.value = `${TT[tipo.value]} — ${p.numero_processo || "publicação"}`; titulo.dataset.auto = "1"; } }; titulo.oninput = () => { titulo.dataset.auto = "0"; }; tipo.onchange = sug; sug();
    const WF = T.workflows || []; const ATOS = window.PP_CADEIAS?.ATOS || {};
    const wfSel = sel({ "": "Tarefa simples (sem cadeia)", aud: "Audiência — avisos e comparecimento", ...Object.fromEntries(Object.entries(ATOS).map(([k, a]) => ["ato:" + k, "Analisar cabimento — " + a.nome.toLowerCase()])), ...Object.fromEntries(WF.map((w) => [w.codigo, w.nome + " · " + w.dias_legais + " dias"])) }, "");
    /* 09/12 (sócia): além das cadeias e dos modelos, o Tipo de prazo oferece todos os tipos de tarefa do sistema (Configurações › Tipos de tarefa).
       Escolher um deles abre uma tarefa simples, sem cadeia, com aquele título. As cadeias seguem iguais. */
    { const gCad = el("optgroup", { label: "Com cadeia ou modelo" }); for (const o of [...wfSel.options].slice(1)) gCad.append(o); if (gCad.children.length) wfSel.append(gCad);
      window.PP_TAREFAS?.tipos?.().then((ls) => { const fases = window.PP_TAREFAS.fasesTipos || [], grupos = new Map(); for (const t of ls || []) { const g = t.fase || "Outras"; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(t); }
        const ordem = [...grupos.keys()].sort((x, y) => { const ix = fases.indexOf(x), iy = fases.indexOf(y); return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy); });
        for (const g of ordem) { const og = el("optgroup", { label: "Tarefa sem cadeia · " + g }); for (const t of grupos.get(g)) og.append(el("option", { value: "tt:" + t.nome }, t.nome)); wfSel.append(og); } }).catch(() => {}); }
    const ttDe = () => (wfSel.value.startsWith("tt:") ? wfSel.value.slice(3) : null);
    const uf = window.PP_PRAZOS?.ufDoCnj(p.numero_processo); const confereId = T.confereId || null;
    const addUteis = (iso, n) => { if (!iso) return null; let dd = new Date(iso + "T12:00:00"), c = 0, step = n < 0 ? -1 : 1; while (c < Math.abs(n)) { dd.setDate(dd.getDate() + step); if (!window.PP_PRAZOS || window.PP_PRAZOS.ehUtil(dd, uf)) c++; } return dd.toISOString().slice(0, 10); };
    /* 26/11: as etapas vêm da regra única das cadeias (PP_CADEIAS): a conferência passa a cair um dia útil depois da meta de protocolo */
    const etapasDe = (w, fim) => window.PP_CADEIAS.etapas(w, fim, sUf.value || uf || null, { base: dBase.value });
    const fmtBR = curta;
    // contagem numa linha, calculando sozinha (mesma regra de PP_PRAZOS.calcular); a data pode ser alterada à mão
    const nDias = inp("number", "15", { min: 1, "aria-label": "Quantidade de dias" }), sTipo = sel({ uteis: "dias úteis (CPC)", corridos: "dias corridos" }, "uteis"), dBase = inp("date", p.data_disponibilizacao ? String(p.data_disponibilizacao).slice(0, 10) : "", { "aria-label": "Contar a partir de (disponibilização)" });
    const sUf = sel({ "": "só nacionais", ...Object.fromEntries("AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ").map((u) => [u, u])) }, uf || ""); for (const x of [sTipo, sUf]) x.setAttribute("aria-label", x === sTipo ? "Tipo de contagem" : "Feriados de");
    const resD = el("div", { class: "d" }, "Informe a contagem"), resE = el("div", { class: "e" }), notas = el("div", { class: "np-tp-notas", hidden: "" }), cadeiaBox = el("div", { class: "np-tp-cad", hidden: "" });
    const lnkComo = el("button", { type: "button", class: "lnk", "aria-expanded": "false", onclick: () => { notas.hidden = !notas.hidden; lnkComo.setAttribute("aria-expanded", String(!notas.hidden)); } }, "como foi contado");
    const fData = el("div", { class: "np-tp-f", hidden: "" }, el("label", { for: "tr-prazo" }, "Vencimento (alterado à mão)"), prazo); prazo.id = "tr-prazo";
    const lnkData = el("button", { type: "button", class: "lnk", onclick: () => { fData.hidden = !fData.hidden; if (!fData.hidden) prazo.focus(); } }, "alterar data");
    const renderCadeia = () => { const w = WF.find((x) => x.codigo === wfSel.value); if (!w) { cadeiaBox.hidden = true; return; } cadeiaBox.hidden = false; const fim = prazo.value; if (!fim) { cadeiaBox.replaceChildren(el("b", {}, "Tarefas que serão abertas"), el("span", { class: "np-tp-nota", style: "grid-column:1/-1" }, "Informe a contagem para ver as datas.")); return; }
      const et = etapasDe(w, fim); cadeiaBox.replaceChildren(el("b", {}, "Tarefas que serão abertas"), ...et.flatMap((x) => [el("span", {}, fmtBR(x.prazo)), el("span", {}, (x.grupo === "preparo" ? "Preparo: " : "") + window.PP_CADEIAS.rotuloEtapa(x, w).replace(/^./, (c) => (x.grupo === "preparo" ? c.toLowerCase() : c))), el("span", {}, x.para === "confere" ? (confereId ? "controladoria" : "quem recebe") : x.para === "revisor" ? (T.revisorId ? "revisão" : "quem recebe") : "quem recebe")]), ...(w.decisao_inicial ? [el("span", { class: "np-tp-nota", style: "grid-column:1/-1" }, "Antes: “" + w.decisao_inicial + "”, em 2 dias úteis.")] : [])); }; /* 29/11: replaceChildren(null) escrevia “null” na tela */
    const mostraFim = () => { const v = prazo.value; if (!v) { resD.textContent = "Informe a contagem"; resE.replaceChildren(); atualizarBotao(); return; } resD.textContent = "Vence em " + fmtD2(v); renderCadeia(); if (typeof sugIdeal === "function") sugIdeal(); atualizarBotao(); };
    const recalc = () => { const PZ = window.PP_PRAZOS; if (!PZ) { fData.hidden = false; return; } PZ.pronto().then(() => { const r = PZ.calcular({ base: dBase.value, dias: nDias.value, tipo: sTipo.value, uf: sUf.value || null });
      if (!r) { resE.replaceChildren("Informe a data-base e o número de dias."); return; } E.dataManual = false; prazo.value = r.fim;
      resE.replaceChildren(`${r.dias} ${r.tipo === "uteis" ? "dias úteis" : "dias corridos"}, contados de ${fmtBR(r.inicio)} · `, lnkComo, " · ", lnkData);
      notas.replaceChildren(r.notas.length ? el("div", {}, "Considerado: " + r.notas.join("; ")) : el("div", {}, "Sem feriados ou suspensões no período."), el("div", {}, "A contagem exclui o dia da publicação e inclui o do vencimento (CPC 224). Confira o prazo específico da intimação.")); mostraFim(); }); };
    for (const x of [nDias, sTipo, dBase, sUf]) x.onchange = recalc;
    prazo.addEventListener("change", () => { E.dataManual = true; resE.replaceChildren("data informada à mão · ", lnkData); mostraFim(); });
    wfSel.onchange = () => { const eraAto = !atoBox.hidden; montaAto(); if (atoDe()) { E.usada = null; for (const b of sugBox.querySelectorAll("button")) b.setAttribute("aria-pressed", "false"); return; } if (eraAto) recalc(); const w = WF.find((x) => x.codigo === wfSel.value); if (w) { nDias.value = w.dias_legais; titulo.value = w.nome + " — " + (p.numero_processo || "publicação"); titulo.dataset.auto = "1"; fatal.checked = true; if (E.usada && E.usadaGen && prazo.value) { E.dataManual = true; mostraFim(); } else recalc(); } const tt = ttDe(); if (tt) { titulo.value = tt; titulo.dataset.auto = "0"; } else if (!w && titulo.dataset.tt === "1") { titulo.value = ""; titulo.dataset.auto = "1"; sug(); } titulo.dataset.tt = tt ? "1" : "0"; fTipo.hidden = fTit.hidden = !!w || !!tt; renderCadeia(); atualizarBotao(); };
    const campo = (id, rot, ctl, obrig) => { ctl.id = ctl.id || id; return el("div", { class: "np-tp-f" }, el("label", { for: ctl.id }, rot, obrig ? el("b", { title: "obrigatório" }, " *") : null), ctl); };
    const fTipo = campo("tr-tipo", "Tipo da tarefa", tipo), fTit = campo("tr-tit", "Título da tarefa", titulo);
    const fConta = el("div", { class: "np-tp-f" }, el("span", { class: "np-tp-lab" }, "Contagem"), el("div", { class: "np-tp-conta" }, nDias, sTipo, dBase, sUf));
    const boxRes = el("div", { class: "np-tp-resb" }, el("div", {}, resD, resE), el("label", { class: "ck", for: "tr-fatal" }, fatal, "Prazo fatal"));
    /* 04/12 (parecer do coordenador jurídico e da controller): tarefa com prazo fatal leva duas datas — a fatal (o vencimento acima) e a ideal (meta interna).
       A ideal vem sugerida pela regra do escritório, em dias úteis (D-5 em prazo de 15 dias ou mais, D-3 de 8 a 14, D-2 até 7, véspera em prazo de 2 dias),
       e quem trata pode trocar. Nas cadeias (tipo de prazo escolhido), cada etapa já nasce com a sua data e todas levam o mesmo fatal. */
    const ideal = inp("date", ""); ideal.id = "tr-ideal"; let idealManual = false; ideal.addEventListener("change", () => { idealManual = true; });
    const fIdeal = el("div", { class: "np-tp-f np-tp-ideal", hidden: "" }, el("label", { for: "tr-ideal" }, "Prazo ideal", el("span", {}, " (meta interna; sugerida pela regra do escritório, pode trocar)")), ideal);
    const hojeTr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const sugIdeal = () => { const w = WF.find((x) => x.codigo === wfSel.value); fIdeal.hidden = !!w || !fatal.checked || !prazo.value || !!atoDe() || wfSel.value === "aud"; if (fIdeal.hidden || idealManual) { if (ideal.value && prazo.value && ideal.value > prazo.value) ideal.value = prazo.value; return; }
      const C = window.PP_CADEIAS, n = E.dataManual ? null : (+nDias.value || null), mp = C?.metaProtocolo ? C.metaProtocolo(n) : null; let dI = mp != null ? C.uteis(prazo.value, mp, sUf.value || null) : prazo.value; if (dI < hojeTr()) dI = hojeTr() <= prazo.value ? hojeTr() : prazo.value; ideal.value = dI; };
    fatal.addEventListener("change", sugIdeal);
    const maisBox = el("details", { class: "np-tp-mais" }, el("summary", {}, "Mais opções ", el("i", {}, "(título, prioridade)")), el("div", { class: "np-tp-grade" }, fTipo, fTit, campo("tr-pri", "Prioridade", pri)));
    /* análise do ato (0126): quem trata só diz qual é o ato, confere as datas das hipóteses e para quem vai; a cadeia nasce quando a análise é concluída */
    const atoBox = el("div", { class: "np-tp-ato", hidden: "" }); const hipIn = new Map(), hipSug = new Map();
    const atoKey = () => (wfSel.value.startsWith("ato:") ? wfSel.value.slice(4) : null); const atoDe = () => ATOS[atoKey()] || null;
    const hojeI = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const normR = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const hipAtual = () => (atoDe()?.hip || []).map((cod) => { const w = WF.find((x) => x.codigo === cod); return w ? { wf: cod, rotulo: w.nome, fim: hipIn.get(cod)?.value || null } : null; }).filter(Boolean);
    const prazoDaAnalise = () => { const d = window.PP_CADEIAS.prazoAnalise(dBase.value || hojeI(), hipAtual(), sUf.value || uf || null); return d && d < hojeI() ? hojeI() : d; };
    const montaAto = async () => { const a = atoDe(); atoBox.hidden = !a; for (const x of [fConta, boxRes, maisBox]) x.hidden = !!a; if (a) fIdeal.hidden = true; if (a) { notas.hidden = true; fData.hidden = true; cadeiaBox.hidden = true; } if (!a) return;
      try { await window.PP_PRAZOS?.pronto?.(); } catch (e) {}
      hipIn.clear(); hipSug.clear(); const linhas = [];
      for (const cod of a.hip) { const w = WF.find((x) => x.codigo === cod); if (!w) continue;
        const sg = (E.sug || []).find((z) => z.estado !== "descartado" && normR(z.rotulo).startsWith(normR(w.nome))); if (sg) hipSug.set(cod, sg);
        const calc = window.PP_PRAZOS?.calcular({ base: dBase.value, dias: w.dias_legais, tipo: w.tipo_contagem || "uteis", uf: sUf.value || null });
        const i = inp("date", sg?.data_sugerida || calc?.fim || "", { "aria-label": "Prazo de " + w.nome }); i.onchange = () => { atualizaAto(); }; hipIn.set(cod, i);
        linhas.push(el("li", {}, el("span", { class: "n" }, w.nome), i, el("span", { class: "np-tp-nota" }, sg ? "data sugerida" : w.dias_legais + " dias úteis"))); }
      const pe = el("div", { class: "np-tp-nota", id: "tr-ato-pe" }); const ja = el("input", { type: "checkbox", id: "tr-ja" }); ja.checked = !!E.ja; ja.onchange = () => { E.ja = ja.checked; atualizarBotao(); };
      atoBox.replaceChildren(el("div", { class: "r" }, "Prazos deste ato"), el("ul", {}, ...linhas), pe, el("small", {}, "Confira as datas. As tarefas da peça só nascem quando a análise for concluída, com o caminho escolhido."),
        el("label", { class: "ck np-tp-ja", for: "tr-ja" }, ja, "Já analisei: escolher o caminho agora")); atualizaAto(); };
    const atualizaAto = () => { const pe = atoBox.querySelector("#tr-ato-pe"); const d = prazoDaAnalise(); if (d) { prazo.value = d; E.dataManual = true; } if (pe) pe.replaceChildren("A análise vai para quem você escolher em “Para quem”, com prazo até ", el("b", {}, fmtD2(d)), "."); atualizarBotao(); };
    /* 28/11 (sócia): o controller pode abrir mais de uma tarefa no mesmo tratamento, para pessoas diferentes ou para a mesma.
       Cada linha tem título, para quem, data e prazo fatal; ninguém vem preenchido em "para quem" — quem trata escolhe.
       Tudo é gravado numa única operação junto com a tarefa principal (ou a cadeia, ou a análise): ou nascem todas, ou nenhuma. */
    const EX = []; const hojeIso = () => hojeI();
    const exLista = el("div", { class: "np-tp-ex-lista" });
    const exCab = el("div", { class: "np-tp-ex np-tp-ex-cab", "aria-hidden": "true", hidden: "" }, el("span", {}, "Tarefa"), el("span", {}, "Para quem"), el("span", {}, "Prazo"), el("span", {}, ""), el("span", {}, ""));
    const exTit = el("div", { class: "np-tp-rot2" }, "Outras tarefas desta publicação");
    const exAjuda = el("small", { class: "np-tp-nota" }, "Opcional. Cada tarefa vai para quem você escolher, ligada a esta publicação, ao processo e ao cliente.");
    const exVazio = () => { exCab.hidden = !EX.length; };
    const exNovo = (v = {}) => {
      const n = EX.length + 1;
      const t = inp("text", v.titulo || "", { placeholder: "O que fazer", "aria-label": "Tarefa " + n + ": título" });
      const r = sel({ ...colOpts, "": "— para quem? —" }, ""); r.setAttribute("aria-label", "Tarefa " + n + ": para quem");
      const d = inp("date", v.data || "", { "aria-label": "Tarefa " + n + ": prazo" });
      const f = el("input", { type: "checkbox", "aria-label": "Tarefa " + n + ": prazo fatal" }); f.checked = !!v.fatal;
      /* 03/12 (sócia): cada tarefa pode levar as suas instruções para quem vai recebê-la (opcional nas demais; a primeira é obrigatória) */
      const ins = el("textarea", { rows: 2, class: "np-tp-ex-ins", placeholder: "Instruções para esta tarefa (opcional)", "aria-label": "Tarefa " + n + ": instruções para quem vai fazer" }, v.ins || "");
      const x = { t, r, d, f, ins, chave: v.chave || null, hora: v.hora || null, desc: v.desc || null };
      d.addEventListener("change", () => { d.dataset.manual = "1"; });
      const rm = el("button", { type: "button", class: "lnk", "aria-label": "Remover a tarefa " + n, onclick: () => { EX.splice(EX.indexOf(x), 1); x.li.remove(); exVazio(); atualizarBotao(); } }, "remover");
      x.li = el("div", { class: "np-tp-ex" }, window.PP_TIPOS_TAREFA?.campo ? window.PP_TIPOS_TAREFA.campo(t) : t, r, d, el("label", { class: "ck" }, f, "fatal"), rm, ins);
      EX.push(x); exLista.append(x.li); exVazio(); atualizarBotao(); return x;
    };
    const exAdd = el("button", { type: "button", class: "btn sm np-tp-ex-add", onclick: () => { const x = exNovo({ data: wfSel.value === "aud" ? "" : (prazo.value || "") }); x.t.focus(); } }, "+ Adicionar outra tarefa");
    const exBox = el("div", { class: "np-tp-exbox" }, exTit, exCab, exLista, exAdd, exAjuda);
    /* modelo de audiência: quatro tarefas, sem responsável (o controller escolhe), datas calculadas a partir da data da audiência */
    const audData = inp("date", "", { id: "tr-aud-d" }), audHora = inp("time", "", { id: "tr-aud-h" }), audOrig = el("span", { class: "np-tp-nota" });
    const normA = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const lerAud = (txt) => { const m = /audiencia[^]{0,220}?(\d{2})\/(\d{2})\/(\d{4})(?:[^\d]{1,10}(\d{1,2})\s*(?::|h)\s*(\d{2}))?/.exec(normA(txt)); if (!m) return null; const d = `${m[3]}-${m[2]}-${m[1]}`; if (d < hojeIso()) return null; return { d, h: m[4] ? m[4].padStart(2, "0") + ":" + m[5] : "" }; };
    const ehAud = (txt) => /audiencia/.test(normA(txt)) && /(designad|agendad|redesignad|pauta|intimad|realizar)/.test(normA(txt));
    E.audSug = lerAud([p.resumo, p.texto].join(" \n "));
    const fmtBRl = (iso) => iso ? iso.split("-").reverse().join("/") : "";
    const quandoAud = () => fmtBRl(audData.value) + (audHora.value ? " às " + audHora.value : "");
    const MODELO_AUD = [
      { chave: "aud_avisar", tit: () => "Avisar o cliente da audiência de " + quandoAud(), data: () => audInicio() },
      { chave: "aud_ciencia", tit: () => "Ciência da audiência de " + quandoAud(), data: () => audInicio() },
      { chave: "aud_relembrar", tit: () => "Relembrar o cliente da audiência de " + quandoAud(), data: () => { const x = audData.value ? addUteis(audData.value, -3) : ""; return x && x < hojeIso() ? hojeIso() : x; } },
      { chave: "aud_comparecer", tit: () => "Audiência" + (audHora.value ? " às " + audHora.value : "") + " — realizar e registrar o que foi feito", data: () => audData.value, fatal: true, hora: () => audHora.value || null,
        desc: "Depois da audiência, registre no andamento o que foi feito: resultado, propostas, acordo e próximos passos. A tarefa só é concluída com esse registro." } ];
    const audInicio = () => { const b = dBase.value || (p.data_disponibilizacao ? String(p.data_disponibilizacao).slice(0, 10) : hojeIso()); const x = addUteis(b, 1); return x < hojeIso() ? hojeIso() : x; };
    const audAtualizar = () => { for (const x of EX) { const m = MODELO_AUD.find((k) => k.chave === x.chave); if (!m) continue; if (!x.t.dataset.manual) x.t.value = m.tit() + " — " + (p.numero_processo || "publicação"); if (!x.d.dataset.manual) x.d.value = m.data() || ""; x.hora = m.hora ? m.hora() : null; } atualizarBotao(); };
    audData.onchange = () => { audOrig.textContent = ""; audAtualizar(); }; audHora.onchange = audAtualizar;
    const audBox = el("div", { class: "np-tp-aud", hidden: "" },
      el("div", { class: "np-tp-grade" }, campo("tr-aud-d", "Data da audiência", audData, true), campo("tr-aud-h", "Hora", audHora)), audOrig,
      el("small", { class: "np-tp-nota" }, "Avisar o cliente e dar ciência: dia útil seguinte à publicação. Relembrar o cliente: 3 dias úteis antes. No dia: prazo fatal, com o registro do que foi feito. Escolha para quem vai cada uma; você pode mudar datas, apagar ou acrescentar tarefas."));
    const fResp = campo("tr-resp", "Para quem", resp, true);
    const montaAud = async () => { const on = wfSel.value === "aud"; audBox.hidden = !on; fResp.hidden = on; exTit.textContent = on ? "Tarefas da audiência" : "Outras tarefas desta publicação";
      if (!on) { for (const x of EX.filter((y) => y.chave && y.chave.startsWith("aud_"))) { EX.splice(EX.indexOf(x), 1); x.li.remove(); } exVazio(); return; }
      for (const x of [fConta, boxRes, fIdeal, maisBox, notas, fData, cadeiaBox, atoBox]) x.hidden = true;
      try { await window.PP_PRAZOS?.pronto?.(); } catch (e) {}
      if (!audData.value && E.audSug) { audData.value = E.audSug.d; audHora.value = E.audSug.h || ""; audOrig.textContent = "Data lida do teor. Confira antes de salvar."; }
      if (!EX.some((y) => y.chave && y.chave.startsWith("aud_"))) { const outras = EX.splice(0); exLista.replaceChildren(); for (const m of MODELO_AUD) exNovo({ chave: m.chave, fatal: !!m.fatal, desc: m.desc || null }); for (const o of outras) { EX.push(o); exLista.append(o.li); } }
      for (const x of EX) x.t.addEventListener("input", () => { x.t.dataset.manual = "1"; }, { once: true });
      audAtualizar(); };
    const audDica = el("div", { class: "np-tp-audica", hidden: "" }, el("span", {}, "Intimação de audiência?"),
      el("button", { type: "button", class: "btn sm", onclick: () => { E.prov = "gerou_prazo"; wfSel.value = "aud"; wfSel.onchange(); ajustar(); } }, "Usar o modelo de audiência"));
    const mostrarDica = (txt) => { if (ehAud(txt)) audDica.hidden = false; };
    mostrarDica([p.tipo_documento, p.tipo_comunicacao, p.resumo, p.texto].join(" "));
    { const orig = wfSel.onchange; wfSel.onchange = () => { const era = !audBox.hidden; montaAud(); rotular(); if (wfSel.value === "aud") { atualizarBotao(); return; } orig(); if (era && !prazo.value) recalc(); }; }
    const blocoPrazo = el("div", { class: "np-tp-passo", "data-v": "gerou_prazo" }, el("div", { class: "np-tp-rot" }, (nP + 1) + ". Prazo e responsável"),
      el("div", { class: "np-tp-grade" }, campo("tr-wf", "Tipo de prazo", wfSel), fResp),
      audBox, atoBox, fConta, boxRes, fIdeal, notas, fData, cadeiaBox, maisBox, exBox);
    const blocoEnc = el("div", { class: "np-tp-passo", "data-v": "encaminhada" }, el("div", { class: "np-tp-grade" }, campo("tr-para", "Encaminhar para", para, true)));
    const rotTxt = el("label", { for: "tr-obs" }); const fTxt = el("div", { class: "np-tp-f", hidden: "" }, rotTxt, txt);
    const vazio = el("div", { class: "np-tp-vazio" }, "Escolha uma opção acima. Só aparecem os campos da opção escolhida.");
    const planBox = el("div", { class: "np-tp-plano", hidden: "" });
    /* 04/12 (parecer, item 2.3): antes de decidir, quem trata vê se a mesma intimação já chegou por outra fonte e a regra do escritório para o prazo.
       Regra geral: o prazo conta da publicação no Diário; a captura do portal é aviso antecipado. Exceções: intimação pessoal ou feita pelo próprio portal. */
    const dupBox = el("div", { class: "np-tp-dup", hidden: "" });
    { const viz = PUB.vizinhas?.(p) || [], par = PUB.par?.(p) || null, portal = !!PUB.soPortal?.(p), fmtV = (iso) => fmtD2(iso);
      if (portal) dupBox.append(el("p", { class: "np-tp-dup-r" }, el("b", {}, "Captura do portal, ainda sem publicação no Diário. "), "Regra do escritório: o prazo conta da publicação no Diário de Justiça. Use esta captura como aviso antecipado. Se a intimação for pessoal ou feita pelo próprio portal, o prazo conta daqui."));
      if (par) { const qual = par.origem === "djen" ? "a publicação do Diário" : "a captura do portal";
        dupBox.append(el("p", { class: "np-tp-dup-a" }, el("b", {}, par.tratada ? "Esta intimação pode já ter sido tratada. " : "Esta intimação pode estar repetida na lista. "), `Mesmo processo e mesmo tipo de ato: ${qual} de ${fmtV(par.data)}` + (par.tratada ? `, já tratada${par.tarefa ? " e com tarefa aberta" : ""}. Confira antes de criar outra tarefa.` : ", ainda a analisar. Trate uma e registre a outra como repetição.")));
        dupBox.append(el("button", { type: "button", class: "btn sm np-tp-dup-b", onclick: () => { E.prov = "nada_a_fazer"; if (!txt.value.trim()) txt.value = `Mesma intimação d${par.origem === "djen" ? "a publicação do Diário" : "a captura do portal"} de ${fmtV(par.data)}${par.tratada ? ", já tratada" : ""}.`; ajustar(); txt.focus(); } }, "É a mesma intimação: registrar como repetição")); }
      if (viz.length && typeof PUB.listaVizinhas === "function") dupBox.append(el("details", { class: "np-tp-dup-d", open: par ? "" : null }, el("summary", {}, `Outras publicações deste processo por perto (${viz.length})`), PUB.listaVizinhas(p)));
      dupBox.hidden = !dupBox.children.length; }
    const dec = el("section", { class: "np-tp-dec", "aria-label": "Decisão" }, planBox, dupBox, passoProc, ADD ? el("div", { class: "np-tp-passo np-tp-add" }, el("div", { class: "np-tp-rot" }, "Novo prazo desta publicação"), el("div", { class: "np-tp-nota" }, "Esta publicação já foi tratada" + (p.tratada_por_nome ? " por " + p.tratada_por_nome : "") + (p.tratada_em ? " em " + new Date(p.tratada_em).toLocaleDateString("pt-BR") : "") + ". O que for criado aqui se soma às tarefas que ela já tem (veja o histórico do processo ao lado); a providência registrada não muda."), audDica, sugBox) : el("div", { class: "np-tp-passo" }, el("div", { class: "np-tp-rot" }, nP + ". O que fazer com esta publicação"), seg, audDica, sugBox), vazio, blocoPrazo, blocoEnc, fTxt);
    const body = el("div", { class: "np-tp" }, pub, dec);
    // rótulo do botão diz o que vai acontecer
    let btnSalvar = null;
    const ROT = { ciencia: "Registrar ciência", nada_a_fazer: "Registrar: nada a fazer", encaminhada: "Encaminhar", duplicidade: "Registrar: não é nosso" };
    function atualizarBotao() { if (!btnSalvar) return; let r = "Escolha uma opção"; const nx = EX.length; if (E.prov === "gerou_prazo" && atoDe()) r = (E.ja ? "Abrir a análise e escolher o caminho" : "Abrir a análise e concluir") + (nx ? ` (+${nx} tarefa${nx > 1 ? "s" : ""})` : ""); else if (E.prov === "gerou_prazo" && wfSel.value === "aud") r = nx ? `Criar ${nx} tarefa${nx > 1 ? "s" : ""} e concluir` : "Inclua ao menos uma tarefa"; else if (E.prov === "gerou_prazo") { const w = WF.find((x) => x.codigo === wfSel.value); const n = (w ? etapasDe(w, prazo.value || "2000-01-03").length + (w.decisao_inicial ? 1 : 0) : 1) + nx; r = n > 1 ? `Criar ${n} tarefas e concluir` : "Criar tarefa e concluir"; } else if (E.prov) r = ROT[E.prov]; if (ADD) r = r.replace(" e concluir", ""); btnSalvar.textContent = r; btnSalvar.classList.toggle("np-tp-espera", !E.prov); }
    function rotular() {
      const gp = E.prov === "gerou_prazo", aud = gp && wfSel.value === "aud";
      rotTxt.replaceChildren(gp ? (aud ? "Instruções para as tarefas da audiência" : "Instruções para a tarefa") : "Observação", gp ? el("b", { class: "np-tp-obr", "aria-hidden": "true" }, " *") : "", el("span", {}, gp ? ` (obrigatório · vai para a tarefa${meu ? ", como vinda de " + meu.nome + "," : ""} e para o histórico da publicação)` : " (opcional)"));
      txt.required = gp; txt.setAttribute("aria-required", String(gp));
      /* a instrução da tarefa principal fica logo depois dela, antes de "Outras tarefas" */
      if (gp) { if (fTxt.nextSibling !== exBox) blocoPrazo.insertBefore(fTxt, exBox); } else if (fTxt.parentNode !== dec) dec.append(fTxt); }
    function ajustar() { for (const b of seg.children) b.setAttribute("aria-pressed", String(b.dataset.o === E.prov)); vazio.hidden = !!E.prov; blocoPrazo.hidden = E.prov !== "gerou_prazo"; blocoEnc.hidden = E.prov !== "encaminhada"; fTxt.hidden = !E.prov;
      rotular();
      txt.placeholder = E.prov === "encaminhada" ? "O que a pessoa precisa decidir…" : E.prov === "gerou_prazo" ? "O que precisa ser feito…" : "O que foi feito ou por quê…";
      if (E.prov === "gerou_prazo" && !prazo.value && !E.dataManual) recalc(); atualizarBotao(); }
    /* 26/11 (19h58, sócia): quando a tarefa nasce aqui a partir de um prazo sugerido, a conferência desse prazo é registrada junto (mesma regra de
       sempre: data igual = confirmado; data diferente = corrigido; fatal ou data posterior entram em revisão). Sem isso o prazo ficava “a conferir”
       e a conferência antiga abriria uma segunda tarefa. A conferência é registrada sem criar tarefa: as tarefas são as desta tela. */
    const conferirSugestao = async (z, data, ehFatal, nota) => { if (!z || z.estado !== "sugerido") return null; const igual = data === z.data_sugerida;
      const { error } = await SB.rpc("publicacao_prazo_conferir", { p_prazo: z.id, p_decisao: igual ? "confirmar" : "corrigir", p_data: igual ? null : data, p_fatal: !!ehFatal, p_obs: nota, p_tarefa: false, p_responsavel: null });
      return error ? (error.message || "erro") : null; };
    /* 26/11 (20h13, sócia): quando o prazo não é de cabimento, a plataforma só diz “manifestação” — não sabe se é réplica, contrarrazões, provas…
       Por isso esse prazo aparece sem nome de peça (“Prazo do ato”): “Usar” leva só a data, e quem trata escolhe o tipo em “Tipo de prazo”. */
    const generico = (z) => /^manifestacao/.test(String(z?.rotulo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()) || !String(z?.rotulo || "").trim();
    const usarSugestao = (z) => { const gen = generico(z); E.usada = z; E.usadaGen = gen; E.prov = "gerou_prazo"; E.dataManual = true; prazo.value = z.data_sugerida; const rot = gen ? "prazo do ato" : String(z.rotulo || "Cumprir prazo").trim();
      if (!wfSel.value && !gen) { titulo.value = rot + " — " + (p.numero_processo || "publicação"); titulo.dataset.auto = "0"; }
      ajustar(); resE.replaceChildren((gen ? "data do prazo do ato — escolha o tipo em “Tipo de prazo” e confira nos autos · " : "data sugerida (" + rot + ") — confira nos autos · "), lnkData); mostraFim(); for (const b of sugBox.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.z === String(z.id))); };
    /* 0127: recurso planejado — se neste processo há “Aguardar julgamento dos embargos” aberta, a tela avisa e, com um clique, abre a cadeia do recurso contando desta publicação */
    const chegando = [];   /* 10/12 (fluidez): o que esta tela busca depois de aberta — ver "np-tp-esperando" no fim */
    chegando.push((async () => { if (!p.processo_id) return; try {
      const { data } = await SB.from("tarefas").select("id,analise,responsavel_id,workflow_codigo,created_at").eq("processo_id", p.processo_id).eq("etapa_codigo", "aguardar_ed").in("status", ["aberta", "em_andamento"]).order("created_at", { ascending: false }).limit(1);
      const esp = (data || [])[0]; if (!esp) return; const a = esp.analise || {}, cod = a.planeja || esp.workflow_codigo, w = WF.find((x) => x.codigo === cod), nome = a.planeja_rotulo || w?.nome || "recurso";
      const quando = a.decidido_em ? fmtD2(String(a.decidido_em).slice(0, 10)) : (esp.created_at ? fmtD2(String(esp.created_at).slice(0, 10)) : null);
      const sim = () => { if (!w) { toast("O fluxo deste recurso não está cadastrado; abra a tarefa à mão"); return; } E.espera = esp; E.prov = "gerou_prazo"; wfSel.value = w.codigo; if (esp.responsavel_id && [...resp.options].some((o) => o.value === esp.responsavel_id)) resp.value = esp.responsavel_id; wfSel.onchange(); ajustar();
        planBox.replaceChildren(el("p", {}, el("b", {}, "Abrindo a cadeia de " + nome.toLowerCase() + "."), el("small", {}, "O prazo é contado desta publicação. Confira a contagem abaixo; ao salvar, a tarefa de espera é encerrada.")), el("button", { type: "button", class: "btn sm", onclick: () => { E.espera = null; desenhaPlano(); } }, "Desfazer")); };
      const desenhaPlano = () => planBox.replaceChildren(el("p", {}, el("b", {}, "Recurso planejado neste processo: " + nome.toLowerCase() + "."), el("small", {}, "Decidido" + (a.decidido_por_nome ? " por " + a.decidido_por_nome : "") + (quando ? " em " + quando : "") + ", ao analisar o ato anterior. Esta intimação é o julgamento dos embargos?")),
        el("button", { type: "button", class: "btn sm np-tp-sim", onclick: sim }, "Sim, abrir " + (/^[aeiou]/i.test(nome) ? "a " : "o ") + nome.toLowerCase()), el("button", { type: "button", class: "btn sm", onclick: () => { planBox.hidden = true; } }, "Não é"));
      desenhaPlano(); planBox.hidden = false;
    } catch (e) {} })());
    chegando.push((async () => { try {
      const [f, z] = await Promise.all([SB.from("publicacao_fontes").select("publicacao_id,fonte,resumo:bruto->>resumo,tipo_ato:bruto->>tipo_ato").eq("publicacao_id", p.id).eq("fonte", "sync"),
        SB.from("publicacao_prazos").select("id,publicacao_id,origem,rotulo,data_sugerida,estado,data_conferida,tarefa_id").eq("publicacao_id", p.id).order("data_sugerida")]);
      const fonte = (f.data || []).filter((x) => String(x.publicacao_id) === String(p.id) && x.fonte === "sync" && String(x.resumo || "").trim()).sort((a, b) => String(b.resumo).length - String(a.resumo).length)[0];
      if (fonte) { mostrarDica(String(fonte.tipo_ato || "").replace(/_/g, " ") + " " + fonte.resumo); if (!E.audSug) E.audSug = lerAud(fonte.resumo); if (wfSel.value === "aud" && !audData.value && E.audSug) montaAud(); }
      if (fonte) { caixaSync.replaceChildren(el("div", { class: "r" }, "Resumo", fonte.tipo_ato ? el("span", {}, " · " + fonte.tipo_ato) : null), el("p", {}, String(fonte.resumo).trim()), el("small", {}, "Resumo automático. Vale o teor abaixo.")); caixaSync.hidden = false; }
      const pz = (z.data || []).filter((x) => String(x.publicacao_id) === String(p.id) && x.estado !== "descartado" && x.data_sugerida);
      E.sug = pz; if (atoDe()) montaAto();
      if (pz.length) { sugBox.replaceChildren(el("div", { class: "r" }, pz.length === 1 ? "Prazo sugerido" : "Prazos sugeridos"),
          el("ul", {}, ...pz.map((x) => { const conf = x.estado !== "sugerido"; return el("li", {}, el("span", { class: "n" }, generico(x) ? "Prazo do ato" : x.rotulo), el("span", { class: "d" }, fmtD2(conf && x.data_conferida ? x.data_conferida : x.data_sugerida)),
            conf ? el("span", { class: "np-tp-nota" }, x.tarefa_id ? "já conferido, com tarefa" : "já conferido") : el("button", { type: "button", class: "btn sm", "data-z": String(x.id), "aria-pressed": "false", title: "Preenche a data e o título da tarefa com esta sugestão. Você confere e pode alterar.", onclick: () => usarSugestao(x) }, "Usar")); })),
          el("small", {}, "Sugestão automática, não é prazo do escritório. “Usar” só preenche; confira o ato, a regra e o calendário do juízo." + (pz.some(generico) ? " No “Prazo do ato”, escolha você o tipo de prazo." : "") + (!audDica.hidden ? " Em intimação de audiência, este prazo genérico costuma não se aplicar: use o modelo de audiência." : ""))); sugBox.hidden = false; }
    } catch (e) { /* sem o Sync (ou sem permissão de leitura) a tela segue como sempre */ } })());
    modal(ADD ? "Novo prazo desta publicação" : "Tratar publicação", body, async () => {
      if (!E.prov) throw new Error("Escolha o que fazer com esta publicação");
      const obsTxt = txt.value.trim();
      const modoAud = E.prov === "gerou_prazo" && wfSel.value === "aud";
      if (E.prov === "gerou_prazo" && modoAud) { if (!audData.value) throw new Error("Informe a data da audiência"); if (!EX.length) throw new Error("Inclua ao menos uma tarefa da audiência"); }
      else if (E.prov === "gerou_prazo") { if (!resp.value) throw new Error("Escolha para quem vai a tarefa"); if (!prazo.value) throw new Error("Informe o prazo da tarefa"); }
      if (E.prov === "gerou_prazo" && !obsTxt) { txt.focus(); throw new Error(modoAud ? "Escreva as instruções para as tarefas da audiência" : "Escreva as instruções da tarefa: o que a pessoa precisa fazer"); }
      /* 09/12 (sócia): as outras tarefas também saem da lista de tipos de tarefa. As do modelo de audiência (com chave) têm título próprio e ficam de fora. */
      const tiposEx = E.prov === "gerou_prazo" && EX.some((x) => !x.chave) ? await (window.PP_TIPOS_TAREFA?.tipos?.() || Promise.resolve([])).catch(() => []) : [];
      const normEx = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      if (E.prov === "gerou_prazo") EX.forEach((x, i) => { const q = EX.length > 1 ? ` (tarefa ${i + 1}${x.t.value.trim() ? ": " + x.t.value.trim().slice(0, 40) : ""})` : ""; if (!x.t.value.trim()) throw new Error((x.chave ? "Dê um título à tarefa" : "Escolha na lista o que fazer") + q);
        if (!x.chave && tiposEx.length) { const daLista = tiposEx.find((y) => normEx(y.nome) === normEx(x.t.value)); if (!daLista) { x.t.focus(); throw new Error("Escolha uma tarefa da lista" + q + ". O que for específico vai nas instruções."); } x.t.value = daLista.nome; } if (!x.r.value) throw new Error("Escolha para quem vai a tarefa" + q); if (!x.d.value) throw new Error("Informe o prazo da tarefa" + q); });
      if (E.prov === "encaminhada" && !para.value) throw new Error("Escolha para quem encaminhar");
      // vínculo
      let processo_id = p.processo_id, cliente_id = p.cliente_id;
      if (!processo_id && E.vinc?.tipo === "proc") { const { error } = await SB.from("publicacoes").update({ processo_id: E.vinc.id }).eq("id", p.id); if (error) throw new Error(error.message); processo_id = E.vinc.id; cliente_id = procs.find((x) => x.id === processo_id)?.cliente_id || null; }
      else if (!processo_id && E.vinc?.tipo === "cli") { const { data, error } = await SB.from("processos").insert({ cliente_id: E.vinc.id, numero_cnj: p.numero_processo || null, tribunal: p.tribunal || null, vara: p.orgao || null, tipo_acao: p.classe || null, polo: "passivo", status: "ativo", visivel_cliente: false, fonte: "djen" }).select("id").single(); if (error) throw new Error(error.code === "23505" ? "Já existe processo com este número — escolha-o na busca" : error.message); processo_id = data.id; cliente_id = E.vinc.id; await SB.from("publicacoes").update({ processo_id }).eq("id", p.id); }
      if (E.prov === "gerou_prazo") {
        // a tarefa leva uma linha de origem (sem copiar o teor: ela já fica ligada à publicação) + o texto de quem tratou
        const origem = `Publicação de ${fmtD2(p.data_disponibilizacao)} · ${[p.tribunal, p.orgao, p.tipo_documento || p.tipo_comunicacao].filter(Boolean).join(" · ")} · processo ${p.numero_processo || "s/ nº"}${p.cliente_nome ? " · " + p.cliente_nome : ""}`;
        const descricao = [origem, obsTxt].filter(Boolean).join("\n\n");
        const w = WF.find((x) => x.codigo === wfSel.value); const ato = atoDe();
        const quem = meu ? "Instruções de " + meu.nome + ":\n" : "";
        const exDesc = (x) => { const own = x.ins.value.trim(); return [origem, modoAud ? obsTxt : null, x.desc, own ? quem + own : null].filter(Boolean).join("\n\n"); };
        const exRows = EX.map((x) => ({ titulo: x.t.value.trim(), descricao: exDesc(x), cliente_id: cliente_id || null, processo_id: processo_id || null, responsavel_id: x.r.value, nucleo: "juridico", prazo: x.d.value, prazo_fatal: x.f.checked, prioridade: 2, status: "aberta", publicacao_id: p.id, ...(x.hora ? { hora: x.hora } : {}) }));
        const maisTxt = exRows.length ? ` e mais ${exRows.length} tarefa${exRows.length > 1 ? "s" : ""}` : "";
        if (modoAud) {
          const { error } = await SB.from("tarefas").insert(exRows); if (error) throw new Error("Não foi possível criar as tarefas da audiência: " + error.message);
          toast(`${exRows.length} tarefa${exRows.length > 1 ? "s" : ""} da audiência criada${exRows.length > 1 ? "s" : ""}`);
        } else if (ato) {
          const hip = hipAtual(); if (!hip.length || hip.some((h) => !h.fim)) throw new Error("Informe a data de cada prazo deste ato");
          const rowA = { titulo: `Analisar cabimento — ${ato.nome.toLowerCase()} · ${p.numero_processo || "publicação"}`, descricao, cliente_id: cliente_id || null, processo_id: processo_id || null, responsavel_id: resp.value, nucleo: "juridico", prazo: prazoDaAnalise(), prazo_fatal: false, prioridade: 1, status: "aberta", publicacao_id: p.id, etapa_codigo: "analise_ato",
            analise: { ato: atoKey(), base: dBase.value || null, uf: sUf.value || uf || null, numero: p.numero_processo || null, hip } };
          const { data: novas, error } = exRows.length ? await SB.from("tarefas").insert([rowA, ...exRows]).select("id,titulo") : await SB.from("tarefas").insert(rowA).select("id,titulo").single(); if (error) throw new Error("Não foi possível abrir a análise: " + error.message);
          const lst = Array.isArray(novas) ? novas : novas ? [novas] : []; const nova = lst.find((x) => x.titulo === rowA.titulo) || lst[0];
          if (E.ja && nova?.id) setTimeout(() => window.PP_TAREFAS?.concluirAnalise?.({ id: nova.id, titulo: nova.titulo, etapa_codigo: "analise_ato", numero_cnj: p.numero_processo, cliente_nome: p.cliente_nome }), 400);
          for (const h of hip) { const z = hipSug.get(h.wf); if (z) await conferirSugestao(z, h.fim, false, "Prazo levado para a análise de cabimento, na tela de tratamento."); }
          toast("Análise aberta para " + (colab.find((c) => c.id === resp.value)?.nome || "o responsável") + maisTxt);
        } else if (w) {
          const cadeia = crypto.randomUUID(); const et = etapasDe(w, prazo.value); const base = { descricao, cliente_id: cliente_id || null, processo_id: processo_id || null, nucleo: "juridico", prioridade: +pri.value, status: "aberta", publicacao_id: p.id, cadeia_id: cadeia, workflow_codigo: w.codigo };
          const rows = [];
          if (w.decisao_inicial) rows.push({ ...base, titulo: w.decisao_inicial + " — " + (p.numero_processo || "publicação"), responsavel_id: resp.value, prazo: addUteis(p.data_disponibilizacao || prazo.value, 2) || prazo.value, prazo_fatal: false, etapa_codigo: "analisar", descricao: (base.descricao || "") + "\n\nAo concluir, diga no andamento se cabe ou não. A cadeia (confeccionar → protocolar → conferir) já está aberta; se não couber, cancele as demais." });
          { const { cadeia_id: _c, workflow_codigo: _w, descricao: _d, ...comum } = base; rows.push(...window.PP_CADEIAS.linhas(w, prazo.value, sUf.value || uf || null, { base: dBase.value, comum, respId: resp.value, confereId, revisorId: T.revisorId || null, revisorSubId: T.revisorSubId || null, desc: base.descricao || "" })); }
          const { error } = await SB.from("tarefas").insert([...rows, ...exRows]); if (error) throw new Error("Não foi possível abrir a cadeia: " + error.message);
          toast(`Cadeia aberta: ${rows.length} tarefas` + maisTxt);
          /* recurso planejado: esta era a intimação do julgamento dos embargos — a tarefa de espera se encerra */
          if (E.espera) { try { await SB.from("tarefas").update({ status: "concluida" }).eq("id", E.espera.id); if (typeof comentar === "function") await comentar(E.espera.id, `Julgamento dos embargos intimado (publicação de ${fmtD2(p.data_disponibilizacao)}). Cadeia de ${w.nome} aberta contando dessa data.`); } catch (e) {} }
        } else {
          const row = { titulo: titulo.value.trim() || TT[tipo.value], descricao, cliente_id: cliente_id || null, processo_id: processo_id || null, responsavel_id: resp.value, nucleo: "juridico", prazo: fatal.checked ? (ideal.value && ideal.value <= prazo.value ? ideal.value : prazo.value) : prazo.value, prazo_fatal: fatal.checked, ...(fatal.checked ? { fatal_em: prazo.value } : {}), prioridade: +pri.value, status: "aberta", publicacao_id: p.id };
          const { error } = await SB.from("tarefas").insert(exRows.length ? [row, ...exRows] : row); if (error) throw new Error("Não foi possível criar a tarefa");
        }
        if (obsTxt && !ADD) await SB.from("publicacoes").update({ observacao_tratamento: obsTxt }).eq("id", p.id);
        let pend = null; if (!ato && !modoAud && E.usada && prazo.value) pend = await conferirSugestao(E.usada, prazo.value, w ? true : fatal.checked, "Conferido na tela de tratamento, ao criar a tarefa." + (obsTxt ? " " + obsTxt.slice(0, 200) : ""));
        if (!ato && !modoAud) toast(pend ? "Tarefa criada. O prazo sugerido continua a conferir: " + pend : (exRows.length ? `${exRows.length + 1} tarefas criadas` + (ADD ? "" : " e publicação tratada") : (ADD ? "Novo prazo criado nesta publicação" : "Tarefa criada e publicação tratada")));
      } else {
        const { error } = await SB.rpc("publicacao_tratar", { p_id: p.id, p_providencia: E.prov, p_obs: obsTxt || null, p_encaminhar: E.prov === "encaminhada" ? para.value : null }); if (error) throw new Error(error.message);
        toast("Publicação tratada");
      }
      try { opts.aoRegistrar?.(); } catch (_) {}
      recarregar();
    }, typeof opts.detalhes === "function" ? el("button", { class: "btn", type: "button", title: "Situação, prazos sugeridos, fontes e histórico", onclick: () => { $("#modalHost").replaceChildren(); opts.detalhes(); } }, "Ver detalhes e histórico") : null);
    const host = $("#modalHost"); btnSalvar = host?.querySelector(".np-f-salvar") || host?.querySelector("button.btn.primary");
    const card = host?.querySelector(".card.np-modal-v3") || host?.querySelector(".modal > .card"); if (card) { card.classList.add("np-modal-wide", "np-tp-card"); if (!card.classList.contains("np-modal-v3")) card.style.maxWidth = "1080px"; }
    ajustar(); chegando.push(histCarregar());
    /* 10/12 (fluidez): o histórico do processo, o resumo, os prazos sugeridos e o recurso planejado chegavam um a um, depois de a janela
       já estar na tela, e empurravam o texto da publicação e as opções (salto medido em produção: 0,13). Agora o conteúdo aparece de uma
       vez, quando os três chegaram ou em 700 ms, o que vier primeiro. O título e os botões da janela aparecem na hora. Nada muda no que
       é lido ou gravado. */
    if (card && body?.classList) { let visto = false; const mostrar = () => { if (visto) return; visto = true; body.classList.remove("np-tp-esperando"); body.classList.add("np-tp-chegou"); };
      body.classList.add("np-tp-esperando"); setTimeout(mostrar, 700); Promise.allSettled(chegando).then(mostrar); }
    if (!p.lida) SB.from("publicacoes").update({ lida: true }).eq("id", p.id).then(() => { p.lida = true; });
  }
  async function reabrir(p) { if (!confirm("Reabrir o tratamento desta publicação?")) return; const { error } = await SB.rpc("publicacao_reabrir", { p_id: p.id }); if (error) toast(error.message); else { toast("Reaberta"); recarregar(); } }
  async function modalHistorico(p) {
    const { data } = await SB.from("publicacao_historico").select("*").eq("publicacao_id", p.id).order("em");
    const lista = (data || []).length ? el("ul", { class: "tl" }, (data || []).map((h) => el("li", {}, el("div", { class: "d" }, fmtDH(h.em) + " · " + (ACAO[h.acao] || h.acao) + (h.por_nome ? " · " + h.por_nome : "")),
      h.detalhe && Object.keys(h.detalhe).length ? el("div", { class: "note" }, [h.detalhe.providencia ? "Providência: " + (PROV[h.detalhe.providencia]?.[0] || h.detalhe.providencia) : null, h.detalhe.observacao ? "Obs.: " + h.detalhe.observacao : null, h.detalhe.titulo ? "Tarefa: " + h.detalhe.titulo + (h.detalhe.prazo ? " (prazo " + fmtDt(h.detalhe.prazo) + ")" : "") : null].filter(Boolean).join(" · ")) : null))) : el("div", { class: "note" }, "Sem histórico.");
    modal("Histórico da publicação", el("div", {}, el("div", { class: "note" }, (p.numero_processo || "sem número") + " · disponibilizada em " + fmtDt(p.data_disponibilizacao)), lista), async () => {});
    const btn = $("#modalHost button.btn.primary"); if (btn) btn.remove();
  }

  // ---------- relatório ----------
  async function carregarRel() { const { data } = await SB.from("v_publicacoes_tempestividade").select("*").order("mes", { ascending: false }); T.rel = data || []; T.relOk = true; render(); }
  function renderRelatorio(v) {
    if (!T.relOk) { carregarRel(); v.append(el("div", { class: "note" }, "Carregando…")); return; }
    const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "—";
    const porMes = new Map(); for (const r of T.rel) { const m = porMes.get(r.mes) || { mes: r.mes, publicacoes: 0, tratadas: 0, tempestivas: 0, pendentes_vencidas: 0, gerou_prazo: 0, nada_a_fazer: 0, duplicidade: 0, encaminhadas: 0 }; for (const k of Object.keys(m)) if (k !== "mes") m[k] += +r[k] || 0; porMes.set(r.mes, m); }
    const meses = [...porMes.values()];
    v.append(el("div", { class: "card section" }, el("h2", {}, "Tempestividade por mês"), el("div", { class: "note" }, "Tempestiva = tratada até o prazo (dias úteis após a disponibilização, configurável em Processos → Configurações). Pendentes vencidas = ainda sem providência e já fora do prazo."),
      el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, ...["Mês", "Publicações", "Tratadas", "Tempestivas", "% tempestivas", "Pendentes vencidas", "Gerou prazo", "Nada a fazer", "Duplicidade", "Encaminhadas"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...meses.map((m) => el("tr", {}, el("td", {}, m.mes), el("td", {}, String(m.publicacoes)), el("td", {}, String(m.tratadas)), el("td", {}, String(m.tempestivas)), el("td", { class: m.tratadas && m.tempestivas / m.tratadas < 0.9 ? "crit" : "" }, pct(m.tempestivas, m.tratadas)), el("td", { class: m.pendentes_vencidas ? "crit" : "" }, String(m.pendentes_vencidas)), el("td", {}, String(m.gerou_prazo)), el("td", {}, String(m.nada_a_fazer)), el("td", {}, String(m.duplicidade)), el("td", {}, String(m.encaminhadas))))))),
      ...(meses.length ? [] : [el("div", { class: "note" }, "Sem dados.")])));
    v.append(el("div", { class: "card section" }, el("h2", {}, "Por pessoa"), el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, ...["Mês", "Quem tratou", "Tratadas", "Tempestivas", "% tempestivas", "Média de dias para tratar"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...T.rel.filter((r) => r.tratada_por_nome !== "(pendente)").map((r) => el("tr", {}, el("td", {}, r.mes), el("td", {}, r.tratada_por_nome), el("td", {}, String(r.tratadas)), el("td", {}, String(r.tempestivas)), el("td", {}, pct(+r.tempestivas, +r.tratadas)), el("td", {}, r.media_dias_para_tratar ?? "—"))))))));
  }

  // ---------- card de publicações do processo ----------
  function secaoProcesso(p, host) {
    const key = p.id;
    if (!T.pubProc[key]) { T.pubProc[key] = { ok: false, lista: [] }; SB.from("v_publicacoes").select("*").eq("processo_id", p.id).order("data_disponibilizacao", { ascending: false }).limit(50).then(({ data }) => { T.pubProc[key] = { ok: true, lista: data || [] }; render(); }); }
    const st = T.pubProc[key];
    const box = el("div", { class: "card", style: "padding:12px 14px;display:flex;flex-direction:column;gap:6px" }, el("div", { class: "section-h" }, el("h4", { style: "margin:0" }, `Publicações (${st.ok ? st.lista.length : "…"})`), el("div", { class: "actions" }, el("a", { class: "btn sm", href: "#publicacoes", onclick: (ev) => { ev.preventDefault(); S.tab = "publicacoes"; render(); } }, "Abrir Publicações"))));
    if (!st.ok) box.append(el("div", { class: "note" }, "Carregando…"));
    else if (!st.lista.length) box.append(el("div", { class: "note" }, "Nenhuma publicação direcionada a este processo."));
    else box.append(el("div", { class: "tbl" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Data"), el("th", {}, "Tipo / órgão"), el("th", {}, "Resumo"), el("th", {}, "Providência"), el("th", {}, ""))),
      el("tbody", {}, ...st.lista.map((x) => {
        const resTxt = (typeof window.PP_PUBLICACOES?.limparTexto === "function" ? window.PP_PUBLICACOES.limparTexto(x.texto || x.resumo, { compacto: true }) : String(x.resumo || "")).slice(0, 400);
        return el("tr", {}, el("td", {}, fmtDt(x.data_disponibilizacao)), el("td", {}, el("div", {}, x.tipo_documento || x.tipo_comunicacao || "—"), el("div", { class: "note" }, x.orgao || x.tribunal || "")), el("td", { style: "max-width:360px" }, el("div", { class: "note", style: "display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden" }, resTxt || "—")), el("td", {}, pillStatus(x)),
        el("td", {}, el("div", { style: "display:flex;gap:4px" }, el("button", { class: "btn sm", onclick: () => window.PP_PUBLICACOES?.abrir?.(x) }, "Ler"), x.providencia ? el("button", { class: "btn sm", onclick: () => modalHistorico(x) }, "Histórico") : el("button", { class: "btn sm primary", onclick: () => modalTratar(x) }, "Tratar"))));
      })))));
    host.append(box);
  }

  // ---------- admin: dar ciência em lote nas publicações antigas (zera o passivo do começo) ----------
  function limparAntigas() {
    const ate = inp("date", new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)), obs = inp("text", "Tratada antes do início do controle de publicações", { style: "min-width:320px" });
    const prev = el("div", { class: "note" }); const contar = async () => { const { count } = await SB.from("publicacoes").select("id", { count: "exact", head: true }).is("providencia", null).eq("monitoramento", false).lte("data_disponibilizacao", ate.value); prev.textContent = `${count ?? 0} publicação(ões) pendentes até ${fmtDt(ate.value)} receberão a providência "Ciência".`; }; ate.onchange = contar; contar();
    modal("Dar ciência em lote", el("div", { class: "form" }, el("div", { class: "f full note" }, "Use uma vez, para limpar as publicações anteriores ao início do controle. Elas ficam marcadas como “Ciência”, com você como responsável e a observação abaixo, e saem da lista de pendentes (contam como tratadas fora do prazo no relatório — por isso prefira uma data anterior ao mês que você quer medir)."), field("la-ate", "Pendentes disponibilizadas até", ate), el("div", { class: "f full" }, field("la-obs", "Observação", obs)), el("div", { class: "f full" }, prev)), async () => {
      const { data, error } = await SB.from("publicacoes").select("id").is("providencia", null).eq("monitoramento", false).lte("data_disponibilizacao", ate.value).limit(2000); if (error) throw new Error(error.message);
      let n = 0; for (const p of data || []) { const { error: e2 } = await SB.rpc("publicacao_tratar", { p_id: p.id, p_providencia: "ciencia", p_obs: obs.value.trim() || null, p_encaminhar: null }); if (!e2) n++; }
      toast(`${n} publicação(ões) marcadas como ciência`); recarregar();
    });
    const btn = $("#modalHost button.btn.primary"); if (btn) btn.textContent = "Aplicar";
  }

  // ---------- integração com a tela Publicações ----------
  { const _r = render; render = function () { _r(); const v = $("#view-publicacoes"); if (!v || v.hidden) return;
      const head = v.querySelector(".head"); if (!head) return;
      const b = (k, l) => el("button", { class: "btn sm" + (T.aba === k ? " primary" : ""), onclick: () => { T.aba = k; render(); } }, l);
      head.after(el("div", { class: "actions", style: "justify-content:flex-start;margin:-6px 0 10px" }, b("lista", "Publicações"), b("rel", "Tempestividade"), PP.perfil?.papel === "admin" ? el("button", { class: "btn sm", style: "margin-left:auto", onclick: limparAntigas }, "Dar ciência em lote…") : null));
      if (T.aba === "rel") { [...v.children].forEach((ch, i) => { if (i > 1) ch.remove(); }); renderRelatorio(v); return; }
      // filtro "só pendentes de providência" + coluna de providência nas linhas
      const filtros = v.querySelector("div[style*='flex-wrap']"); if (filtros && !filtros.querySelector(".pt-pend")) {
        const i = el("input", { type: "checkbox", style: "width:16px;height:16px;margin:0;accent-color:var(--gold)" }); i.checked = T.soPendentes; i.onchange = () => { T.soPendentes = i.checked; render(); };
        filtros.append(el("label", { class: "pt-pend", style: "display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer" }, i, "Só pendentes de providência"));
      }
      const lista = window.PP_PUBLICACOES?.lista?.() || []; const porId = new Map(lista.map((p) => [p.id, p]));
      v.querySelectorAll("section.card.section tbody tr").forEach((tr) => {
        const btnLer = [...tr.querySelectorAll("button")].find((b2) => b2.textContent === "Ler"); if (!btnLer) return;
        const pub = porId.get(+tr.dataset.pubId) || porId.get(tr.dataset.pubId); if (!pub) return;
        if (T.soPendentes && pub.providencia) { tr.remove(); return; }
        const tdTarefa = tr.children[5]; if (tdTarefa && !tdTarefa.querySelector(".pt-prov")) tdTarefa.prepend(el("div", { class: "pt-prov", style: "margin-bottom:4px" }, pillStatus(pub)));
        const acts = tr.querySelector("td:last-child > div"); if (acts && !acts.querySelector(".pt-btn")) acts.replaceChildren(...(pub.providencia
          ? [el("button", { class: "btn sm pt-btn", onclick: () => window.PP_PUBLICACOES?.abrir?.(pub) }, "Ler"), el("button", { class: "btn sm pt-btn", onclick: () => modalHistorico(pub) }, "Histórico"), el("button", { class: "btn sm pt-btn", onclick: () => reabrir(pub) }, "Reabrir")]
          : [el("button", { class: "btn sm primary pt-btn", onclick: () => modalTratar(pub) }, "Tratar")]));
      });
      v.querySelectorAll("section.card.section").forEach((sec) => { if (!sec.querySelector("tbody tr")) sec.remove(); });
    }; }
  /* 15/12 (sócia): histórico completo do processo, como no ADVBox. O botão “Mostrar o histórico completo” abre, na própria tela, tudo o que
   foi registrado no processo: os andamentos de TODAS as tarefas, as conclusões (com o que foi feito), os repasses, os cancelamentos e as
   anotações da equipe, do mais novo para o mais antigo, com o texto inteiro, quem escreveu, quando e em qual tarefa. Não é preciso abrir tarefa
   por tarefa nem sair da tela. Só leitura: v_dossie do processo (a mesma linha do tempo do dossiê do cliente); os anexos são buscados ao clicar.
   A escolha (mostrar ou ocultar) fica guardada neste navegador e vale para Tratar publicação e para o detalhe da tarefa. */
const HC_CHAVE = "np-hist-completo";
const hcLer = () => { try { return localStorage.getItem(HC_CHAVE) === "1"; } catch (_) { return false; } };
const hcGravar = (v) => { try { if (v) localStorage.setItem(HC_CHAVE, "1"); else localStorage.removeItem(HC_CHAVE); } catch (_) { /* sem armazenamento: vale só nesta tela */ } };
const HC_VERBO = { tarefa_criada: "abriu a tarefa", tarefa_reatribuida: "passou a tarefa", tarefa_comentario: "registrou andamento em", tarefa_concluida: "concluiu", tarefa_reaberta: "reabriu", tarefa_cancelada: "cancelou" };
function feedProcesso(pid, { tarefas = [], tarefaAtual = null, publicacaoAtual = null, aoAbrir = null } = {}) {
  const box = el("div", { class: "np-tp-fd" }, el("div", { class: "np-tp-nota" }, "Carregando o histórico completo…"));
  const porId = new Map((tarefas || []).map((x) => [String(x.id).toLowerCase(), x])); const PASSO = 40; let itens = [], vis = PASSO;
  const dataHora = (ts) => { const d = new Date(ts); if (isNaN(d)) return "—"; return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h"); };
  const ha = (ts) => { const d = new Date(ts); if (isNaN(d)) return ""; const h0 = new Date(); const dias = Math.round((new Date(h0.getFullYear(), h0.getMonth(), h0.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (dias <= 0) return "hoje"; if (dias === 1) return "ontem"; if (dias < 7) return "há " + dias + " dias"; if (dias < 31) { const n = Math.floor(dias / 7); return "há " + n + (n === 1 ? " semana" : " semanas"); }
    if (dias < 365) { const n = Math.max(1, Math.floor(dias / 30.4)); return "há " + n + (n === 1 ? " mês" : " meses"); } const n = Math.floor(dias / 365); return "há " + n + (n === 1 ? " ano" : " anos"); };
  /* o texto da v_dossie para eventos de tarefa vem como: 1ª linha = o que houve + “título da tarefa” (+ de/para); demais linhas = o que a pessoa escreveu */
  const partir = (d) => { const s = String(d.texto || ""); if (d.origem !== "tarefa") return { titulo: "", resto: "", corpo: s.trim() };
    const nl = s.indexOf("\n"), l1 = nl < 0 ? s : s.slice(0, nl), corpo = nl < 0 ? "" : s.slice(nl + 1).trim(); const a = l1.indexOf("“"), f = l1.lastIndexOf("”");
    return { titulo: a >= 0 && f > a ? l1.slice(a + 1, f) : "", resto: f > a ? l1.slice(f + 1).trim() : "", corpo }; };
  const linkT = (id, titulo) => { const x = porId.get(String(id).toLowerCase()); const rot = (x && x.numero ? "#" + x.numero + " " : "") + (titulo || (x && x.titulo) || "tarefa");
    const a = el("a", { class: "lnk np-tp-fd-t", href: "#tarefas/" + id, title: aoAbrir ? "Abrir esta tarefa" : "Abrir a tarefa em outra aba", onclick: (ev) => { if (aoAbrir) { ev.preventDefault(); aoAbrir(id); } } }, rot);
    if (!aoAbrir) { a.target = "_blank"; a.rel = "noopener"; } return a; };
  /* “(continuação da tarefa <id>)” e “(nova tarefa: <id>)”: o identificador interno vira o número da tarefa, clicável */
  const comRefs = (txt) => { const out = [], re = /(tarefa:?\s+)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi; let i = 0, m;
    while ((m = re.exec(txt))) { out.push(txt.slice(i, m.index) + m[1]); const x = porId.get(m[2].toLowerCase()); const a = linkT(m[2], " "); a.textContent = x && x.numero ? "#" + x.numero : "abrir"; out.push(a); i = m.index + m[0].length; }
    out.push(txt.slice(i)); return out; };
  const avatar = (nome) => { const q = nome && window.NPUI && window.NPUI.quem ? window.NPUI.quem(nome) : null; const b = q && q.querySelector("b");
    if (b) { q.classList.add("np-tp-fd-av"); q.removeAttribute("title"); q.setAttribute("aria-hidden", "true"); return q; } /* mantém o .np-quem[data-quem]: a foto de perfil entra sozinha quando carregar */
    const ini = String(nome || "").trim().split(/\s+/).filter(Boolean); return el("span", { class: "np-tp-fd-av", "aria-hidden": "true" }, el("b", {}, ((ini[0] || "·")[0] + (ini.length > 1 ? ini[ini.length - 1][0] : "")).toUpperCase())); };
  const abrirAnexos = async (d, host) => { host.replaceChildren(el("span", { class: "np-tp-nota" }, "Buscando os anexos…"));
    try { const { data, error } = await SB.from("anexos").select("id,nome,caminho_storage").eq(d.origem === "tarefa" ? "tarefa_evento_id" : "entrada_id", d.ref_id); if (error) throw error;
      const l = Array.isArray(data) ? data : []; if (!l.length) { host.replaceChildren(el("span", { class: "np-tp-nota" }, "Nenhum anexo encontrado.")); return; }
      host.replaceChildren(...l.map((a) => el("button", { type: "button", class: "lnk", title: "Abrir o anexo em outra aba", onclick: async () => { const r = await SB.storage.from("anexos").createSignedUrl(a.caminho_storage, 300); if (r.error || !r.data || !r.data.signedUrl) { host.append(el("span", { class: "np-tp-nota" }, "Não foi possível abrir “" + a.nome + "”.")); return; } window.open(r.data.signedUrl, "_blank", "noopener"); } }, "↗ " + a.nome))); }
    catch (e) { console.warn("anexos do histórico", e); host.replaceChildren(el("span", { class: "np-tp-nota" }, "Não foi possível buscar os anexos.")); } };
  const item = (d) => { const p = d._p, tar = d.origem === "tarefa" && d.tarefa_id ? d.tarefa_id : null, x = tar ? porId.get(String(tar).toLowerCase()) : null;
    const verbo = tar ? (HC_VERBO[d.tipo] || "registrou em") : d.tipo === "mudanca_estagio" ? "mudou o estágio do processo" : d.origem === "negociacao" ? "atualizou a negociação" : "anotou no processo";
    const anx = Number(d.anexos) > 0 ? el("div", { class: "np-tp-fd-a" }) : null; if (anx) anx.append(el("button", { type: "button", class: "lnk", onclick: () => abrirAnexos(d, anx) }, Number(d.anexos) === 1 ? "1 anexo · ver" : d.anexos + " anexos · ver"));
    return el("li", { class: "np-tp-fd-i", "data-tipo": d.tipo || "registro" }, avatar(d.autor),
      el("div", { class: "np-tp-fd-x" },
        el("div", { class: "np-tp-fd-c" }, el("b", {}, d.autor || "Sem autor"), el("span", {}, verbo), tar ? linkT(tar, p.titulo) : null, tar && p.resto ? el("span", {}, p.resto) : null,
          tar && tarefaAtual && String(tar) === String(tarefaAtual) ? el("span", { class: "np-tp-fd-m" }, "esta tarefa") : null,
          x && publicacaoAtual != null && String(x.publicacao_id ?? "") === String(publicacaoAtual) ? el("span", { class: "np-tp-fd-m" }, "desta publicação") : null,
          el("time", { class: "np-tp-fd-q", datetime: String(d.quando || "") }, dataHora(d.quando) + " · " + ha(d.quando))),
        p.corpo ? el("p", {}, comRefs(p.corpo)) : null, anx)); };
  const desenha = () => { if (!itens.length) { box.replaceChildren(el("div", { class: "np-tp-nota" }, "Nada registrado neste processo ainda.")); return; }
    const resto = itens.length - vis;
    box.replaceChildren(el("div", { class: "np-tp-h-r" }, "Histórico completo · " + itens.length + (itens.length === 1 ? " registro" : " registros") + ", do mais novo para o mais antigo"),
      el("ul", {}, ...itens.slice(0, vis).map(item)),
      resto > 0 ? el("div", { class: "np-tp-fd-mais" }, el("button", { type: "button", class: "lnk", onclick: () => { vis += PASSO; desenha(); } }, "Mostrar mais antigos (" + resto + ")")) : null); };
  SB.from("v_dossie").select("origem,ref_id,quando,tipo,texto,autor,tarefa_id,anexos").eq("processo_id", pid).order("quando", { ascending: false }).limit(400)
    .then(({ data, error }) => { if (error) throw error; const l = (Array.isArray(data) ? data : []).map((d) => ({ ...d, _p: partir(d) }));
      /* tarefa concluída sem evento de conclusão na linha do tempo (as importadas do ADVBox, por exemplo): entra pelo cadastro da tarefa */
      const comConcl = new Set(l.filter((d) => d.tipo === "tarefa_concluida" && d.tarefa_id).map((d) => String(d.tarefa_id)));
      for (const x of tarefas || []) if (x.status === "concluida" && x.concluida_em && !comConcl.has(String(x.id))) l.push({ origem: "tarefa", tipo: "tarefa_concluida", tarefa_id: x.id, quando: x.concluida_em, autor: x.concluida_por_nome || x.responsavel_nome || null, anexos: 0, _p: { titulo: x.titulo || "", resto: "", corpo: "" } });
      /* as antigas “Analisar publicação” só entram quando alguém escreveu algo nelas */
      itens = l.filter((d) => d._p.corpo || !/^Analisar publicação/i.test(d._p.titulo || "")).sort((a, b) => (new Date(b.quando).getTime() || 0) - (new Date(a.quando).getTime() || 0)); desenha(); })
    .catch((e) => { console.warn("histórico completo do processo", e); box.replaceChildren(el("div", { class: "np-tp-nota" }, "Não foi possível carregar o histórico completo.")); });
  return box;
}
  /* 09/12 (sócia): o histórico do processo (tarefas abertas e concluídas + anotações da equipe), que já aparecia ao tratar a publicação,
   também no detalhe da tarefa, como no ADVBox. Só leitura. Devolve um <details> recolhido; a consulta roda ao montar, para o resumo já vir com os números. */
function historicoProcesso(pid, { tarefaAtual = null, aoAbrir = null } = {}) {
  const box = el("details", { class: "np-tp-hist np-tp-hist-tarefa" }); let tudo = hcLer(), dados = null, feed = null;
  const pl = (n, um, mais) => n + " " + (n === 1 ? um : mais);
  const dma = (iso) => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(2, 4) : "—", dmaTs = (ts) => ts ? new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
  const desenha = () => { const h = dados; if (!h) return; const x0 = new Date(), hoje = `${x0.getFullYear()}-${String(x0.getMonth() + 1).padStart(2, "0")}-${String(x0.getDate()).padStart(2, "0")}`;
    const abertas = h.tarefas.filter((x) => x.status !== "concluida"), concl = h.tarefas.filter((x) => x.status === "concluida").sort((x, y) => String(y.concluida_em || "").localeCompare(String(x.concluida_em || "")));
    const partes = [abertas.length ? pl(abertas.length, "tarefa aberta", "tarefas abertas") : null, concl.length ? pl(concl.length, "concluída", "concluídas") : null, h.notas.length ? pl(h.notas.length, "anotação", "anotações") : null].filter(Boolean);
    const cab = el("summary", {}, el("b", {}, "Histórico do processo"), el("span", {}, partes.length ? partes.join(" · ") : "sem outras tarefas nem anotações"));
    if (!partes.length) { box.replaceChildren(cab, el("div", { class: "np-tp-h-c" }, el("div", { class: "np-tp-nota" }, "Nenhuma outra tarefa e nenhuma anotação registradas neste processo."))); return; }
    const linhaT = (x) => { const ab = x.status !== "concluida", atras = ab && x.prazo && x.prazo < hoje;
      return el("a", { class: "np-tp-h-l", href: "#tarefas/" + x.id, title: "Abrir esta tarefa", onclick: (ev) => { if (aoAbrir) { ev.preventDefault(); aoAbrir(x.id); } } },
        el("span", { class: "d" }, ab ? (x.prazo ? dma(x.prazo) : "sem prazo") : dmaTs(x.concluida_em), ab && x.prazo && x.hora ? el("small", {}, String(x.hora).slice(0, 5)) : null),
        el("span", { class: "t" }, x.titulo || "Tarefa"),
        el("span", { class: "dir" }, ab && x.prazo_fatal ? el("span", { class: "s crit" }, "fatal") : null,
          el("span", { class: "s" + (atras ? " late" : ab ? "" : " ok") }, ab ? (atras ? "atrasada" : x.status === "em_andamento" ? "fazendo" : "aberta") : "concluída"),
          el("span", { class: "q" }, (ab ? x.responsavel_nome : (x.concluida_por_nome || x.responsavel_nome)) || "sem responsável"))); };
    const linhaN = (n) => { const txt = el("p", {}, String(n.texto || "").trim()); const li = el("div", { class: "np-tp-h-n" }, el("span", { class: "d" }, dmaTs(n.quando) + (n.autor ? " · " + n.autor : "")), txt); txt.onclick = () => li.classList.toggle("ab"); txt.title = "Clique para ver o texto inteiro"; return li; };
    const LT = 5, LN = 3; const nVis = h.notas.slice(0, LN);
    /* 10/12: mesmos quadros do histórico da tela Tratar publicação (concluídas, em aberto, anotações).
       15/12: “Mostrar o histórico completo” abre aqui mesmo tudo o que foi registrado no processo (feedProcesso), sem sair da tarefa. */
    const cVis = concl.slice(0, LT); const quadro = (cls, titulo, linhas) => linhas.length ? el("div", { class: "np-tp-h-q " + cls }, el("div", { class: "np-tp-h-r" }, titulo), ...linhas) : null;
    if (tudo && !feed) feed = feedProcesso(pid, { tarefas: h.todas, tarefaAtual, aoAbrir });
    box.replaceChildren(cab, el("div", { class: "np-tp-h-c" + (tudo ? " completo" : "") },
      tudo ? null : quadro("feitas", cVis.length < concl.length ? `Concluídas · ${cVis.length} mais recentes de ${concl.length}` : `Concluídas · ${concl.length}`, cVis.map(linhaT)),
      quadro("abertas", `Em aberto · ${abertas.length}`, abertas.map(linhaT)),
      tudo ? null : quadro("notas", nVis.length < h.notas.length ? `Anotações da equipe · ${nVis.length} mais recentes de ${h.notas.length}` : `Anotações da equipe · ${h.notas.length}`, nVis.map(linhaN)),
      tudo ? feed : null,
      el("div", { class: "np-tp-h-f" }, el("button", { type: "button", class: "lnk", "data-np-hist-completo": tudo ? "1" : "0", "aria-expanded": String(tudo), onclick: () => { tudo = !tudo; hcGravar(tudo); desenha(); box.querySelector("[data-np-hist-completo]")?.focus(); } }, tudo ? "Ocultar o histórico completo" : "Mostrar o histórico completo"),
        el("a", { class: "lnk", href: "#processos/" + pid, target: "_blank", rel: "noopener" }, "↗ abrir o processo")))); };
  box.replaceChildren(el("summary", {}, el("b", {}, "Histórico do processo"), el("span", {}, "carregando…")));
  Promise.all([
    SB.from("v_tarefas").select("id,numero,titulo,status,prazo,hora,prazo_fatal,concluida_em,responsavel_nome,concluida_por_nome,publicacao_id").eq("processo_id", pid).neq("status", "cancelada").order("prazo", { ascending: true, nullsFirst: false }).limit(300),
    SB.from("v_dossie").select("quando,autor,texto").eq("processo_id", pid).eq("origem", "registro").order("quando", { ascending: false }).limit(100)])
    .then(([t, r]) => { if (t.error || r.error) throw (t.error || r.error);
      dados = { todas: Array.isArray(t.data) ? t.data : [], tarefas: (Array.isArray(t.data) ? t.data : []).filter((x) => x.id !== tarefaAtual && !/^Analisar publicação/i.test(x.titulo || "")), notas: (Array.isArray(r.data) ? r.data : []).filter((n) => String(n.texto || "").trim()) }; desenha(); })
    .catch((e) => { console.warn("histórico do processo", e); box.replaceChildren(el("summary", {}, el("b", {}, "Histórico do processo"), el("span", {}, "não foi possível carregar"))); });
  return box;
}
window.PP_PUB_TRAT = { historicoProcesso, modalTratar, modalHistorico, pillStatus, secaoProcesso, renderRelatorio, reabrir, limparAntigas };
  window.__PP_LOGIN?.then(() => { SB.from("colaboradores").select("id,perfil_id,nome,ativo").order("nome").then(({ data }) => { T.colab = data || []; });
    SB.from("workflows_prazo").select("*").eq("ativo", true).order("ordem").then(({ data }) => { T.workflows = data || []; });
    SB.from("escritorio").select("dados").eq("id", "juridico").maybeSingle().then(({ data }) => { T.confereId = data?.dados?.conferencia_protocolo_id || null; T.revisorId = data?.dados?.revisao_pecas_id || null; T.revisorSubId = data?.dados?.revisao_pecas_substituto_id || null; }); });
})();
