-- 0152 — Publicações: aviso de publicações novas para a responsável (07/12/2026)
-- Definição da sócia: a responsável pelas publicações é a controller (Maria Eulália); as notificações chegam para ela.
-- Desde a 0148 a publicação não abre tarefa de análise, então ninguém era avisado quando chegava publicação nova.
--
-- Como funciona:
--   • de hora em hora, das 8h27 às 19h27 (Brasília), logo depois da busca no DJEN e no Sync (minuto 07) e do alerta do portal (8h20 e 14h20),
--     o sistema conta as publicações que chegaram desde o último aviso e ainda estão sem tratamento;
--   • havendo alguma, grava UM aviso no sino da responsável: "N publicações novas para analisar", com o tamanho da fila; o aviso abre a aba Publicações;
--   • sem publicação nova, não avisa. No primeiro aviso do dia, conta desde a meia-noite.
-- Quem recebe: escritorio('juridico').dados.publicacoes_id; se não estiver definido, quem responde pela conferência do protocolo
-- (conferencia_protocolo_id, hoje a controller). Precisa ter login.
-- Não cria tarefa, não mexe na publicação e não envia nada para fora do sistema.
-- Reversão: select cron.unschedule(jobid) from cron.job where jobname = 'publicacoes-aviso-np'; drop function public.publicacoes_avisar_responsavel(boolean);

create or replace function public.publicacoes_avisar_responsavel(p_gravar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_colab uuid; v_perfil uuid; v_nome text; v_desde timestamptz; v_novas int; v_fila int;
begin
  select c.id, c.perfil_id, c.nome into v_colab, v_perfil, v_nome
    from public.escritorio e join public.colaboradores c
      on c.id::text = coalesce(nullif(e.dados->>'publicacoes_id', ''), nullif(e.dados->>'conferencia_protocolo_id', ''))
   where e.id = 'juridico' and c.ativo is distinct from false;
  if v_perfil is null then return jsonb_build_object('ok', false, 'motivo', 'responsável pelas publicações não definida ou sem login'); end if;

  select max(n.criado_em) into v_desde from public.notificacoes n
   where n.perfil_id = v_perfil and n.link = '#publicacoes' and n.titulo ~ 'para analisar$';
  v_desde := coalesce(v_desde, date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');

  select count(*) into v_novas from public.publicacoes p
   where p.created_at > v_desde and p.providencia is null and not coalesce(p.ignorada, false);
  select count(*) into v_fila from public.publicacoes p where p.providencia is null and not coalesce(p.ignorada, false);

  if v_novas > 0 and p_gravar then
    insert into public.notificacoes (perfil_id, titulo, texto, link)
    values (v_perfil,
            case when v_novas = 1 then '1 publicação nova para analisar' else v_novas || ' publicações novas para analisar' end,
            'Chegaram desde ' || to_char(v_desde at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || '. Na fila: ' || v_fila || ' sem tratamento.',
            '#publicacoes');
  end if;
  return jsonb_build_object('ok', true, 'responsavel', v_nome, 'desde', v_desde, 'novas', v_novas, 'fila', v_fila, 'avisou', v_novas > 0 and p_gravar);
end $$;
revoke all on function public.publicacoes_avisar_responsavel(boolean) from public, anon, authenticated;
grant execute on function public.publicacoes_avisar_responsavel(boolean) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'publicacoes-aviso-np';
    perform cron.schedule('publicacoes-aviso-np', '27 11-22 * * *', 'select public.publicacoes_avisar_responsavel(true)');
  end if;
end $$;
