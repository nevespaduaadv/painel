// Gera passivos/index.html (painel com login) e cliente/index.html (acesso por token) a partir de fontes/painel.html.
// Uso: node fontes/gerar-app-supabase.mjs
import fs from 'fs';
import path from 'path';
const base = path.dirname(new URL(import.meta.url).pathname);
// Espelho (beta): PP_ESPELHO=1 gera só o painel da equipe apontando para o projeto Supabase beta, em <raiz>/beta/
// (chaves publicáveis; o banco beta é uma cópia de teste — ver docs/beta/esquema-espelho.sql).
const ESPELHO = process.env.PP_ESPELHO === '1';
const out = process.argv[2] || path.join(base,'..', ESPELHO ? 'beta' : '', 'index.html');
const SUPABASE_URL = ESPELHO ? 'https://ooynicwexxqqccihjiah.supabase.co' : 'https://ksdwzljfjfucjevdqxvx.supabase.co';
const SUPABASE_KEY = ESPELHO ? 'sb_publishable_dn6ljhAAaV3TxnAyXQB5TA_0DdvGl-W' : 'sb_publishable_tt__gxUjGaujzylisID0KQ_qaeaU1-l';
const outToken = path.join(base,'..','cliente','index.html');

// Gera o painel em dois modos: 'login' (passivos/, equipe e clientes com usuário) e 'token' (cliente/?t=…, sem login,
// lê tudo de uma função SQL que entrega só o que o cliente pode ver).
function gerar(modo){
let html = fs.readFileSync(path.join(base,'painel.html'),'utf8');
const must=(needle)=>{if(!html.includes(needle)){console.error('âncora não encontrada:',needle.slice(0,60));process.exit(1)}};

// 0) Tokens do Design System (fontes/tokens.css) no lugar da âncora /*TOKENS*/ — ver DESIGN.md
must('/*TOKENS*/');
html = html.replace('/*TOKENS*/', fs.readFileSync(path.join(base,'tokens.css'),'utf8').trim());
// 0b) Casca V3.1 (Fase 1): CSS sob html.np-casca-v3. (O boot da chave entra no fim de gerar(), porque o gerador
//     usa o primeiro '<script>' do documento como âncora do login — nada de <script> pode ser inserido antes disso.)
must('/*CASCA*/'); must('<!--CASCA_BOOT-->');
html = html.replace('/*CASCA*/', modo==='token' ? '' : fs.readFileSync(path.join(base,'casca.css'),'utf8').trim());
must('/*NP_UI*/'); html = html.replace('/*NP_UI*/', modo==='token' ? '' : fs.readFileSync(path.join(base,'np-ui.css'),'utf8').trim());  // componentes V3.1 (DESIGN.md §4), só na casca V3.1

// 1) CSS extra
must('</style>');
html = html.replace('</style>', `
[hidden]{display:none!important}
/* --- Supabase: login e modos --- */
.login{position:fixed;inset:0;background:radial-gradient(900px 600px at 20% 10%,#3A3F42 0%,var(--navy-2,#202426) 60%);display:flex;align-items:center;justify-content:center;padding:24px;z-index:50}
.login .card{width:min(440px,100%);padding:32px 32px 28px;display:flex;flex-direction:column;gap:12px;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.login .logo{width:120px;height:auto;margin:0 auto 8px;display:block}
:root[data-theme="dark"] .login .logo{filter:invert(1) brightness(1.6)}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .login .logo{filter:invert(1) brightness(1.6)}}
.login .eyebrow{color:var(--gold);text-transform:uppercase;letter-spacing:.14em;font-size:11px;font-weight:600;text-align:center}
.login h1{font-size:26px;text-align:center;letter-spacing:-.02em}
.login .sub{color:var(--muted);text-align:center;margin-top:-6px;margin-bottom:6px}
.login .f input{padding:11px 13px;border-radius:10px}
.login .err{color:var(--crit);font-size:13px;min-height:18px}
.login .btn.primary{width:100%;padding:11px;font-size:15px;gap:10px;margin-top:2px}
.login .note{text-align:center;font-size:12.5px}
/* 09/12: tela de abertura. Cobre o sistema enquanto a sessão, o perfil e os módulos carregam (antes aparecia a Carteira vazia). */
.np-abrindo{z-index:60}
.np-abrindo .card{align-items:center;text-align:center}
.np-abrindo-l{display:flex;align-items:center;justify-content:center;gap:10px;font-size:16px;font-weight:600;margin-top:6px}
.np-abrindo-g{width:18px;height:18px;flex:none;border-radius:50%;border:2px solid var(--line,#E8E6E1);border-top-color:var(--fg,#1A1A18);animation:np-abrindo-gira .8s linear infinite}
@keyframes np-abrindo-gira{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.np-abrindo-g{animation:none}}
.np-abrindo .note:empty{display:none}
.np-abrindo .btn.primary{margin-top:6px}
.modo-cliente .side,.modo-cliente .sb,.modo-cliente .sb-overlay,.modo-cliente .switch,.modo-cliente #btnSb,.modo-cliente .busca{display:none!important}
.modo-cliente .app{grid-template-columns:1fr}
.modo-cliente .grid{grid-template-columns:1fr}
.modo-cliente .top .area::before{content:"Neves Pádua Advocacia";display:block;font-family:var(--body);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);font-weight:700}
.nao-admin .admin-only{display:none!important}
.sem-growth .growth-only{display:none!important}
.sem-financeiro .financeiro-only{display:none!important}
.nao-admin.sem-growth .gestao-only{display:none!important}
.sem-controle .controle-only{display:none!important}
.sem-clientes .area-clientes{display:none!important}
.sem-juridico .area-juridico{display:none!important}
.sem-superendividamento .area-superendividamento{display:none!important}
.sem-juridico.sem-superendividamento .grp-juridico{display:none!important}
.sem-atendimento .area-atendimento{display:none!important}
.sem-comercial .area-comercial{display:none!important}
.sem-marketing .area-marketing{display:none!important}
.sem-financeiro .area-financeiro{display:none!important}
.sem-equipe .area-equipe{display:none!important}
.tab[data-tab="ponto"],.tab[data-tab="acompanhamento"]{display:none!important} .tab[data-tab="espelho"],.tab[data-tab="importar-advbox"]{display:none!important} /* 26/11: Espelho (beta) e Importar do ADVBox desligados */
.nao-admin .tab[data-tab="historico"]{display:none!important} /* 25/11: Base de acordos só para a gestão */ /* 25/11: Ponto desligado (PP.TABS_DESLIGADAS) */
.sem-growth .area-growth{display:none!important}
.userbox{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:13px;flex:none}
.userbox .btn{background:var(--surface);color:var(--fg);border-color:var(--line);padding:5px 10px;font-size:13px;text-decoration:none}
.userbox #userName{font-weight:600;color:var(--fg);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (max-width:600px){.userbox #userName,.userbox a.btn{display:none}}
.pendente{text-align:center;padding:48px 20px;color:var(--muted)}
.pendente h2{color:var(--fg);margin-bottom:8px}
</style>`);

// 2) Cabeçalho: aba Usuários (admin) + caixa do usuário com Sair
must('<label class="switch edit-only">');
html = html.replace('<label class="switch edit-only"><input type="checkbox" id="viewClient"> Visão do cliente</label>',
  '<label class="switch edit-only"><input type="checkbox" id="viewClient"> Visão do cliente</label>\n  <div class="userbox" id="userbox" hidden><span id="userName"></span><button class="btn" id="btnSair">Sair</button></div>');
must('<div id="view-calibracao" hidden class="main"></div>');
must('const NAV=[{tab:"clientes",label:"Clientes"},');
html = html.replace('const NAV=[{tab:"clientes",label:"Clientes"},', 'const NAV=[{tab:"painel",label:"Meu painel",cls:"edit-only"},{tab:"tarefas",label:"Tarefas e prazos",cls:"edit-only"},{tab:"agenda",label:"Agenda",cls:"edit-only"},{tab:"perfil",label:"Meu perfil",cls:"edit-only"},{tab:"avisos",label:"Avisos",cls:"edit-only"},{tab:"clientes",label:"Clientes",cls:"area-clientes"},');
must('/*NAV_JURIDICO*/');
html = html.replace('{tab:"historico",label:"Base de acordos"}', '{tab:"historico",label:"Base de acordos",cls:"area-juridico"}');
html = html.replace('{grupo:"juridico",label:"Jurídico",cls:"edit-only",itens:[', '{grupo:"juridico",label:"Jurídico",cls:"edit-only grp-juridico",itens:[');
html = html.replace('{tab:"regras",label:"Regras de projeção"},{tab:"calibracao",label:"Calibração"}', '');
html = html.replace('/*NAV_JURIDICO*/', '{tab:"processos",label:"Processos e pastas",cls:"area-juridico"},{tab:"publicacoes",label:"Publicações",cls:"area-juridico controle-only"},{tab:"negociacoes",label:"Negociações",cls:"area-juridico"},');
// [espelho] ferramentas jurídicas em grupo próprio, fechado por padrão (menu mais curto)
html = html.replace('{tab:"historico",label:"Base de acordos",cls:"area-juridico"},]},', '{tab:"historico",label:"Base de acordos",cls:"area-juridico"}]},\n  {grupo:"juridico-ferr",label:"Ferramentas jurídicas",cls:"edit-only grp-juridico",fechadoPadrao:true,itens:[{tab:"revisional",label:"Revisional de contratos",cls:"area-juridico"},{tab:"superendividamento",label:"Superendividamento",cls:"area-superendividamento"},{tab:"pecas",label:"Modelos de peças",cls:"area-juridico"},{tab:"monitoramento",label:"Monitoramento",cls:"area-juridico"},{tab:"autenticador",label:"Autenticador (2FA)",cls:"area-juridico"},{tab:"conhecimento",label:"Base de conhecimento",cls:"area-juridico",hash:"#conhecimento/area:juridico",sel:()=>!window.PP_KB||["","juridico"].includes(window.PP_KB.area)}]},');
html = html.replace('const temAtivo=n.itens.some(ativo),fechado=!!fechados[n.grupo]&&!temAtivo;', 'const temAtivo=n.itens.some(ativo),fechado=(fechados[n.grupo]??!!n.fechadoPadrao)&&!temAtivo;');
html = html.replace('{tab:"painel",label:"Meu painel",cls:"edit-only"}', '{tab:"painel",label:"Hoje",cls:"edit-only"}');

// página do cliente: 7 pastas (Dossiê · Cadastro · Passivos · Jurídico · Negocial · Tarefas · Financeiro) em vez de 9 abas (consolidado do beta em 30/10)
{
  must('  const SUBS=[["resumo","Resumo"],');
  const ini = html.indexOf('  const SUBS=[["resumo","Resumo"],');
  const fimMarca = '  if(S.sub==="notas"){';
  const fim0 = html.indexOf(fimMarca, ini);
  const fim = html.indexOf('    m.append(sec);return;\n  }\n', fim0) + '    m.append(sec);return;\n  }\n'.length;
  const antigo = html.slice(ini, fim);
  const novo = `  const EQ=!readOnly();
  // pessoa física sem contrato de passivos (clientes vindos do ADVBox): ficha enxuta — Cadastro · Jurídico · Tarefas · Dossiê
  const PFS=EQ&&c.tipo_pessoa==="PF"&&!ks.length;
  const SUBS=EQ?(PFS?[["cliente","Cadastro"],["processos","Jurídico",cnt.processos],["tarefas","Tarefas",cnt.tarefas],["dossie","Dossiê"]]:[["dossie","Dossiê"],["cliente","Cadastro"],["acompanhamento","Acompanhamento PJ"],["passivos","Passivos",ks.length],["processos","Jurídico",cnt.processos],["negociacoes","Negocial",cnt.negociacoes],["tarefas","Tarefas",cnt.tarefas],...(PP.podeFinanceiro?[["financeiro","Financeiro"]]:[])])
    :[["resumo","Resumo"],["geral","Passivos"],["contratos","Contratos",ks.length],["reserva","Reserva de quitação"],["timeline","Andamento",cnt.timeline],["processos","Processos",cnt.processos]];
  if(EQ){const mapa={resumo:"dossie",timeline:"dossie",notas:"cliente",geral:"passivos",contratos:"passivos",reserva:"passivos"};if(mapa[S.sub]){if(["geral","contratos","reserva"].includes(S.sub))S.sub2=S.sub;S.sub=mapa[S.sub]}}
  if(EQ&&S.sub==="financeiro"&&!PP.podeFinanceiro)S.sub="dossie";
  if(!S.sub||!(SUBS.some(s=>s[0]===S.sub)||(EQ&&S.sub==="documentos")))S.sub=EQ?(PFS?"cliente":"dossie"):(MOD.resumo?"resumo":"geral");
  m.append(el("div",{class:"subtabs",role:"tablist"},SUBS.map(([k,l,n])=>el("button",{class:"subtab",role:"tab","aria-selected":String(S.sub===k||(k==="cliente"&&S.sub==="documentos")),onclick:()=>{S.sub=k;render()}},l,n!=null?el("span",{class:"cnt"},String(n)):null))));
  if(EQ&&S.sub==="documentos"){const host=el("div",{class:"main",style:"gap:14px"});m.append(host);if(window.PP_FICHA?.paginaDocumentos)window.PP_FICHA.paginaDocumentos(c,host);else host.append(el("div",{class:"note"},"Carregando…"));return}
  if(S.sub==="resumo"||S.sub==="dossie"||S.sub==="cliente"||S.sub==="financeiro"||(EQ&&S.sub==="acompanhamento")){
    const host=el("div",{class:"main",style:"gap:14px"});m.append(host);
    if(MOD.resumo)MOD.resumo(c,host,{ks,ativos,saldoTotal,saldoNeg,acordoTotal,reservaTotal});else{S.sub=EQ?"passivos":"geral";render();return}
    if(S.sub==="cliente"){
      const sec=el("section",{class:"card section edit-only"},el("div",{class:"section-h"},el("h2",{},"Notas internas"),el("button",{class:"btn sm",onclick:()=>openClientForm(c)},"Editar")));
      sec.append(c.notasInternas?el("div",{style:"white-space:pre-wrap"},c.notasInternas):el("div",{class:"note"},"Nenhuma nota interna. Prefira registrar no Dossiê (tipo “Informação do cliente”, fixada) — este campo é o legado."));
      const kn=ks.filter(k=>k.notas);if(kn.length)sec.append(el("h3",{style:"margin-top:8px"},"Notas por contrato"),el("ul",{style:"margin:0;padding-left:18px"},kn.map(k=>el("li",{},el("b",{},shortName(k)),": ",k.notas))));
      host.append(sec);
    }
    return;
  }
  let sub2=EQ&&S.sub==="passivos"?(S.sub2||"geral"):S.sub;
  if(EQ&&S.sub==="passivos")m.append(el("div",{class:"actions",style:"justify-content:flex-start;margin:-4px 0 10px"},...[["geral","Visão geral"],["contratos","Contratos"],["reserva","Reserva de quitação"]].map(([k,l])=>el("button",{class:"btn sm"+(sub2===k?" primary":""),onclick:()=>{S.sub2=k;render()}},l))));
  if(sub2==="contratos"){
    const sec=el("section",{class:"card section"},el("div",{class:"section-h"},el("h2",{},"Contratos"),el("span",{class:"note"},\`Projeção baseada em \${acordos.length} acordos reais do escritório · estágio conforme Res. CMN 4.966/2021 · provisão mínima conforme Res. BCB 352/2023\`)));
    if(!ks.length)sec.append(el("div",{class:"empty"},"Nenhum contrato cadastrado para este cliente."));
    else sec.append(el("div",{class:"contracts"},ks.map(k=>contractCard(k,projetar(k,R,acordos),R))));
    m.append(sec,disclaimer());return;
  }
  if(sub2==="reserva"){m.append(renderReserva(c,neg,fora,R,acumulada,alvoTotal,reservaTotal,mesesMax),disclaimer());return}
  if(S.sub==="timeline"){
    const host=el("section",{class:"card section"});m.append(host);
    if(MOD.timeline)MOD.timeline(c,host);else legacyTimeline(c,host);
    return;
  }
  if(S.sub==="processos"){
    if(window.PP_PROVIDENCIAS)m.append(window.PP_PROVIDENCIAS.secao(c));
    const host=el("section",{class:"card section"});m.append(host);
    if(MOD.processos)MOD.processos(c,host);else host.append(el("div",{class:"empty"},el("h3",{},"Processos"),el("div",{},"Disponível na versão do painel conectada ao banco de dados.")));
    return;
  }
  if(S.sub==="tarefas"){
    const host=el("section",{class:"card section"});m.append(host);
    if(MOD.tarefas)MOD.tarefas(c,host);else host.append(el("div",{class:"empty"},"Disponível na versão do painel conectada ao banco de dados."));
    return;
  }
  if(S.sub==="negociacoes"){
    const host=el("div",{class:"main",style:"gap:14px"});m.append(host);if(MOD.negociacoes)MOD.negociacoes(c,host);else host.append(el("div",{class:"empty"},"Módulo de negociações não carregado."));return;
  }
`;
  html = html.slice(0, ini) + novo + html.slice(fim);
  html = html.replace('negociacoes:"Negociações",notas:"Notas internas"}', 'negociacoes:"Negocial",notas:"Notas internas",dossie:"Dossiê",cliente:"Cadastro",passivos:"Passivos",financeiro:"Financeiro"}');
  console.log('[espelho] página do cliente reorganizada (', antigo.length, '→', novo.length, ')');
}
if(ESPELHO){ must('<title>Sistema interno — Neves Pádua Advocacia</title>'); html = html.replace('<title>Sistema interno — Neves Pádua Advocacia</title>','<title>ESPELHO (beta) — Neves Pádua Advocacia</title>'); html = html.replace('</style>', '.pp-espelho{position:fixed;left:0;right:0;top:0;z-index:60;background:#B8964A;color:#0C1F38;font:700 12px/22px var(--body);text-align:center;height:22px;padding:0 10px;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}body{padding-top:22px;--np-topo:22px}</style>',1); html = html.replace('<body', '<body data-espelho="1"',1); html = html.replace('</style>', '.espelho-only{display:none!important}</style>',1); html = html.replace('</body>', '<div class="pp-espelho">Espelho (beta) — ambiente de teste, dados copiados; nada aqui afeta o sistema real</div></body>'); }
must('const ICONES={');
html = html.replace('const ICONES={', 'const ICONES={atendimento:\'<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>\',');
must('/*NAV_GRUPOS*/');
// 06/11: Leads (CRM), Automações, Metas do mês e Conversas (WhatsApp) saem do menu — vão para o CRM separado (crm.nevespaduaadvocacia.com.br).
// Os módulos continuam no código e abrem por link direto (#leads, #automacoes, #comercial, #atendimento) até a migração terminar.
html = html.replace('/*NAV_GRUPOS*/', '{grupo:"comercial",label:"Comercial",cls:"edit-only area-comercial",itens:[{tab:"conhecimento",label:"Base de conhecimento",cls:"area-comercial",hash:"#conhecimento/area:comercial",sel:()=>window.PP_KB?.area==="comercial"}]},{grupo:"marketing",label:"Marketing",cls:"edit-only area-marketing",itens:[{tab:"marketing",label:"Pautas de conteúdo",cls:"area-marketing"},{tab:"conhecimento",label:"Base de conhecimento",cls:"area-marketing",hash:"#conhecimento/area:marketing",sel:()=>window.PP_KB?.area==="marketing"}]},{grupo:"financeiro",label:"Financeiro",cls:"edit-only area-financeiro",itens:[{tab:"fin-visao",label:"Visão geral",cls:"area-financeiro"},{tab:"fin-regua",label:"Régua de cobrança",cls:"area-financeiro"},{tab:"fin-retornos",label:"Cobranças e retornos",cls:"area-financeiro"},{tab:"fin-recuperacao",label:"Recuperação",cls:"area-financeiro"},{tab:"financeiro",label:"Cobranças (Asaas) · lista",cls:"area-financeiro"},{tab:"faturamento",label:"Contratos e faturamento",cls:"area-financeiro"},{tab:"estoque",label:"Estoque",cls:"area-financeiro"},{tab:"inventario",label:"Inventário",cls:"area-financeiro"},{tab:"conhecimento",label:"Base de conhecimento",cls:"area-financeiro",hash:"#conhecimento/area:financeiro",sel:()=>window.PP_KB?.area==="financeiro"}]},{grupo:"equipe",label:"Equipe",cls:"edit-only area-equipe",itens:[{tab:"equipe",alt:["usuarios"],label:"Pessoas e acessos",cls:"area-equipe"},{tab:"horas",label:"Horas",cls:"area-equipe"},{tab:"relatorios",label:"Relatórios",cls:"np-v3-only area-equipe"},{tab:"ponto",label:"Ponto (gestão)",cls:"area-equipe"},{tab:"requisicoes",label:"Requisições (gestão)",cls:"area-equipe"}]},{grupo:"gestao",label:"Gestão",cls:"edit-only gestao-only",itens:[{tab:"visao",label:"Visão geral",cls:"admin-only"},{tab:"growth",label:"Growth",cls:"area-growth"},{tab:"espelho",label:"Espelho (beta)",cls:"admin-only espelho-only"},{tab:"importar-advbox",label:"Importar do ADVBox",cls:"admin-only"},{tab:"config-gestao",label:"Configurações",cls:"area-equipe"}]}');
// hubs: Jurídico e Financeiro viram um item só no menu, com abas internas (passivos/hubs.js) (consolidado do beta em 30/10)
{
  const reJur = /\{grupo:"juridico",label:"Jurídico",cls:"edit-only grp-juridico",itens:\[[^\]]*\]\},/;
  if(!reJur.test(html)) throw new Error('grupo juridico não encontrado');
  html = html.replace(reJur, '{tab:"processos",tabs:["processos","publicacoes","negociacoes","historico"],label:"Jurídico",cls:"edit-only grp-juridico area-juridico"},');
  const reFin = /\{grupo:"financeiro",label:"Financeiro",cls:"edit-only area-financeiro",itens:\[[^\]]*\]\},/;
  if(!reFin.test(html)) throw new Error('grupo financeiro não encontrado');
  html = html.replace(reFin, '{tab:"financeiro",tabs:["financeiro","faturamento","estoque","inventario"],label:"Financeiro",cls:"edit-only area-financeiro"},');
  must('const ativo=i=>S.tab===i.tab&&(!i.sel||i.sel());');
  html = html.replace('const ativo=i=>S.tab===i.tab&&(!i.sel||i.sel());', 'const ativo=i=>(i.tabs?i.tabs.includes(S.tab):(S.tab===i.tab||(i.alt||[]).includes(S.tab)))&&(!i.sel||i.sel());');
  // hubs (Jurídico, Financeiro) se apresentam como cabeçalho de área, não como subitem do grupo anterior
  must('if(n.tab){nav.append(itemNav(n,ativo(n)));continue}');
  html = html.replace('if(n.tab){nav.append(itemNav(n,ativo(n)));continue}', 'if(n.tab&&n.tabs){const on=ativo(n);nav.append(el("div",{class:"grp hub "+(n.cls||"")+(on?" ativo":"")},el("button",{class:"grp-h",type:"button",onclick:()=>{S.tab=n.tab;S.sel=null;location.hash="#"+n.tab;render()}},el("span",{},n.label),el("i",{class:"chev",style:"transform:rotate(-90deg)"}))));continue}if(n.tab){nav.append(itemNav(n,ativo(n)));continue}');
  must('</style>');
  html = html.replace('</style>', '.grp.hub .grp-h{cursor:pointer}.grp.hub.ativo .grp-h span{color:var(--gold)}</style>');
}
html = html.replace('<div id="view-calibracao" hidden class="main"></div>', '<div id="view-calibracao" hidden class="main"></div>\n  <div id="view-acompanhamento" hidden class="main"></div>\n  <div id="view-painel" hidden class="main"></div>\n  <div id="view-atendimento" hidden class="main"></div>\n  <div id="view-espelho" hidden class="main"></div>\n  <div id="view-automacoes" hidden class="main"></div>\n  <div id="view-processos" hidden class="main"></div>\n  <div id="view-superendividamento" hidden class="main"></div>\n  <div id="view-growth" hidden class="main"></div>\n  <div id="view-visao" hidden class="main"></div>\n  <div id="view-feriados" hidden class="main"></div>\n  <div id="view-relatorios" hidden class="main"></div>\n  <div id="view-agenda" hidden class="main"></div>\n  <div id="view-usuarios" hidden class="main"></div>\n  <div id="view-tarefas" hidden class="main"></div>\n  <div id="view-horas" hidden class="main"></div>\n  <div id="view-equipe" hidden class="main"></div>\n  <div id="view-negociacoes" hidden class="main"></div>\n  <div id="view-monitoramento" hidden class="main"></div>\n  <div id="view-publicacoes" hidden class="main"></div>\n  <div id="view-conhecimento" hidden class="main"></div>\n  <div id="view-autenticador" hidden class="main"></div>\n  <div id="view-marketing" hidden class="main"></div>\n  <div id="view-comercial" hidden class="main"></div>\n  <div id="view-leads" hidden class="main"></div>\n  <div id="view-revisional" hidden class="main"></div>\n  <div id="view-pecas" hidden class="main"></div>\n  <div id="view-financeiro" hidden class="main"></div>\n  <div id="view-fin-visao" hidden class="main"></div>\n  <div id="view-fin-regua" hidden class="main"></div>\n  <div id="view-fin-retornos" hidden class="main"></div>\n  <div id="view-fin-recuperacao" hidden class="main"></div>\n  <div id="view-faturamento" hidden class="main"></div>\n  <div id="view-ferramentas" hidden class="main"></div>\n  <div id="view-mkt-producao" hidden class="main"></div>\n  <div id="view-mkt-automacoes" hidden class="main"></div>\n  <div id="view-importar-advbox" hidden class="main"></div>\n  <div id="view-perfil" hidden class="main"></div>\n  <div id="view-avisos" hidden class="main"></div>\n  <div id="view-ponto" hidden class="main"></div>\n  <div id="view-requisicoes" hidden class="main"></div>\n  <div id="view-config-gestao" hidden class="main"></div>\n  <div id="view-estoque" hidden class="main"></div>\n  <div id="view-inventario" hidden class="main"></div>');

