-- 0162 — Controladoria como cargo: aprova as horas e é a única que trata publicações (decisão da sócia, 23/12/2026).
--
-- "Toda tarefa que não é aberta pela controller deve passar pela aprovação dela." "Isso deve ser designado no sistema como escopo
-- do cargo dela; caso haja a necessidade de realocar outra pessoa para esse cargo, esse cargo que terá esse poder, e não a pessoa."
-- "O restante das pessoas que tem acesso às publicações, tirando a controller, poderá lê-las, porém não poderá tratá-las."
--
-- O cargo é a área "Controladoria" de Equipe e gestão › Responsáveis por área (escritorio('responsaveis').dados.controladoria,
-- 0136). Quem estiver ali tem os poderes; trocar a pessoa naquela tela transfere tudo. Nenhuma pessoa é citada nesta migração.
--
-- 1. HORAS (substitui a regra 1 da 0161; o resto da 0161 fica como está)
--    - Lançamento em tarefa ABERTA PELA CONTROLADORIA entra "aprovado". Em tarefa recorrente vale quem abriu a primeira da série.
--    - Lançamento em qualquer outra tarefa (aberta pela própria pessoa, por colega, pela administração ou pelo sistema) entra
--      "aguardando"; concluída ou cancelada a tarefa, vai para a fila de aprovação ("pendente"), como já era para a tarefa própria.
--    - Compromisso da agenda criado no sistema pela Controladoria: "aprovado". Qualquer outro compromisso: "pendente".
--    - Sem tarefa e sem compromisso: "pendente".
--    - Lançamentos que já existem NÃO mudam. Quem altera um lançamento aprovado automaticamente pela regra antiga (tarefa aberta
--      por outra pessoa que não a Controladoria) passa a seguir a regra nova: volta a aguardar a conclusão ou vai para a fila.
--    - Quem ocupa a Controladoria gere as horas (aprova, corrige, vê as de todos), mesmo sem o acesso "Gestão de horas" marcado.
--      O acesso "Gestão de horas" continua existindo para quem a administração quiser dar esse poder além do cargo.
--
-- 2. PUBLICAÇÕES
--    - Tratar (registrar providência, dar ciência, encaminhar, reabrir, conferir/corrigir/descartar/reabrir prazo sugerido,
--      conciliar fontes, vincular a processo, marcar lida/ignorada) passa a ser só da Controladoria e da administração.
--    - Os demais continuam LENDO tudo (lista, texto, histórico, prazos, fontes).
--    - Ficam como estão: a segunda revisão dos prazos críticos por quem responde pelo Jurídico (publicacao_prazo_revisar, 0114b/0136)
--      e a aba Monitoramento (0153): quem tem o Jurídico marca a movimentação como vista e envia para Publicações.
--
-- 3. Troca de pessoa na Controladoria: o que, em escritorio('juridico'), apontava para a pessoa que saiu (conferência do
--    protocolo, aviso de publicações, tarefa de cadastro do cliente novo) passa para a que entrou.
--
-- 4. Tarefa concluída SEM NENHUMA HORA lançada (pedido da sócia, 23/12, 21h28 e 21h54). A aprovação é das horas; sem hora, a tarefa
--    não aparecia em lugar nenhum. Para não sobrecarregar a Controladoria, a conferência é feita na origem, por quem conclui:
--    - tarefa_tem_horas(tarefa): a tela pergunta ao banco, antes de concluir, se há alguma hora lançada na tarefa (de qualquer pessoa)
--      ou cronômetro rodando nela. Sem horas, a pessoa lança as horas ou conclui dizendo por que não houve hora
--      (tarefa_sem_horas_motivo grava o motivo). Vale para todo mundo. A conclusão não é impedida no banco: a trava é da tela, para não
--      quebrar encerramentos automáticos (cadeias, publicações, importações).
--    - ts_sem_horas_listar(): para quem gere as horas, as tarefas concluídas a partir da instalação desta migração, sem nenhum
--      lançamento e sem cronômetro rodando, com o motivo informado (ou sem motivo, quando a conclusão veio por outro caminho).
--      Ficam de fora as que a própria Controladoria concluiu.
--    - ts_sem_horas_marcar(tarefa, 'pedir'): avisa no sino quem responde pela tarefa para lançar as horas (a tarefa continua na
--      lista até as horas aparecerem). ts_sem_horas_marcar(tarefa, 'ciente'): tira da lista.
--    Não há aviso periódico no sino: a lista aparece em Horas › Aprovação, que a Controladoria abre todo dia.
--    Tarefas concluídas antes da instalação não entram.
--
-- Idempotente. Não altera lançamentos, tarefas, publicações, perfis nem acessos de ninguém.
-- Reversão: reaplicar ts_situacao_inicial e ts_proteger_tg da 0161, gere_horas da 0154, publicacao_tratar e publicacao_reabrir da
--   0080, pode_conferir_prazo(bigint) da 0114b, publicacao_fonte_conciliar da 0114 e a política pub_upd da 0014 (sou_equipe);
--   drop trigger escritorio_controladoria on public.escritorio; drop function public.controladoria_troca_tg();
--   drop function public.ts_sem_horas_marcar(uuid, text), public.ts_sem_horas_listar(), public.ts_sem_horas_base(),
--   public.tarefa_sem_horas_motivo(uuid, text), public.tarefa_tem_horas(uuid); drop table public.ts_sem_horas;
--   as funções e_controladoria, sou_controladoria e pode_tratar_publicacao podem ficar.

