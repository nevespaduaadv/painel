/* Transferir responsabilidades entre pessoas (pedido da sócia, 29/11/2026). Só administradoras.
   Aparece no painel da pessoa, em Equipe e gestão › Pessoas e acessos › Responsabilidades. Move só o que está em aberto
   (tarefas abertas, processos, negociações não concluídas, monitoramentos, providências por fazer); o que já foi feito
   continua com quem fez. Banco: transferencia_previa e transferir_responsabilidades (0132). Quem recebe precisa ter
   acesso ao que recebe (trava do banco). */
(() => {
"use strict";
if (window.NP_TRANSFERIR) return;
const ITENS = [["tarefas", "Tarefas abertas"], ["processos", "Processos"], ["negociacoes", "Negociações em andamento"], ["monitoramentos", "Monitoramentos"], ["providencias", "Providências por fazer"]];
const css = document.createElement("style");
css.textContent = `
.np-trf{display:flex;flex-direction:column;gap:10px;margin-top:8px;padding-top:10px;border-top:1px solid var(--np-line,#E3E3DF)}
.np-trf h4{margin:0;font:600 var(--np-fs-2,13.5px)/1.3 var(--np-ui,inherit)}
.np-trf label.l{display:flex;flex-direction:column;gap:4px;font-size:var(--np-fs-1,12.5px);color:var(--np-text-2,#4D545C)}
.np-trf-itens{display:flex;flex-direction:column;gap:2px}
.np-trf-itens label{display:inline-flex;align-items:center;gap:8px;min-height:30px}
.np-trf-itens label[aria-disabled="true"]{color:var(--np-text-3,#8A9097)}
.np-trf-conf{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--np-line-2,#D6D6D1);border-radius:var(--np-r,6px)}
.np-trf-conf[hidden]{display:none}
.np-trf-msg{font-size:var(--np-fs-1,12.5px);color:var(--np-text-3,#6B7178);margin:0}
.np-trf-msg.err{color:var(--np-crit,#A23B3B)}
@media (pointer:coarse){.np-trf-itens label{min-height:44px}}`;
document.head.append(css);

let GENTE = null;
async function gente() {
  if (GENTE) return GENTE;
  const { data } = await SB.from("colaboradores").select("id,nome,ativo,fila_cargo_id,conta_teste").order("nome");
  GENTE = (data || []).filter((c) => !c.fila_cargo_id && !c.conta_teste && !/^(teste|rob[oô]|distribui)/i.test(c.nome || ""));
  setTimeout(() => { GENTE = null; }, 60000);
  return GENTE;
}

function bloco({ de, aoTerminar }) {
  const box = el("div", { class: "np-trf" }, el("h4", {}, "Transferir para outra pessoa"));
  const para = el("select", { "aria-label": "Transferir para" }, el("option", { value: "" }, "— escolha —"));
  const motivo = el("input", { type: "text", placeholder: "Ex.: realocação; saída do escritório", "aria-label": "Motivo (opcional)" });
  const caixas = {}, rot = {};
  const itensBox = el("div", { class: "np-trf-itens", role: "group", "aria-label": "O que transferir" }, ...ITENS.map(([k, l]) => { caixas[k] = el("input", { type: "checkbox", checked: "" }); rot[k] = el("span", {}, l); return el("label", {}, caixas[k], rot[k]); }));
  const msg = el("p", { class: "np-trf-msg", role: "status" }, "Contando…");
  const conf = el("div", { class: "np-trf-conf", hidden: "" });
  let previa = null, nomes = {};
  const marcados = () => ITENS.map(([k]) => k).filter((k) => caixas[k].checked && previa && previa[k] > 0);
  const atualizar = () => { conf.hidden = true; btn.disabled = !(para.value && marcados().length); };
  const lerPrevia = async () => {
    const { data, error } = await SB.rpc("transferencia_previa", { p_de: de });
    if (error) { msg.textContent = "Não foi possível contar agora."; msg.classList.add("err"); return; }
    previa = data || {}; msg.classList.remove("err");
    const tot = ITENS.reduce((s, [k]) => s + (previa[k] || 0), 0);
    ITENS.forEach(([k, l]) => { const n = previa[k] || 0; rot[k].textContent = `${l} (${n})`; caixas[k].disabled = !n; caixas[k].parentElement.toggleAttribute("aria-disabled", !n); if (!n) caixas[k].parentElement.setAttribute("aria-disabled", "true"); });
    msg.textContent = tot ? `${tot} ite${tot > 1 ? "ns" : "m"} em aberto.` : "Nada em aberto para transferir.";
    itensBox.hidden = !tot; para.disabled = !tot; atualizar();
  };
  const btn = el("button", { type: "button", class: "np-btn", disabled: "", onclick: () => {
    const ks = marcados(); const partes = ks.map((k) => `${previa[k]} ${ITENS.find((x) => x[0] === k)[1].toLowerCase()}`);
    conf.replaceChildren(el("span", {}, `Transferir ${partes.join(", ")} para ${nomes[para.value]}?`),
      el("button", { type: "button", class: "np-btn pri", onclick: async (ev) => {
        ev.currentTarget.disabled = true;
        const { data, error } = await SB.rpc("transferir_responsabilidades", { p_de: de, p_para: para.value, p_itens: ks, p_motivo: motivo.value.trim() || null });
        if (error) { conf.hidden = true; msg.textContent = /não pode receber|não tem acesso/i.test(error.message) ? error.message.replace(/^.*?: /, "") : "Não foi possível transferir: " + error.message; msg.classList.add("err"); return; }
        const feitos = Object.entries(data || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${ITENS.find((x) => x[0] === k)[1].toLowerCase()}`);
        toast(feitos.length ? "Transferido: " + feitos.join(", ") : "Nada para transferir"); motivo.value = ""; await lerPrevia(); aoTerminar?.();
      } }, "Confirmar"),
      el("button", { type: "button", class: "np-btn", onclick: () => { conf.hidden = true; } }, "Cancelar"));
    conf.hidden = false; conf.querySelector("button")?.focus();
  } }, "Transferir");
  para.onchange = atualizar; ITENS.forEach(([k]) => { caixas[k].onchange = atualizar; });
  box.append(msg, itensBox, el("label", { class: "l" }, "Para", para), el("label", { class: "l" }, "Motivo (opcional, fica no histórico)", motivo), el("div", {}, btn), conf);
  gente().then((g) => { for (const c of g) { nomes[c.id] = c.nome; if (c.id !== de && c.ativo !== false) para.append(el("option", { value: c.id }, c.nome)); } });
  lerPrevia();
  return box;
}
window.NP_TRANSFERIR = { bloco };
})();
