-- 0155 — Recorrência de tarefas e de compromissos (pedido da sócia, 09/12/2026)
--
-- Tarefa: marca "repetir" (diária = todo dia útil, semanal, mensal) e, se quiser, até quando. A próxima tarefa nasce
--   quando a atual é concluída, com o prazo seguinte da série (nunca no passado). Cancelar ou excluir encerra a série.
--   Não vale para etapas de cadeia de prazo.
-- Compromisso: ao salvar com "repetir", a função agenda_repetir cria as demais datas até o dia informado (cada data é
--   um compromisso próprio, editável e cancelável sozinho). Convidados do primeiro entram em todas, com UM aviso só.
--   agenda_serie_cancelar cancela o compromisso e os seguintes da mesma série, também com um aviso só por convidado.
-- Nada muda para tarefas e compromissos que não se repetem.

-- ---------- 1. Tarefas ----------
alter table public.tarefas add column if not exists recorrencia text;
alter table public.tarefas add column if not exists recorrencia_ate date;
alter table public.tarefas add column if not exists recorrencia_de uuid references public.tarefas(id) on delete set null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tarefas_recorrencia_chk') then
    alter table public.tarefas add constraint tarefas_recorrencia_chk check (recorrencia is null or recorrencia in ('diaria', 'semanal', 'mensal'));
  end if;
end $$;
create index if not exists tarefas_recorrencia_idx on public.tarefas (id) where recorrencia is not null;
create index if not exists tarefas_recorrencia_de_idx on public.tarefas (recorrencia_de) where recorrencia_de is not null;
comment on column public.tarefas.recorrencia is 'Tarefa que se repete: diaria (dia útil), semanal ou mensal. A seguinte nasce ao concluir esta (0155).';
comment on column public.tarefas.recorrencia_ate is 'Último dia em que a série pode gerar tarefa. Vazio = sem fim.';
comment on column public.tarefas.recorrencia_de is 'Tarefa anterior da mesma série (a que, concluída, gerou esta).';

create or replace function public.tarefa_recorrencia_tg() returns trigger
language plpgsql security definer set search_path = public as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; base date; prox date; n int := 0; desloc int;
begin
  if new.status is distinct from 'concluida' or old.status = 'concluida' or new.recorrencia is null or new.cadeia_id is not null then return new; end if;
  -- reaberta e concluída de novo: a seguinte já existe
  if exists (select 1 from public.tarefas x where x.recorrencia_de = new.id) then return new; end if;
  base := coalesce(new.prazo, hoje); prox := base;
  loop
    n := n + 1;
    if n > 800 then return new; end if;
    prox := case new.recorrencia when 'diaria' then prox + 1
                                 when 'semanal' then base + 7 * n
                                 else (base + make_interval(months => n))::date end;
    if new.recorrencia = 'diaria' and not public.dia_util(prox) then continue; end if;
    exit when prox >= hoje;
  end loop;
  if new.recorrencia_ate is not null and prox > new.recorrencia_ate then return new; end if;
  desloc := case when new.fatal_em is not null and new.prazo is not null then greatest(new.fatal_em - new.prazo, 0) else 0 end;
  insert into public.tarefas (titulo, descricao, cliente_id, contrato_id, processo_id, responsavel_id, nucleo, prazo, hora, prazo_fatal, fatal_em,
                              prioridade, natureza, status, recorrencia, recorrencia_ate, recorrencia_de)
  values (new.titulo, new.descricao, new.cliente_id, new.contrato_id, new.processo_id, new.responsavel_id, new.nucleo, prox, new.hora,
          coalesce(new.prazo_fatal, false), case when coalesce(new.prazo_fatal, false) then prox + desloc end,
          coalesce(new.prioridade, 2), new.natureza, 'aberta', new.recorrencia, new.recorrencia_ate, new.id);
  return new;
end $$;

drop trigger if exists tarefas_recorrencia on public.tarefas;
create trigger tarefas_recorrencia after update of status on public.tarefas
  for each row when (new.status = 'concluida' and old.status is distinct from 'concluida' and new.recorrencia is not null)
  execute function public.tarefa_recorrencia_tg();

