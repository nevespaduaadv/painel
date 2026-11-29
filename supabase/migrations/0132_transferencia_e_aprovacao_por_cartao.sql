-- 0132 · Pedidos da sócia, 29/11/2026. Idempotente.
--   A) Transferir o que está com uma pessoa para outra (realocação, saída de colaborador). Só administradoras.
--      Move apenas o que está em aberto: tarefas abertas, processos, negociações não concluídas, monitoramentos e
--      providências por fazer. O que já foi feito continua com quem fez (histórico e autoria não mudam).
--      A trava de acesso continua valendo: quem recebe precisa conseguir abrir o que recebe.
--   B) Aviso de conteúdo para aprovação também quando o cartão da Produção entra na lista "Aguardando aprovação"
--      (antes, só ao usar "Enviar para a pauta"). Sem aviso em dobro: a pauta criada a partir desse cartão não avisa de novo.

-- =====================================================================================================
-- A) TRANSFERÊNCIA
-- =====================================================================================================
create or replace function public.transferencia_previa(p_de uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'Só administradoras transferem responsabilidades.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'tarefas',      (select count(*) from public.tarefas where responsavel_id = p_de and status in ('aberta','em_andamento')),
    'processos',    (select count(*) from public.processos where responsavel_id = p_de),
    'negociacoes',  (select count(*) from public.negociacoes where responsavel_id = p_de and etapa <> 'concluido'),
    'monitoramentos', (select count(*) from public.monitoramentos where responsavel_id = p_de),
    'providencias', (select count(*) from public.providencias where responsavel_id = p_de and status in ('a_fazer','em_andamento')));
end $$;
revoke all on function public.transferencia_previa(uuid) from public, anon;
grant execute on function public.transferencia_previa(uuid) to authenticated;

create or replace function public.transferir_responsabilidades(p_de uuid, p_para uuid, p_itens text[], p_motivo text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb := '{}'::jsonb; n int; nome_de text; nome_para text;
begin
  if not public.sou_admin() then raise exception 'Só administradoras transferem responsabilidades.' using errcode = '42501'; end if;
  if p_de is null or p_para is null or p_de = p_para then raise exception 'Escolha duas pessoas diferentes.'; end if;
  select nome into nome_de from public.colaboradores where id = p_de;
  select nome into nome_para from public.colaboradores where id = p_para and ativo is distinct from false;
  if nome_de is null then raise exception 'Pessoa de origem não encontrada.'; end if;
  if nome_para is null then raise exception 'Quem recebe precisa estar ativo.'; end if;
  perform set_config('np.motivo_transferencia', coalesce(nullif(trim(p_motivo), ''), 'Transferência de ' || nome_de || ' para ' || nome_para), true);
  if 'tarefas' = any(p_itens) then
    update public.tarefas set responsavel_id = p_para where responsavel_id = p_de and status in ('aberta','em_andamento');
    get diagnostics n = row_count; r := r || jsonb_build_object('tarefas', n);
  end if;
  if 'processos' = any(p_itens) then
    update public.processos set responsavel_id = p_para where responsavel_id = p_de;
    get diagnostics n = row_count; r := r || jsonb_build_object('processos', n);
  end if;
  if 'negociacoes' = any(p_itens) then
    update public.negociacoes set responsavel_id = p_para where responsavel_id = p_de and etapa <> 'concluido';
    get diagnostics n = row_count; r := r || jsonb_build_object('negociacoes', n);
  end if;
  if 'monitoramentos' = any(p_itens) then
    update public.monitoramentos set responsavel_id = p_para where responsavel_id = p_de;
    get diagnostics n = row_count; r := r || jsonb_build_object('monitoramentos', n);
  end if;
  if 'providencias' = any(p_itens) then
    update public.providencias set responsavel_id = p_para where responsavel_id = p_de and status in ('a_fazer','em_andamento');
    get diagnostics n = row_count; r := r || jsonb_build_object('providencias', n);
  end if;
  return r;
end $$;
revoke all on function public.transferir_responsabilidades(uuid, uuid, text[], text) from public, anon;
grant execute on function public.transferir_responsabilidades(uuid, uuid, text[], text) to authenticated;

-- =====================================================================================================
-- B) APROVAÇÃO PELO CARTÃO
-- =====================================================================================================
create or replace function public.aprovacao_avisar(p_titulo text, p_formato text, p_data date, p_link_criativo text, p_anexos text, p_ref text, p_onde text) returns void
language plpgsql security definer set search_path = public as $$
declare quem text; ap uuid; canais text; canal text; painel text; quando text; msg text;
begin
  quem := coalesce((select b.marca from public.mencoes_base() b where b.perfil_id = auth.uid()), 'Equipe');
  quando := case when p_data is not null then ' · previsto para ' || to_char(p_data, 'DD/MM') else '' end;
  for ap in select (jsonb_array_elements_text(coalesce(dados->'aprovadores', '[]'::jsonb)))::uuid from public.escritorio where id = 'marketing_aprovacao' loop
    insert into public.notificacoes (perfil_id, titulo, texto, link)
    values (ap, 'Conteúdo para aprovação: ' || left(p_titulo, 80), quem || ' enviou para aprovação' || quando || '.', p_onde);
  end loop;
  select nullif(dados->>'canal_aprovacao', '') into canais from public.escritorio where id = 'discord';
  if canais is not null then
    painel := public.painel_url();
    msg := '🗂️ **Novo conteúdo para aprovação**' || E'\n' || '**' || left(p_titulo, 200) || '**' || coalesce(' · ' || nullif(p_formato, ''), '') || quando || E'\n' || 'Enviado por ' || quem
        || case when nullif(p_link_criativo, '') is not null then E'\n' || 'Criativo: ' || p_link_criativo else '' end
        || case when nullif(p_anexos, '') is not null then E'\n' || 'Anexos no cartão: ' || left(p_anexos, 600) else '' end
        || E'\n' || 'Abrir: ' || coalesce(painel, '') || '/' || p_onde;
    for canal in select distinct x from regexp_split_to_table(canais, '[^0-9]+') x where length(x) between 15 and 22 loop
      insert into public.discord_fila (canal_discord, texto, referencia) values (canal, msg, p_ref);
    end loop;
  end if;