// 3) Tela de login (antes de tudo) + runtime
must('<script>');
if(modo==='token'){
html = html.replace('<script>', `<div class="login" id="login"><div class="card"><div class="eyebrow">Neves Pádua Advocacia</div><h1>Área do cliente</h1><div class="note" id="l-msg">Carregando a sua posição…</div></div></div>
<!-- 26/11: a biblioteca do Supabase vem de uma cópia junto do sistema, em versão fixa (antes: jsDelivr, sem versão). O CDN fica só como reserva. -->
<script src="../vendor/supabase-js-2.119.2.umd.js"></script>
<script>window.supabase||document.write('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.min.js"><\\/script>')</script>
<script>
/* ---------- Runtime por token: sem login. Os dados vêm de painel_por_token(t) (só o publicado para o cliente). ---------- */
const REAL = window.supabase.createClient(${JSON.stringify(SUPABASE_URL)}, ${JSON.stringify(SUPABASE_KEY)});
const PP = {perfil:null, listeners:{}, cache:{}};
const equipe = ()=>false;
let DADOS = null;
/* SB falso com a mesma interface de consulta usada pelo módulo da carteira (from/select/eq/in/order) */
const TAB = {entradas_timeline:()=>DADOS.entradas_timeline, processos:()=>DADOS.processos, andamentos:()=>DADOS.andamentos, anexos:()=>[], colaboradores:()=>[], perfis:()=>[], acordos:()=>DADOS.acordos, contatos:()=>[], bens:()=>[], documentos:()=>DADOS.documentos||[]};
function consulta(t){const f=[];const o={select(){return o},eq(k,v){f.push(r=>r[k]===v);return o},in(k,vs){f.push(r=>vs.includes(r[k]));return o},order(){return o},maybeSingle(){o._s=true;return o},single(){o._s=true;return o},
  then(res){const d=(TAB[t]?TAB[t]():[]).filter(r=>f.every(x=>x(r)));res({data:o._s?(d[0]||null):d,error:null})}};return o}
const SB = {from:consulta, channel:()=>({on(){return this},subscribe(){}}), storage:{from:()=>({createSignedUrl:async()=>({data:null,error:new Error("indisponível")})})}, auth:{signOut:async()=>{}}};
const refs = ()=>(DADOS.referencias||[]).filter(r=>r.desc!=null).map(r=>({id:r.id,credor:r.credor,grupo:r.grupo,forma:r.forma,status:r.status,data:r.data,divida:1,valorAcordo:1-Number(r.desc)}));
window.__PP_RUNTIME={use:async(n)=>{
  if(n==="db")return {
    doc:(p)=>({onSnapshot:(cb)=>{if(p==="config/regras")cb({exists:!!DADOS.regras,data:()=>DADOS.regras})},set:async()=>{},update:async()=>{},delete:async()=>{}}),
    collection:(col)=>({onSnapshot:(cb)=>{
      const rows=col==="clientes"?[{id:DADOS.cliente.id,...DADOS.cliente.dados,...(DADOS.ficha||{})}]:col==="contratos"?DADOS.contratos.map(k=>({id:k.id,...k.dados})):col==="historico"?refs():[];
      cb({docs:rows.map(r=>({id:r.id,data:()=>r}))})},add:async()=>{throw new Error("somente leitura")}})
  };
  if(n==="user")return {can:async()=>false,id:async()=>null};
  return null;
}};
window.__PP_LOGIN = (async()=>{
  const t=new URLSearchParams(location.search).get("t");
  const falha=(m)=>{document.querySelector("#l-msg").textContent=m;return new Promise(()=>{})};
  if(!t)return falha("Este link está incompleto. Peça ao escritório o link de acesso.");
  const {data,error}=await REAL.rpc("painel_por_token",{t});
  if(error||!data)return falha("Link inválido ou revogado. Peça ao escritório um link novo.");
  DADOS=data;REAL.rpc("registrar_acesso_token",{t}).then(()=>{},()=>{});
  PP.perfil={papel:"cliente",cliente_id:data.cliente.id};
  document.body.classList.add("modo-cliente","nao-admin");S.clientView=true;S.sel=data.cliente.id;S.tab="clientes";
  document.querySelector("#login").hidden=true;
  const ub=document.querySelector("#userbox");ub.hidden=false;ub.replaceChildren(document.createTextNode("Acesso por link · posição de "+new Date(data.gerado_em).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})));
  const h=(location.hash||"").slice(1);if(["reserva","timeline","processos","contratos"].includes(h))S.sub=h;
})();
</script>
<script>`);
} else {
html = html.replace('<script>', `<div class="login" id="login">
  <div class="card">
    <img class="logo" src="passivos/img/logo-escura.png" alt="">
    <div class="eyebrow">Sistema interno</div>
    <h1>Neves Pádua Advocacia</h1>
    <div class="sub">Painel interno do escritório.</div>
    <div class="f"><label for="l-email">E-mail</label><input id="l-email" type="email" autocomplete="username" placeholder="voce@empresa.com.br"></div>
    <div class="f"><label for="l-senha">Senha</label><input id="l-senha" type="password" autocomplete="current-password"></div>
    <div class="err" id="l-err"></div>
    <button class="btn primary" id="l-btn"><span class="seta"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>Entrar</button>
    <div class="note">Acesso restrito à equipe do escritório e aos clientes convidados. Esqueceu a senha? Fale com o escritório.</div>
  </div>
</div>
<div class="login np-abrindo" id="np-abrindo" role="status" aria-live="polite" hidden>
  <div class="card">
    <img class="logo" src="passivos/img/logo-escura.png" alt="">
    <div class="eyebrow">Sistema interno</div>
    <div class="np-abrindo-l"><span class="np-abrindo-g" aria-hidden="true"></span><span id="np-abrindo-t">Abrindo o sistema…</span></div>
    <div class="note" id="np-abrindo-m"></div>
    <button class="btn primary" id="np-abrindo-b" type="button" hidden>Tentar de novo</button>
  </div>
</div>
<script>/* quem já tem sessão guardada vê a tela de abertura, não o formulário de login piscando */
(function(){try{if(localStorage.getItem(${JSON.stringify('sb-'+new URL(SUPABASE_URL).hostname.split('.')[0]+'-auth-token')})&&!/access_token=|error=|error_code=/.test(location.hash)){document.getElementById("np-abrindo").hidden=false;document.getElementById("login").hidden=true}}catch(_){}})();
</script>
<!-- 26/11: a biblioteca do Supabase vem de uma cópia junto do sistema, em versão fixa (antes: jsDelivr, sem versão). O CDN fica só como reserva. -->
<script src="vendor/supabase-js-2.119.2.umd.js"></script>
<script>window.supabase||document.write('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.min.js"><\\/script>')</script>
<script>
/* ---------- Runtime Supabase: mesma interface do banco do protótipo (doc/collection/onSnapshot) ---------- */
/* 29/11: link do e-mail (convite ou nova senha). Lido antes do Supabase limpar o endereço: depois de entrar, a pessoa cria a senha. */
const NP_LINK=(()=>{try{const h=new URLSearchParams(location.hash.replace(/^#/,""));if(h.get("error_code")||h.get("error"))return {erro:h.get("error_code")||h.get("error")};const t=h.get("access_token")&&h.get("type");return t?{tipo:t}:null}catch(_){return null}})();
/* 10/12 (fluidez): conta as consultas de LEITURA em curso (REST GET/HEAD e rpc), do pedido até a resposta ser lida. O redesenho da
   tela usa esse número para juntar numa passada os redesenhos pedidos por consultas que terminam quase juntas ("juntar passadas",
   em casca.js). Nenhuma consulta é alterada, atrasada ou repetida: só se conta quando começa e quando termina. */
const NP_REDE={n:0,aoMudar:null};
const npFetch=(u,o)=>{let conta=false,cabeca=false;try{const url=typeof u==="string"?u:(u&&u.url)||"";const m=String((o&&o.method)||(u&&u.method)||"GET").toUpperCase();cabeca=m==="HEAD";conta=url.includes("/rest/v1/")&&(m==="GET"||cabeca||url.includes("/rest/v1/rpc/"))}catch(_){}
  if(!conta)return fetch(u,o);
  NP_REDE.n++;let feito=false;const fim=()=>{if(feito)return;feito=true;NP_REDE.n=Math.max(0,NP_REDE.n-1);try{NP_REDE.aoMudar&&NP_REDE.aoMudar()}catch(_){}};
  return fetch(u,o).then(r=>{if(cabeca){fim();return r}
    try{for(const k of ["text","json","blob","arrayBuffer"]){const f=r[k].bind(r);r[k]=()=>f().then(x=>{fim();return x},e=>{fim();throw e})}}catch(_){fim()}
    setTimeout(fim,8000);return r},e=>{fim();throw e})};
const SB = window.supabase.createClient(${JSON.stringify(SUPABASE_URL)}, ${JSON.stringify(SUPABASE_KEY)}, {global:{fetch:npFetch}});
/* A API devolve no máximo 1000 linhas por chamada. npTodas percorre as páginas até o fim; "montar" devolve a consulta já ordenada
   (a ordenação precisa ser estável: termine com um desempate único, em geral .order("id")). */
window.npTodas=async(montar)=>{const out=[];for(let i=0;i<100;i++){const {data,error}=await montar().range(i*1000,i*1000+999);if(error)return {data:null,error};out.push(...(data||[]));if((data||[]).length<1000)break}return {data:out,error:null}};
const SB_URL = ${JSON.stringify(SUPABASE_URL)}, SB_KEY = ${JSON.stringify(SUPABASE_KEY)};
const PP = {perfil:null, listeners:{}, cache:{}};
const TABELAS = {clientes:"clientes", contratos:"contratos", historico:"historico"};
const NOTA_CAMPO = {clientes:"notasInternas", contratos:"notas"};
const FICHA_COLS = ["nome","ativo","endereco","representante","representante_cpf","representante_qualificacao","cpf_titular","tipo_pessoa","nome_fantasia","cidade","uf","segmento","faturamento_mensal","funcionarios","historia","situacao_atual","origem","closer","data_fechamento","data_onboarding","plano","status","negativado","usa_maquininha","tem_consorcio","outros_cnpjs","assuntos_interesse","disponibilidade","observacoes_onboarding","proxima_reuniao","created_at","updated_at","estagio_registrado","etapa_fluxo","tem_divida_atraso","adimplente","possui_processos","projeto_reserva","regua","servico","tipos_dividas","responsavel_onboarding_id","notion_url","direcionamento","direcionamento_em","registrato_ok"];
const equipe = ()=>PP.perfil && (PP.perfil.papel==="admin"||PP.perfil.papel==="colaborador");

async function carregar(col){
  /* 25/11 (decisão das sócias): só a gestão consulta a Base de acordos. A equipe continua projetando descontos pela visão
     anônima "referencias" (credor, forma, desconto) — a mesma que o cliente usa — e alimenta a base ao concluir um acordo. */
  if(col==="historico" && PP.perfil?.papel!=="admin"){
    const {data,error}=await SB.from("referencias").select("*");
    if(error) throw error;
    // formato compatível com referencias(): divida/valorAcordo sintéticos a partir do desconto
    return data.filter(r=>r.desc!=null).map(r=>({id:r.id,credor:r.credor,grupo:r.grupo,forma:r.forma,status:r.status,data:r.data,divida:1,valorAcordo:1-Number(r.desc)}));
  }
  const {data,error}=await npTodas(()=>SB.from(TABELAS[col]).select("*").order("id"));
  if(error) throw error;
  let notas={};
  if(NOTA_CAMPO[col] && equipe()){
    const {data:ns}=await SB.from("notas_internas").select("id,texto");
    for(const n of (ns||[])) notas[n.id]=n.texto;
  }
  return data.map(r=>{const d={id:r.id,...r.dados};
    if(col==="clientes"){for(const [k,v] of Object.entries(r)){if(!["id","dados","token","acesso_por_token","created_by","updated_by"].includes(k)&&v!=null)d[k]=v}} // colunas da ficha (0008)
    if(col==="contratos"&&r.pasta_numero!=null)d.pasta_numero=r.pasta_numero; // [espelho] pasta do contrato (beta 0005)
    if(NOTA_CAMPO[col]){const n=notas[(col==="clientes"?"cliente:":"contrato:")+r.id];if(n!=null)d[NOTA_CAMPO[col]]=n}return d});
}
async function notificar(col){
  try{const rows=await carregar(col);PP.cache[col]=rows;for(const cb of (PP.listeners[col]||[]))cb({docs:rows.map(r=>({id:r.id,data:()=>r}))})}
  catch(e){console.warn("carregar",col,e);toast("Falha ao carregar "+col)}
}
async function notificarRegras(){
  const {data,error}=await SB.from("regras").select("dados").eq("id","regras").maybeSingle();
  if(error){console.warn(error);return}
  for(const cb of (PP.listeners.regras||[]))cb({exists:!!data,data:()=>data?data.dados:null});
}
function parseRef(p){const [col,id]=p.split("/");return {col,id}}
async function gravar(col,id,doc,{merge=false}={}){
  if(col==="config"){const {error}=await SB.from("regras").upsert({id:"regras",dados:doc});if(error)throw error;return}
  const d={...doc};delete d.id;
  const notaCampo=NOTA_CAMPO[col];let nota=null;
  if(notaCampo){nota=d[notaCampo]??"";delete d[notaCampo]}
  // correção 15/11 (homologação): clientes.nome é COLUNA GERADA (generated always as dados->>'nome'); o nome só pode ir no jsonb.
  // Antes, nome era apagado do jsonb por estar em FICHA_COLS e o cliente nascia sem nome (coluna gerada nula; gatilhos de tarefas
  // sem o nome). Agora: nome aparado fica em dados.nome (a Ficha cadastral já grava assim); nunca enviar a coluna nome (o banco recusa).
  // Nome vazio é recusado antes de qualquer leitura quando vem explícito (set, ou merge com a chave nome). Demais FICHA_COLS ficam fora do jsonb.
  const explicitoNome=col==="clientes"&&(!merge||Object.prototype.hasOwnProperty.call(doc,"nome"));
  if(explicitoNome&&!String(doc.nome??"").trim())throw new Error("Informe o nome do cliente");
  // clientes: o formulário "Editar cliente" só conhece parte do jsonb (nome, cnpj, responsável, reserva, timeline); a Ficha cadastral e o ciclo
  // (0092) guardam outras chaves ali (grupo, ciclo_concluido_em/resumo/por…). Por isso, para clientes, até o set() parte do jsonb ATUAL e só
  // sobrepõe os campos enviados — nada que o formulário não mostra é apagado. Se a leitura do cadastro atual falhar, nada é gravado.
  if(merge||col==="clientes"){const {data:cur,error:eCur}=await SB.from(TABELAS[col]).select("dados").eq("id",id).maybeSingle();
    if(eCur&&col==="clientes")throw new Error("Não foi possível carregar o cadastro atual do cliente; nada foi gravado. Tente de novo.");
    Object.assign(d,{...(cur?cur.dados:{}),...d})}
  if(col==="clientes"){const nomeCliente=String(d.nome??"").trim()||null;for(const k of FICHA_COLS){if(k!=="nome")delete d[k]}if(nomeCliente)d.nome=nomeCliente;else delete d.nome}
  const row={id,dados:d};if(col==="contratos")row.cliente_id=d.clienteId;
  // coluna cnpj acompanha o formulário só quando o CNPJ vem no pedido (apagar o CNPJ limpa a coluna, como na Ficha cadastral)
  if(col==="clientes"&&Object.prototype.hasOwnProperty.call(doc,"cnpj"))row.cnpj=String(doc.cnpj??"").trim()||null;
  if(col==="historico"&&PP.perfil?.papel!=="admin"){const {error}=await SB.from("historico").insert(row);if(error)throw error;return} // quem não é da gestão só inclui (sem ler nem alterar)
  const {error}=await SB.from(TABELAS[col]).upsert(row);if(error)throw error;
  if(notaCampo && !merge){
    const nid=(col==="clientes"?"cliente:":"contrato:")+id;
    const {error:e2}=await SB.from("notas_internas").upsert({id:nid,cliente_id:col==="clientes"?id:d.clienteId,contrato_id:col==="contratos"?id:null,texto:nota||""});
    if(e2)throw e2;
  }
}
const novoId=(col)=>col.slice(0,3)+"-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
window.__PP_RUNTIME={use:async(n)=>{
  if(n==="db")return {
    doc:(p)=>{const {col,id}=parseRef(p);return {
      onSnapshot:(cb)=>{if(col==="config"){(PP.listeners.regras??=[]).push(cb);notificarRegras()}},
      set:async(doc)=>{await gravar(col,id,doc);await notificar(col)},
      update:async(partial)=>{await gravar(col,id,partial,{merge:true});await notificar(col)},
      delete:async()=>{const {error}=await SB.from(col==="config"?"regras":TABELAS[col]).delete().eq("id",id);if(error)throw error;await notificar(col)}
    }},
    collection:(col)=>({
      onSnapshot:(cb)=>{(PP.listeners[col]??=[]).push(cb);notificar(col)},
      add:async(doc)=>{const id=novoId(col);await gravar(col,id,doc);await notificar(col);return {id}}
    })
  };
  if(n==="user")return {can:async()=>equipe(),id:async()=>PP.perfil?.id||null};
  return null;
}};
/* tempo real: quando algo muda no banco, recarrega a coleção afetada.
   27/11: com freio. Uma rotina que regrava centenas de clientes de uma vez disparava um recarregamento da lista inteira POR LINHA
   (medido em produção: 77 downloads simultâneos de 751 kB, 5 a 6 s cada). Agora os avisos seguidos viram UM recarregamento:
   espera 1,2 s de silêncio (no máximo 5 s desde o primeiro aviso), nunca roda dois ao mesmo tempo e, com a aba em segundo plano,
   só recarrega quando a pessoa volta para ela. As gravações feitas pela própria pessoa continuam recarregando na hora (notificar). */
const RT={t:{},desde:{},rodando:{},pendente:{}};
function notificarRT(col){
  if(!col)return;
  if(document.hidden){RT.pendente[col]=true;return}
  const agora=Date.now();RT.desde[col]??=agora;clearTimeout(RT.t[col]);
  const espera=Math.max(0,Math.min(1200,RT.desde[col]+5000-agora));
  RT.t[col]=setTimeout(async()=>{
    if(RT.rodando[col]){RT.t[col]=setTimeout(()=>notificarRT(col),600);return}
    delete RT.desde[col];RT.rodando[col]=true;
    try{await notificar(col)}finally{RT.rodando[col]=false}
  },espera);
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)return;for(const col of Object.keys(RT.pendente)){delete RT.pendente[col];notificarRT(col)}});
function ligarTempoReal(){
  const mapa={clientes:"clientes",contratos:"contratos",historico:"historico",notas_internas:null,regras:"regras",perfis:"perfis"};
  const ch=SB.channel("painel");
  for(const t of Object.keys(mapa)){
    ch.on("postgres_changes",{event:"*",schema:"public",table:t},()=>{
      if(t==="regras")notificarRegras();
      else if(t==="notas_internas"){notificarRT("clientes");notificarRT("contratos")}
      else if(t==="perfis"){if(typeof renderUsuarios==="function"&&S.tab==="usuarios")renderUsuarios()}
      else notificarRT(mapa[t]);
    });
  }
  ch.subscribe();
}
/* ---------- Abertura do sistema (09/12) ----------
   Às vezes o sistema ficava parado na Carteira vazia ("Conectando ao banco de dados…"): um dos arquivos do sistema (ou a
   consulta do perfil) ficava sem resposta e nada avisava. Agora: tela de abertura enquanto carrega; cada etapa concluída
   conta como avanço; 15 s sem avanço com a aba visível = uma nova tentativa automática (recarrega a página, no máximo uma
   vez a cada 2 min); se repetir, mensagem clara com o botão "Tentar de novo". */
const NP_BOOT=(()=>{
  const q=id=>document.getElementById(id);
  const B={ativo:false,pronto:false,loginOk:false,parado:false,ini:Date.now(),ult:Date.now(),t:null};
  const msg=t=>{const m=q("np-abrindo-m");if(m)m.textContent=t||""};
  const botao=v=>{const b=q("np-abrindo-b");if(b)b.hidden=!v};
  B.mostrar=()=>{const c=q("np-abrindo");if(!c||B.pronto)return;c.hidden=false;if(B.ativo)return;B.ativo=true;B.parado=false;B.ini=B.ult=Date.now();msg("");botao(false);titulo("Abrindo o sistema…",true);clearInterval(B.t);B.t=setInterval(B.vigia,200)};
  B.fechar=()=>{B.ativo=false;clearInterval(B.t);const c=q("np-abrindo");if(c)c.hidden=true};
  const titulo=(t,gira)=>{const e=q("np-abrindo-t");if(e)e.textContent=t;const g=document.querySelector("#np-abrindo .np-abrindo-g");if(g)g.hidden=!gira};
  B.passo=()=>{B.ult=Date.now();if(B.parado){B.parado=false;msg("");botao(false);titulo("Abrindo o sistema…",true)}};
  B.falha=t=>{B.parado=true;titulo("O sistema não abriu",false);msg(t);botao(true)};
  B.concluir=()=>{B.pronto=true;B.fechar();try{sessionStorage.removeItem("np-abrir-de-novo")}catch(_){}};
  B.vigia=()=>{
    if(!B.ativo)return;
    let banco=false;try{banco=S.dbStatus!=="pending"}catch(_){}
    if(B.loginOk&&banco){B.concluir();return}
    if(document.visibilityState!=="visible"){B.ult=Date.now();return}
    if(B.parado)return;
    if(Date.now()-B.ult>15000){
      let ja=0,grava=true;try{ja=+sessionStorage.getItem("np-abrir-de-novo")||0;if(Date.now()-ja>120000)sessionStorage.setItem("np-abrir-de-novo",String(Date.now()))}catch(_){grava=false}
      if(grava&&Date.now()-ja>120000){location.reload();return}
      B.falha("Não foi possível terminar de abrir o sistema. A conexão pode estar instável.");
    }else if(Date.now()-B.ini>6000)msg("A conexão está lenta. Aguarde mais um pouco…");
  };
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")B.ult=Date.now()});
  const bt=q("np-abrindo-b");if(bt)bt.onclick=()=>location.reload();
  const cx=q("np-abrindo");if(cx&&!cx.hidden){cx.hidden=true;B.mostrar()}
  return B;
})();
/* perfil com prazo e nova tentativa: null = a pessoa não tem perfil; false = não deu para consultar (não é "acesso em análise") */
async function npLerPerfil(uid){
  for(let i=0;i<3;i++){
    const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),i?15000:10000);
    try{const {data,error}=await SB.from("perfis").select("*").eq("id",uid).abortSignal(ctl.signal).maybeSingle();if(!error){NP_BOOT.passo();return data||null}console.warn("perfil: tentativa "+(i+1)+" falhou:",error.message)}
    catch(e){console.warn("perfil: tentativa "+(i+1)+" falhou:",e&&e.message)}
    finally{clearTimeout(t)}
    await new Promise(r=>setTimeout(r,600*(i+1)));
  }
  return false;
}
/* ---------- Login e perfil ---------- */
window.__PP_LOGIN = new Promise(resolve=>{
  const show=(v)=>{document.querySelector("#login").hidden=!v};
  async function entrar(){
    const email=document.querySelector("#l-email").value.trim(), senha=document.querySelector("#l-senha").value;
    document.querySelector("#l-err").textContent="";
    const {error}=await SB.auth.signInWithPassword({email,password:senha});
    if(error){document.querySelector("#l-err").textContent="E-mail ou senha incorretos.";return}
  }
  document.querySelector("#l-btn").onclick=entrar;
  document.querySelector("#l-senha").onkeydown=e=>{if(e.key==="Enter")entrar()};
  document.querySelector("#btnSair").onclick=async()=>{await SB.auth.signOut();location.reload()};
  let iniciado=false;
  if(NP_LINK&&NP_LINK.erro){const m=document.querySelector("#l-err");if(m)m.textContent=/expired|otp/i.test(NP_LINK.erro)?"O link do e-mail venceu ou já foi usado. Peça ao escritório um novo convite ou um novo link de senha.":"Não foi possível usar o link do e-mail. Peça um novo ao escritório.";try{history.replaceState(null,"",location.pathname)}catch(_){}}
  function npCriarSenha(tipo){
    if(document.querySelector("#np-senha"))return;
    const box=document.createElement("div");box.id="np-senha";box.setAttribute("role","dialog");box.setAttribute("aria-modal","true");box.setAttribute("aria-labelledby","np-senha-t");
    box.style.cssText="position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:16px;background:rgba(20,22,24,.55)";
    box.innerHTML='<form class="card" style="width:min(420px,100%);padding:24px;display:flex;flex-direction:column;gap:12px;background:var(--surface,#fff)"><h2 id="np-senha-t" style="margin:0"></h2><p class="note" style="margin:0"></p><label style="display:flex;flex-direction:column;gap:4px">Senha<input type="password" autocomplete="new-password" minlength="8" required></label><label style="display:flex;flex-direction:column;gap:4px">Repita a senha<input type="password" autocomplete="new-password" minlength="8" required></label><div class="err" role="alert" style="color:var(--crit,#A23B3B);min-height:1.2em"></div><button type="submit" class="btn primary">Salvar senha</button></form>';
    box.querySelector("h2").textContent=tipo==="recovery"?"Crie a nova senha":"Bem-vindo(a)! Crie sua senha";
    box.querySelector("p").textContent="Use pelo menos 8 caracteres. Das próximas vezes, entre com o seu e-mail e esta senha.";
    const [s1,s2]=box.querySelectorAll("input"),err=box.querySelector(".err"),bt=box.querySelector("button");
    box.querySelector("form").onsubmit=async(e)=>{e.preventDefault();err.textContent="";
      if(s1.value.length<8){err.textContent="A senha precisa ter pelo menos 8 caracteres.";s1.focus();return}
      if(s1.value!==s2.value){err.textContent="As duas senhas não são iguais.";s2.focus();return}
      bt.disabled=true;bt.textContent="Salvando…";const {error}=await SB.auth.updateUser({password:s1.value});
      if(error){bt.disabled=false;bt.textContent="Salvar senha";err.textContent=/different|same/i.test(error.message)?"Escolha uma senha diferente da anterior.":/weak|short|characters/i.test(error.message)?"Senha fraca: use mais caracteres, misturando letras e números.":"Não foi possível salvar: "+error.message;return}
      box.remove();try{toast("Senha criada")}catch(_){}};
    document.body.append(box);setTimeout(()=>s1.focus(),50);
  }
  SB.auth.onAuthStateChange(async(ev,session)=>{
    if(ev==="PASSWORD_RECOVERY")npCriarSenha("recovery");
    if(!session){NP_BOOT.fechar();show(true);return}
    if(iniciado)return;iniciado=true;
    show(false);NP_BOOT.mostrar();NP_BOOT.passo();
    if(NP_LINK&&(NP_LINK.tipo==="invite"||NP_LINK.tipo==="recovery"||NP_LINK.tipo==="signup"))npCriarSenha(NP_LINK.tipo);
    const perfil=await npLerPerfil(session.user.id);
    if(perfil===false){iniciado=false;NP_BOOT.falha("Não foi possível falar com o banco de dados. Confira a conexão e tente de novo.");return}
    /* 23/12 (sócia, banco 0162): a Controladoria (Equipe e gestão › Responsáveis por área) carrega os poderes de gerir as horas e tratar publicações. O banco responde se a pessoa a ocupa; sem a função, ou em falha, vale "não". Leitura (GET), feita ANTES de PP.perfil existir: quem espera por PP.perfil encontra tudo pronto. */
    let npCtl=false;if(perfil&&perfil.papel==="colaborador"){try{const rc=await SB.rpc("sou_controladoria",{},{get:true});npCtl=!!rc&&rc.data===true}catch(_){}}
    PP.controladoria=npCtl;
    PP.perfil=perfil||{id:session.user.id,papel:"pendente"};
    document.querySelector("#userbox").hidden=false;document.querySelector("#userName").textContent=perfil?.nome||session.user.email;
    show(false);
    if(PP.perfil.papel==="pendente"){
      NP_BOOT.concluir();
      document.body.classList.add("modo-cliente");
      document.querySelector("#main").innerHTML='<div class="card pendente"><h2>Acesso em análise</h2><div>Seu usuário foi criado, mas ainda não recebeu um perfil. Peça ao administrador do escritório para liberar o acesso.</div></div>';
      document.querySelector("#clientList").innerHTML="";
      return; // não resolve: nada carrega
    }
    if(PP.perfil.papel==="cliente"){document.body.classList.add("modo-cliente");S.clientView=true;S.sel=PP.perfil.cliente_id;S.tab="clientes"}
    if(PP.perfil.papel!=="admin")document.body.classList.add("nao-admin");
    PP.podeGrowth=PP.perfil.papel==="admin"||(PP.perfil.acessos||[]).includes("growth");if(!PP.podeGrowth)document.body.classList.add("sem-growth");
    PP.podeFinanceiro=PP.perfil.papel==="admin"||(PP.perfil.acessos||[]).includes("financeiro");if(!PP.podeFinanceiro)document.body.classList.add("sem-financeiro");
    PP.AREAS=["clientes","juridico","comercial","marketing","financeiro","equipe","growth","atendimento","superendividamento"];PP.TAB_AREA={clientes:"clientes",acompanhamento:"clientes",atendimento:"atendimento",historico:"admin",regras:"admin",calibracao:"admin",processos:"juridico",negociacoes:"juridico",revisional:"juridico",superendividamento:"superendividamento",pecas:"juridico",monitoramento:"juridico",publicacoes:"controle",autenticador:"juridico",leads:"comercial",automacoes:"comercial",comercial:"comercial",marketing:"marketing",financeiro:"financeiro",estoque:"financeiro",inventario:"financeiro",faturamento:"financeiro",equipe:"equipe",growth:"growth",visao:"admin",usuarios:"admin",espelho:"admin","importar-advbox":"admin",requisicoes:"equipe","config-gestao":"config_gestao",relatorios:"geral"};/* 09/12 (sócia): Horas abre para toda a equipe (cada um vê e lança as próprias horas); Configurações tem acesso próprio (config_gestao), além de quem já tem Equipe */
    PP.podeHorasGestao=PP.perfil.papel==="admin"||(PP.perfil.acessos||[]).includes("horas_gestao")||PP.controladoria;
    PP.podeTratarPub=PP.perfil.papel==="admin"||PP.controladoria;
    PP.escopoTarefas=()=>PP.perfil.papel==="admin"?{tudo:true}:(PP.perfil.acessos||[]).includes("tarefas_equipe")?{tudo:false,nucleos:["juridico","acordos","acompanhamento_pj"]}:{tudo:false,nucleos:null};
    PP.TAB_AREA["kb-comercial"]="comercial";PP.TAB_AREA["mkt-producao"]="marketing";PP.TAB_AREA["mkt-automacoes"]="marketing";PP.TABS_DESLIGADAS=new Set(["leads","comercial","automacoes","atendimento","ponto","espelho","importar-advbox"])/* 26/11 (22h21, sócia): Espelho (beta) e Importar do ADVBox saem do sistema */;
    /* 26/11: acesso "ferramentas" abre só as telas da página Ferramentas, sem o restante do Jurídico */PP.TABS_FERRAMENTAS=["superendividamento","pecas","autenticador","revisional"];PP.temAcesso=tab=>{if(typeof S!=="undefined"&&S.previaCliente)return tab==="clientes";if(PP.TABS_DESLIGADAS.has(tab))return false;const a=PP.TAB_AREA[tab];if(!a)return true;if(PP.perfil.papel==="admin")return true;if(a==="admin")return false;/* 01/01/2027 (sócia): Relatórios é de toda a equipe (área "geral"); o que cada pessoa vê lá dentro segue o acesso da tela de origem de cada base */if(a==="geral")return PP.perfil.papel==="colaborador";if(PP.TABS_FERRAMENTAS.includes(tab)&&(PP.perfil.acessos||[]).includes("ferramentas"))return true;if(a==="config_gestao")return (PP.perfil.acessos||[]).includes("equipe")||(PP.perfil.acessos||[]).includes("config_gestao");if(a==="controle")return (PP.perfil.acessos||[]).includes("tarefas_equipe")&&(PP.perfil.acessos||[]).includes("juridico");if(a==="superendividamento")return (PP.perfil.acessos||[]).includes("juridico")||(PP.perfil.acessos||[]).includes("superendividamento");return (PP.perfil.acessos||[]).includes(a)};
    for(const a of PP.AREAS)if(!PP.temAcesso({clientes:"clientes",juridico:"processos",comercial:"kb-comercial",marketing:"marketing",financeiro:"financeiro",equipe:"equipe",growth:"growth",atendimento:"atendimento",superendividamento:"superendividamento"}[a]))document.body.classList.add("sem-"+a);
    if(!PP.temAcesso("publicacoes"))document.body.classList.add("sem-controle");
    if(!PP.temAcesso(S.tab))S.tab="painel";
    if(S.tab==="usuarios"&&PP.perfil.papel!=="admin")S.tab="clientes";
    /* 15/12: o carregador (PP.carregarModulos) é definido num bloco no fim do documento. Se a sessão voltava antes de a página terminar de ser
       lida (máquina ou rede lenta), a chamada abaixo falhava e os módulos não carregavam naquela abertura. Agora espera o documento. */
    if(typeof PP.carregarModulos!=="function")await new Promise(ok=>{if(document.readyState!=="loading")ok();else document.addEventListener("DOMContentLoaded",ok,{once:true})});
    await PP.carregarModulos();
    window.PP_ROTAS.push("acompanhamento","espelho","atendimento","painel","processos","superendividamento","growth","visao","feriados","agenda","usuarios","tarefas","horas","relatorios","equipe","negociacoes","monitoramento","publicacoes","conhecimento","autenticador","marketing","comercial","leads","revisional","pecas","financeiro","perfil","avisos","ponto","estoque","inventario","faturamento","importar-advbox","requisicoes","config-gestao","ferramentas","mkt-producao","mkt-automacoes");
    if(equipe()&&aplicarHash())setTimeout(()=>{try{render()}catch(_){}},0);
    if(S.tab==="usuarios"&&PP.perfil.papel!=="admin")S.tab="clientes";
    ligarTempoReal();
    NP_BOOT.loginOk=true;NP_BOOT.passo();
    resolve();
  });
});

</script>
<script>`);
}

