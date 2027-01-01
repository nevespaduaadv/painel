-- Ensaio da 0163 no banco de produção, DESFEITO no fim (01/01/2027).
-- Um único bloco: aplica os comandos da 0163, simula três pessoas reais escolhidas na hora (alguém do núcleo Sócios, a controladoria e um
-- convidado da equipe) trocando a sessão e o papel do banco, mede o que cada uma lê e termina com uma exceção, que desfaz tudo.
-- O resultado vem no texto do erro ("ENSAIO DESFEITO | ..."). Não guarda ids nem nomes. Gerado a partir da 0163: se ela mudar, gere de novo.
-- Uso: colar no editor SQL e executar; depois conferir que nada ficou (coluna visivel_equipe ausente, política "agenda: equipe" presente).
do $ensaio$
declare r text := ''; t0 timestamptz; ms numeric; x text; n int; n2 int; n3 int; n4 int; n_total int;
  v_soc uuid; v_soc_colab uuid; v_eq uuid; v_eq_colab uuid; v_conv uuid; v_res uuid; v_novo uuid;
  de timestamptz := now() - interval '30 days'; ate timestamptz := now() + interval '90 days';
begin
  execute $ddl$alter table public.agenda_eventos add column if not exists visivel_equipe boolean not null default false$ddl$;
  execute $ddl$comment on column public.agenda_eventos.visivel_equipe is 'Compromisso de quem é do núcleo Sócios com os detalhes abertos para toda a equipe (0163). Sem efeito nos demais.'$ddl$;
  execute $ddl$create or replace function public.e_socio(p_colab uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_colab is not null and exists (select 1 from public.colaboradores c where c.id = p_colab and c.nucleo = 'socios') $$$ddl$;
  execute $ddl$revoke all on function public.e_socio(uuid) from public, anon, authenticated$ddl$;
  execute $ddl$create or replace function public.socios_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(c.id), '{}') from public.colaboradores c where c.nucleo = 'socios' $$$ddl$;
  execute $ddl$revoke all on function public.socios_ids() from public, anon$ddl$;
  execute $ddl$grant execute on function public.socios_ids() to authenticated$ddl$;
  execute $ddl$create or replace function public.sou_socio() returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_equipe() and exists (
    select 1 from public.colaboradores c where c.perfil_id = auth.uid() and c.nucleo = 'socios' and coalesce(c.ativo, true)) $$$ddl$;
  execute $ddl$revoke all on function public.sou_socio() from public, anon$ddl$;
  execute $ddl$grant execute on function public.sou_socio() to authenticated$ddl$;
  execute $ddl$create or replace function public.agenda_reservado(e public.agenda_eventos) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare o public.agenda_eventos;
begin
  -- convite: vale a regra do compromisso original
  if e.convite_de is not null then
    select * into o from public.agenda_eventos where id = e.convite_de;
    if found and o.convite_de is null then e := o; end if;
  end if;
  if e.colaborador_id is null or e.tarefa_id is not null or coalesce(e.visivel_equipe, false)
     or coalesce(e.finalidade, '') = 'onboarding' or e.tipo in ('audiencia', 'pericia', 'prazo') then
    return false;
  end if;
  return exists (select 1 from public.colaboradores c where c.id = e.colaborador_id and c.nucleo = 'socios');
end $$$ddl$;
  execute $ddl$revoke all on function public.agenda_reservado(public.agenda_eventos) from public, anon$ddl$;
  execute $ddl$grant execute on function public.agenda_reservado(public.agenda_eventos) to authenticated$ddl$;
  execute $ddl$create or replace function public.agenda_pode_ver(e public.agenda_eventos) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.agenda_reservado(e) then return true; end if;
  if e.created_by is not null and e.created_by = auth.uid() then return true; end if;
  if e.colaborador_id is not null and exists (select 1 from public.colaboradores c where c.id = e.colaborador_id and c.perfil_id = auth.uid()) then return true; end if;
  return public.sou_socio();
