/* Meu painel — tela inicial da equipe: o que vence (minhas tarefas / equipe), carteira, leads e atividade recente.
   Lê v_prazos (tarefas + processos + negociações), v_tarefas, v_leads (resumo), tarefa_eventos e os dados já carregados (S.clientes/S.contratos). */
(()=>{
"use strict";
const D={ok:false,carregando:false,prazos:[],tarefas:[],colab:[],eventos:[],leads:null,escopo:"minhas",cal:{ref:null,chave:null,agenda:[],carregando:false,dia:null},foco:{dia:null,modo:"dia"}};
try{D.escopo=localStorage.getItem("pp-painel-escopo")||"minhas"}catch(_){}
const meuColab=()=>D.colab.find(c=>c.perfil_id===PP.perfil?.id);
/* contagem da lateral enquanto Tarefas ainda não foi aberta: mesmas tarefas minhas que vencem hoje, lidas dos prazos já carregados pela Home */
window.PP_HOJE_CONT=()=>{const m=meuColab();return D.ok&&m?D.prazos.filter(z=>z.origem==="tarefa"&&z.responsavel_id===m.id&&z.faixa==="hoje").length:null};
const fmtDT=v=>{if(!v)return"";const d=new Date(v);return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})+" "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
/* O prazo do processo que repete uma tarefa aberta do mesmo processo, na mesma data, não entra: a linha que se resolve é a tarefa.
   A view v_prazos já faz isso (0140); este filtro cobre o banco que ainda não recebeu a migration. */
function semProcessoRepetido(l){const k=new Set(l.filter(z=>z.origem==="tarefa"&&z.processo_id).map(z=>z.processo_id+"|"+z.prazo));return l.filter(z=>!(z.origem==="processo"&&k.has((z.processo_id||z.id)+"|"+z.prazo)))}
async function carregar(quieto){
  if(D.carregando)return;D.carregando=true;
  try{
    const [p,t,c,e,l,tk]=await Promise.all([
      npTodas(()=>SB.from("v_prazos").select("*").order("prazo").order("id")),
      SB.from("v_tarefas").select("id,titulo,status,prazo,prazo_fatal,responsavel_id,responsavel_nome,cliente_nome,faixa,created_by").in("status",["aberta","em_andamento"]),
      SB.from("colaboradores").select("id,perfil_id,nome,nucleo,ativo"),
      SB.from("tarefa_eventos").select("*").order("criado_em",{ascending:false}).limit(80),
      Promise.resolve({data:null,error:{message:"comercial fora do sistema (25/11/2026)"}}), // leads saíram do sistema jurídico
      SB.from("v_tickets").select("*")]);
    if(p.error)throw p.error;
    D.prazos=semProcessoRepetido(p.data||[]);D.tarefas=t.data||[];D.colab=c.data||[];D.eventos=e.data||[];D.leads=l.error?null:(l.data||[]);D.tickets=tk?.data||[];D.ok=true;D.erro=null;
  }catch(err){console.warn("painel",err);D.erro=Date.now();toast("Não foi possível carregar o painel")}
  finally{D.carregando=false}
  if(!quieto&&S.tab==="painel")render();
}
function garantir(){if(!D.ok&&!D.carregando)carregar();return D.ok}
const EVENTO={criada:"abriu",reatribuida:"passou",prazo_alterado:"adiou o prazo de",status:"mudou o status de",concluida:"concluiu",reaberta:"reabriu",cancelada:"cancelou",comentario:"comentou em",editada:"editou"};
function cardPrazos(lista,titulo,vazio){
  const sem=f=>f==="atrasada"||f==="hoje"?"var(--crit)":f==="d7"?"var(--warn)":"var(--ok)";
  const abrir=z=>{if(z.origem==="tarefa"){window.PP_TAREFAS?.abrir(z.id);return}if(z.cliente_id){try{history.pushState(null,"","#clientes/"+encodeURIComponent(z.cliente_id)+"/"+(z.origem==="processo"?"processos":"negociacoes"))}catch(_){}if(aplicarHash())render()}};
  const quando=z=>z.faixa==="atrasada"?`${-z.dias_para_prazo}d atrás`:z.faixa==="hoje"?"hoje":z.dias_para_prazo===1?"amanhã":fmtD(parseD(z.prazo));
  return el("div",{class:"card"},el("div",{class:"section-h",style:"padding:14px 18px;border-bottom:1px solid var(--line)"},el("h2",{},titulo),el("span",{class:"note"},`${lista.length}`)),
    lista.length?el("div",{class:"list"},lista.slice(0,12).map(z=>el("button",{class:"row",onclick:()=>abrir(z)},
      el("div",{style:"display:flex;gap:10px;align-items:flex-start;min-width:0"},el("i",{style:`width:9px;height:9px;border-radius:50%;flex:none;margin-top:7px;background:${sem(z.faixa)}`}),
        el("div",{style:"min-width:0"},el("div",{class:"n"},z.descricao,z.prazo_fatal?el("span",{class:"pill e3",style:"margin-left:8px"},"fatal"):null),el("div",{class:"s"},[z.cliente_nome,z.responsavel_nome,z.origem==="processo"?"processo":z.origem==="negociacao"?"negociação":null].filter(Boolean).join(" · ")))),
      el("span",{class:"note num",style:"white-space:nowrap"},quando(z))))):el("div",{class:"empty"},vazio),
    lista.length>12?el("div",{class:"tbl-foot"},`+ ${lista.length-12} — ver em Tarefas e prazos`):null);
}
/* ---------- mini calendário do mês (prazos + compromissos) ---------- */
const isoD=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const addDia=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const hojeD=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
async function carregarAgendaMes(ini,fim,quieto){
  const chave=isoD(ini);if(D.cal.chave===chave||D.cal.carregando)return;D.cal.carregando=true;
  /* "reservado" (0163) diz ao cronômetro do compromisso para não levar o título ao lançamento de horas; se a coluna ainda não existir, a leitura segue sem ela */
  try{const CAMPOS="id,titulo,inicio,fim,dia_inteiro,colaborador_id,colaborador_nome,cliente_nome,tipo,origem,tarefa_id,lead_id,link";
    const ler=c=>SB.from("v_agenda").select(c).gte("inicio",ini.toISOString()).lt("inicio",fim.toISOString()).eq("cancelado",false).order("inicio");
    let {data,error}=await ler(CAMPOS+",reservado");if(error)({data,error}=await ler(CAMPOS));
    if(error)throw error;D.cal.agenda=data||[];D.cal.chave=chave}
  catch(e){console.warn("painel agenda",e)}finally{D.cal.carregando=false}
  if(!quieto&&S.tab==="painel")render();
}
/* itens (prazos + compromissos) por dia — base do "O que fazer" e do calendário */
/* Espelho de prazo fatal na Agenda: a tarefa fatal sem horário cria um evento de dia inteiro "PRAZO FATAL: título — cliente" (0047).
   Na Home vale a própria tarefa, que se abre, se conclui e traz a marca de fatal; o evento só entra quando a tarefa não está na lista (04/12/2026). */
const espelhoDeTarefa=(e,ids)=>e.origem==="tarefa"&&e.tipo==="prazo"&&!!e.tarefa_id&&ids.has(e.tarefa_id);
const idsTarefas=prazos=>new Set(prazos.filter(z=>z.origem==="tarefa").map(z=>z.id));
function itensPorDia(prazos,meu){
  const hoje=isoD(hojeD());const idsT=idsTarefas(prazos);const comEvento=new Set(D.cal.agenda.filter(e=>e.tarefa_id&&!espelhoDeTarefa(e,idsT)).map(e=>e.tarefa_id));
  const evs=D.cal.agenda.filter(e=>!espelhoDeTarefa(e,idsT)&&(D.escopo==="equipe"?true:(!meu||e.colaborador_id===meu.id||!e.colaborador_id)));
  const porDia={};const add=(k,item)=>{(porDia[k]=porDia[k]||[]).push(item)};
  prazos.filter(z=>z.prazo&&!(z.origem==="tarefa"&&comEvento.has(z.id))).forEach(z=>add(z.prazo,{k:"prazo",z,titulo:z.descricao,sub:[z.cliente_nome,z.responsavel_nome].filter(Boolean).join(" · "),atrasada:z.faixa==="atrasada",fatal:z.prazo_fatal,dia:z.prazo}));
  evs.forEach(e=>{const s0=new Date(e.inicio);add(isoD(s0),{k:"evento",e,titulo:e.titulo,hora:e.dia_inteiro?null:String(s0.getHours()).padStart(2,"0")+":"+String(s0.getMinutes()).padStart(2,"0"),sub:[e.colaborador_nome,e.cliente_nome].filter(Boolean).join(" · "),atrasada:e.tipo==="prazo"&&isoD(s0)<hoje,fatal:e.tipo==="prazo",dia:isoD(s0)})});
  return porDia;
}
function abrirItemDia(i){if(i.k==="prazo"){const z=i.z;if(z.origem==="tarefa"){window.PP_TAREFAS?.abrir(z.id);return}if(z.cliente_id){try{history.pushState(null,"","#clientes/"+encodeURIComponent(z.cliente_id)+"/"+(z.origem==="processo"?"processos":"negociacoes"))}catch(_){}if(aplicarHash())render()}return}
  const e=i.e;if(e.origem==="tarefa"&&e.tarefa_id){window.PP_TAREFAS?.abrir(e.tarefa_id);return}if(e.lead_id){location.hash="#leads/"+e.lead_id;return}window.PP_AGENDA?.ir(new Date(e.inicio),"dia")}
const linhaItem=(i,{comDia=false}={})=>el("button",{class:"row",onclick:()=>abrirItemDia(i)},
  el("div",{style:"display:flex;gap:10px;align-items:flex-start;min-width:0"},el("i",{style:`width:9px;height:9px;border-radius:50%;flex:none;margin-top:7px;background:${i.atrasada||i.fatal?"var(--crit)":i.k==="evento"?"var(--info)":"var(--warn)"}`}),
    el("div",{style:"min-width:0"},el("div",{class:"n"},i.hora?el("b",{},i.hora+" "):null,i.titulo,i.fatal?el("span",{class:"pill e3",style:"margin-left:8px"},"fatal"):null,i.atrasada?el("span",{class:"pill e3",style:"margin-left:8px"},"atrasado"):null),i.sub?el("div",{class:"s"},i.sub):null)),
  comDia?el("span",{class:"note num",style:"white-space:nowrap"},i.dia.slice(8,10)+"/"+i.dia.slice(5,7)):null);
/* "O que fazer": hoje (com atrasados), ‹ › dia a dia, e visão da semana e do mês */
function cardFazer(prazos,meu){
  const hoje=isoD(hojeD());if(!D.foco.dia)D.foco.dia=hoje;const f=D.foco;const dsel=parseD(f.dia);
  // o calendário/agenda carregada acompanha o mês em foco
  if(!D.cal.ref||D.cal.ref.getMonth()!==dsel.getMonth()||D.cal.ref.getFullYear()!==dsel.getFullYear()){D.cal.ref=new Date(dsel.getFullYear(),dsel.getMonth(),1);D.cal.chave=null}
  const porDia=itensPorDia(prazos,meu);const ord=l=>[...l].sort((a,b)=>(a.atrasada?0:1)-(b.atrasada?0:1)||((a.hora||"99")<(b.hora||"99")?-1:1));
  const seg=(()=>{const x=new Date(dsel);x.setDate(x.getDate()-((x.getDay()+6)%7));return x})();
  const semDias=[...Array(7)].map((_,i)=>isoD(addDia(seg,i)));const mesK=f.dia.slice(0,7);
  const atrasados=Object.entries(porDia).filter(([k])=>k<hoje).flatMap(([,l])=>l.filter(i=>i.atrasada));
  const passo=f.modo==="dia"?1:f.modo==="semana"?7:0;
  const mover=n=>{const d=parseD(f.dia);if(f.modo==="mes")d.setMonth(d.getMonth()+n);else d.setDate(d.getDate()+n*passo);f.dia=isoD(d);render()};
  const tituloFoco=f.modo==="dia"?(f.dia===hoje?"Hoje":f.dia===isoD(addDia(hojeD(),1))?"Amanhã":f.dia===isoD(addDia(hojeD(),-1))?"Ontem":dsel.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}).replace(/^./,c=>c.toUpperCase()))
    :f.modo==="semana"?`Semana de ${seg.getDate()}/${String(seg.getMonth()+1).padStart(2,"0")} a ${addDia(seg,6).getDate()}/${String(addDia(seg,6).getMonth()+1).padStart(2,"0")}`
    :dsel.toLocaleDateString("pt-BR",{month:"long",year:"numeric"}).replace(/^./,c=>c.toUpperCase());
  const sub=f.modo==="dia"&&f.dia===hoje?dsel.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}):"";
  const modos=el("div",{class:"tabs",style:"font-size:12px"},[["dia","Dia"],["semana","Semana"],["mes","Mês"]].map(([k,l])=>el("button",{class:"tab","aria-selected":String(f.modo===k),onclick:()=>{f.modo=k;render()}},l)));
  const nav=el("div",{style:"display:flex;align-items:center;gap:4px"},el("button",{class:"btn sm",title:"Anterior",onclick:()=>mover(-1)},"‹"),el("button",{class:"btn sm",onclick:()=>{f.dia=hoje;render()}},"Hoje"),el("button",{class:"btn sm",title:"Próximo",onclick:()=>mover(1)},"›"));
  const card=el("div",{class:"card"},el("div",{class:"section-h",style:"padding:14px 18px;border-bottom:1px solid var(--line);flex-wrap:wrap;gap:8px"},el("div",{},el("h2",{},tituloFoco),sub?el("div",{class:"note"},sub):null),el("div",{class:"actions",style:"gap:8px"},modos,nav)));
  const bloco=(titulo,lista,vazio,opts)=>{const b=el("div",{});b.append(el("div",{class:"eyebrow",style:"padding:10px 18px 0"},titulo+(lista.length?" · "+lista.length:"")));b.append(lista.length?el("div",{class:"list"},lista.map(i=>linhaItem(i,opts))):el("div",{class:"empty",style:"padding:10px 18px"},vazio));return b};
  if(f.modo==="dia"){
    if(f.dia===hoje&&atrasados.length)card.append(bloco("Atrasados — resolver primeiro",ord(atrasados),"",{comDia:true}));
    card.append(bloco(f.dia===hoje?"Para hoje":"Neste dia",ord(porDia[f.dia]||[]),f.dia===hoje?"Nada vence hoje. Bom momento para adiantar a semana.":"Nada neste dia."));
    const prox=[1,2,3].map(n=>isoD(addDia(dsel,n))).flatMap(k=>porDia[k]||[]);
    if(f.dia===hoje&&prox.length)card.append(bloco("Próximos 3 dias",ord(prox),"",{comDia:true}));
  }else if(f.modo==="semana"){
    if(semDias.includes(hoje)&&atrasados.length)card.append(bloco("Atrasados",ord(atrasados),"",{comDia:true}));
    semDias.forEach(k=>{const l=porDia[k]||[];const d=parseD(k);const lbl=d.toLocaleDateString("pt-BR",{weekday:"short",day:"numeric"}).replace(".","")+(k===hoje?" · hoje":"");if(l.length||k===hoje)card.append(bloco(lbl,ord(l),"Nada."))});
    const tot=semDias.flatMap(k=>porDia[k]||[]).length;if(!tot)card.append(el("div",{class:"empty"},"Nada nesta semana."));
  }else{
    const dias=Object.keys(porDia).filter(k=>k.slice(0,7)===mesK).sort();const tot=dias.flatMap(k=>porDia[k]).length;
    card.append(el("div",{class:"note",style:"padding:10px 18px 0"},`${tot} item(ns) no mês · ${dias.length} dia(s) com algo marcado`));
    dias.forEach(k=>{const d=parseD(k);card.append(bloco(d.toLocaleDateString("pt-BR",{weekday:"short",day:"numeric"}).replace(".","")+(k===hoje?" · hoje":""),ord(porDia[k]),"",))});
    if(!tot)card.append(el("div",{class:"empty"},"Nada marcado neste mês."));
  }
  return card;
}
function cardCalendario(prazos,meu){
  if(!D.cal.ref){const h=hojeD();D.cal.ref=new Date(h.getFullYear(),h.getMonth(),1)}
  const ref=D.cal.ref,hoje=isoD(hojeD());
  const ini=(()=>{const x=new Date(ref);const dow=(x.getDay()+6)%7;x.setDate(x.getDate()-dow);return x})(),fim=addDia(ini,42);
  carregarAgendaMes(ini,fim);
  const idsT=idsTarefas(prazos);const comEvento=new Set(D.cal.agenda.filter(e=>e.tarefa_id&&!espelhoDeTarefa(e,idsT)).map(e=>e.tarefa_id));
  const evs=D.cal.agenda.filter(e=>!espelhoDeTarefa(e,idsT)&&(D.escopo==="equipe"?true:(!meu||e.colaborador_id===meu.id||!e.colaborador_id)));
  const porDia={};const add=(k,item)=>{(porDia[k]=porDia[k]||[]).push(item)};
  prazos.filter(z=>z.prazo&&!(z.origem==="tarefa"&&comEvento.has(z.id))).forEach(z=>add(z.prazo,{k:"prazo",z,titulo:z.descricao,sub:[z.cliente_nome,z.responsavel_nome].filter(Boolean).join(" · "),atrasada:z.faixa==="atrasada",fatal:z.prazo_fatal}));
  evs.forEach(e=>{const s=new Date(e.inicio);add(isoD(s),{k:"evento",e,titulo:e.titulo,hora:e.dia_inteiro?null:String(s.getHours()).padStart(2,"0")+":"+String(s.getMinutes()).padStart(2,"0"),sub:[e.colaborador_nome,e.cliente_nome].filter(Boolean).join(" · "),atrasada:e.tipo==="prazo"&&isoD(s)<hoje,fatal:e.tipo==="prazo"})});
  const nav=el("div",{style:"display:flex;align-items:center;gap:4px"},el("button",{class:"btn sm",onclick:()=>{D.cal.ref=new Date(ref.getFullYear(),ref.getMonth()-1,1);D.cal.dia=null;render()}},"‹"),el("button",{class:"btn sm",onclick:()=>{const h=hojeD();D.cal.ref=new Date(h.getFullYear(),h.getMonth(),1);D.cal.dia=hoje;render()}},"Hoje"),el("button",{class:"btn sm",onclick:()=>{D.cal.ref=new Date(ref.getFullYear(),ref.getMonth()+1,1);D.cal.dia=null;render()}},"›"));
  const g=el("div",{class:"mc-grade"});["S","T","Q","Q","S","S","D"].forEach(d=>g.append(el("div",{class:"mc-h"},d)));
  for(let d=new Date(ini);d<fim;d=addDia(d,1)){const k=isoD(d),lista=porDia[k]||[];const crit=lista.some(i=>i.atrasada||i.fatal),prazo=lista.some(i=>i.k==="prazo"||i.e?.tipo==="prazo");
    const cel=el("button",{class:"mc-d"+(d.getMonth()!==ref.getMonth()?" fora":"")+(k===hoje?" hoje":"")+(D.cal.dia===k?" sel":""),onclick:()=>{D.cal.dia=D.cal.dia===k?null:k;D.foco.dia=k;D.foco.modo="dia";render()},title:lista.length?lista.length+" item(ns)":""},
      el("span",{class:"mc-n"},String(d.getDate())),lista.length?el("span",{class:"mc-b "+(crit?"crit":prazo?"warn":"info")},String(lista.length)):null);g.append(cel)}
  const noMes=Object.entries(porDia).filter(([k])=>k.slice(0,7)===isoD(ref).slice(0,7)).flatMap(([,l])=>l);
  const seg=(()=>{const h=hojeD();const x=new Date(h);x.setDate(x.getDate()-((x.getDay()+6)%7));return x})(),semIni=isoD(seg),semFim=isoD(addDia(seg,7));
  const semana=Object.entries(porDia).filter(([k])=>k>=semIni&&k<semFim).flatMap(([,l])=>l);
  const resumo=el("div",{class:"note",style:"margin-top:6px"},`Esta semana: ${semana.length} item(ns)${semana.filter(i=>i.atrasada).length?" · "+semana.filter(i=>i.atrasada).length+" atrasado(s)":""} · No mês: ${noMes.length}`);
  const abrirItem=i=>{if(i.k==="prazo"){const z=i.z;if(z.origem==="tarefa"){window.PP_TAREFAS?.abrir(z.id);return}if(z.cliente_id){try{history.pushState(null,"","#clientes/"+encodeURIComponent(z.cliente_id)+"/"+(z.origem==="processo"?"processos":"negociacoes"))}catch(_){}if(aplicarHash())render()}return}
    const e=i.e;if(e.origem==="tarefa"&&e.tarefa_id){window.PP_TAREFAS?.abrir(e.tarefa_id);return}if(e.lead_id){location.hash="#leads/"+e.lead_id;return}window.PP_AGENDA?.ir(new Date(e.inicio),"dia")};
  let detalhe=null;
  if(D.cal.dia){const lista=(porDia[D.cal.dia]||[]).sort((a,b)=>(a.hora||"")<(b.hora||"")?-1:1);const d=parseD(D.cal.dia);
    detalhe=el("div",{style:"margin-top:8px;border-top:1px solid var(--line);padding-top:8px"},el("div",{style:"display:flex;justify-content:space-between;align-items:center;gap:8px"},el("b",{style:"font-size:13px"},d.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})),el("button",{class:"btn sm",onclick:()=>window.PP_AGENDA?.ir(d,"dia")},"Abrir o dia")),
      lista.length?el("div",{class:"list",style:"margin-top:4px"},lista.map(i=>el("button",{class:"row",style:"padding:6px 4px",onclick:()=>abrirItem(i)},el("div",{style:"min-width:0"},el("div",{class:"n",style:"font-size:13px"},i.hora?el("b",{},i.hora+" "):null,i.titulo,i.fatal?el("span",{class:"pill e3",style:"margin-left:6px"},"fatal"):null,i.atrasada?el("span",{class:"pill e3",style:"margin-left:6px"},"atrasado"):null),i.sub?el("div",{class:"s"},i.sub):null)))):el("div",{class:"note",style:"margin-top:4px"},"Nada neste dia."))}
  return el("section",{class:"card section mc"},el("div",{class:"section-h"},el("div",{},el("h2",{},ref.toLocaleDateString("pt-BR",{month:"long",year:"numeric"}).replace(/^./,c=>c.toUpperCase())),el("div",{class:"note"},D.escopo==="equipe"?"prazos e compromissos da equipe":"seus prazos e compromissos")),el("div",{class:"actions"},nav,el("button",{class:"btn sm",onclick:()=>window.PP_AGENDA?.ir(ref,"mes")},"Agenda completa"))),g,resumo,detalhe);
}
document.head.append(el("style",{},`.mc-grade{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-top:8px}.mc-h{text-align:center;font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);padding:2px 0}
.mc-d{position:relative;border:0;background:none;font:inherit;color:var(--fg);height:40px;border-radius:8px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}.mc-d:hover{background:var(--surface-2)}.mc-d.fora{opacity:.35}.mc-d.sel{background:var(--surface-2);box-shadow:inset 0 0 0 1.5px var(--line)}
.mc-n{font-size:12.5px;line-height:1}.mc-d.hoje .mc-n{background:var(--btn-primary);color:#fff;border-radius:999px;width:22px;line-height:22px;text-align:center}
.mc-b{font-size:9.5px;line-height:14px;min-width:14px;padding:0 4px;border-radius:999px;color:#fff;background:var(--info)}.mc-b.warn{background:var(--warn)}.mc-b.crit{background:var(--crit)}`));
/* ---------- "Agora": cronômetro rodando, publicações pendentes, faturamento em análise, horas da semana (beta) ---------- */
const AG={ok:false,cron:null,pub:null,sf:null,horas:null,t:null};
async function carregarAgora(meu,quieto){
  if(AG.ok)return;AG.ok=true;
  const temJur=PP.temAcesso?.("processos")??true,temFin=PP.perfil?.papel==="admin"||(PP.perfil?.acessos||[]).includes("financeiro");
  const d=new Date();const dow=(d.getDay()+6)%7;d.setDate(d.getDate()-dow);const ini=d.toISOString().slice(0,10);
  const [c,p,f,h]=await Promise.all([
    meu?SB.from("ts_cronometros").select("*").eq("colaborador_id",meu.id).maybeSingle():{data:null},
    temJur?SB.from("v_publicacoes").select("id,dias_para_tratar",{count:"exact"}).is("providencia",null).eq("ignorada",false).eq("monitoramento",false).limit(500):{data:null,count:null},
    temFin?SB.from("solicitacoes_faturamento").select("id,valor_total").eq("status","em_analise"):{data:null},
    meu?SB.from("apontamentos_horas").select("horas").eq("colaborador_id",meu.id).gte("data",ini):{data:null}]);
  AG.cron=c.data||null;AG.pub=p.count==null?null:{total:p.count,vencidas:(p.data||[]).filter(x=>x.dias_para_tratar!=null&&x.dias_para_tratar<0).length};
  AG.sf=f.data?{n:f.data.length,valor:f.data.reduce((s,x)=>s+(+x.valor_total||0),0)}:null;AG.horas=h.data?h.data.reduce((s,x)=>s+(+x.horas||0),0):null;
  if(!quieto)render();
}
/* 10/12/2026 (fluidez) — a tela Hoje abre de UMA vez. Antes: esqueleto, depois os prazos, depois a agenda do mês, depois os cartões
   "agora" — cada consulta redesenhava a tela ao terminar (6 passadas no laboratório). Agora o esqueleto fica até chegarem os três
   e a tela é desenhada uma vez. A agenda sai junto com os prazos; os cartões "agora" dependem de saber quem é a pessoa (vem com os
   prazos). Se passar de ESPERA_HOJE com os prazos em mãos, mostra o que tem e completa depois. Se os prazos falharem, em vez do
   esqueleto para sempre aparece o aviso com "Tentar de novo". Depois da primeira vez, recarregar não volta ao esqueleto:
   o conteúdo anterior fica na tela até o novo chegar. Nenhuma consulta nova. */
