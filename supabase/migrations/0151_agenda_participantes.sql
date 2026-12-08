-- 0151 — Agenda: convidar participantes para um compromisso (07/12/2026)
-- Pedido da sócia: ao marcar um compromisso, convidar pessoas da equipe; cada convidada é avisada e o horário entra na agenda dela
-- (e na Agenda Google dela, se a sincronização estiver ligada).
--
-- Como funciona:
--   • o compromisso de quem marcou é o original; cada convidado recebe uma CÓPIA em sua própria agenda, com convite_de = id do original;
--   • a sincronização com o Google não muda: ela já leva cada linha de agenda_eventos (origem 'painel') para a agenda do dono da linha;
--   • agenda_participantes(evento, colaboradores[]) define o conjunto de convidados: cria as cópias que faltam, reativa as canceladas,
--     cancela as de quem saiu e avisa no sino;
--   • editar o original (título, horário, local, observações, tipo, cliente, processo, link) atualiza as cópias; cancelar o original cancela as cópias;
--     mudança de horário e cancelamento avisam os convidados.
-- Não é convite do Google: não há aceitar/recusar. A cópia é da pessoa convidada: se ela a alterar, a próxima edição do original prevalece.
-- Reversão: drop trigger agenda_convites_propagar on public.agenda_eventos; drop function public.agenda_convites_propagar(),
--           public.agenda_participantes(uuid, uuid[]); as cópias já criadas ficam como compromissos comuns (a coluna convite_de pode permanecer).

alter table public.agenda_eventos add column if not exists convite_de uuid references public.agenda_eventos(id) on delete set null;
create index if not exists agenda_eventos_convite_de_idx on public.agenda_eventos (convite_de) where convite_de is not null;
comment on column public.agenda_eventos.convite_de is 'Cópia de um compromisso na agenda de um convidado: aponta para o compromisso original (0151).';

-- a visão da Agenda passa a trazer convite_de (coluna nova no fim; o restante é a definição em produção, sem alteração)
create or replace view public.v_agenda with (security_invoker = true) as
select e.id, e.titulo, e.inicio, e.fim, e.dia_inteiro, e.colaborador_id, co.nome as colaborador_nome, e.cliente_id, c.nome as cliente_nome, e.processo_id, p.numero_cnj,
       e.tarefa_id, e.tipo, e.local, e.descricao, e.link, e.origem, e.google_event_id is not null as no_google, e.cancelado, e.sincronizado_em, e.updated_at, e.lead_id,
       l.nome as lead_nome, e.convite_de
  from public.agenda_eventos e
  left join public.colaboradores co on co.id = e.colaborador_id
  left join public.clientes c on c.id = e.cliente_id
  left join public.processos p on p.id = e.processo_id
  left join public.leads l on l.id = e.lead_id;

create or replace function public.agenda_participantes(p_evento uuid, p_colabs uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.agenda_eventos; quem text; quando text; alvo uuid[]; c record; n_novos int := 0; n_fora int := 0;
begin
  if not public.sou_equipe() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into e from public.agenda_eventos where id = p_evento;
  if e.id is null then raise exception 'Compromisso não encontrado.' using errcode = 'P0002'; end if;
  if e.convite_de is not null then raise exception 'Este compromisso é um convite: os participantes são definidos por quem marcou.' using errcode = '22023'; end if;
  if e.tarefa_id is not null then raise exception 'Prazo ou tarefa não recebe participantes.' using errcode = '22023'; end if;

  select coalesce(array_agg(distinct co.id), '{}') into alvo
    from public.colaboradores co
   where co.id = any(coalesce(p_colabs, '{}')) and co.ativo is distinct from false and co.id is distinct from e.colaborador_id
     and not e.cancelado;
  quem := coalesce(public.nome_perfil(auth.uid()), (select nome from public.colaboradores where id = e.colaborador_id), 'Alguém');
  quando := case when e.dia_inteiro then to_char(e.inicio at time zone 'America/Sao_Paulo', 'DD/MM') || ' (dia inteiro)'
                 else to_char(e.inicio at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') end;

  -- quem saiu da lista: a cópia é cancelada (a sincronização tira da Agenda Google)
  for c in select x.id, co.perfil_id from public.agenda_eventos x left join public.colaboradores co on co.id = x.colaborador_id
            where x.convite_de = e.id and not x.cancelado and not (x.colaborador_id = any(alvo)) loop
    update public.agenda_eventos set cancelado = true where id = c.id; n_fora := n_fora + 1;
    if c.perfil_id is not null and c.perfil_id is distinct from auth.uid() and not e.cancelado then
      insert into public.notificacoes (perfil_id, titulo, texto, link) values (c.perfil_id, quem || ' retirou você de um compromisso', left(e.titulo, 120) || ' · ' || quando, '#agenda');
    end if;
  end loop;

  -- quem entrou: cria a cópia, ou reativa a que estava cancelada
  for c in select co.id, co.perfil_id,
                  (select x.id from public.agenda_eventos x where x.convite_de = e.id and x.colaborador_id = co.id order by x.cancelado, x.created_at desc limit 1) as copia,
                  (select x.cancelado from public.agenda_eventos x where x.convite_de = e.id and x.colaborador_id = co.id order by x.cancelado, x.created_at desc limit 1) as cancelada
             from public.colaboradores co where co.id = any(alvo) loop
    if c.copia is not null and not c.cancelada then continue; end if;
    if c.copia is not null then
      update public.agenda_eventos set cancelado = false, titulo = e.titulo, inicio = e.inicio, fim = e.fim, dia_inteiro = e.dia_inteiro, local = e.local, descricao = e.descricao,
             tipo = e.tipo, cliente_id = e.cliente_id, processo_id = e.processo_id, link = e.link where id = c.copia;
    else
      insert into public.agenda_eventos (titulo, inicio, fim, dia_inteiro, colaborador_id, cliente_id, processo_id, tipo, local, descricao, link, origem, convite_de)
      values (e.titulo, e.inicio, e.fim, e.dia_inteiro, c.id, e.cliente_id, e.processo_id, e.tipo, e.local, e.descricao, e.link, 'painel', e.id);
    end if;
    n_novos := n_novos + 1;
    if c.perfil_id is not null and c.perfil_id is distinct from auth.uid() then
      insert into public.notificacoes (perfil_id, titulo, texto, link)
      values (c.perfil_id, quem || ' convidou você: ' || left(e.titulo, 100), quando || coalesce(' · ' || nullif(e.local, ''), ''), '#agenda');
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'convidados', coalesce(array_length(alvo, 1), 0), 'novos', n_novos, 'retirados', n_fora);
end $$;
revoke all on function public.agenda_participantes(uuid, uuid[]) from public, anon;
grant execute on function public.agenda_participantes(uuid, uuid[]) to authenticated;

create or replace function public.agenda_convites_propagar() returns trigger
language plpgsql security definer set search_path = public as $$
declare quem text; quando text; mudou_hora boolean; c record;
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
      if c.perfil_id is not null and c.perfil_id is distinct from auth.uid() then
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
      if mudou_hora and c.perfil_id is not null and c.perfil_id is distinct from auth.uid() then
        insert into public.notificacoes (perfil_id, titulo, texto, link) values (c.perfil_id, quem || ' mudou o horário de um compromisso', left(new.titulo, 120) || ' · agora ' || quando, '#agenda');
      end if;
    end loop;
  end if;
  return new;
end $$;

drop trigger if exists agenda_convites_propagar on public.agenda_eventos;
create trigger agenda_convites_propagar after update on public.agenda_eventos
  for each row execute function public.agenda_convites_propagar();
