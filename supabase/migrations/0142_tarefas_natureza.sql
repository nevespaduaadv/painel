-- 0142 — Natureza das tarefas (04/12/2026, sócia; parecer do coordenador jurídico e da controller, item 1.4)
-- Cada tarefa ganha uma tarja de natureza, para medir a prioridade em dias cheios:
--   PROC  prazo processual · ADM1 administrativo com repercussão processual direta · ADM2 administrativo sem repercussão processual direta
--   INIC  petição inicial · REVI  revisão de peças
-- A natureza é escolhida à mão na tarefa. Para não depender de lembrar, cada tipo de tarefa (Configurações › Tipos de tarefa) traz uma
-- natureza padrão, e a tarefa nova já nasce com ela. A classificação abaixo é a PRIMEIRA PROPOSTA, para o coordenador jurídico revisar na tela:
-- trocar a natureza de um tipo acompanha as tarefas abertas daquele tipo que ainda estavam com o padrão antigo (o que foi escolhido à mão fica).
-- Nenhuma data, responsável ou estado de tarefa é alterado. Idempotente: rodar de novo não desfaz o que o coordenador já corrigiu.

alter table public.tipos_tarefa add column if not exists natureza text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tipos_tarefa_natureza_chk') then
    alter table public.tipos_tarefa add constraint tipos_tarefa_natureza_chk check (natureza is null or natureza in ('PROC', 'ADM1', 'ADM2', 'INIC', 'REVI'));
  end if;
end $$;

-- primeira proposta (só preenche o que está vazio)
update public.tipos_tarefa set natureza = 'INIC' where natureza is null and nome in (
    'Ajustar petição inicial', 'Elaborar petição de execução', 'Elaborar petição inicial', 'Elaborar petição inicial com modelo',
    'Elaborar petição inicial sem modelo', 'Protocolar inicial');
update public.tipos_tarefa set natureza = 'REVI' where natureza is null and nome in (
    'Conferir/revisar petição', 'Conferir/revisar recurso', 'Revisar petição inicial');
update public.tipos_tarefa set natureza = 'PROC' where natureza is null and nome in (
    'Agravo de instrumento', 'Agravo interno', 'Ajustar peça', 'Alegações finais complexas', 'Alegações finais simples', 'Audiência de conciliação',
    'Audiência de instrução/julgamento', 'Conferir cálculo do perito/da parte', 'Contestação com modelo', 'Contestação complexa',
    'Contestação sem modelo', 'Elaborar contrarrazões', 'Elaborar declarações finais', 'Elaborar declarações iniciais', 'Elaborar esboço de partilha',
    'Elaborar petição complexa', 'Elaborar petição de cumprimento de sentença', 'Elaborar petição de liquidação (trabalhista)', 'Elaborar quesitos',
    'Embargos à execução', 'Embargos de declaração', 'Embargos infringentes', 'Emenda à inicial', 'Exceção de pré-executividade',
    'Fazer alterações requeridas pela Fazenda', 'Habilitar no processo', 'Impugnação à penhora', 'Impugnação ao cálculo', 'Juntada de documentos',
    'Juntar documentos de justiça gratuita', 'Manifestar no processo', 'Petição de provas', 'Petição intermediária', 'Petição pós-audiência',
    'Petição simples', 'Plano de pagamento', 'Prazo', 'Preparar sustentação oral', 'Protesto antipreclusivo', 'Protocolar agravo',
    'Protocolar apelação', 'Protocolar emenda', 'Protocolar réplica', 'Recurso de apelação/inominado', 'Recurso especial', 'Recurso extraordinário',
    'Réplica/impugnação à contestação', 'Sustentação oral TRT/TRF/TJ', 'Sustentação oral TST/STJ/STF');
update public.tipos_tarefa set natureza = 'ADM1' where natureza is null and nome in (
    'Acompanhar citação', 'Acompanhar perícia', 'Analisar decisão', 'Analisar possibilidade de recurso', 'Analisar possível agravo interno',
    'Analisar possível apelação', 'Analisar possível embargos de declaração', 'Analisar possível recurso', 'Analisar possível REsp',
    'Analisar processo', 'Avisar cliente da audiência', 'Avisar cliente da data da sustentação oral', 'Avisar cliente da perícia',
    'Calcular custas / emitir boleto de custas', 'Carga de processo', 'Coleta de provas', 'Cumprimento de exigências', 'Despacho com juiz',
    'Despacho com o desembargador', 'Despacho com o ministro', 'Despacho/protocolo no cartório', 'Diligência em cartório', 'Elaborar cálculo simples',
    'Entregar carta-convite para testemunha', 'Expedição de alvará', 'Expedir certidões', 'Formulário CEJUSC TJSP', 'Levantamento de alvará',
    'Obter prova', 'Ok para peticionar', 'Preparar testemunhas', 'Relembrar cliente da audiência');
-- os demais tipos da lista do ADVBox (negociação, consultoria, administrativo, financeiro, marketing, arquivamento, acompanhamentos): ADM2
update public.tipos_tarefa set natureza = 'ADM2' where natureza is null and fase is not null;