end $$;
revoke all on function public.aprovacao_avisar(text, text, date, text, text, text, text) from public, anon, authenticated;

-- pauta: igual à 0131, mas não avisa de novo quando vem de um cartão que já avisou ao entrar em "Aguardando aprovação"
create or replace function public.pauta_aprovacao_avisar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'em_aprovacao' then return null; end if;
  if tg_op = 'UPDATE' and old.status = 'em_aprovacao' then return null; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.mkt_producao m where m.coluna = 'aprovacao' and m.pauta_id is null and not m.arquivado
                                   and lower(trim(m.titulo)) = lower(trim(new.titulo)) and m.updated_at > now() - interval '30 days') then return null; end if;
  perform public.aprovacao_avisar(new.titulo, new.formato, new.data_prevista, new.link_criativo,
    substring(coalesce(new.descricao, '') from 'Anexos no cartão de produção: ([^\n]+)'), 'pauta:' || new.id::text, '#marketing');
  return null;
exception when others then return null;
end $$;

create or replace function public.cartao_aprovacao_avisar() returns trigger
language plpgsql security definer set search_path = public as $$
declare anexos text;
begin
  if new.coluna <> 'aprovacao' or new.arquivado or new.pauta_id is not null then return null; end if;
  if tg_op = 'UPDATE' and old.coluna = 'aprovacao' then return null; end if;
  select string_agg(a->>'nome', ', ') into anexos from jsonb_array_elements(coalesce(new.anexos, '[]'::jsonb)) a;
  perform public.aprovacao_avisar(new.titulo, null, new.data_entrega, null, anexos, 'cartao:' || new.id::text, '#mkt-producao');
  return null;
exception when others then return null;
end $$;
drop trigger if exists cartao_aprovacao_avisar_trg on public.mkt_producao;
create trigger cartao_aprovacao_avisar_trg after insert or update of coluna on public.mkt_producao
  for each row execute procedure public.cartao_aprovacao_avisar();

select 'ok 0132' as resultado;

-- PARA DESFAZER
-- drop trigger if exists cartao_aprovacao_avisar_trg on public.mkt_producao;
-- reaplicar pauta_aprovacao_avisar da 0131
-- drop function if exists public.transferir_responsabilidades(uuid, uuid, text[], text); drop function if exists public.transferencia_previa(uuid);