const ESPERA_HOJE=2500;
function abrirHoje(){
  if(D.pronta||D.abrindo||D.erro)return;D.abrindo=true;
  const hoje=isoD(hojeD());if(!D.foco.dia)D.foco.dia=hoje;const dsel=parseD(D.foco.dia);
  if(!D.cal.ref||D.cal.ref.getMonth()!==dsel.getMonth()||D.cal.ref.getFullYear()!==dsel.getFullYear()){D.cal.ref=new Date(dsel.getFullYear(),dsel.getMonth(),1);D.cal.chave=null}
  const ini=(()=>{const x=new Date(D.cal.ref);const dow=(x.getDay()+6)%7;x.setDate(x.getDate()-dow);return x})();
  const t0=Date.now();const redesenha=()=>{if(S.tab==="painel")render()};
  const abre=()=>{D.pronta=true;D.abrindo=false;redesenha()};
  (async()=>{
    const ag=carregarAgendaMes(ini,addDia(ini,42),true);
    if(!D.ok)await carregar(true);
    if(!D.ok){D.abrindo=false;redesenha();return}
    const resto=Promise.allSettled([ag,carregarAgora(meuColab(),true)]);
    const venceu=await Promise.race([resto.then(()=>false),new Promise(f=>setTimeout(()=>f(true),Math.max(0,ESPERA_HOJE-(Date.now()-t0))))]);
    abre();if(venceu)resto.then(redesenha);
  })().catch(e=>{console.warn("painel",e);D.abrindo=false;if(D.ok)abre();else redesenha()});
}
function cardsAgora(meu){
  if(!AG.ok)carregarAgora(meu);
  const irTab=t=>()=>{S.tab=t;try{localStorage.setItem("pp-tab",t)}catch(_){}render()};
  const K=(l,val,h,cls,onclick)=>el("button",{class:"card kpi",style:"text-align:left;cursor:pointer;border-color:var(--line)",onclick},el("div",{class:"l"},l),el("div",{class:"v",style:cls?`color:var(--${cls})`:""},val),el("div",{class:"h"},h));
  const out=[];
  if(AG.cron){const t=D.tarefas.find(x=>x.id===AG.cron.tarefa_id);const rel=el("span",{style:"font-variant-numeric:tabular-nums"},"00:00:00");
    const tick=()=>{const s0=Math.max(0,Math.floor((Date.now()-new Date(AG.cron.inicio).getTime())/1000));rel.textContent=`${String(Math.floor(s0/3600)).padStart(2,"0")}:${String(Math.floor(s0%3600/60)).padStart(2,"0")}:${String(s0%60).padStart(2,"0")}`};tick();clearInterval(AG.t);AG.t=setInterval(tick,1000);
    const card=el("div",{class:"card kpi",style:"border-color:var(--gold);cursor:pointer",onclick:()=>{if(t)window.PP_TAREFAS?.abrir(t.id)}},el("div",{class:"l"},el("span",{class:"pill e2",style:"font-size:10px;margin-right:6px"},"● trabalhando"),"Agora"),el("div",{class:"v"},rel),
      el("div",{class:"h",style:"white-space:nowrap;overflow:hidden;text-overflow:ellipsis",title:t?t.titulo:(AG.cron.descricao||"")},(t?t.titulo:(AG.cron.descricao||"atividade"))+((S.clientes||[]).find(c=>c.id===AG.cron.cliente_id)?.nome?" · "+(S.clientes||[]).find(c=>c.id===AG.cron.cliente_id).nome:"")),
      el("div",{style:"display:flex;gap:6px;margin-top:6px"},t?el("button",{class:"btn sm primary",onclick:e=>{e.stopPropagation();window.PP_TAREFAS?.abrir(t.id)}},"Abrir"):null,el("button",{class:"btn sm",onclick:async e=>{e.stopPropagation();try{if(!t&&window.PP_TS?.pararEDetalhar){await window.PP_TS.pararEDetalhar({});AG.ok=false;render();return}const ap=await window.PP_TS?.pararDireto({});toast(ap?"Tempo gravado":"Cronômetro parado sem gravar horas");AG.ok=false;render()}catch(err){toast(err.message)}}},"⏸ Pausar")));
    out.push(card)}
  return out;
}
function renderPainel(){
  const v=$("#view-painel");v.replaceChildren();
  const nome=(PP.perfil?.nome||"").split(" ").slice(0,2).join(" ");
  const h=new Date().getHours(),sauda=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  const esc=PP.escopoTarefas?.()||{tudo:true};if(!esc.tudo&&!esc.nucleos)D.escopo="minhas";
  const escopo=(esc.tudo||esc.nucleos)?el("div",{class:"tabs"},[["minhas","Minhas"],["equipe",esc.tudo?"Equipe":"Jurídico"]].map(([k,l])=>el("button",{class:"tab","aria-selected":String(D.escopo===k),onclick:()=>{D.escopo=k;try{localStorage.setItem("pp-painel-escopo",k)}catch(_){}render()}},l))):null;
  v.append(el("div",{class:"head"},el("div",{},el("div",{class:"eyebrow"},new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})),el("h1",{},`${sauda}${nome?", "+nome:""}`),el("div",{class:"sub"},"O que precisa da sua atenção hoje.")),
    el("div",{class:"actions"},escopo,el("button",{class:"btn",title:"Envia agora, no seu Discord/WhatsApp (conforme a sua ficha), o mesmo resumo que chega às 8h",onclick:enviarResumo},"Receber resumo agora"),el("button",{class:"btn primary",onclick:()=>window.PP_TAREFAS?.nova?.()},"+ Tarefa"))));
  if(!garantir()){v.append(el("div",{class:"note"},"Carregando…"));return}
  const meu=meuColab();
  const minhas=z=>D.escopo==="equipe"?(esc.tudo||(esc.nucleos||[]).includes(z.nucleo)||(meu&&z.responsavel_id===meu.id)):(!meu||z.responsavel_id===meu.id);
  const prazos=D.prazos.filter(minhas);
  const atrasadas=prazos.filter(z=>z.faixa==="atrasada"),hoje=prazos.filter(z=>z.faixa==="hoje"),d7=prazos.filter(z=>z.faixa==="d7"),fatais=prazos.filter(z=>z.prazo_fatal&&["atrasada","hoje","d7"].includes(z.faixa));
  const tarefas=D.tarefas.filter(minhas);
  const ativos=(S.contratos||[]).filter(k=>k.situacao!=="quitado"),saldo=ativos.reduce((s,k)=>s+(+k.saldoAtual||+k.valorOriginal||0),0);
  const leadsAtras=D.leads?D.leads.filter(l=>l.atraso==="estourado"||l.tarefas_vencidas>0).length:null;
  const K=(l,val,h,cls,onclick)=>el("button",{class:"card kpi",style:"text-align:left;cursor:pointer;border-color:var(--line)",onclick},el("div",{class:"l"},l),el("div",{class:"v",style:cls?`color:var(--${cls})`:""},String(val)),el("div",{class:"h"},h));
  const irTab=t=>()=>{S.tab=t;try{localStorage.setItem("pp-tab",t)}catch(_){}render()};
  v.append(el("div",{class:"kpis"},
    K("Tarefas abertas",tarefas.length,D.escopo==="equipe"?(esc.tudo?"de toda a equipe":"do jurídico"):"atribuídas a você","",irTab("tarefas")),
    K("Atrasadas",atrasadas.length,"prazo já passou",atrasadas.length?"crit":"",irTab("tarefas")),
    K("Fatais em 7 dias",fatais.length,"inclui atrasados",fatais.length?"crit":"",irTab("tarefas")),...cardsAgora(meu)));
  // Carteira e Leads atrasados ficam nas próprias áreas (Clientes e Comercial) — pedido de 31/10
  const duas=el("div",{style:"display:grid;grid-template-columns:1.5fr 1fr;gap:18px"});
  /* Tickets aguardando a(s) minha(s) área(s) */
  if(false&&D.tickets?.length){const AR={juridico:"Jurídico",comercial:"Comercial",marketing:"Marketing",financeiro:"Financeiro",atendimento:"Atendimento",administrativo:"Administrativo",socios:"Sócias"};const p=PP.perfil||{};const minhas=p.papel==="admin"?Object.keys(AR):[...(p.acessos||[]),...((p.acessos||[]).includes("equipe")?["administrativo"]:[])];
    const meus=D.tickets.filter(x=>minhas.includes(x.aguardando_area));
    if(meus.length)duas.append(el("div",{class:"card",style:"grid-column:1 / -1;border-color:var(--gold)"},el("div",{class:"section-h",style:"padding:14px 18px;border-bottom:1px solid var(--line)"},el("h2",{},"Tickets aguardando a sua área"),el("span",{class:"note"},`${meus.length} · responda pela tarefa`)),
      el("div",{class:"list"},meus.sort((a,b)=>b.dias_aguardando-a.dias_aguardando).map(x=>{const d=Math.floor(+x.dias_aguardando||0);return el("button",{class:"row",onclick:()=>window.PP_TAREFAS?.abrir(x.id)},
        el("div",{style:"min-width:0"},el("div",{class:"n"},el("span",{class:"pill "+(d>=5?"e3":d>=2?"e2":"c"),style:"margin-right:8px"},AR[x.aguardando_area]||x.aguardando_area),x.titulo),el("div",{class:"s"},[x.aguardando_por_nome?"pedido de "+x.aguardando_por_nome:null,x.cliente_nome].filter(Boolean).join(" · ")+(x.aguardando_motivo?" — "+x.aguardando_motivo.slice(0,140):""))),
        el("span",{class:"note num",style:"white-space:nowrap"},d?`há ${d}d`:"hoje"))}))));}
  /* Prazos fatais de hoje: regra da controladoria — protocolo até meio-dia e confirmação do protocolo */
  const fataisHoje=D.tarefas.filter(minhas).filter(z=>z.prazo_fatal&&z.faixa==="hoje");
  if(fataisHoje.length){const tarde=new Date().getHours()>=12;
    duas.append(el("div",{class:"card",style:"grid-column:1 / -1;border-color:var(--crit)"},el("div",{class:"section-h",style:"padding:14px 18px;border-bottom:1px solid var(--line)"},el("h2",{style:"color:var(--crit)"},"Prazos fatais de hoje"),el("span",{class:"note"},tarde?"já passou do meio-dia — protocolar e confirmar agora":"protocolar até meio-dia")),
      el("div",{class:"list"},fataisHoje.map(z=>el("div",{class:"row",style:"display:flex;gap:10px;align-items:center;justify-content:space-between"},
        el("button",{class:"row",style:"flex:1;text-align:left;padding:0;border:0;background:none",onclick:()=>window.PP_TAREFAS?.abrir(z.id)},el("div",{class:"n"},z.titulo),el("div",{class:"s"},[z.cliente_nome,z.responsavel_nome].filter(Boolean).join(" · "))),
        el("button",{class:"btn sm primary",style:"flex:none",onclick:()=>window.PP_TAREFAS?.concluirComNota?.(z)},"Confirmar protocolo"))))));}
  duas.append(cardFazer(prazos,meu));
  const col=el("div",{style:"display:flex;flex-direction:column;gap:18px"});
  col.append(cardCalendario(prazos,meu));
  const SETORES={"":"Todos",juridico:"Jurídico",comercial:"Comercial",marketing:"Marketing",administrativo:"Administrativo"};const SETOR_DE={juridico:"juridico",acordos:"juridico",acompanhamento_pj:"juridico",comercial:"comercial",marketing:"marketing",administrativo:"administrativo",pos_vendas:"comercial",rh:"administrativo",socios:"administrativo"};
  const escAtv=PP.escopoTarefas?.()||{tudo:true};D.atvSetor=D.atvSetor??(()=>{try{return localStorage.getItem("pp-painel-atv")||""}catch(_){return ""}})();
  const atvOk=e=>{const t=D.tarefas.find(x=>x.id===e.tarefa_id);if(escAtv.tudo)return !D.atvSetor||(t&&SETOR_DE[t.nucleo]===D.atvSetor);if(!t)return false;const minha=(meu&&t.responsavel_id===meu.id)||t.created_by===PP.perfil?.id||e.autor===PP.perfil?.id;return minha||(escAtv.nucleos||[]).includes(t.nucleo)};
  const eventosVis=D.eventos.filter(atvOk).slice(0,12);
  const setorTabs=escAtv.tudo?el("div",{class:"tabs",style:"font-size:12px"},Object.entries(SETORES).map(([k,l])=>el("button",{class:"tab","aria-selected":String(D.atvSetor===k),onclick:()=>{D.atvSetor=k;try{localStorage.setItem("pp-painel-atv",k)}catch(_){}render()}},l))):null;
  col.append(el("div",{class:"card"},el("div",{class:"section-h",style:"padding:14px 18px;border-bottom:1px solid var(--line);flex-wrap:wrap;gap:8px"},el("h2",{},"Atividade recente"),setorTabs||el("span",{class:"note"},escAtv.nucleos?"suas e do jurídico":"só as suas")),
    eventosVis.length?el("ul",{class:"tl",style:"margin:14px 18px 14px 24px"},eventosVis.map(e=>{const t=D.tarefas.find(x=>x.id===e.tarefa_id);return el("li",{},el("div",{class:"d"},fmtDT(e.criado_em)),el("div",{style:"font-size:13.5px"},el("b",{},e.autor_nome||"Alguém")," ",EVENTO[e.tipo]||e.tipo," ",e.tipo==="prazo_alterado"?`${e.de||"—"} para ${e.para||"—"}`:e.tipo==="reatribuida"?`de ${e.de||"—"} para ${e.para||"—"}`:"",t?el("button",{class:"btn sm",style:"margin-left:6px",onclick:()=>window.PP_TAREFAS?.abrir(t.id)},t.titulo.slice(0,40)):"",e.nota?el("div",{class:"note",style:"margin-top:2px"},"“"+e.nota.slice(0,120)+"”"):null))})):el("div",{class:"empty"},"Sem movimentação ainda.")));
  duas.append(col);
  const st=document.createElement("style");st.textContent="@media(max-width:1000px){#view-painel .duas{grid-template-columns:1fr!important}}";duas.classList.add("duas");v.append(st,duas);
}
async function enviarResumo(){
  try{const {data:{session}}=await SB.auth.getSession();if(!session)throw new Error("Faça login de novo");toast("Enviando…");
    const r=await fetch(SB_URL+"/functions/v1/chatguru/enviar",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+session.access_token},body:JSON.stringify({acao:"resumo"})});
    const j=await r.json().catch(()=>({ok:false,erro:"Resposta inválida"}));if(!r.ok||j.ok===false)throw new Error(j.erro||("HTTP "+r.status));toast("Resumo enviado por "+(j.canais||[]).join(" e ")+(j.avisos?.length?" · "+j.avisos.join(" · "):""))}
  catch(e){toast("Não foi possível enviar: "+e.message)}
}
let rt=null;
function tempoReal(){const ch=SB.channel("painel-tarefas");ch.on("postgres_changes",{event:"*",schema:"public",table:"tarefas"},()=>{clearTimeout(rt);rt=setTimeout(()=>{D.ok=false;if(S.tab==="painel")garantir()},500)});ch.on("postgres_changes",{event:"*",schema:"public",table:"ts_cronometros"},()=>{AG.ok=false;if(S.tab==="painel")render()});ch.subscribe()}