-- ---------- 2. Compromissos ----------
alter table public.agenda_eventos add column if not exists recorrencia text;
alter table public.agenda_eventos add column if not exists serie_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'agenda_eventos_recorrencia_chk') then
    alter table public.agenda_eventos add constraint agenda_eventos_recorrencia_chk check (recorrencia is null or recorrencia in ('diaria', 'semanal', 'mensal'));
  end if;
end $$;
create index if not exists agenda_eventos_serie_idx on public.agenda_eventos (serie_id, inicio) where serie_id is not null;
comment on column public.agenda_eventos.recorrencia is 'Compromisso que se repete: diaria (dia útil), semanal ou mensal (0155).';
comment on column public.agenda_eventos.serie_id is 'Id do primeiro compromisso da série a que este pertence (0155).';

-- a visão ganha as duas colunas no fim; continua obedecendo às regras de acesso de quem consulta
create or replace view public.v_agenda with (security_invoker = true) as
select e.id, e.titulo, e.inicio, e.fim, e.dia_inteiro, e.colaborador_id, co.nome as colaborador_nome, e.cliente_id, c.nome as cliente_nome, e.processo_id, p.numero_cnj,
       e.tarefa_id, e.tipo, e.local, e.descricao, e.link, e.origem, e.google_event_id is not null as no_google, e.cancelado, e.sincronizado_em, e.updated_at, e.lead_id,
       l.nome as lead_nome, e.convite_de, e.recorrencia, e.serie_id
  from public.agenda_eventos e
  left join public.colaboradores co on co.id = e.colaborador_id
  left join public.clientes c on c.id = e.cliente_id
  left join public.processos p on p.id = e.processo_id
  left join public.leads l on l.id = e.lead_id;