-- natureza padrão de uma tarefa: pelo tipo (título igual ao nome do tipo, sem diferenciar maiúsculas); análise de publicação e etapas de
-- cadeia têm regra própria; prazo fatal nascido de publicação é processual.
create or replace function public.tarefa_natureza_padrao(p_titulo text, p_etapa text, p_publicacao bigint, p_fatal boolean) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select t.natureza from public.tipos_tarefa t where lower(btrim(t.nome)) = lower(btrim(p_titulo)) and t.natureza is not null order by t.ativo desc limit 1),
    case when p_titulo ~* '^analisar( \d+)? publica' then 'ADM1' end,
    case when p_etapa in ('confeccionar', 'protocolar') then 'PROC' when p_etapa in ('analisar', 'custas', 'conferir', 'aguardar_ed') then 'ADM1' end,
    case when p_publicacao is not null and coalesce(p_fatal, false) then 'PROC' end)
$$;
revoke all on function public.tarefa_natureza_padrao(text, text, bigint, boolean) from public, anon;
grant execute on function public.tarefa_natureza_padrao(text, text, bigint, boolean) to authenticated, service_role;

create or replace function public.tarefas_natureza_tg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.natureza is null then new.natureza := public.tarefa_natureza_padrao(new.titulo, new.etapa_codigo, new.publicacao_id, new.prazo_fatal); end if;
  return new;
exception when others then return new;   -- nunca impede a criação da tarefa
end $$;
drop trigger if exists tarefas_natureza on public.tarefas;
create trigger tarefas_natureza before insert on public.tarefas for each row execute function public.tarefas_natureza_tg();

-- o coordenador troca a natureza de um tipo: as tarefas abertas daquele tipo que estavam com o padrão antigo acompanham
create or replace function public.tipos_tarefa_natureza_tg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.natureza is distinct from old.natureza then
    update public.tarefas t set natureza = new.natureza
     where t.status in ('aberta', 'em_andamento') and lower(btrim(t.titulo)) = lower(btrim(new.nome)) and t.natureza is not distinct from old.natureza;
  end if;
  return null;
end $$;
drop trigger if exists tipos_tarefa_natureza on public.tipos_tarefa;
create trigger tipos_tarefa_natureza after update of natureza on public.tipos_tarefa for each row execute function public.tipos_tarefa_natureza_tg();

-- carga única e silenciosa: tarefas abertas sem natureza recebem o padrão (sem auditoria, sem avisos, sem mexer em "atualizado em")
do $$
begin
  set local session_replication_role = replica;
  update public.tarefas t set natureza = public.tarefa_natureza_padrao(t.titulo, t.etapa_codigo, t.publicacao_id, t.prazo_fatal)
   where t.status in ('aberta', 'em_andamento') and t.natureza is null
     and public.tarefa_natureza_padrao(t.titulo, t.etapa_codigo, t.publicacao_id, t.prazo_fatal) is not null;
  set local session_replication_role = origin;
end $$;

-- v_prazos (Hoje, resumo das 8h): número, natureza e data fatal entram no fim
create or replace view public.v_prazos with (security_invoker = true) as
select 'tarefa'::text as origem, t.id, t.cliente_id, t.cliente_nome, t.titulo as descricao, t.prazo, t.prazo_fatal, t.responsavel_id, t.responsavel_nome, t.nucleo, t.faixa, t.dias_para_prazo,
       t.processo_id, t.numero_cnj, t.numero, t.natureza, t.fatal_em
  from public.v_tarefas t
 where t.status = any (array['aberta', 'em_andamento']) and t.prazo is not null
union all
select 'processo'::text as origem, p.id, p.cliente_id, p.cliente_nome, coalesce(p.tipo_acao, 'Processo') || ' · ' || coalesce(p.numero_cnj, 's/ nº') as descricao, p.proximo_prazo as prazo, p.prazo_fatal,
       p.responsavel_id, p.responsavel_nome, null::text as nucleo,
       case when p.proximo_prazo < current_date then 'atrasada' when p.proximo_prazo = current_date then 'hoje' when p.proximo_prazo <= current_date + 7 then 'd7'
            when p.proximo_prazo <= current_date + 15 then 'd15' when p.proximo_prazo <= current_date + 30 then 'd30' else 'depois' end as faixa,
       p.dias_para_prazo, p.id as processo_id, p.numero_cnj, null::bigint as numero, null::text as natureza, null::date as fatal_em
  from public.v_processos p
 where p.status = 'ativo' and p.proximo_prazo is not null
   and not exists (select 1 from public.tarefas t where t.processo_id = p.id and t.prazo = p.proximo_prazo and t.status in ('aberta', 'em_andamento'))
union all
select 'negociacao'::text as origem, n.id, n.cliente_id, n.cliente_nome, 'Negociação · ' || n.titulo as descricao, n.prazo, false as prazo_fatal, n.responsavel_id, n.responsavel_nome, 'acordos'::text as nucleo,
       case when n.prazo < current_date then 'atrasada' when n.prazo = current_date then 'hoje' when n.prazo <= current_date + 7 then 'd7'
            when n.prazo <= current_date + 15 then 'd15' when n.prazo <= current_date + 30 then 'd30' else 'depois' end as faixa,
       n.prazo - current_date as dias_para_prazo, n.processo_id, n.numero_processo as numero_cnj, null::bigint as numero, null::text as natureza, null::date as fatal_em
  from public.v_negociacoes n
 where n.etapa <> 'concluido' and n.prazo is not null;

select 'ok 0142' as resultado,
       (select jsonb_object_agg(coalesce(natureza, 'sem'), n) from (select natureza, count(*) n from public.tipos_tarefa group by 1) x) as tipos,
       (select jsonb_object_agg(coalesce(natureza, 'sem'), n) from (select natureza, count(*) n from public.tarefas where status in ('aberta', 'em_andamento') group by 1) x) as tarefas_abertas;
