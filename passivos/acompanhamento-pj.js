/* Acompanhamento PJ — aba do cliente (frente Estratégico / Acompanhamento PJ, todos leem). Passagem de bastão visual:
   1) Status do ciclo (ONB → R1 → R2 → R3 → mensal) — a "barra carregando";
   2) Raio-X da empresa (dados do formulário + R1) e a tabela de Dívidas como ponto de partida para Acordos/Jurídico;
   3) Fluxo PJ + Bens + Proteção patrimonial e operacional (cards vindos de fluxo.js / ficha.js / protecao.js);
   4) Atas das reuniões com link da pasta/gravação. Supabase (0104): acompanhamento_pj, dividas_raio_x, atas_reuniao, v_acompanhamento_pj. */
(()=>{
"use strict";
const A={cache:{},colab:null};
const ETAPAS=[["onb","Onboarding"],["r1","R1"],["r2","R2"],["r3","R3"],["mensal","Mensal"]];
const TIPO_ATA={onb:"Onboarding",r1:"R1",r2:"R2",r3:"R3",mensal:"Acompanhamento mensal",estrategia:"Núcleo de estratégia",outra:"Outra"};
const fmtD=s=>s?s.slice(8,10)+"/"+s.slice(5,7)+"/"+s.slice(0,4):"";
const hojeISO=()=>new Date(Date.now()-3*3600e3).toISOString().slice(0,10);
const addDias=(iso,n)=>{const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
const meuColab=()=>A.colab?.find(c=>c.perfil_id===PP.perfil?.id);
const podeEditar=()=>{if(PP.perfil?.papel==="admin")return true;const m=meuColab();return !!m&&(m.frente==="estrategico"||["acompanhamento_pj","pos_vendas","socios"].includes(m.nucleo))||(PP.perfil?.acessos||[]).includes("protecao")};
/* Atas (0107, 15/11): espelho das políticas do banco — a decisão final é da RLS; aqui só se mostra o que o banco permite.
   criar  = podeEditar() OU núcleo Acordos ativo (Acordos entra SÓ nas atas; ciclo, Raio-X e proteção seguem com podeEditar);
   editar = ESTÁGIO 2 (0108, homologada no beta em 16/11 com administradora, Acompanhamento PJ, Acordos e Jurídico): o próprio autor ativo OU podeEditar()
            (quem conduz o acompanhamento) — Acordos edita só as próprias atas; Jurídico comum só consulta;
   excluir = só a administradora. A autoria original e o vínculo ata ↔ dossiê são protegidos pelo banco (atas_guard, 0108).
   window.NP_FLAGS.atasEdicao === false desliga os controles (retorno ao estágio 1 sem publicar código) — o banco continua decidindo. */
const atasEdicaoLiberada=()=>window.NP_FLAGS?.atasEdicao!==false;
const podeEditarAta=()=>{if(podeEditar())return true;const m=meuColab();return !!m&&m.nucleo==="acordos"&&m.ativo!==false};
const podeAlterarAta=a=>atasEdicaoLiberada()&&!!a?.id&&(podeEditar()||(!!meuColab()&&meuColab().ativo!==false&&a.autor_id===meuColab().id));
const podeExcluirAta=()=>atasEdicaoLiberada()&&PP.perfil?.papel==="admin";
const SN=v=>v===true?"Sim":v===false?"Não":"—";
const check=(label,checked)=>{const i=el("input",{type:"checkbox",style:"width:16px;height:16px;flex:none;margin:0;accent-color:var(--gold)"});i.checked=!!checked;return {wrap:el("label",{style:"display:flex;gap:8px;align-items:center;font-size:14px;padding:8px 0"},i,label),input:i}};
const dl=(id,value,opcoes)=>{const i=inp("text",value,{list:id+"-dl"});return {wrap:el("div",{},i,el("datalist",{id:id+"-dl"},opcoes.map(o=>el("option",{value:o})))),input:i}};
const tri=v=>sel({"":"—",sim:"Sim",nao:"Não"},v===true?"sim":v===false?"nao":"");const triVal=s=>s.value==="sim"?true:s.value==="nao"?false:null;

async function carregar(cid,force){
  if(A.cache[cid]?.carregando)return;if(A.cache[cid]?.ok&&!force)return;A.cache[cid]={carregando:true};
  try{const [ac,dv,at,co]=await Promise.all([SB.from("acompanhamento_pj").select("*").eq("cliente_id",cid).maybeSingle(),SB.from("dividas_raio_x").select("*").eq("cliente_id",cid).order("ordem").order("created_at"),SB.from("atas_reuniao").select("*").eq("cliente_id",cid).order("data",{ascending:false}),A.colab?{data:A.colab}:SB.from("colaboradores").select("id,nome,perfil_id,frente,nucleo,ativo").order("nome")]);
    A.colab=co.data||[];A.cache[cid]={ok:true,ac:ac.data||null,dividas:dv.data||[],atas:at.data||[],erro:ac.error?.message||dv.error?.message||null}}
  catch(e){console.warn("acomp",e);A.cache[cid]={ok:true,ac:null,dividas:[],atas:[],erro:String(e.message||e)}}
  render();
}
const invalidar=cid=>{if(cid)delete A.cache[cid];else A.cache={};if(typeof A3!=="undefined")A3.lista=null;render()};
const selColab=v=>sel({"":"—",...Object.fromEntries((A.colab||[]).filter(c=>c.ativo!==false||c.id===v).map(c=>[c.id,c.nome]))},v||"");

/* ---------- 1) status do ciclo ---------- */
function etapaAtual(ac){if(!ac||!ac.onb_feita)return"onb";if(!ac.r1_feita)return"r1";if(!ac.r2_feita)return"r2";if(!ac.r3_feita)return"r3";return"mensal"}
function formCiclo(c,ac){
  if(acompV3()&&window.NPUI?.form){formCicloV3(c);return} // Fase 4C.2: com a casca V3.1 ligada, o invólucro novo (linha completa do ciclo, não a view); abaixo, a V2 intacta
  ac=ac||{};const onb=inp("date",ac.onb_data||c.data_onboarding||""),r1=inp("date",ac.r1_data||""),r2=inp("date",ac.r2_data||""),r3=inp("date",ac.r3_data||""),prox=inp("date",ac.proxima_reuniao||""),fase=sel({onboarding:"Onboarding",ciclo:"Ciclo inicial (45 dias)",mensal:"Acompanhamento mensal",encerrado:"Encerrado"},ac.fase||"onboarding"),obs=el("textarea",{rows:3,placeholder:"Observações do acompanhamento (o que ficou combinado, pendências do cliente…)"},ac.observacoes||"");
  const fO=check("Onboarding realizado",!!ac.onb_feita),f1=check("R1 realizada",!!ac.r1_feita),f2=check("R2 realizada",!!ac.r2_feita),f3=check("R3 realizada",!!ac.r3_feita);
  const sugerir=el("button",{class:"btn sm",type:"button",onclick:()=>{if(!onb.value){toast("Informe a data do onboarding");return}r1.value=addDias(onb.value,15);r2.value=addDias(onb.value,30);r3.value=addDias(onb.value,45);toast("R1/R2/R3 sugeridas a cada 15 dias")}},"Sugerir R1/R2/R3 (15 em 15 dias)");
  const body=el("div",{class:"form"},field("ac-onb","Onboarding (ONB)",onb),el("div",{class:"f"},el("label",{}," "),fO.wrap),field("ac-r1","R1",r1),el("div",{class:"f"},el("label",{}," "),f1.wrap),field("ac-r2","R2",r2),el("div",{class:"f"},el("label",{}," "),f2.wrap),field("ac-r3","R3",r3),el("div",{class:"f"},el("label",{}," "),f3.wrap),
    el("div",{class:"f full"},sugerir),field("ac-fase","Fase",fase),field("ac-prox","Próxima reunião",prox,"Depois do ciclo inicial: a reunião mensal."),el("div",{class:"f full"},el("label",{},"Observações"),obs));
  modal("Ciclo de acompanhamento",body,async()=>{
    await salvarCiclo(c.id,ac,{onb_data:onb.value,onb_feita:fO.input.checked,r1_data:r1.value,r1_feita:f1.input.checked,r2_data:r2.value,r2_feita:f2.input.checked,r3_data:r3.value,r3_feita:f3.input.checked,fase:fase.value,proxima_reuniao:prox.value,observacoes:obs.value});
    toast("Ciclo atualizado")});
}
/* persistência do ciclo — compartilhada pela V2 (formCiclo) e pela V3.1 (formCicloV3). Mesmo payload de sempre (UPSERT por cliente_id), mesmas regras:
   R1 concluída exige ≥ 1 dívida no Raio-X e libera Acordos; R3 concluída na fase "ciclo" passa a "mensal"; espelho legado em clientes (data_onboarding/proxima_reuniao).
   confirmar (V3.1): exige a linha devolvida com o cliente_id do formulário; o Raio-X é conferido com dado fresco quando o cache não está pronto (indisponível ≠ vazio);
   o espelho em clientes que falhar vira {espelhoErro} para aviso de gravação parcial. Na V2 o espelho continua sendo ignorado, como sempre. */
const MSG_R1_SEM_RAIOX="Para concluir a R1, preencha o Raio-X (ao menos uma dívida) — é o que libera Acordos.";
async function dividasParaR1(cid,{confirmar}){const st=A.cache[cid];if(!confirmar)return st?.dividas||[]; /* V2: comportamento de sempre (cache; ausente = vazio) */
  if(st?.ok&&!st.erro&&Array.isArray(st.dividas))return st.dividas;
  const {data,error}=await SB.from("dividas_raio_x").select("id").eq("cliente_id",cid);
  if(error)throw npErro("Não foi possível conferir o Raio-X (as dívidas deste cliente estão indisponíveis no momento). Feche, recarregue o acompanhamento e tente de novo. Nada foi gravado.","NP_RAIOX_INDISPONIVEL");
  return data||[]}
async function salvarCiclo(cid,ac,v,{confirmar=false}={}){
  ac=ac||{};const row={cliente_id:cid,onb_data:v.onb_data||null,onb_feita:!!v.onb_feita,r1_data:v.r1_data||null,r1_feita:!!v.r1_feita,r2_data:v.r2_data||null,r2_feita:!!v.r2_feita,r3_data:v.r3_data||null,r3_feita:!!v.r3_feita,fase:v.fase,proxima_reuniao:v.proxima_reuniao||null,observacoes:String(v.observacoes||"").trim()||null,updated_at:new Date().toISOString(),updated_by:PP.perfil?.id||null};
  if(row.r1_feita&&!ac.r1_feita){const ds=await dividasParaR1(cid,{confirmar});if(!ds.length)throw npErro(MSG_R1_SEM_RAIOX,"NP_R1_SEM_RAIOX");row.acordos_liberado=true;row.acordos_liberado_em=new Date().toISOString()}
  if(row.r3_feita&&row.fase==="ciclo")row.fase="mensal";
  let q=SB.from("acompanhamento_pj").upsert(row,{onConflict:"cliente_id"});if(confirmar)q=q.select("cliente_id");
  const {data,error,status}=await q;if(error)throw erroBD(error,status);
  if(confirmar){const ls=Array.isArray(data)?data:(data?[data]:[]);if(!ls.some(l=>l&&l.cliente_id===cid))throw npErro("A gravação do ciclo não pôde ser confirmada pelo banco. Feche este formulário e confira o ciclo do cliente antes de tentar de novo.","NP_NAO_CONFIRMADA")}
  // espelha no cadastro (campos legados usados em outras telas)
  const esp={data_onboarding:row.onb_data,proxima_reuniao:row.proxima_reuniao||row.r1_data||null};let espelhoErro=null;
  if(confirmar){try{const r=await SB.from("clientes").update(esp).eq("id",cid).select("id");if(r?.error)espelhoErro=erroBD(r.error,r.status);else{const ls=Array.isArray(r.data)?r.data:(r.data?[r.data]:[]);if(!ls.some(l=>l&&l.id===cid))espelhoErro=semLinha("nenhuma linha de clientes atingida")}}catch(e){espelhoErro=e}}
  else await SB.from("clientes").update(esp).eq("id",cid).then(()=>{});
  invalidar(cid);window.PP_PROTECAO?.invalidar?.(cid);
  return {row,espelhoErro}}
/* Correção 15/11 (homologação): a linha COMPLETA do ciclo para edição. v_acompanhamento_pj não expõe observacoes (nem todas as colunas);
   editar a partir dela abria o formulário com Observações vazias e gravava null por cima do que estava no banco. Fonte, nesta ordem:
   A.cache[cid].ac quando carregado para ESTE cliente e sem erro; senão leitura direta da tabela; se indisponível, não abre (nada é gravado). */
const MSG_CICLO_INDISPONIVEL="Não foi possível carregar o ciclo deste cliente. Recarregue o acompanhamento e tente de novo. Nada foi alterado.";
async function cicloCompleto(cid){
  const st=A.cache[cid];
  if(st?.ok&&!st.carregando&&!st.erro&&(st.ac==null||st.ac.cliente_id===cid))return {ac:st.ac||null};
  try{const {data,error}=await SB.from("acompanhamento_pj").select("*").eq("cliente_id",cid).maybeSingle();
    if(error)return {erro:error};if(data&&data.cliente_id!==cid)return {erro:npErro("linha de outro cliente","NP_CLIENTE_DIVERGENTE")};return {ac:data||null}}
  catch(e){return {erro:e}}
}
/* Fase 4C.2 · Atualizar ciclo na V3.1 (NPUI.form): mesmos campos, mesmas regras, mesma persistência (salvarCiclo). Sem validações novas de ordem/datas.
   O `ac` recebido (vindo da view, na V3.1) é descartado: o formulário só abre com a linha completa de cicloCompleto(). */
function formCicloV3(c){
  let pode=false;try{pode=podeEditar()===true&&!readOnly()}catch(_){pode=false}
  if(!pode){toast("Você não tem permissão para atualizar o ciclo");return}
  const cid=c.id,origem=document.activeElement;
  return cicloCompleto(cid).then(r=>{if(r.erro||!("ac" in r)){console.warn("ciclo",r.erro);toast(MSG_CICLO_INDISPONIVEL);return null}return abrirFormCicloV3(c,r.ac,origem)});
}
function abrirFormCicloV3(c,ac,origem){
  const cid=c.id;ac=ac||{};
  const d=(v)=>inp("date",v||""),ck=(on)=>{const i=el("input",{type:"checkbox"});i.checked=!!on;return i};
  const onb=d(ac.onb_data||c.data_onboarding),r1=d(ac.r1_data),r2=d(ac.r2_data),r3=d(ac.r3_data),prox=d(ac.proxima_reuniao),fO=ck(ac.onb_feita),f1=ck(ac.r1_feita),f2=ck(ac.r2_feita),f3=ck(ac.r3_feita),
    fase=sel({onboarding:"Onboarding",ciclo:"Ciclo inicial (45 dias)",mensal:"Acompanhamento mensal",encerrado:"Encerrado"},ac.fase||"onboarding"),obs=el("textarea",{rows:3,placeholder:"Observações do acompanhamento (o que ficou combinado, pendências do cliente…)"},ac.observacoes||"");
  let f=null;const sugerir=el("button",{class:"btn sm",type:"button",onclick:()=>{if(!onb.value){f?.avisoCampo("ac-onb","Informe a data do onboarding para sugerir R1/R2/R3.");onb.focus();return}r1.value=addDias(onb.value,15);r2.value=addDias(onb.value,30);r3.value=addDias(onb.value,45);f?.avisoCampo("ac-onb",null);f?.avisoCampo("ac-r1","R1/R2/R3 sugeridas a cada 15 dias a partir do onboarding — ajuste se precisar.")}},"Sugerir R1/R2/R3 (15 em 15 dias)");
  f=NPUI.form({titulo:"Ciclo de acompanhamento",contexto:[el("b",{},c.nome),ac.onb_data?" · onboarding em "+fmtD(ac.onb_data):" · definir as datas do ciclo"],origem,
    campos:[{id:"ac-onb",label:"Onboarding (ONB)",el:onb,ajuda:el("div",{},"Data da reunião de onboarding. ",sugerir)},{id:"ac-onb-f",label:"Onboarding realizado",el:fO},
      {id:"ac-r1",label:"R1",el:r1},{id:"ac-r1-f",label:"R1 realizada",el:f1,ajuda:"Concluir a R1 exige ao menos uma dívida no Raio-X — é o que libera Acordos."},
      {id:"ac-r2",label:"R2",el:r2},{id:"ac-r2-f",label:"R2 realizada",el:f2},
      {id:"ac-r3",label:"R3",el:r3},{id:"ac-r3-f",label:"R3 realizada",el:f3,ajuda:"Com a R3 realizada, o ciclo inicial passa automaticamente para o acompanhamento mensal."},
      {id:"ac-fase",label:"Fase",el:fase,obrigatorio:true},{id:"ac-prox",label:"Próxima reunião",el:prox,ajuda:"Depois do ciclo inicial: a reunião mensal."},
      {id:"ac-obs",label:"Observações",el:obs}],
    salvar:async v=>{const r=await salvarCiclo(cid,ac,{onb_data:v["ac-onb"],onb_feita:v["ac-onb-f"],r1_data:v["ac-r1"],r1_feita:v["ac-r1-f"],r2_data:v["ac-r2"],r2_feita:v["ac-r2-f"],r3_data:v["ac-r3"],r3_feita:v["ac-r3-f"],fase:v["ac-fase"],proxima_reuniao:v["ac-prox"],observacoes:v["ac-obs"]},{confirmar:true});
      if(r.espelhoErro){const e=r.espelhoErro,t=tipoFalha(e);const msg=t==="recusa"?"Confirmado: o ciclo foi gravado. Pendente: o espelho no cadastro do cliente (data de onboarding e próxima reunião) foi recusado pelo banco e NÃO foi atualizado. Não reenvie o ciclo — confira a ficha do cliente e ajuste lá, se precisar."
          :t==="semLinha"?"Confirmado: o ciclo foi gravado. Pendente: o espelho no cadastro do cliente não atingiu nenhum registro (cliente não encontrado) — a ficha NÃO foi atualizada. Não reenvie o ciclo — confira o cadastro do cliente."
          :"Confirmado: o ciclo foi gravado. Não confirmado: não foi possível saber se o espelho no cadastro do cliente (data de onboarding e próxima reunião) foi atualizado — o serviço não respondeu. Não reenvie o ciclo — confira a ficha do cliente antes de qualquer ajuste.";
        return {parcial:{msg,detalhe:detalheFalha(e)}}}
      toast("Ciclo atualizado")}});
  return f;
}
async function criarTarefasCiclo(c,ac){
  if(!ac?.onb_data){toast("Defina a data do onboarding primeiro");return}
  const resp=c.resp_estrategico_id||c.responsavel_onboarding_id||meuColab()?.id||null;
  const {data:ex}=await SB.from("tarefas").select("titulo").eq("cliente_id",c.id).in("status",["aberta","em_andamento"]);
  const tem=t=>(ex||[]).some(x=>x.titulo.startsWith(t));
  const rows=[];const base={cliente_id:c.id,responsavel_id:resp,nucleo:"acompanhamento_pj",status:"aberta",prioridade:2,prazo_fatal:false};
  if(!ac.onb_feita&&!tem("Onboarding (ONB) —"))rows.push({...base,titulo:"Onboarding (ONB) — "+c.nome,prazo:ac.onb_data,descricao:"Reunião de onboarding. Ao concluir: registrar a ata no Acompanhamento e marcar ONB como realizado."});
  for(const [k,n,d] of [["r1","R1",ac.r1_data],["r2","R2",ac.r2_data],["r3","R3",ac.r3_data]]){if(!d||ac[k+"_feita"]||tem(n+" — "))continue;rows.push({...base,titulo:n+" — "+c.nome,prazo:d,descricao:k==="r1"?"Reunião R1. Ao concluir: preencher o Raio-X (dívidas, avalistas, garantias) — isso libera Acordos.":`Reunião ${n} do ciclo inicial. Ao concluir: atualizar status da proteção patrimonial e a ata.`})}
  // follow-ups de 7 dias entre as reuniões do ciclo
  const marcos=[ac.onb_data,ac.r1_data,ac.r2_data,ac.r3_data].filter(Boolean);
  for(let i=0;i<marcos.length-1;i++){const f=addDias(marcos[i],7);if(f<marcos[i+1]&&!tem("Follow-up (7 dias) — "+c.nome+" · "+fmtD(f)))rows.push({...base,titulo:"Follow-up (7 dias) — "+c.nome+" · "+fmtD(f),prazo:f,prioridade:3,descricao:"Checar com o cliente o que foi encaminhado na última reunião (gestora, escrow, contratos…) antes da próxima."})}
  if(!rows.length){toast("Nada a criar: as tarefas do ciclo já existem");return}
  const {error}=await SB.from("tarefas").insert(rows);if(error){toast(error.message);return}
  toast(`${rows.length} tarefa(s) do ciclo criada(s)`);window.PP_TAREFAS?.invalidar?.();
}
function cardCiclo(c,st){
  const ac=st.ac;const atual=etapaAtual(ac);const edita=podeEditar();const idx=ETAPAS.findIndex(e=>e[0]===atual);
  const passos=el("div",{class:"ciclo-barra"},...ETAPAS.map(([k,l],i)=>{const d=ac?.[k+"_data"];const feita=k==="mensal"?(ac?.fase==="mensal"||ac?.fase==="encerrado"):!!ac?.[k+"_feita"];const cls=feita?"feita":k===atual?"atual":"";
    return el("div",{class:"ciclo-passo "+cls},el("div",{class:"ciclo-dot"},feita?"✓":String(i+1)),el("div",{class:"ciclo-l"},l),el("div",{class:"ciclo-d"},k==="mensal"?(ac?.proxima_reuniao?"próx. "+fmtD(ac.proxima_reuniao):"—"):(d?fmtD(d):"—")))}));
  const faseTxt={onboarding:"Onboarding",ciclo:"Ciclo inicial (45 dias)",mensal:"Acompanhamento mensal",encerrado:"Encerrado"}[ac?.fase||"onboarding"];
  const dias=ac?.onb_data?Math.round((new Date(hojeISO())-new Date(ac.onb_data))/86400000):null;
  const sec=el("section",{class:"card section",id:"acomp-ciclo"},el("div",{class:"section-h"},el("div",{},el("h2",{},"Status do acompanhamento"),el("div",{class:"note"},[faseTxt,dias!=null&&ac.fase!=="mensal"?`dia ${dias} de 45`:null,ac?.acordos_liberado?"Acordos liberado em "+fmtD((ac.acordos_liberado_em||"").slice(0,10)):"Acordos aguarda a R1 + Raio-X"].filter(Boolean).join(" · "))),
    el("div",{class:"actions"},edita?el("button",{class:"btn sm",onclick:()=>criarTarefasCiclo(c,ac)},"Criar tarefas do ciclo"):null,edita?el("button",{class:"btn sm primary",onclick:()=>formCiclo(c,ac)},ac?"Atualizar ciclo":"Definir datas"):null)),passos);
  if(ac?.observacoes)sec.append(el("div",{class:"note",style:"margin-top:8px;white-space:pre-wrap"},ac.observacoes));
  if(!ac)sec.append(el("div",{class:"note",style:"margin-top:8px"},"Defina a data do onboarding; o sistema sugere R1/R2/R3 a cada 15 dias e cria as tarefas."));
  return sec;
}

/* ---------- 2) Raio-X: dívidas ---------- */
function formDivida(c,d){
  if(acompV3()&&window.NPUI?.form){formDividaV3(c,d);return} // Fase 4C.2: com a casca V3.1 ligada, o invólucro novo; abaixo, a V2 intacta
  d=d||{};const banco=inp("text",d.banco||"",{placeholder:"Ex.: Santander"}),tipo=dl("dv-tipo",d.tipo||"",["Capital de giro","Cheque especial","Conta garantida","Financiamento","Cartão","Consórcio","Antecipação de recebíveis","Crédito rural","Outro"]),valor=inp("number",d.valor??"",{step:"0.01",placeholder:"0,00"}),atraso=inp("number",d.atraso_meses??"",{min:0,placeholder:"meses (0 = em dia)"}),
    av=tri(d.avalista===true?true:d.avalista===false?false:null),avN=inp("text",d.avalista_nome||"",{placeholder:"Nome do avalista"}),avC=inp("text",d.avalista_cpf||"",{placeholder:"CPF"}),avB=tri(d.avalista_tem_bens),gar=tri(d.garantia===true?true:d.garantia===false?false:null),garD=inp("text",d.garantia_descricao||"",{placeholder:"Ex.: HB20 alienado; casa hipotecada"}),em=tri(d.contrato_em_maos),proc=tri(d.processo),obs=el("textarea",{rows:2},d.observacoes||"");
  const body=el("div",{class:"form"},field("dv-banco","Banco",banco),field("dv-tipo","Tipo de dívida",tipo.wrap),field("dv-valor","Valor (R$)",valor),field("dv-atraso","Tempo de atraso (meses)",atraso),
    field("dv-av","Tem avalista?",av),field("dv-avn","Avalista",avN),field("dv-avc","CPF do avalista",avC),field("dv-avb","Avalista tem bens?",avB,"Se sim, o sistema abre uma linha em Bens (titular avalista) para você detalhar."),
    field("dv-gar","Tem garantia?",gar),field("dv-gard","Qual garantia",garD),field("dv-em","Contrato em mãos?",em),field("dv-proc","Tem processo?",proc),el("div",{class:"f full"},el("label",{},"Observações"),obs));
  const extra=d.id?el("button",{class:"btn danger",onclick:()=>{npConfirmar({titulo:"Excluir dívida do Raio-X?",mensagem:`Excluir a dívida ${d.banco||""} de ${c.nome||"este cliente"} do Raio-X?`,confirmar:"Excluir dívida",perigo:true,onSim:async()=>{await excluirDivida(c.id,d.id);$("#modalHost").replaceChildren();toast("Excluída")}})}},"Excluir"):null;
  modal(d.id?"Editar dívida":"Incluir dívida",body,async()=>{
    if(!banco.value.trim())throw new Error("Informe o banco");
    await salvarDivida(c.id,d,{banco:banco.value,tipo:tipo.input.value,valor:valor.value,atraso_meses:atraso.value,avalista:av.value,avalista_nome:avN.value,avalista_cpf:avC.value,avalista_tem_bens:avB.value,garantia:gar.value,garantia_descricao:garD.value,contrato_em_maos:em.value,processo:proc.value,observacoes:obs.value});
    toast("Salvo")},extra);
}
/* persistência da dívida — compartilhada pela V2 (formDivida) e pela V3.1 (formDividaV3). Mesmo payload de sempre (INSERT com created_by / UPDATE por id);
   mesma regra dos bens do avalista ("tem bens" = Sim com nome, antes não era Sim → cria "Bens do avalista … — detalhar" se ainda não existir).
   confirmar (V3.1): UPDATE/DELETE também filtram por cliente_id e exigem a linha devolvida (id + cliente_id); INSERT exige id válido + cliente_id;
   falha no cadastro secundário do bem vira {bemErro} para aviso de gravação parcial (a dívida não é reenviada). Na V2 tudo segue como antes. */
const triDe=s=>s==="sim"||s===true?true:s==="nao"||s===false?false:null;
function linhaDivida(cid,v){const t=x=>String(x??"").trim();return {cliente_id:cid,banco:t(v.banco),tipo:t(v.tipo)||null,valor:t(v.valor)===""?null:+v.valor,atraso_meses:t(v.atraso_meses)===""?null:+v.atraso_meses,avalista:triDe(v.avalista)===true,avalista_nome:t(v.avalista_nome)||null,avalista_cpf:t(v.avalista_cpf)||null,avalista_tem_bens:triDe(v.avalista_tem_bens),garantia:triDe(v.garantia)===true,garantia_descricao:t(v.garantia_descricao)||null,contrato_em_maos:triDe(v.contrato_em_maos),processo:triDe(v.processo),observacoes:t(v.observacoes)||null,updated_at:new Date().toISOString(),updated_by:PP.perfil?.id||null}}
async function salvarDivida(cid,d,v,{confirmar=false}={}){
  d=d||{};const row=linhaDivida(cid,v);const did=d.id||null;
  let q=did?SB.from("dividas_raio_x").update(row).eq("id",did):SB.from("dividas_raio_x").insert({...row,created_by:PP.perfil?.id||null});
  if(confirmar){if(did)q=q.eq("cliente_id",cid);q=q.select("id,cliente_id")}
  const {data,error,status}=await q;if(error)throw erroBD(error,status);
  if(confirmar)confirmarLinha(data,did,cid,"alterado","dívida");
  let bemErro=null;
  if(row.avalista_tem_bens===true&&row.avalista_nome&&!(d.avalista_tem_bens===true)){
    const bem={cliente_id:cid,tipo:"outro",descricao:"Bens do avalista "+row.avalista_nome+" — detalhar",titular:"avalista",protecao:"exposto",observacoes:"Criado automaticamente pelo Raio-X (dívida "+row.banco+"). Substitua pela descrição real do bem."};
    if(confirmar){let etapa="consulta";try{const sel=await SB.from("bens").select("id").eq("cliente_id",cid).eq("titular","avalista").ilike("descricao","%"+row.avalista_nome+"%").limit(1);if(sel.error)throw erroBD(sel.error,sel.status);
        if(!(sel.data||[]).length){etapa="inclusao";const ins=await SB.from("bens").insert(bem).select("id,cliente_id");if(ins.error)throw erroBD(ins.error,ins.status);const ls=Array.isArray(ins.data)?ins.data:(ins.data?[ins.data]:[]);if(!ls.some(l=>l&&l.id&&l.cliente_id===cid))throw semLinha("inclusão do bem sem linha devolvida");window.PP_FICHA?.recarregar?.();window.PP_PROTECAO?.invalidar?.(cid)}}catch(e){e.etapa=etapa;bemErro=e}}
    else{const {data:ex}=await SB.from("bens").select("id").eq("cliente_id",cid).eq("titular","avalista").ilike("descricao","%"+row.avalista_nome+"%").limit(1);
      if(!(ex||[]).length){await SB.from("bens").insert(bem);window.PP_FICHA?.recarregar?.();window.PP_PROTECAO?.invalidar?.(cid)}}}
  invalidar(cid);return {row,bemErro}}
async function excluirDivida(cid,did,{confirmar=false}={}){
  let q=SB.from("dividas_raio_x").delete().eq("id",did);if(confirmar)q=q.eq("cliente_id",cid).select("id,cliente_id");
  const {data,error,status}=await q;if(confirmar){if(error)throw erroBD(error,status);confirmarLinha(data,did,cid,"excluído","dívida")}
  invalidar(cid)}
/* Fase 4C.2 · Incluir/Editar dívida na V3.1 (NPUI.form): mesmos campos, valores e payload. Campos de avalista/garantia aparecem quando a resposta é "Sim"
   OU quando já têm valor (dado antigo nunca some nem é zerado: continua no formulário e no payload, como na V2). */
function formDividaV3(c,d){
  let pode=false;try{pode=podeEditar()===true&&!readOnly()}catch(_){pode=false}
  if(!pode){toast("Você não tem permissão para editar o Raio-X");return}
  d=d||{};const cid=c.id,did=d.id||null,origem=document.activeElement;
  const TIPOS=["Capital de giro","Cheque especial","Conta garantida","Financiamento","Cartão","Consórcio","Antecipação de recebíveis","Crédito rural","Outro"];
  const banco=inp("text",d.banco||"",{placeholder:"Ex.: Santander",autocomplete:"off"}),tipo=inp("text",d.tipo||"",{list:"dv3-tipo-dl",placeholder:"Ex.: Capital de giro",autocomplete:"off"}),lista=el("datalist",{id:"dv3-tipo-dl"},TIPOS.map(o=>el("option",{value:o}))),
    valor=inp("number",d.valor??"",{step:"0.01",min:"0",placeholder:"0,00",inputmode:"decimal"}),atraso=inp("number",d.atraso_meses??"",{min:"0",step:"1",placeholder:"meses (0 = em dia)",inputmode:"numeric"}),
    av=tri(d.avalista===true?true:d.avalista===false?false:null),avN=inp("text",d.avalista_nome||"",{placeholder:"Nome do avalista",autocomplete:"off"}),avC=inp("text",d.avalista_cpf||"",{placeholder:"CPF",autocomplete:"off"}),avB=tri(d.avalista_tem_bens),
    gar=tri(d.garantia===true?true:d.garantia===false?false:null),garD=inp("text",d.garantia_descricao||"",{placeholder:"Ex.: HB20 alienado; casa hipotecada",autocomplete:"off"}),em=tri(d.contrato_em_maos),proc=tri(d.processo),obs=el("textarea",{rows:2},d.observacoes||"");
  const f=NPUI.form({titulo:did?"Editar dívida":"Incluir dívida",contexto:[el("b",{},c.nome),did?" · "+(d.banco||"dívida")+(d.tipo?" · "+d.tipo:""):" · nova dívida do Raio-X"],origem,
    campos:[{id:"dv-banco",label:"Banco",el:banco,obrigatorio:true},{id:"dv-tipo",label:"Tipo de dívida",el:tipo,ajuda:el("span",{},"Capital de giro, cheque especial, conta garantida, financiamento, cartão… ",lista)},
      {id:"dv-valor",label:"Valor (R$)",el:valor},{id:"dv-atraso",label:"Tempo de atraso (meses)",el:atraso,ajuda:"0 = em dia."},
      {id:"dv-av",label:"Tem avalista?",el:av},{id:"dv-avn",label:"Avalista",el:avN,condicional:true},{id:"dv-avc",label:"CPF do avalista",el:avC,condicional:true},{id:"dv-avb",label:"Avalista tem bens?",el:avB,condicional:true,ajuda:"Se sim, o sistema abre uma linha em Bens (titular avalista) para você detalhar."},
      {id:"dv-gar",label:"Tem garantia?",el:gar},{id:"dv-gard",label:"Qual garantia",el:garD,condicional:true},
      {id:"dv-em",label:"Contrato em mãos?",el:em},{id:"dv-proc",label:"Tem processo?",el:proc},{id:"dv-obs",label:"Observações",el:obs}],
    salvar:async v=>{const r=await salvarDivida(cid,d,{banco:v["dv-banco"],tipo:v["dv-tipo"],valor:v["dv-valor"],atraso_meses:v["dv-atraso"],avalista:v["dv-av"],avalista_nome:v["dv-avn"],avalista_cpf:v["dv-avc"],avalista_tem_bens:v["dv-avb"],garantia:v["dv-gar"],garantia_descricao:v["dv-gard"],contrato_em_maos:v["dv-em"],processo:v["dv-proc"],observacoes:v["dv-obs"]},{confirmar:true});
      if(r.bemErro){const e=r.bemErro,t=tipoFalha(e);const base="Confirmado: a dívida foi gravada. ";
        const msg=e.etapa==="consulta"?(t==="desconhecido"?base+"Não confirmado: não foi possível verificar se o avalista já tem bens cadastrados (o serviço não respondeu); por isso nenhum bem foi criado automaticamente. Não reenvie a dívida — confira em Bens (titular avalista)."
            :base+"Pendente: a verificação dos bens do avalista foi recusada pelo banco; nenhum bem foi criado automaticamente. Não reenvie a dívida — se for o caso, cadastre o bem em Bens (titular avalista).")
          :t==="recusa"?base+"Pendente: o registro automático dos bens do avalista foi recusado pelo banco e NÃO foi criado. Não reenvie a dívida — se for o caso, cadastre o bem em Bens (titular avalista)."
          :t==="semLinha"?base+"Não confirmado: o banco respondeu sem confirmar o registro automático dos bens do avalista. Não reenvie a dívida — confira em Bens (titular avalista) antes de cadastrar à mão."
          :base+"Não confirmado: não foi possível saber se o registro automático dos bens do avalista foi criado — o serviço não respondeu. Não reenvie a dívida — confira em Bens (titular avalista) antes de cadastrar à mão.";
        return {parcial:{msg,detalhe:detalheFalha(e)}}}
      toast(did?"Dívida atualizada":"Dívida incluída no Raio-X")},
    excluir:did?{rotulo:"Excluir",confirmar:`Excluir a dívida ${d.banco||""}${d.tipo?" ("+d.tipo+")":""} de ${c.nome} do Raio-X? Esta ação não pode ser desfeita.`,acao:async()=>{await excluirDivida(cid,did,{confirmar:true});toast("Dívida excluída")}}:null});
  if(!f)return null;
  // condicionais sem perda: visíveis com "Sim" OU quando já há valor gravado/digitado; ocultar nunca apaga o valor (NPUI.form.mostrar)
  const cond=()=>{const temAv=av.value==="sim";f.mostrar("dv-avn",temAv||!!avN.value.trim());f.mostrar("dv-avc",temAv||!!avC.value.trim());f.mostrar("dv-avb",temAv||avB.value!=="");f.mostrar("dv-gard",gar.value==="sim"||!!garD.value.trim())};
  av.addEventListener("change",cond);gar.addEventListener("change",cond);cond();
  return f;
}
function cardDividas(c,st){
  const edita=podeEditar();const ds=st.dividas;const total=ds.reduce((s,d)=>s+(+d.valor||0),0);const atras=ds.filter(d=>(d.atraso_meses||0)>0).length;
  const sec=el("section",{class:"card section",id:"acomp-dividas"},el("div",{class:"section-h"},el("div",{},el("h2",{},"Dívidas (ponto de partida)"),el("div",{class:"note"},ds.length?`${ds.length} dívida(s) · ${BRL(total)} · ${atras} em atraso · ${ds.filter(d=>d.avalista).length} com avalista · ${ds.filter(d=>d.garantia).length} com garantia`:"Perguntas norteadoras da R1: quais bancos e dívidas, tempo de atraso, avalista, garantia, contrato em mãos, processo.")),
    el("div",{class:"actions"},edita?el("button",{class:"btn sm primary",onclick:()=>formDivida(c,null)},"+ Dívida"):null)));
  if(!ds.length)sec.append(el("div",{class:"empty"},"Nenhuma dívida mapeada ainda.",edita?el("div",{class:"note"},"Preencha na R1 — é o que libera Acordos para começar."):null));
  else sec.append(el("div",{class:"tbl"},el("table",{},el("thead",{},el("tr",{},el("th",{},"Banco"),el("th",{},"Tipo"),el("th",{class:"num"},"Valor"),el("th",{},"Atraso"),el("th",{},"Avalista"),el("th",{},"Garantia"),el("th",{},"Contrato"),el("th",{},"Processo"),el("th",{}))),
    el("tbody",{},ds.map(d=>el("tr",{},el("td",{},el("b",{},d.banco),d.observacoes?el("div",{class:"note"},d.observacoes):null),el("td",{},d.tipo||"—"),el("td",{class:"num"},d.valor!=null?BRL(+d.valor):"—"),
      el("td",{},d.atraso_meses==null?"—":d.atraso_meses===0?el("span",{class:"pill g"},"em dia"):el("span",{class:"pill "+(d.atraso_meses>=6?"e3":"e2")},d.atraso_meses+" m")),
      el("td",{},d.avalista?el("span",{},el("b",{},d.avalista_nome||"sim"),d.avalista_cpf?el("div",{class:"note"},typeof mascaraDoc==="function"?mascaraDoc(d.avalista_cpf):"••••"):null,d.avalista_tem_bens===true?el("div",{class:"note"},"tem bens"):null):"não"),
      el("td",{},d.garantia?el("span",{class:"pill e3",title:d.garantia_descricao||""},d.garantia_descricao||"sim"):"não"),el("td",{},SN(d.contrato_em_maos)),el("td",{},SN(d.processo)),
      el("td",{class:"r"},edita?el("button",{class:"btn sm",onclick:()=>formDivida(c,d)},"Editar"):null)))))));
  return sec;
}

/* ---------- 4) atas ---------- */
/* persistência da ata — compartilhada pela V2 (formAta) e pela V3.1 (formAtaV3). cid/aid vêm do formulário aberto, nunca do estado atual da tela.
   preservarAutor: na edição, NÃO reenvia autor_id (V3.1, decisão 14/11); a V2 continua enviando como sempre. Lança Error com .code do PostgREST. */
const erroBD=(error,status)=>{const e=new Error(error.message);e.code=error.code;e.status=status;e.detalhe=[error.details,error.hint].filter(Boolean).join(" · ");return e};
/* confirmar (V3.1): a operação só é considerada feita quando o banco devolve a linha da ata selecionada (id + cliente_id como condição);
   0 linhas = registro inexistente/alterado ou filtrado pela RLS → erro, nunca "sucesso". A V2 continua sem essa exigência (comportamento de antes). */
/* Identidade estrita: edição/exclusão só confirmam com uma linha devolvida cujo id === ata selecionada E cliente_id === cliente do formulário;
   inclusão só confirma com uma linha com id válido (texto não vazio) E cliente_id === cliente do formulário.
   Duas situações distintas: (a) 0 linhas em UPDATE/DELETE = comprovadamente nada feito (o banco respondeu e nenhuma linha casou);
   (b) resposta presente mas sem id/cliente ou divergente = resultado NÃO confirmado — a operação pode ter ocorrido; orienta conferir. */
const npErro=(msg,code)=>{const e=new Error(msg);e.code=code;return e};
/* Operações SECUNDÁRIAS (espelho em clientes, bens do avalista) — o que se pode afirmar depende do tipo de falha:
   recusa      = o banco respondeu recusando (4xx/código PostgREST): a operação comprovadamente NÃO aconteceu;
   semLinha    = o banco respondeu sem nenhuma linha atingida/devolvida: nada foi gravado (ou não dá para confirmar, no INSERT);
   desconhecido = 5xx, timeout, conexão abortada, sem resposta: a operação PODE ter acontecido — nunca afirmar que não aconteceu. */
const RECUSAS_BD=new Set(["23505","23503","23514","42501","PGRST301","PGRST116","22007","22P02","42P01","PGRST204","PGRST100","PGRST102"]);
function tipoFalha(e){if(!e)return "desconhecido";const code=String(e.code||""),st=Number(e.status||0),m=String(e.message||e);
  if(code==="NP_SEM_LINHA")return "semLinha";
  if(st>=500||/^5\d\d$/.test(code)||/upstream|unavailable|indispon|gateway|timeout|timed out|overloaded|too many|Failed to fetch|NetworkError|network|ECONN|offline|aborted/i.test(m))return "desconhecido";
  if(RECUSAS_BD.has(code)||(st>=400&&st<500)||/^(2[0-9A-Z]{4}|4[0-9A-Z]{4}|PGRST\d+)$/.test(code))return "recusa";
  return "desconhecido"}
const detalheFalha=e=>[e?.status?"HTTP "+e.status:null,e?.code&&!/^NP_/.test(e.code)?"código "+e.code:null,e?.message].filter(Boolean).join(" · ");
const semLinha=(oque)=>npErro(oque,"NP_SEM_LINHA");
const confirmarLinha=(data,aid,cid,oque,nome="ata")=>{const ls=Array.isArray(data)?data:(data?[data]:[]);const idOk=v=>typeof v==="string"&&v.trim().length>0;
  if(aid){if(!ls.length)throw npErro(`A ${nome} não foi encontrada — pode ter sido excluída ou alterada por outra pessoa. Nada foi ${oque}.`,"NP_NAO_ENCONTRADA");
    if(!ls.some(l=>l&&l.id===aid&&l.cliente_id===cid))throw npErro(`O banco respondeu sem confirmar a ${nome} selecionada (identificação ausente ou divergente). Feche este formulário e confira o registro na lista antes de tentar de novo.`,"NP_NAO_CONFIRMADA");return}
  if(!ls.some(l=>l&&idOk(l.id)&&l.cliente_id===cid))throw npErro(`A inclusão não pôde ser confirmada pelo banco. Feche este formulário e confira se a ${nome} já aparece na lista antes de tentar de novo.`,"NP_NAO_CONFIRMADA")};
async function salvarAta(cid,aid,v,{preservarAutor=false,confirmar=false}={}){
  const row={cliente_id:cid,tipo:v.tipo,data:v.data||hojeISO(),titulo:(v.titulo||"").trim()||null,resumo:(v.resumo||"").trim()||null,link_pasta:(v.link_pasta||"").trim()||null,link_gravacao:(v.link_gravacao||"").trim()||null,participantes:(v.participantes||"").trim()||null,updated_at:new Date().toISOString(),updated_by:PP.perfil?.id||null};
  if(!aid||!preservarAutor)row.autor_id=meuColab()?.id||null;
  let q=aid?SB.from("atas_reuniao").update(row).eq("id",aid):SB.from("atas_reuniao").insert({...row,created_by:PP.perfil?.id||null});
  if(confirmar){if(aid)q=q.eq("cliente_id",cid);q=q.select("id,cliente_id")}
  const {data,error,status}=await q;if(error)throw erroBD(error,status);
  if(confirmar)confirmarLinha(data,aid,cid,"alterado");
  invalidar(cid);window.PP_DOSSIE?.invalidar?.(cid);
}
async function excluirAta(cid,aid,{confirmar=false}={}){
  let q=SB.from("atas_reuniao").delete().eq("id",aid);if(confirmar)q=q.eq("cliente_id",cid).select("id,cliente_id");
  const {data,error,status}=await q;if(error)throw erroBD(error,status);
  if(confirmar)confirmarLinha(data,aid,cid,"excluído");
  invalidar(cid)}
function formAta(c,a){
  if(acompV3()&&window.NPUI?.form){formAtaV3(c,a);return} // Fase 4C · PoC: com a casca V3.1 ligada, o invólucro novo; abaixo, a V2 intacta
  a=a||{};if(a.id?!podeAlterarAta(a):!podeEditarAta()){toast(a.id?"Você não tem permissão para editar esta ata":"Você não tem permissão para registrar atas");return} /* 0107: mesma regra do banco */const tipo=sel(TIPO_ATA,a.tipo||"r1"),data=inp("date",a.data||hojeISO()),tit=inp("text",a.titulo||"",{placeholder:"Opcional"}),res=el("textarea",{rows:6,placeholder:"O que foi tratado, o que ficou combinado, pendências e próximos passos."},a.resumo||""),lp=inp("url",a.link_pasta||c.pasta_drive_url||"",{placeholder:"https://drive.google.com/… (pasta com gravação e transcrição)"}),lg=inp("url",a.link_gravacao||"",{placeholder:"Link direto da gravação (opcional)"}),part=inp("text",a.participantes||"",{placeholder:"Quem participou"});
  const body=el("div",{class:"form"},field("ata-tipo","Reunião",tipo),field("ata-data","Data",data),field("ata-tit","Título",tit),field("ata-part","Participantes",part),el("div",{class:"f full"},el("label",{},"Ata / resumo"),res),el("div",{class:"f full"},el("label",{},"Link da pasta"),lp,el("div",{class:"help"},"A gravação fica no Drive; aqui vai o link para quem precisar.")),el("div",{class:"f full"},el("label",{},"Link da gravação"),lg));
  const extra=a.id&&podeExcluirAta()?el("button",{class:"btn danger",onclick:async(ev)=>{if(!confirm("Excluir esta ata? O registro no dossiê fica marcado como ata excluída."))return;const b=ev.currentTarget;b.disabled=true;try{await excluirAta(c.id,a.id,{confirmar:true});$("#modalHost").replaceChildren();toast("Ata excluída");window.PP_DOSSIE?.invalidar?.(c.id)}catch(e){b.disabled=false;toast(e.code==="42501"?"Você não tem permissão para excluir esta ata; nada foi excluído.":"Não foi possível excluir a ata: "+(e.message||"erro"))}}},"Excluir"):null;
  modal(a.id?"Editar ata":"Registrar ata",body,async()=>{
    if(!res.value.trim()&&!lp.value.trim()&&!lg.value.trim())throw new Error("Escreva a ata ou informe o link");
    // correção aprovada (15/11): na V2, como na V3.1, a pasta GERAL do cliente (pré-preenchida) não é conteúdo suficiente da ata
    if(!res.value.trim()&&!lg.value.trim()&&c.pasta_drive_url&&mesmoLink(lp.value,c.pasta_drive_url))throw new Error(MSG_ATA_SEM_CONTEUDO);
    await salvarAta(c.id,a.id||null,{tipo:tipo.value,data:data.value,titulo:tit.value,resumo:res.value,link_pasta:lp.value,link_gravacao:lg.value,participantes:part.value},{preservarAutor:true}); // 0107: a V2 também deixa de reenviar autor_id (o banco já o torna imutável)
    toast(a.id?"Ata atualizada":"Ata registrada no dossiê")},extra);
}
/* Fase 4C · Registrar ata na V3.1 (NPUI.form). Mesmos campos, mesma regra (resumo OU link), mesma persistência (salvarAta/excluirAta).
   Identidade: cid e aid capturados na abertura — trocar de cliente com o formulário aberto não muda o destino da gravação. */
const URL_OK=/^https?:\/\/[^\s/$.?#].[^\s]*$/i;
function normalizarLink(v){v=String(v||"").trim();if(!v)return "";if(/^[a-z]:\\|^\\\\/i.test(v))return v; /* caminho local: fica como está para a validação reprovar */ if(!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)&&/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v))return "https://"+v;return v}
function validarLink(v){const n=normalizarLink(v);if(!n)return null;if(/^[a-z]:\\|^\\\\/i.test(n))return "Use o link do Drive, não o caminho da pasta no computador.";if(!URL_OK.test(n))return "Informe um link válido (começando com https://).";return null}
/* Fase 4C.2 (decisão 14/11): o link da PASTA GERAL do cliente (c.pasta_drive_url) vem pré-preenchido, mas não conta como conteúdo da ata.
   Comparação segura: só ignora esquema/host em maiúsculas, barra final, fragmento (#…) e os parâmetros de compartilhamento do Drive (usp=…);
   caminhos ou identificadores diferentes NUNCA são tratados como a mesma pasta. */
function chaveLink(v){const n=normalizarLink(v);if(!n||!URL_OK.test(n))return n.toLowerCase();try{const u=new URL(n);const q=[...u.searchParams.entries()].filter(([k])=>k!=="usp").map(([k,x])=>k+"="+x).join("&");return u.protocol.toLowerCase()+"//"+u.host.toLowerCase()+u.pathname.replace(/\/+$/,"")+(q?"?"+q:"")}catch(_){return n.toLowerCase()}}
const mesmoLink=(a,b)=>{const ka=chaveLink(a),kb=chaveLink(b);return !!ka&&!!kb&&ka===kb};
const MSG_ATA_SEM_CONTEUDO="Escreva a ata ou informe o link do documento da ata ou da gravação. O link da pasta geral do cliente não substitui o conteúdo.";
function formAtaV3(c,a){
  a=a||{};let pode=false;try{pode=(a.id?podeAlterarAta(a):podeEditarAta())&&!readOnly()}catch(_){pode=false}
  if(!pode){toast(a.id?"Você não tem permissão para editar esta ata":"Você não tem permissão para registrar atas");return}
  const cid=c.id,aid=a.id||null;const origem=document.activeElement;
  const tipo=sel(TIPO_ATA,a.tipo||"r1"),data=inp("date",a.data||hojeISO()),tit=inp("text",a.titulo||"",{placeholder:"Ex.: R2 — verificação da reserva",autocomplete:"off"}),part=inp("text",a.participantes||"",{placeholder:"Quem participou",autocomplete:"off"}),
    res=el("textarea",{rows:6,placeholder:"O que foi tratado, o que ficou combinado, pendências e próximos passos."},a.resumo||""),lp=inp("url",a.link_pasta||c.pasta_drive_url||"",{placeholder:"https://drive.google.com/…",inputmode:"url",autocomplete:"off"}),lg=inp("url",a.link_gravacao||"",{placeholder:"Link direto da gravação",inputmode:"url",autocomplete:"off"});
  const futura=v=>{if(!v)return null;return v>hojeISO()?{aviso:"Data no futuro — confira antes de salvar."}:null};
  const f=NPUI.form({titulo:aid?"Editar ata":"Registrar ata",contexto:[el("b",{},c.nome),aid?" · ata de "+fmtD(a.data)+" ("+(TIPO_ATA[a.tipo]||a.tipo)+")":" · nova ata do acompanhamento"],origem,
    campos:[{id:"ata-tipo",label:"Reunião",el:tipo,obrigatorio:true},{id:"ata-data",label:"Data",el:data,obrigatorio:true,validar:futura},{id:"ata-tit",label:"Título",el:tit},{id:"ata-part",label:"Participantes",el:part},
      {id:"ata-res",label:"Ata / resumo",el:res,condicional:true,ajuda:"Obrigatório quando não houver link do documento da ata nem da gravação."},
      {id:"ata-lp",label:"Link da pasta",el:lp,condicional:true,ajuda:c.pasta_drive_url?"Vem preenchido com a pasta geral do cliente. Para registrar a ata por um documento externo, cole o link do documento da ata.":"A gravação e a transcrição ficam no Drive; aqui vai o link do documento da ata para quem precisar.",validar:validarLink},
      {id:"ata-lg",label:"Link da gravação",el:lg,condicional:true,validar:validarLink}],
    /* regra (14/11): resumo OU gravação OU link_pasta que não seja a pasta geral do cliente */
    validarTudo:v=>{const res=String(v["ata-res"]||"").trim(),lpv=String(v["ata-lp"]||"").trim(),lgv=String(v["ata-lg"]||"").trim();if(res||lgv)return [];
      if(!lpv)return [{campo:"ata-res",msg:"Escreva a ata ou informe o link da pasta ou da gravação."}];
      if(c.pasta_drive_url&&mesmoLink(lpv,c.pasta_drive_url))return [{campo:"ata-res",msg:MSG_ATA_SEM_CONTEUDO}];return []},
    salvar:async v=>{await salvarAta(cid,aid,{tipo:v["ata-tipo"],data:v["ata-data"],titulo:v["ata-tit"],resumo:v["ata-res"],link_pasta:normalizarLink(v["ata-lp"]),link_gravacao:normalizarLink(v["ata-lg"]),participantes:v["ata-part"]},{preservarAutor:true,confirmar:true});toast(aid?"Ata atualizada":"Ata registrada no dossiê")},
    excluir:aid&&podeExcluirAta()?{rotulo:"Excluir",confirmar:`Excluir a ata de ${fmtD(a.data)} (${TIPO_ATA[a.tipo]||a.tipo}) de ${c.nome}? O registro no dossiê fica marcado como ata excluída; a ata em si não pode ser recuperada.`,acao:async()=>{await excluirAta(cid,aid,{confirmar:true});window.PP_DOSSIE?.invalidar?.(cid);toast("Ata excluída")}}:null});
  return f;
}
function cardAtas(c,st){
  const sec=el("section",{class:"card section",id:"acomp-atas"},el("div",{class:"section-h"},el("div",{},el("h2",{},"Atas das reuniões"),el("div",{class:"note"},"Onboarding, R1, R2, R3 e mensais. Cada ata registrada entra no dossiê (frente Estratégico).")),el("div",{class:"actions"},podeEditarAta()?el("button",{class:"btn sm primary",onclick:()=>formAta(c,null)},"+ Ata"):null)));
  if(!st.atas.length)sec.append(el("div",{class:"empty"},"Nenhuma ata registrada."));
  else sec.append(el("div",{class:"tl"},st.atas.map(a=>{const autor=A.colab.find(x=>x.id===a.autor_id)?.nome;return el("div",{class:"tl-item"},el("div",{class:"tl-h"},el("span",{class:"pill c"},TIPO_ATA[a.tipo]||a.tipo),el("b",{},fmtD(a.data)),a.titulo?el("span",{},a.titulo):null,autor?el("span",{class:"note"},"· "+autor):null,el("span",{style:"margin-left:auto;display:flex;gap:6px"},a.link_pasta?el("a",{class:"btn sm",href:a.link_pasta,target:"_blank",rel:"noopener"},"Pasta"):null,a.link_gravacao?el("a",{class:"btn sm",href:a.link_gravacao,target:"_blank",rel:"noopener"},"Gravação"):null,podeAlterarAta(a)?el("button",{class:"btn sm",onclick:()=>formAta(c,a)},"Editar"):null)),a.resumo?el("div",{class:"tl-b"},a.resumo):null,a.participantes?el("div",{class:"note"},"Participantes: "+a.participantes):null)})));
  return sec;
}

/* ---------- montagem da aba ---------- */
function renderAba(c,host,ind){
  if(acompV3()){renderAbaV3(c,host,ind);return} // Fase 4B · A4 — V3.1 ligada: mesmos blocos da visão transversal
  const st=A.cache[c.id];if(!st?.ok){carregar(c.id);host.append(el("div",{class:"note"},"Carregando acompanhamento…"));return}
  if(st.erro&&/acompanhamento_pj|dividas_raio_x|atas_reuniao/.test(st.erro))host.append(el("div",{class:"card",style:"padding:10px 14px;border-left:3px solid var(--warn)"},"Rode a migração 0104 para ativar o Acompanhamento PJ."));
  host.append(cardCiclo(c,st));
  if(window.PP_FICHA?.cardRaioX)window.PP_FICHA.cardRaioX(c,host,ind);
  host.append(cardDividas(c,st));
  // Fluxo PJ e Proteção (com os bens) são anexados por fluxo.js / protecao.js (hooks em S.sub==="acompanhamento").
  host.append(cardAtas(c,st));
}
{const _r=window.PP_MOD?.resumo;if(window.PP_MOD)window.PP_MOD.resumo=(c,host,ind)=>{_r&&_r(c,host,ind);if(typeof readOnly==="function"&&readOnly())return;if(S.sub!=="acompanhamento")return;renderAba(c,host,ind)}}
const css=document.createElement("style");css.textContent=`
.ciclo-barra{display:grid;grid-template-columns:repeat(5,1fr);gap:0;margin-top:10px;position:relative}
.ciclo-barra::before{content:"";position:absolute;left:10%;right:10%;top:15px;height:2px;background:var(--line);z-index:0}
.ciclo-passo{position:relative;z-index:1;text-align:center;padding:0 4px}
.ciclo-dot{width:30px;height:30px;border-radius:50%;margin:0 auto;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;background:var(--surface);border:2px solid var(--line);color:var(--muted)}
.ciclo-passo.feita .ciclo-dot{background:var(--ok);border-color:var(--ok);color:var(--on-dark)}
.ciclo-passo.atual .ciclo-dot{border-color:var(--gold);color:var(--fg);box-shadow:0 0 0 4px color-mix(in srgb,var(--gold) 25%,transparent)}
.ciclo-l{font-size:12.5px;font-weight:600;margin-top:6px}.ciclo-passo.atual .ciclo-l{color:var(--fg)}.ciclo-d{font-size:12px;color:var(--muted)}
.tl .tl-item{padding:10px 0;border-top:1px solid var(--line)}.tl .tl-item:first-child{border-top:0}.tl-h{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.tl-b{white-space:pre-wrap;margin-top:6px;font-size:14px}
@media (max-width:600px){.ciclo-barra{grid-template-columns:repeat(5,1fr)}.ciclo-l{font-size:11px}.ciclo-d{font-size:11px}}`;document.head.append(css);
/* ====================================================================================================================
   V3.1 (Design System, Fase 3) — Acompanhamento PJ: visão transversal da carteira (#acompanhamento), só com a casca V3.1
   (html.np-casca-v3) e np-ui. A aba da ficha acima continua intacta. Leitura: v_acompanhamento_pj (0104) + S.clientes
   (nomes/direcionamento/reserva — só clientes que o perfil já enxerga) + tarefas abertas do núcleo (contagem de pendências).
   Ações do painel chamam as MESMAS funções da aba (formAta, formCiclo, formDivida, criarTarefasCiclo), sempre com o cliente
   selecionado passado explicitamente. Permissão da rota = a mesma da aba (equipe, acesso a Clientes, não readOnly).
   ==================================================================================================================== */
const acompV3=()=>document.documentElement.classList.contains("np-casca-v3")&&!!window.NPUI;
/* falha fechada: só com equipe(), fora do modo só leitura e com PP.temAcesso("acompanhamento") respondendo exatamente true (função ausente, false ou exceção = sem acesso) */
const podeVerTransversal=()=>{try{if(typeof equipe!=="function"||!equipe())return false;if(readOnly())return false;if(typeof PP?.temAcesso!=="function")return false;return PP.temAcesso("acompanhamento")===true}catch(_){return false}};
const A3={lista:null,carregando:false,erro:null,esperando:null,pend:[],f:{escopo:"ativos",ciclo:false,mensal:false,pend:false,resp:"",fase:"",regua:""},painel:null,obra:null,aberta:null,grupos:null};
const FASE_L={onboarding:"Onboarding",ciclo:"Ciclo inicial (45 dias)",mensal:"Acompanhamento mensal",encerrado:"Encerrado"};
const DIREC_L={acordos:"Acordos",juridico:"Jurídico",ambos:"Acordos + Jurídico"};
const RESERVA_L={nao_iniciado:"não iniciada",apresentado:"apresentada ao cliente",em_construcao:"em construção",formada:"formada"};
const REGUA_L={bronze:"Bronze (2x/mês)",prata:"Prata (1x/mês)",ouro:"Ouro (por marco)"};
const gruposA3=()=>{if(!A3.grupos){try{A3.grupos=JSON.parse(NPUI.pref.get("np-acomp-grupos","{}"))||{}}catch(_){A3.grupos={}}}return A3.grupos};
async function carregarLista(force){
  if(!podeVerTransversal())return;if(A3.carregando)return;if(A3.lista&&!force)return;A3.carregando=true;
  try{const [v,co,tp]=await Promise.all([SB.from("v_acompanhamento_pj").select("*"),A.colab?{data:A.colab}:SB.from("colaboradores").select("id,nome,perfil_id,frente,nucleo,ativo").order("nome"),
      SB.from("v_tarefas").select("id,cliente_id,titulo,prazo,status,prazo_fatal,responsavel_nome").eq("nucleo","acompanhamento_pj").in("status",["aberta","em_andamento"])]);
    A.colab=co.data||[];A3.pend=tp.data||[];A3.erro=v.error?.message||null;A3.lista=v.data||[]}
  catch(e){console.warn("acomp lista",e);A3.erro=String(e.message||e);A3.lista=[]}
  finally{A3.carregando=false}
  render();
}
const diaISO=iso=>iso?iso.slice(0,10):null;
/* próxima reunião registrada: proxima_reuniao (mensal) ou, no ciclo inicial, a primeira reunião ainda não marcada como feita — só datas gravadas */
function proximaDe(a){
  if(!a)return null;const passos=[["onb","Onboarding",a.onb_data,a.onb_feita],["r1","R1",a.r1_data,a.r1_feita],["r2","R2",a.r2_data,a.r2_feita],["r3","R3",a.r3_data,a.r3_feita]];
  if(a.fase==="mensal"||a.fase==="encerrado")return a.proxima_reuniao?{data:diaISO(a.proxima_reuniao),rotulo:"mensal"}:null;
  for(const [k,l,d,f] of passos)if(d&&!f)return {data:diaISO(d),rotulo:l};
  return a.proxima_reuniao?{data:diaISO(a.proxima_reuniao),rotulo:"mensal"}:null;
}
const diasAte=iso=>iso?Math.round((parseD(iso)-new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()))/86400000):null;
const diaCiclo=a=>a?.onb_data?Math.round((new Date(hojeISO())-new Date(diaISO(a.onb_data)))/86400000):null;
/* registros da carteira: uma linha por cliente visível (S.clientes) que tenha acompanhamento ou seja cliente PJ ativo */
function registrosA3(){
  const porCli=new Map((A3.lista||[]).map(a=>[a.cliente_id,a]));const pendPor=new Map();for(const t of A3.pend){const l=pendPor.get(t.cliente_id)||[];l.push(t);pendPor.set(t.cliente_id,l)}
  /* o cliente interno do escritório fica fora da carteira de acompanhamento (01/01/2027) */
  return (S.clientes||[]).filter(c=>!window.PP_CLIENTE_INTERNO?.(c)).map(c=>{const a0=porCli.get(c.id)||null;const iniciado=!!(a0&&a0.fase);const a=iniciado?a0:null;const prox=proximaDe(a);const d=prox?diasAte(prox.data):null;const pend=pendPor.get(c.id)||[];
    const grupo=!iniciado?"sem_acomp":(a.fase==="encerrado")?"encerrado":d==null?"sem_data":d<0?"vencida":d<=6?"semana":a.fase==="mensal"?"mensal":"proxima";
    return {c,a,iniciado,prox,dias:d,pend,grupo,resp:(A.colab||[]).find(x=>x.id===c.resp_estrategico_id)||null}})
    .filter(r=>r.iniciado||r.c.status!=="encerrado");
}
function filtrarA3(regs){
  const f=A3.f;const meu=meuColab();
  return regs.filter(r=>{
    if(f.escopo==="ativos"&&(!r.iniciado||r.a.fase==="encerrado"))return false;if(f.escopo==="encerrados"&&!(r.iniciado&&r.a.fase==="encerrado"))return false;
    if(f.ciclo&&!(r.iniciado&&(r.a.fase==="onboarding"||r.a.fase==="ciclo")))return false;if(f.mensal&&!(r.iniciado&&r.a.fase==="mensal"))return false;if(f.pend&&!r.pend.length)return false;
    if(f.resp&&(f.resp==="eu"?!(meu&&r.c.resp_estrategico_id===meu.id):r.c.resp_estrategico_id!==f.resp))return false;if(f.fase&&(r.a?.fase||"")!==f.fase)return false;if(f.regua&&(r.c.regua||"")!==f.regua)return false;
    return true});
}
const GRUPOS_A3=[["vencida","Reunião vencida","crit"],["semana","Esta semana","att"],["proxima","Próximas reuniões do ciclo",""],["mensal","Acompanhamento mensal",""],["sem_data","Sem agendamento",""],["sem_acomp","Sem acompanhamento iniciado",""],["encerrado","Encerrados",""]];
const reguaA3=r=>r.grupo==="vencida"?"late":r.grupo==="semana"?"att":null;
function marcasA3(r){const m=[];if(r.iniciado&&r.a.fase==="mensal")m.push(NPUI.marca("mensal","info"));if(r.a?.acordos_liberado)m.push(NPUI.marca("acordos liberado","ok"));if(r.c.projeto_reserva==="formada")m.push(NPUI.marca("reserva formada","ok"));
  const venc=r.pend.filter(t=>t.prazo&&t.prazo<hojeISO()).length;if(r.pend.length)m.push(NPUI.marca(`${r.pend.length} pendência${r.pend.length===1?"":"s"}`,venc?"crit":"att"));return m}
function contextoA3(r){
  const partes=[];if(r.c.segmento)partes.push(r.c.segmento);if(r.c.cidade)partes.push(r.c.cidade);
  if(r.iniciado){partes.push(FASE_L[r.a.fase]||r.a.fase);const dc=diaCiclo(r.a);if(dc!=null&&dc>=0&&(r.a.fase==="onboarding"||r.a.fase==="ciclo"))partes.push(`dia ${dc} de 45`)}
  if(r.c.direcionamento&&DIREC_L[r.c.direcionamento])partes.push("→ "+DIREC_L[r.c.direcionamento]);
  const out=[];partes.forEach((x,i)=>{if(i)out.push(" · ");out.push(x)});
  if(r.prox){const p=NPUI.prazoTxt(r.prox.data);out.push(el("span",{class:"sep"}," · "));out.push(el("span",{class:"rel "+(r.grupo==="vencida"?"late":r.grupo==="semana"?"att":"")},r.prox.rotulo+" "+p.rel))}
  return out;
}
const ETAPAS_PT=[["onb","ONB"],["r1","R1"],["r2","R2"],["r3","R3"],["mensal","Mensal"]];
function linhaA3(r){
  const p=r.prox?NPUI.prazoTxt(r.prox.data):null;
  return NPUI.linha({id:r.c.id,regua:reguaA3(r),atual:A3.aberta===r.c.id,
    prazo:p?{curta:p.curta,hora:"",rel:p.rel,exata:p.exata+" · "+r.prox.rotulo+" · "+p.rel,tom:r.grupo==="vencida"?"late":r.grupo==="semana"?"att":""}:{curta:"",exata:r.iniciado?"sem reunião agendada":"acompanhamento não iniciado"},
    titulo:r.c.nome,contexto:contextoA3(r),titleAbrir:"Abrir o acompanhamento",
    direita:[...marcasA3(r),r.iniciado?NPUI.etapa(ETAPAS_PT.map(([k,label])=>({k,label})),r.a.etapa_atual,{feitos:ETAPAS_PT.filter(([k])=>k==="mensal"?(r.a.fase==="mensal"||r.a.fase==="encerrado"):!!r.a[k+"_feita"]).map(([k])=>k)}):null,NPUI.quem(r.resp?.nome)],
    onOpen:li=>abrirPainelA3(r.c.id,{origem:li.querySelector(".np-it-abrir")})});
}
function listaA3(regs){
  const host=el("div",{class:"np-corpo"});const grupos=GRUPOS_A3.filter(([k])=>regs.some(r=>r.grupo===k));
  if(!grupos.length){host.append(NPUI.vazio({titulo:"Nada com esses filtros",texto:"Tire um filtro ou inicie o acompanhamento pela ficha do cliente.",acao:"Limpar filtros",onAcao:()=>{A3.f={escopo:"ativos",ciclo:false,mensal:false,pend:false,resp:"",fase:"",regua:""};render()}}));return host}
  const ab=gruposA3();
  for(const [k,l,tom] of grupos){const its=regs.filter(r=>r.grupo===k).sort((x,y)=>(x.prox?.data||"9999").localeCompare(y.prox?.data||"9999")||x.c.nome.localeCompare(y.c.nome));
    host.append(NPUI.grupo({id:k,titulo:l,n:its.length,tom,aberto:ab[k]!==false,onToggle:v=>{ab[k]=v;NPUI.pref.set("np-acomp-grupos",JSON.stringify(ab))},itens:its.map(linhaA3)}))}
  return host;
}
function filtrosA3(regs){
  const f=A3.f;const chips=[];const C=(o)=>{const c=NPUI.chip(o);chips.push(c);return c};const meu=meuColab();
  const ativos=regs.filter(r=>r.iniciado&&r.a.fase!=="encerrado");
  const esc=(k,l)=>C({label:l,on:f.escopo===k,grupo:"escopo",onclick:()=>{f.escopo=k;render()}});esc("ativos","Em acompanhamento");esc("encerrados","Encerrados");esc("todos","Todos os clientes");
  chips.push(NPUI.sepv());
  C({label:"Ciclo inicial",n:ativos.filter(r=>r.a.fase==="onboarding"||r.a.fase==="ciclo").length,on:f.ciclo,grupo:"attr",onclick:()=>{f.ciclo=!f.ciclo;if(f.ciclo)f.mensal=false;render()}});
  C({label:"Mensal",n:ativos.filter(r=>r.a.fase==="mensal").length,on:f.mensal,grupo:"attr",onclick:()=>{f.mensal=!f.mensal;if(f.mensal)f.ciclo=false;render()}});
  C({label:"Com pendência",n:ativos.filter(r=>r.pend.length).length,on:f.pend,grupo:"attr",onclick:()=>{f.pend=!f.pend;render()}}).classList.add("crit");
  if(meu)C({label:"Minhas",n:ativos.filter(r=>r.c.resp_estrategico_id===meu.id).length,on:f.resp==="eu",grupo:"attr",title:"Só os clientes em que sou o responsável estratégico",onclick:()=>{f.resp=f.resp==="eu"?"":"eu";render()}});
  const cont=new Map();for(const r of ativos){if(r.resp)cont.set(r.resp.id,(cont.get(r.resp.id)||0)+1)}
  const top=[...cont.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]).filter(id=>!(meu&&id===meu.id));
  if(top.length){chips.push(NPUI.sepv());for(const id of top){const co=(A.colab||[]).find(x=>x.id===id);if(co)C({label:NPUI.curto(co.nome),on:f.resp===id,grupo:"resp",onclick:()=>{f.resp=f.resp===id?"":id;render()}})}}
  const extras=[f.fase,f.regua,f.resp&&f.resp!=="eu"&&!top.includes(f.resp)].filter(Boolean).length;
  const mais=NPUI.chip({label:"Mais filtros",n:extras?`(${extras})`:null,on:extras>0,title:"Fase, responsável estratégico, régua",onclick:(e)=>NPUI.pop(e.currentTarget,()=>{
    const fFase=sel({"":"Todas as fases",...FASE_L},f.fase),fResp=sel({"":"Todos os responsáveis",...Object.fromEntries((A.colab||[]).filter(c=>c.ativo!==false).map(c=>[c.id,c.nome]))},f.resp==="eu"?(meu?.id||""):f.resp),fReg=sel({"":"Todas as réguas",...REGUA_L},f.regua);
    fFase.onchange=()=>{f.fase=fFase.value;render()};fResp.onchange=()=>{f.resp=fResp.value;render()};fReg.onchange=()=>{f.regua=fReg.value;render()};
    const L=(l,c)=>el("div",{},el("label",{},l),c);
    return [el("div",{class:"np-pop-form"},L("Fase",fFase),L("Responsável estratégico",fResp),L("Régua",fReg),
      el("div",{style:"display:flex;justify-content:space-between;gap:8px"},NPUI.btn("Limpar",{variante:"ghost",onclick:()=>{A3.f={escopo:"ativos",ciclo:false,mensal:false,pend:false,resp:"",fase:"",regua:""};NPUI.fecharPop();render()}}),NPUI.btn("Fechar",{onclick:()=>NPUI.fecharPop()})))]},{role:"dialog",label:"Mais filtros",alinhar:"dir",refoco:()=>$('#view-acompanhamento .np-chipf[aria-haspopup="dialog"]')})});
  mais.setAttribute("aria-haspopup","dialog");mais.setAttribute("aria-expanded","false");mais.querySelector(".n")?.setAttribute("aria-label",extras+" filtros extras ativos");
  return {chips,fixos:[mais]};
}
function renderAcompanhamentoV3(){
  const v=$("#view-acompanhamento");if(!v)return;v.replaceChildren();v.classList.add("np-v3");A3.obra=null;A3.painel=null;
  if(!A3.lista){carregarLista();v.append(NPUI.toolbar({resumo:NPUI.resumo([{n:"…",label:"carregando"}])}),NPUI.carregando(7));return}
  const regs=registrosA3();const ativos=regs.filter(r=>r.iniciado&&r.a.fase!=="encerrado");
  const nV=ativos.filter(r=>r.grupo==="vencida").length,nS=ativos.filter(r=>r.grupo==="semana").length,nSD=ativos.filter(r=>r.grupo==="sem_data").length,nP=ativos.reduce((s,r)=>s+r.pend.length,0),nM=ativos.filter(r=>r.a.fase==="mensal").length;
  const resumo=NPUI.resumo([{n:nV,label:"reuniões vencidas",tom:nV?"crit":"zero"},{n:nS,label:"esta semana",tom:nS?"att":"zero"},{n:nSD,label:"sem agendamento",tom:nSD?"att":"zero"},{n:nP,label:"pendências",tom:nP?"":"zero"},{n:nM,label:"no mensal"}]);
  const fl=filtrosA3(regs);
  v.append(NPUI.toolbar({resumo,filtros:fl.chips,filtrosFixos:fl.fixos,direita:[NPUI.btn("Clientes",{variante:"ghost",title:"Lista de clientes",onclick:()=>irPara("clientes")})]}));NPUI.reancorarPop();
  if(A3.erro&&/acompanhamento_pj|v_acompanhamento/.test(A3.erro))v.append(NPUI.faixaErro({texto:"Acompanhamento PJ indisponível neste ambiente: rode a migração 0104.",acao:"Tentar de novo",onAcao:()=>carregarLista(true)}));
  const obra=el("div",{class:"np-obra"});A3.obra=obra;const lista=filtrarA3(regs);const corpo=listaA3(lista);
  corpo.append(NPUI.rodape(`${lista.length} cliente${lista.length===1?"":"s"} com estes filtros`,[["late","reunião vencida"],["att","esta semana"]]));
  obra.append(corpo);v.append(obra);
  A3.painel=NPUI.painel({obra,label:"Acompanhamento do cliente",onClose:()=>{A3.aberta=null}});
  if(A3.aberta){if(regs.some(r=>r.c.id===A3.aberta))abrirPainelA3(A3.aberta,{silencioso:true});else A3.aberta=null}
}
/* painel: SEMPRE a partir do id → cliente atual de S.clientes + registro atual; as ações recebem esse `c` explicitamente */
function abrirPainelA3(cid,{origem,silencioso}={}){
  const c=(S.clientes||[]).find(x=>x.id===cid);if(!c){toast("Cliente não encontrado");return}
  A3.aberta=cid;const st=A.cache[cid];if(!st?.ok){A3.esperando=cid;carregar(cid);}
  const m=montarPainelA3(c);if(!m)return;
  A3.painel.abrir({id:cid,trilha:m.trilha,titulo:c.nome,corpo:m.corpo,pe:m.pe,origem:silencioso?null:origem});
}
/* conteúdo do painel a partir do cliente atual (S.clientes) e do registro atual — reutilizado na abertura e na atualização silenciosa */
/* seções do cliente (V3.1): usadas pelo painel transversal E pela aba Acompanhamento PJ da ficha (Fase 4B · A4) — mesmos dados, mesmas gravações */
function secoesA3(c){
  const cid=c.id;const st=A.cache[cid];
  const r=registrosA3().find(x=>x.c.id===cid);const a=r?.a||null;const edita=podeEditar()&&!readOnly();
  const prox=r?.prox;const pp=prox?NPUI.prazoTxt(prox.data):null;
  const props=NPUI.props([
    ["Fase",a?.fase?[FASE_L[a.fase]||a.fase,(a.fase==="onboarding"||a.fase==="ciclo")&&diaCiclo(a)!=null&&diaCiclo(a)>=0?el("small",{style:"margin-left:6px;color:var(--np-text-3)"},`dia ${diaCiclo(a)} de 45`):null]:el("span",{class:"np-sem"},"acompanhamento não iniciado")],
    ["Próxima reunião",pp?[pp.exata," ",el("span",{class:"np-marca "+(r.grupo==="vencida"?"crit":r.grupo==="semana"?"att":"")},prox.rotulo+" · "+pp.rel)]:el("span",{class:"np-sem"},a?"sem reunião agendada":"—"),"serif"],
    ["Responsável",r?.resp?NPUI.quem(r.resp.nome):el("span",{class:"np-sem"},"— ninguém —")],
    ["Direcionamento",c.direcionamento?"→ "+(DIREC_L[c.direcionamento]||c.direcionamento)+(c.direcionamento_em?" (em "+fmtD(diaISO(c.direcionamento_em))+")":""):el("span",{class:"np-sem"},"ainda não direcionado")],
    ["Régua",c.regua?REGUA_L[c.regua]:null],
    ["Acordos",a?(a.acordos_liberado?NPUI.marca("liberado em "+fmtD(diaISO(a.acordos_liberado_em||"")),"ok"):el("span",{class:"np-sem"},"aguarda a R1 + Raio-X")):null],
    ["Reserva",[el("span",{},"planejada: "+(c.projeto_reserva?RESERVA_L[c.projeto_reserva]:"não iniciada")),el("br"),el("span",{},"acumulada: "),c.reservaAcumulada?[el("b",{style:"font-family:var(--np-display)"},BRL(+c.reservaAcumulada)),el("small",{style:"margin-left:6px;color:var(--np-text-3)"},"informada pelo cliente")]:el("span",{class:"np-sem"},"não informada")]],
  ].filter(x=>x&&x[1]!=null));
  const passos=ETAPAS_PT.map(([k,label])=>{const d=k==="mensal"?diaISO(a?.proxima_reuniao):diaISO(a?.[k+"_data"]);const feita=k==="mensal"?(a?.fase==="mensal"||a?.fase==="encerrado"):!!a?.[k+"_feita"];return {label:k==="onb"?"Onboarding":label,data:d?fmtD(d):"—",feita,atual:a?a.etapa_atual===k:k==="onb"}});
  const obsCiclo=st?.ok&&!st.erro?(st.ac?.observacoes||null):null; /* observações só existem na linha completa (cache), não na view */
  const secCiclo=NPUI.secao("Ciclo de acompanhamento",NPUI.ciclo(passos),obsCiclo?el("div",{style:"margin-top:8px;white-space:pre-wrap;font-size:var(--np-fs-2)"},obsCiclo):null,!a?el("div",{class:"np-sem",style:"margin-top:8px"},"Defina a data do onboarding para começar."):null);
  const ds=st?.ok?st.dividas:null;
  const secRaio=NPUI.secao("Raio-X · dívidas",ds?NPUI.tabela([{k:"banco",label:"Banco"},{k:"tipo",label:"Tipo"},{k:"valor",label:"Valor",num:true,render:d=>d.valor!=null?BRL(+d.valor):null},{k:"atraso",label:"Atraso",render:d=>d.atraso_meses==null?null:d.atraso_meses===0?"em dia":d.atraso_meses+" m"},{k:"avalista",label:"Avalista",render:d=>d.avalista?(d.avalista_nome||"sim"):"não"},{k:"garantia",label:"Garantia",render:d=>d.garantia?(d.garantia_descricao||"sim"):"não"},...(edita?[{k:"acoes",label:"",render:d=>el("button",{type:"button",class:"lnk",onclick:()=>formDivida(c,d)},"editar")}]:[])],ds,{vazio:"Nenhuma dívida mapeada ainda (preenchida na R1; é o que libera Acordos).",label:"Dívidas do Raio-X"}):NPUI.carregando(2),
    ds&&ds.length?el("div",{class:"np-rodape",style:"padding:6px 0 0"},`${ds.length} dívida${ds.length===1?"":"s"} · ${BRL(ds.reduce((s,d)=>s+(+d.valor||0),0))} · ${ds.filter(d=>(d.atraso_meses||0)>0).length} em atraso`):null);
  const pend=(r?.pend||[]).slice().sort((x,y)=>(x.prazo||"9999").localeCompare(y.prazo||"9999"));
  const secPend=NPUI.secao("Pendências (tarefas do núcleo)",pend.length?NPUI.passos(pend.map(t=>{const p=NPUI.prazoTxt(t.prazo);const venc=t.prazo&&t.prazo<hojeISO();return {estado:venc?"crit":"",el:el("button",{type:"button",class:"lnk",style:"text-align:left",onclick:()=>{if(window.PP_TAREFAS?.abrir)PP_TAREFAS.abrir(t.id)}},t.titulo),sub:(t.prazo?p.exata+" · "+p.rel:"sem prazo")+(t.responsavel_nome?" · "+NPUI.curto(t.responsavel_nome):"")}})):el("div",{class:"np-sem"},"Nenhuma tarefa aberta do núcleo para este cliente."));
  const atas=st?.ok?st.atas:null;
  const secAtas=NPUI.secao("Atas",atas?(atas.length?NPUI.passos(atas.map(x=>({estado:"ok",el:el("span",{},el("b",{},TIPO_ATA[x.tipo]||x.tipo)," · ",fmtD(x.data),x.titulo?" · "+x.titulo:""),sub:[autoriaAta(x),x.link_pasta?el("a",{href:x.link_pasta,target:"_blank",rel:"noopener",style:"margin-left:8px"},"pasta"):null,x.link_gravacao?el("a",{href:x.link_gravacao,target:"_blank",rel:"noopener",style:"margin-left:8px"},"gravação"):null,podeAlterarAta(x)&&!readOnly()?el("button",{type:"button",class:"lnk",style:"margin-left:8px",onclick:()=>formAta(c,x)},"editar"):null]}))):el("div",{class:"np-sem"},"Nenhuma ata registrada.")):NPUI.carregando(2));
  /* Negociações do cliente (B2) — lidas pelo id do cliente no módulo de Negociações; cada uma só com os próprios valores (nenhuma soma global) */
  const secNeg=(()=>{const NG=window.PP_NEG;if(!NG?.podeVer||NG.podeVer()!==true)return null;const lista=NG.porCliente(cid);
    if(lista===null){const e=NG.estado?.();if(e&&!e.carregado&&!e.carregando&&!e.erro)NG.carregar?.();/* com erro não insiste: evita laço de recarga */return NPUI.secao("Negociações",e?.erro?el("div",{class:"np-sem"},"Negociações indisponíveis no momento."):NPUI.carregando(2))}
    const abertas=lista.filter(n=>n.etapa!=="concluido"),concl=lista.length-abertas.length;const nova=edita&&!readOnly()&&NG.nova?NPUI.btn("Nova negociação",{variante:"ghost",icone:"mais",onclick:()=>NG.nova(c)}):null;
    return NPUI.secao(`Negociações${abertas.length?" · "+abertas.length+" aberta"+(abertas.length===1?"":"s"):""}`,
      abertas.length?el("div",{class:"np-vinc-l"},abertas.map(n=>NG.linhaCompacta(n))):el("div",{class:"np-sem"},"Nenhuma negociação aberta para este cliente."),
      el("div",{class:"np-rodape",style:"padding:6px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"},concl?el("span",{},`${concl} concluída${concl===1?"":"s"}`):null,nova))})();
  const trilha=[el("span",{},"Clientes"),el("span",{class:"sep"}),el("span",{},"Acompanhamento PJ")];
  const editaAta=podeEditarAta()&&!readOnly();
  const pe=[editaAta?NPUI.btn("Registrar ata",{variante:"pri",onclick:()=>formAta(c,null)}):null,edita?NPUI.btn(a?"Atualizar ciclo":"Definir datas",{onclick:()=>formCiclo(c,a)}):null,
    (()=>{const m=NPUI.btn("Mais ações",{variante:"ghost",onclick:(e)=>NPUI.pop(e.currentTarget,[edita?{label:"Criar tarefas do ciclo",onclick:()=>criarTarefasCiclo(c,a)}:null,edita?{label:"Incluir dívida no Raio-X…",onclick:()=>formDivida(c,null)}:null,{label:"Abrir ficha do cliente",onclick:()=>{S.tab="clientes";S.sel=c.id;S.sub="acompanhamento";try{localStorage.setItem("pp-tab","clientes")}catch(_){}render()}}].filter(Boolean),{label:"Mais ações",alinhar:"dir"})});m.setAttribute("aria-haspopup","menu");m.setAttribute("aria-expanded","false");return m})()];
  return {props,secCiclo,secNeg,secRaio,secPend,secAtas,trilha,pe,a,edita,editaAta,st,r};
}
/* autoria (autor_id = colaboradores.id) e edição (updated_by = perfis.id, via colaboradores.perfil_id) — só leitura dos campos existentes */
function autoriaAta(x){const autor=A.colab.find(k=>k.id===x.autor_id)?.nome;const partes=[];if(autor)partes.push("por "+NPUI.curto(autor));
  const editada=x.updated_at&&x.created_at&&(new Date(x.updated_at)-new Date(x.created_at))>60e3;if(editada){const ed=A.colab.find(k=>k.perfil_id===x.updated_by)?.nome;partes.push("editada em "+fmtD(String(x.updated_at).slice(0,10))+(ed&&ed!==autor?" por "+NPUI.curto(ed):""))}return partes.join(" · ")}
