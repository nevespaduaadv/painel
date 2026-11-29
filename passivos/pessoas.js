/* Pessoas e acessos (pedido da sócia, 29/11/2026): Colaboradores e Usuários e acessos numa tela só, no padrão V3.1.
   Lista única por pessoa (ficha + login + pré-cadastro), agrupada por situação; clique abre o painel com resumo, acesso
   (perfil e áreas em linguagem simples, editáveis pela administradora), responsabilidades em aberto e transferência.
   Dados: v_colaboradores, perfis, perfis_previstos (só admin), clientes (empresa do usuário-cliente).
   Não muda regra de acesso: grava os mesmos campos que as telas antigas (perfis.papel/acessos/cliente_id, perfis_previstos.acessos,
   colaboradores.ativo). A tela antiga de Usuários e acessos passa a abrir esta. */
(() => {
"use strict";
if (window.NP_PESSOAS) return;
const NUC = () => window.PP_EQUIPE?.NUCLEOS || {};
const AREAS = [
  ["Clientes e jurídico", [
    ["clientes", "Clientes", "Carteira, fichas e Acompanhamento PJ."],
    ["juridico", "Jurídico", "Processos, negociações, monitoramento e peças."],
    ["tarefas_equipe", "Publicações e controle do jurídico", "Aba Publicações e as tarefas de toda a equipe."],
    ["superendividamento", "Superendividamento", "Só a calculadora."],
    ["protecao", "Proteção patrimonial", "Medidas de proteção dos clientes PJ."]]],
  ["Administrativo", [
    ["financeiro", "Financeiro", "Cobranças, faturamento, estoque e inventário."],
    ["equipe", "Equipe", "Pessoas, horas e requisições."],
    ["ferramentas", "Ferramentas", "Só a página Ferramentas."]]],
  ["Comercial e marketing", [
    ["comercial", "Comercial", "Fechamento e base de conhecimento."],
    ["marketing", "Marketing", "Pauta e produção de conteúdo."],
    ["growth", "Growth", "Indicadores de aquisição."],
    ["atendimento", "Atendimento", "Conversas de WhatsApp."]]],
];
const ROT_AREA = Object.fromEntries(AREAS.flatMap(([, a]) => a.map(([k, l]) => [k, l])));
const PAPEL = { admin: "Administradora", colaborador: "Colaborador(a)", cliente: "Cliente (portal)", pendente: "Sem acesso", robo: "Robô" };
const P = { ok: false, carregando: false, erro: null, gente: [], perfis: [], previstos: [], filtro: "ativos", busca: "", aberta: null, painel: null };
const admin = () => PP.perfil?.papel === "admin";
const norm = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const css = document.createElement("style");
css.textContent = `
html.np-casca-v3 .np-pes-av{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--np-surface-2);border:1px solid var(--np-line);font:600 12px/1 var(--np-ui);color:var(--np-text-2);background-size:cover;background-position:center}
html.np-casca-v3 .np-pes .np-it-prazo{justify-content:center}
html.np-casca-v3 .np-pes-areas{display:flex;flex-direction:column;gap:14px}
html.np-casca-v3 .np-pes-areas fieldset{border:0;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:2px 12px}
html.np-casca-v3 .np-pes-areas legend{grid-column:1/-1}
html.np-casca-v3 .np-pes-linha select{min-height:36px;padding:4px 10px;border:1px solid var(--np-line-2);border-radius:8px;background:var(--np-surface);color:var(--np-text);font:inherit}
html.np-casca-v3 .np-pes-areas legend{font:600 var(--np-fs-1)/1.3 var(--np-ui);color:var(--np-text-3);text-transform:none;margin-bottom:4px}
html.np-casca-v3 .np-pes-area{display:grid;grid-template-columns:20px minmax(0,1fr);gap:2px 8px;align-items:start;padding:6px 4px;border-radius:6px;cursor:pointer}
html.np-casca-v3 .np-pes-area:hover{background:var(--np-hover,var(--np-surface-2))}
html.np-casca-v3 .np-pes-area input{margin:2px 0 0}
html.np-casca-v3 .np-pes-area b{font:500 var(--np-fs-2)/1.35 var(--np-ui);color:var(--np-text)}
html.np-casca-v3 .np-pes-area small{grid-column:2;color:var(--np-text-3)}
html.np-casca-v3 .np-pes-area[aria-disabled="true"]{opacity:.55;cursor:default}
html.np-casca-v3 .np-pes-linha{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}
html.np-casca-v3 .np-pes-nota{font-size:var(--np-fs-1);color:var(--np-text-3);margin:0}
@media (pointer:coarse){html.np-casca-v3 .np-pes-area{min-height:44px}}`;
document.head.append(css);

async function carregar(force) {
  if (P.carregando || (P.ok && !force)) return; P.carregando = true; P.erro = null;
  try { window.NPUI?.fotos?.carregar?.(); } catch (_) {}
  try {
    const [c, p, v] = await Promise.all([
      SB.from("v_colaboradores").select("*").order("nome"),
      admin() ? SB.from("perfis").select("id,email,nome,papel,acessos,cliente_id").order("email") : { data: [] },
      admin() ? SB.from("perfis_previstos").select("email,nome,papel,acessos,colaborador_id,aplicado_em") : { data: [] }]);
    if (c.error) throw c.error;
    P.perfis = p.data || []; P.previstos = (v.data || []).filter((x) => !x.aplicado_em);
    const porPerfil = new Map(P.perfis.map((x) => [x.id, x]));
    const gente = (c.data || []).filter((x) => !x.fila_cargo_id && !x.conta_teste && !/^(teste|rob[oô]|distribui)/i.test(x.nome || ""))
      .map((x) => ({ tipo: "colab", id: "c:" + x.id, c: x, perfil: x.perfil_id ? porPerfil.get(x.perfil_id) || null : null,
        previsto: P.previstos.find((pv) => pv.colaborador_id === x.id || (x.email && norm(pv.email) === norm(x.email))) || null, nome: x.nome }));
    const ligados = new Set(gente.map((g) => g.c.perfil_id).filter(Boolean));
    for (const pf of P.perfis) {
      if (ligados.has(pf.id) || pf.papel === "robo" || /^teste/i.test(pf.nome || "")) continue;
      gente.push({ tipo: "perfil", id: "p:" + pf.id, c: null, perfil: pf, previsto: null, nome: pf.nome || pf.email });
    }
    P.gente = gente.sort((a, b) => norm(a.nome).localeCompare(norm(b.nome))); P.ok = true;
  } catch (e) { P.erro = "Não foi possível carregar as pessoas agora."; console.warn("pessoas", e); }
  finally { P.carregando = false; }
  if (S.tab === "equipe") render();
}

const situacao = (g) => {
  if (g.c && g.c.ativo === false) return ["inativo", "Inativo", "muted"];
  const pf = g.perfil;
  if (pf?.papel === "pendente") return ["aguardando", "Aguardando liberação", "att"];
  if (pf?.papel === "cliente") return ["cliente", "Cliente (portal)", "info"];
  if (pf?.papel === "admin") return ["ativo", "Administradora", "ok"];
  if (pf?.papel === "colaborador") return ["ativo", "Com login", ""];
  if (g.previsto) return ["semlogin", "Pré-cadastrado, ainda não entrou", "att"];
  return ["semlogin", "Sem login", "att"];
};
const avatar = (g) => {
  const b = el("b", { class: "np-pes-av", "aria-hidden": "true" }, (NPUI.iniciais?.(g.nome) || "?").toUpperCase());
  try { const u = NPUI.fotos?.doPerfil?.(g.perfil?.id || g.c?.perfil_id); if (u) NPUI.fotos.pintar(b, u); } catch (_) {}
  return b;
};
const resumoAreas = (g) => {
  const pf = g.perfil; if (!pf && !g.previsto) return null;
  if (pf?.papel === "admin") return "acesso total";
  const ac = (pf ? pf.acessos : g.previsto?.acessos) || [];
  return ac.length ? (ac.length <= 2 ? ac.map((a) => ROT_AREA[a] || a).join(", ") : `${ac.length} áreas`) : "nenhuma área";
};

function linhaDe(g) {
  const [, rot, tom] = situacao(g); const c = g.c;
  const ctx = [c?.cargo || (g.perfil?.papel === "cliente" ? "Portal do cliente" : null), c?.nucleo ? NUC()[c.nucleo] || c.nucleo : null, g.perfil?.email || c?.email || null].filter(Boolean);
  const abertas = c ? +c.tarefas_abertas || 0 : 0, atras = c ? +c.tarefas_atrasadas || 0 : 0;
  const ar = resumoAreas(g);
  return NPUI.linha({ id: g.id, prazo: { curta: avatar(g) }, titulo: g.nome || "(sem nome)", contexto: ctx.join(" · "), atual: P.aberta === g.id, titleAbrir: "Abrir " + (g.nome || ""),
    direita: [atras ? NPUI.marca(`${atras} atrasada${atras > 1 ? "s" : ""}`, "crit") : null, abertas ? el("span", { class: "np-ts-sub" }, `${abertas} tarefa${abertas > 1 ? "s" : ""}`) : null,
      ar ? el("span", { class: "np-ts-sub" }, ar) : null, tom || rot !== "Com login" ? NPUI.marca(rot, tom) : null], onOpen: (li) => abrir(g, li) });
}

function render() {
  const v = document.getElementById("view-equipe"); if (!v) return;
  const topo = v.querySelector(":scope > .np-eq-abas");
  v.replaceChildren(...(topo ? [topo] : [])); v.classList.add("np-v3", "np-pes");
  if (!P.ok) { if (!P.carregando) carregar(); v.append(P.erro ? NPUI.faixaErro({ texto: P.erro, onAcao: () => carregar(true) }) : NPUI.carregando(6)); return; }
  const grupos = { aguardando: [], ativo: [], semlogin: [], cliente: [], inativo: [] };
  const q = norm(P.busca);
  for (const g of P.gente) {
    if (q && !norm([g.nome, g.c?.cargo, g.perfil?.email, g.c?.email].join(" ")).includes(q)) continue;
    grupos[situacao(g)[0]].push(g);
  }
  const n = (k) => grupos[k].length;
  const FIL = [["ativos", "Equipe", n("ativo") + n("semlogin") + n("aguardando")], ["semlogin", "Sem login", n("semlogin")], ["aguardando", "Aguardando liberação", n("aguardando")], ["cliente", "Clientes", n("cliente")], ["inativo", "Inativos", n("inativo")]].filter(([k, , c]) => k === "ativos" || c);
  if (!FIL.some(([k]) => k === P.filtro)) P.filtro = "ativos";
  const busca = el("input", { type: "search", class: "np-tb-busca", placeholder: "Buscar por nome, cargo ou e-mail…", value: P.busca, "aria-label": "Buscar pessoas",
    oninput: (e) => { P.busca = e.target.value; const pos = e.target.selectionStart; render(); const b = v.querySelector(".np-tb-busca"); if (b) { b.focus(); try { b.setSelectionRange(pos, pos); } catch (_) {} } } });
  v.append(NPUI.toolbar({
    resumo: NPUI.resumo([{ n: n("ativo"), label: "com acesso", tom: "ok" }, n("semlogin") ? { n: n("semlogin"), label: "sem login", tom: "att" } : null, n("aguardando") ? { n: n("aguardando"), label: "aguardando liberação", tom: "att" } : null].filter(Boolean)),
    filtros: FIL.map(([k, l, c]) => NPUI.chip({ label: l, n: c, on: P.filtro === k, onclick: () => { P.filtro = k; render(); } })),
    filtrosFixos: [busca],
    direita: admin() ? [NPUI.btn("+ Pessoa", { variante: "pri", onclick: () => window.PP_EQUIPE?.openColabForm({}) })] : []
  }));
  const obra = el("div", { class: "np-obra" }); const corpo = el("div", { class: "np-corpo" }); obra.append(corpo); v.append(obra);
  const blocos = P.filtro === "ativos" ? [["aguardando", "Aguardando liberação", "att", "Cadastraram-se e ainda não têm acesso. Abra para liberar."], ["ativo", "Com acesso", "", null], ["semlogin", "Sem login", "att", "Têm ficha, mas ainda não entraram no sistema. Dá para deixar o acesso pronto antes."]]
    : [[{ semlogin: "semlogin", aguardando: "aguardando", cliente: "cliente", inativo: "inativo" }[P.filtro], FIL.find(([k]) => k === P.filtro)?.[1] || "", "", P.filtro === "inativo" ? "O histórico do que fizeram continua com o nome delas." : null]];
  let algum = false;
  for (const [k, tit, tom, ajuda] of blocos) {
    if (!grupos[k].length) continue; algum = true;
    const grp = NPUI.grupo({ id: "pes-" + k, titulo: tit, n: grupos[k].length, tom, itens: grupos[k].map(linhaDe) });
    if (ajuda) grp.querySelector(".np-grp-c")?.prepend(el("p", { class: "np-pes-nota", style: "padding:4px 12px 8px" }, ajuda));
    corpo.append(grp);
  }
  if (!algum) corpo.append(NPUI.vazio({ titulo: q ? "Ninguém encontrado" : "Ninguém aqui", texto: q ? "Confira a busca." : "Nenhuma pessoa nesta situação." }));
  P.painel = NPUI.painel({ obra, label: "Pessoa", onClose: () => { P.aberta = null; } });
  if (P.aberta) { const g = P.gente.find((x) => x.id === P.aberta); if (g) abrir(g, null, true); }
}

/* ---------- painel ---------- */
function blocoAcesso(g) {
  if (!admin()) return null;
  const pf = g.perfil, pv = g.previsto, c = g.c;
  if (c && c.ativo === false) return NPUI.secao("Acesso", el("p", { class: "np-pes-nota" }, "Pessoa inativa: não tem acesso ao sistema. Para voltar, use “Reativar”."));
  if (!pf && !pv && !(c && c.email)) return NPUI.secao("Acesso", el("p", { class: "np-pes-nota" }, "Sem login e sem e-mail na ficha. Informe o e-mail em “Editar dados” para deixar o acesso pronto."));
  const alvo = pf ? "perfil" : "previsto";
  const papelAtual = pf ? pf.papel : (pv?.papel || "colaborador");
  const papel = el("select", { "aria-label": "Perfil", class: "np-tb-sel" }, ...Object.entries(pf ? { admin: PAPEL.admin, colaborador: PAPEL.colaborador, cliente: PAPEL.cliente, pendente: "Sem acesso (bloqueado)" } : { colaborador: PAPEL.colaborador, admin: PAPEL.admin })
    .map(([k, l]) => el("option", { value: k, selected: k === papelAtual ? "" : null }, l)));
  papel.value = papelAtual;
  const ac = new Set((pf ? pf.acessos : pv?.acessos) || []);
  const chks = {};
  const grade = el("div", { class: "np-pes-areas" }, ...AREAS.map(([tit, itens]) => el("fieldset", {}, el("legend", {}, tit), ...itens.map(([k, l, d]) => {
    const i = el("input", { type: "checkbox" }); i.checked = ac.has(k); chks[k] = i;
    return el("label", { class: "np-pes-area" }, i, el("b", {}, l), el("small", {}, d));
  }))));
  const clientes = (S.clientes || []).slice().sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
  const empresa = el("select", { "aria-label": "Empresa do cliente" }, el("option", { value: "" }, "— escolha —"), ...clientes.map((x) => el("option", { value: x.id }, x.nome)));
  empresa.value = pf?.cliente_id || "";
  const fEmpresa = el("label", { class: "np-pes-linha" }, el("span", {}, "Empresa"), empresa);
  const cargoNota = c?.acesso_por_cargo ? el("p", { class: "np-pes-nota" }, "Esta pessoa recebe as áreas pelo cargo; mudanças aqui podem ser refeitas pelo cargo.") : null;
  const ajustar = () => { const p = papel.value; const off = p === "admin" || p === "pendente" || p === "cliente";
    grade.querySelectorAll(".np-pes-area").forEach((lb) => { lb.setAttribute("aria-disabled", String(off)); lb.querySelector("input").disabled = off; });
    fEmpresa.hidden = p !== "cliente"; };
  papel.onchange = ajustar; ajustar();
  const msg = el("p", { class: "np-pes-nota", role: "status" });
  const salvar = NPUI.btn("Salvar acesso", { variante: "pri", onclick: async (e) => {
    const b = e.currentTarget; b.disabled = true; msg.textContent = "Salvando…";
    const acessos = Object.keys(chks).filter((k) => chks[k].checked);
    try {
      if (alvo === "perfil") {
        if (papel.value === "cliente" && !empresa.value) throw new Error("Escolha a empresa do cliente.");
        if (pf.id === PP.perfil?.id && papel.value !== "admin") throw new Error("Você não pode tirar o seu próprio acesso de administradora.");
        const { error } = await SB.from("perfis").update({ papel: papel.value, acessos, cliente_id: papel.value === "cliente" ? empresa.value : null }).eq("id", pf.id);
        if (error) throw error;
      } else {
        const email = (pv?.email || c.email || "").trim().toLowerCase();
        const { error } = await SB.from("perfis_previstos").upsert({ email, nome: pv?.nome || c.nome, papel: papel.value, acessos, colaborador_id: c?.id || pv?.colaborador_id || null }, { onConflict: "email" });
        if (error) throw error;
      }
      toast(alvo === "perfil" ? "Acesso salvo" : "Acesso pronto para quando a pessoa entrar"); P.ok = false; await carregar(true);
    } catch (err) { msg.textContent = err.message?.includes("row-level") ? "Sem permissão para alterar este acesso." : (err.message || "Não foi possível salvar."); b.disabled = false; }
  } });
  const cab = pf ? el("p", { class: "np-pes-nota" }, `Login: ${pf.email}. Tarefas, Agenda e Hoje ficam disponíveis para toda a equipe.`)
    : el("p", { class: "np-pes-nota" }, `Ainda não entrou. Quando se cadastrar com ${pv?.email || c.email}, entra com o perfil e as áreas abaixo.`);
  return NPUI.secao("Acesso", cab, el("label", { class: "np-pes-linha" }, el("span", {}, "Perfil"), papel), fEmpresa, cargoNota, grade, el("div", { class: "np-pes-linha" }, salvar, msg));
}

function blocoResp(g) {
  const c = g.c; if (!c) return null;
  const ab = +c.tarefas_abertas || 0, at = +c.tarefas_atrasadas || 0, pr = +c.processos_ativos || 0;
  const filhos = [NPUI.props([["Tarefas abertas", `${ab}${at ? ` (${at} atrasada${at > 1 ? "s" : ""})` : ""}`], ["Processos", String(pr)]])];
  if (admin() && window.NP_TRANSFERIR?.bloco) filhos.push(window.NP_TRANSFERIR.bloco({ de: c.id, aoTerminar: () => { P.ok = false; carregar(true); } }));
  return NPUI.secao("Responsabilidades", ...filhos);
}

function abrir(g, origem, silencioso) {
  P.aberta = g.id; const c = g.c; const [, rot, tom] = situacao(g);
  const corpo = [
    el("div", { class: "np-pes-linha" }, avatar(g), NPUI.marca(rot, tom)),
    NPUI.props([c?.cargo ? ["Cargo", c.cargo] : null, c?.nucleo ? ["Núcleo", NUC()[c.nucleo] || c.nucleo] : null, (g.perfil?.email || c?.email) ? ["E-mail", g.perfil?.email || c.email] : null,
      c?.data_admissao ? ["Admissão", fmtD(parseD(c.data_admissao))] : null, c?.data_desligamento ? ["Saída", fmtD(parseD(c.data_desligamento))] : null].filter(Boolean)),
    blocoAcesso(g), blocoResp(g)].filter(Boolean);
  const pe = [];
  if (c && (admin() || c.perfil_id === PP.perfil?.id)) pe.push(NPUI.btn("Editar dados", { variante: "pri", onclick: () => window.PP_EQUIPE?.openColabForm(c) }));
  if (!c && admin() && g.perfil && g.perfil.papel !== "cliente") pe.push(NPUI.btn("Criar ficha", { variante: "pri", onclick: () => window.PP_EQUIPE?.openColabForm({ perfil_id: g.perfil.id, nome: g.perfil.nome || "", email: g.perfil.email }) }));
  if (c && window.PP_RH?.abrir) pe.push(NPUI.btn("Ficha completa", { onclick: () => window.PP_RH.abrir(c.id) }));
  if (c && admin()) pe.push(c.ativo === false ? NPUI.btn("Reativar", { onclick: () => ativar(g, true) }) : NPUI.btn("Desativar", { onclick: () => ativar(g, false) }));
  const dados = { trilha: "Pessoas e acessos", titulo: g.nome || "(sem nome)", corpo, pe, origem, id: g.id };
  if (silencioso && P.painel?.aberto) P.painel.atualizar(dados); else P.painel?.abrir(dados);
}

function ativar(g, sim) {
  const c = g.c; const temLogin = !!g.perfil && g.perfil.papel !== "pendente";
  const ab = +c.tarefas_abertas || 0, pr = +c.processos_ativos || 0;
  NPUI.confirmar({
    titulo: sim ? `Reativar ${c.nome}?` : `Desativar ${c.nome}?`,
    texto: sim ? "Volta a aparecer nas listas de responsáveis. O acesso ao sistema precisa ser liberado de novo em Acesso."
      : `Sai das listas de responsáveis. Tudo o que fez continua no histórico com o nome dela.${temLogin ? " O login perde o acesso ao sistema." : ""}${ab || pr ? ` Ainda tem ${ab} tarefa(s) aberta(s) e ${pr} processo(s): transfira antes, em Responsabilidades.` : ""}`,
    confirmar: sim ? "Reativar" : "Desativar", perigo: !sim,
    onSim: async () => {
      const { error } = await SB.from("colaboradores").update({ ativo: sim }).eq("id", c.id);
      if (error) { toast("Não foi possível " + (sim ? "reativar" : "desativar") + ": " + (error.message || "")); return; }
      if (!sim && temLogin && g.perfil.papel !== "admin") await SB.from("perfis").update({ papel: "pendente" }).eq("id", g.perfil.id);
      toast(sim ? "Pessoa reativada" : "Pessoa desativada"); P.ok = false; carregar(true); window.PP_EQUIPE?.recarregar?.();
    } });
}

window.NP_PESSOAS = { render, recarregar: () => { P.ok = false; carregar(true); } };
/* fotos: chegam depois da primeira pintura; quando chegam, a lista se redesenha com elas */
document.addEventListener("np-fotos", () => { if (S.tab === "equipe" && P.ok && window.NP_PESSOAS) render(); });
/* a antiga Usuários e acessos abre esta tela */
if (typeof renderUsuarios === "function") renderUsuarios = async function () { if (S.tab === "usuarios") { S.tab = "equipe"; try { localStorage.setItem("pp-tab", "equipe"); } catch (_) {} } if (typeof render === "function") render(); };
window.__PP_LOGIN?.then?.(() => { try { const ch = SB.channel("pessoas"); const rec = () => { P.ok = false; if (S.tab === "equipe") carregar(true); }; ch.on("postgres_changes", { event: "*", schema: "public", table: "perfis" }, rec).on("postgres_changes", { event: "*", schema: "public", table: "colaboradores" }, rec); ch.subscribe(); } catch (_) {} });
})();
