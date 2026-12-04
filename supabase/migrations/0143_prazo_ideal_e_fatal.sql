-- 0143 — Prazo ideal e prazo fatal na mesma tarefa (04/12/2026, sócia; parecer do coordenador jurídico e da controller, itens 1.1, 1.2 e 1.4)
-- Até aqui a tarefa tinha UMA data (prazo) e uma marca "fatal". Passa a ter duas:
--   prazo     = prazo ideal (meta interna); é por ele que as listas ordenam e contam atraso;
--   fatal_em  = prazo fatal (data-limite), mostrado ao lado do ideal.
-- A marca prazo_fatal continua existindo: diz qual tarefa carrega o prazo fatal (contagens e filtros). Toda tarefa marcada tem fatal_em.
-- Decisões da sócia (04/12): as duas datas são lançadas à mão no início; o ideal vem antes e o fatal aparece em seguida;
-- o fatal de PROC, ADM1 e REVI não muda, salvo correção por quem tem acesso a Publicações (Jurídico ou administração), com motivo e registro.
-- Carga: nas tarefas hoje marcadas como fatais, fatal_em recebe a data atual do prazo (ideal = fatal até alguém ajustar). Nenhuma data muda.
-- Idempotente.

alter table public.tarefas add column if not exists motivo_fatal text;

-- o histórico ganha o evento "prazo fatal corrigido"
do $$ begin
  alter table public.tarefa_eventos drop constraint if exists tarefa_eventos_tipo_check;
  alter table public.tarefa_eventos add constraint tarefa_eventos_tipo_check check (tipo = any (array['criada', 'reatribuida', 'prazo_alterado', 'status', 'concluida', 'reaberta', 'cancelada',
    'comentario', 'editada', 'encaminhada', 'respondida', 'trabalho', 'anexo', 'fatal_corrigido']));
end $$;

-- quem pode corrigir um prazo fatal: quem acessa Publicações (área Jurídico) ou a administração
create or replace function public.pode_corrigir_fatal() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.sou_admin(), false) or coalesce(public.tem_acesso('juridico'), false)
$$;
revoke all on function public.pode_corrigir_fatal() from public, anon;
grant execute on function public.pode_corrigir_fatal() to authenticated, service_role;

create or replace function public.tarefas_fatal_tg() returns trigger language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if new.fatal_em is null and coalesce(new.prazo_fatal, false) then new.fatal_em := new.prazo; end if;      -- caminho antigo: só a marca
    if new.fatal_em is not null and new.prazo is null then new.prazo := new.fatal_em; end if;                  -- só o fatal informado: o ideal nasce igual
    new.motivo_fatal := null;
  else
    -- caminho antigo (tela ainda sem as duas datas): marcar ou desmarcar "prazo fatal"
    if new.fatal_em is not distinct from old.fatal_em and new.prazo_fatal is distinct from old.prazo_fatal then
      if coalesce(new.prazo_fatal, false) then new.fatal_em := coalesce(new.fatal_em, new.prazo); else new.fatal_em := null; end if;
    end if;
    if new.fatal_em is distinct from old.fatal_em then
      if old.fatal_em is not null and eu is not null then
        if nullif(btrim(coalesce(new.motivo_fatal, '')), '') is null then
          raise exception 'Para corrigir o prazo fatal, informe o motivo' using errcode = 'P0001';
        end if;
        if new.natureza in ('PROC', 'ADM1', 'REVI') and not public.pode_corrigir_fatal() then
          raise exception 'O prazo fatal desta tarefa não pode ser alterado. Quem tem acesso a Publicações pode corrigir, informando o motivo.' using errcode = 'P0001';
        end if;
      end if;
      if new.fatal_em is null then new.prazo_fatal := false; end if;
    else
      new.motivo_fatal := null;   -- só vale para a gravação que muda o fatal
    end if;
  end if;
  if eu is not null and new.prazo is not null and new.fatal_em is not null and new.prazo > new.fatal_em
     and (tg_op = 'INSERT' or new.prazo is distinct from old.prazo or new.fatal_em is distinct from old.fatal_em) then
    raise exception 'O prazo ideal (%) não pode ficar depois do prazo fatal (%)', to_char(new.prazo, 'DD/MM/YYYY'), to_char(new.fatal_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists tarefas_fatal on public.tarefas;
create trigger tarefas_fatal before insert or update on public.tarefas for each row execute function public.tarefas_fatal_tg();

-- registro no histórico da tarefa e aviso a quem abriu
create or replace function public.tarefas_fatal_hist_tg() returns trigger language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); meu text;
begin
  if old.fatal_em is not null and new.fatal_em is distinct from old.fatal_em then
    meu := public.nome_perfil(eu);
    insert into public.tarefa_eventos (tarefa_id, tipo, de, para, nota, autor, autor_nome)
    values (new.id, 'fatal_corrigido', to_char(old.fatal_em, 'DD/MM/YYYY'), coalesce(to_char(new.fatal_em, 'DD/MM/YYYY'), 'sem prazo fatal'), nullif(btrim(coalesce(new.motivo_fatal, '')), ''), eu, meu);
    if eu is not null and new.created_by is distinct from eu then
      perform public.notificar(new.created_by, 'Prazo fatal corrigido', coalesce(meu, 'Alguém') || ' corrigiu o prazo fatal de "' || left(new.titulo, 90) || '": de ' || to_char(old.fatal_em, 'DD/MM') || ' para ' ||
        coalesce(to_char(new.fatal_em, 'DD/MM'), 'sem prazo fatal') || coalesce(' — ' || nullif(btrim(new.motivo_fatal), ''), ''), '#tarefas/' || new.id);
    end if;
  end if;
  return null;