// 4) Boot: usa o runtime do Supabase e só inicia após login
must('const use=n=>(window.claude&&typeof claude.use==="function")?claude.use(n).catch(()=>null):Promise.resolve(null);');
html = html.replace('const use=n=>(window.claude&&typeof claude.use==="function")?claude.use(n).catch(()=>null):Promise.resolve(null);',
  'await window.__PP_LOGIN; const use=n=>window.__PP_RUNTIME.use(n);');

// 5) Login, perfil, modo cliente, aba Usuários — anexado ao fim do script principal
must('</script>\n');
const extra = `
/* ---------- Usuários (admin) ---------- */
let _usrFiltro="",_usrBusca="";
async function renderUsuarios(){
  const v=$("#view-usuarios");v.replaceChildren();
  const isV3=document.documentElement.classList.contains("np-casca-v3")&&!!window.NPUI;
  if(isV3){v.classList.add("np-v3");v.append(NPUI.carregando(5))}
  else{v.classList.remove("np-v3");v.append(el("div",{class:"head"},el("div",{},el("div",{class:"eyebrow"},"Acessos"),el("h1",{},"Usuários e acessos"),el("div",{class:"sub"},"Novos cadastros aparecem aqui com perfil pendente até a liberação de acesso. Defina o perfil, as áreas visíveis para cada pessoa e, quando for cliente, a empresa vinculada. Administradores têm acesso integral; Tarefas, Agenda e Hoje ficam disponíveis para toda a equipe."))))}
  const {data:ps,error}=await SB.from("perfis").select("*").order("email");
  if(error){v.replaceChildren(isV3?NPUI.vazio({titulo:"Não foi possível carregar os usuários",texto:"Tente novamente em alguns instantes."}):el("div",{class:"card empty"},"Não foi possível carregar os usuários."));return}
  const PAPEIS={admin:"Administrador",colaborador:"Colaborador",cliente:"Cliente",robo:"Robô (só pautas de marketing)",pendente:"Pendente (sem acesso)"};
  const AREAS={clientes:"Clientes",juridico:"Jurídico",comercial:"Comercial",marketing:"Marketing",financeiro:"Financeiro",equipe:"Equipe",growth:"Growth",atendimento:"Atendimento (WhatsApp)",superendividamento:"Superendividamento (só a calculadora)",ferramentas:"Ferramentas (só a página Ferramentas)",tarefas_equipe:"Controle do jurídico (tarefas da equipe, Publicações)"};
  const clientes=[...S.clientes].sort((a,b)=>(a.nome||"").localeCompare(b.nome||""));
  const montarLinha=(p,v3)=>{
    const nome=inp("text",p.nome||"");
    if(!v3){nome.style.width="100%";nome.style.minWidth="140px"}else{nome.className="np-tb-busca";nome.style.minWidth="150px"}
    const papel=sel(PAPEIS,p.papel);if(v3)papel.className="np-tb-sel";
    const cli=sel({"":"—",...Object.fromEntries(clientes.map(c=>[c.id,c.nome]))},p.cliente_id||"");if(v3)cli.className="np-tb-sel";
    const chks=Object.fromEntries(Object.keys(AREAS).map(a=>[a,el("input",{type:"checkbox",checked:(p.acessos||[]).includes(a)?"":null})]));
    const aoSalvar=async()=>{
      const acessos=Object.keys(AREAS).filter(a=>chks[a].checked);
      const upd={nome:nome.value.trim(),papel:papel.value,cliente_id:papel.value==="cliente"?(cli.value||null):null,acessos};
      if(papel.value==="cliente"&&!cli.value){toast("Escolha a empresa do cliente");return}
      const {error}=await SB.from("perfis").update(upd).eq("id",p.id);
      if(error){toast("Não foi possível salvar");return}
      if(upd.papel==="admin"||upd.papel==="colaborador"){const {error:e2}=await SB.from("colaboradores").upsert({perfil_id:p.id,nome:upd.nome||p.email},{onConflict:"perfil_id"});if(e2)console.warn(e2)}
      toast("Usuário salvo");
    };
    const salvar=v3?NPUI.btn("Salvar",{variante:"pri",onclick:aoSalvar}):el("button",{class:"btn sm primary",onclick:aoSalvar},"Salvar");
    return el("tr",{},
      el("td",{class:v3?"np-ts-sub":""},p.email||"—"),
      el("td",{},nome),
      el("td",{},papel),
      el("td",{},cli),
      el("td",{},el("div",{class:v3?"np-usr-areas":"",style:v3?"":"display:flex;gap:8px 14px;flex-wrap:wrap;align-items:center;padding:4px 0"},...Object.entries(AREAS).map(([a,l])=>el("label",{class:v3?"np-usr-chk":"switch",title:a==="admin"?"":"Admins sempre veem tudo."},chks[a]," "+l)))),
      el("td",{},salvar)
    );
  };
  if(isV3){
    v.replaceChildren();
    const pend=ps.filter(p=>p.papel==="pendente").length;
    const eqN=ps.filter(p=>p.papel==="admin"||p.papel==="colaborador").length;
    const cliN=ps.filter(p=>p.papel==="cliente").length;
    const q=_usrBusca.trim().toLowerCase();
    const lista=ps.filter(p=>{
      if(_usrFiltro==="pendente"&&p.papel!=="pendente")return false;
      if(_usrFiltro==="equipe"&&p.papel!=="admin"&&p.papel!=="colaborador")return false;
      if(_usrFiltro==="cliente"&&p.papel!=="cliente")return false;
      if(q&&!((p.email||"")+" "+(p.nome||"")).toLowerCase().includes(q))return false;
      return true;
    });
    const resumo=NPUI.resumo([
      {n:ps.length,label:"usuários"},
      {n:eqN,label:"equipe",tom:"ok"},
      pend?{n:pend,label:"pendentes",tom:"att"}:null,
      {n:cliN,label:"clientes"}
    ].filter(Boolean));
    const qInp=el("input",{type:"search",class:"np-tb-busca",placeholder:"Buscar por nome ou e-mail…",value:_usrBusca,"aria-label":"Buscar usuários",oninput:e=>{_usrBusca=e.target.value;const pos=e.target.selectionStart;renderUsuarios().then(()=>{const n=v.querySelector(".np-tb-busca");if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}})}});
    const filtros=[
      NPUI.chip({label:"Todos",n:ps.length,on:_usrFiltro==="",onclick:()=>{_usrFiltro="";renderUsuarios()}}),
      NPUI.chip({label:"Pendentes",n:pend||null,on:_usrFiltro==="pendente",onclick:()=>{_usrFiltro="pendente";renderUsuarios()}}),
      NPUI.chip({label:"Equipe",n:eqN,on:_usrFiltro==="equipe",onclick:()=>{_usrFiltro="equipe";renderUsuarios()}}),
      NPUI.chip({label:"Clientes",n:cliN,on:_usrFiltro==="cliente",onclick:()=>{_usrFiltro="cliente";renderUsuarios()}})
    ];
    v.append(NPUI.toolbar({resumo,filtros,filtrosFixos:[qInp]}));
    if(!lista.length){v.append(NPUI.vazio({titulo:"Nenhum usuário encontrado",texto:"Ajuste os filtros ou a busca."}));return}
    const tb=el("table",{class:"np-ts-tbl"},
      el("thead",{},el("tr",{},el("th",{},"E-mail"),el("th",{},"Nome"),el("th",{},"Perfil"),el("th",{},"Empresa (se cliente)"),el("th",{},"Áreas (colaborador)"),el("th",{}))),
      el("tbody",{},lista.map(p=>montarLinha(p,true)))
    );
    v.append(el("section",{class:"np-cfg-sec"},
      el("div",{class:"np-cfg-sh"},el("div",{},el("h2",{},"Usuários e permissões"),el("p",{class:"desc"},"Administradores têm acesso integral; Tarefas, Agenda e Hoje ficam disponíveis para toda a equipe."))),
      el("div",{class:"np-ts-tbl-wrap"},tb)
    ));
    return;
  }
  const tb=el("table",{},el("thead",{},el("tr",{},el("th",{},"E-mail"),el("th",{},"Nome"),el("th",{},"Perfil"),el("th",{},"Empresa (se cliente)"),el("th",{},"Áreas (colaborador)"),el("th",{},""))),
    el("tbody",{},ps.map(p=>montarLinha(p,false))));
  v.append(el("div",{class:"card section"},el("div",{class:"tbl"},tb)));
}
{ const _render=render; render=function(){ _render(); const u=$("#view-usuarios"); if(u){u.hidden=S.tab!=="usuarios"; if(S.tab==="usuarios")renderUsuarios()} }; }
`;
if(modo!=='token'){const idx = html.lastIndexOf('</script>');html = html.slice(0,idx) + extra + html.slice(idx);}

