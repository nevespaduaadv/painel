/* Sino de notificações e "@" de menções — leem public.notificacoes (só as do usuário logado, por RLS), tempo real, marcam como lida e abrem o link.
   Montados no #userbox (cabeçalho). Depende de 0034.
   14/12/2026 (sócia): as menções (@Nome em tarefa, processo, cliente etc.) saíram do sino e ganharam um ícone próprio, o "@", ao lado dele.
   A menção é gravada pelo banco (0130, mencoes_avisar) na mesma tabela, com o título "<quem> mencionou você <onde>"; é por esse título que a tela separa as duas caixas. */
(()=>{
"use strict";
const RE_MENCAO=/ mencionou você /,LIKE_MENCAO="% mencionou você %";
const IC={
  sino:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  arroba:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>'};
/* as duas caixas da barra: mesma lista, mesmo comportamento; muda o que cada uma mostra */
const CX={
  mencoes:{rot:"Menções",ic:IC.arroba,lista:[],btn:null,badge:null,pop:null,aberto:false,
    tit:n=>n?`${n} ${n===1?"menção não lida":"menções não lidas"}`:"Menções",
    vazio:"Ninguém mencionou você ainda. Quando alguém escrever @ e o seu nome em uma tarefa, processo, cliente ou outro registro, aparece aqui."},
  sino:{rot:"Notificações",ic:IC.sino,lista:[],btn:null,badge:null,pop:null,aberto:false,
    tit:n=>n?`${n} ${n===1?"notificação não lida":"notificações não lidas"}`:"Notificações", /* 14/12: o plural saía "notificaçãoes" */
    vazio:"Nada por aqui. Quando alguém abrir, passar ou concluir uma tarefa sua, aparece aqui."}};
const fmt=v=>{const d=new Date(v),h=(Date.now()-d)/36e5;if(h<1)return`${Math.max(1,Math.round(h*60))} min`;if(h<24)return`${Math.round(h)} h`;return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})};
async function carregar(){
  // Comercial e Atendimento saíram do sistema jurídico (25/11/2026): os avisos dessas áreas (links #atendimento, #leads,
  // #comercial, #automacoes) não entram no sino nem na contagem. Continuam gravados no banco, para o CRM.
  const base=()=>SB.from("notificacoes").select("*").or("link.is.null,and(link.not.like.#atendimento*,link.not.like.#leads*,link.not.like.#comercial*,link.not.like.#automacoes*)");
  const [a,m]=await Promise.all([base().not("titulo","ilike",LIKE_MENCAO).order("criado_em",{ascending:false}).limit(30),base().ilike("titulo",LIKE_MENCAO).order("criado_em",{ascending:false}).limit(30)]);
  if(a.error||m.error){console.warn("notificacoes",a.error||m.error);return}
  /* a separação vale pelo título mesmo se o banco devolver as duas listas misturadas */
  const todas=[...(a.data||[]),...(m.data||[])];const vistos=new Set();const unicas=todas.filter(x=>!vistos.has(x.id)&&vistos.add(x.id));
  CX.sino.lista=unicas.filter(x=>!RE_MENCAO.test(x.titulo||""));CX.mencoes.lista=unicas.filter(x=>RE_MENCAO.test(x.titulo||""));
  pintar();
}
function pintar(){
  for(const c of Object.values(CX)){if(!c.btn)continue;
    const n=c.lista.filter(x=>!x.lida_em).length;
    c.badge.textContent=n>9?"9+":String(n);c.badge.hidden=!n;c.btn.title=c.tit(n);
    if(c.pop&&c.aberto)renderPop(c)}
}
async function marcar(c,ids){
  if(!ids.length)return;
  const agora=new Date().toISOString();
  c.lista.forEach(x=>{if(ids.includes(x.id))x.lida_em=x.lida_em||agora});pintar();
  await SB.from("notificacoes").update({lida_em:agora}).in("id",ids).is("lida_em",null);
}
function abrir(c,x){
  marcar(c,[x.id]);fechar();
  if(!x.link)return;
  try{history.pushState(null,"",x.link)}catch(_){}
  if(typeof aplicarHash==="function"&&aplicarHash()){document.body.classList.remove("ro");render()}
}
function renderPop(c){
  c.pop.replaceChildren();
  const naoLidas=c.lista.filter(x=>!x.lida_em).map(x=>x.id);
  c.pop.append(el("div",{class:"ntf-h"},el("b",{},c.rot),naoLidas.length?el("button",{class:"btn sm",onclick:()=>marcar(c,naoLidas)},"Marcar todas como lidas"):null));
  if(!c.lista.length){c.pop.append(el("div",{class:"ntf-vazio"},c.vazio));return}
  c.pop.append(el("div",{class:"ntf-lista"},c.lista.map(x=>el("button",{class:"ntf-item"+(x.lida_em?"":" nova"),onclick:()=>abrir(c,x)},
    el("span",{class:"ntf-dot"}),el("span",{class:"ntf-txt"},el("b",{},x.titulo),el("span",{},x.texto||"")),el("span",{class:"ntf-q"},fmt(x.criado_em))))));
}
function fechar(){for(const c of Object.values(CX)){c.aberto=false;if(c.pop){c.pop.remove();c.pop=null}c.btn?.setAttribute("aria-expanded","false")}}
function toggle(c,e){
  e.stopPropagation();
  const estava=c.aberto;fechar();if(estava)return;
  c.aberto=true;c.pop=el("div",{class:"ntf-pop",role:"dialog","aria-label":c.rot,onclick:ev=>ev.stopPropagation()});renderPop(c);c.btn.parentElement.append(c.pop);c.btn.setAttribute("aria-expanded","true");
}
function montar(){
  const ub=document.querySelector("#userbox");if(!ub||CX.sino.btn)return;
  /* insere o sino e depois o "@" à frente dele: na barra ficam chat, relógio, @, sino e a foto (a ordem final é da casca, NP_ORDENAR_BARRA) */
  for(const k of ["sino","mencoes"]){const c=CX[k];
    c.badge=el("span",{class:"ntf-badge",hidden:""});
    c.btn=el("button",{class:"ntf-btn",title:c.rot,"aria-label":c.rot,"aria-haspopup":"dialog","aria-expanded":"false","data-np-caixa":k,onclick:e=>toggle(c,e)},el("span",{html:c.ic}),c.badge);
    ub.insertBefore(el("div",{class:"ntf-wrap"},c.btn),ub.firstChild)}
  try{window.NP_ORDENAR_BARRA?.()}catch(_){}
  document.addEventListener("click",fechar);
  const st=document.createElement("style");st.textContent=`
.ntf-wrap{position:relative}
.ntf-btn{position:relative;width:34px;height:34px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--muted);display:grid;place-items:center;cursor:pointer}
.ntf-btn:hover{background:var(--surface-2)}
.ntf-badge{position:absolute;top:-5px;right:-6px;min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:var(--crit);color:#fff;font-size:10.5px;font-weight:700;display:grid;place-items:center;border:2px solid var(--surface)}
.ntf-pop{position:absolute;right:0;top:calc(100% + 8px);width:min(380px,92vw);background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.28);z-index:40;overflow:hidden;font-size:13.5px}
.ntf-h{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}
.ntf-vazio{padding:18px 14px;color:var(--muted)}
.ntf-lista{max-height:min(60vh,420px);overflow:auto;display:flex;flex-direction:column}
.ntf-item{flex:none;display:flex;gap:10px;align-items:flex-start;text-align:left;width:100%;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--fg);padding:10px 12px;cursor:pointer;font:inherit}
.ntf-item:hover{background:var(--surface-2)}
.ntf-item:last-child{border-bottom:0}
.ntf-dot{width:8px;height:8px;border-radius:50%;background:transparent;margin-top:6px;flex:none}
.ntf-item.nova .ntf-dot{background:var(--gold)}
.ntf-txt{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.ntf-txt b{font-weight:600}
.ntf-txt span{color:var(--muted);font-size:12.5px}
.ntf-q{color:var(--faint);font-size:11.5px;white-space:nowrap;margin-top:2px}`;
  document.head.append(st);
}
function tempoReal(){
  const ch=SB.channel("notificacoes");
  let t=null;
  ch.on("postgres_changes",{event:"*",schema:"public",table:"notificacoes"},(p)=>{if(/^#(atendimento|leads|comercial|automacoes)/.test(p?.new?.link||""))return;clearTimeout(t);t=setTimeout(carregar,300)});
  ch.subscribe();
}
window.PP_NOTIF={montar,carregar,recarregar:carregar,lista:()=>CX.sino.lista,mencoes:()=>CX.mencoes.lista};
window.__PP_LOGIN.then(()=>{if(typeof equipe==="function"&&equipe()){montar();carregar();tempoReal()}});
})();