end $$$ddl$;
  execute $ddl$revoke all on function public.agenda_pode_ver(public.agenda_eventos) from public, anon$ddl$;
  execute $ddl$grant execute on function public.agenda_pode_ver(public.agenda_eventos) to authenticated$ddl$;
  execute $ddl$drop policy if exists "agenda: equipe" on public.agenda_eventos$ddl$;
  execute $ddl$drop policy if exists agenda_sel on public.agenda_eventos$ddl$;
  execute $ddl$drop policy if exists agenda_ins on public.agenda_eventos$ddl$;
  execute $ddl$drop policy if exists agenda_upd on public.agenda_eventos$ddl$;
  execute $ddl$drop policy if exists agenda_del on public.agenda_eventos$ddl$;
  execute $ddl$create policy agenda_sel on public.agenda_eventos for select to authenticated
  using ((select public.sou_equipe()) and ((select public.sou_socio())
         or (agenda_eventos.convite_de is null and (agenda_eventos.created_by = (select auth.uid()) or (agenda_eventos.colaborador_id is null or agenda_eventos.tarefa_id is not null or agenda_eventos.visivel_equipe or agenda_eventos.tipo in ('audiencia', 'pericia', 'prazo')
              or coalesce(agenda_eventos.finalidade, '') = 'onboarding' or agenda_eventos.colaborador_id <> all ((select public.socios_ids())::uuid[]))))
         or (agenda_eventos.convite_de is not null and public.agenda_pode_ver(agenda_eventos))))$ddl$;
  execute $ddl$create policy agenda_ins on public.agenda_eventos for insert to authenticated
  with check ((select public.sou_equipe()))$ddl$;
  execute $ddl$create policy agenda_upd on public.agenda_eventos for update to authenticated
  using ((select public.sou_equipe()) and ((select public.sou_socio())
         or (agenda_eventos.convite_de is null and (agenda_eventos.created_by = (select auth.uid()) or (agenda_eventos.colaborador_id is null or agenda_eventos.tarefa_id is not null or agenda_eventos.visivel_equipe or agenda_eventos.tipo in ('audiencia', 'pericia', 'prazo')
              or coalesce(agenda_eventos.finalidade, '') = 'onboarding' or agenda_eventos.colaborador_id <> all ((select public.socios_ids())::uuid[]))))
         or (agenda_eventos.convite_de is not null and public.agenda_pode_ver(agenda_eventos))))
  with check ((select public.sou_equipe()))$ddl$;
  execute $ddl$create policy agenda_del on public.agenda_eventos for delete to authenticated
  using ((select public.sou_equipe()) and ((select public.sou_socio())
         or (agenda_eventos.convite_de is null and (agenda_eventos.created_by = (select auth.uid()) or (agenda_eventos.colaborador_id is null or agenda_eventos.tarefa_id is not null or agenda_eventos.visivel_equipe or agenda_eventos.tipo in ('audiencia', 'pericia', 'prazo')
              or coalesce(agenda_eventos.finalidade, '') = 'onboarding' or agenda_eventos.colaborador_id <> all ((select public.socios_ids())::uuid[]))))
         or (agenda_eventos.convite_de is not null and public.agenda_pode_ver(agenda_eventos))))$ddl$;
  execute $ddl$drop function if exists public.agenda_ocupados(timestamptz, timestamptz)$ddl$;
  execute $ddl$create function public.agenda_ocupados(p_de timestamptz, p_ate timestamptz)
returns table (chave text, inicio timestamptz, fim timestamptz, dia_inteiro boolean, colaborador_id uuid, colaborador_nome text, grupo text, original boolean, comigo boolean)
language sql stable security definer set search_path = public as $$
  select md5(e.id::text), e.inicio, e.fim, e.dia_inteiro, e.colaborador_id, co.nome,
         md5(coalesce(e.convite_de, e.id)::text), e.convite_de is null,
         eu.id is not null and exists (select 1 from public.agenda_eventos m
                                        where (m.id = coalesce(e.convite_de, e.id) or m.convite_de = coalesce(e.convite_de, e.id))
                                          and m.colaborador_id = eu.id and not m.cancelado)
    from public.agenda_eventos e
    left join public.colaboradores co on co.id = e.colaborador_id
    left join (select public.meu_colaborador() as id) eu on true
   where public.sou_equipe() and not public.sou_socio()
     and p_de is not null and p_ate is not null
     and not e.cancelado and e.inicio >= p_de and e.inicio < p_ate
     and case when e.convite_de is null then e.created_by is distinct from auth.uid() and not (e.colaborador_id is null or e.tarefa_id is not null or e.visivel_equipe or e.tipo in ('audiencia', 'pericia', 'prazo')
              or coalesce(e.finalidade, '') = 'onboarding' or e.colaborador_id <> all ((select public.socios_ids())::uuid[]))
              else not public.agenda_pode_ver(e) end
   order by e.inicio $$$ddl$;
  execute $ddl$revoke all on function public.agenda_ocupados(timestamptz, timestamptz) from public, anon$ddl$;
  execute $ddl$grant execute on function public.agenda_ocupados(timestamptz, timestamptz) to authenticated$ddl$;
  execute $ddl$create or replace view public.v_agenda with (security_invoker = true) as
