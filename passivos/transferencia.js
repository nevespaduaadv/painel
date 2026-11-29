/* Transferir responsabilidades entre pessoas (pedido da sócia, 29/11/2026). Só administradoras.
   Aparece em Equipe e gestão › Usuários e acessos, abaixo da lista. Move só o que está em aberto (tarefas abertas, processos,
   negociações não concluídas, monitoramentos, providências por fazer); o que já foi feito continua com quem fez.
   Banco: transferencia_previa e transferir_responsabilidades (0132). Quem recebe precisa ter acesso ao que recebe (trava do banco). */
(() => {
"use strict";
if (typeof renderUsuarios !== "function") return;
const ITENS = [["tarefas", "Tarefas abertas"], ["processos", "Processos"], ["negociacoes", "Negociações em andamento"], ["monitoramentos", "Monitoramentos"], ["providencias", "Providências por fazer"]];
const css = document.createElement("style");
css.textContent = `
.np-trf{display:flex;flex-direction:column;gap:12px;max-width:760px}
.np-trf-grade{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}
.np-trf-grade label{display:flex;flex-direction:column;gap:4px;font-size:var(--np-fs-1,12.5px);color:var(--np-text-2,#4D545C)}
.np-trf-itens{display:flex;flex-wrap:wrap;gap:6px 18px}
.np-trf-itens label{display:inline-flex;align-items:center;gap:6px;min-height:32px}
.np-trf-itens label[aria-disabled="true"]{color:var(--np-text-3,#8A9097)}
.np-trf-conf{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--np-line-2,#D6D6D1);border-radius:var(--np-r,6px)}
.np-trf-conf[hidden]{display:none}
.np-trf-msg{font-size:var(--np-fs-1,12.5px);color:var(--np-text-3,#6B7178)}
.np-trf-msg.err{color:var(--np-crit,#A23B3B)}
@media (max-width:640px){.np-trf-grade{grid-template-columns:1fr}}`;
document.head.append(css);

async function secao() {
  const { data: cols, error } = await SB.from("colaboradores").select("id,nome,ativo,perfil_id,fila_cargo_id,conta_teste").order("nome");
  if (error) return null;
  const gente = (cols || []).filter((c) => !c.fila_cargo_id && !c.conta_teste && !/^(teste|rob[oô])/i.test(c.nome || ""));
  const opt = (lista, vazio) => [el("option", { value: "" }, vazio), ...lista.map((c) => el("option", { value: c.id }, c.nome + (c.ativo === false ? " (inativo)" : "")))];
  const de = el("select", { id: "trf-de" }, ...opt(gente, "— escolha —"));
  const para = el("select", { id: "trf-para" }, ...opt(gente.filter((c) => c.ativo !== false), "— escolha —"));
  const motivo = el("input", { type: "text", id: "trf-mot", placeholder: "Ex.: realocação para o PJ; saída do escritório" });
  const caixas = Object.fromEntries(ITENS.map(([k]) => [k, el("input", { type: "checkbox", checked: "" })]));
  const rot = Object.fromEntries(ITENS.map(([k, l]) => [k, el("span", {}, l)]));
  const itensBox = el("div", { class: "np-trf-itens", role: "group", "aria-label": "O que transferir" }, ...ITENS.map(([k]) => el("label", {}, caixas[k], rot[k])));
  const msg = el("div", { class: "np-trf-msg", role: "status" }, "Escolha de quem e para quem.");
  const conf = el("div", { class: "np-trf-conf", hidden: "" });
  let previa = null;
  const nome = (id) => gente.find((c) => c.id === id)?.nome || "";
  const marcados = () => ITENS.map(([k]) => k).filter((k) => caixas[k].checked && previa && previa[k] > 0);
  const atualizar = () => { conf.hidden = true; btn.disabled = !(de.value && para.value && de.value !== para.value && marcados().length); };
  const lerPrevia = async () => {
    previa = null; conf.hidden = true;
    ITENS.forEach(([k, l]) => { rot[k].textContent = l; caixas[k].disabled = false; caixas[k].parentElement.removeAttribute("aria-disabled"); });
    if (!de.value) { msg.textContent = "Escolha de quem e para quem."; msg.classList.remove("err"); atualizar(); return; }
    msg.textContent = "Contando…";
    const { data, error: e } = await SB.rpc("transferencia_previa", { p_de: de.value });
    if (e) { msg.textContent = "Não foi possível contar agora."; msg.classList.add("err"); atualizar(); return; }
    previa = data || {}; msg.classList.remove("err");
    const tot = ITENS.reduce((s, [k]) => s + (previa[k] || 0), 0);
    ITENS.forEach(([k, l]) => { const n = previa[k] || 0; rot[k].textContent = `${l} (${n})`; caixas[k].disabled = !n; if (!n) caixas[k].parentElement.setAttribute("aria-disabled", "true"); });
    msg.textContent = tot ? `${nome(de.value)} tem ${tot} ite${tot > 1 ? "ns" : "m"} em aberto.` : `${nome(de.value)} não tem nada em aberto.`;
    atualizar();
  };
  const btn = el("button", { type: "button", class: "btn primary", disabled: "", onclick: () => {
    const ks = marcados(); const partes = ks.map((k) => `${previa[k]} ${ITENS.find((x) => x[0] === k)[1].toLowerCase()}`);
    conf.replaceChildren(el("span", {}, `Transferir ${partes.join(", ")} de ${nome(de.value)} para ${nome(para.value)}?`),
      el("button", { type: "button", class: "btn primary", onclick: async (ev) => {
        ev.currentTarget.disabled = true;
        const { data, error: e } = await SB.rpc("transferir_responsabilidades", { p_de: de.value, p_para: para.value, p_itens: ks, p_motivo: motivo.value.trim() || null });
        if (e) { conf.hidden = true; msg.textContent = /não pode receber|não tem acesso/i.test(e.message) ? e.message.replace(/^.*?: /, "") : "Não foi possível transferir: " + e.message; msg.classList.add("err"); return; }
        const feitos = Object.entries(data || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${ITENS.find((x) => x[0] === k)[1].toLowerCase()}`);
        toast(feitos.length ? "Transferido: " + feitos.join(", ") : "Nada para transferir"); motivo.value = ""; await lerPrevia();
      } }, "Confirmar"),
      el("button", { type: "button", class: "btn", onclick: () => { conf.hidden = true; } }, "Cancelar"));
    conf.hidden = false; conf.querySelector("button")?.focus();
  } }, "Transferir");
  de.onchange = lerPrevia; para.onchange = atualizar; ITENS.forEach(([k]) => { caixas[k].onchange = atualizar; });
  return el("section", { class: "np-cfg-sec", id: "np-transferencia" },
    el("div", { class: "np-cfg-sh" }, el("div", {}, el("h2", {}, "Transferir responsabilidades"),
      el("p", { class: "desc" }, "Para realocação ou saída de alguém. Move só o que está em aberto; o que já foi feito continua no nome de quem fez. Quem recebe precisa ter acesso ao que recebe."))),
    el("div", { class: "np-trf" },
      el("div", { class: "np-trf-grade" }, el("label", { for: "trf-de" }, "De", de), el("label", { for: "trf-para" }, "Para", para)),
      itensBox, el("label", { for: "trf-mot", class: "np-trf-msg" }, "Motivo (opcional, fica no histórico)"), motivo, msg,
      el("div", {}, btn), conf));
}

const orig = renderUsuarios;
renderUsuarios = async function () {
  const r = await orig.apply(this, arguments);
  try {
    if (typeof PP === "undefined" || PP.perfil?.papel !== "admin") return r;
    const v = document.getElementById("view-usuarios"); if (!v || v.querySelector("#np-transferencia")) return r;
    const s = await secao(); if (s && !v.querySelector("#np-transferencia")) v.append(s);
  } catch (_) {}
  return r;
};
})();
