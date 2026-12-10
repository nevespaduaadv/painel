/* Autos no tribunal — o que o AtendeDireito Sync lê de dentro do processo (migração 0117): capa, audiências, partes, movimentos e
   lista de documentos. Só leitura: não grava nada e não cria andamento nem tarefa.
   Onde a 0117 não existe, ou o processo ainda não foi lido pelo Sync, a seção simplesmente não aparece.
   04/12/2026 (sócia): na ficha V3.1 os autos deixam de ficar soltos no fim da página e viram a seção "Autos no tribunal",
   aberta por clique, com partes, movimentos e documentos recolhidos. A ficha antiga (V2) continua como estava. */
(() => {
  "use strict";
  const C = { dados: new Map(), pedindo: new Map(), aberto: new Map() };
  const dBR = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
  const dhBR = (s) => { const d = new Date(s); return isNaN(d) ? dBR(s) : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
  const nota = (...f) => el("p", { class: "np-nota note", style: "margin:0" }, ...f);
  const bloco = (titulo, ...filhos) => el("div", { style: "display:flex;flex-direction:column;gap:6px;min-width:0" }, el("div", { style: "font-weight:600" }, titulo), ...filhos);
  function lista(pid, chave, itens, max, linha) {
    const tudo = C.aberto.get(pid + chave) === true, mostra = tudo ? itens : itens.slice(0, max);
    const ul = el("ul", { style: "list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px" }, ...mostra.map((x) => el("li", { style: "overflow-wrap:anywhere" }, linha(x))));
    const mais = itens.length > max ? el("button", { type: "button", class: "np-link link", onclick: () => { C.aberto.set(pid + chave, !tudo); if (typeof render === "function") render(); } }, tudo ? "Mostrar menos" : `Mostrar todos (${itens.length})`) : null;
    return [ul, mais].filter(Boolean);
  }
  function montar(pid, s) {
    const capa = s.capa || {}, aud = (s.audiencias || []).slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const hoje = new Date().toISOString().slice(0, 10), futuras = aud.filter((a) => String(a.data).slice(0, 10) >= hoje);
    const mov = (s.movimentos || []).slice().sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
    const docs = (s.documentos || []).slice().sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
    const partes = s.partes || [];
    const resumo = [capa.classe, capa.grau ? "grau " + capa.grau : null, s.ultima_decisao ? "última decisão em " + dBR(s.ultima_decisao) : null, s.ultimo_andamento ? "último andamento em " + dBR(s.ultimo_andamento) : null].filter(Boolean).join(" · ");
    const corpo = [
      nota("Lido dos autos no tribunal", s.sincronizado_fonte ? " em " + dhBR(s.sincronizado_fonte) : "", ". Informação do tribunal, só para consulta: não substitui os andamentos e prazos registrados pelo escritório."),
      resumo ? el("p", { style: "margin:0" }, resumo) : null,
      capa.segredo_justica ? nota("Processo em segredo de justiça", capa.segredo_sem_acesso ? ": a captura não consegue ler os autos sem o acesso do titular." : ".") : null,
      futuras.length ? bloco(`Audiências marcadas (${futuras.length})`, ...futuras.map((a) => el("div", {}, el("b", {}, dhBR(a.data)), a.descricao ? " · " + a.descricao : ""))) : null,
      partes.length ? bloco(`Partes (${partes.length})`, ...lista(pid, "p", partes, 6, (x) => [el("b", {}, x.nome || "—"), x.polo ? " · polo " + x.polo : "", x.documento ? " · " + x.documento : "", x.advogados ? el("span", { style: "color:var(--muted)" }, " · adv. " + x.advogados) : null])) : null,
      mov.length ? bloco(`Movimentos no tribunal (${mov.length})`, ...lista(pid, "m", mov, 10, (x) => [el("b", {}, dBR(x.data) || "—"), " · ", x.descricao || ""])) : null,
      docs.length ? bloco(`Documentos nos autos (${docs.length})`, ...lista(pid, "d", docs, 10, (x) => [el("b", {}, dBR(x.data) || "—"), " · ", x.nome || x.tipo || "documento", x.tipo && x.nome ? el("span", { style: "color:var(--muted)" }, " · " + String(x.tipo).toLowerCase()) : null]),
        nota("Para abrir uma peça, use o sistema do tribunal; os arquivos não são copiados para este sistema.")) : null,
    ].filter(Boolean);
    const dentro = el("div", { style: "display:flex;flex-direction:column;gap:14px" }, ...corpo);
    return window.NPUI?.secao ? window.NPUI.secao("Autos no tribunal", dentro) : el("section", { class: "card section" }, el("div", { class: "section-h" }, el("h2", {}, "Autos no tribunal")), dentro);
  }
  /* ---------- seção da ficha V3.1: resumo e audiências à vista; partes, movimentos e documentos abrem ao clicar ---------- */
  const futurasDe = (s) => { const hoje = new Date().toISOString().slice(0, 10); return (s?.audiencias || []).filter((a) => String(a.data).slice(0, 10) >= hoje).sort((a, b) => String(a.data).localeCompare(String(b.data))); };
  const semDataRepetida = (t) => String(t || "").replace(/\s*[-–·]\s*\d{2}\/\d{2}\/\d{4}(\s+\d{2}:\d{2})?\s*$/, "").trim();
  function recolhido(pid, chave, titulo, ...filhos) {
    const d = el("details", { class: "np-pf-mais np-au-grupo" }, el("summary", {}, titulo), el("div", { class: "np-pf-mais-b" }, ...filhos.filter(Boolean)));
    d.open = C.aberto.get(pid + "#" + chave) === true; d.addEventListener("toggle", () => C.aberto.set(pid + "#" + chave, d.open));
    return d;
  }
  function secaoV3(pid) {
    const s = C.dados.get(pid); if (!s) return null; const U = window.NPUI;
    const capa = s.capa || {}, futuras = futurasDe(s), partes = s.partes || [];
    const mov = (s.movimentos || []).slice().sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
    const docs = (s.documentos || []).slice().sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
    const polo = (x) => /ativ/i.test(x.polo || "") ? "Polo ativo" : /passiv/i.test(x.polo || "") ? "Polo passivo" : "Outros";
    const grupos = ["Polo ativo", "Polo passivo", "Outros"].map((g) => [g, partes.filter((x) => polo(x) === g)]).filter((g) => g[1].length);
    const linhaParte = (x) => [el("b", {}, x.nome || "—"), x.documento ? el("span", { class: "np-au-sub" }, " · " + x.documento) : null, x.advogados ? el("span", { class: "np-au-sub" }, " · adv. " + x.advogados) : null];
    const ul = (itens, linha) => el("ul", { class: "np-au-lista", role: "list" }, ...itens.map((x) => el("li", {}, ...[].concat(linha(x)).filter(Boolean))));
    const dados = [["Classe", capa.classe], ["Grau", capa.grau], ["Última decisão", s.ultima_decisao ? dBR(s.ultima_decisao) : null], ["Último andamento", s.ultimo_andamento ? dBR(s.ultimo_andamento) : null]].filter((x) => x[1]);
    return el("div", { class: "np-au", "data-np-autos": pid },
      el("p", { class: "np-nota" }, "Lido do tribunal", s.sincronizado_fonte ? " em " + dhBR(s.sincronizado_fonte) : "", ". Só para consulta: não substitui os prazos e andamentos registrados pelo escritório."),
      capa.segredo_justica ? el("p", { class: "np-nota" }, "Processo em segredo de justiça", capa.segredo_sem_acesso ? ": a captura não consegue ler os autos sem o acesso do titular." : ".") : null,
      dados.length ? U.props(dados) : null,
      futuras.length ? U.secao(`Audiências marcadas (${futuras.length})`, ul(futuras, (a) => [el("b", {}, dhBR(a.data)), a.descricao ? " · " + semDataRepetida(a.descricao) : ""])) : null,
      partes.length ? recolhido(pid, "p", `Partes (${partes.length})`, ...grupos.map(([g, l]) => el("div", { class: "np-au-polo" }, el("h4", {}, `${g} (${l.length})`), ul(l, linhaParte)))) : null,
      mov.length ? recolhido(pid, "m", `Movimentos no tribunal (${mov.length})`, ul(mov, (x) => [el("b", {}, dBR(x.data) || "—"), " · ", x.descricao || ""])) : null,
      docs.length ? recolhido(pid, "d", `Documentos nos autos (${docs.length})`, ul(docs, (x) => [el("b", {}, dBR(x.data) || "—"), " · ", x.nome || x.tipo || "documento", x.tipo && x.nome ? el("span", { class: "np-au-sub" }, " · " + String(x.tipo).toLowerCase()) : null]),
        el("p", { class: "np-nota" }, "Para abrir uma peça, use o sistema do tribunal. Os arquivos não são copiados para este sistema.")) : null);
  }
  /* 10/12: um pedido por processo de cada vez (quem chega depois recebe o mesmo); "quieto" = quem chamou redesenha a tela no fim */
  function buscar(pid, quieto) {
    if (C.pedindo.has(pid)) return C.pedindo.get(pid);
    const pr = buscarJa(pid, quieto); C.pedindo.set(pid, pr); return pr;
  }
  async function buscarJa(pid, quieto) {
    await null;
    try { const r = await SB.from("processo_sync").select("capa,partes,movimentos,documentos,audiencias,ultima_decisao,ultimo_andamento,sincronizado_fonte").eq("processo_id", pid).maybeSingle();
      C.dados.set(pid, r.error ? null : (r.data || null)); }
    catch (_) { C.dados.set(pid, null); }
    finally { C.pedindo.delete(pid); }
    if (!quieto && C.dados.get(pid) && typeof render === "function") render();
  }
  const O = window.PP_PROCESSO; if (!O || typeof O.ficha !== "function") return;
  const _ficha = O.ficha;
  O.ficha = function (p, opts) {
    const box = _ficha.call(this, p, opts);
    try { if (p?.id && box?.append) { if (!C.dados.has(p.id)) buscar(p.id); const s = C.dados.get(p.id); if (s && !box.classList?.contains("np-pf")) box.append(el("div", { "data-np-autos": p.id, style: "margin-top:16px" }, montar(p.id, s))); } }   /* na V3.1 a própria ficha mostra como seção */
    catch (e) { console.warn("processo-sync:", e); }
    return box;
  };
  window.PP_PROCESSO_SYNC = { invalidar: (pid) => { pid ? C.dados.delete(pid) : C.dados.clear(); },
    preparar: (pid, quieto) => (pid && !C.dados.has(pid) ? buscar(pid, quieto) : undefined), tem: (pid) => !!C.dados.get(pid), audiencias: (pid) => futurasDe(C.dados.get(pid)).length, secao: secaoV3 };
})();
