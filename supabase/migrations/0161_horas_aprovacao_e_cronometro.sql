-- 0161 — Horas: aprovação pela origem da tarefa e cronômetro que vira tarefa (decisões da sócia, 17 e 18/12/2026,
-- depois da reunião com a controladoria).
--
-- Antes: todo lançamento entrava "pendente" e subia para a gestão de horas aprovar, um a um.
--
-- Agora, na INCLUSÃO de um lançamento (vale para todos, inclusive quem gere as horas):
--   1. Lançamento em tarefa aberta por OUTRA pessoa (ou criada pelo sistema, sem autor) entra "aprovado".
--      Em tarefa recorrente vale quem abriu a primeira da série.
--   2. Lançamento em tarefa aberta pela PRÓPRIA pessoa (inclusive a criada pelo cronômetro) entra "aguardando":
--      aguarda a conclusão da tarefa. Concluída ou cancelada a tarefa, todos os lançamentos "aguardando" dela passam,
--      de uma vez, a "pendente" (fila de aprovação). Reaberta a tarefa antes da aprovação, voltam a aguardar.
--   3. Lançamento em compromisso da agenda criado no sistema por outra pessoa entra "aprovado"; criado pela própria
--      pessoa (ou vindo do Google), entra "pendente".
--   4. Lançamento sem tarefa e sem compromisso entra "pendente".
--   5. Alterar um lançamento aprovado automaticamente (completar cliente, acertar o horário) não desfaz a aprovação;
--      alterar um que a gestão aprovou à mão devolve para a fila, como já era.
-- Lançamentos que já existem NÃO mudam: a regra só roda na inclusão (e quando a pessoa troca a tarefa do lançamento).
--
-- Cronômetro:
--   - ts_cronometro_iniciar ganha p_evento (compromisso da agenda).
--   - ts_cronometro_parar: cronômetro avulso (sem tarefa e sem compromisso) cria uma tarefa em andamento para a própria
--     pessoa, com prazo hoje, e liga o lançamento a ela; a tarefa não se conclui sozinha. Não grava mais a atividade
--     "outro" quando nenhuma foi escolhida. Acima de 12 h continua parando sem gravar (0160) e sem criar tarefa.
--
-- Não mexe em permissões de tabela, em perfis nem em valores. Idempotente.

begin;

-- ---------- colunas ----------
alter table public.apontamentos_horas add column if not exists evento_id uuid references public.agenda_eventos(id) on delete set null;
alter table public.apontamentos_horas add column if not exists fila_em timestamptz;
alter table public.ts_cronometros add column if not exists evento_id uuid references public.agenda_eventos(id) on delete set null;
comment on column public.apontamentos_horas.evento_id is 'Compromisso da agenda em que as horas foram contadas (cronômetro do compromisso).';
comment on column public.apontamentos_horas.fila_em is 'Quando o lançamento saiu de "aguardando" e entrou na fila de aprovação, pela conclusão da tarefa.';
create index if not exists apont_evento_idx on public.apontamentos_horas (evento_id) where evento_id is not null;

alter table public.apontamentos_horas drop constraint if exists apontamentos_horas_status_check;
alter table public.apontamentos_horas add constraint apontamentos_horas_status_check check (status = any (array['pendente'::text, 'aprovado'::text, 'correcao'::text, 'aguardando'::text]));

