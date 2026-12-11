/* Gestão → Configurações: o que a gestão/controladoria cadastra e a equipe usa.
   - Motivos de reagendamento de tarefa (lista fechada; "exige complemento" pede texto)
   - SLAs internos dos tickets por área (dias para responder / dias para ficar crítico)
   Supabase: motivos_reagendamento, sla_tickets (0091). Acesso: admin ou "equipe" (administrativo). */
(()=>{
"use strict";
const G={motivos:null,slas:null,wf:null,carregando:false};
const AREAS={juridico:"Jurídico",comercial:"Comercial",marketing:"Marketing",financeiro:"Financeiro",atendimento:"Atendimento",administrativo:"Administrativo",socios:"Sócias"};
//
const check=(label,checked,help)=>{const i=el("input",{type:"checkbox",style:"width:16px;height:16px;flex:none;margin:0;accent-color:var(--gold)"});i.checked=!!checked;const w=el("div",{class:"f",style:"justify-content:center"},el("label",{style:"display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);cursor:pointer;min-height:38px"},i,label),help?el("div",{class:"help"},help):null);return {wrap:w,input:i}};
const pode=()=>PP.perfil?.papel==="admin"||(PP.perfil?.acessos||[]).includes("equipe")||(PP.perfil?.acessos||[]).includes("config_gestao");
const souAdm=()=>PP.perfil?.papel==="admin";
async function carregar(){
  if(G.carregando)return;G.carregando=true;
  try{const [m,s,md,wf]=await Promise.all([SB.from("motivos_reagendamento").select("*").order("ordem").order("motivo"),SB.from("sla_tickets").select("*"),SB.from("medidas_operacionais").select("*").order("ordem"),SB.from("workflows_prazo").select("*").order("ordem")]);{const tt=await SB.from("tipos_tarefa").select("*").order("ordem").order("nome");G.tipos=tt.error?[]:(tt.data||[]);G.tiposErro=tt.error?"A lista de tipos de tarefa ainda não foi criada no banco (migração 0121).":null}G.motivos=m.data||[];G.slas=s.data||[];G.medidas=md.data||[];G.wf=wf.error?[]:(wf.data||[]);G.wfErro=wf.error?.message||null;if(m.error||s.error)toast((m.error||s.error).message)}
  finally{G.carregando=false}render();
}
const invalidar=()=>{window.PP_TIPOS_TAREFA?.invalidar?.();G.motivos=null;G.slas=null;G.medidas=null;G.wf=null;render()};
function formMotivo(m){
  const txt=inp("text",m?.motivo||"",{placeholder:"Ex.: Aguardando documentos do cliente"}),comp=check("Exige complemento escrito (ex.: “Outro”)",!!m?.exige_complemento),ativo=check("Ativo (aparece na lista)",m?m.ativo!==false:true),ordem=inp("number",m?.ordem??((G.motivos||[]).length+1)*10,{min:0});
  const body=el("div",{class:"form"},field("mt-txt","Motivo",txt),field("mt-ord","Ordem",ordem),el("div",{class:"f full"},comp.wrap),el("div",{class:"f full"},ativo.wrap));
  const extra=m?el("button",{class:"btn danger",onclick:()=>{npConfirmar({titulo:"Excluir motivo de reagendamento?",mensagem:`Excluir o motivo “${m.motivo}”? Os reagendamentos antigos continuam com o texto salvo.`,confirmar:"Excluir motivo",perigo:true,onSim:async()=>{const {error}=await SB.from("motivos_reagendamento").delete().eq("id",m.id);if(error){toast(error.message);throw error}$("#modalHost").replaceChildren();toast("Excluído");invalidar()}})}},"Excluir"):null;
  modal(m?"Editar motivo":"Novo motivo de reagendamento",body,async()=>{if(!txt.value.trim())throw new Error("Informe o motivo");const row={motivo:txt.value.trim(),exige_complemento:comp.input.checked,ativo:ativo.input.checked,ordem:+ordem.value||0};
    const q=m?SB.from("motivos_reagendamento").update(row).eq("id",m.id):SB.from("motivos_reagendamento").insert(row);const {error}=await q;if(error)throw new Error(error.message);toast("Salvo");invalidar()},extra);
}
/* 25/11 (sócia): tipos de tarefa — títulos-padrão sugeridos em “Nova tarefa” */
/* natureza padrão do tipo, trocada direto na lista (revisão do coordenador): grava ao escolher; o banco leva a troca às tarefas abertas daquele tipo */
function natRapida(t){
  if(typeof readOnly==="function"&&readOnly())return NPUI.natureza?.(t.natureza)||"—";
  const s=sel(NPUI.natureza.opcoes("—"),t.natureza||"");s.classList.add("np-cfg-natsel");s.setAttribute("aria-label","Natureza padrão de "+t.nome);
  [...s.options].forEach(o=>{if(o.value)o.textContent=o.textContent.split(" · ")[0]});
  s.onchange=async()=>{const v=s.value||null;s.disabled=true;const {error}=await SB.from("tipos_tarefa").update({natureza:v}).eq("id",t.id);s.disabled=false;
    if(error){toast(error.message);s.value=t.natureza||"";return}t.natureza=v;window.PP_TIPOS_TAREFA?.invalidar?.();toast("Natureza de “"+t.nome+"”: "+(v?NPUI.natureza.nome(v):"sem natureza"))};
  return s}
const NUC_TT={"":"Todos os núcleos",juridico:"Jurídico",acordos:"Acordos",acompanhamento:"Acompanhamento PJ",administrativo:"Administrativo",financeiro:"Financeiro",comercial:"Comercial",marketing:"Marketing"};
const FASES_CFG=["Judicial","Recursal","Execução e cobrança","Negociação","Consultoria","Administrativo","Financeiro e RH","Marketing","Gestão e estratégia","Arquivamento","Geral"];
function formTipoTarefa(t){
  const nome=inp("text",t?.nome||"",{placeholder:"Ex.: Elaborar contestação"}),fase=sel(Object.fromEntries([["","— sem grupo —"],...FASES_CFG.map(f=>[f,f]),...(t?.fase&&!FASES_CFG.includes(t.fase)?[[t.fase,t.fase]]:[])]),t?.fase||""),nuc=sel(NUC_TT,t?.nucleo||""),natz=sel(window.NPUI?.natureza?NPUI.natureza.opcoes():{"":"— sem natureza —"},t?.natureza||""),ordem=inp("number",t?.ordem??((G.tipos||[]).length+1)*10,{min:0}),ativo=check("Ativo (aparece como sugestão)",t?t.ativo!==false:true);
  const body=el("div",{class:"form"},field("tt-nome","Tipo de tarefa",nome),field("tt-fase","Grupo na lista",fase,"Onde aparece na lista de escolha da nova tarefa."),field("tt-nat","Natureza padrão",natz,"A tarefa criada com este título já nasce com esta tarja. Trocar aqui acompanha as tarefas abertas deste tipo que estavam com a natureza antiga."),field("tt-nuc","Núcleo",nuc,"Só para organizar."),field("tt-ord","Ordem",ordem),el("div",{class:"f full"},ativo.wrap));
  const extra=t?el("button",{class:"btn danger",onclick:()=>{npConfirmar({titulo:"Excluir tipo de tarefa?",mensagem:`Excluir “${t.nome}”? As tarefas já criadas com esse título não mudam.`,confirmar:"Excluir tipo",perigo:true,onSim:async()=>{const {error}=await SB.from("tipos_tarefa").delete().eq("id",t.id);if(error){toast(error.message);throw error}$("#modalHost").replaceChildren();toast("Excluído");invalidar()}})}},"Excluir"):null;
  modal(t?"Editar tipo de tarefa":"Novo tipo de tarefa",body,async()=>{if(!nome.value.trim())throw new Error("Informe o nome");const row={nome:nome.value.trim(),fase:fase.value||null,nucleo:nuc.value||null,ordem:+ordem.value||0,ativo:ativo.input.checked,natureza:natz.value||null};
    const q=t?SB.from("tipos_tarefa").update(row).eq("id",t.id):SB.from("tipos_tarefa").insert(row);const {error}=await q;if(error)throw new Error(/duplicate|unique/i.test(error.message)?"Já existe um tipo com esse nome.":error.message);toast("Salvo");invalidar()},extra);
}
const cfgV3=()=>document.documentElement.classList.contains("np-casca-v3")&&!!window.NPUI;
const C3={aba:"motivos"};
function formMedida(m){
  const nome=inp("text",m?.nome||"",{placeholder:"Ex.: Conta escrow"}),cod=inp("text",m?.codigo||"",{placeholder:"código curto, sem espaços (ex.: escrow)"}),desc=el("textarea",{rows:2},m?.descricao||""),ordem=inp("number",m?.ordem??((G.medidas||[]).length+1)*10),ativo=check("Ativa (aparece no cadastro dos clientes)",m?m.ativo!==false:true);if(m)cod.disabled=true;
  const body=el("div",{class:"form"},field("md-nome","Medida",nome),field("md-cod","Código",cod),field("md-ord","Ordem",ordem),el("div",{class:"f full"},el("label",{},"Descrição (ajuda para a equipe)"),desc),el("div",{class:"f full"},ativo.wrap));
  modal(m?"Editar medida":"Nova medida operacional",body,async()=>{if(!nome.value.trim())throw new Error("Informe o nome");const row={nome:nome.value.trim(),descricao:desc.value.trim()||null,ordem:+ordem.value||0,ativo:ativo.input.checked};if(!m){row.codigo=(cod.value.trim()||nome.value.trim()).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"_")}
    const q=m?SB.from("medidas_operacionais").update(row).eq("id",m.id):SB.from("medidas_operacionais").insert(row);const {error}=await q;if(error)throw new Error(error.message);toast("Salvo");invalidar();window.PP_PROTECAO?.invalidar?.()});
}
function formWf(w){
  const nome=inp("text",w?.nome||"",{placeholder:"Ex.: Apelação"}),cod=inp("text",w?.codigo||"",{placeholder:"código curto (ex.: apelacao)"}),legais=inp("number",w?.dias_legais??15,{min:1}),cont=sel({uteis:"Dias úteis",corridos:"Dias corridos"},w?.tipo_contagem||"uteis"),internos=inp("number",w?.dias_internos??10,{min:1}),conf=inp("number",w?.confeccionar_offset??-5,{max:-1}),prot=inp("number",w?.protocolar_offset??-2,{max:0}),confe=inp("number",w?.conferir_offset??-1,{max:0}),custas=check("Tem preparo ou custas (com revisão: cadeia do preparo em paralelo; sem revisão: etapa “Recolher custas” em D-3)",!!w?.custas),revisao=check("Com revisão da peça (revisar, ajustar e confirmar os ajustes antes do protocolo)",!!w?.revisao),dec=inp("text",w?.decisao_inicial||"",{placeholder:"Ex.: Analisar cabimento de apelação (vazio = sem etapa de análise)"}),ordem=inp("number",w?.ordem??((G.wf||[]).length+1)*10),ativo=check("Ativo (aparece ao tratar publicação)",w?w.ativo!==false:true);
  if(w)cod.disabled=true;
  const body=el("div",{class:"form"},field("wf-nome","Nome",nome),field("wf-cod","Código",cod),field("wf-leg","Prazo legal (dias)",legais),field("wf-cont","Contagem",cont),field("wf-int","Prazo interno (dias)",internos,"Referência para a equipe: 10 quando o legal é 15; 3 quando é 5."),field("wf-ord","Ordem",ordem),
    field("wf-conf","Confeccionar (D)",conf,"Dias úteis antes do prazo legal. Padrão -5 (−3 nos prazos de 5 dias)."),field("wf-prot","Protocolar (D)",prot,"Meta interna de protocolo. Padrão -2."),field("wf-confe","Conferir protocolo (D)",confe,"Vai para a controladoria. Padrão -1."),
    el("div",{class:"f full"},revisao.wrap,el("div",{class:"help"},"Para recursos. Com revisão, use Confeccionar −8, Protocolar −3 e Conferir −2 nos prazos de 15 dias. A análise de cabimento não é configurada aqui: ela é aberta por ato (sentença, decisão, acórdão) ao tratar a publicação.")),el("div",{class:"f full"},custas.wrap),el("div",{class:"f full"},ativo.wrap));
  const extra=w?el("button",{class:"btn danger",onclick:()=>{npConfirmar({titulo:"Excluir tipo de prazo?",mensagem:`Excluir “${w.nome}”? As cadeias de tarefas já abertas continuam normalmente.`,confirmar:"Excluir tipo de prazo",perigo:true,onSim:async()=>{const {error}=await SB.from("workflows_prazo").delete().eq("codigo",w.codigo);if(error){toast(error.message);throw error}$("#modalHost").replaceChildren();toast("Excluído");invalidar()}})}},"Excluir"):null;
  modal(w?"Editar tipo de prazo":"Novo tipo de prazo",body,async()=>{if(!nome.value.trim())throw new Error("Informe o nome");const row={nome:nome.value.trim(),dias_legais:+legais.value||15,tipo_contagem:cont.value,dias_internos:+internos.value||10,confeccionar_offset:Math.min(-1,+conf.value||-5),protocolar_offset:Math.min(0,+prot.value||-2),conferir_offset:Math.min(0,+confe.value||-1),custas:custas.input.checked,revisao:revisao.input.checked,decisao_inicial:w?.decisao_inicial||null,ordem:+ordem.value||0,ativo:ativo.input.checked,updated_at:new Date().toISOString()};
    if(!w){row.codigo=(cod.value.trim()||nome.value.trim()).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");if(!row.codigo)throw new Error("Informe o código")}
    const q=w?SB.from("workflows_prazo").update(row).eq("codigo",w.codigo):SB.from("workflows_prazo").insert(row);const {error}=await q;if(error)throw new Error(error.message);toast("Salvo");invalidar()},extra);
}
/* 26/11 (22h21, sócia): Base de acordos, Regras de projeção e Calibração passam a ser seções de Configurações. As três continuam sendo as telas
   de sempre; a faixa de seções de Configurações aparece no topo delas, para ir e voltar sem passar pelo menu. */
const ABAS_CFG=[["motivos","Motivos de reagendamento"],["medidas","Medidas de proteção"],["wf","Tipos de prazo (cadeias)"],["tipos","Tipos de tarefa"]];
const SECOES_FORA=[["historico","Base de acordos"],["regras","Regras de projeção"],["calibracao","Calibração"]];
function faixaNasSecoes(){
  const k=S.tab;if(!SECOES_FORA.some(([x])=>x===k)||!cfgV3()||!window.NPUI||PP.perfil?.papel!=="admin")return;
  const v=$("#view-"+k);if(!v||v.hidden||v.querySelector(":scope > .np-cfg-faixa"))return;
  v.prepend(el("div",{class:"np-cfg-faixa"},el("div",{class:"t"},"Configurações"),NPUI.seg([...ABAS_CFG,...SECOES_FORA],k,x=>{if(x===k)return;if(SECOES_FORA.some(([y])=>y===x)){irPara(x);return}C3.aba=x;irPara("config-gestao")},"Seções de configurações")));
}
function renderTelaV3(v){
  v.classList.add("np-v3");
  if(!pode()){v.append(NPUI.toolbar({resumo:NPUI.resumo([{n:"—",label:"configurações"}])}),NPUI.vazio({titulo:"Acesso restrito",texto:"Configurações restritas à gestão e controladoria."}));return}
  if(!G.motivos||!G.slas||!G.medidas){if(!G.carregando)carregar();v.append(NPUI.toolbar({resumo:NPUI.resumo([{n:"—",label:"carregando"}])}),NPUI.carregando(5));return}
  const ctaCfg={motivos:["+ Motivo",()=>formMotivo()],medidas:["+ Medida",()=>formMedida()],wf:["+ Tipo de prazo",()=>formWf(null)],tipos:["+ Tipo de tarefa",()=>formTipoTarefa(null)]}[C3.aba];
  const btnCta=NPUI.btn(ctaCfg[0],{variante:"pri",onclick:ctaCfg[1]});
  const abas=souAdm()?[...ABAS_CFG,...SECOES_FORA]:ABAS_CFG;   /* Base de acordos, Regras de projeção e Calibração continuam só das sócias */
  const novoNaSecao=NPUI.btn(ctaCfg[0],{variante:"pri",onclick:ctaCfg[1]});   /* 26/11: o botão de cadastrar item novo fica também no cabeçalho de cada seção, à vista */
  v.append(NPUI.toolbar({
    resumo:NPUI.resumo([
      {n:String((G.motivos||[]).filter(m=>m.ativo).length),label:"motivos"},
      {n:String((G.medidas||[]).filter(m=>m.ativo).length),label:"medidas"},
      {n:String((G.wf||[]).filter(w=>w.ativo).length),label:"cadeias"}
    ]),
    filtros:[NPUI.seg(abas,C3.aba,k=>{if(SECOES_FORA.some(([x])=>x===k)){irPara(k);return}C3.aba=k;render()},"Seções de configurações")],
    direita:[btnCta]
  }));
  const D=n=>n>0?"D+"+n:"D"+n;
  if(C3.aba==="motivos"){
    v.append(el("section",{class:"np-cfg-sec"},
      el("div",{class:"np-cfg-sh"},el("div",{},el("h2",{},"Motivos de reagendamento"),el("div",{class:"desc"},"Ao alterar o prazo de uma tarefa, o colaborador escolhe um destes motivos. Gestão e controladoria recebem o aviso.")),novoNaSecao),
      el("div",{class:"np-ts-tbl-wrap"},el("table",{class:"np-ts-tbl"},
        el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Motivo"),el("th",{},"Complemento"),el("th",{},"Situação"),el("th",{class:"r"},""))),
        el("tbody",{},G.motivos.length?G.motivos.map(m=>el("tr",{},el("td",{class:"np-num"},String(m.ordem)),el("td",{},m.motivo),el("td",{class:"np-ts-sub"},m.exige_complemento?"obrigatório":"opcional"),el("td",{},NPUI.marca(m.ativo?"ativo":"inativo",m.ativo?"ok":"muted")),el("td",{class:"r"},NPUI.btn("Editar",{variante:"ghost",onclick:()=>formMotivo(m)})))):el("tr",{},el("td",{colspan:5,class:"np-ts-sub"},"Nenhum motivo cadastrado.")))))));
  }else if(C3.aba==="medidas"){
    v.append(el("section",{class:"np-cfg-sec"},
      el("div",{class:"np-cfg-sh"},el("div",{},el("h2",{},"Medidas de proteção operacional"),el("div",{class:"desc"},"Checklist exibido em Cadastro → Proteção patrimonial e operacional de cada cliente PJ. Desativar esconde sem apagar o histórico.")),novoNaSecao),
      el("div",{class:"np-ts-tbl-wrap"},el("table",{class:"np-ts-tbl"},
        el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Medida"),el("th",{},"Descrição"),el("th",{},"Situação"),el("th",{class:"r"},""))),
        el("tbody",{},(G.medidas||[]).length?G.medidas.map(m=>el("tr",{},el("td",{class:"np-num"},String(m.ordem)),el("td",{},el("b",{},m.nome),el("div",{class:"np-ts-sub"},m.codigo)),el("td",{class:"np-ts-sub"},m.descricao||"—"),el("td",{},NPUI.marca(m.ativo?"ativa":"inativa",m.ativo?"ok":"muted")),el("td",{class:"r"},NPUI.btn("Editar",{variante:"ghost",onclick:()=>formMedida(m)})))):el("tr",{},el("td",{colspan:5,class:"np-ts-sub"},"Nenhuma medida cadastrada.")))))));
  }else if(C3.aba==="wf"){   /* 29/11: antes era “else” e a aba Tipos de tarefa mostrava também a tabela de Tipos de prazo */
    v.append(el("section",{class:"np-cfg-sec"},
      el("div",{class:"np-cfg-sh"},el("div",{},el("h2",{},"Tipos de prazo (cadeias)"),el("div",{class:"desc"},"Ao tratar uma publicação com “Gerou prazo”, o tipo abre a cadeia completa em dias úteis a partir do prazo legal.")),novoNaSecao),
      G.wfErro?NPUI.vazio({titulo:"Workflows indisponíveis",texto:G.wfErro}):
      el("div",{class:"np-ts-tbl-wrap"},el("table",{class:"np-ts-tbl"},
        el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Tipo"),el("th",{class:"r"},"Legal"),el("th",{class:"r"},"Interno"),el("th",{class:"r"},"Confec."),el("th",{},"Custas"),el("th",{class:"r"},"Protoc."),el("th",{class:"r"},"Conferir"),el("th",{},"Análise antes"),el("th",{},"Situação"),el("th",{class:"r"},""))),
        el("tbody",{},(G.wf||[]).length?G.wf.map(w=>el("tr",{},el("td",{class:"np-num"},String(w.ordem)),el("td",{},el("b",{},w.nome),el("div",{class:"np-ts-sub"},w.codigo)),el("td",{class:"r"},w.dias_legais+" "+(w.tipo_contagem==="corridos"?"corr.":"úteis")),el("td",{class:"r"},String(w.dias_internos)),el("td",{class:"r"},D(w.confeccionar_offset)),el("td",{class:"np-num"},w.custas?"D-3":"—"),el("td",{class:"r"},D(w.protocolar_offset)),el("td",{class:"r"},D(w.conferir_offset)),el("td",{class:"np-ts-sub"},w.decisao_inicial||"—"),el("td",{},NPUI.marca(w.ativo?"ativo":"inativo",w.ativo?"ok":"muted")),el("td",{class:"r"},NPUI.btn("Editar",{variante:"ghost",onclick:()=>formWf(w)})))):el("tr",{},el("td",{colspan:11,class:"np-ts-sub"},"Nenhum tipo cadastrado.")))))));
  }
  if(C3.aba==="tipos"){
    v.append(el("section",{class:"np-cfg-sec"},
      el("div",{class:"np-cfg-sh"},el("div",{},el("h2",{},"Tipos de tarefa"),el("div",{class:"desc"},"A lista de escolha do título ao criar uma tarefa, agrupada como no ADVBox. Quem cria escolhe um item da lista ou escreve outro. A coluna Natureza define a tarja com que a tarefa nasce (PROC, ADM 1, ADM 2, INIC, REVI): troque direto na lista.")),novoNaSecao),
      (()=>{const nz=(G.tipos||[]).reduce((m,t)=>{const k=t.natureza||"";m[k]=(m[k]||0)+1;return m},{});const f=C3.natF||"";
        const b=(k,l)=>NPUI.chip({label:l,n:k===""?null:(nz[k==="sem"?"":k]||0),on:f===k,grupo:"natureza",onclick:()=>{C3.natF=k;render()}});
        return el("div",{class:"np-cfg-nat",role:"group","aria-label":"Ver por natureza"},b("","Todos"),...NPUI.natureza.lista.map(n=>b(n[0],n[1])),b("sem","Sem natureza"))})(),
      G.tiposErro?NPUI.vazio({titulo:"Tipos de tarefa indisponíveis",texto:G.tiposErro}):
      el("div",{class:"np-ts-tbl-wrap"},el("table",{class:"np-ts-tbl"},
        el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Tipo de tarefa"),el("th",{},"Natureza"),el("th",{},"Grupo"),el("th",{},"Núcleo"),el("th",{},"Situação"),el("th",{class:"r"},""))),
        el("tbody",{},(G.tipos||[]).length?G.tipos.filter(t=>!C3.natF||(C3.natF==="sem"?!t.natureza:t.natureza===C3.natF)).map(t=>el("tr",{},el("td",{class:"np-num"},String(t.ordem)),el("td",{},el("b",{},t.nome)),el("td",{},natRapida(t)),el("td",{},t.fase||"—"),el("td",{},NUC_TT[t.nucleo||""]||t.nucleo||"—"),el("td",{},NPUI.marca(t.ativo?"ativo":"inativo",t.ativo?"ok":"")),el("td",{class:"r"},NPUI.btn("Editar",{variante:"ghost",onclick:()=>formTipoTarefa(t)})))):el("tr",{},el("td",{colspan:7,class:"np-ts-sub"},"Nenhum tipo cadastrado. Use “+ Tipo de tarefa”.")))))));
  }
}
function renderTela(){
  const v=$("#view-config-gestao");if(!v)return;v.replaceChildren();
  if(cfgV3()){renderTelaV3(v);return}
  v.classList.remove("np-v3");
  v.append(el("div",{class:"head"},el("div",{},el("div",{class:"eyebrow"},"Gestão"),el("h1",{},"Configurações"),el("div",{class:"sub"},"Regras que a gestão e a controladoria definem e a equipe usa no dia a dia: motivos de reagendamento, medidas de proteção e tipos de prazo (cadeias)."))));
  if(!pode()){v.append(el("div",{class:"note"},"Acesso restrito à gestão."));return}
  if(!G.motivos||!G.slas||!G.medidas){if(!G.carregando)carregar();v.append(el("div",{class:"note"},"Carregando…"));return}
  // motivos
  v.append(el("section",{class:"card section"},el("div",{class:"section-h"},el("div",{},el("h2",{},"Motivos de reagendamento"),el("div",{class:"note"},"Ao mudar o prazo de uma tarefa, a pessoa escolhe um destes motivos (obrigatório). Gestão e controladoria recebem o aviso.")),el("div",{class:"actions"},el("button",{class:"btn sm primary",onclick:()=>formMotivo()},"+ Motivo"))),
    el("div",{class:"tbl"},el("table",{},el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Motivo"),el("th",{},"Complemento"),el("th",{},"Situação"),el("th",{}))),
      el("tbody",{},G.motivos.length?G.motivos.map(m=>el("tr",{},el("td",{class:"num"},String(m.ordem)),el("td",{},m.motivo),el("td",{},m.exige_complemento?"obrigatório":"opcional"),el("td",{},el("span",{class:"pill "+(m.ativo?"g":"")},m.ativo?"Ativo":"Inativo")),el("td",{class:"r"},el("button",{class:"btn sm",onclick:()=>formMotivo(m)},"Editar")))):el("tr",{},el("td",{colspan:5,class:"note"},"Nenhum motivo cadastrado.")))))));
  // medidas operacionais (proteção)
  v.append(el("section",{class:"card section"},el("div",{class:"section-h"},el("div",{},el("h2",{},"Medidas de proteção operacional"),el("div",{class:"note"},"Checklist que aparece em Cadastro → Proteção patrimonial e operacional de cada cliente PJ (escrow, gestora, CNPJ espelho…). Desativar esconde sem apagar o histórico.")),el("div",{class:"actions"},el("button",{class:"btn sm primary",onclick:()=>formMedida()},"+ Medida"))),
    el("div",{class:"tbl"},el("table",{},el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Medida"),el("th",{},"Descrição"),el("th",{},"Situação"),el("th",{}))),
      el("tbody",{},(G.medidas||[]).length?G.medidas.map(m=>el("tr",{},el("td",{class:"num"},String(m.ordem)),el("td",{},el("b",{},m.nome),el("div",{class:"note"},m.codigo)),el("td",{class:"note"},m.descricao||"—"),el("td",{},el("span",{class:"pill "+(m.ativo?"g":"")},m.ativo?"Ativa":"Inativa")),el("td",{class:"r"},el("button",{class:"btn sm",onclick:()=>formMedida(m)},"Editar")))):el("tr",{},el("td",{colspan:5,class:"note"},"Nenhuma medida cadastrada (rode a migração 0092).")))))));
  // workflows de prazo fracionado (0102)
  const D=n=>n>0?"D+"+n:"D"+n;
  v.append(el("section",{class:"card section"},el("div",{class:"section-h"},el("div",{},el("h2",{},"Tipos de prazo (cadeias)"),el("div",{class:"note"},"Ao tratar uma publicação com “Gerou prazo”, escolher o tipo abre a cadeia de uma vez: Confeccionar → (Custas) → Protocolar → Conferir protocolo (controladoria). Datas em dias úteis a partir do prazo legal.")),el("div",{class:"actions"},el("button",{class:"btn sm primary",onclick:()=>formWf(null)},"+ Tipo de prazo"))),
    G.wfErro?el("div",{class:"note"},"Tabela de workflows ainda não existe no banco — rode a migração 0102."):
    el("div",{class:"tbl"},el("table",{},el("thead",{},el("tr",{},el("th",{},"Ordem"),el("th",{},"Tipo"),el("th",{},"Legal"),el("th",{},"Interno"),el("th",{},"Confeccionar"),el("th",{},"Custas"),el("th",{},"Protocolar"),el("th",{},"Conferir"),el("th",{},"Análise antes"),el("th",{},"Situação"),el("th",{}))),
      el("tbody",{},(G.wf||[]).length?G.wf.map(w=>el("tr",{},el("td",{class:"num"},String(w.ordem)),el("td",{},el("b",{},w.nome),el("div",{class:"note"},w.codigo)),el("td",{class:"num"},w.dias_legais+" "+(w.tipo_contagem==="corridos"?"corr.":"úteis")),el("td",{class:"num"},String(w.dias_internos)),el("td",{class:"num"},D(w.confeccionar_offset)),el("td",{},w.custas?"D-3":"—"),el("td",{class:"num"},D(w.protocolar_offset)),el("td",{class:"num"},D(w.conferir_offset)),el("td",{class:"note"},w.decisao_inicial||"—"),el("td",{},el("span",{class:"pill "+(w.ativo?"g":"")},w.ativo?"Ativo":"Inativo")),el("td",{class:"r"},el("button",{class:"btn sm",onclick:()=>formWf(w)},"Editar")))):el("tr",{},el("td",{colspan:"11",class:"note"},"Nenhum tipo cadastrado. Use “+ Tipo de prazo”.")))))));
  // SLAs dos tickets: seção ocultada (tickets desativados em 05/11/2026)
}
{const _r=render;render=function(){_r();try{faixaNasSecoes()}catch(_){}const v=$("#view-config-gestao");if(!v)return;const eq=typeof equipe==="function"&&equipe()&&pode();if(!eq&&S.tab==="config-gestao")S.tab="painel";v.hidden=S.tab!=="config-gestao";if(S.tab==="config-gestao")renderTela()}}
window.PP_CONFIG_GESTAO={invalidar};
})();