// 6) Módulo da carteira (timeline + processos), arquivo separado ao lado do index
must('</body>');
const V=`?v=${Date.now().toString(36)}`;
html = html.replace('</body>', (modo==='token' ? '' : '<script>{const _r=render;render=function(){if(PP.perfil&&PP.temAcesso&&!PP.temAcesso(S.tab)){S.tab=S.previaCliente?"clientes":"painel";if(!S.previaCliente)try{localStorage.setItem("pp-tab","painel")}catch(_){}}_r()}}</script>\n') + '</body>');
// Decisão das sócias (25/11/2026): Comercial (leads, funil, importação, fluxos e automações) e Atendimento (WhatsApp) saíram do sistema
// jurídico; do Comercial fica só a Base de conhecimento. Os arquivos continuam em passivos/ e os dados no banco (vão para o CRM).
// Ficam 'fechamento' e 'docx-contrato': são a seção Fechamento do Cadastro do cliente (dados do contrato), não o funil.
// Módulos da equipe: lista ordenada (a ordem importa — ficha depende de carteira/tarefas, conhecimento de documentos,
// fechamento de docx-contrato…). Cada módulo diz a quais áreas pertence; o carregador (PP.carregarModulos) só baixa
// os de "core" + as áreas da pessoa (admin = todas; cliente = só carteira e ficha).
// 07/12: 'equipe' é core. É ele que tem o formulário de "Editar meus dados" (Meu perfil) e a lista usada por Ponto e Requisições;
// carregado só para quem tinha a área Equipe, o botão não fazia nada para o resto do time. A tela Equipe continua atrás de
// PP.temAcesso (área Equipe) e os dados, das políticas do banco.
const MODULOS = [
  ['carteira','core','cliente'],['mencoes','core'],['historico','core'],['planilha','core'],['tarefas','core'],['prazos','core'],['feriados','core'],['agenda','core'],['notificacoes','core'],['novidades','core'],['relatorios','core'],
  ['painel','core'],['equipe','core'],['pessoas','equipe'],['responsaveis','equipe'],['rh','equipe'],['dnd','core'],['ficha','core','cliente'],['acompanhamento-pj','clientes'],['fluxo','juridico'],['monitoramento-sync','juridico'],
  ['publicacoes','juridico'],['processos','juridico'],['pastas','juridico','clientes'],['publicacoes-tratamento','juridico'],['processo-ficha','juridico','clientes'],['processo-sync','juridico','clientes'],['timesheet','core'],['autenticador','juridico','clientes','ferramentas'],['marketing','marketing'],['marketing-producao','marketing'],['ferramentas','core'],
  ['growth','growth'],['financeiro','financeiro'],['central-cobrancas','financeiro'],['financeiro-controle','financeiro'],['faturamento','financeiro'],['dossie','core'],
  ['estoque','financeiro'],['inventario','financeiro'],['perfil','core'],['avisos','core'],['ponto','core'],['requisicoes','core'],['providencias','clientes'],['config-gestao','core'],['protecao','clientes'],['chat','core'],
  ['gestao','admin'],['transferencia','admin'],
  ['docx-contrato','comercial'],['fechamento','comercial'],['revisional','juridico','ferramentas'],['pecas','juridico','superendividamento','ferramentas'],
  ['superendividamento','juridico','superendividamento','ferramentas'],['documentos','core'],['conhecimento','core'],['espelho','admin'],['importar-advbox','admin'],['clientes-visao','clientes'],['carteira-v3','clientes'],['ficha-v3','clientes'],['ficha-pf','core'],['hubs','core'],['np-ui','core'],['casca','core'],
];
const loader = `<script>
PP.MODULOS=${JSON.stringify(MODULOS)};PP.MODULOS_V=${JSON.stringify(V)};PP.modulosCarregados=new Set();
PP.carregarModulos=async function(extra){
  const p=PP.perfil||{};const areas=new Set(extra||[]);
  if(p.papel==="cliente")areas.add("cliente");
  else{areas.add("core");if(p.papel==="admin"){["clientes","juridico","comercial","marketing","financeiro","equipe","growth","admin","atendimento","superendividamento"].forEach(a=>areas.add(a))}else (p.acessos||[]).forEach(a=>areas.add(a))}
  // baixa em paralelo, executa na ordem da lista (async=false)
  const esperas=[];
  for(const [nome,...tags] of PP.MODULOS){
    if(PP.modulosCarregados.has(nome)||!tags.some(t=>areas.has(t)))continue;
    PP.modulosCarregados.add(nome);
    esperas.push(new Promise((ok)=>{const s=document.createElement("script");s.src="passivos/"+nome+".js"+PP.MODULOS_V;s.async=false;s.onload=()=>{try{NP_BOOT.passo()}catch(_){}ok()};s.onerror=()=>{console.warn("módulo não carregou:",nome);ok()};document.body.appendChild(s)}));
  }
  await Promise.all(esperas);
};
</script>
`;
html = html.replace('</body>', modo==='token' ? `<script src="../passivos/carteira.js${V}"></script>\n<script src="../passivos/ficha.js${V}"></script>\n</body>` : loader + '</body>');
if(modo==='token'){
  { const i = html.indexOf('const NAV=['); if (i < 0) throw new Error('NAV não encontrado'); let k = i + 'const NAV='.length, d = 0; for (; k < html.length; k++) { if (html[k] === '[') d++; else if (html[k] === ']' && --d === 0) break; } html = html.slice(0, i) + 'const NAV=[]' + html.slice(k + 1); }
  html = html.replace('<title>Sistema interno — Neves Pádua Advocacia</title>','<title>Área do cliente — Neves Pádua Advocacia</title>');
  html = html.replace('<div id="view-usuarios" hidden class="main"></div>','');
  html = html.replace(/url\(passivos\/fontes\//g,'url(../passivos/fontes/').replace(/src="passivos\/img\//g,'src="../passivos/img/');
}
// Casca V3.1: boot da chave np-casca (só CSS/render; nunca acesso). Modo token não recebe a casca nova.
// Espelho (/beta/) divide a origem do navegador com o sistema principal: a chave ganha sufixo -beta para que ligar a
// casca nova no beta não mude a experiência em produção (o casca.js usa o mesmo sufixo via body[data-espelho]).
html = html.replace('<!--CASCA_BOOT-->', modo==='token' ? '' : (ESPELHO ? `<script>try{if(localStorage.getItem("np-casca-beta")==="v3")document.documentElement.classList.add("np-casca-v3")}catch(_){}</script>` : `<script>try{if(localStorage.getItem("np-casca")!=="v2")document.documentElement.classList.add("np-casca-v3")}catch(_){document.documentElement.classList.add("np-casca-v3")}</script>`));
return html;
}

fs.mkdirSync(path.dirname(out),{recursive:true}); fs.writeFileSync(out, gerar('login')); console.log('ok', out);
// Área do cliente: nunca recebe a navegação interna do escritório. As telas convertidas em fontes/painel.html (Regras, Calibração, Base de
// acordos) testam a classe da casca nova; na página do cliente esse teste vira "false", e só a apresentação anterior existe ali.
if(!ESPELHO){ fs.mkdirSync(path.dirname(outToken),{recursive:true}); fs.writeFileSync(outToken, gerar('token').split('document.documentElement.classList.contains("np-casca-v3")').join('false')); console.log('ok', outToken); }
else { // copia os módulos, fontes e imagens para beta/passivos
  const src = path.join(base,'..','passivos'), dst = path.join(path.dirname(out),'passivos');
  fs.rmSync(dst,{recursive:true,force:true}); fs.mkdirSync(dst,{recursive:true});
  for (const f of fs.readdirSync(src)) { const p = path.join(src,f); if (fs.statSync(p).isDirectory()) fs.cpSync(p, path.join(dst,f), {recursive:true}); else if (f.endsWith('.js')) fs.copyFileSync(p, path.join(dst,f)); }
  console.log('ok', dst);
}
