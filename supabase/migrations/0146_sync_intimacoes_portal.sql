-- 0146 — Intimação feita no portal do tribunal (Projudi, eproc "intimado em secretaria"…) vira entrada na fila de Publicações.
-- Pedido e aprovação da sócia em 06/12/2026. Idempotente.
--
-- Contexto: o Sync entrega intimações do DJEN e "prazos dos autos"; a intimação feita só no portal chega apenas como MOVIMENTO
-- no retrato do processo (processo_sync.movimentos), que o sistema guarda sem avisar ninguém (0117). Em 30 dias, 18 de 140
-- dias-processo com movimento de intimação/citação ficaram sem nenhuma publicação — 9 do TJPR.
--
-- Regra: para processo ativo com retrato, quando houver movimento de intimação ou citação e NENHUMA publicação do mesmo processo
-- a partir da véspera do movimento, cria-se uma entrada pelo mesmo caminho das intimações do Sync (sync_receber_intimacao), com
-- id_externo "mov:<número>:<data>" (uma por processo e dia). Espera antes de avisar, para não duplicar o que o Diário ainda vai
-- publicar: 1 dia no TJPR e em "intimado em secretaria" (não saem no Diário); 5 dias nos demais (a publicação costuma chegar em
-- até 4 dias). Sem prazo sugerido: a pessoa abre o portal e confere. Se o Diário publicar depois, entra como publicação normal.
--
-- p_gravar = false só lista o que seria criado. Só o servidor chama (agendamento "sync-portal-np").

create or replace function public.sync_alertar_intimacoes_portal(p_gravar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; res jsonb; novas integer := 0; outras integer := 0; lista jsonb := '[]'::jsonb; txt text;
begin
  if not public.sync_ativo() then return jsonb_build_object('acao', 'desligada'); end if;
  for r in
    with mv as (
      select s.processo_id, s.numero, (m ->> 'data')::date as d, m ->> 'descricao' as ds
        from public.processo_sync s, jsonb_array_elements(coalesce(s.movimentos, '[]'::jsonb)) m
       where (m ->> 'data') ~ '^\d{4}-\d{2}-\d{2}'),
    it as (
      select mv.processo_id, mv.numero, mv.d, string_agg(distinct left(mv.ds, 200), ' · ') as movs,
             bool_or(mv.ds ~* 'intimad[oa] em secretaria') as secretaria
        from mv
       where mv.d between current_date - 12 and current_date - 1
         and mv.ds ~* '(\mintimad[oa]\M|\mintima[çc][ãa]o|\mcita[çc][ãa]o)'
         and mv.ds !~* '(decurso|decorrido|ci[êe]ncia|leitura|confirmad|cumprid|devolvid|juntada de (ar|aviso|mandado)|peti[çc][ãa]o|^publicado|^disponibilizado|determinada)'
       group by 1, 2, 3)
    select it.*, p.numero_cnj, coalesce(nullif(p.tribunal, ''), s.capa ->> 'tribunal') as tribunal
      from it join public.processos p on p.id = it.processo_id join public.processo_sync s on s.processo_id = it.processo_id
     where p.status = 'ativo' and p.numero_cnj is not null
       and it.d <= current_date - case when substr(it.numero, 14, 3) = '816' or it.secretaria then 1 else 5 end
       and not exists (select 1 from public.publicacoes u where u.processo_id = it.processo_id and coalesce(u.data_disponibilizacao, u.created_at::date) >= it.d - 1)
       and not exists (select 1 from public.publicacao_fontes f where f.fonte = 'sync' and f.id_externo = 'mov:' || it.numero || ':' || it.d)
     order by it.d, it.numero
  loop
    txt := '[Intimação no portal do tribunal: movimento dos autos, sem publicação no Diário] ' || to_char(r.d, 'DD/MM/YYYY') || ': ' || r.movs
        || '. Abra o processo no portal para ler o teor e conferir o prazo. Em alguns tribunais, abrir a intimação registra a ciência e inicia a contagem.';
    if p_gravar then
      res := public.sync_receber_intimacao(jsonb_build_object('id_externo', 'mov:' || r.numero || ':' || r.d, 'numero_processo', r.numero_cnj, 'data_publicacao', r.d,
               'tribunal', r.tribunal, 'tipo_ato', 'Intimação no portal', 'texto', txt,
               'bruto', jsonb_build_object('fonte', 'movimento', 'estado_publicacao', 'nao_publicado', 'data', r.d, 'processo', r.numero_cnj, 'movimentos', r.movs)));
      if res ->> 'acao' like 'nova%' then novas := novas + 1; else outras := outras + 1; end if;
    end if;
    lista := lista || jsonb_build_object('processo', r.numero_cnj, 'data', r.d, 'tribunal', r.tribunal, 'movimentos', left(r.movs, 160));
  end loop;
  return jsonb_build_object('acao', case when p_gravar then 'gravado' else 'simulado' end, 'encontradas', jsonb_array_length(lista), 'novas', novas, 'outras', outras, 'lista', lista);
end $$;
revoke all on function public.sync_alertar_intimacoes_portal(boolean) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.sync_alertar_intimacoes_portal(boolean) to service_role; end if;
end $$;

-- agendamento: 8h20 e 14h20 de Brasília, todos os dias (depois das capturas do DJEN das 6h e das 10h e do Sync de hora em hora)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'sync-portal-np';
    perform cron.schedule('sync-portal-np', '20 11,17 * * *', 'select public.sync_alertar_intimacoes_portal(true)');
  end if;
end $$;

select 'ok 0146' as resultado, (select count(*) from pg_proc where proname = 'sync_alertar_intimacoes_portal') as funcao;

-- Reversão: select cron.unschedule(jobid) from cron.job where jobname = 'sync-portal-np'; drop function public.sync_alertar_intimacoes_portal(boolean);
