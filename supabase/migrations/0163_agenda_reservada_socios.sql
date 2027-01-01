-- 0163 — Agenda: compromissos de quem é do núcleo Sócios ficam reservados (01/01/2027)
-- Pedido da sócia: a agenda da equipe continua aberta a todos; a de quem é do núcleo Sócios é vista por inteiro só entre as pessoas do
-- próprio núcleo. O restante da equipe sabe que há compromisso naquele horário ("Ocupado"), sem título, cliente, processo, local ou
-- participantes.
--
-- Regra (agenda_reservado):
--   • reservado = compromisso cujo dono é do núcleo Sócios;
--   • NÃO é reservado: audiência, perícia e prazo (campo Tipo); espelho de tarefa (a tarefa já aparece em Tarefas e prazos); reunião de
--     onboarding marcada pelo cliente; e o que a pessoa marcar como "Mostrar detalhes para a equipe" (coluna visivel_equipe);
--   • a cópia que vai para a agenda de um convidado segue o compromisso original: convite de alguém do núcleo Sócios é reservado também
--     na agenda do convidado (os colegas veem "Ocupado" nos dois); convite de alguém da equipe para uma pessoa do núcleo continua visível.
-- Quem vê os detalhes de um reservado (agenda_pode_ver): quem é do núcleo Sócios, o dono da linha (o convidado vê a própria cópia) e quem
-- criou a linha. Os demais não leem a linha (RLS) e recebem só horário e pessoa por agenda_ocupados(), que não devolve o id do compromisso.
-- Só quem vê os detalhes edita, cancela, convida ou repete.
--
-- Também fecha um atalho: resumo_diario_texto(colaborador) podia ser chamada por qualquer pessoa logada com o id de outra e devolvia os
-- títulos dos compromissos do dia. Passa a ser chamada só pelas funções do próprio banco (meu_resumo_diario, resumo_diario_lote).
--
-- Idempotente. Depende de 0047, 0151, 0155 e 0162.
-- Reversão:
--   drop policy agenda_sel/agenda_ins/agenda_upd/agenda_del on public.agenda_eventos;
--   create policy "agenda: equipe" on public.agenda_eventos for all to authenticated using ((select public.sou_equipe())) with check ((select public.sou_equipe()));
--   reaplicar v_agenda, agenda_participantes, agenda_repetir e agenda_serie_cancelar das 0151/0155;
--   grant execute on function public.resumo_diario_texto(uuid) to authenticated;
--   drop trigger agenda_visivel_serie on public.agenda_eventos; drop function public.agenda_visivel_serie_tg(), public.agenda_ocupados(timestamptz, timestamptz),
--   public.agenda_pode_ver(public.agenda_eventos), public.agenda_reservado(public.agenda_eventos), public.sou_socio(), public.e_socio(uuid);
--   a coluna visivel_equipe pode permanecer.

begin;

alter table public.agenda_eventos add column if not exists visivel_equipe boolean not null default false;
comment on column public.agenda_eventos.visivel_equipe is 'Compromisso de quem é do núcleo Sócios com os detalhes abertos para toda a equipe (0163). Sem efeito nos demais.';

