/* Responsáveis por área (pedido da sócia, 29/11/2026: "parar de atrelar a cargos e atrelar apenas às pessoas").
   Equipe e gestão › Responsáveis por área. Cada área que recebe tarefas automáticas tem uma pessoa; a administradora escolhe
   e, se quiser, passa para ela o que estava esperando. Substitui a aba Cargos.
   Banco (0135): escritorio('responsaveis'), responsavel_area_definir(área, pessoa, passar), v_esperando_pessoa. */
(() => {
"use strict";
if (window.NP_AREAS) return;
const AREAS = [
  ["juridico", "Jurídico", "Monitoramento de clientes novos, clientes direcionados para peça e as demais tarefas jurídicas automáticas."],
  ["acompanhamento_pj", "Acompanhamento PJ", "Ciclo de acompanhamento, Raio-X, atas e proteção patrimonial dos clientes PJ."],
  ["acordos", "Acordos", "Negociações, estudo de caso do cliente novo e pós-acordo."],
  ["comercial", "Comercial", "Leads do site e fechamentos."],
  ["financeiro", "Financeiro", "Entrada do cliente novo no financeiro."],
  ["administrativo", "Administrativo", "Cadastro do cliente fechado, cobranças, estoque e inventário."],
];
const ROT = Object.fromEntries(AREAS.map(([k, l]) => [k, l]));
const A = { ok: false, carregando: false, erro: null, cfg: {}, gente: [], esperando: [], aberta: null, painel: null };
const admin = () => PP.perfil?.papel === "admin";

async function carregar(force) {
  if (A.carregando || (A.ok && !force)) return; A.carregando = true; A.erro = null;
  try {
    const [e, c, w] = await Promise.all([
      SB.from("escritorio").select("dados").eq("id", "responsaveis").maybeSingle(),
      SB.from("v_colaboradores").select("id,nome,ativo,perfil_id,fila_cargo_id,conta_teste").order("nome"),
      SB.from("v_esperando_pessoa").select("tabela,registro,titulo,cliente_id,prazo,area,created_at").order("created_at")]);
    if (e.error) throw e.error;
    A.cfg = e.data?.dados || {};
    A.gente = (c.data || []).filter((x) => x.ativo !== false && !x.fila_cargo_id && !x.conta_teste && x.perfil_id);
    A.esperando = w.error ? [] : (w.data || []);
    A.ok = true;
  } catch (err) { A.erro = "Não foi possível carregar os responsáveis agora."; console.warn("responsaveis", err); }
  finally { A.carregando = false; }
  if (S.tab === "equipe") render(document.getElementById("view-equipe"));
}
const nomeDe = (id) => (A.gente.find((g) => g.id === id) || {}).nome || null;
const esperandoDe = (k) => A.esperando.filter((x) => x.area === k);
const nomeCliente = (id) => (S.clientes || []).find((x) => x.id === id)?.nome || null;

function render(v) {
  if (!v) return;
  const topo = v.querySelector(":scope > .np-eq-abas");
  v.replaceChildren(...(topo ? [topo] : [])); v.classList.add("np-v3");
  if (!A.ok) { if (!A.carregando) carregar(); v.append(A.erro ? NPUI.faixaErro({ texto: A.erro, onAcao: () => carregar(true) }) : NPUI.carregando(6)); return; }
  const semPessoa = AREAS.filter(([k]) => !A.cfg[k]).length;
  v.append(NPUI.toolbar({ resumo: NPUI.resumo([{ n: AREAS.length - semPessoa, label: AREAS.length - semPessoa === 1 ? "área com pessoa" : "áreas com pessoa", tom: "ok" }, semPessoa ? { n: semPessoa, label: "sem pessoa", tom: "crit" } : null,
    A.esperando.length ? { n: A.esperando.length, label: "esperando pessoa", tom: "att" } : null].filter(Boolean)) }));
  const obra = el("div", { class: "np-obra" }); const corpo = el("div", { class: "np-corpo" }); obra.append(corpo); v.append(obra);
  corpo.append(el("p", { class: "np-pes-nota", style: "padding:0 4px 8px;color:var(--np-text-3)" },
    "As tarefas que o sistema cria sozinho vão direto para a pessoa da área. Sem pessoa escolhida, a tarefa nasce sem responsável e aparece aqui em “Esperando pessoa”. Qualquer pessoa da equipe continua podendo trabalhar em qualquer tarefa."));
  corpo.append(NPUI.grupo({ id: "areas", titulo: "Áreas", n: AREAS.length, itens: AREAS.map(([k, l, d]) => {
    const quem = A.cfg[k] ? nomeDe(A.cfg[k]) : null; const n = esperandoDe(k).length;
    return NPUI.linha({ id: "a:" + k, prazo: { curta: el("span", { "aria-hidden": "true" }) }, regua: !A.cfg[k] ? "late" : null, titulo: l, contexto: d, atual: A.aberta === k, titleAbrir: "Escolher a pessoa de " + l,
      direita: [n ? NPUI.marca(`${n} esperando`, "att") : null, quem ? NPUI.quem(quem) : NPUI.marca(A.cfg[k] ? "pessoa sem acesso" : "sem pessoa", "crit")], onOpen: (li) => abrir(k, li) });
  }) }));
  if (A.esperando.length) corpo.append(NPUI.grupo({ id: "esperando", titulo: "Esperando pessoa", n: A.esperando.length, tom: "att", itens: A.esperando.map((x) =>
    NPUI.linha({ id: "w:" + x.registro, prazo: { curta: x.prazo ? fmtD(parseD(String(x.prazo).slice(0, 10))).slice(0, 5) : el("span", { "aria-hidden": "true" }) }, titulo: x.titulo || "(sem título)", contexto: [ROT[x.area] || "Sem área", nomeCliente(x.cliente_id), x.prazo ? "prazo " + fmtD(parseD(String(x.prazo).slice(0, 10))) : null].filter(Boolean).join(" · "),
      titleAbrir: "Abrir a área", onOpen: (li) => x.area && ROT[x.area] ? abrir(x.area, li) : null })) }));
  A.painel = NPUI.painel({ obra, label: "Área", onClose: () => { A.aberta = null; } });
  if (A.aberta) abrir(A.aberta, null, true);
}

function abrir(k, origem, silencioso) {
  A.aberta = k; const [, l, d] = AREAS.find((x) => x[0] === k); const w = esperandoDe(k);
  const corpo = [el("p", { class: "np-pes-nota" }, "Recebe: " + d)];
  const pe = [];
  if (admin()) {
    const sel = el("select", { "aria-label": "Pessoa responsável por " + l, class: "np-tb-sel" }, el("option", { value: "" }, "— ninguém (tarefas ficam esperando) —"), ...A.gente.map((g) => el("option", { value: g.id }, g.nome)));
    sel.value = A.cfg[k] || "";
    const passar = el("input", { type: "checkbox" }); passar.checked = w.length > 0;
    const msg = el("p", { class: "np-pes-nota", role: "status" });
    corpo.push(NPUI.secao("Pessoa responsável", el("label", { class: "np-pes-linha" }, el("span", {}, "Pessoa"), sel),
      w.length ? el("label", { class: "np-pes-linha" }, passar, el("span", {}, `Passar também para ela ${w.length === 1 ? "a atividade que está esperando" : `as ${w.length} atividades que estão esperando`} nesta área`)) : null,
      k === "comercial" ? null : el("p", { class: "np-pes-nota" }, "Para receber tarefas de clientes, a pessoa precisa ter acesso a Clientes (em Pessoas e acessos)."), msg));
    pe.push(NPUI.btn("Salvar", { variante: "pri", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true; msg.textContent = "Salvando…"; msg.style.color = "";
      const { data, error } = await SB.rpc("responsavel_area_definir", { p_area: k, p_colab: sel.value || null, p_passar: !!(passar.checked && sel.value) });
      if (error) { b.disabled = false; msg.textContent = /não pode ser responsável/i.test(error.message) ? error.message : "Não foi possível salvar: " + error.message; msg.style.color = "var(--np-crit)"; return; }
      const n = (data?.tarefas || 0) + (data?.monitoramentos || 0);
      toast(sel.value ? `${l}: ${nomeDe(sel.value)}${n ? ` · ${n} atividade(s) passada(s)` : ""}` : `${l}: sem pessoa`); A.ok = false; carregar(true);
    } }));
  } else corpo.push(NPUI.props([["Pessoa", A.cfg[k] ? nomeDe(A.cfg[k]) || "—" : "ninguém"]]));
  if (w.length) corpo.push(NPUI.secao(`Esperando pessoa (${w.length})`, el("ul", { class: "np-pes-nota", style: "margin:0;padding-left:18px" }, ...w.slice(0, 30).map((x) => el("li", {}, x.titulo || "(sem título)", nomeCliente(x.cliente_id) ? " · " + nomeCliente(x.cliente_id) : "")))));
  const dados = { trilha: "Responsáveis por área", titulo: l, corpo, pe, origem, id: "a:" + k };
  if (silencioso && A.painel?.aberto) A.painel.atualizar(dados); else A.painel?.abrir(dados);
}

window.NP_AREAS = { render, recarregar: () => { A.ok = false; carregar(true); } };
})();