exception when others then return null;   -- o registro nunca impede a gravação
end $$;
drop trigger if exists tarefas_fatal_hist on public.tarefas;
create trigger tarefas_fatal_hist after update of fatal_em on public.tarefas for each row execute function public.tarefas_fatal_hist_tg();

-- Agenda: o compromisso "PRAZO FATAL: …" que a tarefa fatal sem horário cria passa a ficar no dia do prazo fatal (era o dia do prazo)
create or replace function public.tarefa_para_agenda() returns trigger language plpgsql security definer set search_path = public as $$
declare ini timestamptz; fim timestamptz; inteiro boolean; titulo text; cnome text; dia date;
begin
  if tg_op = 'DELETE' then delete from public.agenda_eventos where tarefa_id = old.id; return old; end if;
  if new.prazo is null or new.status in ('cancelada') or (new.hora is null and not new.prazo_fatal) then
    update public.agenda_eventos set cancelado = true where tarefa_id = new.id and not cancelado; return new;
  end if;
  inteiro := new.hora is null;
  dia := case when inteiro and new.prazo_fatal then coalesce(new.fatal_em, new.prazo) else new.prazo end;
  ini := case when inteiro then (dia::timestamp) at time zone 'America/Sao_Paulo' else (new.prazo + new.hora) at time zone 'America/Sao_Paulo' end;
  fim := case when inteiro then ((dia + 1)::timestamp) at time zone 'America/Sao_Paulo' else ini + interval '1 hour' end;
  select nome into cnome from public.clientes where id = new.cliente_id;
  titulo := case when new.prazo_fatal and inteiro then 'PRAZO FATAL: ' else '' end || new.titulo || coalesce(' — ' || cnome, '');
  insert into public.agenda_eventos (titulo, inicio, fim, dia_inteiro, colaborador_id, cliente_id, processo_id, tarefa_id, tipo, origem, cancelado, created_by)
  values (titulo, ini, fim, inteiro, new.responsavel_id, new.cliente_id, new.processo_id, new.id, case when new.prazo_fatal and inteiro then 'prazo' else 'compromisso' end, 'tarefa', new.status = 'concluida', new.created_by)
  on conflict (tarefa_id) where tarefa_id is not null do update set titulo = excluded.titulo, inicio = excluded.inicio, fim = excluded.fim, dia_inteiro = excluded.dia_inteiro,
    colaborador_id = excluded.colaborador_id, cliente_id = excluded.cliente_id, processo_id = excluded.processo_id, tipo = excluded.tipo, cancelado = excluded.cancelado;
  return new;
end $$;
drop trigger if exists tarefa_agenda on public.tarefas;
create trigger tarefa_agenda after insert or delete or update of prazo, hora, prazo_fatal, fatal_em, titulo, responsavel_id, cliente_id, processo_id, status on public.tarefas
  for each row execute function public.tarefa_para_agenda();

-- carga única e silenciosa: fatal_em = prazo nas tarefas marcadas como fatais (sem auditoria, sem avisos, sem mexer em "atualizado em")
do $$
begin
  set local session_replication_role = replica;
  update public.tarefas set fatal_em = prazo where prazo_fatal and fatal_em is null and prazo is not null;
  set local session_replication_role = origin;
end $$;

select 'ok 0143' as resultado, (select count(*) from public.tarefas where fatal_em is not null) as com_fatal,
       (select count(*) from public.tarefas where prazo_fatal and fatal_em is null) as fatais_sem_data;
