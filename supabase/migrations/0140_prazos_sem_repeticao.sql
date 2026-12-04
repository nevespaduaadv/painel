-- 0140 — Prazos sem repetição (04/12/2026, sócia; parecer do coordenador jurídico e da controller)
-- Na tela Hoje, no resumo das 8h e na Gestão, o mesmo prazo aparecia duas vezes: como tarefa e como "prazo do processo"
-- (processos.proximo_prazo). Em produção, as 97 linhas de processo atrasadas repetiam uma tarefa aberta do mesmo processo, na mesma data.
-- A linha do processo deixa de entrar em v_prazos quando existe tarefa aberta do mesmo processo com o mesmo prazo. Nada é apagado:
-- o próximo prazo continua no processo e volta a aparecer sozinho se não houver tarefa correspondente.
-- Mesmas colunas, na mesma ordem. Idempotente.

create or replace view public.v_prazos with (security_invoker = true) as
select 'tarefa'::text as origem, t.id, t.cliente_id, t.cliente_nome, t.titulo as descricao, t.prazo, t.prazo_fatal, t.responsavel_id, t.responsavel_nome, t.nucleo, t.faixa, t.dias_para_prazo,
       t.processo_id, t.numero_cnj
  from public.v_tarefas t
 where t.status = any (array['aberta', 'em_andamento']) and t.prazo is not null
union all
select 'processo'::text as origem, p.id, p.cliente_id, p.cliente_nome, coalesce(p.tipo_acao, 'Processo') || ' · ' || coalesce(p.numero_cnj, 's/ nº') as descricao, p.proximo_prazo as prazo, p.prazo_fatal,
       p.responsavel_id, p.responsavel_nome, null::text as nucleo,
       case when p.proximo_prazo < current_date then 'atrasada' when p.proximo_prazo = current_date then 'hoje' when p.proximo_prazo <= current_date + 7 then 'd7'
            when p.proximo_prazo <= current_date + 15 then 'd15' when p.proximo_prazo <= current_date + 30 then 'd30' else 'depois' end as faixa,
       p.dias_para_prazo, p.id as processo_id, p.numero_cnj
  from public.v_processos p
 where p.status = 'ativo' and p.proximo_prazo is not null
   and not exists (select 1 from public.tarefas t where t.processo_id = p.id and t.prazo = p.proximo_prazo and t.status in ('aberta', 'em_andamento'))
union all
select 'negociacao'::text as origem, n.id, n.cliente_id, n.cliente_nome, 'Negociação · ' || n.titulo as descricao, n.prazo, false as prazo_fatal, n.responsavel_id, n.responsavel_nome, 'acordos'::text as nucleo,
       case when n.prazo < current_date then 'atrasada' when n.prazo = current_date then 'hoje' when n.prazo <= current_date + 7 then 'd7'
            when n.prazo <= current_date + 15 then 'd15' when n.prazo <= current_date + 30 then 'd30' else 'depois' end as faixa,
       n.prazo - current_date as dias_para_prazo, n.processo_id, n.numero_processo as numero_cnj
  from public.v_negociacoes n
 where n.etapa <> 'concluido' and n.prazo is not null;

select 'ok 0140' as resultado, (select count(*) from public.v_prazos where origem = 'processo') as linhas_de_processo;