begin;

-- ---------- o cargo ----------
create or replace function public.e_controladoria(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_perfil is not null and exists (
    select 1 from public.colaboradores c
     where c.perfil_id = p_perfil and coalesce(c.ativo, true)
       and c.id in (select public.area_pessoas('controladoria'))) $$;
revoke all on function public.e_controladoria(uuid) from public, anon, authenticated;

create or replace function public.sou_controladoria() returns boolean
language sql stable security definer set search_path = public as $$ select public.e_controladoria(auth.uid()) $$;
revoke all on function public.sou_controladoria() from public, anon;
grant execute on function public.sou_controladoria() to authenticated;

create or replace function public.pode_tratar_publicacao() returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_equipe() and (public.sou_admin() or public.sou_controladoria()) $$;
revoke all on function public.pode_tratar_publicacao() from public, anon;
grant execute on function public.pode_tratar_publicacao() to authenticated;

-- ---------- 1. horas: quem gere e a situação inicial ----------
create or replace function public.gere_horas() returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_admin() or public.tem_acesso('horas_gestao') or public.sou_controladoria() $$;
revoke all on function public.gere_horas() from public, anon;
grant execute on function public.gere_horas() to authenticated;

create or replace function public.ts_situacao_inicial(p_colaborador uuid, p_tarefa uuid, p_evento uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_criador uuid; v_status text; v_origem text; v_de uuid; v_raiz uuid; n int := 0;
begin
  if p_tarefa is not null then
    select created_by, status, recorrencia_de into v_criador, v_status, v_de from public.tarefas where id = p_tarefa;
    if not found then return 'pendente'; end if;
    -- tarefa recorrente: quem abriu é quem abriu a primeira da série
    while v_de is not null and n < 500 loop
      v_raiz := v_de; n := n + 1;
      select created_by, recorrencia_de into v_criador, v_de from public.tarefas where id = v_raiz;
      if not found then exit; end if;
    end loop;
    if public.e_controladoria(v_criador) then return 'aprovado'; end if;
    if v_status in ('concluida', 'cancelada') then return 'pendente'; end if;
    return 'aguardando';
  end if;
  if p_evento is not null then
    select created_by, origem into v_criador, v_origem from public.agenda_eventos where id = p_evento;
    if found and v_origem = 'painel' and public.e_controladoria(v_criador) then return 'aprovado'; end if;
  end if;
  return 'pendente';
end $$;
revoke all on function public.ts_situacao_inicial(uuid, uuid, uuid) from public, anon;
grant execute on function public.ts_situacao_inicial(uuid, uuid, uuid) to authenticated;

-- guarda do lançamento: a mesma da 0161, com o texto da aprovação automática e o tratamento do que foi aprovado pela regra antiga
create or replace function public.ts_proteger_tg() returns trigger language plpgsql security definer set search_path = public as $$
declare sistema boolean := coalesce(current_setting('np.ts_sistema', true), '') = '1'; s text;
begin
  if tg_op = 'INSERT' then
    if new.cobravel is null then new.cobravel := coalesce((select cobravel_padrao from public.ts_atividades where codigo = new.tipo_atividade), true); end if;
    if sistema then return new; end if;
    s := public.ts_situacao_inicial(new.colaborador_id, new.tarefa_id, new.evento_id);
    new.status := s; new.aprovado_por := null; new.fila_em := null;
    if s = 'aprovado' then
      new.aprovado_em := now();
      new.obs_gestor := case when new.tarefa_id is not null then 'Aprovado automaticamente: tarefa aberta pela Controladoria.' else 'Aprovado automaticamente: compromisso marcado pela Controladoria.' end;
    else
      new.aprovado_em := null; new.obs_gestor := null;
    end if;
    return new;
  end if;
  if sistema then return new; end if;
  if not public.gere_horas() then
    if new.status is distinct from old.status or new.obs_gestor is distinct from old.obs_gestor then new.status := old.status; new.obs_gestor := old.obs_gestor; end if;
    if new.fila_em is distinct from old.fila_em then new.fila_em := old.fila_em; end if;
    -- trocou a tarefa ou o compromisso do lançamento: a situação é refeita pela regra (o que foi devolvido para correção segue devolvido)
    if (new.tarefa_id is distinct from old.tarefa_id or new.evento_id is distinct from old.evento_id) and old.status <> 'correcao' then
      s := public.ts_situacao_inicial(new.colaborador_id, new.tarefa_id, new.evento_id);
      new.status := s; new.aprovado_por := null; new.fila_em := null;
      if s = 'aprovado' then new.aprovado_em := now(); new.obs_gestor := case when new.tarefa_id is not null then 'Aprovado automaticamente: tarefa aberta pela Controladoria.' else 'Aprovado automaticamente: compromisso marcado pela Controladoria.' end;
      else new.aprovado_em := null; new.obs_gestor := null; end if;
      return new;
    end if;
    if old.status = 'aprovado' and (new.horas is distinct from old.horas or new.data is distinct from old.data or new.cliente_id is distinct from old.cliente_id or new.cobravel is distinct from old.cobravel or new.tipo_atividade is distinct from old.tipo_atividade) then
      if old.aprovado_por is null then
        -- aprovação automática: vem da origem da tarefa ou do compromisso, não das horas. Completar ou corrigir o lançamento não a
        -- desfaz enquanto a regra continuar dizendo "aprovado"; se a regra mudou (0162), o lançamento passa a seguir a regra atual.
        s := public.ts_situacao_inicial(new.colaborador_id, new.tarefa_id, new.evento_id);
        if s <> 'aprovado' then new.status := s; new.aprovado_em := null; new.obs_gestor := null; new.fila_em := null; end if;
      else
        -- o que a gestão aprovou à mão e a pessoa altera volta para a fila, como antes
        new.status := 'pendente'; new.aprovado_por := null; new.aprovado_em := null; new.obs_gestor := null;
      end if;
    end if;
    if old.status = 'correcao' and (new.horas is distinct from old.horas or new.data is distinct from old.data or new.descricao is distinct from old.descricao or new.cliente_id is distinct from old.cliente_id or new.cobravel is distinct from old.cobravel or new.tipo_atividade is distinct from old.tipo_atividade) then
      new.status := 'pendente';
    end if;
  end if;
  return new;
end $$;

-- ---------- 2. publicações: só a Controladoria (e a administração) trata ----------
create or replace function public.publicacao_tratar(p_id bigint, p_providencia text, p_obs text default null, p_encaminhar uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare perfil_dest uuid; pub public.publicacoes;
begin
  if not public.sou_equipe() then raise exception 'Só equipe.'; end if;
  select * into pub from public.publicacoes where id = p_id;
  if pub.id is null then raise exception 'Publicação não encontrada.'; end if;
  -- 0162: tratar é da Controladoria. Exceção (0153): movimentação do Monitoramento marcada como vista por quem tem o Jurídico.
  if not (public.pode_tratar_publicacao()
          or (pub.monitoramento and p_providencia = 'ciencia' and p_encaminhar is null and public.tem_acesso('juridico'))) then
    raise exception 'O tratamento das publicações cabe à Controladoria. Você pode ler, mas não registrar a providência.' using errcode = '42501';
  end if;
  update public.publicacoes set providencia = p_providencia, observacao_tratamento = p_obs, encaminhada_para = p_encaminhar,
         tratada_em = now(), tratada_por = auth.uid(), lida = true, ignorada = (p_providencia = 'duplicidade'), updated_at = now(), updated_by = auth.uid()
   where id = p_id;
  if p_encaminhar is not null then
    select perfil_id into perfil_dest from public.colaboradores where id = p_encaminhar;
    perform public.notificar(perfil_dest, 'Publicação encaminhada para você', coalesce(pub.numero_processo, 'sem número') || ' · ' || coalesce(left(p_obs, 120), 'ver publicação'), '#publicacoes/' || p_id);
  end if;
end $$;
revoke all on function public.publicacao_tratar(bigint, text, text, uuid) from public, anon;
grant execute on function public.publicacao_tratar(bigint, text, text, uuid) to authenticated;

create or replace function public.publicacao_reabrir(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_equipe() then raise exception 'Só equipe.'; end if;
  if not public.pode_tratar_publicacao() then
    raise exception 'O tratamento das publicações cabe à Controladoria. Você pode ler, mas não reabrir.' using errcode = '42501';
  end if;
  update public.publicacoes set providencia = null, tratada_em = null, tratada_por = null, encaminhada_para = null, ignorada = false, updated_at = now() where id = p_id;
  insert into public.publicacao_historico (publicacao_id, acao, por, por_nome) values (p_id, 'reaberta', auth.uid(), public.nome_perfil(auth.uid()));
end $$;
revoke all on function public.publicacao_reabrir(bigint) from public, anon;
grant execute on function public.publicacao_reabrir(bigint) to authenticated;

-- conferência do prazo sugerido (confirmar, corrigir, descartar, reabrir): antes, quem respondia pelo processo, os conferentes
-- configurados e quem revisa; agora, a Controladoria. A segunda revisão (prazo_revisor / publicacao_prazo_revisar) não muda.
create or replace function public.pode_conferir_prazo(p_publicacao bigint) returns boolean
language sql stable security definer set search_path = public as $$ select public.pode_tratar_publicacao() $$;
revoke all on function public.pode_conferir_prazo(bigint) from public, anon;
grant execute on function public.pode_conferir_prazo(bigint) to authenticated;

create or replace function public.publicacao_fonte_conciliar(p_fonte bigint, p_decisao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.pode_tratar_publicacao() then raise exception 'A conciliação das fontes cabe à Controladoria.' using errcode = '42501'; end if;
  if p_decisao not in ('mesma', 'outra') then raise exception 'Decisão inválida.' using errcode = '22023'; end if;
  update public.publicacao_fontes set conciliacao = p_decisao, conciliada_em = now(), conciliada_por = auth.uid() where id = p_fonte and conciliada_em is null;
  if not found then raise exception 'Fonte não encontrada ou já conciliada.' using errcode = 'P0002'; end if;
  insert into public.publicacao_historico (publicacao_id, acao, detalhe, por) select publicacao_id, 'fonte_conciliada', jsonb_build_object('fonte', fonte, 'decisao', p_decisao), auth.uid() from public.publicacao_fontes where id = p_fonte;
end $$;
revoke all on function public.publicacao_fonte_conciliar(bigint, text) from public, anon;
grant execute on function public.publicacao_fonte_conciliar(bigint, text) to authenticated;

-- gravação direta na tabela (lida, ignorada, vínculo com o processo, observação): só quem trata. Movimentação do Monitoramento:
-- quem tem o Jurídico continua podendo enviá-la para Publicações (desmarca a coluna).
drop policy if exists pub_upd on public.publicacoes;
create policy pub_upd on public.publicacoes for update to authenticated
  using ((select public.pode_tratar_publicacao()) or (monitoramento and (select public.sou_equipe()) and (select public.tem_acesso('juridico'))))
  with check ((select public.pode_tratar_publicacao()) or ((select public.sou_equipe()) and (select public.tem_acesso('juridico'))));

-- ---------- 3. troca de pessoa na Controladoria leva junto as atribuições configuradas ----------
create or replace function public.controladoria_troca_tg() returns trigger language plpgsql security definer set search_path = public as $$
declare de text; para text;
begin
  de := case jsonb_typeof(old.dados -> 'controladoria') when 'array' then old.dados -> 'controladoria' ->> 0 when 'string' then old.dados ->> 'controladoria' end;
  para := case jsonb_typeof(new.dados -> 'controladoria') when 'array' then new.dados -> 'controladoria' ->> 0 when 'string' then new.dados ->> 'controladoria' end;
  if de is null or para is null or de = para then return null; end if;
  update public.escritorio e
     set dados = e.dados || coalesce((select jsonb_object_agg(k, para) from unnest(array['conferencia_protocolo_id', 'publicacoes_id', 'cadastro_cliente_id']) k where e.dados ->> k = de), '{}'::jsonb)
   where e.id = 'juridico';
  return null;
end $$;
revoke all on function public.controladoria_troca_tg() from public, anon, authenticated;
drop trigger if exists escritorio_controladoria on public.escritorio;
create trigger escritorio_controladoria after update of dados on public.escritorio for each row
  when (old.id = 'responsaveis' and (old.dados -> 'controladoria') is distinct from (new.dados -> 'controladoria'))
  execute function public.controladoria_troca_tg();

-- ---------- 4. tarefa concluída sem horas: pergunta na conclusão e lista para a Controladoria ----------
create table if not exists public.ts_sem_horas (
  tarefa_id uuid primary key references public.tarefas(id) on delete cascade,
  motivo text, motivo_por uuid, motivo_em timestamptz,
  pedido_em timestamptz, pedido_por uuid, ciente_em timestamptz, ciente_por uuid);
alter table public.ts_sem_horas add column if not exists motivo text;
alter table public.ts_sem_horas add column if not exists motivo_por uuid;
alter table public.ts_sem_horas add column if not exists motivo_em timestamptz;
comment on table public.ts_sem_horas is 'Tarefas concluídas sem horas: o motivo dado por quem concluiu e o que a gestão de horas fez (pediu o lançamento ou deu ciência). Lida e gravada só pelas funções tarefa_sem_horas_motivo e ts_sem_horas_* (0162).';
alter table public.ts_sem_horas enable row level security;
revoke all on public.ts_sem_horas from public, anon, authenticated;

-- a partir de quando a lista conta (o momento da instalação; não é refeito se a migração rodar de novo)
insert into public.escritorio (id, dados) values ('horas', jsonb_build_object('sem_horas_desde', now()))
on conflict (id) do update set dados = public.escritorio.dados || jsonb_build_object('sem_horas_desde', now())
  where not (public.escritorio.dados ? 'sem_horas_desde');

-- a tela pergunta antes de concluir: há alguma hora nesta tarefa (de qualquer pessoa) ou cronômetro rodando nela?
create or replace function public.tarefa_tem_horas(p_tarefa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_equipe() and (exists (select 1 from public.apontamentos_horas a where a.tarefa_id = p_tarefa)
                                  or exists (select 1 from public.ts_cronometros k where k.tarefa_id = p_tarefa)) $$;
revoke all on function public.tarefa_tem_horas(uuid) from public, anon;
grant execute on function public.tarefa_tem_horas(uuid) to authenticated;

-- quem conclui sem horas diz por quê (fica para a Controladoria ver)
create or replace function public.tarefa_sem_horas_motivo(p_tarefa uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_motivo, ''));
begin
  if not public.sou_equipe() then raise exception 'Só equipe.' using errcode = '42501'; end if;
  if length(v) < 5 then raise exception 'Diga por que a tarefa não teve horas.' using errcode = '22023'; end if;
  if not exists (select 1 from public.tarefas where id = p_tarefa) then raise exception 'Tarefa não encontrada.' using errcode = 'P0002'; end if;
  insert into public.ts_sem_horas (tarefa_id, motivo, motivo_por, motivo_em) values (p_tarefa, left(v, 500), auth.uid(), now())
  on conflict (tarefa_id) do update set motivo = excluded.motivo, motivo_por = excluded.motivo_por, motivo_em = excluded.motivo_em;
end $$;
revoke all on function public.tarefa_sem_horas_motivo(uuid, text) from public, anon;
grant execute on function public.tarefa_sem_horas_motivo(uuid, text) to authenticated;

drop function if exists public.ts_sem_horas_listar();
drop function if exists public.ts_sem_horas_base();
create function public.ts_sem_horas_base()
returns table (tarefa_id uuid, numero bigint, titulo text, nucleo text, cliente_id text, cliente_nome text, responsavel_id uuid, responsavel_nome text,
               concluida_em timestamptz, concluida_por uuid, concluida_por_nome text, aberta_por_nome text, motivo text, pedido_em timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.numero, t.titulo, t.nucleo, t.cliente_id, c.nome, t.responsavel_id, co.nome,
         t.concluida_em, t.concluida_por, public.nome_perfil(t.concluida_por), public.nome_perfil(t.created_by), s.motivo, s.pedido_em
    from public.tarefas t
    left join public.clientes c on c.id = t.cliente_id
    left join public.colaboradores co on co.id = t.responsavel_id
    left join public.ts_sem_horas s on s.tarefa_id = t.id
   where t.status = 'concluida'
     and t.concluida_em >= coalesce((select nullif(e.dados ->> 'sem_horas_desde', '')::timestamptz from public.escritorio e where e.id = 'horas'), 'infinity'::timestamptz)
     and s.ciente_em is null
     and not exists (select 1 from public.apontamentos_horas a where a.tarefa_id = t.id)
     and not exists (select 1 from public.ts_cronometros k where k.tarefa_id = t.id)
     and not public.e_controladoria(t.concluida_por) $$;
revoke all on function public.ts_sem_horas_base() from public, anon, authenticated;

create function public.ts_sem_horas_listar()
returns table (tarefa_id uuid, numero bigint, titulo text, nucleo text, cliente_id text, cliente_nome text, responsavel_id uuid, responsavel_nome text,
               concluida_em timestamptz, concluida_por uuid, concluida_por_nome text, aberta_por_nome text, motivo text, pedido_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.gere_horas() then raise exception 'Só quem gere as horas vê as tarefas concluídas sem horas.' using errcode = '42501'; end if;
  return query select * from public.ts_sem_horas_base() b order by b.concluida_em desc limit 500;
end $$;
revoke all on function public.ts_sem_horas_listar() from public, anon;
grant execute on function public.ts_sem_horas_listar() to authenticated;

create or replace function public.ts_sem_horas_marcar(p_tarefa uuid, p_acao text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tarefas; v_dest uuid;
begin
  if not public.gere_horas() then raise exception 'Só quem gere as horas.' using errcode = '42501'; end if;
  if p_acao not in ('pedir', 'ciente') then raise exception 'Ação inválida.' using errcode = '22023'; end if;
  select * into t from public.tarefas where id = p_tarefa;
  if t.id is null then raise exception 'Tarefa não encontrada.' using errcode = 'P0002'; end if;
  if p_acao = 'ciente' then
    insert into public.ts_sem_horas (tarefa_id, ciente_em, ciente_por) values (p_tarefa, now(), auth.uid())
    on conflict (tarefa_id) do update set ciente_em = now(), ciente_por = auth.uid();
    return;
  end if;
  insert into public.ts_sem_horas (tarefa_id, pedido_em, pedido_por) values (p_tarefa, now(), auth.uid())
  on conflict (tarefa_id) do update set pedido_em = now(), pedido_por = auth.uid();
  -- quem lança é quem responde pela tarefa; sem responsável com login, quem a concluiu
  select co.perfil_id into v_dest from public.colaboradores co where co.id = t.responsavel_id and coalesce(co.ativo, true);
  v_dest := coalesce(v_dest, t.concluida_por);
  perform public.notificar(v_dest, 'Faltam as horas de uma tarefa concluída',
    coalesce('#' || t.numero || ' ', '') || left(coalesce(t.titulo, 'Tarefa'), 90) || ': a Controladoria pediu o lançamento das horas. Abra a tarefa e use "Horas manuais…".',
    '#tarefas/' || t.id);
end $$;
revoke all on function public.ts_sem_horas_marcar(uuid, text) from public, anon;
grant execute on function public.ts_sem_horas_marcar(uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';
select 'ok 0162' as resultado;
