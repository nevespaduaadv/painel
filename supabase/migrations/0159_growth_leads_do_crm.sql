-- 0159 — Growth: a parte comercial passa a ler o espelho do CRM externo (11/12/2026, sócia)
-- Regras aprovadas pela sócia em 11/12:
--   1. Fonte única: v_growth_leads lê growth_crm_negocios/growth_crm_etapas (0158), em todo o histórico. Os leads de public.leads saem da conta
--      (as conversas novas do ChatGuru não são leads de formulário e poluíam a leitura). public.leads não é tocada.
--   2. Leads antigos, carregados no CRM já como perdidos em lote (sem data de perda, motivo-padrão "tentativas de contato esgotadas"),
--      contam como entrada com atribuição, mas ficam SEM avaliação: não entram em "sem contato" nem em "desqualificado".
--   3. Qualificado (MQL) = chegou à etapa de SQL ("Aguardando agendamento") ou além, ou foi ganho. "Qualificação" é em qualificação.
--   4. Marcos pelo histórico de etapas, não pela posição: "Follow up infinito" recebe negócio de qualquer etapa e não conta como avanço.
-- Perda real antes de qualificar: "sem contato" pelo motivo; as demais contam como avaliado e não qualificado (desqualificado).
-- A view mantém os nomes de coluna usados pela tela (passivos/growth.js). Mudam de tipo: id e origem (texto) e status (texto), por isso
-- a view é recriada. Leitura só para quem pode ver o Growth; anon sem acesso. Idempotente. Depende de 0044, 0045 e 0158.

-- etapa do CRM → fase equivalente do funil do sistema (1 novo · 2 em qualificação · 3 qualificado · 4 reunião agendada · 5 no-show ·
-- 6 reunião realizada · 7 proposta; 0 = etapa lateral, sem significado de avanço). Pelo nome, para sobreviver a renumeração de etapas.
create or replace function public.growth_crm_fase(nome text) returns integer language sql immutable as $$
  select case
    when n is null then 1
    when n ~ 'follow' then 0
    when n ~ 'desqualific' then 1
    when n ~ 'proposta' then 7
    when n ~ 'reuni[aã]o realizada' then 6
    when n ~ 'no.?show|n[aã]o compareceu' then 5
    when n ~ 'reuni[aã]o agendada' then 4
    when n ~ 'sql|aguardando agendamento|qualificado' then 3
    when n ~ 'qualifica|contato' then 2
    else 1 end
  from (select lower(nome) as n) x
$$;

drop view if exists public.v_growth_leads;
create view public.v_growth_leads with (security_invoker = true) as
with h as (
  select e.negocio_id, max(public.growth_crm_fase(e.etapa_nome)) as fase_max,
         min(e.entrou_em) filter (where public.growth_crm_fase(e.etapa_nome) >= 3) as qualificado_em,
         min(e.entrou_em) filter (where public.growth_crm_fase(e.etapa_nome) in (4, 6, 7)) as reuniao_agendada_em,
         min(e.entrou_em) filter (where public.growth_crm_fase(e.etapa_nome) >= 6) as reuniao_realizada_em
  from public.growth_crm_etapas e group by e.negocio_id
),
b as (
  select n.*, h.qualificado_em, h.reuniao_agendada_em, h.reuniao_realizada_em,
         greatest(coalesce(h.fase_max, 0), public.growth_crm_fase(n.etapa_nome), 1) as fase_max,
         (n.status = 'lost' and n.perdido_em is null and coalesce(n.motivo_perda, '') ~* 'tentativas de contato esgotadas') as lote,
         (coalesce(n.motivo_perda, '') ~* 'n[ãa]o respondeu|sumiu|sem resposta|n[úu]mero (incorreto|errado)|inexistente|inv[áa]lido|tentativas de contato|n[ãa]o atende|desligou|bloqueou|encerrasse|parou de responder') as motivo_sem_contato
  from public.growth_crm_negocios n
  left join h on h.negocio_id = n.id
)
select b.id,
       (b.criado_em at time zone 'America/Sao_Paulo')::date as dia,
       b.criado_em as data_entrada,
       b.origem,
       nullif(b.campos ->> 'campanha', '') as campanha,
       nullif(b.campos ->> 'conjunto', '') as publico,
       nullif(b.campos ->> 'criativo', '') as anuncio,
       case when public.growth_crm_fase(b.etapa_nome) = 0 then b.fase_max else public.growth_crm_fase(b.etapa_nome) end as fase_id,
       b.etapa_nome as fase_nome,
       case b.status when 'won' then 'Ganho' when 'lost' then 'Perdido' else 'Aberto' end as status,
       b.motivo_perda,
       b.valor,
       null::uuid as proprietario_id,
       b.fase_max,
       (b.status = 'won' or b.fase_max >= 3) as qualificado,
       (b.status = 'lost' and b.fase_max < 3 and not b.lote and not b.motivo_sem_contato) as desqualificado,
       (b.status = 'lost' and b.fase_max < 3 and not b.lote and b.motivo_sem_contato) as sem_contato,
       (b.fase_max >= 4 and b.fase_max <> 5 or b.reuniao_agendada_em is not null) as reuniao_agendada,
       (b.fase_max >= 6) as reuniao_realizada,
       (b.fase_max >= 7) as proposta,
       (b.status = 'won') as ganho,
       b.qualificado_em, b.reuniao_agendada_em, b.reuniao_realizada_em,
       (b.ganho_em at time zone 'America/Sao_Paulo')::date as data_fechamento,
       null::text as meta_ad_id, null::text as meta_adset_id, null::text as meta_campaign_id,
       b.lote as sem_acompanhamento,
       b.responsavel_nome
from b
where public.pode_growth();

revoke all on public.v_growth_leads from anon;
grant select on public.v_growth_leads to authenticated, service_role;
comment on view public.v_growth_leads is 'Growth: leads do funil comercial lidos do espelho do CRM externo (0158/0159). sem_acompanhamento = carregado já como perdido em lote, sem avaliação.';

select 'ok 0159' as resultado, count(*) as leads, count(*) filter (where qualificado) as qualificados, count(*) filter (where ganho) as ganhos,
       count(*) filter (where sem_acompanhamento) as sem_acompanhamento
from public.growth_crm_negocios n
cross join lateral (select (n.status = 'won' or public.growth_crm_fase(n.etapa_nome) >= 3) as qualificado, n.status = 'won' as ganho,
                           (n.status = 'lost' and n.perdido_em is null and coalesce(n.motivo_perda, '') ~* 'tentativas de contato esgotadas') as sem_acompanhamento) x;