function montarPainelA3(c){const s=secoesA3(c);return {trilha:s.trilha,corpo:[s.props,s.secCiclo,s.secNeg,s.secRaio,s.secPend,s.secAtas],pe:s.pe}}
/* Fase 4B · A4 — aba Acompanhamento PJ da ficha com a casca V3.1: reutiliza secoesA3 (ciclo, Raio-X, pendências, atas) e as MESMAS ações
   (formAta, formCiclo, criarTarefasCiclo, formDivida); o card do Raio-X do formulário (ficha.js) e os hooks de fluxo/proteção continuam. V2 intacta. */
function renderAbaV3(c,host,ind){
  const st=A.cache[c.id];if(!st?.ok)carregar(c.id);
  if(!A3.lista&&!A3.carregando)carregarLista();
  if(A3.erro&&/acompanhamento_pj|v_acompanhamento/.test(A3.erro))host.append(NPUI.faixaErro({texto:"Acompanhamento PJ indisponível neste ambiente: rode a migração 0104.",acao:"Tentar de novo",onAcao:()=>carregarLista(true)}));
  if(!st?.ok||!A3.lista){host.append(el("div",{class:"np-v3-aba"},NPUI.carregando(4)));return}
  const s=secoesA3(c);const edita=s.edita;
  host.append(el("div",{class:"np-v3-aba"},s.props,s.secCiclo));
  if(window.PP_FICHA?.cardRaioX)window.PP_FICHA.cardRaioX(c,host,ind);
  const acoes=el("div",{class:"np-v3-aba-acoes"},s.editaAta?NPUI.btn("Registrar ata",{variante:"pri",onclick:()=>formAta(c,null)}):null,edita?NPUI.btn(s.a?"Atualizar ciclo":"Definir datas",{onclick:()=>formCiclo(c,s.a)}):null,
    edita?NPUI.btn("Criar tarefas do ciclo",{variante:"ghost",onclick:()=>criarTarefasCiclo(c,s.a)}):null,edita?NPUI.btn("Incluir dívida no Raio-X…",{variante:"ghost",onclick:()=>formDivida(c,null)}):null,
    podeVerTransversal()?NPUI.btn("Ver na carteira",{variante:"ghost",title:"Abre este cliente na visão transversal do Acompanhamento PJ",onclick:()=>window.PP_ACOMP.abrir(c.id)}):null);
  host.append(el("div",{class:"np-v3-aba"},s.secRaio,s.secPend,s.secAtas,acoes));
}
/* rota #acompanhamento: só com a casca V3.1 e permissão; fora disso, volta para Clientes (ou Hoje) — inclusive quando aberta por hash/URL */
{const _r=render;render=function(){_r();const v=$("#view-acompanhamento");if(!v)return;
  if(S.tab==="acompanhamento"&&!(acompV3()&&podeVerTransversal())){S.tab=(typeof PP.temAcesso==="function"&&PP.temAcesso("clientes"))?"clientes":"painel";try{localStorage.setItem("pp-tab",S.tab)}catch(_){}v.hidden=true;setTimeout(()=>render(),0);return}
  v.hidden=S.tab!=="acompanhamento";if(S.tab!=="acompanhamento")return;
  if(A3.esperando&&A3.obra&&A3.painel&&A3.aberta===A3.esperando&&A.cache[A3.esperando]?.ok&&A3.lista){const c=(S.clientes||[]).find(x=>x.id===A3.esperando);A3.esperando=null;const m=c&&montarPainelA3(c);if(m){A3.painel.atualizar({corpo:m.corpo,pe:m.pe});return}}
  renderAcompanhamentoV3()}}
