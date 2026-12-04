-- 0141 — Número da tarefa (04/12/2026, sócia; parecer do coordenador jurídico e da controller, item 1.3)
-- Toda tarefa passa a ter um número próprio, curto e sequencial (#1234), para localizar e citar em comentários.
-- As tarefas que já existem recebem o número pela ordem de abertura; as novas recebem o seguinte, sozinhas.
-- As que vieram do ADVBox continuam com o número de lá na descrição ("(ADVBox #…)"): a busca da tela acha pelos dois.
-- Aproveita a mesma passagem para criar as colunas das próximas etapas do parecer, ainda sem uso na tela:
--   natureza (PROC, ADM1, ADM2, INIC, REVI) e fatal_em (data do prazo fatal, quando a tarefa tiver prazo ideal e fatal).
-- Nada muda no comportamento de hoje. Idempotente.

create sequence if not exists public.tarefas_numero_seq;
grant usage, select on sequence public.tarefas_numero_seq to authenticated, service_role;

alter table public.tarefas add column if not exists numero bigint;
alter table public.tarefas add column if not exists natureza text;
alter table public.tarefas add column if not exists fatal_em date;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tarefas_natureza_chk') then
    alter table public.tarefas add constraint tarefas_natureza_chk check (natureza is null or natureza in ('PROC', 'ADM1', 'ADM2', 'INIC', 'REVI'));
  end if;
end $$;

-- numeração das que já existem: pela ordem de abertura. Carga silenciosa (sem auditoria, sem avisos, sem mexer em "atualizado em").
do $$
declare ultimo bigint;
begin
  if exists (select 1 from public.tarefas where numero is null) then
    set local session_replication_role = replica;
    select coalesce(max(numero), 0) into ultimo from public.tarefas;
    update public.tarefas t set numero = x.n
      from (select id, ultimo + row_number() over (order by created_at, id) n from public.tarefas where numero is null) x
     where x.id = t.id;
    set local session_replication_role = origin;
  end if;
  perform setval('public.tarefas_numero_seq', greatest((select coalesce(max(numero), 0) from public.tarefas), 1), (select count(*) > 0 from public.tarefas));
end $$;

alter table public.tarefas alter column numero set default nextval('public.tarefas_numero_seq');
alter table public.tarefas alter column numero set not null;
create unique index if not exists tarefas_numero_uq on public.tarefas (numero);
alter sequence public.tarefas_numero_seq owned by public.tarefas.numero;

-- v_tarefas: as colunas novas entram no fim (as telas leem select *). A definição atual é mantida; só a lista de colunas cresce.
do $$
declare d text := pg_get_viewdef('public.v_tarefas'::regclass); novo text;
begin
  if d ~ 't\.numero' then return; end if;
  novo := regexp_replace(d, 't\.workflow_codigo(\s+FROM \(\()', 't.workflow_codigo, t.numero, t.natureza, t.fatal_em\1');
  if novo = d then raise exception 'v_tarefas: não achei o ponto para incluir as colunas novas'; end if;
  execute 'create or replace view public.v_tarefas as ' || novo;
end $$;

select 'ok 0141' as resultado, (select count(*) from public.tarefas) as tarefas, (select max(numero) from public.tarefas) as ultimo_numero,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'v_tarefas' and column_name in ('numero', 'natureza', 'fatal_em')) as colunas_na_view;
