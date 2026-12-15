/* Histórico do processo e do cliente — a linha do tempo do que a equipe registrou (v_dossie), mostrada na própria tela.
   Nasceu em publicacoes-tratamento.js (07, 09, 10 e 15/12) e passou a módulo próprio, carregado para toda a equipe (core), em 15/12:
   a tarefa só de cliente (sem processo) também ganhou o bloco, e ela é comum fora do Jurídico. Quem chama decide quem vê.
   Só leitura: v_tarefas, v_dossie e, ao clicar, anexos. Nada é gravado.
   Uso: PP_HIST.feed(id, opções) · PP_HIST.historicoProcesso(processoId, opções) · PP_HIST.historicoCliente(clienteId, opções) · PP_HIST.ler() / gravar(bool). */
(() => {
  "use strict";
  /* 15/12 (sócia): histórico completo do processo, como no ADVBox. O botão “Mostrar o histórico completo” abre, na própria tela, tudo o que
   foi registrado no processo: os andamentos de TODAS as tarefas, as conclusões (com o que foi feito), os repasses, os cancelamentos e as
   anotações da equipe, do mais novo para o mais antigo, com o texto inteiro, quem escreveu, quando e em qual tarefa. Não é preciso abrir tarefa
   por tarefa nem sair da tela. Só leitura: v_dossie do processo (a mesma linha do tempo do dossiê do cliente); os anexos são buscados ao clicar.
   A escolha (mostrar ou ocultar) fica guardada neste navegador e vale para Tratar publicação e para o detalhe da tarefa. */
const HC_CHAVE = "np-hist-completo";
const hcLer = () => { try { return localStorage.getItem(HC_CHAVE) === "1"; } catch (_) { return false; } };
const hcGravar = (v) => { try { if (v) localStorage.setItem(HC_CHAVE, "1"); else localStorage.removeItem(HC_CHAVE); } catch (_) { /* sem armazenamento: vale só nesta tela */ } };
const HC_VERBO = { tarefa_criada: "abriu a tarefa", tarefa_reatribuida: "passou a tarefa", tarefa_comentario: "registrou andamento em", tarefa_concluida: "concluiu", tarefa_reaberta: "reabriu", tarefa_cancelada: "cancelou" };
function feedProcesso(pid, { tarefas = [], tarefaAtual = null, publicacaoAtual = null, aoAbrir = null, campo = "processo_id" } = {}) {
  const doCliente = campo === "cliente_id"; /* 15/12 (2ª parte): a mesma linha do tempo, pelo cliente inteiro, para a tarefa sem processo */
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
  /* 15/12 (sócia, 13h59): o histórico completo mostra só o que conta a história — a ABERTURA de cada tarefa (quem abriu, qual o tipo de tarefa,
     para quem, com a descrição/anotação lançada nela e a situação atual) e tudo o que alguém ESCREVEU (andamento, conclusão com texto, repasse com
     recado, cancelamento com motivo, anotação), como no ADVBox. As linhas sem texto (“concluiu”, “reabriu”, “passou”, “cancelou”), a abertura de
     tarefa depois cancelada, as mudanças de etapa e as atualizações de negociação ficam recolhidas em “movimentações”, a um clique (d._auto).
     Nas tarefas trazidas do ADVBox a anotação veio na descrição da tarefa: por isso a descrição aparece junto da abertura. */
  let comAuto = false;
  /* notas gravadas pelo sistema nas cargas e encerramentos em lote (ADVBox, 06/12 e 07/12): não são anotação de ninguém, vão para as movimentações */
  const NOTA_AUTO = /^(?:Retirada em (?:lote em )?\d{2}\/\d{2}\/\d{4}|Encerrada em lote em \d{2}\/\d{2}\/\d{4}|(?:concluída|excluída|reagendada|cancelada|fechada) no ADVBox\b|publicação já tratada no ADVBox\b|Trazida do ADVBox\b)/i;
  const semMarca = (s) => String(s || "").replace(/[ \t]*\((?:ADVBox #\d+|importado do ADVBox)\)[ \t]*/g, "").trim();
  const dCurta = (ts) => { const d = new Date(ts); return isNaN(d) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }); };
  const situacao = (x) => !x ? null : x.status === "concluida" ? el("span", { class: "np-tp-fd-s ok" }, "concluída" + (x.concluida_em ? " em " + dCurta(x.concluida_em) : "") + (x.concluida_por_nome ? " por " + x.concluida_por_nome : ""))
    : el("span", { class: "np-tp-fd-s" }, x.status === "em_andamento" ? "fazendo" : "em aberto");
  const item = (d) => { const p = d._p, tar = d.origem === "tarefa" && d.tarefa_id ? d.tarefa_id : null, x = tar ? porId.get(String(tar).toLowerCase()) : null, abertura = !!tar && d.tipo === "tarefa_criada";
    const verbo = tar ? (HC_VERBO[d.tipo] || "registrou em") : d.tipo === "mudanca_estagio" ? "mudou o estágio do processo" : d.origem === "negociacao" ? "atualizou a negociação" : doCliente && !d.numero_cnj ? "anotou no dossiê do cliente" : "anotou no processo";
    const anx = Number(d.anexos) > 0 ? el("div", { class: "np-tp-fd-a" }) : null; if (anx) anx.append(el("button", { type: "button", class: "lnk", onclick: () => abrirAnexos(d, anx) }, Number(d.anexos) === 1 ? "1 anexo · ver" : d.anexos + " anexos · ver"));
    return el("li", { class: "np-tp-fd-i" + (d._auto ? " auto" : ""), "data-tipo": d.tipo || "registro" }, avatar(d.autor),
      el("div", { class: "np-tp-fd-x" },
        el("div", { class: "np-tp-fd-c" }, abertura && !d.autor ? el("b", {}, "Tarefa aberta") : [el("b", {}, d.autor || "Sem autor"), el("span", {}, verbo)], tar ? linkT(tar, p.titulo) : null, tar && p.resto ? el("span", {}, p.resto) : null,
          abertura ? situacao(x) : null,
          tar && tarefaAtual && String(tar) === String(tarefaAtual) ? el("span", { class: "np-tp-fd-m" }, "esta tarefa") : null,
          x && publicacaoAtual != null && String(x.publicacao_id ?? "") === String(publicacaoAtual) ? el("span", { class: "np-tp-fd-m" }, "desta publicação") : null,
          doCliente && d.numero_cnj ? el("span", { class: "np-tp-fd-pr", title: "Processo" }, d.numero_cnj) : null,
          el("time", { class: "np-tp-fd-q", datetime: String(d.quando || "") }, dataHora(d.quando) + " · " + ha(d.quando))),
        p.corpo ? el("p", {}, comRefs(p.corpo)) : null, anx)); };
  const desenha = () => { const lista = comAuto ? itens : itens.filter((d) => !d._auto), nAuto = itens.filter((d) => d._auto).length;
    const mov = nAuto ? el("div", { class: "np-tp-fd-mais" }, el("button", { type: "button", class: "lnk", "data-np-hist-auto": comAuto ? "1" : "0", "aria-expanded": String(comAuto), title: "Conclusões, repasses e cancelamentos sem texto, tarefas canceladas, mudanças de etapa e atualizações de negociação", onclick: () => { comAuto = !comAuto; desenha(); box.querySelector("[data-np-hist-auto]")?.focus(); } },
      comAuto ? "Ocultar as movimentações" : "Mostrar também as movimentações (" + nAuto + ")")) : null;
    if (!lista.length) { box.replaceChildren(el("div", { class: "np-tp-nota" }, itens.length ? "Nenhuma abertura de tarefa e nenhuma anotação por aqui." : doCliente ? "Nada registrado para este cliente ainda." : "Nada registrado neste processo ainda."), mov); return; }
    const resto = lista.length - vis;
    box.replaceChildren(el("div", { class: "np-tp-h-r" }, "Histórico completo · " + lista.length + (lista.length === 1 ? " registro" : " registros") + ", do mais novo para o mais antigo"),
      el("ul", {}, ...lista.slice(0, vis).map(item)),
      resto > 0 ? el("div", { class: "np-tp-fd-mais" }, el("button", { type: "button", class: "lnk", onclick: () => { vis += PASSO; desenha(); } }, "Mostrar mais antigos (" + resto + ")")) : null, mov); };
  SB.from("v_dossie").select("origem,ref_id,quando,tipo,texto,autor,tarefa_id,anexos" + (doCliente ? ",numero_cnj" : "")).eq(campo, pid).order("quando", { ascending: false }).limit(400)
    .then(({ data, error }) => { if (error) throw error; const l = (Array.isArray(data) ? data : []).map((d) => ({ ...d, _p: partir(d) }));
      const idDe = (d) => d.origem === "tarefa" && d.tarefa_id ? String(d.tarefa_id).toLowerCase() : null;
      const canceladas = new Set(l.filter((d) => d.tipo === "tarefa_cancelada").map(idDe)), comAbertura = new Set(l.filter((d) => d.tipo === "tarefa_criada").map(idDe));
      /* tarefa sem evento de abertura na linha do tempo: entra pelo cadastro da tarefa, para toda tarefa aparecer ao menos uma vez */
      for (const x of tarefas || []) if (!comAbertura.has(String(x.id).toLowerCase()) && (x.created_at || x.concluida_em)) l.push({ origem: "tarefa", tipo: "tarefa_criada", tarefa_id: x.id, quando: x.created_at || x.concluida_em, autor: x.criado_por_nome || null, anexos: 0, _p: { titulo: x.titulo || "", resto: x.responsavel_nome ? "para " + x.responsavel_nome : "", corpo: "" } });
      for (const d of l) { const tid = idDe(d), x = tid ? porId.get(tid) : null;
        if (tid && d.tipo === "tarefa_criada") { if (x && String(x.id) !== String(tarefaAtual ?? "")) d._p.corpo = semMarca(x.descricao); /* a descrição da tarefa aberta nesta tela já está logo acima */ d._auto = !x && canceladas.has(tid); }
        else if (tid) d._auto = !d._p.corpo || NOTA_AUTO.test(d._p.corpo);
        else d._auto = d.tipo === "mudanca_estagio" || d.origem === "negociacao"; }
      /* as antigas “Analisar publicação” só entram quando alguém escreveu algo nelas (a abertura, automática, não entra) */
      itens = l.filter((d) => !/^Analisar publicação/i.test(d._p.titulo || "") || (d.tipo !== "tarefa_criada" && d._p.corpo)).sort((a, b) => (new Date(b.quando).getTime() || 0) - (new Date(a.quando).getTime() || 0)); desenha(); })
    .catch((e) => { console.warn("histórico completo do processo", e); box.replaceChildren(el("div", { class: "np-tp-nota" }, "Não foi possível carregar o histórico completo.")); });
  return box;
}
  /* 09/12 (sócia): o histórico do processo (tarefas abertas e concluídas + anotações da equipe), que já aparecia ao tratar a publicação,
   também no detalhe da tarefa, como no ADVBox. Só leitura. Devolve um <details> recolhido; a consulta roda ao montar, para o resumo já vir com os números. */
function historicoProcesso(pid, { tarefaAtual = null, aoAbrir = null, campo = "processo_id" } = {}) {
  /* 15/12 (sócia, 2ª parte): tarefa só de cliente (sem processo) ganha o mesmo bloco, pelo cliente inteiro: campo = "cliente_id" (historicoCliente) */
  const doCliente = campo === "cliente_id", NOME = doCliente ? "Histórico do cliente" : "Histórico do processo", MAX_AB = doCliente ? 8 : 300;
  const box = el("details", { class: "np-tp-hist np-tp-hist-tarefa" }); let tudo = hcLer(), dados = null, feed = null;
  const pl = (n, um, mais) => n + " " + (n === 1 ? um : mais);
  const dma = (iso) => iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(2, 4) : "—", dmaTs = (ts) => ts ? new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
  const desenha = () => { const h = dados; if (!h) return; const x0 = new Date(), hoje = `${x0.getFullYear()}-${String(x0.getMonth() + 1).padStart(2, "0")}-${String(x0.getDate()).padStart(2, "0")}`;
    const abertas = h.tarefas.filter((x) => x.status !== "concluida"), concl = h.tarefas.filter((x) => x.status === "concluida").sort((x, y) => String(y.concluida_em || "").localeCompare(String(x.concluida_em || "")));
    const partes = [abertas.length ? pl(abertas.length, "tarefa aberta", "tarefas abertas") : null, concl.length ? pl(concl.length, "concluída", "concluídas") : null, h.notas.length ? pl(h.notas.length, "anotação", "anotações") : null].filter(Boolean);
    const cab = el("summary", {}, el("b", {}, NOME), el("span", {}, partes.length ? partes.join(" · ") : "sem outras tarefas nem anotações"));
    if (!partes.length) { box.replaceChildren(cab, el("div", { class: "np-tp-h-c" }, el("div", { class: "np-tp-nota" }, doCliente ? "Nenhuma outra tarefa e nenhuma anotação registradas para este cliente." : "Nenhuma outra tarefa e nenhuma anotação registradas neste processo."))); return; }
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
    if (tudo && !feed) feed = feedProcesso(pid, { tarefas: h.todas, tarefaAtual, aoAbrir, campo });
    /* cliente com muitas tarefas abertas: as 8 de prazo mais próximo e a conta das demais */
    const abVis = abertas.slice(0, MAX_AB), abResto = abertas.length - abVis.length;
    box.replaceChildren(cab, el("div", { class: "np-tp-h-c" + (tudo ? " completo" : "") },
      tudo ? null : quadro("feitas", cVis.length < concl.length ? `Concluídas · ${cVis.length} mais recentes de ${concl.length}` : `Concluídas · ${concl.length}`, cVis.map(linhaT)),
      quadro("abertas", abResto > 0 ? `Em aberto · ${abVis.length} de prazo mais próximo, de ${abertas.length}` : `Em aberto · ${abertas.length}`, abVis.map(linhaT)),
      tudo ? null : quadro("notas", nVis.length < h.notas.length ? `Anotações da equipe · ${nVis.length} mais recentes de ${h.notas.length}` : `Anotações da equipe · ${h.notas.length}`, nVis.map(linhaN)),
      tudo ? feed : null,
      el("div", { class: "np-tp-h-f" }, el("button", { type: "button", class: "lnk", "data-np-hist-completo": tudo ? "1" : "0", "aria-expanded": String(tudo), onclick: () => { tudo = !tudo; hcGravar(tudo); desenha(); box.querySelector("[data-np-hist-completo]")?.focus(); } }, tudo ? "Ocultar o histórico completo" : "Mostrar o histórico completo"),
        doCliente ? (typeof PP !== "undefined" && PP.temAcesso && PP.temAcesso("clientes") ? el("a", { class: "lnk", href: "#clientes/" + encodeURIComponent(pid), target: "_blank", rel: "noopener" }, "↗ abrir o cliente") : null)
          : el("a", { class: "lnk", href: "#processos/" + pid, target: "_blank", rel: "noopener" }, "↗ abrir o processo")))); };
  box.replaceChildren(el("summary", {}, el("b", {}, NOME), el("span", {}, "carregando…")));
  Promise.all([
    SB.from("v_tarefas").select("id,numero,titulo,descricao,status,prazo,hora,prazo_fatal,concluida_em,responsavel_nome,concluida_por_nome,publicacao_id,created_at,criado_por_nome").eq(campo, pid).neq("status", "cancelada").order("prazo", { ascending: true, nullsFirst: false }).limit(300),
    SB.from("v_dossie").select("quando,autor,texto").eq(campo, pid).eq("origem", "registro").order("quando", { ascending: false }).limit(100)])
    .then(([t, r]) => { if (t.error || r.error) throw (t.error || r.error);
      dados = { todas: Array.isArray(t.data) ? t.data : [], tarefas: (Array.isArray(t.data) ? t.data : []).filter((x) => x.id !== tarefaAtual && !/^Analisar publicação/i.test(x.titulo || "")), notas: (Array.isArray(r.data) ? r.data : []).filter((n) => String(n.texto || "").trim()) }; desenha(); })
    .catch((e) => { console.warn(NOME, e); box.replaceChildren(el("summary", {}, el("b", {}, NOME), el("span", {}, "não foi possível carregar"))); });
  return box;
}
window.PP_HIST = { feed: feedProcesso, historicoProcesso, historicoCliente: (cid, o = {}) => historicoProcesso(cid, { ...o, campo: "cliente_id" }), ler: hcLer, gravar: hcGravar };
})();
