/* Novidades do sistema — ícone na barra superior, com o número do que a pessoa ainda não leu (25/12/2026, sócia; ideia vinda da análise do Juridiq).
   Até aqui o que mudava ficava só no manual ("O que mudou") e no Discord; a equipe só via ao procurar. Agora aparece ao entrar no sistema.

   Como funciona
   - A lista é esta, em ordem (a mais nova primeiro). Cada publicação que muda algo para a equipe acrescenta um item NO ALTO, com `id` novo.
     Texto curto e em português comum: o que mudou e o que a pessoa faz de diferente. O detalhe fica no manual.
   - `acesso` (opcional): área que a pessoa precisa ter para o item aparecer (PP.temAcesso). Sem ele, aparece para toda a equipe.
   - `tela` (opcional): tela que o item abre ao ser clicado, se a pessoa tiver acesso a ela.
   - O que cada pessoa já leu fica guardado NESTE NAVEGADOR (localStorage), por pessoa. Não vai para o banco: em outro computador os itens voltam como não lidos.
     Sem armazenamento disponível (janela anônima, bloqueio), a lista aparece inteira e o número some ao abrir, só até recarregar. */
(() => {
"use strict";
const ITENS = [
  { id: "2027-01-01-relatorios", data: "2027-01-01", titulo: "Relatórios: monte o seu, em Excel ou PDF timbrado",
    texto: "Nova tela em Equipe e gestão. Escolha a base (Tarefas e prazos ou Processos), marque as colunas, filtre, ordene e agrupe. Sai em Excel ou em PDF com a logo do escritório, e o formato pode ser guardado como modelo, só para você ou para toda a equipe.", tela: "relatorios", manual: "relatorios" },
  { id: "2027-01-01-cliente-interno", data: "2027-01-01", titulo: "Carteira sem o cliente interno do escritório",
    texto: "O cliente “Neves Pádua Advocacia”, usado para horas e tarefas de trabalho interno, saiu da lista e das contagens da Carteira e do Acompanhamento PJ. Ele continua disponível ao escolher o cliente em tarefas, horas e agenda, e aparece na busca.", tela: "clientes" },
  { id: "2027-01-01-agenda-reservada", data: "2027-01-01", titulo: "Agenda: compromissos do núcleo Sócios ficam reservados",
    texto: "Na Agenda, os compromissos de quem é do núcleo Sócios aparecem para o restante da equipe como “Ocupado” no horário, sem o assunto. Audiência, perícia, prazo e o que vem de tarefa continuam à vista. A agenda da equipe não muda.", tela: "agenda", manual: "agenda" },
  { id: "2026-12-25-ctrl-k", data: "2026-12-25", titulo: "Ctrl+K: buscar e criar de qualquer tela",
    texto: "Ctrl+K abre a busca de qualquer lugar. Ela também entende comandos: digite “tarefa” e escolha “Nova tarefa”, ou o nome de uma tela para ir até ela. Na lateral, a seta ao lado do botão de criar abre as outras criações.", manual: "novidades" },
  { id: "2026-12-25-calculadora-prazo", data: "2026-12-25", titulo: "Calculadora de prazo ao lado do Prazo fatal",
    texto: "Na tarefa, “Calcular pela publicação” fica embaixo do campo Prazo fatal. Ela mostra o vencimento e você confirma em “Usar como prazo fatal”.", tela: "tarefas", manual: "nova-tarefa" },
  { id: "2026-12-25-publicacoes-sem-tarefa", data: "2026-12-25", titulo: "Publicações: filtro “Sem tarefa”", acesso: "publicacoes",
    texto: "Mostra as publicações já tratadas que não geraram nenhuma tarefa, para conferir se alguma devia ter virado prazo.", tela: "publicacoes", manual: "publicacoes" },
  { id: "2026-12-25-concluir-sem-horas", data: "2026-12-25", titulo: "Concluir tarefa sem horas pede o motivo",
    texto: "Ao concluir uma tarefa que não tem nenhuma hora lançada, o sistema pergunta. Você volta e lança as horas, ou conclui dizendo por que não houve hora. Vale para todo mundo.", tela: "tarefas", manual: "horas" },
  { id: "2026-12-25-horas-controladoria", data: "2026-12-25", titulo: "Horas: aprovação pela controladoria",
    texto: "A hora só entra aprovada quando a tarefa ou o compromisso foi aberto pela controladoria. Nas demais tarefas ela fica aguardando e vai para a aprovação quando a tarefa é concluída.", tela: "horas", manual: "horas" },
  { id: "2026-12-25-publicacoes-controladoria", data: "2026-12-25", titulo: "Só a controladoria trata publicações", acesso: "publicacoes",
    texto: "Quem tem acesso à tela continua lendo o teor, os prazos e o histórico. Registrar a providência, conferir prazo e abrir tarefa a partir da publicação ficou com a controladoria.", tela: "publicacoes", manual: "publicacoes" },
  { id: "2026-12-20-cronometro", data: "2026-12-20", titulo: "Cronômetro no compromisso e no relógio da barra",
    texto: "No compromisso, “Iniciar cronômetro” entrou no lugar de “Lançar horas”. O relógio da barra, ligado fora de uma tarefa, grava as horas e cria uma tarefa no seu Hoje para você concluir.", tela: "painel", manual: "horas" },
  { id: "2026-12-20-janela-de-horas", data: "2026-12-20", titulo: "Janela de horas com campos obrigatórios",
    texto: "Cliente, início e fim, o que foi feito e a descrição são obrigatórios, e é preciso dizer se o trabalho é de processo. O lançamento manual pela tela Horas ficou só para quem gere as horas; na tarefa continua “Horas manuais…”.", tela: "horas", manual: "horas" },
  { id: "2026-12-17-excel", data: "2026-12-17", titulo: "Horas e equipe do dia em Excel",
    texto: "Em Horas › Relatórios, “Exportar Excel” baixa os lançamentos do período. Em Tarefas e prazos, quem vê as tarefas da equipe tem “Exportar” › “Equipe no dia”, com as tarefas e os compromissos do dia.", tela: "horas", manual: "horas" },
  { id: "2026-12-15-historico", data: "2026-12-15", titulo: "Histórico completo do processo na mesma tela",
    texto: "Em “Tratar publicação” e no detalhe da tarefa, “Mostrar o histórico completo” abre tudo o que foi registrado no processo, do mais novo para o mais antigo, sem abrir tarefa por tarefa.", tela: "tarefas", manual: "tarefas" },
  { id: "2026-12-14-mencoes", data: "2026-12-14", titulo: "Menções no @",
    texto: "Quando alguém escreve @ e o seu nome em uma tarefa, processo ou cliente, o aviso chega no ícone @ da barra, separado das notificações do sino.", manual: "novidades" },
];
const IC = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
const E = { btn: null, badge: null, gav: null, gavN: null, pop: null, aberto: false, origem: null, memoria: new Set(), novasAoAbrir: new Set() };
const chave = () => "np.novidades.lidas." + (PP?.perfil?.id || "anon");
const acesso = (t) => { try { return !t || PP.temAcesso(t); } catch (_) { return false; } };
const visiveis = () => ITENS.filter((x) => acesso(x.acesso));
function lidas() {
  const s = new Set(E.memoria);
  try { const v = JSON.parse(localStorage.getItem(chave()) || "[]"); if (Array.isArray(v)) v.forEach((id) => s.add(String(id))); } catch (_) {}
  return s;
}
function gravar(ids) {
  ids.forEach((id) => E.memoria.add(id));
  /* guarda só os ids que ainda existem na lista, para a chave não crescer para sempre */
  try { const vivos = new Set(ITENS.map((x) => x.id)); localStorage.setItem(chave(), JSON.stringify([...lidas()].filter((id) => vivos.has(id)))); } catch (_) {}
}
const naoLidas = () => { const l = lidas(); return visiveis().filter((x) => !l.has(x.id)); };
const fmtData = (iso) => { const [a, m, d] = String(iso).split("-"); return `${d}/${m}/${a}`; };
function pintar() {
  if (!E.btn) return;
  const n = naoLidas().length;
  E.badge.textContent = n > 9 ? "9+" : String(n); E.badge.hidden = !n;
  E.btn.title = n ? `${n} ${n === 1 ? "novidade não lida" : "novidades não lidas"}` : "Novidades";
  if (E.gavN) { E.gavN.textContent = n > 9 ? "9+" : String(n); E.gavN.hidden = !n; }
}
function abrirItem(x) {
  fechar();
  if (!x.tela || !acesso(x.tela)) return;
  try { if (typeof irPara === "function") irPara(x.tela); } catch (_) {}
}
function renderPop() {
  const L = visiveis();
  E.pop.replaceChildren(el("div", { class: "ntf-h" }, el("b", {}, "Novidades do sistema"),
    el("a", { class: "btn sm", href: "wiki/#/novidades", target: "_blank", rel: "noopener", title: "Abre o manual em outra aba" }, "Ver tudo no manual")));
  if (!L.length) { E.pop.append(el("div", { class: "ntf-vazio" }, "Nada de novo por enquanto. Quando o sistema mudar, o aviso aparece aqui.")); return; }
  E.pop.append(el("div", { class: "ntf-lista" }, L.map((x) => {
    const nova = E.novasAoAbrir.has(x.id), abre = !!x.tela && acesso(x.tela);
    const corpo = [el("span", { class: "ntf-dot" }), el("span", { class: "ntf-txt" }, el("b", {}, x.titulo), el("span", {}, x.texto)), el("span", { class: "ntf-q" }, fmtData(x.data).slice(0, 5))];
    return abre
      ? el("button", { type: "button", class: "ntf-item np-nov-item" + (nova ? " nova" : ""), "data-np-novidade": x.id, title: "Abrir a tela", onclick: () => abrirItem(x) }, ...corpo)
      : el("div", { class: "ntf-item np-nov-item np-nov-so-texto" + (nova ? " nova" : ""), "data-np-novidade": x.id }, ...corpo);
  })));
}
function fechar() { E.aberto = false; if (E.pop) { E.pop.remove(); E.pop = null; } E.btn?.setAttribute("aria-expanded", "false"); E.gav?.setAttribute("aria-expanded", "false"); }
/* A lista fica presa à janela (não ao ícone): o ícone é o primeiro da barra, longe da borda direita, e no celular nem aparece
   (a entrada vai para a gaveta). Alinha a borda direita com a do ícone e nunca sai da tela. */
function posicionar() {
  if (!E.pop) return;
  const larg = Math.min(380, Math.round(innerWidth * 0.92)), m = Math.max(8, Math.round((innerWidth - larg) / 2));
  const r = E.btn.getBoundingClientRect(), naBarra = r.width > 0;
  const topo = naBarra ? r.bottom + 8 : (document.querySelector("header.top")?.getBoundingClientRect().bottom || 48) + 8;
  const esq = naBarra ? Math.min(Math.max(8, r.right - larg), innerWidth - larg - 8) : Math.min(m, innerWidth - larg - 8);
  Object.assign(E.pop.style, { position: "fixed", top: Math.round(topo) + "px", left: Math.round(Math.max(4, esq)) + "px", right: "auto", width: larg + "px", zIndex: "50" });
}
function alternar(e) {
  e.stopPropagation();
  if (E.aberto) { fechar(); return; }
  /* fecha as outras caixas da barra (sino e @), que escutam o clique no documento */
  try { document.body.dispatchEvent(new MouseEvent("click", { bubbles: true })); } catch (_) {}
  E.novasAoAbrir = new Set(naoLidas().map((x) => x.id));
  E.origem = e.currentTarget || E.btn;
  E.aberto = true; E.pop = el("div", { class: "ntf-pop np-nov-pop", role: "dialog", "aria-label": "Novidades do sistema", onclick: (ev) => ev.stopPropagation() });
  renderPop(); document.body.append(E.pop); posicionar(); E.btn.setAttribute("aria-expanded", "true"); E.gav?.setAttribute("aria-expanded", "true");
  /* abrir a lista já conta como leitura: o número some, e o ponto marca na lista o que era novo */
  gravar([...E.novasAoAbrir]); pintar();
}
/* celular (casca nova): o ícone sai da barra, que não tem espaço, e a entrada fica na gaveta do menu, embaixo de "Buscar" */
function montarGaveta() {
  const ac = document.querySelector("#np-side .np-acoes"); if (!ac || E.gav) return;
  E.gavN = el("span", { class: "np-nov-gav-n", hidden: "" });
  E.gav = el("button", { type: "button", class: "np-nov-gaveta", "aria-haspopup": "dialog", "aria-expanded": "false",
    onclick: (ev) => { try { document.querySelector("#app")?.classList.remove("sb-aberta", "np-expandida"); } catch (_) {} alternar(ev); } }, el("span", { html: IC }), el("span", {}, "Novidades"), E.gavN);
  ac.append(E.gav);
}
function montar() {
  const ub = document.querySelector("#userbox"); if (!ub || E.btn) return;
  E.badge = el("span", { class: "ntf-badge", hidden: "" });
  E.btn = el("button", { class: "ntf-btn", title: "Novidades", "aria-label": "Novidades", "aria-haspopup": "dialog", "aria-expanded": "false", "data-np-caixa": "novidades", onclick: alternar }, el("span", { html: IC }), E.badge);
  ub.insertBefore(el("div", { class: "ntf-wrap" }, E.btn), ub.firstChild);
  try { window.NP_ORDENAR_BARRA?.(); } catch (_) {}
  /* fecha ao clicar fora, inclusive em outro ícone da barra (o sino e o @ seguram o próprio clique) */
  document.addEventListener("click", (ev) => { if (!E.aberto) return; const t = ev.target; if (E.pop?.contains(t) || E.btn.contains(t) || E.gav?.contains(t)) return; fechar(); }, true);
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && E.aberto) { const o = E.origem; fechar(); (o && o.getClientRects().length ? o : E.btn)?.focus(); } });
  addEventListener("resize", () => { if (E.aberto) posicionar(); });
  /* o selo das novidades é informativo: tinta, não o vermelho dos avisos que pedem ação */
  const st = document.createElement("style"); st.textContent = `.np-nov-so-texto{cursor:default}.np-nov-so-texto:hover{background:transparent}.np-nov-pop .ntf-h a.btn{text-decoration:none;color:var(--fg);white-space:nowrap}
.ntf-btn[data-np-caixa="novidades"] .ntf-badge{background:var(--fg);color:var(--surface)}
.np-nov-gaveta{display:none}`; document.head.append(st);
  montarGaveta();
  pintar();
}
window.PP_NOVIDADES = { montar, itens: () => visiveis().map((x) => ({ ...x })), naoLidas: () => naoLidas().map((x) => x.id), marcarLidas: () => { gravar(visiveis().map((x) => x.id)); pintar(); } };
window.__PP_LOGIN.then(() => { if (typeof equipe === "function" && equipe()) { montar(); for (const ms of [600, 2500]) setTimeout(() => { montarGaveta(); pintar(); }, ms); } });
})();