select e.id, e.titulo, e.inicio, e.fim, e.dia_inteiro, e.colaborador_id, co.nome as colaborador_nome, e.cliente_id, c.nome as cliente_nome, e.processo_id, p.numero_cnj,
       e.tarefa_id, e.tipo, e.local, e.descricao, e.link, e.origem, e.google_event_id is not null as no_google, e.cancelado, e.sincronizado_em, e.updated_at, e.lead_id,
       l.nome as lead_nome, e.convite_de, e.recorrencia, e.serie_id, e.visivel_equipe,
       case when e.convite_de is null then not (e.colaborador_id is null or e.tarefa_id is not null or e.visivel_equipe or e.tipo in ('audiencia', 'pericia', 'prazo')
              or coalesce(e.finalidade, '') = 'onboarding' or e.colaborador_id <> all ((select public.socios_ids())::uuid[]))
            else public.agenda_reservado(e) end as reservado
  from public.agenda_eventos e
  left join public.colaboradores co on co.id = e.colaborador_id
  left join public.clientes c on c.id = e.cliente_id
  left join public.processos p on p.id = e.processo_id
  left join public.leads l on l.id = e.lead_id$ddl$;
  execute $ddl$create or replace function public.agenda_visivel_serie_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.serie_id is not null and new.serie_id is distinct from new.id and new.convite_de is null and not coalesce(new.visivel_equipe, false) then
    new.visivel_equipe := coalesce((select x.visivel_equipe from public.agenda_eventos x where x.id = new.serie_id), false);
  end if;
  return new;