-- propagação para as cópias dos convidados: igual à 0151, com uma chave de sessão para calar os avisos quando a série inteira é cancelada
create or replace function public.agenda_convites_propagar() returns trigger
language plpgsql security definer set search_path = public as $$
declare quem text; quando text; mudou_hora boolean; c record; calado boolean := coalesce(current_setting('np.agenda_sem_aviso', true), '') = '1';
begin
  if new.convite_de is not null then return new; end if;
  if not exists (select 1 from public.agenda_eventos x where x.convite_de = new.id and not x.cancelado) then return new; end if;
  quem := coalesce(public.nome_perfil(auth.uid()), (select nome from public.colaboradores where id = new.colaborador_id), 'Alguém');
  quando := case when new.dia_inteiro then to_char(new.inicio at time zone 'America/Sao_Paulo', 'DD/MM') || ' (dia inteiro)'
                 else to_char(new.inicio at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') end;

  if new.cancelado and not old.cancelado then
    for c in select x.id, co.perfil_id from public.agenda_eventos x left join public.colaboradores co on co.id = x.colaborador_id
              where x.convite_de = new.id and not x.cancelado loop
      update public.agenda_eventos set cancelado = true where id = c.id;
      if not calado and c.perfil_id is not null and c.perfil_id is distinct from auth.uid() then
        insert into public.notificacoes (perfil_id, titulo, texto, link) values (c.perfil_id, quem || ' cancelou um compromisso', left(new.titulo, 120) || ' · ' || quando, '#agenda');
      end if;
    end loop;
    return new;
  end if;

  if (new.titulo, new.inicio, new.fim, new.dia_inteiro, new.local, new.descricao, new.tipo, new.cliente_id, new.processo_id, new.link)
     is distinct from (old.titulo, old.inicio, old.fim, old.dia_inteiro, old.local, old.descricao, old.tipo, old.cliente_id, old.processo_id, old.link) then
    mudou_hora := (new.inicio, new.fim, new.dia_inteiro) is distinct from (old.inicio, old.fim, old.dia_inteiro);
    for c in select x.id, co.perfil_id from public.agenda_eventos x left join public.colaboradores co on co.id = x.colaborador_id
              where x.convite_de = new.id and not x.cancelado loop
      update public.agenda_eventos set titulo = new.titulo, inicio = new.inicio, fim = new.fim, dia_inteiro = new.dia_inteiro, local = new.local, descricao = new.descricao,
             tipo = new.tipo, cliente_id = new.cliente_id, processo_id = new.processo_id, link = new.link where id = c.id;
      if not calado and mudou_hora and c.perfil_id is not null and c.perfil_id is distinct from auth.uid() then
        insert into public.notificacoes (perfil_id, titulo, texto, link) values (c.perfil_id, quem || ' mudou o horário de um compromisso', left(new.titulo, 120) || ' · agora ' || quando, '#agenda');
      end if;
    end loop;
  end if;
  return new;
end $$;

create or replace function public.agenda_repetir(p_evento uuid, p_frequencia text, p_ate date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.agenda_eventos; ini_l timestamp; dur interval; d timestamp; k int := 0; n int := 0; novo uuid; teto date; quem text; rot text; c record;
begin
  if not public.sou_equipe() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if p_frequencia is null or p_frequencia not in ('diaria', 'semanal', 'mensal') then raise exception 'Escolha como o compromisso se repete.' using errcode = '22023'; end if;
  select * into e from public.agenda_eventos where id = p_evento;
  if e.id is null then raise exception 'Compromisso não encontrado.' using errcode = 'P0002'; end if;
  if e.cancelado then raise exception 'Compromisso cancelado não se repete.' using errcode = '22023'; end if;
  if e.convite_de is not null then raise exception 'Este compromisso é um convite: a repetição é definida por quem marcou.' using errcode = '22023'; end if;
  if e.tarefa_id is not null then raise exception 'Prazo ou tarefa: use a repetição da própria tarefa.' using errcode = '22023'; end if;
  if e.lead_id is not null then raise exception 'Reunião marcada no CRM não se repete por aqui.' using errcode = '22023'; end if;
  if e.origem = 'google' then raise exception 'Compromisso vindo do Google: a repetição é definida por lá.' using errcode = '22023'; end if;
  if e.serie_id is not null then raise exception 'Este compromisso já faz parte de uma repetição.' using errcode = '22023'; end if;

  ini_l := e.inicio at time zone 'America/Sao_Paulo'; dur := coalesce(e.fim - e.inicio, interval '1 hour');
  if p_ate is null or p_ate <= ini_l::date then raise exception 'Informe até quando o compromisso se repete (uma data depois do primeiro dia).' using errcode = '22023'; end if;
  teto := (ini_l::date + case p_frequencia when 'diaria' then interval '6 months' when 'semanal' then interval '1 year' else interval '2 years' end)::date;
  if p_ate > teto then
    raise exception '%', case p_frequencia when 'diaria' then 'A repetição diária vai no máximo até 6 meses depois do primeiro dia.'
                                          when 'semanal' then 'A repetição semanal vai no máximo até 1 ano depois do primeiro dia.'
                                          else 'A repetição mensal vai no máximo até 2 anos depois do primeiro dia.' end using errcode = '22023';
  end if;

  update public.agenda_eventos set recorrencia = p_frequencia, serie_id = e.id where id = e.id;
  update public.agenda_eventos set recorrencia = p_frequencia, serie_id = e.id where convite_de = e.id and not cancelado;
  loop
    k := k + 1;
    exit when k > 800;
    d := case p_frequencia when 'diaria' then ini_l + make_interval(days => k)
                           when 'semanal' then ini_l + make_interval(days => 7 * k)
                           else ini_l + make_interval(months => k) end;
    exit when d::date > p_ate;
    if p_frequencia = 'diaria' and not public.dia_util(d::date) then continue; end if;
    insert into public.agenda_eventos (titulo, inicio, fim, dia_inteiro, colaborador_id, cliente_id, processo_id, tipo, local, descricao, link, origem, finalidade, recorrencia, serie_id)
    values (e.titulo, d at time zone 'America/Sao_Paulo', (d at time zone 'America/Sao_Paulo') + dur, e.dia_inteiro, e.colaborador_id, e.cliente_id, e.processo_id, e.tipo,
            e.local, e.descricao, e.link, 'painel', e.finalidade, p_frequencia, e.id)
    returning id into novo;
    -- quem foi convidado para o primeiro entra em cada data, sem um aviso por dia
    insert into public.agenda_eventos (titulo, inicio, fim, dia_inteiro, colaborador_id, cliente_id, processo_id, tipo, local, descricao, link, origem, convite_de, recorrencia, serie_id)
    select e.titulo, d at time zone 'America/Sao_Paulo', (d at time zone 'America/Sao_Paulo') + dur, e.dia_inteiro, x.colaborador_id, e.cliente_id, e.processo_id, e.tipo,
           e.local, e.descricao, e.link, 'painel', novo, p_frequencia, e.id
      from public.agenda_eventos x where x.convite_de = e.id and not x.cancelado and x.colaborador_id is not null;
    n := n + 1;
  end loop;

  quem := coalesce(public.nome_perfil(auth.uid()), (select nome from public.colaboradores where id = e.colaborador_id), 'Alguém');
  rot := case p_frequencia when 'diaria' then 'Todo dia útil' when 'semanal' then 'Toda semana' else 'Todo mês' end;
  for c in select distinct co.perfil_id from public.agenda_eventos x join public.colaboradores co on co.id = x.colaborador_id
            where x.convite_de = e.id and not x.cancelado and co.perfil_id is not null and co.perfil_id is distinct from auth.uid() loop
    insert into public.notificacoes (perfil_id, titulo, texto, link)
    values (c.perfil_id, quem || ' marcou um compromisso que se repete', left(e.titulo, 100) || ' · ' || lower(rot) || ', até ' || to_char(p_ate, 'DD/MM/YYYY'), '#agenda');
  end loop;
  return jsonb_build_object('ok', true, 'criados', n, 'ate', p_ate);
end $$;
revoke all on function public.agenda_repetir(uuid, text, date) from public, anon;
grant execute on function public.agenda_repetir(uuid, text, date) to authenticated;

create or replace function public.agenda_serie_cancelar(p_evento uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.agenda_eventos; n int := 0; quem text; perfis uuid[]; pf uuid;
begin
  if not public.sou_equipe() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into e from public.agenda_eventos where id = p_evento;
  if e.id is null then raise exception 'Compromisso não encontrado.' using errcode = 'P0002'; end if;
  if e.convite_de is not null then raise exception 'Este compromisso é um convite: quem marcou é que cancela a repetição.' using errcode = '22023'; end if;
  if e.serie_id is null then raise exception 'Este compromisso não faz parte de uma repetição.' using errcode = '22023'; end if;

  select coalesce(array_agg(distinct co.perfil_id), '{}') into perfis
    from public.agenda_eventos o join public.agenda_eventos x on x.convite_de = o.id and not x.cancelado
    join public.colaboradores co on co.id = x.colaborador_id
   where o.serie_id = e.serie_id and o.convite_de is null and not o.cancelado and o.inicio >= e.inicio
     and co.perfil_id is not null and co.perfil_id is distinct from auth.uid();

  perform set_config('np.agenda_sem_aviso', '1', true);
  update public.agenda_eventos set cancelado = true where serie_id = e.serie_id and convite_de is null and not cancelado and inicio >= e.inicio;
  get diagnostics n = row_count;
  perform set_config('np.agenda_sem_aviso', '', true);

  quem := coalesce(public.nome_perfil(auth.uid()), 'Alguém');
  foreach pf in array perfis loop
    insert into public.notificacoes (perfil_id, titulo, texto, link)
    values (pf, quem || ' cancelou um compromisso que se repetia', left(e.titulo, 100) || ' · a partir de ' || to_char(e.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'), '#agenda');
  end loop;
  return jsonb_build_object('ok', true, 'cancelados', n);
end $$;
revoke all on function public.agenda_serie_cancelar(uuid) from public, anon;
grant execute on function public.agenda_serie_cancelar(uuid) to authenticated;

-- conferência: a visão da agenda continua com security_invoker
do $$ begin
  if not exists (select 1 from pg_class where oid = 'public.v_agenda'::regclass and reloptions::text ilike '%security_invoker=true%') then
    raise exception 'v_agenda ficou sem security_invoker';
  end if;
end $$;