const invalidarLista=()=>{A3.lista=null};
window.__PP_LOGIN?.then?.(()=>{try{if(typeof equipe==="function"&&equipe()){const ch=SB.channel("acomp-pj");for(const t of ["acompanhamento_pj","atas_reuniao","dividas_raio_x"])ch.on("postgres_changes",{event:"*",schema:"public",table:t},()=>{invalidarLista();if(S.tab==="acompanhamento")render()});ch.subscribe()}}catch(_){}});
window.PP_ACOMP={invalidar,carregar,filtro:(f={})=>{A3.f={escopo:"ativos",ciclo:false,mensal:false,pend:false,resp:"",fase:"",regua:"",...f};render()},filtroAtual:()=>({...A3.f}),registros:()=>podeVerTransversal()?registrosA3():[],podeVer:podeVerTransversal,
  estado:()=>({carregado:!!A3.lista,carregando:A3.carregando,erro:A3.erro,vazio:!!A3.lista&&!A3.lista.length,esperando:A3.esperando,aberta:A3.aberta,lista:!!A3.lista,cache:Object.fromEntries(Object.entries(A.cache).map(([k,v])=>[k,{ok:!!v.ok,carregando:!!v.carregando,erro:v.erro||null,dividas:v.dividas?.length,atas:v.atas?.length}]))}),
  /* ---- contrato público (Fase 4B) — falha-fechado ---- */
  carregarLista:()=>{if(!podeVerTransversal())return false;carregarLista();return true},
  // null = sem permissão ou lista ainda não carregada; {iniciado:false} = cliente visível sem acompanhamento; registro completo caso contrário
  porCliente:cid=>{if(!podeVerTransversal()||!A3.lista||!cid)return null;const r=registrosA3().find(x=>x.c.id===cid);return r||null},
  // marcos do ciclo com data gravada (previstos/realizados) — só leitura, para a Agenda; nunca cria nada
  marcos:()=>{if(!podeVerTransversal()||!A3.lista)return null;const out=[];for(const a of A3.lista){const c=(S.clientes||[]).find(x=>x.id===a.cliente_id);if(!c||!a.fase||a.fase==="encerrado")continue;
      for(const [k,l] of [["onb","Onboarding"],["r1","R1"],["r2","R2"],["r3","R3"]]){const d=diaISO(a[k+"_data"]);if(d)out.push({cliente_id:c.id,cliente_nome:c.nome,chave:k,rotulo:l,data:d,realizada:!!a[k+"_feita"],responsavel_id:c.resp_estrategico_id||null})}
      if(a.proxima_reuniao)out.push({cliente_id:c.id,cliente_nome:c.nome,chave:"mensal",rotulo:"Mensal",data:diaISO(a.proxima_reuniao),realizada:false,responsavel_id:c.resp_estrategico_id||null})}
    return out},
  /* bloco cruzado "Acompanhamento PJ" (Fase 4B) para os painéis de Negociações e Tarefas — só leitura, só dados gravados; null sem permissão/V3.1 */
  bloco:(cid,{titulo="Acompanhamento PJ"}={})=>{if(!podeVerTransversal()||!window.NPUI||!cid)return null;const AC=window.PP_ACOMP;const r=AC.porCliente(cid);
    if(r===null){const e=AC.estado();if(!e.carregado&&!e.carregando&&!e.erro)carregarLista();/* com erro não insiste: evita laço de recarga */
      return NPUI.secao(titulo,e.erro?el("div",{class:"np-sem"},"Acompanhamento indisponível neste ambiente."):NPUI.carregando(2))}
    const abrir=NPUI.btn("Abrir acompanhamento",{variante:"ghost",onclick:()=>AC.abrir(cid)});
    if(!r.iniciado)return NPUI.secao(titulo,el("div",{class:"np-sem"},"Acompanhamento não iniciado para este cliente."),el("div",{style:"margin-top:6px"},abrir));
    const a=r.a;const FASE={onboarding:"Onboarding",ciclo:"Ciclo inicial (45 dias)",mensal:"Acompanhamento mensal",encerrado:"Encerrado"};const pp=r.prox?NPUI.prazoTxt(r.prox.data):null;
    const kv=NPUI.props([["Fase",FASE[a.fase]||a.fase],["Próxima reunião",pp?[pp.exata," ",el("span",{class:"np-marca "+(r.grupo==="vencida"?"crit":r.grupo==="semana"?"att":"")},r.prox.rotulo+" · prevista · "+pp.rel)]:el("span",{class:"np-sem"},"sem data prevista"),"serif"],
      ["Acordos",a.acordos_liberado?NPUI.marca("liberado em "+fmtD((a.acordos_liberado_em||"").slice(0,10)),"ok"):el("span",{class:"np-sem"},"aguarda a R1 + Raio-X")],["Resp. estratégico",r.resp?NPUI.quem(r.resp.nome):el("span",{class:"np-sem"},"— ninguém —")],r.pend.length?["Pendências",`${r.pend.length} tarefa${r.pend.length===1?" aberta":"s abertas"} do núcleo`]:null].filter(Boolean));
    return NPUI.secao(titulo,kv,el("div",{style:"margin-top:6px"},abrir))},
  abrir:cid=>{if(!podeVerTransversal())return false;const c=(S.clientes||[]).find(x=>x.id===cid);if(!c)return false;
    if(!acompV3()){S.tab="clientes";S.sel=cid;S.sub="acompanhamento";try{localStorage.setItem("pp-tab","clientes")}catch(_){}render();return true}
    const jaNaAba=S.tab==="acompanhamento";A3.aberta=cid;S.tab="acompanhamento";try{localStorage.setItem("pp-tab","acompanhamento")}catch(_){}
    if(jaNaAba&&A3.painel&&A3.lista){abrirPainelA3(cid);return true}render();return true}};
})();
