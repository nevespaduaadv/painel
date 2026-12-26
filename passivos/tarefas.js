/* Módulo de tarefas, prazos e timesheet (Supabase: tarefas, apontamentos_horas e views v_tarefas, v_apontamentos,
   v_tarefas_pontualidade). Carregado depois de carteira.js; usa os utilitários globais do painel. Só equipe. */
(()=>{
"use strict";
const NUCLEOS={juridico:"Jurídico",acordos:"Acordos",acompanhamento_pj:"Acompanhamento PJ",pos_vendas:"Pós-vendas",comercial:"Comercial",marketing:"Marketing",administrativo:"Administrativo",rh:"RH",socios:"Sócios"};
const STATUS={aberta:"A fazer",em_andamento:"Fazendo",concluida:"Feita",cancelada:"Cancelada"};
/* Tickets entre áreas: a tarefa fica "aguardando" outra área até alguém de lá responder */
const AREAS_TICKET={juridico:"Jurídico",comercial:"Comercial",marketing:"Marketing",financeiro:"Financeiro",atendimento:"Atendimento",administrativo:"Administrativo",socios:"Sócias"};
const minhasAreas=()=>{const p=PP.perfil||{};if(p.papel==="admin")return Object.keys(AREAS_TICKET);const a=new Set(p.acessos||[]);if(a.has("equipe"))a.add("administrativo");return Object.keys(AREAS_TICKET).filter(k=>a.has(k))};
const TICKETS_ATIVOS=false; // tickets desligados a pedido da gestão (05/11/2026); dados e rpcs continuam no banco
const ticketDe=t=>TICKETS_ATIVOS?(T.tickets?.[t.id]||null):null;
const diasAg=tk=>tk?.aguardando_desde?Math.floor((Date.now()-new Date(tk.aguardando_desde))/86400000):0;
const pillTicket=t=>{const tk=ticketDe(t);if(!tk)return null;const d=diasAg(tk);const sit=tk.sla_situacao||(d>=5?"critico":d>=2?"vencido":"no_prazo");return el("span",{class:"pill "+(sit==="critico"?"e3":sit==="vencido"?"e2":"c"),title:(tk.aguardando_motivo||"")+(tk.sla_dias!=null?` · SLA ${tk.sla_dias}d`:"")},"Aguardando "+(AREAS_TICKET[tk.aguardando_area]||tk.aguardando_area)+(d?` há ${d}d`:"")+(sit==="vencido"?" · SLA vencido":sit==="critico"?" · crítico":""))};
/* motivo de reagendamento: lista cadastrada pela gestão/controladoria (+ complemento quando o motivo pede) */
function campoMotivo(){
  const lista=T.motivos||[];const selM=sel({"":"— escolha o motivo —",...Object.fromEntries(lista.map(m=>[m.id,m.motivo]))},"");const comp=el("textarea",{rows:2,placeholder:"Complemento (opcional, ou obrigatório para “Outro”)",style:"margin-top:6px"});
  const wrap=el("div",{class:"f full",style:"display:none;border-left:3px solid var(--warn);padding-left:10px"},el("label",{},"Motivo do reagendamento (obrigatório)"),lista.length?selM:el("div",{class:"note"},"Nenhum motivo cadastrado — a gestão cadastra em Gestão → Configurações."),comp,el("div",{class:"help"},"Fica no histórico da tarefa; gestão e controladoria recebem o aviso."));
  const valor=()=>{const m=lista.find(x=>x.id===selM.value);if(!m)return null;if(m.exige_complemento&&!comp.value.trim())return null;return m.motivo+(comp.value.trim()?": "+comp.value.trim():"")};
  return {wrap,valor,mostrar:v=>{wrap.style.display=v?"":"none"}};
}
function encaminharArea(t,depois){
  if(tarefasV3())return;
  const area=sel(AREAS_TICKET,minhasAreas().includes("financeiro")?"socios":"financeiro");const motivo=el("textarea",{rows:3,placeholder:"O que você precisa que a área faça ou decida? Ex.: aprovar a proposta de 40% do Itaú; confirmar se o boleto de outubro foi pago."});const arq=el("input",{type:"file",multiple:""});
  const body=el("div",{class:"form"},field("tk-area","Encaminhar para a área",area),el("div",{class:"f full"},el("label",{},"O que você precisa (obrigatório)"),motivo,el("div",{class:"help"},"A tarefa fica marcada como “aguardando” essa área, com o tempo parado visível para todos. Quem atende a área recebe aviso no sino e responde aqui mesmo. Você continua responsável pela tarefa.")),el("div",{class:"f full"},el("label",{},"Anexar (ex.: a minuta para aprovação)"),arq));
  modal("Abrir ticket: "+t.titulo,body,async()=>{if(!motivo.value.trim())throw new Error("Diga o que você precisa da área");const {error}=await SB.rpc("tarefa_encaminhar",{p_tarefa:t.id,p_area:area.value,p_motivo:motivo.value.trim()});if(error)throw new Error(error.message);if(arq.files.length)await comentar(t.id,"Anexo do ticket: "+[...arq.files].map(f=>f.name).join(", "),[...arq.files]);toast("Ticket aberto para "+AREAS_TICKET[area.value]);T.tickets=null;depois?.()});
  const btn=$("#modalHost button.btn.primary");if(btn)btn.textContent="Abrir ticket";
}
function responderTicket(t,depois){
  if(tarefasV3())return;
  const tk=ticketDe(t);const resp=el("textarea",{rows:3,placeholder:"Resposta/decisão da área. Ex.: aprovado até 45%; boleto pago em 30/10."});const arq=el("input",{type:"file",multiple:""});
  const body=el("div",{class:"form"},el("div",{class:"f full"},el("label",{},"Pedido de "+(tk?.aguardando_por_nome||"—")+" para "+(AREAS_TICKET[tk?.aguardando_area]||"")),el("div",{style:"white-space:pre-wrap;padding:8px 10px;background:var(--bg-soft,#f6f5f2);border-radius:8px"},tk?.aguardando_motivo||"")),el("div",{class:"f full"},el("label",{},"Resposta (obrigatório)"),resp,el("div",{class:"help"},"Libera a tarefa; quem pediu e o responsável recebem a resposta no sino e no histórico.")),el("div",{class:"f full"},el("label",{},"Anexar (ex.: a minuta corrigida)"),arq));
  modal("Responder ticket: "+t.titulo,body,async()=>{if(!resp.value.trim())throw new Error("Escreva a resposta");const {error}=await SB.rpc("tarefa_responder",{p_tarefa:t.id,p_resposta:resp.value.trim()});if(error)throw new Error(error.message);if(arq.files.length)await comentar(t.id,"Anexo da resposta: "+[...arq.files].map(f=>f.name).join(", "),[...arq.files]);toast("Ticket respondido");T.tickets=null;depois?.()});
  const btn=$("#modalHost button.btn.primary");if(btn)btn.textContent="Responder";
}
const PRIORIDADE={1:"Alta",2:"Normal",3:"Baixa"};
const FAIXAS=[["atrasada","Atrasadas","e3"],["hoje","Hoje","e3"],["d7","Até 7 dias","e2"],["d15","Até 15 dias","g"],["d30","Até 30 dias","g"],["depois","Depois de 30 dias",""],["sem_prazo","Sem prazo",""],["fechada","Concluídas / canceladas",""]];
const TIPOS_ATIV={solicitacao_documentos:"Solicitação de documentos",requerimento_bacen:"Requerimento ao Bacen",analise_contrato:"Análise de contrato",parecer_tecnico:"Parecer técnico",contato_banco:"Contato com jurídico do banco",proposta_acordo:"Proposta de acordo",reuniao_cliente:"Reunião com cliente",ata:"Ata",protocolo:"Protocolo",andamento:"Andamento processual",peticao:"Petição",audiencia:"Audiência",atendimento:"Atendimento",interno:"Interno / administrativo",outro:"Outro"};
const hojeISO=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const addD=(s,n)=>{const d=parseD(s);d.setDate(d.getDate()+n);return iso(d)};
const horasFmt=h=>{h=+h||0;const hh=Math.floor(h),mm=Math.round((h-hh)*60);return mm?`${hh}h${String(mm).padStart(2,"0")}`:`${hh}h`};

const JANELA_DIAS=30; // fechadas (feitas/canceladas) mais antigas que isto só vêm sob pedido: "Carregar anteriores" ou a aba Tarefas do cliente
const SEM_RESP="__sem"; // valor do seletor "Ver tarefas de": tarefas sem responsável
const T={tarefas:[],colab:[],processos:[],ok:false,carregando:false,antigas:new Set(),cliOk:new Set(),respIni:false,f:{status:"abertas",resp:"",nucleo:"",cliente:"",fatais:false},
         ap:{data:hojeISO(),colab:null,semana:null,lista:[],periodoIni:null,periodoFim:null,rel:null,pont:[]}};

/* ---------- Dados ---------- */
async function carregar(){
  if(T.carregando)return;T.carregando=true;
  try{
    /* Carga leve: todas as abertas + as fechadas dos últimos JANELA_DIAS dias (feita: pela data de conclusão; cancelada: pela última
       alteração). O histórico mais antigo fica no banco e só vem quando alguém pede. Em páginas de 1000 (limite da API). */
    const desde=addD(hojeISO(),-JANELA_DIAS)+"T00:00:00-03:00";
    const todasTarefas=async()=>{const [a,f]=await Promise.all([
        npTodas(()=>SB.from("v_tarefas").select("*").in("status",["aberta","em_andamento"]).order("prazo",{ascending:true,nullsFirst:false}).order("id")),
        npTodas(()=>SB.from("v_tarefas").select("*").or(`and(status.eq.concluida,concluida_em.gte.${desde}),and(status.eq.cancelada,updated_at.gte.${desde})`).order("id"))]);
      if(a.error||f.error)return {data:null,error:a.error||f.error};return {data:[...new Map(a.data.concat(f.data).map(l=>[l.id,l])).values()],error:null}};
    SB.from("tarefas").select("id,recorrencia,recorrencia_ate").not("recorrencia","is",null).then(r=>{T.recor=r.error||!Array.isArray(r.data)?null:Object.fromEntries(r.data.map(x=>[x.id,x]))},()=>{T.recor=null});
    const [t,c,p,tk,mo]=await Promise.all([todasTarefas(),SB.from("colaboradores").select("id,perfil_id,nome,apelido,nucleo,ativo").order("nome"),npTodas(()=>SB.from("processos").select("id,cliente_id,numero_cnj,parte_contraria").order("id")),SB.from("v_tickets").select("*"),SB.from("motivos_reagendamento").select("*").eq("ativo",true).order("ordem")]);
    if(t.error)throw t.error;
    T.tarefas=t.data;T.antigas=new Set();T.cliOk=new Set();T.colab=c.data||[];T.processos=p.data||[];T.tickets=Object.fromEntries((tk.data||[]).map(x=>[x.id,x]));T.motivos=mo.error?null:(mo.data||[]);T.ok=true;T.erro=null;T.jaCarregou=true;
    // primeira carga: a tela abre nas tarefas em que a pessoa é a RESPONSÁVEL (quem pode ver as de outros troca no seletor "Ver tarefas de").
    // 14/12 (sócia): valia só para quem tem permissão de equipe; os demais viam junto, como se fossem suas, as tarefas que abriram para outra pessoa.
    if(!T.respIni){T.respIni=true;const m=meuColab();if(m&&!T.f.resp&&!T.f.cliente)T.f.resp=m.id}
  }catch(e){console.warn("tarefas",e);T.erro=String(e.message||e);toast("Não foi possível carregar as tarefas")}
  finally{T.carregando=false}
  render();
}
function garantir(){if(!T.ok&&!T.carregando)carregar();return T.ok}
const juntar=linhas=>{const m=new Map(T.tarefas.map(t=>[t.id,t]));for(const l of linhas||[])m.set(l.id,l);T.tarefas=[...m.values()]};
/* 25/12: os filtros em uso são os de abertura da tela? (para a tela vazia dizer para que serve, em vez de "Nada com esses filtros") */
const filtroNoPadrao=()=>{try{const a=filtroPadrao(),b=T.f||{};return Object.keys(a).every(k=>(a[k]||"")===(b[k]||""))}catch(_){return false}};
const filtroPadrao=()=>{const m=meuColab();return {status:"abertas",resp:m?m.id:"",nucleo:"",cliente:"",fatais:false,tickets:"",cadeias:false,q:"",natureza:"",pedidas:false}};
/* histórico anterior à janela, sob pedido: de uma pessoa (seletor), das sem responsável ou de todos ("") */
const chaveAntigas=resp=>resp||"*";
const antigasOk=resp=>T.antigas.has("*")||T.antigas.has(chaveAntigas(resp));
async function carregarAnteriores(resp){
  const desde=addD(hojeISO(),-JANELA_DIAS)+"T00:00:00-03:00";
  const {data,error}=await npTodas(()=>{let q=SB.from("v_tarefas").select("*").or(`and(status.eq.concluida,or(concluida_em.lt.${desde},concluida_em.is.null)),and(status.eq.cancelada,updated_at.lt.${desde})`);
    if(resp===SEM_RESP)q=q.is("responsavel_id",null);else if(resp)q=q.eq("responsavel_id",resp);return q.order("id")});
  if(error){toast("Não foi possível carregar as tarefas anteriores");return false}
  juntar(data);T.antigas.add(chaveAntigas(resp));return true;
}
/* aba Tarefas do cliente: traz as fechadas daquele cliente (uma vez por carga) */
async function carregarCliente(cid){
  if(!cid||T.cliOk.has(cid)||T.antigas.has("*"))return;T.cliOk.add(cid);
  const {data,error}=await npTodas(()=>SB.from("v_tarefas").select("*").eq("cliente_id",cid).in("status",["concluida","cancelada"]).order("id"));
  if(error){T.cliOk.delete(cid);return}
  if((data||[]).some(l=>!T.tarefas.some(t=>t.id===l.id))){juntar(data);render()}
}
/* tempo real: em vez de recarregar tudo, busca só as linhas que mudaram */
const rtIds=new Set();
async function aplicarMudancas(){
  const ids=[...rtIds];rtIds.clear();if(!ids.length||!T.ok)return;
  if(ids.length>80){T.ok=false;garantir();return}
  const {data,error}=await SB.from("v_tarefas").select("*").in("id",ids);
  if(error){T.ok=false;garantir();return}
  const vivos=new Set((data||[]).map(l=>l.id));T.tarefas=T.tarefas.filter(t=>!ids.includes(t.id)||vivos.has(t.id));juntar(data);render();
}
let rtT=null;
function tempoReal(){
  const ch=SB.channel("tarefas");
  ch.on("postgres_changes",{event:"*",schema:"public",table:"tarefas"},(p)=>{const id=p?.new?.id||p?.old?.id;clearTimeout(rtT);if(!id||!T.ok){rtT=setTimeout(()=>{T.ok=false;garantir()},400);return}rtIds.add(id);rtT=setTimeout(aplicarMudancas,400)});
  ch.on("postgres_changes",{event:"*",schema:"public",table:"apontamentos_horas"},()=>{clearTimeout(rtT);rtT=setTimeout(()=>{T.ok=false;if(S.tab==="horas")carregarHoras();else garantir()},400)});
  ch.subscribe();
}
const meuColab=()=>T.colab.find(c=>c.perfil_id===PP.perfil?.id);
const nomeColab=id=>T.colab.find(c=>c.id===id)?.nome||"—";
const selColab=(v,vazio="—")=>sel({"":vazio,...Object.fromEntries(T.colab.filter(c=>c.ativo!==false||c.id===v).map(c=>[c.id,c.nome]))},v||"");
const selCliente=(v,vazio="— sem cliente —")=>sel({"":vazio,...Object.fromEntries([...S.clientes].sort((a,b)=>(a.nome||"").localeCompare(b.nome||"")).map(c=>[c.id,c.nome]))},v||"");
const check=(label,checked,help)=>{const i=el("input",{type:"checkbox",style:"width:16px;height:16px;flex:none;margin:0;accent-color:var(--gold)"});i.checked=!!checked;const w=el("div",{class:"f",style:"justify-content:center"},el("label",{style:"display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);cursor:pointer;min-height:38px"},i,label),help?el("div",{class:"help"},help):null);return {wrap:w,input:i}};
function csv(nome,linhas,colunas){
  const esc=v=>{if(v==null)return"";v=typeof v==="object"?JSON.stringify(v):String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const txt="﻿"+[colunas.join(";"),...linhas.map(l=>colunas.map(c=>esc(l[c])).join(";"))].join("\r\n");
  const a=el("a",{href:URL.createObjectURL(new Blob([txt],{type:"text/csv;charset=utf-8"})),download:nome+".csv"});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
}

/* ---------- Lista de tarefas ---------- */
const escopoOk=t=>{const e=PP.escopoTarefas?.()||{tudo:true};if(e.tudo)return true;const meu=T.colab.find(c=>c.perfil_id===PP.perfil?.id);const minha=(meu&&t.responsavel_id===meu.id)||t.created_by===PP.perfil?.id;return minha||(e.nucleos||[]).includes(t.nucleo)};
const respOk=(t,resp)=>!resp||(resp===SEM_RESP?!t.responsavel_id:t.responsavel_id===resp);
/* 14/12 (sócia): tarefa que eu abri para outra pessoa não é minha — fica fora da minha lista e dos meus números, e é acompanhada no filtro "Abri para outros".
   Quem abriu continua avisado no sino quando ela é concluída, cancelada ou reagendada (0034/0083). */
const pedida=t=>{const m=meuColab();return !!PP.perfil?.id&&t.created_by===PP.perfil.id&&!(m&&t.responsavel_id===m.id)};
const quemOk=(t,f)=>f.pedidas?pedida(t):respOk(t,f.resp);
/* 15/12 (sócia): quem abriu a tarefa para outra pessoa não conclui a tarefa dela: só registra andamento. As administradoras continuam
   podendo concluir, com a confirmação abaixo. Trava de tela (o banco não mudou): vale em todos os caminhos de conclusão deste módulo. */
const concluirBloqueado=t=>pedida(t)&&!!t.responsavel_id&&PP.perfil?.papel!=="admin";
const msgBloqueio=t=>{const quem=t.responsavel_nome||nomeColab(t.responsavel_id)||"quem recebeu";return "Você abriu esta tarefa para "+quem+": só "+quem+" conclui. Use Registrar andamento para deixar o seu recado."};
/* concluir a tarefa que abri para outra pessoa encerra a tarefa DELA: pede confirmação antes (resolve true para seguir) */
const confirmarDeOutro=t=>new Promise(res=>{
  if(!(pedida(t)&&t.responsavel_id)||!window.NPUI?.confirmar){res(true);return}
  const quem=t.responsavel_nome||nomeColab(t.responsavel_id)||"outra pessoa";let sim=false;
  const p=NPUI.confirmar({titulo:"Concluir a tarefa de "+quem+"?",mensagem:"Você abriu esta tarefa para "+quem+". Concluir encerra a tarefa para "+quem+" também. Para só registrar o que você fez, use Registrar andamento.",confirmar:"Concluir mesmo assim",cancelar:"Voltar",onSim:()=>{sim=true}});
  Promise.resolve(p).then(()=>res(sim),()=>res(false));
});
/* ---------- número da tarefa (04/12, parecer do coordenador jurídico e da controller) ----------
   Toda tarefa tem um número próprio e curto (#1234), dado pelo banco (0141). As que vieram do ADVBox guardam também o número de lá
   (na descrição: "(ADVBox #…)"). A busca acha pelos dois; "#1234" escrito num comentário ou na descrição vira atalho para a tarefa. */
const numT=t=>t&&t.numero!=null?"#"+t.numero:"";
const advboxN=t=>(/\(ADVBox #(\d+)\)/.exec(String(t?.descricao||""))||[])[1]||"";
const semAc=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
/* consulta digitada: "#12", "12" ou um número do ADVBox procuram a tarefa pelo número (fora dos filtros); texto filtra a lista em tela */
const buscaNum=q=>{const m=/^#?\s*(\d{1,12})$/.exec(String(q||"").trim());return m?m[1]:null};
function buscarTarefas(lista,q){const n=buscaNum(q);
  if(n)return lista.filter(t=>String(t.numero)===n||advboxN(t)===n);
  const ql=semAc(q).trim().split(/\s+/).filter(Boolean);
  return lista.filter(t=>{const alvo=semAc([t.titulo,t.cliente_nome,t.numero_cnj,t.responsavel_nome,numT(t)].join(" "));return ql.every(w=>alvo.includes(w))})}
/* número pedido que não está na tela (feita há mais tempo, de outra pessoa): busca só essa linha; o banco decide se a pessoa pode ver */
const buscaRemota={q:null,achou:null};
async function buscarNoBanco(n){if(buscaRemota.q===n)return;buscaRemota.q=n;buscaRemota.achou=null;
  try{const r=await SB.from("v_tarefas").select("*").eq("numero",n).limit(1);let d=r.data||[];
    if(!d.length&&n.length>=6){const r2=await SB.from("v_tarefas").select("*").ilike("descricao","%(ADVBox #"+n+")%").limit(1);d=r2.data||[]}
    buscaRemota.achou=d.length>0;if(d.length)juntar(d)}catch(e){buscaRemota.achou=false}
  if(buscaNum(T.f.q)===n&&S.tab==="tarefas")render()}
async function abrirPorNumero(n){n=String(n);let t=T.tarefas.find(x=>String(x.numero)===n);
  if(!t){const {data}=await SB.from("v_tarefas").select("*").eq("numero",n).limit(1);t=(data||[])[0];if(t)juntar([t])}
  if(!t){toast("Tarefa #"+n+" não encontrada");return}
  if(tarefasV3()&&(V3.painel||S.tab!=="tarefas"))abrirPainelV3(t);else window.PP_TAREFAS.abrir(t.id)}
/* texto com atalhos: "#1234" (até 7 algarismos; o número do ADVBox, mais longo, fica como texto) abre a tarefa */
/* 15/12: "(continuação da tarefa <id>)" e "(nova tarefa: <id>)", gravados ao passar concluindo, apareciam com o identificador interno.
   Viram "#número" quando a tarefa está carregada; senão, um atalho "abrir" que leva à tarefa. */
const RE_TAREFA_ID=/(tarefa:?\s+)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
function comNumeros(texto){const bruto=String(texto||"");const ids=[];const s=bruto.replace(RE_TAREFA_ID,(tudo,antes,id)=>{const x=T.tarefas.find(y=>y.id===id.toLowerCase());if(x?.numero)return antes+"#"+x.numero;ids.push(id);return antes+"\u0001"+(ids.length-1)+"\u0001"});
  if(ids.length){const out=[];s.split(/\u0001(\d+)\u0001/).forEach((parte,k)=>{if(k%2){const id=ids[+parte];out.push(el("button",{type:"button",class:"lnk np-tnum-lnk",title:"Abrir a tarefa",onclick:e=>{e.stopPropagation();abrirTarefaCompleta(id)}},"abrir"))}else if(parte)out.push(...comNumerosSimples(parte))});return out}
  return comNumerosSimples(s)}
function comNumerosSimples(texto){const s=String(texto||""),out=[];let i=0;const re=/(^|[^\w#])#(\d{1,7})(?!\d)/g;let m;
  while((m=re.exec(s))){const ini=m.index+m[1].length;if(ini>i)out.push(s.slice(i,ini));const n=m[2];
    out.push(el("button",{type:"button",class:"lnk np-tnum-lnk",title:"Abrir a tarefa #"+n,onclick:e=>{e.stopPropagation();abrirPorNumero(n)}},"#"+n));i=ini+n.length+1}
  if(i<s.length)out.push(s.slice(i));return out.length?out:[s]}
/* 03/12 (sócia): a planilha sai com o que está na tela: só a pessoa escolhida em "Ver tarefas de" (todas, quando o filtro é toda a equipe)
   e os demais filtros (status, núcleo, cliente, fatais...). O nome do arquivo diz de quem é. */
function csvTarefas(lista){
  const f=T.f||{},slug=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const quem=f.resp===SEM_RESP?"sem-responsavel":f.resp?slug(T.colab.find(c=>c.id===f.resp)?.nome||"pessoa"):"toda-a-equipe";
  if(!lista.length){toast("Nenhuma tarefa com estes filtros para exportar");return}
  csv(["tarefas",quem,hojeISO()].join("-"),lista.map(t=>({...t,processo:t.numero_cnj||""})),["numero","natureza","titulo","cliente_nome","processo","responsavel_nome","nucleo","prazo","fatal_em","prazo_fatal","status","prioridade","faixa","horas_apontadas","concluida_em","created_at"]);
}
/* 17/12 (sócia + controladoria): planilha do dia da equipe. A tela mostra uma pessoa por vez; a rotina da controladoria é tirar, todo dia,
   tudo o que a equipe tem para aquele dia e repassar ao líder. Sai em Excel: aba "Tarefas e prazos" (em aberto com prazo ideal ou fatal no dia
   e, se marcado, as atrasadas) e aba "Compromissos" (os criados no sistema; os que só espelham uma tarefa e os vindos do Google ficam de fora).
   Só leitura. Sócias: tudo. Quem tem "tarefas da equipe": os núcleos que já enxerga na tela (PP.escopoTarefas).
   18/12 (sócia): a controladoria tira a planilha da equipe inteira, de todos os núcleos. Vale para quem tem "Gestão de horas"
   (PP.podeHorasGestao), que é o acesso da controladoria; a tela de Tarefas e prazos continua com o escopo de antes. */
const equipeInteiraNoDia=()=>{const e=PP.escopoTarefas?.()||{tudo:true};return !!(e.tudo||PP.podeHorasGestao)};
const podeEquipeNoDia=()=>{const e=PP.escopoTarefas?.()||{tudo:true};return !!(e.tudo||e.nucleos||PP.podeHorasGestao)};
async function dadosEquipeNoDia(dia,comAtrasadas){
  const CAMPOS="id,numero,titulo,natureza,cliente_nome,numero_cnj,responsavel_id,responsavel_nome,nucleo,prazo,fatal_em,prazo_fatal,hora,status,prioridade,criado_por_nome,created_at,created_by";
  const d0=new Date(dia+"T00:00:00"),d1=new Date(d0);d1.setDate(d1.getDate()+1);
  const [t,a]=await Promise.all([
    npTodas(()=>SB.from("v_tarefas").select(CAMPOS).in("status",["aberta","em_andamento"]).or(`prazo.lte.${dia},fatal_em.lte.${dia}`).order("id")),
    SB.from("v_agenda").select("titulo,inicio,fim,dia_inteiro,colaborador_nome,cliente_nome,numero_cnj,tipo,local,origem,tarefa_id").gte("inicio",d0.toISOString()).lt("inicio",d1.toISOString()).eq("cancelado",false).order("inicio")]);
  if(t.error)throw new Error(t.error.message);if(a.error)throw new Error(a.error.message);
  const ORD={"Fatal vencido":0,"Fatal no dia":1,"Do dia":2,"Atrasada":3};
  const todos=equipeInteiraNoDia();
  const tarefas=(t.data||[]).filter(x=>todos||escopoOk(x)).map(x=>{const f=fatalDe(x);
    const sit=f&&f<dia?"Fatal vencido":f===dia?"Fatal no dia":x.prazo===dia?"Do dia":"Atrasada";
    const ref=sit==="Fatal vencido"?f:x.prazo&&x.prazo<dia?x.prazo:null;
    return {...x,situacao:sit,fatal:f,atraso:ref?Math.round((parseD(dia)-parseD(ref))/864e5):null}})
    .filter(x=>comAtrasadas||x.situacao==="Fatal no dia"||x.situacao==="Do dia"||x.prazo===dia)
    .sort((x,y)=>(x.responsavel_nome||"\uffff").localeCompare(y.responsavel_nome||"\uffff")||ORD[x.situacao]-ORD[y.situacao]||String(x.prazo||"").localeCompare(String(y.prazo||""))||(x.numero||0)-(y.numero||0));
  const compromissos=(a.data||[]).filter(e=>e.origem!=="google"&&!e.tarefa_id);
  return {tarefas,compromissos};
}
function planilhaEquipeNoDia(dia,{tarefas,compromissos}){
  const hm=x=>{const d=new Date(x);return isNaN(d)?"":String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
  const TIPO_AG={compromisso:"Compromisso",audiencia:"Audiência",reuniao:"Reunião",pericia:"Perícia",prazo:"Prazo",outro:"Outro"};
  const colsT=[{t:"Situação",k:"situacao",larg:14},{t:"Responsável",k:"responsavel_nome",larg:24,f:v=>v||"Sem responsável"},{t:"Nº",k:"numero",tipo:"num",larg:8},{t:"Tarefa",k:"titulo",larg:46},
    {t:"Natureza",k:"natureza",larg:22,f:v=>v?(window.NPUI?.natureza?.nome?.(v)||v):""},{t:"Cliente",k:"cliente_nome",larg:34},{t:"Processo",k:"numero_cnj",larg:27},{t:"Núcleo",k:"nucleo",larg:18,f:v=>NUCLEOS[v]||v||""},
    {t:"Prazo ideal",k:"prazo",tipo:"data"},{t:"Prazo fatal",k:"fatal",tipo:"data"},{t:"Hora",k:"hora",tipo:"hora"},{t:"Dias de atraso",k:"atraso",tipo:"num",larg:14},
    {t:"Status",k:"status",larg:10,f:v=>STATUS[v]||v||""},{t:"Prioridade",k:"prioridade",larg:11,f:v=>PRIORIDADE[v]||""},{t:"Aberta por",k:"criado_por_nome",larg:22},{t:"Aberta em",k:"created_at",tipo:"data"}];
  const colsC=[{t:"Início",k:"inicio",tipo:"hora",f:(v,e)=>e.dia_inteiro?"":hm(v)},{t:"Fim",k:"fim",tipo:"hora",f:(v,e)=>e.dia_inteiro||!v?"":hm(v)},{t:"Dia inteiro",k:"dia_inteiro",larg:11,f:v=>v?"sim":""},
    {t:"Quem",k:"colaborador_nome",larg:24},{t:"Tipo",k:"tipo",larg:14,f:v=>TIPO_AG[v]||v||""},{t:"Compromisso",k:"titulo",larg:46},{t:"Cliente",k:"cliente_nome",larg:34},{t:"Processo",k:"numero_cnj",larg:27},{t:"Local",k:"local",larg:30}];
  return PP_XLSX.baixar("equipe-no-dia-"+dia,[{aba:"Tarefas e prazos",cols:colsT,linhas:tarefas},{aba:"Compromissos",cols:colsC,linhas:compromissos}]);
}
/* A barra da tela não tem sobra para mais um botão (em 1440 px o resumo quebrava em duas linhas). Quem pode tirar a planilha da equipe
   vê "Exportar", com as duas saídas; os demais continuam com o botão "CSV" de sempre. */
function btnExportarV3(naTela){
  if(!podeEquipeNoDia())return NPUI.btn(el("span",{},"CSV"),{variante:"ghost",cls:"np-csv",title:"Exportar a lista (CSV)",icone:"csv",onclick:()=>csvTarefas(naTela())});
  const b=NPUI.btn(el("span",{},"Exportar"),{variante:"ghost",cls:"np-csv np-exportar",title:"Exportar a lista em tela ou a planilha do dia da equipe",icone:"csv",
    onclick:e=>{const a=e.currentTarget;NPUI.pop(a,[{label:"Lista em tela (CSV)",title:"O que está na tela, com os filtros aplicados",onclick:()=>csvTarefas(naTela())},
      {label:"Equipe no dia (Excel)…",title:"Tarefas, prazos e compromissos de toda a equipe em um dia",onclick:()=>popEquipeNoDia(a)}],{label:"Exportar",alinhar:"dir"})}});
  b.setAttribute("aria-haspopup","menu");b.setAttribute("aria-expanded","false");return b;
}
function popEquipeNoDia(anchor){
  const dia=inp("date",hojeISO()),atr=el("input",{type:"checkbox",style:"width:16px;height:16px;margin:0;accent-color:var(--gold)"});atr.checked=true;
  const nota=el("div",{class:"np-rodape",role:"status",style:"min-height:16px"},equipeInteiraNoDia()?"Tarefas em aberto com prazo no dia e compromissos do dia, de toda a equipe.":"Tarefas em aberto com prazo no dia, dos núcleos que você acompanha, e compromissos do dia.");
  const baixar=NPUI.btn("Baixar Excel",{variante:"pri",onclick:async e=>{const b=e.currentTarget;if(b.disabled)return;if(!dia.value){nota.textContent="Informe o dia.";return}
    if(!window.PP_XLSX){nota.textContent="Atualize a página (Ctrl+F5) e tente de novo.";return}
    b.disabled=true;nota.textContent="Montando a planilha…";
    try{const d=await dadosEquipeNoDia(dia.value,atr.checked);
      if(!d.tarefas.length&&!d.compromissos.length){nota.textContent="Nada para a equipe neste dia.";return}
      planilhaEquipeNoDia(dia.value,d);NPUI.fecharPop();toast(`Planilha do dia: ${d.tarefas.length} tarefa(s) e ${d.compromissos.length} compromisso(s)`)}
    catch(err){console.warn("equipe no dia",err);nota.textContent="Não foi possível montar a planilha: "+(err.message||err)}
    finally{b.disabled=false}}});
  NPUI.pop(anchor,()=>[el("div",{class:"np-pop-form"},el("div",{},el("label",{},"Dia"),dia),
    el("label",{style:"display:flex;align-items:center;gap:8px;cursor:pointer;text-transform:none;letter-spacing:0"},atr,"Incluir as atrasadas"),nota,
    el("div",{style:"display:flex;justify-content:flex-end;gap:8px"},NPUI.btn("Fechar",{variante:"ghost",onclick:()=>NPUI.fecharPop()}),baixar))],{role:"dialog",label:"Planilha do dia da equipe",alinhar:"dir"});
}
function filtrar(lista,f){
  return lista.filter(t=>escopoOk(t)&&(f.status==="abertas"?t.status==="aberta"||t.status==="em_andamento":f.status==="todas"?true:t.status===f.status)
    &&quemOk(t,f)&&(!f.nucleo||t.nucleo===f.nucleo)&&(!f.cliente||t.cliente_id===f.cliente)&&(!f.fatais||t.prazo_fatal)&&(!f.natureza||(f.natureza==="sem"?!t.natureza:t.natureza===f.natureza))&&(!f.atrasadas||t.faixa==="atrasada")&&(!f.semResp||!t.responsavel_id)
    &&(tarefasV3()||!TICKETS_ATIVOS||!f.tickets||(f.tickets==="minhas"?(ticketDe(t)&&minhasAreas().includes(ticketDe(t).aguardando_area)):!!ticketDe(t))));
}
/* 09/12 (sócia): a lista de tarefas dentro da ficha do cliente abria a janela antiga, sem "Corrigir prazo fatal". Fora da tela Tarefas e prazos,
   na casca nova, a linha abre o mesmo detalhe das outras telas (Concluir, Registrar andamento, Mais ações, histórico do processo). */
function abrirDetalhe(t,opts){if(tarefasV3()&&S.tab!=="tarefas")abrirPainelV3(t,opts);else openTarefa(t)}
function linhaTarefa(t,{mostrarCliente=true}={}){
  const done=el("input",{type:"checkbox",title:"Concluir",style:"width:18px;height:18px;accent-color:var(--gold);cursor:pointer;flex:none;margin-top:3px"});done.checked=t.status==="concluida";
  done.onchange=async()=>{if(done.checked){done.checked=false;abrirDetalhe(t,{focoAndamento:true});setTimeout(()=>$("#modalHost textarea")?.focus(),300);return}const {error}=await SB.from("tarefas").update({status:"aberta"}).eq("id",t.id);if(error){toast("Não foi possível atualizar");done.checked=true;return}toast("Tarefa reaberta")};
  const prazo=t.prazo?el("span",{class:"pill "+(t.faixa==="atrasada"||t.faixa==="hoje"?"e3":t.faixa==="d7"?"e2":"g")},fmtD(parseD(t.prazo)),t.hora?" "+String(t.hora).slice(0,5).replace(":","h"):"",t.prazo_fatal?" · FATAL":"",t.faixa==="atrasada"?` · ${-t.dias_para_prazo}d atrás`:t.faixa==="hoje"?" · hoje":t.dias_para_prazo<=30?` · em ${t.dias_para_prazo}d`:""):el("span",{class:"note"},"sem prazo");
  const meta=[numT(t)||null,mostrarCliente?t.cliente_nome:null,t.responsavel_nome,NUCLEOS[t.nucleo],t.numero_cnj?"Proc. "+t.numero_cnj:null,t.horas_apontadas>0?horasFmt(t.horas_apontadas)+" apontadas":null].filter(Boolean).join(" · ");
  const trilha=[t.criado_por_nome?`aberta por ${t.criado_por_nome} em ${fmtDT(t.created_at)}`:t.created_at?`aberta em ${fmtDT(t.created_at)}`:null,t.status==="concluida"&&t.concluida_em?`concluída${t.concluida_por_nome?" por "+t.concluida_por_nome:""} em ${fmtDT(t.concluida_em)}`:null].filter(Boolean).join(" · ");
  return el("div",{class:"row",style:"cursor:default;align-items:flex-start"},
    el("div",{style:"display:flex;gap:10px;align-items:flex-start;min-width:0;flex:1"},done,
      el("div",{style:"min-width:0;cursor:pointer",title:"Abrir a tarefa",onclick:()=>abrirDetalhe(t)},el("div",{class:"n",style:t.status==="concluida"||t.status==="cancelada"?"text-decoration:line-through;color:var(--muted)":""},t.prioridade===1?el("span",{class:"pill e3",style:"margin-right:6px"},"Alta"):null,t.etapa_codigo?el("span",{class:"pill",style:"margin-right:6px;border-color:var(--line);color:var(--muted)",title:"Etapa de uma cadeia de prazo fracionado"},({analisar:"1 · Analisar",confeccionar:"Confeccionar",custas:"Custas",protocolar:"Protocolar",conferir:"Conferir protocolo"})[t.etapa_codigo]||t.etapa_codigo):null,t.titulo),
        el("div",{class:"s"},meta),trilha?el("div",{class:"s",style:"color:var(--faint);font-size:12px"},trilha):null,t.descricao?el("div",{class:"s",style:"white-space:pre-wrap;margin-top:2px"},t.descricao):null)),
    el("div",{style:"display:flex;gap:6px;align-items:center;flex:none;flex-wrap:wrap;justify-content:flex-end"},prazo,pillTicket(t),
      t.status==="em_andamento"&&!ticketDe(t)?el("span",{class:"pill c"},"Fazendo"):null,
      el("button",{class:"btn sm primary",onclick:()=>abrirDetalhe(t)},"Abrir")));
}
function listaAgrupada(lista,opts){
  const host=el("div",{style:"display:flex;flex-direction:column;gap:14px"});
  const grupos=FAIXAS.filter(([k])=>lista.some(t=>t.faixa===k));
  if(!grupos.length)return el("div",{class:"empty"},"Nenhuma tarefa com este filtro.");
  for(const [k,l,cls] of grupos){
    const ts=lista.filter(t=>t.faixa===k).sort((a,b)=>(a.prazo||"9999").localeCompare(b.prazo||"9999")||a.prioridade-b.prioridade);
    host.append(el("div",{},el("div",{class:"eyebrow",style:"margin-bottom:6px"},el("span",{class:cls?"pill "+cls:""},l," · ",String(ts.length))),el("div",{class:"card list"},ts.map(t=>linhaTarefa(t,opts)))));
  }
  return host;
}
function renderTarefas(){
  if(tarefasV3())return renderTarefasV3();
  const v=$("#view-tarefas");v.replaceChildren();v.classList.remove("np-v3");
  if(T.abrir&&T.ok){const t=T.tarefas.find(x=>x.id===T.abrir);T.abrir=null;if(t)setTimeout(()=>openTarefa(t),0)}
  v.append(el("div",{class:"head"},el("div",{},el("div",{class:"eyebrow"},"Escritório"),el("h1",{},"Tarefas e prazos"),el("div",{class:"sub"},"Prazos fatais em vermelho. Quem executa, lança na hora.")),
    el("div",{class:"actions"},el("button",{class:"btn sm",onclick:()=>csvTarefas(filtrar(T.tarefas,T.f))},"CSV"),el("button",{class:"btn primary",onclick:()=>openTarefaForm({})},"+ Tarefa"))));
  if(!garantir()){v.append(el("div",{class:"note"},"Carregando…"));return}
  const abertas=T.tarefas.filter(t=>escopoOk(t)&&(t.status==="aberta"||t.status==="em_andamento"));
  const n=k=>abertas.filter(t=>t.faixa===k).length;
  const fat=abertas.filter(t=>t.prazo_fatal&&["atrasada","hoje","d7"].includes(t.faixa)).length;
  const K=(l,val,h,cls)=>el("div",{class:"card kpi"},el("div",{class:"l"},l),el("div",{class:"v num",style:cls?`color:var(--${cls})`:""},String(val)),el("div",{class:"h"},h));
  v.append(el("div",{class:"kpis"},K("Atrasadas",n("atrasada"),"prazo já passou",n("atrasada")?"crit":""),K("Hoje",n("hoje"),"vencem hoje",n("hoje")?"crit":""),K("Próximos 7 dias",n("d7"),"além de hoje"),K("8 a 15 dias",n("d15"),""),K("16 a 30 dias",n("d30"),""),K("Fatais em 7 dias",fat,"inclui atrasados",fat?"crit":"")));
  const f=T.f;
  const fStatus=sel({abertas:"A fazer e fazendo",aberta:"Só a fazer",em_andamento:"Só fazendo",concluida:"Feitas",cancelada:"Canceladas",todas:"Todas"},f.status),fResp=selColab(f.resp,"Todos os responsáveis"),fNuc=sel({"":"Todos os núcleos",...NUCLEOS},f.nucleo),fCli=selCliente(f.cliente,"Todos os clientes"),fFat=check("Só prazos fatais",f.fatais);
  fStatus.onchange=()=>{f.status=fStatus.value;render()};fResp.onchange=()=>{f.resp=fResp.value;render()};fNuc.onchange=()=>{f.nucleo=fNuc.value;render()};fCli.onchange=()=>{f.cliente=fCli.value;render()};fFat.input.onchange=()=>{f.fatais=fFat.input.checked;render()};fFat.wrap.className="";
  const nTk=Object.keys(T.tickets||{}).length,nMeus=Object.values(T.tickets||{}).filter(x=>minhasAreas().includes(x.aguardando_area)).length;
  const fTk=sel({"":"Tickets: todos os estados",minhas:`Aguardando a minha área (${nMeus})`,todas:`Aguardando alguma área (${nTk})`},f.tickets||"");fTk.onchange=()=>{f.tickets=fTk.value;render()};
  const escT=PP.escopoTarefas?.()||{tudo:true};
  v.append(el("div",{class:"card section",style:"flex-direction:row;flex-wrap:wrap;gap:10px;align-items:center"},fStatus,(escT.tudo||escT.nucleos)?fResp:null,fNuc,fCli,fFat.wrap,TICKETS_ATIVOS?fTk:null,(!escT.tudo&&!escT.nucleos)?el("span",{class:"note"},"Você vê as tarefas atribuídas a você."):(!escT.tudo?el("span",{class:"note"},"Você vê as suas tarefas e as do jurídico (controle)."):null)));
  const vista=T.vista||(()=>{try{return localStorage.getItem("pp-tarefas-vista")||"lista"}catch(_){return "lista"}})();T.vista=vista;
  const vistaBtns=el("div",{class:"tabs",style:"font-size:12px;margin-left:auto"},[["lista","Lista"],["kanban","Kanban"]].map(([k,l])=>el("button",{class:"tab","aria-selected":String(vista===k),onclick:()=>{T.vista=k;try{localStorage.setItem("pp-tarefas-vista",k)}catch(_){}render()}},l)));
  v.querySelector(".card.section")?.append(vistaBtns);
  if(vista==="kanban"){const fk={...f,status:"todas"};v.append(kanban(filtrar(T.tarefas,fk)));return}
  v.append(listaAgrupada(filtrar(T.tarefas,f)));
}
/* ---------- Kanban: A fazer · Fazendo · Aguardando área · Feitas (7 dias). Arrastar entre A fazer e Fazendo muda o status; para Feitas abre a tarefa (registro obrigatório) ---------- */
function kanban(lista){
  const hoje=hojeISO();const d7=addD(hoje,-7);
  const cols=[["aberta","A fazer",t=>t.status==="aberta"&&!ticketDe(t)],["em_andamento","Fazendo",t=>t.status==="em_andamento"&&!ticketDe(t)],["aguardando","Aguardando área",t=>!!ticketDe(t)&&(t.status==="aberta"||t.status==="em_andamento")],["concluida","Feitas (7 dias)",t=>t.status==="concluida"&&(t.concluida_em||"").slice(0,10)>=d7]].filter(c=>TICKETS_ATIVOS||c[0]!=="aguardando");
  const prazoPill=t=>t.prazo?el("span",{class:"pill "+(t.faixa==="atrasada"||t.faixa==="hoje"?"e3":t.faixa==="d7"?"e2":"g"),style:"font-size:11px"},fmtD(parseD(t.prazo))+(t.prazo_fatal?" · FATAL":"")+(t.faixa==="atrasada"?` · ${-t.dias_para_prazo}d atrás`:t.faixa==="hoje"?" · hoje":"")):el("span",{class:"note",style:"font-size:11px"},"sem prazo");
  const card=t=>{const c=el("div",{class:"kb-card",draggable:"true",onclick:()=>openTarefa(t)},el("div",{class:"n",style:"font-size:13px;font-weight:600;line-height:1.3"},t.prioridade===1?el("span",{class:"pill e3",style:"margin-right:6px;font-size:10px"},"Alta"):null,t.titulo),
    el("div",{class:"s",style:"font-size:12px;margin-top:3px"},[t.cliente_nome,t.responsavel_nome].filter(Boolean).join(" · ")),el("div",{style:"margin-top:6px;display:flex;gap:4px;flex-wrap:wrap;align-items:center"},prazoPill(t),pillTicket(t)));
    c.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",t.id);c.classList.add("arrastando")});c.addEventListener("dragend",()=>c.classList.remove("arrastando"));return c};
  const host=el("div",{class:"kb"});
  for(const [k,l,fn] of cols){const ts=lista.filter(fn).sort((a,b)=>(a.prazo||"9999").localeCompare(b.prazo||"9999")||a.prioridade-b.prioridade);
    const col=el("div",{class:"kb-col","data-st":k},el("div",{class:"kb-h"},el("span",{},l),el("span",{class:"note num"},String(ts.length))),el("div",{class:"kb-body"},ts.length?ts.map(card):el("div",{class:"note",style:"padding:10px;text-align:center"},"—")));
    col.addEventListener("dragover",e=>{e.preventDefault();col.classList.add("sobre")});col.addEventListener("dragleave",()=>col.classList.remove("sobre"));
    col.addEventListener("drop",async e=>{e.preventDefault();col.classList.remove("sobre");const id=e.dataTransfer.getData("text/plain");const t=T.tarefas.find(x=>x.id===id);if(!t)return;
      if(k==="aguardando"){if(!TICKETS_ATIVOS){toast("Tickets desativados");return}if(!ticketDe(t))encaminharArea(t,()=>{T.ok=false;carregar()});return}
      if(k==="concluida"){if(t.status!=="concluida"){openTarefa(t);setTimeout(()=>{toast("Escreva o que foi feito e clique em Concluir");$("#modalHost textarea")?.focus()},300)}return}
      if(ticketDe(t)){toast("Responda o ticket antes de mover");return}
      if(t.status===k)return;const {error}=await SB.from("tarefas").update({status:k}).eq("id",id);if(error){toast(error.message);return}T.ok=false;carregar()});
    host.append(col)}
  return host;
}
document.head.append(el("style",{},`.kb{display:grid;grid-template-columns:repeat(4,minmax(220px,1fr));gap:12px;align-items:start;overflow-x:auto}.kb-col{background:var(--surface-2);border:1px solid var(--line);border-radius:12px;min-height:120px}.kb-col.sobre{outline:2px dashed var(--gold)}.kb-h{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);border-bottom:1px solid var(--line)}.kb-body{display:flex;flex-direction:column;gap:8px;padding:8px}.kb-card{background:var(--surface,#fff);border:1px solid var(--line);border-radius:10px;padding:10px 12px;cursor:grab}.kb-card:hover{border-color:var(--gold)}.kb-card.arrastando{opacity:.5}@media(max-width:1100px){.kb{grid-template-columns:repeat(2,minmax(220px,1fr))}}`));
function renderTarefasCliente(c,host){
  host.append(el("div",{class:"section-h"},el("h2",{},"Tarefas"),el("div",{class:"actions"},el("button",{class:"btn sm primary",onclick:()=>openTarefaForm({cliente_id:c.id})},"+ Tarefa"))));
  if(!garantir()){host.append(el("div",{class:"note"},"Carregando…"));return}
  carregarCliente(c.id); // fechadas antigas deste cliente (fora da janela da tela geral)
  const ts=T.tarefas.filter(t=>t.cliente_id===c.id);
  const abertas=ts.filter(t=>t.status==="aberta"||t.status==="em_andamento");
  host.append(el("div",{class:"note"},`${abertas.length} aberta${abertas.length===1?"":"s"} · ${ts.length-abertas.length} fechada${ts.length-abertas.length===1?"":"s"}`));
  host.append(listaAgrupada(ts.filter(t=>t.status==="aberta"||t.status==="em_andamento"),{mostrarCliente:false}));
  const fechadas=ts.filter(t=>t.status==="concluida"||t.status==="cancelada");
  if(fechadas.length){const d=el("details",{},el("summary",{style:"cursor:pointer;color:var(--muted)"},`Ver ${fechadas.length} concluída${fechadas.length===1?"":"s"}/cancelada${fechadas.length===1?"":"s"}`),el("div",{class:"card list",style:"margin-top:8px"},fechadas.map(t=>linhaTarefa(t,{mostrarCliente:false}))));host.append(d)}
}
const EVENTO={fatal_corrigido:"corrigiu o prazo fatal",criada:"abriu a tarefa",reatribuida:"passou a tarefa",prazo_alterado:"alterou o prazo",status:"mudou o status",concluida:"concluiu",reaberta:"reabriu",cancelada:"cancelou",comentario:"comentou",editada:"editou título/descrição/prioridade",encaminhada:"abriu ticket para",respondida:"respondeu pelo(a)"};
const fmtDT=v=>{if(!v)return"";const d=new Date(v);return fmtD(d)+" "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
function linhaEvento(e){
  const quem=e.autor_nome||"Alguém";
  let txt=`${quem} ${EVENTO[e.tipo]||e.tipo}`;
  if(e.tipo==="criada"&&e.para)txt+=` para ${e.para}`;
  else if(e.tipo==="reatribuida")txt+=` de ${e.de||"—"} para ${e.para||"—"}`;
  else if(e.tipo==="prazo_alterado")txt+=` de ${e.de||"sem prazo"} para ${e.para||"sem prazo"}`;
  else if(e.tipo==="fatal_corrigido")txt+=` de ${e.de||"—"} para ${e.para||"—"}`;
  else if(e.tipo==="status")txt+=` de ${STATUS[e.de]||e.de} para ${STATUS[e.para]||e.para}`;
  else if(e.tipo==="encaminhada")txt+=` ${e.para||""}`;
  else if(e.tipo==="respondida")txt+=` ${e.de||""}`;
  if(e.tipo==="encaminhada"||e.tipo==="respondida")return el("li",{class:"ev-humano"},el("div",{class:"d"},fmtDT(e.criado_em)+" · "+txt),el("div",{style:"white-space:pre-wrap;margin-top:2px;padding:8px 12px;background:var(--surface-2);border-left:3px solid var(--gold);border-radius:8px;font-size:13.5px;line-height:1.45"},comNumeros(e.nota||"")));
  if(e.tipo==="comentario"||e.tipo==="concluida"&&e.nota)return el("li",{class:"ev-humano"},el("div",{class:"d"},fmtDT(e.criado_em)+" · "+quem+(e.tipo==="concluida"?" · concluiu":"")),el("div",{style:"white-space:pre-wrap;margin-top:2px;padding:8px 12px;background:var(--surface-2);border-radius:8px;font-size:13.5px;line-height:1.45"},comNumeros(e.nota)));
  return el("li",{class:"ev-sistema"},el("div",{class:"d"},fmtDT(e.criado_em)+" · "+txt,e.nota?el("div",{style:"white-space:pre-wrap;margin-top:2px"},e.nota):null));
}
async function historico(id,host){
  const [{data,error},ax]=await Promise.all([SB.from("tarefa_eventos").select("*").eq("tarefa_id",id).order("criado_em",{ascending:false}),SB.from("anexos").select("id,tarefa_evento_id,nome,caminho_storage").eq("tarefa_id",id)]);
  host.replaceChildren();
  if(error){host.append(el("div",{class:"note"},"Histórico indisponível"));return}
  if(!data.length){host.append(el("div",{class:"note"},"Sem registros ainda."));return}
  const porEv={};for(const a of (ax.data||[])){(porEv[a.tarefa_evento_id]=porEv[a.tarefa_evento_id]||[]).push(a)}
  /* 15/12 (sócia, 17h02): embaixo de "Andamento" fica só o que alguém escreveu nesta tarefa. As linhas do sistema (abriu, passou, editou, alterou o
     prazo, concluiu sem texto) e as notas automáticas das cargas em lote vão para "Ver registro da tarefa (N)", a um clique: o motivo de cada
     mudança de prazo continua ali. O restante da história está no "Histórico do processo" / "Histórico do cliente". */
  const linhas=data.map(e=>{const li=linhaEvento(e);const as=porEv[e.id];if(as?.length)li.append(el("div",{style:"display:flex;gap:6px;flex-wrap:wrap;margin-top:4px"},as.map(anexoPill)));return {li,escrito:li.classList.contains("ev-humano")&&!NOTA_AUTOMATICA.test(String(e.nota||"").trim())}});
  const escritos=linhas.filter(x=>x.escrito).map(x=>x.li),registro=linhas.filter(x=>!x.escrito).map(x=>x.li);
  host.append(escritos.length?el("ul",{class:"tl np-tar-escritos",style:"margin:0"},escritos):el("div",{class:"note np-tar-sem-escritos"},"Nenhum andamento escrito nesta tarefa ainda."));
  if(registro.length)host.append(el("details",{class:"np-tar-reg"},el("summary",{},"Ver registro da tarefa ("+registro.length+")"),el("ul",{class:"tl",style:"margin:6px 0 0"},registro)));
}
/* notas gravadas pelo sistema nas cargas do ADVBox e nos encerramentos em lote (mesma regra do histórico completo, passivos/historico.js) */
const NOTA_AUTOMATICA=/^(?:Retirada em (?:lote em )?\d{2}\/\d{2}\/\d{4}|Encerrada em lote em \d{2}\/\d{2}\/\d{4}|(?:concluída|excluída|reagendada|cancelada|fechada) no ADVBox\b|publicação já tratada no ADVBox\b|Trazida do ADVBox\b)/i;
async function comentar(id,texto,files){
  const {data:ev,error}=await SB.from("tarefa_eventos").insert({tarefa_id:id,tipo:"comentario",nota:texto,autor:PP.perfil?.id,autor_nome:meuColab()?.nome||PP.perfil?.nome||null}).select("id").single();
  if(error)throw new Error("Não foi possível registrar o comentário");
  if(files&&files.length)await anexarEvento(id,ev.id,files);
  return ev.id;
}
async function anexarEvento(tarefaId,eventoId,files){
  for(const f of files){
    const nome=f.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\w.\-]+/g,"_");
    const caminho=`tarefas/${tarefaId}/${eventoId}/${Date.now().toString(36)}-${nome}`;
    const {error}=await SB.storage.from("anexos").upload(caminho,f,{contentType:f.type||undefined});if(error)throw new Error("Falha ao enviar "+f.name);
    const {error:e2}=await SB.from("anexos").insert({tarefa_id:tarefaId,tarefa_evento_id:eventoId,nome:f.name,caminho_storage:caminho,tamanho:f.size,mime:f.type||null});if(e2)throw new Error(e2.message);
  }
}
async function abrirAnexoTarefa(a){const {data,error}=await SB.storage.from("anexos").createSignedUrl(a.caminho_storage,300);if(error||!data?.signedUrl){toast("Não foi possível abrir o anexo");return}window.open(data.signedUrl,"_blank","noopener")}
const anexoPill=a=>el("button",{class:"btn sm",style:"padding:1px 8px;font-size:12px",onclick:()=>abrirAnexoTarefa(a)},"📎 "+a.nome);
/* @menção: ao digitar "@" no comentário, sugere colaboradores; o banco notifica quem foi marcado (0046). */
const cssM=document.createElement("style");cssM.textContent=".menu-pop{position:relative;z-index:5;margin-top:-2px;background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:var(--shadow);padding:4px;display:flex;flex-direction:column;max-width:320px}.menu-pop .item{border:0;background:transparent;text-align:left;padding:7px 10px;border-radius:8px;cursor:pointer;font:inherit;color:inherit}.menu-pop .item:hover{background:var(--surface-2)}";document.head.append(cssM);
function mencoes(ta){
  const pop=el("div",{class:"menu-pop",hidden:""});
  const fechar=()=>{pop.hidden=true};
  const atual=()=>{const v=ta.value.slice(0,ta.selectionStart);const m=/@([^\s@]*)$/.exec(v);return m?{ini:v.length-m[0].length,q:m[1]}:null};
  const norm=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const render=()=>{if(window.NP_MENCOES?.ativo){fechar();return} /* 28/11: a lista de menções agora é a geral (mencoes.js); esta fica só de reserva */const a=atual();if(!a){fechar();return}const q=norm(a.q);const lista=T.colab.filter(c=>c.ativo!==false&&c.perfil_id&&(!q||norm(c.nome).includes(q)||norm(c.apelido).includes(q))).slice(0,6);
    if(!lista.length){fechar();return}if(!pop.parentNode)ta.insertAdjacentElement("afterend",pop);pop.replaceChildren(...lista.map(c=>el("button",{type:"button",class:"item",onclick:()=>{const nome=c.apelido||c.nome.split(" ")[0];ta.value=ta.value.slice(0,a.ini)+"@"+nome+" "+ta.value.slice(ta.selectionStart);fechar();ta.focus()}},c.nome)));pop.hidden=false};
  ta.addEventListener("input",render);ta.addEventListener("keyup",e=>{if(e.key==="Escape")fechar()});ta.addEventListener("blur",()=>setTimeout(fechar,150));
}
/* concluir a partir da lista: "o que foi feito" é obrigatório (regra da controladoria — toda conclusão alimenta o histórico) */
function concluirComNota(t){
  if(concluirBloqueado(t)){toast(msgBloqueio(t));return}
  if(t.etapa_codigo==="analise_ato"){concluirAnalise(t);return}   /* a análise do ato conclui escolhendo o caminho (0126) */
  const ta=el("textarea",{placeholder:"Ex.: petição protocolada (ID 1234); aguardando intimação. Cliente avisado por WhatsApp.",rows:3});const arq=el("input",{type:"file",multiple:""});
  const body=el("div",{class:"form"},el("div",{class:"f full"},el("label",{},"O que foi feito?"),ta,el("div",{class:"help"},"Obrigatório. Vira o último registro do histórico e do dossiê; quem abriu a tarefa é avisado.")),el("div",{class:"f full"},el("label",{},"Anexar (opcional)"),arq));
  modal("Concluir: "+t.titulo,body,async()=>{if(!ta.value.trim())throw new Error("Escreva o que foi feito");if(!await confirmarDeOutro(t))throw new Error("Nada foi concluído");await mudarStatus(t,"concluida",ta.value.trim(),[...arq.files]);toast("Tarefa concluída");if(t.etapa_codigo==="revisar"&&t.cadeia_id)setTimeout(()=>decidirRevisao(t),350)});
  const btn=$("#modalHost button.btn.primary");if(btn)btn.textContent="Concluir tarefa";
}
const comentarConclusao=concluirComNota;
/* ---------- Tela da tarefa: o que fazer, para quem passar, o que já aconteceu ---------- */
/* 23/12 (sócia, banco 0162): ninguém conclui tarefa sem horas em silêncio, e a conferência é de quem conclui, não da Controladoria.
   Antes de concluir, a tela pergunta ao banco se há alguma hora na tarefa (de qualquer pessoa) ou cronômetro rodando nela. Sem horas, a pessoa
   volta e lança, ou conclui dizendo por que não houve hora: o motivo aparece para a Controladoria em Horas › Aprovação › Concluídas sem horas.
   Vale para todos. Sem a função no banco, ou se a consulta falhar, a conclusão segue como antes (a lista da Controladoria cobre o resto). */
async function exigirHoras(t,{abrirHoras=false}={}){
  let tem=true;try{const r=await SB.rpc("tarefa_tem_horas",{p_tarefa:t.id},{get:true});if(r&&!r.error&&r.data===false)tem=false}catch(_){}
  if(tem)return;
  const pedir=window.NPUI?.pedirTexto||window.npPedirTexto;if(typeof pedir!=="function")return;
  const motivo=await pedir({titulo:"Esta tarefa não tem horas lançadas",
    mensagem:"Se você trabalhou nela, volte e lance as horas (na tarefa, em Horas manuais…). Se não houve hora a lançar, diga o motivo para concluir: a Controladoria vê as tarefas concluídas sem horas.",
    rotulo:"Por que não houve horas?",placeholder:"Ex.: etapa dispensada; feita por outra pessoa; o cliente desistiu",obrigatorio:true,
    confirmar:"Concluir sem horas",cancelar:"Voltar e lançar as horas",validar:v=>String(v||"").trim().length>=5?null:"Escreva o motivo."});
  const txt=String(motivo||"").trim();
  if(txt.length<5){if(abrirHoras&&window.PP_TS?.lancar)setTimeout(()=>{try{window.PP_TS.lancar({tarefa:t})}catch(_){}},80);throw new Error("Lance as horas da tarefa e conclua de novo.")}
  const {error}=await SB.rpc("tarefa_sem_horas_motivo",{p_tarefa:t.id,p_motivo:txt});
  if(error)throw new Error(error.message||"Não foi possível gravar o motivo");
}
async function mudarStatus(t,status,nota,files,opts){
  if(status==="concluida"&&concluirBloqueado(t))throw new Error(msgBloqueio(t));
  if(status==="concluida"&&t.etapa_codigo==="analise_ato"){concluirAnalise(t);throw new Error("Para concluir a análise, escolha o caminho")}
  if(status==="concluida"&&t.status!=="concluida")await exigirHoras(t,opts);
  const {error}=await SB.from("tarefas").update({status}).eq("id",t.id);
  /* 0115: tarefa de análise com publicação sem providência — o banco recusa e diz quais faltam */
  if(error){if(error.code==="23514"&&/publica/i.test(error.message||"")){window.PP_TAREFAS?._pendPub?.(t.id);throw new Error(error.message)}throw new Error("Não foi possível atualizar")}
  if(nota||files?.length)await comentar(t.id,nota||"(anexo)",files);
}
function passarPara(t,recarregar){
  const meu=meuColab();const para=selColab(t.responsavel_id);const nota=el("textarea",{rows:3,placeholder:"O que a pessoa precisa saber para continuar? (ex.: já liguei para o banco, falta protocolar; prazo fatal 20/10)"});
  const arqP=el("input",{type:"file",multiple:""});
  const manter=check("Manter a data original"+(t.prazo?" ("+fmtD(parseD(t.prazo))+")":""),true);const prazoN=inp("date",t.prazo||"");prazoN.disabled=true;manter.input.onchange=()=>{prazoN.disabled=manter.input.checked;if(manter.input.checked)prazoN.value=t.prazo||""};
  const concluirMinha=check("Concluir a minha parte: sai da minha lista e abre uma nova tarefa para quem recebe, na data escolhida",false);
  const body=el("div",{class:"form"},field("pp-para","Passar para",para),
    el("div",{class:"f"},el("label",{},"Prazo para quem recebe"),prazoN,manter.wrap),
    el("div",{class:"f full"},concluirMinha.wrap,el("div",{class:"help"},"Desmarcado: a mesma tarefa só muda de responsável (você continua acompanhando). Marcado: a sua fica concluída e quem recebe ganha uma tarefa nova, com o seu recado na descrição.")),
    el("div",{class:"f full"},el("label",{},"Recado para quem recebe"+(concluirMinha.input.checked?" (obrigatório)":"")),nota,el("div",{class:"help"},"Quem recebe é avisado no sino e vê este recado no histórico da tarefa e no dossiê do cliente.")),el("div",{class:"f full"},el("label",{},"Anexar (ex.: a réplica para correção)"),arqP));
  modal("Passar a tarefa: "+t.titulo,body,async()=>{
    if(!para.value)throw new Error("Escolha para quem passar");if(para.value===t.responsavel_id&&!concluirMinha.input.checked)throw new Error("Essa pessoa já é a responsável");
    const quem=nomeColab(para.value);const novoPrazo=manter.input.checked?null:(prazoN.value||null);
    if(concluirMinha.input.checked){
      if(concluirBloqueado(t))throw new Error(msgBloqueio(t).replace("Use Registrar andamento para deixar o seu recado.","Desmarque “Concluir a minha parte” para só trocar o responsável."));
      if(!nota.value.trim())throw new Error("Escreva o que você fez (vai na descrição da nova tarefa)");
      const {data,error}=await SB.rpc("tarefa_passar_concluindo",{p_tarefa:t.id,p_para:para.value,p_prazo:novoPrazo,p_nota:nota.value.trim()});if(error)throw new Error(error.message);
      if(arqP.files.length)await comentar(data,"Anexo recebido de "+(meu?.nome||"")+": "+[...arqP.files].map(f=>f.name).join(", "),[...arqP.files]);
      toast("Sua parte foi concluída; nova tarefa aberta para "+quem);$("#modalHost").replaceChildren();T.ok=false;carregar();return;
    }
    const up={responsavel_id:para.value,status:t.status==="concluida"?"aberta":t.status};
    if(novoPrazo&&novoPrazo!==t.prazo){up.prazo=novoPrazo;up.motivo_reagendamento="Passagem para "+quem+(nota.value.trim()?": "+nota.value.trim().slice(0,120):"")}
    const {error}=await SB.from("tarefas").update(up).eq("id",t.id);if(error)throw new Error("Não foi possível passar a tarefa: "+error.message);
    await comentar(t.id,`Passei para ${quem}${meu?" (de "+meu.nome.split(" ")[0]+")":""}.`+(novoPrazo&&novoPrazo!==t.prazo?` Novo prazo: ${fmtD(parseD(novoPrazo))}.`:"")+(nota.value.trim()?"\n"+nota.value.trim():""),[...arqP.files]);
    toast("Tarefa passada para "+quem);setTimeout(recarregar,300);
  });
}
/* Ao concluir "Analisar cabimento": pergunta se cabe. Se não cabe, cancela as demais etapas abertas da cadeia (ficam no histórico). */
function decidirCadeia(t){return new Promise(res=>{
  const host=$("#modalHost");const nome=(t.titulo||"").replace(/^Analisar cabimento de /i,"").replace(/ — .*$/,"");
  const fim=v=>{host.replaceChildren();res(v)};
  const naoCabe=async()=>{try{const {data}=await SB.from("tarefas").select("id").eq("cadeia_id",t.cadeia_id).neq("id",t.id).in("status",["aberta","em_andamento"]);
      const ids=(data||[]).map(x=>x.id);if(ids.length){const {error}=await SB.from("tarefas").update({status:"cancelada"}).in("id",ids);if(error)throw new Error(error.message);for(const id of ids)await comentar(id,"Cancelada: na análise foi decidido que não cabe "+nome+".")}
      toast(ids.length?`Não cabe — ${ids.length} etapa(s) cancelada(s)`:"Não cabe — nada a cancelar");fim(false)}catch(e){toast(e.message);fim(null)}};
  const card=el("div",{class:"card",role:"dialog","aria-modal":"true",style:"max-width:520px"},el("h2",{},`Cabe ${nome||"a medida"}?`),
    el("p",{class:"sub",style:"margin:8px 0 14px"},"Se cabe, as etapas Confeccionar → Protocolar → Conferir continuam abertas com as datas já calculadas. Se não cabe, elas são canceladas e ficam registradas no histórico."),
    el("div",{class:"actions",style:"justify-content:flex-end"},el("button",{class:"btn danger",onclick:naoCabe},"Não cabe — cancelar etapas"),el("button",{class:"btn primary",onclick:()=>{toast("Cadeia mantida");fim(true)}},"Cabe — manter a cadeia")));
  host.replaceChildren(el("div",{class:"modal"},card));
})}
/* ---------- Análise do ato antes da cadeia (26/11, 19h10 — aprovado pela sócia sobre a prévia; migração 0126) ----------
   A análise de cabimento é UMA tarefa por ato (sentença, decisão interlocutória, acórdão), de quem fará a peça. A cadeia só nasce
   quando a análise é concluída, com o caminho escolhido; o que não foi escolhido fica registrado como “não cabe”. Quem trata a
   publicação (controladoria) só define o ato, as datas e para quem vai. O sistema abre as tarefas; ninguém as lança à mão. */
const ATOS={
  sentenca:{nome:"Sentença",hip:["ed","apelacao"],comunicar:true,caminhos:[
    {k:"ed",r:"Só embargos de declaração",abre:["ed"]},{k:"ed_depois",r:"Embargos e depois apelação",abre:["ed"],planeja:"apelacao"},
    {k:"recurso",r:"Só apelação",abre:["apelacao"]},{k:"nao",r:"Não recorrer",abre:[],revisar:true}]},
  decisao:{nome:"Decisão interlocutória",hip:["ed","agravo"],caminhos:[
    {k:"ed",r:"Só embargos de declaração",abre:["ed"]},{k:"ed_depois",r:"Embargos e depois agravo",abre:["ed"],planeja:"agravo"},
    {k:"recurso",r:"Só agravo",abre:["agravo"]},{k:"nao",r:"Não recorrer",abre:[]}]},
  acordao:{nome:"Acórdão",hip:["ed","resp","re"],comunicar:true,caminhos:[
    {k:"ed",r:"Só embargos de declaração",abre:["ed"]},{k:"ed_depois",r:"Embargos e depois recurso especial",abre:["ed"],planeja:"resp"},
    {k:"resp",r:"Recurso especial",abre:["resp"]},{k:"re",r:"Recurso extraordinário",abre:["re"]},{k:"resp_re",r:"REsp e RE",abre:["resp","re"]},
    {k:"nao",r:"Não recorrer",abre:[],revisar:true}]}};
const CAD={
  ATOS,
  /* n dias úteis a partir de uma data (negativo = para trás); feriados pelo mesmo calendário do cálculo de prazos */
  uteis(iso,n,uf){if(!iso)return null;const d=new Date(String(iso).slice(0,10)+"T12:00:00");let c=0;const s=n<0?-1:1;while(c<Math.abs(n)){d.setDate(d.getDate()+s);if(!window.PP_PRAZOS||window.PP_PRAZOS.ehUtil(d,uf||null))c++}return d.toISOString().slice(0,10)},
  /* etapas de uma cadeia (0127). Com revisão (recursos): confeccionar e enviar → revisar → ajustar → confirmar os ajustes → protocolar (meta interna;
     o prazo legal fica como fatal) → conferir. Sem revisão: confeccionar → protocolar → conferir. O preparo é uma cadeia à parte (grupo "preparo"):
     informar o cliente logo depois da análise, acompanhar, e recolher só depois da confirmação dos ajustes. As distâncias vêm do fluxo (dias úteis
     antes do prazo legal); a conferência cai sempre depois da meta de protocolo e nunca depois do prazo legal. */
  /* dias úteis entre a data-base e o vencimento (para escolher a régua quando o juiz fixa um prazo diferente do padrão do tipo) */
  diasEntre(base,fim,uf){if(!base||!fim||fim<=base)return null;let n=0,d=String(base).slice(0,10);while(d<fim&&n<400){d=CAD.uteis(d,1,uf);n++}return n},
  /* régua efetiva: a do tipo quando o prazo é o padrão dele (ou longo); senão, pela quantidade de dias — até 7: −3/−2/−1, sem revisão (não cabe);
     de 8 a 12: −4/−3/−2 (com revisão: −7/−2/−1, sem folga) */
  regua(w,n){const pad={c:w.confeccionar_offset,pr:w.protocolar_offset,cf:w.conferir_offset??-1,rev:!!w.revisao};if(n==null||n>=13||Math.abs(n-w.dias_legais)<=1)return pad;
    if(n<=7)return {c:Math.max(-3,-(n-1)),pr:Math.max(-2,-(n-2)),cf:-1,rev:false};return w.revisao?{c:-7,pr:-2,cf:-1,rev:true}:{c:-4,pr:-3,cf:-2,rev:false}},
  /* 04/12 (sócia; regra do coordenador jurídico, em dias úteis): a meta de protocolo é o prazo ideal — D-5 em prazos de 15 dias ou mais, D-3 de 8 a 14,
     D-2 até 7 e, em prazo de 2 dias, a véspera. As etapas anteriores recuam junto, mantendo a distância entre elas. */
  metaProtocolo(n){return n==null?null:n>=15?-5:n>=8?-3:n<=2?-1:-2},
  etapas(w,fim,uf,o={}){if(!w||!fim)return[];const U=n=>CAD.uteis(fim,n,uf),nDias=o.dias??CAD.diasEntre(o.base,fim,uf)??w.dias_legais??null,R0=CAD.regua(w,o.dias??CAD.diasEntre(o.base,fim,uf)),mp=CAD.metaProtocolo(nDias),
      desl=mp!=null&&mp<Math.min(0,R0.pr)?mp-Math.min(0,R0.pr):0,R={...R0,c:R0.c+desl,pr:Math.min(0,R0.pr)+desl},c=R.c,pr=Math.min(0,R.pr),e=[];w={...w,revisao:R.rev,conferir_offset:R.cf};
    if(w.revisao)e.push({codigo:"confeccionar",titulo:"Confeccionar e enviar para revisão — "+w.nome,prazo:U(c),para:"resp"},{codigo:"revisar",titulo:"Revisar a peça — "+w.nome,prazo:U(c+1),para:"revisor"},
      {codigo:"ajustar",titulo:"Ajustar e reenviar — "+w.nome,prazo:U(c+2),para:"resp",seAjuste:true},{codigo:"confirmar",titulo:"Confirmar os ajustes — "+w.nome,prazo:U(c+3),para:"revisor",seAjuste:true});
    else e.push({codigo:"confeccionar",titulo:"Confeccionar — "+w.nome,prazo:U(c),para:"resp"});
    if(w.custas&&!w.revisao)e.push({codigo:"custas",titulo:"Recolher custas — "+w.nome,prazo:U(-3),para:"resp"});
    e.push({codigo:"protocolar",titulo:"Protocolar — "+w.nome,prazo:U(pr),para:"resp",fatalEm:fim,preparo:!!w.custas});
    e.push({codigo:"conferir",titulo:"Conferir protocolo — "+w.nome,prazo:U(Math.min(0,Math.max(w.conferir_offset??-1,pr+1))),para:"confere"});
    if(w.custas&&w.revisao){const hoje=hojeISO(),limite=U(c+3);let inf=o.base?CAD.uteis(o.base,3,uf):hoje;if(inf<hoje)inf=hoje;if(inf>limite)inf=limite;
      e.push({codigo:"preparo_informar",grupo:"preparo",titulo:"Preparo: calcular o valor e informar o cliente — "+w.nome,prazo:inf,para:"resp"},
        {codigo:"preparo_acompanhar",grupo:"preparo",titulo:"Preparo: acompanhar com o cliente — "+w.nome,prazo:limite,para:"resp"},
        {codigo:"preparo_recolher",grupo:"preparo",titulo:"Preparo: recolher — "+w.nome,prazo:U(pr-1),para:"resp",aposConfirmar:true})}
    return e},
  /* 07/12 (sócia): ninguém revisa a própria peça. Se quem faz a peça é quem responde pela revisão (revisao_pecas_id), a revisão vai para
     a substituta (revisao_pecas_substituto_id). Sem substituta definida, fica como antes. */
  revisorDe(revisorId,subId,respId){return revisorId&&subId&&respId&&revisorId===respId&&subId!==respId?subId:(revisorId||null)},
  /* linhas prontas para gravar: a cadeia principal e a do preparo têm identificadores próprios */
  linhas(w,fim,uf,o){const et=CAD.etapas(w,fim,uf,{base:o.base}),cad=crypto.randomUUID(),cadP=crypto.randomUUID(),cur=CAD.curta,rev=CAD.revisorDe(o.revisorId,o.revisorSubId,o.respId);
    return et.map(x=>({...o.comum,titulo:x.titulo,responsavel_id:x.para==="confere"&&o.confereId?o.confereId:x.para==="revisor"&&rev?rev:o.respId,prazo:x.prazo,prazo_fatal:x.codigo==="protocolar",fatal_em:fim,etapa_codigo:x.codigo,
      cadeia_id:x.grupo==="preparo"?cadP:cad,workflow_codigo:w.codigo,
      descricao:(x.codigo==="protocolar"?`Prazo legal (fatal): ${cur(fim)}. Meta interna: protocolar até ${cur(x.prazo)}.`+(x.preparo?" Antes de protocolar, confira se o preparo foi recolhido.":"")+"\n\n"
        :x.codigo==="conferir"?"Conferir nos autos se o protocolo foi feito e juntado corretamente.\n\n":x.codigo==="revisar"?"Ao concluir, diga se a peça foi aprovada sem ajustes ou se há ajustes a fazer.\n\n"
        :x.seAjuste?"Só se a revisão pedir ajustes. Aprovada sem ajustes, esta etapa é dispensada sozinha.\n\n":x.aposConfirmar?"Recolher só depois de confirmados os ajustes da peça.\n\n":"")+(o.desc||"")}))},
  /* como a etapa aparece numa prévia */
  rotuloEtapa(x,w){return x.titulo.replace(" — "+w.nome,"").replace(/^Preparo: /,"").replace(/^./,c=>c.toUpperCase())+(x.codigo==="protocolar"?" (meta interna)":x.seAjuste?" (se houver ajuste)":x.aposConfirmar?" (depois da confirmação)":"")},
  /* prazo da análise: 2 dias úteis da publicação; 1 quando há embargos de declaração entre as hipóteses */
  prazoAnalise(base,hip,uf){return CAD.uteis(base,(hip||[]).some(h=>h.wf==="ed")?1:2,uf)},
  curta:iso=>iso?String(iso).slice(8,10)+"/"+String(iso).slice(5,7):"—"
};
window.PP_CADEIAS=CAD;
async function concluirAnalise(t){
  if(concluirBloqueado(t)){toast(msgBloqueio(t));return}
  try{await window.PP_PRAZOS?.pronto?.()}catch(e){}
  const [tr,wr,er]=await Promise.all([SB.from("tarefas").select("id,titulo,descricao,analise,publicacao_id,processo_id,cliente_id,responsavel_id,prioridade,status").eq("id",t.id).maybeSingle(),
    SB.from("workflows_prazo").select("*").eq("ativo",true).order("ordem"),SB.from("escritorio").select("dados").eq("id","juridico").maybeSingle()]);
  const row=tr.data;if(tr.error||!row){toast("Não foi possível abrir a análise");return}
  /* equipe: a tela pode ser aberta de Publicações, antes de Tarefas carregar */
  let COL=T.colab||[];if(!COL.length){try{const c=await SB.from("colaboradores").select("id,perfil_id,nome,nucleo,ativo").order("nome");COL=c.data||[]}catch(e){}}
  const nomeColab=id=>COL.find(c=>c.id===id)?.nome||"—";
  const A=row.analise||{},ato=ATOS[A.ato];if(!ato){toast("Esta análise não tem as hipóteses do ato registradas");return}
  if(row.status==="concluida"||row.status==="cancelada"){toast("Esta análise já foi encerrada");return}
  const WF=wr.data||[],dados=er.data?.dados||{},confereId=dados.conferencia_protocolo_id||null,revisorId=dados.revisao_pecas_id||null,revisorSubId=dados.revisao_pecas_substituto_id||null;
  const hip=(A.hip||[]).map(h=>({...h,w:WF.find(w=>w.codigo===h.wf)})).filter(h=>h.w&&h.fim);
  const fimDe=c=>hip.find(h=>h.wf===c)?.fim||null,uf=A.uf||null,hoje=hojeISO(),numero=t.numero_cnj||A.numero||"";
  /* 04/12 (sócia): quem analisa pode passar a cadeia para outra pessoa. "Quem faz a peça" nasce com o responsável pela análise e pode ser trocado
     antes de abrir as tarefas: confecção, ajustes, protocolo, preparo e aviso ao cliente vão para a pessoa escolhida; revisão e conferência seguem a regra do escritório. */
  const analistaId=row.responsavel_id||meuColab()?.id||null;let respId=analistaId;const curta=CAD.curta,primeiro=n=>String(n||"").trim();
  let nomeResp,nomeConf,nomeRev;const nomes=()=>{nomeResp=respId?primeiro(nomeColab(respId)):"sem responsável";nomeConf=confereId?primeiro(nomeColab(confereId)):nomeResp;const rv=CAD.revisorDe(revisorId,revisorSubId,respId);nomeRev=rv?primeiro(nomeColab(rv)):nomeResp};nomes();
  const quemSel=sel({"":"—",...Object.fromEntries(COL.filter(c=>c.ativo!==false||c.id===respId).map(c=>[c.id,c.nome]))},respId||"");quemSel.id="an-quem";
  /* publicação (só leitura), quando a tarefa veio de uma */
  let pub=null,resumo=null;
  if(row.publicacao_id){try{const [p,f]=await Promise.all([SB.from("publicacoes").select("numero_processo,tribunal,orgao,tipo_documento,tipo_comunicacao,data_disponibilizacao,texto").eq("id",row.publicacao_id).maybeSingle(),
      SB.from("publicacao_fontes").select("publicacao_id,fonte,resumo:bruto->>resumo").eq("publicacao_id",row.publicacao_id).eq("fonte","sync")]);pub=p.data||null;
      resumo=(f.data||[]).filter(x=>String(x.publicacao_id)===String(row.publicacao_id)&&String(x.resumo||"").trim()).map(x=>String(x.resumo).trim()).sort((a,b)=>b.length-a.length)[0]||null}catch(e){}}
  const origem=`Análise de cabimento · ${ato.nome}${pub?.data_disponibilizacao?" de "+fmtD(parseD(String(pub.data_disponibilizacao).slice(0,10))):""} · processo ${numero||pub?.numero_processo||"s/ nº"}${t.cliente_nome?" · "+t.cliente_nome:""}`;
  const esq=el("section",{class:"np-tp-pub","aria-label":"Ato analisado"},
    el("div",{class:"np-tp-num"},numero||pub?.numero_processo||"sem número"),
    el("div",{class:"np-tp-meta"},[pub?.tribunal,pub?.orgao,ato.nome,pub?.data_disponibilizacao?"publicada em "+fmtD(parseD(String(pub.data_disponibilizacao).slice(0,10))):null].filter(Boolean).join(" · ")),
    t.cliente_nome?el("div",{class:"np-tp-meta"},"Cliente: ",el("b",{},t.cliente_nome)):null,
    resumo?el("div",{class:"np-tp-sync"},el("div",{class:"r"},"Resumo"),el("p",{},resumo),el("small",{},"Resumo automático. Vale o teor.")):null,
    el("div",{class:"np-tp-teor",tabindex:"0",role:"document","aria-label":"Teor"},pub?.texto?String(pub.texto).slice(0,6000):(row.descricao||"(sem texto)")));
  let cam=null;const fund=el("textarea",{rows:3,id:"an-fund",placeholder:"Por que este caminho…"});
  const seg=el("div",{class:"np-tp-seg np-an-cam",role:"group","aria-label":"Caminho escolhido"},...ato.caminhos.map(c=>el("button",{type:"button","data-o":c.k,"aria-pressed":"false",onclick:()=>{cam=c;desenha()}},c.r)));
  const prev=el("div",{class:"np-an-prev"}),vazio=el("div",{class:"np-tp-vazio"},"Escolha o caminho. As tarefas só são abertas depois da sua decisão.");
  const baseRow=(extra)=>({cliente_id:row.cliente_id||null,processo_id:row.processo_id||null,nucleo:"juridico",prioridade:row.prioridade||2,status:"aberta",publicacao_id:row.publicacao_id||null,...extra});
  /* o que o caminho abre: linhas para gravar + quadros para mostrar */
  const plano=(c,texto)=>{const rows=[],cx=[],desc=[origem,texto?"Fundamento da análise: "+texto:null].filter(Boolean).join("\n\n");let passada=false;const marca=d=>{if(d&&d<hoje)passada=true;return d};
    for(const cod of c.abre){const w=WF.find(x=>x.codigo===cod),fim=fimDe(cod);if(!w||!fim)throw new Error("Falta a data de "+(w?.nome||cod)+" nesta análise");
      const et=CAD.etapas(w,fim,uf,{base:A.base}),quem=x=>x.para==="confere"?nomeConf:x.para==="revisor"?nomeRev:nomeResp;
      for(const r of CAD.linhas(w,fim,uf,{base:A.base,comum:baseRow({}),respId,confereId,revisorId,revisorSubId,desc})){marca(r.prazo);rows.push(r)}
      const lin=et.filter(x=>x.grupo!=="preparo").map(x=>({d:curta(x.prazo),t:CAD.rotuloEtapa(x,w),q:quem(x)}));lin.push({d:curta(fim),t:"Prazo legal",q:"",fat:true});
      cx.push({h:"Tarefas que serão abertas — "+w.nome,dir:"prazo legal "+curta(fim),lin});
      const pp=et.filter(x=>x.grupo==="preparo");if(pp.length)cx.push({h:"Preparo — "+w.nome,dir:"corre em paralelo",lin:pp.map(x=>({d:curta(x.prazo),t:CAD.rotuloEtapa(x,w),q:quem(x)}))})}
    const tb=[];
    if(c.planeja){const wp=WF.find(x=>x.codigo===c.planeja),d=addD(hoje,15);
      rows.push(baseRow({titulo:"Aguardar julgamento dos embargos — "+(wp?.nome||"recurso")+" planejada",responsavel_id:respId,prazo:d,prazo_fatal:false,etapa_codigo:"aguardar_ed",workflow_codigo:c.planeja,
        analise:{planeja:c.planeja,planeja_rotulo:wp?.nome||c.planeja,decidido_por_nome:PP.perfil?.nome||null,decidido_em:new Date().toISOString()},
        descricao:`Na análise ficou decidido: embargos de declaração e, depois, ${String(wp?.nome||"recurso").toLowerCase()}. Quando chegar a intimação do julgamento dos embargos, abrir a cadeia contando da nova publicação. Enquanto não chegar, conferir os autos e reagendar esta tarefa (lembrete a cada 15 dias).\n\n`+desc}));
      tb.push({d:curta(d),t:"Aguardar o julgamento dos embargos (lembrete a cada 15 dias)",q:nomeResp})}
    if(ato.comunicar){const d0=CAD.uteis(A.base||hoje,2,uf),d=d0<hoje?hoje:d0;rows.push(baseRow({titulo:`Comunicar o cliente — ${ato.nome.toLowerCase()}${numero?" · "+numero:""}`,responsavel_id:respId,prazo:d,prazo_fatal:false,descricao:desc}));tb.push({d:curta(d),t:"Comunicar o cliente sobre "+(A.ato==="sentenca"?"a sentença":"o acórdão"),q:nomeResp})}
    if(c.revisar){const d=CAD.uteis(hoje,1,uf);rows.push(baseRow({titulo:"Revisar decisão de não recorrer"+(numero?" — "+numero:""),responsavel_id:CAD.revisorDe(revisorId,revisorSubId,respId)||respId,prazo:d,prazo_fatal:false,etapa_codigo:"revisar_nao_recorrer",descricao:desc}));tb.push({d:curta(d),t:"Revisar a decisão de não recorrer",q:nomeRev})}
    const fora=hip.filter(h=>!c.abre.includes(h.wf)&&h.wf!==c.planeja).map(h=>h.w.nome);
    if(fora.length)tb.push({d:"—",t:fora.join(", ")+": registrado como “não cabe”",q:"com o fundamento"});
    if(tb.length)cx.push({h:c.abre.length?"Também":"O que acontece",lin:tb});
    return {rows,cx,fora,passada,aviso:c.planeja?`${WF.find(x=>x.codigo===c.planeja)?.nome||"Recurso"} planejada. A cadeia não é aberta agora: ela nasce quando chegar a intimação do julgamento dos embargos, contando da nova data.`:null}};
  let btnSalvar=null;
  function desenha(){for(const b of seg.children)b.setAttribute("aria-pressed",String(!!cam&&b.dataset.o===cam.k));vazio.hidden=!!cam;prev.replaceChildren();
    if(!cam){if(btnSalvar){btnSalvar.textContent="Escolha o caminho";btnSalvar.classList.add("np-tp-espera")}return}
    let p;try{p=plano(cam,"")}catch(e){prev.append(el("div",{class:"np-an-av"},e.message));return}
    for(const c of p.cx)prev.append(el("div",{class:"np-an-cx"},el("h3",{},c.h,c.dir?el("i",{},c.dir):null),el("div",{class:"np-an-lt"},...c.lin.flatMap(l=>[el("span",{class:"d"+(l.fat?" fat":"")},l.d),el("span",{class:l.fat?"fat":""},l.t),el("span",{class:"q"},l.q)]))));
    if(p.aviso)prev.append(el("div",{class:"np-an-av"},p.aviso));
    if(p.passada)prev.append(el("div",{class:"np-an-av"},"Há etapas com data que já passou: elas nascem atrasadas. Confira as datas depois de abrir."));
    if(btnSalvar){btnSalvar.classList.remove("np-tp-espera");btnSalvar.textContent=p.rows.length?`Abrir ${p.rows.length} tarefa${p.rows.length>1?"s":""} e concluir a análise`:"Concluir a análise"}}
  const dir=el("section",{class:"np-tp-dec","aria-label":"Decisão"},
    el("div",{class:"np-tp-passo"},el("div",{class:"np-tp-rot"},"1. Prazos deste ato"),el("div",{class:"np-an-hip"},...hip.map(h=>el("span",{},h.w.nome+" · ",el("b",{},curta(h.fim)))),hip.length?null:el("span",{class:"np-tp-nota"},"Sem prazos registrados."))),
    el("div",{class:"np-tp-passo"},el("div",{class:"np-tp-rot"},"2. Qual caminho?"),seg),
    el("div",{class:"np-tp-passo np-an-quem"},el("label",{class:"np-tp-rot",for:"an-quem"},"3. Quem faz a peça?"),quemSel,
      el("div",{class:"np-tp-nota"},"As tarefas de fazer, ajustar, protocolar, cuidar do preparo e avisar o cliente vão para esta pessoa."+(revisorId||confereId?" Revisão e conferência do protocolo seguem com quem o escritório definiu.":""))),vazio,prev,
    el("div",{class:"np-tp-f"},el("label",{for:"an-fund"},"Fundamento da análise",el("span",{}," (vai para o histórico e para as tarefas abertas)")),fund));
  quemSel.onchange=()=>{respId=quemSel.value||null;nomes();desenha()};
  modal("Concluir análise de cabimento",el("div",{class:"np-tp"},esq,dir),async()=>{
    if(!cam)throw new Error("Escolha o caminho");const txt=fund.value.trim();if(txt.length<5)throw new Error("Escreva o fundamento da análise");
    if(!respId&&quemSel.options.length>1)throw new Error("Escolha quem faz a peça");
    const p=plano(cam,txt);
    const nova={...A,caminho:cam.k,caminho_rotulo:cam.r,fundamento:txt,nao_cabe:p.fora,decidido_em:new Date().toISOString()};
    await exigirHoras(t);
    const u=await SB.from("tarefas").update({status:"concluida",analise:nova}).eq("id",t.id);if(u.error)throw new Error(u.error.message||"Não foi possível concluir a análise");
    if(p.rows.length){const ins=await SB.from("tarefas").insert(p.rows);
      if(ins.error){await SB.from("tarefas").update({status:"aberta",analise:A}).eq("id",t.id);throw new Error("Não foi possível abrir as tarefas ("+(ins.error.message||"erro")+"). A análise continua aberta.")}}
    try{await comentar(t.id,`Análise concluída: ${cam.r}.`+(p.fora.length?` Não cabe: ${p.fora.join(", ")}.`:"")+(p.rows.length&&respId!==analistaId?` Tarefas passadas para ${nomeColab(respId)}.`:"")+"\n"+txt)}catch(e){}
    toast(p.rows.length?`Análise concluída — ${p.rows.length} tarefa${p.rows.length>1?"s":""} aberta${p.rows.length>1?"s":""}`:"Análise concluída");T.ok=false;try{carregar()}catch(e){}
  },null,{confirmar:"Escolha o caminho"});
  const host=$("#modalHost");btnSalvar=host?.querySelector(".np-f-salvar")||host?.querySelector("button.btn.primary");if(btnSalvar)btnSalvar.classList.add("np-tp-espera");
  const card=host?.querySelector(".card.np-modal-v3")||host?.querySelector(".modal > .card");if(card){card.classList.add("np-modal-wide","np-tp-card");if(!card.classList.contains("np-modal-v3"))card.style.maxWidth="1080px"}
}
/* Ao concluir “Revisar a peça”: aprovada sem ajustes dispensa as etapas “Ajustar” e “Confirmar os ajustes” da mesma cadeia (ficam no histórico). */
function decidirRevisao(t){return new Promise(res=>{
  const host=$("#modalHost"),fim=v=>{host.replaceChildren();res(v)};
  const semAjuste=async()=>{try{const {data}=await SB.from("tarefas").select("id").eq("cadeia_id",t.cadeia_id).in("etapa_codigo",["ajustar","confirmar"]).in("status",["aberta","em_andamento"]);
      const ids=(data||[]).map(x=>x.id);if(ids.length){const {error}=await SB.from("tarefas").update({status:"cancelada"}).in("id",ids);if(error)throw new Error(error.message);for(const id of ids)await comentar(id,"Dispensada: a revisão aprovou a peça sem ajustes.")}
      toast("Peça aprovada sem ajustes");fim(false)}catch(e){toast(e.message);fim(null)}};
  const card=el("div",{class:"card",role:"dialog","aria-modal":"true",style:"max-width:520px"},el("h2",{},"A peça precisa de ajustes?"),
    el("p",{class:"sub",style:"margin:8px 0 14px"},"Com ajustes, seguem abertas as etapas “Ajustar e reenviar” e “Confirmar os ajustes”. Aprovada sem ajustes, as duas são dispensadas e a cadeia segue para o protocolo."),
    el("div",{class:"actions",style:"justify-content:flex-end"},el("button",{class:"btn",onclick:()=>{toast("Ajustes pedidos: a etapa “Ajustar e reenviar” segue aberta");fim(true)}},"Há ajustes a fazer"),el("button",{class:"btn primary",onclick:semAjuste},"Aprovada sem ajustes")));
  host.replaceChildren(el("div",{class:"modal"},card));
})}
function openTarefa(t){
  const meu=meuColab();const aberta=t.status==="aberta"||t.status==="em_andamento";
  const host=$("#modalHost");host.replaceChildren();const close=()=>{clearInterval(openTarefa._tick);host.replaceChildren()};
  const reabrirTela=()=>{T.ok=false;carregar().then(()=>{const n=T.tarefas.find(x=>x.id===t.id);if(n)openTarefa(n);else close()})};
  const prazoTxt=t.prazo?fmtD(parseD(t.prazo))+(t.hora?" às "+String(t.hora).slice(0,5):"")+(t.faixa==="atrasada"?` · ${-t.dias_para_prazo} dia(s) atrasada`:t.faixa==="hoje"?" · vence hoje":t.dias_para_prazo!=null&&t.dias_para_prazo<=30?` · em ${t.dias_para_prazo} dia(s)`:""):"sem prazo";
  const pill=(cls,txt)=>el("span",{class:"pill "+cls},txt);
  const cab=el("div",{style:"display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px"},
    pill(t.status==="concluida"?"g":t.status==="em_andamento"?"c":t.status==="cancelada"?"":"e2",STATUS[t.status]||t.status),t.prioridade===1?pill("e3","Prioridade alta"):null,t.prazo_fatal?pill("e3","PRAZO FATAL"):null,
    pill(t.faixa==="atrasada"||t.faixa==="hoje"?"e3":t.faixa==="d7"?"e2":"g","Prazo: "+prazoTxt),pillTicket(t));
  const meta=el("div",{class:"tf-meta"},
    el("div",{},el("b",{},"Responsável"),el("div",{},t.responsavel_nome||"— ninguém —")),
    el("div",{},el("b",{},"Cliente"),el("div",{},t.cliente_id?el("a",{href:"#clientes/"+encodeURIComponent(t.cliente_id),onclick:close},t.cliente_nome||t.cliente_id):"—")),
    el("div",{},el("b",{},"Núcleo"),el("div",{},NUCLEOS[t.nucleo]||"—")),
    t.numero_cnj?el("div",{},el("b",{},"Processo"),el("div",{},t.numero_cnj)):null,
    el("div",{},el("b",{},"Tempo trabalhado"),el("div",{},horasFmt(t.horas_apontadas||0))),
    el("div",{},el("b",{},"Aberta"),el("div",{},[t.criado_por_nome?"por "+t.criado_por_nome:null,t.created_at?"em "+fmtDT(t.created_at):null].filter(Boolean).join(" ")||"—")));
  const desc=t.descricao?el("div",{class:"tf-desc"},t.descricao):el("div",{class:"note"},"Sem descrição.");
  /* ---- concluir: o que foi feito é obrigatório; se o cronômetro desta tarefa estiver rodando, grava o tempo antes ---- */
  /* concluir sem janela extra: o texto da caixa "Andamento" (abaixo) é o registro do que foi feito e é obrigatório */
  let com,arqCom;const btnsConcluir=[];
  let temRegistro=false; // 15/12: já existe andamento MEU nesta tarefa? então posso concluir sem escrever de novo (o registro de outra pessoa não libera)
  const bloq=concluirBloqueado(t);
  const concluir=async()=>{
    if(bloq){toast(msgBloqueio(t));return}
    if(t.etapa_codigo==="analise_ato"){close();concluirAnalise(t);return}
    const txt=(com?.value||"").trim();if(!txt&&!temRegistro){toast("Escreva na caixa de andamento o que você fez antes de concluir");com?.focus();return}
    if(!await confirmarDeOutro(t))return;
    try{if(window.PP_TS&&cronDaTarefa())await window.PP_TS.pararDireto({descricao:t.titulo,atividade:ativSel?.value||null});
      await mudarStatus(t,"concluida",txt||null,[...(arqCom?.files||[])]);toast("Tarefa concluída");close();
      if(t.etapa_codigo==="analisar"&&t.cadeia_id)await decidirCadeia(t);
      if(t.etapa_codigo==="revisar"&&t.cadeia_id)await decidirRevisao(t);
      T.ok=false;await carregar()}catch(e){toast(e.message)}
  };
  const btnConcluir=(cls)=>{const b=el("button",{class:cls,disabled:"",title:"Escreva o que foi feito na caixa de andamento para liberar",onclick:concluir},"✓ Concluir");btnsConcluir.push(b);return b};
  /* "Registrar andamento" (até 14/12 chamava "Feito"): encerra o que estava fazendo agora (pausa o cronômetro e grava o tempo; registra o texto da caixa de andamento, se houver) — a tarefa continua aberta */
  const feito=async()=>{try{const txt=(com?.value||"").trim();const temCron=!!(window.PP_TS&&cronDaTarefa());const ap=temCron?await window.PP_TS.pararDireto({descricao:t.titulo,atividade:ativSel?.value||null}):null; /* 14/12: ap vazio = cronômetro esquecido, parado sem gravar horas (0160) */
      if(txt||arqCom?.files?.length){await comentar(t.id,txt||"(anexo)",[...(arqCom?.files||[])]);com.value="";if(arqCom){arqCom.value="";btnArq.replaceChildren(ico("clip","Anexar arquivo"))}liberar()}
      toast(txt?"Andamento registrado — tarefa continua aberta":temCron&&!ap?"Cronômetro parado sem gravar horas — tarefa continua aberta":"Tempo gravado — tarefa continua aberta");cron=null;setTimeout(reabrirTela,200)}catch(e){toast(e.message)}};
  const btnFeito=(cls)=>el("button",{class:cls,title:"Encerra o que você estava fazendo agora (grava o tempo e o andamento) sem concluir a tarefa",onclick:feito},"✓ Registrar andamento");
  /* ---- trabalho: cronômetro dentro da tarefa (iniciar = em andamento; pausar grava o tempo; concluir grava e encerra) ---- */
  let cron=null,ativSel=null;const cronDaTarefa=()=>cron&&cron.tarefa_id===t.id?cron:null;
  const trabalho=el("div",{class:"tf-trab"});
  const desenharTrabalho=()=>{
    trabalho.replaceChildren();clearInterval(openTarefa._tick);
    if(!aberta||!window.PP_TS)return;
    const c=cronDaTarefa();
    if(c){
      const rel=el("b",{class:"tf-relogio"},"00:00:00");const tick=()=>{const s=Math.max(0,Math.floor((Date.now()-new Date(c.inicio).getTime())/1000));rel.textContent=`${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor(s%3600/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`};tick();openTarefa._tick=setInterval(tick,1000);
      /* 19/12: sem "Outro" já escolhido — a atividade só é gravada se a pessoa escolher */ativSel=sel({"":"Atividade (opcional)"},"");ativSel.setAttribute("aria-label","Atividade (opcional)");window.PP_TS.atividades().then(as=>{ativSel.replaceChildren(el("option",{value:""},"Atividade (opcional)"),...as.map(a=>el("option",{value:a.codigo},a.nome)));ativSel.value=as.some(a=>a.codigo===(c.tipo_atividade||""))?c.tipo_atividade:""});
      trabalho.append(el("span",{class:"pill e2"},"● trabalhando"),rel,el("span",{class:"note"},"desde "+fmtDT(c.inicio)),ativSel,
        el("button",{class:"btn",onclick:async()=>{try{const ap=await window.PP_TS.pararDireto({descricao:t.titulo,atividade:ativSel.value||null});toast(ap?"Tempo gravado — tarefa continua em andamento":"Cronômetro parado sem gravar horas");cron=null;setTimeout(reabrirTela,200)}catch(e){toast(e.message)}}},"⏸ Pausar"),
        btnFeito("btn primary"));
    }else{
      trabalho.append(el("button",{class:"btn primary",onclick:async(e)=>{const btn=e.currentTarget;if(btn.disabled)return;btn.disabled=true;try{
          if(cron&&cron.tarefa_id!==t.id){const outra=T.tarefas.find(x=>x.id===cron.tarefa_id);const ok=await npConfirmar({titulo:"Trocar tarefa em andamento?",mensagem:`Você já está trabalhando em "${outra?outra.titulo:"outra tarefa"}". Deseja pausar lá (gravando o tempo atual) e iniciar aqui?`,confirmar:"Pausar e iniciar esta"});if(!ok)return;await window.PP_TS.pararDireto({descricao:outra?.titulo||null})}
          cron=await window.PP_TS.iniciarDireto(t);if(t.status==="aberta")await SB.from("tarefas").update({status:"em_andamento"}).eq("id",t.id);
          toast("Cronômetro ligado");setTimeout(reabrirTela,200)}catch(err){toast(err.message)}finally{btn.disabled=false}}},"▶ Iniciar trabalho"),
        btnFeito("btn"),
        el("span",{class:"note"},t.status==="em_andamento"?"Em andamento (cronômetro pausado). Iniciar retoma a contagem.":"Iniciar liga o cronômetro e marca a tarefa como em andamento."));
    }
  };
  if(window.PP_TS&&aberta)window.PP_TS.cronAtual().then(c=>{cron=c;desenharTrabalho()});
  const acoes=el("div",{class:"tf-acoes"},
    aberta?trabalho:el("button",{class:"btn",onclick:async()=>{try{await mudarStatus(t,"aberta");toast("Tarefa reaberta");reabrirTela()}catch(e){toast(e.message)}}},"Reabrir"),
    el("span",{class:"sp",style:"flex:1"}),
    aberta?el("button",{class:"btn sm",onclick:()=>passarPara(t,reabrirTela)},"→ Passar para…"):null,
    !tarefasV3()&&aberta&&TICKETS_ATIVOS&&!ticketDe(t)?el("button",{class:"btn sm",title:"Precisa de uma decisão ou informação de outra área? Abra um ticket: a tarefa fica aguardando a área e o tempo parado aparece para todos.",onclick:()=>encaminharArea(t,reabrirTela)},"⇄ Ticket para área…"):null,
    !tarefasV3()&&aberta&&TICKETS_ATIVOS&&ticketDe(t)?el("button",{class:"btn sm primary",onclick:()=>responderTicket(t,reabrirTela)},"Responder ticket ("+(AREAS_TICKET[ticketDe(t).aguardando_area]||"")+")"):null,
    el("button",{class:"btn sm",onclick:()=>window.PP_TS?window.PP_TS.lancar({tarefa:t}):openHorasForm({tarefa:t})},"+ Horas manuais"),
    t.cliente_id?el("button",{class:"btn sm",title:"Decisão, informação do cliente ou motivo de não fazer — vai para o dossiê do cliente, não fica preso na tarefa",onclick:()=>window.PP_CARTEIRA?.registrar(t.cliente_id,{processo_id:t.processo_id||null,contrato_id:t.contrato_id||null,frente:({juridico:"juridico",acordos:"negocial",acompanhamento_pj:"estrategico",pos_vendas:"estrategico"})[t.nucleo]||""})},"Registrar no cliente"):null,
    aberta&&!readOnly()&&fatalDe(t)&&podeCorrigirFatal(t)?el("button",{class:"btn sm",title:"A data-limite foi lançada errada? Corrija aqui, com motivo. Fica no histórico.",onclick:()=>corrigirFatal(t)},"Corrigir prazo fatal…"):null,
    el("button",{class:"btn sm",onclick:()=>openTarefaForm(t)},"Editar"));
  if(!window.PP_TS&&aberta)acoes.prepend(btnFeito("btn primary"));
  /* ---- andamento: registro no topo, comentários em destaque, eventos de sistema discretos ---- */
  const hist=el("div",{},el("div",{class:"note"},"Carregando…"));
  com=el("textarea",{rows:2,style:"flex:1;min-width:0",placeholder:aberta?"O que você fez? Vai para o histórico ao clicar em Registrar andamento ou Concluir (ou Ctrl+Enter para só registrar). Pode avisar alguém com @.":"Registrar ou avisar alguém com @. Ctrl+Enter envia."});
  arqCom=el("input",{type:"file",multiple:"",style:"display:none"});arqCom.onchange=()=>{btnArq.replaceChildren(ico("clip","Anexar arquivo"),arqCom.files.length?" "+arqCom.files.length:"")};
  const liberar=()=>{const ok=!bloq&&(!!com.value.trim()||temRegistro);btnsConcluir.forEach(b=>{b.disabled=!ok;b.title=bloq?msgBloqueio(t):ok?(com.value.trim()?"Concluir com este registro":"Concluir (já há andamento seu registrado)"):"Escreva o que você fez na caixa de andamento para liberar"})};com.addEventListener("input",liberar);
  SB.from("tarefa_eventos").select("id").eq("tarefa_id",t.id).eq("tipo","comentario").eq("autor",PP.perfil?.id).limit(1).then(({data})=>{temRegistro=!!(data&&data.length);liberar();const n=card.querySelector(".tf-nota-concluir");if(n)n.textContent=bloq?msgBloqueio(t):temRegistro?"Já há andamento seu registrado — pode concluir direto ou acrescentar um registro.":"Concluir exige o seu andamento: escreva o que você fez. O registro de outra pessoa não libera."});
  const btnArq=el("button",{class:"btn sm",title:"Anexar arquivo ao registro",onclick:()=>arqCom.click()},"📎");
  const registrar=async()=>{if(!com.value.trim()&&!arqCom.files.length)return;try{await comentar(t.id,com.value.trim()||"(anexo)",[...arqCom.files]);com.value="";arqCom.value="";btnArq.replaceChildren(ico("clip","Anexar arquivo"));temRegistro=true;liberar();toast("Registrado");historico(t.id,hist)}catch(e){toast(e.message)}};
  com.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))registrar()});
  mencoes(com);
  const ETAPA_N={analise_ato:"Analisar cabimento",revisar:"Revisar a peça",ajustar:"Ajustar e reenviar",confirmar:"Confirmar ajustes",preparo_informar:"Preparo: informar o cliente",preparo_acompanhar:"Preparo: acompanhar",preparo_recolher:"Preparo: recolher",aguardar_ed:"Aguardar embargos",revisar_nao_recorrer:"Revisar",analisar:"Analisar cabimento",confeccionar:"Confeccionar",custas:"Recolher custas",protocolar:"Protocolar",conferir:"Conferir protocolo"};
  const cadeiaBox=t.cadeia_id?el("div",{class:"tf-cadeia"},el("div",{class:"tf-h"},"Cadeia do prazo"),el("div",{class:"note"},"Carregando etapas…")):null;
  if(cadeiaBox)SB.from("v_tarefas").select("id,titulo,prazo,prazo_fatal,status,etapa_codigo,responsavel_nome,faixa,dias_para_prazo").eq("cadeia_id",t.cadeia_id).order("prazo").then(({data})=>{const ts=data||[];
    cadeiaBox.replaceChildren(el("div",{class:"tf-h"},"Cadeia do prazo"),el("div",{class:"tf-cadeia-l"},...ts.map(x=>el("button",{class:"row"+(x.id===t.id?" atual":""),type:"button",onclick:()=>{if(x.id!==t.id){close();openTarefa({...x,cadeia_id:t.cadeia_id})}}},
      el("span",{class:"pill "+(x.status==="concluida"?"g":x.status==="cancelada"?"":x.faixa==="atrasada"||x.faixa==="hoje"?"e3":x.faixa==="d7"?"e2":"c"),style:"min-width:84px;justify-content:center"},x.prazo?fmtD(parseD(x.prazo)):"—"),
      el("span",{style:x.status==="concluida"||x.status==="cancelada"?"text-decoration:line-through;color:var(--muted)":""},ETAPA_N[x.etapa_codigo]||x.etapa_codigo||x.titulo,x.prazo_fatal?" · fatal":""),
      el("span",{class:"note",style:"margin-left:auto"},x.responsavel_nome||"")))))});
  const body=el("div",{class:"tf"},cab,meta,cadeiaBox,desc,acoes,
    el("div",{class:"tf-h"},"Andamento"),
    el("div",{style:"display:flex;gap:8px;align-items:flex-start;margin:6px 0 10px"},com,btnArq,arqCom),hist);
  const card=el("div",{class:"card",role:"dialog","aria-modal":"true",style:"max-width:860px;position:relative"},el("button",{class:"btn sm",title:"Fechar (Esc)",style:"position:absolute;top:12px;right:12px;padding:2px 9px;font-size:16px;line-height:1",onclick:close},"×"),
    el("h2",{style:(t.status==="concluida"?"text-decoration:line-through;color:var(--muted);":"")+"padding-right:40px"},t.titulo),body,
    el("div",{class:"actions"},aberta?el("span",{class:"note tf-nota-concluir",style:"margin-right:auto"},"Concluir exige o andamento preenchido (o que foi feito)."):null,aberta?btnConcluir("btn primary"):el("button",{class:"btn",onclick:close},"Fechar")));
  const esc=e=>{if(e.key==="Escape"){close();document.removeEventListener("keydown",esc)}};document.addEventListener("keydown",esc);
  host.append(el("div",{class:"modal",onclick:e=>{if(e.target.classList.contains("modal"))close()}},card));
  historico(t.id,hist);
}
document.head.append(el("style",{},`.tf-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 14px;font-size:13px;margin:6px 0 10px}.tf-meta b{display:block;font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:600}
.tf-desc{white-space:pre-wrap;background:var(--surface-2);border-radius:8px;padding:10px 12px;font-size:13.5px;line-height:1.45;max-height:260px;overflow:auto}
.tf-acoes{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 14px;padding:10px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.tf-h{font-weight:600;margin-top:4px}
.tf-cadeia{margin:4px 0 10px}.tf-cadeia-l{display:flex;flex-direction:column;gap:2px;margin-top:4px}.tf-cadeia-l .row{display:flex;gap:10px;align-items:center;padding:6px 8px;font-size:13px;border:1px solid transparent;border-radius:8px;background:transparent;text-align:left;width:100%}.tf-cadeia-l .row.atual{border-color:var(--gold);background:var(--surface-2)}
.tf-trab{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.tf-relogio{font-size:22px;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.tl li.ev-sistema{padding:2px 0 8px;opacity:.75}.tl li.ev-sistema::before{background:var(--line);width:8px;height:8px;left:-22px;top:9px}.tl li.ev-humano{padding:6px 0 12px}`));
/* Reagendou a etapa Protocolar: as outras etapas abertas da cadeia andam o mesmo número de dias (ajustando para dia útil anterior). */
async function cascatearCadeia(t,novoPrazo,motivo){
  try{const delta=Math.round((parseD(novoPrazo)-parseD(t.prazo))/86400000);if(!delta)return;
    const {data}=await SB.from("tarefas").select("id,prazo,etapa_codigo").eq("cadeia_id",t.cadeia_id).neq("id",t.id).in("status",["aberta","em_andamento"]).neq("etapa_codigo","analisar");
    let n=0;for(const x of data||[]){if(!x.prazo)continue;let d=parseD(x.prazo);d.setDate(d.getDate()+delta);
      if(window.PP_PRAZOS){let g=0;while(!window.PP_PRAZOS.ehUtil(d,null)&&g<10){d.setDate(d.getDate()+(x.etapa_codigo==="conferir"?1:-1));g++}}
      const iso=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;const {error}=await SB.from("tarefas").update({prazo:iso,motivo_reagendamento:"Cadeia: "+(motivo||"reagendamento da etapa Protocolar")}).eq("id",x.id);if(!error)n++}
    if(n)toast(`Cadeia reagendada: ${n} etapa(s) ${delta>0?"adiada(s)":"antecipada(s)"} ${Math.abs(delta)} dia(s)`)}catch(e){toast("Cadeia: "+e.message)}
}
/* tipos de tarefa (Configurações → Tipos de tarefa): carregados uma vez, sob demanda; sem a tabela (0121), não há lista.
   03/12 (sócia): o título da tarefa passa a ser escolhido numa lista (a das tarefas do ADVBox, agrupada pela fase de lá).
   campo(input) devolve o campo com a lista: clicar ou focar abre todas; digitar filtra; quem não achar escreve outra e o texto fica. */
const REC_OPC={"":"Não repete",diaria:"Todo dia útil",semanal:"Toda semana",mensal:"Todo mês"},REC_FRASE={diaria:"todo dia útil",semanal:"toda semana",mensal:"todo mês"};
const TT={lista:null,pedindo:null};
const FASES_TT=["Judicial","Recursal","Execução e cobrança","Negociação","Consultoria","Administrativo","Financeiro e RH","Marketing","Gestão e estratégia","Arquivamento","Geral"];
const ttTipos=()=>{if(TT.lista)return Promise.resolve(TT.lista);if(!TT.pedindo)TT.pedindo=SB.from("tipos_tarefa").select("*").eq("ativo",true).order("ordem").order("nome").then(r=>{TT.lista=r.error?[]:(r.data||[]).map(x=>({nome:x.nome,fase:x.fase||null,natureza:x.natureza||null}));return TT.lista},()=>{TT.lista=[];return TT.lista});return TT.pedindo};
const ttNorm=x=>String(x||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
let ttSeq=0;
function campoTipoTarefa(input){
  const id="np-tt-"+(++ttSeq);
  const lista=el("ul",{class:"np-tt-lista",id,role:"listbox",hidden:"","aria-label":"Tarefas"});
  const abrir=el("button",{type:"button",class:"np-tt-abre",tabindex:"-1","aria-label":"Ver a lista de tarefas",title:"Ver a lista de tarefas",onmousedown:e=>e.preventDefault(),onclick:()=>{if(lista.hidden){input.focus();mostrar(true)}else fechar()}});
  abrir.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const wrap=el("div",{class:"np-tt"},input,abrir,lista);
  input.setAttribute("autocomplete","off");input.setAttribute("role","combobox");input.setAttribute("aria-autocomplete","list");input.setAttribute("aria-expanded","false");input.setAttribute("aria-controls",id);
  if(!input.placeholder||/^o que (fazer|precisa)/i.test(input.placeholder))input.placeholder="Escolha na lista";
  let tipos=[],ops=[],ativo=-1;
  const fechar=()=>{lista.hidden=true;input.setAttribute("aria-expanded","false");input.removeAttribute("aria-activedescendant");ativo=-1};
  const marcar=i=>{ops.forEach((b,k)=>b.classList.toggle("on",k===i));ativo=i;if(i>=0){input.setAttribute("aria-activedescendant",ops[i].id);ops[i].scrollIntoView({block:"nearest"})}else input.removeAttribute("aria-activedescendant")};
  const escolher=nome=>{input.value=nome;input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));fechar()};
  const mostrar=(tudo)=>{
    if(!tipos.length){fechar();return}
    const v=input.value.trim(),exato=tipos.some(t=>ttNorm(t.nome)===ttNorm(v));
    const termos=(tudo||exato?"":ttNorm(v)).split(/\s+/).filter(Boolean);
    const achou=tipos.filter(t=>{const n=ttNorm(t.nome+" "+(t.fase||""));return termos.every(w=>n.includes(w))});
    const grupos=new Map();for(const t of achou){const g=t.fase||"Outras";if(!grupos.has(g))grupos.set(g,[]);grupos.get(g).push(t)}
    const ordemG=[...grupos.keys()].sort((a,b)=>{const ia=FASES_TT.indexOf(a),ib=FASES_TT.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)});
    ops=[];const itens=[];let k=0;
    for(const g of ordemG){
      if(ordemG.length>1||grupos.size&&g!=="Outras")itens.push(el("li",{class:"np-tt-g",role:"presentation"},g));
      for(const t of grupos.get(g)){const b=el("li",{id:id+"-"+(k++),role:"option",class:"np-tt-op","aria-selected":String(ttNorm(t.nome)===ttNorm(v)),onmousedown:e=>e.preventDefault(),onclick:()=>escolher(t.nome)},t.nome);ops.push(b);itens.push(b)}
    }
    if(!achou.length)itens.push(el("li",{class:"np-tt-vz",role:"presentation"},"Nenhuma tarefa da lista com “"+v+"”. Escolha uma da lista; o que for específico vai na Descrição."));
    else if(v&&!exato)itens.unshift(el("li",{class:"np-tt-vz",role:"presentation"},"Escolha uma da lista."));
    lista.replaceChildren(...itens);lista.hidden=false;input.setAttribute("aria-expanded","true");
    const sel=ops.findIndex(b=>b.getAttribute("aria-selected")==="true");marcar(sel>=0?sel:(termos.length&&ops.length?0:-1));if(sel>=0)ops[sel].scrollIntoView({block:"center"});
  };
  ttTipos().then(ls=>{tipos=ls;wrap.classList.toggle("tem",!!ls.length);if(document.activeElement===input&&ls.length&&!input.value.trim())mostrar(false)});
  input.addEventListener("focus",()=>{if(!input.value.trim())mostrar(false)});
  input.addEventListener("click",()=>{if(lista.hidden)mostrar(false)});
  input.addEventListener("input",e=>{if(e.isTrusted)mostrar(false)});
  input.addEventListener("blur",()=>setTimeout(fechar,120));
  input.addEventListener("keydown",e=>{
    if(e.key==="ArrowDown"){e.preventDefault();if(lista.hidden){mostrar(true);return}marcar(Math.min(ops.length-1,ativo+1))}
    else if(e.key==="ArrowUp"){if(lista.hidden)return;e.preventDefault();marcar(Math.max(0,ativo-1))}
    else if(e.key==="Enter"){if(!lista.hidden&&ativo>=0&&ops[ativo]){e.preventDefault();e.stopPropagation();escolher(ops[ativo].textContent)}else if(!lista.hidden){e.preventDefault();fechar()}}
    else if(e.key==="Escape"){if(!lista.hidden){e.preventDefault();e.stopPropagation();fechar()}}
    else if(e.key==="Tab")fechar();
  });
  return wrap;
}
window.PP_TIPOS_TAREFA={invalidar(){TT.lista=null;TT.pedindo=null},carregar(){return ttTipos().then(ls=>ls.map(x=>x.nome))},tipos:ttTipos,campo:campoTipoTarefa};
/* ---------- corrigir o prazo fatal (04/12, parecer do coordenador jurídico e da controller) ----------
   O prazo fatal de PROC, ADM 1 e REVI não muda pela edição comum. Quem tem acesso a Publicações (Jurídico ou administração) corrige por aqui,
   com motivo; a correção fica no histórico da tarefa. Nas demais naturezas, quem edita a tarefa corrige, também com motivo. O banco confere de novo. */
const NAT_TRAVA=["PROC","ADM1","REVI"];
const podeCorrigirFatal=t=>!NAT_TRAVA.includes(t.natureza)||PP.perfil?.papel==="admin"||(PP.perfil?.acessos||[]).includes("juridico");
/* a correção do prazo fatal grava sempre do mesmo jeito, venha da janela própria, do detalhe da tarefa ou do formulário de edição */
async function gravarFatal(t,nova,motivo){
  const atual=fatalDe(t);if(!nova)throw new Error("Informe o prazo fatal correto");if(nova===atual)throw new Error("A data é a mesma. Nada a corrigir.");
  const mv=String(motivo||"").trim();if(mv.length<5)throw new Error("Escreva o motivo da correção");
  const row={fatal_em:nova,motivo_fatal:mv};
  if(t.prazo&&t.prazo>nova){row.prazo=nova;row.motivo_reagendamento="Prazo fatal corrigido: "+mv}   // o ideal nunca fica depois do fatal
  const {error}=await SB.from("tarefas").update(row).eq("id",t.id);if(error)throw new Error(error.message)}
function corrigirFatal(t){
  const atual=fatalDe(t),nova=inp("date",atual||""),motivo=el("textarea",{rows:3,placeholder:"Ex.: data lançada errada; a intimação é de 02/12, não de 01/12"});
  Object.assign(nova,{id:"cf-nova"});motivo.id="cf-motivo";
  const body=el("div",{class:"form"},el("p",{class:"np-nota",style:"margin:0 0 4px"},"O prazo fatal é a data-limite e não se reagenda. Use esta correção só quando a data foi lançada errada. A mudança fica no histórico da tarefa"+(t.created_by!==PP.perfil?.id?" e quem abriu é avisado":"")+"."),
    field("cf-atual","Prazo fatal atual",el("b",{id:"cf-atual"},atual?fmtD(parseD(atual)):"—")),field("cf-nova","Prazo fatal correto",nova),field("cf-motivo","Motivo da correção",motivo));
  modal("Corrigir prazo fatal",body,async()=>{
    await gravarFatal(t,nova.value,motivo.value);
    toast("Prazo fatal corrigido");T.ok=false;try{carregar()}catch(e){}
  },null,{confirmar:"Corrigir prazo fatal"});
}
function openTarefaForm(t={}){
  const meu=meuColab();
  let anexoForm=null;
  const titulo=inp("text",t.titulo||"",{placeholder:"Ex.: Protocolar embargos à execução"}),desc=el("textarea",{},t.descricao||""),cli=selCliente(t.cliente_id),
        kon=sel({"":"— sem vínculo —"},""),pro=sel({"":"— sem vínculo —"},""),resp=selColab(t.responsavel_id||meu?.id),nuc=sel({"":"—",...NUCLEOS},t.nucleo||meu?.nucleo||""),
        prazo=inp("date",t.prazo||""),hora=inp("time",(t.hora||"").slice(0,5)),fatalOrig=t.id?(t.fatal_em||(t.prazo_fatal?t.prazo:null)):null,fatalEm=inp("date",fatalOrig||t.fatal_em||""),pri=sel(PRIORIDADE,String(t.prioridade||2)),status=sel(STATUS,t.status||"aberta"),
        hr=inp("number","",{step:"0.25",min:0,placeholder:"0"});
  /* natureza (04/12): escolhida à mão. Ao escolher o título na lista, entra a natureza padrão daquele tipo, enquanto a pessoa não mexer no campo. */
  const nat=sel(window.NPUI?.natureza?NPUI.natureza.opcoes():{"":"— sem natureza —",PROC:"PROC",ADM1:"ADM 1",ADM2:"ADM 2",INIC:"INIC",REVI:"REVI"},t.natureza||"");
  let natMexida=!!t.id;nat.addEventListener("change",()=>{natMexida=true});
  const natDoTitulo=()=>{if(natMexida)return;ttTipos().then(l=>{if(natMexida)return;const x=l.find(y=>ttNorm(y.nome)===ttNorm(titulo.value.trim()));nat.value=x?.natureza||""})};
  titulo.addEventListener("change",natDoTitulo);titulo.addEventListener("blur",natDoTitulo);
  const vincular=()=>{const cid=cli.value;
    kon.replaceChildren(el("option",{value:""},"— sem vínculo —"),...S.contratos.filter(k=>k.clienteId===cid).map(k=>el("option",{value:k.id,selected:k.id===t.contrato_id?"":null},shortName(k))));
    pro.replaceChildren(el("option",{value:""},"— sem vínculo —"),...T.processos.filter(p=>p.cliente_id===cid||p.id===t.processo_id).map(p=>el("option",{value:p.id,selected:p.id===t.processo_id?"":null},(p.numero_cnj||"(sem número)")+(p.parte_contraria?" · "+p.parte_contraria:""))));};
  cli.onchange=vincular;vincular();
  /* 26/11 (16h56, aprovado pela sócia sobre a prévia): janela enxuta — título em destaque; responsável, prazo e horário numa linha;
     cliente com busca e prioridade em botões; processo e contrato só depois de escolher o cliente; prazo fatal como chave;
     núcleo, horas e cálculo de prazo em “Mais opções”. Na criação o status não aparece (nasce “A fazer”); na edição, sim.
     Os mesmos campos e ids de antes (tf-*): nada muda no que é gravado. */
  Object.assign(titulo,{id:"tf-tit",placeholder:"Escolha na lista o que precisa ser feito"});titulo.classList.add("np-tf-tit");titulo.setAttribute("aria-label","Título da tarefa");
  // cliente com busca: o <select> continua sendo a fonte (id tf-cli); o campo de texto filtra e escolhe
  const cliBusca=inp("search","",{placeholder:"Buscar cliente…","aria-label":"Cliente",autocomplete:"off",role:"combobox","aria-expanded":"false","aria-controls":"tf-cli-lista"}),cliLista=el("ul",{class:"np-tf-res",id:"tf-cli-lista",role:"listbox",hidden:""});
  const nomeCliSel=()=>cli.value?(cli.selectedOptions[0]?.textContent||""):"";const normB=x=>String(x||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
  const fecharLista=()=>{cliLista.hidden=true;cliBusca.setAttribute("aria-expanded","false")};
  const escolherCli=v=>{cli.value=v;cli.dispatchEvent(new Event("change",{bubbles:true}));cliBusca.value=nomeCliSel();fecharLista()};
  const listarCli=()=>{const q=normB(cliBusca.value.trim());const ops=[...cli.options].filter(o=>o.value&&(!q||normB(o.textContent).includes(q))).slice(0,8);
    cliLista.replaceChildren(...(cli.value?[el("li",{},el("button",{type:"button",role:"option",class:"lim",onmousedown:e=>e.preventDefault(),onclick:()=>escolherCli("")},"Sem cliente"))]:[]),...ops.map(o=>el("li",{},el("button",{type:"button",role:"option","aria-selected":String(o.value===cli.value),onmousedown:e=>e.preventDefault(),onclick:()=>escolherCli(o.value)},o.textContent))),...(ops.length?[]:[el("li",{class:"vz"},"Nenhum cliente encontrado.")]));
    cliLista.hidden=false;cliBusca.setAttribute("aria-expanded","true")};
  cliBusca.value=nomeCliSel();cliBusca.onfocus=()=>{cliBusca.select();listarCli()};cliBusca.oninput=listarCli;cliBusca.onblur=()=>setTimeout(()=>{fecharLista();cliBusca.value=nomeCliSel()},120);
  cliBusca.onkeydown=e=>{if(e.key==="Escape"&&!cliLista.hidden){e.stopPropagation();fecharLista();cliBusca.value=nomeCliSel()}else if(e.key==="ArrowDown"){e.preventDefault();if(cliLista.hidden)listarCli();cliLista.querySelector("button")?.focus()}else if(e.key==="Enter"){e.preventDefault();const b1=cliLista.querySelector('button:not(.lim)');if(!cliLista.hidden&&b1)b1.click()}};
  cliLista.addEventListener("keydown",e=>{const bs=[...cliLista.querySelectorAll("button")];const i=bs.indexOf(document.activeElement);if(e.key==="ArrowDown"){e.preventDefault();(bs[i+1]||bs[0])?.focus()}else if(e.key==="ArrowUp"){e.preventDefault();(i<=0?cliBusca:bs[i-1]).focus()}else if(e.key==="Escape"){e.stopPropagation();fecharLista();cliBusca.focus()}});
  cli.id="tf-cli";cli.classList.add("np-seg-oculto");cli.setAttribute("tabindex","-1");cli.setAttribute("aria-hidden","true");cli.addEventListener("change",()=>{if(document.activeElement!==cliBusca)cliBusca.value=nomeCliSel()});
  const fCli=el("div",{class:"f np-tf-cli"},el("label",{for:"tf-cli-b"},"Cliente"),Object.assign(cliBusca,{id:"tf-cli-b"}),cli,cliLista);
  // processo e contrato só fazem sentido com cliente escolhido
  const linhaVinc=el("div",{class:"np-tf-l c2"},field("tf-pro","Processo",pro),field("tf-kon","Contrato",kon));const verVinc=()=>{linhaVinc.hidden=!cli.value&&!t.processo_id&&!t.contrato_id};cli.addEventListener("change",verVinc);verVinc();
  // prazo fatal como chave; anexo como botão
  /* 04/12: duas datas. Prazo ideal = meta interna (ordena a lista); prazo fatal = data-limite. Tarefa que já tem fatal não o muda por aqui: Mais ações › Corrigir prazo fatal. */
  /* 09/12 (sócia, 15h06): corrigir o prazo fatal sem sair de onde se está. Mudou a data → abre ali mesmo a caixa do motivo. Quem não pode corrigir vê o campo travado. */
  const podeFatalForm=!!fatalOrig&&(t.status==="aberta"||t.status==="em_andamento")&&!readOnly()&&podeCorrigirFatal(t);
  const motivoFatal=el("textarea",{rows:2,id:"tf-motivo-fatal",placeholder:"Ex.: data lançada errada; a intimação é de 02/12, não de 01/12"});
  const fMotivoFatal=el("div",{class:"f full",hidden:""},el("label",{for:"tf-motivo-fatal"},"Motivo da correção do prazo fatal"),motivoFatal,el("div",{class:"help"},"Fica no histórico da tarefa."+(t.created_by&&t.created_by!==PP.perfil?.id?" Quem abriu é avisado.":"")));
  if(fatalOrig&&!podeFatalForm){fatalEm.disabled=true;fatalEm.title=t.status==="aberta"||t.status==="em_andamento"?"O prazo fatal desta tarefa é corrigido pelo jurídico.":"Tarefa encerrada: o prazo fatal não muda."}
  if(podeFatalForm){const chkF=()=>{fMotivoFatal.hidden=!(fatalEm.value&&fatalEm.value!==fatalOrig)};fatalEm.addEventListener("input",chkF);fatalEm.addEventListener("change",chkF)}
  fatalEm.addEventListener("change",()=>{if(fatalEm.value&&!prazo.value)prazo.value=fatalEm.value});
  anexoForm=el("input",{type:"file",multiple:"",id:"tf-anexo",class:"np-vh",tabindex:"-1"});const anexoTxt=el("span",{class:"np-tf-anx"});anexoForm.addEventListener("change",()=>{const n=anexoForm.files.length;anexoTxt.textContent=n?(n===1?anexoForm.files[0].name:n+" arquivos"):""});
  const btAnexo=el("button",{type:"button",class:"btn sm np-tf-bt",title:"Ex.: a petição para o responsável corrigir; o despacho que gerou a tarefa. Fica no histórico da tarefa.",onclick:()=>anexoForm.click()},"+ Anexar arquivo");
  /* 25/12 (sócia; ideia da análise do Juridiq): a calculadora de prazo saiu de "Mais opções" e fica junto do campo "Prazo fatal". Antes preenchia o prazo
     ideal sozinha; agora mostra o vencimento e a pessoa confirma com "Usar como prazo fatal" (prazo calculado nunca vira fatal sem alguém conferir).
     Só aparece quando o fatal pode ser definido por aqui: tarefa nova, tarefa sem fatal, ou quem pode corrigir o fatal. */
  const podeCalcFatal=!!window.PP_PRAZOS&&!readOnly()&&(!fatalOrig||podeFatalForm);
  const calcBox=podeCalcFatal?el("div",{class:"f full np-tf-calc",id:"tf-calc",hidden:""}):null;
  const btCalc=podeCalcFatal?el("button",{type:"button",class:"lnk np-tf-calc-bt","aria-expanded":"false","aria-controls":"tf-calc",onclick:()=>{
    const abrir=calcBox.hidden;calcBox.hidden=!abrir;btCalc.setAttribute("aria-expanded",String(abrir));
    if(!abrir||calcBox.dataset.ok)return;calcBox.dataset.ok="1";
    const pr=T.processos.find(x=>x.id===pro.value);const usar=el("div",{class:"np-tf-calc-usar",hidden:""});
    calcBox.append(window.PP_PRAZOS.campo({alvo:null,base:"",uf:window.PP_PRAZOS.ufDoCnj(pr?.numero_cnj),dias:15,onCalc:r=>{
      const bt=el("button",{type:"button",class:"btn sm",id:"tf-calc-usar",onclick:()=>{
        fatalEm.value=r.fim;for(const ev of ["input","change"])fatalEm.dispatchEvent(new Event(ev,{bubbles:true}));
        if(prazo.value&&prazo.value>r.fim){prazo.value=r.fim;for(const ev of ["input","change"])prazo.dispatchEvent(new Event(ev,{bubbles:true}))}
        usar.replaceChildren(el("span",{class:"help"},"Prazo fatal preenchido com "+fmtD(parseD(r.fim))+". O prazo ideal é a meta interna: deixe antes dessa data."));
        (fMotivoFatal.hidden?prazo:motivoFatal).focus()}},"Usar "+fmtD(parseD(r.fim))+" como prazo fatal");
      usar.hidden=false;usar.replaceChildren(bt,el("span",{class:"help"},"Confira com a intimação antes de usar."))}}),usar);
    calcBox.querySelector('input[type="date"]')?.focus()}},"Calcular pela publicação"):null;
  /* 09/12 (sócia): tarefa recorrente. A próxima nasce quando esta é concluída (regra no banco, 0155). Não vale para etapas de cadeia. */
  const recAtual=t.id?T.recor?.[t.id]:null;
  const rec=T.recor&&!t.cadeia_id?sel(REC_OPC,recAtual?.recorrencia||t.recorrencia||""):null,recAte=inp("date",recAtual?.recorrencia_ate||t.recorrencia_ate||"");
  const fRecAte=rec?field("tf-rec-ate","Repetir até (opcional)",recAte,"Vazio = repete até alguém cancelar."):null;
  if(rec){const verRec=()=>{fRecAte.hidden=!rec.value};rec.addEventListener("change",verRec);verRec()}
  const maisItens=[rec?field("tf-rec","Repetir",rec,"A próxima tarefa nasce quando esta for concluída."):null,fRecAte,field("tf-nuc","Núcleo",nuc,"Vem do responsável; pode trocar."),t.id?null:field("tf-hr","Horas já gastas",hr,"Cria um apontamento de hoje em seu nome.")].filter(Boolean);
  const mais=window.NPUI?.maisCampos?NPUI.maisCampos("Mais opções",maisItens):el("details",{class:"f full"},el("summary",{},"Mais opções"),el("div",{class:"form"},...maisItens));
  const body=el("div",{class:"form np-tf"},
    el("div",{class:"f full"},campoTipoTarefa(titulo)),
    el("div",{class:"np-tf-l c4"},field("tf-resp","Responsável",resp),field("tf-prazo","Prazo ideal",prazo,"Meta interna. É por ela que a lista ordena."),field("tf-fatal","Prazo fatal (se houver)",fatalEm,fatalOrig?(podeFatalForm?"Data lançada errada? Corrija aqui e diga o motivo.":"Não muda por aqui."):"Data-limite. Deixe vazio se não houver."),field("tf-hora","Horário (opcional)",hora)),
    el("div",{class:"np-tf-l c3"},fCli,field("tf-pri","Prioridade",pri),field("tf-nat","Natureza",nat)),
    t.id?el("div",{class:"np-tf-l c3"},field("tf-status","Status",status)):null,
    linhaVinc,
    field("tf-desc","Descrição (opcional)",desc),
    el("div",{class:"np-tf-pe"},btAnexo,anexoTxt,anexoForm),
    mais);
  desc.rows=2;
  { const lF=body.querySelector("#tf-fatal")?.closest(".np-tf-l");if(lF)lF.after(fMotivoFatal);else body.append(fMotivoFatal);
    if(btCalc){const fF=body.querySelector("#tf-fatal")?.closest(".f");(fF||body).append(btCalc);if(lF)lF.after(calcBox);else body.append(calcBox)} }
  // núcleo acompanha o responsável enquanto a pessoa não mexer nele (só na criação)
  if(!t.id){let nucMexido=false;nuc.addEventListener("change",()=>{nucMexido=true});resp.addEventListener("change",()=>{if(nucMexido)return;const c=T.colab.find(x=>x.id===resp.value);if(c?.nucleo&&[...nuc.options].some(o=>o.value===c.nucleo))nuc.value=c.nucleo})}
  /* reagendar exige justificativa (controladoria): o campo aparece quando o prazo de uma tarefa já salva muda */
  const motivoC=campoMotivo();const motivoWrap=motivoC.wrap;
  if(t.id&&t.prazo){const prazoOrig=t.prazo;const chk=()=>motivoC.mostrar(prazo.value&&prazo.value!==prazoOrig);prazo.addEventListener("input",chk);prazo.addEventListener("change",chk);
    const pos=body.querySelector("#tf-prazo")?.closest(".f");if(pos)(pos.closest(".np-tf-l")||pos).after(motivoWrap);else body.append(motivoWrap)}
  if(t.id){
    const hist=el("div",{},el("div",{class:"note"},"Carregando histórico…"));const com=el("textarea",{rows:2,placeholder:"Comentar (ex.: liguei para o cliente, aguardando documentos)"});
    const btnCom=el("button",{class:"btn sm",onclick:async()=>{if(!com.value.trim())return;try{await comentar(t.id,com.value.trim());com.value="";toast("Comentário registrado");historico(t.id,hist)}catch(e){toast(e.message)}}},"Comentar");
    mencoes(com);
    body.append(el("div",{class:"f full",style:"margin-top:6px"},el("label",{},"Histórico"),el("div",{class:"help"},[t.criado_por_nome?`Aberta por ${t.criado_por_nome} em ${fmtDT(t.created_at)}.`:null,t.concluida_em?`Concluída${t.concluida_por_nome?" por "+t.concluida_por_nome:""} em ${fmtDT(t.concluida_em)}.`:null].filter(Boolean).join(" ")),hist,el("div",{style:"display:flex;gap:8px;align-items:flex-start;margin-top:6px"},com,btnCom)));
    historico(t.id,hist);
  }
  const extra=t.id?el("button",{class:"btn danger",onclick:async()=>{if(!confirmInline(body,"Excluir esta tarefa?"))return;const {error}=await SB.from("tarefas").delete().eq("id",t.id);$("#modalHost").replaceChildren();toast(error?"Não foi possível excluir":"Tarefa excluída")}},"Excluir"):null;
  modal(t.id?"Editar tarefa":"Nova tarefa",body,async()=>{
    if(!titulo.value.trim())throw new Error("Escolha a tarefa na lista");
    /* 09/12 (sócia): o título tem de ser um dos tipos de tarefa cadastrados (Configurações › Tipos de tarefa). Editar uma tarefa antiga sem mexer no título continua valendo. */
    {const tipos=await ttTipos(),nomeT=titulo.value.trim(),daLista=tipos.find(x=>ttNorm(x.nome)===ttNorm(nomeT));
      if(tipos.length&&!daLista&&!(t.id&&nomeT===String(t.titulo||"").trim())){titulo.focus();throw new Error("Escolha uma tarefa da lista. O que for específico vai na Descrição.")}
      if(daLista)titulo.value=daLista.nome}
    if(rec&&rec.value&&!prazo.value)throw new Error("Tarefa que se repete precisa de prazo ideal");
    if(rec&&rec.value&&recAte.value&&recAte.value<prazo.value)throw new Error("A data final da repetição não pode ser antes do prazo");
    if(fatalEm.value&&!prazo.value)prazo.value=fatalEm.value;
    if(fatalEm.value&&prazo.value>fatalEm.value)throw new Error("O prazo ideal não pode ficar depois do prazo fatal");
    const fatalMudou=podeFatalForm&&fatalEm.value!==fatalOrig;
    if(fatalMudou&&!fatalEm.value)throw new Error("O prazo fatal não pode ser apagado por aqui. Informe a data correta.");
    if(fatalMudou&&motivoFatal.value.trim().length<5){fMotivoFatal.hidden=false;motivoFatal.focus();throw new Error("Escreva o motivo da correção do prazo fatal")}
    const row={titulo:titulo.value.trim(),descricao:desc.value.trim()||null,cliente_id:cli.value||null,contrato_id:kon.value||null,processo_id:pro.value||null,responsavel_id:resp.value||null,nucleo:nuc.value||null,prazo:prazo.value||null,hora:prazo.value&&hora.value?hora.value:null,prazo_fatal:!!fatalEm.value,fatal_em:fatalEm.value||null,prioridade:+pri.value,status:status.value,natureza:nat.value||null};
    if(fatalOrig){delete row.prazo_fatal;if(fatalMudou)row.motivo_fatal=motivoFatal.value.trim();else delete row.fatal_em}   // tarefa que já tem fatal: a data só muda com motivo
    if(rec){row.recorrencia=rec.value||null;row.recorrencia_ate=rec.value&&recAte.value?recAte.value:null}
    let id=t.id;
    if(id){const reag=t.prazo&&row.prazo!==t.prazo;if(reag){const mv=motivoC.valor();if(!mv)throw new Error("Escolha o motivo do reagendamento (e descreva, se for “Outro”)");row.motivo_reagendamento=mv}
      if(row.status==="concluida"&&t.status!=="concluida")throw new Error("Para concluir, use o botão “Concluir” e registre o que foi feito");
      const {error}=await SB.from("tarefas").update(row).eq("id",id);if(error)throw new Error(/motivo do reagendamento/.test(error.message)?"Informe o motivo do reagendamento":error.message)
      if(reag&&t.cadeia_id&&t.etapa_codigo==="protocolar")await cascatearCadeia(t,row.prazo,row.motivo_reagendamento)}
    else{const {data,error}=await SB.from("tarefas").insert(row).select("id").single();if(error)throw error;id=data.id;
      if(+hr.value>0){if(!meu)throw new Error("Tarefa salva, mas você não tem registro de colaborador para apontar horas");const {error:e2}=await SB.from("apontamentos_horas").insert({colaborador_id:meu.id,data:hojeISO(),horas:+hr.value,cliente_id:cli.value||null,tarefa_id:id,tipo_atividade:"outro",descricao:titulo.value.trim()});if(e2)throw e2}}
    if(anexoForm&&anexoForm.files.length)await comentar(id,"Arquivo anexado: "+[...anexoForm.files].map(f=>f.name).join(", "),[...anexoForm.files]);
    if(rec&&T.recor){if(rec.value)T.recor[id]={id,recorrencia:rec.value,recorrencia_ate:recAte.value||null};else delete T.recor[id]}
    toast(rec&&rec.value&&!t.id?"Tarefa salva. Ela se repete "+REC_FRASE[rec.value]+".":"Tarefa salva");
  },extra,{confirmar:t.id?"Salvar":"Criar tarefa"});
}

/* ---------- Horas (timesheet) ---------- */
function semanaDe(dStr){const d=parseD(dStr);const dow=(d.getDay()+6)%7;d.setDate(d.getDate()-dow);const ini=iso(d);return {ini,fim:addD(ini,6)}}
async function carregarHoras(){
  const ap=T.ap;if(!T.ok)await carregar();
  if(!ap.colab)ap.colab=meuColab()?.id||null;
  ap.semana=semanaDe(ap.data);
  if(!ap.periodoIni){const h=hojeISO();ap.periodoIni=h.slice(0,8)+"01";ap.periodoFim=h}
  const [l,r,p,rg,ts]=await Promise.all([
    ap.colab?SB.from("v_apontamentos").select("*").eq("colaborador_id",ap.colab).gte("data",ap.semana.ini).lte("data",ap.semana.fim).order("data").order("created_at"):{data:[]},
    SB.from("v_apontamentos").select("colaborador_id,colaborador_nome,nucleo,cliente_id,cliente_nome,numero_cnj,tipo_atividade,horas,data").gte("data",ap.periodoIni).lte("data",ap.periodoFim),
    SB.from("v_tarefas_pontualidade").select("*"),
    SB.from("v_reagendamentos_mes").select("*").eq("mes",hojeISO().slice(0,8)+"01"),
    PP.perfil?.papel==="admin"||PP.temAcesso?.("equipe")?SB.rpc("ts_dias_sem_lancamento",{p_ini:semanaDe(hojeISO()).ini,p_fim:semanaDe(hojeISO()).fim}):{data:[]}]);
  ap.lista=l.data||[];ap.rel=r.data||[];ap.pont=p.data||[];ap.reag=rg?.data||[];ap.semanaPend=(ts?.data||[]).filter(x=>(x.dias_faltando||[]).length);
  if(S.tab==="horas")render();
}
function renderHoras(){
  const v=$("#view-horas");v.replaceChildren();const ap=T.ap;
  v.append(el("div",{class:"head"},el("div",{},el("div",{class:"eyebrow"},"Timesheet"),el("h1",{},"Horas"),el("div",{class:"sub"},"Horas lançadas na timeline entram aqui automaticamente. Aqui você lança o restante e acompanha a produtividade.")),
    el("div",{class:"actions"},el("button",{class:"btn primary",onclick:()=>openHorasForm({})},"+ Lançar horas"))));
  if(!ap.rel){v.append(el("div",{class:"note"},"Carregando…"));carregarHoras();return}
  /* Semana */
  const admin=PP.perfil?.papel==="admin";
  const nav=el("div",{class:"actions",style:"justify-content:flex-start;align-items:center"},
    el("button",{class:"btn sm",onclick:()=>{ap.data=addD(ap.data,-7);carregarHoras()}},"‹"),el("b",{},`${fmtD(parseD(ap.semana.ini))} – ${fmtD(parseD(ap.semana.fim))}`),el("button",{class:"btn sm",onclick:()=>{ap.data=addD(ap.data,7);carregarHoras()}},"›"),
    el("button",{class:"btn sm",onclick:()=>{ap.data=hojeISO();carregarHoras()}},"Hoje"),
    admin?Object.assign(selColab(ap.colab,"— colaborador —"),{onchange:e=>{ap.colab=e.target.value||null;carregarHoras()}}):el("span",{class:"note"},nomeColab(ap.colab)));
  const total=ap.lista.reduce((s,a)=>s+(+a.horas),0);
  const sem=el("section",{class:"card section"},el("div",{class:"section-h"},el("h2",{},"Semana"),el("span",{class:"note"},`${horasFmt(total)} na semana`)),nav);
  if(!ap.colab)sem.append(el("div",{class:"empty"},"Seu usuário ainda não está vinculado a um colaborador. Peça ao administrador para salvar seu perfil na aba Usuários."));
  else{
    const dias=[0,1,2,3,4,5,6].map(i=>addD(ap.semana.ini,i));
    const tb=el("table",{},el("thead",{},el("tr",{},el("th",{},"Dia"),el("th",{},"Cliente"),el("th",{},"Atividade"),el("th",{},"Descrição"),el("th",{class:"r"},"Horas"),el("th",{},""))),
      el("tbody",{},dias.flatMap(d=>{const ls=ap.lista.filter(a=>a.data===d);const tot=ls.reduce((s,a)=>s+(+a.horas),0);
        return [el("tr",{style:"background:var(--surface-2)"},el("td",{colspan:4},el("b",{},parseD(d).toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"})),d===hojeISO()?el("span",{class:"pill g",style:"margin-left:8px"},"hoje"):null),el("td",{class:"r num"},tot?horasFmt(tot):""),el("td",{},el("button",{class:"btn sm",onclick:()=>openHorasForm({data:d})},"+"))),
          ...ls.map(a=>el("tr",{},el("td",{}),el("td",{},a.cliente_nome||"—"),el("td",{},TIPOS_ATIV[a.tipo_atividade]||a.tipo_atividade||"—",a.tarefa_titulo?el("div",{class:"note"},"Tarefa: "+a.tarefa_titulo):null),el("td",{},a.descricao||"",a.entrada_id?el("span",{class:"pill c",style:"margin-left:6px"},"timeline"):null),el("td",{class:"r num"},horasFmt(a.horas)),el("td",{},a.entrada_id?el("span",{class:"note",title:"Edite pela entrada da timeline"},"—"):el("button",{class:"btn sm",onclick:()=>openHorasForm({ap:a})},"Editar"))))]})));
    sem.append(el("div",{class:"tbl"},tb));
  }
  v.append(sem);
  /* Relatório do período */
  const ini=inp("date",ap.periodoIni),fim=inp("date",ap.periodoFim);
  const aplicar=()=>{ap.periodoIni=ini.value;ap.periodoFim=fim.value;carregarHoras()};
  const mes=(n)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+n);const i=iso(d);d.setMonth(d.getMonth()+1);d.setDate(0);ap.periodoIni=i;ap.periodoFim=iso(d);carregarHoras()};
  const rel=el("section",{class:"card section"},el("div",{class:"section-h"},el("h2",{},"Relatório de horas"),el("div",{class:"actions"},el("button",{class:"btn sm",onclick:()=>mes(0)},"Mês atual"),el("button",{class:"btn sm",onclick:()=>mes(-1)},"Mês anterior"),ini,fim,el("button",{class:"btn sm",onclick:aplicar},"Aplicar"),el("button",{class:"btn sm",onclick:()=>csv("horas",ap.rel.map(a=>({...a,processo:a.numero_cnj||""})),["data","colaborador_nome","nucleo","cliente_nome","processo","tipo_atividade","horas"])},"CSV"))));
  const agrupar=(chave,rotulo)=>{const m=new Map();for(const a of ap.rel){const k=a[chave]||"—";m.set(k,(m.get(k)||0)+(+a.horas))}const tot=[...m.values()].reduce((s,x)=>s+x,0);
    const rows=[...m.entries()].sort((a,b)=>b[1]-a[1]);
    return el("div",{class:"tbl",style:"flex:1;min-width:240px"},el("table",{},el("thead",{},el("tr",{},el("th",{},rotulo),el("th",{class:"r"},"Horas"),el("th",{class:"r"},"%"))),el("tbody",{},rows.length?rows.map(([k,h])=>el("tr",{},el("td",{},chave==="tipo_atividade"?(TIPOS_ATIV[k]||k):k),el("td",{class:"r num"},horasFmt(h)),el("td",{class:"r num"},tot?Math.round(h/tot*100)+"%":"—"))):el("tr",{},el("td",{colspan:3,class:"note"},"Sem lançamentos no período")))))};
  const totP=ap.rel.reduce((s,a)=>s+(+a.horas),0);
  rel.append(el("div",{class:"note"},`${fmtD(parseD(ap.periodoIni))} – ${fmtD(parseD(ap.periodoFim))} · ${horasFmt(totP)} · ${ap.rel.length} lançamento${ap.rel.length===1?"":"s"}`),
    el("div",{style:"display:flex;gap:16px;flex-wrap:wrap"},agrupar("colaborador_nome","Por colaborador"),agrupar("cliente_nome","Por cliente"),agrupar("tipo_atividade","Por tipo de atividade")));
  v.append(rel);
  /* Timesheet da semana: quem ainda não lançou (regra: semana fechada até sexta; segunda a controladoria confere) */
  if(ap.semanaPend?.length){const fmtDia=d=>d.slice(8,10)+"/"+d.slice(5,7);
    v.append(el("section",{class:"card section",style:"border-color:var(--warn)"},el("div",{class:"section-h"},el("h2",{},"Timesheet da semana em aberto"),el("span",{class:"note"},`${ap.semanaPend.length} colaborador(es) · semana de ${fmtDia(semanaDe(hojeISO()).ini)}`)),
      el("div",{class:"tbl"},el("table",{},el("thead",{},el("tr",{},el("th",{},"Colaborador"),el("th",{class:"r"},"Dias úteis"),el("th",{class:"r"},"Lançados"),el("th",{},"Faltando"),el("th",{class:"r"},"Horas"))),
        el("tbody",{},ap.semanaPend.map(x=>el("tr",{},el("td",{},x.colaborador_nome),el("td",{class:"r num"},String(x.dias_uteis)),el("td",{class:"r num"},String(x.dias_lancados)),el("td",{style:"color:var(--warn)"},(x.dias_faltando||[]).map(fmtDia).join(", ")),el("td",{class:"r num"},horasFmt(+x.horas||0)||"0h")))))),
      el("div",{class:"note",style:"margin-top:8px"},"Aviso automático no sino toda sexta às 16h para quem estiver com dias em aberto.")));}
  /* Pontualidade */
  const pont=el("section",{class:"card section"},el("div",{class:"section-h"},el("h2",{},"Tarefas: no prazo × atrasadas"),el("span",{class:"note"},"por responsável e núcleo, acumulado")));
  const agg=new Map();for(const r of ap.pont){const k=r.responsavel_nome||"Sem responsável";const a=agg.get(k)||{abertas:0,atrasadas:0,fatais_7d:0,concluidas:0,concluidas_no_prazo:0,concluidas_com_atraso:0,reag:0,reag_sem:0};for(const f of ["abertas","atrasadas","fatais_7d","concluidas","concluidas_no_prazo","concluidas_com_atraso"])a[f]+=+r[f]||0;agg.set(k,a)}
  for(const r of (ap.reag||[])){const k=r.colaborador_nome||"Sistema";const a=agg.get(k)||{abertas:0,atrasadas:0,fatais_7d:0,concluidas:0,concluidas_no_prazo:0,concluidas_com_atraso:0,reag:0,reag_sem:0};a.reag+=+r.reagendamentos||0;a.reag_sem+=+r.sem_motivo||0;agg.set(k,a)}
  pont.append(el("div",{class:"tbl"},el("table",{},el("thead",{},el("tr",{},el("th",{},"Responsável"),el("th",{class:"r"},"Abertas"),el("th",{class:"r"},"Atrasadas"),el("th",{class:"r"},"Fatais 7d"),el("th",{class:"r"},"Concluídas"),el("th",{class:"r"},"No prazo"),el("th",{class:"r"},"Com atraso"),el("th",{class:"r",title:"Reagendamentos feitos por esta pessoa no mês (prazo alterado em tarefas já com prazo)"},"Reagendou (mês)"))),
    el("tbody",{},agg.size?[...agg.entries()].map(([k,a])=>el("tr",{},el("td",{},k),el("td",{class:"r num"},String(a.abertas)),el("td",{class:"r num",style:a.atrasadas?"color:var(--crit);font-weight:600":""},String(a.atrasadas)),el("td",{class:"r num"},String(a.fatais_7d)),el("td",{class:"r num"},String(a.concluidas)),el("td",{class:"r num"},String(a.concluidas_no_prazo)),el("td",{class:"r num"},String(a.concluidas_com_atraso)),el("td",{class:"r num",style:a.reag>=3?"color:var(--warn);font-weight:600":""},String(a.reag)+(a.reag_sem?` (${a.reag_sem} sem motivo)`:"")))):el("tr",{},el("td",{colspan:8,class:"note"},"Nenhuma tarefa ainda"))))));
  v.append(pont);
}
function openHorasForm({ap,tarefa,data}={}){
  const a=ap||{};const admin=PP.perfil?.papel==="admin";const meu=meuColab();
  const colab=admin?selColab(a.colaborador_id||T.ap.colab||meu?.id,"— colaborador —"):null;
  const dt=inp("date",a.data||data||hojeISO()),hr=inp("number",a.horas||"",{step:"0.25",min:"0.25",max:24}),cli=selCliente(a.cliente_id||tarefa?.cliente_id),tar=sel({"":"— sem tarefa —"},""),
        tipo=sel(TIPOS_ATIV,a.tipo_atividade||"outro"),desc=inp("text",a.descricao||tarefa?.titulo||"",{placeholder:"Opcional"});
  const vincular=()=>{const cid=cli.value;const sel_=a.tarefa_id||tarefa?.id;tar.replaceChildren(el("option",{value:""},"— sem tarefa —"),...T.tarefas.filter(t=>(!cid||t.cliente_id===cid)&&(t.status==="aberta"||t.status==="em_andamento"||t.id===sel_)).map(t=>el("option",{value:t.id,selected:t.id===sel_?"":null},t.titulo)))};
  cli.onchange=vincular;vincular();
  const body=el("div",{class:"form"},colab?field("h-colab","Colaborador",colab):null,field("h-data","Data",dt),field("h-hr","Horas",hr,"Use frações: 0,5 = 30 min; 1,25 = 1h15."),field("h-cli","Cliente",cli),field("h-tar","Tarefa",tar),field("h-tipo","Tipo de atividade",tipo),field("h-desc","Descrição",desc));
  const extra=a.id?el("button",{class:"btn danger",onclick:async()=>{if(!confirmInline(body,"Excluir este lançamento?"))return;const {error}=await SB.from("apontamentos_horas").delete().eq("id",a.id);$("#modalHost").replaceChildren();toast(error?"Não foi possível excluir":"Lançamento excluído");carregarHoras()}},"Excluir"):null;
  modal(a.id?"Editar lançamento":"Lançar horas",body,async()=>{
    const cid=colab?colab.value:(a.colaborador_id||meu?.id);
    if(!cid)throw new Error("Seu usuário não está vinculado a um colaborador. Peça ao administrador para salvar seu perfil na aba Usuários.");
    if(!(+hr.value>0))throw new Error("Informe as horas");
    const row={colaborador_id:cid,data:dt.value,horas:+hr.value,cliente_id:cli.value||null,tarefa_id:tar.value||null,tipo_atividade:tipo.value,descricao:desc.value.trim()||null};
    const {error}=a.id?await SB.from("apontamentos_horas").update(row).eq("id",a.id):await SB.from("apontamentos_horas").insert(row);
    if(error)throw new Error(error.code==="42501"?"Você só pode lançar horas em seu próprio nome":"Não foi possível salvar");
    toast("Horas lançadas");carregarHoras();
  },extra);
}

/* ---------- Integração ---------- */
window.PP_MOD=window.PP_MOD||{};
window.PP_MOD.tarefas=renderTarefasCliente;
{const _c=window.PP_MOD.contagens;window.PP_MOD.contagens=c=>{const r=_c?_c(c):{};if(!readOnly()&&garantir())r.tarefas=T.tarefas.filter(t=>t.cliente_id===c.id&&(t.status==="aberta"||t.status==="em_andamento")).length;return r}}
/* ====================================================================================================================
   V3.1 (Design System, Fase 2) — mesma lógica, outra apresentação. Ativa quando a casca V3.1 está ligada (html.np-casca-v3)
   e o np-ui.js carregou; fora disso, o render acima continua intacto. Nenhuma função acima é alterada: as ações do painel
   chamam as mesmas funções (mudarStatus, comentar, historico, passarPara, encaminharArea, responderTicket, decidirCadeia,
   openTarefaForm, openHorasForm, cascatearCadeia, PP_TS, PP_CARTEIRA). Regras de arrastar do quadro reproduzidas 1:1 em moverV3().
   ==================================================================================================================== */
const tarefasV3=()=>document.documentElement.classList.contains("np-casca-v3")&&!!window.NPUI;
const V3={painel:null,obra:null,aberta:null,grupos:null,vista:null,tick:null,recem:new Map()};
const FAIXA_TOM={atrasada:"late",hoje:""};
const ETAPA_N3={analise_ato:"Analisar cabimento",revisar:"Revisar a peça",ajustar:"Ajustar e reenviar",confirmar:"Confirmar ajustes",preparo_informar:"Preparo: informar o cliente",preparo_acompanhar:"Preparo: acompanhar",preparo_recolher:"Preparo: recolher",aguardar_ed:"Aguardar embargos",revisar_nao_recorrer:"Revisar",analisar:"Analisar cabimento",confeccionar:"Confeccionar",custas:"Recolher custas",protocolar:"Protocolar",conferir:"Conferir protocolo"};
const gruposV3=()=>{if(!V3.grupos){try{V3.grupos=JSON.parse(NPUI.pref.get("np-tarefas-grupos","{}"))||{}}catch(_){V3.grupos={}}}return V3.grupos};
const vistaV3=()=>{if(!V3.vista)V3.vista=NPUI.pref.get("np-tarefas-vista",null)||(()=>{try{return localStorage.getItem("pp-tarefas-vista")||"lista"}catch(_){return "lista"}})();return V3.vista};
/* régua e tom do prazo: fatal (vermelho cheio) > atrasada (vermelho 2 px) > vence hoje (âmbar); tarefas fechadas não têm régua */
/* 04/12: a tarefa tem prazo ideal (prazo) e, quando há, prazo fatal (fatal_em). O vermelho vale pela data FATAL (vencida ou em até 7 dias); o atraso, pelo ideal. */
const fatalDe=t=>t.fatal_em||(t.prazo_fatal?t.prazo:null);
const diasAte=iso=>iso?Math.round((parseD(String(iso).slice(0,10))-parseD(hojeISO()))/864e5):null;
const fatalTxt=t=>{const f=fatalDe(t);if(!f)return null;const d=diasAte(f),ab=t.status==="aberta"||t.status==="em_andamento";const [y,m,dd]=String(f).slice(0,10).split("-");
  return {curta:dd+"/"+m,tom:ab&&d<=7?"crit":"",exata:"Prazo fatal: "+dd+"/"+m+"/"+y+(ab?(d<0?" · venceu há "+(-d)+(d===-1?" dia":" dias"):d===0?" · vence hoje":d===1?" · vence amanhã":" · em "+d+" dias"):"")}};
const reguaDe=t=>{const ab=t.status==="aberta"||t.status==="em_andamento";if(!ab)return null;const f=fatalDe(t);if(f&&diasAte(f)<=7)return "fatal";if(t.faixa==="atrasada")return "late";if(t.faixa==="hoje")return "hoje";return null};
const tomPrazo=t=>{const r=reguaDe(t);return r==="fatal"?"crit":r==="late"?"late":r==="hoje"?"hoje":""};
/* contexto da linha: cliente em peso 500 · núcleo · processo · relativo do prazo (a data exata fica na coluna de prazo) */
function contextoV3(t,{mostrarCliente=true}={}){
  const p=NPUI.prazoTxt(t.prazo,t.hora);const partes=[];
  if(t.numero!=null)partes.push(el("span",{class:"np-tnum",title:"Número da tarefa"+(advboxN(t)?" · no ADVBox: #"+advboxN(t):"")},numT(t)));
  if(mostrarCliente&&t.cliente_nome)partes.push(el("b",{},t.cliente_nome));
  if(NUCLEOS[t.nucleo])partes.push(NUCLEOS[t.nucleo]);
  if(t.numero_cnj)partes.push("Proc. "+t.numero_cnj);
  if(t.etapa_codigo)partes.push(ETAPA_N3[t.etapa_codigo]?"cadeia · "+ETAPA_N3[t.etapa_codigo].toLowerCase():"cadeia");
  if(t.horas_apontadas>0)partes.push(horasFmt(t.horas_apontadas)+" apontadas");
  const out=[];partes.forEach((x,i)=>{if(i)out.push(" · ");out.push(x)});
  if(p.rel&&(t.status==="aberta"||t.status==="em_andamento")){if(out.length)out.push(el("span",{class:"sep"}," · "));out.push(el("span",{class:"rel "+tomPrazo(t)},p.rel))}
  return out;
}
function marcasV3(t){
  const m=[];
  if(t.prioridade===1&&(t.status==="aberta"||t.status==="em_andamento"))m.push(NPUI.marca("alta","crit"));
  /* 04/12: a tarja "fatal" à direita saiu — a data fatal aparece ao lado do prazo ideal */
  if(t.status==="em_andamento")m.push(NPUI.marca("fazendo","info"));
  if(t.status==="concluida")m.push(NPUI.marca("feita","ok"));if(t.status==="cancelada")m.push(NPUI.marca("cancelada"));
  if(t.nucleo==="acompanhamento_pj"&&t.cliente_id&&window.PP_ACOMP?.podeVer?.()===true){const mk=NPUI.marca("acomp");mk.title="Tarefa do núcleo Acompanhamento PJ";m.push(mk)} // Fase 4B · B3
  return m;
}
/* concluir pela lista: mesmo fluxo da V2 (marcar abre a tarefa com foco no andamento; desmarcar reabre) */
function linhaV3(t,{mostrarCliente=true}={}){
  const aberta=t.status==="aberta"||t.status==="em_andamento";const p=NPUI.prazoTxt(t.prazo,t.hora);
  return NPUI.linha({id:t.id,regua:reguaDe(t),riscado:t.status==="concluida"||t.status==="cancelada",atual:V3.aberta===t.id,
    check:readOnly()?null:{checked:t.status==="concluida",title:t.status==="concluida"?"Reabrir":"Concluir",onChange:async(c)=>{
      if(c.checked){c.checked=false;abrirPainelV3(t,{focoAndamento:true});return}
      try{await mudarStatus(t,"aberta");toast("Tarefa reaberta")}catch(e){toast(e.message);c.checked=true}}},
    prazo:t.prazo?{curta:p.curta,hora:p.hora,rel:aberta?p.rel:"",exata:(fatalDe(t)?"Prazo ideal: ":"")+p.exata+(p.rel?" · "+p.rel:""),tom:tomPrazo(t)==="crit"?(t.faixa==="atrasada"?"late":t.faixa==="hoje"?"hoje":""):tomPrazo(t),fatal:fatalTxt(t)}:{curta:"",exata:"sem prazo",fatal:fatalTxt(t)},
    titulo:t.titulo,tarja:NPUI.natureza(t.natureza),contexto:contextoV3(t,{mostrarCliente}),direita:[...marcasV3(t),NPUI.quem(t.responsavel_nome)],titleAbrir:"Abrir a tarefa",
    onOpen:(li)=>abrirPainelV3(t,{origem:li.querySelector(".np-it-abrir")}),
    onTecla:(e,li)=>{if(e.key.toLowerCase()==="c"&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&aberta&&!readOnly()){e.preventDefault();abrirPainelV3(t,{focoAndamento:true})}}});
}
function listaV3(lista,opts){
  const host=el("div",{class:"np-corpo"});const grupos=FAIXAS.filter(([k])=>lista.some(t=>t.faixa===k));
  /* feitas há pouco (nesta sessão) continuam visíveis como faixa "feita · Reabrir" mesmo quando o filtro é "abertas" — inclusive quando era a última da lista */
  const agora=Date.now();let recentes=0;for(const [id,r] of V3.recem){if(agora-r.quando>10*60000){V3.recem.delete(id);continue}const t=T.tarefas.find(x=>x.id===id);if(!t||t.status!=="concluida"){V3.recem.delete(id);continue}
    if(!lista.some(x=>x.id===id)){recentes++;const li=el("li",{class:"np-it np-it-feita","data-id":id,role:"status"});NPUI.feito(li,{texto:"feita · "+t.titulo,acao:"Reabrir",onAcao:async()=>{try{await mudarStatus(t,"aberta");V3.recem.delete(id);toast("Tarefa reaberta");T.ok=false;carregar()}catch(e){toast(e.message)}}});host.append(el("ul",{class:"np-lst",role:"list",style:"border-top:0"},li))}}
  if(!grupos.length){host.append(NPUI.vazio(opts?.busca?{titulo:"Nada encontrado",texto:"Nenhuma tarefa com “"+String(opts.busca).trim()+"” nos filtros em uso. Para achar pelo número, digite só o número.",acao:"Limpar a busca",onAcao:()=>{T.f.q="";render()}}:(!recentes&&filtroNoPadrao())?{titulo:"Nenhuma tarefa aberta para você",texto:"Aqui ficam as suas tarefas e prazos, do mais urgente para o que ainda tem tempo. Quando alguém abrir uma tarefa para você, ela aparece nesta lista.",acao:readOnly()?null:"Nova tarefa",onAcao:()=>openTarefaForm({})}
    :{titulo:recentes?"Tudo feito por aqui":"Nada com esses filtros",texto:recentes?"Não sobrou nada aberto com esses filtros.":"Tire um filtro ou crie uma tarefa nova.",acao:"Limpar filtros",onAcao:()=>{T.f=filtroPadrao();render()}}));return host}
  const ab=gruposV3();
  for(const [k,l] of grupos){const ts=lista.filter(t=>t.faixa===k).sort((a,b)=>(a.prazo||"9999").localeCompare(b.prazo||"9999")||(fatalDe(a)||"9999").localeCompare(fatalDe(b)||"9999")||a.prioridade-b.prioridade);
    host.append(NPUI.grupo({id:k,titulo:l,n:ts.length,tom:FAIXA_TOM[k]||"",aberto:ab[k]!==false,onToggle:v=>{ab[k]=v;NPUI.pref.set("np-tarefas-grupos",JSON.stringify(ab))},itens:ts.map(t=>linhaV3(t,opts))}))}
  return host;
}
/* quadro V3.1: 3 colunas (A fazer · Fazendo · Feitas 7 dias); arrastar + alternativa por teclado ("Mover para…") */
const COLS_V3=[["aberta","A fazer",t=>t.status==="aberta"],["em_andamento","Fazendo",t=>t.status==="em_andamento"],["concluida","Feitas (7 dias)",t=>t.status==="concluida"&&(t.concluida_em||"").slice(0,10)>=addD(hojeISO(),-7)]];
async function moverV3(t,k){
  if(k==="concluida"){if(t.status!=="concluida")abrirPainelV3(t,{focoAndamento:true});return}
  if(t.status===k)return;const {error}=await SB.from("tarefas").update({status:k}).eq("id",t.id);if(error){toast(error.message);return}T.ok=false;carregar();
}
function quadroV3(lista){
  const host=el("div",{class:"np-quadro",role:"group","aria-label":"Quadro de tarefas"});
  const porResp=ts=>{const m={};ts.forEach(t=>{const n=NPUI.iniciais(t.responsavel_nome||"").toUpperCase()||"—";m[n]=(m[n]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([n,c])=>`${n} ${c}`).join(" · ")};
  for(const [k,l,fn] of COLS_V3){const ts=lista.filter(fn).sort((a,b)=>(a.prazo||"9999").localeCompare(b.prazo||"9999")||a.prioridade-b.prioridade);
    const col=el("div",{class:"np-colq","data-st":k},el("h3",{},el("span",{},l),el("span",{class:"n"},String(ts.length)),ts.length?el("span",{class:"por",title:"Por responsável"},porResp(ts)):null),
      el("div",{class:"np-colq-b"},ts.length?ts.map(t=>cardV3(t)):el("div",{class:"np-rodape",style:"justify-content:center"},"—")));
    col.addEventListener("dragover",e=>{e.preventDefault();col.classList.add("sobre")});col.addEventListener("dragleave",()=>col.classList.remove("sobre"));
    col.addEventListener("drop",e=>{e.preventDefault();col.classList.remove("sobre");const t=T.tarefas.find(x=>x.id===e.dataTransfer.getData("text/plain"));if(t)moverV3(t,k)});
    host.append(col)}
  return host;
}
function cardV3(t){
  const p=NPUI.prazoTxt(t.prazo,t.hora);const r=reguaDe(t);
  const mover=NPUI.ib("pontos","Mover "+t.titulo,(e)=>{e.stopPropagation();NPUI.pop(e.currentTarget,COLS_V3.map(([k,l])=>({label:l,atual:t.status===k,disabled:readOnly(),onclick:()=>moverV3(t,k)})),{label:"Mover para"})});
  const c=el("div",{class:"np-cardq"+(r?" r-"+r:""),draggable:readOnly()?"false":"true",tabindex:"0",role:"button","aria-label":t.titulo,onclick:()=>abrirPainelV3(t,{origem:c}),onkeydown:e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();abrirPainelV3(t,{origem:c})}}},
    el("div",{class:"tx"},t.titulo),el("div",{class:"ctx"},[t.cliente_nome,t.responsavel_nome?NPUI.curto(t.responsavel_nome):null].filter(Boolean).join(" · ")),
    el("div",{class:"pe"},el("span",{class:"pz "+tomPrazo(t),title:t.prazo?p.exata+" · "+p.rel:"sem prazo"},t.prazo?p.curta+(p.hora?" "+p.hora:""):"sem prazo",fatalDe(t)?[" ",(()=>{const f=fatalTxt(t),m=NPUI.marca("Fatal "+f.curta,f.tom);m.title=f.exata;return m})()]:null),el("span",{style:"display:flex;gap:4px;align-items:center"},...marcasV3(t),mover)));
  c.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",t.id);c.classList.add("arrastando")});c.addEventListener("dragend",()=>c.classList.remove("arrastando"));
  return c;
}
/* ---------- filtros: chips são atalhos para o MESMO estado T.f da V2; "Mais filtros" traz os seletores completos ---------- */
function filtrosV3(){
  const f=T.f;const meu=meuColab();const escT=PP.escopoTarefas?.()||{tudo:true};const podeResp=escT.tudo||escT.nucleos;
  const chips=[];const C=(o)=>{const c=NPUI.chip(o);chips.push(c);return c};
  const esc=(k,l)=>C({label:l,on:f.status===k,grupo:"status",onclick:()=>{f.status=k;render()}});
  const abertasEsc=T.tarefas.filter(t=>escopoOk(t)&&(t.status==="aberta"||t.status==="em_andamento"));
  const abertas=abertasEsc.filter(t=>quemOk(t,f));
  const nFat=abertas.filter(t=>t.prazo_fatal).length,nCad=abertas.filter(t=>t.cadeia_id).length;
  esc("abertas","Abertas");esc("concluida","Feitas");esc("todas","Todas");
  chips.push(NPUI.sepv());
  C({label:"Fatais",n:nFat,on:!!f.fatais,grupo:"attr",onclick:()=>{f.fatais=!f.fatais;render()}}).classList.add("crit");
  const nAtr=abertas.filter(t=>t.faixa==="atrasada").length;
  C({label:"Atrasadas",n:nAtr,on:!!f.atrasadas,grupo:"attr",title:"Só as que já passaram do prazo",onclick:()=>{f.atrasadas=!f.atrasadas;render()}});
  C({label:"Cadeias",n:nCad,on:!!f.cadeias,grupo:"attr",title:"Só etapas de cadeia de prazo",onclick:()=>{f.cadeias=!f.cadeias;render()}});
  /* 14/12: o que eu abri para outra pessoa (aparece só quando existe alguma aberta) */
  const nPed=abertasEsc.filter(pedida).length;
  if(meu&&(nPed||f.pedidas)){const cp=C({label:"Abri para outros",n:nPed,on:!!f.pedidas,grupo:"attr",title:"Tarefas que você abriu para outra pessoa. Você acompanha por aqui; elas não entram na sua lista e quem conclui é o responsável.",onclick:()=>{f.pedidas=!f.pedidas;render()}});cp.setAttribute("data-np-pedidas","1")}
  const nucs=Object.keys(NUCLEOS).filter(k=>abertas.some(t=>t.nucleo===k)||f.nucleo===k);
  if(nucs.length){chips.push(NPUI.sepv());for(const k of nucs.slice(0,3))C({label:NUCLEOS[k],on:f.nucleo===k,grupo:"nucleo",onclick:()=>{f.nucleo=f.nucleo===k?"":k;render()}})}
  /* "Mais filtros": seletores completos (status, responsável, núcleo, cliente) */
  const extras=[f.cliente,f.natureza,f.nucleo&&!nucs.slice(0,3).includes(f.nucleo),["aberta","em_andamento","cancelada"].includes(f.status)].filter(Boolean).length;
  const mais=NPUI.chip({label:"Mais filtros",n:extras?`(${extras})`:null,on:extras>0,title:"Status detalhado, natureza, núcleo, cliente",onclick:(e)=>NPUI.pop(e.currentTarget,()=>{
    const fStatus=sel({abertas:"A fazer e fazendo",aberta:"Só a fazer",em_andamento:"Só fazendo",concluida:"Feitas",cancelada:"Canceladas",todas:"Todas"},f.status),fNuc=sel({"":"Todos os núcleos",...NUCLEOS},f.nucleo),fCli=selCliente(f.cliente,"Todos os clientes"),fNat=sel({...NPUI.natureza.opcoes("Todas as naturezas"),sem:"Sem natureza"},f.natureza||"");
    fStatus.onchange=()=>{f.status=fStatus.value;render()};fNuc.onchange=()=>{f.nucleo=fNuc.value;render()};fCli.onchange=()=>{f.cliente=fCli.value;render()};fNat.onchange=()=>{f.natureza=fNat.value;render()};
    const L=(l,c)=>el("div",{},el("label",{},l),c);
    return [el("div",{class:"np-pop-form"},L("Status",fStatus),L("Núcleo",fNuc),L("Cliente",fCli),L("Natureza",fNat),
      el("div",{style:"display:flex;justify-content:space-between;gap:8px"},NPUI.btn("Limpar",{variante:"ghost",onclick:()=>{T.f=filtroPadrao();NPUI.fecharPop();render()}}),NPUI.btn("Fechar",{onclick:()=>NPUI.fecharPop()})))]},{role:"dialog",label:"Mais filtros",alinhar:"dir",refoco:()=>$('#view-tarefas .np-chipf[aria-haspopup="dialog"]')})});
  mais.setAttribute("aria-haspopup","dialog");mais.setAttribute("aria-expanded","false");mais.querySelector(".n")?.setAttribute("aria-label",extras+" filtros extras ativos");
  const fixos=[mais];
  /* "Ver tarefas de": a tela abre nas tarefas de quem está logado; quem tem permissão escolhe outra pessoa (uma por vez).
     A visão de toda a equipe fica em Gestão → Visão geral. "" (todos) só aparece quando outro lugar do sistema pediu um filtro assim. */
  if(podeResp&&meu){
    const nDe=id=>abertasEsc.filter(t=>respOk(t,id)).length,nSem=nDe(SEM_RESP);
    const ops={[meu.id]:`Minhas tarefas (${nDe(meu.id)})`};
    if(nSem||f.resp===SEM_RESP)ops[SEM_RESP]=`Sem responsável (${nSem})`;
    for(const c of T.colab)if(c.id!==meu.id&&(c.ativo!==false||c.id===f.resp||nDe(c.id)))ops[c.id]=`${c.nome} (${nDe(c.id)})`;
    if(!f.resp)ops[""]="Toda a equipe (filtro aplicado)";
    const sv=sel(ops,f.resp||"");sv.setAttribute("aria-label","Ver tarefas de");sv.setAttribute("data-np-ver-de","1");sv.title="Ver tarefas de";sv.style.maxWidth="230px";
    sv.onchange=()=>{f.resp=sv.value;f.pedidas=false;render()};
    fixos.unshift(el("label",{class:"np-rodape",style:"display:inline-flex;align-items:center;gap:6px;padding:0 2px"},el("span",{},"Ver tarefas de"),sv));
  }
  if(!escT.tudo&&!escT.nucleos)fixos.push(el("span",{class:"np-rodape",style:"padding:0 6px",title:"Escopo definido pela gestão"},"Só as suas"));
  return {chips,fixos};
}
function filtrarV3(lista,f){return filtrar(lista,f).filter(t=>!f.cadeias||!!t.cadeia_id)}
/* ---------- render ---------- */
function renderTarefasV3(){
  const v=$("#view-tarefas");v.replaceChildren();v.classList.add("np-v3");V3.obra=null;V3.painel=null;clearInterval(V3.tick);
  /* abertura pedida por id (deep link / PP_TAREFAS.abrir): vira a tarefa aberta e é montada UMA vez no fim, junto com a reabertura silenciosa — evita a corrida entre o painel anterior (view transition) e o novo (Fase 4B) */
  if(T.abrir&&T.ok){const id=T.abrir;const t=T.tarefas.find(x=>x.id===id);T.abrir=null;if(t)V3.aberta=t.id;else SB.from("v_tarefas").select("*").eq("id",id).maybeSingle().then(({data})=>{if(data){juntar([data]);V3.aberta=id;render()}else toast("Tarefa não encontrada")})}
  if(!garantir()&&!T.jaCarregou){v.append(NPUI.toolbar({resumo:NPUI.resumo([{n:"…",label:"carregando"}])}),NPUI.carregando(7));return} /* 10/12 (fluidez): ao recarregar (depois de gravar, ou quando outra pessoa mexe numa tarefa) a lista anterior fica na tela até a nova chegar; antes a tela voltava ao esqueleto */
  const f=T.f;if(f.cadeias==null)f.cadeias=false;
  const abertas=T.tarefas.filter(t=>escopoOk(t)&&quemOk(t,f)&&(t.status==="aberta"||t.status==="em_andamento"));
  const n=k=>abertas.filter(t=>t.faixa===k).length;const fat=abertas.filter(t=>t.prazo_fatal&&["atrasada","hoje","d7"].includes(t.faixa)).length;
  // ordem do Figma (18/11): primeiro o que já passou, depois o fatal de hoje, o dia e a semana
  const fatHoje=abertas.filter(t=>t.prazo_fatal&&fatalDe(t)===hojeISO()).length; // 04/12: pela data fatal, não mais pelo prazo ideal
  const resumo=NPUI.resumo([{n:n("atrasada"),label:n("atrasada")===1?"atrasada":"atrasadas",tom:n("atrasada")?"late":"zero"},{n:fatHoje,label:fatHoje===1?"fatal hoje":"fatais hoje",tom:fatHoje?"crit":"zero"},{n:n("hoje"),label:"para hoje",tom:n("hoje")?"":"zero"},{n:n("d7"),label:"em até 7 dias",tom:n("d7")?"":"zero"},{n:abertas.length,label:abertas.length===1?"aberta":"abertas"}],{quadros:true});
  const vista=vistaV3();
  const seg=NPUI.seg([["lista","Lista"],["quadro","Quadro"]],vista,k=>{V3.vista=k;NPUI.pref.set("np-tarefas-vista",k);try{localStorage.setItem("pp-tarefas-vista",k==="quadro"?"kanban":"lista")}catch(_){}NPUI.vt(()=>render())});
  /* busca: número (#1234 ou o do ADVBox) acha a tarefa fora dos filtros; texto filtra o que está em tela */
  const qn=buscaNum(f.q);const emBusca=!!String(f.q||"").trim();
  const naTela=()=>qn?buscarTarefas(T.tarefas,f.q):emBusca?buscarTarefas(filtrarV3(T.tarefas,vistaV3()==="quadro"?{...f,status:"todas"}:f),f.q):filtrarV3(T.tarefas,vistaV3()==="quadro"?{...f,status:"todas"}:f);
  if(qn&&!buscarTarefas(T.tarefas,f.q).length)buscarNoBanco(qn);
  let tq=null;const busca=el("input",{type:"search",class:"np-busca-inline np-tar-busca",placeholder:"Buscar nº ou título…",title:"Número da tarefa (#1234), número do ADVBox, título, cliente ou processo",value:f.q||"","aria-label":"Buscar tarefa por número, título, cliente ou processo",
    oninput:ev=>{f.q=ev.target.value;clearTimeout(tq);tq=setTimeout(()=>{render();const x=$("#view-tarefas .np-tar-busca");if(x){x.focus();const n=x.value.length;try{x.setSelectionRange(n,n)}catch(_){}}},250)}});
  const direita=[busca,seg,btnExportarV3(naTela),readOnly()?null:NPUI.btn("Nova tarefa",{variante:"pri",icone:"mais",onclick:()=>openTarefaForm({})})];
  const fl=filtrosV3();v.append(NPUI.toolbar({resumo,filtros:fl.chips,filtrosFixos:fl.fixos,direita}));NPUI.reancorarPop();
  const obra=el("div",{class:"np-obra"});V3.obra=obra;
  const corpo=vista==="quadro"?el("div",{class:"np-corpo"},quadroV3(naTela())):listaV3(naTela(),{busca:emBusca?f.q:null});
  const lista=vista==="quadro"?filtrarV3(T.tarefas,f):naTela();const ab2=lista.filter(t=>t.status==="aberta"||t.status==="em_andamento").length;
  if(qn)corpo.prepend(el("p",{class:"np-nota np-tar-busca-nota",role:"status"},lista.length?"Busca pelo número "+(/^#/.test(f.q.trim())?f.q.trim():"#"+qn)+": mostra a tarefa mesmo fora dos filtros.":buscaRemota.q===qn&&buscaRemota.achou===false?"Nenhuma tarefa com o número "+qn+".":"Procurando a tarefa "+qn+"…"));
  /* Feitas / Canceladas / Todas: a tela traz só os últimos JANELA_DIAS dias; o resto vem com um clique, só da pessoa em tela */
  if(vista!=="quadro"&&["concluida","cancelada","todas"].includes(f.status)&&!antigasOk(f.resp)){
    const b=NPUI.btn("Carregar anteriores",{onclick:async(e)=>{const bt=e.currentTarget;bt.disabled=true;bt.textContent="Carregando…";await carregarAnteriores(f.resp);render()}});b.setAttribute("data-np-anteriores","1");
    corpo.append(el("div",{class:"np-rodape",style:"display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 4px"},el("span",{},`Mostrando as feitas e canceladas dos últimos ${JANELA_DIAS} dias.`),b));
  }
  corpo.append(NPUI.rodape(`${lista.length} tarefa${lista.length===1?"":"s"} com estes filtros · ${ab2} aberta${ab2===1?"":"s"}`,[["crit","fatal"],["late","atrasada"],["hoje","vence hoje"]]));
  obra.append(corpo);v.append(obra);
  V3.painel=NPUI.painel({obra,label:"Detalhe da tarefa",onClose:()=>{V3.aberta=null;clearInterval(V3.tick)}});
  if(V3.aberta){const t=T.tarefas.find(x=>x.id===V3.aberta);if(t)abrirPainelV3(t,{silencioso:true});else V3.aberta=null}
}
/* abre pelo id garantindo o registro completo e atual: primeiro a lista carregada; se não estiver nela (fora do escopo/filtro), busca a linha inteira */
async function abrirTarefaCompleta(id){const local=T.tarefas.find(x=>x.id===id);if(local){abrirPainelV3(local);return}
  const {data,error}=await SB.from("v_tarefas").select("*").eq("id",id).maybeSingle();if(error||!data){toast("Não foi possível abrir a etapa");return}abrirPainelV3(data)}
/* ---------- painel de detalhe: mesmas ações da tela da tarefa (openTarefa), em split ---------- */
/* 09/12 (Dr. Luiz): abrir uma tarefa a partir de Hoje, Processos e pastas, Agenda, Horas etc. mantém a pessoa na tela em que está.
   O detalhe abre por cima, num painel solto preso ao <body> (o painel é position:fixed), sem trocar para Tarefas e prazos. */
function painelDaVez(){
  if(S.tab==="tarefas")return V3.painel||null;
  if(!tarefasV3())return null;
  if(!V3.fora||!V3.foraHost?.isConnected){V3.foraHost=el("div",{class:"np-tar-fora",style:"position:absolute;width:0;height:0"});document.body.append(V3.foraHost);
    V3.fora=NPUI.painel({obra:V3.foraHost,label:"Detalhe da tarefa",onClose:()=>{if(S.tab!=="tarefas")V3.aberta=null;clearInterval(V3.tick)}})}
  return V3.fora}
async function abrirFora(id){
  if(!T.ok){if(!T.carregando)carregar();for(let i=0;i<120&&!T.ok;i++)await new Promise(r=>setTimeout(r,100))}
  let t=T.tarefas.find(x=>x.id===id);
  if(!t){const {data}=await SB.from("v_tarefas").select("*").eq("id",id).maybeSingle();if(data){juntar([data]);t=data}}
  if(!t){toast("Tarefa não encontrada");return}
  /* se a tarefa foi aberta de dentro de outro detalhe (ex.: compromisso na Agenda ou em Hoje), aquele fecha antes */
  for(const b of document.querySelectorAll(".np-painel:not([hidden]) > .np-p-h > .np-ib"))if(!V3.foraHost?.contains(b))b.click();
  abrirPainelV3(t)}
addEventListener("hashchange",()=>{if(V3.fora&&V3.foraHost?.isConnected&&!V3.foraHost.querySelector(".np-painel")?.hidden)V3.fora.fechar(false)});
function abrirPainelV3(t,{origem,focoAndamento,silencioso}={}){
  const P=painelDaVez();if(!P){openTarefa(t);return}
  const meu=meuColab();const aberta=t.status==="aberta"||t.status==="em_andamento";V3.aberta=t.id;clearInterval(V3.tick);
  const recarregar=()=>{T.ok=false;carregar()};
  const p=NPUI.prazoTxt(t.prazo,t.hora);
  const cliente=t.cliente_id?el("a",{href:"#clientes/"+encodeURIComponent(t.cliente_id),onclick:()=>P.fechar(false)},t.cliente_nome||t.cliente_id):"—";
  /* 09/12 (sócia, 15h06): o prazo fatal é corrigido dentro do próprio detalhe — a data e a caixa do motivo abrem logo abaixo dos dados, sem outra janela */
  const podeFatal=aberta&&!readOnly()&&!!fatalDe(t)&&podeCorrigirFatal(t);
  /* a caixa só é montada quando alguém pede a correção: fechada, não deixa campos escondidos dentro do detalhe */
  const fatalBox=podeFatal?el("div",{class:"np-tar-fatal",id:"np-tar-fatal",hidden:""}):null;
  const abrirFatal=()=>{if(!fatalBox)return;
    if(!fatalBox.firstChild){const cfNova=inp("date",fatalDe(t)||""),cfMot=el("textarea",{rows:2,id:"cf-motivo",placeholder:"Ex.: data lançada errada; a intimação é de 02/12, não de 01/12"}),cfErr=el("div",{class:"er",id:"cf-erro",role:"alert"});cfNova.id="cf-nova";
      const bS=NPUI.btn("Salvar correção",{variante:"pri",onclick:async()=>{if(bS.disabled)return;bS.disabled=true;cfErr.textContent="";try{await gravarFatal(t,cfNova.value,cfMot.value);toast("Prazo fatal corrigido");reabrirTela()}catch(err){cfErr.textContent=err.message;bS.disabled=false}}}),bC=NPUI.btn("Cancelar",{variante:"ghost",onclick:()=>{fatalBox.hidden=true;fatalBox.replaceChildren()}});bS.id="cf-salvar";bC.id="cf-cancelar";
      fatalBox.append(el("b",{},"Corrigir prazo fatal"),el("div",{class:"c"},el("label",{for:"cf-nova"},"Prazo fatal correto"),cfNova),el("div",{class:"c"},el("label",{for:"cf-motivo"},"Motivo da correção"),cfMot),
        el("div",{class:"pe"},bS,bC,el("span",{class:"np-rodape",style:"padding:0"},"Fica no histórico da tarefa.")),cfErr)}
    fatalBox.hidden=false;fatalBox.scrollIntoView({block:"nearest"});setTimeout(()=>fatalBox.querySelector("#cf-nova")?.focus(),50)};
  const props=NPUI.props([
    t.numero!=null?["Número",[el("b",{class:"np-tnum-g"},numT(t)),advboxN(t)?el("span",{class:"np-sem"}," · no ADVBox: #"+advboxN(t)):null]]:null,
    [fatalDe(t)?"Prazo ideal":"Prazo",t.prazo?[p.exata," ",el("span",{class:"np-marca "+(t.faixa==="atrasada"?"late":t.faixa==="hoje"?"hoje":"")},p.rel)]:"sem prazo","serif"],
    fatalDe(t)?["Prazo fatal",(()=>{const f=fatalTxt(t),pf=NPUI.prazoTxt(fatalDe(t));return [pf.exata," ",el("span",{class:"np-marca "+f.tom},pf.rel),podeFatal?[" ",el("button",{type:"button",class:"lnk np-tar-fatal-lnk",title:"A data-limite foi lançada errada? Corrija aqui, com motivo.",onclick:()=>abrirFatal()},"corrigir")]:null]})(),"serif"]:null,
    ["Estado",[STATUS[t.status]||t.status,t.prioridade===1?[" · ",NPUI.marca("prioridade alta","crit")]:null]],
    t.natureza?["Natureza",[NPUI.natureza(t.natureza)," ",NPUI.natureza.nome(t.natureza)]]:null,
    ["Responsável",NPUI.quem(t.responsavel_nome)],["Cliente",cliente],["Núcleo",NUCLEOS[t.nucleo]||"—"],t.numero_cnj?["Processo",t.numero_cnj]:null,
    T.recor?.[t.id]?["Repete",REC_FRASE[T.recor[t.id].recorrencia]+(T.recor[t.id].recorrencia_ate?" até "+fmtD(parseD(T.recor[t.id].recorrencia_ate)):"")]:null,
    ["Tempo",horasFmt(t.horas_apontadas||0)],["Aberta",[t.criado_por_nome?"por "+t.criado_por_nome+" ":"",t.created_at?"em "+fmtDT(t.created_at):""].join("")||"—"]]);
  /* cadeia do prazo (mesma consulta da V2) */
  const cadeia=t.cadeia_id?NPUI.secao("Cadeia do prazo",el("div",{class:"np-rodape",style:"padding:0"},"Carregando etapas…")):null;
  if(cadeia)SB.from("v_tarefas").select("id,titulo,prazo,prazo_fatal,status,etapa_codigo,responsavel_nome,faixa,dias_para_prazo,cadeia_id").eq("cadeia_id",t.cadeia_id).order("prazo").then(({data})=>{const ts=data||[];
    cadeia.replaceChildren(el("h3",{},"Cadeia do prazo"),NPUI.passos(ts.map(x=>{const px=NPUI.prazoTxt(x.prazo);return {estado:x.id===t.id?"on":x.status==="concluida"?"ok":x.status==="cancelada"?"cancelada":"",
      el:x.id===t.id?el("span",{},ETAPA_N3[x.etapa_codigo]||x.etapa_codigo||x.titulo,x.prazo_fatal?[" ",NPUI.marca("fatal","crit")]:null):el("button",{type:"button",class:"lnk",onclick:()=>abrirTarefaCompleta(x.id)},ETAPA_N3[x.etapa_codigo]||x.etapa_codigo||x.titulo,x.prazo_fatal?" · fatal":""),
      sub:(x.prazo?px.exata+" · "+px.rel:"sem prazo")+(x.responsavel_nome?" · "+NPUI.curto(x.responsavel_nome):"")+(x.status==="concluida"?" · feita":x.status==="cancelada"?" · cancelada":"")}})))});
  const desc=NPUI.secao("Descrição",t.descricao?el("p",{style:"white-space:pre-wrap"},comNumeros(t.descricao)):el("p",{style:"color:var(--np-text-3)"},"Sem descrição."));
  /* 0115: publicações ligadas a esta tarefa que ainda não têm providência — lista clicável; sem a 0115 a consulta falha e nada aparece */
  const pend=el("section",{class:"np-sec np-tar-pend",hidden:""});
  const carregarPend=()=>SB.rpc("tarefa_publicacoes_pendentes",{p_tarefa:t.id}).then(({data,error})=>{if(error||!Array.isArray(data)||!data.length){pend.hidden=true;pend.replaceChildren();return}
    pend.hidden=false;pend.replaceChildren(el("h3",{},data.length===1?"1 publicação sem providência":data.length+" publicações sem providência"),el("p",{class:"np-nota"},aberta?"A tarefa só pode ser concluída ou cancelada depois de registrada a providência de cada uma. Ler não conta como tratar.":"Estas publicações continuam sem providência."),
      el("ul",{class:"np-tar-pend-l"},data.map(x=>el("li",{},el("button",{type:"button",class:"lnk",title:"Abrir a publicação para tratar",onclick:()=>{P.fechar(false);window.PP_PUBLICACOES?.abrirId?.(x.publicacao_id)}},[x.numero_processo||"sem número",x.data?NPUI.prazoTxt(String(x.data).slice(0,10)).curta:null,x.tipo||null].filter(Boolean).join(" · "))," ",NPUI.marca(x.lida?"lida, sem providência":"não lida",x.lida?"att":"crit")))))},()=>{});
  carregarPend();window.PP_TAREFAS._pendPub=id=>{if(id===t.id)carregarPend().then(()=>{if(!pend.hidden)pend.scrollIntoView({block:"nearest"})})};
  /* Fase 4B · B3: tarefa do núcleo Acompanhamento PJ com cliente → bloco cruzado só leitura + "Abrir acompanhamento" (contrato PP_ACOMP; null sem permissão). O vínculo é só cliente+núcleo: nada é inferido sobre negociações. */
  const acomp=t.nucleo==="acompanhamento_pj"&&t.cliente_id&&window.PP_ACOMP?.bloco?window.PP_ACOMP.bloco(t.cliente_id):null;
  /* andamento: registro obrigatório para concluir (regra da controladoria) — mesma lógica da V2.
     15/12 (sócia): vale o registro de quem conclui (o andamento de outra pessoa não libera) e quem abriu a tarefa para outro não conclui. */
  let temRegistro=false;const btnsConcluir=[];const bloq=concluirBloqueado(t);
  const com=el("textarea",{rows:3,class:"np-ta",placeholder:aberta?"O que você fez? Vai para o histórico ao clicar em Registrar andamento ou Concluir (Ctrl+Enter só registra). Avise alguém com @.":"Registrar ou avisar alguém com @. Ctrl+Enter envia."});
  const arqCom=el("input",{type:"file",multiple:"",style:"display:none"});const btnArq=NPUI.ib("clip","Anexar arquivo",()=>arqCom.click());arqCom.onchange=()=>{btnArq.setAttribute("aria-label",arqCom.files.length?arqCom.files.length+" arquivo(s) para anexar":"Anexar arquivo");btnArq.classList.toggle("on",arqCom.files.length>0)};
  const liberar=()=>{const ok=!bloq&&(!!com.value.trim()||temRegistro);btnsConcluir.forEach(b=>{b.disabled=!ok;b.title=bloq?msgBloqueio(t):ok?(com.value.trim()?"Concluir com este registro":"Concluir (já há andamento seu registrado)"):"Escreva o que você fez no andamento para liberar"})};
  com.addEventListener("input",liberar);mencoes(com);
  const hist=el("div",{},el("div",{class:"np-rodape",style:"padding:0"},"Carregando…"));
  const registrar=async()=>{if(!com.value.trim()&&!arqCom.files.length)return;try{await comentar(t.id,com.value.trim()||"(anexo)",[...arqCom.files]);com.value="";arqCom.value="";arqCom.onchange();temRegistro=true;liberar();historico(t.id,hist);noPe("Registrado")}catch(e){toast(e.message)}};
  com.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();registrar()}});
  SB.from("tarefa_eventos").select("id").eq("tarefa_id",t.id).eq("tipo","comentario").eq("autor",PP.perfil?.id).limit(1).then(({data})=>{temRegistro=!!(data&&data.length);liberar();nota.textContent=bloq?"":temRegistro?"Já há andamento seu registrado — pode concluir direto ou acrescentar.":"Concluir exige o seu andamento: escreva o que você fez. O registro de outra pessoa não libera."});
  const nota=el("div",{class:"np-rodape",style:"padding:4px 0 0"},"");
  const notaPed=aberta&&pedida(t)&&t.responsavel_id?el("div",{class:"np-rodape","data-np-nota-pedida":"1",style:"padding:4px 0 0"},"Você abriu esta tarefa para "+(t.responsavel_nome||"outra pessoa")+": ela está na lista de "+(t.responsavel_nome||"quem recebeu")+", não na sua. "+(bloq?"Só "+(t.responsavel_nome||"quem recebeu")+" conclui; Registrar andamento grava o seu recado.":"Registrar andamento grava o seu recado; Concluir encerra a tarefa para os dois.")):null;
  const andamento=NPUI.secao("Andamento",el("div",{style:"display:flex;gap:6px;align-items:flex-start"},com,btnArq,arqCom),nota,notaPed,hist);
  /* feedback no lugar: a mensagem aparece no rodapé do painel, não em toast */
  const aviso=el("span",{class:"np-marca ok",role:"status","aria-live":"polite"});const noPe=(txt)=>{aviso.textContent=txt;aviso.animate([{opacity:0},{opacity:1}],{duration:NPUI.ms(160)});clearTimeout(noPe.t);noPe.t=setTimeout(()=>{aviso.textContent=""},4000)};
  /* cronômetro (PP_TS), Registrar andamento e Concluir — mesmas regras da V2 */
  let cron=null,ativSel=null;const cronDaTarefa=()=>cron&&cron.tarefa_id===t.id?cron:null;const trabalho=el("div",{class:"np-trab",style:"display:flex;gap:8px;align-items:center;flex-wrap:wrap"});
  const reabrirTela=()=>{T.ok=false;carregar().then(()=>{const n=T.tarefas.find(x=>x.id===t.id);if(n)abrirPainelV3(n,{silencioso:true});else P.fechar()})};
  const concluir=async()=>{if(bloq){nota.textContent=msgBloqueio(t);return}
    if(t.etapa_codigo==="analise_ato"){V3.aberta=null;P.fechar();concluirAnalise(t);return}
    const txt=com.value.trim();if(!txt&&!temRegistro){com.focus();nota.textContent="Escreva no andamento o que você fez antes de concluir.";return}
    if(!await confirmarDeOutro(t))return;
    try{if(window.PP_TS&&cronDaTarefa())await window.PP_TS.pararDireto({descricao:t.titulo,atividade:ativSel?.value||null});
      await mudarStatus(t,"concluida",txt||null,[...arqCom.files],{abrirHoras:true});V3.recem.set(t.id,{quando:Date.now()});
      const li=S.tab==="tarefas"?V3.obra?.querySelector(`.np-it[data-id="${t.id}"]`):null;if(li)NPUI.feito(li,{texto:"feita · "+t.titulo,acao:"Reabrir",onAcao:async()=>{try{await mudarStatus(t,"aberta");V3.recem.delete(t.id);toast("Tarefa reaberta");recarregar()}catch(e){toast(e.message)}}});
      V3.aberta=null;P.fechar();if(t.etapa_codigo==="analisar"&&t.cadeia_id)await decidirCadeia(t);if(t.etapa_codigo==="revisar"&&t.cadeia_id)await decidirRevisao(t);recarregar()}catch(e){toast(e.message)}};
  const temOQueGravar=()=>!!(com.value.trim()||arqCom.files.length||cronDaTarefa());
  const feito=async()=>{if(!temOQueGravar()){nota.textContent="Nada a gravar: escreva um andamento, anexe um arquivo ou use o cronômetro.";com.focus();return}
    try{const txt=com.value.trim(),anexos=arqCom.files.length,tempo=!!(window.PP_TS&&cronDaTarefa());const ap=tempo?await window.PP_TS.pararDireto({descricao:t.titulo,atividade:ativSel?.value||null}):null;
      if(txt||anexos){await comentar(t.id,txt||"(anexo)",[...arqCom.files]);com.value="";arqCom.value="";arqCom.onchange();temRegistro=true;liberar()}
      const feitoTxt=[tempo?(ap?"Tempo gravado":"Cronômetro parado sem gravar horas"):null,txt?"andamento registrado":anexos?"anexo registrado":null].filter(Boolean).join(" e ");noPe(feitoTxt.charAt(0).toUpperCase()+feitoTxt.slice(1)+" — tarefa continua aberta");cron=null;setTimeout(reabrirTela,300)}catch(e){toast(e.message)}};
  const desenharTrabalho=()=>{trabalho.replaceChildren();clearInterval(V3.tick);liberarFeito();if(!aberta||!window.PP_TS)return;const c=cronDaTarefa();
    if(c){const rel=el("b",{style:"font:500 18px/1 var(--np-display);font-variant-numeric:tabular-nums"},"00:00:00");const tick=()=>{const s=Math.max(0,Math.floor((Date.now()-new Date(c.inicio).getTime())/1000));rel.textContent=`${String(Math.floor(s/3600)).padStart(2,"0")}:${String(Math.floor(s%3600/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`};tick();V3.tick=setInterval(tick,1000);
      /* 19/12: sem "Outro" já escolhido — a atividade só é gravada se a pessoa escolher */ativSel=sel({"":"Atividade (opcional)"},"");ativSel.setAttribute("aria-label","Atividade (opcional)");window.PP_TS.atividades().then(as=>{ativSel.replaceChildren(el("option",{value:""},"Atividade (opcional)"),...as.map(a=>el("option",{value:a.codigo},a.nome)));ativSel.value=as.some(a=>a.codigo===(c.tipo_atividade||""))?c.tipo_atividade:""});
      trabalho.append(NPUI.marca("trabalhando","info"),rel,el("span",{class:"np-rodape",style:"padding:0"},"desde "+fmtDT(c.inicio)),ativSel,NPUI.btn("Pausar",{onclick:async()=>{try{const ap=await window.PP_TS.pararDireto({descricao:t.titulo,atividade:ativSel.value||null});noPe(ap?"Tempo gravado":"Cronômetro parado sem gravar horas");cron=null;setTimeout(reabrirTela,300)}catch(e){toast(e.message)}}}))}
    else trabalho.append(NPUI.btn("Iniciar trabalho",{onclick:async(e)=>{const btn=e.currentTarget;if(btn.disabled)return;btn.disabled=true;try{if(cron&&cron.tarefa_id!==t.id){const outra=T.tarefas.find(x=>x.id===cron.tarefa_id);const ok=await npConfirmar({titulo:"Trocar tarefa em andamento?",mensagem:`Você já está trabalhando em "${outra?outra.titulo:"outra tarefa"}". Deseja pausar lá (gravando o tempo atual) e iniciar aqui?`,confirmar:"Pausar e iniciar esta"});if(!ok)return;await window.PP_TS.pararDireto({descricao:outra?.titulo||null})}
        cron=await window.PP_TS.iniciarDireto(t);if(t.status==="aberta")await SB.from("tarefas").update({status:"em_andamento"}).eq("id",t.id);noPe("Cronômetro ligado");setTimeout(reabrirTela,300)}catch(err){toast(err.message)}finally{btn.disabled=false}}}),el("span",{class:"np-rodape",style:"padding:0"},t.status==="em_andamento"?"Em andamento (cronômetro pausado)":"Iniciar liga o cronômetro e marca como em andamento"))};
  if(window.PP_TS&&aberta)window.PP_TS.cronAtual().then(c=>{cron=c;desenharTrabalho()});
  const trab=aberta&&window.PP_TS?NPUI.secao("Trabalho",trabalho):null;
  /* rodapé: Concluir · Registrar andamento (até 14/12: Feito) · Mais ações (passar, ticket, horas, dossiê, editar/reagendar, reabrir, abrir em janela) */
  const btnConcluir=aberta&&!readOnly()?NPUI.btn("Concluir",{variante:"pri",icone:"check",disabled:true,onclick:concluir}):null;if(btnConcluir)btnsConcluir.push(btnConcluir);
  const btnFeito=aberta&&!readOnly()?NPUI.btn("Registrar andamento",{title:"Grava o tempo do cronômetro e/ou o andamento sem concluir a tarefa",disabled:true,onclick:feito}):null;
  const liberarFeito=()=>{if(!btnFeito)return;const ok=temOQueGravar();btnFeito.disabled=!ok;btnFeito.title=ok?"Grava "+[cronDaTarefa()?"o tempo do cronômetro":null,com.value.trim()?"o andamento":arqCom.files.length?"o anexo":null].filter(Boolean).join(" e ")+" sem concluir a tarefa":"Escreva um andamento, anexe um arquivo ou ligue o cronômetro para gravar"};
  com.addEventListener("input",liberarFeito);arqCom.addEventListener("change",liberarFeito);
  const mais=NPUI.btn("Mais ações",{variante:"ghost",onclick:(e)=>NPUI.pop(e.currentTarget,[
    aberta&&!readOnly()?{label:"Passar para…",onclick:()=>passarPara(t,reabrirTela)}:null,
    aberta&&!readOnly()?{label:"Editar / reagendar…",onclick:()=>openTarefaForm(t)}:null,
    podeFatal?{label:"Corrigir prazo fatal…",onclick:()=>abrirFatal()}:null,
    !readOnly()?{label:"Horas manuais…",onclick:()=>window.PP_TS?window.PP_TS.lancar({tarefa:t}):openHorasForm({tarefa:t})}:null,
    t.cliente_id&&!readOnly()&&window.PP_CARTEIRA?.registrar?{label:"Registrar no dossiê do cliente…",onclick:()=>window.PP_CARTEIRA.registrar(t.cliente_id,{processo_id:t.processo_id||null,contrato_id:t.contrato_id||null,frente:({juridico:"juridico",acordos:"negocial",acompanhamento_pj:"estrategico"})[t.nucleo]||null,tarefa:t})}:null,
    !aberta&&!readOnly()?{label:"Reabrir",onclick:async()=>{try{await mudarStatus(t,"aberta");toast("Tarefa reaberta");reabrirTela()}catch(e){toast(e.message)}}}:null,
    {label:"Abrir em janela",title:"Tela da tarefa como na navegação atual",onclick:()=>openTarefa(t)},
  ].filter(Boolean),{label:"Mais ações",alinhar:"dir"})});mais.setAttribute("aria-haspopup","menu");mais.setAttribute("aria-expanded","false");
  const pe=[btnConcluir,btnFeito,el("span",{class:"sp"}),aviso,mais];
  const trilha=[el("span",{},t.cliente_nome||"Sem cliente"),el("span",{class:"sep"}),el("span",{},NUCLEOS[t.nucleo]||"—")];
  /* 09/12 (sócia): histórico do processo no detalhe da tarefa, como no ADVBox — as outras tarefas (abertas e concluídas) e as anotações da equipe naquele processo. Recolhido; abre com um clique. */
  /* 15/12 (sócia, 2ª parte): tarefa só de cliente (sem processo) mostra o histórico do cliente, com o mesmo botão “Mostrar o histórico completo”.
     Aparece para quem já enxerga esses registros em outro lugar do sistema: área Clientes (dossiê do cliente) ou Jurídico (histórico do processo). */
  const podeHistCliente=!!(PP.temAcesso?.("clientes")||PP.temAcesso?.("processos"));
  const histProc=t.processo_id&&window.PP_PUB_TRAT?.historicoProcesso?el("section",{class:"np-tar-hist",style:"margin:14px 0 4px"},window.PP_PUB_TRAT.historicoProcesso(t.processo_id,{tarefaAtual:t.id,aoAbrir:id=>abrirTarefaCompleta(id)}))
    :!t.processo_id&&t.cliente_id&&podeHistCliente&&window.PP_HIST?.historicoCliente?el("section",{class:"np-tar-hist np-tar-hist-cli",style:"margin:14px 0 4px"},window.PP_HIST.historicoCliente(t.cliente_id,{tarefaAtual:t.id,aoAbrir:id=>abrirTarefaCompleta(id)})):null;
  P.abrir({id:t.id,trilha,titulo:t.titulo,corpo:[props,fatalBox,pend,cadeia,acomp,desc,histProc,trab,andamento],pe,origem:silencioso?null:origem,foco:focoAndamento?()=>com.focus():null});
  historico(t.id,hist);
}
document.head.append(el("style",{},`html.np-casca-v3 .np-ta{flex:1;min-width:0;border:1px solid var(--np-ctrl);border-radius:var(--np-r);background:var(--np-surface);color:var(--np-text);font:400 var(--np-fs-2)/1.45 var(--np-ui);padding:8px 10px;resize:vertical}html.np-casca-v3 .np-ib.on{color:var(--np-ink);background:var(--np-sel)}`));
{const _r=render;render=function(){_r();const vt=$("#view-tarefas"),vh=$("#view-horas");if(!vt)return;
  const eq=typeof equipe==="function"&&equipe();
  if(!eq&&(S.tab==="tarefas"||S.tab==="horas"))S.tab="clientes";
  vt.hidden=S.tab!=="tarefas";vh.hidden=S.tab!=="horas";
  if(S.tab==="tarefas")renderTarefas();if(S.tab==="horas"&&!window.PP_TS)renderHoras();}}
{const _h=window.aplicarHash;window.aplicarHash=function(){const h=(location.hash||"").slice(1);const m=/^tarefas\/([0-9a-f-]{36})$/i.exec(h);if(m){T.abrir=m[1];if(!T.ok)garantir()}return _h.apply(this,arguments)}}
window.PP_TAREFAS={tipos:()=>ttTipos(),fasesTipos:FASES_TT,concluirAnalise,minhasHoje:()=>{const m=meuColab();return T.ok&&m?T.tarefas.filter(t=>t.responsavel_id===m.id&&(t.status==="aberta"||t.status==="em_andamento")&&t.faixa==="hoje").length:null},lista:()=>T.tarefas,concluirComNota,filtro:(f)=>{T.respIni=true;T.f={status:"abertas",resp:"",nucleo:"",cliente:"",fatais:false,tickets:"",cadeias:false,...f};render()},filtroAtual:()=>({...T.f}),abrir:id=>{if(tarefasV3()&&S.tab!=="tarefas"){abrirFora(id);return}T.abrir=id;S.tab="tarefas";try{localStorage.setItem("pp-tab","tarefas")}catch(_){}if(T.ok)render();else garantir()},nova:(t={})=>{if(!T.ok){garantir();setTimeout(()=>openTarefaForm(t),600);return}openTarefaForm(t)},
  /* ---- contrato público (Fase 4B) ---- */
  estado:()=>({carregado:T.ok,carregando:!!T.carregando,erro:T.erro||null,vazio:T.ok&&!T.tarefas.length}),
  // null = ainda não carregado; [] = carregado e vazio. Filtra só por campos existentes (cliente_id, nucleo, status); nenhuma relação inferida.
  porCliente:(cid,{nucleo,abertas=true}={})=>{if(!T.ok||!cid)return null;return T.tarefas.filter(t=>t.cliente_id===cid&&(!nucleo||t.nucleo===nucleo)&&(!abertas||t.status==="aberta"||t.status==="em_andamento"))},
  carregar:()=>{garantir();return true},recarregar:()=>{T.ok=false;garantir()}};
window.__PP_LOGIN.then(()=>{if(equipe())tempoReal()});
/* lateral: quantas tarefas minhas vencem hoje (atrasos antigos ficam fora: parte está em conciliação com o ADVBox) */
(window.__NP_CONT=window.__NP_CONT||{}).tarefas={fn:()=>window.PP_TAREFAS.minhasHoje()??window.PP_HOJE_CONT?.()??null,rotulo:n=>n===1?"1 tarefa sua vence hoje":n+" tarefas suas vencem hoje"};
})();