-- ---------- quem é do núcleo ----------
create or replace function public.e_socio(p_colab uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_colab is not null and exists (select 1 from public.colaboradores c where c.id = p_colab and c.nucleo = 'socios') $$;
revoke all on function public.e_socio(uuid) from public, anon, authenticated;

create or replace function public.sou_socio() returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_equipe() and exists (
    select 1 from public.colaboradores c where c.perfil_id = auth.uid() and c.nucleo = 'socios' and coalesce(c.ativo, true)) $$;
revoke all on function public.sou_socio() from public, anon;
grant execute on function public.sou_socio() to authenticated;

-- ---------- a regra ----------
create or replace function public.agenda_reservado(e public.agenda_eventos) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare o public.agenda_eventos;
begin
  -- convite: vale a regra do compromisso original
  if e.convite_de is not null then
    select * into o from public.agenda_eventos where id = e.convite_de;
    if found and o.convite_de is null then return public.agenda_reservado(o); end if;
  end if;
  if e.tarefa_id is not null then return false; end if;
  if coalesce(e.visivel_equipe, false) then return false; end if;
  if e.finalidade = 'onboarding' then return false; end if;
  if e.tipo in ('audiencia', 'pericia', 'prazo') then return false; end if;
  return public.e_socio(e.colaborador_id);
end $$;
revoke all on function public.agenda_reservado(public.agenda_eventos) from public, anon;
grant execute on function public.agenda_reservado(public.agenda_eventos) to authenticated;

create or replace function public.agenda_pode_ver(e public.agenda_eventos) returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_socio()
      or (e.colaborador_id is not null and e.colaborador_id = public.meu_colaborador())
      or (e.created_by is not null and e.created_by = auth.uid())
      or not public.agenda_reservado(e) $$;
revoke all on function public.agenda_pode_ver(public.agenda_eventos) from public, anon;
grant execute on function public.agenda_pode_ver(public.agenda_eventos) to authenticated;

-- ---------- acesso à tabela ----------
drop policy if exists "agenda: equipe" on public.agenda_eventos;
drop policy if exists agenda_sel on public.agenda_eventos;
drop policy if exists agenda_ins on public.agenda_eventos;
drop policy if exists agenda_upd on public.agenda_eventos;
drop policy if exists agenda_del on public.agenda_eventos;
create policy agenda_sel on public.agenda_eventos for select to authenticated
  using ((select public.sou_equipe()) and ((select public.sou_socio()) or public.agenda_pode_ver(agenda_eventos)));
create policy agenda_ins on public.agenda_eventos for insert to authenticated
  with check ((select public.sou_equipe()));
create policy agenda_upd on public.agenda_eventos for update to authenticated
  using ((select public.sou_equipe()) and ((select public.sou_socio()) or public.agenda_pode_ver(agenda_eventos)))
  with check ((select public.sou_equipe()));
create policy agenda_del on public.agenda_eventos for delete to authenticated
  using ((select public.sou_equipe()) and ((select public.sou_socio()) or public.agenda_pode_ver(agenda_eventos)));

-- ---------- "Ocupado": só horário e pessoa, sem o id do compromisso ----------
create or replace function public.agenda_ocupados(p_de timestamptz, p_ate timestamptz)
returns table (chave text, inicio timestamptz, fim timestamptz, dia_inteiro boolean, colaborador_id uuid, colaborador_nome text)
language sql stable security definer set search_path = public as $$
  select md5(e.id::text), e.inicio, e.fim, e.dia_inteiro, e.colaborador_id, co.nome
    from public.agenda_eventos e
    left join public.colaboradores co on co.id = e.colaborador_id
   where public.sou_equipe() and not public.sou_socio()
     and p_de is not null and p_ate is not null
     and not e.cancelado and e.inicio >= p_de and e.inicio < p_ate
     and not public.agenda_pode_ver(e)
   order by e.inicio $$;
revoke all on function public.agenda_ocupados(timestamptz, timestamptz) from public, anon;
grant execute on function public.agenda_ocupados(timestamptz, timestamptz) to authenticated;

-- ---------- a visão ganha duas colunas no fim; continua obedecendo às regras de acesso de quem consulta ----------
create or replace view public.v_agenda with (security_invoker = true) as
select e.id, e.titulo, e.inicio, e.fim, e.dia_inteiro, e.colaborador_id, co.nome as colaborador_nome, e.cliente_id, c.nome as cliente_nome, e.processo_id, p.numero_cnj,
       e.tarefa_id, e.tipo, e.local, e.descricao, e.link, e.origem, e.google_event_id is not null as no_google, e.cancelado, e.sincronizado_em, e.updated_at, e.lead_id,
       l.nome as lead_nome, e.convite_de, e.recorrencia, e.serie_id, e.visivel_equipe, public.agenda_reservado(e) as reservado
  from public.agenda_eventos e
  left join public.colaboradores co on co.id = e.colaborador_id
  left join public.clientes c on c.id = e.cliente_id
  left join public.processos p on p.id = e.processo_id
  left join public.leads l on l.id = e.lead_id;

-- ---------- repetição: as datas seguintes herdam a marca do primeiro compromisso ----------
create or replace function public.agenda_visivel_serie_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.serie_id is not null and new.serie_id is distinct from new.id and new.convite_de is null and not coalesce(new.visivel_equipe, false) then
    new.visivel_equipe := coalesce((select x.visivel_equipe from public.agenda_eventos x where x.id = new.serie_id), false);
  end if;
  return new;
end $$;
drop trigger if exists agenda_visivel_serie on public.agenda_eventos;
create trigger agenda_visivel_serie before insert on public.agenda_eventos for each row execute function public.agenda_visivel_serie_tg();

-- ---------- convidar, repetir e cancelar a repetição: só para quem vê os detalhes ----------
-- As três funções rodam com a permissão do banco e recebem o id do compromisso; ganham a mesma conferência da tabela.
do $$
declare f text; def text; novo text;
  alvo constant text := $a$if e.id is null then raise exception 'Compromisso não encontrado.' using errcode = 'P0002'; end if;$a$;
  extra constant text := $a$
  if not public.agenda_pode_ver(e) then raise exception 'Compromisso não encontrado.' using errcode = 'P0002'; end if;$a$;
begin
  foreach f in array array['agenda_participantes', 'agenda_repetir', 'agenda_serie_cancelar'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f;
    if def is null then raise exception '% não existe', f; end if;
    if position('agenda_pode_ver' in def) = 0 then
      novo := replace(def, alvo, alvo || extra);
      if novo = def then raise exception '%: não achei o ponto da conferência', f; end if;
      execute novo;
    end if;
  end loop;
end $$;

-- ---------- resumo do dia de outra pessoa: só pelas funções do banco ----------
revoke execute on function public.resumo_diario_texto(uuid) from authenticated;

commit;

notify pgrst, 'reload schema';