-- ---------- regra da situação inicial ----------
create or replace function public.ts_situacao_inicial(p_colaborador uuid, p_tarefa uuid, p_evento uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_perfil uuid; v_criador uuid; v_status text; v_origem text; v_de uuid; v_raiz uuid; n int := 0;
begin
  select perfil_id into v_perfil from public.colaboradores where id = p_colaborador;
  if p_tarefa is not null then
    select created_by, status, recorrencia_de into v_criador, v_status, v_de from public.tarefas where id = p_tarefa;
    if not found then return 'pendente'; end if;
    -- tarefa recorrente: quem abriu é quem abriu a primeira da série
    while v_de is not null and n < 500 loop
      v_raiz := v_de; n := n + 1;
      select created_by, recorrencia_de into v_criador, v_de from public.tarefas where id = v_raiz;
      if not found then exit; end if;
    end loop;
    if v_criador is distinct from v_perfil then return 'aprovado'; end if;
    if v_status in ('concluida', 'cancelada') then return 'pendente'; end if;
    return 'aguardando';
  end if;
  if p_evento is not null then
    select created_by, origem into v_criador, v_origem from public.agenda_eventos where id = p_evento;
    if found and v_origem = 'painel' and v_criador is not null and v_criador is distinct from v_perfil then return 'aprovado'; end if;
  end if;
  return 'pendente';
end $$;
revoke all on function public.ts_situacao_inicial(uuid, uuid, uuid) from public, anon;
grant execute on function public.ts_situacao_inicial(uuid, uuid, uuid) to authenticated;

-- ---------- guarda do lançamento ----------
-- np.ts_sistema = '1' (só dentro de função do banco, na mesma transação): a mudança de situação vem da regra, não da pessoa.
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
      new.obs_gestor := case when new.tarefa_id is not null then 'Aprovado automaticamente: tarefa aberta por outra pessoa.' else 'Aprovado automaticamente: compromisso marcado por outra pessoa.' end;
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
      if s = 'aprovado' then new.aprovado_em := now(); new.obs_gestor := 'Aprovado automaticamente: tarefa aberta por outra pessoa.';
      else new.aprovado_em := null; new.obs_gestor := null; end if;
      return new;
    end if;
    if old.status = 'aprovado' and (new.horas is distinct from old.horas or new.data is distinct from old.data or new.cliente_id is distinct from old.cliente_id or new.cobravel is distinct from old.cobravel or new.tipo_atividade is distinct from old.tipo_atividade) then
      -- aprovação automática (sem aprovador) vem da origem da tarefa ou do compromisso, não das horas: completar ou corrigir o lançamento
      -- não a desfaz. O que a gestão aprovou à mão e a pessoa altera volta para a fila, como antes.
      if not (old.aprovado_por is null and public.ts_situacao_inicial(new.colaborador_id, new.tarefa_id, new.evento_id) = 'aprovado') then
        new.status := 'pendente'; new.aprovado_por := null; new.aprovado_em := null; new.obs_gestor := null;
      end if;
    end if;
    if old.status = 'correcao' and (new.horas is distinct from old.horas or new.data is distinct from old.data or new.descricao is distinct from old.descricao or new.cliente_id is distinct from old.cliente_id or new.cobravel is distinct from old.cobravel or new.tipo_atividade is distinct from old.tipo_atividade) then
      new.status := 'pendente';
    end if;
  end if;
  return new;
end $$;

-- ---------- conclusão da tarefa libera as horas para aprovação ----------
create or replace function public.ts_tarefa_situacao_tg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is not distinct from old.status then return null; end if;
  perform set_config('np.ts_sistema', '1', true);
  if new.status in ('concluida', 'cancelada') and old.status not in ('concluida', 'cancelada') then
    update public.apontamentos_horas set status = 'pendente', fila_em = now() where tarefa_id = new.id and status = 'aguardando';
  elsif old.status in ('concluida', 'cancelada') and new.status not in ('concluida', 'cancelada') then
    -- reaberta antes da aprovação: o que entrou na fila pela conclusão volta a aguardar (lançamentos antigos, sem fila_em, não mudam)
    update public.apontamentos_horas set status = 'aguardando', fila_em = null where tarefa_id = new.id and status = 'pendente' and fila_em is not null;
  end if;
  perform set_config('np.ts_sistema', '', true);
  return null;
end $$;
drop trigger if exists ts_tarefa_situacao on public.tarefas;
create trigger ts_tarefa_situacao after update of status on public.tarefas for each row execute function public.ts_tarefa_situacao_tg();

-- ---------- cronômetro ----------
drop function if exists public.ts_cronometro_iniciar(text, uuid, uuid, text, text);
create or replace function public.ts_cronometro_iniciar(p_cliente text default null, p_tarefa uuid default null, p_processo uuid default null, p_atividade text default null, p_descricao text default null, p_evento uuid default null)
returns public.ts_cronometros language plpgsql security definer set search_path = public as $$
declare me uuid := public.meu_colaborador(); r public.ts_cronometros;
begin
  if me is null then raise exception 'Seu usuário não está vinculado a um colaborador.'; end if;
  if exists (select 1 from public.ts_cronometros where colaborador_id = me) then raise exception 'Já existe um cronômetro rodando — pare-o antes.'; end if;
  insert into public.ts_cronometros (colaborador_id, cliente_id, tarefa_id, processo_id, tipo_atividade, descricao, evento_id)
  values (me, p_cliente, p_tarefa, p_processo, nullif(btrim(coalesce(p_atividade, '')), ''), p_descricao, case when p_tarefa is null then p_evento end) returning * into r;
  return r;
end $$;
revoke all on function public.ts_cronometro_iniciar(text, uuid, uuid, text, text, uuid) from public, anon;
grant execute on function public.ts_cronometro_iniciar(text, uuid, uuid, text, text, uuid) to authenticated;

create or replace function public.ts_cronometro_parar(p_descricao text default null, p_descartar boolean default false)
returns public.apontamentos_horas language plpgsql security definer set search_path = public as $$
declare me uuid := public.meu_colaborador(); c public.ts_cronometros; a public.apontamentos_horas; mins numeric; onde text; v_tarefa uuid; v_nucleo text; v_dia date;
begin
  select * into c from public.ts_cronometros where colaborador_id = me;
  if c.colaborador_id is null then raise exception 'Nenhum cronômetro rodando.'; end if;
  delete from public.ts_cronometros where colaborador_id = me;
  if p_descartar then return null; end if;
  mins := greatest(5, ceil(extract(epoch from (now() - c.inicio)) / 60 / 5) * 5);
  if mins > 12 * 60 then
    -- esquecido ligado: encerra sem gravar horas; o aviso guarda o início, para o lançamento à mão
    begin
      onde := coalesce((select t.titulo from public.tarefas t where t.id = c.tarefa_id), nullif(btrim(coalesce(c.descricao, '')), ''));
      if auth.uid() is not null then
        insert into public.notificacoes (perfil_id, titulo, texto, link)
        values (auth.uid(), 'Cronômetro parado sem gravar horas',
                'Ficou ligado por ' || round(mins / 60.0) || ' h, desde ' || to_char(c.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24"h"MI')
                || coalesce(' (' || left(onde, 80) || ')', '') || '. Lance o tempo que você trabalhou em Horas.', '#horas');
      end if;
    exception when others then null;   -- o aviso nunca impede de parar
    end;
    return null;
  end if;
  v_dia := (c.inicio at time zone 'America/Sao_Paulo')::date;
  v_tarefa := c.tarefa_id;
  if v_tarefa is null and c.evento_id is null then
    -- cronômetro avulso: vira tarefa em andamento da própria pessoa (vai para o Hoje dela; ela conclui quando terminar)
    select co.nucleo into v_nucleo from public.colaboradores co where co.id = me;
    if v_nucleo is not null and v_nucleo not in ('juridico', 'acordos', 'acompanhamento_pj', 'pos_vendas', 'comercial', 'marketing', 'administrativo', 'rh', 'socios', 'financeiro') then v_nucleo := null; end if;
    insert into public.tarefas (titulo, cliente_id, processo_id, responsavel_id, nucleo, prazo, status, prioridade, created_by)
    values (coalesce(nullif(btrim(coalesce(p_descricao, '')), ''), nullif(btrim(coalesce(c.descricao, '')), ''), 'Trabalho avulso (a detalhar)'),
            c.cliente_id, c.processo_id, me, v_nucleo, (now() at time zone 'America/Sao_Paulo')::date, 'em_andamento', 2, auth.uid())
    returning id into v_tarefa;
  end if;
  insert into public.apontamentos_horas (colaborador_id, data, horas, inicio, fim, cliente_id, tarefa_id, evento_id, processo_id, tipo_atividade, descricao, cobravel, created_by)
  values (me, v_dia, round(mins / 60.0, 2), (c.inicio at time zone 'America/Sao_Paulo')::time, (now() at time zone 'America/Sao_Paulo')::time,
          c.cliente_id, v_tarefa, c.evento_id, c.processo_id, c.tipo_atividade, coalesce(p_descricao, c.descricao),
          coalesce((select cobravel_padrao from public.ts_atividades where codigo = c.tipo_atividade), true), auth.uid())
  returning * into a;
  return a;
end $$;
grant execute on function public.ts_cronometro_parar(text, boolean) to authenticated;

-- ---------- visão: compromisso, número da tarefa e quem abriu ----------
create or replace view public.v_apontamentos with (security_invoker = true) as
 select a.id, a.colaborador_id, a.data, a.horas, a.cliente_id, a.tarefa_id, a.entrada_id, a.tipo_atividade, a.descricao, a.created_at, a.created_by, a.updated_at, a.updated_by,
    a.inicio, a.fim, a.cobravel, a.processo_id, a.status, a.aprovado_por, a.aprovado_em, a.obs_gestor, a.frente,
    co.nome as colaborador_nome, co.nucleo, c.nome as cliente_nome, t.titulo as tarefa_titulo, t.nucleo as tarefa_nucleo, t.status as tarefa_status,
    date_trunc('month'::text, a.data::timestamp with time zone)::date as mes,
    coalesce(at.nome, a.tipo_atividade) as atividade_nome, p.numero_cnj, pa.codigo as pasta_codigo,
    case a.frente when 'estrategico'::text then 'Estratégico / Consultivo'::text when 'juridico'::text then 'Jurídico / Contencioso'::text when 'negocial'::text then 'Negocial / Acordos'::text else null::text end as frente_nome,
    coalesce(th.valor_hora, (select ts_tabelas_hora.valor_hora from public.ts_tabelas_hora where ts_tabelas_hora.padrao limit 1), 0::numeric) as valor_hora,
    case when a.cobravel then a.horas * coalesce(th.valor_hora, (select ts_tabelas_hora.valor_hora from public.ts_tabelas_hora where ts_tabelas_hora.padrao limit 1), 0::numeric) else 0::numeric end as valor,
    public.nome_perfil(a.aprovado_por) as aprovado_por_nome,
    a.evento_id, a.fila_em, t.numero as tarefa_numero, t.concluida_em as tarefa_concluida_em, public.nome_perfil(t.created_by) as tarefa_aberta_por, ev.titulo as evento_titulo
   from public.apontamentos_horas a
     join public.colaboradores co on co.id = a.colaborador_id
     left join public.clientes c on c.id = a.cliente_id
     left join public.ts_tabelas_hora th on th.id = c.tabela_hora_id
     left join public.tarefas t on t.id = a.tarefa_id
     left join public.processos p on p.id = a.processo_id
     left join public.pastas pa on pa.numero = p.pasta_numero
     left join public.ts_atividades at on at.codigo = a.tipo_atividade
     left join public.agenda_eventos ev on ev.id = a.evento_id;
grant select on public.v_apontamentos to authenticated;

commit;

notify pgrst, 'reload schema';
select 'ok 0161' as resultado;
