/* Equipe e gestão → Relatórios (01/01/2027, sócia): construtor de relatórios.
   A pessoa escolhe a base, marca as colunas, filtra, ordena, agrupa e sai em Excel (PP_XLSX) ou em PDF com o timbre do escritório
   (janela de impressão, como o Dossiê). O formato pode ser guardado como MODELO, só para quem criou ou para toda a equipe (tabela
   relatorio_modelos, 0164). O modelo guarda só o formato: os dados são lidos na hora, com o acesso de quem gera.
   Primeira etapa: Tarefas e prazos (v_tarefas) e Processos (v_processos). Só leitura: nada daqui grava nos dados do escritório.
   Cada pessoa monta relatório do que já enxerga nas telas: Tarefas segue o escopo de PP.escopoTarefas (como a tela de Tarefas e prazos);
   Processos só aparece para quem acessa Processos (PP.temAcesso). Fora desta etapa: financeiro, gráficos e envio agendado. */
(() => {
"use strict";
const pad = (n) => String(n).padStart(2, "0");
const dBR = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "");
const diaLocal = (ts) => { if (!ts) return ""; const d = new Date(ts); return isNaN(d) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const hojeISO = () => diaLocal(Date.now());
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const NUCLEOS = { juridico: "Jurídico", acordos: "Acordos", acompanhamento_pj: "Acompanhamento PJ", pos_vendas: "Pós-vendas", comercial: "Comercial", marketing: "Marketing", administrativo: "Administrativo", rh: "RH", socios: "Sócios" };
const SIT_TAREFA = { aberta: "A fazer", em_andamento: "Fazendo", concluida: "Feita", cancelada: "Cancelada" };
const PRIORIDADE = { 1: "Alta", 2: "Normal", 3: "Baixa" };
const SIT_PROCESSO = { ativo: "Ativo", suspenso: "Suspenso", arquivado: "Arquivado", encerrado: "Encerrado", baixado: "Baixado" };
const NULO = "-"; // valor de filtro para "sem responsável", "sem cliente"…
const PREVIA = 30, COLS_PDF = 8;

/* ---------- bases ----------
   coluna: { k, t (título), tipo?: "data" | "dh" (data e hora → dia) | "num" | "moeda" | "mapa" (m) | "bool", larg?: largura no Excel, de?: (linha) => valor }
   filtro: { k, label, campo, multi?: true, rot?: (valor, linha) => rótulo, nulo?: "rótulo de quando não há valor" } — as opções saem dos dados lidos */
const BASES = {
  tarefas: {
    label: "Tarefas e prazos", aba: "Tarefas", visao: "v_tarefas", acesso: () => true,
    extras: ["id", "responsavel_id", "cliente_id", "created_by"],
    cols: [
      { k: "numero", t: "Nº", larg: 8 }, { k: "natureza", t: "Natureza", larg: 10 }, { k: "titulo", t: "Título", larg: 46 }, { k: "cliente_nome", t: "Cliente", larg: 32 },
      { k: "numero_cnj", t: "Processo", larg: 27 }, { k: "responsavel_nome", t: "Responsável", larg: 24 }, { k: "nucleo", t: "Núcleo", tipo: "mapa", m: NUCLEOS, larg: 18 },
      { k: "prazo", t: "Prazo ideal", tipo: "data" }, { k: "fatal_em", t: "Prazo fatal", tipo: "data" }, { k: "hora", t: "Horário", larg: 9, de: (l) => (l.hora ? String(l.hora).slice(0, 5) : "") },
      { k: "status", t: "Situação", tipo: "mapa", m: SIT_TAREFA, larg: 12 }, { k: "prioridade", t: "Prioridade", tipo: "mapa", m: PRIORIDADE, larg: 11 },
      { k: "dias_para_prazo", t: "Dias para o prazo", tipo: "num", larg: 10 }, { k: "horas_apontadas", t: "Horas lançadas", tipo: "num", larg: 10 },
      { k: "concluida_em", t: "Concluída em", tipo: "dh" }, { k: "concluida_no_prazo", t: "No prazo", tipo: "bool", larg: 9 }, { k: "concluida_por_nome", t: "Concluída por", larg: 24 },
      { k: "criado_por_nome", t: "Aberta por", larg: 24 }, { k: "created_at", t: "Criada em", tipo: "dh" }],
    padrao: ["numero", "titulo", "cliente_nome", "responsavel_nome", "prazo", "fatal_em", "status"],
    datas: [["prazo", "Prazo ideal"], ["fatal_em", "Prazo fatal"], ["created_at", "Criada em"], ["concluida_em", "Concluída em"]],
    filtros: [
      { k: "sit", label: "Situação", campo: "status", multi: true, rot: (v) => SIT_TAREFA[v] || v },
      { k: "resp", label: "Responsável", campo: "responsavel_id", rot: (v, l) => l.responsavel_nome || "—", nulo: "Sem responsável" },
      { k: "cliente", label: "Cliente", campo: "cliente_id", rot: (v, l) => l.cliente_nome || "—", nulo: "Sem cliente" },
      { k: "nucleo", label: "Núcleo", campo: "nucleo", rot: (v) => NUCLEOS[v] || v }],
    grupos: ["responsavel_nome", "cliente_nome", "status", "nucleo", "natureza"],
    cfgPadrao: () => ({ sit: ["aberta", "em_andamento"], ordem: { k: "prazo", dir: "asc" } }),
    /* mesmo recorte da tela de Tarefas e prazos (tarefas.js › escopoOk): sócias veem tudo; quem acompanha núcleos vê os núcleos; os demais, as próprias */
    escopo: (ls, ctx) => { const e = (typeof PP.escopoTarefas === "function" && PP.escopoTarefas()) || { tudo: true }; if (e.tudo) return ls;
      return ls.filter((t) => (ctx.meuColab && t.responsavel_id === ctx.meuColab) || t.created_by === PP.perfil?.id || (e.nucleos || []).includes(t.nucleo)); },
  },
  processos: {
    label: "Processos", aba: "Processos", visao: "v_processos", acesso: () => typeof PP.temAcesso === "function" && PP.temAcesso("processos") === true,
    extras: ["id", "cliente_id", "responsavel_id"],
    cols: [
      { k: "pasta_codigo", t: "Pasta", larg: 12 }, { k: "numero_cnj", t: "Processo", larg: 27 }, { k: "cliente_nome", t: "Cliente", larg: 32 }, { k: "parte_contraria", t: "Parte contrária", larg: 30 },
      { k: "banco", t: "Banco", larg: 20 }, { k: "polo", t: "Polo", larg: 10 }, { k: "tipo_acao", t: "Tipo de ação", larg: 26 }, { k: "area", t: "Área", larg: 16 }, { k: "fase", t: "Fase", larg: 26 },
      { k: "status", t: "Situação", tipo: "mapa", m: SIT_PROCESSO, larg: 12 }, { k: "tribunal", t: "Tribunal", larg: 10 }, { k: "comarca", t: "Comarca", larg: 20 }, { k: "uf", t: "UF", larg: 6 },
      { k: "vara", t: "Vara", larg: 24 }, { k: "rito", t: "Rito", larg: 16 }, { k: "assunto", t: "Assunto", larg: 30 }, { k: "valor_causa", t: "Valor da causa", tipo: "moeda" },
      { k: "data_distribuicao", t: "Distribuição", tipo: "data" }, { k: "responsavel_nome", t: "Responsável", larg: 24 }, { k: "proximo_prazo", t: "Próximo prazo", tipo: "data" },
      { k: "ultimo_andamento", t: "Último andamento", tipo: "data" }, { k: "dias_sem_andamento", t: "Dias sem andamento", tipo: "num", larg: 10 }, { k: "qtd_andamentos", t: "Andamentos", tipo: "num", larg: 10 },
      { k: "tarefas_abertas", t: "Tarefas abertas", tipo: "num", larg: 10 }, { k: "publicacoes_pendentes", t: "Publicações a tratar", tipo: "num", larg: 10 }, { k: "proxima_tarefa_titulo", t: "Próxima tarefa", larg: 40 },
      { k: "grau_risco", t: "Grau de risco", larg: 14 }, { k: "advogado_contrario", t: "Advogado contrário", larg: 26 }, { k: "observacoes", t: "Observações", larg: 50 }, { k: "created_at", t: "Cadastrado em", tipo: "dh" }],
    padrao: ["numero_cnj", "cliente_nome", "parte_contraria", "tipo_acao", "fase", "status", "responsavel_nome", "proximo_prazo"],
    datas: [["data_distribuicao", "Distribuição"], ["proximo_prazo", "Próximo prazo"], ["ultimo_andamento", "Último andamento"], ["created_at", "Cadastrado em"]],
    filtros: [
      { k: "sit", label: "Situação", campo: "status", multi: true, rot: (v) => SIT_PROCESSO[v] || v },
      { k: "resp", label: "Responsável", campo: "responsavel_id", rot: (v, l) => l.responsavel_nome || "—", nulo: "Sem responsável" },
      { k: "cliente", label: "Cliente", campo: "cliente_id", rot: (v, l) => l.cliente_nome || "—", nulo: "Sem cliente" },
      { k: "fase", label: "Fase", campo: "fase", rot: (v) => v, nulo: "Sem fase" }],
    grupos: ["cliente_nome", "responsavel_nome", "fase", "status", "tribunal", "tipo_acao", "banco"],
    cfgPadrao: () => ({ ordem: { k: "cliente_nome", dir: "asc" } }),
    escopo: (ls) => ls,
  },
};
const ORDEM_BASES = ["tarefas", "processos"];
const basesDaPessoa = () => ORDEM_BASES.filter((b) => { try { return BASES[b].acesso() === true; } catch (_) { return false; } });
const colDe = (B, k) => B.cols.find((c) => c.k === k) || null;

/* valor de uma célula: texto para a tela e o PDF, chave de ordenação, valor e tipo para o Excel */
function valor(c, l) {
  const v = c.de ? c.de(l) : l[c.k];
  switch (c.tipo) {
    case "data": { const iso = v ? String(v).slice(0, 10) : ""; return { txt: dBR(iso), ord: iso, xl: iso, xt: "data" }; }
    case "dh": { const iso = diaLocal(v); return { txt: dBR(iso), ord: v ? String(v) : "", xl: iso, xt: "data" }; }
    case "num": { const n = v == null || v === "" || !isFinite(+v) ? null : +v; return { txt: n == null ? "" : n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }), ord: n, xl: n, xt: "num" }; }
    case "moeda": { const n = v == null || v === "" || !isFinite(+v) ? null : +v; return { txt: n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }), ord: n, xl: n, xt: "moeda" }; }
    case "mapa": { const t = v == null || v === "" ? "" : (c.m[v] ?? String(v)); return { txt: t, ord: t.toLowerCase(), xl: t, xt: "texto" }; }
    case "bool": { const t = v == null ? "" : v ? "Sim" : "Não"; return { txt: t, ord: t, xl: t, xt: "texto" }; }
    default: { const t = v == null ? "" : String(v); return { txt: t, ord: t.toLowerCase(), xl: t, xt: "texto" }; }
  }
}
const compara = (a, b) => { const va = a == null || a === "", vb = b == null || b === ""; if (va && vb) return 0; if (va) return 1; if (vb) return -1; /* vazios sempre no fim */
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR", { numeric: true }); };

/* ---------- estado ---------- */
const R = { base: null, cfg: {}, dados: {}, carregando: null, erro: {}, modelos: null, semTabela: false, modeloId: { }, meuColab: undefined, raiz: null, montado: null };
const chaveLS = (n) => `np.relatorios.${n}.${PP.perfil?.id || "anon"}`;
const lerLS = (n, d) => { try { const x = JSON.parse(localStorage.getItem(chaveLS(n)) || "null"); return x ?? d; } catch (_) { return d; } };
const gravarLS = (n, v) => { try { localStorage.setItem(chaveLS(n), JSON.stringify(v)); } catch (_) {} };

/* configuração limpa de uma base, aceitando só o que a base conhece (modelo salvo em outra versão não quebra a tela) */
function cfgLimpa(base, c = {}) {
  const B = BASES[base], p = B.cfgPadrao();
  const cols = (Array.isArray(c.cols) ? c.cols : B.padrao).filter((k) => colDe(B, k)); const out = { cols: cols.length ? cols : B.padrao.slice() };
  const per = c.periodo || {}; out.periodo = { campo: B.datas.some(([k]) => k === per.campo) ? per.campo : B.datas[0][0], de: /^\d{4}-\d{2}-\d{2}$/.test(per.de || "") ? per.de : "", ate: /^\d{4}-\d{2}-\d{2}$/.test(per.ate || "") ? per.ate : "" };
  for (const f of B.filtros) { const v = c[f.k] !== undefined ? c[f.k] : p[f.k]; out[f.k] = f.multi ? (Array.isArray(v) ? v.map(String) : []) : (typeof v === "string" ? v : ""); }
  const o = c.ordem || p.ordem || {}; out.ordem = { k: colDe(B, o.k) ? o.k : (p.ordem?.k || B.padrao[0]), dir: o.dir === "desc" ? "desc" : "asc" };
  out.grupo = B.grupos.includes(c.grupo) ? c.grupo : ""; out.titulo = typeof c.titulo === "string" ? c.titulo.slice(0, 120) : "";
  return out;
}
const cfgAtual = () => R.cfg[R.base];
const guardar = () => gravarLS("ultimo", { base: R.base, cfg: R.cfg, modeloId: R.modeloId });

/* ---------- leitura ---------- */
async function carregar(base, forcar) {
  if (R.carregando === base) return; if (R.dados[base] && !forcar) return;
  R.carregando = base; delete R.erro[base]; pintar();
  try {
    const B = BASES[base]; const campos = [...new Set([...B.extras, ...B.cols.filter((c) => !c.de).map((c) => c.k), ...(base === "tarefas" ? ["hora", "nucleo"] : [])])].join(",");
    if (R.meuColab === undefined) { const m = await SB.from("colaboradores").select("id").eq("perfil_id", PP.perfil?.id).limit(1); R.meuColab = m.error || !m.data?.length ? null : m.data[0].id; }
    const r = await npTodas(() => SB.from(B.visao).select(campos).order("id"));
    if (r.error) throw r.error;
    R.dados[base] = { linhas: B.escopo(r.data || [], { meuColab: R.meuColab }), em: new Date() };
  } catch (e) { console.warn("relatorios", e); R.erro[base] = true; }
  finally { R.carregando = null; }
  if (S.tab === "relatorios") pintar();
}
/* modelos: tabela relatorio_modelos; se ela ainda não existir, os modelos ficam só neste navegador (e sem compartilhar) */
async function carregarModelos() {
  const r = await SB.from("relatorio_modelos").select("id,nome,base,config,compartilhado,created_by").order("nome");
  if (r.error) { R.semTabela = true; R.modelos = lerLS("modelos", []).map((m) => ({ ...m, local: true, created_by: PP.perfil?.id })); }
  else { R.semTabela = false; R.modelos = r.data || []; }
  if (S.tab === "relatorios") pintar();
}
const modelosDaBase = () => (R.modelos || []).filter((m) => m.base === R.base);
const modeloAtual = () => (R.modelos || []).find((m) => m.id === R.modeloId[R.base]) || null;
const meu = (m) => !!m && m.created_by === PP.perfil?.id;
const podeMexer = (m) => !!m && (meu(m) || (m.compartilhado && PP.perfil?.papel === "admin"));

/* ---------- resultado: filtra, ordena, agrupa ---------- */
function resultado() {
  const B = BASES[R.base], c = cfgAtual(), todas = R.dados[R.base]?.linhas || [];
  const per = c.periodo, cp = colDe(B, per.campo);
  let ls = todas.filter((l) => {
    if (per.de || per.ate) { const d = cp ? valor(cp, l).xl : ""; if (!d) return false; if (per.de && d < per.de) return false; if (per.ate && d > per.ate) return false; }
    for (const f of B.filtros) { const v = c[f.k]; const x = l[f.campo] == null || l[f.campo] === "" ? NULO : String(l[f.campo]);
      if (f.multi) { if (v.length && !v.includes(x)) return false; } else if (v && v !== x) return false; }
    return true;
  });
  const co = colDe(B, c.ordem.k), cg = c.grupo ? colDe(B, c.grupo) : null, sinal = c.ordem.dir === "desc" ? -1 : 1;
  const chave = ls.map((l) => ({ l, o: co ? valor(co, l).ord : "", g: cg ? valor(cg, l).txt : "" }));
  const oco = (x) => x == null || x === "";
  const porOrdem = (a, b) => (oco(a.o) || oco(b.o) ? (oco(a.o) ? (oco(b.o) ? 0 : 1) : -1) : sinal * compara(a.o, b.o)); // vazios no fim, em qualquer sentido
  chave.sort((a, b) => (cg ? compara(a.g.toLowerCase(), b.g.toLowerCase()) : 0) || porOrdem(a, b));
  const cols = c.cols.map((k) => colDe(B, k)).filter(Boolean);
  const grupos = []; if (cg) for (const x of chave) { const u = grupos[grupos.length - 1]; if (u && u.nome === x.g) u.linhas.push(x.l); else grupos.push({ nome: x.g, linhas: [x.l] }); }
  return { B, c, cols, cg, linhas: chave.map((x) => x.l), grupos, total: todas.length };
}
/* o que o relatório diz sobre os filtros, para o cabeçalho do PDF e a prévia */
function resumoFiltros(res) {
  const { B, c } = res, out = [], todas = R.dados[R.base]?.linhas || [];
  if (c.periodo.de || c.periodo.ate) { const nome = B.datas.find(([k]) => k === c.periodo.campo)?.[1] || ""; out.push(`${nome}: ${c.periodo.de ? "de " + dBR(c.periodo.de) : ""}${c.periodo.de && c.periodo.ate ? " " : ""}${c.periodo.ate ? "até " + dBR(c.periodo.ate) : ""}`); }
  for (const f of B.filtros) { const v = c[f.k]; const vs = f.multi ? v : (v ? [v] : []); if (!vs.length) continue;
    out.push(`${f.label}: ${vs.map((x) => { if (x === NULO) return f.nulo || "—"; const l = todas.find((t) => String(t[f.campo]) === x); return l ? f.rot(l[f.campo], l) : (f.rot(x, {}) || x); }).join(", ")}`); }
  if (res.cg) out.push(`Agrupado por ${res.cg.t.toLowerCase()}`);
  return out;
}
const tituloDe = (res) => (res.c.titulo || "").trim() || modeloAtual()?.nome || res.B.label;

/* ---------- saídas ---------- */
function baixarExcel() {
  const res = resultado(); if (!res.linhas.length) { toast("Nenhuma linha com estes filtros para exportar"); return; }
  if (!res.cols.length) { toast("Marque ao menos uma coluna"); return; }
  if (!window.PP_XLSX) { toast("Atualize a página (Ctrl+F5) e tente de novo"); return; }
  const cs = res.cg && !res.cols.includes(res.cg) ? [res.cg, ...res.cols] : res.cols; // agrupado: a coluna do grupo vai junto, à frente
  const cols = cs.map((c) => ({ t: c.t, k: c.k, tipo: c.tipo === "data" || c.tipo === "dh" ? "data" : c.tipo === "num" ? "num" : c.tipo === "moeda" ? "moeda" : "texto", larg: c.larg }));
  const linhas = res.linhas.map((l) => Object.fromEntries(cs.map((c) => [c.k, valor(c, l).xl])));
  try { PP_XLSX.baixar([PP_XLSX.slug(tituloDe(res)) || "relatorio", hojeISO()].join("-"), [{ aba: res.B.aba, cols, linhas }]); toast(`${linhas.length} linha(s) no Excel`); }
  catch (e) { console.warn("relatorios", e); toast("Não foi possível montar a planilha"); }
}
function htmlPDF(res) {
  const th = res.cols.map((c) => `<th${c.tipo === "num" || c.tipo === "moeda" ? " class=num" : ""}>${esc(c.t)}</th>`).join("");
  const tr = (l) => `<tr>${res.cols.map((c) => `<td${c.tipo === "num" || c.tipo === "moeda" ? " class=num" : c.tipo === "data" || c.tipo === "dh" ? " class=d" : ""}>${esc(valor(c, l).txt)}</td>`).join("")}</tr>`;
  const corpo = res.cg ? res.grupos.map((g) => `<tbody><tr class=g><th colspan=${res.cols.length}>${esc(res.cg.t)}: ${esc(g.nome || "—")} <span>· ${g.linhas.length}</span></th></tr>${g.linhas.map(tr).join("")}</tbody>`).join("") : `<tbody>${res.linhas.map(tr).join("")}</tbody>`;
  const filtros = resumoFiltros(res); const logo = new URL("passivos/img/logo-escura.png", location.href).href; const quem = PP.perfil?.nome || "";
  return `<!doctype html><html lang=pt-BR><head><meta charset=utf-8><title>${esc(tituloDe(res))}</title><style>
@page{size:A4 portrait;margin:14mm 12mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#0C1F38;margin:28px 36px;font-size:11px}
.cab{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:2px solid #B8964A;padding-bottom:10px;margin-bottom:14px}
.cab img{height:44px;width:auto}.marca{font-family:Georgia,serif;font-weight:700;letter-spacing:.04em;font-size:13px}.marca small{display:block;font-family:Arial,sans-serif;font-weight:400;font-size:10.5px;color:#555;letter-spacing:0}
.emi{text-align:right;font-size:10.5px;color:#444}h1{font-family:Georgia,serif;font-size:18px;margin:0 0 4px}.fil{color:#555;font-size:10.5px;margin:0 0 12px}
table{width:100%;border-collapse:collapse}thead{display:table-header-group}th{text-align:left;background:#0C1F38;color:#fff;padding:5px 7px;font-size:10.5px}
td{padding:5px 7px;border-bottom:1px solid #e4e4e4;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}.num{text-align:right;white-space:nowrap}.d{white-space:nowrap}
tr.g th{background:#f1ece0;color:#0C1F38;border-top:1px solid #B8964A;font-size:11px}tr.g span{font-weight:400;color:#555}
@media print{body{margin:0}}</style></head><body>
<div class=cab><div style="display:flex;align-items:center;gap:12px"><img src="${esc(logo)}" alt=""><div class=marca>NEVES PÁDUA ADVOCACIA<small>OAB/SP 488.803</small></div></div>
<div class=emi>Emitido em ${new Date().toLocaleDateString("pt-BR")}${quem ? " por " + esc(quem) : ""}<br>${res.linhas.length} registro${res.linhas.length === 1 ? "" : "s"}</div></div>
<h1>${esc(tituloDe(res))}</h1>${filtros.length ? `<p class=fil>${esc(filtros.join(" · "))}</p>` : ""}
<table><thead><tr>${th}</tr></thead>${corpo}</table>
<script>(function(){var i=document.images[0],p=function(){setTimeout(function(){window.print()},250)};if(!i||i.complete)p();else{i.onload=p;i.onerror=p}})()</script></body></html>`;
}
function gerarPDF() {
  const res = resultado(); if (!res.linhas.length) { toast("Nenhuma linha com estes filtros para o PDF"); return; }
  if (!res.cols.length) { toast("Marque ao menos uma coluna"); return; }
  const w = window.open("", "_blank"); if (!w) { toast("Permita pop-ups para gerar o PDF"); return; }
  w.document.write(htmlPDF(res)); w.document.close();
}

/* ---------- modelos: salvar, trocar, excluir ---------- */
function aplicarModelo(id) {
  const m = (R.modelos || []).find((x) => x.id === id) || null;
  R.modeloId[R.base] = m ? m.id : null; if (m) R.cfg[R.base] = cfgLimpa(R.base, m.config || {});
  guardar(); R.montado = null; pintar();
}
function janelaSalvar() {
  const at = modeloAtual(), podeSubst = podeMexer(at) || (at && at.local);
  const nome = inp("text", at ? at.nome : (cfgAtual().titulo || ""), { maxlength: "80", placeholder: "Ex.: Prazos fatais da semana", autocomplete: "off" });
  const comp = el("input", { type: "checkbox", id: "rel-m-comp", checked: at && at.compartilhado ? "" : null });
  const subst = el("input", { type: "checkbox", id: "rel-m-subst", checked: podeSubst ? "" : null });
  const body = el("div", { class: "form" }, field("rel-m-nome", "Nome do modelo", nome),
    R.semTabela ? el("div", { class: "f full" }, el("div", { class: "note", id: "rel-m-local" }, "Por enquanto o modelo fica guardado só neste navegador. Compartilhar com a equipe ainda não está disponível."))
      : el("div", { class: "f full" }, el("label", { style: "display:inline-flex;gap:6px;align-items:center;font-size:13px" }, comp, " Disponível para toda a equipe"), el("div", { class: "note" }, "O modelo guarda só o formato (colunas, filtros, ordem). Cada pessoa gera o relatório com os dados que ela enxerga.")),
    podeSubst ? el("div", { class: "f full" }, el("label", { style: "display:inline-flex;gap:6px;align-items:center;font-size:13px" }, subst, ` Substituir o modelo “${at.nome}”`)) : null);
  modal(at && podeSubst ? "Salvar modelo" : "Salvar como modelo", body, async () => {
    const n = nome.value.trim(); if (!n) throw new Error("Dê um nome ao modelo.");
    const linha = { nome: n, base: R.base, config: cfgAtual(), compartilhado: !R.semTabela && comp.checked };
    const trocar = podeSubst && subst.checked;
    if (R.semTabela) {
      const lista = lerLS("modelos", []); const id = trocar ? at.id : "local:" + Date.now();
      const novo = { id, ...linha, compartilhado: false }; gravarLS("modelos", trocar ? lista.map((m) => (m.id === id ? novo : m)) : [...lista, novo]); R.modeloId[R.base] = id;
    } else if (trocar) {
      const { error } = await SB.from("relatorio_modelos").update(linha).eq("id", at.id); if (error) throw new Error("Não foi possível salvar o modelo."); R.modeloId[R.base] = at.id;
    } else {
      const { data, error } = await SB.from("relatorio_modelos").insert(linha).select("id").single(); if (error) throw new Error("Não foi possível salvar o modelo."); R.modeloId[R.base] = data.id;
    }
    await carregarModelos(); guardar(); R.montado = null; pintar(); toast("Modelo salvo");
  });
}
function janelaExcluir() {
  const at = modeloAtual(); if (!at || !(podeMexer(at) || at.local)) return;
  const body = el("div", { class: "form" }, el("div", { class: "f full" }, el("div", { class: "note" }, `O modelo “${at.nome}” deixa de existir${at.compartilhado ? " para toda a equipe" : ""}. Os relatórios já baixados não mudam.`)));
  modal("Excluir o modelo?", body, async () => {
    if (at.local || R.semTabela) gravarLS("modelos", lerLS("modelos", []).filter((m) => m.id !== at.id));
    else { const { error } = await SB.from("relatorio_modelos").delete().eq("id", at.id); if (error) throw new Error("Não foi possível excluir o modelo."); }
    R.modeloId[R.base] = null; await carregarModelos(); guardar(); R.montado = null; pintar(); toast("Modelo excluído");
  }, null, { confirmar: "Excluir", perigo: true });
}

/* ---------- tela ---------- */
const CSS = `
.np-rel{display:flex;flex-direction:column;gap:16px}
.np-rel-topo{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center}
.np-rel-topo .sp{flex:1 1 auto}
.np-rel-mod{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.np-rel-mod label,.np-rel-f label{font-size:12.5px;color:var(--np-text-2,var(--muted))}
.np-rel select,.np-rel input[type=date],.np-rel input[type=text]{font:inherit;font-size:13px;min-height:36px;padding:6px 10px;border:1px solid var(--np-line-2,var(--border));border-radius:8px;background:var(--np-surface,var(--surface));color:var(--np-text,var(--fg));max-width:100%}
.np-rel-g2{display:grid;grid-template-columns:minmax(240px,1fr) minmax(0,2fr);gap:16px;align-items:start}
.np-rel-cx{border:1px solid var(--np-line,var(--border));border-radius:12px;padding:14px 16px;background:var(--np-surface,var(--surface));min-width:0}
.np-rel-cx h3{margin:0 0 10px;font-size:14px}
.np-rel-cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:2px 12px}
.np-rel-cols label{display:flex;align-items:center;gap:8px;font-size:13px;min-height:32px;cursor:pointer}
.np-rel-cols input,.np-rel-sit input{width:16px;height:16px;margin:0;accent-color:var(--gold,#B8964A);flex:none}
.np-rel-lnk{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px}
.np-rel-fs{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px 14px}
.np-rel-f{display:flex;flex-direction:column;gap:4px;min-width:0}
.np-rel-f.larga{grid-column:1/-1}
.np-rel-per{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.np-rel-sit{display:flex;gap:6px 14px;flex-wrap:wrap}
.np-rel-sit label{display:inline-flex;align-items:center;gap:6px;font-size:13px;min-height:32px;color:var(--np-text,var(--fg));cursor:pointer}
.np-rel-prev{overflow-x:auto}
.np-rel-prev table{width:100%;border-collapse:collapse;font-size:12.5px}
#np-relatorios .np-rel-prev th{text-align:left;font-weight:600;font-size:12.5px;text-transform:none;letter-spacing:0;padding:7px 9px;border-bottom:1px solid var(--np-line-2,var(--border));white-space:nowrap}
.np-rel-prev td{padding:7px 9px;border-bottom:1px solid var(--np-line,var(--border));vertical-align:top}
.np-rel-prev .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.np-rel-prev tr.g th{background:var(--np-bg,var(--surface-2));font-size:12.5px}
.np-rel-prev tr.g span{font-weight:400;color:var(--np-text-2,var(--muted))}
.np-rel-nota{font-size:12.5px;color:var(--np-text-2,var(--muted));margin:0}
@media(max-width:900px){.np-rel-g2{grid-template-columns:1fr}}`;
function estilo() { if (!document.getElementById("np-rel-css")) document.head.append(el("style", { id: "np-rel-css" }, CSS)); }
const lnk = (t, f) => el("button", { type: "button", class: "lnk", onclick: f }, t);
const botao = (t, o) => (window.NPUI ? NPUI.btn(t, o) : el("button", { type: "button", class: "btn" + (o.variante === "pri" ? " primary" : ""), onclick: o.onclick, title: o.title || null }, t));

/* monta os controles uma vez por base/modelo; depois só a prévia é refeita (para não tirar o foco de quem está digitando) */
function montar(raiz) {
  const B = BASES[R.base], c = cfgAtual(), dados = R.dados[R.base], bases = basesDaPessoa();
  const mudou = () => { guardar(); prever(); };
  /* topo: base, modelo, saídas */
  const segB = bases.length > 1 ? (window.NPUI ? NPUI.seg(bases.map((b) => [b, BASES[b].label]), R.base, (b) => trocarBase(b), "Base do relatório") : sel(Object.fromEntries(bases.map((b) => [b, BASES[b].label])), R.base)) : el("b", {}, B.label);
  if (segB.tagName === "SELECT") segB.onchange = () => trocarBase(segB.value);
  const ms = modelosDaBase(), at = modeloAtual();
  const selM = el("select", { id: "rel-modelo" }, el("option", { value: "" }, "— sem modelo —"));
  const meus = ms.filter(meu), equipe = ms.filter((m) => !meu(m));
  if (meus.length) selM.append(el("optgroup", { label: "Meus modelos" }, meus.map((m) => el("option", { value: m.id, selected: at?.id === m.id ? "" : null }, m.nome + (m.compartilhado ? " (equipe)" : "")))));
  if (equipe.length) selM.append(el("optgroup", { label: "Da equipe" }, equipe.map((m) => el("option", { value: m.id, selected: at?.id === m.id ? "" : null }, m.nome))));
  selM.onchange = () => aplicarModelo(selM.value || null);
  const topo = el("div", { class: "np-rel-topo" }, segB,
    el("div", { class: "np-rel-mod" }, el("label", { for: "rel-modelo" }, "Modelo"), selM, botao("Salvar modelo…", { variante: "ghost", cls: "np-rel-salvar", onclick: janelaSalvar }),
      at && (podeMexer(at) || at.local) ? botao("Excluir", { variante: "ghost", cls: "np-rel-excluir", onclick: janelaExcluir }) : null),
    el("span", { class: "sp" }),
    botao("Atualizar dados", { variante: "ghost", cls: "np-rel-atualizar", title: dados ? "Lidos às " + dados.em.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null, onclick: () => carregar(R.base, true) }),
    botao("Gerar PDF", { variante: "ghost", cls: "np-rel-pdf", onclick: gerarPDF }), botao("Baixar Excel", { variante: "pri", cls: "np-rel-xlsx", onclick: baixarExcel }));

  /* colunas */
  const caixas = B.cols.map((col) => { const i = el("input", { type: "checkbox", "data-k": col.k, checked: c.cols.includes(col.k) ? "" : null });
    i.onchange = () => { c.cols = B.cols.map((x) => x.k).filter((k) => raiz.querySelector(`.np-rel-cols input[data-k="${k}"]`)?.checked); mudou(); }; return el("label", {}, i, col.t); });
  const marcar = (ks) => { raiz.querySelectorAll(".np-rel-cols input").forEach((i) => { i.checked = ks.includes(i.dataset.k); }); c.cols = B.cols.map((x) => x.k).filter((k) => ks.includes(k)); mudou(); };
  const cxCols = el("section", { class: "np-rel-cx" }, el("h3", {}, "Colunas"),
    el("div", { class: "np-rel-lnk" }, lnk("Padrão", () => marcar(B.padrao)), lnk("Marcar todas", () => marcar(B.cols.map((x) => x.k))), lnk("Limpar", () => marcar([]))),
    el("div", { class: "np-rel-cols", role: "group", "aria-label": "Colunas do relatório" }, caixas));

  /* filtros, ordem, agrupamento, título */
  const campoF = (id, rotulo, ctrl, larga) => el("div", { class: "np-rel-f" + (larga ? " larga" : "") }, el("label", { for: id }, rotulo), Object.assign(ctrl, { id }));
  const selPer = sel(Object.fromEntries(B.datas), c.periodo.campo), de = inp("date", c.periodo.de, { "aria-label": "De" }), ate = inp("date", c.periodo.ate, { "aria-label": "Até" });
  selPer.onchange = () => { c.periodo.campo = selPer.value; mudou(); }; de.onchange = () => { c.periodo.de = de.value; mudou(); }; ate.onchange = () => { c.periodo.ate = ate.value; mudou(); };
  const fPer = el("div", { class: "np-rel-f larga" }, el("label", { for: "rel-per" }, "Período"), el("div", { class: "np-rel-per" }, Object.assign(selPer, { id: "rel-per" }), el("span", { class: "np-rel-nota" }, "de"), de, el("span", { class: "np-rel-nota" }, "até"), ate));
  const linhas = dados?.linhas || [];
  const opcoes = (f) => { const m = new Map(); let temNulo = false; for (const l of linhas) { const v = l[f.campo]; if (v == null || v === "") { temNulo = true; continue; } if (!m.has(String(v))) m.set(String(v), String(f.rot(v, l) ?? v)); }
    const out = [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")); if (temNulo && f.nulo) out.push([NULO, f.nulo]); return out; };
  const fs = B.filtros.map((f) => { const ops = opcoes(f);
    if (f.multi) { const g = el("div", { class: "np-rel-sit", role: "group", "aria-label": f.label }, ops.map(([v, t]) => { const i = el("input", { type: "checkbox", value: v, checked: c[f.k].includes(v) ? "" : null });
        i.onchange = () => { c[f.k] = [...g.querySelectorAll("input:checked")].map((x) => x.value); mudou(); }; return el("label", {}, i, t); }));
      return el("div", { class: "np-rel-f larga", "data-f": f.k }, el("span", { class: "np-rel-nota" }, f.label + (ops.length ? "" : ": sem opções nos dados lidos")), g); }
    const s = sel(Object.fromEntries([["", "Todos"], ...ops]), ops.some(([v]) => v === c[f.k]) ? c[f.k] : ""); s.onchange = () => { c[f.k] = s.value; mudou(); };
    return campoF("rel-f-" + f.k, f.label, s); });
  const selOrd = sel(Object.fromEntries(B.cols.map((x) => [x.k, x.t])), c.ordem.k), selDir = sel({ asc: "Crescente", desc: "Decrescente" }, c.ordem.dir);
  selOrd.onchange = () => { c.ordem.k = selOrd.value; mudou(); }; selDir.onchange = () => { c.ordem.dir = selDir.value; mudou(); };
  const selGr = sel(Object.fromEntries([["", "Sem agrupar"], ...B.grupos.map((k) => [k, colDe(B, k).t])]), c.grupo); selGr.onchange = () => { c.grupo = selGr.value; mudou(); };
  const tit = inp("text", c.titulo, { maxlength: "120", placeholder: at?.nome || B.label, autocomplete: "off" }); tit.oninput = () => { c.titulo = tit.value; guardar(); };
  const cxFil = el("section", { class: "np-rel-cx" }, el("h3", {}, "Filtros e ordem"),
    el("div", { class: "np-rel-fs" }, fPer, fs, campoF("rel-ord", "Ordenar por", selOrd), campoF("rel-dir", "Sentido", selDir), campoF("rel-grupo", "Agrupar por", selGr), campoF("rel-titulo", "Título do relatório", tit, true)));

  const prev = el("section", { class: "np-rel-cx" }, el("h3", {}, "Prévia"), el("div", { id: "rel-previa" }));
  raiz.replaceChildren(topo, el("div", { class: "np-rel-g2" }, cxCols, cxFil), prev);
}
function prever() {
  const host = R.raiz?.querySelector("#rel-previa"); if (!host) return;
  const res = resultado(); const filhos = [];
  const n = res.linhas.length, nc = res.cols.length;
  filhos.push(el("p", { class: "np-rel-nota", id: "rel-conta", role: "status" }, `${n} linha${n === 1 ? "" : "s"} de ${res.total} · ${nc} coluna${nc === 1 ? "" : "s"}${n > PREVIA ? ` · mostrando as ${PREVIA} primeiras` : ""}`));
  if (nc > COLS_PDF) filhos.push(el("p", { class: "np-rel-nota", id: "rel-aviso-pdf" }, `Com mais de ${COLS_PDF} colunas o PDF fica apertado na folha em pé. Para muitas colunas, prefira o Excel.`));
  if (!nc) filhos.push(window.NPUI ? NPUI.vazio({ titulo: "Nenhuma coluna marcada", texto: "Marque ao menos uma coluna para montar o relatório." }) : el("div", { class: "note" }, "Marque ao menos uma coluna."));
  else if (!n) filhos.push(window.NPUI ? NPUI.vazio({ titulo: "Nada com estes filtros", texto: res.total ? "Nenhuma linha atende aos filtros escolhidos. Ajuste o período ou a situação." : "Não há dados nesta base para o seu acesso." }) : el("div", { class: "note" }, "Nada com estes filtros."));
  else {
    const cl = (c) => (c.tipo === "num" || c.tipo === "moeda" ? "num" : "");
    const tr = (l) => el("tr", {}, res.cols.map((c) => el("td", { class: cl(c) }, valor(c, l).txt)));
    const corpo = []; let resto = PREVIA;
    if (res.cg) for (const g of res.grupos) { if (resto <= 0) break; corpo.push(el("tr", { class: "g" }, el("th", { colspan: String(nc), scope: "colgroup" }, `${res.cg.t}: ${g.nome || "—"} `, el("span", {}, `· ${g.linhas.length}`)))); for (const l of g.linhas.slice(0, resto)) corpo.push(tr(l)); resto -= g.linhas.length; }
    else for (const l of res.linhas.slice(0, PREVIA)) corpo.push(tr(l));
    filhos.push(el("div", { class: "np-rel-prev" }, el("table", { "aria-label": "Prévia do relatório" }, el("thead", {}, el("tr", {}, res.cols.map((c) => el("th", { class: cl(c), scope: "col" }, c.t)))), el("tbody", {}, corpo))));
  }
  host.replaceChildren(...filhos);
}
function trocarBase(b) { if (!BASES[b] || b === R.base) return; R.base = b; if (!R.cfg[b]) R.cfg[b] = cfgLimpa(b, {}); guardar(); R.montado = null; pintar(); }

function pintar() {
  const v = $("#view-relatorios"); if (!v) return;
  estilo(); v.classList.toggle("np-v3", !!window.NPUI && document.documentElement.classList.contains("np-casca-v3"));
  const bases = basesDaPessoa();
  if (!R.base) { const u = lerLS("ultimo", null) || {}; R.base = bases.includes(u.base) ? u.base : bases[0]; for (const b of bases) R.cfg[b] = cfgLimpa(b, (u.cfg || {})[b] || {}); R.modeloId = { ...(u.modeloId || {}) }; }
  if (!bases.includes(R.base)) R.base = bases[0];
  if (!R.cfg[R.base]) R.cfg[R.base] = cfgLimpa(R.base, {});
  if (R.modelos === null) { R.modelos = []; carregarModelos(); }
  if (!R.dados[R.base] && !R.erro[R.base] && R.carregando !== R.base) carregar(R.base);
  if (!R.raiz || !v.contains(R.raiz)) { R.raiz = el("div", { class: "np-rel", id: "np-relatorios" }); v.replaceChildren(R.raiz); R.montado = null; }
  if (R.erro[R.base]) { R.montado = null; R.raiz.replaceChildren(window.NPUI ? NPUI.faixaErro({ texto: "Não foi possível ler os dados do relatório.", onAcao: () => carregar(R.base, true) }) : el("div", { class: "note" }, "Não foi possível ler os dados.")); return; }
  if (!R.dados[R.base]) { R.montado = null; R.raiz.replaceChildren(window.NPUI ? NPUI.carregando(6) : el("div", { class: "note" }, "Carregando…")); return; }
  const assinatura = [R.base, R.modeloId[R.base] || "", (R.modelos || []).map((m) => m.id + m.nome + m.compartilhado).join("|"), +R.dados[R.base].em].join("#");
  if (R.montado !== assinatura) { montar(R.raiz); R.montado = assinatura; }
  prever();
}
{ const _r = render; render = function () { _r(); const v = $("#view-relatorios"); if (!v) return; v.hidden = S.tab !== "relatorios"; if (S.tab === "relatorios") pintar(); }; }
window.PP_RELATORIOS = { bases: basesDaPessoa, estado: () => ({ base: R.base, cfg: R.base ? JSON.parse(JSON.stringify(cfgAtual() || {})) : null, modelos: (R.modelos || []).length, semTabela: R.semTabela, linhas: R.base && R.dados[R.base] ? R.dados[R.base].linhas.length : null }),
  resultado: () => { const r = resultado(); return { linhas: r.linhas.length, cols: r.cols.map((c) => c.k), grupos: r.grupos.map((g) => [g.nome, g.linhas.length]) }; }, htmlPDF: () => htmlPDF(resultado()), recarregar: () => carregar(R.base, true) };
})();