/* ============================================================================================================
   V3.1 (Design System, Fase 4A) — Hoje: mesma leitura (v_prazos, v_tarefas, v_agenda, tarefa_eventos), outra apresentação.
   Ativa só com a casca V3.1 (html.np-casca-v3) e np-ui. Nenhuma escrita nova: as ações continuam as da V2
   (PP_TAREFAS.abrir/nova/concluirComNota, PP_TS.pararDireto, enviarResumo). Sem cartões: grupos com régua, painel de detalhe para
   compromissos, resumo no topo. O que fazer hoje é a primeira coisa; a atividade recente fica por último, recolhida.
   ============================================================================================================ */
const ctxV3=a=>a.filter(Boolean).flatMap((x,i)=>i?[" · ",x]:[x]);
const fatalDeZ=z=>z.fatal_em||(z.prazo_fatal?z.prazo:null); // data fatal de uma linha de v_prazos (0143); banco antigo: a própria data do prazo
const hojeV3=()=>document.documentElement.classList.contains("np-casca-v3")&&!!window.NPUI;
const H3={obra:null,painel:null,aberta:null,atv:false};
const fmtHoraV3=iso=>{const d=new Date(iso);return String(d.getHours()).padStart(2,"0")+"h"+String(d.getMinutes()).padStart(2,"0")};
/* um item (prazo ou compromisso) vira uma linha np-ui */
function linhaHojeV3(i,{comDia=true}={}){
  const hoje=isoD(hojeD());
  if(i.k==="prazo"){const z=i.z;const p=NPUI.prazoTxt(z.prazo);if(!comDia){p.curta=p.rel==="hoje"?"hoje":p.curta;p.rel=""}
    /* 04/12: prazo ideal na coluna do prazo e, ao lado, "Fatal dd/mm" (a tarja "fatal" à direita saiu). O vermelho vale pela data fatal. */
    const fd=fatalDeZ(z),dfat=fd?Math.round((parseD(fd)-parseD(hoje))/864e5):null;const [fy,fm,fdd]=String(fd||"").split("-");
    const fat=fd?{curta:fdd+"/"+fm,tom:dfat<=7?"crit":"",exata:"Prazo fatal: "+fdd+"/"+fm+"/"+fy}:null;
    const regua=fd&&dfat<=7?"fatal":z.faixa==="atrasada"?"late":z.faixa==="hoje"?"hoje":null;
    const dir=[z.origem==="processo"?NPUI.marca("processo"):z.origem==="negociacao"?NPUI.marca("negociação"):null,NPUI.quem(z.responsavel_nome)];
    return NPUI.linha({id:"prazo:"+z.origem+":"+z.id,regua,prazo:{...p,tom:z.faixa==="atrasada"?"late":z.faixa==="hoje"?"hoje":"",fatal:fat},titulo:z.descricao,tarja:NPUI.natureza?.(z.natureza),contexto:ctxV3([z.numero!=null?el("span",{class:"np-tnum",title:"Número da tarefa"},"#"+z.numero):null,z.cliente_nome]),direita:dir,onOpen:()=>abrirItemDia(i),titleAbrir:z.origem==="tarefa"?"Abrir a tarefa":z.origem==="processo"?"Abrir a ficha do cliente (aba Processos)":"Abrir a ficha do cliente (aba Negociações)"})}
  const e=i.e;const d0=new Date(e.inicio);const p=NPUI.prazoTxt(isoD(d0),e.dia_inteiro?null:String(d0.getHours()).padStart(2,"0")+":"+String(d0.getMinutes()).padStart(2,"0"));if(!comDia){p.curta=e.dia_inteiro?"dia inteiro":p.hora||"—";p.hora="";p.rel=""}
  const regua=i.atrasada?"late":e.tipo==="prazo"?"att":null;
  const TIPO={compromisso:"compromisso",audiencia:"audiência",reuniao:"reunião",pericia:"perícia",prazo:"prazo",outro:""};
  const dir=[TIPO[e.tipo]?NPUI.marca(TIPO[e.tipo],e.tipo==="audiencia"?"crit":""):null,e.origem==="google"?NPUI.marca("Google"):null,NPUI.quem(e.colaborador_nome)];
  return NPUI.linha({id:"evento:"+e.id,regua,prazo:{...p,tom:regua||""},titulo:e.titulo,contexto:ctxV3([e.cliente_nome,e.local]),direita:dir,onOpen:li=>abrirPainelHojeV3(i,li),titleAbrir:"Ver o compromisso",atual:H3.aberta==="evento:"+e.id});
}
/* painel de detalhe de um compromisso (só leitura aqui; editar continua pela Agenda) */
function abrirPainelHojeV3(i,li){
  if(!H3.painel)return;const e=i.e;H3.aberta="evento:"+e.id;
  const ini=new Date(e.inicio),fim=new Date(e.fim);const TIPO={compromisso:"Compromisso",audiencia:"Audiência",reuniao:"Reunião",pericia:"Perícia",prazo:"Prazo",outro:"Outro"};
  const quando=e.dia_inteiro?ini.toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"}):`${ini.toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"})} ${fmtHoraV3(e.inicio)}–${fmtHoraV3(e.fim)}`;
  const props=NPUI.props([["Quando",quando],["Tipo",TIPO[e.tipo]||e.tipo||"—"],["Responsável",e.colaborador_nome||"—"],e.cliente_nome?["Cliente",e.cliente_nome]:null,e.local?["Local",e.local]:null,["Origem",e.origem==="google"?"Google Calendar":e.origem==="tarefa"?"tarefa com horário":e.origem==="lead"?"CRM (lead)":"painel"]]);
  const desc=e.descricao?NPUI.secao("Observações",el("p",{class:"np-txt"},String(e.descricao).slice(0,1500))):null;
  const pe=[NPUI.btn("Abrir na agenda",{variante:"pri",onclick:()=>window.PP_AGENDA?.ir(new Date(e.inicio),"dia")}),e.origem==="tarefa"&&e.tarefa_id?NPUI.btn("Abrir a tarefa",{onclick:()=>window.PP_TAREFAS?.abrir(e.tarefa_id)}):null,e.lead_id?NPUI.btn("Abrir o lead",{onclick:()=>{location.hash="#leads/"+e.lead_id}}):null,e.link&&e.origem==="google"?el("a",{class:"np-btn",href:e.link,target:"_blank",rel:"noopener"},"Abrir no Google"):null,
    /* 19/12 (sócia): cronômetro no compromisso, no lugar do "Lançar horas" */window.PP_TS?.botaoCronEvento&&!readOnly()?window.PP_TS.botaoCronEvento(e):null];
  H3.painel.abrir({id:H3.aberta,trilha:[el("span",{},"Hoje"),el("span",{},"Compromisso")],titulo:e.titulo,corpo:[props,desc],pe,origem:li?.querySelector(".np-it-abrir")||li});
}
/* Widgets da tela Hoje (25/11; arrastáveis desde 26/11, pedido da sócia: “como a tela de um iPhone”).
   Há duas áreas — a principal (acima da lista do dia) e a lateral. Cada widget pode ser arrastado de uma para a outra e reordenado;
   o menu “⋯” de cada um faz o mesmo sem arrastar. A disposição, os lembretes e os atalhos ficam no navegador de quem usa (NPUI.pref), por perfil. */
const ATALHOS_HOJE=[["tarefas","Tarefas e prazos"],["agenda","Agenda"],["avisos","Avisos"],["clientes","Clientes"],["processos","Processos e pastas"],["publicacoes","Publicações"],["negociacoes","Negociações"],["fin-visao","Financeiro"],["ferramentas","Ferramentas"],["superendividamento","Superendividamento"],["revisional","Revisional de contratos"],["conhecimento","Base de conhecimento"],["marketing","Pauta de conteúdo"],["mkt-producao","Produção de conteúdo"],["visao","Visão geral"],["perfil","Meu perfil"]];
const I_ATALHO={tarefas:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',agenda:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',avisos:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',clientes:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',processos:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',publicacoes:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>',negociacoes:'<path d="M4 7h12M4 12h16M4 17h9"/>',"fin-visao":'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',ferramentas:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',superendividamento:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h8M8 16h5"/>',revisional:'<path d="M12 3v18M3 7h18M5 7l-3 7a4 4 0 0 0 8 0zM19 7l-3 7a4 4 0 0 0 8 0z"/>',conhecimento:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',marketing:'<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6"/>',"mkt-producao":'<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',visao:'<path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/>',perfil:'<circle cx="12" cy="8" r="4"/><path d="M6 21a6 6 0 0 1 12 0"/>'};
const WID_NOME={relogio:"Relógio",proximo:"Próximo compromisso",atalhos:"Atalhos",calendario:"Calendário",lembretes:"Lembretes"};
const WID_PADRAO={principal:["relogio","proximo","atalhos"],lado:["calendario","lembretes"]};
let relogioT=null,widArr=null;
function disposicaoHoje(uid){let d=null;try{d=JSON.parse(NPUI.pref.get("np-hoje-widgets-"+uid,"null"))}catch(_){}
  const ids=Object.keys(WID_NOME);const p=Array.isArray(d?.principal)?d.principal.filter(x=>ids.includes(x)):[...WID_PADRAO.principal];const l=Array.isArray(d?.lado)?d.lado.filter(x=>ids.includes(x)&&!p.includes(x)):WID_PADRAO.lado.filter(x=>!p.includes(x));
  for(const id of ids)if(!p.includes(id)&&!l.includes(id))(WID_PADRAO.principal.includes(id)?p:l).push(id); // widget novo entra na área padrão dele
  return {principal:[...new Set(p)],lado:[...new Set(l)]}}
/* Lembretes pessoais em mural de post-its (04/12, sócia; migração 0144). Cada lembrete é um post-it; a bolinha conclui e ele sai do mural.
   Ficam no banco (só o dono enxerga) para acompanhar a pessoa em qualquer computador. O texto do bloco antigo, que ficava no navegador,
   vira post-its na primeira carga (uma linha = um post-it). O estado fica aqui fora porque a tela Hoje se redesenha inteira. */
const LEM={itens:null,carregando:false,erro:false,novo:false,rascunho:"",desfeito:null,tD:null,focar:null};
const lemSemMov=()=>{try{return matchMedia("(prefers-reduced-motion: reduce)").matches}catch(_){return false}};
function lemPintar(){document.querySelectorAll(".np-wid-lembretes .np-pi-host").forEach(h=>h.replaceChildren(...lemCorpo()));
  if(LEM.focar){const q=LEM.focar==="novo"?".np-wid-lembretes .np-pi-novo textarea":".np-wid-lembretes .np-pi-criar";LEM.focar=null;const a=document.querySelector(q);if(a)setTimeout(()=>a.focus(),0)}}
async function lemCarregar(){if(LEM.carregando)return;LEM.carregando=true;LEM.erro=false;
  try{const {data,error}=await SB.from("lembretes").select("id,texto,criado_em").is("concluido_em",null).order("criado_em",{ascending:false}).limit(200);if(error)throw error;LEM.itens=data||[];
    const chL="np-hoje-lembretes-"+(PP.perfil?.id||"eu");const antigo=String(NPUI.pref.get(chL,"")||"").split(/\n+/).map(x=>x.trim()).filter(Boolean).slice(0,40);
    if(antigo.length){const t0=Date.now();const novas=antigo.map((t,i)=>({id:crypto.randomUUID(),texto:t.slice(0,280),criado_em:new Date(t0-i*1000).toISOString()}));
      const r=await SB.from("lembretes").insert(novas);if(!r.error){LEM.itens=[...novas,...LEM.itens];NPUI.pref.set(chL,"")}}
  }catch(e){console.warn("lembretes",e);LEM.erro=true}
  finally{LEM.carregando=false}
  lemPintar()}
async function lemCriar(){const t=String(LEM.rascunho||"").trim().slice(0,280);if(!t)return;const it={id:crypto.randomUUID(),texto:t,criado_em:new Date().toISOString()};
  LEM.itens=[it,...(LEM.itens||[])];LEM.novo=false;LEM.rascunho="";LEM.focar="criar";lemPintar();
  const {error}=await SB.from("lembretes").insert({id:it.id,texto:it.texto});
  if(error){LEM.itens=LEM.itens.filter(x=>x.id!==it.id);LEM.novo=true;LEM.rascunho=t;LEM.focar="novo";lemPintar();toast("Não foi possível guardar o lembrete. Tente de novo.")}}
function lemConcluir(it,li,bola){if(bola.classList.contains("ok"))return;bola.classList.add("ok");bola.setAttribute("aria-checked","true");li.classList.add("saindo");
  setTimeout(async()=>{LEM.itens=(LEM.itens||[]).filter(x=>x.id!==it.id);LEM.desfeito=it;clearTimeout(LEM.tD);LEM.tD=setTimeout(()=>{LEM.desfeito=null;lemPintar()},8000);lemPintar();
    const {error}=await SB.from("lembretes").update({concluido_em:new Date().toISOString()}).eq("id",it.id);
    if(error){LEM.itens=[it,...LEM.itens].sort((a,b)=>a.criado_em<b.criado_em?1:-1);LEM.desfeito=null;lemPintar();toast("Não foi possível concluir o lembrete. Tente de novo.")}},lemSemMov()?0:420)}
async function lemDesfazer(){const it=LEM.desfeito;if(!it)return;clearTimeout(LEM.tD);LEM.desfeito=null;LEM.itens=[it,...(LEM.itens||[])].sort((a,b)=>a.criado_em<b.criado_em?1:-1);lemPintar();
  const {error}=await SB.from("lembretes").update({concluido_em:null}).eq("id",it.id);if(error){LEM.itens=LEM.itens.filter(x=>x.id!==it.id);lemPintar();toast("Não foi possível trazer o lembrete de volta")}}
function lemAbrirNovo(){LEM.novo=true;LEM.focar="novo";lemPintar()}
function lemCorpo(){
  if(LEM.itens===null){if(LEM.erro)return [el("p",{class:"np-wid-nota",role:"alert"},"Não foi possível carregar os lembretes. ",el("button",{type:"button",class:"lnk",onclick:()=>{LEM.erro=false;lemPintar();lemCarregar()}},"Tentar de novo"))];
    lemCarregar();return [el("p",{class:"np-wid-nota","aria-busy":"true"},"Carregando os lembretes…")]}
  const hojeI=isoD(new Date());const nos=[];
  if(LEM.novo){const ta=el("textarea",{rows:"3",maxlength:"280",placeholder:"Ex.: Ligar para o cartório","aria-label":"Novo lembrete"},LEM.rascunho||"");
    const cancelar=()=>{LEM.novo=false;LEM.rascunho="";LEM.focar="criar";lemPintar()};
    ta.oninput=()=>{LEM.rascunho=ta.value};ta.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();LEM.rascunho=ta.value;lemCriar()}else if(e.key==="Escape"){e.preventDefault();cancelar()}};
    nos.push(el("div",{class:"np-pi-n np-pi-novo"},ta,el("div",{class:"np-pi-ac"},NPUI.btn("Salvar",{variante:"pri",onclick:()=>{LEM.rascunho=ta.value;if(!ta.value.trim()){ta.focus();return}lemCriar()}}),NPUI.btn("Cancelar",{variante:"ghost",onclick:cancelar}))))}
  if(LEM.itens.length)nos.push(el("ul",{class:"np-pi","aria-label":"Lembretes pendentes"},...LEM.itens.map(it=>{const dia=String(it.criado_em||"").slice(0,10)&&isoD(new Date(it.criado_em));
      const li=el("li",{class:"np-pi-n","data-id":it.id});
      const bola=el("button",{type:"button",class:"np-pi-bola",role:"checkbox","aria-checked":"false","aria-label":"Concluir o lembrete: "+it.texto.slice(0,80),title:"Concluir (o post-it sai do mural)",onclick:()=>lemConcluir(it,li,bola)});
      li.append(bola,el("p",{class:"np-pi-t"},it.texto));if(dia&&dia!==hojeI)li.append(el("span",{class:"np-pi-d",title:"Criado em "+fmtD(parseD(dia))},fmtD(parseD(dia)).slice(0,5)));return li})));
  else if(!LEM.novo)nos.push(el("p",{class:"np-pi-vazio"},"Nenhum lembrete pendente. ",el("button",{type:"button",class:"lnk",onclick:lemAbrirNovo},"Criar o primeiro")));
  nos.push(LEM.desfeito?el("p",{class:"np-wid-nota",role:"status"},"Lembrete concluído. ",el("button",{type:"button",class:"lnk",onclick:lemDesfazer},"Desfazer")):el("p",{class:"np-wid-nota"},"Só você vê. Clique na bolinha quando resolver: o post-it sai do mural."));
  return nos}
function widgetsHojeV3(porDia,hoje){
  const f=D.foco;const uid=PP.perfil?.id||"eu";const disp=disposicaoHoje(uid);
  const gravar=()=>{NPUI.pref.set("np-hoje-widgets-"+uid,JSON.stringify(disp));render()};
  const moverW=(id,zona,antes)=>{for(const z of ["principal","lado"])disp[z]=disp[z].filter(x=>x!==id);const l=disp[zona];const i=antes&&antes!==id?l.indexOf(antes):-1;if(i>=0)l.splice(i,0,id);else l.push(id);gravar()};
  const svg=d=>{const s0=document.createElementNS("http://www.w3.org/2000/svg","svg");s0.setAttribute("viewBox","0 0 24 24");s0.setAttribute("fill","none");s0.setAttribute("stroke","currentColor");s0.setAttribute("stroke-width","1.6");s0.setAttribute("stroke-linecap","round");s0.setAttribute("stroke-linejoin","round");s0.setAttribute("aria-hidden","true");s0.innerHTML=d;return s0};
  const CORPO={
    relogio(){const hh=el("b",{class:"np-rel-h"}),dd=el("span",{class:"np-rel-d"});const tick=()=>{const n=new Date();hh.textContent=String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");dd.textContent=n.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}).replace(/^./,c=>c.toUpperCase())};tick();clearInterval(relogioT);relogioT=setInterval(()=>{if(!hh.isConnected){clearInterval(relogioT);relogioT=null;return}tick()},15000);
      return {corpo:[el("div",{class:"np-rel",role:"timer","aria-label":"Hora atual"},hh,dd)]}},
    proximo(){const agora=new Date();const hm=String(agora.getHours()).padStart(2,"0")+":"+String(agora.getMinutes()).padStart(2,"0");const evs=(porDia[hoje]||[]).filter(i=>i.k==="evento").sort((a,b)=>(a.hora||"99")<(b.hora||"99")?-1:1);const prox=evs.find(i=>i.hora&&i.hora>=hm)||evs.find(i=>!i.hora);const resto=evs.filter(i=>i!==prox&&(!i.hora||i.hora>=hm)).length;
      return {corpo:[prox?el("button",{type:"button",class:"np-prox",title:"Abrir o compromisso",onclick:e=>abrirPainelHojeV3(prox,e.currentTarget)},el("b",{},prox.hora?prox.hora.replace(":","h"):"dia inteiro"),el("span",{class:"t"},prox.titulo),prox.sub?el("span",{class:"s"},prox.sub):null):el("p",{class:"np-wid-nota",style:"margin:0"},evs.length?"Os compromissos de hoje já passaram.":"Nenhum compromisso hoje."),
        el("p",{class:"np-wid-nota"},resto?`Mais ${resto} hoje. `:"",el("button",{type:"button",class:"lnk",onclick:()=>irPara("agenda")},"Abrir a agenda"))]}},
    atalhos(zona){const chA="np-hoje-atalhos-"+uid;const poss=ATALHOS_HOJE.filter(([t])=>{try{return t==="perfil"||(document.getElementById("view-"+t)&&(!PP.temAcesso||PP.temAcesso(t)))}catch(_){return false}});
      let esc;try{esc=JSON.parse(NPUI.pref.get(chA,"null"))}catch(_){esc=null}if(!Array.isArray(esc))esc=["tarefas","agenda","clientes","processos"];const ativos=poss.filter(([t])=>esc.includes(t));
      const btnP=NPUI.btn("Personalizar",{variante:"ghost",onclick:e=>NPUI.pop(e.currentTarget,poss.map(([t,l])=>({label:(esc.includes(t)?"✓ ":"")+l,onclick:()=>{const n=esc.includes(t)?esc.filter(x=>x!==t):[...esc,t];NPUI.pref.set(chA,JSON.stringify(n));render()}})),{label:"Escolher atalhos",alinhar:"dir"})});btnP.setAttribute("aria-haspopup","menu");btnP.setAttribute("aria-expanded","false");
      return {extra:btnP,corpo:[ativos.length?el("div",{class:"np-wid-at"+(zona==="principal"?" np-apps":"")},...ativos.map(([t,l])=>zona==="principal"?el("button",{type:"button",class:"np-app",title:l,onclick:()=>irPara(t)},el("span",{class:"i"},svg(I_ATALHO[t]||I_ATALHO.ferramentas)),el("span",{class:"l"},l)):el("button",{type:"button",class:"np-btn",onclick:()=>irPara(t)},l))):el("p",{class:"np-wid-nota"},"Nenhum atalho escolhido. Use Personalizar.")]}},
    calendario(){const ref=parseD(f.dia);const y=ref.getFullYear(),m=ref.getMonth();const prim=new Date(y,m,1);const ini=addDia(prim,-((prim.getDay()+6)%7));
      const irMes=n=>{const d=new Date(y,m+n,1);f.dia=isoD(d);if(f.modo!=="mes")f.modo="dia";render()};
      const navCal=el("span",{class:"np-wid-nav"},NPUI.ib("chevE","Mês anterior",()=>irMes(-1)),NPUI.ib("chevD","Próximo mês",()=>irMes(1)));
      const grade=el("div",{class:"np-cal",role:"grid","aria-label":"Calendário de "+prim.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})},...["S","T","Q","Q","S","S","D"].map(x=>el("span",{class:"np-cal-ds","aria-hidden":"true"},x)));
      for(let i=0;i<42;i++){const d=addDia(ini,i);const k=isoD(d);if(i>=35&&d.getMonth()!==m)break;const l=porDia[k]||[];const fora=d.getMonth()!==m;
        const tom=l.some(x=>x.fatal)?" fatal":l.some(x=>x.atrasada)?" late":l.length?" tem":"";
        grade.append(el("button",{type:"button",class:"np-cal-d"+(fora?" fora":"")+(k===hoje?" hoje":"")+(k===f.dia&&f.modo==="dia"?" sel":"")+tom,title:d.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})+(l.length?` · ${l.length} ${l.length===1?"item":"itens"}`:""),"aria-label":d.toLocaleDateString("pt-BR",{day:"numeric",month:"long"})+(l.length?`, ${l.length} ${l.length===1?"item":"itens"}`:""),onclick:()=>{const jaSo=f.modo==="dia"&&f.dia===k&&f.so;f.modo="dia";f.dia=k;f.so=!jaSo;render()}},String(d.getDate())))}
      return {titulo:prim.toLocaleDateString("pt-BR",{month:"long",year:"numeric"}).replace(/^./,c=>c.toUpperCase()),extra:navCal,corpo:[grade,el("p",{class:"np-wid-nota"},"Clique num dia para ver só o que há nele. Clique de novo para voltar.")]}},
    lembretes(){const criar=NPUI.btn("Criar lembrete",{icone:"mais",variante:"ghost",cls:"np-pi-criar",onclick:lemAbrirNovo});
      return {extra:criar,corpo:[el("div",{class:"np-pi-host"},...lemCorpo())]}},
  };
  const montarW=(id,zona)=>{const w=CORPO[id](zona);const lista=disp[zona];const i=lista.indexOf(id);const outra=zona==="principal"?"lado":"principal";
    const menu=NPUI.ib("pontos","Mover o widget "+WID_NOME[id],e=>NPUI.pop(e.currentTarget,[{label:zona==="principal"?"Mover para a lateral":"Mover para a área principal",onclick:()=>moverW(id,outra)},i>0?{label:zona==="principal"?"Mover para antes":"Subir",onclick:()=>{lista.splice(i,1);lista.splice(i-1,0,id);gravar()}}:null,i<lista.length-1?{label:zona==="principal"?"Mover para depois":"Descer",onclick:()=>{lista.splice(i,1);lista.splice(i+1,0,id);gravar()}}:null].filter(Boolean),{label:"Mover widget",alinhar:"dir"}));menu.classList.add("np-wid-menu");menu.setAttribute("aria-haspopup","menu");menu.setAttribute("aria-expanded","false");
    const sec=el("section",{class:"np-wid np-wid-"+id,"data-wid":id,draggable:"true","aria-label":WID_NOME[id]},el("div",{class:"np-wid-h",title:"Arraste para mudar de lugar"},el("h2",{},w.titulo||WID_NOME[id]),w.extra||null,menu),...w.corpo);
    // arrastar só pela barra do título (não atrapalha selecionar texto, digitar nos lembretes nem clicar no calendário)
    let pelaBarra=false;sec.addEventListener("pointerdown",e=>{pelaBarra=!!e.target.closest(".np-wid-h")&&!e.target.closest("button,select,input,textarea,a")});
    sec.addEventListener("dragstart",e=>{if(!pelaBarra){e.preventDefault();return}widArr=id;sec.classList.add("arr");try{e.dataTransfer.setData("text/plain",id);e.dataTransfer.effectAllowed="move"}catch(_){}document.body.classList.add("np-wid-arrastando")});
    sec.addEventListener("dragend",()=>{widArr=null;sec.classList.remove("arr");document.body.classList.remove("np-wid-arrastando");document.querySelectorAll(".np-wid-zona.alvo,.np-wid.antes").forEach(x=>x.classList.remove("alvo","antes"))});
    sec.addEventListener("dragover",e=>{if(widArr&&widArr!==id){e.preventDefault();e.stopPropagation();sec.classList.add("antes");sec.closest(".np-wid-zona")?.classList.add("alvo")}});
    sec.addEventListener("dragleave",e=>{if(!sec.contains(e.relatedTarget))sec.classList.remove("antes")});
    sec.addEventListener("drop",e=>{if(!widArr||widArr===id)return;e.preventDefault();e.stopPropagation();moverW(widArr,zona,id)});
    return sec};
  const zonaEl=(zona,cls,rot)=>{const z=el(zona==="lado"?"aside":"div",{class:"np-wid-zona "+cls,"data-zona":zona,"aria-label":rot},...disp[zona].map(id=>montarW(id,zona)),el("p",{class:"np-wid-solte","aria-hidden":"true"},"Solte aqui"));
    z.addEventListener("dragover",e=>{if(widArr){e.preventDefault();z.classList.add("alvo")}});z.addEventListener("dragleave",e=>{if(!z.contains(e.relatedTarget))z.classList.remove("alvo")});z.addEventListener("drop",e=>{if(!widArr)return;e.preventDefault();moverW(widArr,zona)});
    if(!disp[zona].length)z.classList.add("vazia");return z};
  return {principal:zonaEl("principal","np-hoje-wp","Widgets da área principal"),lado:zonaEl("lado","np-hoje-lado","Widgets da lateral")};
}
function grupoHojeV3(id,titulo,lista,{tom,aberto=true,vazio,comDia=true,acao}={}){
  if(!lista.length&&!vazio)return null;
  // vazio no padrão do DS: o que aconteceu + a próxima ação, na própria linha
  const itens=lista.length?lista.map(i=>linhaHojeV3(i,{comDia})):[el("li",{class:"np-it np-it-vazia"},el("span",{class:"np-it-chk np-it-chk-vazio","aria-hidden":"true"}),el("span",{class:"np-it-prazo"}),el("span",{class:"np-it-abrir np-sem"},el("span",{},vazio,acao?[" ",el("button",{type:"button",class:"lnk",onclick:acao.fn},acao.label)]:null)))];
  return NPUI.grupo({id,titulo,n:lista.length,tom,aberto:NPUI.pref.get("np-hoje-g-"+id,aberto?"1":"0")==="1",onToggle:ab=>NPUI.pref.set("np-hoje-g-"+id,ab?"1":"0"),itens});
}
function renderPainelV3(){
  const v=$("#view-painel");
  if(!D.pronta){abrirHoje();v.classList.add("np-v3");H3.obra=null;H3.painel=null;
    if(D.erro&&!D.abrindo){v.replaceChildren(NPUI.faixaErro({texto:"Não foi possível carregar a sua tela inicial. Confira a conexão.",onAcao:()=>{D.erro=null;render()}}));return}
    if(!v.querySelector(":scope>.np-esqueleto"))v.replaceChildren(NPUI.toolbar({resumo:NPUI.resumo([{n:"…",label:"carregando"}])}),NPUI.carregando(7)); /* já está no esqueleto: não refaz (outros módulos redesenham a tela enquanto carregam) */
    return}
  v.replaceChildren();v.classList.add("np-v3");H3.obra=null;H3.painel=null;
  // nome da saudação: o da ficha de colaborador; se o perfil só tem o identificador de login ("nome.sobrenome"), a saudação sai sem nome
  const nomeBruto=String(meuColab()?.nome||PP.perfil?.nome||"").trim();const nome=/@/.test(nomeBruto)||(!/\s/.test(nomeBruto)&&/[._]/.test(nomeBruto))?"":nomeBruto.split(" ").slice(0,2).join(" ");
  const h=new Date().getHours(),sauda=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  const esc=PP.escopoTarefas?.()||{tudo:true};if(!esc.tudo&&!esc.nucleos)D.escopo="minhas";
  if(!(D.erro&&Date.now()-D.erro<15000))garantir(); /* recarga (tempo real, gravação): o conteúdo anterior fica na tela até o novo chegar; depois de uma falha, só tenta de novo sozinha após 15 s */
  const meu=meuColab();const hoje=isoD(hojeD());
  const minhas=z=>D.escopo==="equipe"?(esc.tudo||(esc.nucleos||[]).includes(z.nucleo)||(meu&&z.responsavel_id===meu.id)):(!meu||z.responsavel_id===meu.id);
  const prazos=D.prazos.filter(minhas);const tarefas=D.tarefas.filter(minhas);
  const atrasadas=prazos.filter(z=>z.faixa==="atrasada"),fatais=prazos.filter(z=>z.prazo_fatal&&["atrasada","hoje","d7"].includes(z.faixa));
  // agenda do mês em foco (mesma consulta da V2: v_agenda do mês), para compromissos de hoje/semana
  if(!D.foco.dia)D.foco.dia=hoje;const dsel=parseD(D.foco.dia);
  if(!D.cal.ref||D.cal.ref.getMonth()!==dsel.getMonth()||D.cal.ref.getFullYear()!==dsel.getFullYear()){D.cal.ref=new Date(dsel.getFullYear(),dsel.getMonth(),1);D.cal.chave=null}
  const ini=(()=>{const x=new Date(D.cal.ref);const dow=(x.getDay()+6)%7;x.setDate(x.getDate()-dow);return x})();carregarAgendaMes(ini,addDia(ini,42));
  const porDia=itensPorDia(prazos,meu);const ord=l=>[...l].sort((a,b)=>(a.atrasada?0:1)-(b.atrasada?0:1)||(a.fatal?0:1)-(b.fatal?0:1)||((a.hora||"99")<(b.hora||"99")?-1:1)||(a.dia<b.dia?-1:1));
  const evHoje=(porDia[hoje]||[]).filter(i=>i.k==="evento").length;
  // resumo: só o que existe. Uma fileira de zeros não é informação de trabalho; sem nada, uma frase calma no mesmo lugar.
  const venHoje=(porDia[hoje]||[]).filter(i=>i.k==="prazo").length;
  // faixa do dia (Figma de 18/11): o que pede ação HOJE, na ordem em que deve ser feito. "Fatais em 7 dias" e o total de abertas saíram daqui:
  // continuam em Tarefas e prazos; publicações a analisar só entram quando a classificação ADVBox (0116) estiver em uso, para não somar o acervo antigo.
  const nFatHoje=prazos.filter(z=>z.prazo_fatal&&fatalDeZ(z)===hoje).length,paraHoje=Math.max(0,venHoje-nFatHoje),nAv=window.PP_AVISOS?.naoLidos?.()||0;
  const itensRes=[{n:nFatHoje,label:nFatHoje===1?"prazo fatal hoje":"prazos fatais hoje",tom:"crit"},{n:atrasadas.length,label:atrasadas.length===1?"atrasada":"atrasadas",tom:atrasadas.length?"late":"zero"},{n:paraHoje,label:paraHoje===1?"tarefa para hoje":"tarefas para hoje",tom:""},{n:evHoje,label:evHoje===1?"compromisso hoje":"compromissos hoje",tom:""},{n:nAv,label:nAv===1?"aviso não lido":"avisos não lidos",tom:""}].filter(i=>i.n>0);
  const resumo=itensRes.length?NPUI.resumo(itensRes,{quadros:true}):el("div",{class:"np-resumo np-resumo-calmo",role:"status","aria-live":"polite"},D.escopo==="equipe"?"Nada pendente na equipe":"Nada pendente para você");
  // quem vê a equipe e está em "Minhas": o que a equipe tem de crítico aparece numa linha, com o caminho para ver
  const podeEquipe=!!(esc.tudo||esc.nucleos);const daEquipe=z=>esc.tudo||(esc.nucleos||[]).includes(z.nucleo)||(meu&&z.responsavel_id===meu.id);
  const eqP=podeEquipe&&D.escopo==="minhas"?D.prazos.filter(daEquipe):[];// só o que está POR VIR (hoje e 7 dias): prazo vencido da equipe não entra nesta linha — ele aparece, com contexto, em "Equipe" e em Tarefas.
  // Um total de atrasos de todo o escritório na abertura da Home lê-se como alarme pessoal, e hoje inclui registros em conciliação com o ADVBox.
  const naoMeu=z=>!(meu&&z.responsavel_id===meu.id);const eqFat=eqP.filter(z=>naoMeu(z)&&z.prazo_fatal&&["hoje","d7"].includes(z.faixa)).length,eqHoje=eqP.filter(z=>naoMeu(z)&&z.faixa==="hoje").length;
  const irEquipe=()=>{D.escopo="equipe";try{localStorage.setItem("pp-painel-escopo","equipe")}catch(_){}render()};
  const chips=[];const C=o=>{const c=NPUI.chip(o);chips.push(c);return c};
  if(esc.tudo||esc.nucleos){C({label:"Minhas",on:D.escopo==="minhas",grupo:"escopo",onclick:()=>{D.escopo="minhas";try{localStorage.setItem("pp-painel-escopo","minhas")}catch(_){}render()}});C({label:esc.tudo?"Equipe":"Jurídico",on:D.escopo==="equipe",grupo:"escopo",onclick:()=>{D.escopo="equipe";try{localStorage.setItem("pp-painel-escopo","equipe")}catch(_){}render()}})}
  const f=D.foco;const seg=NPUI.seg([["dia","Hoje"],["semana","Semana"],["mes","Mês"]],f.modo,k=>{f.modo=k;f.so=false;if(k==="dia")f.dia=hoje;NPUI.vt(()=>render())},"Período");
  const mover=n=>{f.so=false;const d=parseD(f.dia);if(f.modo==="mes")d.setMonth(d.getMonth()+n);else d.setDate(d.getDate()+n*(f.modo==="semana"?7:1));f.dia=isoD(d);render()};
  const nav=f.modo==="dia"&&f.dia===hoje?null:el("span",{class:"np-nav-per",role:"group","aria-label":"Navegar no período"},NPUI.ib("chevE","Anterior",()=>mover(-1)),NPUI.btn("Hoje",{variante:"ghost",onclick:()=>{f.dia=hoje;f.so=false;render()}}),NPUI.ib("chevD","Próximo",()=>mover(1)));
  const navSempre=f.modo==="dia"&&f.dia===hoje?el("span",{class:"np-nav-per",role:"group","aria-label":"Navegar no período"},NPUI.ib("chevE","Dia anterior",()=>mover(-1)),NPUI.ib("chevD","Próximo dia",()=>mover(1))):nav;
  const direita=[seg,navSempre,NPUI.ib("sino","Receber resumo agora (Discord/WhatsApp, o mesmo das 8h)",enviarResumo),readOnly()?null:NPUI.btn("Nova tarefa",{variante:"pri",icone:"mais",onclick:()=>window.PP_TAREFAS?.nova?.()})];
  v.append(NPUI.toolbar({resumo,filtros:chips.length?chips:null,direita}));NPUI.reancorarPop();
  const obra=el("div",{class:"np-obra np-hoje-obra"});H3.obra=obra;const corpo=el("div",{class:"np-corpo"});
  // saudação + data (serifa) — substitui o cabeçalho da V2
  const nomeEq=esc.tudo?"equipe":"Jurídico";
  const linhaEq=eqFat>0||eqHoje>0?el("p",{class:"np-hoje-eq"},esc.tudo?"Na equipe: ":"No Jurídico: ",[eqHoje>0?[el("b",{},String(eqHoje)),eqHoje===1?" prazo vence hoje":" prazos vencem hoje"]:null,eqFat>0&&eqHoje>0?" · ":null,eqFat>0?[el("b",{},String(eqFat)),eqFat===1?" fatal nos próximos 7 dias":" fatais nos próximos 7 dias"]:null].flat().filter(Boolean)," ",el("button",{type:"button",class:"lnk",onclick:irEquipe},esc.tudo?"Ver a equipe":"Ver o Jurídico")):null;
  // saudação no topo da tela, acima da faixa (Figma de 18/11); a linha da equipe vai para o fim dos grupos
  v.prepend(el("div",{class:"np-hoje-h np-hoje-topo"},el("h1",{},`${sauda}${nome?", "+nome:""}.`),el("span",{class:"np-hoje-d"},dsel.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}).replace(/^./,c=>c.toUpperCase()))));
  // cronômetro rodando (Agora) — mesma leitura e as mesmas ações da V2
  if(!AG.ok)carregarAgora(meu);
  if(AG.cron){const t=D.tarefas.find(x=>x.id===AG.cron.tarefa_id);const rel=el("b",{class:"np-cron"},"00:00:00");const tick=()=>{const s0=Math.max(0,Math.floor((Date.now()-new Date(AG.cron.inicio).getTime())/1000));rel.textContent=`${String(Math.floor(s0/3600)).padStart(2,"0")}:${String(Math.floor(s0%3600/60)).padStart(2,"0")}:${String(s0%60).padStart(2,"0")}`};tick();clearInterval(AG.t);AG.t=setInterval(tick,1000);
    const cli=(S.clientes||[]).find(c=>c.id===AG.cron.cliente_id)?.nome;
    corpo.append(el("div",{class:"np-agora",role:"status"},NPUI.marca("trabalhando agora","ok"),rel,el("span",{class:"tx"},t?t.titulo:(AG.cron.descricao||"atividade")),cli?el("span",{class:"ctx"},cli):null,el("span",{class:"np-agora-a"},t?NPUI.btn("Abrir",{variante:"ghost",onclick:()=>window.PP_TAREFAS?.abrir(t.id)}):null,NPUI.btn("Pausar",{variante:"ghost",onclick:async()=>{try{/* 19/12: sem tarefa (cronômetro avulso ou de compromisso), parar abre "O que foi feito?" */if(!t&&window.PP_TS?.pararEDetalhar){await window.PP_TS.pararEDetalhar({});AG.ok=false;render();return}const ap=await window.PP_TS?.pararDireto({});toast(ap?"Tempo gravado":"Cronômetro parado sem gravar horas");AG.ok=false;render()}catch(err){toast(err.message)}}}))))}
  const atrasados0=Object.entries(porDia).filter(([k])=>k<hoje).flatMap(([,l])=>l.filter(i=>i.atrasada));
  // prazos fatais de hoje: TODAS as origens de v_prazos (tarefa, processo; negociação nunca é fatal na view). "Confirmar protocolo"
  // (concluirComNota, regra da controladoria) só existe para tarefa; processo abre a ficha. Esses itens saem de "Para hoje" (sem repetição).
  const fataisHoje=prazos.filter(z=>z.prazo_fatal&&fatalDeZ(z)===hoje);const fatalIds=new Set(fataisHoje.map(z=>"prazo:"+z.origem+":"+z.id));
  /* tarefa cujo fatal é hoje e o ideal já passou aparece só em "Prazos fatais de hoje", não também em "Atrasados" */
  const atrasados=atrasados0.filter(i=>!(i.k==="prazo"&&fatalIds.has("prazo:"+i.z.origem+":"+i.z.id)));
  const G=[];
  if(f.modo==="dia"){
    if(f.dia===hoje){
      // prazos fatais de hoje — regra da controladoria (protocolo até meio-dia + confirmação) preservada: botão "Confirmar protocolo" chama concluirComNota
      if(fataisHoje.length){const tarde=new Date().getHours()>=12;const itens=fataisHoje.map(z=>{const p=NPUI.prazoTxt(z.prazo);const t=z.origem==="tarefa"?D.tarefas.find(x=>x.id===z.id):null;const i={k:"prazo",z,dia:z.prazo,atrasada:false,fatal:true};
          // "meio-dia" é a META INTERNA da controladoria (protocolar no dia fatal até 12h e confirmar), não o horário de vencimento do prazo
          const acao=t&&!readOnly()?NPUI.btn("Confirmar protocolo",{variante:"pri",onclick:()=>window.PP_TAREFAS?.concluirComNota?.(t)}):z.origem==="processo"?NPUI.btn("Abrir cliente · Processos",{variante:"ghost",title:"Abre a ficha do cliente na aba Processos",onclick:()=>abrirItemDia(i)}):null;
          return NPUI.linha({id:"fatal:"+z.origem+":"+z.id,regua:"fatal",prazo:{curta:"hoje",rel:tarde?"meta interna 12h passou":"meta interna: até 12h",exata:"Vence hoje. Meta interna da controladoria: protocolar até 12h e confirmar (não é o horário legal de vencimento).",tom:"crit"},titulo:z.descricao,contexto:ctxV3([z.cliente_nome,z.origem==="processo"?"prazo processual":null]),direita:[NPUI.marca("fatal","crit"),z.origem==="processo"?NPUI.marca("processo"):null,NPUI.quem(z.responsavel_nome),acao],onOpen:()=>abrirItemDia(i),titleAbrir:z.origem==="tarefa"?"Abrir a tarefa":"Abrir a ficha do cliente (aba Processos)"})});
        G.push(NPUI.grupo({id:"fatais",titulo:"Prazos fatais de hoje — protocolar até 12h e confirmar"+(tarde?" (12h já passou)":""),n:fataisHoje.length,tom:"crit",aberto:true,itens}))}
      /* 04/12 (sócia): dia escolhido no calendário = só aquele dia. Em hoje, saem os atrasados e os próximos 3 dias; um atalho traz o dia completo de volta. */
      const soDia=!!f.so;const diaCompleto=()=>{f.so=false;NPUI.vt(()=>render())};
      if(atrasados.length&&!soDia)G.push(grupoHojeV3("atrasados","Atrasados — resolver primeiro",ord(atrasados),{tom:"crit"}));
      const hojeSemFatais=(porDia[hoje]||[]).filter(i=>!(i.k==="prazo"&&fatalIds.has("prazo:"+i.z.origem+":"+i.z.id)));
      G.push(grupoHojeV3("hoje","Para hoje",ord(hojeSemFatais),{vazio:fataisHoje.length?"Além dos prazos fatais, nada mais vence hoje.":D.escopo==="minhas"?"Nada vence hoje para você.":"Nada vence hoje.",comDia:false,acao:{label:"Ver a semana",fn:()=>{f.modo="semana";f.so=false;NPUI.vt(()=>render())}}}));
      if(soDia)G.push(el("p",{class:"np-hoje-so",role:"status"},"Mostrando só o dia de hoje. ",el("button",{type:"button",class:"lnk",onclick:diaCompleto},atrasados.length?"Ver também os atrasados e os próximos dias":"Ver também os próximos dias")));
      else{const prox=[1,2,3].map(n=>isoD(addDia(dsel,n))).flatMap(k=>porDia[k]||[]);G.push(grupoHojeV3("prox","Próximos 3 dias",ord(prox),{vazio:"Nada nos próximos três dias."}))}
    }else G.push(grupoHojeV3("dia","Neste dia",ord(porDia[f.dia]||[]),{vazio:"Nada neste dia.",comDia:false}));
  }else if(f.modo==="semana"){
    const seg0=(()=>{const x=new Date(dsel);x.setDate(x.getDate()-((x.getDay()+6)%7));return x})();const semDias=[...Array(7)].map((_,i)=>isoD(addDia(seg0,i)));
    if(semDias.includes(hoje)&&atrasados.length)G.push(grupoHojeV3("atrasados","Atrasados",ord(atrasados),{tom:"crit"}));
    semDias.forEach(k=>{const l=porDia[k]||[];const d=parseD(k);const lbl=d.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric"}).replace(/^./,c=>c.toUpperCase())+(k===hoje?" · hoje":"");if(l.length||k===hoje)G.push(grupoHojeV3("d"+k,lbl,ord(l),{vazio:k===hoje?"Nada vence hoje.":null,comDia:false,aberto:k>=hoje}))});
    if(!G.length)corpo.append(NPUI.vazio({titulo:"Nada nesta semana",texto:"Nenhum prazo ou compromisso nesta semana."}));
  }else{
    const mesK=f.dia.slice(0,7);const dias=Object.keys(porDia).filter(k=>k.slice(0,7)===mesK).sort();
    dias.forEach(k=>{const d=parseD(k);G.push(grupoHojeV3("d"+k,d.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric"}).replace(/^./,c=>c.toUpperCase())+(k===hoje?" · hoje":""),ord(porDia[k]),{comDia:false,aberto:k>=hoje}))});
    if(!dias.length)corpo.append(NPUI.vazio({titulo:"Nada marcado neste mês",texto:"Nenhum prazo ou compromisso no mês."}));
  }
  G.filter(Boolean).forEach(g=>corpo.append(g));
  /* 04/12 (sócia): em "Minhas" não há mais o demonstrativo da equipe (linha "Na equipe: …"): quem pode ver a equipe usa a aba Equipe. */
  // atividade recente — por último, recolhida por padrão (mesmo filtro de setor da V2)
  const SETORES={"":"Todos",juridico:"Jurídico",comercial:"Comercial",marketing:"Marketing",administrativo:"Administrativo"};const SETOR_DE={juridico:"juridico",acordos:"juridico",acompanhamento_pj:"juridico",comercial:"comercial",marketing:"marketing",administrativo:"administrativo",pos_vendas:"comercial",rh:"administrativo",socios:"administrativo"};
  const escAtv=PP.escopoTarefas?.()||{tudo:true};D.atvSetor=D.atvSetor??(()=>{try{return localStorage.getItem("pp-painel-atv")||""}catch(_){return ""}})();
  /* 04/12 (sócia): em "Minhas", a atividade recente também é só a da pessoa (tarefas dela, abertas por ela ou em que ela agiu); a da equipe fica na aba Equipe */
  const soMinhas=D.escopo==="minhas";
  const atvOk=e=>{const t=D.tarefas.find(x=>x.id===e.tarefa_id);const minha=(t&&((meu&&t.responsavel_id===meu.id)||t.created_by===PP.perfil?.id))||e.autor===PP.perfil?.id;
    if(soMinhas)return !!minha;if(escAtv.tudo)return !D.atvSetor||(t&&SETOR_DE[t.nucleo]===D.atvSetor);if(!t)return false;return minha||(escAtv.nucleos||[]).includes(t.nucleo)};
  const eventosVis=D.eventos.filter(atvOk).slice(0,12);
  const itensAtv=eventosVis.map(e=>{const t=D.tarefas.find(x=>x.id===e.tarefa_id);const d=new Date(e.criado_em);const p=NPUI.prazoTxt(isoD(d),String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"));
    // frase inteira: quem · o que · em quê. Sem autor = rotina do sistema; tarefa fora do que está carregado = "uma tarefa" (nunca frase cortada)
    const STV={aberta:"A fazer",em_andamento:"Fazendo",concluida:"Concluída",cancelada:"Cancelada"};const dePara=e.de||e.para?` de ${STV[e.de]||e.de||"—"} para ${STV[e.para]||e.para||"—"}`:"";
    const oque=e.tipo==="prazo_alterado"?`adiou o prazo de ${e.de||"—"} para ${e.para||"—"}:`:e.tipo==="reatribuida"?`passou de ${e.de||"—"} para ${e.para||"—"}:`:e.tipo==="status"?`mudou o status${dePara}:`:(EVENTO[e.tipo]||e.tipo);
    return NPUI.linha({id:"atv:"+e.id,prazo:p,titulo:[el("b",{},e.autor_nome||"Sistema")," ",oque.trim()," ",el("span",{class:"np-atv-t"+(t?"":" np-atv-s")},t?t.titulo:"uma tarefa fora da sua lista")],contexto:e.nota?["“"+String(e.nota).slice(0,120)+"”"]:null,direita:[],onOpen:()=>{if(t)window.PP_TAREFAS?.abrir(t.id)},titleAbrir:t?"Abrir a tarefa":"Tarefa fora da sua lista"})});
  const atvHead=escAtv.tudo&&!soMinhas?el("div",{class:"np-atv-f"},Object.entries(SETORES).map(([k,l])=>NPUI.chip({label:l,on:D.atvSetor===k,grupo:"setor",onclick:()=>{D.atvSetor=k;try{localStorage.setItem("pp-painel-atv",k)}catch(_){}render()}}))):null;
  const gAtv=NPUI.grupo({id:"atividade",titulo:"Atividade recente"+(soMinhas?" · só as suas":escAtv.tudo?"":escAtv.nucleos?" · suas e do jurídico":" · só as suas"),n:eventosVis.length,aberto:NPUI.pref.get("np-hoje-g-atividade","0")==="1",onToggle:ab=>NPUI.pref.set("np-hoje-g-atividade",ab?"1":"0"),itens:itensAtv.length?itensAtv:[el("li",{class:"np-it np-it-vazia"},el("span",{class:"np-it-chk np-it-chk-vazio","aria-hidden":"true"}),el("span",{class:"np-it-prazo"}),el("span",{class:"np-it-abrir np-sem"},"Sem movimentação ainda."))]});
  // "Minhas" (04/12, sócia): sem o bloco de atividade recente — ele só aparece na visão da equipe
  if(atvHead)gAtv.querySelector(".np-grp-c>ul").prepend(el("li",{class:"np-atv-fl"},atvHead));if(!soMinhas)corpo.append(gAtv);
  corpo.append(NPUI.rodape("",[["crit","fatal"],["late","atrasado"],["hoje","hoje"]]));
  { const W=widgetsHojeV3(porDia,hoje);corpo.prepend(W.principal);obra.append(corpo,W.lado) } v.append(obra);
  H3.painel=NPUI.painel({obra,label:"Compromisso",onClose:()=>{H3.aberta=null}});
  if(H3.aberta){const [,id]=H3.aberta.split(":");const e=D.cal.agenda.find(x=>x.id===id);if(e){const i={k:"evento",e,atrasada:false};abrirPainelHojeV3(i,null)}else H3.aberta=null}
}
document.head.append(el("style",{},`html.np-casca-v3 .np-hoje-topo{flex-direction:column;align-items:flex-start!important;row-gap:2px!important;padding:6px 0 10px!important}html.np-casca-v3 .np-hoje-topo h1{font-size:28px!important;line-height:36px!important}html.np-casca-v3 .np-corpo>p.np-hoje-eq{margin:14px 0 4px}@media (max-width:600px){html.np-casca-v3 .np-hoje-topo h1{font-size:24px!important;line-height:30px!important}}html.np-casca-v3 .np-hoje-h{display:flex;align-items:baseline;column-gap:14px;row-gap:4px;flex-wrap:wrap;padding:14px 0 14px}html.np-casca-v3 .np-hoje-h h1{font:500 var(--np-fs-7)/1.15 var(--np-display);margin:0;color:var(--np-text)}html.np-casca-v3 .np-hoje-d{font:400 var(--np-fs-2)/1.3 var(--np-ui);color:var(--np-text-3)}
html.np-casca-v3 .np-hoje-so{margin:10px 4px 0;font:400 var(--np-fs-2)/1.45 var(--np-ui);color:var(--np-text-2)}html.np-casca-v3 .np-hoje-eq{flex:1 0 100%;margin:0;font:400 var(--np-fs-2)/1.45 var(--np-ui);color:var(--np-text-2)}html.np-casca-v3 .np-hoje-eq b{font:500 var(--np-fs-5)/1 var(--np-display);font-variant-numeric:tabular-nums;color:var(--np-text)}html.np-casca-v3 .np-hoje-eq b.crit{color:var(--np-crit)}html.np-casca-v3 .np-hoje-eq .lnk{margin-left:6px}
html.np-casca-v3 .np-resumo-calmo{font:400 var(--np-fs-5)/1.2 var(--np-display);color:var(--np-text-2)}html.np-casca-v3 .np-atv-fl{list-style:none}html.np-casca-v3 .np-atv-s{font-style:normal;color:var(--np-text-3)}html.np-casca-v3 .np-it-vazia .lnk{font-style:normal;margin-left:6px}
html.np-casca-v3 .np-agora{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 12px;margin:0 0 10px;border:1px solid var(--np-line);border-left:3px solid var(--np-ok);border-radius:var(--np-r);background:var(--np-surface)}html.np-casca-v3 .np-agora .np-cron{font:500 var(--np-fs-3)/1 var(--np-display);font-variant-numeric:tabular-nums}html.np-casca-v3 .np-agora .tx{font:500 var(--np-fs-2)/1.3 var(--np-ui);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:48ch}html.np-casca-v3 .np-agora .ctx{color:var(--np-text-3);font-size:var(--np-fs-1)}html.np-casca-v3 .np-agora-a{margin-left:auto;display:flex;gap:4px}
html.np-casca-v3 .np-nav-per{display:inline-flex;align-items:center;gap:2px}html.np-casca-v3 .np-atv-f{display:flex;gap:4px;flex-wrap:wrap;padding:6px 10px 2px}html.np-casca-v3 .np-atv-t{color:var(--np-text-2);font-weight:400}html.np-casca-v3 .np-atv-t::before{content:"— "}
html.np-casca-v3 .np-it-vazia{color:var(--np-text-3);cursor:default}html.np-casca-v3 .np-it-vazia .np-it-abrir{cursor:default;font-style:normal}html.np-casca-v3 .np-txt{white-space:pre-wrap;font:400 var(--np-fs-2)/1.5 var(--np-ui);margin:0}
@media (max-width:600px){html.np-casca-v3 .np-agora .np-agora-a{margin-left:0;width:100%}}`));

{const _r=render;render=function(){_r();const v=$("#view-painel");if(!v)return;const eq=typeof equipe==="function"&&equipe();if(!eq&&S.tab==="painel")S.tab="clientes";v.hidden=S.tab!=="painel";if(S.tab==="painel"){if(hojeV3())renderPainelV3();else{v.classList.remove("np-v3");renderPainel()}}}}
window.PP_PAINEL={recarregar:()=>{D.ok=false;AG.ok=false;garantir()},v3:hojeV3};
window.__PP_LOGIN.then(()=>{if(typeof equipe==="function"&&equipe()){tempoReal();let salvo=null;try{salvo=localStorage.getItem("pp-tab")}catch(_){}if(!location.hash&&!salvo){S.tab="painel";render()}}});
})();