end $$$ddl$;
  execute $ddl$drop trigger if exists agenda_visivel_serie on public.agenda_eventos$ddl$;
  execute $ddl$create trigger agenda_visivel_serie before insert on public.agenda_eventos for each row execute function public.agenda_visivel_serie_tg()$ddl$;
  execute $ddl$do $$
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
end $$$ddl$;
  execute $ddl$revoke execute on function public.resumo_diario_texto(uuid) from authenticated$ddl$;

  -- ===== pessoas para a simulação =====
  select c.perfil_id, c.id into v_soc, v_soc_colab from public.colaboradores c where c.nucleo = 'socios' and coalesce(c.ativo, true) and c.perfil_id is not null
   order by (select count(*) from public.agenda_eventos e where e.colaborador_id = c.id) desc limit 1;
  select c.perfil_id, c.id into v_eq, v_eq_colab from public.colaboradores c where c.id in (select public.area_pessoas('controladoria')) and c.perfil_id is not null and coalesce(c.ativo, true) and c.nucleo <> 'socios' limit 1;
  select co.perfil_id into v_conv from public.agenda_eventos e join public.agenda_eventos o on o.id = e.convite_de join public.colaboradores co on co.id = e.colaborador_id
   where not e.cancelado and e.inicio >= de and e.inicio < ate and o.colaborador_id = any (public.socios_ids()) and co.nucleo <> 'socios' and co.perfil_id is not null and co.perfil_id <> v_eq limit 1;
  select count(*) into n_total from public.agenda_eventos e where not e.cancelado and e.inicio >= de and e.inicio < ate;
  select count(*) into n from public.agenda_eventos e where not e.cancelado and e.inicio >= de and e.inicio < ate and public.agenda_reservado(e);
  r := r || format('janela -30d a +90d: %s compromissos, %s reservados | ', n_total, n);
  select string_agg(k || ':' || c, ' ' order by k) into x from (select case when e.convite_de is not null then 'convite' when e.lead_id is not null then 'crm' else e.origem end k, count(*) c
    from public.agenda_eventos e where not e.cancelado and e.inicio >= de and e.inicio < ate and public.agenda_reservado(e) group by 1) z;
  r := r || 'reservados por origem: ' || coalesce(x, '-') || ' | ';
  select string_agg(k || ':' || c, ' ' order by k) into x from (select case when e.tarefa_id is not null then 'tarefa' when e.tipo in ('audiencia','pericia','prazo') then e.tipo when e.convite_de is not null then 'convite-da-equipe' else 'outro' end k, count(*) c
    from public.agenda_eventos e where not e.cancelado and e.inicio >= de and e.inicio < ate and e.colaborador_id = any (public.socios_ids()) and not public.agenda_reservado(e) group by 1) z;
  r := r || 'do nucleo e abertos: ' || coalesce(x, '-') || ' | ';
  t0 := clock_timestamp(); select count(*) into n from public.agenda_eventos e where public.agenda_reservado(e); ms := extract(epoch from clock_timestamp() - t0) * 1000;
  r := r || format('banco todo: %s reservados de %s (%s ms) | ', n, (select count(*) from public.agenda_eventos), round(ms));
  select e.id into v_res from public.agenda_eventos e where public.agenda_reservado(e) and e.colaborador_id = v_soc_colab and e.convite_de is null and e.created_by is distinct from v_eq and not e.cancelado order by e.inicio desc limit 1;
  r := r || format('pessoas: nucleo %s, controladoria %s, convidado %s, reservado de teste %s | ', v_soc is not null, v_eq is not null, v_conv is not null, v_res is not null);

  -- ===== como alguém do núcleo =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_soc, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_soc::text, true);
  execute 'set local role authenticated';
  execute 'select count(*) from public.v_agenda where not cancelado and inicio >= $1 and inicio < $2' into n using de, ate;
  execute 'select count(*) from public.agenda_ocupados($1, $2)' into n2 using de, ate;
  execute 'select count(*) from public.v_agenda where id = $1 and reservado' into n3 using v_res;
  execute 'reset role';
  r := r || format('NUCLEO ve %s de %s, ocupados %s, le o reservado de teste %s | ', n, n_total, n2, n3);

  -- ===== como a controladoria (equipe) =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_eq, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_eq::text, true);
  execute 'set local role authenticated';
  t0 := clock_timestamp();
  execute 'select count(*), count(*) filter (where reservado) from public.v_agenda where not cancelado and inicio >= $1 and inicio < $2' into n, n3 using de, ate;
  ms := extract(epoch from clock_timestamp() - t0) * 1000;
  execute 'select count(*), count(distinct colaborador_id) from public.agenda_ocupados($1, $2)' into n2, n4 using de, ate;
  r := r || format('EQUIPE ve %s (dos quais reservados %s), ocupados %s de %s pessoas, soma %s de %s, %s ms | ', n, n3, n2, n4, n + n2, n_total, round(ms));
  t0 := clock_timestamp(); execute 'select count(*) from public.agenda_eventos' into n; ms := extract(epoch from clock_timestamp() - t0) * 1000;
  r := r || format('tabela inteira como equipe: %s linhas em %s ms | ', n, round(ms));
  t0 := clock_timestamp(); execute 'select count(*), count(*) filter (where comigo), count(distinct grupo) from public.agenda_ocupados($1, $2)' into n, n2, n3 using de, ate; ms := extract(epoch from clock_timestamp() - t0) * 1000;
  r := r || format('ocupados: %s blocos em %s compromissos, %s com quem consulta, %s ms | ', n, n3, n2, round(ms));
  execute 'select count(*) from public.agenda_eventos where id = $1' into n using v_res;
  execute 'with u as (update public.agenda_eventos set local = local where id = $1 returning 1) select count(*) from u' into n2 using v_res;
  execute 'with d as (delete from public.agenda_eventos where id = $1 returning 1) select count(*) from d' into n3 using v_res;
  r := r || format('reservado de teste: le %s, altera %s, apaga %s | ', n, n2, n3);
  begin execute 'select public.agenda_participantes($1, array[]::uuid[])' using v_res; x := 'PASSOU'; exception when others then x := sqlstate; end;
  r := r || 'convidar em reservado: ' || x;
  begin execute 'select public.agenda_repetir($1, ''semanal'', (now() + interval ''30 days'')::date)' using v_res; x := 'PASSOU'; exception when others then x := sqlstate; end;
  r := r || ', repetir: ' || x;
  begin execute 'select public.agenda_serie_cancelar($1)' using v_res; x := 'PASSOU'; exception when others then x := sqlstate; end;
  r := r || ', cancelar serie: ' || x || ' | ';
  begin execute 'select public.resumo_diario_texto($1)' using v_soc_colab; x := 'PASSOU'; exception when others then x := sqlstate; end;
  r := r || 'resumo de outra pessoa: ' || x;
  begin execute 'select length(public.meu_resumo_diario()::text)' into n; x := 'ok ' || coalesce(n::text, 'nulo'); exception when others then x := sqlstate || ' ' || left(sqlerrm, 60); end;
  r := r || ', meu resumo: ' || x || ' | ';
  begin execute 'select count(*), count(*) filter (where evento_id is not null), count(*) filter (where evento_id is not null and evento_titulo is null) from public.v_apontamentos' into n, n2, n3;
    x := format('%s linhas, %s de compromisso, %s sem titulo', n, n2, n3); exception when others then x := sqlstate || ' ' || left(sqlerrm, 60); end;
  r := r || 'horas: ' || x || ' | ';
  begin execute 'select count(*) from public.v_onboarding_cliente' into n; x := n::text; exception when others then x := sqlstate || ' ' || left(sqlerrm, 60); end;
  r := r || 'onboarding: ' || x || ' | ';
  -- a equipe marca na agenda de alguém do núcleo e continua vendo o que marcou
  begin
    execute 'insert into public.agenda_eventos (titulo, inicio, fim, colaborador_id, tipo, origem) values (''ENSAIO 0163'', now() + interval ''400 days'', now() + interval ''400 days 1 hour'', $1, ''compromisso'', ''painel'') returning id' into v_novo using v_soc_colab;
    execute 'select count(*) from public.v_agenda where id = $1 and reservado' into n using v_novo;
    x := format('id devolvido %s, quem marcou ve %s', v_novo is not null, n);
  exception when others then x := sqlstate || ' ' || left(sqlerrm, 80); end;
  r := r || 'equipe marca para o nucleo: ' || x || ' | ';
  execute 'reset role';

  -- ===== como um convidado da equipe em compromisso reservado =====
  if v_conv is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_conv, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_conv::text, true);
    execute 'set local role authenticated';
    execute 'select count(*) filter (where reservado), count(*) filter (where reservado and colaborador_id <> public.meu_colaborador()) from public.v_agenda where not cancelado and inicio >= $1 and inicio < $2' into n, n2 using de, ate;
    execute 'select count(*) from public.agenda_ocupados($1, $2)' into n3 using de, ate;
    execute 'reset role';
    r := r || format('CONVIDADO ve %s reservados (de outra agenda e que nao marcou: ate %s), ocupados %s | ', n, n2, n3);
  end if;
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);

  -- ===== definições =====
  select count(*) into n from public.agenda_eventos e join public.v_agenda v on v.id = e.id where v.reservado is distinct from public.agenda_reservado(e);
  r := r || format('coluna reservado x regra: %s divergencias no banco todo | ', n);
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where ns.nspname = 'public' and p.proname in ('agenda_participantes', 'agenda_repetir', 'agenda_serie_cancelar') and position('agenda_pode_ver' in pg_get_functiondef(p.oid)) > 0;
  select string_agg(polname || '/' || polcmd::text, ',' order by polname) into x from pg_policy where polrelid = 'public.agenda_eventos'::regclass;
  r := r || format('funcoes com a conferencia %s de 3 | politicas %s | visao %s | resumo para logados %s',
    n, x, (select reloptions::text from pg_class where oid = 'public.v_agenda'::regclass), has_function_privilege('authenticated', 'public.resumo_diario_texto(uuid)', 'execute'));
  raise exception 'ENSAIO DESFEITO | %', r;
end $ensaio$;
